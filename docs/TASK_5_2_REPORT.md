# Task 5.2 completion report

5 December 2026, Africa/Lagos. Started from clean checkpoint `1914b69`. This report records implemented local functionality, executed evidence and remaining Task 5.3 blockers. No primary database reset, hosted link, purchase, external delivery, commit, push or deployment occurred.

## Implemented scope and architecture

Task 5.2 adds secure server-only matching and an organiser-facing exclusion/feasibility workspace. It preserves all Task 5.1 confidential storage/immutability, event/member/gifting/authentication and loopback infrastructure. Only informational feasibility is exposed. No actual user draw, operational candidate commit, draw execution ledger, recipient access, personal/organiser reveal, repair/reset, messaging, delivery or payment feature is introduced.

Mathematical modules under src/features/matching separate input, allowed edges, random sampling, exact search, independent validation, production sources, execution/resource gates, safe projection, contracts and UI. Every engine/server module imports server-only; model.ts/UI contain no solver. A native Node worker posts only outcome/diagnostic and terminates. Deterministic sources/oracle are test-only; no normal request, query or environment switch can select them. Actual build traces include raw worker TS/runtime assets; actual browser chunks are checked for absence of the kernel and test sources. Node 24.12+ is required for erasable TS workers; tested 24.13.0. Strict/noEmit remain, with allowImportingTsExtensions and explicit outputFileTracingIncludes. No project dependency, lockfile or environment-variable change.

## Model, randomisation, exactness and outcomes

The complete intended event roster has 3-50 distinct canonical membership UUIDs. A matching is a full recipient permutation: each gives/receives once, no self, duplicate, reciprocal or forbidden directed edge, no outside member. Multiple cycles of length>=3 are valid. Task 5.2's full permutation requirement supersedes the historical no-exclusions single-ring proposal; BUSINESS_RULES now records that clarification. Authoritative SQL establishes real same-event association; the pure engine validates membership/exclusion association to its intended roster and the independent SQL validator checks actual DB relationships.

Node crypto.randomInt supplies unbiased bounded integers to Fisher-Yates. Up to128 full recipient permutations are sampled and rejected on any rule violation. Successful rejection sampling is conditionally uniform over all valid permutations; fallback results are not globally uniform. Sampling exhaustion does not imply impossibility. No seed or candidate is persisted/exposed.

The fallback uses complete augmenting-path bipartite matching. No perfect matching proves that branch impossible. A reciprocal pair A->B/B->A produces two exhaustive children, forbidding one opposite edge in each. Every valid result lies in at least one child. An iterative DFS/undo set avoids unbounded branch recursion, while augment recursion is limited by50 members. Full frontier exhaustion proves IMPOSSIBLE; any interrupted proof returns SEARCH_LIMIT_REACHED. All successful candidates pass an independent set-based TypeScript validator and the strengthened independent SQL validation architecture. No heavy optimisation dependency is used.

Internal outcomes are FEASIBLE, IMPOSSIBLE, SEARCH_LIMIT_REACHED, INVALID_INPUT and INTERNAL_ERROR. Public results additionally use INSUFFICIENT_PARTICIPANTS; bad authoritative/internal execution becomes503 rather than false infeasibility. Diagnostics distinguish zero outgoing/incoming domains, absence of one-to-one matching, exhausted reciprocal constraints and unresolved budget. They never identify a candidate or claim that one specific exclusion removal guarantees success. Small/restrictive groups can permit inference; the UI states this explicitly.

## Execution and resource policy

Policy is fixed server-side:128 attempts,10,000 exact nodes,150 ms cooperative performance.now budget,1,500 ms parent termination,32 MiB old/8 MiB young generation and 2 MiB stack per worker. Time is monotonic and checked within augmenting traversal as well as between nodes/attempts. Two simultaneous workers/process; six computations/account/minute;1,000 bounded in-memory windows; no unbounded queue.429 includes Retry-After60. An insufficient roster skips worker CPU quota. Worker completion/cancellation/timeout waits for termination before releasing the slot.

These are initial local controls, not a production real-time/latency guarantee, complete native-memory sandbox or distributed abuse policy. SQL remains under the existing authenticated8-second statement limit. Production hosting must support Node 24.12+/workers/traced assets, distributed request limits and realistic load. Hard watchdog termination of an isolated CPU loop, real cancellation and parent heartbeat are executed tests. The HTTP endpoint accepts no alternative input, seed, policy or chosen candidate.

