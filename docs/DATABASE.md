# Database specification

## Task 6.1 actual private messaging schema

Four forward-only migrations 20261215080000 through20261215080003 add private.conversations, private.messages, private.conversation_reads and private.abuse_reports, secured operations, strict-lint refinements and removal of one redundant new index. There are36 migrations,8 public tables and13 private relations; all32 preceding migrations remain unchanged.

Conversation endpoints are constrained to the exact event/assignment tuple; assignment uniqueness prevents duplicate rooms. Message request identity is unique per conversation/derived sender; bigint positions are allocated atomically with deferred integrity. Read state uses monotonic last_position rather than the older logical last_read_at-only proposal. Reports retain exact event/conversation/message/reporter relationships and deduplicate received-message submissions. New retention FKs are RESTRICT; raw grants/policies and Realtime publication are absent.

Six authenticated public RPCs expose only narrow relative projections. Definers are postgres-owned, empty-search-path and independently session/context/relationship checked; private helpers are denied. Public types are regenerated from the actual schema and contain no private relation types. The complete fields/constraints/lock order, role matrix and history/repair limitations are in MESSAGING_ARCHITECTURE.md and TASK_6_1_REPORT.md. No notification or unrelated business table is introduced.

## Task 5.4 actual schema and operations

Eight additional migrations follow the unchanged24: `20261214120000_recipient_names_and_access.sql`, `20261214123000_administrative_disclosure.sql`, `20261214124500_disclosure_revocation.sql`, `20261214125000_draw_session_lifetime.sql`, `20261214130000_draw_recovery_session_checks.sql`, `20261214131500_disclosure_row_references.sql`, `20261214140000_scope_deadline_rechecks.sql`, `20261214141500_readiness_durable_history.sql`. There remain8 public application tables;9 private draw/matching/disclosure tables. No chat, notification, progress or repair table is created. All32 migrate forward without primary reset; public types describe the actual API schema and omit private storage.

New private relations: disclosure_attestation_keys (UUID,32 random bytes,DB timestamp); disclosure_authorizations (actor, originating/resulting session UUIDs, event/same-event draw, fixed purpose, pending/armed/authorized/consumed/cancelled state, email/OTP fingerprints, issuance/creation/expiry/verification/consumption timestamps); assignment_disclosure_audit (UUID,event,draw/version,actor,authorization reference,fixed action,DB timestamp,successful outcome). Audit contains no mapping, preferences, code, key or token. RESTRICT history FKs, RLS, explicit revoked raw grants and an immutable-row guard protect audit. Session UUIDs deliberately have no restrictive Auth-session FK: logout must remain possible and revokes through a secure trigger.

Authenticated narrow RPCs: save_my_event_name; my_recipient_profile; request_assignment_disclosure; arm_assignment_disclosure; assignment_disclosure_challenge; authorize_assignment_disclosure; disclose_event_assignments; cancel_assignment_disclosure. Arm/authorize additionally require a trusted internal HMAC. Public role/provider/service execution and private schema/table/helper access are explicitly denied. Each definer is postgres-owned with empty search_path and qualified objects. No RLS policy is broadened.

Own names update only an eligible caller's pre-draw membership, incrementing member/event versions on meaningful change. New initial draws require names in both read-only readiness/preparation and final current locked state. Historical integrity constraints intentionally do not retroactively require names. New session checks enforce both existence and not_after independently from JWT expiry, including personal state, draw commitment/preparation and aggregate recovery. Recipient lookup verifies same-event assignment, exact draw roster/epochs, current giver/session and revealed timestamp, then returns approved recipient content only. Inactive/unavailable recipients produce a limited state without replacing mappings.

Disclosure challenges last600s; newly issued OTP fingerprints are captured privately only after trusted request attestation. Successful actual OTP verification is attested separately and bound to the resulting genuine live OTP session and original live session. Authorization expires within300s (also bounded by challenge expiry), has one consumption, and is revoked by relevant account, Auth email/eligibility, session and event/draw changes. Consumption/audit/projection are atomic. Draw-local giver/recipient numbers distinguish duplicate names without exposing private row UUIDs. Physical fictional cleanup retains the existing explicit maintenance boundary; ordinary clients cannot enable it. See TASK_5_4_REPORT.md for exact inventory, tests and deferred retention work.

## Task 5.3 actual operational schema

Six migrations through `20261205202500_personal_reveal_lock_authorisation.sql` add only two private tables: draw_attestation_keys(id UUID PK, secret bytea exactly32 bytes, created_at) and draw_requests(id UUID PK, event_id, actor_id, fixed operation initial_draw, request_id UUID, canonical request_hash64hex, same-event draw_id FK, safe receipt JSONB, created_at). Both have RLS/no ordinary policies or raw grants; keys are replaceable only by trusted local setup, successful requests are immutable and shared-history RESTRICT FKs remain. There are eight public and six private application/configuration tables. All24 migrations replay dynamically; no earlier migration is changed.

Public authenticated functions: prepare_initial_draw(uuid,uuid,integer,boolean), commit_initial_draw(text,uuid,text), initial_draw_receipt(uuid), my_assignment_availability(uuid,uuid,text,boolean), reveal_my_assignment(uuid,uuid,text,text). Commit requires protected keyed authority, fresh complete context, independent validation and current locks; it is not a caller-chosen-mapping operation. Ledger and complete initial draw commit atomically. Reveals update only NULL revealed_at once; mappings/epochs/history stay immutable. Private structures remain absent from public generated types. Details/ACLs/retention and final evidence: TASK_5_3_REPORT.md and DRAW_TRANSACTION_DESIGN.md. Earlier milestone inventories below are historical.

## Task 5.2 implemented matching restrictions

Migration `20261205164927_matching_exclusions.sql` adds only `private.matching_exclusions`: id UUID PK/default generated; event_id UUID RESTRICT events; giver_member_id and recipient_member_id UUIDs with composite same-event RESTRICT event_members FKs; created_by UUID RESTRICT profiles; finite database-default created_at timestamptz. Unique(event_id,giver_member_id,recipient_member_id), no self edge, event/id cursor, recipient and creator indexes. No reason, group category, persisted feasibility/result or execution ledger table is added. Eight public application tables remain unchanged.

Postgres ownership, RLS without ordinary policies and explicit revocation of all raw table privileges preserve private schema isolation for PUBLIC/anon/authenticated/service_role/authenticator/supabase_auth_admin. New private functions protect_matching_exclusion and matching_state(public.events) have secure empty search_path and no ordinary execution. Existing private lock_draw_event provides parent locking. Public authenticated-only RPCs independently enforce trusted identity, active profile, ownership and lifecycle.

`change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text)` changes at most two requested directions atomically, validates current roster endpoints for additions, permits removal of inactive retained edges, checks expected event version, and increments it once only when rows change. No-op retries preserve version; stale retries fail40001 and require refresh. New adds require published open/closed registration and no first draw; direct table guards freeze all ordinary changes after first history and reject cancelled/draft mutations.

A record survives withdrawal/removal/stopped owner participation and applies whenever both membership IDs are in the current registered roster. Rejoining/resumption reactivates it. Accepted account/gifting blockers remain in that roster. No arbitrary quota restricts the current50*49 edge space. Fixed50-row UUID-cursor history pages bound administration; request bodies change at most two rows. Long-lived retained history needs future approved retention/anonymisation, not silent purging.

`event_matching_configuration(uuid,uuid default null)` is STABLE and owner-only. Its one statement snapshot includes event state/version, the entire registered roster/epochs, current applicable edges, preliminary readiness boolean and one history page. The HTTP/SSR projection omits raw mathematical input arrays/epochs. A deterministic input_context digest binds event/version/lifecycle/drawn boolean, sorted roster/epochs and applicable edges. It is not a candidate hash or commit capability. No exclusive event lock is held for reads or solving.

