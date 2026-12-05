# Task 3.4 - Invitation management

Date: 5 December 2026 (Africa/Lagos). Local implementation only. Task 3.5 has not started.

## Implementation and actual routes

General reusable invitations and individual phone/email invitations are database-backed in the organiser People workspace. The interface provides validity/channel selection, actual history/status/expiry, immediate copyable links/messages, manual WhatsApp/email composition, confirmed revocation/regeneration and honest saving/failure/retry states. Participants remain read-only; invitation issuance creates no membership and reserves no capacity.

- `/events/[eventId]/people`: retained safe Participants section plus People navigation.
- `/events/[eventId]/people/invitations`: active controlling-organiser management.
- `/events/[eventId]/people/requests`: protected, explicit future-feature page; no requests collected.
- `/join/[token]`: anonymous allowlisted preview or safe invalid/expired/revoked/unavailable state.
- `/join`: public guidance, without a claim/registration flow.
- GET/POST `/api/v1/events/:id/invitations`; POST `/api/v1/invitations/:id/revoke`; POST `/api/v1/invitations/:id/regenerate`. Detailed request/response/error contracts are in API_SPEC.md. No separate public HTTP API was necessary.

Every owner route/API/RPC checks independently. Existing My Events, event creation/resume/publication/settings/lifecycle, account profile/settings, OTP/session/sign-out, appearance and public frontend remain operational in retained regression coverage.

## Actual schema and migration

Applied locally: `20261205002808_invitation_management.sql`. All six prior applied migrations remain byte-for-byte unchanged. No primary reset or remote database operation.

| Column | Actual representation / constraint |
|---|---|
| id | UUID PK, database random default |
| event_id | UUID NOT NULL, events FK CASCADE |
| created_by | UUID NOT NULL, profiles FK RESTRICT; derived authenticated organiser |
| invitation_type | general / individual enum |
| invitee_name | nullable text, trimmed nonempty 1-200 characters without controls |
| invitee_phone | nullable text, international E.164 syntax |
| invitee_email | nullable text, canonical lowercase trimmed dotted-domain syntax, 3-254 characters |
| token_hash | BYTEA NOT NULL, 32-byte SHA-256 digest, UNIQUE |
| delivery_channel | copy / manual_whatsapp / manual_email enum; default copy |
| status | active / revoked / expired / claimed / declined enum; default active |
| expires_at | finite TIMESTAMPTZ, after creation, at most 90 days after creation |
| claimed_by | nullable UUID profiles FK RESTRICT; future individual claim only |
| claimed_at | nullable finite TIMESTAMPTZ, required with future claimed_by/status |
| revoked_at | nullable finite TIMESTAMPTZ, required iff revoked |
| created_at, updated_at | database-managed finite ordered TIMESTAMPTZ |
| version | positive integer, default 1; increments on meaningful invitation state changes |
| request_id | UUID NOT NULL, stable issuance operation identifier |
| request_hash | BYTEA NOT NULL, 32-byte canonical request digest |
| replaces_invitation_id | nullable same-event composite FK to invitations; one successor per predecessor |

General has no target/name. Individual has exactly one phone or email. Claimed/declined are individual-only future states with no exposed claim/decline operation. Target-channel combinations are constrained. No plaintext-token column exists.

Indexes: unique token digest; event/created/id listing; active individual expiry; creator/claimant FK lookups; composite event/id, event/creator/request and event/replacement uniqueness; STATIC partial unique event index for general+stored-active. Replacement FK uses deferred NO ACTION so deleting only fixture-owned events cascades their invitation chains without weakening profile retention. Table RLS is enabled; explicit owner SELECT policy is defence in depth. ALL invitation table privileges are revoked from ordinary anon/authenticated/service roles. Owner data is available only through filtered RPCs.

## Types, limits, expiry and clarification

General links are reusable and default to 30 days. Individual links target one unverified contact and default to 7. Maximum 90 days; UI offers 1/7/30/90, protected RPC accepts integer 1-90. Actual expiry is capped at an earlier event registration deadline. The database clock is authoritative. Reopening does not extend expiry.

