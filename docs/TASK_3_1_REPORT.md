# Task 3.1 completion report

Verified locally on 4 December 2026. Event/membership database foundation only; Task 3.2 has not started.

## Implementation and migrations

Added exactly two application tables, events and event_members, seven enums, structural/lifecycle constraints, seven justified indexes, deferred owner/capacity consistency, least-privilege RLS/column grants and two authenticated database operations. No frontend event integration, wizard, publication, participant registration, invitation, draw or delivery workflow was added.

| Migration | Purpose |
| --- | --- |
| 20261204190001_event_membership_foundation.sql | Event/member tables, enums, constraints, parent locks, RLS/grants, atomic draft creation and owner-only admin roster |
| 20261204190002_event_creation_input_hardening.sql | Preserve fixed v1 hash fields across unrelated schema changes; sanitize all configuration data/parse exceptions; preserve restricted execution |

Both were created using the installed project-scoped Supabase CLI. The CLI generated 18:27/18:50 filenames earlier than the already-applied 19:00 migration; only these new, unapplied filenames were advanced to 19:00:01/02 to keep order. Original identity migrations were never changed. The initial syntax error was corrected before that migration applied successfully. Subsequent RPC hardening used the separate follow-up migration, leaving the applied foundation file unchanged. Applied only to the verified local stack without reset or hosted link.

## Actual table definitions

There are four public application tables in total. The following inventory was read from the running PostgreSQL catalog. Full executable definitions are in the migrations; the detailed constraint/index inventory and state rationale are also in [DATABASE.md](DATABASE.md).

### public.events

| Column | Actual type | Required | Actual default |
| --- | --- | --- | --- |
| `id` | `uuid` | Yes | `gen_random_uuid()` |
| `organiser_id` | `uuid` | Yes | - |
| `name` | `text` | No | - |
| `description` | `text` | No | - |
| `theme` | `event_theme` | Yes | `'classic'::event_theme` |
| `cover_image_path` | `text` | No | - |
| `status` | `event_status` | Yes | `'draft'::event_status` |
| `exchange_at` | `timestamp with time zone` | No | - |
| `registration_deadline` | `timestamp with time zone` | No | - |
| `timezone` | `text` | No | - |
| `location` | `text` | No | - |
| `exchange_type` | `exchange_type` | No | - |
| `budget_type` | `budget_type` | Yes | `'none'::budget_type` |
| `budget_min` | `numeric(14,2)` | No | - |
| `budget_max` | `numeric(14,2)` | No | - |
| `currency` | `text` | No | - |
| `registration_mode` | `registration_mode` | Yes | `'open'::registration_mode` |
| `participant_limit` | `integer` | Yes | `50` |
| `organiser_participates` | `boolean` | Yes | `false` |
| `anonymous_chat_enabled` | `boolean` | Yes | `true` |
| `identity_reveal_enabled` | `boolean` | Yes | `false` |
| `identity_revealed_at` | `timestamp with time zone` | No | - |
| `instructions` | `text` | No | - |
| `version` | `integer` | Yes | `1` |
| `created_at` | `timestamp with time zone` | Yes | `now()` |
| `updated_at` | `timestamp with time zone` | Yes | `now()` |
| `archived_at` | `timestamp with time zone` | No | - |
| `creation_key` | `uuid` | Yes | - |
| `creation_request_hash` | `bytea` | Yes | - |

### public.event_members

| Column | Actual type | Required | Actual default |
| --- | --- | --- | --- |
| `id` | `uuid` | Yes | `gen_random_uuid()` |
| `event_id` | `uuid` | Yes | - |
| `user_id` | `uuid` | Yes | - |
| `is_organiser` | `boolean` | Yes | `false` |
| `is_participant` | `boolean` | Yes | `true` |
| `display_name` | `text` | No | - |
| `membership_status` | `membership_status` | Yes | `'accepted'::membership_status` |
| `approval_status` | `approval_status` | Yes | `'not_required'::approval_status` |
| `accepted_at` | `timestamp with time zone` | Yes | `now()` |
| `approved_at` | `timestamp with time zone` | No | - |
| `joined_at` | `timestamp with time zone` | Yes | `now()` |
| `removed_at` | `timestamp with time zone` | No | - |
| `removal_reason` | `text` | No | - |
| `created_at` | `timestamp with time zone` | Yes | `now()` |
| `updated_at` | `timestamp with time zone` | Yes | `now()` |