The existing private.validate_assignment_candidate is extended without weakening any check: an excluded giver->recipient in the candidate fails23514 assignment_candidate_exclusions. Applicability uses that candidate's roster, not current membership, preserving history when current records change. Ordinary exclusions freeze at first draw. Future repair must reuse frozen restrictions or introduce separately versioned/snapshotted constraint sets before permitting changes; no repair is implemented now. Existing deferred complete-draw invariants call the strengthened validator, so a complete but excluded fixture cannot commit.


## Implemented confidential assignment architecture - Task 5.1

This section supersedes the older logical draw-table proposals. Executable migrations: `20261205152521_confidential_assignment_foundation.sql` and `20261205153854_assignment_validator_lint.sql`. The second removes a redundant loop-variable declaration identified by SQL lint; it preserves the applied first migration and all permissions. All earlier migrations are unchanged. There remain eight public application tables, plus these three confidential private tables.

| Table | Actual fields |
| --- | --- |
| `private.draw_runs` | `id uuid PK` default generated; `event_id uuid`; `version_number integer`; `draw_type private.draw_type`; `previous_draw_id uuid nullable`; `participant_count integer`; `algorithm_version text`; `initiated_by uuid`; `status private.draw_status`; `reason text nullable`; `created_at timestamptz` default statement time |
| `private.draw_members` | `draw_id uuid`, `event_id uuid`, `member_id uuid`, `gifting_epoch bigint`, `created_at timestamptz` default statement time; PK `(draw_id,member_id)` |
| `private.assignments` | `id uuid PK` default generated; `event_id uuid`, `draw_id uuid`, `giver_member_id uuid`, `recipient_member_id uuid`, `revealed_at timestamptz nullable`, `created_at timestamptz` default statement time |

Enums: draw type `initial, repair`; draw status `active, superseded, cancelled`. There is no pending/failed attempt status. Only complete successful history may commit. Run counts are 3-50, versions positive and unique per event. Initial is version1 without predecessor or reason; repair requires version>1, a non-self predecessor and trimmed nonempty protected reason <=1000 characters. Algorithm version is a 1-100 character identifier, not a claim that a production algorithm exists. Epoch is positive. All timestamps must be finite; reveal time cannot precede creation.

Run/event and run/predecessor composite FKs enforce same-event references. Each successor must immediately follow its superseded predecessor, so successful versions are contiguous. A partial unique index permits at most one active run per event. `events.active_draw_id`, `events.first_draw_id`, `events.first_draw_at` are protected, without ordinary SELECT or write privileges. Circular composite event/run FKs are deferred to permit atomic assembly. `first_draw_at` matches the initial run's creation timestamp. Both first fields are present together; the first timestamp cannot precede event creation. Changing draw references requires the next event version. First history cannot subsequently be removed or replaced, and clearing active metadata cannot reopen ordinary registration.

Roster composite FKs prove both draw/event and member/event; assignments prove draw/event and giver/recipient membership in that exact draw. No personal preferences or contacts are snapshotted. Unique draw/giver and draw/recipient enforce one each, `giver<>recipient` prevents self assignment, and the unique `(draw_id,least(giver,recipient),greatest(giver,recipient))` UUID expression index prevents reciprocal pairs. UUID ordering works on the installed PostgreSQL17.12. Restrictive history FKs prevent cascading loss through member, profile, event or Auth deletion.

Private `validate_assignment_candidate(uuid,uuid[],jsonb)` independently verifies event existence, a distinct same-event 3-50 roster and exact unique giver/recipient coverage with no outside, self or reciprocal edges. JSON objects contain exactly the two canonical UUID string fields. It is structural validation, not permission, current account/gifting eligibility, exclusions, search or feasibility evaluation.

Deferred constraint triggers on runs, rosters, mappings and events call `assert_draw_integrity` at the final transaction state (or `SET CONSTRAINTS ALL IMMEDIATE`). It checks counts, every stored candidate, first/active references, latest active/cancelled status, contiguous predecessors and initiating owner. An active result covers the entire occupied roster and current epochs, including inactive accepted members; it cannot silently omit a blocker. Current pending applications prevent an active result. Current account moderation does not retroactively erase valid history. Future commit must separately revalidate all trusted eligibility and gifting under the lock strategy in [DRAW_TRANSACTION_DESIGN.md](DRAW_TRANSACTION_DESIGN.md).

Existing status-only read-only lifecycle fixtures are retained for previous coverage. The database does not infer successful draw history from status alone; these markers have no private draw records and cannot be produced by an ordinary draw API. New Task5.1 lifecycle fixtures use complete actual durable history. A pending application cannot coexist with a valid active complete roster, so a pending-approval-after-draw fixture is intentionally not fabricated.

Mapping and roster updates/deletions are blocked. Run core fields never change; only active->superseded/cancelled is prepared. Revealed metadata may transition NULL->timestamp once, without changing mappings; no application retrieval/reveal operation exists. Ordinary membership writes and pre-draw settings freeze once first history exists. Future exceptional repair needs a separately reviewed migration/authority path and new complete version, not an overwrite. No audit/retention workflow is claimed.

All new tables have RLS, owner `postgres`, no client policies and no schema USAGE or table/type/function grants for PUBLIC/anon/authenticated/service_role/authenticator/supabase_auth_admin. Private helpers use empty search_path. Service event SELECT is narrowed from table-wide permission to the previous35 columns to avoid inheriting the new three references. Private tables are excluded from public generated types. See SECURITY.md for the physical maintenance boundary and privileged-role limitations.


> Current matching milestone: [TASK_5_2_REPORT.md](TASK_5_2_REPORT.md); future operations: [DRAW_TRANSACTION_DESIGN.md](DRAW_TRANSACTION_DESIGN.md). Existing gifting/UI contract: [SPRINT_4_SUMMARY.md](SPRINT_4_SUMMARY.md). Earlier milestone sections and proposals are historical; current implemented sections take precedence.

## Implemented identity schema — Task 2.2, 4 December 2026

This identity section records Task 2.2. Task 3.1 also implements events/event_members as specified in the current section below; other domain tables remain logical proposals. The executable source is [20261204154846_identity_foundation.sql](../supabase/migrations/20261204154846_identity_foundation.sql), created/applied with the pinned local Supabase CLI. Generated TypeScript types come from the actual migrated `public` schema.

Enums in `public`:

| Type | Values, in order |
| --- | --- |
| `theme_preference` | `system`, `light`, `dark` |
| `account_status` | `active`, `suspended`, `deletion_pending` |
| `notification_channel` | `whatsapp`, `email`, `in_app` |

`public.profiles`:

| Column | Type | Null/default and constraints |
| --- | --- | --- |
| `id` | uuid | PK, required, FK `auth.users(id) ON DELETE CASCADE`; no independently generated ID |
| `full_name` | text | Nullable; if provided, 1–200 characters, nonblank, no control characters; Unicode/punctuation allowed |
| `avatar_path` | text | Nullable; if provided, 1–1024 characters, nonblank, no control characters; opaque path only, no upload/fetch implemented |
| `preferred_locale` | text | Required, default `en`; 1–100 characters, alphanumeric segments separated by hyphens; syntax check, not supported-language registration |
| `timezone` | text | Required, default `UTC`; 1–100 characters and must exist in `pg_catalog.pg_timezone_names` |
| `theme_preference` | public.theme_preference | Required, default `system` |
| `account_status` | public.account_status | Required, default `active`; protected from ordinary clients |
| `created_at` | timestamptz | Required, default `now()`; protected from ordinary clients |
| `updated_at` | timestamptz | Required, default `now()`; database-managed on UPDATE using `clock_timestamp()` |

`public.contact_preferences`:

