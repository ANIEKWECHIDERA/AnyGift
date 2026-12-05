# Task 5.1 - confidential assignment database architecture

5 December 2026, Africa/Lagos. Started from clean checkpoint `598696e`. This report distinguishes installed database guarantees, executed tests and future transaction proposals. No commit, push, hosted project, deployment, paid service, external delivery or primary database reset occurred.

## Implementation and migration inventory

Applied locally, using the project-scoped pinned Supabase CLI:

- `20261205152521_confidential_assignment_foundation.sql`: private enums/tables, constraints, explicit ownership/ACLs/RLS, private validators and triggers, permanent event history and existing lifecycle/readiness refinements.
- `20261205153854_assignment_validator_lint.sql`: remove a redundant integer loop declaration found by SQL lint, preserving the already applied migration and identical behavior/permissions.

Earlier 15 migrations are unchanged. The local inventory is 17. Public API exposure remains public-only and there remain 8 public application tables. Generated TypeScript types come from the actual public schema; they add the event metadata fields but intentionally omit private tables/enums. Types describe schema, not column grants. No project dependency/version or lockfile change; package.json adds `test:assignments` and includes it in `test:db`. No environment variables/credentials were added or changed.

## Actual schemas and relationships

| Relation | Columns |
| --- | --- |
| `private.draw_runs` | UUID id PK, event_id, positive integer version_number, draw_type enum, nullable previous_draw_id, participant_count 3-50, algorithm_version text 1-100, initiating profile UUID, status enum, optional protected reason, database-default created_at timestamptz |
| `private.draw_members` | draw_id/event_id/member_id UUIDs, positive bigint gifting_epoch, database-default created_at; PK(draw_id,member_id) |
| `private.assignments` | UUID id PK, event_id/draw_id/giver_member_id/recipient_member_id UUIDs, nullable revealed_at, database-default created_at |

Types: initial/repair; statuses: active/superseded/cancelled. Initial means version 1 without predecessor/reason. Repair requires version>1, immediate same-event superseded predecessor and protected meaningful reason<=1000 characters. No failed/pending attempt is a successful draw record. All created timestamps are finite, reveal time is finite and no earlier than creation. A fixture algorithm label does not select a production solver.

Composite FKs prove previous draw/event, roster draw/event and member/event, assignment draw/event and both endpoint memberships within that exact roster. Restrictive retention prevents accidental cascade loss of committed mappings or snapshots through event/member/profile/Auth deletion. Snapshots carry no gifting preferences, wishlist, contact, Auth email/phone or moderation details.

## Versioning, active reference and first history

Successful versions are contiguous per event and unique `(event_id,version_number)`. Partial unique `draw_runs_one_active_per_event` prevents simultaneous active versions. Superseded versions cannot reactivate. Deferred final checks require active_draw_id to match the one active latest version. With no active version, the event and latest run must be cancelled; prior versions remain superseded. A new repair is a new complete version; there is no operational repair/reset/redraw.

Three event columns: `active_draw_id`, `first_draw_id`, `first_draw_at`. Composite same-event FKs are deferred to permit atomic circular assembly. First ID/time are paired, immutable once set and match the initial run creation time. Draw reference changes require the next event version. Removing/changing active metadata cannot clear first history or restore pre-draw lifecycle/settings. Existing no-draw events remain valid. Old status-only lifecycle fixtures remain read-only compatibility markers, not evidence that a successful draw occurred; the new tests use actual complete durable history.

## Assignment validation and immutability

Immediate constraints prevent self assignment, duplicate giver, duplicate recipient and out-of-roster/cross-event/draw edges. A unique UUID expression index `(draw_id,least(giver,recipient),greatest(giver,recipient))` rejects reciprocal pairs while permitting a participant to give and receive along distinct cycle edges.

Private independent candidate validation checks an existing event, distinct same-event3-50 members, exact edge count and complete unique giver/recipient coverage without self, outside or reciprocal edges. It validates exact JSON object shape and canonical UUID strings. It does not compute feasibility, evaluate future custom exclusions, validate permissions or prove current account/gifting eligibility.

Deferred constraint triggers on all three private tables and events revalidate final counts, each stored complete candidate, initial/previous/active references, owner actor, contiguous versions, full occupied active roster/current epochs and no current pending applications. Valid intermediate insertion states are allowed; invalid final transaction states fail. Actual COMMIT rollback is tested, beyond merely observing a temporarily incomplete fixture. Future commits must explicitly invoke the validator and do final account/gifting/exclusion validation under locks.

