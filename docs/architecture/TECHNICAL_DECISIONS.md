# Technical Decisions

This file is the project's decision log. Every significant decision is recorded here as an Architecture Decision Record (ADR), in the same pull request as the change it governs.

## How to use this file

- **New ADR:** append it with the next number. Never renumber.
- **Status:** `Proposed` (under review), `Accepted`, `Superseded by ADR-NNN`, `Rejected`, `Deprecated`.
- **Changing a decision:** add a new ADR that supersedes the old one, and update the old one's status line only. The reasoning of past decisions stays readable.
- **Stack changes:** any change to the stack listed in [../../AGENTS.md](../../AGENTS.md) requires an ADR here first.

Template:

```markdown
## ADR-NNN: Title

- Status: Proposed | Accepted | Superseded by ADR-NNN
- Date: YYYY-MM-DD
- Context: the problem and the forces at play
- Decision: what we do
- Alternatives considered: what else, and why not
- Consequences: what becomes easier, harder, or must be watched
```

ADR-001 to ADR-030 were proposed in Phase 0a on 2026-12-19 and accepted by the product owner on 2026-12-20 together with the decisions in [ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW.md#5-product-owner-decisions). ADR-031 records one of those decisions. ADR-032 to ADR-034 record the production hosting decision made by the product owner on 2026-12-20; ADR-033 supersedes ADR-009. ADR-035 records the frontend-first decision made by the product owner on 2026-12-21.

## Index

| ADR | Title | Status |
|---|---|---|
| 001 | Modular monolith | Accepted |
| 002 | pnpm workspaces and Turborepo | Accepted |
| 003 | Three separately deployable Next.js frontends | Accepted |
| 004 | NestJS API and a worker that reuses the API's modules | Accepted |
| 005 | PostgreSQL 16 with Prisma and raw SQL migrations | Accepted |
| 006 | Tenant isolation with RLS, transaction-local settings and composite foreign keys | Accepted |
| 007 | Application-generated UUIDv7 primary keys | Accepted |
| 008 | Server-side sessions instead of JWTs or an external identity provider | Accepted |
| 009 | Same-origin API through Nginx, one host-only cookie per app | Superseded by ADR-033 |
| 010 | Launch tokens to hand off from the Student Portal to the Exam Player | Accepted |
| 011 | HMAC-SHA256 with a server pepper for exam credentials | Accepted |
| 012 | Zod contracts as the single source of API shapes | Accepted |
| 013 | Transactional outbox and BullMQ for side effects | Accepted |
| 014 | REST for answer saves, Socket.IO only for push | Accepted |
| 015 | Auto-submission by delayed jobs plus a database sweeper | Accepted |
| 016 | A question version on every save; answer keys in their own table | Accepted |
| 017 | Draft and published exam versions enforced by database triggers | Accepted |
| 018 | Derived "scheduled, active, completed" exam states | Accepted |
| 019 | HMAC-signed submission receipts | Accepted |
| 020 | Rich text stored as structured JSON | Accepted |
| 021 | Malware scanning of uploads with ClamAV | Accepted |
| 022 | Partition only audit logs and attempt events at first | Accepted |
| 023 | Audit logs in PostgreSQL, written in the same transaction | Accepted |
| 024 | One candidate model for registered students and exam-only candidates | Accepted |
| 025 | Configurable organizational unit types with an adjacency-list tree | Accepted |
| 026 | PostgreSQL enum types for status fields | Accepted |
| 027 | No tenant data access for platform admins without break-glass approval | Accepted |
| 028 | Integration tests against real PostgreSQL as the runtime role | Accepted |
| 029 | Observability with OpenTelemetry, Prometheus, Grafana and Sentry | Accepted |
| 030 | TypeScript for local nodes unless a spike proves Go necessary | Accepted |
| 031 | Two scopes for individual exam credentials | Accepted |
| 032 | Production hosting: Vercel for the frontends, Render for the API and worker, managed data services | Accepted |
| 033 | Same-origin API through Vercel rewrites with per-audience API paths | Accepted |
| 034 | Socket.IO on the API origin with single-use socket tokens | Accepted |
| 035 | Frontend-first with contracts and a development-only mock API | Accepted |

---

## ADR-001: Modular monolith

- Status: Accepted
- Date: 2026-12-19
- Context: The product has many domains (institutions, academics, exams, delivery, grading) that must change together during early development, run in strongly consistent transactions (publishing, submission, grading), and be operated by a small team.
- Decision: One NestJS application (`apps/api`) organized as modules with explicit table ownership and public service interfaces, plus one worker process. Module boundaries are enforced by lint rules. See [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#5-backend-modules).
- Alternatives considered: Microservices (independent scaling and deploys, but distributed transactions, network failure modes and operational cost far beyond current needs); a single unstructured application (fast at first, unmaintainable later).
- Consequences: Simple deployment and transactions. Discipline is needed to keep boundaries; the lint rules and code review carry that. A module can be extracted later if a measured need appears, because it already owns its tables and exposes services.

## ADR-002: pnpm workspaces and Turborepo

- Status: Accepted
- Date: 2026-12-19
- Context: Five apps and four shared packages need shared types, consistent tooling and fast CI.
- Decision: pnpm workspaces for dependency management (strict, disk-efficient, reliable lockfile) and Turborepo for task orchestration and caching.
- Alternatives considered: npm or Yarn workspaces (looser hoisting, slower); Nx (more features, more configuration and conventions than needed).
- Consequences: One repository, one lockfile, one CI. Remote caching can be added later.

## ADR-003: Three separately deployable Next.js frontends

- Status: Accepted
- Date: 2026-12-19
- Context: Management, student and exam-taking experiences have different users, security needs and performance budgets. The exam player must stay small and isolated.
- Decision: `apps/management`, `apps/student`, `apps/exam-player`, all Next.js App Router, sharing `packages/ui` and `packages/contracts`, each on its own host with its own session cookie and CSP.
- Alternatives considered: One Next.js app with route groups (simpler builds, but one bundle graph, one origin and one cookie jar for very different trust levels); a non-Next SPA for the player (smaller, but a second frontend stack).
- Consequences: Three deploy targets. Code is shared through packages, not duplicated. The player can be frozen during exam periods.

## ADR-004: NestJS API and a worker that reuses the API's modules

- Status: Accepted
- Date: 2026-12-19
- Context: Background jobs (grading, auto-submission, imports, reports) must use exactly the same business rules as the API. The stack names a separate `apps/worker`.
- Decision: `apps/api` exposes its module classes through a workspace package entry (`@oes/api`). `apps/worker` is a thin NestJS application that imports those modules and registers BullMQ processors. Business logic exists once.
- Alternatives considered: A single process with a worker mode flag (simplest, but deviates from the agreed app layout); a separate `packages/domain` package holding all modules (clean, but moves the API's core out of the API and complicates Nest module wiring).
- Consequences: The worker is built from the same source as the API and deployed separately. Processors must not contain business rules beyond orchestration.

## ADR-005: PostgreSQL 16 with Prisma and raw SQL migrations

- Status: Accepted
- Date: 2026-12-19
- Context: The data is relational, integrity-critical and needs RLS, triggers, exclusion constraints, partial indexes and partitioning.
- Decision: PostgreSQL 16 as the source of truth. Prisma for schema, migrations and typed queries. Raw SQL inside Prisma migrations for everything Prisma does not model (RLS, triggers, exclusion constraints, `NULLS NOT DISTINCT` indexes, partitions, grants).
- Alternatives considered: Drizzle or Kysely (closer to SQL, but Prisma is the stated stack and well known to the team); TypeORM (weaker typing, known migration issues).
- Consequences: Typed data access with real database guarantees. Raw SQL migrations must be reviewed carefully; CI checks RLS coverage and runs migrations on a fresh database.

## ADR-006: Tenant isolation with RLS, transaction-local settings and composite foreign keys

- Status: Accepted
- Date: 2026-12-19
- Context: Cross-tenant leaks are the most damaging failure for a multi-tenant exam platform. Application checks alone fail when one query forgets a filter.
- Decision: Shared schema with `institution_id` on every tenant table; RLS with `FORCE ROW LEVEL SECURITY`; the API sets `app.institution_id` with `set_config(..., true)` at the start of every transaction from the server-resolved membership; composite `(institution_id, id)` foreign keys; four `SECURITY DEFINER` resolver functions for pre-tenant lookups. See [DATABASE_DESIGN.md](DATABASE_DESIGN.md#3-tenant-isolation-in-the-database).
- Alternatives considered: Schema per tenant (strong isolation, but migrations and connection pooling across hundreds of schemas are painful); database per tenant (strongest, operationally expensive at this stage); application-only filtering (single point of failure).
- Consequences: Defense in depth with fail-closed behaviour. Every data access must go through the tenant transaction helper; RLS adds a small query cost; tests must connect as the runtime role to be meaningful.

## ADR-007: Application-generated UUIDv7 primary keys

- Status: Accepted
- Date: 2026-12-19
- Context: IDs appear in URLs and must not reveal counts; inserts at exam scale need index locality. PostgreSQL 16 has no built-in UUIDv7.
- Decision: UUIDv7 generated in the application for every primary key.
- Alternatives considered: Bigint sequences (compact, but enumerable and awkward across tenants and future nodes); UUIDv4 (random index writes); generating v7 in a SQL function (possible, but keeping it in one place in TypeScript is simpler).
- Consequences: Time-ordered, globally unique IDs, usable by local nodes in Phase 7. IDs are not secrets; access is always checked.

## ADR-008: Server-side sessions instead of JWTs or an external identity provider

- Status: Accepted
- Date: 2026-12-19
- Context: We need instant revocation, per-app session audiences, step-up MFA and a small attack surface.
- Decision: Opaque 256-bit tokens in host-only `HttpOnly` cookies, stored hashed in PostgreSQL and cached briefly in Redis. Authentication, MFA and sessions are implemented in the identity module with standard libraries (Argon2id, TOTP).
- Alternatives considered: JWT access and refresh tokens (stateless, but revocation is hard and tokens leak into logs and storage); Keycloak or another identity server (feature-rich, but another critical service to run and integrate before Phase 6). Enterprise SSO (SAML or OpenID Connect) is added per institution in Phase 6 on top of these sessions.
- Consequences: Revocation takes effect within one request. The identity module must be carefully tested (it is in the mandatory categories).

## ADR-009: Same-origin API through Nginx, one host-only cookie per app

- Status: Superseded by ADR-033
- Date: 2026-12-19
- Context: Three frontends call one API. Cross-origin calls need CORS and looser cookies; shared cookies across apps would mix trust levels.
- Decision: Nginx routes `/api` and `/socket.io` on each app host to the API. Each app has its own `__Host-` cookie; the API accepts only the cookie type for the audience that Nginx maps from the host.
- Alternatives considered: A separate `api.<domain>` with CORS and domain-wide cookies (simpler routing, weaker isolation, CORS configuration risk).
- Consequences: CORS stays closed; cookies never cross apps. Local development needs Nginx (included in Docker Compose).

## ADR-010: Launch tokens to hand off from the Student Portal to the Exam Player

- Status: Accepted
- Date: 2026-12-19
- Context: Registered students sign in on the Student Portal but take exams in the Exam Player on another host with its own cookie.
- Decision: The portal requests a 60-second, single-use launch token bound to the user session and assignment, stored hashed in Redis and consumed atomically. The player exchanges it for a candidate session. The token travels in the URL fragment so it is not sent to servers or logs.
- Alternatives considered: Sharing the portal session with the player (breaks isolation); a second login in the player (worse experience).
- Consequences: Redis holds a short-lived coordination value. If Redis is down, launching fails closed and the student retries; no data is lost.

## ADR-011: HMAC-SHA256 with a server pepper for exam credentials

- Status: Accepted
- Date: 2026-12-19
- Context: Individual credentials and access codes must be hashed at rest. Hundreds of candidates sign in within minutes. The secrets are machine-generated with high entropy, unlike user passwords.
- Decision: Credentials are a public lookup ID plus a 60-bit secret; the server stores `HMAC-SHA256(pepper[key_id], secret)` and compares in constant time. The pepper lives in the secret store, versioned for rotation. Rate limits per lookup ID make online guessing useless.
- Alternatives considered: Argon2id (right for low-entropy passwords; unnecessary cost for 60-bit random secrets at sign-in peaks); storing secrets encrypted (allows retrieval, which we do not want).
- Consequences: Fast verification at peak load. A database leak alone does not reveal credentials; a database plus pepper leak would allow offline guessing, which is why attempt access closes soon after the sitting; the longer results access (ADR-031) only exposes the candidate's own published results, read-only. Node packages in Phase 7 use Argon2id verifiers instead (see [HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md#73-credential-verifiers)).

## ADR-012: Zod contracts as the single source of API shapes

- Status: Accepted
- Date: 2026-12-19
- Context: Three frontends, an API and a worker must agree on shapes; validation must happen on the server.
- Decision: All request and response shapes are Zod schemas in `packages/contracts`, together with endpoint metadata (method, path, permission). The API validates input and serializes output through them; OpenAPI 3.1 is generated; frontends import types and schemas.
- Alternatives considered: Class-validator DTOs with Swagger decorators (duplicated types on the frontend); OpenAPI-first with code generation (more tooling, weaker runtime validation story in TypeScript).
- Consequences: One definition per shape. Output stripping prevents accidental field leaks. Contract changes are reviewed like code.

## ADR-013: Transactional outbox and BullMQ for side effects

- Status: Accepted
- Date: 2026-12-19
- Context: Emails, grading jobs, deadline jobs and real-time pushes must happen if and only if the business change committed.
- Decision: Services insert `outbox_events` in the same transaction; a relay in the worker dispatches them to BullMQ queues or Socket.IO. Consumers are idempotent.
- Alternatives considered: Enqueueing directly after commit (lost on crash between commit and enqueue); Kafka or another broker (more infrastructure than needed).
- Consequences: At-least-once delivery with simple infrastructure. Consumers must tolerate duplicates.

## ADR-014: REST for answer saves, Socket.IO only for push

- Status: Accepted
- Date: 2026-12-19
- Context: Answer saving must be reliable, idempotent, observable and rate-limited. Live updates (timer changes, monitoring) need push.
- Decision: Saves are idempotent REST calls with mutation IDs and revisions. Socket.IO (with the Redis adapter) carries server-to-client messages and dashboard updates only.
- Alternatives considered: Saving over WebSocket messages (fewer round trips, but custom acknowledgements, harder retries, tracing and load balancing).
- Consequences: Standard HTTP tooling for the critical path. Slightly more overhead per save, measured in load tests.

## ADR-015: Auto-submission by delayed jobs plus a database sweeper

- Status: Accepted
- Date: 2026-12-19
- Context: Attempts must be submitted at their deadline even when the browser is gone, and Redis is not authoritative.
- Decision: A delayed BullMQ job per attempt for punctuality, plus a sweeper every minute that submits any overdue attempt found in PostgreSQL. Both call the same idempotent submission service.
- Alternatives considered: Jobs only (lost jobs leave attempts open); sweeper only (up to a minute late for everyone).
- Consequences: Punctual in normal operation, correct in failure. The sweeper uses an advisory lock so only one instance runs.

## ADR-016: A question version on every save; answer keys in their own table

- Status: Accepted
- Date: 2026-12-19
- Context: Published exams must never change when a teacher edits a question; answer keys must never reach candidates.
- Decision: Every save creates an immutable `question_versions` row (deduplicated by content hash). Correctness lives only in `question_answer_keys`, which candidate-facing code never reads.
- Alternatives considered: Editable drafts with explicit "finalize" (fewer versions, but more states and mistakes); keys inside options (`is_correct`) (convenient, easy to leak through a careless query).
- Consequences: More rows, all small. Leaking keys requires deliberately joining a separate table, which the delivery projection never does and tests check.

## ADR-017: Draft and published exam versions enforced by database triggers

- Status: Accepted
- Date: 2026-12-19
- Context: "Published exam versions are immutable" must hold even against bugs and manual SQL.
- Decision: An exam has at most one `DRAFT` version; publishing turns it into an immutable `PUBLISHED` version. Triggers block changes to published versions and their sections, items and policies. Changes go through controlled revisions (new version). Attempts reference the exact version.
- Alternatives considered: Snapshotting published content into JSON (simple reads, but loses relational integrity and duplicates question data); application-only checks.
- Consequences: The database guarantees immutability. Fixing a wrong key after publication uses grading corrections, not edits.

## ADR-018: Derived "scheduled, active, completed" exam states

- Status: Accepted
- Date: 2026-12-19
- Context: The specification lists draft, published, scheduled, active, completed and archived. Storing time-based states requires jobs to flip them and can go stale.
- Decision: Store only `DRAFT`, `PUBLISHED`, `ARCHIVED`, `CANCELLED`. Compute "Scheduled", "Active" and "Completed" from sittings and server time when reading.
- Alternatives considered: Stored states updated by scheduled jobs (can drift, extra writes).
- Consequences: Always correct; queries for "active now" use indexed window columns.

## ADR-019: HMAC-signed submission receipts

- Status: Accepted
- Date: 2026-12-19
- Context: Receipts must be verifiable and tamper-evident.
- Decision: The receipt payload includes a SHA-256 digest of the final answers and is signed with HMAC-SHA256 under a versioned server key. Verification is an API operation available to staff and the candidate.
- Alternatives considered: Public-key signatures (third parties could verify offline, but key management is heavier and no such third party exists yet).
- Consequences: Simple and strong within the platform. Can move to Ed25519 later (keys are versioned) if offline verification becomes a requirement.

## ADR-020: Rich text stored as structured JSON

- Status: Accepted
- Date: 2026-12-19
- Context: Question stems, options, instructions and feedback need formatting, images and math, without XSS risk.
- Decision: Store a ProseMirror-style JSON document validated against a node whitelist; render it with React components in all apps; math via KaTeX in strict mode.
- Alternatives considered: Sanitized HTML (sanitizer bypasses are a recurring vulnerability class); Markdown (weaker structure for tables and media).
- Consequences: Safe rendering and a portable format. Import from Word or HTML needs converters (Phase 3 scope decision).

## ADR-021: Malware scanning of uploads with ClamAV

- Status: Accepted
- Date: 2026-12-19
- Context: Institution documents and attachments are uploaded by external parties and later opened by staff on their own computers.
- Decision: Uploaded files stay unavailable until the worker has sniffed their type, re-encoded images and scanned them with a ClamAV container.
- Alternatives considered: No scanning (unacceptable for documents opened by Super Admins); a commercial scanning API (sends files to a third party).
- Consequences: One more container (documented reason: untrusted files reach staff). Uploads become available a few seconds after upload.

## ADR-022: Partition only audit logs and attempt events at first

- Status: Accepted
- Date: 2026-12-19
- Context: Some tables grow fast; partitioning complicates unique constraints and foreign keys.
- Decision: Monthly range partitions for `audit_logs` and `attempt_events` (append-only, time-queried, retention by age). Other tables stay unpartitioned until measurements say otherwise.
- Alternatives considered: Partition everything large up front (complexity without evidence); partition nothing (painful retention later for the two fastest-growing tables).
- Consequences: Cheap retention for the two largest tables; revisit with load-test and production numbers.

## ADR-023: Audit logs in PostgreSQL, written in the same transaction

- Status: Accepted
- Date: 2026-12-19
- Context: Every privileged or state-changing action needs an audit record that cannot be lost or skipped.
- Decision: `AuditWriter` inserts into `audit_logs` within the business transaction. The runtime role can only insert and read. Partitions are exported and hashed for archival.
- Alternatives considered: Logging pipeline or external audit service (can lose events on failure, eventual consistency); hash-chained rows (stronger tamper evidence, but serializes writes per tenant).
- Consequences: No action without its audit row. Hash chaining can be added on exported partitions without affecting write throughput.

## ADR-024: One candidate model for registered students and exam-only candidates

- Status: Accepted
- Date: 2026-12-19
- Context: Product decision: both access methods share one exam engine, grading and results system.
- Decision: `exam_candidates` represents both kinds; registered students link to their student profile. Assignments, attempts, results and receipts reference candidates only.
- Alternatives considered: Separate guest tables and flows (duplicated engine logic, explicitly ruled out).
- Consequences: One code path for delivery and grading. Candidate sign-in has several methods but always produces the same candidate session.

## ADR-025: Configurable organizational unit types with an adjacency-list tree

- Status: Accepted
- Date: 2026-12-19
- Context: Schools and universities use different hierarchies; nothing may hardcode "grade" or "department".
- Decision: Institutions define unit types and allowed parent types; units form a tree with `parent_id`, depth limit 8, validated by triggers; subtree queries use recursive CTEs.
- Alternatives considered: `ltree` paths or closure tables (faster deep queries, more maintenance; trees here have hundreds of nodes at most); fixed hierarchy levels (ruled out by product decision).
- Consequences: Any structure fits. Revisit only if subtree queries show up in slow query logs.

## ADR-026: PostgreSQL enum types for status fields

- Status: Accepted
- Date: 2026-12-19
- Context: Status fields drive state machines and must be validated.
- Decision: Prisma enums mapped to PostgreSQL enum types. Values may be added; never removed or renamed in place (a new value plus a data migration instead).
- Alternatives considered: Text with check constraints (easier to change, weaker typing in Prisma).
- Consequences: Strong typing end to end; adding values needs a migration.

## ADR-027: No tenant data access for platform admins without break-glass approval

- Status: Accepted
- Date: 2026-12-19
- Context: Institutions entrust exam content and student data to the platform. A compromised or careless platform account should not expose them.
- Decision: Platform roles carry no institution permissions. Support access to tenant data requires a time-limited, read-only grant approved by an Institution Admin (or a second Super Admin in an emergency, with notification), fully audited and visible to the institution.
- Alternatives considered: Super Admin can see everything (simpler support, higher trust demand and blast radius).
- Consequences: Support workflows are slower; trust and compliance posture are stronger.

## ADR-028: Integration tests against real PostgreSQL as the runtime role

- Status: Accepted
- Date: 2026-12-19
- Context: RLS, triggers, constraints and concurrency cannot be verified with mocks or SQLite.
- Decision: Vitest integration tests start PostgreSQL 16 and Redis with Testcontainers, apply all migrations, and connect as `app_runtime`. Every suite seeds two institutions.
- Alternatives considered: Mocked repositories (miss the most important failures); a shared test database (flaky, order-dependent).
- Consequences: Slower than unit tests but meaningful. CI runs them on every commit; Docker is required locally.

## ADR-029: Observability with OpenTelemetry, Prometheus, Grafana and Sentry

- Status: Accepted
- Date: 2026-12-19
- Context: Exam-day problems must be visible within seconds and traceable across API, worker and jobs.
- Decision: OpenTelemetry traces (propagated into jobs), Prometheus metrics, Grafana dashboards and alerts, Sentry for errors with personal data scrubbing.
- Alternatives considered: A single commercial APM (simpler, vendor lock-in and data sharing).
- Consequences: Several components to run; standard and portable. Logs never contain answers, keys or secrets.

## ADR-030: TypeScript for local nodes unless a spike proves Go necessary

- Status: Accepted
- Date: 2026-12-19
- Context: Phase 7 local nodes need the same delivery rules as the cloud. The specification allows Go if justified.
- Decision: Default to TypeScript, reusing delivery-core and the Exam Player build. Run a Phase 7 spike against target node hardware; adopt Go only if TypeScript misses the targets and the cost of maintaining rules in two languages is justified, recorded in a new ADR.
- Alternatives considered: Go from the start (small binaries, low memory; duplicated delivery logic).
- Consequences: One implementation of delivery rules unless evidence says otherwise.

## ADR-031: Two scopes for individual exam credentials

- Status: Accepted
- Date: 2026-12-20
- Context: Exam-only candidates have no portal account. The product owner decided (Q5) that they view published results with their credential for 30 days after publication, while sign-in to take the exam must still close soon after the sitting.
- Decision: An individual credential has two scopes. Attempt scope: sign in to start or resume an attempt until the assignment's effective window close plus 24 hours (`exam_access_tokens.attempt_access_expires_at`). Results scope: after that, the same credential opens a read-only candidate session (`candidate_sessions.scope = RESULTS`, idle 30 min, absolute 2 h) that can only read the candidate's own published results and receipts, while a non-withdrawn publication covers the assignment and is less than 30 days old. Revocation ends both scopes. Candidates who used a shared link get results through the institution unless issued individual credentials. See [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#63-individual-credentials).
- Alternatives considered: One expiry for both purposes (either the exam stays enterable for weeks, or results are unreachable); emailing a separate results link (needs an email address, which exam-only candidates often do not have); a second results-only code (more slips to print and lose).
- Consequences: Credential slips must be kept by candidates for a month. Results-scope sign-ins go through the same rate limits as attempt sign-ins. The results-scope session must be tested to refuse every attempt and answer endpoint.

## ADR-032: Production hosting: Vercel for the frontends, Render for the API and worker, managed data services

- Status: Accepted
- Date: 2026-12-20
- Context: A small team needs production hosting without running servers, Nginx, PgBouncer or backups itself. The constraints come from the rest of the design:
  - the API holds long-lived Socket.IO connections;
  - the worker must run continuously, because the deadline sweeper, the delayed auto-submission jobs and the outbox relay cannot wait for a cold start ([EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#53-deadline), ADR-013, ADR-015), so nothing that sleeps, scales to zero or caps run time can host it;
  - PostgreSQL must support the RLS model, the triggers, `citext`, `btree_gist` and the four database roles in [DATABASE_DESIGN.md](DATABASE_DESIGN.md#31-database-roles), two of which have `BYPASSRLS`;
  - uploads use presigned POST with a content-length range ([SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#11-files-and-object-storage));
  - the first customers are expected in or near East Africa; the exact country and its law are deferred (Q2).

  The product owner chose Vercel for the three Next.js apps and asked for one container host and managed data services. Provider facts below come from provider documentation and community reports checked on 2026-12-20. They change often and are re-checked before any contract is signed.
- Decision:
  - **Frontends:** `apps/management`, `apps/student` and `apps/exam-player` each deploy as a Vercel project, with the functions region set to Frankfurt (`fra1`). Vercel Functions only render pages and forward requests to the API (ADR-033). They hold no business logic and never import `@oes/db` or a Redis client; an ESLint rule in the three apps enforces this.
  - **Container host: Render, region Frankfurt.** The API is a Web Service on `api.<domain>` (2 or more instances). The worker is a Background Worker (always on, no inbound traffic; the deadline sweeper still takes its advisory lock). ClamAV (`clamd`) runs as a Private Service next to the worker, with no public ingress and reachable only on the private network; it is the container-host form of a sidecar. The OpenTelemetry collector is also a Private Service. Only paid instance types are used, because free web services sleep when idle.
  - **PostgreSQL 16: Neon,** AWS `eu-central-1` (Frankfurt). Production compute has scale-to-zero disabled. The API and worker connect through Neon's built-in PgBouncer pooler in transaction mode (compatible with the transaction-local tenant settings of ADR-006), with `sslmode=verify-full`, and through an IP allow-list of Render's outbound addresses where the Neon plan offers it. Migrations use a direct, unpooled connection as `app_owner`.
  - **Redis: Render Key Value** (Valkey, Redis-compatible), Frankfurt, on a paid plan with disk persistence on and `maxmemory-policy noeviction`, which BullMQ requires. It is reachable only on Render's private network.
  - **Object storage: Amazon S3,** `eu-central-1`, with Block Public Access on, server-side encryption, one bucket per environment, and separate IAM users for the API and the worker scoped to that bucket.
  - **Region:** Frankfurt is the closest region that all four chosen providers offer. It is confirmed in Phase 0b, against the transfer rules of the law named under Q2, before any real data is stored.

  **Container host comparison**

  | Criterion | Railway | Render | Fly.io |
  |---|---|---|---|
  | Always-on containers | Yes | Yes on paid instances (free web services sleep after 15 idle minutes) | Yes, with machine auto-stop disabled and a minimum kept running |
  | WebSockets with no connection time limit | Supported; no documented lifetime limit | Supported on web services; no documented lifetime limit; connections drop when instances are replaced during a deploy | Supported; no documented lifetime limit |
  | Background workers | Any service without a public domain | Dedicated Background Worker service type | Process groups or a separate app |
  | Private networking to the database | Private network between services | Private network per region (reaches Render Key Value and Render Postgres); Neon is reached over TLS | WireGuard private network; Fly Managed Postgres only in some regions |
  | Cost for a small team | Usage-based (CPU and memory per second) plus a plan fee | Fixed price per instance (Starter from USD 7 per month, 0.5 CPU, 512 MB); predictable | Usage-based per machine; cheapest at very small sizes |
  | Regions near East Africa | Amsterdam is nearest; also US and Singapore | Frankfurt is nearest; also US and Singapore | Johannesburg today, but Fly's announced region consolidation maps Johannesburg into Frankfurt, and Managed Postgres is not offered in Johannesburg |

  **Why Render.** Every option ends up in Europe for this workload: Fly's Johannesburg region is being consolidated into Frankfurt and has no managed database. Running the API in Johannesburg against a database in Europe would also add a cross-continent round trip to every query, and an answer save runs several queries. Render's Frankfurt region sits in the same metro as Vercel's `fra1`, Neon `eu-central-1` and S3 `eu-central-1`. Render has a first-class always-on worker type, a private network shared with its managed Key Value, and fixed instance prices a small team can budget. Railway was a close second; its nearest region (Amsterdam) would put every database query across a border to Frankfurt, and its usage-based pricing is harder to predict on exam days.

  **PostgreSQL comparison**

  | Criterion | Render Postgres | Neon | Supabase | Amazon RDS |
  |---|---|---|---|---|
  | RLS and triggers | Yes | Yes | Yes | Yes |
  | `citext`, `btree_gist` | Yes (documented) | Yes | Yes | Yes |
  | Roles with `BYPASSRLS` (`app_routing`, `app_platform_reader`) | Reported not grantable: the owner role has neither `SUPERUSER` nor `BYPASSRLS` (community report) | `neon_superuser` carries `BYPASSRLS` in projects created after 2023-08-15; still to be proven by the Phase 0b gate below | Not verified | Not documented for `rds_superuser`; not verified |
  | Private networking from Render | Yes | No (TLS over the internet, IP allow-list) | No | No |
  | Point-in-time restore | Paid plans | Yes (window depends on plan) | Paid add-on | Yes |
  | Preview environments | One instance per preview | Copy-on-write branch per pull request | Branching (paid) | Snapshot restore (slow) |
  | Fit | Simplest network path, but reportedly fails the role requirement | Meets the requirements; branches suit preview environments | Brings auth, storage and auto-generated APIs we do not use, and an exposed REST surface to lock down | Strongest operations, but VPC, IAM and parameter groups are a lot of setup for a small team |

  **Phase 0b gate for Neon.** The first migration runs on a Neon branch and must succeed as written: create the four roles (including `BYPASSRLS` on `app_routing` and `app_platform_reader`), the extensions, `FORCE ROW LEVEL SECURITY`, the resolver functions and the immutability triggers. It must also show a p95 under 5 ms for a primary-key query from a Render Frankfurt instance. If role creation fails, the fallback is role-targeted policies (`CREATE POLICY ... FOR SELECT TO app_routing USING (true)` on the few tables the resolvers read, and the same for `app_platform_reader` on `audit_logs` and the `reporting_*` views), combined with the existing narrow grants. That gives the same reach without `BYPASSRLS`. It is adopted only through a superseding ADR and a DATABASE_DESIGN.md update, never silently.

  **Redis comparison:** Render Key Value (chosen: private network, same region, persistence on paid plans, `noeviction` configurable, fixed price); Upstash (per-command pricing, and BullMQ's polling and blocking commands generate a constant command volume, so cost is hard to predict; reached over the internet); Redis Cloud (solid, but another vendor reached over the internet from Render).

  **Object storage comparison:** Amazon S3 (chosen: presigned POST policies with `content-length-range`, mature IAM, versioning, same metro); Cloudflare R2 (no egress fees, but presigned POST is not supported, so the server-enforced size range would be lost); MinIO on a Render disk (we would own durability, replication and backups).
- Alternatives considered: Docker on self-managed VMs behind Nginx, as first sketched (most control, but the team would run TLS, patching, backups and failover); Kubernetes (see [ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW.md#34-unnecessary-complexity-avoided)); Vercel Functions for the API (rejected: no long-lived WebSockets, execution time limits, and nothing there can run the worker continuously).
- Consequences:
  - There is no Nginx in production. Routing moves to Vercel rewrites (ADR-033). Request limits rely on the API's Redis rate limits plus the providers' edge protection.
  - Phase 7 node mutual TLS needs a TLS terminator that verifies client certificates. Render's load balancer terminates TLS itself, so the termination point for `nodes.<domain>` is decided in Phase 7 ([HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md#5-node-registration-and-authentication)).
  - The database is reached over the internet. TLS with full verification and the IP allow-list are mandatory, and the latency budget is measured.
  - There are four infrastructure vendors (Vercel, Render, Neon, AWS), so four entries in the subprocessor list and four data processing agreements, each checked against the Q2 law.
  - Lock-in stays low: standard containers, standard PostgreSQL and the S3 API.
  - Local development is unchanged (Docker Compose with Nginx, PostgreSQL, Redis, MinIO, Mailpit and ClamAV), so local and production differ only in routing.

## ADR-033: Same-origin API through Vercel rewrites with per-audience API paths

- Status: Accepted
- Date: 2026-12-20
- Supersedes: ADR-009
- Context: ADR-009 had Nginx route `/api` on each app host to the API and set `X-App-Audience` from the `Host` header. On Vercel (ADR-032) there is no Nginx. A Vercel rewrite to an external origin forwards the browser's request, including its headers, from Vercel's network to the API. The API host is public, because it is the rewrite target and it serves Socket.IO (ADR-034). So any audience header could be sent by anyone who calls `api.<domain>` directly. Same-origin REST calls and one host-only cookie per app must keep working.
- Decision:
  1. **Rewrite.** Each Vercel project rewrites `/api/:path*` to `https://api.<domain>/{aud}/api/:path*`. `{aud}` is fixed per project: `m` (management), `s` (student) or `x` (exam player). The browser only ever calls its own origin, so REST stays same-origin and CORS stays closed for REST.
  2. **How the cookie reaches the API.** The browser sends the host-only cookie (for example `__Host-oes_m`) with requests to `https://manage.<domain>/api/...`, because that is the page's own origin. The rewrite is a server-side proxy: Vercel forwards the `Cookie` header unchanged to the API. The API's `Set-Cookie` (no `Domain` attribute, `__Host-` prefix) comes back through the proxy, and the browser stores it for `manage.<domain>`, the URL it requested. The browser never sends cookies to `api.<domain>`. Every API response carries `Cache-Control: no-store`, so Vercel's CDN never caches an authenticated response.
  3. **Audience from the path, checked against the session.** The API mounts each audience's controllers only under its prefix (management routes do not exist under `/x`). Under each prefix it reads only that audience's cookie name, and accepts only sessions whose stored audience matches. The prefix is therefore a selector, not a credential. Choosing another prefix with a stolen cookie fails with `401`, because the server-side session record names its audience. There is no secret that would let anyone assert an audience.
  4. **CSRF.** The `Origin` check compares the browser's `Origin` header (forwarded by the rewrite) with the configured origin for the prefix's audience. It is never derived from `Host` or `X-Forwarded-Host`.
  5. **Proxy secret, for defence in depth only.** Each Vercel project adds an `X-Edge-Secret` request header on the rewrite, using Vercel's documented header transform with `set`, which overwrites any value a client sent. The value comes from an environment variable. REST prefixes reject requests without a valid secret with `404`, so direct internet calls to `api.<domain>` reach only `/socket.io` and the health endpoint. The client IP for rate limits and audit is taken from Vercel's forwarded headers only when the secret is valid; otherwise the API uses the connecting address. The API accepts two secret values during a rotation. A leaked secret lets an attacker call REST directly and influence the recorded IP, but it grants no audience, session or permission; per-account and per-credential limits still apply.
  6. **Server-side rendering.** Server components and route handlers call `https://api.<domain>/{aud}/api/...` (`API_URL`, a server-only variable) with the secret, forwarding the incoming cookie and `X-Request-Id`. They hold no business logic.
  7. **Local development** uses Nginx in Docker Compose to do exactly the same rewrite and header, so the API's code path is identical in both.
- Alternatives considered: An `X-App-Audience` header added by each Vercel app and verified with a shared secret (rejected as the audience mechanism, because audience would then rest on a secret held in three projects, and a leak would let anyone assert any audience; with path prefixes, an audience claim is worthless without a matching session); a Next.js middleware or route-handler proxy (runs a function on every request, adding cold starts and cost to every answer save, and puts request handling code in Vercel Functions); calling `api.<domain>` directly with credentialed CORS (cookies would need `SameSite=None` or a shared parent domain, losing `__Host-` isolation).
- Consequences:
  - Every REST call takes one more hop (browser to Vercel's edge to Render in Frankfurt). It is measured in the load tests (see [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md#10-load-testing-plan)).
  - Rewrites have a provider timeout, about two minutes at the time of writing, so long work stays asynchronous (exports, imports and reports already are).
  - The API must keep `Cache-Control: no-store` on authenticated responses, and a test checks it.

## ADR-034: Socket.IO on the API origin with single-use socket tokens

- Status: Accepted
- Date: 2026-12-20
- Context: Socket.IO cannot go through the Vercel rewrite (ADR-033), so browsers connect directly to `api.<domain>`, a separate origin. The apps' host-only cookies are never sent there, by design. Sharing a cookie across the parent domain would break the per-app isolation of ADR-003. Browsers do not apply CORS to WebSocket connections, so origin checks must be explicit.
- Decision:
  - **Token.** The app calls `POST /api/v1/realtime/tokens` on its own origin, with its session cookie and CSRF token, naming the namespace. The API returns a 256-bit random token valid for 30 seconds and usable once. It is stored in Redis only as a SHA-256 hash (`rt:{hash}`), bound to the session, the audience, the namespace and the institution. The endpoint is rate-limited per session.
  - **Handshake.** The client connects with `io("wss://api.<domain>/exam", { auth: { token }, transports: ["websocket"], withCredentials: false })`. The token travels in Socket.IO's first message over the encrypted connection, not in the URL, so it does not reach access logs. The server middleware:
    1. checks the `Origin` header against the allow-list;
    2. consumes the token atomically (`GETDEL`);
    3. loads the session, and checks that it is still valid and that its audience matches the namespace (`/exam` for the exam player; `/monitor` for management; `/notify` for management and student).
    
    A reconnect needs a new token. Authorization is re-checked on every room join. The server re-validates the session every 5 minutes and disconnects sockets as soon as a session is revoked.
  - **Never the session cookie.** The socket is not authenticated by cookie, and the API ignores any cookie on the socket endpoint.
  - **CORS.** The API sends CORS headers only on `/socket.io/*`, only for the three app origins (`https://manage.<domain>`, `https://my.<domain>`, `https://exam.<domain>`), and never with `Access-Control-Allow-Credentials`. Preview environments add their own exact preview origins in preview configuration only; production never accepts wildcards. REST paths send no CORS headers.
  - **WebSocket only, no long-polling.** Render's load balancer spreads connections across instances without stickiness, so polling requests from one client could land on different instances. If WebSocket is blocked, the Exam Player continues: the clock is synced over REST every 60 seconds and picks up deadline changes there ([EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#94-clock-synchronization)). Monitoring dashboards fall back to a REST snapshot every 15 seconds.
- Alternatives considered: A cookie scoped to the parent domain (would reach every app and break isolation); a token in the query string (ends up in logs); a long-lived signed token (cannot be revoked quickly); long-polling with sticky sessions (not offered by the chosen load balancer).
- Consequences:
  - There is one more origin to configure in CSP (`connect-src 'self' wss://api.<domain>`).
  - A deploy that replaces API instances makes every client reconnect at once, so the token endpoint and handshake are load-tested as a reconnect storm.
  - Networks that block WebSocket lose live pushes but not correctness.

## ADR-035: Frontend-first with contracts and a development-only mock API

- Status: Accepted
- Date: 2026-12-21
- Context: The product owner decided on 2026-12-21 to build the complete frontend of the three apps before the backend and before any deployment work. That way the screens, roles and workflows can be reviewed with real users early. The frontends must still match the architecture documents, and the backend must later fit them without rework.
- Decision:
  - **Contracts first.** Every request and response a screen uses is a Zod schema in `packages/contracts`, declared as an endpoint `{ method, path, params, query, body, responses, permission }` (ADR-012). Contracts follow [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#12-api-conventions): paths under `/api/v1`, problem-details errors with stable codes, page and cursor pagination, decimal scores as strings, and UTC timestamps. The permission catalogue and default role matrix live in `packages/contracts/src/authz/`, and a test keeps them identical to [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md). Screens import only from `@oes/contracts` and its typed API client.
  - **Mock API for development only.** `packages/mocks` holds Mock Service Worker (MSW) handlers built from the same contracts, with seed data for two institutions (one school, one university), every role, and exams in every state. The mocks enforce the rules the real API will enforce:
    - session audience per app and CSRF tokens on mutations;
    - role permissions from the contract matrix;
    - tenant separation (`404` outside the caller's memberships);
    - no answer keys in candidate responses;
    - server-side timers and deadlines;
    - idempotent submission.
    
    They answer with the same status codes and error codes as the contracts.
  - **Never in production builds.** Mocks start only when `NODE_ENV` is `development` and `NEXT_PUBLIC_API_MOCKING=enabled`, through a dynamic import that production builds eliminate. The MSW worker script is copied into `public/` only for `pnpm dev` and is git-ignored. A build check fails if any production build output contains mock code, seed data or the worker script, and it is checked with the flag deliberately set.
  - **Client-side data fetching** in this track. Screens load data with TanStack Query through the typed client. Server-side prefetching (SYSTEM_ARCHITECTURE.md section 13) is added once the real API exists, reusing the same query functions.
  - **Stages F1 to F6** are listed in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md#11-frontend-track). Each stage gets its own branch and pull request. No deployment, Docker, database, Redis or cloud work happens in this track; everything runs locally with `pnpm dev`.
  - **Backend phases follow** and replace the mocks feature by feature. A feature is switched to the real API only when its endpoints pass the same contract tests and the authorization tests required by [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md#10-testing-requirements).
- Alternatives considered:
  - Backend first, as the original roadmap had it: correct, but users see nothing for months.
  - Static mock JSON without rules: faster, but screens would be built against behaviour the API will never have (no 403, 404 or 409 paths).
  - A separate mock server process: closer to the real network path, but one more process to run, and the service-worker approach already exercises real `fetch` calls on the apps' own origin.
- Consequences:
  - The contracts become the binding interface between the frontend and the backend phases; changing one later means changing the contract, the mock and the screen together.
  - Mock behaviour can drift from the real API. The mocks are built from the same schemas and permission matrix, and the backend replaces them only through contract tests.
  - Phase 0b's monorepo, packages and design-system foundation are delivered by stage F1. Phase 0b keeps the database, CI, Docker and hosting work.
  - Security controls in the mocks (CSRF, sessions, tenant checks) are behavioural stand-ins for development only. They protect nothing and must never be described as protection.
