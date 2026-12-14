# Task 5.3 — atomic initial draw and personal wheel reveal

5 December 2026, Africa/Lagos. Started from clean Git checkpoint `4a1fbb1`. This report covers local Task 5.3 only. No primary reset, hosted service, external delivery, purchase, commit, push or deployment is authorised or performed.

## Implementation and stage gates

5.3A establishes a private successful-request ledger, server candidate attestation, current Auth/session/profile locks and independent final eligibility checks. The initial focused gate passed 21 tests; subsequent provider logout, real deadlock and retention checks extend it. No operational HTTP initiation was introduced before the first gate passed.

5.3B adds POST draw initiation, atomic complete assignment commitment, safe receipt recovery and deliberate organiser confirmation. The first corrected focused operation suite passed 23 tests, followed by additional invitation/rejoining/approval/gifting races. 5.3C then adds own-assignment availability, explicit personal reveal and the decorative wheel. Its initial database gate passed 15 tests. The final focused state adds terminal-member, conflicting-content and key-rotation cases; organiser completion explicitly announces status and moves focus. Final results below supersede these overlapping focused counts.

## Migrations and schema

All earlier eighteen migrations are unchanged. Six additional migrations, applied only to the verified local stack:

1. `20261205190000_initial_draw_authority.sql`: private key store and durable successful ledger, final eligibility and signed commit operations.
2. `20261205191500_draw_receipt_projection.sql`: owner-only aggregate completion recovery.
3. `20261205193000_personal_assignment_reveal.sql`: own availability and protected first reveal.
4. `20261205194500_draw_attestation_rotation_boundary.sql`: key SHARE lock, defensive signed-payload types and expiry recheck after waits.
5. `20261205201000_initial_draw_snapshot_consistency.sql`: coherent read-only pre-generation snapshot; separate fresh final checks retained.
6. `20261205202500_personal_reveal_lock_authorisation.sql`: unrelated/inactive callers rejected before locking an event.

There remain eight public application tables. The existing four private draw/matching tables gain `private.draw_requests` and `private.draw_attestation_keys`. Public types are regenerated from the actual schema; no private table API types are generated.

The ledger contains generated `id`, event/actor FKs, fixed `operation=initial_draw`, client `request_id`, canonical SHA256 request hash, same-event successful draw FK, safe JSON receipt and database timestamp. Unique `(event_id,actor_id,operation,request_id)`, RESTRICT FKs, RLS and an immutable-row guard protect history. Only successful requests are stored. No separately committed pending reservation, lease, generic operation platform or duplicate candidate storage exists. Retention must follow the eventual approved shared-history policy; no purge endpoint exists.

The key store contains UUID key ID, exactly 32 secret bytes and finite database timestamp. Setup generates cryptographic bytes in PostgreSQL and captures RETURNING in memory; SQL statement/error logs contain no secret literal. Only ignored `.env.local` receives the server copy. Rotation waits for accepted transactions, replaces keys, invalidates old uncommitted envelopes and preserves successful receipts. Restart the app afterwards. Missing/mismatched configuration fails closed.

## Provenance, workers and privileges

`candidate-execution.ts` launches a distinct fixed `draw-candidate-worker.mjs`. It returns candidates only to trusted server code, independently validates every child result and waits for termination. Informational workers still return only outcome/diagnostic. No HTTP field, query, environment switch or browser module chooses a worker, seed, policy or candidate. Internal watchdog adapters permit isolated Node test workers, never normal request selection.

The server constructs exact UTF-8 JSON with fixed fields and sorted roster/candidate arrays. HMAC-SHA256 covers domain `anygift.draw.initial.v1\n` plus those exact bytes: purpose, authenticated actor, event, request UUID, expected version, confirmation, authoritative input-context digest, exact roster/epochs, full candidate, fixed algorithm label and 90-second expiry. The digest includes event/version/roster/exclusions and gifting versions/confirmation context. The database checks its protected key, all 32 MAC bytes, actor/context/expiry, current snapshot and independent assignment validity. Reserialising or modifying bytes invalidates authority. An unkeyed hash or mathematically valid chosen mapping cannot authorise commitment. Neither envelope nor key enters HTTP results, props, RSC, client bundles, logs or receipts.