BEFORE guards prevent changing/deleting mappings or roster snapshots and changing core run metadata. Only active->superseded/cancelled status transitions are prepared. Reveal metadata can transition NULL->timestamp once without mapping changes; there is no reveal function or retrieval API. Ordinary membership writes and pre-draw settings cannot proceed once permanent first history exists. Future audited retention and exceptional repair require separately reviewed authority paths; no complete audit infrastructure is claimed.

## Actual privilege matrix and confidentiality

| Role | Private schema / tables / new helpers | Event draw-reference columns |
| --- | --- | --- |
| PUBLIC, anon | No grants / no access | No read/write grants |
| authenticated (owner/participant/unrelated/inactive alike) | No schema USAGE, table/type/helper privileges; no client RLS policies | No SELECT/INSERT/UPDATE |
| service_role | No schema/table/type/helper privileges despite BYPASSRLS | No SELECT/INSERT/UPDATE; previous 35 event SELECT columns retained explicitly |
| authenticator, supabase_auth_admin | No new private grants | No new draw metadata grants |
| postgres | Trusted owner, BYPASSRLS, physical database maintenance | Trusted internal access |
| supabase_admin | Trusted superuser; outside client confidentiality boundary | Administrative access |

All private tables enable RLS. Private helper owners are postgres with empty search_path and explicitly revoked ordinary execution. Existing identity, membership, gifting and readiness policies/grants are preserved. Inspected default ACLs: public table/function defaults are owner-only; existing public sequence UPDATE defaults remain unchanged, and no sequence is used by the new UUID tables. There are no private-scoped default grants; new helper/enum implicit PUBLIC privileges are explicitly revoked. Effective private schema USAGE is zero for all five application/provider roles. No normal user client or browser receives privileged credentials. No draw values are added to event/My Events/People/participant/public-preview responses, cache payloads or application logs. Post-draw own gifting retrieval remains unavailable, with no recipient selector overload. Browser payload verification uses only fictional committed mappings and real OTP sessions.

Physical cleanup requires BOTH trusted session_user postgres/supabase_admin and explicit transaction-local `anygift.assignment_maintenance=on`. PostgREST session_user authenticator cannot qualify through a GUC or security-definer effective role. No application execution grant or purge endpoint exists. Fixture cleanup scopes every statement to owned random event IDs, removes confidential children before parents, keeps restrictive FKs/triggers/RLS in force and restores baseline data. This is not protection against trusted database administrators or an implemented production deletion/retention policy.

## Lifecycle and constraint concurrency findings

Valid committed fixtures establish that invitation issuance, general registration, intended individual claiming, ordinary withdrawal/removal, reopening, publication, pre-draw settings and rejoining cannot change the post-draw roster. Previously authorised account-bound rejoining is rejected; a resolved application cannot be revived. Pending applications cannot coexist with an active complete result, so no corrupt pending-after-draw state was persisted merely to test approval. Genuine approval-versus-final-draw concurrency remains a Task 5.3 requirement. Retried already-successful operations can still return safe existing outcomes without a new transition.

Independent connections are observed waiting on the event lock before release. Two complete initial fixture transactions compete: exactly one commits, the other fails uniqueness and leaves no partial history. Two competing duplicate giver, recipient, reciprocal or roster inserts against an already valid complete fixture both fail23505 and preserve the original three mappings. Since a full draw already occupies all giver/recipient slots, the reciprocal race may hit those unique constraints before the unordered-pair index; the pgTAP partial assembly probe specifically exercises the reciprocal-pair uniqueness. No constraints were weakened for insertion ordering. These are direct database storage tests, not organiser-triggered draw transaction races.

The same underlying account moderation finding remains: suspending an accepted account can change eligibility without changing event.version, and committed history must survive that moderation. See the future design for Auth/profile SHARE locks before the event lock, exact final roster/epoch/gifting checks, deterministic ordering, provider/admin coordination and bounded abort/retry. Actual GoTrue/moderation-versus-draw races are untested because no draw operation exists.

## Future transaction and recovery contract

[DRAW_TRANSACTION_DESIGN.md](DRAW_TRANSACTION_DESIGN.md) specifies coherent snapshots and server-only bounded generation outside the event lock; candidate provenance; final active organiser/lifecycle/history, full roster, epoch, account/Auth, gifting and exclusions revalidation; atomic private rows/references/next event version; explicit/deferred invariant checks and safe post-COMMIT receipts. FOR SHARE is proposed for Auth and authoritative profile rows because KEY SHARE does not block relevant non-key moderation updates. Provider/administration lock order must be demonstrated before shipping Task 5.3. A final plain read or event.version alone cannot close that race.

