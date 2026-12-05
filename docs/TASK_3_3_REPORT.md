# Task 3.3 completion report

Completed and verified locally on 4 December 2026. Task 3.4 has not started.

## Implementation and routes

Added the organiser event management workspace using existing appearance, authentication, strict TypeScript, Inter/Lucide and botanical design tokens. Event identity/theme/status and current event role are explicit. Shared navigation is Overview, People, Draw, Updates, More, with safe account links, sign-out, My Events and an authorised event switcher. Mobile shows the five event links; desktop uses a sidebar without a duplicate account sidebar.

| Route | Implemented behaviour |
| --- | --- |
| `/events/[eventId]` | Organiser Overview, actual settings/capacity/availability, registration/cancellation controls; confirmed participant gets minimal read-only summary |
| `/events/[eventId]/people` | Controlling organiser's read-only actual roster |
| `/events/[eventId]/settings` | More: published pre-draw settings; draft-resume link or explicit read-only cancelled/post-draw state |
| `/events/[eventId]/draw` | Owner-only, clearly not available yet; no matching or assignments |
| `/events/[eventId]/updates` | Owner-only, clearly not available yet; no fake notifications |
| `/dashboard?filter=...` | All, Organising, Participating and Drafts |
| `/create` and `/create/[eventId]` | Existing creation/save/resume/publication wizard preserved |

Every page independently verifies current Auth identity, active profile and appropriate event authority. The shared shell and Proxy are not permission boundaries. A direct participant/unrelated attempt at an organiser subpage returns 404. `/join` remains public and unchanged.

## Dashboard, filters and membership visibility

Overview displays real name/theme/description/status, optional exchange date/time/zone/type/location, exact budget, registration mode/deadline, capacity, organiser participation and instructions. It reuses the existing review model rather than inventing activity or readiness data. Guidance distinguishes draft, available registration, full capacity, expired open deadline, explicit closed, cancelled and unsupported post-draw states.

My Events queries actual owner/confirmed-participant authority. A dual-role organiser appears in Organising and Participating but once in All. Drafts are owner-only. Ordering is deterministic: created_at descending, then UUID ascending. Empty records/filter views are honest. Named actions resume drafts, view published summaries or view cancelled history. No advanced search or analytics exists.

Participant access preserves Task 3.1 semantics: accepted gift participant with not_required/approved approval, non-draft event and active account. Pending/rejected/withdrawn/removed membership does not expand event read permissions. Confirmed participants retain authorised cancelled history and never receive organiser actions or confidential cancellation notes.

People uses a new safe roster projection containing membership ID, event display name, organiser/participant flags, membership/approval states and actual joining/acceptance timestamps. Missing display names are labelled, not invented. It excludes account user_id, authentication email, contacts, removal_reason and other administrative notes. The older restricted full-admin-roster RPC remains unchanged but is not used by this interface. No add, invite, approve, reject, remove or role-change controls were added.

## Settings and API architecture

Published settings reuse EventWizard in explicit settings mode, including all fields, five sections, review/edit links, shared model validation, exact currency/money, calendar intent/DST, save/unsaved/loading/failure states, navigation warnings and version conflict recovery. The page never creates another event or publishes a draft. Saving published settings does not clear a pending draft creation request identifier in the same tab. Cancelled/post-draw settings are read-only; drafts return to their original wizard.

| Endpoint | Input | Result |
| --- | --- | --- |
| GET `/api/v1/events` | Optional filter all/organising/participating/drafts | Authorised event-view array, deduplicated |
| GET `/api/v1/events/:id` | none | Owner or confirmed participant view |
| GET `/api/v1/events/:id/members` | none | Owner-only safe actual roster |
| PATCH `/api/v1/events/:id/settings` | `{expected_version,config}` | Owner-only pre-draw published update |
| POST `/api/v1/events/:id/close-registration` | `{expected_version,confirmed:true}` | Committed/retried close |
| POST `/api/v1/events/:id/reopen-registration` | `{expected_version,confirmed:true}` | Committed/retried valid reopening |
| POST `/api/v1/events/:id/cancel` | `{expected_version,confirmed:true,reason?}` | Committed/retried cancellation |