| Identity | Private schema/tables/helpers | New public operations |
|---|---|---|
| PUBLIC / anon | No access | No execution |
| authenticated | No raw access | Narrow authenticated operations; each independently checks authority; commit additionally requires HMAC |
| service_role | No new raw draw/key/ledger access | No execution |
| authenticator | No private access | No execution as that role |
| supabase_auth_admin | No new private access | No execution |
| postgres / trusted physical administrators | Owner authority | Outside ordinary-client confidentiality claims |

Security-definer functions are postgres-owned with empty search_path, qualified objects and explicit grants/revocations. No broad privileged application client or new database login was introduced. The HMAC capability is restricted to the initial-draw purpose. Compromise of the trusted server/key is outside the client threat boundary and requires rotation/review.

## Snapshot, lock order and final transaction

Preparation independently verifies the controlling active verified account, ownership, explicit confirmation, expected version and successful recovery. The STABLE read-only snapshot reuses existing readiness, matching and gifting predicates. It includes every accepted approved/not_required gift participant, including inactive/incomplete blockers, and resolves no applications automatically. It does not require prior manual registration closure or a prior feasibility check.

The worker runs after the snapshot RPC transaction ends. It holds no event lock. Production bounds remain 128 attempts, 10,000 exact nodes, 150 ms cooperative execution, 1,500 ms parent watchdog, 32/8 MiB V8 generations and 2 MiB stack. Feasibility and draws share two active workers and six computations/account/minute/process, without an unbounded queue. Successful recovery skips computation. Distributed limits and production hosting/load remain launch work.

The READ COMMITTED final transaction takes:

1. Attestation-key row FOR SHARE (rotation boundary).
2. Sorted distinct organiser + complete registered-roster `auth.users` rows FOR SHARE.
3. Initiating JWT-derived `auth.sessions` row FOR SHARE; session must still exist.
4. Corresponding sorted `public.profiles` rows FOR SHARE.
5. Parent event FOR UPDATE; then all child writes under that parent.

SHARE blocks relevant non-key changes/deletion; KEY SHARE would be insufficient. The account set is derived before event locking and compared again afterwards. A newly discovered account, different member/epoch/context/version or eligibility blocker aborts; no account lock is added after the event lock and no roster is silently adjusted. Fresh VOLATILE base statements after waits revalidate actor/Auth/session/profile, ownership, lifecycle/first history/version, exact roster/epochs, owner parity, capacity, gifting structure/confirmation, unresolved pending applications and current exclusions. Independent SQL candidate validation follows. Current eligibility is protected through COMMIT, not merely checked by an earlier SELECT.

The transaction inserts the initial run, complete roster epochs and all assignments; sets first/active references and matching timestamp, transitions to draw_completed, advances event version once, explicitly asserts integrity and inserts its durable safe receipt. Existing deferred completeness/FK checks run at real COMMIT. PostgREST success is delivered only after commitment. Failure rolls back every record and lifecycle field, including a receipt inserted before a deferred failure.

Existing ordinary mutations share the parent lock; their profile SHARE locks are compatible. Trusted administration should take sorted Auth rows before profile rows, then event locks if necessary. Inverted administrative updates can deadlock: real independent-backend tests demonstrate full transaction abort and safe exact retry. The route retries 40P01/55P03 at most once with the same envelope; business 40001 conflicts require review, never automatic regeneration or overwrite. Lock timeout is three seconds per final operation; the existing authenticated eight-second SQL statement limit remains. These are separate limits, not an overall HTTP latency SLA.

Actual provider tests cover ban/verification updates, retained-account deletion and session logout, including observed waits. `email_confirm:false` is not an unconfirm operation on this provider: the test verifies preservation, and direct trusted SQL separately tests actual verification removal. Deletion attempts fail existing restrictive shared-history FKs. If eligibility changes first the draw rejects; if a draw commits first later moderation cannot erase history. Provider upgrades and arbitrary future administration paths require renewed coordination testing. Previously issued stateless JWTs can outlive provider logout, so commit/reveal also require the live session row.

## Idempotency and HTTP contracts

POST `/api/v1/events/:id/draw` accepts exactly `{expected_event_version,confirmed:true,request_id}` with positive int32 version and UUID, no query options, at most 1 KiB. It rejects candidates, rosters, seeds, algorithm/authority/worker options. It requires genuine identity, active profile, owner authority, exact same-origin/CSRF checks and cookie-preserving private/no-store responses. GET is 405.

