# AnyGift — Make giving effortless.

## Task 6.1: confidential messaging backend

Current milestone: assignment-bound private conversations/messages/read positions/reports, protected discovery/send/history/acknowledgement/report RPCs and HTTP endpoints. Incoming My Secret Santa is available after an active draw; My Recipient remains gated on personal reveal. Discovery writes nothing; first send atomically initialises the exact conversation. Stable client request UUIDs recover lost responses. The participant Chats page remains an honest placeholder; no full chat UI, Realtime or notifications are implemented.

There are now36 local migrations,8 public application tables and13 private relations. Preserve Docker Desktop localhost-only, existing environment and both signing keys. Apply pending migrations using `npx --no-install supabase db push --local --yes --agent no`, then `npm run db:types`, `npm run supabase:health`, and `npm run dev -- --hostname 127.0.0.1`. Do not reset the primary database. No dependency, environment variable or signing authority was added.

New command: `npm run test:messaging`; `test:db` includes all preserved suites, new messaging checks and dynamic disposable replay. Never run database fault suites alongside browser tests. Existing historical Sprint5 capture/timing reruns now write ignored regression output, preserving previous artifacts. Full final browser verification must be a single clean invocation after corrections; prior Task5.4 history is not relabelled.

Final local verification: one clean127-case complete browser invocation passed;1,975 pgTAP,331 JWT/REST,73 infrastructure,70 matching/4,280 oracle comparisons and36-migration replay passed. Build/lint/typecheck, actual type stability, real expiry/Mailpit, production boundaries and live IPv4/IPv6 isolation passed. See the report for corrections, privacy/retention limits and manual review.

See [messaging architecture](docs/MESSAGING_ARCHITECTURE.md) and [Task6.1 report](docs/TASK_6_1_REPORT.md) for exact routes, fields, quotas, locks, tests, manual backend instructions and limitations. Earlier milestone sections below are historical. Task6.2 is not automatically authorised.

## Task 5.4: recipient preferences and audited organiser disclosure

This is the current Sprint 5 implementation. Earlier milestone sections below are historical. Gifting now retrieves only the caller's committed, personally revealed recipient's read-only wishlist/preferences. Every gift participant needs a meaningful event display name before a new draw, including a participating organiser; save your own name in the event Profile. Duplicate and international names are allowed. Existing historical missing names remain honest; assignments are never rewritten.

The completed organiser Draw page keeps assignments hidden. Deliberate confidentiality confirmation, a newly issued genuine OTP to the existing verified Auth email and a separate final Reveal action authorize one disclosure for one actor/session/event/active draw. Authorization lasts at most five minutes and is consumed atomically with a private append-only audit. Wrong, old, expired, replayed, revoked or mismatched context cannot release mappings. A lost successful response requires fresh verification. Hide, window/context loss and refresh clear the sensitive view; no map is stored in browser storage or provided as an export. Organiser disclosure never grants private gifting preferences or marks personal assignments revealed.

Use Node24.12+ and Docker Desktop **Localhost-only**. Preserve `.env.local`; it is ignored and no credentials belong in Git. Setup/start:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase db push --local --yes --agent no
npm run supabase:env
npm run db:types
npm run supabase:health
npm run dev -- --hostname 127.0.0.1
```

Configure each server-only key **once if absent**, after migration. Existing configuration deliberately refuses overwrite:

```powershell
npm run draw:configure
npm run disclosure:configure
```

These commands generate separate random keys inside PostgreSQL and write their server copies only to ignored `.env.local`, without printing values. New environment names are `ANYGIFT_DISCLOSURE_KEY_ID` and `ANYGIFT_DISCLOSURE_ATTESTATION_KEY`; never prefix them NEXT_PUBLIC_ or substitute a service key. `supabase:env` preserves existing authority keys. For deliberate rotation use `npm run disclosure:configure -- --rotate` (or the existing draw equivalent), then restart Next. Rotation invalidates unaccepted attestations; already authorized disclosure scopes retain their bounded lifetime and revocation rules. Missing/mismatched configuration fails closed. Never reset the primary database.

Local URLs remain app http://127.0.0.1:3000, API54321, PostgreSQL54322, Studio54323 and Mailpit http://127.0.0.1:54324; browser tests use3100. Stop with `npm run supabase:stop`. Do not expose/tunnel services. After ordinary sign-in or another OTP request, wait sixty seconds before asking for an administrative code. Provider OTP expiry remains600 seconds; application challenge requests are bounded to one/minute and six/ten minutes per actor. A code must be issued after this operation's challenge. Use a fresh request after uncertainty or lost disclosure delivery.

New focused commands: `npm run test:secrets` (actual local values compared privately with trackable files), `npm run test:recipient`, `npm run test:disclosure`, and `npm run test:disclosure:expiry` (real five/ten-minute waits). `test:db` includes the new SQL/JWT suites and replay of every migration. Continue lint/typecheck/build/npm test/test:sql/test:infra/test:matching/test:matching:boundary/test:draw, real Auth expiry/Mailpit, strict SQL lint and health. Build before browser/bundle checks. Do not run the browser readiness suite's deliberate gifting-table outage alongside database suites. The maximum-size fixture is paced to preserve Auth limits; timings are local observations, not production certification.

Final local verification (15 December 2026): 1,665 pgTAP, 290 JWT/REST, 65 infrastructure and 70 matching checks; 32-migration replay, build/typecheck/lint, real expiry/Mailpit and IPv4/IPv6 isolation passed. All 123 browser scenarios have passing coverage across the full run and corrected-file reruns; the report explicitly records the one test-timing failure and its correction. All 48 fictional screenshots are indexed below. Dependencies are unchanged.

See [Task 5.4 report](docs/TASK_5_4_REPORT.md), [Sprint 5 summary](docs/SPRINT_5_SUMMARY.md) and [fictional screenshots](artifacts/task-5-4/README.md). No post-draw gifting edits, messaging, progress tracking, final event-wide reveal, redraw/repair, external delivery or deployment is introduced. Stop after Task5.4.

## Task 5.3: atomic draws and personal recipient reveal

Organisers can deliberately initiate the first confidential draw in `/events/[eventId]/draw`. The server generates a fresh candidate, proves its authority and atomically commits the full roster, assignments, permanent registration lock and recoverable aggregate receipt. Participants reveal only their own recipient in Gifting through a decorative 2.4-second wheel, with skip/reduced motion and stable repeat retrieval. Recipient preferences and administrative full-map reveal remain Task5.4. Earlier milestone sections below are historical.

Local setup adds one server-only authority capability; no dependency or hosted database is added:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase db push --local --yes --agent no
npm run supabase:env
npm run draw:configure
npm run db:types
npm run supabase:health
npm run dev -- --hostname 127.0.0.1
```

Use Node24.12+ and Docker Desktop Localhost-only. Existing local ports remain app3000, API54321, PostgreSQL54322, Studio54323 and Mailpit54324; test server3100. `.env.local` remains ignored. `draw:configure` generates the 32-byte key in PostgreSQL and saves its server copy only in that file, without displaying it. New names: `ANYGIFT_DRAW_KEY_ID`, `ANYGIFT_DRAW_ATTESTATION_KEY`; never prefix them NEXT_PUBLIC_ or substitute a service key. Existing configuration deliberately refuses overwrite: rotate with `npm run draw:configure -- --rotate`, then restart the app. Rotation invalidates old uncommitted envelopes and retains successful receipts. Missing/mismatched keys fail closed; after an interrupted setup use the deliberate rotation command. Do not reset the primary database.

New commands: `test:draw:authority`, `test:draw:operations`, `test:draw:reveal`, `test:draw:sizes` and combined `test:draw`. `test:db` includes these plus all existing SQL/JWT suites and dynamic replay. `test:matching` also tests candidate worker failures; `test:matching:boundary` checks the actual build trace/chunks/key boundary after build. Run the existing lint/typecheck/build/npm test/test:infra/health/strict SQL lint and genuine expiry/Mailpit commands. Build before browser tests; avoid running the intentional gifting-table browser outage beside database suites. Stop local services with `npm run supabase:stop`.

For uncertain draw delivery, retry the same request or reload the organiser Draw page to retrieve real completion. Conflicting versions require review. No ordinary redraw, late registration or withdrawal exists. Before reveal no recipient is transmitted; the wheel never selects anyone. See [transaction/API/security report](docs/TASK_5_3_REPORT.md), [transaction design](docs/DRAW_TRANSACTION_DESIGN.md) and [screenshots/timings](artifacts/task-5-3/README.md) for executed results, contracts and limitations. No external notification delivery, deployment, commit or push is part of this milestone.

## Task 5.2: matching exclusions and informational feasibility

Organisers can now configure directional or mutual exclusions and explicitly check mathematical feasibility in `/events/[eventId]/draw`. The existing complete registered-roster/readiness checklist remains separate. Feasibility includes accepted inactive/incomplete accounts, returns no mapping, creates no draw, and becomes stale when saved configuration changes. Actual draw initiation, commitment, recipients and reveal remain unavailable. See [MATCHING_ENGINE.md](docs/MATCHING_ENGINE.md), [Task 5.2 report](docs/TASK_5_2_REPORT.md) and [screenshots](artifacts/task-5-2/README.md).

