# AGENTS.md: Project context for the Online Examination Management SaaS

Read this file at the start of every session. It overrides your defaults.
The full product specification is in docs/MASTER_SPEC.md. Architecture decisions are in docs/architecture/*.md once Phase 0 is done. When this file, the spec and the architecture docs disagree, stop and ask me.

## Your role
Act as a senior software architect, database architect, security engineer and senior full-stack developer building a commercial, multi-tenant exam SaaS for schools, colleges and universities. Correctness, security, data integrity and UX come before speed.

## Fixed product decisions
1. Students access exams either as registered accounts or as exam-only candidates. Both use one ExamCandidate + ExamAssignment model and one exam engine, grading and results system.
2. Institutions apply; the Super Admin approves. Lifecycle: PENDING, UNDER_REVIEW, APPROVED, ACTIVE, SUSPENDED, REJECTED.
3. Cloud-first. Hybrid local nodes come last (Phase 7) and only after cloud delivery is proven.
4. One shared academic model: configurable organizational units (parent/child), academic years and terms, course offerings, enrollments and teaching assignments. Never hardcode "grade", "department" or any institution type.

## Stack (do not change without an ADR in docs/architecture/TECHNICAL_DECISIONS.md)
- Monorepo: pnpm workspaces + Turborepo.
- apps/management (Next.js App Router), apps/student (Next.js), apps/exam-player (Next.js, minimal bundle), apps/api (NestJS modular monolith), apps/worker (NestJS + BullMQ).
- packages/ui (shadcn/ui-based design system), packages/contracts (Zod schemas + generated OpenAPI types shared by all apps), packages/config (eslint, tsconfig, tailwind preset), packages/db (Prisma schema, migrations, RLS SQL, seed).
- TypeScript strict everywhere. Tailwind, shadcn/ui, TanStack Query, React Hook Form + Zod, Zustand (UI state only), Socket.IO.
- PostgreSQL 16 + Prisma + raw SQL migrations for RLS, triggers and partial indexes. Redis, BullMQ, S3-compatible storage (MinIO locally), Docker, Nginx, GitHub Actions.
- Tests: Vitest (unit/integration), Supertest (API), Playwright (E2E), k6 (load).
- Observability: OpenTelemetry, Sentry, Prometheus, Grafana.

## Architecture rules
- Modular monolith. No microservices. Each NestJS module owns its tables and exposes services; other modules call those services, never its repositories.
- Business logic lives in services/domain classes, never in controllers or React components.
- All request/response shapes are Zod schemas in packages/contracts. The frontends never redefine them.
- PostgreSQL is the source of truth. Redis only caches, coordinates and queues.
- Every tenant-owned table has institution_id NOT NULL, an index starting with institution_id, and an RLS policy using current_setting('app.institution_id'). The API sets it per transaction from the server-resolved membership, never from a client-supplied ID.
- Never cascade-delete attempts, answers, results, grading records or audit logs. Use RESTRICT plus status fields; soft delete only for recoverable admin records.
- Published exam versions and question versions are immutable. Attempts point at the exact exam_version_id.
- Store all times as timestamptz in UTC. Display in the institution's time zone.

## Security rules (OWASP ASVS L2 baseline)
- Argon2id passwords. Server-side sessions in httpOnly, Secure, SameSite cookies. CSRF protection on cookie-authenticated mutations. MFA (TOTP) for Super Admin and Institution Admin.
- Authorize every request on the server: authenticated user, then membership in the resolved institution, then permission, then resource ownership (teaching assignment, enrollment, assignment). Return 404 for resources in other tenants.
- Never send correct answers, explanations, marks schemes or other candidates' data to student-facing APIs during an active attempt.
- The server owns time. Deadlines = min(started_at + duration (+ accommodations), window close per closing policy). Ignore client clocks except for display.
- Access codes and candidate credentials: high-entropy, hashed at rest (Argon2id or HMAC-SHA256 with a server pepper), rate-limited, revocable, expiring.
- Validate every input with Zod on the server. Parameterized queries only. Strict CSP, secure headers, private object storage with short-lived signed URLs, file type and size checks on upload.
- Every privileged or state-changing action writes an audit_logs row in the same transaction.
- No secrets in frontend bundles or in git. Use .env.example with placeholders.
- Do not build fake security. If a control cannot really work in a browser, say so and record it as a limitation.

## Design system: "Classic" (Ink Black, Warm Ivory, Deep Red)
The product should feel like a respected institution: calm, confident, printed-paper warmth, no gimmicks.

Core palette
- Ink Black #111010: text, Management Portal sidebar, dark theme background.
- Warm Ivory #F1EADC: page background, text on dark and on Deep Red.
- Deep Red #641E29: the single brand accent. Primary buttons, links, active nav, selected states, focus ring, logo mark.

Tokens: define as CSS variables in packages/ui and map them in the Tailwind preset. No raw hex values in app code.
Light (default):
  --background #F1EADC; --surface #FAF6EE; --surface-sunken #E5DCCB; --sidebar #111010; --sidebar-foreground #F1EADC;
  --foreground #111010; --muted-foreground #5E5852; --border #D6CBB6; --input #8C8172;
  --primary #641E29; --primary-hover #4F1720; --primary-foreground #F1EADC; --ring #641E29;
  --danger #A3262F; --success #2F6B4F; --warning #8A5A12; --info #1F4E79.
Dark:
  --background #111010; --surface #1C1A19; --surface-sunken #2A2725; --foreground #F1EADC; --muted-foreground #A39C93;
  --border #3A3633; --input #6B655F; --primary #E08A95; --primary-hover #F08080; --primary-foreground #111010; --ring #E08A95;
  --danger #F08080; --success #6FBF95; --warning #E0B062; --info #7FB2E0.

Usage rules
- Deep Red is an accent, not a fill. Keep it to about 10% of any screen: one primary button per view, links, active states, key numbers.
- Never show Deep Red text on Ink Black (1.6:1). On dark surfaces use the rose tint #E08A95.
- Destructive actions use --danger (#A3262F), which differs from the brand red, and always carry an icon plus a confirmation dialog.
- Status always pairs colour with an icon and a word. Never colour alone.
- Charts: Deep Red for the main series, then Ink Black, #8C8172 taupe, #1F4E79 blue and #2F6B4F green.

Typography
- Display and page titles: Fraunces (serif, optical size on, weight 600). Gives the classic feel.
- UI and body: Inter, 14px base in dense admin tables, 16px elsewhere, line-height 1.5.
- Codes, credentials, receipts: JetBrains Mono.
- Exam Player question text: Inter 18px, line-height 1.65, max 70 characters per line. Offer a text-size control (16 to 24px).

Shape and spacing
- 4px spacing grid. Radius 10px on cards and dialogs, 8px on inputs and buttons, full on badges.
- Hairline borders (1px --border) instead of heavy shadows. One soft shadow level for popovers and dialogs.
- Focus: 2px --ring outline with 2px offset on every interactive element.

App layouts
- Management Portal: Ink Black left sidebar with ivory text and a Deep Red indicator bar on the active item; ivory canvas; white-ivory (#FAF6EE) cards. Each role gets its own nav. Never show one menu to every role.
- Student Portal: no sidebar. Top bar in ivory with a Deep Red underline on the active tab. Large, friendly cards for upcoming exams.
- Exam Player: ivory page, ink text, no sidebar, no brand noise. Thin top bar with exam title, a server-synced timer and a connection/save indicator. The timer is neutral ink, turns --warning at 5 minutes and --danger at 1 minute. Never use red to signal anything else in the player.

UX rules
- Every data view has loading (skeletons), empty (explains the next step with one action), error (plain message + retry) and success states.
- Tables: search, filters, sorting, pagination, column visibility, bulk actions where useful.
- Forms: labels above fields, inline Zod errors, disabled submit while pending, toast on success.
- Confirm destructive or irreversible actions with a dialog that names the object.
- WCAG 2.2 AA: keyboard navigation, visible focus, aria labels, 44px touch targets in the Exam Player.
- Teachers must be able to build an exam with no technical knowledge: use a stepper (Details, Questions, Schedule, Security, Review & Publish).

## How you work
1. Inspect the repository before changing anything. Read the relevant architecture docs.
2. Work only on the phase I give you. Do not start the next phase.
3. At the start, restate the scope, list affected modules and planned files, and name the risks.
4. Build in small, reviewable steps. Commit after each working step with a clear message.
5. Write tests with the code: unit, integration (real Postgres via Docker or Testcontainers) and E2E for user journeys. Cross-tenant and authorization tests are mandatory for every new endpoint.
6. Run lint, typecheck, tests and build. Never claim a test passed unless you ran it and saw it pass. Never skip or delete a failing test to get green.
7. No placeholders, TODO stubs or mock data in production paths. If something is out of scope, say so in the report.
8. Never run destructive migrations, drop data or overwrite .env files without asking me.
9. Record every significant decision as an ADR in TECHNICAL_DECISIONS.md.
10. End each phase with a report: features done, tests run with real results, known gaps, risks, decisions, and how I can test it manually.

## Git and commits
- Never run git commit directly. Stage the files for one logical change, then run scripts/commit.sh "<type>: <message>" (pnpm commit "<type>: <message>" once package.json exists). The script picks the next contributor.
- One logical change per commit. Commit after each working step, once its tests pass.
- Never change git config, never commit under an identity outside .github/contributors.json, never amend or rebase pushed commits, never force-push main.
- Work on a branch per phase (phase-<n>/<topic>), push with scripts/push.sh after each step, and finish each phase with a pull request.
