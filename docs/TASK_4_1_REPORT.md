# Task 4.1 - Gifting profile and wishlist database foundation

5 December 2026, Africa/Lagos. Local implementation only. Task 4.2 has not started.

## Implementation and reconciliation

Started from clean checkpoint `bd6046d`, after the eleven Sprint 3 migrations. Actual inspection confirmed the logical gift_profiles/wishlist_items tables had not been implemented. The existing membership state, event lock/version conventions, account-status checks, same-account rejoining and protected history were retained. The logical names gift_preference_mode, item_name, hobbies, gifts_to_avoid and personal_note are used, rather than inventing a second contract. Event display name remains on event_members; global account identity is separate. No duplicate full-name requirement or mandatory optional preference was added.

Implemented private storage, draft/completion validation, atomic identity-preserving wishlist saves, participation-period confirmation, safe retry/version checks, own profile API and minimal owner completion API. Normal app operations use public-key SSR clients. The participant Gifting interface remains Not available yet. No mock wishes, functioning completion UI, photo/media workflow, readiness dashboard, assignment access, draw or notification delivery was added.

## Applied local migrations

| Migration | Purpose |
|---|---|
| 20261205104205_gifting_profile_foundation.sql | Two tables, mode enum, membership epoch, constraints/indexes, RLS/ACL, owner/readiness helpers and three public RPCs |
| 20261205105308_gifting_input_hardening.sql | Reject malformed percent escapes/raw URL controls, strengthen numeric-host checking and serialize trusted direct maintenance through parent-event locks |
| 20261205110456_gifting_save_type_clarity.sql | Explicit typed local initialisers and removal of an unused INSERT result so strict SQL lint passes; unchanged operation contract |

All were generated through project-scoped `npx --no-install supabase migration new`. Target/migration status and live loopback isolation were inspected before application. Each was applied only to the verified local stack with db push --local. Earlier applied migrations were not edited, and no primary reset occurred. After the first migration was applied, further corrections were separate migrations. All fourteen ordered migrations replay successfully in a disposable database; actual generated types are stable.

## Actual schema and constraints

### public.gift_profiles (18 columns)

| Column | Type / rule |
|---|---|
| id | UUID PK, database gen_random_uuid() |
| event_id | UUID NOT NULL, FK events(id) ON DELETE CASCADE |
| member_id | UUID NOT NULL UNIQUE; composite (event_id,member_id) FK event_members(event_id,id) ON DELETE CASCADE |
| gift_preference_mode | Nullable enum wishlist/surprise; null is an incomplete draft, never implicit Surprise me |
| favourite_colours | text[] NOT NULL DEFAULT {}; one dimension, at most10 non-null meaningful entries, each at most40 characters |
| hobbies | Optional text, maximum500 characters |
| favourite_brands | Optional text, maximum300 |
| clothing_size | Optional text, maximum80; no assumptions about international sizing |
| shoe_size | Optional text, maximum80; no numeric-only requirement |
| gifts_to_avoid | Optional text, maximum500 |
| gift_restrictions | Optional text, maximum500; allergies/restrictions are not required |
| personal_note | Optional text, maximum1000 |
| completed_at | Nullable database-managed timestamptz, finite and not before created_at |
| confirmed_epoch | Nullable positive bigint paired with completed_at; historical confirmation period |
| version | Positive integer, initial1 |
| save_receipt | Private nullable JSONB object with last request UUID/hash; omitted from all ordinary responses |
| created_at / updated_at | NOT NULL database-managed timestamptz, finite and ordered; creation identity immutable |

Unique(event_id,id) also indexes event-scoped FK/cascade lookups. The member unique key enforces at most one profile per authoritative membership, including after rejoining. Named constraints include gift_profiles_member_same_event, gift_profiles_colours, gift_profiles_preferences, gift_profiles_confirmation, gift_profiles_times and gift_profiles_receipt, plus PK/unique constraints. No client-selected owner/user ID exists.

### public.wishlist_items (eight columns)