The original `PATCH /api/v1/events/:id` remains draft-only. Creation/publication contracts remain intact. All responses retain success/data or success/error envelopes, private/no-store headers and SSR cookie propagation. Mutations require exact same-origin JSON with <=16 KiB bodies. Unknown fields fail. Codes: 400 invalid configuration/confirmation/dates; 401 missing identity; 403 inactive/origin denial; 404 inaccessible/missing owner targets; 409 version/lifecycle conflicts; 503 temporary failure. Raw SQL errors are never returned.

The editable whitelist remains name, description, theme, optional date/time/instant, timezone, exchange type/location, four budget modes/min/max/currency, registration mode/deadline, capacity, organiser participation, anonymous/reveal preferences and instructions. IDs, organiser, status, direct version assignment, timestamps, reveal/archive/draw references, creation/retry metadata and cover uploads are rejected.

## Transactions, lifecycle and capacity

`update_published_event` derives the caller from Auth, locks an active profile FOR SHARE and owned event FOR UPDATE, checks expected version and open/closed lifecycle, uses the existing private.wizard_candidate and validates current publication dates. It computes final capacity including organiser participation delta, updates the event and organiser member in the same transaction, increments only for meaningful changes and returns the safe original summary. No-op retains version; stale edits cannot overwrite another tab. No raw write grant or service-role application client was introduced.

Capacity is `is_participant AND membership_status=accepted AND approval_status IN (not_required,approved)`, independent of gifting readiness. Participating organiser occupies one place; administrative-only organiser none. Pending/rejected/withdrawn/removed do not reserve. Capacity remains 3-50; reductions below occupied places and enabling an organiser in a full event fail atomically. Existing deferred membership/owner/capacity guards remain enabled. Future registration must use the same parent-event lock; registration concurrency is not claimed implemented.

Close permits registration_open -> registration_closed, preserving memberships and never drawing. Reopen permits registration_closed -> registration_open only with valid supplied dates/deadline and a valid complete configuration. Expired optional dates/deadline must be corrected or removed in More; no deadline is silently extended. Cancelled, completed, archived and post-draw states cannot reopen. No current public operation can put a post-draw event back into a pre-draw state; durable draw-history/permanent-lock integration remains required when actual draws are introduced.

Effective availability is centralized in private.registration_availability, based on the event, authoritative occupied count and PostgreSQL measurement time: not_open, deadline_passed, full or available. Deadline expiry leaves stored open status unchanged and the UI explains effective unavailability. Views return server_now from statement_timestamp and label the request snapshot/check time; refresh retrieves a newer check. Browser time is not the authority. There is no scheduler. Future claim operations must re-evaluate with a fresh DB clock after locking rather than reuse a view snapshot.

## Cancellation, privacy and retries

Cancellation supports only draft/open/closed. Native dialogs identify the event/action, focus the safe dismissal button, trap modal focus, allow idle Escape and restore trigger focus. Cancellation needs an explicit checkbox and HTTP confirmed:true. Published events require a nonempty reason; draft reason is optional. Reason length is 1-1000 characters, multiline allowed, other control characters rejected. No success is shown until the database returns success.

The transaction sets cancelled status, finite cancelled_at, confidential reason, protected last-operation receipt and one version increment. All records/memberships remain. Cancelled events have read-only settings and cannot edit, republish, reopen, restore or permanently delete through the app. The note is not copied into broadly readable description/instructions or sent as a participant message. Owner views include it; participant views omit the property, including serialized HTML/client props.

