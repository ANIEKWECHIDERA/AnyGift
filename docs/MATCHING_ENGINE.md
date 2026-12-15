# Matching engine and exclusion contracts

## Task 5.4 review

The production solver, cryptographic sampling, exact fallback, independent validators, exclusions, worker/watchdog and resource limits below are preserved. New initial-draw readiness/final checks additionally require meaningful event names; own corrections advance the event version, invalidating stale preparation/attestation. No historical assignment is recomputed. Complete3/10/25/50 cases retain both owner modes; recipient retrieval and authorised50-person disclosure are checked alongside existing invariants/exclusions.

Recipient preferences remain separate from generation and cannot choose candidates. Administrative mappings are released only through distinct fresh verification, one-use scope and atomic audit, never informational feasibility or aggregate recovery. Normal confidentiality and conditional-uniform-versus-bounded-fallback fairness limitations remain. Actual review/results: TASK_5_4_REPORT.md and SPRINT_5_SUMMARY.md.

## Task 5.3 actual candidate transport

The informational engine/feasibility contract below is preserved. Actual draws use a separate fixed draw-candidate-worker.mjs through server-only candidate-execution.ts; the parent independently validates a full candidate before trusted use, with identical watchdog/cancellation/memory policy and the shared process computation gate. Internal test watchdog adapters cannot be selected by normal HTTP. Informational workers still discard candidates.

Only a freshly authorised coherent snapshot feeds actual generation. Server HMAC authority, durable successful requests, final current Auth/session/profile/event locks and independent SQL validation are now implemented, not provided by a feasibility result. No candidate/seed/hash/key enters normal HTTP/props/RSC/DOM/client chunks. Production trace checks cover both workers and actual client chunks. Details: DRAW_TRANSACTION_DESIGN.md and TASK_5_3_REPORT.md. Older Task5.3 blocker/future-operation paragraphs below record the pre-implementation checkpoint.

Task 5.2, 5 December 2026. This is implemented informational matching feasibility. Actual draw initiation, persistence, execution idempotency, recipient access and reveal remain Task 5.3 or later. A successful feasibility response is not permission to commit a draw.

## Mathematical model and authority

For a single intended event roster V of 3-50 distinct canonical membership UUIDs, a candidate is a permutation f:V->V. Require f(v)!=v, a unique giver and recipient for every member, f(f(v))!=v, and no configured forbidden directed edge (v,f(v)). Multiple disjoint cycles of length at least three are valid. The older BUSINESS_RULES single-ring suggestion is superseded by this task's full-permutation requirement.

The pure engine checks an event UUID, roster identity/size, unique canonical IDs and all exclusion endpoints within that roster. It cannot prove database membership from an arbitrary UUID alone. The owner-checked database snapshot establishes actual same-event membership and relationships; the independent database validator verifies those associations again. HTTP callers cannot submit a roster, seed, candidate, algorithm, budget or worker configuration.

The intended roster is exactly accepted is_participant memberships with approved/not_required approval. It includes a participating organiser and accepted inactive/unverified/incomplete accounts. Those accounts/profiles remain preliminary readiness blockers; they are never silently removed to make a mathematical matching possible. Pending applications are not registered participants and remain a separate final-draw blocker. Fewer than three returns an explicit insufficient-participants result. Draft, cancelled and post-draw events cannot run active feasibility work.

## Module boundary

All mathematical and execution modules import server-only. `input.ts` validates bounded input; `validation.ts` independently checks candidates using sets; `kernel.ts` builds allowed edges, shuffles, samples and performs exact search; `engine.ts` fixes production policy and sources; `execution.ts` isolates computation in a Node worker with resource/rate limits. `scripts/matching-worker.mjs` returns only outcome and diagnostic, discarding its candidate before terminating. `server.ts` and `api.ts` project explicit safe fields. `model.ts` contains only browser-safe UI contracts/labels; `workspace.tsx` contains organiser UI, not solver code.

Test deterministic sources and the independent permutation oracle live under tests/support, outside production imports. Only the kernel's internal dependency interface permits their isolated use; the production facade hardwires crypto and monotonic time. No environment flag, request field or public setting selects test randomness. The Next build rejects client imports of server-only modules. `npm run test:matching:boundary`, after build, also verifies raw worker runtime assets in the route trace, excludes test sources and scans actual client chunks for the kernel's distinctive error literal. It is a supplementary bundle check, not a general information-flow proof.

Native worker execution requires Node 24.12+ erasable TypeScript support, tested here on24.13.0. Worker modules use relative .ts imports, no Next aliases or JSX. TypeScript noEmit/strict remains enabled; allowImportingTsExtensions supports those imports. Worker execArgv explicitly selects the server-only package's react-server condition. next.config.ts includes the worker, raw matching TS files and server-only package in output tracing. Route runtime is nodejs; an Edge runtime is unsuitable. No new dependency or hosted worker service is used.

