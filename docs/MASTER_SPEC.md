# MASTER PROJECT SPECIFICATION
# Multi-Institution Online Examination Management SaaS

You are acting as a Senior Software Architect, SaaS Product Engineer, Database Architect, Security Engineer and Senior Full-Stack Developer.

Your task is to help design and develop a production-oriented, scalable, secure, multi-tenant Online Examination Management SaaS platform.

This is a long-term product, not a simple quiz application or a university project prototype.

You must understand the complete product vision, technical architecture, database requirements, security model, user journeys and implementation roadmap before writing substantial application code.

Prioritize correctness, security, maintainability, reliability, excellent UI/UX and architectural consistency.

---

# 1. PRODUCT VISION

We are building a centralized SaaS platform that allows multiple educational institutions to manage and conduct online examinations.

The platform must support:

- Primary and secondary schools.
- Universities.
- Colleges.
- Other educational institutions in future.

One central Super Admin manages the entire SaaS platform.

Educational institutions apply for registration. The Super Admin reviews and approves their applications. Once approved, each institution receives an independent operational environment.

Every institution can manage its own:

- Administrators.
- Teachers and lecturers.
- Students.
- Faculties and departments.
- Academic years and semesters.
- Grades and classes.
- Subjects and courses.
- Question banks.
- Examinations.
- Student assignments.
- Examination attempts.
- Grading.
- Results.
- Reports.

Teachers create multiple examinations for their assigned subjects or courses.

Examples include:
- Test 1.
- Test 2.
- Quiz 1.
- Midterm Examination.
- Final Examination.
- Practice Examination.
- Custom examination names.

Students can access examinations through either registered accounts or individual examination credentials.

The platform must support a future secure examination environment, advanced proctoring and hybrid cloud/local examination delivery.

## Confirmed product decisions

These decisions are final and must guide all architectural decisions:

1. Student access: Both registered student accounts and examination-only candidate access.
2. Institution onboarding: Application-based registration requiring Super Admin approval.
3. Deployment: Cloud-first with future hybrid/local examination infrastructure.
4. Initial target audience: Both schools and universities/colleges.

Do not design separate examination engines for schools and universities.

Build one shared examination engine with a configurable academic structure.

---

# 2. RECOMMENDED TECHNOLOGY STACK

Use the following technology stack unless a documented technical limitation requires an alternative.

## Frontend

- Next.js.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- TanStack Query.
- React Hook Form.
- Zod.
- Zustand.
- Socket.IO Client.

Build three separately deployable frontend applications:

1. Management Portal.
2. Student Portal.
3. Dedicated Exam Player.

All three should use shared components and API contracts where appropriate.

The Exam Player must remain lightweight, distraction-free and optimized for examination reliability.

## Backend

- NestJS.
- TypeScript.
- REST APIs.
- OpenAPI/Swagger.
- WebSockets through Socket.IO.
- Modular architecture.

Keep business logic inside services/domain layers rather than controllers.

## Database

- PostgreSQL.
- Prisma ORM.
- Native SQL migrations where required.
- PostgreSQL Row-Level Security for additional tenant isolation.

PostgreSQL is the authoritative data source.

## Infrastructure and processing

- Redis for caching, coordination and distributed state.
- BullMQ for background processing.
- Socket.IO for real-time communication.
- S3-compatible object storage for files.
- Docker for containerization.
- Nginx for reverse proxy and TLS termination.
- GitHub Actions for CI/CD.

## Testing

- Jest or Vitest for unit and integration tests.
- Supertest for backend API tests.
- Playwright for end-to-end browser testing.
- Load testing using k6 or an equivalent tool.

## Observability

- OpenTelemetry.
- Sentry.
- Prometheus.
- Grafana.

## Repository management

Use:
- pnpm workspaces.
- Turborepo.
- Shared TypeScript packages.

Do not introduce microservices during initial development.

Use a modular monolith with well-defined module boundaries.

---

# 3. SYSTEM ARCHITECTURE