| Column | Type | Null/default and constraints |
| --- | --- | --- |
| `user_id` | uuid | PK, required, FK `public.profiles(id) ON DELETE CASCADE`; one preference row per profile |
| `whatsapp_number` | text | Nullable; E.164 syntax `^\+[1-9][0-9]{1,14}$` when present |
| `notification_email` | text | Nullable; 3–254 characters, no whitespace/control characters, one `@` and dotted domain syntax; not an ownership check |
| `preferred_channel` | public.notification_channel | Required, default `in_app`; choosing a preference does not authorise delivery |
| `whatsapp_verified_at` | timestamptz | Nullable; requires a WhatsApp number |
| `email_verified_at` | timestamptz | Nullable; requires a notification email |
| `whatsapp_consent_at` | timestamptz | Nullable; requires a WhatsApp number |
| `email_consent_at` | timestamptz | Nullable; requires a notification email |
| `consent_version` | text | Nullable; if present, 1–100 characters, nonblank and no control characters |
| `updated_at` | timestamptz | Required, default `now()`; database-managed on UPDATE using `clock_timestamp()` |

Timestamptz stores absolute instants; the local database session timezone is UTC. The profile timezone controls a future display preference. Telephone/email format validation is deliberately separate from verified ownership and channel-specific consent. Notification contacts are not globally unique at this stage; verified contact linking is future protected workflow work.

### Initialisation, timestamps and contact invalidation

`private.initialize_auth_identity()` is an AFTER INSERT trigger on `auth.users`. It inserts both application rows using only `NEW.id` and safe database defaults, ignoring all user metadata and Auth email/phone verification fields. Nullable names permit email-only, phone-only and unnamed identities; mandatory event names remain future onboarding requirements. No global organiser/participant/admin role is stored.

The function is SECURITY DEFINER, owned by `postgres`, pins `search_path = ''`, fully qualifies its objects and checks its trigger table/event. Schema usage and function execution are revoked from ordinary API roles; execution is also revoked from `service_role` and `supabase_auth_admin`. PostgreSQL checks trigger-function EXECUTE when the trigger is created; the installed Auth service successfully fires the already-created trigger without being allowed to call it directly. `ON CONFLICT DO NOTHING` prevents duplicate initialisation. Two idempotent INSERT…SELECT statements backfill existing Auth identities without overwriting application data.

The other private functions are SECURITY INVOKER with empty search paths: `set_updated_at()`, `validate_profile_timezone()` and `invalidate_changed_contacts()`. Their direct execution privileges are revoked as well. Timestamp and validation triggers execute for approved table writes without granting callers direct private-schema access.

On a trusted contact replacement/removal, the invalidation trigger clears that channel's old verification and consent, including any timestamps supplied simultaneously with the new contact. It preserves an unchanged channel's state; if neither consent remains, it clears the obsolete shared consent version. A future protected contact-management workflow must verify the intended replacement contact independently, obtain explicit consent and record its version before subsequent verified/consented writes. No such endpoint, OTP flow or external delivery is implemented here.

### RLS and privilege matrix

| Actor | Profiles SELECT | Profiles UPDATE | Profiles INSERT/DELETE/upsert | Contact SELECT | Contact writes |
| --- | --- | --- | --- | --- | --- |
| `anon` | Denied by grants | Denied | Denied | Denied | Denied |
| `authenticated` | Own `id = auth.uid()` only | Own row; five columns only | Denied | Own `user_id = auth.uid()` only | All denied |
| `service_role` | Trusted access | Trusted access | Explicit INSERT/DELETE | Trusted access | Explicit INSERT/UPDATE/DELETE |
| migration owner | Database maintenance | Database maintenance | Database maintenance | Database maintenance | Database maintenance |

The five ordinary editable profile columns are `full_name`, `avatar_path`, `preferred_locale`, `timezone`, `theme_preference`. Protected columns are `id`, `account_status`, `created_at`, `updated_at`. There is no table-level authenticated UPDATE grant. The three policies are `profiles_select_own`, `profiles_update_own` (USING and WITH CHECK), and `contact_preferences_select_own`; no anonymous, INSERT or DELETE policies exist. No new public RPC functions exist.

The inspected local defaults still granted TRUNCATE/REFERENCES/TRIGGER/MAINTAIN despite API auto-exposure being disabled. The migration revokes all inherited table privileges before applying its exact grants, removes those future defaults for `postgres`-owned public application tables, and explicitly prevents client CREATE in `public`. No ordinary API role or `service_role` receives TRUNCATE/REFERENCES/TRIGGER/MAINTAIN. Supabase-managed owners/defaults are otherwise untouched. Future application migrations must continue applying explicit grants and RLS.

### Deletion, testing and deviations

Authorised Auth deletion cascades through profile to contacts, leaving no identity-table orphans. Ordinary clients cannot directly delete either table. Future event/assignment references need separate retention/anonymisation decisions; these identity cascades must not be blindly extended into historical gifting records.

Task 2.2 decisions supersede older logical wording: the global name is nullable, contact preferences have `updated_at` only, and both owner-readable identity tables are in `public` with restrictive RLS. The prior private-storage proposal for sensitive contact data is implemented here as protected owner reads plus fully reserved writes; privileged functions remain in the unexposed `private` schema. Event-scoped roles and all other tables remain unimplemented.

`npm run test:db` runs 151 transaction-rolled-back pgTAP checks via `supabase test db --network-id anygift-local`, then local Auth/REST integration and a disposable-database migration replay. Replay copies only actual managed Auth schema definitions, applies the version-controlled migration to a fresh disposable database, verifies safe initialisation/RLS/grants, and removes that database. It never resets the primary database. `npm run db:types` regenerates actual schema types; only generated line-ending/trailing whitespace is normalised.

## Logical cross-domain specification (implemented sections define the actual tables)
UUID PKs unless stated; timestamptz UTC; event timezone IANA, phones E.164, ISO currency, numeric(14,2) budgets (review currencies with other minor units). Text lengths validated server-side. created_at/updated_at where mutable. Supabase auth.users is identity source. Private schema for sensitive tables; deny direct anon/authenticated access. Public API tables RLS from creation. FK deletion policies must explicitly preserve or anonymise history subject to privacy obligations.

## Tables and columns
Notation: FK references entity named; optional fields marked ?. Every event-scoped relationship uses composite event_id + id FK where needed; unique(event_id,id) on parent. Draw-scoped references use draw_id + member_id. Do not rely solely on UUID uniqueness for scope.