## Cryptographic sampling and fairness

Production uses [Node 24 crypto.randomInt](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptorandomintmin-max-callback)(exclusiveMaximum), which avoids modulo bias. Fisher-Yates swaps each position i with an unbiased integer in [0,i]. A fresh complete recipient permutation is generated for each attempt; giver order is not a randomness source. Invalid self, reciprocal or excluded edges reject the permutation. A potential success must then pass the independent validator.

At most128 permutations are sampled. Each permutation is uniform over all n! possibilities. Conditioned on successful rejection sampling within that attempt budget, every valid permutation has equal probability: its first-success probability has the same geometric prefactor. This includes multiple valid cycle decompositions. Random sampling exhaustion never proves impossibility.

The fallback's matching/branch ordering is also cryptographically shuffled, but is not uniform over valid solutions. The combined sampler/fallback has no global uniformity guarantee under arbitrary restrictions. Unit tests enumerate every Fisher-Yates bounded-choice sequence at size4 (24 unique permutations), validate all cryptographic observations and report distinct samples without flaky expected-frequency assertions. Cryptographic security follows the production random-source boundary, not a statistical frequency test. No seed is persisted or exported.

## Exact search and correctness

After failed sampling, construct the directed allowed graph and view it as a giver/recipient bipartite graph. A complete augmenting-path matching algorithm finds a perfect matching or proves none exists. Zero outgoing or incoming domains are sound early contradictions. If a perfect matching has no reciprocal pair, independent validation establishes a feasible candidate. Otherwise choose one reciprocal pair A->B/B->A and branch, forbidding A->B in one child and B->A in the other.

Every valid solution excludes at least one of those two opposite edges, so those branches cover all remaining valid solutions. A branch without a bipartite perfect matching has no valid solution. Fully exhausting both children recursively proves that branch impossible. An iterative DFS stack with an undo set avoids an unbounded recursive branch stack; augmenting-path recursion is bounded by the 50-member graph. Random order changes traversal only and never discards a required branch. Exhausting the root frontier proves IMPOSSIBLE. Interrupting traversal returns SEARCH_LIMIT_REACHED, not impossibility. No heavy solver dependency or heuristic masquerading as a proof is used.

Independent TypeScript validation does not consult the generator's graph, matching, branch state or reciprocal detector. It verifies exact edge count, exact unique giver/recipient coverage, same intended roster endpoints, no self/reciprocal edge and all forbidden directions. The existing private SQL validator independently verifies actual event membership and all frozen applicable exclusions; existing FK, uniqueness, reciprocal-pair and deferred completeness protections remain intact.

## Outcomes, diagnostics and limits

| Internal outcome | Meaning |
| --- | --- |
| FEASIBLE | Complete independently validated candidate exists; feasibility worker discards it |
| IMPOSSIBLE | Sound empty-domain/perfect-matching contradiction or fully exhausted reciprocal branching |
| SEARCH_LIMIT_REACHED | Feasibility unresolved under an elapsed/node/cancellation/watchdog bound |
| INVALID_INPUT | Bad shape, noncanonical/duplicate IDs, 3-50 bound violation, invalid/duplicate/self exclusions or more than 2450 edges |
| INTERNAL_ERROR | Unexpected internal/source/worker failure; no mathematical conclusion |

Safe diagnostic codes: VALID_CONFIGURATION, NO_OUTGOING_EDGES, NO_INCOMING_EDGES, NO_PERFECT_MATCHING, RECIPROCAL_CONSTRAINTS, SEARCH_BUDGET. INVALID_INPUT/INTERNAL_ERROR from authoritative execution become a generic HTTP 503. No diagnostic names a recipient or claims a particular exclusion removal guarantees feasibility. Small groups/strong restrictions can permit inference independently of payload secrecy; the organiser UI explains this.

Production policy:128 sampling attempts,10,000 exact matching nodes and 150 ms cooperative monotonic elapsed budget. Time uses node:perf_hooks performance.now, checked between attempts/nodes and within augmenting traversal every256 edge visits. Input is bounded at 50 members and 2450 unique directed exclusions. Some short bounded validation/graph construction and between-check work may overshoot the cooperative timer; this is not a hard real-time guarantee.