Close/reopen/cancel store one last-operation receipt with action, prior/result versions and SHA-256 of the normalized reason. Exact retry requires that same receipt and immediately-prior version, advancing once. A different reason, intervening update or older close/reopen cycle conflicts. This bounded receipt is not a full audit log. Settings lost-response recovery remains explicit reload rather than automatic overwrite. Confirmed published saves refresh the surrounding server-rendered event identity/navigation immediately, while preserving the editor state. UI synchronous submission guards and disabled pending controls supplement the transactional boundary.

## Migration and security

New migration: [20261204215146_event_management.sql](../supabase/migrations/20261204215146_event_management.sql), created with the pinned project CLI and applied only to the verified local stack. All five applied prior migrations remain unchanged. Exactly four application tables remain; no invitations, assignments, notifications or audit tables.

Added nullable events.cancelled_at timestamptz, cancellation_reason text and management_receipt jsonb. Static checks validate timestamp/reason relationship, reason length/control characters and object receipt shape. Unknown historical cancellation metadata can remain NULL; no backfill invents dates/reasons. These columns receive no ordinary SELECT/write privileges. New owner-aware RPC projection is the sole ordinary read path for confidential reasons.

Four authenticated-only public RPCs: event_workspace, event_members_safe, update_published_event and manage_event_registration. All are postgres-owned security definers with empty search_path, qualified objects and explicit execution revocation/grants. Private helper execution is denied to API roles. Existing RLS, protected columns, owner/member parity, retention FKs, draft hash/idempotency and public-key SSR clients are preserved. Participant/unrelated mutation targets return the same missing-resource response. Current active status is rechecked under the profile lock; submitted metadata/organiser IDs never confer authority.

No architectural contradiction required changing approved requirements. Two implementation boundaries are now explicit: owner-only Task 3.2 GET views extend to legitimate confirmed participants, and cancellation is limited to pre-draw source states for this milestone even though later post-draw handling remains in the logical product plan. Full audit/outbox/notification integration is deferred rather than simulated.

## Actual verification

| Check | Actual result |
| --- | --- |
| npm run lint | Passed after removing an unused-test-fixture warning by adding draft-access coverage |
| npm run typecheck | Passed |
| npm run build | Passed, all management routes generated |
| npm test | Passed 68, including all 61 original cases, zero failed/skipped; final contrast/nonce/live-announcement regressions included |
| npm run test:db | Passed 445 pgTAP: 379 previous + 66 management |
| Existing Auth/REST integration | Passed 5 |
| Existing event/JWT integration | Passed 8 |
| Existing wizard/JWT integration | Passed 10 |
| New management/JWT integration | Passed 12 (11 subtests + parent) |
| Disposable migration replay | Passed all six migrations; disposable DB removed, primary preserved |
| npm run test:infra | Passed 36 (33 previous + 3 management model/return-path cases) |
| SQL lint | Passed, no schema errors |
| npm run db:types | Generated from the actual migrated schema; final regeneration byte-for-byte identical |
| Local health/isolation | Passed again after all tests: IPv4/IPv6 loopback success, eight non-loopback addresses rejected per port, no non-loopback TCP/UDP listeners |
| Standalone genuine OTP expiry | Passed 1 unchanged genuine expiry test after waiting 605 seconds |
| Genuine Mailpit rendering | Passed 1 genuine rendering test; preview redacts the live code |
| Git whitespace | Passed git diff --check and newline/trailing-whitespace checks for all changed/new text files |

New tests use real local Auth identities/JWTs and PostgreSQL, including capacity rollback, confidentiality, direct REST/RPC restrictions, actual expired DB time, stale/concurrent settings-vs-lifecycle writes, precise money/date/time, safe repeated transitions and failed-operation atomicity. Browser success is never simulated: intercepted responses cover failure/lost-response behaviour while real transactions execute. The seven management cases cover filters/dual roles/switching, safe People, settings refresh/recovery, confirmation focus/Escape, expiry correction, active/role boundaries and retained cancelled history/privacy.

