# API contracts (proposed)

## Task 6.1 actual messaging API

Six operations: GET /api/v1/events/:id/conversations; POST /api/v1/events/:id/conversations/:perspective/messages; GET/POST /api/v1/conversations/:id/messages; POST /api/v1/conversations/:id/read; POST /api/v1/messages/:id/report. Initialisation is first-send only; no arbitrary partner-selection or generic room-creation endpoint exists.

Required X-AnyGift-Member/Period intent is bound to current Auth identity; X-AnyGift-Draw is also required for active operations. Discovery before draw may omit draw context. Sends accept exactly client_message_id/content; read accepts position as a decimal string; report accepts reason/optional explanation. History accepts before or after, and limit default30/max50. Bodies are bounded, strict UTF-8/Unicode validated, origin-protected for mutations, private/no-store and return existing envelopes with generic400/401/403/404/409/429/503 errors.

Message DTO: id,position,direction,sender_label,content,created_at,state only. Relative labels never identify an incoming giver; hidden content becomes a safe tombstone. No raw sender/member/user IDs, assignment IDs, other request IDs, contacts, reports or counterparty read receipts are exposed. Exact discovery/send/page/read/report envelopes, arguments, wire caps and recovery semantics are in MESSAGING_ARCHITECTURE.md and TASK_6_1_REPORT.md.

## Task 5.4 actual recipient and administrative API

All new routes use existing versioned envelopes, private/no-store cookies, bounded JSON, exact input allowlists and generic errors. Mutations enforce the established same-Origin/Host/protocol/fetch-metadata safeguards. Identity/account access is independently checked; PostgreSQL derives authority and revalidates the live session. No service-role application client is used.

| Method/path | Exact request | Successful data |
|---|---|---|
| GET /api/v1/events/:id/my-recipient | No query; X-AnyGift-Member/Period/Draw required | Own context, already revealed recipient name, preferences_available, explicit preferences or null |
| POST /api/v1/events/:id/my-name | X-AnyGift-Member header; display_name, expected_version, expected_event_version | display_name, member_version, event_version |
| POST /api/v1/events/:id/draw/admin-reveal/request | confirmed:true | challenge_id, challenge_expires_at |
| POST /api/v1/events/:id/draw/admin-reveal/verify | challenge_id, six-digit code | authorization_id, expires_at; genuine replacement session only in SSR cookies |
| POST /api/v1/events/:id/draw/admin-reveal | authorization_id, confirmed:true | event_id, draw_version, disclosed_at, assignments[{row,recipient_row,giver_display_name,recipient_display_name}] |
| POST /api/v1/events/:id/draw/admin-reveal/cancel | challenge_id | cancelled:true |

Recipient preferences contain mode, ordered wishlist names/descriptions/safe HTTP(S) URLs, colours, hobbies, brands, clothing/shoe sizes, avoid/restrictions/note. No profile/item/assignment/Auth identities, receipts, incoming giver or other profiles are returned. Existing safe budget/exchange information comes from the independently authorised event workspace. Before personal reveal return unavailable without recipient data; GET never records reveal. Inactive recipients return preferences_available:false and preferences:null without moderation details or mapping changes.

Name length is1-200 Unicode characters, trimmed and without controls; versions are positive int32. Name mutations are own eligible pre-draw only. Recipient/disclosure requests are <=1KiB; name requests <=2KiB. No recipient, giver, owner, destination email, raw session, draw selector or authorization boolean is accepted. Administrative GETs are405. Statuses remain400 invalid input/OTP,401 anonymous,403 inactive/authority/origin, indistinguishable404 inaccessible/missing,409 stale/lifecycle/expired/consumed scope,429 quota/provider cooldown,503 unavailable/unconfirmed. Errors never include SQL/provider secrets. A503 after disclosure may mean successful consumption; there is no mapping recovery endpoint. Requesting a code is one/minute and six/ten minutes per actor, plus existing provider limits.