## Enums, constraints and canonical validation

| Enum | Values |
| --- | --- |
| event_theme | christmas, classic |
| event_status | draft, registration_open, registration_closed, draw_completed, exchange_in_progress, completed, archived, cancelled |
| budget_type | fixed, range, maximum, none |
| registration_mode | open, approval_required |
| exchange_type | physical, virtual |
| membership_status | accepted, withdrawn, removed |
| approval_status | not_required, pending, approved, rejected |

Draft defaults are classic/draft, budget none, open registration, limit 50, organiser participation false, anonymous-chat preference true and final-reveal preference false. Name/dates/timezone/exchange type remain null when absent; no mandatory details are fabricated. No gifting readiness or eligibility flag is inferred.

Provided names have trimmed length >=3, stored length <=100 and no controls; description <=1000, instructions <=2000, location <=500, cover path <=1024/nonblank/no controls. Timezone must exist in pg_timezone_names. Timestamps are finite, deadline<=exchange, and RPC inputs require explicit ISO offsets. Capacity is 3-50 and version >=1. Archive status/timestamp agree. Actual reveal timestamps require enabled reveal and exchange/completed/archived/cancelled history, never draft/registration/draw-completed. Audit/lifecycle times are finite and logically ordered. No lifecycle transition operation is exposed.

Budgets: none = both amounts/currency null; fixed/maximum = budget_max only; range = both with nonnegative minimum and min<=max. Every supplied maximum is positive; NaN is rejected. Non-none drafts may be incomplete; complete non-draft/non-cancelled events require name, dates, timezone, exchange type and complete supported budget. Initial complete-event currency set NGN/USD/GBP/EUR matches numeric(14,2); this is an explicitly selected supported set, not an exhaustive ISO registry. Draft currency format is uppercase three letters and may still be unsupported. Future UI must use the supported set; currency/minor-unit review precedes expansion. RPC rejects >2 fractional places rather than silently rounding. Static checks avoid clock-dependent history validity; future publication must additionally validate current deadlines/product rules under lock.

Membership combinations: accepted is registration intent and may pair with any approval state; only not_required/approved reserve capacity. Withdrawn/removed may retain prior approval history but never reserve. Approved requires approved_at and other states require it null. Removed requires finite removed_at and nonblank trimmed removal_reason <=1000 characters; other states require these null. Accepted_at/joined_at always exist; unanswered/declined invitations are not membership states. Every row has at least one role. An organiser must be accepted/not_required and have participation matching the event. Display name is optional pending future onboarding.

There are 33 actual constraints and seven indexes. Exact names and column/type/default inventories are in [DATABASE.md](DATABASE.md), sourced from the live catalog. The important constraints include both PKs; three retention FKs; event/user and event/member uniqueness; partial organiser uniqueness; hash length/actor-key uniqueness; budget/amount/currency/date/lifecycle/name/capacity/state checks; and two deferred cross-table constraint triggers. Indexes are both UUID PKs, organiser/key unique, event/user unique, event/member unique, user/event lookup and partial event/organiser unique. Prefix indexes cover organiser/event FK scans without redundant single-column indexes.

## Ownership, retention and concurrency

Authoritative ownership is events.organiser_id. Exactly one matching controlling organiser membership must exist on the final transaction, with accepted/not_required state and participation parity. The partial unique index prevents two organisers; deferred checks on BOTH tables prevent an absent or contradictory organiser. The event row/member inserts commit atomically and a synthetic member-insert failure leaves no event.

| FK | Delete policy | Consequence |
| --- | --- | --- |
| events.organiser_id -> profiles.id | RESTRICT | Auth profile cascade cannot remove a shared owned event |
| event_members.user_id -> profiles.id | RESTRICT | Former/current membership references also prevent silent account erasure |
| event_members.event_id -> events.id | CASCADE | Explicit trusted event deletion removes only that event's roster |

The existing Auth->profile->contacts cascades are unchanged. Failed shared-account deletion rolls back, retaining all records. No public deletion/transfer exists; cancellation alone does not remove references. Future privacy-compliant anonymisation/reference resolution/transfer is a launch requirement. Synthetic cleanup explicitly deletes only events owned by generated fixture IDs using owner SQL, then deletes those Auth fixtures. No policy/retention rule is disabled for cleanup.