| Column | Type / rule |
|---|---|
| id | UUID PK, database-generated; immutable existing identity |
| gift_profile_id | UUID NOT NULL FK gift_profiles(id) ON DELETE CASCADE; immutable association |
| item_name | Required meaningful plain text, maximum120 Unicode characters |
| description | Optional plain text, maximum500 |
| product_url | Optional constrained canonical HTTP(S) URL, maximum2048 stored ASCII characters |
| display_order | Integer1-4 |
| created_at / updated_at | Database-managed finite/ordered timestamptz; original creation time retained on edit/reorder |

`wishlist_items_positions` is UNIQUE(gift_profile_id,display_order), DEFERRABLE INITIALLY DEFERRED. Together with four valid slots, it prevents a fifth active row even under concurrent writes and permits transactional swaps. It also indexes ordered own-profile retrieval and FK lookups. Named item constraints validate name, description, URL and timestamps. All rows are active suggestions; removed suggestions are deleted, with no hidden active archive.

The live constraint inventory additionally confirms gift_profiles_pkey, gift_profiles_event_id_fkey, gift_profiles_member_id_key, gift_profiles_event_id_unique, gift_profiles_version_check and the deferred gift_profiles_consistency trigger; wishlist_items_pkey, wishlist_items_gift_profile_id_fkey, wishlist_items_display_order_check, wishlist_items_positions, wishlist_items_name/description/url/times and the deferred wishlist_items_consistency trigger. The new membership bound is event_members_gifting_epoch_check. All names and types were read from pg_constraint, not inferred from the logical specification.

Both tables have RLS. Deferred profile/item consistency triggers reject items in null/surprise mode and any stored completed configuration that lacks valid structure. A timestamp cannot make an empty wishlist complete. Immutable identity triggers protect profile event/member/ID/creation and item profile/ID/creation. Parent-event lock triggers coordinate trusted maintenance; trusted callers must still follow event-first ordering to avoid avoidable child-first deadlocks. No speculative performance index, merchant/catalogue/payment/media/assignment table or storage bucket was added.

Optional text is trimmed and blank becomes null; colours and names cannot be blank. Limits count Unicode characters. Multiline descriptions/preferences allow newline/tab/CR, other controls are rejected; names/colours/sizes reject controls. Optional fields remain optional. The pure TypeScript checker is shared by the API and future forms; independent database constraints/RPC validation remain authoritative against direct REST callers.

## Ownership, lifecycle and privacy

Ownership derives from the authenticated account's authoritative membership in the requested event. Eligibility requires current active profile status, is_participant=true, membership_status=accepted and approval_status approved/not_required, with event status registration_open or registration_closed. Participating organisers follow identical own-profile rules. A registration deadline does not block an already accepted participant's gifting save.

Anonymous/unrelated, pending/rejected/withdrawn/removed, organising-only, suspended/deletion_pending and unavailable lifecycle callers cannot create/edit/read active gifting preferences. A controlling organiser cannot read or mark another participant's profile complete. No recipient/giver operation exists. Existing People, My Events, membership/registration and public invitation projections do not gain preference fields.

Withdrawal/removal/non-participation does not delete the profile or items. Sensitive inactive data is unavailable through these active-owner operations until eligibility resumes. Existing restrictive identity FKs continue to block erasing shared history through Auth deletion. Explicit suggestion removal is destructive and has no full edit audit/undo log. Data minimisation, retention/erasure, export and a future complete audit system remain later work; physical DB administrators retain trusted maintenance access.

## Modes, completion and participation periods

| State/change | Authoritative outcome |
|---|---|
| No profile | not_started, profile:null, wishlist_items:[]; GET creates nothing |
| Null mode, zero items | Incomplete saved draft |
| Wishlist, zero items | Incomplete draft; explicit completion rejected |
| Wishlist,1-4 valid items | May complete only through explicit complete:true |
| Explicit Surprise me, zero items | May complete only through explicit complete:true; no optional preferences required |
| Null/Surprise me with items | Rejected; contradictory active wishlist cannot commit |
| Wishlist -> Surprise me with saved items | Explicit discard_wishlist:true required; incoming items must be empty; all changes atomic |
| Completed valid same-mode ordinary edit | Retains first valid completed_at for that participation period/mode |
| Later invalid/incomplete draft or mode change without completion | Clears completed_at/confirmed_epoch in the same transaction |
| Withdraw/remove/stop organiser participation | Retain preferences but exclude active access/readiness |
| Rejoining authorisation only | No membership/profile/capacity activation; no confirmation restored |
| Successful rejoin / organiser resumes gifting | Same profile and item IDs retained; fresh explicit completion required |
| Account becomes inactive | Read/write denied and readiness excluded; no deletion |
| Account reactivated without a membership-period change | Existing same-period confirmation may remain valid; reactivation alone is not rejoining |
| Cancelled/archived/post-draw | Ordinary gifting reads/edits unavailable; records retained |

