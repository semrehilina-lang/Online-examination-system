# Security Architecture

Status: Draft for review (Phase 0a). Baseline: OWASP ASVS Level 2.

This document describes what we protect, from whom, and how: the threat model, authentication, authorization, tenant isolation, examination integrity, proctoring privacy, API and infrastructure security, auditing, and the limits of what a browser-based exam can guarantee. Where a control cannot really work, it says so (section 16).

---

## 1. Security objectives and assets

| Asset | Why it matters | Primary objective |
|---|---|---|
| Tenant boundary | One institution must never see or change another's data | Confidentiality, integrity |
| Exam content before and during a sitting | Early access ruins the exam for everyone | Confidentiality |
| Answer keys, explanations, marking notes | Exposure to candidates during an attempt is cheating at scale | Confidentiality |
| Candidate answers and submissions | The record of what the candidate did; must survive failures and never be altered after submission | Integrity, availability |
| Deadlines and attempt state | Unfair timing is an integrity failure | Integrity |
| Grades and results | Must be correct, traceable and visible only when published | Integrity, confidentiality |
| Personal data (including minors) | Legal and ethical duty | Confidentiality, minimization |
| Credentials, sessions, MFA secrets, keys | Gateways to everything above | Confidentiality |
| Audit logs | Accountability; evidence in disputes | Integrity, availability |

---

## 2. Trust boundaries

```mermaid
flowchart LR
  subgraph Untrusted["Untrusted: browsers and networks"]
    B1["Management Portal in browser"]
    B2["Student Portal in browser"]
    B3["Exam Player in browser"]
  end
  subgraph Edge["Vercel (TLS termination, CDN)"]
    V["Three app projects<br/>pages + /api rewrite<br/>adds X-Edge-Secret"]
  end
  subgraph App["Render, private network"]
    A["API (public host api.&lt;domain&gt;)"]
    W["Worker"]
    AV["ClamAV"]
    R[("Render Key Value")]
  end
  subgraph Data["Managed data (TLS, no anonymous access)"]
    P[("Neon PostgreSQL")]
    O[("S3 bucket, private")]
  end
  X["External services: SMTP, Sentry"]

  B1 -->|HTTPS| V
  B2 -->|HTTPS| V
  B3 -->|HTTPS| V
  B1 -->|"WSS + socket token"| A
  B3 -->|"WSS + socket token"| A
  B3 -->|signed URL GET| O
  B1 -->|signed URL POST| O
  V -->|"HTTPS /{aud}/api + edge secret"| A
  A --> P
  A --> R
  A --> O
  W --> P
  W --> R
  W --> O
  W --> AV
  W --> X
  A --> X
```

Everything that crosses from the left zone is untrusted input: bodies, headers, cookies, query strings, uploaded files, client-reported times and events, and socket messages. Two things matter about the edge:

- **The API host is public.** It is the rewrite target and the Socket.IO endpoint, and the internet can reach it directly. Its REST prefixes require the edge secret, but the secret is defence in depth. Each request is still authorized by its server-side session, its audience binding and its permissions (ADR-033).
- **The Vercel apps are not a trust boundary for business decisions.** They render pages and forward requests, and hold only `API_URL` and the edge secret.

Object storage is reached by browsers only through short-lived signed URLs that the API issues after an access check. PostgreSQL is reached over TLS with full certificate verification from Render's outbound addresses only.

---

## 3. Threat model

Actors: external attacker; curious or dishonest candidate; candidate collaborating with an outsider; teacher reaching beyond their courses; malicious or compromised institution administrator targeting another tenant; compromised platform account; insider with infrastructure access; compromised dependency; compromised local node (Phase 7).

STRIDE summary of the main threats. "Residual" is the risk left after the controls.