Internal arm/authorize RPC HMAC envelopes are server-only contracts, never frontend input/output. Existing personal assignment GET also validates a supplied draw-context header before returning data. Full SQL signatures/provider behavior/locks/rollback/revocation are in TASK_5_4_REPORT.md. Older deferred sections below are historical.

## Task 5.3 actual draw API

- POST `/api/v1/events/:id/draw`: exactly `{expected_event_version,confirmed:true,request_id}`, positive int32/UUID, max1KiB, no query options. Current active verified owner only. Returns the nine-field safe committed receipt (event_id, request_id, draw_version, event_version, participant_count, assignment_count, completed_at, registration_permanently_locked:true, status:draw_completed). GET405. Successful same request recovers without computation; different content/key conflict or already-drawn is409. No client candidate/roster/seed/algorithm/worker/owner fields.
- GET `/api/v1/events/:id/draw/assignment`: own waiting/ready/revealed/unavailable state; own member_id/epoch, opaque draw_context and draw_version/time. Before explicit reveal no recipient or assignment identifier is present. Already revealed own retrieval additionally contains only recipient_display_name. Optional X-AnyGift-Member/Period bind old-tab intent; no query selectors.
- POST `/api/v1/events/:id/draw/reveal`: exactly `{}`, max256bytes; required X-AnyGift-Member, X-AnyGift-Period and X-AnyGift-Draw intent headers. The database derives the actual giver from Auth, verifies active participation/draw/epoch and records only first revealed_at. Repeat returns the same own recipient/time. GET405.

All retain cookie-preserving private/no-store, current identity/status checks, exact same-origin/CSRF mutation safeguards, allowlists/bounds and generic400/401/403/404/409/429/503 errors. Unrelated/missing events are indistinguishable; unrelated reveal is denied before event locking. IMPOSSIBLE differs from SEARCH_LIMIT_REACHED. Internal HMAC envelopes never become normal HTTP contracts. SQL RPC signatures, full receipt/idempotency/error semantics and stale-session handling are in TASK_5_3_REPORT.md. Earlier unavailable-draw contracts below are historical.

## Task 5.2 matching API

Actual new routes are GET/POST `/api/v1/events/:id/exclusions` and POST `/api/v1/events/:id/draw/feasibility`. There is no DELETE-by-ID route: removals use the same coherent protected configuration POST. No operational draw/commit/reveal endpoint exists; POST `/api/v1/events/:id/draw` remains404.

GET exclusions optionally accepts only `after=<UUID>`. Its owner-only private/no-store data contains event_id, event_version, event_status, measured_at, editable, registered_count, applicable_exclusion_count, input_context, preliminary_ready, members[{member_id,display_name,is_organiser}], exclusions[{id,giver_member_id,recipient_member_id,giver_name,recipient_name,applicable,created_at}], has_more and next_cursor. A page is at most50 rows; refresh returns the first page. Cancelled/post-draw data is read-only. Drafts are unavailable.

POST exclusions requires exactly `{expected_version,giver_member_id,recipient_member_id,mutual,action}` with action add/remove, boolean mutual, canonical different membership IDs and positive int32 expected_version. Maximum2KiB. An add requires current registered endpoints; a removal may target retained inactive ones. The reply is fresh first-page configuration plus changed_count. Mutual operations affect up to two directions once; duplicates/no-op changes accurately report zero or one missing direction and preserve version when nothing changed. Meaningful changes increment event version once. Stale/lost-response retries require explicit refresh; no silent overwrite.

POST feasibility accepts exactly `{}`, no query execution options, maximum256 bytes. It independently authenticates/authorises, retrieves the authoritative coherent roster/exclusions and computes outside the DB transaction. Data has exactly event_id, event_version, input_context, checked_at, participant_count, exclusion_count, outcome, diagnostic, draw_committed:false. Outcomes: FEASIBLE, IMPOSSIBLE, SEARCH_LIMIT_REACHED, INSUFFICIENT_PARTICIPANTS. Diagnostics are safe codes explained in MATCHING_ENGINE.md. No candidate/partial edges, seed, random/exact execution metrics or commit capability is returned. GET is405. Invalid/internal authoritative execution yields503, not a mathematical conclusion.