All original tests/counts are retained. The event SQL column inventory and migration allowlists/replay inventory gain the actual new columns/migration. Original wizard regression captures now go to ignored test-results/task-3-2-regression, so historic committed Task 3.2 images are not overwritten by newer navigation; assertions/counts are unchanged. Confirmed lifecycle success notices use live status announcements only after confirmed database success. Screenshot review corrected native-dialog centering under the CSS reset and aligned event heading typography with the existing 28px workspace style; bounds assertions now verify centering at all six widths. The first type check caught the generated optional p_reason transport type and it was fixed by omitting SQL-default NULL arguments instead of hand-editing generated types. One intermediate full run had 62 passed, one failed and five skipped after the serial auth failure; the final full run has all 68 passed. The auth scan caught transient insufficient contrast during background-colour interpolation between themes; that button transition was removed, preserving the approved colours. Settings mode was also corrected to retain an unrelated pending draft creation identifier, with browser coverage. No policy, guard or accessibility scan was weakened.

## Files and dependencies

Created:

- supabase/migrations/20261204215146_event_management.sql
- supabase/tests/database/event_management.test.sql
- src/features/events/management-model.ts, event-shell.tsx, lifecycle-controls.tsx, unavailable-section.tsx
- src/app/events/[eventId]/people/page.tsx, settings/page.tsx, draw/page.tsx, updates/page.tsx
- src/app/api/v1/events/[id]/members/route.ts, settings/route.ts, close-registration/route.ts, reopen-registration/route.ts, cancel/route.ts
- tests/integration/event-management.test.mjs, tests/e2e/event-management.spec.js, tests/infrastructure/event-management.test.mjs
- docs/TASK_3_3_REPORT.md, artifacts/task-3-3/README.md and 40 PNGs

Modified:

- src/app/dashboard/page.tsx, src/app/events/[eventId]/page.tsx, src/app/globals.css
- src/features/events/api.ts, server.ts, wizard.tsx
- src/features/auth/validation.ts, src/features/account/validation.ts, src/lib/supabase/database.types.ts
- package.json (scripts only); scripts/test-identity-replay.mjs
- supabase/tests/database/events.test.sql (column inventory), tests/infrastructure/supabase.test.mjs (migration inventory), tests/e2e/event-wizard.spec.js (regression capture destination only)
- README.md, CHANGELOG.md, docs/ARCHITECTURE.md, DATABASE.md, BUSINESS_RULES.md, API_SPEC.md, DESIGN_SYSTEM.md, SECURITY.md, TEST_PLAN.md, ROADMAP.md

No dependency was installed, removed or upgraded; package-lock.json is unchanged. Existing Next 16.5, React, Supabase and Temporal versions remain. No new environment variables. NEXT_PUBLIC_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY remain actual local-only configuration in ignored .env.local; no privileged values are printed or committed.

## Commands executed

