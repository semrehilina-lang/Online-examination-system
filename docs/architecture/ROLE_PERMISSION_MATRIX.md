# Role and Permission Matrix

Status: Draft for review (Phase 0a).

This document defines who can do what: the principals, the roles, the permission catalogue, the default role-to-permission matrix, the resource-level rules that narrow every permission, and the institutional boundaries. The tables behind it are in [DATABASE_DESIGN.md](DATABASE_DESIGN.md#52-access-control). How the checks run in the request pipeline is in [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#6-request-pipeline).

The catalogue and the default matrix are code, not just documentation: they live in `packages/contracts/src/authz/` (`permissions.ts`, `roles.ts`), are seeded into the database, and drive the automated authorization tests. This document and that code must stay identical; a CI check compares them.

---

## 1. Authorization model

Every request is authorized in four layers, in this order. A request must pass all four.

| Layer | Question | Source of truth | Failure |
|---|---|---|---|
| 1. Authentication | Who is calling? | Server-side session (`user_sessions` or `candidate_sessions`) | `401` |
| 2. Membership | Does the caller belong to the institution named in the path, with an `ACTIVE` membership in an `ACTIVE` institution? | `institution_memberships`, `institutions.status` | `404` (indistinguishable from "no such institution") |
| 3. Permission | Does one of the caller's roles in that institution grant the permission the route declares? | `membership_roles`, `role_permissions` | `403` |
| 4. Resource | Is this specific resource within the caller's reach (teaching assignment, bank visibility, enrollment, assignment, sitting)? | Domain tables, checked by the owning service | `404` if the caller may not even know it exists, `403` if they can see it but not act |

```text
authorize(principal, institutionSlug, permission, resource):
  session   = resolveSession(cookie)                      -> 401 if none
  member    = resolveMembership(session.user, institutionSlug)
                                                          -> 404 if none, inactive, or institution not ACTIVE
  grants    = effectivePermissions(member)                -> union over active roles
  if permission not in grants                             -> 403
  scope     = grants[permission].scope                    -> INSTITUTION | OFFERING | BANK | SITTING | SELF
  if not withinScope(member, scope, resource)             -> 404 or 403 per rule 4
  if permission.sensitive and not recentStepUp(session)   -> 403 STEP_UP_REQUIRED
  allow
```

Platform routes replace layer 2 with "holds an active platform role". Exam Player routes replace layers 2 and 3 with "the candidate session's own assignment and attempt".

Principles:

- **Deny by default.** No permission, no access. Routes without a declared permission fail a CI check.
- **No client claims.** Roles, permissions, institution and candidate identity come from the database through the session, never from tokens, headers or bodies the client controls.
- **Least privilege.** Each role gets the smallest default set that lets that person do their job; institutions can add, not silently widen.
- **Hiding is not authorizing.** Frontends hide what a role cannot use, but the API checks every request regardless.

---

## 2. Principals

| Principal | How it authenticates | Where it can act |
|---|---|---|
| Anonymous visitor | None | Public pages: login, institution application start, invitation acceptance, password reset, exam sign-in pages |
| User | Password (Argon2id) plus MFA where required, server-side session | Management Portal and/or Student Portal, per memberships and platform roles |
| Applicant | A verified user with an application in progress | Their own application only |
| Exam candidate | Candidate session from a launch token, an individual credential, or a shared link with access code and roster identity | Exam Player, own attempt only |
| System | Worker process with a job payload | Only what the job's type allows, inside the job's institution |
| Local node (Phase 7) | Mutual TLS certificate bound to an institution | Sync endpoints for its institution only |

A user can hold platform roles and institution memberships at the same time, and memberships in several institutions with different roles in each. Membership is never an attribute of the user record.

---

## 3. Roles

### 3.1 System roles

| Role key | Scope | Purpose | Granted by | MFA |
|---|---|---|---|---|
| `SUPER_ADMIN` | Platform | Runs the SaaS: applications, institution lifecycle, plans, subscriptions, platform admins, platform audit | Another Super Admin | Required |
| `PLATFORM_SUPPORT` | Platform | Operational support: view institution status and subscriptions; tenant data only through an approved break-glass grant | Super Admin | Required |
| `INSTITUTION_ADMIN` | Institution | Runs one institution: people, roles, academic structure, settings, oversight of exams and results | Super Admin (first admin at approval), Institution Admin | Required |
| `INSTITUTION_STAFF` | Institution | Registrar or exam office: people, academic structure, enrollments, scheduling, distribution, credentials, monitoring, reports. No question content, no grading by default. | Institution Admin | Recommended; institution can require |
| `TEACHER` | Institution | Teacher or lecturer: question banks, exams, assignments, monitoring, grading and results for the offerings they teach | Institution Admin or Staff | Recommended; institution can require |
| `EXAM_SUPERVISOR` | Institution (future, schema-ready) | Invigilates assigned sittings: live monitoring, pause/resume, warnings, incident notes. No content, no grading. | Institution Admin or Staff | Recommended |
| `STUDENT` | Institution | Registered student: own exams, attempts, published results, appeals | Institution Admin or Staff (or import) | Optional |

Exam-only candidates are not users and hold no role. Their rights are fixed by the candidate session (section 6.6).

### 3.2 Teaching roles narrow the Teacher role

A `TEACHER` acts on an offering only through a `teaching_assignments` row, and that row's `role` further limits what they can do there:

| Teaching assignment role | Allowed on that offering |
|---|---|
| `LEAD` | Everything the Teacher role grants |
| `CO_TEACHER` | Everything the Teacher role grants |
| `ASSISTANT` | `exams.view`, `exams.content.view`, `exams.monitor`, `exams.attempts.supervise`, `exams.incidents.review`, `questions.view` |
| `GRADER` | `exams.view`, `exams.content.view`, `results.view`, `results.grade` |

Effective permission on an offering = permissions of the Teacher role ∩ allowance of the teaching assignment role.

### 3.3 Custom roles

The schema supports institution-defined roles (`roles.institution_id` set). Creating them in the UI is a Phase 6 feature (`institution.roles.manage`). Rules:

- An institution role can only contain `INSTITUTION`-scoped permissions (enforced by a trigger).
- A user can only grant a role whose permissions are a subset of their own effective permissions.
- System roles cannot be edited by institutions.

---

## 4. Permission catalogue

**Sensitive** permissions require a step-up: the session must have completed MFA (or re-entered the password, for roles without MFA) within the last 10 minutes.

### 4.1 Platform permissions

| Permission | Description | Sensitive |
|---|---|---|
| `platform.institutions.view` | List institutions, their status, plan and usage (no tenant data) | |
| `platform.applications.review` | Open applications, view documents, start review, request information | |
| `platform.applications.decide` | Approve or reject an application | Yes |
| `platform.institutions.manage` | Activate, suspend, reactivate institutions; edit platform-level institution fields | Yes |
| `platform.plans.manage` | Create and modify subscription plans | Yes |
| `platform.subscriptions.manage` | Assign plans, set overrides, change subscription status | Yes |
| `platform.admins.manage` | Grant and revoke platform roles | Yes |
| `platform.audit.view` | Platform audit log (platform events and tenant lifecycle events) | |
| `platform.analytics.view` | Aggregated platform analytics (no individual tenant records) | |
| `platform.support.request` | Request break-glass access to one institution | Yes |

### 4.2 Institution permissions

| Permission | Description | Sensitive |
|---|---|---|
| `institution.profile.manage` | Profile, logo, campuses, settings, domains, grading scales | |
| `institution.users.view` | View members and profiles | |
| `institution.users.manage` | Invite, import, suspend and end memberships; grant `STUDENT`, `TEACHER`, `EXAM_SUPERVISOR` | |
| `institution.admins.manage` | Grant and revoke `INSTITUTION_ADMIN` and `INSTITUTION_STAFF` | Yes |
| `institution.roles.manage` | Custom roles (Phase 6) | Yes |
| `institution.academic.view` | View years, terms, units, programs, groups, courses, offerings | |
| `institution.academic.manage` | Create and change academic structure | |
| `institution.enrollment.manage` | Enrol and withdraw students, manage group membership | |
| `institution.teaching.manage` | Assign teachers to offerings | |
| `institution.imports.run` | Run bulk imports | |
| `institution.subscription.view` | View plan, limits and usage | |
| `institution.support.approve` | Approve a platform break-glass request for this institution | Yes |
| `candidates.manage` | Create, import, disable exam-only candidates | |
| `question_banks.manage` | Create banks, change visibility, archive | |
| `questions.view` | View questions and their answer keys in visible banks | |
| `questions.manage` | Create questions and new versions, archive questions | |
| `exams.view` | View exam metadata, schedules, assignment lists | |
| `exams.content.view` | View the questions and answer keys inside exams | |
| `exams.create` | Create exams and drafts | |
| `exams.edit` | Edit draft versions | |
| `exams.publish` | Publish a draft version; start a controlled revision | |
| `exams.schedule` | Create and change sittings | |
| `exams.assign` | Assign and revoke candidates | |
| `exams.credentials.manage` | Generate, print, reissue and revoke individual credentials and access codes | Yes |
| `exams.monitor` | Live monitoring dashboard | |
| `exams.attempts.supervise` | Pause and resume attempts, send warnings and messages | |
| `exams.attempts.manage` | Extend or reduce time, force submit, void attempts, allow an extra attempt | Yes |
| `exams.incidents.review` | Review incidents, request explanations, dismiss or confirm | |
| `results.view` | View attempts, answers, scores | |
| `results.grade` | Manual grading, apply grading corrections | |
| `results.adjust` | Grade adjustments and overrides | Yes |
| `results.publish` | Publish and withdraw results | Yes |
| `results.appeals.manage` | Decide appeals | |
| `reports.view` | View reports and analytics | |
| `reports.export` | Export reports and data (CSV, XLSX, PDF) | |
| `audit.view` | Institution audit log | |

### 4.3 Self permissions

Granted implicitly to the `STUDENT` role (and in reduced form to candidate sessions). Always limited to the caller's own records.

| Permission | Description |
|---|---|
| `self.profile.manage` | Own profile, password, MFA, sessions |
| `self.exams.view` | Own assignments and schedules |
| `self.exams.take` | Launch and take own assigned exams |
| `self.results.view` | Own published results at the published visibility level |
| `self.appeals.create` | Appeal own published results within the appeal window |

The specification's example permissions (`institution.users.manage`, `institution.academic.manage`, `exams.create`, `exams.publish`, `exams.assign`, `exams.monitor`, `results.grade`, `results.publish`, `audit.view`) are all in the catalogue unchanged.

---

## 5. Default matrix

Legend: **P** platform-wide · **I** institution-wide · **O** offerings where the user has an active teaching assignment (narrowed by section 3.2) · **B** visible question banks (section 6.2) · **S** sittings the user supervises · **—** not granted.

### 5.1 Platform

| Permission | Super Admin | Platform Support |
|---|---|---|
| `platform.institutions.view` | P | P |
| `platform.applications.review` | P | — |
| `platform.applications.decide` | P | — |
| `platform.institutions.manage` | P | — |
| `platform.plans.manage` | P | — |
| `platform.subscriptions.manage` | P | — |
| `platform.admins.manage` | P | — |
| `platform.audit.view` | P | P |
| `platform.analytics.view` | P | P |
| `platform.support.request` | P | P |

Platform roles grant no institution permissions. A Super Admin who is also a member of an institution acts there only through that membership's roles.

### 5.2 Institution

| Permission | Inst. Admin | Inst. Staff | Teacher | Supervisor | Student |
|---|---|---|---|---|---|
| `institution.profile.manage` | I | — | — | — | — |
| `institution.users.view` | I | I | O (students and colleagues on own offerings) | S (candidates in own sittings) | — |
| `institution.users.manage` | I | I | — | — | — |
| `institution.admins.manage` | I | — | — | — | — |
| `institution.roles.manage` | I (Phase 6) | — | — | — | — |
| `institution.academic.view` | I | I | I | — | — |
| `institution.academic.manage` | I | I | — | — | — |
| `institution.enrollment.manage` | I | I | — | — | — |
| `institution.teaching.manage` | I | I | — | — | — |
| `institution.imports.run` | I | I | — | — | — |
| `institution.subscription.view` | I | — | — | — | — |
| `institution.support.approve` | I | — | — | — | — |
| `candidates.manage` | I | I | O | — | — |
| `question_banks.manage` | I | — | B | — | — |
| `questions.view` | I | — | B | — | — |
| `questions.manage` | I | — | B | — | — |
| `exams.view` | I | I | O | S | — |
| `exams.content.view` | I | — | O | — | — |
| `exams.create` | I | — | O | — | — |
| `exams.edit` | I | — | O | — | — |
| `exams.publish` | I | — | O | — | — |
| `exams.schedule` | I | I | O | — | — |
| `exams.assign` | I | I | O | — | — |
| `exams.credentials.manage` | I | I | O | — | — |
| `exams.monitor` | I | I | O | S | — |
| `exams.attempts.supervise` | I | I | O | S | — |
| `exams.attempts.manage` | I | — | O | — | — |
| `exams.incidents.review` | I | I | O | S | — |
| `results.view` | I | I | O | — | — |
| `results.grade` | I | — | O | — | — |
| `results.adjust` | I | — | O | — | — |
| `results.publish` | I | — | O | — | — |
| `results.appeals.manage` | I | — | O | — | — |
| `reports.view` | I | I | O | — | — |
| `reports.export` | I | I | O | — | — |
| `audit.view` | I | — | — | — | — |
| `self.*` | own | own | own | own | own |

Notes:

- Institution Staff can schedule, assign and print credentials without seeing question content (`exams.content.view` is not granted). This supports an exam office that distributes papers it cannot read.
- Teachers publish their own exams and results by default. An institution setting can require Institution Admin approval for publication (Phase 5); the permission model already supports it by removing `exams.publish` or `results.publish` from the Teacher role in that institution.
- Supervisors confirm or dismiss nothing on their own: they can review incidents and add notes; confirming an incident with consequences needs `exams.incidents.review` at scope O or I.

---

## 6. Resource-level rules

### 6.1 Offerings (scope O)

A teacher is "on" an offering when a `teaching_assignments` row exists for their staff membership and that offering, and today is between `starts_on` and `ends_on` (or `ends_on` is null). Exams, assignments, attempts, results and reports reach the offering through `exams.course_offering_id`. When a teaching assignment ends, the teacher keeps read-only access (`exams.view`, `results.view`) to exams they created, so that history stays visible, unless the institution revokes it.

### 6.2 Question banks (scope B)

| Bank visibility | View and use in exams | Edit (new versions), archive |
|---|---|---|
| `PRIVATE` | Owner | Owner |
| `COURSE_TEAM` | Teachers with an active teaching assignment on any offering of the bank's subject or course | Owner and `LEAD`/`CO_TEACHER` on such offerings |
| `INSTITUTION` | All teachers in the institution | Owner |

Institution Admins can view and manage all banks. Using a question in an exam always pins the exact question version, so later edits by its owner never change someone else's exam.

### 6.3 Sittings (scope S)

A supervisor reaches a sitting through `exam_supervisors`. They see candidate names, numbers, attempt states, remaining time and integrity events for that sitting only, and nothing after the sitting closes plus 24 hours.

### 6.4 Institution-wide (scope I)

Anything whose `institution_id` equals the resolved institution, subject to RLS. Institution Admins still go through the same services; their scope simply skips the offering filter.

### 6.5 Students (self)

- Exams: assignments whose candidate is linked to the student's own membership.
- Results: only when a `result_publications` row covers the assignment and is not withdrawn, at the publication's visibility, capped by the exam version's `review_policy`.
- Never: other candidates' data, answer keys or explanations before publication allows, statistics that identify other candidates (class averages are shown only when at least 5 results exist).

### 6.6 Exam candidates (candidate session)

- Can: read the delivery projection of their assigned exam version (no keys), start an attempt on their own assignment when eligible, save answers and flags for that attempt, send integrity events for it, submit it, read its receipt, and read their own published results at the published visibility. With an individual credential, results stay readable through a results-only session until 30 days after publication (see [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#63-individual-credentials)).
- Cannot: see any other assignment, candidate, exam, or any management or student portal resource. A candidate session is bound to one assignment.

### 6.7 Status codes for resource checks

- Another tenant's resource: `404`, always.
- Same tenant, outside the caller's scope (another teacher's private bank, an offering they do not teach): `404`, so IDs cannot be probed.
- Within scope but not permitted for this action (a `GRADER` trying to publish): `403`.

---

## 7. Institutional boundaries

1. **Tenant boundary.** No institution permission ever reaches another institution. Every query runs under RLS with the server-resolved institution (see [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#6-tenant-isolation)).
2. **Platform boundary.** Super Admins manage institutions as accounts: lifecycle, plans, subscriptions, usage. They do not read question content, answers, results or student records. Their actions on a specific institution's records (application documents, settings) run in that institution's tenant context and are audited with the platform actor.
3. **Break-glass support.** When support must see tenant data, a platform user requests a `support_access_grants` row with a reason and scope. An Institution Admin of that institution approves it (or, for an unreachable institution in an emergency, a second Super Admin approves it and the institution is notified). The grant is read-only, lasts at most 24 hours, appears in the institution's audit log, and every read under it is audited.
4. **Multi-institution users.** A user's sessions are not tied to one institution, but every request names an institution and is authorized against that membership alone. Permissions never combine across memberships.
5. **Last administrator.** The system refuses to revoke or end the last active `INSTITUTION_ADMIN` of an `ACTIVE` institution. Recovery from a lost last admin is a Super Admin action with step-up and audit.
6. **Self-escalation.** Nobody can grant themselves a role, change their own role permissions, or approve their own break-glass request or grade adjustment approval.

---

## 8. Sensitive operations

| Operation | Permission | Extra controls |
|---|---|---|
| Approve or reject an institution | `platform.applications.decide` | Step-up, reason required for rejection, applicant notified |
| Suspend or reactivate an institution | `platform.institutions.manage` | Step-up, reason, institution admins notified |
| Grant or revoke admin or staff | `institution.admins.manage` | Step-up, notification to the affected user |
| Generate or reissue credential batches | `exams.credentials.manage` | Step-up, secrets shown once, export audited |
| Extend, reduce time, void attempts | `exams.attempts.manage` | Step-up for void; reason required for all |
| Grade adjustments and overrides | `results.adjust` | Step-up, reason required; optional second approver per institution setting |
| Publish or withdraw results | `results.publish` | Step-up, confirmation dialog naming the exam and the number of candidates affected |
| Break-glass access | `platform.support.request`, `institution.support.approve` | Approval by another party, time limit, read-only, full audit |

---

## 9. Navigation by role

Each role gets its own navigation, built from effective permissions. Items a role cannot use are not shown.

| App | Role | Main navigation |
|---|---|---|
| Management | Super Admin | Overview · Applications · Institutions · Plans · Subscriptions · Platform Admins · Support Requests · Audit · Analytics |
| Management | Platform Support | Overview · Institutions · Support Requests · Audit · Analytics |
| Management | Institution Admin | Dashboard · People · Academic Structure · Courses & Offerings · Question Banks · Exams · Monitoring · Results · Reports · Audit · Settings · Subscription |
| Management | Institution Staff | Dashboard · People · Academic Structure · Courses & Offerings · Exams (schedule, assign, credentials) · Monitoring · Results · Reports |
| Management | Teacher | My Courses · Question Banks · Exams · Monitoring · Grading · Results · Reports |
| Management | Supervisor | Today's Sittings · Monitoring |
| Student | Student | Home (upcoming exams) · My Exams · Results · Notifications · Profile |
| Exam Player | Candidate | No navigation beyond the exam itself |

A user with several roles in one institution sees the union of their items. A user with memberships in several institutions picks the institution first; the navigation changes with it.

---

## 10. Testing requirements

- **Matrix tests.** For every route, a generated test calls it as each role (plus anonymous, a member of another institution and a candidate) and asserts the expected status from this matrix: 2xx, 401, 403 or 404.
- **Cross-tenant tests.** For every tenant resource route, a test creates the resource in institution A and calls it with an Institution Admin of institution B: `404`, and no row changes.
- **Scope tests.** For scope O, B and S, tests use a teacher or supervisor of the same institution without the assignment: `404`.
- **Escalation tests.** Granting a role above one's own, revoking the last admin, self-approval: refused and audited.
- **Step-up tests.** Every sensitive permission rejects a session without a recent step-up with `403 STEP_UP_REQUIRED`.
- **Undeclared route test.** Fails if any route lacks a permission or `@Public()`.

These tests are mandatory for every new endpoint (see [../../AGENTS.md](../../AGENTS.md)).