Both state-changing operations retain same-origin Origin/Host/protocol/fetch-metadata safeguards, bounded JSON, safe generic errors and refreshed SSR cookies. Statuses:400 input,401 anonymous,403 inactive/origin,404 missing/other-owner,409 lifecycle/version,429 CPU/rate limits with Retry-After60,503 unavailable. The process-local computation quota is six/account/minute with at most two workers and no unbounded queue. Insufficient roster responses skip worker CPU quota. Production distributed request/abuse controls remain future work.

RPCs: event_matching_configuration(p_event_id uuid,p_after uuid default null), change_matching_exclusions(p_event_id uuid,p_expected_version integer,p_giver_member_id uuid,p_recipient_member_id uuid,p_mutual boolean,p_action text). Both derive owner authority from Auth/current profile; no client owner parameter exists. The raw owner snapshot includes internal roster epochs/applicable edges for the server, deliberately omitted from HTTP/SSR props. Prior readiness still reports matching_feasibility:not_evaluated because that RPC performs no matching calculation. Explicit feasibility is separate and never authorises a draw.


## Task 5.1 confidentiality contracts

No draw initiation, candidate commit, personal reveal, organiser reveal, repair or reset endpoint/RPC is added. POST `/api/v1/events/:id/draw` remains unavailable. The existing GET `/api/v1/events/:id/draw/readiness` preserves its Task4.3 response exactly, including `matching_feasibility: not_evaluated`; readiness_available additionally requires no durable first draw. It exposes no draw IDs, mapping IDs, algorithm metadata, reasons or recipient association.

Existing My Events/event workspace, People, participant workspace, own gifting and public invitation projections remain explicit. Protected `events.active_draw_id`, `first_draw_id`, `first_draw_at` are not public response fields and are not selectable through ordinary REST, including service-role API clients. Public schema types do not grant access. `private.draw_runs`, `draw_members`, `assignments` are not exposed REST schemas and have no client grants. Private validators/trigger helpers are not callable RPCs. Post-draw own gifting retrieval retains its existing unavailable response; no recipient-profile selector was added. All private HTTP responses retain no-store behavior.

Future safe operation receipts and explicitly authorised reveal contracts are proposals in DRAW_TRANSACTION_DESIGN.md; they are not available API contracts.


> Current matching milestone: [TASK_5_2_REPORT.md](TASK_5_2_REPORT.md); future operations: [DRAW_TRANSACTION_DESIGN.md](DRAW_TRANSACTION_DESIGN.md). Existing gifting/UI contract: [SPRINT_4_SUMMARY.md](SPRINT_4_SUMMARY.md). Earlier milestone sections and proposals are historical; current implemented sections take precedence.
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

## Task 3.4 invitation contracts

Owner APIs use the existing {success:true,data} / {success:false,error:{code,message}} envelope, private/no-store responses, refreshed cookies, verified identity/current active profile and same-origin JSON for changes. Bodies are capped at 4 KiB. Unknown/protected fields fail; UUIDs and positive PostgreSQL versions are validated. No service-role client.

| Method and path | Input | Result |
|---|---|---|
| GET /api/v1/events/:id/invitations | optional ?request_id=UUID only | 200 safe owner metadata array, including contacts; no hashes/raw links/actor IDs |
| POST /api/v1/events/:id/invitations | {request_id,expected_event_version,config} | 201 first issuance; 200 replay; {invitation,link:string or null,replayed} |
| POST /api/v1/invitations/:id/revoke | {expected_version,confirmed:true} | 200 committed/retried safe invitation metadata |
| POST /api/v1/invitations/:id/regenerate | {request_id,event_id,expected_event_version,expected_version,expiry_days,confirmed:true} | 200 new issuance or metadata-only replay |