Request hash covers operation/event/actor/request/version/confirmation. Duplicate bounded computation is permitted; the event lock and unique successful ledger ensure one commitment. Same successful key/content returns the original authorised receipt without computation/version increment. Conflicting key reuse is 409. A different key after first history is ALREADY_DRAWN, never another initial run. The organiser page can independently recover aggregate completion without remembering the request UUID. The dialog retains one immutable request for uncertain retries; reload never initiates a draw.

Safe receipt fields: event_id, request_id, draw_version, event_version, participant_count, assignment_count, completed_at, registration_permanently_locked:true and status:draw_completed. No internal draw/assignment IDs, edges, recipient identities, preferences or provenance appear.

Errors preserve 400 input, 401 anonymous, 403 inactive/origin/authority, indistinguishable 404 inaccessible/missing, 409 readiness/version/lifecycle/key conflict, 429 computation bounds and 503 unresolved/operational/uncertain outcomes. IMPOSSIBLE and SEARCH_LIMIT_REACHED remain distinct. No SQL details or false lock/success claims are returned.

## Personal availability, reveal and UI

GET `/api/v1/events/:id/draw/assignment` derives only the authenticated account's own membership. States: waiting, ready, revealed, unavailable. Before reveal it returns only event_id, own member_id, participation_epoch string, state, opaque draw_context, draw_version and null revealed_at. No recipient/assignment ID/name/profile/contact or incoming giver exists in that response. Participant Home requests identity-free state even after reveal.

POST `/api/v1/events/:id/draw/reveal` accepts exactly `{}` (256-byte bound) and requires X-AnyGift-Member, X-AnyGift-Period and X-AnyGift-Draw intent headers. The database derives actual authority from Auth and compares intent; headers never select a giver/recipient. It checks current active/verified participation, live session, active completed draw and exact roster epoch under Auth/profile/event locks; it changes only NULL revealed_at to database time. Repeats preserve the same recipient and first timestamp. GET never marks reveal; already revealed own results can be retrieved read-only. Recipient data is only recipient_display_name, with own safe context/timestamp. Cancellation, archival and future unreviewed lifecycles are unavailable. A non-participating owner has no assignment; a participating owner gets the same own-only permission as everyone else.

Organiser Draw preserves preliminary roster/readiness and exclusion/feasibility work. A native themed dialog starts on Keep preparing, supports Escape and confirms the final roster/permanent lock. Pending/failed/conflicting/uncertain states are honest; lost response recovery retains the original request. Genuine completion replaces active preparation controls, shows aggregate history and explicitly states no external notification was sent. Post-draw invitation claiming/registration/approval/withdrawal/removal/rejoining/reopening/settings/gifting/exclusion writes remain prohibited by existing lifecycle/history checks.

Participant Gifting now shows availability and deliberate Reveal my recipient. Only after a confirmed reveal response does a neutral eight-gift wheel animate for 2.4 seconds. It contains no participant roster, names, assignment randomness, sound, confetti or gambling elements. Skip and reduced motion produce immediate actual results; normal completion moves focus and announces the recipient. The same committed result survives interruption/reload/another genuine session. Budget and exchange date reuse existing actual formatting. Recipient gifting profiles remain unavailable until Task 5.4.

Old open clients bind requests to their original member/epoch/draw context. Focus/visibility/manual refresh detects changes, clears sensitive state and replaces the document on authority/context loss. A waiting page may adopt the first draw context for that same member/epoch. Idle visible pages are not continuously polled; previously disclosed information cannot be made unknown. No session/recipient/provenance is stored in browser storage.

## Verification results

All stages 5.3A/B/C are complete locally. Final full browser execution against the rebuilt accessible application passed116 tests across14 files, with zero failures/skips. It retains all110 earlier cases and adds6 actual draw journeys. Final test:db passed1,481 pgTAP assertions across13 SQL files and256 genuine JWT/REST integration checks, zero failures/skips; all24 migrations replayed in a disposable database. Earlier full250/254 integration runs and focused reruns overlap and are not added.

