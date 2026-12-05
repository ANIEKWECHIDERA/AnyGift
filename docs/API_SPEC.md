# API contracts (proposed)
Prefix /api/v1. Authenticated server session except safe invitation preview and provider webhooks. Use validated typed inputs, no raw database errors; response {success:true,data:...} or {success:false,error:{code,message,details?}}. Use 400 invalid input, 401 missing auth, 403 denied, 404 inaccessible resource where appropriate, 409 state/version conflict, 429 throttled, 503 temporary failure. Mutating endpoints enforce CSRF/origin protections for cookie sessions, idempotency where consequential. Never trust actor/event role from request body.

| Method/path (relative) | Inputs / result / access |
|---|---|
| POST /events | validated event settings → draft; signed-in |
| GET /events; GET /events/:id | own authorised event summaries/details |
| PATCH /events/:id | settings + expected version; owner |
| POST /events/:id/{publish,close-registration,reopen-registration,cancel,complete,archive} | expected version, reason where applicable; owner, valid transition |
| POST /events/:id/invitations | type,target?,channel,expiry → share link; owner |
| GET /events/:id/invitations | owner only |
| POST /invitations/:id/revoke | owner |
| GET /join/:token | public safe event preview only |
| POST /join/:token/accept | authenticated verified target claim; capacity/approval |
| POST /join/:token/decline | verified individual target; general decline does not revoke link |
| GET /events/:id/members | owner roster, minimal safe data |
| POST /members/:id/{approve,reject,withdraw,remove} | owner except self-withdraw; pre-draw only |
| GET/PUT /events/:id/my-profile | own event profile; PUT validates all items atomically |
| GET /events/:id/my-recipient | giver only after reveal; safe profile |
| PATCH /assignments/:id/progress | active giver; checklist |
| GET /events/:id/draw/readiness | owner; counts/roster, no matches |
| PUT /events/:id/exclusions | owner before draw; versioned directional pairs |
| POST /events/:id/draw | owner; expected_event_version, confirm_registration_lock, confirmed roster; returns draw version/count only |
| POST /events/:id/draw/reveal | active giver; records reveal, returns safe recipient |
| POST /events/:id/draw/admin-reveal | owner, fresh auth, deliberate confirmation, audit; private no-store response |
| POST /events/:id/draw/repair-preview | owner; reason, target, expected version; opaque proposal, impact counts |
| POST /events/:id/draw/repair-confirm | owner, fresh auth, proposal, confirm; new version, no raw matches |
| POST /events/:id/draw/reset | owner, fresh auth, reason, version, confirmation |
| GET /events/:id/conversations | active member; masked labels; outgoing gated on reveal |
| GET/POST /conversations/:id/messages | authorised endpoints; cursor pagination / content, client_message_id; sanitised message DTO |
| POST /conversations/:id/read | authorised member; read marker |
| POST /messages/:id/report | participant in conversation; reason |
| GET /notifications; POST /notifications/:id/read | own notifications |
| POST /events/:id/announcements | owner; message, quota, consent checks |
| GET/POST /webhooks/whatsapp | verification handshake / signed provider payload |
| POST /webhooks/email | signed provider payload |
| POST /events/:id/exchange/start | owner; valid state |
| POST /events/:id/receipt | recipient; receipt status/note |
| POST /events/:id/identity-reveal | owner, confirmation, enabled, exchange started |
| GET /events/:id/summary | authorised member; reveal only if permitted |

Error codes: AUTH_REQUIRED, ACCESS_DENIED, INVITATION_INVALID, INVITATION_EXPIRED, INVITATION_ALREADY_CLAIMED, EVENT_FULL, REGISTRATION_CLOSED, PROFILE_INCOMPLETE, INSUFFICIENT_PARTICIPANTS, DRAW_ALREADY_COMPLETED, INVALID_ASSIGNMENT, IMPOSSIBLE_MATCHING_RULES, MATCHING_SEARCH_LIMIT_REACHED, EVENT_VERSION_CONFLICT, REAUTHENTICATION_REQUIRED, RATE_LIMIT_EXCEEDED, SERVICE_UNAVAILABLE. Implement Zod or equivalent schemas and contract tests per sprint. Authentication routes use Supabase Auth supported flow; no custom OTP storage.

