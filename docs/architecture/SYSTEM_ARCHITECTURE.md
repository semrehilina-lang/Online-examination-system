# System Architecture

Status: Draft for review (Phase 0a). Owner: architecture. Applies to: all phases.

This document describes the overall architecture of the Online Examination System: the applications, their boundaries, the backend modules and what each owns, how data flows through the system, the API conventions, and how the system is deployed and observed.

Related documents:

| Topic | Document |
|---|---|
| Tables, constraints, indexes, row-level security | [DATABASE_DESIGN.md](DATABASE_DESIGN.md) |
| Roles, permissions, resource-level rules | [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) |
| Threat model and security controls | [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md) |
| Exam lifecycle from authoring to results | [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md) |
| Future institution-hosted exam nodes | [HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md) |
| Phases, dependencies, acceptance criteria | [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md) |
| Decisions with alternatives and trade-offs | [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) |
| Review of this design and open questions | [ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW.md) |

The product requirements are in [../MASTER_SPEC.md](../MASTER_SPEC.md). The engineering rules are in [../../AGENTS.md](../../AGENTS.md). Where this document and those disagree, the disagreement is a bug to raise, not a choice to make silently.

---

## 1. Architectural principles

1. **Modular monolith.** One backend codebase (`apps/api`) split into modules with explicit ownership. One background worker (`apps/worker`) that runs the same module code. No microservices.
2. **PostgreSQL is the source of truth.** Every fact that matters (attempt state, answers, deadlines, grades, audit) is committed to PostgreSQL before it is acknowledged. Redis caches, coordinates and queues; losing Redis must never lose an answer or a submission.
3. **The server decides.** Time, identity, tenant, permissions, attempt state and scores are computed on the server. Clients display; they never authorize.
4. **Tenant isolation in depth.** Application checks, transaction-scoped tenant context, PostgreSQL row-level security (RLS), tenant-composite foreign keys, tenant-prefixed storage keys, tenant-scoped cache keys and Socket.IO rooms. Any single layer failing must not leak data.
5. **Immutability where history matters.** Published exam versions, question versions, answer revisions, receipts, grading record revisions and audit logs are append-only.
6. **One engine, configurable structure.** Schools and universities share one academic model, one exam engine, one grading and results system. Nothing branches on institution type.
7. **Contracts first.** Every request and response shape is a Zod schema in `packages/contracts`; the API validates with it, OpenAPI is generated from it, and the frontends import its types.
8. **Boring technology, deliberately.** Each piece of infrastructure has one job and a documented reason (see [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md)).

---

## 2. System context

```mermaid
flowchart LR
  subgraph People
    SA["Super Admin"]
    IA["Institution Admin / Staff"]
    T["Teacher / Lecturer"]
    SUP["Exam Supervisor (future)"]
    ST["Registered Student"]
    C["Exam-only Candidate"]
    APP["Institution Applicant"]
  end

  subgraph Edge
    NGX["Vercel edge (production) / Nginx (local)<br/>TLS, CDN, /api rewrites"]
  end

  subgraph Frontends
    MP["Management Portal<br/>apps/management"]
    SP["Student Portal<br/>apps/student"]
    EP["Exam Player<br/>apps/exam-player"]
  end

  subgraph Backend
    API["API<br/>apps/api (NestJS, REST + Socket.IO)"]
    WK["Worker<br/>apps/worker (NestJS + BullMQ)"]
  end

  subgraph Data
    PG[("PostgreSQL 16")]
    RD[("Redis")]
    S3[("Object storage<br/>S3 / MinIO")]
  end

  MAIL["Email provider (SMTP)"]

  SA --> NGX
  IA --> NGX
  T --> NGX
  SUP --> NGX
  APP --> NGX
  ST --> NGX
  C --> NGX
  NGX --> MP
  NGX --> SP
  NGX --> EP
  NGX --> API
  MP --> API
  SP --> API
  EP --> API
  EP -. "Socket.IO (wss://api.)" .-> API
  MP -. "Socket.IO" .-> API
  API --> PG
  API --> RD
  API --> S3
  WK --> PG
  WK --> RD
  WK --> S3
  WK --> MAIL
```

---

## 3. Applications and boundaries

| Application | Who uses it | Public origin (example) | Responsibilities | Must never |
|---|---|---|---|---|
| `apps/management` (Next.js App Router) | Super Admin, Institution Admin, Institution Staff, Teacher, Supervisor (future), institution applicants | `manage.<domain>` | Platform administration, institution onboarding and review, institution administration, academic setup, question banks, exam builder, distribution, monitoring, grading, results, reports, audit views. Public routes: login, institution application form, invitation acceptance, password reset. | Show one menu to every role; hold business rules; call the database. |
| `apps/student` (Next.js) | Registered students | `my.<domain>` | Dashboard, upcoming and past exams, launching an exam into the Exam Player, published results, notifications, appeals. | Render exam questions; hold answer keys; decide eligibility. |
| `apps/exam-player` (Next.js, minimal bundle) | Registered students (after launch), exam-only candidates | `exam.<domain>` | Candidate sign-in (credential or shared link + access code), instructions, questions, navigation, autosave, server-synced timer, connection indicator, submission, receipt. | Trust its own clock; store answers only locally; include management or student portal code; load third-party scripts. |
| `apps/api` (NestJS modular monolith) | All frontends, Socket.IO clients | `api.<domain>`. Browsers reach REST only through the `/api` rewrite on their own frontend host; Socket.IO connects to `api.<domain>` directly | All business logic, authorization, persistence, real-time gateway, OpenAPI. | Trust client-supplied institution IDs, roles, times or attempt state. |
| `apps/worker` (NestJS + BullMQ) | Internal | None (no inbound HTTP except health/metrics on the private network) | Outbox relay, email, notifications, auto-submission, grading, imports, exports, reports, maintenance, usage metering. | Implement business rules of its own; it calls the same module services as the API. |