Each request uses a separate worker with 32 MiB old-generation,8 MiB young-generation and 2 MiB stack limits. A1,500 ms parent watchdog covers startup and terminates the worker. Abort also terminates work; completion waits for termination before releasing the execution slot. Engine heap limits do not cover every native/WASM allocation; this is not an OS sandbox. At most two workers run per Node process, without an unbounded queue. Each active authorised account can reserve six computations per 60 seconds; the monotonic in-memory map is capped at 1,000 windows. Busy/rate exhaustion returns 429/Retry-After60. Insufficient-roster responses use no worker and are not charged to this CPU quota. General distributed request/abuse controls, production hosting support and realistic load benchmarks remain launch work. Restarts/other processes have separate limits.

Tests exercise node limits, cooperative cancellation, monotonic budget classification, real worker cancellation and real termination of an isolated CPU-bound test worker by the watchdog. The normal worker test measures parent heartbeat progress. These isolate mathematical CPU from the request event loop; they do not establish production HTTP latency, multi-tenant fairness or hard wall-clock scheduling guarantees.

## Exclusion storage and lifecycle

Migration `20261205164927_matching_exclusions.sql` adds private.matching_exclusions: generated UUID id PK, event_id, giver_member_id, recipient_member_id, created_by and database-default finite created_at timestamptz. Unique(event_id,giver_member_id,recipient_member_id), no self edge, same-event composite endpoint FKs and restrictive event/profile/member retention apply. Indexed event/id pagination, recipient lookup and creator retention complement the unique giver prefix. No reason, category or mutual-group field is stored.

All ordinary/API/provider roles have no raw table privilege, schema USAGE or helper execution. RLS has no client policies. Postgres owns the table/functions; safe empty search_path and explicit restricted grants follow existing conventions. Only authenticated public RPCs can read/change the owner's configuration after internal identity/active-profile/ownership checks. service_role receives no new access. Assignment storage grants remain unchanged.

New edges require two current accepted gift participants. An existing edge remains stored when either endpoint withdraws, is removed or stops participating. It is currently applicable only if both endpoint memberships are in the authoritative registered roster; legitimate rejoining/owner resumption reactivates it. An accepted suspended account stays in the roster, so its restrictions remain mathematically applicable. Pre-draw owners may explicitly remove inactive retained restrictions.

Mutual means two directions, changed atomically. An add creates only missing rows and accurately returns changed_count; zero changes leave event version/timestamps unchanged. A removal can remove one or both requested directions, even if one is absent. Every meaningful operation takes the established event lock, checks expected version and increments it once. Stale writes fail, never silently merge. Lost-response retries may conflict; refresh actual configuration before retrying. Unique edges prevent duplicates without a separate execution ledger.

No arbitrary per-event quota excludes any of the 50*49 current directed possibilities. Requests change at most two rows; history pages are fixed at 50 with a UUID cursor and an event version. Refresh starts again at the first page. Retained history may outgrow current edges; applicable inputs stay at 2450 and management remains paged. SQL retains the authenticated8-second statement bound. No automatic purge is implemented: owners can remove unneeded inactive records pre-draw, and approved future retention/anonymisation is required for long-lived histories.

Ordinary mutations freeze permanently after first draw (and are unavailable when cancelled/draft). Table guards reinforce RPC checks, including direct privileged fixture probes. Existing physical, explicitly opted-in maintenance is used only for owned fictional cleanup. Frozen restrictions are validated against each candidate's snapshot roster, not current membership; withdrawal cannot retroactively change historical validity. A future repair can reuse immutable restrictions on its remaining roster. Any future change to post-draw restrictions needs versioned/snapshotted constraint sets and historical-validator changes before relaxing a freeze; it cannot rewrite original mappings. Repair remains unimplemented.

## Coherent configuration and HTTP contracts

`event_matching_configuration(p_event_id uuid,p_after uuid default null)` is an owner-only STABLE secured RPC. All base rows, registered roster/epochs, applicable exclusions, readiness boolean and page are from the same calling-statement MVCC snapshot, without an exclusive event lock. Its internal result includes full applicable edges and participation epochs for the server. The normal HTTP/SSR projection strips those internal input arrays/epochs and returns only organiser configuration fields. No unrelated participant preferences, Auth identifiers or contacts are selected.

`input_context` is a SHA256 digest of event ID/version/lifecycle/drawn boolean, sorted registered membership IDs/epochs and sorted applicable exclusions. It is a matching-input identity, not a candidate hash, signature or commit capability. Account/gifting eligibility does not change mathematical edges and can change without event.version; readiness remains a distinct dated snapshot.

GET `/api/v1/events/:id/exclusions?after=<UUID>` returns `{success:true,data:MatchingConfiguration}`: event_id, event_version, event_status, measured_at, editable, registered_count, applicable_exclusion_count, input_context, preliminary_ready, members[{member_id,display_name,is_organiser}], exclusions[{id,giver_member_id,recipient_member_id,giver_name,recipient_name,applicable,created_at}], has_more, next_cursor. Each page holds at most50 rows. It can return authorised read-only cancelled/post-draw history, but rejects drafts.