Use **Node24.12+** for the native TypeScript worker (tested24.13.0), existing npm dependencies and Docker Desktop Localhost-only. Keep `.env.local` ignored; no new environment variable or dependency is required. Run `npm run supabase:start`, `npx --no-install supabase db push --local --yes --agent no`, `npm run supabase:env`, `npm run db:types`, `npm run supabase:health`, then `npm run dev -- --hostname 127.0.0.1`. Existing ports remain app3000, API54321, PostgreSQL54322, Studio54323 and Mailpit54324. Stop with `npm run supabase:stop`; do not reset primary data or expose/tunnel services.

New commands: `npm run test:matching` (unit/oracle/worker boundaries), `npm run test:exclusions` (JWT/configuration/concurrency), `npm run test:feasibility` (JWT/database/real worker), `npm run bench:matching` (fictional local benchmark JSON), and after build `npm run test:matching:boundary` (actual traces/client chunks). `npm run test:db` includes all previous suites plus the new database integrations and dynamic migration replay. Continue lint/typecheck/build/npm test/test:infra and actual OTP/Mailpit checks. Strict SQL lint is `npx --no-install supabase db lint --local --schema public,private --level warning --fail-on warning --agent no`.

The native worker fixes128 random attempts,10,000 exact nodes/150ms cooperative CPU time and a1,500ms termination watchdog, with two concurrent computations and six computations/account/minute per Node process. These local limits are not distributed production abuse protection or a hosting guarantee. Request bodies cannot choose a roster, seed or execution policy. Candidate provenance, durable idempotency and final account/Auth/gifting/epoch/exclusion revalidation remain Task5.3 prerequisites.


## Task 5.1: confidential draw storage (5 December 2026)

Sprint 5 Task 5.1 adds database architecture only. There is no draw-generation, candidate-commit, matching solver, recipient reveal, organiser reveal, repair or reset operation. Existing organiser preliminary readiness remains informational and reports `matching_feasibility: not_evaluated`.

Two new local migrations create `private.draw_runs`, `private.draw_members` and `private.assignments`, protected event references and transaction-boundary integrity checks. Public API schema remains `public`; normal clients, including organisers and service-role API callers, have no private storage access. See [database specification](docs/DATABASE.md), [future transaction design](docs/DRAW_TRANSACTION_DESIGN.md) and [Task 5.1 verification report](docs/TASK_5_1_REPORT.md).

Use the existing Docker Desktop loopback prerequisites and `npm ci`, `npm run supabase:start`, `npm run supabase:env`, `npm run supabase:health`. To apply only pending local migrations: `npx --no-install supabase db push --local --yes --agent no`. Do not reset the primary database. `npm run db:types` regenerates the **public** API types; private draw storage is deliberately excluded. Public event types describe the schema, not SELECT permissions on protected columns. No environment names or dependencies were added.

Verification: `npm run test:assignments` runs genuine JWT privacy, complete committed fixture, durable lifecycle and independent-connection constraint tests. `npm run test:db` includes this suite, all previous integration suites, pgTAP and disposable replay. Other commands remain `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:infra`, `npm run test:auth:mail`, `npm run test:auth:expiry`. SQL lint: `npx --no-install supabase db lint --local --schema public,private --level warning --agent no`. Use npm scripts for fixture suites: their CLI helper requires npm's project context. Raw CLI pgTAP needs `--network-id anygift-local`; the npm wrapper already supplies it. Do not publish test services or inspect raw CLI status output containing keys.

Replay correction: the Task 4.3 report claimed fifteen migrations, but the old hardcoded replay list omitted its readiness migration. Replay now discovers every ordered migration and asserts readiness plus private draw objects exist. Historical reports carry a correction notice.


## Sprint 4 complete locally - Task 4.3

Organiser Draw at `/events/[eventId]/draw` now shows a genuine, privacy-preserving **preliminary** readiness snapshot, checklist, progress and participant filters. Overview reuses a compact summary; People adds completion indicators; participant Home keeps registration separate from gifting confirmation and assignment eligibility. No draw can be initiated and matching feasibility is explicitly not evaluated.

The registered denominator is exactly occupied capacity: accepted gift memberships with approved/not_required approval, including a participating organiser and inactive accepted accounts. Account issues stay visible as generic blockers. Pending applications reserve no place, are counted separately and must be resolved before the final roster is established. Registration may remain open; readiness never approves, removes or excludes anyone automatically.

The new `event_draw_readiness` RPC and GET `/api/v1/events/:id/draw/readiness` use one coherent PostgreSQL statement snapshot. Existing own-profile saves, participation epochs, private-table grants/RLS and the active-only legacy completion endpoint remain unchanged. One new function-only migration is required; no dependency, table, environment variable or provider was added.

Use Docker Desktop Localhost-only and the existing npm setup:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase db push --local --yes --agent no
npm run supabase:env
npm run db:types
npm run supabase:health
npm run dev -- --hostname 127.0.0.1
```

Apply `20261205140423_event_preliminary_readiness.sql` without resetting primary data. Existing local URLs remain app3000, API54321, PostgreSQL54322, Studio54323 and Mailpit54324; `.env.local` remains ignored. Stop with `npm run supabase:stop`. Do not expose or tunnel these services.

Final verification passed:104 browser tests,901 pgTAP assertions,132 JWT/REST integration cases and65 infrastructure tests, plus lint/typecheck/build, fifteen-migration replay, SQL lint, live type stability, real OTP expiry/Mailpit and IPv4/IPv6 isolation. Run `npm run test:readiness` for the genuine JWT/snapshot suite. After `npm run build`, run `npx --no-install playwright test tests/e2e/readiness.spec.js --workers=1` for the multi-user journey and screenshots. Full verification, actual counts, files, commands and manual limitations are in [TASK_4_3_REPORT.md](docs/TASK_4_3_REPORT.md). [SPRINT_4_SUMMARY.md](docs/SPRINT_4_SUMMARY.md) consolidates the current schema, API, completion/roster rules and Sprint 5 prerequisites. [40 screenshots](artifacts/task-4-3/README.md) cover ten views in light/dark mobile/desktop appearances. Earlier milestone sections below are historical.

Sprint 5 is not started. Matching exclusions/solver, assignments, actual draw/wheel, recipient access, post-draw editing, messaging/progress/reveal, photos, external delivery, full audit/retention and production deployment remain deferred. No hosted connection, purchase, external send, primary reset, commit, push or deployment occurred.

## Sprint 4 Task 4.2 - gifting profile interface

Participant **Profile** at `/events/[eventId]/participant/profile` now edits the private event-specific gifting profile. Home shows the genuine not-started, incomplete, complete or reconfirmation action. Gifting remains the future recipient/preparation workspace; global account profile is separate. Participating organisers use the participant workspace without losing their organiser role.

Choose Wishlist (up to four ideas) or explicitly choose Surprise me. Add, edit, reorder, remove/undo suggestions and optional colours, interests, brands, international sizes and gift guidance. Drafts survive refresh after saving; local unsaved input stays only in the current page. Completed same-mode valid edits retain completion. Rejoining or resuming organiser gift participation requires fresh explicit confirmation. Completing a gifting profile alone does not establish full draw eligibility.

The editor reuses the existing GET/PUT my-profile API and transactional save. Full snapshots preserve collapsed fields and stable item IDs. Saved-item deletion needs explicit confirmation before switching to Surprise me. Uncertain saves freeze one immutable request for an exact retry; conflicts require review, with deliberate refreshed-event retry only if the saved profile and participation period are unchanged. No automatic merge or overwrite occurs. The UI binds save intent to its original member/period and clears/reloads private state if the signed-in account changes.

Final verification: 100 browser tests,839 pgTAP checks,115 JWT/REST integration cases and60 infrastructure tests passed, along with lint/typecheck/build, migration replay, SQL lint, OTP expiry/Mailpit and IPv4/IPv6 isolation. No migration, dependency or environment variable was added. Use the loopback-only setup below, then `npm run dev -- --hostname 127.0.0.1` and local Mailpit at http://127.0.0.1:54324 for genuine email OTP. Accept an invitation with a fictional local account, open participant Home and select Create gifting profile. Save draft, refresh, then deliberately complete and return Home. Do not expose or tunnel local services. No external email is sent by this setup.

Focused interface command, after `npm run build`: `npx --no-install playwright test tests/e2e/gifting-interface.spec.js --workers=1`. Full commands, actual results, correction details and manual checks are in [TASK_4_2_REPORT.md](docs/TASK_4_2_REPORT.md); [screenshot index](artifacts/task-4-2/README.md). Historical milestone sections below describe their earlier checkpoint. Task4.3 readiness/dashboard integration and later assignments, recipient access, post-draw editing, messaging, photos and external delivery remain deferred.

## Sprint 4 Task 4.1 - private gifting database foundation

Event-specific gifting profiles and 0-4 wishlist suggestions now have protected database/API operations. Accepted active gift participants can lazily save drafts and explicitly complete Wishlist (1-4 suggestions) or Surprise me (zero suggestions); all personal preferences are optional. Participation changes invalidate old confirmation without deleting saved preferences. Organisers can retrieve completion states only, never another person's wishes/preferences.

The participant Gifting page intentionally remains **Not available yet** until Task4.2. This milestone provides backend contracts, not a finished gifting form, readiness dashboard, assigned-giver access or draw. Current schema, API, privacy, completion/retry/version policy, tests and manual backend instructions are in [TASK_4_1_REPORT.md](docs/TASK_4_1_REPORT.md). Earlier milestone sections below are historical. No dependency or environment variable was added.

Use the existing loopback-only Docker Desktop setup:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase db push --local --yes --agent no
npm run supabase:env
npm run db:types
npm run supabase:health
npm run dev -- --hostname 127.0.0.1
```