New protected `event_members.gifting_epoch bigint DEFAULT1` advances when accepted gift-participation eligibility changes. Ordinary callers cannot assign it. Old completed_at/confirmed_epoch are retained as historical metadata when the member becomes ineligible; `private.gifting_ready(member_id)` also checks the current epoch, actual wishlist structure, active account, current membership and permitted lifecycle. An old timestamp alone therefore cannot make a rejoined member complete. An ordinary save in the new period without complete:true clears old confirmation and remains incomplete. Fresh explicit completion confirms the current epoch. After an incomplete save clears confirmation, a later explicit completion starts a new valid confirmation interval and uses its new database time. Current round history and original member identity are not duplicated or rewritten.

`private.gifting_structure_valid(profile)` supplies structural validation; `private.gifting_ready(member_id)` is reusable gifting-only readiness. It does not establish a valid draw roster, minimum3, maximum50, exclusion feasibility, assignment generation or full draw readiness. Future draw initiation must lock/revalidate current account statuses and memberships/profiles, not trust cached indicators or event.version alone for trusted out-of-band moderation. No future draw concurrency is claimed tested. Post-draw edits and notification of an assigned giver remain approved future requirements, blocked until assignment-aware access and delivery exist.

## Transactional save, identities, retries and versions

`save_my_gift_profile(event_id, expected_profile_version, expected_event_version, request_uuid, config, complete=false, discard=false)` performs one transaction:

1. Verify Auth identity/current active account; acquire the established active-profile/event/member locks and recheck accepted participation/lifecycle.
2. Validate exact allowed configuration,64KiB bound, Unicode fields, mode, colours,0-4 items, unique positions/IDs and canonical URL structure. No submitted ownership, timestamps, completion metadata or direct version assignment is accepted.
3. Lock the current profile, recover a matching last-save UUID/fingerprint, or enforce current profile/event versions. Profile version0 means not started. Conflicting reuse/stale requests fail.
4. Verify every supplied existing item UUID belongs to that exact own profile. A missing ID means a new suggestion. Existing omitted IDs mean removal under full-snapshot semantics. Require separate discard confirmation for a destructive Surprise me transition.
5. Compute confirmation from explicit intent/current period/structure. Lazily create at most one profile. Preserve unchanged item IDs/times, update changed rows, delete removed rows and insert new server-generated IDs; swaps use deferred positions.
6. For a meaningful save increment profile/event once, store the safe last receipt and return the committed own projection. Initial profile starts at version1 and advances event once. No-op saves with returned stable item IDs leave versions/timestamps untouched.

Malformed configuration or a failed item mutation leaves the prior state unchanged, including initial not_started. Immediate lost-response retry with the same UUID/body recovers generated profile/item identities without duplicate rows. After a later meaningful save replaces the last receipt, stale versions conflict; there is no operation ledger or automatic merge. Reusing an earlier receipt after a participation change acknowledges current state without re-confirming that period. New confirmation needs a new request UUID. Clients must carry existing returned item IDs for unchanged suggestions; omitting IDs with a new request intentionally creates replacements.

Profile-only saves do not change member version/epoch. Membership transitions use existing member/event version behaviour and advance the epoch when eligibility changes, without rewriting the retained profile version. Authorisation alone does not advance the epoch. Ordinary account preferences/moderation are not newly converted into event-versioned operations. Trusted direct maintenance must preserve event lock/version conventions; it is not a public workflow.

## Product URL security