| Table | Fields beyond id and timestamps | Constraints |
|---|---|---|
| profiles | id FK auth.users, full_name, avatar_path?, preferred_locale, timezone, theme_preference, account_status | one per identity |
| contact_preferences | user_id PK, whatsapp_number?, notification_email?, preferred_channel, whatsapp_verified_at?, email_verified_at?, whatsapp_consent_at?, email_consent_at?, consent_version | owner/service only, reset verification on contact change |
| events | organiser_id, name, description?, theme, cover_image_path?, status, exchange_at, registration_deadline, timezone, location?, exchange_type, budget_type, budget_min?, budget_max?, currency?, registration_mode, participant_limit, organiser_participates, anonymous_chat_enabled, identity_reveal_enabled, identity_revealed_at?, active_draw_id?, version, instructions?, archived_at? | capacity 3–50; deadline≤exchange; valid budget; active draw same event |
| event_members | event_id, user_id, is_organiser, is_participant, display_name, membership_status, approval_status, invitation_id?, accepted_at?, approved_at?, joined_at?, removed_at?, removal_reason? | unique(event_id,user_id); owner consistent with events; organiser count only if gifting |
| invitations | event_id, created_by, invitation_type, invitee_name?, invitee_phone?, invitee_email?, token_hash, delivery_channel, status, expires_at, claimed_by?, claimed_at? | unique token hash; individual exactly one target; general no target; general reusable |
| join_requests | event_id, member_id, status, requested_at, reviewed_by?, reviewed_at?, review_note? | at most one pending per member |
| gift_profiles | event_id, member_id, gift_preference_mode, favourite_colours text[], hobbies?, favourite_brands?, clothing_size?, shoe_size?, gifts_to_avoid?, gift_restrictions?, personal_note?, completed_at? | unique member; validity checked atomically with items |
| wishlist_items | gift_profile_id, item_name, description?, product_url?, display_order | unique(profile,position); position 1–4 |
| matching_exclusions | event_id, giver_member_id, recipient_member_id, created_by | unique directional pair; no self |
| draw_runs | event_id, version_number, draw_type, previous_draw_id?, participant_count, algorithm_version, initiated_by, status, reason? | unique(event,version); partial unique active per event |
| draw_members | draw_id, event_id, member_id | PK(draw_id,member_id), same event |
| assignments | event_id, draw_id, giver_member_id, recipient_member_id, revealed_at? | unique(draw,giver), unique(draw,recipient), giver != recipient, unique(draw,least(giver,recipient),greatest(giver,recipient)); both draw roster FK |
| conversations | event_id, giver_member_id, recipient_member_id, current_assignment_id, status, closed_at? | one active per assignment; preserve unchanged pair on repair |
| messages | conversation_id, sender_member_id, content, client_message_id, moderation_status | unique(conversation,sender,client_message_id); authorised sender |
| conversation_reads | conversation_id, member_id, last_read_at | composite PK |
| gift_progress | assignment_id PK, gift_selected_at?, gift_purchased_at?, gift_wrapped_at?, ready_at? | giver only write; copy unchanged on repair |
| gift_receipts | assignment_id, recipient_member_id, receipt_status, confirmed_at?, note? | unique assignment; recipient only write |
| notifications | user_id, event_id, notification_type, title, body, action_path, read_at? | owner only; safe payload |
| notification_jobs | notification_id, channel, template_key, deduplication_key, priority, status, attempt_count, scheduled_at, next_retry_at?, processing_lease_until?, last_error_code? | unique deduplication key; service only |
| notification_deliveries | job_id, provider, provider_message_id?, delivery_status, attempt_number, sent_at?, delivered_at?, error_code? | unique(job,attempt); unique provider message ID where present |
| notification_preferences | user_id, event_id, category, enabled | unique(user,event,category) |
| audit_logs | actor_id, event_id, action, target_id?, restricted_metadata, created_at | append-only restricted access |
| abuse_reports | reporter_id, message_id, reason, status, reviewer_id? | reporter submit, moderator review |
| operation_requests | actor_id, event_id, operation, idempotency_key, request_hash, result_reference | unique(actor,event,operation,key) |
| platform_settings | key PK, value JSONB, updated_at | admin only |
| usage_counters | subject_id, event_id?, category, period_start, count | atomic increments, uniqueness including nullable scope |

## Required implementation details
Use transaction functions for create event+owner, claim/approve/withdraw/remove, profile save, draw activation/repair, receipt and final reveal; lock event consistently. Snapshot version covers all eligibility and exclusion changes; repair also validates purchase/reveal progress. Atomic draw validation includes exact roster coverage, current exclusions and event ID. No direct mutation of draw or audit tables. Active draw pointer and statuses updated together. Add indexes on membership user/event, invitation hash, jobs due/lease, notifications user/read, messages conversation/time, audit event/time. Store proposal snapshots securely or use short-lived signed references with revalidation. Repair preview must not reveal names by default.

Migration order: foundation enums/schemas; identity; events; members; invitations (defer circular FKs); gifting; draws (defer active_draw FK); messaging; exchange; notifications; governance; transactional functions. Policies and grants with each migration. Local synthetic seed and SQL integration tests. Verify rollback and clean reset. Full DDL, grants, exact nullability, FK actions and policy tests to be written in Sprint 2, not assumed complete here.

## Task 2.3 active-account write restriction

Migration `20261204190000_active_profile_writes.sql` alters only `profiles_update_own`: both USING and WITH CHECK require `(select auth.uid()) = id AND account_status = 'active'::public.account_status`. This closes direct REST profile edits by suspended/deletion-pending accounts. Existing owner reads and five-column UPDATE grants are unchanged; account_status, IDs, timestamps and all contact writes remain protected. No tables, columns, enum values, functions, grants or initialization mechanisms were added. Missing profiles cannot authorize workspace access.

The original identity migration is unchanged. Apply with `npx --no-install supabase migration up`, regenerate types from the running database with `npm run db:types` (no structural type change is expected), and run `npm run test:db`. Eight new transactional pgTAP assertions cover active/restricted/restored writes and safe owner reads; the original 151 assertions remain. Replay applies both ordered migrations in its disposable database. No primary database reset or seed was used.

## Task 2.4 schema assessment

No migration, type regeneration or grant changes were necessary. Existing owner SELECT, five permitted UPDATE columns and active-profile-write RLS support this milestone. App handlers expose a narrower surface: profile full_name/timezone/preferred_locale, and theme_preference separately. They never accept IDs/status/audit/avatar/contact fields; selecting the owner uses verified Auth identity. Existing timezone trigger and constraints remain authoritative after input normalization. Both applied migrations and all 159 pgTAP assertions are preserved. Contact rows are read-only, and Auth verification remains distinct from notification verification/consent. No event/business tables were added.

## Implemented event/membership foundation - Task 3.1

Exactly four public application tables now exist: profiles, contact_preferences, events and event_members. The two event migrations are `20261204190001_event_membership_foundation.sql` and `20261204190002_event_creation_input_hardening.sql`. Original identity migrations are unchanged. The following column/default inventory was read from the running PostgreSQL catalog after migration; complete executable definitions remain in the migration files.

### public.events

| Column | PostgreSQL type | Nullability | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` |
| `organiser_id` | `uuid` | NOT NULL | - |
| `name` | `text` | nullable | - |
| `description` | `text` | nullable | - |
| `theme` | `event_theme` | NOT NULL | `'classic'::event_theme` |
| `cover_image_path` | `text` | nullable | - |
| `status` | `event_status` | NOT NULL | `'draft'::event_status` |
| `exchange_at` | `timestamp with time zone` | nullable | - |
| `registration_deadline` | `timestamp with time zone` | nullable | - |
| `timezone` | `text` | nullable | - |
| `location` | `text` | nullable | - |
| `exchange_type` | `exchange_type` | nullable | - |
| `budget_type` | `budget_type` | NOT NULL | `'none'::budget_type` |
| `budget_min` | `numeric(14,2)` | nullable | - |
| `budget_max` | `numeric(14,2)` | nullable | - |
| `currency` | `text` | nullable | - |
| `registration_mode` | `registration_mode` | NOT NULL | `'open'::registration_mode` |
| `participant_limit` | `integer` | NOT NULL | `50` |
| `organiser_participates` | `boolean` | NOT NULL | `false` |
| `anonymous_chat_enabled` | `boolean` | NOT NULL | `true` |
| `identity_reveal_enabled` | `boolean` | NOT NULL | `false` |
| `identity_revealed_at` | `timestamp with time zone` | nullable | - |
| `instructions` | `text` | nullable | - |
| `version` | `integer` | NOT NULL | `1` |
| `created_at` | `timestamp with time zone` | NOT NULL | `now()` |
| `updated_at` | `timestamp with time zone` | NOT NULL | `now()` |
| `archived_at` | `timestamp with time zone` | nullable | - |
| `creation_key` | `uuid` | NOT NULL | - |
| `creation_request_hash` | `bytea` | NOT NULL | - |

### public.event_members

| Column | PostgreSQL type | Nullability | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` |
| `event_id` | `uuid` | NOT NULL | - |
| `user_id` | `uuid` | NOT NULL | - |
| `is_organiser` | `boolean` | NOT NULL | `false` |
| `is_participant` | `boolean` | NOT NULL | `true` |
| `display_name` | `text` | nullable | - |
| `membership_status` | `membership_status` | NOT NULL | `'accepted'::membership_status` |
| `approval_status` | `approval_status` | NOT NULL | `'not_required'::approval_status` |
| `accepted_at` | `timestamp with time zone` | NOT NULL | `now()` |
| `approved_at` | `timestamp with time zone` | nullable | - |
| `joined_at` | `timestamp with time zone` | NOT NULL | `now()` |
| `removed_at` | `timestamp with time zone` | nullable | - |
| `removal_reason` | `text` | nullable | - |
| `created_at` | `timestamp with time zone` | NOT NULL | `now()` |
| `updated_at` | `timestamp with time zone` | NOT NULL | `now()` |