## Database, retention, lifecycle and versioning

Applied migration: `20261205164927_matching_exclusions.sql`. All previous 17 migrations are unchanged;18 installed migrations are verified against dynamically discovered source files. Replay verifies new table/RLS and public RPC objects as well as all prior identity/event/readiness/assignment architecture. No hardcoded incomplete inventory was introduced.

private.matching_exclusions stores id UUID PK, event_id, giver_member_id, recipient_member_id, created_by and finite database-default created_at timestamptz. Composite endpoint FKs ensure same-event membership; event, profile and endpoint deletion RESTRICT retain shared records. Unique(event,giver,recipient) prevents duplicate directions; giver!=recipient. Event/id pagination, recipient and creator indexes complement giver-prefix uniqueness. There are still8 public application tables; matching storage remains private with no client RLS policies or raw grants/private schema USAGE. Owner postgres, empty search_path and explicit restricted EXECUTE follow existing security conventions. No reasons/categories/audit/ledger or permanent feasibility flag is stored.

An active controlling organiser may change published pre-draw open/closed events, including expired registration deadlines. The operation derives identity, locks the parent event, checks version/ownership/lifecycle/first history and validates current registered endpoints on add. Mutual is two atomic directions, default in the interface; adding a missing direction reports1 rather than duplicating the other. Zero changes preserve version/timestamps; meaningful changes advance event.version exactly once. Stale writes conflict and require explicit refresh. Removal can remove one or both requested directions, including retained inactive restrictions. Lost responses can require refresh; no false saved state or silent merge is used.

Withdrawal/removal/stopped owner participation retain restrictions. Both endpoint memberships must be in the current registered roster for current applicability. Legitimate rejoining/resumption reactivates them. Accepted inactive/unverified/incomplete accounts stay in the roster and their restrictions remain applicable. No arbitrary quota prevents the 2450 possible 50-member directions. Requests change at most two rows; history pages stay at 50 with cursor/version. Long-lived retained history needs approved retention/anonymisation; there is no automatic purge.

Ordinary restrictions freeze permanently after first draw and cannot mutate cancelled/draft events. Existing private.validate_assignment_candidate now rejects excluded edges against the candidate/snapshot roster, not current membership, so later membership changes cannot reinterpret history. Existing deferred complete-draw validation invokes it. A genuine complete but excluded fixture COMMIT fails and rolls back all draw rows/references. Future repair must reuse frozen rules or first add versioned/snapshotted constraint sets and historical validation; no repair path is implemented.

## Actual routes, RPCs and safe contracts

Existing `/events/[eventId]/draw` retains preliminary checklist/account/gifting/pending information and adds MatchingWorkspace. New endpoints:

- GET `/api/v1/events/:id/exclusions?after=<UUID>`: private owner configuration,50-row page, actual registered options, applicability/status/version/context and explicit next cursor.
- POST same path: exactly `{expected_version,giver_member_id,recipient_member_id,mutual,action}` (add/remove), maximum 2 KiB. Returns refreshed first-page configuration and changed_count. This coherent operation handles removal; there is no separate DELETE-by-ID route.
- POST `/api/v1/events/:id/draw/feasibility`: exactly `{}`, no query options, maximum 256 bytes. Returns only event_id, event_version, input_context, checked_at, participant_count, exclusion_count, outcome, diagnostic and draw_committed:false. GET 405 prevents prefetch computation.

RPCs are event_matching_configuration(uuid,uuid default null) and change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text). Configuration is STABLE: one calling-statement MVCC snapshot covers event, roster/epochs, applicable edges, preliminary readiness boolean and page, without an exclusive event lock. Solving begins after that transaction ends. HTTP/SSR props strip raw applicable input arrays and epochs, and explicitly project only member names/IDs/role and permitted exclusion fields. No Auth/contact IDs, preferences or moderation reason is selected.

The input_context SHA256 binds sorted roster/epochs/current exclusions plus event/version/lifecycle/drawn boolean. It is not a candidate hash, signature or commit capability. Account/gifting eligibility can change without event.version and does not alter the mathematical graph; preliminary readiness remains independent. Existing readiness RPC response semantics and matching_feasibility:not_evaluated remain unchanged because it performs no solver work.