Design the platform using the following architectural layers.

## Frontend layer

Management Portal:
- Super Admin.
- Institution Admin.
- Teachers/Lecturers.
- Optional Exam Supervisors.

Student Portal:
- Registered student dashboard.
- Assigned examinations.
- Examination history.
- Results where authorized.

Exam Player:
- Examination instructions.
- Questions.
- Answer selection.
- Countdown timer.
- Navigation.
- Autosaving.
- Submission.
- Connection recovery.

## Backend layer

NestJS modules:

- Authentication.
- Authorization.
- Institution Management.
- Tenant Management.
- Academic Management.
- User Management.
- Membership Management.
- Student Management.
- Teacher Management.
- Enrollment Management.
- Question Bank.
- Examination Management.
- Examination Distribution.
- Examination Access.
- Examination Delivery.
- Examination Security.
- Grading.
- Results.
- Monitoring.
- Notifications.
- Reporting.
- Subscriptions.
- Audit Management.
- Hybrid Infrastructure.

## Data layer

PostgreSQL:
- Users.
- Institutions.
- Memberships.
- Academic structures.
- Questions.
- Examinations.
- Assignments.
- Attempts.
- Answers.
- Results.
- Audit records.

Redis:
- Caching.
- Distributed coordination.
- Rate limiting.
- Temporary session coordination.
- Queue infrastructure.

Object storage:
- Question attachments.
- Institution logos.
- Imported files.
- Reports.
- Optional examination evidence.

Background workers:
- Email delivery.
- Scheduled examination processing.
- Notifications.
- Report generation.
- Data exports.
- Noncritical asynchronous processing.

---

# 4. MULTI-TENANT INSTITUTION MANAGEMENT

This is one of the most critical architectural requirements.

The platform must support multiple institutions on shared infrastructure while strictly isolating their data.

Each institution must have a unique tenant identifier.

Implement:

- Institution registration.
- Application submission.
- Application verification.
- Approval and rejection.
- Institution provisioning.
- Institution administrators.
- Institution configuration.
- Institution branding.
- Multiple campuses.
- Institution suspension.
- Institution reactivation.
- Institution audit history.

Institution lifecycle:

PENDING
UNDER_REVIEW
APPROVED
ACTIVE
SUSPENDED
REJECTED

The Super Admin must be able to manage all institutions.

Institution administrators must only manage their own institution.

Never trust an institution ID supplied by the frontend as proof of authorization.

Resolve the authenticated user's institution membership on the backend.

Implement tenant isolation through:
- Application-level authorization.
- Tenant-aware database queries.
- PostgreSQL Row-Level Security.
- Tenant-aware file storage.
- Tenant-aware caching.
- Automated cross-tenant security tests.

A user may belong to multiple institutions and have different roles in each.

Do not make institution membership a permanent attribute of the user account.

---

# 5. IDENTITY AND ACCESS MANAGEMENT

Implement a flexible identity system.

Core entities:
- Users.
- Roles.
- Permissions.
- User sessions.
- Institution memberships.
- Membership roles.
- Invitations.
- MFA configurations.

Support:

- Super Admin.
- Institution Admin.
- Institution Staff.
- Teacher/Lecturer.
- Student.
- Future Exam Supervisor.

Use RBAC with resource-level authorization.

Implement granular permissions such as:

institution.users.manage
institution.academic.manage
exams.create
exams.publish
exams.assign
exams.monitor
results.grade
results.publish
audit.view

Support multiple administrators and teachers per institution.

Teachers should only access their assigned academic offerings and permitted students.

Implement secure authentication, password recovery, email verification, MFA for privileged accounts and session revocation.

Use Argon2id for password hashing and secure server-managed sessions.

---

# 6. ACADEMIC MANAGEMENT

The academic architecture must support different institutional structures.

Do not hardcode school-specific concepts throughout the application.

## School structure

Support:

- Academic years.
- Grades.
- Classes.
- Sections.
- Subjects.
- Teachers.
- Student enrollment.