## Implemented Task 2.3 authentication routes

These local App Router routes are outside the proposed future `/api/v1` domain API and use a deliberately small auth-specific response shape. No future business endpoints are implemented.

| Method/path | Input | Success | Errors |
| --- | --- | --- | --- |
| POST `/auth/request-code` | JSON `{email}` | 200 `{cooldown:60}`; generic request acknowledgement | 400 invalid/origin/body; 429 throttled with Retry-After; 503 safe service failure |
| POST `/auth/verify-code` | JSON `{email,code,next?}`; code is a six-character digit string | 200 `{destination}` plus real session cookies | 400 malformed/invalid/expired/consumed; 429 throttled; 503 service failure |
| POST `/auth/sign-out` | Same-origin HTML form POST; no input | 303 relative Location `/`, cleared cookies; Supabase scope `local` | 403 origin; 503 sign-out service failure |

Request/verify bodies are capped at 2 KiB. JSON error shape is `{error:string}` with no raw provider details. All responses are private/no-store; OTPs are never in URLs. Allowed destinations are exactly `/dashboard` or `/create`; everything else falls back to dashboard. Mutation Origin must match actual HTTP Host and request protocol; forwarded host is ignored.

`/sign-in` is public for email OTP and redirects verified active users to their allowed destination. `/dashboard` and `/create` independently verify Auth identity and active profile; anonymous users go to sign-in with an allowed next path. Restricted/unavailable profiles go to `/account/restricted` and can sign out. `/`, `/join`, `/privacy`, `/terms` remain public. Legal content and event features remain placeholders.

## Implemented Task 2.4 account routes

| Method/path | Body / response | Access |
| --- | --- | --- |
| GET `/dashboard` | My Events, empty state and basic profile prompt | Verified active owner |
| GET `/account/profile` | Own profile form and read-only verified Auth email | Verified active owner |
| GET `/account/settings` | Own appearance, read-only notification status and account/sign-out | Verified active owner |
| PATCH `/api/account/profile` | JSON exactly `{full_name,timezone,preferred_locale}`; 200 `{profile:{full_name,timezone,preferred_locale}}` | Independently verified active owner; ID derived from session |
| GET `/api/account/appearance` | 200 `{theme_preference,owner}`; own ID used only to detect stale cross-tab identity | Verified active owner |
| POST `/api/account/appearance` | JSON exactly `{theme_preference:'system'|'light'|'dark'}`; 200 `{theme_preference}` | Independently verified active owner |

Profile names are optional/null, trimmed, NFC-normalized, <=200 Unicode code points and free of C0/C1 controls. Timezone must be a valid IANA-style identifier/UTC, canonicalized with server Intl, then validated by the existing DB trigger. Only locale en is supported. All three profile fields are required in a save body. Reject any unknown field rather than silently mass-assigning, including IDs, avatar/theme/status/audit/contact/verification/consent fields. Appearance is a separate narrowly scoped operation.

Errors: 400 invalid/origin/unknown fields (profile errors may include `{error,fields}`), 401 missing/invalid identity, 403 missing/inactive profile or denied row update, 503 safe service/database failure. Existing same-origin JSON/2 KiB checks apply. No raw provider/SQL data. All responses are private/no-store. Contact reads have no new public endpoint; Settings reads only the caller's row under RLS and exposes status, not raw contact details. No ordinary contact mutations exist.

The exact authentication return allowlist is now `/dashboard`, `/create`, `/account/profile`, `/account/settings`; other values fall back to dashboard. This explicitly extends the historical Task 2.3 pair. Create/join remain existing previews. No planned `/api/v1` event endpoints were implemented.