The proposed 200-record quota is explicitly interpreted as **200 active, unexpired individual invitations at once**, separate from participant capacity. Expired/revoked records remain in history and do not count. This prevents a lifetime administrative quota from permanently stranding an event. Rotation of an active individual reuses its slot; replacing an expired/revoked one at a full active quota requires revoking another active invitation first. Retention/purge policy and large-history pagination remain deferred.

One effective-active general link per event. Under the event lock, new issuance marks elapsed stored-active generals expired before applying the static unique index; no volatile partial-index predicate. Stored-active can still be effectively expired/unavailable. Issuance/replacement requires open pre-draw registration, a future deadline if provided, and available membership capacity. Draft/closed/cancelled/full/deadline-passed/post-draw states reject issuance. Existing temporarily closed records can become usable after a valid reopen; cancellation makes them unavailable. Revocation remains available when registration is closed/cancelled.

## Tokens, retry and transaction architecture

PostgreSQL pgcrypto generates 32 random bytes, encodes unpadded base64url (43 characters), and stores SHA-256 of that raw encoding. The authenticated issuance response includes the secret once; the server constructs its link from trusted APP_BASE_URL. Browser component memory holds the fresh link/message. It is never persisted in database records, browser localStorage, request receipts, fixtures, analytics or application log calls. No reconstruction/encryption-key infrastructure is introduced.

`issue_event_invitation(event_id,expected_version,request_id,config,replaces_id?,invitation_version?)` locks the active profile FOR SHARE then the controlling-owned event FOR UPDATE. It validates strict editable fields, current event version, fresh DB availability, expiry, target structure and quotas. Ordinary callers cannot choose weak token hashes. Unique event/actor/request plus a SHA-256 canonical config/source digest serialises identical concurrent requests. Exactly one receives a secret; retries receive `{invitation,token:null,replayed:true}`. Conflicting payloads fail 409. Retry lookup is after current authority checks but before stale version/lifecycle checks, so a previously successful request can be acknowledged safely after other event changes.

The API returns `{invitation,link,replayed}` and never token hashes. Session storage contains only request UUID, operation and optional source-invitation UUID; the event UUID is in the storage key. It contains no contacts, form payloads, Auth IDs or secrets. Failed network requests retain their exact in-memory payload/key. Refresh queries metadata by request UUID. A committed request is acknowledged without its lost link; uncommitted/unconfirmed work requires re-entering the same details. Version/request conflicts preserve the key and require explicit reload before a new submission. Storage-disabled issuance is blocked with an explanation so recovery is not silently weakened.

`revoke_event_invitation(invitation_id,expected_version)` checks current owner/status under the same locks, permanently records revoked_at and increments invitation version once; immediate repeats are safe. It never deletes memberships or changes capacity. `issue_event_invitation` with a replacement source atomically revokes the predecessor and inserts a new record/secret; one-child uniqueness plus locks prevents forks. Claimed/declined/already-replaced parents cannot reopen. A failed replacement rolls back predecessor changes. Exact lost-response replacement retry returns metadata only, never another rotation. The predecessor stays revoked forever; rotate the latest child if another replacement is needed.

Invitation administration never changes event.version or organiser/member flags. Expected event version protects against changed settings, while invitation version guards revoke/replacement. Genuine concurrent tests cover same/different creation keys, single general winner,200 quota winner, same/different replacement keys, mixed revoke/replace and rollback on quota failure.

## Public permissions, privacy and security findings

The public server validates canonical 43-character/32-byte base64url, computes SHA-256 and calls `preview_invitation(p_token_hash)` through an anonymous public-key client with no session persistence/cookies. Lookup is unique-indexed, narrow and separately granted to anon/authenticated. It returns only state, plus this exact allowlist for valid invitations:

`name, theme, description, exchange_date, exchange_time, exchange_at, timezone, budget_type, budget_min, budget_max, currency, registration_mode, registration_deadline`.

Exact money remains text. Description is participant-facing by product definition. No event/invitation/account IDs, organiser/target contacts, participant list, hashes, private location, extra instructions or administrative notes are returned. Invalid/unknown/unavailable pages use generic wording; expired/revoked states disclose no event fields. No Accept/Decline/claim action exists.

Token pages intentionally use visitor appearance rather than account-personalised rendering. Proxy deletes any incoming internal preview hint, sets it only on real token paths and skips session refresh there; RootLayout skips account lookup/identity props. A signed-in public-preview response was tested for absence of the real fixture account identifier/contact. Normal authenticated workspace appearance stays account-authoritative.