Example:

School
→ Academic Year
→ Grade 10
→ Section 10A
→ Mathematics
→ Assigned Teacher
→ Enrolled Students.

## University structure

Support:

- Academic years.
- Semesters and academic terms.
- Faculties.
- Departments.
- Programs.
- Courses.
- Course offerings.
- Lecturers.
- Student enrollment.

Example:

University
→ Faculty of Computing
→ Software Engineering Department
→ BSc Software Engineering
→ Semester 1
→ Database Systems
→ Lecturer
→ Enrolled Students.

Use configurable organizational units with parent-child relationships.

Use shared academic offering and enrollment models.

An examination must be linked to an appropriate academic offering, not depend on a hardcoded grade or department structure.

---

# 7. STUDENT MANAGEMENT AND ACCESS

Support two student access methods.

## Method A: Registered students

Students have accounts and institutional memberships.

Features:
- Login.
- Student dashboard.
- Academic enrollment.
- Assigned examinations.
- Examination schedules.
- Examination history.
- Results.
- Notifications.

## Method B: Examination-only candidates

Students do not need permanent platform accounts.

Features:
- Candidate creation.
- Bulk import.
- Candidate identifiers.
- Individual examination credentials.
- Examination assignment.
- Shared examination entry links.
- Credential expiration.
- Credential revocation.
- Attempt history.

Use a common Exam Candidate and Exam Assignment model for both methods.

Both types of students must use the same examination engine.

Do not create separate grading or result systems for guest candidates.

A shared examination URL must never provide unrestricted examination access.

---

# 8. QUESTION BANK MODULE

Teachers must be able to create and reuse questions.

Support:

- Multiple choice, single answer.
- Multiple choice, multiple answers.
- True/False.
- Short answer.
- Fill in the blank.
- Numerical questions.
- Essay questions.
- Matching.
- Ordering.
- Image-based questions.

Each question should support:
- Question text.
- Subject/course.
- Topic/chapter.
- Difficulty.
- Marks.
- Options.
- Correct answers.
- Explanations.
- Attachments.
- Version history.

Question banks must support reusable questions.

Implement question versioning so published examinations cannot be silently changed when a teacher edits the original question.

Support question search, filtering, categorization and import.

---

# 9. EXAMINATION MANAGEMENT MODULE

Teachers can create multiple examinations for their assigned subjects or courses.

Every examination should support:

- Custom examination name.
- Description.
- Subject/course.
- Academic offering.
- Examination type.
- Instructions.
- Questions.
- Total marks.
- Pass marks.
- Start date/time.
- End date/time.
- Duration.
- Maximum attempts.
- Randomized questions.
- Randomized answers.
- Question navigation settings.
- Review settings.
- Security policies.
- Result publication settings.

Support:
- Draft examinations.
- Published examinations.
- Scheduled examinations.
- Active examinations.
- Completed examinations.
- Archived examinations.

Implement immutable published examination versions.

Changing a published examination must create a new version or follow a controlled revision process.

Existing examination attempts must remain associated with their original published version.

---

# 10. EXAMINATION DISTRIBUTION

Support three distribution methods.

1. Shareable examination link with access code.
2. Individual student assignments.
3. Individual computer/session credentials.

Teachers must be able to select students, upload a student list or assign an entire eligible class/course.

Each student assignment must contain:
- Examination version.
- Candidate.
- Availability window.
- Allowed attempts.
- Access authorization.
- Assignment status.

The public examination URL only identifies the examination.

It does not authorize access.

Individual credentials must be securely generated, hashed at rest, revocable and protected against brute-force attempts.

---

# 11. EXAMINATION DELIVERY ENGINE

This is a critical component of the platform.

Implement a reliable student examination experience.

Features:
- Examination instructions.
- Countdown timer.
- Question navigation.
- Answer selection.
- Mark for review.
- Automatic answer saving.
- Connection indicator.
- Reconnection support.
- Submission confirmation.
- Automatic submission at expiration.
- Submission receipt.

