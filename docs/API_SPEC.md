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