HTTP uses verified current identity/profile, exact same-origin/CSRF safeguards, bounded JSON, cookie-preserving private/no-store and generic400/401/403/404/409/429/503 errors. Missing and other-owner events are indistinguishable. Assignment/gifting privileges are not widened. No ordinary public candidate-commit RPC, debug endpoint or privileged application client exists. Safe diagnostics/errors do not log candidates, inputs or secrets.

## Organiser interaction, confidentiality and stale state

Native explicitly associated labels/selects use actual registered members; Mutual/Directional explanation separates custom constraints from global reciprocal rules. Rows retain inactive status and removal requires a native dialog with safe initial focus, Escape and optional both-directions confirmation. Focus returns to trigger/list heading. Duplicate submissions are synchronously guarded. Loading, save/check failure, version conflict and explicit recovery are announced. Light/dark/system, long names, six widths, keyboard and minimal motion reuse the existing tokens and Inter/Lucide.

Every result records checked time/version/context. Changed configuration or an unsuccessful current request labels the previous result stale/unknown; no continuously-live claim or persistent ready flag exists. Manual/focus/server refresh detects relevant changes. No draw starts after a feasible result; no assignment is sent to JSON, RSC, HTML, DOM, prefetch, cache, logs, analytics or screenshots. Future actual generation must discard this informational result and independently generate/revalidate a new candidate.

## Executed verification and corrected failures

The final full `npm run test:db` passed 1,288 pgTAP checks across 12 files and 173 genuine JWT/REST integration checks: all previous 148 plus 19 exclusions and 6 feasibility tests. All failures/skips in that full invocation were zero. This includes existing membership/capacity/gifting/readiness/assignment concurrency and every discovered migration replay. Focused runs overlap these totals and are not added. New pgTAP coverage is104 checks, retaining all previous 1,184. New mathematical/unit/worker coverage is64 tests including4,280 oracle comparisons; those are separate from the DB integration count.

| Command/check | Actual result |
| --- | --- |
| npm run lint | Passed after replacing derived state synchronization; final rerun also passed |
| npm run typecheck | Passed strict route/types checking |
| npm run build | Passed production build on final application source before browser run |
| npm run test:matching:boundary | Passed actual worker trace/server-only/test-source checks and 30 built browser chunks |
| npm run test:matching |64 passed,0 failed/skipped |
| npm run test:infra |65 passed,0 failed/skipped |
| npm run test:db |1,288 pgTAP +173 Node integration passed;18-migration replay/source/object validation passed |
| npm run test:sql | Focused1,288 passed; overlaps the final full DB run |
| npm run test:exclusions | Focused19 passed; overlaps full DB |
| npm run test:feasibility | Focused6 passed; overlaps full DB |
| npm run bench:matching |560 measured kernel runs,5 real worker observations; see below/artifact |
| Strict public/private SQL lint --fail-on warning | Passed, no schema errors/warnings |
| Genuine OTP expiry |1 passed after waiting605 seconds against actual600-second expiry; no setting changed |
| Genuine Mailpit render |1 passed, preview redacts live OTP |
| Final npm test |110 passed in 8.7 minutes,0 failed/skipped; all previous 105 plus 5 matching cases. Focused matching 5 overlaps this total |
| Type stability / final health / cleanup / whitespace | Passed: byte-identical actual public type generations; IPv4/IPv6 loopback positive and 8 non-loopback addresses/port negative, no external listeners; .env.local ignored; no whitespace errors across 84 changed/new files; all 39 artifact-index links resolve |

Initial corrections are disclosed rather than counted as passes. ESLint rejected an immediate setState effect; incoming saved configuration is now derived without that effect. The first focused browser run passed 1 but timed out on an exact participant label and skipped its 3 dependent cases; explicit label/control associations corrected that UI issue and all 5 focused cases passed. The first complete browser run passed 108 but failed the old event-management assertion expecting the entire matching feature to be Not evaluated, skipping its next serial case. Only that obsolete assertion was replaced with visible new feasibility controls plus continued unavailable draw initiation; all participant/inactive/crafted authorization assertions remain. The complete110-case rerun passed with zero failures/skips. Existing Node module-type/CLI --local deprecation notices remain nonblocking; SQL lint specifically fails on SQL warnings. No security restriction or business invariant was weakened to obtain success.

