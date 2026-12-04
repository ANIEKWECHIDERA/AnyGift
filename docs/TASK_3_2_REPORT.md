# Task 3.2 completion report

Local implementation and verification on 4 December 2026. Task 3.3 is not started.

## Implementation

Implemented a real five-step event creation wizard within the existing authenticated workspace, draft persistence/resume, separate database publication, owner-only event summaries and minimal My Events retrieval. Existing public pages, OTP/session handling, account editing, appearance and loopback infrastructure are preserved. No participant registration, invitations, dashboard expansion, assignments, messaging or delivery was added.

## Routes and HTTP contracts

| Route | Behaviour |
| --- | --- |
| `/create` | Active-account creation wizard |
| `/create/[eventId]` | Independently authenticated, owner-only saved draft; published records redirect to summary |
| `/events/[eventId]` | Independently authenticated, owner-only minimal summary; publication confirmation requires an actually published database record |
| `/dashboard` | Genuine organiser-owned draft/published records, resume/summary actions and honest empty state |
| `/join` | Existing public preview, unchanged |

| Endpoint | Input | Success |
| --- | --- | --- |
| POST `/api/v1/events` | `{creation_key: UUID}` | 201 creation result: event ID, organiser membership ID, version, status |
| GET `/api/v1/events` | none | 200 owner summary array |
| GET `/api/v1/events/:id` | none | 200 owned summary |
| PATCH `/api/v1/events/:id` | `{expected_version,config: editable patch}` | 200 saved summary |
| POST `/api/v1/events/:id/publish` | `{expected_version}` | 200 committed/retried publication summary |

Versioned responses use `{success:true,data}` or `{success:false,error:{code,message,fields?}}`. Invalid input is 400, missing identity 401, inactive account/origin denial 403, missing or another owner's resource 404, version/lifecycle conflict 409, temporary failure 503. All responses are private/no-store. State changes require same-origin JSON, with a bounded 16 KiB reader; existing auth/account limits stay 2 KiB. See [API_SPEC.md](API_SPEC.md) for the complete field inventory and error codes.

## Fields and validation

| Step | Fields and rules |
| --- | --- |
| Details | Trimmed name 3-100 characters, no controls; optional description <=1000; Classic/Christmas; optional date and optional time; editable IANA timezone defaulted from account; physical/virtual; optional location/arrangements <=500 |
| Budget | none/fixed/range/maximum; exact decimal strings, maximum 999999999999.99, <=2 decimal places; positive spending limit, minimum >=0 and <=maximum; NGN first, plus USD/GBP/EUR |
| Participation | Organiser participates yes/no; open/approval_required; integer capacity 3-50; optional registration deadline in event timezone; organiser counts only when participating |
| Preferences | Anonymous-conversation and optional final-reveal preferences; optional instructions <=2000; clear future-functionality explanation; all five mandatory matching rules displayed without editing |
| Review | All settings, optional omissions explicitly labelled, edit links for each section, separate Save draft and Publish actions |

The budget preview uses the same exact values as persistence. Switching modes clears obsolete amounts. Changing currency preserves numbers with an explicit no-conversion notice. No payment, conversion, upload or large form/animation library exists.

## Persistence, idempotency and concurrency

The existing `create_draft_event` operation and its fixed v1 hash projection are unchanged. The wizard validates minimum details before calling POST. POST deliberately calls the existing RPC with a constant `{}` payload and a stable UUID, then PATCH saves the validated settings. It never directly inserts an event or creates one per step.

Only the opaque creation UUID is retained in per-tab sessionStorage. It survives refresh/lost creation responses without storing account information, event fields or tokens. Per-tab storage avoids unrelated tabs clearing each other's pending operation. A recovered creation that already has a newer saved version is offered for explicit recovery instead of overwritten. The resume URL is set once the ID is known. A failed first PATCH can leave a minimal untitled draft, which remains honestly visible/resumable in My Events.

Back preserves in-memory values; Continue saves at step boundaries. Forward progress revalidates earlier sections even after revisiting a completed step, so invalid changes cannot open an incomplete review. Explicit Save and Save/exit persist to PostgreSQL. Refresh reloads actual saved data and starts at Details with all sections available. Unsaved values remain in component memory. Saving/saved/unsaved/failure states, synchronous repeated-submission guards, disabled controls and practical internal-link/beforeunload warnings are implemented.