Apply the three Task4.1 migrations in order without resetting primary data. Existing .env.local remains ignored and actual. Local app3000, API54321, PostgreSQL54322, Studio54323 and Mailpit54324 remain on this machine; do not expose/tunnel them. Stop services with npm run supabase:stop.

New endpoints: GET/PUT `/api/v1/events/:id/my-profile` for the current eligible participant, and GET `/api/v1/events/:id/gifting-completion` for minimal controlling-owner indicators. Global account profile is separate. PUT is a complete snapshot with expected profile/event versions, stable request UUID, explicit complete/discard booleans and allowed config. Keep returned item IDs for editing; switching to Surprise me with saved items requires explicit discard. Never use a privileged key in the frontend. Future link rendering must escape plain text and use safe external anchors; this backend never fetches product links.

Verify with `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:db`, `npm run test:infra`, `npm run supabase:health`, slow `npm run test:auth:expiry`, `npm run test:auth:mail`, SQL lint and whitespace checks. Focused backend command: `npm run test:gifting`; API browser subset: `npx --no-install playwright test tests/e2e/gifting.spec.js --workers=1`. Build before browser tests. Replay uses a disposable database; normal/stress fixtures clean up only their owned data.

Task4.2/4.3, photos, recipient access, post-draw editing/notifications, matching/assignments, external delivery, full audit/retention workflows and production deployment remain deferred. No hosted link, purchase, primary reset, external send, commit, push or deployment occurred.

## Sprint 3 completion - Task 3.6

People now supports protected pre-draw participant removal with a required internal reason and two-stage account-bound rejoining. The organiser authorises an existing rejected/withdrawn/removed member; that same active verified account must explicitly accept while registration and capacity permit. Authorisation reserves nothing and sends nothing. The original member, completed registration rounds and private request decisions are retained. Internal reasons never appear in participant views. Cancelled participant views explicitly state the event no longer operates.

The current feature, schema, API, state, privilege and launch-dependency inventory is [SPRINT_3_SUMMARY.md](docs/SPRINT_3_SUMMARY.md). See [TASK_3_6_REPORT.md](docs/TASK_3_6_REPORT.md) for actual verification, capacity/performance results and manual steps, and [36 screenshots](artifacts/task-3-6/README.md). Earlier milestone sections below describe their historical checkpoint; removal/rejoining are no longer deferred. Sprint 4 has not started.

Use the existing Docker Desktop Localhost-only configuration and npm setup. Apply the single additional local migration without resetting primary data:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase db push --local --yes --agent no
npm run supabase:env
npm run db:types
npm run supabase:health
npm run dev -- --hostname 127.0.0.1
```

Local development: app http://127.0.0.1:3000, API 54321, PostgreSQL 54322, Studio 54323, Mailpit 54324. `.env.local` remains ignored and actual; no new environment variable or dependency is needed. Never expose these services or use a service key in the frontend. Stop with `npm run supabase:stop`.

After publication, use People to remove an eligible registered participant. Confirm the named person/event and internal reason. Use Authorise rejoining on that terminal member; the default opportunity lasts seven days or until the earlier registration deadline. The affected person finds it in their protected participant Home, confirms and accepts. A full or closed event prevents acceptance without consuming permission. Reload saved state after version conflicts; no silent merging. The owner revokes an unconsumed opportunity from People. Owner gifting participation remains in More/settings; owner removal/transfer is unavailable.

Verification: `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:db`, `npm run test:infra`, `npm run supabase:health`, `npm run test:auth:mail`, `npm run test:auth:expiry`, SQL lint and `git diff --check`. Focused scripts: `npm run test:membership`, `npm run test:capacity`. Stress uses genuine local verified accounts, four workers and paced Auth token setup; it takes roughly three minutes and does not change provider limits. Build before browser tests and avoid simultaneous browser servers/builds. Replay is disposable; no primary reset occurs.

Phone claims, gifting profiles, draws, messaging, external delivery, complete audit/retention and production deployment remain future work. No hosted project, paid service, external send, primary reset, commit or push was performed.

AnyGift is a mobile-first, year-round gift exchange application. Sprint 1's public frontend and Task 2.1's local Supabase infrastructure are verified. Task 2.1B resolved local networking with Docker Desktop's native Localhost-only setting; no firewall modifications were needed. Task 2.2 adds verified identity database tables and access controls; Task 2.3 implements local passwordless email OTP and cookie sessions. Task 2.4 adds the authenticated My Events, My Profile and Account Settings workspace. Task 3.1 adds the event/membership database foundation and protected draft-creation RPC; Task 3.2 adds the five-step event creation wizard, draft persistence, publication and minimal organiser-owned My Events.



## Participant registration and approvals - Task 3.5

Task 3.5 adds genuine general/email registration, event-specific names, pending applications, organiser review, pre-draw withdrawal, verified personal decline and participant Home/navigation. Earlier milestone sections are historical; current contracts and limits are in [TASK_3_5_REPORT.md](docs/TASK_3_5_REPORT.md).

With Docker Desktop **Localhost only**, use the existing local setup:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase migration up
npm run supabase:env
npm run db:types
npm run supabase:health
npm run dev -- --hostname 127.0.0.1
```

The environment helper preserves the existing public Supabase variables and APP_BASE_URL, and adds a random server-only `INVITATION_CONTEXT_SECRET` to ignored `.env.local` when absent. It is a 32-byte base64url AES key, never a Supabase privileged credential; no value is printed or committed. Restart after configuration changes. Intentional key rotation invalidates outstanding continuations. Keep `APP_BASE_URL=http://127.0.0.1:3000` locally; tests override port 3100. No new dependency or provider is needed.

Create/publish an exchange and copy a fresh link from People > Invitations. A participant opens it, selects **Continue to respond**, completes genuine email OTP using local Mailpit, then explicitly confirms an event display name and registration/request. Authentication alone never registers. General/open registers directly; general/approval-required saves a pending request without a place. Verified personal email invitations represent prior organiser selection and register directly. Ownership is checked against the current verified Auth email, never profile contacts or metadata. Phone issuance/manual sharing remains functional, but phone claiming and formal decline require future secure phone verification.

People > Registration requests provides real status counts/filters, private optional notes and confirmed approval/rejection. Existing pending requests can be reviewed after registration closes or the deadline passes, before the draw and while not cancelled; approval checks current eligibility/capacity. New submissions when full are rejected without a waitlist. Participant Home at `/events/[eventId]/participant` shows actual accepted/pending/history outcomes. Gifting, Chats and event-specific Profile remain unavailable. Dual-role switching changes navigation only; My Events includes genuine pending/rejected/withdrawn history without granting private event access.

Own pending/accepted non-organiser participation can withdraw with confirmation before the draw while open/closed. Organiser participation stays in existing settings. Rejected/withdrawn/removed outcomes cannot automatically rejoin; authorised reinstatement/removal is deferred. Joining grants no notification consent, populates no contacts and sends no external messages.

Continuation uses a 15-minute encrypted HttpOnly/SameSite cookie and one exact `/join/continue` redirect, keeping the original secret out of additional URLs/localStorage/database columns. Response forms are bound to that cookie so another tab cannot cause wrong-event registration. PostgreSQL registration RPCs require the original secret; a stored digest cannot substitute. Token pages retain the public field allowlist and no-store/noindex/no-referrer. Expired/tampered/changed contexts fail closed and require reopening the intended link. This transient encrypted context cannot recover old organiser links from hashes.

Run `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:db`, `npm run test:infra`, `npm run supabase:health`, `npm run test:auth:mail`, `npm run test:auth:expiry`, SQL lint and `git diff --check`. New focused command: `npm run test:registration`; browser subset: `npx --no-install playwright test tests/e2e/registration.spec.js`. Build first; avoid overlapping browser servers/builds. Database replay uses a disposable database and never resets primary data. See [48 screenshots](artifacts/task-3-5/README.md).

Troubleshooting: a missing/invalid continuation key requires environment setup and app restart. Context conflicts require reopening the intended link; version conflicts require reloading the saved outcome. Wrong-email errors reveal no target address. A full event creates no new requests; existing pending requests remain pending until capacity allows approval. Loopback links work only on this computer: do not expose Supabase or create tunnels. API 54321, PostgreSQL 54322, Studio 54323 and Mailpit 54324 remain local. Stop with `npm run supabase:stop`.

An email-only private pilot must disclose the phone limitation. Secure verification is required before any phone-claim pilot. Distributed throttling, infrastructure log redaction, retention/erasure and audit/outbox remain deferred. No Task 3.6 work, hosted project, paid service, primary reset, commit, push or deployment.

## Invitation management - Task 3.4 (historical milestone)

Task 3.4 adds general shareable links, individual phone/email invitations, explicit revocation/regeneration and safe public previews. Participant claiming, registration and approvals remain deferred. Earlier milestone sections below are historical snapshots; this section and [Task 3.4 report](docs/TASK_3_4_REPORT.md) describe the current implementation.