### Constraint inventory (actual catalog names)

- events: `events_amounts_valid`, `events_archive_consistent`, `events_audit_valid`, `events_budget_shape`, `events_capacity_valid`, `events_complete_non_draft`, `events_consistency`, `events_cover_valid`, `events_creation_unique`, `events_currency_format`, `events_dates_valid`, `events_description_valid`, `events_hash_valid`, `events_instructions_valid`, `events_location_valid`, `events_name_valid`, `events_organiser_id_fkey`, `events_pkey`, `events_reveal_consistent`, `events_timezone_length`, `events_version_valid`.
- event_members: `event_members_approval_consistent`, `event_members_consistency`, `event_members_event_id_fkey`, `event_members_event_id_unique`, `event_members_event_user_unique`, `event_members_name_valid`, `event_members_organiser_state`, `event_members_pkey`, `event_members_removal_consistent`, `event_members_role_valid`, `event_members_times_valid`, `event_members_user_id_fkey`.

### Index inventory

| Index | Purpose |
| --- | --- |
| events_pkey | UUID lookup and parent FK |
| events_creation_unique | UNIQUE (organiser_id, creation_key); also organiser event lists/profile FK lookup |
| event_members_pkey | Membership UUID lookup |
| event_members_event_user_unique | UNIQUE (event_id,user_id); roster lookup and duplicate prevention |
| event_members_event_id_unique | UNIQUE (event_id,id), ready for future event-scoped composite FKs |
| event_members_user_idx | (user_id,event_id), own memberships and restrictive profile-FK checks |
| event_members_one_organiser_idx | Partial UNIQUE (event_id) WHERE is_organiser |

### New enums and state combinations

| Enum | Values in declaration order |
| --- | --- |
| event_theme | christmas, classic |
| event_status | draft, registration_open, registration_closed, draw_completed, exchange_in_progress, completed, archived, cancelled |
| budget_type | fixed, range, maximum, none |
| registration_mode | open, approval_required |
| exchange_type | physical, virtual |
| membership_status | accepted, withdrawn, removed |
| approval_status | not_required, pending, approved, rejected |

Membership status is registration intent/history, distinct from approval. An accepted row may be not_required/pending/approved/rejected; only the first/third reserve capacity. Withdrawn/removed may retain any approval history but never reserve seats. Approved requires approved_at, and other approval states require it null. Removed requires removed_at and an administrative reason with nonblank trimmed length <=1000; other states require both null. Every row has accepted_at/joined_at: unanswered invitations are not memberships and decline belongs to future invitations. At least one role flag is required. Organisers must be accepted/not_required and match the controlling owner; their participation flag must match the event. Display names remain optional until future onboarding.

### Drafts, budgets and lifecycle gates

Names may be null in draft; provided names must be meaningful 3-100 characters (trimmed length >=3, stored length <=100, no controls). Description <=1000, instructions <=2000, location <=500, opaque cover path <=1024. Timezone may be null in draft; provided values must exist in pg_timezone_names (canonical names/recognised aliases). Dates may be null; provided timestamps must be finite and deadline <= exchange. RPC dates use explicit ISO 8601 offsets and reject ambiguous/invalid dates safely. No mandatory dates/name/timezone/exchange type are invented.

Canonical budgets: none has both amounts/currency null; fixed/maximum use budget_max only; range uses min/max with 0<=min<=max. Any supplied maximum is positive; NaN is rejected. Draft non-none budgets may be incomplete. Complete non-draft/non-cancelled records require name, dates, timezone, exchange type and complete budget amounts/currency. Initial complete-event currency list is NGN/USD/GBP/EUR, all supported at two decimals; this is a chosen supported set, not an exhaustive ISO registry. Draft format check is only uppercase three letters; a formatted XYZ is not verified/supported. Future UI must use the supported list and any expansion must review ISO validity/minor units. RPC rejects amounts over two decimal places instead of silently rounding; database numeric(14,2) still defines storage precision.

New rows must be version-one drafts. No client status/version/timestamp/ownership mutation exists. Archived status requires archived_at and other statuses require it null. Final reveal timestamps require the enabled flag and exchange/completed/archived/cancelled history; draft/registration/draw-completed cannot have them. Lifecycle/reveal timestamps must be finite and no earlier than creation. Cancellation may preserve an incomplete former draft. Publication operations are NOT implemented: future publication must additionally check current-time deadlines and all applicable product rules under the event lock. Static CHECKs do not use volatile clock-dependent validity.

### Retention, ownership and capacity

| FK | ON DELETE | Consequence |
| --- | --- | --- |
| events.organiser_id -> profiles.id | RESTRICT | Auth -> profile cascade cannot destroy a shared owned event |
| event_members.user_id -> profiles.id | RESTRICT | Even former/pending/removed membership history blocks silent identity deletion |
| event_members.event_id -> events.id | CASCADE | Explicit trusted event removal removes only that event's roster |

Identity cascades remain unchanged. A blocked Auth deletion rolls back atomically, retaining profile/contact/event/roster records. No public deletion/transfer operation exists; service_role has no new table writes. Future privacy-compliant reference resolution/anonymisation/ownership transfer is a launch requirement; cancellation alone does not remove FK references. Test cleanup uses scoped owner SQL for only synthetic owned events before deleting their Auth fixtures.

events.organiser_id is authoritative; the member flag is a constrained reflection, not a second authority. A partial unique index prevents two organisers. Deferred constraint triggers on both parent and roster require the exact owner row, accepted/not_required state and matching participation on the final transaction; a partial unique index alone is insufficient. Removing/changing the owner row or event owner/participation without a consistent final pair is rejected.

Reserved capacity = is_participant AND membership_status=accepted AND approval_status in (not_required,approved), independent of gifting-profile completion. Pending/rejected/withdrawn/removed do not count. Non-participating organisers do not count; participating organisers do. The final transaction cannot exceed participant_limit. Membership writes lock affected event rows FOR UPDATE in UUID order, including both parents on moves. Every future public operation affecting capacity, eligibility, exclusions or draw readiness must lock the event FIRST, check expected version/state/deadline, mutate atomically and increment version once per successful operation. Version starts at one; no update operation exists here and privileged fixture SQL is not a public versioned workflow. Concurrent registration is not implemented or claimed fully tested; concurrent creation retry IS tested.

### Protected operations, RLS and permissions

create_draft_event(p_creation_key uuid,p_config jsonb default {}) returns only event_id, organiser_membership_id, version, status. It validates role/auth.uid and an active profile under a shared row lock, validates only the 19 editable configuration fields, applies documented defaults, computes a normalized SHA-256 v1 hash, takes a scoped transaction advisory lock and inserts event/member atomically. Unknown/protected fields, wrong JSON types, invalid configuration and null keys fail. SQL data/parse errors return safe 22023; inactive/missing identity returns 42501. No client owner/status/role choice or separate account initialization.

UNIQUE(organiser_id,creation_key) plus advisory serialization prevents concurrent duplicates. Equivalent normalized/defaulted payloads retry to the same event; different initial payloads fail 23505. Hash projection is fixed to the editable v1 fields and remains stable across unrelated columns. Offset timestamps normalize under UTC; JSON key order does not matter. Retry returns the same event and current version/status without overwriting later data. Creation key/hash/created_at are immutable. The retry record lives with the event: future purge/ownership-transfer operations must preserve the creator/key contract or migrate to an appropriate operation ledger. No extra governance table was added.

event_members_for_organiser(p_event_id uuid) checks the current active controlling owner and returns only that event's full membership records, including removal_reason. Unknown/unrelated events have the same denial. No joins to global profiles/contacts.