Creation config keys: invitation_type general/individual, invitee_name nullable max200, invitee_phone nullable validated E.164, invitee_email nullable canonical address, delivery_channel copy/manual_whatsapp/manual_email, expiry_days integer1-90. General has no name/contact; individual exactly one contact; sharing channel must fit that target. Email trims/lowercases the complete address and preserves dots/+aliases. Phone accepts a national form in the browser with selected country; API normalises international input. Name trimmed and controls rejected. No actor/token/hash/status/version/timestamp assignment accepted.

Invitation metadata: id,event_id,invitation_type,invitee_name,invitee_phone,invitee_email,delivery_channel,status,effective_status,expires_at,revoked_at,created_at,updated_at,version,replaces_invitation_id. Stored and effective status are separate. Error statuses: invalid400, unauthenticated401, inactive/origin403, unavailable owner target404, version/request40001 ->409 VERSION_CONFLICT, lifecycle/general/quota55000 or23505 ->409 STATE_CONFLICT, generic infrastructure503 UNAVAILABLE. No SQL errors are exposed. A retry must preserve the original canonical config/request_id; a replay cannot return the original link.

Public preview is server-rendered /join/[token], with no separate public HTTP API. preview_invitation(p_token_hash text) accepts one lowercase64hex digest; the app first validates a canonical43character base64url secret and hashes it server-side. Public states: valid, expired, revoked, unavailable, invalid; the server can also return throttled. Unknown/invalid/unavailable pages use generic wording. Only a valid preview includes event:{name,theme,description,exchange_date,exchange_time,exchange_at,timezone,budget_type,budget_min,budget_max,currency,registration_mode,registration_deadline}. Exact budgets remain strings. No event/invitation/account IDs, contacts, roster, private venue, instructions, notes or hashes. No Accept/Decline endpoint.

Owner routes: /events/[eventId]/people (Participants), /people/invitations, /people/requests (explicit future-feature page). Literal nested return destinations are allowlisted. Public token pages are no-store/noindex/no-referrer and intentionally skip signed-in account personalisation; normal authenticated appearance is unchanged.

## Task 3.5 actual registration API

All responses use the established success/data or success:false/error:{code,message} envelope, private/no-store and preserved SSR cookies. Mutations require same-origin JSON and explicit confirmed:true for registration/decline/review/withdrawal. Normal bodies <=4KiB; context body <=256bytes. IDs/versions/field allowlists are server-validated; no owner/user/roles/status assignment accepted. Errors never contain raw SQL, target contacts, private notes or secrets.

| Endpoint | Input / behaviour |
|---|---|
| POST /api/v1/join/context | {token}; canonical original secret, creates encrypted15-minute HttpOnly cookie; destination /join/continue only; no membership mutation |
| POST /api/v1/join/accept | {context_id,display_name,expected_version,confirmed:true}; context fingerprint must match current cookie; returns committed/recovered own Registration |
| POST /api/v1/join/decline | {context_id,confirmed:true}; verified email target formal decline, or general dismissal; no member creation |
| GET /api/v1/events/:id/requests | owner-only actual request array, including internal_note; no Auth IDs/target contacts |
| POST /api/v1/requests/:id/approve | {expected_version,expected_event_version,note?,confirmed:true}; request ID makes review association explicit |
| POST /api/v1/requests/:id/reject | same body; only pending requests, not registered participant removal |
| POST /api/v1/members/:id/withdraw | {expected_version,expected_event_version,confirmed:true}; current own non-organiser member |

The proposed token-bearing accept/decline paths are intentionally replaced with constant endpoints plus protected cookie context, avoiding secrets in additional URLs. Review uses the request ID rather than a member-only URL to bind the exact historical application. Sign-in next is exactly /join/continue, never a raw token path. A non-secret ciphertext fingerprint is supplied only in the POST body to reject stale-tab context replacement. Public /join/[token] GET never mutates membership/invitations.