With Docker Desktop's existing **Localhost only** setting, run:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase migration up
npm run supabase:env
npm run db:types
npm run supabase:health
npm run dev -- --hostname 127.0.0.1
```

The environment helper preserves other local configuration and adds `APP_BASE_URL=http://127.0.0.1:3000` if missing. This trusted server-only origin constructs invitation links; never derive it from Host headers. HTTPS origins are supported for future deployment, but no production domain is assumed or configured. HTTP is allowed only on loopback. Keep the two existing public Supabase variables and `.env.local` Git-ignored. If the app uses a different local port, change APP_BASE_URL to that exact origin and restart it. Tests explicitly use port 3100. Supabase remains on API 54321, PostgreSQL 54322, Studio 54323 and Mailpit 54324; stop with `npm run supabase:stop`.

Sign in using the genuine local email code in Mailpit, create and publish an exchange, then open **People → Invitations** (`/events/[eventId]/people/invitations`). General links default to 30 days; individual links default to 7. Choose 1/7/30/90 days, capped by any earlier registration deadline. Issuance/replacement requires available pre-draw registration. One effective-active general and 200 active, unexpired individual invitations per event; expired/revoked history does not consume the quota. Inviting creates no membership and reserves no place.

Copy the new link/message immediately; only a hash is retained. Leaving/refreshing loses the visible secret. A lost-response retry recovers the invitation metadata without fabricating a link or rotating it. Regenerate with confirmation for a replacement: the predecessor remains permanently revoked. WhatsApp/email actions open manual composition only; AnyGift sends nothing and reports no delivery. Phone format validation is separate from ownership/WhatsApp availability. Nigeria is the first country option; international numbers and email aliases are supported.

Public `/join/[token]` previews show only approved event fields, never target contacts, account IDs, rosters, private locations or instructions. Token pages use visitor appearance rather than signed-in account personalisation to keep identity data off bearer URLs. They are private/no-store, noindex and no-referrer with local assets only. Invalid/unavailable links use generic messaging; no Accept/Decline action exists. **Loopback invitation links work on this computer only.** Do not expose Supabase or create a tunnel for cross-device sharing.

Verification commands: `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:db`, `npm run test:infra`, `npm run supabase:health`, `npm run test:auth:mail`, `npm run test:auth:expiry`, `npx --no-install supabase db lint --schema public --schema private --fail-on warning --agent no`, `git diff --check`. New focused suite: `npm run test:invitations`; browser subset: `npx --no-install playwright test tests/e2e/invitations.spec.js`. Build before browser tests and do not run concurrent browser servers. `test:db` includes the retained suites, invitations and seven-migration disposable replay without resetting the primary database.

Troubleshooting: a missing/invalid APP_BASE_URL blocks issuance before a secret is generated; restart after correcting it. On version/state conflicts reload saved invitations and event; check availability, the existing general link and active quota. Revoke an unwanted invitation to free a quota slot. If storage is blocked, enable per-tab session storage for safe request recovery; no contacts or secrets are stored there. Clipboard failures leave selectable text. Production distributed throttling, log redaction, history retention/erasure and claiming/contact verification remain launch work. See [security notes](docs/SECURITY.md) and [32 synthetic screenshots](artifacts/task-3-4/README.md).

## Event dashboard and management - Task 3.3 (historical milestone)

After the existing local setup, apply `npx --no-install supabase migration up`, regenerate with `npm run db:types`, then `npm run dev -- --hostname 127.0.0.1`. Sign in with a genuine local email code from Mailpit. Supabase remains local-only on API 54321, DB 54322, Studio 54323 and Mailpit 54324; no new environment variables or credentials.

My Events at `/dashboard` offers All/Organising/Participating/Drafts with actual event roles and deterministic newest-created/UUID ordering. Dual-role organisers appear once in All. Published `/events/[eventId]` now opens organiser Overview, with People, Draw, Updates and More navigation. `/people` shows safe actual memberships; `/settings` reuses the wizard to edit published pre-draw settings. Draw/Updates are explicit future-feature pages. Confirmed participant-only memberships get a minimal authorised Overview without organiser powers. Drafts continue in `/create/[eventId]`.

Overview shows real capacity and database-clock availability. An expired open deadline leaves stored status open but displays unavailable; refresh for a new timestamped check. Close/reopen/cancel require confirmation and expected versions. Reopening or saving published settings requires correcting/removing expired optional dates/deadline. Published cancellation needs a confidential reason; history/memberships remain, the reason is organiser-only and cancelled settings are read-only. No notifications or draws are triggered.

The original draft PATCH contract stays draft-only. Published changes use PATCH `/api/v1/events/:id/settings`; new members/close-registration/reopen-registration/cancel endpoints follow the same private versioned JSON/origin rules. SQL locks and exact retry receipts prevent silent overwrite/double transitions. See [Task 3.3 report](docs/TASK_3_3_REPORT.md), [API contracts](docs/API_SPEC.md) and [screenshots](artifacts/task-3-3/README.md).

Run the existing lint/typecheck/build/test/test:db/test:infra/health commands. New focused command: `npm run test:events:management`; browser subset: `npx --no-install playwright test tests/e2e/event-management.spec.js --workers=1` after a completed build, with no other browser server running. Preserve `.env.local` exclusions. No primary reset, hosted link, commit, push or deployment. Stop after Task 3.3; invitations, registration/approval/removal, gifting, matching, messaging, notification/audit integration and post-draw operations remain deferred.

## Event creation wizard - Task 3.2 (historical milestone)

Start Docker Desktop with its existing native Localhost-only setting, then run `npm ci`, `npm run supabase:start`, `npx --no-install supabase migration up`, `npm run supabase:env`, `npm run db:types` and `npm run dev`. Use the actual generated, Git-ignored .env.local; never add a service key. Open http://localhost:3000, sign in with a fictional development email and retrieve its genuine code from Mailpit http://127.0.0.1:54324. API http://127.0.0.1:54321, Studio http://127.0.0.1:54323 and PostgreSQL 127.0.0.1:54322 remain loopback-only. Existing installation/troubleshooting/stop instructions below still apply.

Create at `/create`; resume at `/create/[eventId]`; minimal summary at `/events/[eventId]`; My Events at `/dashboard` lists only genuine owned records. Five steps cover details, budget, participation, preferences and review. Continue saves at boundaries; Back preserves unsaved fields; Save draft / Save draft and exit are distinct from Publish. Refresh restores saved database values. A version conflict preserves entered values and requires explicit reload; no automatic overwrite. Publication opens registration without drawing or sending invitations. `/join` remains a public preview.

Exchange date/time/deadline are optional. A time requires a date; date-only intent is stored separately from an instant, including explicit midnight. IANA/DST conversion rejects nonexistent times and asks for a first/second occurrence for repeated times. Four budget modes use exact decimal strings and NGN/USD/GBP/EUR; changing currency never converts amounts. Capacity 3-50 counts only a participating organiser; the draw minimum is not a publication prerequisite. Settings for messaging/reveal configure future features only.