Oracle results: every one of 64 size3 and 4,096 size4 directed graphs, plus 120 deterministic sparse/dense/mutual graphs at 5/6/7, matched an independent permutation enumerator. The small complete census includes 938 unique-solution,271 multiple-solution and 2,951 impossible graphs. No oracle case was unresolved under its generous isolated test budget. Production node/time limits separately return unresolved instead of false impossibility. Tests cover every size3-50 and a valid six-person two-cycle cover, malformed inputs/candidates, full2450-edge input, independent validation failures, RNG failure, shuffle enumeration and actual watchdog/cancellation. Cryptographic sample observations are not fairness/security proofs or frequency promises.

Concurrency uses real independent PostgreSQL backends and observed parent-lock waits, not sleep-only claims: duplicate directional/mutual adds, creation/removal, changes versus withdrawal/removal/rejoining/owner participation/cancellation, and coherent nonblocking snapshots during membership/exclusion changes. Valid serial outcomes, version conflicts, retained/reactivated edges and whole mutual changes are checked. These are configuration/storage races; actual draw commitment races remain unimplemented Task 5.3 work.

## Actual local benchmarks

Each table row is20 runs. CPU values are kernel milliseconds (not HTTP latency); attempts/nodes are sums across the row, exact column is invocations / total nodes. Budget-control is a labelled benchmark-only zero-node override. All other scenarios use fixed production limits/CSPRNG. Maximum observed kernel time: 7.479 ms. Full distributions/hardware and policy are in [matching-benchmark.json](../artifacts/task-5-2/matching-benchmark.json).

| Members | Scenario | Median ms | P95 ms | Max ms | Random attempts | Exact calls / nodes | Outcomes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3 | none | 0.016 | 0.133 | 0.923 | 45 | 0 / 0 | FEASIBLE:20 |
| 3 | sparse | 0.016 | 0.022 | 0.022 | 65 | 0 / 0 | FEASIBLE:20 |
| 3 | moderate | 0.027 | 0.061 | 0.071 | 116 | 0 / 0 | FEASIBLE:20 |
| 3 | forced_cycle | 0.022 | 0.053 | 0.091 | 103 | 0 / 0 | FEASIBLE:20 |
| 3 | forced_reciprocal | 0.006 | 0.023 | 0.026 | 0 | 0 / 0 | IMPOSSIBLE:20 |
| 3 | branch_pressure | 0.006 | 0.014 | 0.014 | 0 | 0 / 0 | IMPOSSIBLE:20 |
| 3 | budget_control | 0.006 | 0.010 | 0.041 | 0 | 20 / 0 | SEARCH_LIMIT_REACHED:20 |
| 10 | none | 0.045 | 0.128 | 0.272 | 85 | 0 / 0 | FEASIBLE:20 |
| 10 | sparse | 0.062 | 0.100 | 0.182 | 148 | 0 / 0 | FEASIBLE:20 |
| 10 | moderate | 0.193 | 0.470 | 0.741 | 1439 | 7 / 9 | FEASIBLE:20 |
| 10 | forced_cycle | 0.278 | 0.774 | 1.042 | 2560 | 20 / 20 | FEASIBLE:20 |
| 10 | forced_reciprocal | 0.179 | 0.327 | 0.372 | 2560 | 20 / 108 | IMPOSSIBLE:20 |
| 10 | branch_pressure | 0.213 | 0.569 | 0.619 | 2560 | 20 / 100 | IMPOSSIBLE:20 |
| 10 | budget_control | 0.026 | 0.055 | 0.107 | 0 | 20 / 0 | SEARCH_LIMIT_REACHED:20 |
| 25 | none | 0.074 | 0.242 | 0.288 | 102 | 0 / 0 | FEASIBLE:20 |
| 25 | sparse | 0.119 | 0.330 | 0.391 | 205 | 0 / 0 | FEASIBLE:20 |
| 25 | moderate | 0.649 | 1.184 | 1.409 | 2504 | 19 / 28 | FEASIBLE:20 |
| 25 | forced_cycle | 1.009 | 1.439 | 1.987 | 2560 | 20 / 20 | FEASIBLE:20 |
| 25 | forced_reciprocal | 0.398 | 0.735 | 0.801 | 2560 | 20 / 164 | IMPOSSIBLE:20 |
| 25 | branch_pressure | 0.617 | 0.727 | 0.738 | 2560 | 20 / 224 | IMPOSSIBLE:20 |
| 25 | budget_control | 0.074 | 0.227 | 0.442 | 0 | 20 / 0 | SEARCH_LIMIT_REACHED:20 |
| 50 | none | 0.213 | 0.392 | 0.396 | 100 | 0 / 0 | FEASIBLE:20 |
| 50 | sparse | 0.555 | 0.969 | 1.090 | 1189 | 2 / 7 | FEASIBLE:20 |
| 50 | moderate | 1.390 | 2.339 | 2.643 | 2560 | 20 / 33 | FEASIBLE:20 |
| 50 | forced_cycle | 3.362 | 4.504 | 7.479 | 2560 | 20 / 20 | FEASIBLE:20 |
| 50 | forced_reciprocal | 0.827 | 1.239 | 1.383 | 2560 | 20 / 88 | IMPOSSIBLE:20 |
| 50 | branch_pressure | 2.422 | 4.282 | 5.256 | 2560 | 20 / 2500 | IMPOSSIBLE:20 |
| 50 | budget_control | 0.193 | 0.330 | 0.415 | 0 | 20 / 0 | SEARCH_LIMIT_REACHED:20 |

