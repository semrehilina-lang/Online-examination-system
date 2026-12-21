# Implementation Roadmap

Status: Draft for review (Phase 0a).

This document breaks the product into phases, states what each phase delivers, what it depends on, how it is accepted and which tests it must add. It follows the roadmap in [../MASTER_SPEC.md](../MASTER_SPEC.md#21-development-roadmap) and adds Phase 0b (engineering foundation) between architecture and the first business module.

---

## 1. Working rules for every phase

1. **One phase at a time.** Work happens on `phase-<n>/<topic>` branches. A phase ends with a pull request into `main`, approved by a contributor other than the author of its last commit, with the pull request template filled in with real test results.
2. **Start with a scope statement.** Each phase starts by restating scope, affected modules, planned files and risks.
3. **Small commits.** One logical change per commit through `scripts/commit.sh`, pushed with `scripts/push.sh`, each after its tests pass.
4. **Tests with the code.** Unit, integration (real PostgreSQL) and E2E tests are written in the same step as the code they cover. Cross-tenant and authorization tests are mandatory for every new endpoint.
5. **Green means green.** Lint, typecheck, tests and build all pass in CI. A failing test is fixed, never skipped or deleted.
6. **No placeholders in production paths.** Anything not done is listed as a gap in the phase report.
7. **Decisions recorded.** Significant decisions become ADRs in [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) in the same pull request.
8. **Phase report.** Features done, tests run with real results, known gaps, risks, decisions, and how to test manually.
9. **No next phase while critical tests fail.** Security and data-integrity tests of the previous phase must pass before the next phase starts.

---

## 2. Overview

| Phase | Name | Main outcome | Depends on |
|---|---|---|---|
| 0a | Architecture | Approved architecture documents (this set) | — |
| 0b | Engineering foundation | Monorepo, shared packages, local environment, CI, database baseline with RLS and audit, design system foundation | 0a |
| 1 | SaaS foundation | Authentication, authorization, Super Admin, institution applications and lifecycle, institution admins, tenant isolation, audit | 0b |
| 2 | Academic and user management | Configurable academic structure, people, memberships, enrollments, teaching assignments, imports | 1 |
| 3 | Question bank and exam builder | Questions with versions, exam builder, scheduling, publishing, immutable versions | 2 |
| 4 | Distribution and delivery | Candidates, assignments, credentials, shared links, Exam Player, server timer, autosave, submission, recovery | 3 |
| 5 | Grading, monitoring and reporting | Auto and manual grading, results, publication, appeals, live monitoring, incidents, reports, exports, notifications | 4 |
| 6 | Advanced security and commercialization | Safe Exam Browser, security levels, optional proctoring, plans and quotas, payments, enterprise sign-in, custom roles | 5 |
| 7 | Hybrid infrastructure | Local nodes, signed packages, local delivery, synchronization | 6, and proven cloud delivery |

```mermaid
flowchart LR
  P0a["0a Architecture"] --> P0b["0b Foundation"]
  P0b --> P1["1 SaaS foundation"]
  P1 --> P2["2 Academic and users"]
  P2 --> P3["3 Questions and builder"]
  P3 --> P4["4 Distribution and delivery"]
  P4 --> P5["5 Grading, monitoring, reporting"]
  P5 --> P6["6 Advanced security, commercial"]
  P6 --> P7["7 Hybrid nodes"]
  P4 -. "proven reliable in production" .-> P7
```

**Order of work (ADR-035):** the frontend track in [section 11](#11-frontend-track) runs first, against contracts and a development-only mock API. The backend phases below follow and replace the mocks feature by feature. Stage F1 delivers Phase 0b's monorepo, shared packages and design-system foundation; Phase 0b keeps the database, CI, Docker and hosting work.

Subscription quotas appear early in a minimal form (Phase 1 creates a subscription at approval; Phase 4 enforces the concurrent-attempt quota) because quota checks must exist in the code paths they protect. Plan management UI and billing come in Phase 6.

---

## 3. Phases

### 3.1 Phase 0a: Architecture

- **Deliverables:** `SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `ROLE_PERMISSION_MATRIX.md`, `SECURITY_ARCHITECTURE.md`, `EXAMINATION_WORKFLOW.md`, `HYBRID_DEPLOYMENT_DESIGN.md`, `IMPLEMENTATION_ROADMAP.md`, `TECHNICAL_DECISIONS.md`, `ARCHITECTURE_REVIEW.md`.
- **Acceptance:** documents reviewed and approved by the product owner; open questions in `ARCHITECTURE_REVIEW.md` answered or explicitly deferred.

### 3.2 Phase 0b: Engineering foundation

**Deliverables**

- pnpm workspaces and Turborepo; `apps/management`, `apps/student`, `apps/exam-player`, `apps/api`, `apps/worker` booting with health endpoints; `packages/config`, `packages/contracts`, `packages/db`, `packages/ui`.
- TypeScript strict everywhere; ESLint with module-boundary rules, bans on `$queryRawUnsafe`, `dangerouslySetInnerHTML` and raw hex colours in app code; Prettier.
- Docker Compose for local development, unchanged by the hosting decision: PostgreSQL 16, Redis, MinIO, Mailpit (email capture), ClamAV, and Nginx. Nginx mirrors the production Vercel rewrites: `/api/*` on `manage.localhost`, `my.localhost` and `exam.localhost` goes to the API's `/{aud}/api/*` prefix with the edge secret, and `api.localhost` serves Socket.IO. Local and production then differ only in routing.
- Database baseline: roles (`app_owner`, `app_runtime`, `app_routing`, `app_platform_reader`), extensions, RLS helper functions and the CI check that enforces them, `audit_logs` (partitioned), `outbox_events`, `idempotency_keys`, partition maintenance job.
- API platform layer: Zod-validated config, request context and IDs, RFC 9457 error mapping, deny-by-default guard with the undeclared-route test, tenant transaction helper, audit writer, outbox writer and relay, rate-limit service, OpenTelemetry, Prometheus metrics, Sentry integration (disabled without a DSN).
- Contracts pipeline: Zod endpoint definitions, generated OpenAPI 3.1, drift check in CI, typed client for the frontends.
- Design system foundation in `packages/ui`: Classic tokens (light and dark) as CSS variables, Tailwind preset mapping, fonts self-hosted, base components (button, input, select, dialog, toast, table, badge, skeleton, empty state, error state, sidebar, top bar), focus ring, and a development-only component preview page.
- CI (GitHub Actions): install with frozen lockfile, lint, typecheck, unit, integration with Testcontainers, build, Playwright smoke across the three apps, CodeQL, dependency scan, container scan, gitleaks, frontend bundle secret scan, migration check against a fresh database.
- lint-staged enabled in `.githooks/pre-commit`; `pnpm commit` wired to `scripts/commit.sh`.
- `.env.example` files with placeholders; startup refuses invalid configuration.
- **Production hosting** (ADR-032 to ADR-034):
  - **Vercel:** one project per frontend, functions region `fra1`, `/api` rewrites with the `X-Edge-Secret` header transform, deployment protection on previews. An ESLint rule bans `@oes/db` and Redis clients in the three apps.
  - **Render, Frankfurt:** the API as a web service on `api.<domain>`, the worker as a background worker, ClamAV and the OpenTelemetry collector as private services, and Key Value with persistence and `noeviction`. Defined as code (Render Blueprint) under `infra/`.
  - **Managed services:** Neon projects for staging and production. S3 buckets per environment, with Block Public Access, IAM users per service and CORS limited to the app origins. A backup bucket in a separate AWS account, filled by a nightly logical dump.
  - **Preview environments per pull request:** Vercel preview deployments, a Render preview environment and a Neon branch, with synthetic data only. Exact preview origins go in the socket allow-list.
  - **Deploy workflows:** staging deploys on merge to `main`; production deploys are manual and approved, with migrations run first as `app_owner`.
  - **Region confirmation:** Frankfurt is confirmed against the applicable law (Q2) before real data is stored, or the hosting decision is revisited by ADR.

**Acceptance**

- `docker compose up` and one documented command start everything locally; the three apps load through Nginx on their hosts and call the API on the same origin.
- CI is green on a clean clone; a deliberately failing test, a lint error, a secret in a test file and an undeclared route each make CI fail (demonstrated once, then reverted).
- The RLS check fails on a test table created without a policy.
- Audit and outbox rows are written in the same transaction as a sample state change in an integration test, and neither is written when the transaction rolls back.
- **Neon gate:** the baseline migration runs unchanged on a Neon branch, including the four roles with `BYPASSRLS` on `app_routing` and `app_platform_reader`, the extensions, `FORCE ROW LEVEL SECURITY`, the resolver functions and the triggers. A primary-key query from Render Frankfurt has a p95 under 5 ms. If either fails, the fallback in ADR-032 goes through a superseding ADR before work continues.
- **Rewrite checks** on a preview deployment:
  - the session cookie round-trips through the rewrite and stays host-only;
  - REST calls to `api.<domain>` without the edge secret get `404`;
  - a valid cookie sent under another audience's prefix gets `401`;
  - a cross-origin mutation fails the `Origin` check;
  - authenticated responses carry `Cache-Control: no-store` and are not cached by Vercel.
- **Socket checks:**
  - a socket token works once, then fails;
  - expired tokens, wrong origins and wrong namespaces are refused;
  - a cookie alone does not authenticate a socket;
  - revoking a session disconnects its sockets;
  - a 3-hour WebSocket soak on Render drops no connections outside deploys.
- **Worker continuity:** after a worker instance is stopped, the deadline sweeper and delayed jobs resume on the other instance within one sweep interval.

### 3.3 Phase 1: SaaS foundation

**Deliverables**

- Identity: sign-up with email verification, login, logout, sessions per audience with revocation, password reset, Argon2id, breached-password check, TOTP MFA with recovery codes, step-up, session management page.
- Access: permission catalogue and system roles seeded from `packages/contracts`, permission guard, membership resolution, platform roles.
- Institutions: application form with documents (upload, scan), review queue, start review, approve or reject with reason, resubmission after rejection, provisioning on approval (settings, subscription on the default plan, first admin invitation), activation, suspension and reactivation with reasons.
- Institution administrators: invitation flow, multiple admins, last-admin protection, MFA enforcement.
- Management Portal: login, MFA, Super Admin navigation and screens (Overview, Applications, Institutions, Plans read-only, Platform Admins, Audit), Institution Admin shell with its own navigation (Dashboard, People with administrators only, Settings, Audit).
- Audit: audit writer used by every state change in this phase; platform and institution audit views with filters.
- Break-glass support access (request, approval, expiry, audit).
- Notifications: email templates for verification, reset, invitation, application status.

**Acceptance (from the specification, plus security requirements)**

- A Super Admin can review, approve and reject institution applications; approved institutions can be activated, suspended and reactivated.
- Multiple administrators can be assigned to an institution; the last one cannot be removed.
- Institution A cannot read or change any of institution B's data through any endpoint (automated cross-tenant suite).
- Unauthorized users cannot reach privileged APIs (automated authorization matrix for every route).
- Critical operations produce audit records in the same transaction.
- Super Admins and Institution Admins cannot use the product without MFA.

**Tests:** authentication, authorization, cross-tenant isolation, institution approval, audit, rate limiting, session revocation, file upload security for application documents.

### 3.4 Phase 2: Academic and user management

**Deliverables**

- Academic years and terms with overlap protection; configurable organizational unit types and units (tree); programs; subjects and courses; academic groups and group members; course offerings; enrollments (individual and by group); teaching assignments.
- Onboarding templates that pre-fill unit types for school-shaped and university-shaped institutions (fully editable; no logic depends on the template).
- People: invite staff and teachers; create students with or without email (institution-managed accounts with setup codes); student and staff profiles; membership suspension and ending; users in several institutions with a switcher.
- Bulk imports (students, staff, enrollments) with validation report before commit.
- Teacher and Staff navigation and screens; Student Portal shell (sign-in, empty dashboard, profile).

**Acceptance**

- A school structure (year, grades, sections, subjects, teachers, students) and a university structure (faculties, departments, programs, semesters, courses, offerings, lecturers, students) can both be built without code changes, using the same screens.
- Teachers can be assigned to offerings; students can be enrolled individually and by group.
- A user can belong to two institutions with different roles and sees only the selected institution's data.
- Cross-institution access is blocked for every new endpoint.

**Tests:** academic enrollment, imports (valid, invalid, partial, duplicate rows), tree integrity (cycles, depth), date range constraints, multi-institution users, cross-tenant and authorization suites.

### 3.5 Phase 3: Question bank and exam builder

**Deliverables**

- Question banks with visibility; topics; all question types including image-based questions with alt text; immutable question versions with answer keys in a separate table; search and filters; question import (CSV/XLSX template).
- Exam builder stepper (Details, Questions, Schedule, Security, Review & Publish) with autosave, candidate preview, validation checklist.
- Exam versions, sections, random draw, policies, sittings, publishing with content hash, controlled revisions, retirement; exam types including custom names; multiple exams per offering.
- Exam templates (create an exam from a previous exam's settings and structure).
- Grading scales and rubrics (authoring; used in Phase 5).

**Acceptance**

- Teachers can create reusable questions and multiple named exams per course.
- Published exams cannot be modified by any API or SQL path (triggers tested directly).
- Editing a question after publication creates a new version; the published exam still shows the old version.
- A revision publishes as a new version; existing references stay on the old version.

**Tests:** question versioning, immutability triggers, publish validation, scheduling rules, cross-tenant and authorization suites, file upload security for attachments.

### 3.6 Phase 4: Distribution and delivery

**Deliverables**

- Exam candidates (registered and exam-only), candidate import; assignments by selection, list upload, offering or group; window overrides and extra time; revocation.
- Individual credentials (batch generation, PDF slips, CSV, reissue, revoke, expiry) and shared links with access codes and roster identity.
- Student Portal: upcoming exams, launch into the Exam Player, history, receipts.
- Exam Player: sign-in (three methods), instructions, start confirmation, questions for every type, navigation modes, mark for review, autosave protocol with offline queue, server-synced timer, connection and save indicator, text-size control, submission with confirmation, receipt, reconnection and recovery, accessibility.
- Attempt service: eligibility, deadline computation, attempt items with seeded shuffles, answer saving with idempotency and conflicts, database triggers, submission, receipts, deadline jobs and sweeper, pause/resume/extend APIs (UI in Phase 5).
- Integrity event ingestion and storage (policy actions in Phase 5, except recording).
- Concurrent-attempt quota enforcement from the subscription.
- Load test harness (k6) and the first load test runs.

**Acceptance (from the specification)**

- Both student access methods work end to end.
- Unauthorized candidates cannot enter examinations (wrong, expired, revoked credentials; link without code; code without roster match; other candidates' assignments).
- Students cannot start before the window opens or after it closes or after the cutoff.
- Manipulating the client clock or timer cannot extend examination time (tested by E2E with a shifted browser clock and by API tests sending late saves).
- Answers survive refresh, browser restart and permitted network interruptions (E2E with network emulation).
- Duplicate submissions do not corrupt attempts (parallel submit tests, submit-versus-deadline race tests).
- Load tests at 100, 500 and 1,000 concurrent attempts meet the SLOs; 3,000 is run and its results recorded.

**Tests:** student access credentials, examination timers, answer autosaving, duplicate submissions, concurrent examination sessions, candidate-response scanner for answer keys, cross-tenant and authorization suites, load tests.

### 3.7 Phase 5: Grading, monitoring and reporting

**Deliverables**

- Auto-grading for every type and scoring mode; manual grading queue by question, rubrics, anonymous marking; grading corrections and regrades.
- Results computation, adjustments with reasons and optional second approver, attempt scoring policies, publication (manual, after grading, at time), visibility levels, withdrawal; Student Portal and Exam Player result views; appeals.
- Live monitoring dashboard per sitting over Socket.IO: assigned, not started, in progress, submitted, disconnected, suspicious activity, remaining time, attempt history; supervisor role and sitting assignment; pause, resume, extend, force submit, messages.
- Incident policy engine and review workflow.
- Reports: institution overview, student performance, course and offering performance, exam statistics (item analysis: difficulty and discrimination), participation, pass and fail, teacher activity; exports to CSV, XLSX and PDF through background jobs; platform analytics for Super Admins (aggregated).
- Notifications: assignment, reminders, submission confirmation, results published, incidents, appeals; in-app inbox.

**Acceptance (from the specification)**

- Scores are calculated correctly for every type and mode, verified against hand-computed fixtures.
- Manual grading is auditable: every change has a grading revision and an audit row.
- Students see only their own results, only after publication, only at the published visibility.
- Monitoring updates are accurate: dashboard state matches the database after scripted sittings with disconnections and incidents.
- Examination activity is reviewable per attempt (events, incidents, time adjustments, revisions).

**Tests:** automatic grading, manual grading, result publication, monitoring, security incidents, exports (formula injection), cross-tenant and authorization suites, load test of monitoring with 3,000 attempts.

### 3.8 Phase 6: Advanced security and commercialization

**Deliverables**

- Safe Exam Browser integration (config key and browser exam key verification) and configurable security levels per exam.
- Optional proctoring (snapshots, screen capture, human review, AI-assisted indicators) behind consent, plan features and the privacy rules in [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#8-proctoring-and-privacy).
- Plan management UI, quota enforcement for every limit, usage metering dashboards, invoices, payment gateway integration.
- Enterprise sign-in (SAML or OpenID Connect per institution), WebAuthn, custom roles.

**Acceptance:** each feature behind a plan flag; quotas enforced on the server for every limit; proctoring evidence access audited and retention enforced; enterprise sign-in cannot cross tenants; payment webhooks verified and idempotent.

**Tests:** quota boundaries, plan changes mid-period, SEB header verification, proctoring consent and retention, SSO tenant binding, payment webhook replay.

### 3.9 Phase 7: Hybrid infrastructure

As designed in [HYBRID_DEPLOYMENT_DESIGN.md](HYBRID_DEPLOYMENT_DESIGN.md): node enrolment, packages, local delivery, journal, synchronization, conflict handling, offline operation, node monitoring, recovery testing.

**Precondition:** cloud delivery proven reliable in production sittings (see that document, section 1).

**Acceptance:** a full sitting runs offline and syncs exactly once; tampered packages and batches are refused; a revoked node is locked out; recovery drills pass.

**Tests:** hybrid synchronization, fault injection, 72-hour offline soak, node load test.

---

## 4. Cross-cutting tracks

These continue through every phase rather than being a phase of their own:

| Track | Continuous work |
|---|---|
| Security | Threat model review each phase; new endpoints in the authorization matrix; security scans green |
| Accessibility | WCAG 2.2 AA checks (axe in Playwright) on every new screen |
| Observability | Metrics, traces and dashboards for each new flow; alerts for its failure modes |
| Documentation | Architecture documents updated when the design changes; ADRs for decisions; user-facing help text |
| Performance | Query plans reviewed for new hot paths; bundle size budget for the Exam Player |
| Data protection | New personal data fields justified, minimized and added to the inventory |

---

## 5. Dependencies between modules

| Module | Needs first |
|---|---|
| identity, access, audit, files, notification (email) | platform layer (0b) |
| institution, membership | identity, access, audit |
| academic | membership |
| question-bank | academic, files |
| exam | academic, question-bank |
| distribution | exam, membership |
| delivery, integrity | distribution, exam |
| grading | delivery, question-bank |
| monitoring | delivery, integrity |
| reporting | grading, delivery, academic |
| subscription (quotas) | institution; enforcement points added as the protected features arrive |
| hybrid | delivery-core extracted, distribution, exam |

---

## 6. Definition of done (per feature)

- Contract schemas in `packages/contracts`; API validates and serializes through them.
- Business logic in services or domain classes with unit tests.
- Integration tests against real PostgreSQL covering success, validation failure, authorization failure, cross-tenant access and concurrency where relevant.
- E2E test for each user journey the feature adds.
- Loading, empty, error and success states in the UI; keyboard and screen reader checked.
- Audit rows for every state change; metrics and traces for the new paths.
- Documentation and ADRs updated.
- Lint, typecheck, tests and build green in CI.

---

## 7. Phase exit gates

A phase is complete only when:

1. Its acceptance criteria are demonstrated by automated tests (and listed in the phase report with real results).
2. Cross-tenant, authorization and data-integrity tests pass with no skips.
3. Security scans have no unresolved high or critical findings.
4. The product owner has reviewed the phase report and the manual test steps.
5. The pull request is approved and merged with every commit attributed to its real author.

A successful frontend build alone never completes a phase.

---

## 8. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Scope creep inside a phase | Delays, half-finished features | Scope statement at the start; out-of-scope items listed, not built |
| RLS mistakes (missing policy, wrong setting) | Cross-tenant leak | CI policy check; fail-closed settings; cross-tenant suite on every endpoint |
| Exam-day load higher than tested | Failed sittings | Load tests at increasing concurrency; quotas; staggered starts; change freeze during large sittings |
| Prisma limitations with RLS and partitioning | Workarounds in raw SQL | Tenant transaction helper; raw SQL migrations reviewed; ADR if Prisma blocks a requirement |
| Over-trusting browser integrity signals | Unfair accusations | Human review required; limitations documented and shown to institutions |
| Small team, three contributors | Review bottlenecks | Small pull requests per step; rotation queue; clear phase reports |
| Hosting region and data protection obligations unclear | Rework of deployment | Frankfurt chosen (ADR-032) and confirmed in Phase 0b before real data is stored; applicable law named once the first customers' country is confirmed (Q2, deferred) |
| Vercel rewrite adds latency to every answer save | Slower saves on poor connections | Rewrite runs in Vercel's CDN, not a function; client debouncing and queued saves; p95 measured from East Africa through the real path; ADR to revisit if the SLO is missed |
| Neon does not allow the `BYPASSRLS` roles | Baseline migration blocked | Phase 0b Neon gate; role-targeted policy fallback through a superseding ADR |
| A provider outage (Vercel, Render or Neon) during a sitting | Sittings interrupted | Provider status alerts; independent nightly backups; portable containers and standard PostgreSQL; sittings scheduled with the incident procedure in EXAMINATION_WORKFLOW.md |
| Provider features and regions change | Hosting rework | Facts re-checked before contracts; standard containers, PostgreSQL and S3 keep migration cost low |

---

## 9. Testing strategy

### 9.1 Levels

| Level | Tool | Scope | Runs |
|---|---|---|---|
| Unit | Vitest | Domain logic, policies, grading, deadline rules, validators, crypto helpers | Every commit |
| Integration | Vitest + Testcontainers (PostgreSQL 16, Redis) | Services with the real database: RLS, triggers, constraints, transactions, concurrency | Every commit |
| API | Supertest | HTTP contract, guards, status codes, problem details, matrix and cross-tenant suites | Every commit |
| E2E | Playwright | User journeys across the three apps through Nginx locally and through the Vercel rewrites on preview deployments, including network and clock emulation | Every pull request (smoke on every commit) |
| Accessibility | axe-core in Playwright | Every screen | Every pull request |
| Load | k6 | Exam-day workloads (section 10) | Phase 4 onward, before major releases and large sittings |
| Security | CodeQL, dependency and container scans, gitleaks, ZAP baseline | Code, dependencies, images, staging | Every pull request; ZAP nightly |
| Restore | Scripted restore into an isolated environment | Backups | Monthly |

### 9.2 Rules

- Integration tests use a real PostgreSQL with all migrations, RLS and triggers applied, connecting as `app_runtime` (never as owner), so RLS is actually exercised.
- Every test suite seeds at least two institutions so cross-tenant leaks show up as failures.
- Tests for concurrency (submit races, double starts, parallel saves) run real parallel transactions.
- Time-dependent logic takes an injected clock; tests never sleep for real time.
- Coverage targets: 90% of branches in domain and policy code (grading, deadlines, eligibility, authorization); 80% of lines overall. Coverage never replaces the mandatory categories below.

### 9.3 Mandatory test categories (from the specification)

| # | Category | First phase |
|---|---|---|
| 1 | Authentication | 1 |
| 2 | Authorization | 1 |
| 3 | Cross-tenant isolation | 1 |
| 4 | Institution approval | 1 |
| 5 | Academic enrollment | 2 |
| 6 | Question versioning | 3 |
| 7 | Examination scheduling | 3 |
| 8 | Student access credentials | 4 |
| 9 | Examination timers | 4 |
| 10 | Answer autosaving | 4 |
| 11 | Duplicate submissions | 4 |
| 12 | Automatic grading | 5 |
| 13 | Manual grading | 5 |
| 14 | Result publication | 5 |
| 15 | Monitoring | 5 |
| 16 | Security incidents | 5 |
| 17 | Concurrent examination sessions | 4 (load), 5 (monitoring) |
| 18 | File upload security | 1 (documents), 3 (attachments) |
| 19 | Backup restoration | 0b (procedure), monthly afterwards |
| 20 | Hybrid synchronization | 7 |

Once a category starts, it runs on every commit (except load and restore tests, which run on their schedule).

---

## 10. Load testing plan

**Scenarios (k6):**

1. **Login storm:** N candidates sign in within 2 minutes (mix of registered students and credentials).
2. **Start storm:** N attempts started within 3 minutes of the window opening.
3. **Steady autosave:** each candidate saves on average every 15 seconds (bursts on navigation) for 60 minutes.
4. **Deadline storm:** N attempts reach their deadline in the same minute (auto-submission) with a share of manual submits just before.
5. **Monitoring:** dashboards for each sitting subscribed while the sitting runs.

**Levels:** 100, 500, 1,000 and 3,000 concurrent sessions. These are test targets, not promised capacities.

**Path:** load runs go through the real production path (Vercel rewrite to Render in Frankfurt to Neon), with at least one load generator in East Africa, so the extra rewrite hop is in the numbers. Each run includes a socket reconnect storm, triggered by a rolling API deploy during the steady autosave scenario.

**Recorded for each run:** p50, p95 and p99 latency per endpoint; error rate by status; database CPU, connections, lock waits and slow queries; Redis and queue lag; API and worker CPU and memory; and **answer persistence reliability**: every save acknowledged to a k6 client is checked against the database after the run (target: zero lost acknowledged saves, zero duplicate receipts).

**Pass criteria:** the SLOs in [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#15-observability) at 100, 500 and 1,000; at 3,000, results are recorded and any shortfall becomes a capacity decision with an ADR, not a silent limit.

---

## 11. Frontend track

Decided by the product owner on 2026-12-21 (ADR-035). The complete frontend is built before the backend and before any deployment work. The backend phases in section 3 follow and replace the mocks feature by feature.

**Rules for every stage**

- **Contracts first:** every request and response a screen uses is a Zod schema in `packages/contracts`, matching [DATABASE_DESIGN.md](DATABASE_DESIGN.md), [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) and [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#12-api-conventions): paths under `/api/v1`, problem-details errors, pagination, decimal scores as strings, UTC timestamps. Screens import only from the contracts and the typed API client.
- **Mock API:**
  - MSW handlers in `packages/mocks`, with seed data for two institutions (one school, one university), every role, and exams in every state.
  - The mocks enforce role permissions, tenant separation, no answer keys in candidate responses, server-side timers and deadlines, and idempotent submission.
  - They run only when `NEXT_PUBLIC_API_MOCKING=enabled` in development. A build check fails if they reach a production build.
- **Scope limits:** no deployment, Docker, database, Redis or cloud work. Everything runs locally with `pnpm dev`.
- **Design system:** the Classic palette, tokens and typography in [../../AGENTS.md](../../AGENTS.md), with light and dark themes and no raw hex values in app code.
- **Screen quality:** every screen has loading, empty, error and success states, works with the keyboard only, passes axe checks, and is responsive at 375, 768, 1366 and 1920 px.
- **Tests:** component tests (Vitest and Testing Library) for forms and logic, and Playwright journeys for each stage against the mock API. Results are reported as run.
- **Workflow:** one stage per session, on branch `frontend/f<n>-<topic>`, with commits through `scripts/commit.sh`, pushes through `scripts/push.sh`, and one pull request and one stage report per stage. The report covers what was built, real test results, screenshots in both themes, gaps, and the contracts the backend must implement.

**Stages**

| Stage | Name | Scope |
|---|---|---|
| F1 | Foundation | pnpm workspaces and Turborepo; `apps/management`, `apps/student`, `apps/exam-player` (Next.js App Router, TypeScript strict); `packages/ui` (buttons, form controls, data table, dialogs, toasts, stepper, empty and error states, skeletons, status badges, file upload), `packages/contracts`, `packages/mocks`, `packages/config`; ManagementShell, StudentShell and ExamShell; role-based navigation built from permissions; theme switcher; a `/design-system` page with every component in both themes; login screens with mock sessions for every role and an institution switcher |
| F2 | Platform and institution admin | Institution application form with document upload; Super Admin overview, applications review queue, institution list and detail, suspend and reactivate, plans (read-only), platform admins, audit log; Institution Admin dashboard, administrators and staff, invitations, settings and branding, campuses, audit log; MFA enrolment and step-up prompts; account pages (profile, sessions, password) |
| F3 | Academic and people | Setup wizard (school or university template); academic years and terms; organizational unit tree editor; programs, subjects and courses, groups, course offerings; teacher, student and staff directories; enrollments and teaching assignments; bulk import with preview and error report; teacher "My courses" dashboard |
| F4 | Question bank and exam builder | Question banks and topics; question editor for every type (single and multiple choice, true/false, short answer, fill in the blank, numeric, essay, matching, ordering, images with alt text) with version history; search and filters; exam list per offering; the five-step exam builder (Details, Questions, Schedule, Security, Review & Publish) with validation checklist, candidate preview and publish; controlled revisions |
| F5 | Distribution, Student Portal and Exam Player | Candidates and imports; assignments; credential batches with printable slips and shared links with access codes; Student Portal (home, my exams, results, notifications, receipts); the complete Exam Player (all three sign-in methods, instructions, every question type, navigation modes, mark for review, autosave indicator with offline queue, server-synced timer with warning and danger states, connection indicator, text size, submit confirmation, receipt), kept lightweight and distraction-free |
| F6 | Grading, monitoring and reports | Grading queue by question, rubric scoring, anonymous marking, adjustments, results and publication, appeals; live monitoring dashboard per sitting with incidents and supervisor actions (mock live updates); reports and analytics with charts in the Classic chart palette; export requests; notification centre |