Verification: `npm run lint`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:db`, `npm run test:infra`, `npm run supabase:health`, `npm run test:auth:expiry`, `npm run test:auth:mail`, `npx --no-install supabase db lint --local --level warning --agent no`, `git diff --check`. `npm run test:events:wizard` runs the new standalone JWT suite; `npm run test:sql` runs SQL only. Migration replay uses a disposable database and never resets the primary. See [TASK_3_2_REPORT.md](docs/TASK_3_2_REPORT.md) for exact results, API contracts, limitations and screenshots under artifacts/task-3-2.

The earlier Task 3.1 section is a historical milestone snapshot: create/publication and My Events are now implemented as described here. Full organiser/participant dashboards, registration/invitations, audit integration, draw, messaging and external delivery remain deferred. No remote link, deployment or paid service is configured.

## Event/membership database foundation - Task 3.1 (historical snapshot)

Only `events` and `event_members` were added, with seven enums, explicit constraints/indexes, RLS and read-column grants. My Events still shows its honest empty state and does not query these tables. Create/join remain placeholders; no wizard, publication, registration, invitation or draw operations exist.

After starting the existing loopback-only stack:

```powershell
npx --no-install supabase migration up
npm run db:types
npm run test:db
npm run test:infra
npm run supabase:health
```

`create_draft_event(p_creation_key uuid, p_config jsonb)` is a database RPC for authenticated active accounts, not a Next.js event endpoint. It derives the owner from Auth and atomically inserts a draft plus its organiser membership. The UUID key is scoped to that owner and creation operation. Equivalent normalized configuration retries return the same event; conflicts fail. Dates/name/timezone may be absent in drafts; no fake values are inserted. Supported complete monetary configurations initially use NGN/USD/GBP/EUR with two decimals; format validation alone is not an ISO-currency registry check.

Ordinary clients have no raw writes to either table. SELECT uses explicit safe columns: event creation key/hash and membership administrative removal_reason are not selectable, even by an organiser. Only an active controlling organiser can call event_members_for_organiser for the full roster. Inactive accounts cannot read/create; participants read authorised non-draft events and only their own safe membership. service_role has read-only access to the new tables, not write/RPC permissions. Profiles/contact permissions are unchanged.

Profile FKs use RESTRICT: Auth deletion cascades into profiles only when no event/roster references block it. This prevents destroying shared events/other people's data. Explicit trusted event deletion cascades only that event's memberships. No public deletion or ownership-transfer workflow is provided; privacy-compliant anonymisation/transfer/deletion remains a launch requirement.

`npm run test:db` now runs pgTAP, the existing Auth/REST suite, `test:events` and disposable replay. Replay changes only a disposable DB and also verifies retry hashes survive an unrelated column. Fixture cleanup removes only events owned by newly created test accounts before deleting those accounts; no retention rule or policy is disabled. The health command now checks exactly four RLS-protected application tables while preserving the network guard. No dependencies, frontend queries or existing migrations changed.

Actual Task 3.1 results: 332 pgTAP checks, five existing Auth/REST tests, eight event/JWT tests, all 55 browser tests and all 29 infrastructure tests passed. Replay, real OTP expiry/Mailpit rendering, lint/typecheck/build, SQL lint, generated-type stability and loopback health passed.

See [Task 3.1 report](docs/TASK_3_1_REPORT.md) and [database definitions](docs/DATABASE.md) for the schemas, enum combinations, RPC inputs, concurrency conventions, actual results and limitations. Stop before Task 3.2.

## Account workspace - Task 2.4

After local OTP sign-in, `/dashboard` is My Events with a name-aware greeting, an honest empty state and links to the existing create/join previews. A basic profile prompt appears when the account has no name; there is no compulsory onboarding or draw-eligibility indicator. Mobile navigation stays visible; larger screens use a sidebar.

`/account/profile` loads your own real record and lets you save an optional full name, IANA timezone and English locale. Names are trimmed/NFC-normalized, allow international characters, reject control characters and are limited to 200 Unicode code points. Blank names become null. A searchable native timezone datalist uses available IANA identifiers; supported aliases are canonicalized by server Intl and still checked by PostgreSQL. A device-timezone suggestion is applied only after you save. English is the sole interface language. Verified authentication email is read-only. No avatar path is rendered as an image. Saving profiles/appearance requires JavaScript; sensitive forms use POST fallbacks so pre-hydration/native submissions never put details into URL queries.

`/account/settings` has account appearance, actual read-only notification configuration/verification/consent status, and sign-out. Authentication email never populates a notification contact. Notification/contact workflows and external delivery remain unavailable; there are no nonfunctional save buttons or invented notification counts.

Profile saves use `PATCH /api/account/profile`, requiring exactly full_name/timezone/preferred_locale. Appearance uses `POST /api/account/appearance` with theme_preference only; GET reads the active owner's preference for cross-tab synchronization. Unknown fields are rejected (400), including IDs, status, audit/verification/consent fields and avatar paths. Handlers independently verify Auth identity and active status, derive the target ID from the session, use only the public-key SSR client and preserve RLS. Same-origin JSON and the existing 2 KiB limit apply. Missing/inactive profiles cannot write. No migrations, grants, schema types or dependencies changed.

Appearance policy: visitors retain browser preference/system fallback; active accounts use their stored database preference on every fresh request/sign-in. Both Settings and the public footer use one controller. A manual change applies optimistically, saves through the authorized endpoint, then updates browser storage. A failed save restores the last confirmed account preference and browser value and announces failure. Device light/dark changes never write to the database. Signed-in tabs read their own database preference after storage events. An unsaved profile draft is retained until retry/navigation; it is never reported saved.

The root renders account appearance before paint; system mode uses the CSS media fallback plus the early bootstrap. Public content now renders per request rather than statically so a signed-in account's theme can be correct immediately. Rendered/auth/account responses are private/no-store; static assets remain cacheable. The public design/content is preserved. Each protected page independently checks access; the shared shell and Proxy are not authorization boundaries.

Run the existing local setup above/below, then `npm run dev`; sign in at http://localhost:3000/sign-in and use My Events / My Profile / Settings. New focused command: `npm run test:account:e2e` after `npm run build`. `npm test` runs all suites with one worker to keep real Auth rate-limit usage predictable. See [Task 2.4 report](docs/TASK_2_4_REPORT.md) for actual results, file inventory, screenshots and remaining manual checks. The historical Task 2.3 results below remain prior evidence, not a claim that its slow expiry test was rerun for this task.

Actual Task 2.4 results: **55 browser tests**, **29 infrastructure tests**, **159 pgTAP checks**, **five Auth/REST Node tests**, replay, lint, typecheck, build, SQL lint, loopback health and whitespace checks passed. No final failures/skips. Twelve mobile/desktop light/dark account screenshots are linked in the report. No migrations or dependencies changed.

## Passwordless authentication ? Task 2.3

Start the loopback-only local stack and apply pending migrations without resetting data:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase migration up
npm run supabase:env
npm run db:types
npm run supabase:health
npm run dev
```

Open http://localhost:3000/sign-in, enter a fictional address such as `giver@example.test`, and select **Continue with email**. Open [local Mailpit](http://127.0.0.1:54324), copy the newest AnyGift six-digit code, and enter it in the same sign-in tab. First verification creates an account using the existing safe-default trigger; later verification reuses it. `/dashboard` shows your own account and sign-out. `/create` remains a protected placeholder; `/join`, the landing page and legal placeholders remain public.

Local Auth uses six digits, 600-second expiry, a 60-second resend interval, email confirmation and signup. Both `confirmation` and `magic_link` templates use `supabase/templates/email-otp.html` with `{{ .Token }}`. Mail stays in Mailpit; no external SMTP is configured. Effective provider limits are 30 OTP requests and 30 verification attempts per five minutes per IP, with SMS disabled. CLI 3.5 overrides the configured `email_sent: 30` to 360,000/hour for its built-in Mailpit transport; this local-only discrepancy is reported by health checks. Custom SMTP requires credentials, so no dummy credentials or external transport were introduced. The 60-second per-recipient cooldown and IP limits remain enforced; production needs explicitly verified delivery limits. A countdown is UI guidance, not enforcement; the provider controls throttling. A resend may invalidate the earlier code. Use only the newest code.

Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are needed. `supabase:env` writes actual local public values to ignored `.env.local`; `.env.example` remains trackable. Never put service-role/secret keys in application environment variables. No new dependencies are required.

The auth routes are `POST /auth/request-code`, `POST /auth/verify-code` and `POST /auth/sign-out`; see [API contracts](docs/API_SPEC.md). `src/proxy.ts` refreshes cookies before matched auth/protected requests. Every protected page independently verifies `getUser()` and the current owner profile; missing/failed profiles fail closed. Only active profiles can enter the workspace or update permitted profile columns through REST. Redirects accept exactly `/dashboard`, `/create`, `/account/profile` or `/account/settings`. Authentication responses use private/no-store caching.

Sign-out revokes the current refresh session and clears local cookies. It does not delete profiles or other sessions. Already-issued JWTs can remain valid until their 3,600-second expiry; neither `getUser()` nor a valid JWT promises immediate revocation of every access token. Fresh database status checks and active-write RLS independently enforce account restrictions.

```powershell
npm run lint
npm run typecheck
npm run build
npm test
npm run test:infra
npm run test:db
npm run test:auth:e2e
npm run test:auth:expiry
npm run test:auth:mail
npm run supabase:health
npx --no-install supabase db lint --schema public,private --fail-on error
```

`npm test` includes the original 39 foundation cases (updated only where sign-in/create behaviour changed) and serial live-auth cases. Run one browser test command at a time: it owns port 3100. `test:auth:e2e` reruns just auth against a production build. `test:auth:expiry` deliberately waits 605 seconds using the actual configured expiry. `test:auth:mail` renders a genuine email through Mailpit and removes its code before saving a preview. Run it separately; do not lower expiry or provider limits for tests. Test-only administrators are restricted to synthetic fixture setup/cleanup. Only exact randomly generated fixture accounts and Mailpit message IDs are deleted. Live codes/tokens stay in memory; auth traces, videos and automatic screenshots are disabled. Saved auth screenshots contain an empty code field or fictional account information.

If sign-in fails, run `supabase:health`, check Mailpit for the newest email, wait at least 60 seconds before resending and check the configured hourly/IP limits. A provider outage returns a safe service error; it never establishes a session. Legal pages are still placeholders. Before production: approved legal content, HTTPS and trusted reverse-proxy origin handling, correct site/redirect URLs, approved external SMTP, abuse controls (including per-client server-side limits/CAPTCHA as appropriate), security review and real-device testing are required. No production delivery/deployment is configured.

Actual Task 2.3 verification on 4 December 2026: **46 browser tests** (39 foundation + 7 auth), **26 infrastructure tests**, **159 pgTAP assertions**, **five existing Auth/REST Node tests**, disposable migration replay, **one genuine expiry test** and **one genuine Mailpit-render test** passed. ESLint, strict typecheck, production build, local SQL lint, environment/network health and whitespace checks passed. No final failures or skips. See the [complete Task 2.3 report](docs/TASK_2_3_REPORT.md) for settings, commands, changed files, screenshots and limitations.

## Run locally

Use Node.js 24 and npm. Verified on Windows PowerShell with Node.js 24.13.0 and npm 11.8.0.

```powershell
npm ci
npm run dev
```

Open http://localhost:3000. The existing public frontend still runs without environment variables or Supabase. Client utilities validate environment variables only when called. Local environment files are ignored by Git; `.env.example` contains documented placeholders only.

For the production build locally:

```powershell
npm run build
npm start
```

## Included functionality