Capacity counts is_participant AND accepted AND approval in (not_required,approved), independent of gifting-profile completion. Pending/rejected/withdrawn/removed and non-participating organisers do not count; participating organisers do. A final transaction cannot overfill participant_limit. Membership mutations take FOR UPDATE on affected event rows in UUID order. Future capacity/eligibility/exclusion/readiness operations must lock event FIRST, compare expected version/state/current deadline, perform the mutation atomically and increment version once. Initial version is one; privileged test-maintenance SQL is not a production versioned workflow. No actual participant registration/concurrent-registration operation or test is claimed complete. Six concurrent creation retries ARE verified.

## Creation transaction and idempotency

`create_draft_event(p_creation_key uuid,p_config jsonb default '{}')` returns only event_id, organiser_membership_id, version, status. Execution is authenticated-only. It checks Auth role/uid, locks an active profile FOR SHARE, rejects unknown/protected fields/wrong JSON types, normalizes defaults/text/amounts/offset timestamps, computes a fixed v1 SHA-256 projection, takes a transaction-scoped actor/key advisory lock and creates event + organiser in one transaction. Owner identity/display name derive from Auth/profile; no caller-selected organiser/status/member roles. Safe configuration data errors use 22023, inactive/unauthorized access 42501 and conflicting original payload 23505. Malformed UUID/JSON transport parameters may be rejected by PostgREST before function entry; future HTTP adapters must normalize those transport errors too.

The 19 editable fields are name, description, theme, cover_image_path, exchange_at, registration_deadline, timezone, location, exchange_type, budget_type, budget_min, budget_max, currency, registration_mode, participant_limit, organiser_participates, anonymous_chat_enabled, identity_reveal_enabled, instructions. Optional nullable fields may be absent/null; defaulted fields reject explicit JSON null. Amounts use at most two decimals and input dates explicit offsets. SQL-null config means {}; JSON-null/non-object config fails.

Two extra private-read columns implement minimal retry state: creation_key UUID and creation_request_hash bytea with a 32-byte check. UNIQUE(organiser_id,creation_key) scopes the implicit creation operation to actor. Advisory serialization prevents concurrent duplicates; unique key is the final guard. Equivalent normalized/defaulted requests return the same event; conflicting initial payload fails rather than returning unrelated data. Retries do not overwrite later settings and return current version/status. Hash projection remains stable across unrelated future columns, proven in disposable replay. UTC/date/numeric/default normalization is deterministic. Created_at/key/hash cannot be changed. The record lives with the event; future purge/ownership-transfer operations must preserve the creator/key contract or migrate it to an appropriate ledger. No governance table was introduced.

## RLS and privilege matrix

| Actor | Event read | Membership read | Raw table writes | New RPCs |
| --- | --- | --- | --- | --- |
| Anonymous | None | None | None | None |
| Active controlling owner | Own events, safe projection | Own roster, safe projection | None | Create; owned full/admin roster |
| Active confirmed participant | Authorised non-draft events | Own safe row only | None | Create own event; no other-event admin roster |
| Pending/rejected/withdrawn/removed member | No event by that membership | Own safe history/status | None | Own creation if account active |
| Suspended/deletion_pending/missing profile | None | None | None | Denied |
| service_role | Trusted full read | Trusted full read | None | Neither new public RPC |
| postgres maintenance | Trusted | Trusted | Scoped maintenance; constraints apply | Owner |

Ordinary SELECT omits events.creation_key/hash and event_members.removal_reason; SELECT * fails even for an owner. Explicit safe projections are required. `event_members_for_organiser(p_event_id uuid)` verifies current active controlling ownership and returns only that event's membership rows including notes, no global profile/contact data. Unknown/unrelated targets deny identically. No public event list/invitation lookup exists. Generated types describe shapes, not grants.