| Caller | events read | event_members read | Raw writes | RPCs |
| --- | --- | --- | --- | --- |
| anon | None | None | None | None |
| Active owner | Own events, explicit safe columns | Own event roster, safe columns | None | Create; full roster only for owned event |
| Active confirmed participant | Non-draft authorised events | Own safe membership only | None | Create own event; no other-event admin roster |
| Pending/rejected/withdrawn/removed member | No event by that membership | Own safe status/history | None | May create own event if account active |
| Suspended/deletion_pending/missing profile | None | None | None | Denied |
| service_role | Trusted read, all columns | Trusted read, all columns | None | Neither new public RPC |
| postgres maintenance | Trusted | Trusted | Scoped maintenance, constraints still apply | Owner |

Authenticated table SELECT grants omit creation_key/hash and removal_reason. SELECT * therefore fails even for owners; use explicit projections. Administrative notes are available only through the owner-checked roster function. No INSERT/UPDATE/DELETE policies/grants exist for API roles; no TRUNCATE/REFERENCES/TRIGGER/MAINTAIN is granted. New types grant USAGE only to authenticated/service_role. Private trigger functions cannot be executed by clients. RLS helper EXECUTE is granted only to authenticated for stored policy evaluation, with no private schema USAGE and no private REST exposure. Helpers use current Auth identity/active status and SECURITY DEFINER to avoid recursive RLS; all owners are postgres with an empty search_path. Protected public RPC EXECUTE is authenticated-only. Generated types describe shapes, not permissions.

### Deferred relationships and verification

active_draw_id and invitation_id are absent until their real target tables exist. No invitation, registration, approval, publication, lifecycle, draw or deletion functions/Next.js event endpoints were added; My Events remains unintegrated.

New pgTAP file has 173 checks; original 151 identity + eight active-write checks remain, totaling 332. Real-JWT event integration has seven subtests plus parent (eight Node tests), including six concurrent retries and restrictive owner/member Auth deletion. Replay uses a disposable database and verifies that an unrelated temporary column does not invalidate the v1 retry hash. See TASK_3_1_REPORT.md for complete actual results, commands, corrections and limitations.

## Task 3.2 current schema and operations

Migration `20261204203610_event_wizard_operations.sql` adds only three nullable event columns: `exchange_date date`, `exchange_time time without time zone`, `published_at timestamptz`. No tables, enums or indexes are added. Applied Task 3.1 migrations and the v1 creation/hash function are unchanged. Generated types come from the actual local schema.

Calendar intent: no date means date/time/instant NULL; date only means exchange_date present with time/instant NULL; an explicit time (including 00:00) requires date, IANA zone and an instant that round-trips exactly to the local date/time. Existing timestamp callers derive markers only when both are absent and a timezone exists. Migration refuses timestamp rows without a known timezone; the inspected primary table was empty. No historical publication timestamps are fabricated. `events_calendar_valid`, `events_calendar_deadline`, `events_published_at_valid` add structural checks; `events_complete_non_draft` is replaced to permit optional dates/deadlines, superseding the old gate recorded above. Existing finite/ordered timestamp, RLS, immutable creation metadata, retention, budget and deferred membership/capacity checks remain.

New authenticated-only security-definer RPCs (postgres-owned, empty search_path, qualified objects):

- `owned_event_summaries(p_event_id uuid default null) -> jsonb`: active owner's summaries only; inaccessible IDs return an empty array. Budget amounts are JSON strings cast from numeric for exact precision. Creation metadata and administrative membership notes are absent.
- `update_draft_event(p_event_id uuid,p_expected_version integer,p_patch jsonb) -> jsonb`: strict editable configuration, active owner, draft status and expected version. Row lock before mutation; owner participation updates the one organiser membership in the same transaction. Meaningful updates increment once; no-ops retain version. Stale requests raise 40001; lifecycle conflicts 55000; missing/inaccessible events P0002; invalid configuration 22023; inactive callers 42501.
- `publish_draft_event(p_event_id uuid,p_expected_version integer) -> jsonb`: validates the full configuration, capacity and controlling membership under lock, rejects supplied expired/contradictory dates/deadlines, then sets registration_open/published_at/version. No minimum participant count at publication. Already-open version expected+1 returns the same summary for safe retry; other lifecycle/version conflicts fail.

Patch fields: name, description, theme, exchange_date, exchange_time, exchange_at, timezone, exchange_type, location, budget_type, budget_min, budget_max, currency, registration_mode, participant_limit, organiser_participates, registration_deadline, anonymous_chat_enabled, identity_reveal_enabled, instructions. All ownership/IDs/lifecycle/version/timestamps/cover/draw/member fields are rejected. Budget min/max inputs must be plain decimal strings, <=12 integer digits and <=2 fractional places, validated BEFORE numeric(14,2) casts. fixed/maximum use max only; range min>=0 and max>0, min<=max; none clears both/currency. Supported currencies remain NGN/USD/GBP/EUR, no conversion. The older creation RPC retains its numeric-input compatibility contract.

New helpers are private with no client EXECUTE. Only authenticated receives the three public RPC EXECUTE grants; anon/service_role cannot use them. Authenticated receives SELECT on the three safe new columns, no writes. Existing policies and all original restricted columns/grants remain. Future registration/draw/audit operations are deferred.

## Task 3.3 current management schema

Migration `20261204215146_event_management.sql` adds three protected nullable events columns: cancelled_at timestamptz, cancellation_reason text, management_receipt jsonb. No new tables, enums, indexes or broad grants. Cancellation metadata must be finite/ordered, reason 1-1000 nonblank characters without controls except newline/tab/carriage return, associated with a cancelled timestamp/status. Old historical cancelled records may retain unknown metadata as NULL; no history is fabricated. The receipt is a single object, not a full audit table. All five previous migrations are unchanged.

New postgres-owned, empty-search_path, qualified, authenticated-only public functions:

| RPC | Contract |
| --- | --- |
| event_workspace(p_event_id uuid default null) -> jsonb | Active owner's events or confirmed participant's non-draft events, one row per event, newest-created then UUID. Safe original summary plus role flags, capacity, server_now, effective registration state and cancelled_at. cancellation_reason is added only for the controlling owner. No account IDs, creation hashes, management receipts or roster notes. |
| event_members_safe(p_event_id uuid) -> jsonb | Active controlling owner only; membership ID, display_name, organiser/participant flags, membership/approval states and actual joined/accepted timestamps. Excludes user_id, contacts and removal_reason. |
| update_published_event(p_event_id uuid,p_expected_version integer,p_patch jsonb) -> jsonb | Only registration_open/registration_closed; shared wizard whitelist/validation, full publication validity, exact money strings, capacity and atomic organiser-member parity. No-op retains version; meaningful update increments once. |
| manage_event_registration(p_event_id uuid,p_expected_version integer,p_action text,p_reason text default null) -> jsonb | Actions close/reopen/cancel only; owner/active/row lock/version/source-state validation. Close preserves members, reopen requires valid future optional dates/deadline, cancel preserves all records with protected metadata. |

Capacity helper counts is_participant AND accepted AND approval in (not_required,approved), independent of gift readiness. Candidate capacity includes the organiser participation delta under the event lock; invalid reductions/enabling roll back. Existing deferred consistency triggers remain active. Private helpers have no client execution grants. New metadata has no ordinary SELECT/write grants; role-level table/column restrictions and RLS are unchanged. service_role cannot call new RPCs or write business tables. The old full admin roster RPC remains restricted and is not used by the new People endpoint.

Effective registration helper takes an event, authoritative occupied count and database measurement time: not_open unless status registration_open; deadline_passed if a supplied deadline <= measurement; full if capacity occupied; otherwise available. It never changes stored status. Views return statement_timestamp as server_now, label the snapshot time and require refresh for a newer check. Future claim operations must call the same rule with a fresh clock after acquiring the event lock; registration concurrency is not claimed implemented.