- Landing page with the AnyGift wordmark, “Make giving effortless.” tagline, Invite / Draw / Give explanation and year-round messaging.
- Shared responsive header and footer, labelled navigation, skip link, visible focus and controls at least 44px tall.
- Approved botanical green and neutral semantic tokens for light and dark appearance. System is the default; manual choices persist in browser local storage and sync across tabs. A static script restores the choice before paint where practical. Blocked storage still permits a temporary choice in the current tab.
- Locally served Inter variable font with system fallbacks, a provisional gift favicon and a botanical gift illustration. No remote font requests or analytics.
- Minimal transitions with reduced-motion support and layouts from 280px to controlled desktop widths.

| Route | Behaviour |
| --- | --- |
| `/` | Public landing page |
| `/#how-it-works` | Invite / Draw / Give section |
| `/create` | Active-account protected event creation placeholder |
| `/join` | Invitation/join placeholder |
| `/sign-in` | Unified email OTP sign-in / registration |
| `/dashboard` | Active-account My Events workspace |
| `/account/profile` | Own profile viewing and editing |
| `/account/settings` | Account appearance, read-only notification status and sign-out |
| `/account/restricted` | Restricted/unavailable account state with sign-out |
| `/privacy` | Clearly labelled privacy notice placeholder |
| `/terms` | Clearly labelled terms placeholder |
| Other paths | 404 with a link home |

## Identity database — Task 2.2

The local migration [20261204154846_identity_foundation.sql](supabase/migrations/20261204154846_identity_foundation.sql) implements only `public.profiles`, `public.contact_preferences` and the three enums `theme_preference`, `account_status`, `notification_channel`. The full [actual schemas and RLS/grant matrix](docs/DATABASE.md) document every column, default, constraint and foreign key. Other domain tables remain unimplemented. Task 2.3 adds the OTP interface described above.

A private Auth INSERT trigger creates safe default identity rows without trusting metadata or copying notification verification/consent. Global names stay nullable until event onboarding. Both foreign keys cascade authorised Auth deletion through profile to contacts; future event retention/anonymisation is a separate decision. Backfill/initialisation is idempotent and preserves existing data.

| Client | Profile read | Profile write | Contact preference read | Contact preference write |
| --- | --- | --- | --- | --- |
| Anonymous | Denied | Denied | Denied | Denied |
| Authenticated owner | Own row only | Five permitted columns, active accounts only | Own row only | Denied |
| Other authenticated user | Denied | Denied | Denied | Denied |
| Trusted service role | Explicit access | Explicit CRUD | Explicit access | Explicit CRUD |

Editable profile columns are `full_name`, `avatar_path`, `preferred_locale`, `timezone`, `theme_preference`. IDs, account status and timestamps are protected. All ordinary INSERT/DELETE/upsert attempts are denied; no table-level authenticated UPDATE grant exists. RLS does not replace grants: inherited TRUNCATE/REFERENCES/TRIGGER/MAINTAIN privileges were explicitly removed. Private functions cannot be directly executed by ordinary roles, and no privileged application client was introduced.

Notification contacts now reside in `public` for owner-only RLS reads, an explicit Task 2.2 decision relative to the earlier private-storage proposal. All contact/verification/consent writes remain reserved for future trusted workflows. A contact replacement clears that channel's verification/consent; no format check or Auth verification is treated as consent. See [security details](docs/SECURITY.md).

After starting the secured local stack, apply pending migrations without a reset:

```powershell
npx --no-install supabase migration list
npx --no-install supabase migration up
npm run db:types
npm run test:db
npm run supabase:health
```

`test:db` runs pgTAP through the installed CLI on `anygift-local`, then `test:auth` and `test:db:replay`. SQL fixtures roll back. Auth integration creates/deletes only its own fictional accounts and uses real local Auth JWTs for REST checks; test-only passwords and privileged keys remain in memory. No external notifications are sent. Replay uses a uniquely named disposable database with copied Auth schema definitions only, applies the actual migration, checks initialisation/RLS/grants and removes the disposable database. The primary database is never reset.

Actual Task 2.2 results on 4 December 2026:

| Check | Result |
| --- | --- |
| pgTAP schema/integrity/role tests | **151 passed**, no failures/skips |
| Local Auth/REST integration | **Four subtests plus parent: five Node tests passed**, no failures/skips |
| Disposable migration replay | Passed; disposable database removed |
| Frontend browser tests | **39 passed**, unchanged, in 36.2 seconds |
| Infrastructure tests | **21 passed**, count preserved |
| Lint, strict typecheck, production build | Passed |
| Local database lint | Public/private schemas passed, no errors |
| Local migration history | `20261204154846` applied, no pending migration |
| Infrastructure/network health | Passed; two identity tables with RLS, all services and loopback checks operational |
| Database types | Regenerated from the actual migrated schema |
| Fixture cleanup | Zero Auth test accounts remained; no disposable replay database remained |

The existing zero-migration infrastructure assertion was corrected to require exactly this identity migration, with seeds still disabled and explicit grants retained. Health now checks exactly the two identity tables and enabled RLS. No frontend tests or network-protection checks were removed. The first pgTAP attempt failed before assertions because the CLI assumed its default network; the runner now supplies `--network-id anygift-local`. Generated types receive whitespace-only cleanup so Git checks pass; their schema is not fabricated.

Created: the migration, `supabase/tests/database/identity.test.sql`, `tests/integration/auth-identity.test.mjs`, `scripts/test-identity-replay.mjs`. Updated: `package.json`, `scripts/supabase-local.mjs`, generated `src/lib/supabase/database.types.ts`, the single baseline migration assertion in `tests/infrastructure/supabase.test.mjs`, README, CHANGELOG, DATABASE, SECURITY, TEST_PLAN and the architecture note. Dependency versions and lockfile are unchanged.

Commands executed also included:

```powershell
npx --no-install supabase migration new identity_foundation
npx --no-install supabase test db --network-id anygift-local
npm run test:auth
npm run test:db:replay
npx --no-install supabase db lint --schema public --schema private --fail-on warning
npm run lint
npm run typecheck
npm run build
npm test
npm run test:infra
git diff --check
```

Read-only local SQL inspection checked default ACLs, role privileges, policies, timezone and cleanup counts before/after migration. The local replay uses schema-only `pg_dump` and scoped `psql` calls against a disposable database; no hosted, reset, commit, push or deploy command was executed. Manual follow-up: review the migration/grant matrix, run `test:db` and `supabase:health`, and inspect the two tables in local Studio. Do not implement Task 2.3 without a new instruction.

## Local Supabase infrastructure — Task 2.1

Task 2.1B resolved the networking blocker on 4 December 2026. The local PostgreSQL, API, Auth, Studio and Mailpit services are running and verified. Task 2.2 now adds the two identity tables and one local migration. Temporary test accounts were cleaned up; authentication interfaces/production flows and external delivery remain absent.

### Prerequisites and native network setup

Use Node.js 24, npm and Docker Desktop with Linux containers. Verified versions: Node.js 24.13.0, npm 11.8.0, Git 2.51.0, Docker Engine 29.10.1, Docker Desktop 4.101.0 and the project-local Supabase CLI 3.5.0. Initial container downloads need several GB of disk space. No hosted Supabase account, login, link or paid service is needed.