### 3.1 Why three frontends

- **Exam Player isolation.** The player has its own origin, its own session cookie, a strict CSP, no third-party code and a small bundle. A bug or heavy dependency in the management portal cannot slow down or compromise an exam in progress.
- **Different session audiences.** A student portal session cannot be used to call management endpoints, and an exam-only candidate session cannot be used anywhere except the player. Each app gets a host-only cookie (`__Host-` prefix), so cookies never cross apps.
- **Independent deploys.** The player can be frozen during exam periods while the management portal keeps shipping.

### 3.2 Same-origin API

REST calls stay on the origin of the page that makes them (ADR-033, which supersedes ADR-009). In production, each Vercel project rewrites `https://<app-host>/api/*` to `https://api.<domain>/{aud}/api/*`; `{aud}` is fixed per project: `m` (management), `s` (student), `x` (exam player). Locally, Nginx performs the same rewrite. As a result:

- CORS stays closed for REST: the browser never calls `api.<domain>` for REST.
- Cookies stay `__Host-` prefixed, host-only, `Secure`, `HttpOnly`, `SameSite=Lax`. The browser sends the app's own cookie to its own host. The rewrite is a server-side proxy that forwards the `Cookie` header unchanged. The API's `Set-Cookie`, which has no `Domain` attribute, comes back through the proxy and is stored for the app host.
- The API knows the audience from the path prefix. Under each prefix it reads only that audience's cookie, accepts only sessions whose stored audience matches, and mounts only that audience's routes. The prefix is a selector checked against the server-side session record, not a trusted claim.
- The rewrite adds an `X-Edge-Secret` header, which overwrites any client value. REST prefixes refuse requests without it (`404`), so direct calls to `api.<domain>` from the internet reach only Socket.IO and the health endpoint. The secret is defence in depth; it never decides the audience.
- The CSRF `Origin` check compares the browser's `Origin` with the configured origin of the prefix's audience.

Next.js server components and route handlers call `https://api.<domain>/{aud}/api/*` (`API_URL`, a server-only variable) with the edge secret, and forward the incoming cookie and request ID. They hold no business logic and never talk to PostgreSQL or Redis. Vercel Functions are used only for rendering and forwarding.

Socket.IO does not go through the rewrite: browsers connect to `wss://api.<domain>` with a single-use socket token (section 9, ADR-034).

---

## 4. Repository structure

```text
.
├── apps/
│   ├── management/          Next.js App Router: platform + institution management
│   ├── student/             Next.js: registered student portal
│   ├── exam-player/         Next.js: exam delivery client, minimal bundle
│   ├── api/                 NestJS modular monolith (REST + Socket.IO)
│   │   └── src/
│   │       ├── main.ts
│   │       ├── platform/    cross-cutting: config, database, tenancy, auth guards, audit writer, outbox, errors, telemetry
│   │       └── modules/     one folder per domain module (see section 5)
│   └── worker/              NestJS + BullMQ processors; imports module services from @oes/api
├── packages/
│   ├── contracts/           Zod schemas, permission catalog, error codes, generated OpenAPI types
│   ├── db/                  Prisma schema, migrations (incl. raw SQL for RLS, triggers, partial indexes), seed
│   ├── ui/                  design system: tokens (CSS variables), shadcn/ui-based components
│   └── config/              eslint, tsconfig, tailwind preset, vitest presets
├── infra/
│   ├── docker/              Dockerfiles, docker-compose for local development
│   ├── nginx/               Nginx configuration for local development (mirrors the Vercel rewrites)
│   └── observability/       OpenTelemetry collector, Prometheus, Grafana dashboards
├── tests/
│   ├── e2e/                 Playwright journeys across apps
│   └── load/                k6 scenarios
├── docs/
│   ├── MASTER_SPEC.md
│   ├── architecture/        this folder
│   └── prompts/
└── scripts/                 contributor commit queue and repository tooling
```

Workspace package scope: `@oes/*` (for example `@oes/contracts`, `@oes/db`, `@oes/ui`, `@oes/config`, `@oes/api`).

---

## 5. Backend modules

The specification names 24 backend concerns. They are grouped into the modules below so that each module owns a coherent set of tables and invariants. The mapping from specification name to module is in section 5.2.

### 5.1 Module catalogue

