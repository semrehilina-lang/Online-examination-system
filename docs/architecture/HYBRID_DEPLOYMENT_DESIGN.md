# Hybrid Deployment Design

Status: Design only. Nothing in this document is built before Phase 7, and Phase 7 does not start until cloud delivery has been proven reliable (see [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md)).

This document describes how institutions will later be able to run examinations on a local node on their own premises, for sittings where internet connectivity is unreliable, while the cloud stays the authority for identity, institutional management, exam content and results. It covers node authentication, signed and encrypted exam packages, local storage, timing, local answer persistence, synchronization, offline operation and the security boundaries.

---

## 1. Preconditions for starting Phase 7

1. Cloud delivery has run real sittings at the tested concurrency with the SLOs in [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#15-observability) met.
2. Delivery rules (eligibility, deadlines, answer validation, submission, receipts) are implemented as pure functions with no framework or database dependency, so the same code can run in the cloud and on a node.
3. The open questions in section 18 are answered.
4. A threat model review of this design is completed with the security owner.

---

## 2. Goals and non-goals

**Goals**

- Run a scheduled sitting in a computer lab with no internet for its whole duration.
- Never lose an acknowledged answer, even across power loss on the node.
- Keep content confidential on the node until the sitting opens.
- Bring every attempt, answer, event and submission back to the cloud exactly once, into the same tables, graded by the same grading engine.
- Make a stolen or compromised node useless outside its institution and its packages.

**Non-goals**

- No general offline mode for management features. Authoring, assignment, grading and results stay in the cloud.
- No local identity authority. Nodes cannot create users, candidates or assignments.
- No copy of the cloud database on the node. The node holds signed packages (read-only input) and an append-only journal (output). Nothing else.
- No peer-to-peer synchronization between nodes.
- No offline synchronization before Phase 7.

---

## 3. Cloud remains the authority

| Concern | Authority | Node role |
|---|---|---|
| Users, memberships, candidates, assignments | Cloud | Receives a roster for bound sittings only |
| Exam content and versions | Cloud | Receives signed, encrypted packages for bound sittings |
| Credentials | Cloud issues | Verifies node-specific verifiers |
| Attempts, answers, submissions | Cloud is the system of record after sync | Records them first in its journal for node-delivered sittings |
| Time | Cloud time is reference | Keeps attested, drift-monitored local time |
| Grading and results | Cloud | None (answer keys never leave the cloud) |

---

## 4. Local node architecture

```mermaid
flowchart LR
  subgraph Lab["Institution premises"]
    D1["Lab device (browser)"]
    D2["Lab device (browser)"]
    subgraph Node["Local node (appliance or VM)"]
      NG["Local web server<br/>TLS, local Exam Player"]
      DS["Local delivery service<br/>(shared delivery-core logic)"]
      AG["Node agent<br/>sync, keys, health, updates"]
      PK[("Package store<br/>read-only, encrypted")]
      JR[("Journal<br/>append-only, encrypted")]
    end
  end
  subgraph Cloud["Cloud platform"]
    NX["nodes.<domain><br/>mutual TLS"]
    API["API: hybrid module"]
    PG[("PostgreSQL")]
  end
  D1 --> NG
  D2 --> NG
  NG --> DS
  DS --> PK
  DS --> JR
  AG --> PK
  AG --> JR
  AG -->|"outbound only, when online"| NX
  NX --> API
  API --> PG
```

- **Local web server:** serves the same Exam Player build as the cloud, configured with the node's local origin, over TLS with a certificate for the node's local hostname (issued during enrolment from the institution's node CA chain or provisioned by the institution's IT).
- **Local delivery service:** the delivery-core rules plus a thin HTTP layer: candidate sign-in, start, save, events, submit, receipts. It reads packages and writes only to the journal.
- **Node agent:** enrolment, certificate renewal, package download and verification, key unwrapping, journal upload, downlink commands, health reports, software updates.
- **Connectivity is outbound only.** The cloud never connects into the institution's network.

---

## 5. Node registration and authentication

1. An Institution Admin creates a node record (`deployment_nodes`, status `PENDING_ENROLLMENT`) with step-up MFA. The cloud generates a one-time enrolment code (128-bit, shown once, valid 30 minutes).
2. On the node, the agent generates two key pairs, in a TPM or secure enclave when available: an ECDSA P-256 (or Ed25519) **identity key** and an X25519 **encryption key**.
3. The agent sends a certificate signing request with the identity public key, the encryption public key and the enrolment code to `https://nodes.<domain>/api/v1/node-enrolments`.
4. The cloud verifies the code (single use, rate-limited), then issues a client certificate from the platform's node CA, valid 90 days, with the node ID and institution ID in the subject alternative name (URI form). The node record becomes `ACTIVE` and stores the certificate fingerprint and the encryption public key.
5. All further node calls use mutual TLS. The TLS terminator on `nodes.<domain>` verifies the chain and passes the verified fingerprint. Render's load balancer terminates TLS without client certificates, so this terminator (for example a TCP-passthrough service running Nginx, or a separate host) is chosen in Phase 7 ([TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md#adr-032-production-hosting-vercel-for-the-frontends-render-for-the-api-and-worker-managed-data-services)). Then the API maps it to the node, checks its status is `ACTIVE`, and sets the tenant context to the node's institution.
6. The agent renews its certificate at two-thirds of its lifetime. An admin can suspend or revoke a node at any time; revoked nodes are refused on the next request, and their pending packages are revoked.

Node API tokens are not used: the certificate is the credential, so there is nothing for an operator to copy and reuse elsewhere.

---

## 6. Device registration

For sittings that require managed devices, lab computers are registered to the node (`device_registrations`): an admin enrols each device with a short code at setup time, and the device's browser stores a device key. The local delivery service refuses candidate sign-in from unregistered devices for those sittings. This is a deterrent and an inventory control, not a strong security boundary: a browser cannot attest the integrity of the computer it runs on (see [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md#16-known-limitations)). Safe Exam Browser on lab devices raises the bar further.

---

## 7. Exam packages

### 7.1 Binding a sitting to a node

An admin or teacher binds a sitting to a node (`node_assignments`) before its window. While the binding is active:

- assignments of that sitting can only be started on that node; the cloud refuses cloud-side starts for them;
- individual credentials for the sitting are issued after binding, so their node verifiers can be computed while the secret still exists (section 7.3).

### 7.2 Contents

| Included | Not included |
|---|---|
| Manifest (package ID, institution ID, node ID, exam version ID, sitting IDs, windows, policy snapshot, expiry, file hashes) | Answer keys, explanations, marking notes, rubrics |
| Delivery projection of the exam version (stems, options, interactions, attachments) | Other exams, other sittings |
| Roster for the bound sittings: assignment IDs, candidate IDs, numbers and display names, allowed attempts, extra time | Email addresses, dates of birth or any data not needed to run the sitting |
| Credential verifiers for those assignments (section 7.3) | The cloud credential pepper |
| Integrity incident rules | |

### 7.3 Credential verifiers

When credentials are issued for a node-bound sitting, the cloud computes, in addition to the normal HMAC verifier, an Argon2id verifier with a random salt for each secret, and stores it only in that sitting's package. The node verifies sign-ins with Argon2id. A stolen package therefore does not allow offline brute-forcing of credentials at any useful speed, and the cloud pepper never leaves the cloud. Shared-link access codes for node sittings work the same way.

### 7.4 Signing

- The cloud signs the manifest with an Ed25519 package-signing key held in the platform's key management service; the manifest lists the SHA-256 of every file.
- The node pins the package-signing public key (and its successor during rotation) at enrolment. It refuses any package whose signature, file hashes, node ID, institution ID or expiry do not verify.

### 7.5 Encryption and key release

- Package content is encrypted with a random 256-bit data key (AES-256-GCM).
- The data key is wrapped to the node's X25519 encryption public key using HPKE (RFC 9180). Only that node can unwrap it.
- Key release mode, chosen per binding:

| Mode | When the node gets the data key | Trade-off |
|---|---|---|
| `RELEASE_AT_OPEN` (default) | From the cloud, at the window opening, on request | Content unreadable on the node until the sitting opens; needs connectivity at the opening moment |
| `PRE_RELEASED` | With the package | Works with no connectivity at all on the day; content is decryptable on the node before the sitting, so physical security of the node matters |

- Packages expire (default: window close plus 7 days, or after successful sync of all their attempts, whichever is first). The agent then deletes the content and the data key.

---

## 8. Local storage and encryption

- Full-disk encryption is required on the node (LUKS or BitLocker), checked by the agent at start.
- Package content stays encrypted at rest; it is decrypted in memory by the delivery service.
- The journal is encrypted at the application level with a node journal key, itself wrapped by the TPM where available.
- Journal writes are durable before acknowledgement (fsync with group commit), so an acknowledged answer survives a power cut.
- Synced journal segments are deleted after the cloud confirms they are applied and the sitting's retention margin has passed.

---

## 9. Timing

- When online, the node keeps its clock disciplined by NTP and receives a cloud-signed time attestation with every heartbeat (`{nodeId, cloudTime, nonce}`, signed). The agent records the offset.
- Deadlines on the node are computed with the same rules as the cloud (see [EXAMINATION_WORKFLOW.md](EXAMINATION_WORKFLOW.md#5-scheduling-and-timing)) and enforced with a monotonic clock anchored to the last attestation, so changing the node's wall clock does not change running deadlines.
- Every journal entry records wall time, monotonic time and the last attestation ID. On sync, the cloud checks plausibility: monotonic sequences, elapsed time per attempt not exceeding allotted time plus pauses plus tolerance, start times inside windows. Implausible attempts are applied but flagged for review; they are never silently trusted or silently dropped.
- The node refuses to start new attempts if it has no valid attestation within the configured period (default 24 hours) or measured drift exceeds 2 seconds, unless an on-site supervisor overrides with a recorded reason.

---

## 10. Local delivery and answer persistence

- The local delivery service uses the same request shapes as the cloud Exam Player API, so the player build is identical.
- Each operation appends a journal entry: `ATTEMPT_STARTED`, `ANSWER_SAVED` (with mutation ID and revision), `EVENT_RECORDED`, `ATTEMPT_PAUSED`, `ATTEMPT_RESUMED`, `ATTEMPT_SUBMITTED`.
- Each entry has `node_id`, a gap-free sequence number, a hash chain link to the previous entry, and the timestamps from section 9. Checkpoints are signed with the node identity key.
- Attempts created on a node get UUIDv7 IDs generated on the node; the node ID is part of the sync record, so IDs never collide in practice and are checked for uniqueness on ingest.
- Submission on the node produces a node receipt (signed with the node identity key). After sync, the cloud issues its own receipt for the same attempt, referencing the node receipt; both are kept.

---

## 11. Synchronization

### 11.1 Uplink (node to cloud)

- When online, the agent uploads journal entries in batches every few seconds during a sitting and every minute otherwise: `sync_batches` with node ID, batch sequence, first and last entry sequence, previous batch hash, batch hash and signature.
- The cloud verifies the certificate, the signature and the hash chain, then stores each entry as a `sync_records` row with a unique `(node_id, seq)`. Re-sent entries are recognized and ignored, so retries are safe.
- Entries are applied in sequence order through the same delivery services as cloud requests, with `source = NODE` and the node-time plausibility checks from section 9 instead of the cloud's wall-clock deadline check.
- A gap in sequence numbers pauses application for that node and asks the agent to resend. A broken hash chain or bad signature quarantines the batch and alerts the platform and the institution.
- Application results (applied, duplicate, flagged, rejected with reason) are returned to the node, which marks its entries accordingly.

### 11.2 Downlink (cloud to node)

Versioned commands with a cursor: roster changes for bound sittings, credential revocations, time extensions, pause and resume, package revocation, configuration and software update notices. The node acknowledges each command; unacknowledged commands are re-sent.

### 11.3 Conflicts

| Conflict | Rule |
|---|---|
| Same entry received twice | Ignored by `(node_id, seq)` uniqueness |
| Cloud start attempted for a node-bound sitting | Refused by the cloud while the binding is active |
| Binding cancelled while the node is offline, then attempts appear from both sides | Both attempts kept; the later one is marked for staff review and excluded from scoring until decided; never merged automatically |
| Revocation issued while the node is offline | Applied by the node when received; attempts started before the node received it are kept and flagged |
| Answer revision conflict inside one attempt | Cannot happen across sites: an attempt lives on exactly one site |

---

## 12. Offline operation and failure scenarios

| Scenario | Behaviour |
|---|---|
| Internet down for the whole sitting, `PRE_RELEASED` | Sitting runs normally; sync on reconnect |
| Internet down at opening, `RELEASE_AT_OPEN` | Node cannot decrypt; supervisor switches to `PRE_RELEASED` only if the key was escrowed earlier by policy, otherwise the sitting is rescheduled; the risk trade-off is explicit in the binding |
| Node power loss mid-sitting | Acknowledged answers are on disk; on restart, attempts resume with their deadlines (pause credit only if a supervisor records the outage) |
| Lab device crash | Candidate signs in on another registered device; answers restored from the node |
| Node disk failure | Journal lost since the last uplink; supervisor records the incident; mitigated by RAID or a second disk for the journal and frequent uplink when online |
| Node stolen | Certificate revoked; packages expire; content readable only with disk keys and, for `RELEASE_AT_OPEN`, only after release |
| Node clock jumps | Monotonic deadlines unaffected; the jump is recorded and flagged on sync |
| Cloud unavailable after the sitting | Journal kept until uplink succeeds; alert after 24 hours |

---

## 13. Security boundaries

```mermaid
flowchart TB
  subgraph Cloud["Cloud trust zone (authoritative)"]
    K["Key management: package signing key, node CA"]
    C["Cloud API and database"]
  end
  subgraph Node["Node trust zone (one institution, limited)"]
    N["Node agent and delivery service"]
    S[("Encrypted package and journal")]
  end
  subgraph Lab["Untrusted: lab devices and local network"]
    B["Browsers"]
  end
  B -->|"TLS to node"| N
  N -->|"mutual TLS, outbound"| C
  K -.signs.-> S
```

- A node is trusted only for its own institution and only for the sittings bound to it. Its certificate cannot reach any other tenant: the API derives the tenant from the certificate, never from the request.
- Node-originated data is untrusted input to the cloud: validated, plausibility-checked, applied through the same services, and flagged rather than trusted when inconsistent.
- Answer keys never reach a node, so a compromised node cannot leak keys or alter grading.
- Compromise impact of one node: content and rosters of its bound sittings (within the key release mode's window), and the ability to submit forged attempts for those sittings, which are detectable through signatures, plausibility checks and supervision, and reversible by voiding.

---

## 14. Data model

All tables are tenant tables with `institution_id NOT NULL` and RLS, following [DATABASE_DESIGN.md](DATABASE_DESIGN.md#1-conventions).

| Table | Key columns | Constraints |
|---|---|---|
| **deployment_nodes** | `name`, `campus_id`, `status` enum `PENDING_ENROLLMENT, ACTIVE, SUSPENDED, REVOKED, RETIRED`, `enrolment_code_hash`, `enrolment_expires_at`, `cert_serial`, `cert_fingerprint`, `cert_expires_at`, `encryption_public_key`, `software_version`, `last_seen_at`, `clock_offset_ms`, `created_by_membership_id` | UK `cert_fingerprint`; never deleted |
| **node_assignments** | `node_id`, `exam_schedule_id`, `binding_starts_at`, `binding_ends_at`, `key_release_mode` enum `RELEASE_AT_OPEN, PRE_RELEASED`, `status` enum `PENDING, ACTIVE, COMPLETED, CANCELLED`, `cancel_reason` | PIX UK `(exam_schedule_id) WHERE status IN ('PENDING','ACTIVE')` |
| **exam_packages** | `node_id`, `node_assignment_id`, `exam_version_id`, `manifest_hash`, `signature`, `signing_key_id`, `wrapped_data_key`, `data_key_released_at`, `file_id`, `size_bytes`, `status` enum `BUILDING, READY, DELIVERED, ACTIVATED, EXPIRED, REVOKED`, `expires_at` | Immutable except status fields |
| **sync_batches** | `node_id`, `batch_seq`, `first_entry_seq`, `last_entry_seq`, `prev_batch_hash`, `batch_hash`, `signature`, `status` enum `RECEIVED, APPLIED, PARTIALLY_APPLIED, QUARANTINED`, `received_at`, `applied_at` | UK `(node_id, batch_seq)` |
| **sync_records** | `node_id`, `entry_seq`, `batch_id`, `entry_type`, `payload jsonb`, `attempt_id NULL`, `apply_status` enum `PENDING, APPLIED, DUPLICATE, FLAGGED, REJECTED`, `apply_note`, `wall_time`, `mono_time`, `received_at` | UK `(node_id, entry_seq)`; append-only except `apply_status` and `apply_note` |
| **node_health_reports** | `node_id`, `reported_at`, `software_version`, `disk_free_bytes`, `cpu_load`, `memory_free_bytes`, `active_attempts`, `journal_backlog`, `clock_offset_ms`, `last_uplink_at` | Partitioned monthly; 90-day retention |
| **device_registrations** | `node_id NULL`, `label`, `device_key_hash`, `status` enum `ACTIVE, REVOKED`, `registered_by_membership_id`, `registered_at`, `last_seen_at` | UK `(institution_id, device_key_hash)` |

Additional columns on existing tables in Phase 7: `exam_attempts.delivery_site` (`CLOUD`, `NODE`) and `exam_attempts.node_id`, `submission_receipts.node_receipt` (signed node receipt), `exam_access_tokens.node_verifier` (Argon2id, only for node-bound sittings).

---

## 15. Health reporting and operations

- Heartbeat every 30 seconds when online, with the metrics in `node_health_reports`.
- Alerts to the institution and the platform: node offline during a bound sitting, journal backlog growing for more than 10 minutes while online, clock drift above 2 seconds, disk free below 10%, certificate expiring within 14 days, software version below the supported minimum, quarantined batch.
- The management portal shows each node's status, bound sittings, last sync and pending entries.
- Software updates are signed, staged per node, never applied while a bound sitting is open, and roll back automatically if the post-update health check fails.

---

## 16. Testing and recovery drills

- Unit and property-based tests of delivery-core shared by cloud and node (same test suite runs in both builds).
- Fault injection: network cut at every step of a sitting, power loss during journal write, disk full, clock jumps forward and backward, duplicated and reordered batches, tampered signatures and hash chains, expired certificates, revoked nodes.
- Soak test: 72 hours offline with a full sitting, then sync and verify every answer and receipt.
- Recovery drills before each pilot sitting: node replacement, journal recovery from a second disk, credential revocation during a sitting.
- Load test: the largest expected lab (for example 300 devices) on the minimum supported node hardware.

---

## 17. Technology choice for the node

- **Default: TypeScript.** The node reuses delivery-core and the Exam Player build, so delivery rules exist once. Packaged as a container image or a single-file executable.
- **Go is considered only if** a Phase 7 spike shows that a TypeScript node cannot meet the hardware or deployment targets (for example memory on low-end appliances, single-binary updates without a container runtime) and that the cost of maintaining delivery rules in two languages, with a shared conformance test suite, is lower than the problem it solves. The decision is recorded as an ADR in [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md).
- Local journal storage: SQLite in WAL mode (single file, durable, well-tested) is the leading candidate; confirmed in the Phase 7 spike.

---

## 18. Open questions

1. Minimum node hardware and supported operating systems.
2. Who operates the node day to day: the institution's IT, or a managed appliance shipped by the platform.
3. Default key release mode per institution category, and whether `PRE_RELEASED` needs Institution Admin approval each time.
4. Whether lab devices must run Safe Exam Browser for node sittings.
5. Whether node-delivered results may be shown to candidates before sync (default: no, results are cloud-only).