## Task 3.1 database RPC contracts (no Next.js event endpoints yet)

| Database RPC | Inputs | Result/access |
| --- | --- | --- |
| create_draft_event | p_creation_key UUID required; p_config JSON object, default {} | One row: event_id, organiser_membership_id, version, status; authenticated active actor owns the draft |
| event_members_for_organiser | p_event_id UUID | Full membership rows for only that active controlling owner's event, including administrative removal_reason |

Available through the existing authenticated local Supabase RPC API. No /api/v1/events, event wizard/list integration, publish/register/approve/invite/draw routes were added. My Events/create/join remain unchanged previews.

Editable configuration keys (19): name, description, theme, cover_image_path, exchange_at, registration_deadline, timezone, location, exchange_type, budget_type, budget_min, budget_max, currency, registration_mode, participant_limit, organiser_participates, anonymous_chat_enabled, identity_reveal_enabled, instructions. Unknown/protected keys fail; owner, member role/approval, lifecycle/version/audit/reveal timestamps and retry hash cannot be supplied. JSON types are strict, defaulted fields cannot be explicit JSON null, dates need ISO 8601 offsets and amounts allow at most two decimals. Nullable optional fields may be omitted/null. Missing config/SQL null means {}; JSON null/non-object fails. Defaults: classic/draft, budget none, open registration, capacity 50, organiser not participating, anonymous-chat setting true and final reveal disabled; name/dates/timezone/type stay null rather than fabricated.

Same owner/key + equivalent normalized initial payload returns the same event/current version/status without rewriting data. Different initial payload fails 23505; another owner can use the same key independently. Safe invalid data returns 22023; inactive/anonymous/unauthorised caller returns 42501. Public RPC execution is authenticated-only, not service_role. Future HTTP adapters must add appropriate origin/abuse protections and safe error mapping; none are pretended present here.

Direct event/member queries require explicit safe columns. RLS restricts owner/confirmed-participant events, own membership or owner roster; raw administrative notes and creation key/hash are denied by column grants. SELECT * is not a supported ordinary projection. No raw writes exist for API roles. The owner roster RPC does not return global profiles or contacts. Unknown/unrelated admin targets receive the same denial.

Malformed RPC UUID/JSON arguments can be rejected by PostgREST before function entry; future HTTP adapters must validate and normalize those transport errors too. Inside the function, configuration data/parse exceptions are sanitized to 22023.

## Implemented Task 3.2 versioned event API

These contracts supersede the proposed event settings/lifecycle rows above for the implemented milestone. All calls require a genuine active account; only organiser-owned events are returned. Responses: `{success:true,data:...}` or `{success:false,error:{code,message,fields?}}`. Private/no-store, no SQL/internal details. Mutations require matching Origin/Host/protocol, JSON and <=16 KiB. The existing auth/account response formats are unchanged.

| Method/path | Body | Result |
| --- | --- | --- |
| POST `/api/v1/events` | `{creation_key: UUID}` only | 201 `{event_id,organiser_membership_id,version,status}` from existing atomic draft RPC; safe identical retry |
| GET `/api/v1/events` | none | 200 safe owner summary array, newest first; no fabricated counts |
| GET `/api/v1/events/:id` | none | 200 one safe owner summary |
| PATCH `/api/v1/events/:id` | `{expected_version: integer,config: editable patch}` | 200 saved summary; strict server and SQL validation of full merged result |
| POST `/api/v1/events/:id/publish` | `{expected_version: integer}` only | 200 registration_open summary after transaction succeeds, or safe retry result |

Summary fields: id, name, description, theme, status, exchange_date, exchange_time, exchange_at, timezone, exchange_type, location, budget_type, budget_min, budget_max, currency, registration_mode, participant_limit, organiser_participates, registration_deadline, anonymous_chat_enabled, identity_reveal_enabled, instructions, version, created_at, updated_at, published_at. Nullable initial fields remain null. Amounts are decimal strings; date is YYYY-MM-DD; local time HH:mm[:ss]; timestamps explicit-offset ISO instants. Draft patch fields are the configuration fields above excluding id/status/version/protected timestamps; money strings only. Unknown keys, including organiser/member/cover fields, fail.