Registration result: {event,event_version,is_organiser,membership:{id,display_name,membership_status,approval_status,is_participant,version,withdrawn_at},request:{id,status,requested_at,reviewed_at,version,resolution_source}|null}. Accepted members receive the existing safe event summary; pending/terminal members receive the original public event field allowlist plus own event ID/lifecycle, with no venue/instructions/administrative fields. event_version is optimistic transaction metadata. No private note/reviewer/Auth IDs are returned to applicants. Owner request DTO: id,event_id,member_id,display_name,membership_status,approval_status,status,requested_at,reviewed_at,internal_note,resolution_source,version,source.

Errors: AUTH_REQUIRED401; ACCESS_DENIED/ORIGIN_REJECTED403; CONTACT_VERIFICATION_REQUIRED403 (including unsupported phone verification); INVITATION_IDENTITY_MISMATCH403 without target disclosure; NOT_FOUND404 for unavailable owner targets; INVALID_INPUT/CONFIRMATION_REQUIRED400; CONTEXT_EXPIRED/CONTEXT_CHANGED, VERSION_CONFLICT, INVITATION_UNAVAILABLE, INVALID_MEMBERSHIP_TRANSITION, EVENT_FULL, REGISTRATION_CLOSED, APPLICANT_INELIGIBLE409; UNAVAILABLE503 for uncertain infrastructure. Context attempts use bounded per-process throttling and429/Retry-After. Existing membership/pending outcomes use idempotent200, not fabricated success or new records.

Participant routes: /events/[eventId]/participant (Home), /gifting, /chats, /profile. The last three are honest future pages, independently authorised. Owner Requests replaces the placeholder. My Events includes actual pending/rejected/withdrawn history with limited participant destinations, deduplicating dual roles. Organiser/participant switching changes navigation only. Existing organiser/event APIs and confirmed-member RLS remain unchanged.

Invitation account switching preserves the encrypted context through /auth/sign-out?next=invitation and redirects to the fixed /sign-in?next=%2Fjoin%2Fcontinue destination. The flag accepts no caller URL; normal sign-out behaviour is unchanged.

On the no-referrer continuation page, invitation sign-out uses same-origin JSON fetch (native navigation forms can send Origin:null). The handler returns its fixed destination for this exact JSON flow; the original form303 behaviour is preserved. Origin checks are not weakened.

## Task 3.6 membership HTTP contracts

All new routes use verified active-account SSR sessions, private/no-store responses and `{success:true,data:...}` / `{success:false,error:{code,message}}` envelopes. State-changing requests require same-origin JSON, explicit confirmed:true, exact allowed keys and at most 4 KiB. UUIDs and positive 32-bit integer versions are validated. No owner ID, Auth ID, role flag, lifecycle field, history or timestamp can be supplied.

| Method / endpoint | Request | Safe result |
|---|---|---|
| GET /api/v1/events/:id/membership-management | No body; controlling owner only | Array of member id/version/round, removed_at/private removal_reason, completed-round history and latest safe rejoining metadata; no Auth IDs/contact/hash/token |
| POST /api/v1/members/:id/remove | expected_version (member), expected_event_version, reason (trimmed 1-1000 characters), confirmed:true | Committed safe participant summary; already-identical removal recovers current outcome |
| POST /api/v1/members/:id/rejoining | expected_version (member), expected_event_version, request_id (stable UUID), optional expiry_days 1-90 (default 7), confirmed:true | Safe id/version/status/expires_at/from_version/availability; no bearer link or token; exact key/config retry recovers original grant |
| POST /api/v1/rejoining/:id/accept | expected_version (member), expected_event_version, display_name (1-200 nonblank Unicode characters, no controls), confirmed:true | Committed own participant summary with reused membership, current round, sanitised prior history and actual lifecycle; claimed self-retry recovers current outcome |
| POST /api/v1/invitations/:id/revoke | Existing expected_version (invitation), confirmed:true | Existing safe revoked metadata; owner control also covers bound opportunities |