| Command/check | Actual final result |
|---|---|
| npm run lint | Passed, zero warnings/errors |
| npm run typecheck | Passed strict route/type checking |
| npm run build | Passed production build after completion announcement/focus refinement |
| npm test |116 passed,0 failed/skipped; final rebuilt application,9.4minutes |
| npm run test:db |1,481 pgTAP +256 Node integration passed;24-migration replay passed |
| npm run test:sql | Standalone1,481 passed; overlaps full DB |
| npm run test:draw:authority |29 passed, included in full DB |
| npm run test:draw:operations |28 passed, included in full DB |
| npm run test:draw:reveal |17 passed, included in full DB |
| npm run test:draw:sizes |9 runner checks: parent +8 actual size/mode cases; included in full DB |
| Existing named JWT suites |173 retained checks passed in full DB, including membership/capacity races |
| npm run test:matching |70 passed:64 preserved +6 transport/failure/configuration tests;4,280 oracle comparisons retained |
| npm run test:infra |65 passed,0 failed/skipped |
| npm run test:matching:boundary | Passed both actual worker traces and31 built client chunks, including actual signing-key absence |
| Strict public/private SQL lint | Passed with --fail-on warning; no schema errors/warnings |
| Public type regeneration | Two actual local regenerations, byte-identical |
| npm run test:auth:expiry |1 genuine600-second expiry passed after605-second wait;609s run |
| npm run test:auth:mail |1 actual redacted Mailpit rendering passed |
| Scoped local key setup/rotation | Passed; secret values never displayed; temporary-key lock/revocation/recovery separately tested |
| Loopback health | API/Auth/Studio/Mailpit/PostgreSQL healthy; published/listening ports loopback only; IPv4/IPv6 positive and8 non-loopback addresses/port negative |
| Whitespace and secret scans | Git diff --check passed; changed/new files have no trailing whitespace or actual signing/invitation-secret values |

The256 integration total consists of suite counts5,8,10,12,14,18,20,9,19,17,16,19,6,29,28,17,9. No restrictive FK/policy was weakened. Final50 screenshots cover13 states/presentation variants, mobile/desktop and light/dark, with six-width overflow checks, real keyboard confirmation/skip/focus and axe scans. These checks do not imply full WCAG or physical-device certification.

Final cleanup left the two preexisting Auth/profile accounts intact, with zero events, memberships, gifting profiles, exclusions, draws, assignments or request receipts from tests. There is one intended local signing-key row, no temporary fault helper and no disposable replay database. The shared local stack remains running; the Playwright web server stops automatically.

Nonblocking existing notices remain: Node MODULE_TYPELESS_PACKAGE_JSON, CLI --local deprecation and Git LF-to-CRLF notices. No unrelated dependency or package-module change was made to silence them. The first full browser attempt had99 passes,4 obsolete/encoding assertion failures and13 serial tests not run; corrected full executions passed116/116. The final complete run includes the last completion accessibility and screenshot checks; earlier focused18/6 browser successes overlap. No critical security/transaction gate remains unresolved. Previous frontend/auth/event/gifting/matching functionality remains operational. Task5.4 is not started.

## Actual local timing observations

Single observations per size/mode; no per-size latency distribution or production SLA is inferred. The authenticated RPC pipeline includes a version read, coherent preparation, real worker startup/execution/termination and HMAC; commit RPC combines lock acquisition, writes and deferred validation. Next Auth.getUser/middleware and UI animation are not separately included/instrumented.

| Participants | Organiser gifts | Prepare + worker ms | Commit RPC ms | Recovery ms | Reveal ms | Pipeline total ms |
|---|---|---:|---:|---:|---:|---:|
| 3 | No | 88.3 | 41.3 | 4.5 | 15.1 | 129.6 |
| 3 | Yes | 75.5 | 37.5 | 5.7 | 8.9 | 113.1 |
| 10 | No | 76.4 | 38.3 | 5.3 | 11.6 | 114.7 |
| 10 | Yes | 72.8 | 40.0 | 4.9 | 8.0 | 112.8 |
| 25 | No | 73.1 | 72.8 | 4.5 | 9.4 | 145.9 |
| 25 | Yes | 72.8 | 74.7 | 4.1 | 8.2 | 147.5 |
| 50 | No | 72.6 | 211.1 | 4.5 | 12.1 | 283.7 |
| 50 | Yes | 72.5 | 237.7 | 3.9 | 14.9 | 310.2 |

