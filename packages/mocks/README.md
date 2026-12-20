# @oes/mocks: development-only mock API

The mock API that the frontends use during the frontend-first track (ADR-035). It answers the
contract endpoints in `@oes/contracts` with MSW, from a synthetic seed, and enforces the
rules the real API will enforce: portal (audience) binding, sessions with idle and absolute
expiry, MFA challenges, CSRF on mutations, permissions, tenant separation with 404s, rate
limits and RFC 9457 problem details. Every response is parsed with its contract, so a mock
cannot drift from it.

**It is not security.** State lives in the browser's localStorage, so anyone can read or change
it. It exists to build and test screens, nothing more.

## When it runs

Only when both are true:

- `NODE_ENV=development` (`pnpm dev`), and
- `NEXT_PUBLIC_API_MOCKING=enabled`.

Apps load it through a guarded dynamic import in `src/mocks/`. Production builds never contain
it; `pnpm check:no-mocks` builds the apps with mocking enabled and fails if any mock code,
seed data or the service worker ends up in the output.

## Development accounts

Every seeded account uses the password `Classic-Exam-2026`. Accounts with MFA accept the
fixed code `246810`. Both are synthetic and only exist in this package.

| Account | Who | Portal | MFA |
|---|---|---|---|
| superadmin@platform.example | Super Admin | Management | yes |
| support@platform.example | Platform Support | Management | yes |
| admin@greenfield.example | Institution Admin, Greenfield Secondary School | Management | yes |
| registrar@greenfield.example | Institution Staff, Greenfield | Management | no |
| j.njoroge@greenfield.example | Teacher, Greenfield | Management | no |
| m.wanjiru@greenfield.example | Exam Supervisor, Greenfield | Management | no |
| admin@highland.example | Institution Admin, Highland University | Management | yes |
| exams.office@highland.example | Institution Staff, Highland | Management | no |
| s.kimani@highland.example | Lecturer (Teacher), Highland | Management | no |
| e.nakato@highland.example | Teacher at Highland, Greenfield and Summit (suspended); student at Highland | Both | no |
| brian.ochieng@greenfield.example | Student, Greenfield | Student | no |
| s-104233.greenfield | Student with a username and no email, Greenfield | Student | no |
| abel.girma@highland.example | Student, Highland | Student | no |
| admin@summit.example | Admin of a suspended institution only (sign-in is refused) | none | yes |
| former.staff@greenfield.example | Disabled account (sign-in is refused) | none | no |

Institutions in every lifecycle state are seeded: Greenfield and Highland (ACTIVE), Riverside
(UNDER_REVIEW), Lakeview (PENDING), Eastbrook (APPROVED), Summit (SUSPENDED) and Northgate
(REJECTED).

## Developer controls

In the browser console of an app:

```js
// Slow every response down by 1.5 s
localStorage.setItem('oes-mock-controls', JSON.stringify({ latencyMs: 1500 }));
// Make one endpoint fail
localStorage.setItem('oes-mock-controls', JSON.stringify({ fail: { 'me.get': 'SERVICE_UNAVAILABLE' } }));
// Start again from the seed (also signs you out)
localStorage.removeItem('oes-mock-db');
```

## Limits of the simulation

- One session per app origin. Signing in again replaces it, like the real cookie.
- Rate limits are per identifier only; the per-IP limits cannot be simulated in a browser.
- Concurrent requests read and write the whole state, so two simultaneous writes can lose one.
- Exam, results and grading data arrive with the stages that build those screens (F3 to F5).