Errors retain AUTH_REQUIRED401; ACCESS_DENIED/ORIGIN_REJECTED403; CONTACT_VERIFICATION_REQUIRED403; indistinguishable NOT_FOUND404 for absent/non-owned targets; INVALID_INPUT400; VERSION_CONFLICT409; INVALID_MEMBERSHIP_TRANSITION, EVENT_FULL, REGISTRATION_CLOSED, INVITATION_UNAVAILABLE, APPLICANT_INELIGIBLE409; UNAVAILABLE503. Authorisation active-slot/quota conflicts use STATE_CONFLICT409. No SQL message, private reason or target identity is included in errors. Normal APIs never use service-role clients. RPCs independently enforce ownership/state/version/capacity against direct REST callers.

Participant summaries add membership.round, history, latest own rejoining metadata and request.registration_round/is_current. Owner Requests adds the request round/current marker. Shareable Invitations excludes bound opportunities; ordinary token preview/claim/decline/regeneration cannot operate on them. Public GET and authentication still create no membership. [SPRINT_3_SUMMARY.md](SPRINT_3_SUMMARY.md) inventories all implemented endpoints and lifecycle rules.

## Task 4.1 event-specific gifting API

These endpoints are distinct from /api/account/profile. GET /api/v1/events/:id/my-profile retrieves the current eligible participant's own data, deriving membership from Auth identity/event. Absent profile returns200 state:not_started, profile:null, wishlist_items:[], without an insert. Other-account/absent membership/unavailable read returns indistinguishable404. GET /api/v1/events/:id/gifting-completion requires active controlling owner and published pre-draw lifecycle; it returns only event_id, event_version, participants[{member_id,state}], counts{not_started,incomplete,complete}. Rows include current accepted active gift participants only; no mode, wishes, profile IDs, sizes, restrictions or notes.

PUT /api/v1/events/:id/my-profile accepts exactly `{expected_version,expected_event_version,request_id,config,complete,discard_wishlist}`. Versions are positive32-bit integers except profile version0 means not started. request_id is a stable UUID. complete/discard_wishlist are required booleans. The endpoint uses same-origin/CSRF checks, a64KiB JSON limit, active session enforcement and a public-key SSR client. No normal service-role client exists.

Config is a complete replacement snapshot with only gift_preference_mode (null/wishlist/surprise), favourite_colours[], hobbies, favourite_brands, clothing_size, shoe_size, gifts_to_avoid, gift_restrictions, personal_note and wishlist_items[]. Missing optional text becomes null and missing arrays become empty. Each item allows id? (existing owned item only), item_name, description?, product_url?, display_order1-4. Omitting an existing item ID removes that item; omit id for a new suggestion. Carry returned IDs forward for editing/reordering/no-ops. Protected ownership/event/member/timestamp/version/receipt fields are rejected. Wishlist -> Surprise me with prior items requires explicit discard:true; in this HTTP contract the field is named discard_wishlist, mapped to RPC p_discard_wishlist.

Response `{success:true,data:{event_id,event_version,member_id,participation_epoch,state,requires_confirmation,profile,wishlist_items}}` includes only own safe preferences/version/times and ordered item IDs/details/times. No save receipt, Auth ID or privileged data is returned. Use authoritative state/requires_confirmation, not completed_at alone: old timestamps may be retained across a participation-period change. All private responses are private/no-store and retain SSR refresh cookies.

Errors: AUTH_REQUIRED401, ACCESS_DENIED/ORIGIN_REJECTED403, NOT_FOUND404, INVALID_INPUT400, VERSION_CONFLICT409, GIFTING_UNAVAILABLE409 for unavailable save/owner-indicator lifecycle, WISHLIST_DISCARD_REQUIRED409, UNAVAILABLE503 for uncertain infrastructure. Errors do not echo input URLs/preferences/SQL messages. Retry uncertain saves with the same request UUID/body; after another meaningful save or a conflict, fetch current state and explicitly resolve. No recipient/giver retrieval endpoint exists. Normal save RPC is save_my_gift_profile(event_id,expected_profile_version,expected_event_version,request_uuid,config,complete=false,discard=false); read RPCs are my_gift_profile(event_id) and event_gifting_completion(event_id). See [TASK_4_1_REPORT.md](TASK_4_1_REPORT.md) for limits and exact retry/lifecycle semantics.