`update_draft_event(id,expected_version,patch)` validates active Auth identity, locks the profile FOR SHARE and owned event FOR UPDATE, requires draft status, validates a strict configuration whitelist and the complete resulting configuration. Meaningful changes increment once; canonical no-ops retain version. Stale writes raise a conflict instead of overwriting. The interface preserves entered values and offers explicit reload; no automatic merge is performed. A lost update response may require this recovery rather than claiming success.

## Publication and organiser consistency

`publish_draft_event(id,expected_version)` takes the same identity/profile/event locks, checks owner/version/draft/full configuration, validates supplied dates/deadlines against the current clock, verifies the controlling membership and reserved capacity, then atomically writes registration_open, published_at and one version increment. Failure leaves the previous draft intact. Retry of the immediately successful transition with its previous version returns the existing summary without another transition or membership.

Publication does not require three members and generates no invitations, messages or draws. Draft-only editing is rejected after publication. A participating organiser uses one capacity place; a non-participating organiser uses none. Participation changes update the existing organiser member inside the same transaction. The existing deferred parity/capacity triggers remain enabled. Real JWT tests verify that adding an organiser to an already full three-person roster rolls back both records.

## Migration and date/time decisions

New migration: [20261204203610_event_wizard_operations.sql](../supabase/migrations/20261204203610_event_wizard_operations.sql), generated with the project CLI and applied only to the verified local stack. No already-applied migration was edited. There are still exactly four application tables.

Added nullable event fields exchange_date (date), exchange_time (time without time zone), published_at (timestamptz). No date means date/time/instant NULL; date-only means a date with time/instant NULL; an explicit time including midnight requires a matching timezone-resolved instant. Existing timestamp callers derive calendar markers only with a known timezone. The inspected table was empty; no user dates or historical publication timestamps were invented. New constraints enforce calendar intent/deadline/publication timestamp consistency. Original constraints, RLS, restricted columns, retention FKs and parent-lock convention remain.

**Requirement discrepancy resolved explicitly:** Task 3.1's non-draft gate required exchange_at and registration_deadline. Task 3.2 explicitly makes dates, times and deadlines optional. The new migration replaces that gate and documents the clarification in PRD/database/business rules. Name, timezone, exchange type and a complete selected budget remain mandatory for wizard saves/publication. The old permissive initial creation contract remains compatible.

Temporal resolves local wall times using the chosen IANA timezone on both client and server. Nonexistent spring-forward times fail; repeated fall-back times require first/second occurrence. The selected instant preserves that occurrence after reload. Changing date, time or timezone clears the old occurrence choice; a new repeated time requires a fresh choice. Successful validation clears obsolete field errors. Local date/time/instant must round-trip in PostgreSQL; the server timezone is never used to interpret user input. IANA identifier casing is normalised before persistence, preserving the chosen zone. Supplied deadlines must not follow the exchange instant/local date, must be future at publication, timed exchanges must be future and date-only exchanges may be today in the selected zone.

Budget storage remains numeric(14,2) and the approved four-currency strategy. The new update operation validates decimal strings before casts to prevent rounding; safe summary projections return amounts as strings. Initial v1 creation retains its numeric-input compatibility contract. Actual database types were regenerated from PostgreSQL; none were fabricated.

## Security and local infrastructure

Three authenticated-only public RPCs were added: owned_event_summaries, update_draft_event and publish_draft_event. Security-definer functions are postgres-owned with empty search_path and qualified objects. Private helpers have no client execution grants. Actor/authority derive from Auth, never submitted metadata/owner IDs. Owner summaries omit creation key/hash and administrative membership notes. Ordinary/service-role raw-write restrictions are unchanged; application code uses only the existing public-key SSR client. Cookie updates are copied to actual HTTP responses. Private data is never shared-cacheable.

Unknown/protected IDs, owner/lifecycle/version assignments, protected timestamps, cover/draw/member fields are rejected. Inactive accounts fail at both HTTP and direct RPC boundaries. Missing and other-owner events share the same HTTP 404. Original direct REST/RPC/RLS regression coverage is retained.

Local API 54321, PostgreSQL 54322, Studio 54323 and Mailpit 54324 remain published only on 127.0.0.1 and ::1. Auth/REST/SMTP are internal container services. The unchanged guard verifies container publications, actual Windows listeners, positive IPv4/IPv6 loopback connectivity and rejected non-loopback probes. No firewall changes were made.