Inspected actual defaults show postgres/public tables/functions owner-only; separate supabase_admin defaults are broader and were not assumed safe. Every new table/type/function has explicit revoke/grant. No API role gets raw INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN, including service_role on these tables. Private trigger EXECUTE is denied. Authenticated EXECUTE on private policy helpers permits stored-policy evaluation without private schema USAGE or private REST exposure. Static qualified SECURITY DEFINER queries derive current identity/active status and avoid RLS recursion. All new functions are postgres-owned with empty search_path; public RPC EXECUTE is authenticated-only. No user metadata is authoritative, no privileged app client or credential variable was added.

## Actual test and regression results

| Command/check | Actual result |
| --- | --- |
| npm run test:db | Passed end-to-end after fixture corrections |
| pgTAP | **332 passed**: original 151 identity + eight active-write + 173 new event checks |
| Existing Auth/REST | **Five Node tests passed** (four subtests + parent) |
| npm run test:events | **Eight Node tests passed** (seven subtests + parent) with real Auth JWTs/REST |
| npm run test:db:replay | Passed with all four migrations; temporary unrelated column proves v1 hash stability; disposable DB removed |
| npm test | **All 55 existing browser tests passed**, unchanged, 3.4 minutes |
| npm run test:infra | **All 29 passed**, count preserved |
| npm run test:auth:expiry | **One passed**, real code expired after waiting 605 seconds, settings unchanged |
| npm run test:auth:mail | **One passed**, genuine Mailpit HTML/code verified; preview code removed before screenshot |
| npm run lint / typecheck / build | Passed; zero final lint errors/warnings; strict TS/Next production build |
| Local SQL lint | Public/private schemas passed with no errors |
| Types | Generated from actual migrated local public schema; repeat generation byte-for-byte stable |
| Migration history | All four versions applied locally; no prior migration edit/reset |
| Infrastructure health | Passed: four RLS tables, PostgreSQL/API/Auth/Studio/Mailpit and original loopback proof |
| Whitespace / environment protection | Passed; .env.local ignored/untracked, no credentials printed |

The new SQL checks exercise schema/enums/FKs/indexes/ACLs, canonical budgets/NaN/currency/timezone/dates, incomplete-publication denial, role/state/timestamps, exact owner parity/orphan rejection at deferred commit, capacity boundaries, safe helper namespace and cross-event reads, immutable/hidden creation fields, same-key/conflicting config, protected roles and rollback on scoped synthetic member rejection. Existing identity assertions now explicitly scope their original four private functions; their count/coverage remains. New event-function ACL/namespace checks cover each added helper. The two global ownership/search-path checks continue covering all private functions.

Real-JWT integration creates three fictional local identities with test-only random passwords (no password product feature/external send). Six concurrent calls must return one event/member. Owner separation, actor-scoped keys, inactive restrictions, forged owner/protected fields, note privacy, publication/approval read gates, denied raw writes/upserts and shared owner/member Auth deletion are verified. Cleanup deletes only owned test events before their accounts; no real contacts or unrelated records are used. Browser sources and all frontend feature code are unchanged; only generated schema types changed in src.

Initial failures and corrections: a PL/pgSQL CASE expression needed parentheses before the new migration could apply; SQL fixture nested dollar quoting needed separation; older identity-wide function assumptions needed original-function scoping plus new helper checks; and disposable ALTER required flushing pending deferred triggers first. The latter uses SET CONSTRAINTS IMMEDIATE, not disabled constraints. All final reruns pass with no failed/skipped tests. Node module-format/NO_COLOR, CLI .gitkeep and deliberately invalid-refresh diagnostics remain non-failing and contain no live code/session values.

## Type generation and security findings

Actual types contain four tables, ten enums (three identity/seven event) and two new public RPC signatures/results, reflecting the real schema. No fabricated table/type data. Repeat generation matches the working source byte-for-byte. Full Update types are not permission grants: clients must use the protected operation. Creation metadata and note fields remain restricted even when schema types enumerate them.

The significant retention finding is that shared references must block the former Auth cascade; both owner and nonowner deletion failures were tested through the actual Auth Admin API. The significant privilege finding is that safe row RLS alone cannot hide administrative columns: column SELECT restrictions plus an owner-only roster RPC enforce that boundary. Nonrecursive helpers require a narrowly scoped authenticated EXECUTE grant but no private schema access. Creation hashes now explicitly exclude unrelated future columns. Proposed usage quotas/per-client abuse controls and future lifecycle/registration concurrency still need later implementation; no public launch readiness is claimed.

## Deferred scope and local infrastructure