Last-operation receipt stores action, expected_version, result version and SHA-256 of the normalised reason. Exact retry requires the same receipt AND immediately-prior version; different reason or an intervening mutation conflicts. Close/reopen cycles cannot accidentally replay an earlier operation. A meaningful settings update invalidates old receipts by advancing the event version. No audit history, actor ledger or notification outbox is claimed.

Cancellation is allowed only from draft/open/closed. Published events require a nonempty reason; draft reason is optional. Cancelled_at/reason/receipt are set atomically with status/version. Existing membership/profile retention FKs remain. Cancelled records cannot edit, republish, reopen, restore or delete through app operations. Post-draw source states are denied; no public route can turn them into pre-draw states. Future draw integration must maintain that permanent registration lock, with durable draw history when introduced.

## Task 3.4 implemented invitations

Migration 20261205002808_invitation_management.sql adds only public.invitations and three enums: invitation_type (general/individual), invitation_status (active/revoked/expired/claimed/declined), invitation_delivery (copy/manual_whatsapp/manual_email). It does not create claiming, join-request, audit or delivery tables.

Columns: id UUID PK; event_id UUID FK events CASCADE; created_by UUID FK profiles RESTRICT; invitation_type enum; nullable invitee_name/phone/email; token_hash BYTEA NOT NULL UNIQUE (32 bytes); delivery_channel enum default copy; status enum default active; expires_at TIMESTAMPTZ; nullable claimed_by UUID FK profiles RESTRICT, claimed_at, revoked_at; database-managed created_at/updated_at; positive version integer; request_id UUID; request_hash BYTEA(32); nullable replaces_invitation_id UUID. Unique (event_id,id), (event_id,created_by,request_id), (event_id,replaces_invitation_id). The composite replacement FK references the same event and is deferred NO ACTION, preserving event-cascade fixture cleanup without relaxing profile retention.

General invitations have no name/target; individual invitations have exactly one E.164 phone or canonical email and optional 1-200 character name without controls. SQL enforces E.164 syntax and canonical email syntax; server/browser use full phone metadata validation. These are unverified organiser-supplied contacts. Targeted manual delivery must match the contact kind. Expiry is finite, after creation and within 90 days. Revoked metadata is required iff revoked; future claimed status requires an individual plus claimant/time, other states have no claim metadata. General cannot be declined. Times are finite and ordered; defaults and operations manage timestamps. No claim/decline write operation exists.

Indexes cover unique token digest, event/creation ordering, active individual expiry, creator/claimant FKs, replacement FKs and a STATIC partial unique event index for general + stored-active. Under the event lock, issuance reconciles elapsed stored-active generals to expired before inserting. No volatile time predicate is used. The 200 quota counts effective-active unexpired individual records; expired/revoked history is retained but excluded. Active rotation reuses a slot; an expired/revoked replacement at a full active quota needs another revocation first. History growth/retention cleanup remains deferred.

RLS is enabled with an active-owner SELECT policy as defence in depth, but ALL table privileges are revoked from anon/authenticated/service_role. Owner reads use event_invitations(event_id,request_id?) and an explicit projection without hashes, actor/claimant IDs or raw tokens. Authenticated-only issue_event_invitation and revoke_event_invitation are postgres-owned SECURITY DEFINER, empty search_path, qualified objects, explicit restricted EXECUTE. Private helpers have no client EXECUTE. Only preview_invitation(hash) is executable by anon/authenticated; it returns the public allowlist and no raw rows.

Issue validates current owner/profile under locks, saved event version, effective registration availability, strict configuration, expiry and limits. Default general 30/individual 7 days; API choices 1/7/30/90, RPC accepts integer 1-90. Actual expiry is min(DB time + validity, event deadline). SHA-256 of 32-byte random base64url secrets is unique. Request hash binds the operation/configuration/replacement source, excluding time/secret/versions so exact retries remain recoverable. Conflicting request reuse is rejected. Regeneration revokes old plus inserts new atomically; claimed/declined and already-replaced parents cannot reopen/fork. Revocation increments only on meaningful change and permits safe immediate repeats. Events, memberships and participant occupancy are untouched.

## Task 3.5 registration schema and operations

Three new ordered migrations: 20261205013204_participant_registration.sql; 20261205014112_registration_workspace_views.sql; 20261205015831_registration_secret_proof.sql. Prior applied migrations are unchanged. The last migration refines the new RPCs to require raw-secret proof and aligns request timestamp defaults with one statement timestamp; no original table data is reset.

join_requests has: id UUID PK; event_id UUID FK events CASCADE; member_id UUID with same-event member FK CASCADE; invitation_id UUID with same-event invitation FK deferred NO ACTION; status enum pending/approved/rejected/withdrawn; requested_at, created_at, updated_at database TIMESTAMPTZ defaults statement_timestamp(); nullable reviewed_at, reviewed_by UUID profiles RESTRICT, internal_note (trimmed 1-1000, no controls except newline/tab/CR), resolution_source; positive version integer default1. Unique(event_id,id) and static partial unique(event_id,member_id) WHERE status=pending. Indexes cover event/status/request ordering, member/invitation FKs and reviewer. Timestamps are finite/ordered. Pending has no review metadata; approved/rejected require reviewer/time/source, withdrawn resolution has no reviewer/note. Source is organiser, individual_invitation or withdrawal, constrained by status.

Membership adds invitation_id with same-event deferred NO ACTION FK, version positive default1 and optional withdrawn_at. Invitations add optional declined_at. Legacy trusted fixtures may retain unknown historical timestamps; no backfill invents claim/decline/withdrawal times. New public operations always record their actual times. Request/member parity has deferred constraint triggers; owner membership invariants and original capacity triggers remain. No gifting, assignment, notification or context table is introduced.

All join_requests table privileges are revoked from anon/authenticated/service_role, RLS enabled with active owner policy as defence in depth. Existing member/event raw writes remain prohibited; newly added fields have no ordinary direct read grants. Filtered RPCs expose own applicant outcomes or controlling-owner review data, never a public table read. New functions are postgres-owned SECURITY DEFINER with empty search_path, qualified objects and restricted authenticated-only EXECUTE; private identity, summary, token and trigger helpers have no client EXECUTE.

Actual RPCs: invitation_registration_context(p_token); accept_event_invitation(p_token,p_display_name,p_expected_version); decline_event_invitation(p_token); event_join_requests(p_event_id); review_join_request(p_request_id,p_expected_version,p_expected_event_version,p_decision,p_note?); withdraw_event_membership(p_member_id,p_expected_version,p_expected_event_version); participant_workspace(p_event_id?); my_event_summaries(). The three token RPCs validate canonical43-character base64url/32-byte secret proof and compare SHA256 internally. The stored digest itself is not accepted. Trusted identity is auth.uid plus current active profile and auth.users.email/email_confirmed_at for registration; no submitted identity/contact or metadata grants authority.

New accepted general/open memberships have approval=not_required; general/approval-required memberships are accepted+pending with one pending request, no occupied place. Verified individual email registers accepted+not_required and consumes only on success. If a pending general applicant claims a valid individual email selection, the same member becomes not_required, the original request resolves approved with source individual_invitation and the selecting owner attribution, and the member points to the claimed invitation. This is prior selection, not a fabricated manual review; original request invitation remains historical. Already registered recipients recover their existing member without consuming another individual link. Rejected/withdrawn/removed members recover terminal history without reinstatement.

Approval/rejection require pending request/member, active controlling owner, request/event versions and pre-draw open/closed lifecycle. Approval also verifies current applicant eligibility and capacity. Closure, passed deadline or reusable invitation revocation does not invalidate an already submitted request. Reject cannot remove accepted participants. Exact same decision/version/note retries are safe; conflicting/stale decisions fail. Withdrawal is own non-organiser accepted/pending membership only in open/closed pre-draw states, updates pending request to withdrawn, preserves approved request history and releases capacity. Owner participation remains the existing settings operation. All meaningful registration/review/withdrawal changes increment event.version once; member/request versions track their own changes. Decline changes invitation version/time only and reserves nothing.

