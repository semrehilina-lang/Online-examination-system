# Architecture Review (Phase 0a)

Status: Reviewed. Product owner decisions recorded on 2026-12-20 (section 5). Q1 (domain name) and Q2 (country and applicable law) are deferred to Phase 0b. Production hosting is decided (ADR-032 to ADR-034), and its risks are in section 4.1.

The specification asks for the architecture to be reviewed for inconsistencies, missing relationships, security gaps and unnecessary complexity before Phase 1 begins. This document records that review, what was changed because of it, what risk remains, and the decisions that belong to the product owner.

---

## 1. Document map

| Document | Answers |
|---|---|
| [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) | What the parts are, what each owns, how requests and data flow, API conventions, deployment, observability |
| [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | Every table, constraint, index and delete policy; tenant isolation in the database; ER diagrams |
| [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) | Who can do what, where, and how it is tested |
| [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md) | Threats, controls, privacy, audit, and honest limitations |
| [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md) | The exam from authoring to appeals, including timing rules and edge cases |
| [HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md) | How local exam nodes will work in Phase 7 |
| [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md) | Phases, acceptance criteria, testing strategy, load tests |
| [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) | 34 decisions with alternatives and trade-offs (ADR-009 superseded by ADR-033) |

---

## 2. How the review was done

1. Read every document against the specification ([../MASTER_SPEC.md](../MASTER_SPEC.md)) and the project rules ([../../AGENTS.md](../../AGENTS.md)), requirement by requirement.
2. Traced five journeys across all documents: institution onboarding, school and university setup, exam authoring and publishing, taking an exam with each access method, and grading to appeal. Every step had to name its tables, permissions, checks and audit events.
3. Checked every table for tenant column, RLS class, composite foreign keys, owning module and delete policy.
4. Walked the threat model against each journey.
5. Mechanical checks: all 119 relative links and section anchors in the architecture documents resolve; all 21 Mermaid diagrams parse with Mermaid 11.

---

## 3. Findings and resolutions

### 3.1 Inconsistencies

| # | Finding | Resolution |
|---|---|---|
| 1 | The specification gives one lifecycle (PENDING to REJECTED) for institutions, but also lists `institution_applications` as a separate table with its own review. Two status fields could disagree. | The institution row is created when the application is submitted and carries the lifecycle. Application rows record each submission and its decision. Resubmission after rejection creates a new application row ([DATABASE_DESIGN.md](DATABASE_DESIGN.md#53-institutions)). |
| 2 | The specification lists "scheduled, active, completed" as exam states, which depend on the clock. Stored, they go stale. | Stored states are `DRAFT, PUBLISHED, ARCHIVED, CANCELLED`; time-based states are computed (ADR-018). |
| 3 | The exam builder's Schedule step comes before publishing, but sittings were first defined as belonging only to published versions. | Sittings may exist on draft versions and are inert until publishing; assignments require a published version. Fixed in the consistency commit. |
| 4 | Rate-limit behaviour during a Redis outage was described differently in two documents. | Sign-in limits fail closed; answer-save limits fail open with an alert. Fixed in the consistency commit. |
| 5 | The specification's question options carry correct answers, while the security rules forbid keys reaching candidates. | Correctness moved to `question_answer_keys`; options hold no correctness data (ADR-016). |
| 6 | The specification says "Exam Candidate and Exam Assignment model" but the table list has no candidate table. | Added `exam_candidates` (ADR-024). |

### 3.2 Missing relationships and tables

| # | Gap | Resolution |
|---|---|---|
| 7 | No record of the per-attempt paper (shuffled order, random draws): reconnects and reviews could show a different paper. | `attempt_items` with a stored seed and option order. |
| 8 | No candidate session table: exam-only candidates are not users, so `user_sessions` cannot hold them. | `candidate_sessions`, bound to one assignment. |
| 9 | Time extensions and pauses had nowhere to be recorded. | `attempt_time_adjustments`. |
| 10 | Correcting a wrong answer key after publication would require editing an immutable version. | `grading_corrections` plus regrade revisions (ADR-017). |
| 11 | "Maintain the original score and adjustments separately" needs more than one score column. | Append-only `grading_records` revisions, `exam_results.raw_score` never overwritten, `grade_adjustments` rows. |
| 12 | Linear navigation without return cannot be enforced without server-side position. | `exam_attempts.current_item_position`. |
| 13 | Shared-link sign-in by personal PIN had no column. | `exam_candidates.verification_pin_hash`. Fixed in the consistency commit. |
| 14 | Password recovery, students and staff management, pass/fail grading, attachments, imports, exports and idempotent submission each needed tables the specification does not list. | `auth_tokens`, `student_profiles`, `staff_profiles`, `grading_scales`, `stored_files`, `import_jobs`, `report_jobs`, `idempotency_keys`, `outbox_events` ([DATABASE_DESIGN.md](DATABASE_DESIGN.md#6-mapping-from-the-specifications-table-list)). |
| 15 | Supervisors (future role) need a link to the sittings they supervise. | `exam_supervisors`. |

### 3.3 Security gaps closed during design

| # | Gap | Resolution |
|---|---|---|
| 16 | `SECURITY DEFINER` lookup functions owned by the table owner would still be filtered by `FORCE ROW LEVEL SECURITY` and return nothing, tempting someone to disable RLS. | A dedicated `app_routing` owner role with `BYPASSRLS` and narrow `SELECT` grants owns the four resolvers ([DATABASE_DESIGN.md](DATABASE_DESIGN.md#34-resolver-functions)). |
| 17 | Super Admins must read application documents of institutions that are not yet active, without an "all tenants" mode. | Platform actions on one institution run in that institution's tenant context, with platform permission checks and audit. |
| 18 | Offline nodes would need the credential pepper to verify credentials. | Per-package Argon2id verifiers computed at issuance; the pepper never leaves the cloud ([HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md#73-credential-verifiers)). |
| 19 | Answer writes after the deadline could slip through a service bug. | A database trigger re-checks attempt status and deadline on every answer write. |
| 20 | Staff who distribute exams do not necessarily need to read them. | Separate `exams.content.view` permission; Institution Staff schedule, assign and print credentials without content access. |
| 21 | Teachers with assistant or grader duties would get full teacher rights. | Teaching-assignment roles narrow the Teacher role per offering. |
| 22 | Login storms at sitting start could exhaust memory with Argon2id. | Bounded hashing pool, rate limits before hashing, cheap HMAC verification for exam credentials (ADR-011). |

### 3.4 Unnecessary complexity avoided

Deliberately not in the design, each with a stated condition for revisiting it:

| Not included | Revisit when |
|---|---|
| Microservices, separate databases per module | A module needs independent scaling that load tests prove the monolith cannot provide |
| Kafka or another message broker | Outbox plus BullMQ cannot keep up, measured |
| Kubernetes | The team operates enough services that a managed container platform is no longer sufficient |
| A separate identity server | Phase 6 enterprise sign-in needs features that are cheaper to buy than build |
| Event sourcing and CQRS read stores | Never planned for the cloud; the node journal (Phase 7) is the one append-only log |
| GraphQL | Not needed; REST with contracts covers all clients |
| `ltree` or closure tables for the academic tree | Subtree queries appear in slow-query logs |
| Partitioning every large table | Table sizes or load tests show need (ADR-022) |
| Hash-chained audit rows | Required by a customer or regulator; partition hashing covers archival now |
| Public-key receipt signatures | A third party needs to verify receipts offline (ADR-019) |
| Custom roles UI before Phase 6 | Schema supports them already |

Accepted complexity, with reasons: three frontends, with Vercel rewrites in production and Nginx in local development (security isolation of the Exam Player, ADR-003 and ADR-033); ClamAV (untrusted documents opened by staff, ADR-021); RLS on top of application checks (cross-tenant leaks are the worst failure, ADR-006).

---

## 4. Residual risks

| Risk | Level | Note |
|---|---|---|
| Impersonation in unsupervised remote exams | High | Software alone cannot prove identity; supervision or proctoring needed. Must be explained to institutions honestly. |
| Content copied with cameras or second devices | High | Shuffling and watermarks deter; nothing prevents it in a browser. |
| Insider leaks of exam content | Medium | Traceable through audit, not preventable. |
| Exam-day overload beyond tested levels | Medium | Load tests, quotas, staggered starts, change freezes. |
| Supply-chain compromise | Medium | Scanning, pinning, SBOM; industry-wide residual risk. |
| Students without MFA targeted by credential stuffing | Low to medium | Breached-password checks, rate limits, optional MFA. |

### 4.1 Risks introduced by the hosting decision

The three Next.js apps run on Vercel; the API, the worker and ClamAV run on Render in Frankfurt; PostgreSQL is on Neon, Redis on Render Key Value and object storage on Amazon S3 (ADR-032 to ADR-034).

| Risk | Mitigation |
|---|---|
| The Vercel rewrite adds a hop, and latency, to every answer save (browser to Vercel's edge to Frankfurt) | The rewrite runs in Vercel's CDN, not in a function, so it adds no cold start. Saves are debounced and queued, so the candidate never waits on them. The p95 save latency is measured through the real path with a load generator in East Africa. If the SLO is missed, the routing is revisited by a new ADR. |
| Cold starts of Vercel Functions on server-rendered pages, worst at the start of a sitting | The Exam Player shell is static and loads its data through `/api`, so it does not depend on a warm function. Portal functions run in `fra1`, next to the API. The API and worker run on always-on Render instances and never cold start. Start-storm load tests include the page load. |
| Socket.IO needs an extra public origin (`api.<domain>`) | Single-use socket tokens obtained over same-origin REST, never cookies; an explicit `Origin` check at the handshake; CORS only on `/socket.io/*` for the three app origins; CSP `connect-src` lists only that host. Without WebSocket, the player falls back to the REST clock (ADR-034). |
| The API host is reachable directly from the internet | REST prefixes require the edge secret. Audience comes from the path and is checked against the stored session, so a forged header or prefix grants nothing. Rate limits run in the API, behind provider DDoS protection. |
| The edge secret leaks | It grants no audience, session or permission. It is rotated quarterly; the API accepts two values during a rotation. |
| Vercel's CDN caches an authenticated response | `Cache-Control: no-store` on every API response, checked by a test on a preview deployment. |
| An API deploy reconnects every socket at once | Rolling deploys, reconnect jitter in the clients, a rate-limited token endpoint, a reconnect storm in every load test, and a change freeze during large sittings. |
| The database link crosses the internet between Render and Neon | TLS with `sslmode=verify-full`; an IP allow-list of Render's outbound addresses where the plan offers it; a Phase 0b latency gate (p95 under 5 ms). |
| Neon may not allow creating the `BYPASSRLS` roles | The Phase 0b Neon gate. The fallback (role-targeted policies) needs a superseding ADR and is never applied silently. |
| One provider's outage (Vercel, Render or Neon) stops sittings | Provider status alerts, independent nightly backups in a separate account, standard containers and PostgreSQL that can move, and the incident procedure for interrupted sittings. This remains a residual risk of using managed providers. |
| Frankfurt is far from East Africa, and the applicable law may require local storage | Frankfurt is the nearest region all four providers offer. It is confirmed against the Q2 law in Phase 0b before real data is stored; a residency requirement would trigger a new ADR. |
| Provider facts change (Fly.io's region consolidation is an example) | Facts are re-checked before contracts. Standard interfaces keep the cost of a move low. |

---

## 5. Product owner decisions

These change behaviour customers will notice, or have legal or commercial weight, so they were put to the product owner. On 2026-12-20 the product owner accepted every recommended default except where the Decision column says otherwise. The decisions are folded into the documents listed.

| # | Question | Decision | Folded into |
|---|---|---|---|
| Q1 | Product domain and host names (management, student, exam, files, nodes) | **Deferred to Phase 0b.** Host layout accepted: `manage.`, `my.`, `exam.`, `files.`, `nodes.` under one registrable domain, plus `api.` for the API and Socket.IO (ADR-034). Until a domain is bought, documents keep the `<domain>` placeholder. `files.` stays reserved; signed URLs use the S3 bucket's own host until a custom file domain is added. | All documents use `<domain>`; Vercel, Render and CSP configuration in Phase 0b |
| Q2 | Hosting region; data protection law for the first customers | **Deferred to Phase 0b.** The country of the first customers is not known yet, so the applicable law stays marked pending. The hosting providers and the initial region (Frankfurt) were decided on 2026-12-20 (ADR-032). The region is confirmed against the law in Phase 0b before any real data is stored. | [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#13-privacy-and-data-protection), [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md#adr-032-production-hosting-vercel-for-the-frontends-render-for-the-api-and-worker-managed-data-services), [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md#8-risks) |
| Q3 | Retention defaults | Accepted: results and answers 7 years after the academic year; attempt events 2 years; audit 7 years; proctoring media 90 days | [DATABASE_DESIGN.md](DATABASE_DESIGN.md#102-retention-defaults-configurable-per-institution), [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#12-audit-logging) |
| Q4 | Default closing policy and network grace | Accepted: `HARD_CLOSE`, 10 seconds grace, both configurable per exam | [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#53-deadline), [DATABASE_DESIGN.md](DATABASE_DESIGN.md#57-exams) |
| Q5 | How exam-only candidates see published results | **Changed by the product owner:** they view published results with their credential for 30 days after publication. Sign-in to start an attempt still closes at window close plus 24 hours; after that the credential opens only a read-only results session (ADR-031). | [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#63-individual-credentials), [DATABASE_DESIGN.md](DATABASE_DESIGN.md#58-distribution), [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#45-candidate-authentication), [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md#66-exam-candidates-candidate-session), [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md#adr-031-two-scopes-for-individual-exam-credentials) |
| Q6 | Self-registration through shared links | Accepted: not supported; candidates must be on the roster | [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#73-shared-link-and-access-code) |
| Q7 | Institution activation after approval | Accepted: manual Super Admin step after approval | [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#71-institution-onboarding) |
| Q8 | Must an admin approve before teachers publish exams or results? | Accepted: no by default; institution setting to require it in Phase 5 | [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md#52-institution) |
| Q9 | Students without email | Accepted: institution-managed accounts with generated usernames and one-time setup codes | [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#44-account-flows) |
| Q10 | Emergency break-glass with a second Super Admin, institution notified | Accepted: allowed, audited | [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md#7-institutional-boundaries) |
| Q11 | Languages for the first release | Accepted: English first; all strings in catalogues from day one | [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#13-frontend-architecture) |
| Q12 | Password minimum lengths | Accepted: 12 for staff and admins, 8 for students, institution can raise | [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#41-passwords) |
| Q13 | Appeal window | Accepted: 7 days after publication, institution setting | [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#134-appeals) |
| Q14 | Supervisors in Phase 5 | Accepted: Exam Supervisor role in Phase 5 with monitoring only | [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md#37-phase-5-grading-monitoring-and-reporting) |

Deferred to Phase 0b: the domain name (Q1, when bought) and the first customers' country (Q2), so the applicable data protection law can be named in [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#13-privacy-and-data-protection). Neither blocks Phase 0b from starting. The domain is needed before the first staging deploy on custom hosts, and the country before any real data is stored.

Hybrid-specific questions are listed in [HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md#18-open-questions) and can wait until Phase 7.

---

## 6. Next step

ADR-001 to ADR-034 are `Accepted`, except ADR-009, which is `Superseded by ADR-033`. When this pull request is approved and merged, Phase 0b (engineering foundation, see [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md#32-phase-0b-engineering-foundation)) can start on its own branch.
