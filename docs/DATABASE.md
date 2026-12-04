# Database specification

## Implemented identity schema — Task 2.2, 4 December 2026

Only `public.profiles` and `public.contact_preferences` are implemented. The other tables below remain logical proposals. The executable source is [20261204154846_identity_foundation.sql](../supabase/migrations/20261204154846_identity_foundation.sql), created/applied with the pinned local Supabase CLI. Generated TypeScript types come from the actual migrated `public` schema.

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

## Remaining logical specification (future tables are not executable migrations)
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