Runtime/hardware: v24.13.0, win32 10.0.26200, Intel(R) Core(TM) Ultra 5 125U, 14 logical CPUs, 15.47 GiB RAM. Worker observations, including startup/termination: 3/none: 69.03 ms (FEASIBLE); 10/none: 81.02 ms (FEASIBLE); 25/none: 72.39 ms (FEASIBLE); 50/none: 86.96 ms (FEASIBLE); 50/branch_pressure: 77.77 ms (IMPOSSIBLE). Parent heartbeat progressed 65 ticks during those observations. Highly restrictive cycle and forced reciprocal/branch-pressure fixtures exercise fallback; test-only budget-control demonstrates unresolved handling. These local measurements do not certify every exclusion graph, solver uniformity, hard real-time limits, production platform support or multi-tenant HTTP responsiveness. No candidate, edge list or seed appears in artifacts.

## Screenshots and manual review

[36 fictional PNGs](../artifacts/task-5-2/README.md) cover9 states in light/dark at 390/1440: workspace, directional/mutual creation, saved list, genuine feasible/impossible, stale, genuine insufficient and explicitly injected unresolved UI. Every capture also checks280/320/768/1024 overflow and axe; keyboard participant controls, dialog focus/Escape, and system dark/light are exercised. Only unresolved presentation is injected; actual database/solver successes, engine budget classification and watchdog tests are genuine. No OTP/token/contact/candidate is captured. Physical phones, screen readers, other browsers/full WCAG or production security/load certification were not performed.

To review locally, keep Docker Localhost-only and Node 24.12+, run existing Supabase start/env/health commands, apply only pending local migrations, regenerate types and `npm run dev -- --hostname 127.0.0.1`. Sign in with a fictional Mailpit OTP. Publish an event and genuinely register three participants. Draw keeps preliminary profile/account blockers but can check mathematical feasibility independently. Add A->B direction and check the genuine three-person result; adding the reverse direction makes that simple three-person configuration impossible. Remove both through the confirmation. Refresh after a different session changes configuration and observe stale/version conflict behavior. Withdraw/rejoin through existing flows to see retained applicability, then cancel and confirm controls/API refuse work. No Start draw/reveal exists. Run test commands above; never manually create a draw for live users or reset primary data.

## Files and commands

New/modified source, configuration, tests and documentation are listed below; the 36 PNGs are linked individually in the screenshot index. Historical applied migrations, package lockfile and environment files are unchanged. Verification logs are ignored under node_modules/.cache/anygift-verification and contain no raw CLI status/keys.