One health attempt returned an unaccepted non-loopback probe result and the guard stopped the stack as designed. A subsequent inspection found the stopped stack; it was not used as isolation proof. Restart through the same unchanged guard and subsequent complete health verification passed on all eight preferred non-loopback addresses per port. The original probe's exact transient cause is not established. The interrupted fictional browser fixture was identified by exact event/owner/email and removed before rerunning. No unrelated data or policy was changed.

Final read-only cleanup checks found zero Auth users, profiles, contact preferences, events, memberships and Mailpit messages, matching the initial empty fixture state. The final guarded health check passed again after all test cleanup.

Environment variable names remain NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Existing actual local values match the CLI and .env.local is ignored. No secret values, service credentials or new environment variables are included here.

## Dependencies

Added exactly `@js-temporal/polyfill@0.5.1`, with transitive `jsbi@4.3.2`. This supplies accurate gap/fold-aware timezone conversion because Node 24 does not provide the required Temporal API. No existing dependency was upgraded, no authentication-helper/form/animation library was introduced.

## Actual verification results

| Command/check | Actual result |
| --- | --- |
| npm run lint | Passed, zero warnings |
| npm run typecheck | Passed |
| npm run build | Passed, all routes generated |
| npm test | Passed 61 (55 original plus 6 wizard cases), zero skipped; includes canonical timezone regression |
| npm run test:db | Passed: 379 pgTAP, 5 original Auth/REST, 8 original event/JWT, 10 new wizard/JWT, disposable replay |
| npm run test:infra | Passed 33 (29 original plus 4 calendar/money cases) |
| npm run test:auth:mail | Passed 1 genuine Mailpit rendering test with redacted preview |
| npm run test:auth:expiry | Passed 1 unchanged genuine expiry test after 605 seconds; first interrupted attempt failed |
| npm run supabase:health | Passed after guarded restart, IPv4/IPv6 isolation and all services verified |
| npm run db:types | Generated from actual migrated schema; final regeneration verified byte-for-byte identical |
| Disposable migration replay | Passed all five migrations, original future-column retry and retention/grant checks; disposable DB removed |
| Supabase SQL lint | Passed, no schema errors |
| Git whitespace | Passed git diff --check and newline/trailing-whitespace checks for all changed/new text files |

New SQL assertions cover optional calendar intent/midnight, exact amounts, owner membership parity, stale versions, no-ops, protected fields, capacity, inactive/cross-owner access, expired deadline rollback and safe publication retries. New real JWT tests include concurrent updates and full-capacity participation rollback. Browser tests use genuine OTP and PostgreSQL persistence; intercepted responses exercise failure/lost-response behaviour while letting the actual transaction execute.

Earlier browser attempts found ambiguous alert/progress locators and a refresh-before-navigation test race; assertions were corrected. The new expanded capacity fixture also required its final roster-size assertion to include the three added fictional participants. A budget-mode change cleared stale success feedback, progress labels were shortened, and initial focus no longer steals the skip-link entry point. An overlapping rebuild invalidated one browser run and another browser start encountered the occupied test port; both were superseded by final serial verification (six focused cases, then all 61 cases passed). No policy or guard was weakened to obtain passes. The initial full browser run preserved all 55 original cases; the final complete run includes six additional cases. The final full browser run passed all 61 with zero skipped; the uninterrupted genuine OTP expiry test also passed. No final failing check remains.

## Changed files

New application files:

- src/features/events/model.ts, wizard.tsx, review.tsx, api.ts, server.ts
- src/app/api/v1/events/route.ts, [id]/route.ts, [id]/publish/route.ts
- src/app/create/[eventId]/page.tsx, create/error.tsx
- src/app/events/[eventId]/page.tsx, events/error.tsx, dashboard/error.tsx

Modified application/configuration files:

- src/app/create/page.tsx, dashboard/page.tsx, globals.css
- src/features/auth/account.ts, validation.ts, http.ts; src/features/account/validation.ts
- src/lib/supabase/database.types.ts; package.json; package-lock.json

Database/testing files:

- New migration 20261204203610_event_wizard_operations.sql and supabase/tests/database/event_wizard.test.sql
- New tests/integration/event-wizard.test.mjs, tests/e2e/event-wizard.spec.js, tests/infrastructure/event-model.test.mjs
- Updated supabase/tests/database/events.test.sql column inventory, scripts/test-identity-replay.mjs migration list, tests/infrastructure/supabase.test.mjs migration list
- Updated only obsolete create-placeholder assertions in tests/e2e/auth.spec.js and account.spec.js