| # | Threat | STRIDE | Controls | Residual |
|---|---|---|---|---|
| T1 | Access another tenant's records by changing IDs (IDOR) | I, T | Membership resolved on the server; RLS on every tenant table; composite tenant foreign keys; `404` for foreign resources; cross-tenant tests for every endpoint | Low |
| T2 | Forge institution context (send another institution's slug or ID) | E | Slug is only a selector; membership check; tenant set from the database, never from the client | Low |
| T3 | Steal sessions through XSS | I, E | `HttpOnly` cookies; strict nonce-based CSP; React escaping; rich text stored as structured JSON and rendered with a whitelist; `dangerouslySetInnerHTML` banned by lint; Trusted Types where supported | Low |
| T4 | Cross-site request forgery | T | `SameSite=Lax` host-only cookies; CSRF token header on every cookie-authenticated mutation; `Origin` check | Low |
| T5 | Credential stuffing and password guessing | S | Argon2id; breached-password check; per-account and per-IP progressive rate limits; MFA for privileged roles; alerts on spikes | Low to medium (students without MFA) |
| T6 | Brute-force exam credentials or access codes | S | High-entropy secrets; HMAC with server pepper; rate limits per lookup ID, per link, per IP; expiry and revocation | Low |
| T7 | Shared exam link posted publicly | E | The link identifies a sitting only; entry needs the access code and a roster identity; codes are revocable with use limits | Low |
| T8 | Someone else takes the exam with the candidate's credential | S | Single-device policy; supervisor identity check in supervised sittings; activity monitoring; proctoring in Phase 6 | **High in unsupervised remote exams**: software cannot prove who is at the keyboard |
| T9 | Manipulate the client timer to gain time | T | Deadlines computed and enforced on the server; database trigger rejects late writes; client clock used only for display | Low |
| T10 | Read answer keys through the API | I | Keys in a separate table read only by grading; delivery projection; response schemas strip unknown fields; automated scan of all candidate-facing responses for key fields | Low |
| T11 | Exam content leaked before the window | I | No candidate endpoint returns content before an attempt starts; attachments signed per attempt; staff without `exams.content.view` cannot read content; staff content views audited | Medium (insiders can still leak what they legitimately see) |
| T12 | Copy content out during an exam (screenshots, phone camera) | I | Per-attempt question and option shuffling; optional candidate-number watermark; integrity events; supervision | **High**: a browser cannot prevent screenshots or cameras |
| T13 | Duplicate or replayed submissions corrupt an attempt | T | Row lock on the attempt; idempotent submit; one receipt per attempt (unique); idempotency keys | Low |
| T14 | Change answers after submission | T | Database trigger blocks answer writes outside an open attempt; append-only revisions; receipt digest | Low |
| T15 | Insider changes grades silently | T, R | Grading records append-only; adjustments separate with mandatory reason; audit in the same transaction; step-up; optional second approver | Low |
| T16 | Escalate privileges through role management | E | Grant only subsets of own permissions; no self-grant; last-admin protection; step-up; audit and notification | Low |
| T17 | Deny having performed an action | R | Audit row in the same transaction with actor, request ID, IP; append-only audit storage | Low |
| T18 | Upload malware or active content (SVG script, polyglots) | T, E | Purpose allow-lists (no SVG, no HTML); size limits; magic-byte sniffing; image re-encoding; malware scan before availability; downloads from the storage origin with `Content-Disposition: attachment` | Low |
| T19 | Server-side request forgery | I | The server never fetches user-supplied URLs; imports read uploaded files only; future webhooks only through an allow-listed egress proxy | Low |
| T20 | SQL injection | T, I | Prisma and parameterized tagged templates only; `$queryRawUnsafe` and string-built SQL banned by lint; runtime role without DDL | Low |
| T21 | Overload at the start of a large sitting, or targeted DoS | D | Load-tested capacity with headroom; provider edge protection (Vercel and Render); per-route rate limits in the API; cached immutable exam projection; staggered start option | Medium |
| T22 | Redis loss or compromise | D, T | Redis holds no authoritative data; password and private network; sessions fall back to PostgreSQL; deadline sweeper does not depend on Redis jobs | Low |
| T23 | Compromised Super Admin account | E, I | MFA; no tenant data by default; break-glass requires another party's approval; actions visible in tenant audit; alerting on unusual platform actions | Low to medium |
| T24 | Secrets in frontend bundles, git or logs | I | Secret store; `NEXT_PUBLIC_*` allow-list; bundle scan in CI; gitleaks in hooks and CI; log redaction | Low |
| T25 | Compromised dependency or image | T | Lockfile; dependency and container scanning; Renovate; pinned image digests; SBOM; CodeQL | Medium (industry-wide risk) |
| T26 | Session fixation | S | New session token on login, MFA completion and privilege change | Low |
| T27 | Account enumeration | I | Identical responses and timing for login, reset and invitation flows | Low |
| T28 | Cross-tenant leaks through caches, sockets, jobs or storage | I | Tenant-prefixed cache keys; institution ID in room names; tenant in job payloads with tenant transactions in workers; tenant-prefixed object keys and per-resource signing | Low |
| T29 | Stolen backups | I | Encrypted backups; separate credentials; restricted access; audited restores | Low |
| T30 | Compromised local node (Phase 7) | S, T, I | Per-node certificates, signed and encrypted packages, revocation; see [HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md#13-security-boundaries) | Phase 7 |

The threat model is reviewed at the end of every phase and whenever a new external interface is added.

---

## 4. Authentication

### 4.1 Passwords

- **Hashing:** Argon2id, PHC string format, initial parameters `m = 19 MiB, t = 2, p = 1` (OWASP minimum), tuned on production hardware to 100–250 ms per hash. Hashes record their parameters; on successful login, outdated hashes are rehashed.
- **Policy (NIST SP 800-63B style):** minimum 12 characters for staff and admins, 8 for students, maximum 128; no composition rules; rejected if found in a bundled breached-password list; rejected if it contains the user's email or username. Institutions can raise the student minimum.
- **Login storms:** hashing runs on a bounded worker pool so a burst of logins at 09:00 queues instead of exhausting memory. Rate limits (section 9.6) apply before hashing.
- **No lockout that enables denial of service.** Failed attempts add progressive delays per account and per IP rather than locking the account outright. Ten consecutive failures trigger a notification to the account owner.

### 4.2 Sessions

| Property | Management | Student | Exam Player (candidate) |
|---|---|---|---|
| Cookie | `__Host-oes_m` | `__Host-oes_s` | `__Host-oes_x` |
| Token | 256-bit random, stored only as SHA-256 hash | same | same |
| Idle timeout | 30 min | 2 h | none during an attempt; 30 min otherwise and for results-only sessions |
| Absolute lifetime | 12 h | 7 days | attempt scope: until attempt deadline plus 30 min, max 12 h; results scope: 2 h |
| Attributes | `Secure; HttpOnly; SameSite=Lax; Path=/` (host-only) | same | same |

- Sessions are rows in PostgreSQL, cached in Redis for 60 seconds. Revocation deletes the cache entry, so it takes effect within one request.
- A new token is issued on login, on MFA completion and on any privilege change (prevents fixation).
- Users can list and revoke their sessions. A password change revokes all other sessions. Suspending a membership or institution revokes affected sessions.
- A session is bound to its audience: a student-portal session is rejected by management routes even for the same user.
- **Path to the API.** The cookie is host-only, so the browser sends it only to the app's own host. For requests to that host's `/api` path, the Vercel rewrite (Nginx locally) forwards it unchanged to `https://api.<domain>/{aud}/api/...`. The API reads only the cookie of the audience named by the prefix, and accepts only sessions stored with that audience. Choosing another prefix with a stolen cookie fails (ADR-033). The browser never sends these cookies to `api.<domain>`.
- **Socket.IO** is authenticated with a single-use socket token (256-bit, valid 30 seconds, stored hashed, bound to the session, audience, namespace and institution) obtained over the same-origin REST API, never with the session cookie. Revoking a session disconnects its sockets (ADR-034).

### 4.3 Multi-factor authentication

- TOTP (RFC 6238, SHA-1, 30-second step, 6 digits, ±1 step tolerance). The last accepted step is stored to stop replay. WebAuthn is a planned addition.
- TOTP secrets are encrypted with AES-256-GCM under a key from the secret store, with a key ID for rotation.
- Ten single-use recovery codes, hashed with Argon2id, shown once.
- **Required** for `SUPER_ADMIN`, `PLATFORM_SUPPORT` and `INSTITUTION_ADMIN`: a user holding such a role without a confirmed factor is sent to enrolment before anything else. Institutions can require MFA for staff and teachers.
- **Step-up:** sensitive permissions (see [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md#4-permission-catalogue)) require MFA (or password re-entry for roles without MFA) within the last 10 minutes.
- Resetting a lost factor for an admin requires another admin of the same scope (or a Super Admin for institution admins) with step-up and audit.

### 4.4 Account flows

| Flow | Rules |
|---|---|
| Email verification | 256-bit token, hashed, 24 h, single use |
| Password reset | 256-bit token, hashed, 30 min, single use; response identical whether or not the account exists; all sessions revoked after reset |
| Invitation | 256-bit token, hashed, 7 days, single use, bound to email and institution; accepting with a different signed-in email is refused |
| Institution-managed accounts (no email) | Created by staff with a generated username; the student sets a password with a one-time setup code (12 characters, 72 h) handed over by the institution |

### 4.5 Candidate authentication

| Method | What the candidate presents | Verification | Protections |
|---|---|---|---|
| Registered student | Signed in to the Student Portal; clicks "Start" | Student Portal requests a launch token (256-bit, 60 s, single use, bound to user session and assignment); the Exam Player exchanges it for a candidate session | Token consumed atomically; eligibility re-checked on exchange |
| Individual credential | Lookup ID and secret printed on a slip, e.g. `K7Q2-M9XD` and `4TZP-8WNE-R3HC` | `resolve_access_token(lookup)` finds the institution; constant-time compare of `HMAC-SHA256(pepper[key_id], secret)` | 60-bit secret (12 Crockford Base32 characters); 5 failures per lookup ID per 15 min, then a 15-min block; per-IP and per-sitting limits; attempt sign-in closes 24 h after the window closes, after which the credential opens only a read-only results session until 30 days after publication; revocation ends both; reissue revokes the old credential |
| Shared link + access code | URL `/e/{linkId}`, an access code announced in the room, and the candidate's own identity from the roster (candidate number, plus date of birth or a personal PIN when the institution enables it) | `resolve_public_exam_link`; HMAC compare of the code; the identity must match an assignment for that sitting | Link alone grants nothing; access code rate-limited per link and per IP; use counts; revocation; optional allow-listed IP ranges for in-room sittings |

The secrets of individual credentials are shown once at generation (on-screen, PDF slips or CSV) and cannot be retrieved later, only reissued. Generation, printing and export are audited.

---

## 5. Authorization

The model, roles, permission catalogue and resource rules are in [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md). Enforcement points:

1. **Global guard (deny by default).** Every route declares a permission or `@Public()`; undeclared routes fail CI.
2. **Membership guard.** Resolves the membership for `(user, institution slug)`; `404` otherwise.
3. **Permission guard.** Checks the route's permission against the membership's effective permissions (cached 60 s, invalidated on change).
4. **Service-level resource checks.** Teaching assignment, bank visibility, sitting supervision, enrollment, candidate assignment. Implemented in the owning module's policy class, never in controllers or React components.
5. **Database backstop.** RLS and composite foreign keys stop cross-tenant reads and writes even if a service check is missing.

---

## 6. Tenant isolation

| Layer | Control |
|---|---|
| Identity | Users are global; memberships are per institution; every request is authorized against one membership |
| Request | Institution resolved from the server-side membership; the path slug is a selector only |
| Transaction | `app.institution_id` and `app.user_id` set with `set_config(..., true)` at the start of each transaction; pooled connections cannot carry them over |
| Database | RLS with `FORCE ROW LEVEL SECURITY` on every tenant table; fail-closed when unset; runtime role cannot bypass RLS; composite tenant foreign keys |
| Pre-tenant lookups | Four `SECURITY DEFINER` resolver functions return identifiers only (see [DATABASE_DESIGN.md](DATABASE_DESIGN.md#34-resolver-functions)) |
| Platform actions | Run in the target institution's tenant context with platform permission checks and audit; no "all tenants" mode for runtime code |
| Cache | Keys prefixed `t:{institutionId}:`; no sensitive exam data cached |
| Real-time | Room names include the institution ID; joins re-authorized |
| Jobs | Payload includes `institutionId`; processors open a tenant transaction |
| Files | Object keys prefixed `institutions/{institutionId}/`; signed URLs only after a resource check |
| Logs and metrics | Include `institutionId`; never tenant content |
| Tests | Automated cross-tenant suite for every endpoint; CI check that every tenant table has RLS; seeded two-tenant fixtures in all integration tests |

---

## 7. Examination integrity

### 7.1 Content confidentiality

- Candidate-facing endpoints return no question content until the candidate has an attempt in progress. Instructions and metadata (title, duration, number of questions) are available before the start.
- The delivery projection is built from `question_versions`, `question_options` and attachments only. It never joins `question_answer_keys`. A contract test serializes every candidate-facing response type and fails if fields such as `answerKey`, `isCorrect`, `explanation`, `scoring` or `markingNotes` appear anywhere.
- Attachment URLs are signed for the duration of the attempt (max 5 min each, refreshed by the player) and only for attachments of items in the candidate's own `attempt_items`.
- Responses carry `Cache-Control: no-store`.
- Staff views of exam content are audited (`exam.content.viewed`), so leaks before a sitting can be traced to who saw the paper.

### 7.2 Time

- `deadline_at` is computed by the server at start: `min(started_at + duration + extra time, window close)` under the hard-close policy, or `started_at + duration + extra time` under the full-duration policy (see [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#5-scheduling-and-timing)).
- Every answer write is checked against `deadline_at + network_grace_seconds` (default 10 s) in the service and again by a database trigger using the database clock.
- Clients get the server time and the deadline; they display a countdown corrected for measured offset. Changing the device clock changes nothing on the server.
- Auto-submission at the deadline is done by delayed jobs plus a sweeper, so it happens even if the browser is closed.
- Server clocks are synchronized with NTP; drift is monitored.

### 7.3 Answers and submission

- Saves are idempotent (`mutationId`), conflict-checked (`baseRevision`), and committed before they are acknowledged.
- Every accepted change is appended to `answer_revisions`; the history is immutable.
- Submission locks the attempt row, is idempotent, and creates exactly one receipt containing a SHA-256 digest of the final answers and an HMAC signature. Any later change to answers would no longer match the digest.

### 7.4 Attempt rules

- Eligibility is checked on the server at start: assignment active, window open, late-start cutoff, attempts remaining, no other open attempt, institution active, plan quota for concurrent attempts.
- One open attempt per assignment (unique partial index).
- Per-attempt shuffling with a stored seed, so the paper is stable across reconnects and reviewable later.
- Linear navigation is enforced on the server: saves for items behind the current position are rejected when the policy forbids returning.
- With `single_device`, starting a second candidate session for the same assignment revokes the first and records a `DEVICE_CHANGED` event, or (per policy) requires supervisor approval.

### 7.5 Browser activity monitoring

The Exam Player reports page visibility changes, window focus loss, fullscreen exit, paste events and connection loss. These are stored as `attempt_events` with `source = CLIENT_REPORTED`, rate-limited, and evaluated by the institution's incident policy (record, warn, require explanation, pause, supervisor review, terminate after threshold). They are signals for human review, never automatic proof of cheating. Section 16 lists what they cannot detect.

### 7.6 Advanced security (designed, later phases)

- **Safe Exam Browser** (Phase 6): verify the SEB config key and browser exam key headers on every player request when the policy requires it.
- **Managed devices and local nodes** (Phase 7): device registrations and node-issued sessions.
- **Proctoring** (Phase 6, optional per institution and plan): webcam snapshots or video, screen capture, human proctor review, AI-assisted indicators. Governed by section 8.

---

## 8. Proctoring and privacy

1. **Off by default.** Camera, microphone and screen capture are disabled unless the institution enables them for a specific exam and its plan includes them.
2. **Informed consent.** Before an exam with proctoring, the candidate sees what will be captured, why, who can see it and how long it is kept, and must accept to continue. Declining routes the candidate to the institution's alternative arrangement; it is not silently treated as misconduct.
3. **Minors.** For institutions with candidates under 18, proctoring requires the institution to confirm it has guardian consent; the product records that confirmation per exam.
4. **Minimization.** Snapshots at intervals instead of continuous video where possible; no audio unless required; no keystroke logging; no collection of other browser tabs' content.
5. **Access.** Evidence is visible only to users with `exams.incidents.review` on that exam, every view is audited, and evidence is never shown to other candidates.
6. **Retention.** Proctoring media kept 90 days by default, longer only when attached to a confirmed incident or open appeal, then deleted.
7. **AI indicators.** Any AI analysis produces reviewable indicators with confidence and the underlying evidence. It never sets an incident to `CONFIRMED`, never terminates an attempt and never changes a grade. A human decides.
8. **Transparency.** Candidates can see the incidents recorded against their attempt once results are published, and can appeal.

---

## 9. API and application security

### 9.1 Input validation

- Every input (path, query, body, headers the API uses) is parsed with the endpoint's Zod schema in `.strict()` mode: unknown fields are rejected.
- Size limits: JSON bodies 256 KB by default, 1 MB for question authoring, 100 KB per essay answer; list `pageSize` max 100; strings have explicit maximum lengths in the schemas.
- Rich text is a JSON document validated against a node whitelist (paragraph, heading, list, bold, italic, code, math, image reference, table). No HTML is accepted or stored.
- Regular expressions used in grading (short-answer patterns) run on RE2-compatible engines with length limits, avoiding catastrophic backtracking.

### 9.2 Output

- Responses are serialized through the contract schema, which strips any field not declared. Database rows are never returned directly.
- Errors follow RFC 9457 and never contain stack traces, SQL, file paths or other tenants' identifiers.

### 9.3 Injection and XSS

- Database access through Prisma and parameterized `$queryRaw` tagged templates; lint bans `$queryRawUnsafe` and `$executeRawUnsafe`.
- React escaping; `dangerouslySetInnerHTML` banned by lint; math rendered with KaTeX in strict mode without `trust`.
- CSV and XLSX exports escape cells beginning with `=`, `+`, `-`, `@`, tab or carriage return (formula injection).

### 9.4 CSRF

- Cookies are `SameSite=Lax` and host-only.
- Every cookie-authenticated `POST`, `PUT`, `PATCH`, `DELETE` requires `X-CSRF-Token` matching the session's CSRF secret (synchronizer token), and an `Origin` header equal to the configured origin of the audience named by the API path prefix. It is never derived from `Host` or `X-Forwarded-Host`, which the proxy rewrites.
- `GET` requests never change state.

### 9.5 Security headers

Set by each Next.js app (headers config, plus middleware for the per-request CSP nonce) and by the API on its own responses:

| Header | Value |
|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `Content-Security-Policy` (Exam Player) | `default-src 'self'; script-src 'self' 'nonce-{n}' 'strict-dynamic'; style-src 'self' 'nonce-{n}'; img-src 'self' https://<files-bucket>.s3.eu-central-1.amazonaws.com; font-src 'self'; connect-src 'self' wss://api.<domain>; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'; upgrade-insecure-requests` |
| `Content-Security-Policy` (management, student) | Same pattern, with `connect-src 'self' wss://api.<domain> https://<files-bucket>.s3.eu-central-1.amazonaws.com` (sockets and presigned uploads) and the same bucket host in `img-src` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` (`no-referrer` in the Exam Player) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()`; camera and microphone are allowed only on proctored exam pages in Phase 6 |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-origin` |
| `Cache-Control` | `no-store` on authenticated responses |

**CORS:** closed for REST, because browsers call REST on their own origin through the rewrite, and REST paths on `api.<domain>` send no CORS headers. The API answers CORS only on `/socket.io/*`, only for `https://manage.<domain>`, `https://my.<domain>` and `https://exam.<domain>` (exact preview origins in preview environments only, never wildcards), and never with `Access-Control-Allow-Credentials`. Browsers do not apply CORS to WebSocket connections, so the Socket.IO handshake checks the `Origin` header against the same allow-list itself (ADR-034). The S3 bucket's CORS rules allow only the app origins, and only for `GET` and `POST`.

### 9.6 Rate limiting

Redis-backed sliding windows, applied before expensive work:

| Target | Limit (initial, tuned by load tests) |
|---|---|
| Login per account | 5 failures per 15 min, then progressive delay |
| Login per IP | 50 per 15 min (higher for allow-listed institution networks) |
| Password reset, verification emails | 3 per hour per account, 20 per hour per IP |
| Individual credential per lookup ID | 5 failures per 15 min |
| Access code per link | 30 failures per 5 min per IP, 300 per 5 min per link |
| Institution applications | 3 per day per user |
| Answer saves per attempt | 10 per second (bursts absorbed by client debouncing) |
| Integrity events per attempt | 60 per minute (excess aggregated) |
| General API per session | 600 per minute |

Limits run in the API, backed by Redis. The client IP is taken from Vercel's forwarded headers only on requests that carry a valid edge secret; otherwise the API uses the connecting address. Socket tokens are limited to 30 per minute per session. Rate-limit decisions fail closed for authentication endpoints and fail open (with an alert) for answer saves, so a Redis outage never blocks candidates from saving.

### 9.7 File uploads

| Purpose | Allowed types (verified by magic bytes) | Max size | Processing |
|---|---|---|---|
| Institution documents | PDF, PNG, JPEG | 10 MB | Malware scan |
| Logos | PNG, JPEG, WebP | 1 MB | Re-encoded, resized, metadata stripped |
| Question images | PNG, JPEG, WebP, GIF (first frame) | 5 MB | Re-encoded, metadata stripped, malware scan |
| Question reference files | PDF | 10 MB | Malware scan |
| Imports | CSV, XLSX | 20 MB | Parsed in the worker with row and column limits; formulas ignored |

SVG, HTML and Office macro formats are refused. Files are unavailable until processing marks them `AVAILABLE`. Downloads come from the storage origin (never the app origin) through signed URLs valid for at most 5 minutes.

### 9.8 SSRF

The server never fetches URLs supplied by users. The application's `website` field is stored and displayed as text only. Future outbound integrations (webhooks, SSO metadata) go through an egress proxy with an allow-list and private-address blocking.

---

## 10. Secrets and cryptography

| Secret or key | Use | Storage | Rotation |
|---|---|---|---|
| Database credentials (per role) | API, worker, migrations | Secret store | Quarterly and on staff change |
| Credential pepper (versioned) | HMAC for exam credentials and access codes | Secret store | Yearly; new credentials use the new key ID; old keys kept until their credentials expire |
| Receipt signing key (versioned) | HMAC signatures on submission receipts | Secret store | Yearly; old keys kept for verification |
| MFA encryption key (versioned) | AES-256-GCM for TOTP secrets | Secret store | Yearly with re-encryption job |
| S3 credentials | API and worker | Secret store | Quarterly |
| SMTP credentials | Worker | Secret store | Per provider policy |
| Edge secret (versioned, one per app) | Proves REST traffic came through the Vercel rewrite (ADR-033) | Vercel and Render environment variables | Quarterly; the API accepts two values during rotation |
| TLS certificates | Vercel and Render (managed), Nginx locally | Provider-managed | Automatic |

- Randomness from the operating system CSPRNG (`crypto.randomBytes`), never `Math.random`.
- Standard algorithms only: Argon2id, SHA-256, HMAC-SHA256, AES-256-GCM, Ed25519 (Phase 7 packages). No custom cryptography.
- No secrets in images, git, logs or frontend bundles. `.env.example` holds placeholders. CI scans the repository (gitleaks) and the built frontend bundles for secret patterns.

---

## 11. Infrastructure security

- **TLS:** 1.2 and 1.3 only, terminated by Vercel and Render with provider-managed certificates; HSTS preload on every host. The API-to-database connection crosses the internet between Render and Neon, so it uses TLS with `sslmode=verify-full`. Redis stays on Render's private network.
- **Network:** the public entry points are the three Vercel projects and the API host `api.<domain>`. On the API host, REST requires the edge secret and only Socket.IO and the health endpoint answer without it. The worker, ClamAV, the OpenTelemetry collector and Redis are Render private services with no public ingress. Neon accepts connections only with credentials and TLS, from an IP allow-list of Render's outbound addresses where the plan offers it. The S3 bucket has Block Public Access on.
- **Administrative access** goes through the provider consoles (Vercel, Render, Neon, AWS), each with SSO or MFA required for every team member, least-privilege team roles, and audit logs where offered. Human database access uses named roles, never the runtime credentials. No bastion is needed.
- **Containers** (API, worker, ClamAV on Render): non-root users, read-only root filesystems, dropped Linux capabilities, no privileged containers, pinned image digests, minimal base images.
- **Least privilege:** separate database roles (see [DATABASE_DESIGN.md](DATABASE_DESIGN.md#31-database-roles)); per-service S3 credentials scoped to the bucket; CI deploy credentials scoped to the environment.
- **Supply chain:** `pnpm` lockfile with frozen installs; dependency scanning (`pnpm audit` and OSV) and container scanning (Trivy) in CI, failing on high and critical findings without an accepted exception; Renovate for updates; CodeQL static analysis; SBOM generated per release; GitHub Actions pinned by commit SHA.
- **Backups and recovery:** Neon point-in-time restore, plus a nightly encrypted logical dump stored in a backup bucket in a separate AWS account with separate credentials, so recovery does not depend on one vendor; automated restore test at least monthly into an isolated environment with checks that the restored data is complete; documented disaster recovery runbook with RPO 5 min and RTO 1 h targets.
- **Monitoring:** alerts for authentication failure spikes, credential brute-force patterns, bursts of cross-tenant `404`s from one principal, RLS or permission errors, admin role changes, break-glass grants, audit insert failures, backup failures and certificate expiry.

---

## 12. Audit logging

- **What:** every privileged or state-changing action, including authentication events (login, logout, failures, MFA changes), role and membership changes, institution lifecycle changes, academic structure changes, question and exam publication, schedule changes, assignment and credential operations, attempt interventions (pause, extend, void, force submit), incident decisions, grading, adjustments, publication, appeals, exports, break-glass access and staff views of exam content.
- **How:** written by `AuditWriter` in the same transaction as the change, so there is no change without its audit row. Denied attempts at sensitive actions are audited with `outcome = DENIED`.
- **Fields:** see [DATABASE_DESIGN.md](DATABASE_DESIGN.md#513-notifications-files-jobs-audit-outbox). The `changes` field holds a redacted diff: passwords, tokens, secrets and answer content are never written.
- **Integrity:** the runtime role can only insert and select; updates and deletes are blocked by grants and a trigger. Monthly partitions are exported and hashed for long-term archival.
- **Access:** institution audit with `audit.view` (own institution only); platform audit with `platform.audit.view`. Viewing audit logs is itself audited.
- **Retention:** 7 years by default (confirmed, decision Q3).

---

## 13. Privacy and data protection

- **Personal data inventory:** user identity and contact data; student numbers and optional date of birth; enrollments; attempts, answers, results; integrity events; optional proctoring media; IP addresses and user agents in sessions and audit.
- **Minimization:** date of birth and phone numbers are optional and off unless an institution needs them; exam-only candidates need only a name and a candidate number.
- **Roles:** the institution decides what data it collects about its students (controller); the platform processes it on the institution's behalf (processor). The data processing terms are a commercial document outside this repository.
- **Rights requests:** export of a person's data per institution; erasure by anonymization where retention rules allow; both audited.
- **Third parties:** email provider (recipient address and message content), error monitoring (scrubbed of personal data and bodies), and the hosting providers: Vercel (frontends), Render (API, worker, Redis), Neon (PostgreSQL) and AWS (object storage and backups). Each is listed in a public subprocessor list.
- **Applicable law:** pending. Deferred to Phase 0b: the first customers' country has not been confirmed yet (decision Q2 in [ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW.md#5-product-owner-decisions)). Once it is, this section names the data protection law that applies and how the product meets its main obligations (lawful basis, children's data, breach notification, cross-border transfer, data subject rights).
- **Data residency:** all production data is planned for Frankfurt (EU), the nearest region all chosen providers offer (ADR-032). The region is confirmed in Phase 0b, before any real data is stored, against the transfer rules of the applicable law. If that law requires local storage, the hosting decision is revisited by a new ADR. The architecture supports a single region now and separate regional deployments later.

---

## 14. Security testing

| Test | When |
|---|---|
| Unit tests for crypto helpers, credential verification, rate-limit logic, policy classes | Every commit |
| Authorization matrix and cross-tenant suites (see [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md#10-testing-requirements)) | Every commit |
| Candidate-response scanner for answer-key fields | Every commit |
| RLS coverage check (every tenant table has policies) | Every commit |
| Timer manipulation tests (client clock skew, late saves, deadline races) | Phase 4 onward, every commit |
| Static analysis (CodeQL), dependency and container scanning, secret scanning | Every pull request |
| DAST baseline (OWASP ZAP) against staging | Nightly |
| Load tests including login storms and save bursts | Phase 4 and before large customer sittings |
| Backup restore test | Monthly |
| External penetration test | Before the first production customer, then yearly and after major changes |

---

## 15. ASVS Level 2 mapping

Chapter numbering follows ASVS 4.0.3. If the project adopts ASVS 5.0, this table is remapped in the same pull request.

| ASVS chapter | Where addressed |
|---|---|
| V1 Architecture, design and threat modelling | This document; [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md); [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) |
| V2 Authentication | Section 4.1, 4.3, 4.4, 4.5 |
| V3 Session management | Section 4.2 |
| V4 Access control | Section 5, 6; [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) |
| V5 Validation, sanitization and encoding | Section 9.1, 9.3 |
| V6 Stored cryptography | Section 10 |
| V7 Error handling and logging | Section 9.2, 12; [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#15-observability) |
| V8 Data protection | Section 7.1, 13 |
| V9 Communication | Section 11 |
| V10 Malicious code | Section 11 (supply chain) |
| V11 Business logic | Section 7; [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md) |
| V12 Files and resources | Section 9.7, 9.8 |
| V13 API and web service | Section 9; [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#12-api-conventions) |
| V14 Configuration | Section 9.5, 10, 11 |

---

## 16. Known limitations

These are stated plainly so that nobody sells or relies on protection the product does not provide.

1. **A normal browser cannot detect** other devices (phones, second computers), people in the room, screen-sharing or remote-control software, virtual machines, most browser extensions, AI assistants running elsewhere, or screenshots. The product does not claim to.
2. **Focus, visibility and fullscreen events are noisy.** Notifications, accessibility tools and system dialogs trigger them. They are recorded for review and never treated as proof.
3. **Fullscreen cannot be enforced** in a normal browser; exits can only be recorded.
4. **Copy and paste blocking** is a deterrent; it can be bypassed. The product records paste events rather than pretending to prevent them.
5. **Identity in unsupervised remote exams** cannot be proven by software alone. Supervision, proctoring (Phase 6) or in-person sittings are required when identity matters.
6. **Client-reported event times** can be forged; only server receive times are trusted.
7. **Answers not acknowledged before the deadline are lost.** The player shows unsaved answers clearly and retries, but the server cannot accept answers after `deadline_at + grace`.
8. **Insiders with legitimate access** (teachers, admins) can leak content they are allowed to see. Audit trails make leaks traceable; they do not prevent them.
9. **Safe Exam Browser** (Phase 6) raises the bar on managed or cooperative devices but does not stop a determined candidate with a second device.