active_draw_id and invitation_id are absent until draw/invitation tables exist. No additional application/governance table, invitation token, participant registration, approvals, matching exclusions, gifting/wishlist, assignments/draw, chat or notification delivery was implemented. No event-related Next.js endpoints or My Events database integration; create/join placeholders and the existing workspace remain operational.

Local ports remain API/Auth/REST 54321, PostgreSQL 54322, Studio 54323, Mailpit 54324 on 127.0.0.1/::1 only. Host audit verified localhost IPv4/IPv6 success and rejected eight preferred non-loopback addresses per port, with no non-loopback TCP/UDP listener. No firewall/network/startup guard change or extra service. Independent second-device verification remains manual. Existing CLI Mailpit hourly override (configured 30/effective 360000), 60-second resend, 30 requests/verification attempts per five minutes and access-JWT-until-expiry caveats are unchanged.

No primary reset, hosted connection, paid service, external send, deployment, commit or push. No dependencies upgraded/added/removed; package-lock.json is unchanged. Added npm script test:events and included it in test:db. The infrastructure allowlist/health now expect four migrations/four tables, preserving the 29 cases and all host-isolation checks.

## Files created or modified

### Created

- `docs/TASK_3_1_REPORT.md`
- `supabase/migrations/20261204190001_event_membership_foundation.sql`
- `supabase/migrations/20261204190002_event_creation_input_hardening.sql`
- `supabase/tests/database/events.test.sql`
- `tests/integration/events.test.mjs`

### Modified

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
- `supabase/tests/database/identity.test.sql`
- `tests/infrastructure/supabase.test.mjs`

## Commands executed

Read project/planning/prior reports, actual schemas/default ACLs/policies and installed SDK/tools; consulted current official PostgreSQL/Supabase documentation. Commands included:

```powershell
node -v
npm -v
git status --short
git log -1 --oneline
docker ps --format '{{.Names}} {{.Ports}}'
npx --no-install supabase migration list --agent no
npx --no-install supabase migration new event_membership_foundation --agent no
npx --no-install supabase migration new event_creation_input_hardening --agent no
npx --no-install supabase migration up --agent no
npm run db:types
npm run lint
npm run typecheck
npm run build
npm test
npm run test:db
npm run test:events
npm run test:db:replay
npx --no-install supabase test db --network-id anygift-local --agent no
npm run test:infra
npm run test:auth:expiry
npm run test:auth:mail
npx --no-install supabase db lint --schema public,private --fail-on error
npm run supabase:health
git diff --check
```

Also renamed only the CLI-created unapplied filenames to the next free timestamps after 19:00, queried schema/default-privilege metadata and synthetic cleanup counts using local docker exec/psql, and compared generated-file hashes. No secret status output or actual credential values were printed. Tests/DDL ran only against the verified local stack or disposable replay DB.

## Local review instructions and remaining limits

Start Docker Desktop in its existing native Localhost-only mode, run npm run supabase:start if stopped, then npx --no-install supabase migration up, npm run db:types, npm run supabase:health and npm run test:db. Existing .env.local remains actual local public configuration, ignored/untracked; no new environment variables. Run npm run dev and verify sign-in/account/profile/settings/My Events/create/join. My Events intentionally does not display database drafts yet. Future application code should call the authenticated typed RPC with a fresh UUID creation key and only allowed JSON fields; ordinary SELECT must use explicit safe columns. Inspect SQL source/DATABASE.md for role projections before building Task 3.2.

Concurrent registration, full publication/current-time validation, versioned editing/transfer/purge operations, supported-currency expansion and broader privacy lifecycle remain deferred. Future transfer/purge must preserve creation-key/actor history. Native app/device, screen-reader, production HTTPS/SMTP/performance/public abuse and independent network-device checks remain unperformed/manual; this task does not claim them complete. All local automated tests requested/applicable here, including standalone expiry/Mailpit, ran successfully. Stop after Task 3.1.

## References

Official [PostgreSQL 17 constraint triggers](https://www.postgresql.org/docs/17/sql-createtrigger.html), [row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [function security/search_path](https://www.postgresql.org/docs/17/sql-createfunction.html), and [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) informed the implementation. Actual privileges/types/constraints and behavior were verified locally, not inferred from documentation.