## Timer requirements

The backend is authoritative.

Never rely on the student's device clock.

Calculate examination deadlines on the server.

Support separate:
- Examination availability window.
- Individual examination duration.

Example:

Availability: 9:00 AM to 12:00 PM.
Duration: 60 minutes.

A student starting at 9:30 AM receives a 10:30 AM deadline, subject to the configured examination closing policy.

The system must reject attempts outside the permitted window.

## Answer saving

Save student answers progressively.

Implement:
- Idempotent answer updates.
- Version or revision tracking where appropriate.
- Transaction-safe persistence.
- Recovery after refresh.
- Network disconnection handling.
- Conflict detection.
- Server-side validation.

Do not depend on browser local storage as the authoritative answer store.

## Submission

Final submission must be atomic and idempotent.

Repeated submission requests must not create duplicate results or corrupt attempts.

Generate a verifiable submission receipt.

---

# 12. EXAMINATION SECURITY AND ANTI-CHEATING

Implement security progressively.

## Standard security

- Server-controlled timing.
- Secure examination sessions.
- Answer autosaving.
- Examination activity logging.
- Access validation.
- Attempt limits.
- Secure question delivery.

## Browser monitoring

Use browser-supported events to detect:
- Tab visibility changes.
- Browser focus loss.
- Fullscreen exit.
- Page visibility changes.
- Connection interruptions.

Store these as examination events.

## Configurable incident policies

Allow teachers to choose:
- Record only.
- Warn student.
- Require explanation.
- Pause examination.
- Require supervisor review.
- Terminate after a configurable threshold.

Do not automatically classify every browser focus change as cheating.

## Advanced security

Design future integration for:
- Safe Exam Browser.
- Managed examination devices.
- Optional screen monitoring.
- Webcam-based monitoring.
- Human proctoring.
- AI-assisted incident analysis.

Do not claim normal JavaScript can reliably detect all installed browser extensions, external applications, AI tools or secondary devices.

AI must generate reviewable indicators, not automatically declare cheating.

Implement appropriate privacy, consent, evidence access and retention controls.

---

# 13. GRADING AND RESULTS

Support automatic and manual grading.

Features:
- Multiple-choice grading.
- True/False grading.
- Numerical answer grading.
- Configurable answer matching.
- Partial marks.
- Essay grading.
- Grading rubrics.
- Teacher review.
- Mark adjustments.
- Grade calculation.
- Pass/fail.
- Result publication.
- Student performance.
- Class/course performance.
- Examination statistics.
- Excel/PDF exports.

Maintain the original score and authorized adjustments separately.

Every grading change must be auditable.

Students must not see results before authorized publication.

---

# 14. LIVE MONITORING

Teachers and authorized supervisors need a live examination dashboard.

Display:
- Assigned students.
- Not started.
- In progress.
- Submitted.
- Disconnected.
- Suspicious activity.
- Remaining time.
- Student attempt history.

Use Socket.IO for live updates.

The server must validate and persist events before reporting them as trusted examination events.

Implement efficient real-time communication and support horizontal scaling.

---

# 15. NOTIFICATIONS AND REPORTING

Notifications:
- Institution application status.
- Administrator invitations.
- Teacher invitations.
- Examination assignments.
- Examination reminders.
- Examination submission confirmations.
- Result publication.
- Security incidents.

Support email and in-app notifications initially.

Reporting:
- Institution overview.
- Student performance.
- Teacher activity.
- Course/subject performance.
- Examination statistics.
- Participation.
- Pass/fail.
- Platform-wide SaaS analytics.

Use background jobs for expensive report generation and exports.

---

# 16. SUBSCRIPTIONS AND SAAS MANAGEMENT

Design subscription functionality into the architecture.

Support configurable plans.

Possible limits:
- Students.
- Teachers.
- Administrators.
- Campuses.
- Examinations.
- Storage.
- Concurrent examination sessions.
- Advanced security features.
- Proctoring features.

The Super Admin must be able to create and modify plans.

