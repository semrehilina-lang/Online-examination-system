## Scope

<!-- Phase and topic. What this pull request delivers and what it deliberately leaves out. -->

- Phase:
- Modules affected:
- Out of scope:

## Tests run (real results)

<!-- Paste the commands you ran and their actual output summary. Do not claim a test passed unless you ran it and saw it pass. -->

| Check | Command | Result |
|---|---|---|
| Lint | | |
| Typecheck | | |
| Unit / integration | | |
| E2E | | |
| Build | | |

## Screenshots

<!-- UI changes: before/after, light and dark, loading/empty/error states. Remove this section if there are no UI changes. -->

## Security checklist

- [ ] Tenant isolation: every new tenant-owned table has `institution_id NOT NULL`, an index starting with it and an RLS policy; queries run with `app.institution_id` set from the server-resolved membership.
- [ ] Cross-tenant tests: resources of another institution return 404.
- [ ] Authorization: every new endpoint checks authentication, membership, permission and resource ownership on the server, with tests.
- [ ] No answer keys in student APIs: correct answers, explanations, marks schemes and other candidates' data are never sent to student-facing endpoints during an active attempt.
- [ ] Audit logs: every privileged or state-changing action writes an `audit_logs` row in the same transaction.
- [ ] Inputs validated with Zod on the server; no secrets in code or frontend bundles.

## Decisions and risks

<!-- ADRs added to docs/architecture/TECHNICAL_DECISIONS.md, known gaps, risks. -->

## How to test manually

<!-- Steps a reviewer can follow. -->