## Task 4.2 browser save-intent binding

Existing GET/PUT /api/v1/events/:id/my-profile, response envelopes, exact PUT body fields, RPC signature and owner indicators remain unchanged. The browser additionally sends X-AnyGift-Member (its original member UUID) and X-AnyGift-Period (positive safe-integer participation_epoch) on PUT. They are optional for backward compatibility; if either is present both must be valid. The authenticated server reads the current own-profile RPC before saving and rejects a different member with409 GIFTING_CONTEXT_CHANGED, or changed epoch with409 GIFTING_PERIOD_CHANGED. Invalid paired headers return400 INVALID_INPUT. Neither header grants permission or supplies authoritative ownership; normal RPC Auth/RLS/lifecycle/version checks remain decisive.

This small HTTP guard prevents a form from outliving a same-browser account switch and accidentally saving the old account's local preferences into the new account's otherwise-authorised profile. The UI freezes and reuses the same headers with an uncertain request. Context-change errors clear private input and replace the authorised document; period-change errors require reviewing current state, with no destructive automatic retry. Existing callers omitting both headers retain their own-account API contract. Same-origin JSON/no-store/error redaction/cookie handling are unchanged. No endpoint or SQL migration was added.

## Task 4.3 preliminary readiness API

GET /api/v1/events/:id/draw/readiness calls event_draw_readiness(p_event_id uuid) with the current authenticated SSR client. Active controlling-owner authority is independently enforced by SQL. Normal participants/other owners get indistinguishable404 NOT_FOUND for absent or unauthorised events; anonymous401 AUTH_REQUIRED, inactive403 ACCESS_DENIED, malformed IDs404, owned drafts409 READINESS_UNAVAILABLE, infrastructure failures503 UNAVAILABLE. Cancelled/post-draw owners may read an unavailable projection. Unsupported mutation methods return405; no draw initiation endpoint exists. Responses are private/no-store, retain refresh cookies and expose no SQL errors or privileged credentials.

Success envelope: {success:true,data:Readiness}. Exact data fields: event_id UUID; event_version integer; event_status string; measured_at timestamp; readiness_available boolean; registration_availability available/full/deadline_passed/not_open; participant_limit; occupied_places; registered_count; eligible_account_count; eligible_count; account_issue_count; gifting_counts{not_started,incomplete,complete,confirmation_required}; pending_request_count; organiser_consistent boolean; capacity_valid boolean; preliminary_ready boolean; blockers string[]; matching_feasibility:'not_evaluated'; participants[].

Each participant contains exactly member_id, display_name|null, is_organiser, gifting_state(not_started/incomplete/complete/confirmation_required), account_eligible boolean, state(gifting_state or generic account_issue), preliminarily_eligible boolean. Raw gifting counts include structurally confirmed profiles even when their accounts are currently ineligible; eligible_count requires both. Percent is displayed as eligible_count/registered_count*100 (zero for an empty roster). Pending requests are separate from this denominator.

Blocker codes: LIFECYCLE_UNAVAILABLE, MINIMUM_PARTICIPANTS, INVALID_CAPACITY, CAPACITY_EXCEEDED, ROSTER_INCONSISTENT, ORGANISER_INCONSISTENT, ACCOUNT_ELIGIBILITY, GIFTING_NOT_STARTED, GIFTING_INCOMPLETE, CONFIRMATION_REQUIRED, PENDING_APPLICATIONS. preliminary_ready is true only when no blocker exists. readiness_available is current supported lifecycle, not full draw readiness. A coherent earlier or later committed snapshot is valid during concurrent writes. measured_at/event_version do not certify that trusted account moderation is unchanged.

No mode, wishes, product URLs, colours, sizes, restrictions, private notes, profile IDs/receipts, raw Auth IDs, contact details or moderation reasons are returned. Existing own-profile GET/PUT and legacy completion GET contracts remain unchanged. See SPRINT_4_SUMMARY.md and TASK_4_3_REPORT.md for inventory and final verification.