HTTP responses are private/no-store/no-cache, no-referrer, X-Robots noindex/nofollow/noarchive; matching static metadata is included. Fonts/assets are local, with no third-party requests in preview tests. No token is put into generated error messages or logs. API mutations keep same-origin bounded JSON, active-account checks, refreshed cookies, safe error mapping and no service-role client. All new privileged functions are postgres-owned, pin empty search_path, fully qualify objects and have explicit least-privilege EXECUTE. Existing RLS/grants/retention/loopback security guard were preserved.

A bounded per-Node-process limiter allows 120 preview attempts/minute globally and 30 per digest; its map cannot exceed 120 entries and retains no raw token/IP. It is **not complete production abuse protection**: workers/restarts and direct narrow RPC calls bypass that application bucket. Production gateway/distributed limits and monitoring remain required. Browser history, clipboard/manual recipient apps and infrastructure/dev-server request logs can retain bearer URLs; configure log-path redaction/retention before hosting. No production redaction/deployment system is claimed.

## Contact parsing, manual sharing and application origin

Only added dependency: **`libphonenumber-js@1.13.18`**, exact stable version, with `/max` metadata for strict national/international number validation. Nigeria is first in the country selector, not mandatory. E.164 canonicalisation is separate from ownership, deliverability and WhatsApp registration; SQL also enforces canonical syntax for direct JWT callers. Email uses the same trim/lowercase-entire-address strategy as OTP and preserves dots/+tags; no provider alias merging.

WhatsApp buttons construct `https://wa.me/<E164 digits>?text=<encoded message>` or the general chat/group chooser form without a target. Email opens `mailto:` with an encoded address, subject and body. Neither sends automatically; notices explicitly avoid sent/delivered claims. Copy-message fallback remains. Tests intercept window.open and send no WhatsApp, external email or SMS messages.

APP_BASE_URL is a server-only trusted origin, HTTPS or HTTP loopback only, no credentials/path/query/fragment. Local value is `http://127.0.0.1:3000`; test server overrides3100. Supabase URL/publishable-key variables remain unchanged and .env.local remains Git-ignored. The environment helper preserves other values and adds the local base URL when missing; health validates it. No credentials are printed. Loopback links cannot work on another physical device; no tunnel, exposed database or assumed production domain was created.