| Module | Owns tables | Exposes (service API, examples) | Depends on |
|---|---|---|---|
| **platform** (not a domain module) | `outbox_events`, `idempotency_keys` | `TenantContext`, `withTenantTransaction`, `AuditWriter`, `OutboxPublisher`, error mapping, request context, telemetry | none |
| **identity** | `users`, `user_sessions`, `user_mfa_factors`, `user_recovery_codes`, `auth_tokens` | `AuthService.login/logout/verifyMfa`, `SessionService.resolve/revoke`, `UserService.create/deactivate`, `PasswordService`, `EmailVerificationService` | notification (emails) |
| **access** | `roles`, `permissions`, `role_permissions`, `platform_user_roles`, `support_access_grants` | `AuthorizationService.can(principal, permission, resource?)`, `RoleService` | membership |
| **institution** | `institutions`, `institution_applications`, `institution_documents`, `institution_campuses`, `institution_settings`, `institution_domains`, `grading_scales` | `ApplicationService.submit/review/approve/reject`, `InstitutionService.activate/suspend/reactivate`, `ProvisioningService`, `InstitutionSettingsService` | identity, membership, subscription, files, notification |
| **membership** | `institution_memberships`, `membership_roles`, `invitations`, `student_profiles`, `staff_profiles` | `MembershipService.resolveForRequest`, `InvitationService`, `StudentService`, `StaffService`, `ImportService` (people) | identity, access |
| **academic** | `academic_years`, `academic_terms`, `organizational_unit_types`, `organizational_units`, `academic_programs`, `academic_groups`, `academic_group_members`, `subjects_courses`, `course_offerings`, `student_enrollments`, `teaching_assignments` | `AcademicStructureService`, `OfferingService`, `EnrollmentService`, `TeachingAssignmentService.isTeaching(membership, offering)` | membership |
| **question-bank** | `question_banks`, `question_topics`, `questions`, `question_versions`, `question_answer_keys`, `question_options`, `question_version_topics`, `question_attachments`, `grading_rubrics` | `QuestionService.createVersion`, `QuestionQueryService.search`, `QuestionDeliveryProjection` (no keys), `QuestionGradingProjection` (keys, used only by grading) | academic, files |
| **exam** | `exams`, `exam_versions`, `exam_sections`, `exam_questions`, `exam_policies`, `exam_schedules`, `exam_supervisors` | `ExamBuilderService`, `PublishingService.publish/revise`, `ScheduleService`, `ExamDeliveryProjection` | academic, question-bank |
| **distribution** | `exam_candidates`, `exam_assignments`, `exam_access_codes`, `exam_access_tokens` | `CandidateService`, `AssignmentService.assign/revoke`, `CredentialService.issue/verify/revoke`, `AccessCodeService`, `EligibilityService.canStart(candidate, assignment, now)` | exam, academic, membership |
| **delivery** | `candidate_sessions`, `session_devices`, `exam_attempts`, `attempt_items`, `student_answers`, `answer_revisions`, `attempt_time_adjustments`, `submission_receipts` | `CandidateAuthService`, `AttemptService.start/pause/resume/submit`, `AnswerService.save`, `ClockService`, `ReceiptService.verify` | distribution, exam, integrity, subscription (concurrency quota) |
| **integrity** (Examination Security) | `attempt_events`, `exam_incidents` | `EventIngestService.record`, `IncidentPolicyEngine.evaluate`, `IncidentService.review` | delivery (attempt state changes via its service) |
| **grading** (Grading and Results) | `grading_records`, `grading_corrections`, `exam_results`, `grade_adjustments`, `result_publications`, `result_publication_assignments`, `result_appeals` | `AutoGrader`, `ManualGradingService`, `ResultService`, `PublicationService`, `AppealService` | delivery, question-bank (grading projection), exam |
| **monitoring** | none (reads via other modules' services) | Socket.IO gateway `/monitor`, `MonitoringQueryService.snapshot(examSchedule)` | delivery, integrity, distribution |
| **notification** | `notifications`, `notification_deliveries` | `NotificationService.notify(recipient, template, data)` | identity (recipient lookup) |
| **reporting** | `report_jobs` | `ReportService.request/generate`, analytics queries (read-only) | grading, delivery, academic, files |
| **subscription** | `subscription_plans`, `subscriptions`, `invoices`, `usage_records` | `QuotaService.assertWithin(institution, metric, delta)`, `PlanService`, `UsageMeteringService` | institution |
| **audit** | `audit_logs` | `AuditQueryService` (writing goes through `platform/AuditWriter` inside the caller's transaction) | none |
| **files** | `stored_files` | `FileService.createUpload/confirm/signedDownloadUrl`, `FileScanService` | none |
| **imports** | `import_jobs` | `ImportService.start/validate/commit` for people, candidates and questions | membership, distribution, question-bank, files |
| **hybrid** (Phase 7, not created before then) | `deployment_nodes`, `node_assignments`, `exam_packages`, `sync_batches`, `sync_records`, `node_health_reports`, `device_registrations` | see [HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md) | delivery, exam, distribution |

### 5.2 Mapping from the specification's module list

| Specification concern | Module |
|---|---|
| Authentication, User Management | identity |
| Authorization | access |
| Institution Management, Tenant Management | institution (tenancy primitives live in `platform`) |
| Membership Management, Student Management, Teacher Management | membership |
| Academic Management, Enrollment Management | academic |
| Question Bank | question-bank |
| Examination Management | exam |
| Examination Distribution, Examination Access | distribution |
| Examination Delivery | delivery |
| Examination Security | integrity |
| Grading, Results | grading |
| Monitoring | monitoring |
| Notifications | notification |
| Reporting | reporting |
| Subscriptions | subscription |
| Audit Management | audit |
| Hybrid Infrastructure | hybrid (Phase 7) |

`files` and `imports` are added because several modules need uploads and bulk imports, and duplicating that logic would break the "no duplicated business logic" rule.

### 5.3 Module rules

- A module's public surface is its `index.ts`: the Nest module class, its exported services and its domain types. Everything else is private.
- Other modules call exported services. They never import another module's repositories, Prisma models or internal files. This is enforced by an ESLint boundaries rule in `packages/config` and checked in CI.
- A module writes only its own tables. Reading another module's data goes through that module's query service. Reporting is the one exception: it may run read-only SQL views that the owning modules publish as part of their public surface (`reporting_*` views), so analytics do not need dozens of service calls.
- Controllers translate HTTP to service calls: they validate input with the contract schema, call one service method, and serialize the output with the contract schema. No business logic in controllers.
- Cross-module workflows that must be atomic run in one database transaction started by the orchestrating service (for example, `PublishingService.publish` calls `QuestionService.assertFinal` and writes `exam_versions` in the same transaction). Workflows that need not be atomic communicate through the outbox.
- Circular module dependencies are not allowed. When two modules need each other, the dependency is inverted with a domain event through the outbox.

---

## 6. Request pipeline

Every HTTP request passes the same ordered pipeline. Any step can end the request.

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant N as Edge (Vercel rewrite, Nginx locally)
  participant G as API guards
  participant S as Module service
  participant DB as PostgreSQL

  B->>N: HTTPS request to own origin /api with session cookie
  N->>G: Proxy to api host /{aud}/api with cookie, X-Edge-Secret, X-Request-Id
  G->>G: Edge secret check, audience from path prefix, request context, body size limit
  G->>G: Session guard resolves cookie to session (Redis cache, PostgreSQL fallback)
  G->>G: CSRF guard for mutations (token header and Origin check)
  G->>G: Rate limit guard
  G->>DB: Tenant guard resolves membership from user and institution slug
  G->>G: Permission guard checks the route's declared permission
  G->>S: Controller validates input with Zod and calls the service
  S->>DB: BEGIN, set_config app.institution_id and app.user_id (transaction-local)
  S->>DB: Resource-level check (ownership, teaching assignment, enrollment)
  S->>DB: Business writes and audit_logs row and outbox row
  S->>DB: COMMIT
  S-->>B: Response serialized through the contract schema
```

Rules:

1. **Deny by default.** A global guard rejects any route that declares neither a permission (`@RequirePermission('exams.publish')`) nor `@Public()`. A unit test walks the route table and fails on undeclared routes.
2. **Tenant from the server.** The institution is resolved from the authenticated user's active membership for the institution slug in the path (`/api/v1/institutions/{slug}/...`). The slug is a selector, not proof. A missing or inactive membership returns `404 Not Found`, exactly as for a non-existent institution.
3. **Tenant context per transaction.** `withTenantTransaction(ctx, fn)` opens a transaction and runs `SELECT set_config('app.institution_id', $1, true)` and `set_config('app.user_id', $2, true)` before any query. Transaction-local settings cannot leak to the next request that reuses the pooled connection.
4. **Resource-level checks in services.** Services check ownership (teaching assignment, enrollment, assignment, question bank visibility). A resource outside the caller's reach returns `404`; a visible resource the caller may not act on returns `403`.
5. **Audit in the same transaction.** Every state-changing operation calls `AuditWriter.record(...)` inside its transaction. If the audit insert fails, the operation fails.
6. **Outbox in the same transaction.** Side effects (emails, jobs, real-time pushes) are written to `outbox_events` in the same transaction and dispatched after commit by the worker. No side effect is triggered for a transaction that rolled back.

Exam Player requests use the same pipeline with a candidate session instead of a user session; the institution comes from the candidate session record, not from the URL.

---

## 7. Data flow

### 7.1 Institution onboarding

```mermaid
sequenceDiagram
  autonumber
  actor A as Applicant
  participant MP as Management Portal
  participant API as API
  participant DB as PostgreSQL
  participant W as Worker
  actor SA as Super Admin

  A->>MP: Sign up and verify email
  A->>MP: Fill application and upload documents
  MP->>API: POST /api/v1/institution-applications
  API->>DB: Insert institution (PENDING), application, documents, audit, outbox
  W->>W: Scan uploaded documents, notify Super Admins
  SA->>MP: Open review queue
  MP->>API: POST .../applications/{id}/start-review
  API->>DB: Institution UNDER_REVIEW, audit
  SA->>MP: Approve
  MP->>API: POST .../applications/{id}/approve (step-up MFA)
  API->>DB: Institution APPROVED, provision settings, system roles, subscription, admin membership invitation, audit, outbox
  W->>A: Email invitation to become Institution Admin
  A->>MP: Accept invitation, enrol MFA
  SA->>MP: Activate (separate manual step, decision Q7)
  API->>DB: Institution ACTIVE, audit
```

### 7.2 Exam lifecycle (summary)

Full detail is in [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md).

```mermaid
flowchart LR
  Q["Question versions<br/>(immutable)"] --> D["Exam draft version"]
  D -->|publish| P["Published exam version<br/>(immutable)"]
  P --> S["Schedules (sittings)"]
  S --> A["Assignments<br/>(candidate + window + attempts)"]
  A --> AT["Attempt<br/>(server deadline)"]
  AT --> AN["Answers + revisions"]
  AT -->|submit or deadline| R["Receipt"]
  AN --> G["Grading records"]
  G --> RS["Results"]
  RS -->|publish| PUB["Visible to candidate"]
```

### 7.3 Taking an exam

```mermaid
sequenceDiagram
  autonumber
  actor C as Candidate
  participant EP as Exam Player
  participant API as API
  participant DB as PostgreSQL
  participant R as Redis
  participant W as Worker

  C->>EP: Sign in (launch token, credential, or link + access code)
  EP->>API: POST /api/v1/exam-sessions
  API->>DB: Verify, create candidate session, audit
  C->>EP: Start
  EP->>API: POST /api/v1/attempts
  API->>DB: Eligibility checks, attempt with deadline_at, attempt_items, outbox auto-submit job
  API-->>EP: Delivery projection (no answer keys) and server clock
  loop Every answer change (debounced)
    EP->>API: PUT /api/v1/attempts/{id}/answers/{itemId} with mutationId and baseRevision
    API->>DB: Lock answer row, check deadline, upsert, append revision
    API-->>EP: Saved revision
  end
  EP->>API: POST /api/v1/attempts/{id}/submit (Idempotency-Key)
  API->>DB: Lock attempt, SUBMITTED, receipt, outbox grading job
  API-->>EP: Receipt
  W->>DB: Auto-grade objective items, compute result
  Note over W,R: If the candidate never submits, the deadline job or the sweeper submits at deadline plus grace
```

### 7.4 Monitoring

Integrity events and attempt state changes are persisted first, then announced. The worker's outbox relay publishes a compact message (`attempt.updated`, `incident.opened`) to the Socket.IO Redis adapter; the API's monitoring gateway delivers it to the room for that exam sitting. A dashboard that reconnects fetches a fresh snapshot over REST and then applies live messages with a sequence number, so missed messages are detected and repaired.

---

## 8. Asynchronous processing

### 8.1 Transactional outbox

Services write `outbox_events (topic, payload, institution_id, available_at)` in the same transaction as the business change. The worker's relay polls with `FOR UPDATE SKIP LOCKED`, enqueues the BullMQ job or Socket.IO message, and marks the row dispatched. Delivery is at-least-once; every consumer is idempotent (it checks state before acting, or uses a natural idempotency key).

### 8.2 Queues

| Queue | Jobs | Notes |
|---|---|---|
| `email` | transactional emails | Retries with exponential backoff; provider message ID stored on `notification_deliveries`. |
| `notifications` | in-app fan-out | |
| `attempt-deadlines` | auto-submit at `deadline_at + grace` | Delayed jobs. A sweeper runs every minute and submits any overdue attempt the delayed job missed. Correctness depends on the sweeper, not on Redis keeping the job. |
| `grading` | auto-grade attempt, regrade after correction, recompute results | Idempotent by attempt ID and grading revision. |
| `files` | malware scan, image re-encoding | Files stay unavailable until the scan passes. |
| `imports` | validate and commit bulk imports | Two-phase: validate (report errors), then commit in batches. |
| `reports` | report and export generation (CSV, XLSX, PDF) | Output stored in object storage, downloaded through signed URLs. |
| `maintenance` | create future partitions, expire sessions and tokens, purge per retention policy | Cron schedules. |
| `metering` | usage records for subscriptions | Hourly and daily. |

Every job payload carries `institutionId` (or `null` for platform jobs) and `requestId`. The processor opens a tenant transaction with that institution before touching tenant tables, exactly like the API. Failed jobs go to a dead-letter state visible on the operations dashboard.

---

## 9. Real-time communication

- Socket.IO runs inside the API process, with the Redis adapter so any API instance can deliver to any client.
- Namespaces: `/exam` (candidate sessions: clock updates, pause/resume, warnings, forced submit), `/monitor` (staff with `exams.monitor` for a sitting), `/notify` (portal users: in-app notifications).
- Browsers connect directly to `wss://api.<domain>`, a separate origin, because the Vercel rewrite does not carry WebSockets (ADR-034).
- Authentication at handshake uses a single-use socket token, never the session cookie. The app gets the token from `POST /api/v1/realtime/tokens` over its same-origin REST API. The token is 256-bit random, valid for 30 seconds, stored hashed in Redis, and bound to the session, audience, namespace and institution. The handshake checks the `Origin` allow-list, consumes the token atomically, and checks that the session is still valid and that its audience matches the namespace (`/exam` for the player, `/monitor` for management, `/notify` for management and student). The session is re-validated every 5 minutes; revoking it disconnects its sockets.
- Authorization is re-checked when joining a room (`schedule:{id}` requires permission and resource access to that sitting).
- Room names include the institution ID (`i:{institutionId}:schedule:{scheduleId}`), so a bug in room naming cannot cross tenants.
- The server only broadcasts facts it has already committed. Client-reported events reach monitors only after the integrity module has validated and stored them, and they are labelled as client-reported.
- Transport: WebSocket only; long-polling is disabled, because the container host's load balancer does not pin requests to an instance. Without WebSocket, the Exam Player still syncs its clock over REST every 60 seconds (and receives deadline changes that way), and monitoring dashboards refresh a REST snapshot every 15 seconds.
- CORS on the API is open only for `/socket.io/*`, only for the three app origins, without credentials. REST paths send no CORS headers.
- Answers are never saved over Socket.IO. Saving uses idempotent REST calls, which are simpler to retry, trace and rate-limit.

---

## 10. Caching

| Cached item | Key | TTL | Invalidation |
|---|---|---|---|
| Session lookup | `sess:{tokenHash}` | 60 s | Deleted on revoke, logout, password change |
| Membership and permissions for a user in an institution | `t:{institutionId}:authz:{userId}` | 60 s | Deleted on role or membership change |
| Exam delivery projection (questions, options, attachments metadata, no keys) | `t:{institutionId}:examv:{examVersionId}:delivery` | 24 h | Never changes (published versions are immutable) |
| Institution settings | `t:{institutionId}:settings` | 5 min | Deleted on update |
| Rate-limit counters | `rl:{scope}:{key}` | window | Expiry |
| Launch tokens (student portal to player hand-off) | `launch:{tokenHash}` | 60 s | Consumed atomically with `GETDEL` |

Rules: keys for tenant data always start with `t:{institutionId}:`. Answer keys, grading data, answers and results are never cached in Redis. A cache miss always falls back to PostgreSQL; a Redis outage degrades performance but not correctness. Launch tokens and rate limits on sign-in endpoints fail closed (the student retries the launch from the portal); rate limits on answer saves fail open with an alert, so candidates can always save (see [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#96-rate-limiting)).

---

## 11. Files and object storage

- One private bucket per environment. Object keys are `institutions/{institutionId}/{purpose}/{fileId}` (platform files use `platform/...`). No public-read objects.
- Uploads: the client asks the API for an upload (purpose, file name, declared type and size). The API checks the purpose's allow-list and size limit, creates a `stored_files` row in `PENDING_UPLOAD`, and returns a short-lived presigned POST with a content-length range and fixed content type. After upload, the client confirms; the worker sniffs magic bytes, re-encodes images (stripping metadata and embedded payloads), runs the malware scan, and marks the file `AVAILABLE` or `QUARANTINED`.
- Downloads: the API checks access to the owning resource and returns a signed GET URL valid for at most 5 minutes, with `Content-Disposition: attachment` for documents. Exam attachments are only signed for a candidate during their own attempt.
- Details and limits are in [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#9-api-and-application-security).

---

## 12. API conventions

### 12.1 Shape

- Base path `/api/v1`. Breaking changes require `/api/v2` for the affected resources; additive changes do not.
- Resource paths are plural nouns in kebab-case. Tenant resources live under `/api/v1/institutions/{institutionSlug}/...`. Platform resources live under `/api/v1/platform/...`. Candidate (Exam Player) resources live under `/api/v1/exam-sessions`, `/api/v1/attempts`.
- Actions that are not plain CRUD use a sub-resource verb: `POST .../exam-versions/{id}/publish`, `POST .../attempts/{id}/submit`.
- JSON bodies, `camelCase` fields, UTF-8.
- IDs are UUIDv7 strings. IDs are not secrets; access is always checked.
- Timestamps are ISO 8601 in UTC with `Z` (`2027-03-01T09:30:00.000Z`). Dates without time (`academic_years.starts_on`) are `YYYY-MM-DD`. The API never formats times in a local zone; the frontends display them in the institution's time zone, which every tenant response includes in its context.
- Money is integer minor units plus ISO 4217 currency.
- Scores and marks are decimal strings with two decimals (`"7.50"`) to avoid floating-point drift.

### 12.2 Lists

- Management tables: `?page=1&pageSize=25` (max 100), `?sort=-createdAt,title`, `?q=` for search, and explicit filter parameters (`?status=ACTIVE&termId=...`). Response: `{ "data": [...], "page": 1, "pageSize": 25, "total": 342 }`.
- High-volume feeds (audit logs, attempt events, notifications): cursor pagination `?cursor=...&limit=50`, response `{ "data": [...], "nextCursor": "..." }`.
- Every list endpoint declares its allowed sort and filter fields in the contract; anything else is a validation error.

### 12.3 Errors

Errors use RFC 9457 problem details (`application/problem+json`):

```json
{
  "type": "https://docs.<domain>/errors/validation-failed",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "detail": "2 fields are invalid.",
  "errors": [{ "path": ["windowClosesAt"], "code": "too_small", "message": "Must be after the opening time." }],
  "requestId": "01J..."
}
```

| Status | Use |
|---|---|
| 400 | Malformed request (unparseable JSON, bad header) |
| 401 | No valid session |
| 403 | Authenticated and allowed to see the resource, but not allowed to perform this action; also CSRF failure |
| 404 | Not found, in another tenant, or not visible to the caller |
| 409 | State conflict: optimistic-lock version mismatch, answer revision conflict, invalid state transition |
| 410 | Gone: expired credential, expired invitation |
| 422 | Validation failed (Zod) |
| 423 | Locked: attempt deadline passed, attempt not in progress |
| 429 | Rate limited, with `Retry-After` |
| 500, 503 | Server errors; never include stack traces or SQL |

`code` values are stable and listed in `packages/contracts/src/errors.ts`. Frontends switch on `code`, never on message text.

### 12.4 Concurrency and idempotency

- Mutable administrative resources carry an integer `version`. Updates send `If-Match: "<version>"`; a mismatch returns `409 VERSION_CONFLICT`.
- `POST` requests that create something or trigger an irreversible action accept `Idempotency-Key` (UUID). The API stores the key with the response for 24 hours per principal and route; a repeat returns the stored response. Exam submission and credential batch generation require the header.
- Answer saves use `mutationId` and `baseRevision` in the body (see [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#93-autosave-protocol)).

### 12.5 Contracts and documentation

- Every endpoint is declared in `packages/contracts` as `{ method, path, params, query, body, responses, permission }` using Zod.
- The API validates input and serializes output through those schemas. Unknown input fields are rejected (`strict()`); output is stripped to the schema, so an extra database column can never leak.
- OpenAPI 3.1 is generated from the contracts at build time and served at `/api/docs` in non-production environments. CI fails if the generated spec changes without the contract changing.

### 12.6 Headers

| Header | Direction | Purpose |
|---|---|---|
| `X-Request-Id` | both | Correlation; generated by the API if absent, echoed in responses and logs |
| `X-Edge-Secret` | request (edge to API only) | Added by the Vercel rewrite (Nginx locally); required on REST prefixes; never set by browsers |
| `X-CSRF-Token` | request | Required on cookie-authenticated mutations |
| `Idempotency-Key` | request | See 12.4 |
| `If-Match` | request | Optimistic concurrency |
| `Retry-After` | response | With 429 and 503 |
| `Cache-Control: no-store` | response | On every authenticated response |

---

## 13. Frontend architecture

- **Next.js App Router** in all three apps, built and deployed by Vercel (one project per app). Locally they run in watch mode behind Nginx.
- **Data fetching:** server components fetch initial data from `API_URL` with the user's cookie and the edge secret; client components use TanStack Query against same-origin `/api`. Query keys include the institution slug.
- **Forms:** React Hook Form with the contract's Zod schema (the same schema the API validates with), labels above fields, inline errors, disabled submit while pending, toast on success.
- **State:** server state in TanStack Query only. Zustand only for UI state (sidebar, dialogs, Exam Player navigation and pending-save queue).
- **Role-based navigation:** `/api/v1/me` returns the user's memberships and effective permissions per institution. Each app builds its navigation from permissions, so each role sees its own menu. Hiding a menu item is a convenience; the API enforces access regardless.
- **Design system:** `packages/ui` holds the "Classic" tokens as CSS variables (light and dark) and the shadcn/ui-based components. The Tailwind preset in `packages/config` maps tokens to utilities. App code never contains raw hex values. Fonts: Fraunces (display), Inter (UI), JetBrains Mono (codes and receipts), self-hosted.
- **States:** every data view implements loading (skeleton), empty (one next action), error (plain message and retry) and success.
- **Accessibility:** WCAG 2.2 AA, keyboard navigation, visible 2px focus ring with 2px offset, 44px touch targets in the Exam Player, `prefers-reduced-motion` respected.
- **Internationalization:** all user-facing strings go through a message catalogue from the first screen (English first). Dates and numbers use `Intl` with the institution's locale and time zone.
- **Exam Player budget:** initial JavaScript under 150 KB gzipped, no chart or rich editor libraries, no analytics or third-party scripts, works on a 3G connection and on low-end Chromebooks. Question rich text is rendered from structured JSON with a fixed component whitelist.

---

## 14. Deployment architecture

### 14.1 Environments

| Environment | Purpose | Hosting | Data |
|---|---|---|---|
| Local | Developer machines | Docker Compose: Nginx (doing the same `/api` rewrites as Vercel, plus `api.localhost` for Socket.IO), PostgreSQL 16, Redis, MinIO, Mailpit, ClamAV, and the five apps in watch mode. Unchanged by the hosting decision. | Synthetic seed only |
| CI | Lint, typecheck, unit, integration, build, E2E smoke, security scans | GitHub Actions, with Testcontainers PostgreSQL and Redis | Ephemeral |
| Preview | One per pull request, for review | Vercel preview deployments of the three apps, a Render preview environment for the API, worker and ClamAV, and a Neon branch of the staging database (synthetic data only). Vercel deployment protection is on. The socket CORS allow-list lists the exact preview origins. | Synthetic |
| Staging | Production-like, deployed from `main` | Same providers and region as production, separate projects, accounts and secrets | Synthetic; never production data |
| Production | Customer traffic | Vercel, Render, Neon, S3 in Frankfurt (ADR-032) | Real; point-in-time restore and independent backups |

Local development and production differ only in routing. Locally Nginx does what the Vercel rewrites do (same `/{aud}/api` prefixes, same `X-Edge-Secret`), and `api.localhost` stands in for `api.<domain>`. The API, worker and frontends run the same code in both.

### 14.2 Production topology (initial)

```mermaid
flowchart TB
  U["Browsers"] -->|"HTTPS pages and /api"| VC["Vercel (fra1)<br/>management, student, exam-player<br/>TLS, CDN, /api rewrite + X-Edge-Secret"]
  U -->|"WSS Socket.IO, single-use token"| API
  VC -->|"HTTPS /{aud}/api"| API
  subgraph Render["Render, Frankfurt (private network)"]
    API["api web service (2+)<br/>api.&lt;domain&gt;"]
    WRK["worker background service (2+)<br/>sweeper, delayed jobs, outbox relay"]
    AV["ClamAV private service"]
    OTEL["OpenTelemetry collector private service"]
    KV[("Render Key Value<br/>persistence on, noeviction")]
  end
  API --> KV
  WRK --> KV
  WRK --> AV
  API -->|"TLS verify-full, pooled"| NEON[("Neon PostgreSQL 16<br/>eu-central-1, PITR")]
  WRK -->|"TLS verify-full, pooled"| NEON
  NEON -. "nightly logical dump" .-> BK[("Independent backup bucket<br/>separate account")]
  API --> S3[("Amazon S3 eu-central-1<br/>private bucket")]
  WRK --> S3
  U -->|"signed URL GET/POST"| S3
  API --> OTEL
  WRK --> OTEL
  OTEL --> PROM["Prometheus + Grafana"]
  API --> SEN["Sentry"]
  VC --> SEN
```

- **Frontends** deploy to Vercel, one project per app, with the functions region set to Frankfurt. Vercel Functions only render and forward; no business logic runs there (ADR-032).
- **API and worker** run as long-running containers on Render in Frankfurt. The containers are non-root, have read-only root filesystems and use pinned image digests. Only paid instance types are used, so nothing sleeps. The worker runs continuously, because the deadline sweeper, delayed auto-submission jobs and the outbox relay depend on it. The sweeper takes a PostgreSQL advisory lock, so only one instance runs it at a time.
- **ClamAV** runs as a private service next to the worker, with no public ingress, reached by the worker on the private network (ADR-021, ADR-032).
- **PostgreSQL** is Neon in AWS `eu-central-1`, reached through its pooler in transaction mode with full TLS verification, with scale-to-zero disabled for production. Point-in-time restore comes from Neon, and a nightly logical dump goes to a backup bucket in a separate account, so recovery does not depend on one vendor. Restores are tested monthly (see [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#11-infrastructure-security)).
- **Redis** is Render Key Value on the private network, with persistence on and `noeviction` for BullMQ.
- **Object storage** is a private S3 bucket per environment. Browsers reach it only through signed URLs.
- **Region:** Frankfurt is the nearest region that all four providers offer for East African users. It is confirmed in Phase 0b against the Q2 law before real data is stored.
- **Deploys** are rolling with health checks. Database migrations follow expand-and-contract, so old and new API versions can run against the same schema during a deploy. A deploy that replaces API instances reconnects every socket, so exam-critical deploys are blocked by a change-freeze flag while large sittings are in progress.

### 14.3 Configuration and secrets

- Configuration from environment variables, validated at startup with Zod; the process refuses to start on invalid config.
- Secrets (database credentials, credential pepper, receipt signing key, MFA encryption key, edge secret, SMTP, S3 keys) come from the platforms' secret stores (Render environment groups for the API and worker; Vercel server-only environment variables for the frontends, which hold only `API_URL` and the edge secret), never from images or git. Staging, preview and production use separate values. `.env.example` files hold placeholders only.
- Frontends receive only an explicit allow-list of `NEXT_PUBLIC_*` values, none of them secret. CI scans built bundles for secret patterns.

---

## 15. Observability

| Signal | Tooling | What |
|---|---|---|
| Traces | OpenTelemetry SDK in API, worker and Next.js servers, exported via the OTel collector | Every request and job; trace context propagated into BullMQ jobs and outbox events |
| Metrics | Prometheus (scraped from `/metrics` on the private network), Grafana | RED metrics per route; queue depth, lag and failures; PostgreSQL pool usage; business metrics: active attempts, answer save latency and error rate, auto-submissions, late saves rejected, login failures, cross-tenant 404s |
| Logs | Structured JSON to stdout, collected by the platform | `requestId`, `traceId`, `institutionId`, actor IDs, route, status, latency. Never passwords, tokens, credentials, answers, answer keys or personal data beyond IDs |
| Errors | Sentry (API, worker, three frontends) | PII scrubbing on, request bodies not sent, release tagging |
| Audit | `audit_logs` table (business audit, not operational logs) | See [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#12-audit-logging) |

Initial service-level objectives (targets to verify by load testing, not guarantees):

| Objective | Target |
|---|---|
| Answer save success (acknowledged before deadline) | 99.95% of saves |
| Answer save latency | p95 under 300 ms, p99 under 1 s at the tested concurrency |
| Submission durability | 100% of acknowledged submissions retrievable after any single-node failure |
| Exam start latency | p95 under 1 s |
| Recovery point objective | 5 minutes or better (WAL archiving) |
| Recovery time objective | 1 hour for full region-level restore; minutes for single-instance failure |

---

## 16. Scalability notes

- The heaviest load is a large sitting starting at the same minute: logins, attempt starts, then a steady stream of autosaves. The design keeps that path short: one indexed session lookup (cached), one eligibility query, a few inserts per start, and a single-row upsert plus revision insert per save.
- Login storms: Argon2id is memory-hard by design, so the API runs password verification on a bounded worker pool and rate-limits per account and per IP. Exam-only credentials use HMAC verification, which is cheap.
- The delivery projection of a published exam version is immutable and cached, so starting 3,000 attempts reads the paper once.
- The roadmap's load tests (100, 500, 1,000 and 3,000 concurrent sessions) measure these paths and set the instance counts. These are test targets, not promised capacities.

---

## 17. Out of scope for the initial architecture

- Microservices, separate databases per module, event sourcing (except the future node journal), GraphQL, Kafka, Kubernetes, a separate identity provider. Each can be revisited with an ADR if a measured need appears.
- Offline delivery and local nodes before Phase 7.
- Payment gateway integration before Phase 6.