Across these eight heterogeneous observations, pipeline minimum/median/maximum were 112.8/137.7/310.2ms. These aggregate observations do not establish production p95, fairness or loaded performance. Lock waits are separately demonstrated by actual blocking graphs, not inferred from elapsed sleeps. The earlier Task5.2 benchmark was not rerun because the matching algorithm/policy is unchanged.

## Corrections found during implementation

- Initial operation fixtures used an incorrect RPC name and attempted a protected direct epoch assignment. Corrected to actual update_published_event/p_patch and genuine withdrawal/rejoining; no guard was weakened.
- Initial browser lost-response run exposed the dialog's missing uncertain transport state. Fixed to retain/recover the exact request and added explicit reload recovery.
- A browser withdrawal probe omitted the existing confirmed:true requirement. Corrected the fixture to exercise the real post-draw lifecycle denial.
- An expanded test mistakenly classified deletion_pending moderation as actual Auth deletion because its label contained the word deletion. Corrected to the exact provider-deletion case; no application behavior or permission changed.
- Windows PowerShell converted curly apostrophes to question marks in newly edited exact test labels. Replaced those literals with explicit Unicode escapes; rendered application text and permissions were unchanged.
- React lint rejected reading a ref during render; removed that render dependency while retaining synchronous submission protection.
- A sandboxed Node test invocation could not spawn child processes (EPERM); the normal approved local invocation passed. No test policy was disabled.
- Review added coherent pre-generation snapshots, serialized key rotation and pre-lock personal authorization. Already applied migrations were preserved with additional migrations.

## Dependencies and environment names

No project dependency was installed/upgraded, and package-lock.json is unchanged. Retained Next16.5.0/React19.3.1/SupabaseJS2.120.0/SSR0.12.7/CLI3.5.0. Actual local runtime: Node24.13.0, npm11.8.0, Git2.51.0.windows.2, DockerEngine29.10.1, PostgreSQL17.12, GoTrue2.199.0 and PostgREST16.6. The seven existing containers and original loopback ports remain.

Environment names only: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, APP_BASE_URL, INVITATION_CONTEXT_SECRET, ANYGIFT_DRAW_KEY_ID, ANYGIFT_DRAW_ATTESTATION_KEY. The last two are the only additions; actual values are intentionally absent from this report/source control. Public types were regenerated twice byte-identically. Current database logging is ddl with error-parameter logging disabled; setup avoids secret SQL literals. Actual authenticated role statement_timeout is8s (the physical postgres inspection session has a different default).

## Manual verification and remaining scope

Use Node24.12+, Docker Desktop Localhost-only, npm ci, npm run supabase:start, local migration push, npm run supabase:env, npm run draw:configure (or deliberate -- --rotate for existing configuration), npm run db:types and npm run supabase:health. Restart/run the app on 127.0.0.1. Sign in with fictional local email; inspect Mailpit only on localhost. Create/publish an event, register 3-50 real fictional accounts, complete each actual Profile, optionally configure restrictions and check feasibility. Confirm the organiser draw; then open each participant Gifting, reveal/skip/reduce motion and reload. Verify no ordinary new registration/withdrawal/redraw and no organiser mapping visibility.

Local ports remain app3000 (test server3100), API54321, PostgreSQL54322, Studio54323 and Mailpit54324. No ports/firewall rules/network guards changed. Independent external-device network testing remains manual; never expose/tunnel services to perform it. Host IPv4/IPv6 and all preferred non-loopback interfaces are checked by the existing guard.

The existing schema permits a null organiser event display_name. Reveal preserves that actual null and explicitly shows Name not supplied; it never substitutes private global/contact data or invents a recipient name. No new mandatory name rule was silently added.

Natural production-budget exhaustion was not observed in the supported-size operational samples. Real isolated-worker error, cancellation and watchdog exhaustion are tested; benchmark-only budget overrides and old injected feasibility presentation are not claimed as natural operational timeouts.

No full WCAG certification, physical-device/screen-reader matrix, production concurrency/latency guarantee, distributed rate limit, hosted deployment, notification delivery, admin assignment reveal, repair/reset or recipient gifting-profile access is claimed. Trusted physical administrators/backups and a compromised trusted server remain outside ordinary client secrecy guarantees. Task5.4 needs a separately reviewed recipient-profile boundary and deliberate reauthenticated audited organiser reveal; neither is implemented here.

## Commands executed