Future durable private draw request records bind actor/event/operation/key to a canonical hash and successful run/safe receipt. Conflicting reuse fails. A lost successful response returns its original safe outcome without generating another mapping. New keys cannot bypass permanent first history. Any committed reservation needs crash lease/fencing design; a single atomic reservation/commit can avoid that complexity while allowing duplicate compute. No ledger table exists yet. Candidate provenance must prevent ordinary clients choosing valid recipients themselves; this server/database boundary remains a Task 5.3 prerequisite.

Personal reveal remains an explicit future authorised wheel action scoped to the caller's one active mapping and approved recipient data. Organiser full reveal requires recent reauthentication, deliberate confirmation, scoped controlling authority and protected audit; it does not imply gifting-preference access. None is implemented.

## Executed verification

Final verification is complete. The completed full `npm run test:db` invocation passed **1,178 pgTAP** and **147 Node integration checks** (all 132 previous +15 assignment checks), then replayed all 17 migrations. Final focused reruns, after adding edge-case tests, passed **1,184 pgTAP** and **16 assignment checks**. Thus current unique database coverage is 1,184 pgTAP and 148 JWT/REST checks; focused reruns overlap the full invocation and must not be added to it. The four final pgTAP additions explicitly cover independent duplicate/reciprocal candidates and omission of an incomplete accepted member from an otherwise complete subset. The final complete browser run passed 105 tests with no skips; the earlier failed attempts and focused reruns are recorded below and are not added to that total. No previous tests were removed. Existing event column inventory now includes the3 protected columns; infrastructure migration inventory now includes 17. Old public-only absence assertions still mean no public draw storage.

| Command / check | Actual result |
| --- | --- |
| `npm run lint` | Passed, zero warnings after removing unused test bindings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed production build before browser server started |
| `npm run test:db` | Passed:1,178 pgTAP +147 integration; seventeen-migration replay |
| Final `npm run test:sql` | Passed:1,184 checks across 11 files |
| Final `npm run test:assignments` | Passed: 16, no skipped/failed |
| `npm run test:infra` | Passed: 65, no skipped/failed |
| `npm run test:auth:expiry` | Passed:1 genuine OTP expired after configured600 seconds; waited605 seconds without changing Auth configuration |
| `npm run test:auth:mail` | Passed:1 genuine Mailpit render, saved preview redacts OTP |
| Public/private SQL lint | Passed: no schema errors/warnings after follow-up migration |
| Final `npm test` | Passed: 105 in 8.0 minutes, no failures or skipped cases; all 104 previous tests retained plus 1 new privacy case. Focused privacy 1 and gifting 12 reruns also passed, overlapping this total |
| Repeated generated type stability | Passed: consecutive actual public-schema generations are byte-identical |
| Live health and network isolation | Passed: API 54321, PostgreSQL 54322, Studio 54323 and Mailpit 54324 reachable locally, IPv4/IPv6 loopback only; eight non-loopback addresses checked per port, no connections/listeners |
| Whitespace and final fixture cleanup | Passed: git diff --check plus all 26 changed/new files checked; zero trailing whitespace. Zero events/draw runs/roster snapshots/assignments, original 2 Auth accounts,3 remaining inbox messages, zero disposable replay databases;17 applied migrations |

Initial failures were corrected, not counted as passes: a direct Node fixture invocation omitted npm project context; a raw pgTAP command omitted the custom network; negative probes initially hit a duplicate PK before their intended FK, and one private constraint name needed schema qualification; projection tests initially used guessed list/preview names and incorrectly expected existing post-draw gifting retrieval to be available; a role-switch probe required privileges beyond the nonsuperuser postgres role. Final tests use actual installed RPCs, the documented npm/network context and supported states. The new browser test initially timed out hovering the offscreen keyboard-only skip link. It now targets visible navigation, explicitly inspects authenticated RSC prefetch responses and passes in isolation. That timeout also exposed a finally-block cleanup error when the runner had already closed a browser context; cleanup now tolerates context-close failures. Only the identified failed fixture (one event/draw and five fictional accounts, validated by its label, account pattern and exact creation window) and its exact-address messages were removed. A one-off npm exec cleanup launcher resolved an additional Node runtime in npm's cache; that launcher was stopped and cleanup rerun with installed Node24.13.0. No project dependency/lockfile/global runtime was changed. A subsequent full browser attempt passed 93 but encountered a timing failure in the existing gifting screenshot helper (light requested while dark remained), causing its11 later serial tests not to run. The helper now waits for navigation network activity to settle, requires the real appearance POST to succeed and checks the selected value as well as the unchanged theme assertion. No application appearance code or assertion was weakened. The first SQL lint pass returned warning diagnostics despite exit0; only the later warning-free pass is reported as clean. Existing Node module-type and CLI --local deprecation notices remain nonblocking; no unrelated package/configuration change was made to hide them.

