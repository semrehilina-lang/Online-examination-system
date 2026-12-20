# Examination Workflow

Status: Draft for review (Phase 0a).

This document follows an exam from question authoring to published results: what each actor does, what the system checks, which records change, and how failures are handled. Tables are defined in [DATABASE_DESIGN.md](DATABASE_DESIGN.md); permissions in [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md); security rationale in [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#7-examination-integrity).

---

## 1. Overview

```mermaid
flowchart TB
  subgraph Author["Authoring (Teacher)"]
    QB["Question bank:<br/>questions and immutable versions"]
    DR["Exam draft:<br/>details, questions, schedule, security"]
    PUB["Publish:<br/>immutable exam version"]
  end
  subgraph Distribute["Distribution (Teacher or Staff)"]
    SIT["Sittings (windows)"]
    ASG["Assignments:<br/>candidate, window, attempts, access method"]
    CRD["Credentials or access codes"]
  end
  subgraph Deliver["Delivery (Candidate)"]
    AUTH["Candidate sign-in"]
    ATT["Attempt: server deadline,<br/>autosave, events"]
    SUB["Submission and receipt"]
  end
  subgraph Assess["Assessment (Teacher)"]
    GRD["Auto and manual grading"]
    RES["Results, adjustments"]
    REL["Publication, appeals"]
  end
  QB --> DR --> PUB --> SIT --> ASG --> CRD --> AUTH --> ATT --> SUB --> GRD --> RES --> REL
```

---

## 2. Question authoring and versioning

1. A teacher creates a question in a bank they can edit (see [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md#62-question-banks-scope-b)). The editor is type-specific: choices, blanks, numeric value and tolerance, match pairs, order, rubric for essays.
2. Saving creates `questions` (first time) and a new immutable `question_versions` row with its `question_options`, `question_answer_keys`, topics and attachments, in one transaction. `questions.current_version_id` points to it.
3. Editing never changes an existing version: every save creates version N+1. Exams that already use version N keep using version N.
4. If the candidate-facing content and the key are identical to the current version (same content hash and key), no new version is created.
5. Archiving a question hides it from the bank pickers. Exams that use it are unaffected.
6. Exam drafts that use an older version show "a newer version of this question exists" with a one-click update. Published versions never change.

Validation on save (Zod per type, enforced on the server):

| Type | Rules |
|---|---|
| Single choice | 2–10 options, exactly 1 correct |
| Multiple choice | 2–15 options, at least 1 correct, scoring mode set |
| True/False | Fixed two options, 1 correct |
| Short answer | At least 1 accepted answer; matching options (case, whitespace, accents, optional pattern) |
| Fill in the blank | 1–20 blanks in the stem, accepted answers per blank, marks split rule |
| Numeric | Correct value, tolerance (absolute or relative), optional unit label (displayed, not graded) |
| Essay | Optional word limit; rubric optional but recommended |
| Matching | 2–15 prompts, 2–20 targets, each prompt mapped to one target; scoring mode |
| Ordering | 2–15 items, a correct order, scoring mode |
| Image-based | Any type above with images on the stem or options; every image needs alt text |

---

## 3. Building an exam

The exam builder is a stepper so a teacher needs no technical knowledge. Every step autosaves the draft version.

| Step | What the teacher sets | Stored in |
|---|---|---|
| 1. Details | Title (custom name such as "Test 1"), exam type, course offering (only offerings they teach), description, instructions | `exams`, draft `exam_versions` |
| 2. Questions | Sections, questions picked from banks or created inline (inline questions go into a bank, so they are reusable), marks per question, shuffle options per question, random draw per section | `exam_sections`, `exam_questions` |
| 3. Schedule | Duration, maximum attempts, one or more sittings with windows, closing policy, late-start cutoff | `exam_versions`, `exam_policies`, `exam_schedules` (inert until published) |
| 4. Security | Navigation (free, linear, linear without return), shuffling, single device, fullscreen recording, incident rules, access methods allowed, review policy, result release | `exam_policies` |
| 5. Review & Publish | Checklist of validation results, preview as a candidate (rendered from the real delivery projection), publish | `exam_versions.status` |

Publish validation (all must pass; the checklist shows each one in plain words):

- At least one question; every question has marks above 0.
- Total marks computed; pass marks, if set, not above total.
- Duration between 1 minute and 24 hours; attempts at least 1.
- Every section with a random draw has enough questions, all with equal marks.
- Every image has alt text; every attachment is `AVAILABLE` (scanned).
- Every sitting window closes after it opens and is long enough for at least one minute of work.
- Grading scale (if any) belongs to the institution.
- The course offering is not `CANCELLED` or `COMPLETED`.

---

## 4. Publishing and revisions

### 4.1 Publish

`POST /api/v1/institutions/{slug}/exam-versions/{id}/publish` with `exams.publish` on the offering:

1. Lock the draft version row (`FOR UPDATE`); confirm it is still `DRAFT` and its `version` matches `If-Match`.
2. Run the validations above.
3. Compute `total_marks` and the canonical `content_hash` (sections, item order, question version IDs, marks, policies).
4. Set `status = PUBLISHED`, `published_at`, `published_by`. From this commit on, triggers make the version, its sections, items and policies immutable.
5. Set `exams.latest_published_version_id` and `exams.status = PUBLISHED`.
6. Warm the delivery projection cache (via outbox), write the audit row (`exam.version.published` with the content hash).

### 4.2 Controlled revision

A published version can never be edited. To change an exam after publishing:

1. `POST .../exams/{id}/revisions` creates a new `DRAFT` version copied from the published one (`based_on_version_id`), with a required `revision_reason`. Sittings are copied as drafts.
2. The teacher edits and publishes it as version N+1.
3. Existing attempts stay on the version they started with.
4. Assignments: on publishing N+1 the teacher chooses, per sitting, whether assignments that have **not started** move to N+1 or stay on N. Assignments with an attempt in progress or finished never move.
5. Version N can be retired (`RETIRED`) once no assignment that can still start points to it.

```mermaid
stateDiagram-v2
  [*] --> DRAFT: create exam or start revision
  DRAFT --> PUBLISHED: publish (validated, hashed)
  DRAFT --> [*]: delete draft
  PUBLISHED --> RETIRED: retire (no startable assignments)
```

Exam-level status (`DRAFT`, `PUBLISHED`, `ARCHIVED`, `CANCELLED`) is stored. Whether an exam is "Scheduled", "Active" or "Completed" is computed from its sittings and the server clock when displayed, so it can never be stale.

---

## 5. Scheduling and timing

### 5.1 Windows and duration

- A **sitting** (`exam_schedules`) has an availability window: `window_opens_at` to `window_closes_at`.
- An **assignment** may override the window for one candidate (make-up exam, different time zone arrangement).
- The **duration** is per attempt. **Extra time** (`extra_time_minutes`) is an accommodation on the assignment.
- All times are stored in UTC and shown in the institution's (or campus's) time zone, with the zone named on screen.

Effective values for an assignment:

```text
open   = assignment.window_opens_at_override  ?? schedule.window_opens_at
close  = assignment.window_closes_at_override ?? schedule.window_closes_at
allot  = version.duration_minutes + assignment.extra_time_minutes
```

### 5.2 Start rules

A start at server time `now` is allowed only if:

- `open <= now < close`;
- `late_start_cutoff_minutes` is null, or `now <= open + cutoff`;
- under `HARD_CLOSE`, at least 1 minute remains before `close`.

### 5.3 Deadline

```text
HARD_CLOSE:     deadline_at = min(now + allot, close)
FULL_DURATION:  deadline_at = now + allot
```

`HARD_CLOSE` is the default for new exams, with a network grace of 10 seconds; both are configurable per exam (product decision Q4). `FULL_DURATION` lets a late starter use the full duration even past the window close; the late-start cutoff is what stops someone from starting at 11:59. When `HARD_CLOSE` shortens the attempt, the player shows "You will have N minutes, because the exam window closes at 12:00" before the candidate confirms the start.

Worked example from the specification (availability 09:00–12:00, duration 60 minutes):

| Candidate starts | Extra time | Policy | Deadline |
|---|---|---|---|
| 09:30 | 0 | either | 10:30 |
| 11:30 | 0 | `HARD_CLOSE` | 12:00 (30 minutes) |
| 11:30 | 0 | `FULL_DURATION` | 12:30 |
| 11:30 | 15 | `FULL_DURATION` | 12:45 |
| 08:55 | 0 | either | Refused: window not open |
| 12:00 | 0 | either | Refused: window closed |
| 10:45, cutoff 30 min | 0 | either | Refused: late-start cutoff 09:30 passed |

### 5.4 Changing time during an attempt

| Change | Who | Effect |
|---|---|---|
| Extension | `exams.attempts.manage` | `deadline_at += seconds`, reason required; may go past window close |
| Reduction | `exams.attempts.manage` | `deadline_at -= seconds`, never before now plus 1 minute; reason required |
| Pause | `exams.attempts.supervise` or incident policy | Status `PAUSED`; answers rejected while paused; the timer stops |
| Resume | `exams.attempts.supervise` | `deadline_at += paused duration` (pause credit), may go past window close |
| Window change on the sitting | `exams.schedule` | Affects attempts not yet started; running attempts keep their deadlines unless explicitly adjusted |

Every change is an `attempt_time_adjustments` row plus an audit row, and is pushed to the player over Socket.IO.

---

## 6. Distribution

### 6.1 Candidates

- **Registered students** get an `exam_candidates` row automatically the first time they are assigned (`kind = REGISTERED_STUDENT`, linked to their student profile).
- **Exam-only candidates** are created individually or by CSV/XLSX import (`candidates.manage`) with a display name and a candidate number (generated if not given), optionally an email and the institution's own reference. They have no password and no portal account.
- Both kinds use the same assignments, attempts, grading and results.

### 6.2 Assignments

Teachers and staff assign a published version's sitting to candidates by:

- selecting candidates or students;
- uploading a list (matched by student number, candidate number or external reference; unmatched rows reported, nothing created until the teacher confirms);
- assigning a whole course offering (all `ENROLLED` students) or an academic group.

Each assignment records version, sitting, window override, allowed attempts, extra time, access method, status and source. Assigning the same candidate twice to the same exam is refused (unique index). Revoking an assignment blocks new starts and invalidates its credential; an attempt already in progress continues unless the revoker also chooses to terminate it (reason required).

### 6.3 Individual credentials

- Generated per assignment in batches (`exams.credentials.manage`, step-up). Each credential is a public lookup ID and a 60-bit secret.
- The secret is shown once: on screen, as printable PDF slips (candidate name, number, exam, sitting, lookup ID, secret, sign-in URL) and optionally as CSV. The server stores only the HMAC.
- A credential has two scopes with different lifetimes (ADR-031):

| Scope | What the candidate can do | Allowed until |
|---|---|---|
| Attempt | Sign in to start or resume an attempt | The assignment's effective window close plus 24 hours |
| Results | Sign in to view their own published results and receipts (read-only) | 30 days after the publication that covers the assignment; not before publication |

- Signing in after attempt access has ended opens a results-scoped session if a publication covers the assignment and is less than 30 days old; otherwise the generic "not valid" message is shown. After 30 days, results are available only through the institution.
- Credentials can be revoked at any time, which ends both scopes, or reissued (reissue revokes the old one).
- Candidates who signed in through a shared link (section 6.4) have no personal credential, so they see published results through the institution unless the institution also issues them individual credentials.

### 6.4 Shared link with access code

- A sitting can have one or more access codes, each with a public `link_id` URL (`https://exam.<domain>/e/{linkId}`), a validity period, an optional use limit and optional allowed IP ranges.
- The code is announced to the room or sent separately from the link. Candidates must also identify themselves against the roster (section 7.3). The link alone never grants access.

---

## 7. Candidate authentication

### 7.1 Registered student

```mermaid
sequenceDiagram
  autonumber
  actor S as Student
  participant SP as Student Portal
  participant API as API
  participant R as Redis
  participant EP as Exam Player

  S->>SP: Open "My Exams", choose an available exam
  SP->>API: POST /api/v1/institutions/{slug}/me/assignments/{id}/launch
  API->>API: Check session, membership, assignment ownership, eligibility now
  API->>R: Store launch token hash (60 s, single use)
  API-->>SP: Redirect URL https://exam.<domain>/launch#token
  SP->>EP: Browser navigates (token in URL fragment, never sent to logs)
  EP->>API: POST /api/v1/exam-sessions {launchToken}
  API->>R: GETDEL launch token
  API->>API: Re-check eligibility, create candidate session, audit
  API-->>EP: Set-Cookie __Host-oes_x, assignment summary and instructions
```

### 7.2 Individual credential

1. The candidate opens `https://exam.<domain>` and enters the lookup ID and secret from their slip.
2. The API resolves the lookup ID to its institution, checks rate limits, verifies the HMAC in constant time, checks expiry and revocation, and checks the assignment is `ASSIGNED`.
3. On success it creates a candidate session bound to that assignment and shows the instructions. If attempt access has ended (section 6.3), it creates a results-scoped session instead, when results are published and less than 30 days old. Failures return one generic message ("These details are not valid for an exam that is open now.") and are counted.

### 7.3 Shared link and access code

1. The candidate opens `/e/{linkId}`. The page shows the exam title and sitting only.
2. They enter the access code and their identity from the roster: candidate number (or student number), plus date of birth or a personal PIN if the institution enabled that.
3. The API verifies the code (HMAC, validity, use limit, IP range), then finds an `ASSIGNED` assignment in that sitting for that identity. No match, no entry. Self-registration through a shared link is not supported: candidates must be on the roster (product decision Q6 in [ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW.md#5-product-owner-decisions)).
4. On success, a candidate session is created as in 7.2.

---

## 8. Attempt lifecycle

```mermaid
stateDiagram-v2
  [*] --> IN_PROGRESS: start (eligibility passed, deadline computed)
  IN_PROGRESS --> PAUSED: supervisor or incident policy
  PAUSED --> IN_PROGRESS: resume (pause credited)
  IN_PROGRESS --> SUBMITTED: candidate submits, or deadline reached
  PAUSED --> SUBMITTED: supervisor forces submission
  IN_PROGRESS --> TERMINATED: incident policy threshold or supervisor
  PAUSED --> TERMINATED: supervisor
  SUBMITTED --> VOIDED: staff voids with reason
  TERMINATED --> VOIDED: staff voids with reason
```

- `SUBMITTED` and `TERMINATED` both freeze answers and produce a receipt; both are graded. `TERMINATED` is flagged on the result for review.
- `VOIDED` removes the attempt from scoring (its result is `VOIDED`); the data is kept. Voiding can give the candidate an extra attempt (staff choice, recorded).
- Assignment status: `ASSIGNED` until no further attempt is possible (attempts used up or window closed), then `COMPLETED` or `EXPIRED` (never attempted).

---

## 9. Delivery

### 9.1 Starting an attempt

`POST /api/v1/attempts` from the candidate session, with `Idempotency-Key`:

1. Lock the assignment row (`FOR UPDATE`) to serialize concurrent starts.
2. If an open attempt exists, return it (a second tab or a retry is not a new attempt).
3. Check eligibility (section 5.2), attempts remaining, institution `ACTIVE`, assignment `ASSIGNED`, and the plan's concurrent-attempt quota.
4. Create `exam_attempts` with `attempt_no`, `started_at = now`, `deadline_at` (section 5.3), `network_grace_seconds` from policy, a random `shuffle_seed`.
5. Build `attempt_items`: apply section draws and shuffles with the seed, store item order and option order.
6. Write audit (`attempt.started`), outbox (`attempt.deadline` delayed job, monitor update).
7. Return the attempt, its items with the delivery projection (stem, interaction, options in the attempt's order, attachment references; no keys), and the clock.

### 9.2 Navigation and review flags

- `FREE`: any order. `LINEAR`: forward order, may return. `LINEAR_NO_RETURN`: the server tracks `current_item_position` and rejects saves to earlier items (`409 ITEM_LOCKED`).
- "Mark for review" is a flag on the answer, saved like an answer.
- The question palette shows answered, unanswered and flagged items with icon and text, not colour alone.

### 9.3 Autosave protocol

Client side (Exam Player):

1. Each change marks the item dirty. Saves are debounced (1 s for choices, 2 s while typing text) and also sent on navigation, on blur and before submit.
2. Each save carries a new `mutationId` (UUID), the `baseRevision` the client last saw for that item, the full current response and the review flag. One request per item in flight at a time; newer changes wait and replace older pending ones.
3. Failed saves retry with exponential backoff (0.5 s doubling to 8 s) until acknowledged or the deadline passes. Pending saves are kept in memory and mirrored to IndexedDB so a crash or reload can resend them. Local storage is a retry buffer, never the record.
4. The save indicator shows: "Saving…", "All answers saved", "Offline: N answers waiting", "Reconnecting…", always with an icon and words.

Server side, `PUT /api/v1/attempts/{attemptId}/answers/{examQuestionId}`:

```text
BEGIN; set tenant context from the candidate session
SELECT attempt FOR SHARE                         -- submission takes FOR UPDATE, so saves and submit serialize
require attempt.status = IN_PROGRESS              -- else 423 ATTEMPT_NOT_IN_PROGRESS
require now <= deadline_at + grace                -- else 423 DEADLINE_PASSED (and LATE_SAVE_REJECTED event)
require item in attempt_items, navigation allows  -- else 404 or 409 ITEM_LOCKED
if answer_revisions has (attempt, mutationId):    -- retry of an already applied save
    return 200 with that revision                 -- idempotent
SELECT student_answers row FOR UPDATE (or none)
if current.revision <> baseRevision:
    return 409 REVISION_CONFLICT with current answer
validate response against the question type and option keys of this item
upsert student_answers (revision + 1, last_mutation_id, updated_at)
insert answer_revisions
update attempt.last_activity_at if older than 30 s
COMMIT
return 200 { revision, savedAt }
```

A `409 REVISION_CONFLICT` means another window changed the answer. The player loads the server's answer, tells the candidate, and does not overwrite it silently.

### 9.4 Clock synchronization

- `GET /api/v1/attempts/{id}/clock` returns `serverNow`, `deadlineAt`, `status`.
- The player samples three times at start, takes the sample with the smallest round trip, and computes `offset = serverNow + rtt/2 - localNow`. It re-syncs every 60 s and whenever the tab becomes visible again.
- The countdown displays `deadlineAt - (localNow + offset)`. Deadline changes (extension, pause, resume) arrive over Socket.IO and are confirmed by the next clock call.
- The timer is ink by default, turns warning colour at 5 minutes and danger colour at 1 minute, with a visual alert (no sound) and a screen-reader announcement at those points.

### 9.5 Reconnection and recovery

- Connection loss is detected by failed requests and Socket.IO disconnects. The player keeps working offline: the candidate can still read loaded questions and answer them; saves queue.
- The server records `CONNECTION_LOST` when the socket drops and `CONNECTION_RESTORED` on reconnect (server-observed events).
- On reload or a new device (if allowed), `GET /api/v1/attempts/current` returns the attempt, items, current answers with revisions, flags, position and clock. Pending local saves whose revision is already on the server are dropped; others are resent.
- If the deadline passes while offline, unsent answers are lost; the player says so plainly when it reconnects and shows the receipt of the automatic submission.

---

## 10. Submission

### 10.1 Candidate submission

1. The candidate presses "Submit". The confirmation dialog lists unanswered and flagged questions and any answers still saving. Submit waits (up to 10 s) for pending saves.
2. `POST /api/v1/attempts/{id}/submit` with `Idempotency-Key`.

### 10.2 Server algorithm (all submission paths)

```text
BEGIN; set tenant context
SELECT attempt FOR UPDATE
if status in (SUBMITTED, TERMINATED): return existing receipt   -- idempotent, 200
if status not in (IN_PROGRESS, PAUSED): 409 INVALID_STATE
reason = CANDIDATE | DEADLINE | SUPERVISOR | POLICY_TERMINATION
digest = SHA-256(canonical JSON of student_answers ordered by item position)
update attempt: status, submitted_at = now, submit_reason
insert submission_receipts (receipt code, digest, payload, HMAC signature, key id)
update assignment status if no further attempt is possible
insert outbox: grading.attempt_submitted, notification.submission_confirmed, monitor.attempt_updated
insert audit_logs: attempt.submitted
COMMIT
return receipt
```

- The candidate sees the receipt code, the submission time in the institution's time zone, the number of answered items, and can download a PDF receipt. Registered students also find it in the Student Portal.
- Repeated or concurrent submits return the same receipt; the unique constraint on `submission_receipts.attempt_id` makes a second receipt impossible.

### 10.3 Automatic submission

- At start, an outbox row schedules a delayed `attempt.deadline` job for `deadline_at + grace`. When deadlines change, a new job is scheduled; the job re-reads the attempt and does nothing if the deadline moved or the attempt is closed.
- A sweeper runs every minute (single runner via advisory lock): `SELECT ... FROM exam_attempts WHERE status = 'IN_PROGRESS' AND deadline_at + network_grace_seconds * interval '1 second' < now() FOR UPDATE SKIP LOCKED LIMIT 500`, then submits each with reason `DEADLINE`. Correctness does not depend on Redis.
- Paused attempts are not auto-submitted; a pause longer than 60 minutes alerts the supervisor and the teacher.

### 10.4 Receipt verification

Staff (with `results.view`) and the candidate can verify a receipt code: the API recomputes the digest from stored answers and checks the signature. A mismatch is a critical alert.

---

## 11. Integrity events and incidents

1. The player sends events (`POST /api/v1/attempts/{id}/events`, batched, rate-limited). The server stamps `received_at`, stores `attempt_events` (`CLIENT_REPORTED`), and adds its own `SERVER_OBSERVED` events (connection loss, device change, late saves rejected).
2. The incident policy engine evaluates the exam's `incident_rules` per event type: count within the attempt and within a sliding window, compared to thresholds.
3. Actions, as configured by the teacher:

| Action | Effect |
|---|---|
| Record only | Event stored; visible to reviewers |
| Warn student | Player shows a neutral warning naming the behaviour; `WARNING_SHOWN` event |
| Require explanation | Player asks for a short explanation before continuing (timer keeps running); incident `EXPLANATION_REQUESTED` |
| Pause examination | Attempt `PAUSED`; supervisor or teacher must resume; pause credited |
| Require supervisor review | Incident `UNDER_REVIEW` flagged live on the monitoring dashboard; attempt continues |
| Terminate after threshold | When the count reaches the threshold, attempt `TERMINATED` with reason; the candidate sees why |

4. Every incident is reviewed by a human with `exams.incidents.review`: dismiss or confirm, with a note. Confirmation never changes the score by itself; consequences go through grading adjustments or voiding with reasons.
5. Defaults are lenient: record only, except fullscreen exits when fullscreen recording is on (warn). Nothing is classified as cheating automatically.

---

## 12. Grading

### 12.1 Automatic grading

On `grading.attempt_submitted`, the worker loads the attempt's items with the grading projection (keys from `question_answer_keys`, plus any `grading_corrections` for the version) and writes one `grading_records` revision per item.

| Type | Scoring modes |
|---|---|
| Single choice, True/False | Full marks if the selected option is correct, otherwise 0. Optional negative marking: a fraction of the item's marks deducted for a wrong answer, never below 0 for the item unless the exam allows negative item scores |
| Multiple choice | `ALL_OR_NOTHING`; `PARTIAL_CREDIT`: each correct option selected earns marks/correct-count, each incorrect option selected deducts the same, floor 0 |
| Short answer, Fill in the blank | Normalize (Unicode NFC, trim, collapse spaces, case-insensitive by default, optional accent folding), compare with accepted answers; optional pattern with an RE2-compatible engine; per-blank marks; optionally send non-matching answers to manual review instead of scoring 0 |
| Numeric | Parse canonical decimal; correct if within absolute or relative tolerance |
| Matching | `ALL_OR_NOTHING` or `PER_PAIR` (marks/pairs per correct pair) |
| Ordering | `ALL_OR_NOTHING` or `PER_POSITION` (marks/items per item in its correct position) |
| Essay | Not auto-graded: `PENDING` for manual grading |

Item scores are rounded half-up to 2 decimals; the total is the sum of item scores. The auto-grader records its `grader_version` so results can be reproduced.

### 12.2 Manual grading

- Graders with `results.grade` work through a queue organized by question (grade question 3 for every candidate, then question 4), which keeps marking consistent. Anonymous marking (names hidden) is an exam option.
- For each item: the candidate's response, the rubric (criteria and levels), score, candidate-visible feedback and a private note. Saving creates a new grading record revision; nothing is overwritten.
- Auto-graded items can be re-marked manually (for example an unusual short answer); the new revision has `method = MANUAL` and keeps the auto revision in history.

### 12.3 Corrections after the exam

If a key turns out to be wrong, the teacher records a `grading_corrections` row (accept an additional answer, replace the key, give full marks to all, or drop the question) with a reason. The published version is untouched. The worker regrades the affected items for every attempt of that version, writing new revisions with `method = CORRECTION`, and recomputes results. Results already published are updated and the change is shown to candidates with the correction note.

---

## 13. Results and publication

### 13.1 Computing results

```text
raw_score        = sum of current grading record scores
status           = NEEDS_REVIEW if any item NEEDS_REVIEW; PENDING_GRADING if any PENDING; else GRADED
adjustment_total = sum of grade_adjustments (DELTA), or the latest OVERRIDE
final_score      = clamp(raw_score + adjustment_total, 0, max_score)   -- or the override value
percentage       = final_score / max_score * 100
passed           = final_score >= pass_marks (when pass_marks is set)
grade_label      = band of the version's grading scale containing percentage
```

The original `raw_score` is never overwritten by adjustments; both are shown to staff. With several attempts, `attempt_scoring` (`BEST`, `LATEST`, `FIRST`, `AVERAGE`) decides which result counts for the assignment (`counts_for_assignment`); for `AVERAGE` a derived assignment-level score is computed in reports.

### 13.2 Adjustments

A grade adjustment (`results.adjust`, step-up) is a delta or an override with a mandatory reason, optionally requiring a second approver (institution setting). Reversals are new rows. Each adjustment writes an audit row and recomputes the result.

### 13.3 Publication

- Release mode from the exam policy: `MANUAL` (teacher publishes), `AFTER_GRADING` (published automatically when every result in the sitting is `GRADED`), or `AT_TIME`.
- A publication covers all assignments, one sitting, or selected assignments, with a visibility (`SCORE_ONLY`, `SCORE_AND_FEEDBACK`, `FULL_REVIEW`) capped by the version's review policy.
- Publishing requires `results.publish` with step-up and a confirmation naming the exam and how many candidates will see results. It notifies the candidates.
- Withdrawing a publication hides results again (reason required, audited); candidates who already saw them are not notified unless the teacher chooses to.
- Before publication, candidate-facing endpoints return no score, no grading state and no key.

### 13.4 Appeals

- Within the appeal window (institution setting, default 7 days after publication), a student or candidate can appeal the whole result or a question with a reason.
- The teacher (with `results.appeals.manage`) upholds or rejects with a response. Upheld appeals lead to a manual regrade, a correction or an adjustment, all audited.

---

## 14. Notifications

| Event | Recipients | Channels |
|---|---|---|
| Exam assigned (registered students) | Student | In-app, email |
| Reminder before a sitting opens (configurable, default 24 h and 1 h) | Registered students with an assignment | In-app, email |
| Submission confirmed | Candidate (email if known), student | Email, in-app |
| Incident requires review | Teacher, supervisors of the sitting | In-app, live dashboard |
| Results published | Candidates covered | In-app, email |
| Appeal submitted or decided | Teacher, then candidate | In-app, email |

Notifications are written to the outbox in the transaction that causes them and sent by the worker.

---

## 15. Edge cases

| Situation | Behaviour |
|---|---|
| Network lost a few seconds before the deadline | Saves already acknowledged count; saves arriving after `deadline + grace` are rejected and recorded; the deadline job submits the attempt |
| Browser crashes or the laptop restarts | Reopen and sign in again; `attempts/current` restores answers and position; time kept running on the server |
| Two tabs or two devices | With `single_device`, the newest session revokes the older one (or needs supervisor approval). Without it, both work and revision conflicts are reported, never silently overwritten |
| Device clock wrong by hours | No effect on deadlines; the display uses the measured offset |
| Submit pressed twice, or retried after a timeout | Same receipt returned |
| Submit and deadline job race | Both lock the attempt; the first wins, the second sees it closed and returns the existing receipt |
| Deadline job lost (Redis restart) | The sweeper submits within a minute |
| Database failover during submission | The transaction either committed (receipt exists) or not (retry with the same idempotency key submits once) |
| Exam revised while a sitting is open | Running attempts stay on their version; only not-started assignments move, and only if the teacher chooses |
| Assignment revoked during an attempt | No new starts; the running attempt continues unless the revoker terminates it with a reason |
| Candidate disabled during an attempt | Same as revocation |
| Institution suspended during a sitting | New sign-ins and starts blocked; running attempts continue to their deadline and are submitted; results stay hidden until reactivation |
| Question archived after being used | No effect on any exam version |
| Wrong answer key discovered after results | Grading correction, regrade, results updated and annotated |
| Teacher's teaching assignment ends mid-term | Their exams stay; read access to their history remains unless revoked; another teacher on the offering takes over |
| Pause during the last minute | Deadline extended by the pause length on resume, even past the window close |
| Plan concurrency limit reached at the start of a large sitting | Start refused with a clear message to the candidate and an alert to the institution admin and the platform; the limit check is per institution and only counts attempts in progress |

---

## 16. Test coverage for this workflow

Mapped to the mandatory test categories in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md#9-testing-strategy):

| Category | Tests |
|---|---|
| Question versioning | Editing creates versions; published exams keep old versions; immutability triggers reject updates |
| Examination scheduling | Window and cutoff rules; both closing policies; overrides; time zone display |
| Student access credentials | Each sign-in method; wrong, expired, revoked credentials; rate limits; shared link without roster match refused |
| Examination timers | Client clock skew; late saves rejected by service and trigger; extensions, pauses and credits |
| Answer autosaving | Idempotent retries; revision conflicts; saves racing submission; recovery after reload |
| Duplicate submissions | Parallel submits; submit versus deadline job; retries after failover |
| Automatic grading | Every type and scoring mode, including edge inputs (empty, malformed, extra options) |
| Manual grading | Revisions, rubric scoring, anonymous marking, audit rows |
| Result publication | Nothing visible before publication; visibility levels; withdrawal |
| Security incidents | Each policy action; thresholds; human review required |
| Concurrent examination sessions | Single-device policy; load tests at 100, 500, 1,000 and 3,000 concurrent attempts |