- Inspect: Git status/log/diff; installed package/lock/source/docs/migrations; Node/npm/Git/Docker versions and container images/ports. No npm dependency installation/upgrade was performed.
- Local schema/configuration: npx --no-install supabase db push --local --yes --agent no (each additional migration); npm run supabase:health; npm run draw:configure; npm run draw:configure -- --rotate; npm run db:types (including two byte-identical final regenerations).
- Static/build: npm run lint; npm run typecheck; npm run build; npm run test:matching:boundary; git diff --check; additional changed/new-file secret-value and whitespace scans.
- Database: npm run test:db; npm run test:sql; npm run test:db:replay; all existing Auth/events/wizard/management/invitations/registration/membership/capacity/gifting/readiness/assignments/exclusions/feasibility npm scripts through the full test:db chain. No primary reset.
- New focused gates: npm run test:draw:authority; npm run test:draw:operations; npm run test:draw:reveal; npm run test:draw:sizes; combined test:draw through test:db.
- Other automated checks: npm run test:infra; npm run test:matching; npm run test:auth:expiry; npm run test:auth:mail; npx --no-install supabase db lint --local --schema public,private --level warning --fail-on warning --agent no.
- Browser: npx --no-install playwright test --list; focused draw file, corrected draw/gifting/registration group; npm test complete suite. Focused successes overlap final totals and are not added.

## Files created and modified

The exact source/documentation inventory is listed below; all50 created PNGs are individually linked in artifacts/task-5-3/README.md. Ignored .env.local was updated for local draw authority, without adding it to source control. package-lock.json, AGENTS.md, supabase/config.jsonc and all eighteen prior migrations are unchanged.