Application code uses WHATWG URL after explicit scheme/control/backslash/credential/percent checks, canonicalising case, default ports, international hostnames (Punycode) and escaped paths. Only absolute HTTP/HTTPS is supported. Embedded/empty userinfo, malformed authorities/ports/percent escapes, ASCII controls, encoded ASCII controls and backslashes, unsafe schemes and excessive stored length are rejected. The SQL boundary independently validates canonical printable ASCII HTTP(S), authority/IPv6/numeric host/port structure, no credentials and no malformed/control escapes. Direct RPC clients must submit canonical ASCII URLs; unlike the application layer, SQL does not provide the complete WHATWG international URL normaliser or guarantee domain existence.

No supplied URL is fetched, scraped, resolved for metadata, redirected through a server or used for an image. Internal/reserved hosts are not treated as a server fetch allowlist: there is no fetch. Future rendering must escape item text, use ordinary validated external anchors, and add rel=noopener noreferrer and referrerPolicy=no-referrer for new tabs. Never render trusted HTML, use unsafe schemes or add an arbitrary URL-fetch proxy. No SSRF path or product purchasing integration was introduced.

## RLS and privilege matrix

| Caller | Raw gifting tables | Own filtered read/save | Completion indicators | Other preferences |
|---|---|---|---|---|
| PUBLIC/anon | No SELECT or mutation grants | Denied EXECUTE | Denied | Denied |
| Active eligible participant | No raw grants; eligible-owner SELECT policy is defence in depth | Allowed only own member/event in open/closed registration | Denied unless controlling owner | Denied |
| Participating controlling organiser | Same | Own only | Allowed minimal own-event states/counts | Denied |
| Organising-only controlling organiser | Same | Denied | Allowed minimal own-event states/counts | Denied |
| Pending/rejected/withdrawn/removed/inactive/unrelated | Same | Denied | Only a current active controlling owner qualifies | Denied |
| service_role / supabase_auth_admin API roles | Explicitly no table grants | Denied EXECUTE | Denied | Denied |
| Trusted database owner | Maintenance authority | Not normal application authority | Maintenance authority | Trusted administrative access |

Policies are `gift_profiles_select_eligible_owner` and `wishlist_items_select_eligible_owner`; no broad event-based SELECT or client mutation policy exists. New SECURITY DEFINER entry points are postgres-owned, empty search_path, qualified objects and authenticated-only EXECUTE with independent Auth/account/member checks. Private helpers have no client execution except policy predicates; no private schema USAGE was added. New raw epoch assignment is also denied. Existing unrelated identity/event grants and policies were not weakened.

## Actual API and completion contract

| Method / route | Actual result |
|---|---|
| GET /api/v1/events/:id/my-profile | Current eligible own membership only; not_started or safe own profile and ordered items |
| PUT /api/v1/events/:id/my-profile | Full snapshot transactional save with exact versions/UUID/complete/discard flags |
| GET /api/v1/events/:id/gifting-completion | Active controlling owner; minimal eligible member_id/state rows and aggregate counts |

PUT accepts exactly expected_version (profile,0 initially), expected_event_version, request_id, config, complete:boolean, discard_wishlist:boolean. Config allows only gift_preference_mode, favourite_colours, hobbies, favourite_brands, clothing_size, shoe_size, gifts_to_avoid, gift_restrictions, personal_note, wishlist_items. Each item allows id?, item_name, description?, product_url?, display_order. Omitted optional fields become null/empty under full replacement semantics. All supplied IDs must already belong to the own profile; new IDs are generated by PostgreSQL.

Own response: `{event_id,event_version,member_id,participation_epoch,state,requires_confirmation,profile,wishlist_items}`; profile has own allowed preferences/version/times, and each item has its own ID/data/order/times. No Auth ID, save receipt or another account's data is returned. Use state, not completed_at alone.

Owner response: `{event_id,event_version,participants:[{member_id,state}],counts:{not_started,incomplete,complete}}`. Rows are current accepted active gift participants only. No mode, item/profile IDs, wishes, links, colours, brands, sizes, restrictions, notes or contact information is included. No dashboard interface was built.

All private responses use no-store/private, safe JSON envelopes and SSR refresh cookie handling. PUT requires same-origin/CSRF checks, bounded JSON and strict keys. Errors use401 missing Auth;403 inactive/origin; indistinguishable404 missing/not-owned/not-permitted reads;400 invalid input;409 stale version, unavailable save/indicator lifecycle or required discard;503 uncertain infrastructure. No raw SQL/input/private preference is echoed. Global /api/account/profile remains separate. No recipient endpoint exists.

