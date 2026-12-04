# Logical database specification (not executable migrations)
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