Replay discrepancy: previous Task 4.3 documentation claimed all 15 migrations replayed, but its script listed only14 and omitted readiness. The new dynamic ordered discovery and object assertions fix this. Both historical reports carry correction notices. The first disposable preview passed 16 (before lint follow-up), and the full run passed all 17; the primary database was never reset.

## Commands and files

Inspection included Git status/checkpoint/diff, project docs, actual migrations/functions/privileges, CLI local migration list, installed versions and safe aggregate database/network health. New migrations were created using `npx --no-install supabase migration new ... --agent no`; only pending local migrations applied with `npx --no-install supabase db push --local --yes --agent no`. Ran db:types, disposable replay, SQL lint, all commands in the verification table, and existing Auth/event/wizard/management/invitations/registration/membership/capacity/gifting/readiness suites through test:db. A focused test:sql, assignment and Mailpit rerun followed final edge-case test additions. Captured local verification logs are ignored under node_modules/.cache/anygift-verification; no raw CLI credentials are printed. Normal git diff/check and scoped read-only SQL validate final inventory/cleanup. An ignored one-off recovery script cleaned the timed-out fictional fixture using installed Node and the existing project-scoped CLI context; it is not an application cleanup endpoint.

New files: the two named migrations; `supabase/tests/database/assignments.test.sql`; `tests/support/assignment-fixture.mjs`; `tests/integration/assignments.test.mjs`; `tests/e2e/assignment-privacy.spec.js`; this report; `docs/DRAW_TRANSACTION_DESIGN.md`.

Modified: `package.json`, `scripts/test-identity-replay.mjs`, generated `src/lib/supabase/database.types.ts`, existing event column inventory test, infrastructure migration inventory test, readiness browser screenshot destination, gifting screenshot save acknowledgement, README, CHANGELOG and docs ARCHITECTURE, DATABASE, BUSINESS_RULES, API_SPEC, SECURITY, TEST_PLAN, ROADMAP. Historical TASK_4_3_REPORT and SPRINT_4_SUMMARY receive replay corrections. No application UI/source behavior changed except actual generated schema types; database lifecycle refinements are described above. No prior migrations, dependencies or lockfile changed.

## Local/manual review and remaining prerequisites

1. Follow README loopback Docker setup; `npm run supabase:start`, `npm run supabase:env`, `npm run supabase:health`. Keep .env.local ignored and never publish CLI key output. Apply only pending local migrations; never reset the primary database.
2. Run `npm run dev`, sign in using a fictional address and the actual local Mailpit OTP, create/publish a normal event and review My Events, invitations/People, participant Profile/Home and organiser readiness. Registration/gifting stay operational; Draw remains preliminary with no functioning initiation/reveal button. Check light/dark/system, keyboard navigation and mobile layouts as existing tests do.
3. Run `npm run test:assignments` and `npm run test:sql` for isolated fixed-cycle database fixtures; their cleanup removes only owned fixtures. Do not manually create a private draw for a real user. Confirm raw REST private schema/new metadata access is denied with a normal user JWT, without printing the token.
4. Review `npm run test:db:replay`, actual schema/types, the privacy matrix and future design. Review final `git diff --check`; do not commit/push without approval.

No live user draw is created. No matching solver, exclusions, feasibility computation, operational draw/commit, spinning wheel, recipient gifting access, personal/organiser reveal, repair/removal/reset, audit platform, notifications or deployment is introduced. Historical storage is deliberately not an eligibility freeze: future commit needs the account/Auth/provider coordination, provenance, durable idempotency, lock/performance and genuine operation-race prerequisites described in DRAW_TRANSACTION_DESIGN.md. Task 5.2 must implement/test cryptographic bounded solving and approved exclusions; Task 5.3 must satisfy that design before enabling actual generation. No separate-device network probe, physical handheld-device session or manual screen-reader run was performed; automated Chromium responsive/accessibility coverage and actual host IPv4/IPv6 listeners/probes are the verified boundaries. No automatic progression beyond Task 5.1.