## Verification, security findings and corrections

| Check | Actual final result |
|---|---|
| ESLint | Passed, no errors/warnings |
| Typecheck | Passed, generated Next routes and strict TypeScript |
| Production build | Passed, Next.js16.5.0, both new routes compiled |
| npm test | 88 passed in 6.3 minutes: all 85 retained cases + 3 new real-OTP gifting/API cases |
| Focused gifting API browser run | 3 passed; overlaps the full 88 |
| pgTAP | 839 passed in nine files: all 671 retained checks + 168 new gifting checks |
| Retained Auth/event/wizard/management/invitation/registration/membership/capacity Node cases | 5+8+10+12+14+18+20+9 =96 passed |
| New gifting Node/JWT/concurrency cases | 19 passed (18 subtests +parent); final focused run also 19 passed, overlapping coverage |
| Total test:db Node cases | 115 passed; all 96 retained + 19 gifting |
| Infrastructure/pure contract | 54 passed: all 49 retained + 5 gifting validation cases |
| Disposable migration replay | Passed with all 14 ordered migrations; disposable database removed, primary not reset |
| Genuine OTP expiry | 1 passed: configured 600-second expiry, 605-second wait, approximately608 seconds total; no provider changes |
| Genuine Mailpit rendering | 1 passed; live code redacted in saved preview |
| SQL lint(public/private fail-on warning) | Passed, no schema errors/warnings after the typed follow-up migration |
| Live type generation | Regenerated actual local schema, SHA-256 stable on repeat |
| Supabase health | Passed: eight RLS tables, seven healthy containers, PostgreSQL/API/Auth/Studio/local inbox available |
| Network isolation | IPv4/IPv6 loopback positive; eight non-loopback addresses per port negative; no non-loopback TCP/UDP listeners, no guard/firewall/config change |
| Environment | Existing local public configuration matches CLI, .env.local ignored; no new variable/key exposed |
| Whitespace/preservation | Git whitespace checks passed; original eleven migration files, package-lock, network/config and historical artifacts unchanged |

Final automated runs had no failure or skip. Earlier focused failures/corrections are described below, not counted as passes. Only existing Node module-format, NO_COLOR and Git line-ending notices remain. No extra standalone rerun of the old 16 Auth/registration browser subset was needed; those cases ran in the full 88. Real-device, screen-reader, independent-device and production checks remain unperformed/manual. No dedicated new UI visual export was performed because no gifting UI was built.

After scoped cleanup: zero otp-UUID fixture accounts, events, memberships, gift_profiles and wishlist_items remain. Two pre-existing Auth accounts and three pre-existing Mailpit messages remain. No shared data was truncated or primary database reset. Supabase remains running on loopback; test web servers stopped and the pre-existing development process was left alone. All previous functionality is confirmed within the retained automated coverage, not claimed universally verified on every device.

The first migration draft had a CASE-expression parse error; its CLI transaction failed without applying partial schema. The unapplied file was corrected before successful application. Later URL tests demonstrated that WHATWG parsing alone accepts malformed percent escapes; both boundaries were hardened in a separate migration. Strict SQL lint then identified untyped literal initialisers/unused INSERT result; the third migration resolved those warnings without weakening fail-on-warning. New pgTAP setup also needed an explicit array_fill text cast and the old six-table inventory to be updated to eight. The original671 test assertions retain coverage; no policy was disabled to pass tests.

The focused security review checked actual RLS/grants, function ownership/search paths/EXECUTE, actor-derived member authority, same-event FKs, raw REST denial, administrative privacy, strict API/origin/redirect/caching/error handling, epochs and old invitation/registration projections. No unresolved material new preference-authorisation defect was identified. A rollback-only uncommitted SELECT grant tests RLS independently of the stronger raw ACL; it is never committed or visible to other sessions. Actual JWT tests, not only privileged SQL, exercise access control. Existing continuation/original-secret/phone guards remain unchanged.

## Separate-connection concurrency findings