Errors: 400 INVALID_INPUT (optional field errors), 401 UNAUTHENTICATED, 403 FORBIDDEN/ORIGIN_REJECTED, 404 NOT_FOUND (identical for nonexistent/other owner), 409 VERSION_CONFLICT/LIFECYCLE_CONFLICT, 503 UNAVAILABLE. Version conflict never auto-merges. Publication retry with original immediately-prior version is safe; draft updates after publication fail. No other lifecycle endpoints exist. The initial POST deliberately uses a constant empty configuration; the UI validates minimum details before this call, then saves them with PATCH.

## Implemented Task 3.3 management API

This supersedes the Task 3.2 owner-only GET restriction. Existing creation, draft PATCH and publication contracts remain unchanged. All endpoints independently verify Auth/current active status and appropriate event authority. Same-origin JSON mutations, <=16 KiB, cookie propagation and private/no-store responses remain.

| Method/path | Input | Success/access |
| --- | --- | --- |
| GET /api/v1/events | filter: all, organising, participating or drafts; default all | 200 authorised event-view array, deduplicated; invalid filter 400 |
| GET /api/v1/events/:id | none | 200 owner or confirmed participant view; inaccessible/nonexistent 404 |
| GET /api/v1/events/:id/members | none | 200 safe actual roster, controlling owner only |
| PATCH /api/v1/events/:id/settings | {expected_version,config} | 200 safe summary, only owned open/closed events; original PATCH stays draft-only |
| POST /api/v1/events/:id/close-registration | {expected_version,confirmed:true} | 200 committed/retried close summary |
| POST /api/v1/events/:id/reopen-registration | {expected_version,confirmed:true} | 200 committed/retried reopen summary; invalid/expired dates 400 |
| POST /api/v1/events/:id/cancel | {expected_version,confirmed:true,reason?:string or null} | 200 committed/retried cancellation; nonempty reason required for published event |

Unknown fields fail; reason is allowed only for cancellation. Version is a positive PostgreSQL integer. The settings whitelist is identical to the wizard configuration, never IDs, organiser, status, version assignment, timestamps, reveal/archive/draw references, cover uploads or creation/retry metadata. Reuse all four budget modes, exact decimal strings, NGN/USD/GBP/EUR and optional explicit calendar/instant intent. Full resulting published validity is checked again under the database lock.

GET event views extend the original safe summary with viewer_is_organiser, viewer_is_participant, occupied_places, available_places, server_now, registration_availability (available/not_open/deadline_passed/full), cancelled_at; cancellation_reason exists only for the controlling owner. Mutation summaries retain the original safe summary shape; refresh GET to obtain current management metadata. Member fields: id (membership ID), display_name, is_organiser, is_participant, membership_status, approval_status, joined_at, accepted_at. No user IDs, private notes or contacts.

Errors retain INVALID_INPUT 400, UNAUTHENTICATED 401, FORBIDDEN/ORIGIN_REJECTED 403, NOT_FOUND 404, VERSION_CONFLICT/LIFECYCLE_CONFLICT 409, UNAVAILABLE 503. Participants receive 404 on owner-only targets, just like unrelated accounts; API permission never comes from navigation visibility. Database routines use 42501/P0002/40001/55000/22023 mapped to safe messages, never raw SQL. Cancel/close/reopen exact retries are tied to the protected last-operation receipt. Changing cancellation reason on a lost-response retry conflicts. No permanent deletion/restoration or post-draw management endpoint exists.

Workspace: /events/[eventId] Overview; /people read-only roster; /settings More/settings; /draw and /updates explicitly unavailable. /dashboard?filter=... selects My Events views. Each page independently enforces identity/active status/event authority. Participants get Overview only; direct organiser subpage attempts fail.