Primary references: [libphonenumber-js API/full metadata](https://github.com/catamphetamine/libphonenumber-js), [WhatsApp official click-to-chat](https://faq.whatsapp.com/5913398998672934/), [NANPA reserved fictional555 numbers](https://nanpa.com/numbering/555-line-numbers). Installed Next 16.5 async headers/proxy/metadata guides were consulted, along with Context7 phone-library documentation.

## Automated verification

| Verification | Actual final result |
|---|---|
| npm run lint | Passed, zero warnings |
| npm run typecheck | Passed |
| npm run build | Passed, production build |
| npm test | 75 passed, zero skipped (final rerun including conflict recovery) |
| npm run test:sql / pgTAP | 524 passed across six files |
| npm run test:db | Passed: SQL, all 49 JWT/REST tests and seven-migration disposable replay |
| npm run test:invitations | 14 passed; rerun after adding mixed-operation/failed-rotation rollback assertions |
| npm run test:infra | 44 passed, zero skipped |
| npm run test:auth:expiry | Passed; genuine code rejected after 605 seconds without changing configured 600-second expiry |
| npm run test:auth:mail | Passed; genuine Mailpit rendering, exported code redacted |
| SQL lint public/private | Passed, no schema errors |
| Actual db:types regeneration | Passed; second generation byte-identical |
| git diff --check | Passed |

The final complete browser run took 4.3 minutes; an earlier complete run also passed 75. All applicable requested automated checks were executed for this task; none is claimed from historical results alone. Emulated responsive/axe checks passed at the documented widths/themes. Final local health/isolation and fixture-cleanup results are recorded at the end of this report.

Retained baseline:68 browser,445 pgTAP,35 JWT/REST,36 infra. Additions:7 browser,79 pgTAP,14 JWT tests (13 subtests+parent),8 infra. Existing suites remain; only obsolete migration/table/future-table inventories were corrected for the new milestone. Historical Task 3.3 capture destination moved to ignored test-results/task-3-3-regression; old committed screenshots are unchanged.

Initial checks exposed obsolete schema inventories, a fixture passing old creation-RPC amounts as strings instead of its established numeric inputs, a fixture missing archived_at for archived state, ambiguous Playwright status/alert locators, and a test reading the prior visible link before a subsequent save completed. These were corrected without weakening policies/assertions or changing existing applied migrations. Final review also retained pending request identifiers on 409 until explicit reload. Earlier partial browser failures skipped later serial cases; those are not reported as successful runs. Existing intentional invalid-refresh tests emit safe SDK validation messages; Node module-type, CLI --local deprecation and terminal colour warnings remain informational.

## Files created and modified

The working tree was clean at task start. Current task files (including this report):

- `.env.example`
- `CHANGELOG.md`
- `README.md`
- `artifacts/task-3-4/README.md`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/BUSINESS_RULES.md`
- `docs/DATABASE.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/ROADMAP.md`
- `docs/SECURITY.md`
- `docs/TASK_3_4_REPORT.md`
- `docs/TEST_PLAN.md`
- `package-lock.json`
- `package.json`
- `playwright.config.ts`
- `scripts/supabase-local.mjs`
- `scripts/test-identity-replay.mjs`
- `src/app/api/v1/events/[id]/invitations/route.ts`
- `src/app/api/v1/invitations/[invitationId]/regenerate/route.ts`
- `src/app/api/v1/invitations/[invitationId]/revoke/route.ts`
- `src/app/events/[eventId]/people/invitations/page.tsx`
- `src/app/events/[eventId]/people/page.tsx`
- `src/app/events/[eventId]/people/requests/page.tsx`
- `src/app/globals.css`
- `src/app/join/[token]/page.tsx`
- `src/app/join/page.tsx`
- `src/app/layout.tsx`
- `src/features/account/validation.ts`
- `src/features/auth/validation.ts`
- `src/features/invitations/api.ts`
- `src/features/invitations/invitation-manager.tsx`
- `src/features/invitations/model.ts`
- `src/features/invitations/people-tabs.tsx`
- `src/features/invitations/preview-guard.ts`
- `src/features/invitations/server.ts`
- `src/lib/app-env.ts`
- `src/lib/supabase/database.types.ts`
- `src/proxy.ts`
- `supabase/migrations/20261205002808_invitation_management.sql`
- `supabase/tests/database/events.test.sql`
- `supabase/tests/database/invitations.test.sql`
- `tests/e2e/event-management.spec.js`
- `tests/e2e/invitations.spec.js`
- `tests/infrastructure/invitations.test.mjs`
- `tests/infrastructure/supabase.test.mjs`
- `tests/integration/event-wizard.test.mjs`
- `tests/integration/invitations.test.mjs`

Also created 32 PNGs under `artifacts/task-3-4/`, individually linked in its README. Ignored `.env.local` gained only the APP_BASE_URL configuration; no secret values are included here. Prior applied migrations and historical screenshots are unchanged.

## Commands executed

Read-only inspection included Git status/diff, package/lockfile/doc/source/migration reads, Node/npm/Git/Docker/CLI versions, PostgreSQL extension/schema queries and official documentation. Tool versions: Node 24.13.0, npm 11.8.0, Git 2.51.0.windows.2, Docker client/engine 29.10.1, Supabase CLI 3.5.0. A sandboxed CLI version attempt hit telemetry-file EPERM; rerunning with normal approved execution succeeded.

```powershell
npm view libphonenumber-js version
npm install --save-exact libphonenumber-js@1.13.18
npx --no-install supabase migration new invitation_management --agent no
npx --no-install supabase db push --local --yes --agent no
npm run db:types
npm run lint
npm run typecheck
npm run build
npm run test:infra
npm run test:sql
npm run test:invitations
npm run test:db
npm run test:db:replay
npx --no-install supabase test db --network-id anygift-local --agent no
npx --no-install supabase db lint --local --schema public --schema private --fail-on warning --agent no
npx --no-install playwright test tests/e2e/invitations.spec.js
npm test
npm run test:auth:mail
npm run test:auth:expiry
npm run supabase:health
git check-ignore .env.local
git diff --check
```

Also compared generated-type hashes, used scoped fictional fixture SQL/cleanup and inspected screenshot images. A direct CLI test without the project's --network-id failed because its default network does not exist; the established wrapper/project network ran successfully. No network/guard bypass was used.

## Screenshots and manual verification

[All 32 screenshots](../artifacts/task-3-4/README.md): Invitations workspace, general creation, phone form, email form, invitation list, revocation confirmation, public preview, unavailable state. Each has 390px mobile/1440px desktop light/dark. All eight views also passed overflow checks at 280/320/768/1024 and axe at capture widths. Visible links/messages are replaced with nonfunctional synthetic-demo-only before axe/export; raw tokens, OTPs and credentials never enter these committed artifacts. Traces/video/automatic screenshots are disabled in sensitive tests; DOM/history are scrubbed and clipboard cleared. Phone fixtures use NANPA-reserved nonworking 555-0100..0199; email fixtures use example.test. Representative images were visually inspected.

1. Keep Docker Desktop Localhost-only. Use README setup/migration/env/types/health commands. Start `npm run dev -- --hostname 127.0.0.1` and open the APP_BASE_URL origin.
2. Sign in with a fictional local development address and its genuine Mailpit OTP; create and publish an event. Open People > Invitations. Registration must be available; fewer than three participants is allowed for publication/issuance.
3. Generate general/phone/email invitations. Try national US fictional 2025550123 with country US; never enter real test contacts. Copy link/message; sharing buttons only open manual composition. Do not actually send during verification.
4. Open the fresh link in a new local browser tab. Check the allowlisted summary, both themes and absence of contacts/private arrangements. Registration/Accept/Decline stay unavailable. Another device cannot reach this loopback URL.
5. Refresh management: records remain, original link does not. Explicitly regenerate with acknowledgement, copy the replacement and verify the old link is revoked. Revoke and confirm that memberships/capacity stay unchanged.
6. Test keyboard Tab/Shift+Tab, visible focus, modal Escape/return focus, native country/expiry controls and small-screen wrapping. Test closed/cancelled/expired link states. Use reload for conflicts; never overwrite another tab automatically.
7. Future independent-device isolation check: from another device on the same network, try the host's non-loopback address at 54321-54324; connections must fail. No such physical-device test was available here. Do not change bindings/firewall/tunnels to make it connect.

## Remaining limitations and scope

No invitation claiming, accepting/declining, participant registration, join requests, approvals/removal, phone/SMS auth, Meta Cloud API, automatic WhatsApp/email delivery, gifting/wishlists, draws/assignments, messaging, notification/audit queues, payments or hosted/production deployment. Target contacts are unverified. Delivery and channel ownership/availability are not inferred. Token URLs remain subject to browser-history/upstream-log/clipboard/manual-share retention. Production distributed abuse protection, privacy-compliant retention/erasure and large-history pagination remain deferred.

Only emulated Chromium/axe/keyboard checks were available; physical devices, independent-device network reachability and screen readers remain manual, and full WCAG/performance/production readiness is not claimed. Local infrastructure uses the retained native Docker Desktop isolation without firewall changes. No real credentials committed, primary reset, remote link, external send, paid activation, commit, push or deployment. Stop after Task 3.4.

## Final local infrastructure and cleanup

After the final 75-test browser run, npm run supabase:health passed. Actual host listeners and positive IPv4/IPv6 loopback connections were verified on API 54321, PostgreSQL 54322, Studio 54323 and Mailpit 54324. Negative probes to eight non-loopback addresses per port all failed to connect, and no non-loopback TCP/UDP listeners were found. Docker container publications remained loopback-only; the existing fail-closed guard was not weakened, and no firewall modification was made. Five application tables have RLS, all containers are healthy, API/Auth/Studio/local email are available, environment values match the local CLI and .env.local is Git-ignored. Phone authentication remains disabled. Independent physical-device reachability remains unverified as documented above.

Read-only final SQL/Mailpit checks found zero Auth users, profiles, contact preferences, events, memberships, invitations and messages after scoped fixture cleanup. No primary reset was performed. Existing frontend functionality passed all retained regression coverage. Local Supabase remains running, the Playwright web server has stopped, and no deployment, remote link, commit or push occurred.