Enforce quotas on the backend.

Do not hardcode subscription limits throughout the application.

Payment gateway integration can be introduced after the core examination workflow is stable.

---

# 17. FUTURE HYBRID DEPLOYMENT

The initial product must run in the cloud.

Design future support for institution-hosted local examination nodes.

A local node should eventually support:

- Secure registration with the central platform.
- Authenticated communication.
- Signed examination packages.
- Encrypted local storage.
- Local examination delivery.
- Local answer persistence.
- Synchronization batches.
- Duplicate prevention.
- Conflict handling.
- Health reporting.
- Recovery after connectivity loss.

The cloud remains the authoritative institutional management and identity system.

Do not implement a separate uncontrolled copy of the database.

Do not implement offline synchronization in the initial release.

Document the node authentication, package signing, encryption, timing and synchronization architecture first.

Consider Go for local node software only if its performance and deployment advantages justify introducing another language.

---

# 18. SECURITY REQUIREMENTS

Security is mandatory throughout development.

Use OWASP ASVS as a verification baseline.

Implement:

- Tenant isolation.
- Secure authentication.
- MFA.
- RBAC and resource-level authorization.
- CSRF protection.
- XSS protection.
- SQL injection prevention.
- IDOR prevention.
- SSRF protections where relevant.
- Rate limiting.
- Secure headers.
- CSP.
- Secure file uploads.
- Private object storage.
- TLS.
- Secrets management.
- Dependency scanning.
- Container scanning.
- Database backups.
- Disaster recovery.
- Audit logging.
- Security incident monitoring.

Never expose secrets in frontend bundles.

Never return correct answers to student-facing APIs during active examinations.

Never trust browser-provided timers, submission status, role claims or institution IDs.

Use least-privilege permissions.

Test tenant isolation and authorization automatically.

Document security-sensitive design decisions.

---

# 19. UI/UX REQUIREMENTS

UI/UX is a major product priority.

The platform must look and feel like a professional commercial SaaS.

Create distinct experiences for:
- Super Admin.
- Institution Admin.
- Teacher/Lecturer.
- Student.
- Future Exam Supervisor.

Design requirements:

- Modern and professional interface.
- Consistent design system.
- Responsive layouts.
- Intuitive navigation.
- Clear dashboards.
- Accessible forms.
- Useful empty states.
- Loading states.
- Error states.
- Confirmation dialogs.
- Data tables with search/filter/sorting.
- Consistent typography and spacing.
- Clear feedback after user actions.

Teachers must be able to create examinations without requiring technical knowledge.

The examination player should be simple and distraction-free.

Do not sacrifice usability for unnecessary visual complexity.

Do not build generic dashboards that give every role identical menus.

Preserve a consistent visual language across all applications.

---

# 20. DATABASE ARCHITECTURE

Design a complete relational schema covering the following domains.

Institution:
- institutions
- institution_applications
- institution_documents
- institution_campuses
- institution_memberships
- institution_settings
- institution_domains

Identity:
- users
- roles
- permissions
- role_permissions
- membership_roles
- user_sessions
- invitations

Academic:
- academic_years
- academic_terms
- organizational_units
- academic_programs
- academic_groups
- subjects_courses
- course_offerings
- student_enrollments
- teaching_assignments

Questions:
- question_banks
- questions
- question_versions
- question_options
- question_topics
- question_attachments

Examinations:
- exams
- exam_versions
- exam_questions
- exam_schedules
- exam_policies
- exam_assignments
- exam_access_tokens
- exam_access_codes

Delivery:
- exam_attempts
- student_answers
- answer_revisions
- attempt_events
- exam_incidents
- session_devices
- submission_receipts

Results:
- grading_rubrics
- grading_records
- exam_results
- result_publications
- grade_adjustments
- result_appeals

Operations:
- subscriptions
- subscription_plans
- invoices
- usage_records
- notifications
- audit_logs

Hybrid:
- deployment_nodes
- node_assignments
- exam_packages
- sync_batches
- sync_records
- node_health_reports
- device_registrations