| Scenario | Passing persisted outcome |
|---|---|
| Initial creates, different requests | One profile/version winner; other stale; no duplicate/orphan |
| Initial creates, identical UUID/body | Both recover the same profile/item IDs and one event change |
| Existing profile updates / same save retry | One conflicting update wins, or identical receipt recovers one result |
| Competing additions from three to four | One fourth item wins; stale competitor cannot create a fifth; final maximum4 |
| Existing draft update vs withdrawal | Profile update first makes withdrawal stale, or withdrawal first denies update; retained profile is never active-complete while ineligible |
| Existing draft update vs organiser removal | Same event serialization; source/profile versions and retained data remain coherent |
| Existing draft update vs cancellation | Update first makes cancellation stale, or cancellation first blocks update; no edit after committed cancellation |
| Own organiser profile update vs participation off | Save first makes setting stale, or participation change first denies save; resumption requires a fresh epoch confirmation |

The harness holds the exact event row and observes distinct blocked backend PIDs before releasing independent genuine-JWT HTTP calls. Final profile counts, item counts/associations, current readiness/version state and original membership invariants are inspected. No deadlock or unexplained transaction/transport failure remains in these normal RPC runs. Existing capacity runs at3/10/25/50 in both organiser modes, including60 eligible attempts for each50-place case, remain part of test:db. Future draw concurrency is explicitly untested because no draw operation exists.

## Files and dependencies

Modified tracked files:

- `CHANGELOG.md`
- `README.md`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/BUSINESS_RULES.md`
- `docs/DATABASE.md`
- `docs/ROADMAP.md`
- `docs/SECURITY.md`
- `docs/TEST_PLAN.md`
- `package.json`
- `scripts/supabase-local.mjs`
- `scripts/test-identity-replay.mjs`
- `src/lib/supabase/database.types.ts`
- `supabase/tests/database/events.test.sql`
- `supabase/tests/database/membership.test.sql`
- `tests/e2e/membership.spec.js`
- `tests/infrastructure/supabase.test.mjs`
- `tests/integration/capacity.test.mjs`

Created files:

- `docs/TASK_4_1_REPORT.md`
- `src/app/api/v1/events/[id]/gifting-completion/route.ts`
- `src/app/api/v1/events/[id]/my-profile/route.ts`
- `src/features/gifting/api.ts`
- `src/features/gifting/model.ts`
- `src/features/gifting/server.ts`
- `supabase/migrations/20261205104205_gifting_profile_foundation.sql`
- `supabase/migrations/20261205105308_gifting_input_hardening.sql`
- `supabase/migrations/20261205110456_gifting_save_type_clarity.sql`
- `supabase/tests/database/gifting.test.sql`
- `tests/e2e/gifting.spec.js`
- `tests/infrastructure/gifting.test.mjs`
- `tests/integration/gifting.test.mjs`

No dependency version, package-lock.json or environment variable changed. package.json adds test:gifting and includes it in test:db. Health/replay/migration/table-column inventories now include the approved schema; network guard/config is unchanged. Historical screenshots and measurements were preserved; Sprint 3 browser/capacity regression outputs now go to ignored test-results paths. No new screenshots were needed for this database/API-only task.

## Commands executed

```powershell
git status --short
git log -4 --oneline
npm run supabase:health
npx --no-install supabase migration list --local --agent no
npx --no-install supabase migration new gifting_profile_foundation --agent no
npx --no-install supabase migration new gifting_input_hardening --agent no
npx --no-install supabase migration new gifting_save_type_clarity --agent no
npx --no-install supabase db push --local --yes --agent no
npm run db:types
npm run test:sql
npx --no-install supabase test db --network-id anygift-local --agent no
npm run test:gifting
node --test tests/infrastructure/gifting.test.mjs
npm run test:db
npm run test:infra
npx --no-install playwright test tests/e2e/gifting.spec.js --workers=1
npm test
npm run test:auth:expiry
npm run test:auth:mail
npm run lint
npm run typecheck
npm run build
npx --no-install supabase db lint --schema public --schema private --fail-on warning --agent no
git diff --check
git check-ignore .env.local
```

Also used scoped read-only Docker/psql catalog/constraint/invariant checks, generated-type SHA-256 comparison and owned fictional fixture cleanup. Replay removed only its unique disposable database; no primary reset. Logs used ignored node_modules/.cache/anygift-verification paths so Playwright could not erase them. Tests kept privileged keys/passwords/JWTs/OTPs in memory and never introduced them to app code, reports or browser storage.

## Manual local database/API verification

Start the existing native Docker Desktop Localhost-only configuration, then npm run supabase:start if stopped, local db push above, supabase:env, db:types and supabase:health. Existing .env.local remains ignored and actual; no new key is required. Local app uses127.0.0.1:3000, API54321, PostgreSQL54322, Studio54323 and Mailpit54324. Stop with npm run supabase:stop. Do not expose or tunnel services.

Run test:gifting for real Auth/REST/save/concurrency fixtures and test:sql for rollback-only schema/RLS checks. In Studio or Docker psql, inspect pg_tables RLS, pg_policies, pg_constraint, pg_indexes and pg_proc owner/proconfig/ACL for the two tables/three public functions. Query counts/structure rather than copying private preferences or credentials into diagnostics. Do not mutate existing shared records through ad hoc SQL.

For a manual backend check, authenticate a fictional accepted participant through genuine Mailpit OTP in a local browser, then use same-origin DevTools fetch; the page itself remains upcoming:

```javascript
const path = `/api/v1/events/${fictionalEventId}/my-profile`;
const current = (await (await fetch(path, {cache: 'no-store'})).json()).data;
const request = {
  expected_version: current.profile?.version ?? 0,
  expected_event_version: current.event_version,
  request_id: crypto.randomUUID(),
  config: {gift_preference_mode: 'surprise'},
  complete: true,
  discard_wishlist: false
};
const response = await fetch(path, {
  method: 'PUT', headers: {'Content-Type': 'application/json'},
  body: JSON.stringify(request)
});
```

Inspect the safe own response; repeat the same request to recover one result. If saved suggestions exist, discard:false must fail; only set true after deliberately confirming their removal. Refresh versions before a new operation. Use the controlling organiser's separate real session to GET gifting-completion and verify only member IDs/states/counts. Withdraw/remove/rejoin or toggle organiser participation and verify preferences persist but confirmation must be renewed. A stale save must conflict, and cancelled/post-draw editing must fail. Never paste cookies, JWTs, OTPs or privileged keys into a command/report.

## Remaining limitations and stop point

No gifting/wishlist form, completion button, full readiness dashboard, assigned-giver access, photo upload, product fetching/recommendations/purchasing, exclusions, draw tables/algorithms/assignments/wheel, post-draw editing/notifications, anonymous chat, progress/receipt/reveal, phone auth, SMS/WhatsApp/external email delivery, full audit platform, payment, hosted infrastructure or deployment is implemented. No service was purchased or activated. No commit or push occurred.

Optional sensitive preferences are stored as private database text, not field-encrypted; database administrators remain trusted. Retention/erasure/export/audit and later giver permissions require explicit future work. Snapshot clients need JavaScript for these prepared APIs; there is no offline/automatic merge or durable all-operations receipt ledger. Product URL checks do not establish merchant safety, reachability or a complete RFC validator. Direct canonical SQL validation intentionally differs from international application normalisation.

No real-device, screen-reader, independent-device network probe, public abuse/load review or production security/SMTP verification was performed. Existing automated responsive/light/dark/system/reduced-motion checks were retained, and local host isolation was checked live. These results do not establish full WCAG/security or production readiness. Future draw initiation must integrate account/membership/profile locking and current readiness; no claim is made that a future draw engine is already verified.

Existing frontend, OTP/account sessions, event management, invitation/registration/removal/rejoining and local infrastructure remain operational within the retained regression coverage. Stop after Task 4.1; do not proceed to Task 4.2 without a new instruction.

## Primary implementation references

[PostgreSQL 17 constraints](https://www.postgresql.org/docs/17/ddl-constraints.html), [deferred constraint behaviour](https://www.postgresql.org/docs/17/sql-set-constraints.html), [function security](https://www.postgresql.org/docs/17/sql-createfunction.html) and [Node 24 WHATWG URL](https://nodejs.org/docs/latest-v24.x/api/url.html) were consulted through Context7. The installed Next.js route-handler guide was read before implementing the new handlers. Actual schema, grants and behaviour were verified locally rather than assumed from the logical design.