## Task 3.6 actual schema refinement

Applied locally: `20261205093130_membership_management.sql`, after the ten preserved migrations including `20261205015831_registration_secret_proof.sql`. Generated types came from the actual schema; no primary reset, existing migration modification or business table was added. Six public RLS tables remain: profiles(9 columns), contact_preferences(10), events(35), event_members(19), invitations(23), join_requests(14).

- event_members.registration_history: non-null JSONB array, default []; explicit completed-round snapshots only. Append-only trigger permits one exact old-state snapshot only during non-owner terminal-to-accepted/not_required transition. Prior snapshots cannot be erased or rewritten. Current round = array length + 1; current member remains authoritative and unique per event/account.
- join_requests.registration_round: positive integer, default 1. Deferred consistency enforces current-round member/request parity, rejects future rounds and historical pending requests, while allowing preserved terminal decisions from earlier rounds.
- invitations.rejoining_member_id plus rejoining_from_version: both null or a positive version plus same-event member reference; individual/copy only. Individual target is exactly one of phone, email or bound member. Active partial unique index prevents two active authorisations for the same member/event. Restrictive/deferred NO ACTION reference preserves shared history and permits scoped event-cascade cleanup.
- New authenticated RPCs: membership_management(uuid), remove_event_participant(uuid,integer,integer,text), authorise_member_rejoining(uuid,integer,integer,uuid,integer DEFAULT 7), accept_member_rejoining(uuid,integer,integer,text). All normal authority derives from Auth identity; no submitted organiser/user ID is trusted.

Owner-only management includes private reasons and snapshots; participant history removes removal_reason and invitation_id. Existing raw safe column grants/RLS remain; ordinary raw history reads/writes and raw invitation/request access are denied. Existing service_role read-only events/members inspection remains trusted; it cannot execute normal mutation RPCs. All new SECURITY DEFINER entry points are postgres-owned, use empty search_path and restricted authenticated EXECUTE. No audit-log platform is claimed. See [SPRINT_3_SUMMARY.md](SPRINT_3_SUMMARY.md) and API_SPEC.md for transitions, privileges and receipt/version policy.

## Task 4.1 actual gifting database foundation

Current schema has eight public RLS tables. Three CLI-generated local migrations follow the eleven unchanged Sprint 3 migrations: `20261205104205_gifting_profile_foundation.sql`, `20261205105308_gifting_input_hardening.sql`, `20261205110456_gifting_save_type_clarity.sql`. The latter two preserve applied history while tightening URL validation/maintenance locking and satisfying strict SQL lint. No primary reset or assignment/media/audit table was added.

`gift_profiles` has 18 columns: id UUID PK; event_id UUID events CASCADE; member_id UUID UNIQUE with (event_id,member_id) FK to event_members(event_id,id) CASCADE; nullable gift_preference_mode enum wishlist/surprise; favourite_colours text[] NOT NULL DEFAULT {}; nullable hobbies, favourite_brands, clothing_size, shoe_size, gifts_to_avoid, gift_restrictions, personal_note; nullable completed_at timestamptz and confirmed_epoch bigint as a pair; positive version int default1; private save_receipt JSONB; database-managed created_at/updated_at timestamptz. Unique(event_id,id) also indexes event FK/cascade lookups. Ownership/creation identity is immutable.

`wishlist_items` has eight columns: id UUID PK, gift_profile_id UUID FK gift_profiles CASCADE, item_name text NOT NULL, optional description/product_url, display_order int1-4, database-managed created_at/updated_at. DEFERRABLE INITIALLY DEFERRED UNIQUE(gift_profile_id,display_order) enforces four slots and supports swaps without changing item IDs. All rows are active suggestions; there is no hidden soft-delete list. Composite member FK prevents cross-event profiles. Deferred profile/item triggers enforce zero items for null/surprise mode and structural validity whenever completed_at exists. Parent-event lock triggers protect trusted direct maintenance as well as ordinary RPC event-first locking.

Limits (Unicode characters except canonical ASCII URLs): item120, description500, URL2048, at most10 colours of40 each, hobbies500, brands300, clothing80, shoes80, avoid500, restrictions500, note1000. Meaningful names/colours cannot be blank; optional blank text becomes null. Multiline text permits newline/tab/CR; names/sizes/colours reject controls. URLs require canonical ordinary HTTP(S), no credentials, controls/backslashes/encoded controls/malformed percent escapes; application WHATWG normalisation supports international host/path input. No URL is fetched.

`event_members.gifting_epoch` is a protected positive bigint default1. Its trigger advances only when accepted gift-participation eligibility changes. An old completed timestamp survives as history but cannot confer readiness unless confirmed_epoch matches the current epoch. Profiles/items survive withdrawal/removal/non-participation, remain inaccessible while ineligible, and need explicit fresh confirmation after rejoining/owner participation resumes. Current account inactivity also excludes readiness; reactivation without a new membership period retains that period's confirmation.

Normal roles have no raw table or column privileges, including service_role. Owner-only RLS SELECT policies are defence in depth; authenticated reads/writes use three filtered RPCs. Only my_gift_profile, save_my_gift_profile and event_gifting_completion are new public RPCs. Private helpers/trigger functions are denied except the authenticated policy predicates; no private schema USAGE is added. Full exact schema/constraints/privilege/retry/version contracts are in [TASK_4_1_REPORT.md](TASK_4_1_REPORT.md).

## Task 4.2 unchanged gifting persistence

The participant interface reuses the fourteen applied migrations and existing gift_profiles/wishlist_items schema, own-profile RPC and atomic save. No migration or generated-type change is required. Full snapshots preserve server item IDs and positions, omit deleted IDs and omit temporary client render keys for new items. All optional fields are submitted even when their section is collapsed. Database versions, participation epoch, last-save receipt, protected completion timestamps, RLS/ACLs and restrictive retention FKs remain unchanged. Optional HTTP intent-binding headers are checked before the same authenticated save RPC; they are not new database ownership or epoch fields. See TASK_4_2_REPORT.md.

## Task 4.3 authoritative readiness projection

The fifteenth migration, 20261205140423_event_preliminary_readiness.sql, adds only public.event_draw_readiness(uuid). No prior migration, table, column, constraint, RLS policy or raw table grant changes. Generated types come from the actual local schema. Function ownership is postgres; STABLE SECURITY DEFINER with search_path=''; PUBLIC/anon/service_role/Auth admin execution is explicitly revoked and only authenticated execution granted, with internal active-owner checks. Existing legacy completion results remain active-only and backward compatible.

Roster = event_members where event_id matches, is_participant, membership_status=accepted, approval_status in(approved,not_required), irrespective of account status. It agrees with private.occupied_event_places and retains ineligible accounts as blockers. Current-round pending join_requests are counted separately. Owner role/participation parity and capacity3-50 are checked defensively. Gifting confirmation uses completed_at plus confirmed_epoch=gifting_epoch plus private.gifting_structure_valid, not a timestamp alone.

Account eligibility requires profiles.account_status=active, current nonblank auth.users.email and email_confirmed_at, no deleted_at, no active banned_until and no anonymous Auth account. Notification contacts and user metadata grant nothing; phone-only verification is not sufficient under the current email-only implementation. Only generic eligibility flags leave the function. Raw profile confirmation counts remain separate from eligible_count. Open/closed lifecycle may be preliminarily ready; draft returns a conflict and cancelled/post-draw records produce an unavailable read-only projection. There is no durable first-draw reference/table yet; future draw state/history must be introduced and validated in Sprint5.

One calling-statement snapshot covers roster, Auth/profile state, confirmations, requests, capacity and event data. Ordinary reads take no exclusive row lock and make no writes. Future draw validation cannot rely solely on event.version. Exact response/SQL tests and maximum50-member fixtures are documented in TASK_4_3_REPORT.md and SPRINT_4_SUMMARY.md.