Define proper foreign keys, indexes, unique constraints, tenant relationships and deletion policies.

Use soft deletion selectively for recoverable administrative records, not as a substitute for proper retention policies.

Do not cascade-delete historical examination attempts, student answers or published results when an institution or user is deactivated.

---

# 21. DEVELOPMENT ROADMAP

Implement in the following order.

## Phase 0: Architecture and project foundation

Deliver:
- Architecture documentation.
- Repository structure.
- Database ERD.
- Role and permission matrix.
- Tenant isolation design.
- API conventions.
- UI design system.
- Docker development environment.
- CI/CD foundation.
- Automated testing setup.

Review and approve these deliverables before implementing the major business modules.

## Phase 1: SaaS foundation

Implement:
- Authentication.
- Authorization.
- Super Admin.
- Institution registration.
- Application review.
- Approval and rejection.
- Institution provisioning.
- Institution administrators.
- Tenant isolation.
- Audit logging.

Acceptance criteria:
- Superadmin can approve institutions.
- Approved institutions can be activated.
- Multiple administrators can be assigned.
- Institution A cannot access Institution B's data.
- Unauthorized users cannot access privileged APIs.
- Critical operations generate audit records.

## Phase 2: Academic and user management

Implement:
- Academic year and term management.
- Organizational units.
- School grades and classes.
- University faculties and departments.
- Programs and courses.
- Teacher management.
- Student management.
- Memberships.
- Enrollments.
- Bulk imports.

Acceptance criteria:
- Both school and university structures work.
- Teachers can be assigned to academic offerings.
- Students can be enrolled.
- Users can belong to multiple institutions.
- Cross-institution access is blocked.

## Phase 3: Question bank and examination builder

Implement:
- Question bank.
- Question types.
- Question versioning.
- Examination templates.
- Examination creation.
- Scheduling.
- Examination configuration.
- Publishing.
- Immutable published versions.

Acceptance criteria:
- Teachers can create reusable questions.
- Teachers can create multiple named examinations.
- Published examinations cannot be silently modified.
- Question versions remain consistent with active examinations.

## Phase 4: Examination distribution and delivery

Implement:
- Registered student access.
- Examination-only candidate access.
- Shared links.
- Individual credentials.
- Student assignments.
- Examination player.
- Timer.
- Answer saving.
- Attempt management.
- Automatic submission.
- Reconnection.

Acceptance criteria:
- Both student access methods work.
- Unauthorized candidates cannot enter examinations.
- Students cannot start before the permitted window.
- Timer manipulation on the client cannot extend examination time.
- Answers survive refresh and permitted network interruptions.
- Duplicate submissions do not corrupt attempts.

## Phase 5: Grading, monitoring and reporting

Implement:
- Automatic grading.
- Manual grading.
- Results.
- Publication.
- Live monitoring.
- Security incidents.
- Analytics.
- Exports.
- Notifications.

Acceptance criteria:
- Scores are calculated correctly.
- Manual grading is auditable.
- Students see only authorized results.
- Monitoring updates are accurate.
- Examination activity is reviewable.

## Phase 6: Advanced security and commercialization

Implement:
- Safe Exam Browser integration.
- Configurable security levels.
- Optional proctoring.
- Subscription plans.
- Usage quotas.
- Payment integration.
- Enterprise authentication integrations.

## Phase 7: Hybrid infrastructure

Implement:
- Local node registration.
- Signed examination packages.
- Local answer storage.
- Synchronization.
- Conflict handling.
- Offline operation.
- Node monitoring.
- Recovery testing.

Do not start Phase 7 until cloud examination delivery has been proven reliable.

---

# 22. TESTING AND QUALITY REQUIREMENTS

Each phase must have unit, integration and end-to-end tests.

Mandatory test categories:

1. Authentication.
2. Authorization.
3. Cross-tenant isolation.
4. Institution approval.
5. Academic enrollment.
6. Question versioning.
7. Examination scheduling.
8. Student access credentials.
9. Examination timers.
10. Answer autosaving.
11. Duplicate submissions.
12. Automatic grading.
13. Manual grading.
14. Result publication.
15. Monitoring.
16. Security incidents.
17. Concurrent examination sessions.
18. File upload security.
19. Backup restoration.
20. Hybrid synchronization when introduced.

Perform load testing using realistic examination workloads.

Test at progressively increasing concurrency, including 100, 500, 1,000 and 3,000 simultaneous examination sessions.

These are performance test targets, not guaranteed capacities.

Record response times, error rates, database load and answer persistence reliability.

Do not declare a phase complete based only on a successful frontend build.

---

# 23. DEVELOPMENT RULES FOR THE AI AGENT

These instructions are mandatory.

1. Understand the complete product before coding.
2. Do not implement the entire system in one pass.
3. Work phase by phase.
4. Do not skip architecture documentation.
5. Do not create unnecessary microservices.
6. Do not duplicate business logic across applications.
7. Do not hardcode roles, institution types or subscription limits.
8. Do not assume all institutions use the same academic hierarchy.
9. Do not implement fake security features.
10. Do not use browser-only validation for security-critical operations.
11. Do not expose sensitive examination information.
12. Do not silently modify published examinations.
13. Do not delete historical examination data through cascading deletion.
14. Do not run destructive migrations without explicit approval.
15. Do not overwrite existing environment configuration without review.
16. Do not introduce additional infrastructure without a documented reason.
17. Do not leave important production workflows as placeholders.
18. Do not claim tests passed unless they were actually executed.
19. Do not ignore failed tests.
20. Document important architectural decisions.

Before modifying existing code, inspect the current repository and understand its structure.

For every implementation phase:
- Explain the scope.
- Identify affected modules.
- Implement the work.
- Run relevant tests.
- Report completed features.
- Report remaining work.
- Document risks and architectural decisions.

Do not start another major phase while critical security or data-integrity tests from the previous phase are failing.

---

# 24. FIRST TASK: ARCHITECTURE DESIGN ONLY

At the beginning of the project, do not immediately generate the full application.

Your first task is to produce the complete architecture specification.

Deliver these documents:

1. SYSTEM_ARCHITECTURE.md
   - Overall architecture.
   - Application boundaries.
   - Module responsibilities.
   - Data flow.
   - Deployment architecture.

2. DATABASE_DESIGN.md
   - Complete database entities.
   - Relationships.
   - Constraints.
   - Indexing strategy.
   - Tenant isolation.
   - ER diagram.

3. ROLE_PERMISSION_MATRIX.md
   - All roles.
   - Permissions.
   - Institutional boundaries.
   - Resource-level authorization.

4. SECURITY_ARCHITECTURE.md
   - Threat model.
   - Authentication.
   - Authorization.
   - Tenant isolation.
   - Examination integrity.
   - Proctoring privacy.
   - API security.
   - Infrastructure security.

5. EXAMINATION_WORKFLOW.md
   - Exam creation.
   - Publishing.
   - Student assignment.
   - Candidate authentication.
   - Examination attempts.
   - Answer saving.
   - Submission.
   - Grading.
   - Results.

6. HYBRID_DEPLOYMENT_DESIGN.md
   - Cloud architecture.
   - Future local nodes.
   - Synchronization.
   - Offline operation.
   - Security boundaries.

7. IMPLEMENTATION_ROADMAP.md
   - Phases.
   - Dependencies.
   - Acceptance criteria.
   - Testing requirements.

8. TECHNICAL_DECISIONS.md
   - Technology decisions.
   - Alternatives considered.
   - Trade-offs.
   - Architectural decisions.

After generating these documents, review the architecture for inconsistencies, missing relationships, security gaps and unnecessary complexity.

Present the design for review before beginning Phase 1.

The objective is to build a reliable, secure and commercially viable examination SaaS platform that can grow from its first institutional customers to large-scale multi-institution deployment.