On Windows, open **Docker Desktop → Settings → Resources → Network → Port binding behavior**, select **Localhost only**, then **Apply & restart** if changing it. This native setting (`portBindingBehavior=local-only-port-binding`) was already enabled when Task 2.1B inspected this machine; the agent did not change it. Normal setup needs no Administrator PowerShell and no firewall rule. The setting applies to new Docker containers across Desktop, so consider other projects before changing it. [Docker port-binding settings reference](https://docs.docker.com/desktop/enterprise/hardened-desktop/settings-management/settings-reference/#port-binding-behavior).

The earlier project bridge option controlled the Engine network default but did not establish the effective Windows forwarding boundary. The former guard also required a firewall rule unconditionally on Windows, overlooking Desktop's native setting. Task 2.1B measured the actual forwarding path and replaced that prerequisite with stronger runtime checks. The previous wildcard-publication observation is retained in CHANGELOG; its historical Desktop setting cannot be reconstructed from the current file.

### Startup, environment and shutdown

From this checkout in a normal PowerShell terminal with Docker daemon access:

```powershell
npm ci
docker version
npx --no-install supabase config validate
npm run supabase:start
npx --no-install supabase migration up
npm run supabase:env
npm run supabase:health
npm run db:types
npm run dev
```

Configuration is already initialised. Do not run `init --force` over it. The stable CLI backend is used, not the experimental stack. All helper CLI calls go through project-scoped `npx --no-install supabase`; raw start/status output containing privileged local credentials is captured rather than printed. No application health/debug endpoint was added.

| Service | Actual local address | Publication |
| --- | --- | --- |
| Next.js frontend | http://localhost:3000 | Started separately with `npm run dev` |
| Supabase API gateway | http://127.0.0.1:54321 | TCP on IPv4/IPv6 loopback only |
| PostgreSQL | `127.0.0.1:54322`, database `postgres` | TCP on IPv4/IPv6 loopback only |
| Studio | http://127.0.0.1:54323 | TCP on IPv4/IPv6 loopback only |
| Mailpit captured-email inbox | http://127.0.0.1:54324 | TCP on IPv4/IPv6 loopback only |
| Auth, PostgREST and postgres-meta | Behind the API/Studio or internal Docker network | No separate host ports |

IPv6 loopback equivalents use `http://[::1]:<port>`; PostgreSQL uses TCP rather than HTTP. No UDP host ports are published. Realtime, Storage, Edge Runtime, analytics and the pooler are disabled until needed. Email verification is required, with six-digit codes, a ten-minute expiry and a 60-second resend interval. Mailpit captures future local test email. No external SMTP server, SMS provider, WhatsApp authentication or OTP flow is configured.

Stop only this project's stack while retaining data:

```powershell
npm run supabase:stop
```

Avoid `--no-backup` (deletes data) and `--all` (affects other projects). The guard also stops this project's stack if a startup or health network audit fails.

### What the startup guard actually verifies

The labelled `anygift-local` bridge remains configured with the loopback default. Before a fresh Windows startup, the helper checks Desktop's native Localhost-only setting and launches an empty, temporary Mailpit probe on the Studio port. It verifies the probe's published bindings, actual Windows TCP/UDP listeners, IPv4 and IPv6 localhost connections, rejected connections to every available preferred non-loopback IPv4/IPv6 address, and localhost HTTP. The probe sends no messages, contains no keys or user data, and is stopped/removed automatically.

After starting Supabase, the same checks cover **every actual published development port**. Unexpected ports/protocols, wildcard or non-loopback bindings/listeners, failed loopback tests, reachable interfaces or incomplete evidence fail the guard. A settings file or firewall rule alone cannot pass it. The health command repeats the network audit before checking services. Windows inspection uses only read-only PowerShell networking commands; no host firewall or global Docker setting is modified.

On 4 December 2026, all four development ports had Windows listeners owned by Docker Desktop's backend on `127.0.0.1` and `::1`. Eight loopback TCP probes succeeded; all 32 probes through eight preferred non-loopback addresses timed out, with none connecting. Timeouts alone are not treated as proof; the native setting, container bindings and absence of non-loopback Windows listeners provide the additional evidence. No UDP listeners existed on those four ports. Docker container metadata independently showed loopback-only publication. This proves the measured host-side boundary; a second physical device was not available for an independent LAN test.

Manual external-device check, on a second machine connected to the same Wi-Fi/LAN:

1. Find this development machine's LAN IPv4 address with `Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4` (use the correct adapter name for Ethernet).
2. On the second Windows machine, run `54321..54324 | ForEach-Object { Test-NetConnection -ComputerName <HOST_LAN_IPV4> -Port $_ }`. Every `TcpTestSucceeded` must be false. Browser requests to the same address/ports must fail as well.
3. If the network supplies an IPv6 address, repeat for that non-loopback IPv6 address. For link-local IPv6 use the interface scope appropriate to the second device.
4. Confirm localhost still works on the development machine. If any external connection succeeds, stop Supabase and investigate before using it.

### Firewall fallback review

`scripts/Protect-LocalSupabase.ps1` remains unchanged as an **unused, unverified fallback**, not a setup requirement. No AnyGift firewall rule is installed or has been applied by the agent. Do not run it for the native solution.

For review, it would create one named inbound **TCP-only** block rule on ports 54321–54324 across Domain, Private and Public profiles. It affects no UDP ports. Its IPv4 ranges exclude 127.0.0.0/8 and its IPv6 range starts at ::2 to preserve ::1. It has no program restriction, so its intended scope includes Docker Desktop's backend listeners on those ports. That intended coverage is not proof of effective filtering: it would still require listener/connectivity tests and an independent device test. Existing rules are inspected and never overwritten; unrelated rules and global profiles are untouched.

If a future native-binding failure genuinely requires it, provide its complete contents for review and obtain fresh explicit approval first. Only after approval, an Administrator PowerShell terminal could run `& 'C:\Users\Chidera Aniekwe\Projects\AnyGift\scripts\Protect-LocalSupabase.ps1' -Apply`. To reverse that fallback after stopping Supabase, an administrator could run `Remove-NetFirewallRule -Name 'AnyGift-Supabase-Block-Network-Inbound'`; this reversal has not been executed. The current startup guard does not accept rule existence as a substitute for native binding evidence.

### Environment variables and client use

`.env.example` is trackable. The actual `.env.local` was created from running local CLI status and is excluded by Git. Only these public entries were written:

- `NEXT_PUBLIC_SUPABASE_URL` ← local `API_URL`.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ← actual local `PUBLISHABLE_KEY` (`sb_publishable_...`). If a CLI supplies only legacy `ANON_KEY`, its anon JWT maps to this same variable; privileged roles are rejected.

No privileged key, database password or signing material is printed or stored in the example. Unrelated `.env.local` entries are preserved. Restart development or rebuild after changing public variables, since Next.js inlines browser values at build time.

Import clients separately from `@/lib/supabase/browser` and `@/lib/supabase/server`. Both expose `createClient` and default to the generated local `Database` type. The server module uses `server-only`, awaits Next.js cookies, creates a client per request and disables shared fetch caching. An authentication Route Handler must pass and return its actual `NextResponse` so cookie writes and SSR cache-protection headers travel together. Cookie writes without a response fail explicitly. Task 2.3 adds session-refresh Proxy and independent page identity/status checks. Landing, join and legal pages still work without Supabase; sign-in requires local Auth for requests.

### Migration and database type workflow

`supabase/migrations/` contains the approved Task 2.2 identity migration. Only profiles/contact preferences are implemented; no event tables or seed users exist. Auto-exposure is disabled, and the migration supplies explicit grants and RLS. Later migrations need the same controls and tests.

For a later **approved schema task**, create a migration using `npx --no-install supabase migration new <name>`, review its SQL/RLS/grants, then apply locally using `npx --no-install supabase migration up`. CLI 3 targets the local stack by default. Do not add `--remote`, link a hosted project, run `db push` or reset data without separate approval.

```powershell
npx --no-install supabase migration list
npx --no-install supabase db lint --schema public --fail-on warning
npm run db:types
```

`db:types` runs `npx --no-install supabase gen types --lang typescript --schema public` and replaces `src/lib/supabase/database.types.ts` only after successful output validation. Types were generated from the actual running local schema; public contains two identity tables and three enums, with no public RPC functions or views. Generated Update shapes do not grant permission to modify protected columns. The file is reproducible tooling output, not a manually fabricated schema. CLI 3 uses local-by-default targeting rather than the older `--local` flag.

### Verification and troubleshooting

Task 2.1B verification results are recorded below and in CHANGELOG. `supabase:health` checks container state and network isolation, PostgreSQL readiness, exact identity-table scope and RLS, API/Auth endpoints, Auth settings, Studio and Mailpit. It sends no OTP or email.

- Docker pipe denied: ensure Docker Desktop is running in Linux-container mode and the terminal has daemon access. Coding sandboxes may need a permitted execution context; Administrator PowerShell is not otherwise required.
- Native setting missing or preflight fails: select **Localhost only**, Apply & restart Desktop, then rerun `supabase:start`. Do not bypass the guard or disable Windows Firewall.
- Port conflict: inspect `docker ps` and listeners for ports 54321–54324. Do not stop unrelated services. A failed startup retains local data.
- Health/type generation failure: start the secured stack first. Do not paste raw CLI status/debug output, which may contain privileged credentials, into logs or tickets.
- Interrupted preflight: inspect `docker ps` for `anygift-network-preflight`; it is an empty test inbox and can be stopped. Normal completion removes it automatically. The stopped earlier `anygift-binding-probe` remains from Task 2.1.
- The Windows host listener audit is verified on this machine; external-device, other-OS and other Docker backend verification remain manual. Do not infer those results from unit tests.
- Helpers/tests emit a harmless Node `MODULE_TYPELESS_PACKAGE_JSON` notice. Existing ESLint 9 deprecation and browser runner `NO_COLOR`/`FORCE_COLOR` notices remain unchanged.

### Task 2.1B actual verification results — 4 December 2026

| Command/check | Result |
| --- | --- |
| `npm run lint` | Passed, zero warnings |
| `npm run typecheck` | Passed with actual generated types |
| `npm run build` | Passed with .env.local; public routes remain static |
| `npm test` | All original 39 Chromium tests passed in 31.8 seconds |
| `npm run test:infra` | 21 passed, none failed or skipped |
| `npm run supabase:start` | Passed native forwarding preflight and all post-start network checks |
| `npm run supabase:health` | Passed network, environment, PostgreSQL, API, Auth, Studio and Mailpit checks |
| `npm run supabase:env` | Actual local publishable configuration written without printing key values |
| `npm run db:types` | Generated src/lib/supabase/database.types.ts from the local public schema |
| `npx --no-install supabase config validate` | Valid/complete, no errors/warnings/remotes |
| `npx --no-install supabase migration list` | Local target, no application migrations; .gitkeep skipped as a non-SQL placeholder |
| `npx --no-install supabase db lint --schema public --fail-on warning` | Passed; no schema errors |
| Port/listener inspection | Four TCP ports on 127.0.0.1 and ::1; no UDP listeners on those ports |
| Connectivity | 8 loopback TCP connections succeeded; 32 non-loopback attempts timed out, none connected |
| Firewall fallback | Absent; script unchanged and unused |
| Git/environment checks | .env.local ignored and untracked; generated schema types trackable |

One initial Task 2.1B preflight failed because the measurement used an IPv4-only TcpClient for an IPv6 address. The probe was stopped automatically. The measurement was corrected to select the address's socket family; all subsequent real IPv4/IPv6 checks passed without relaxing the guard.

## Task 2.1B files and commands

Updated: `scripts/supabase-local.mjs`, `src/lib/supabase/browser.ts`, `src/lib/supabase/server.ts`, README, CHANGELOG and the architecture implementation note. Added: `scripts/supabase-network.mjs`, `scripts/Inspect-LocalSupabaseNetwork.ps1`, `tests/infrastructure/network.test.mjs` and the actual generated `src/lib/supabase/database.types.ts`. `.env.local` was generated locally and remains ignored. No dependency versions, frontend source, business migrations, existing browser tests or firewall rules were changed.

Inspection and verification used `docker version`, `docker info`, `docker network inspect anygift-local`, `docker ps`, `docker inspect`, the Desktop port-binding setting, read-only Windows listener/interface/firewall queries, a temporary empty container probe, and:

```powershell
npm run supabase:start
npx --no-install supabase migration up
npm run supabase:env
npm run supabase:health
npm run db:types
npx --no-install supabase config validate
npx --no-install supabase migration list
npx --no-install supabase db lint --schema public --fail-on warning
npm run lint
npm run typecheck
npm run build
npm test
npm run test:infra
git check-ignore .env.local
git diff --check
```

No remote project, external send, business table, auth flow, deployment, commit or push was performed. Stop at Task 2.1; Task 2.2 requires a new instruction.

## Structure and changed files

The Sprint 1 files below are retained. Planning documents remain in place; Task 2.1 appends an implementation note to the architecture document. The original frontend foundation inventory is:

```text
.gitignore
eslint.config.mjs
next.config.ts
package.json
package-lock.json
playwright.config.ts
tsconfig.json
src/
  app/
    globals.css
    icon.svg
    layout.tsx
    not-found.tsx
    page.tsx
    create/page.tsx
    join/page.tsx
    sign-in/page.tsx
    privacy/page.tsx
    terms/page.tsx
  components/
    placeholder-page.tsx
    layout/site-header.tsx
    layout/site-footer.tsx
  features/
    appearance/theme.ts
    appearance/appearance-select.tsx
    landing/gift-illustration.tsx
tests/e2e/foundation.spec.ts
```

Routes compose shared layout and components; appearance and landing concerns live in feature folders. Later domain modules should be added only with their approved milestones. Generated `.next/`, `next-env.d.ts`, test results and dependencies are ignored. Unused scaffold graphics were removed.

## Dependencies

Installed direct versions are recorded below; `package-lock.json` records the complete dependency tree.

| Purpose | Installed packages |
| --- | --- |
| Application | `next@16.5.0`, `react@19.3.1`, `react-dom@19.3.1` |
| Icons and local typography | `lucide-react@1.87.0`, `@fontsource-variable/inter@5.3.0` |
| Styling | `tailwindcss@4.3.3`, `@tailwindcss/turbopack@4.3.3` |
| Type checking | `typescript@5.9.3`, `@types/node@20.19.43`, `@types/react@19.3.3`, `@types/react-dom@19.3.0` |
| Lint | `eslint@9.39.5`, `eslint-config-next@16.5.0` |
| Browser and accessibility tests | `@playwright/test@1.65.2`, `@axe-core/playwright@4.14.1` |
| Supabase clients | `@supabase/supabase-js@2.120.0`, `@supabase/ssr@0.12.7`, `server-only@0.0.1` |
| Project-local Supabase CLI (development only) | `supabase@3.5.0` |

Next.js 16.5.0 matched the npm registry's stable `latest` tag during setup. ESLint 9 was selected because the generated Next.js config's React, import and accessibility plugins declare peer support through version 9. npm marks ESLint 9 deprecated; revisit this development tooling choice when those plugins support ESLint 10. No UI component library was needed for this small milestone.

## Verification

Install the test browser once, then build before running the browser suite:

```powershell
npx playwright install chromium
npm run lint
npm run typecheck
npm run build
npm test
```

`typecheck` generates Next.js route types before running strict TypeScript checks. `npm test` starts and stops its own production server at http://127.0.0.1:3100; keep that port free. `npm run test:ui` opens the optional Playwright test interface after a build.

Sprint 1 results on 4 December 2026 (historical):

| Command/check | Result |
| --- | --- |
| `npm run lint` | Passed, zero warnings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; public pages prerendered as static content |
| `npm test` | 39 Chromium tests passed in 37.3 seconds |
| Axe accessibility scans | No violations in 12 scans: six pages in light and dark modes |
| Responsive checks | No horizontal overflow on seven routes at 280, 320, 390, 768, 1024 and 1440px in both themes; tested controls at least 44px tall |
| Keyboard | Skip link, main focus, visible link focus, route activation and native appearance selection passed |
| Appearance | System changes, manual persistence across reload/navigation, tab sync, invalid preferences and blocked storage passed |
| Additional checks | 200% text resizing, reduced motion, no-JavaScript system dark appearance and link navigation passed |
| Landing browser console / requests | No errors or external requests observed in the test |
| Screenshot review | Desktop light, compact 280px light and 390px dark layouts visually inspected |

Initial build attempts hit a sandbox `spawn EPERM` restriction and then a scaffold favicon removal during a running build. The final build ran successfully with worker process permissions after source changes settled. Test runner output included a harmless inherited `NO_COLOR` / `FORCE_COLOR` environment warning. Installation reported zero audited vulnerabilities.

## Setup commands used

Read-only inspection used `rg --files`, `Get-Content`, `Get-Command`, `Get-Location`, `node --version`, `npm --version`, `git status --short` and `git rev-parse --show-toplevel`. Registry checks used `npm view next version` and `npm view create-next-app version`; the initial sandbox attempts failed because npm was offline/network restricted, and permitted network access succeeded.

The scaffold was created in a temporary OS directory with:

```powershell
npm exec --yes --package=create-next-app@16.5.0 -- create-next-app $scaffoldPath --ts --tailwind --eslint --app --src-dir --import-alias '@/*' --use-npm --no-react-compiler --disable-git --skip-install --no-agents-md --yes
npm install lucide-react @fontsource-variable/inter
npm install --save-dev @playwright/test @axe-core/playwright
npm install --save-dev eslint@^9
npm exec playwright install chromium
npm ls --depth=0
git diff --check
```

`$scaffoldPath` was an empty temporary directory named `anygift-foundation-20261204`. Generated files were copied only after checking for destination conflicts, excluding the generated README. Existing Git history and all planning documents were retained. No commit, push, external message or deployment was performed.

## Limitations and manual review

The public gift-exchange features remain a frontend preview; local passwordless authentication is implemented through Task 2.3. Other domain migrations, production authentication flows, event creation, matching, messaging, WhatsApp, external email/SMS, payments and deployment remain outside this task. Privacy and terms pages require legal content and review before launch. The name and provisional wordmark/icon still need clearance.

Chromium emulation and automated scans do not establish full WCAG conformance, real-device compatibility or performance targets. Safari/iPhone, Samsung Internet, Android Chrome, WhatsApp's browser, iPad, fold/unfold transitions, screen readers, actual browser zoom and slow-network/performance measurements remain unverified. The 200% check is text resizing, not a claim of manual browser zoom testing.

Manual review steps:

1. Run the app and inspect the landing page on desktop and actual target phones/tablets, including landscape and safe areas.
2. Use Tab, Shift+Tab and Enter through the header, calls to action, footer and Appearance menu. Check the skip link and visible focus.
3. Change Appearance between System, Light and Dark, reload and navigate between placeholders. With System selected, change the OS preference.
4. Open each navigation destination, confirm its placeholder label, return home and try an unknown URL.
5. Check 200% browser zoom, screen reader landmarks/headings/control labels, and slow-network/font loading on target browsers.

Sprint 2 Tasks 2.1-2.4 are complete locally within the approved email/account scope. Sprint 3 requires a new instruction. SMS, contact linking/replacement and public-launch controls remain deferred.

## Documentation

- [AGENTS.md](AGENTS.md) — repository instructions
- [Product requirements](docs/PRD.md) — requirements and journeys
- [Architecture](docs/ARCHITECTURE.md) — stack, infrastructure and cost assumptions
- [Database](docs/DATABASE.md) — logical schema
- [Business rules](docs/BUSINESS_RULES.md) — state, matching, repair and notification rules
- [Design system](docs/DESIGN_SYSTEM.md) — tokens and responsive patterns
- [API specification](docs/API_SPEC.md) — proposed endpoints
- [Security](docs/SECURITY.md) — access control, privacy and launch gates
- [Test plan](docs/TEST_PLAN.md) — acceptance tests
- [Roadmap](docs/ROADMAP.md) — milestone order
- [Foundation task](prompts/01-foundation.md) — current task scope
- [Changelog](CHANGELOG.md) — history

## Open decisions

AnyGift name conflicts with an existing gifting service; clearance pending. SMS provider, exact matching solver, Meta sender/templates/consent, production cost and legal review pending. Proposed limits, retention and additional capacity settings are subject to review. Logical schema is not executable DDL. No production claims.

Official references: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Codex](https://developers.openai.com/learn/codex), [Supabase](https://supabase.com/docs), [WhatsApp](https://developers.facebook.com/docs/whatsapp/).