Documentation/artifacts: README.md, CHANGELOG.md, docs/PRD.md, ARCHITECTURE.md, DATABASE.md, BUSINESS_RULES.md, DESIGN_SYSTEM.md, API_SPEC.md, SECURITY.md, TEST_PLAN.md, ROADMAP.md, this report, and artifacts/task-3-2/README.md plus 32 PNGs. Planning documents and prior reports are preserved.

## Commands executed

Inspected Git status/diffs, package/lockfile, installed tool versions, project/installed Next documentation, schema/RPC/RLS/catalog and existing routes/tests with Get-Content, rg, Git and read-only local Docker/SQL. Used official Next/Supabase/Temporal documentation for relevant APIs.

```powershell
npm install @js-temporal/polyfill@0.5.1 --save-exact --offline=false --ignore-scripts
npx --no-install supabase migration new event_wizard_operations --agent no
npm run supabase:health
npx --no-install supabase migration up --local --agent no
npm run db:types
npm run lint
npm run typecheck
npm run build
npm test
npm run test:infra
npm run test:sql
npm run test:events:wizard
npm run test:db
npm run test:db:replay
npm run test:auth:mail
npm run test:auth:expiry
npx --no-install supabase db lint --local --level warning --agent no
npx --no-install playwright test tests/e2e/event-wizard.spec.js --workers=1
npm run supabase:start
git diff --check
```

Also ran the existing read-only Inspect-LocalSupabaseNetwork.ps1 measurement, scoped fixture SQL/API cleanup and file-writing patches. An early direct `node scripts/supabase-local.mjs db-test` invocation failed because the helper requires npm context; the documented npm script succeeded. The first one-off interrupted-fixture cleanup likewise required the verified npm CLI context, then completed. No primary reset, remote SQL, hosted link, commit, push, deployment, paid service or external message was performed.

## Screenshots and manual review

All requested states are available in [the screenshot index](../artifacts/task-3-2/README.md): all five steps, saved/resumed draft, database-confirmed publication and My Events, each in light/dark at 390px and 1440px. All six widths 280/320/390/768/1024/1440 were checked for overflow in both themes; captures accompany axe WCAG 2/2.1/2.2 scans. Images contain only fictional event information. Representative mobile and desktop images were visually inspected.

For local review:

1. Start Docker Desktop with the existing Localhost-only setting. Run npm ci, npm run supabase:start, npx --no-install supabase migration up, npm run supabase:env and npm run db:types. Never reset the primary database.
2. Run `npm run dev -- --hostname 127.0.0.1` and visit http://127.0.0.1:3000. Sign in with a fictional email and the genuine code from http://127.0.0.1:54324.
3. Open Create, enter an event name and optional details, try each theme/budget, and select participation/preferences. Verify Back preserves values, review Edit links, and Save/exit returns to My Events.
4. Resume and refresh. Open the same draft in two tabs, save one and verify the stale tab offers reload instead of overwriting. Try a DST gap or repeated time in America/New_York.
5. Publish a valid draft with fewer than three members and optional dates blank. Verify registration_open, persisted summary, one organiser membership, no draw and no draft-only editing afterward.
6. Check keyboard/skip-link/focus, light/dark/system and physical phones/tablets. From an independent device on the same network, attempt the host's LAN addresses at ports 54321-54324; all must be inaccessible. Host probes do not replace this external-device check.
7. Stop local services with `npm run supabase:stop`; volumes are retained. See README for prerequisites and troubleshooting.

## Remaining limitations

JavaScript and sessionStorage are required to start a new draft safely. There is no offline autosave; only saved database values survive refresh. A failed initial create/update sequence may leave an untitled draft. Resume starts at Details rather than persisting a step number. Conflicts require explicit reload; browser history gestures cannot all be intercepted. No public draft deletion or post-publication editor exists in this milestone.

The owner list is deliberately minimal; full My Events/organiser/participant dashboards remain Task 3.3 or later. Joining, approvals, invitations, gifting profiles, exclusions, matching, assignments, anonymous messaging, final reveal operations, audit/outbox integration, quotas, external delivery, payments and hosted/production deployment remain deferred. Publication preferences do not imply those features operate. Existing restrictive retention means privacy-compliant account erasure/transfer is still future launch work.

Emulated Chromium/axe coverage does not establish physical-device, screen-reader, performance, independent-device network isolation or complete WCAG conformance. No production readiness claim is made. Stop after Task 3.2.