Read project instructions/documentation/reports, installed Next route/layout guides, migrations/types/RLS/RPCs, code and tests with Get-Content/rg and inspected Git/package/lockfile/tool state. Context7 served current Next documentation because no exact 16.5 index was available; the installed guides and actual build/type generation supplied version-specific confirmation. Official [Next route-handler documentation](https://github.com/vercel/next.js/blob/canary/docs/01-app/03-api-reference/03-file-conventions/route.mdx) supports awaited route params. No dependency upgrade was performed.

```powershell
node --version
npm --version
git --version
docker version --format '{{.Client.Version}} / {{.Server.Version}}'
npm run supabase:health
npx --no-install supabase migration new event_management --agent no
npx --no-install supabase migration up --local --agent no
npm run db:types
npm run typecheck
npm run lint
npm run test:db
npm run build
npx --no-install playwright test tests/e2e/event-management.spec.js --workers=1
npm run test:infra
npx --no-install supabase db lint --local --level warning --agent no
npm run test:auth:expiry
npm test
npm run test:auth:mail
git diff --check
```

Also used narrowly scoped fictional fixture SQL/cleanup through local Docker and generated-file hashes. Local tools: Node 24.13.0, npm 11.8.0, Git 2.51.0.windows.2, Docker client/engine 29.10.1, pinned Supabase CLI 3.5.0. No primary reset, remote link/SQL, real contact seed, external delivery, paid activation, commit, push or deployment.

## Screenshots and manual testing

[Screenshot index](../artifacts/task-3-3/README.md) links all 40 requested captures: Overview, People, settings, all four My Events filters, registration closed, cancellation confirmation and cancelled state. Each has 390px mobile and 1440px desktop light/dark. All states are checked for horizontal overflow at 280/320/390/768/1024/1440px; axe WCAG A/AA scans accompany capture widths. Screenshots use fictional names/data; no real emails, Auth IDs, OTPs, tokens or credentials. Representative mobile/desktop screenshots were visually inspected.

1. Start the existing localhost-only Docker/Supabase stack with npm run supabase:start if needed. Apply migrations, npm run supabase:env, npm run db:types, npm run supabase:health. Do not reset the primary database.
2. Run `npm run dev -- --hostname 127.0.0.1`, visit http://127.0.0.1:3000 and sign in with a genuine local email code from Mailpit http://127.0.0.1:54324.
3. Create/publish a fictional event, optionally participating. Confirm Overview's stored status, budget, optional date/time and actual capacity. Use People to inspect the real organiser member; no public member-creation UI exists.
4. Use More to edit all settings; verify refresh, exact decimals and optional date-only/midnight/DST behaviour. In two tabs save one, then verify the older tab conflicts and does not overwrite.
5. Close registration through its dialog. Check safe initial focus, Tab containment, Escape and restored focus. Reopen with a valid deadline; expired deadlines require correction/removal in More. No member rows or draws should change.
6. Try cancellation with missing checkbox/reason, dismiss without action, then confirm with a fictional confidential reason. Verify cancelled read-only state/history and retained members. A legitimate confirmed participant sees the cancelled summary without the private note or organiser controls.
7. Exercise All/Organising/Participating/Drafts, dual roles, event switching, both appearances and keyboard navigation. Participant-only fixtures require the scoped automated harness while registration remains unimplemented; do not add fake participants to product data for demonstration.
8. Review on physical phones/tablets and with a screen reader. From a second network device, ports 54321-54324 on the host's LAN IPv4/IPv6 addresses must remain inaccessible. This external-device check remains manual. Stop services with npm run supabase:stop when finished; volumes are retained.

## Remaining limits and deferred work

Availability is a labelled server request snapshot; refreshing retrieves current state. No scheduler or real participant registration exists. Future claim/approval operations must acquire the same event lock and recheck current DB time/capacity; their concurrency is not claimed complete. Settings require valid current optional dates/deadline, which may require correction/removal before another edit or reopening.

Conflicts require explicit reload, not automatic merging. JavaScript is needed for management, and existing unsaved browser-history interception limits remain. Cancellation has no restoration/permanent deletion. Only a last-operation receipt exists, not full audit history. Privacy-compliant account erasure/ownership transfer is still required future work under existing restrictive retention.

Invitations/tokens, registration/approvals/removal/role changes, full participant workspace, gifting/wishlists, exclusions, matching/assignments, messaging, WhatsApp/SMS/external mail, reminders, audit/outbox delivery, post-draw management, payments and hosted/production deployment remain unimplemented. No fake send, assignment, readiness or notification count is displayed. Physical-device, screen-reader, performance, independent-device isolation and complete WCAG conformance remain manual/unclaimed. Stop after Task 3.3.

All applicable automated commands were executed for this task; none is claimed passed solely from an earlier milestone. The original frontend, authentication, account and wizard flows passed their retained regression suites. No final failed or skipped automated check remains.

Final read-only cleanup verification found zero Auth users, profiles, contact preferences, events, memberships and Mailpit messages. The final health check passed after the last browser run; local services remain running with loopback-only publication. Earlier milestone screenshots, applied migrations and package-lock.json are unchanged.