| Change | File |
|---|---|
| Modified | [.env.example](../.env.example) |
| Modified | [CHANGELOG.md](../CHANGELOG.md) |
| Modified | [README.md](../README.md) |
| Created | [artifacts/task-5-3/README.md](../artifacts/task-5-3/README.md) |
| Created | [artifacts/task-5-3/draw-timings.json](../artifacts/task-5-3/draw-timings.json) |
| Modified | [docs/API_SPEC.md](../docs/API_SPEC.md) |
| Modified | [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) |
| Modified | [docs/BUSINESS_RULES.md](../docs/BUSINESS_RULES.md) |
| Modified | [docs/DATABASE.md](../docs/DATABASE.md) |
| Modified | [docs/DESIGN_SYSTEM.md](../docs/DESIGN_SYSTEM.md) |
| Modified | [docs/DRAW_TRANSACTION_DESIGN.md](../docs/DRAW_TRANSACTION_DESIGN.md) |
| Modified | [docs/MATCHING_ENGINE.md](../docs/MATCHING_ENGINE.md) |
| Modified | [docs/PRD.md](../docs/PRD.md) |
| Modified | [docs/ROADMAP.md](../docs/ROADMAP.md) |
| Modified | [docs/SECURITY.md](../docs/SECURITY.md) |
| Created | [docs/TASK_5_3_REPORT.md](../docs/TASK_5_3_REPORT.md) |
| Modified | [docs/TEST_PLAN.md](../docs/TEST_PLAN.md) |
| Modified | [next.config.ts](../next.config.ts) |
| Modified | [package.json](../package.json) |
| Modified | [scripts/check-matching-boundary.mjs](../scripts/check-matching-boundary.mjs) |
| Created | [scripts/configure-draw-authority.mjs](../scripts/configure-draw-authority.mjs) |
| Created | [scripts/draw-candidate-worker.mjs](../scripts/draw-candidate-worker.mjs) |
| Modified | [scripts/supabase-local.mjs](../scripts/supabase-local.mjs) |
| Modified | [scripts/test-identity-replay.mjs](../scripts/test-identity-replay.mjs) |
| Created | [src/app/api/v1/events/[id]/draw/assignment/route.ts](../src/app/api/v1/events/[id]/draw/assignment/route.ts) |
| Created | [src/app/api/v1/events/[id]/draw/reveal/route.ts](../src/app/api/v1/events/[id]/draw/reveal/route.ts) |
| Created | [src/app/api/v1/events/[id]/draw/route.ts](../src/app/api/v1/events/[id]/draw/route.ts) |
| Modified | [src/app/events/[eventId]/draw/page.tsx](../src/app/events/[eventId]/draw/page.tsx) |
| Modified | [src/app/events/[eventId]/participant/gifting/page.tsx](../src/app/events/[eventId]/participant/gifting/page.tsx) |
| Modified | [src/app/events/[eventId]/participant/page.tsx](../src/app/events/[eventId]/participant/page.tsx) |
| Modified | [src/app/globals.css](../src/app/globals.css) |
| Created | [src/features/draw/api.ts](../src/features/draw/api.ts) |
| Created | [src/features/draw/assignment-api.ts](../src/features/draw/assignment-api.ts) |
| Created | [src/features/draw/assignment-model.ts](../src/features/draw/assignment-model.ts) |
| Created | [src/features/draw/initiation.tsx](../src/features/draw/initiation.tsx) |
| Created | [src/features/draw/model.ts](../src/features/draw/model.ts) |
| Created | [src/features/draw/provenance.ts](../src/features/draw/provenance.ts) |
| Created | [src/features/draw/reveal-workspace.tsx](../src/features/draw/reveal-workspace.tsx) |
| Created | [src/features/draw/server.ts](../src/features/draw/server.ts) |
| Modified | [src/features/events/management-model.ts](../src/features/events/management-model.ts) |
| Modified | [src/features/gifting/readiness-panel.tsx](../src/features/gifting/readiness-panel.tsx) |
| Created | [src/features/matching/candidate-execution.ts](../src/features/matching/candidate-execution.ts) |
| Modified | [src/features/matching/workspace.tsx](../src/features/matching/workspace.tsx) |
| Modified | [src/lib/supabase/database.types.ts](../src/lib/supabase/database.types.ts) |
| Created | [supabase/migrations/20261205190000_initial_draw_authority.sql](../supabase/migrations/20261205190000_initial_draw_authority.sql) |
| Created | [supabase/migrations/20261205191500_draw_receipt_projection.sql](../supabase/migrations/20261205191500_draw_receipt_projection.sql) |
| Created | [supabase/migrations/20261205193000_personal_assignment_reveal.sql](../supabase/migrations/20261205193000_personal_assignment_reveal.sql) |
| Created | [supabase/migrations/20261205194500_draw_attestation_rotation_boundary.sql](../supabase/migrations/20261205194500_draw_attestation_rotation_boundary.sql) |
| Created | [supabase/migrations/20261205201000_initial_draw_snapshot_consistency.sql](../supabase/migrations/20261205201000_initial_draw_snapshot_consistency.sql) |
| Created | [supabase/migrations/20261205202500_personal_reveal_lock_authorisation.sql](../supabase/migrations/20261205202500_personal_reveal_lock_authorisation.sql) |
| Created | [supabase/tests/database/draw_operations.test.sql](../supabase/tests/database/draw_operations.test.sql) |
| Modified | [tests/e2e/assignment-privacy.spec.js](../tests/e2e/assignment-privacy.spec.js) |
| Created | [tests/e2e/draw.spec.js](../tests/e2e/draw.spec.js) |
| Modified | [tests/e2e/event-management.spec.js](../tests/e2e/event-management.spec.js) |
| Modified | [tests/e2e/gifting.spec.js](../tests/e2e/gifting.spec.js) |
| Modified | [tests/e2e/matching.spec.js](../tests/e2e/matching.spec.js) |
| Modified | [tests/e2e/readiness.spec.js](../tests/e2e/readiness.spec.js) |
| Modified | [tests/e2e/registration.spec.js](../tests/e2e/registration.spec.js) |
| Modified | [tests/infrastructure/supabase.test.mjs](../tests/infrastructure/supabase.test.mjs) |
| Created | [tests/integration/draw-authority.test.mjs](../tests/integration/draw-authority.test.mjs) |
| Created | [tests/integration/draw-operations.test.mjs](../tests/integration/draw-operations.test.mjs) |
| Created | [tests/integration/draw-sizes.test.mjs](../tests/integration/draw-sizes.test.mjs) |
| Created | [tests/integration/personal-reveal.test.mjs](../tests/integration/personal-reveal.test.mjs) |
| Created | [tests/support/draw-fixture.mjs](../tests/support/draw-fixture.mjs) |
| Modified | [tests/support/exclusion-fixture.mjs](../tests/support/exclusion-fixture.mjs) |
| Created | [tests/unit/matching-draw.test.mjs](../tests/unit/matching-draw.test.mjs) |