POST that same URL changes one directional/mutual configuration. Exact JSON fields: expected_version (positive int32), giver_member_id, recipient_member_id, mutual (boolean), action ('add'|'remove'). Maximum2 KiB. No client owner field or arbitrary bulk operation. Calls `change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text)`. Response is the refreshed first-page configuration plus changed_count. Removal deliberately uses this coherent POST operation rather than a separate DELETE-by-ID route.

POST `/api/v1/events/:id/draw/feasibility` accepts exactly `{}` with no query options, maximum 256 bytes. The server independently verifies session/active account/owner, loads authoritative configuration and computes outside the database transaction. Return `{success:true,data:{event_id,event_version,input_context,checked_at,participant_count,exclusion_count,outcome,diagnostic,draw_committed:false}}`. Outcomes here are FEASIBLE, IMPOSSIBLE, SEARCH_LIMIT_REACHED or INSUFFICIENT_PARTICIPANTS. No candidate, partial edge, seed, receipt capability or raw execution metric is returned. GET returns 405, preventing prefetch computation.

All responses preserve refreshed cookies and private/no-store. Mutations/computation require existing same-origin Origin/Host/protocol and fetch-metadata safeguards. Generic400 invalid input,401 absent authentication,403 inactive/origin denial,404 missing/other-owner,409 lifecycle/version conflict,429 CPU/rate bound and 503 operational failure preserve non-disclosure. No SQL error details or solver inputs are logged.

## Organiser experience and stale policy

Draw retains the entire preliminary readiness section and adds native, labelled participant selectors, default Mutual radio choice, direction explanations, saved/currently inactive list, protected removal confirmation, bounded next page and explicit Check feasibility. No reasons, advanced group management or new draw/reveal button exists. Edit/read/check loading, errors and conflicts are announced. Manual/focus refresh retrieves actual configuration; unauthorised access clears projections and replaces the page. Inputs are not automatically overwritten by another mutation.

A result is bound to checked version/context/time. Detected changes or failed current requests label the previous result stale/unknown. It is not continuously live; changes elsewhere are discovered on manual/focus/server refresh. No result persists as an authoritative readiness flag. Math can be feasible while preliminary account/gifting/pending conditions block a future draw. Cancellation/first history disables checking and editing. No assignment data enters normal HTML, RSC, prefetch, JSON, hidden DOM, storage, analytics or logs.

## Verification and benchmark artifacts

`npm run test:matching`: deterministic/property tests for all sizes 3-50, input/candidate corruption, multiple cycles, exclusions, RNG shuffle, correct proof/limit/error classifications, workers/watchdog and gate. Oracle tests enumerate all 4,160 directed graphs at sizes 3/4 and 120 further graphs at sizes 5/6/7, independently enumerating permutations rather than calling the solver. Unique, multiple and impossible cases occur; all classifications agree, with no unresolved oracle cases under the test-only generous budget.

`npm run bench:matching` produces [matching-benchmark.json](../artifacts/task-5-2/matching-benchmark.json):20 runs of seven scenario classes at each size3/10/25/50, runtime/hardware, median/p95/max, random attempts, exact nodes/invocations, outcomes and real worker/parent heartbeat timing. Zero-node budget-control rows are explicitly benchmark-only overrides, not claims about natural production timeouts. Normal scenarios use the production facade and CSPRNG. Local observations are not a production performance promise. Final measured values are summarised in TASK_5_2_REPORT.md.

Run test:sql, test:exclusions and test:feasibility for pgTAP and real JWT/PostgreSQL/worker coverage; test:db includes all current SQL/integration suites and dynamic replay. Browser matching.spec.js uses genuine OTP sessions and actual saved operations/worker results. Only the hard-to-force unresolved UI presentation is injected and explicitly named in screenshots; engine limit outcomes and watchdog termination are separately real tests. Native keyboard, six viewport widths, light/dark/system and axe checks accompany fictional screenshots. See the artifact index and final report for actual results, failures/corrections and manual limitations.

## Task 5.3 blockers

Feasibility candidates are always discarded. Task 5.3 must independently generate a new server-authorised candidate and revalidate it under its final current roster/epoch/exclusion/account/gifting/pending/lifecycle lock boundary. The current pure engine is not a signature, an ownership check, an operation ledger or a draw commit. See DRAW_TRANSACTION_DESIGN.md for Auth/profile SHARE locking and provider/admin coordination, candidate provenance, durable request hashes/recovery, atomic result/history/version writes and safe aggregate receipts. Actual provider-versus-draw races, production worker hosting/load/distributed limits and operational commitment must be implemented/tested before a Start draw control is enabled.