- `CHANGELOG.md`
- `README.md`
- `artifacts/task-5-2/README.md`
- `artifacts/task-5-2/matching-benchmark.json`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/BUSINESS_RULES.md`
- `docs/DATABASE.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/DRAW_TRANSACTION_DESIGN.md`
- `docs/MATCHING_ENGINE.md`
- `docs/ROADMAP.md`
- `docs/SECURITY.md`
- `docs/TASK_5_2_REPORT.md`
- `docs/TEST_PLAN.md`
- `next.config.ts`
- `package.json`
- `scripts/benchmark-matching.mjs`
- `scripts/check-matching-boundary.mjs`
- `scripts/matching-worker.mjs`
- `scripts/test-identity-replay.mjs`
- `src/app/api/v1/events/[id]/draw/feasibility/route.ts`
- `src/app/api/v1/events/[id]/exclusions/route.ts`
- `src/app/events/[eventId]/draw/page.tsx`
- `src/app/globals.css`
- `src/features/gifting/readiness-panel.tsx`
- `src/features/matching/api.ts`
- `src/features/matching/engine.ts`
- `src/features/matching/execution.ts`
- `src/features/matching/input.ts`
- `src/features/matching/kernel.ts`
- `src/features/matching/model.ts`
- `src/features/matching/server.ts`
- `src/features/matching/validation.ts`
- `src/features/matching/workspace.tsx`
- `src/lib/supabase/database.types.ts`
- `supabase/migrations/20261205164927_matching_exclusions.sql`
- `supabase/tests/database/matching_exclusions.test.sql`
- `tests/e2e/event-management.spec.js`
- `tests/e2e/matching.spec.js`
- `tests/infrastructure/supabase.test.mjs`
- `tests/integration/exclusions.test.mjs`
- `tests/integration/feasibility.test.mjs`
- `tests/support/exclusion-fixture.mjs`
- `tests/support/matching-cases.mjs`
- `tests/unit/matching-oracle.test.mjs`
- `tests/unit/matching.test.mjs`
- `tsconfig.json`

Commands executed include Git status/log/diff/check and rg/document/installed-guide reads; installed Node/npm version and safe database metadata; initial/final Supabase health and migration inventory; project-scoped CLI migration new matching_exclusions, disposable pre-apply replay, local db push, db:types; all commands in the verification table and all nested test:db scripts; actual type/bundle/migration/cleanup checks. Strict lint command: `npx --no-install supabase db lint --local --schema public,private --level warning --fail-on warning --agent no`. No install/upgrade, remote database operation, external send or deployment command was used.

## Remaining Task 5.3 blockers and prerequisites

The engine and informational surface are complete locally within verified limits; they do not implement a draw transaction. Candidate mathematical validity and input_context are not provenance/authority. Task 5.3 must independently generate a new server-authorised candidate (not reuse a feasibility output), select/test a secure attestation/internal boundary that ordinary callers cannot forge, and implement durable actor/event/operation/key/hash records with safe successful receipt and lost-response recovery. The last gifting-save receipt is insufficient. No ledger is created now.

Final commit must coordinate actual Auth/provider/moderation lock order, lock relevant Auth/profile rows strongly enough to block non-key status/verification/ban/deletion changes, then the event, and revalidate active owner/identity, exact registered roster, epochs, profile completion/current confirmation, pending applications, capacity, lifecycle/first history, current exclusions and candidate validity. Event.version alone does not cover trusted account changes; a final plain read alone is insufficient. Actual provider/multi-account/deadlock/retry races, atomic complete private result/history/version writes, permanent registration closure, durable idempotency and safe post-COMMIT recovery remain blockers to enabling generation. See DRAW_TRANSACTION_DESIGN.md.

Also deferred: production worker hosting/assets/runtime/load/distributed abuse verification; versioned constraint snapshots before any future post-draw restriction change; exceptional repair/removal/reveal/audit/retention policy; delivery, phone/SMS/WhatsApp, messaging/progress, photos/payments and deployment. No separate-device network probe or manual physical-device/screen-reader run was performed. Trusted physical administrators remain outside client confidentiality guarantees. Final cleanup restored the starting two Auth accounts and three inbox messages. Events, memberships, exclusions, gift profiles and all three confidential draw tables have zero rows; no disposable replay database remains. All18 migrations are applied, earlier17 sources/lockfile/environment files are unchanged, and untrusted private-schema access remains zero. Supabase is local and running; the temporary browser server stopped. Existing functionality remains operational under the full retained regression coverage. Stop after Task 5.2; no automatic Task 5.3 work.
