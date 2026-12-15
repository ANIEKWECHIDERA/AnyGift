# Task 5.4 verification report

Started 14 December 2026; final review 15 December 2026, Africa/Lagos. Started from clean checkpoint `c3740ef`. Existing Task5.3 work was preserved. This report covers local Task5.4 only; no commit, push, hosted database, external delivery, paid service, primary reset or deployment is authorized or performed.

## Stage outcomes and implementation

5.4A adds assignment-aware read-only recipient preferences and an own event-name form. Its first genuine database gate passed 15 tests, extended to 19 for cross-event privacy, historical null names and provider/revoked sessions. Seven focused draw/recipient browser tests passed. Existing readiness passed17 and the original1481 pgTAP checks remained, with new ACL/name checks added. No administrative endpoint was enabled before this gate.

5.4B adds the separate authority/challenge/audit infrastructure. The initial genuine OTP/transaction gate passed8 tests before HTTP/UI activation; later scope, prior-code, cancellation, immutable audit, provider-race and deferred-failure cases extend it to 15. Five final administrative browser journeys passed, including participating-owner access and a real committed response followed by dropped delivery. Real elapsed five-minute authorization and ten-minute provider OTP expiry passed3 checks without clock/provider overrides.

5.4C retains the solver, exclusions, atomic/versioned/idempotent draw, immutable history, permanent lifecycle and personal reveal. Review tightened explicit live-session/not_after checks, stale personal GET context, durable revocation and App Router state clearing. The complete final browser invocation executed all 123 cases: 122 passed and one new measurement assertion sampled a streamed form while it was hidden. The assertion now explicitly waits for the visible input; all five cases in the affected disclosure file passed in the rerun (4.2 minutes). All 123 distinct browser cases therefore have successful coverage across the full and corrected-file runs; this is not presented as a clean full invocation. The subsequent 7-case draw/recipient rerun also passed, and final screenshots were regenerated. The complete final database chain passed with both additional direct failure/concurrency cases.

## Actual migrations and schema

The preceding24 applied migrations are unchanged. Eight forward-only local migrations create no later business domain:

| Migration | Purpose |
|---|---|
| 20261214120000_recipient_names_and_access.sql | Own versioned name, new-draw name gate, recipient projection |
| 20261214123000_administrative_disclosure.sql | Separate key store, protected challenges, append-only audit, scoped operations |
| 20261214124500_disclosure_revocation.sql | Durable account/Auth/session/event revocation |
| 20261214125000_draw_session_lifetime.sql | Session lifetime checks and protected cancellation |
| 20261214130000_draw_recovery_session_checks.sql | Live-session preparation and aggregate recovery |
| 20261214131500_disclosure_row_references.sql | Duplicate-name-safe draw-local mapping numbers |
| 20261214140000_scope_deadline_rechecks.sql | Final session/deadline rechecks after waits/projection/writes |
| 20261214141500_readiness_durable_history.sql | Preserve first-history readiness denial alongside name refinement |

There are8 public application tables and9 private relations. New private tables are disclosure_attestation_keys (3 columns), disclosure_authorizations (17) and assignment_disclosure_audit (9). Keys are32 random bytes; audit contains id,event,draw/version,actor,authorization reference,fixed action,DB timestamp and successful outcome. It contains no mapping/preferences/code/token/key. Restrictive FKs preserve history; session UUIDs deliberately have no restrictive Auth-session FK so logout works. Private data is omitted from generated public types. Current public types were regenerated and verified stable against the actual migrated schema.

Names remain structurally nullable before the checkpoint and in historical storage. New draws require meaningful1-200 Unicode characters after canonical trimming, without controls. Duplicate/international names are accepted. An accepted gift participant can correct only their own name pre-draw with expected member/event versions; meaningful changes advance both versions once and stale preparation is rejected. No account name/contact is substituted. Historical assignment/name data is not rewritten, and draw-integrity constraints do not retroactively enforce current moderation or names.

## Routes, projections and authority

| HTTP endpoint | Exact input | Output |
|---|---|---|
| GET /api/v1/events/:id/my-recipient | Required X-AnyGift-Member/Period/Draw; no query | Own context, recipient name, preferences_available and explicit preferences/null |
| POST /api/v1/events/:id/my-name | X-AnyGift-Member header; display_name, expected_version, expected_event_version | Saved name/member/event versions |
| POST /api/v1/events/:id/draw/admin-reveal/request | confirmed:true | challenge_id, challenge_expires_at |
| POST /api/v1/events/:id/draw/admin-reveal/verify | challenge_id, six-digit code | authorization_id, expires_at; session only through intended SSR cookies |
| POST /api/v1/events/:id/draw/admin-reveal | authorization_id, confirmed:true | event_id, draw_version, disclosed_at, assignments |
| POST /api/v1/events/:id/draw/admin-reveal/cancel | challenge_id | cancelled:true |

All eight new public RPCs return jsonb. Exact installed signatures are:

```sql
public.save_my_event_name(p_event_id uuid, p_expected_version integer,
  p_expected_event_version integer, p_display_name text)
public.my_recipient_profile(p_event_id uuid, p_expected_member uuid,
  p_expected_epoch text, p_expected_context text)
public.request_assignment_disclosure(p_event_id uuid, p_confirmed boolean)
public.arm_assignment_disclosure(p_payload text, p_key_id uuid, p_mac text)
public.assignment_disclosure_challenge(p_event_id uuid, p_challenge_id uuid)
public.authorize_assignment_disclosure(p_payload text, p_key_id uuid, p_mac text)
public.disclose_event_assignments(p_event_id uuid, p_authorization_id uuid,
  p_confirmed boolean)
public.cancel_assignment_disclosure(p_event_id uuid, p_challenge_id uuid)
```

These are narrow authenticated operations; the two attestation RPCs additionally require the independent server HMAC. There is no ordinary raw-table grant or general privileged RPC executor. Internal envelopes contain fixed purpose, actor, event, challenge and expiry; verification additionally contains resulting session and a non-usable provider-token fingerprint. The key identifier and MAC are separate RPC arguments, never frontend input.

Administrative assignment rows have only row,recipient_row,giver_display_name,recipient_display_name. Numbers are scoped to the exact draw and distinguish duplicated names without private assignment/draw/roster UUIDs. No recipient preferences are included. Full mapping is absent from ordinary pages, aggregate receipts, GET/prefetch and browser storage. Administrative GETs return405. Mutation JSON is bounded/allowlisted and same-origin protected. Errors preserve400/401/403/indistinguishable404/409/429/503 without SQL, provider credentials or account-existence details. An unconfirmed disclosure response may have consumed its authorization; there is no map recovery receipt.

Recipient lookup derives the giver from Auth and recipient from the committed active assignment. It independently checks active eligible identity, live session/not_after, exact current gift membership/epoch/draw, personally revealed timestamp and same-event recipient/profile/roster relationship. Sorted relevant Auth SHARE, current session SHARE, sorted profile SHARE and event SHARE locks protect final read eligibility. GET writes no reveal metadata. Allowed data is mode, ordered1-4 ideas or explicit Surprise me, item names/descriptions/validated links, colours,hobbies,brands,sizes,avoid/restrictions/note. Safe budget/date come from the independently authorized event workspace. No Auth contacts/global IDs, administrative notes, profile/item IDs, receipts, incoming giver or another event's profile is projected. Inactive/unavailable recipients produce preferences_available:false without changing mappings or disclosing moderation details.

The read-only UI omits empty optional sections, uses native optional disclosure, preserves approved budget/date information and labels external links with noopener/noreferrer/no-referrer. It never fetches product URLs, metadata or images. Wishlist ideas are guidance; Surprise me does not invent suggestions. Post-draw profile editing remains blocked until separately authorized Sprint6 work.

## Genuine reauthentication and provider behavior

Installed provider behavior was inspected against the pinned [GoTrue2.199.0 OTP handler](https://github.com/supabase/auth/blob/v2.199.0/internal/api/otp.go), [verification handler](https://github.com/supabase/auth/blob/v2.199.0/internal/api/verify.go), [mail issuance](https://github.com/supabase/auth/blob/v2.199.0/internal/api/mail.go) and [token hashing](https://github.com/supabase/auth/blob/v2.199.0/internal/crypto/crypto.go), plus installed JS2.120.0/SSR0.12.7 code and real implicit/SSR-PKCE flows. The reauthenticate nonce is a password-change facility; it was not treated as a generic verifyOtp proof. Actual email OTP verification creates a new genuine OTP session. Neither JWT iat, refresh time, metadata nor a client boolean is accepted as evidence.

The server reserves a challenge for the authenticated controlling organiser and actual active draw after explicit confirmation. It requests an OTP only for the existing verified Auth email with shouldCreateUser:false; client destinations are rejected. The separate arm attestation captures a newly issued provider-token fingerprint whose issuance follows challenge creation and differs from the prior token. GoTrue's SHA224(email+OTP), with an optional PKCE prefix in storage, is fingerprinted again with SHA256; no usable token_hash or plain OTP is retained. A code valid before this challenge is insufficient.

The server genuinely verifies the submitted code with Supabase, checks the same actor, then signs a distinct verification envelope bound to the resulting session and fingerprint. PostgreSQL independently checks original and resulting live sessions, OTP AMR/session creation after issuance, current actor/email/event/draw and unexpired armed challenge. It stores one authorization for at most300s, also bounded by the600s challenge. Provider six-digit/600s/60s resend and per-IP30 request/verification limits remain unchanged; application requests are one/minute and six/ten minutes per actor. Mailpit is loopback-only; no production SMTP/provider is enabled. The local CLI hourly email override remains the documented prior limitation.

Fresh verification runs in a request-local public-key client with persistence, automatic refresh and URL detection disabled. It writes no cookies. The server checks the verified user against the original actor and completes the scoped database authorization using that new session before copying it to the existing SSR cookie client. Failed or mismatched verification never replaces the original account session; an unused new session is revoked on a best-effort basis. Tokens remain in server memory and the existing SSR session cookies, never JSON or logs.

Administrative authority uses separate ANYGIFT_DISCLOSURE_KEY_ID / ANYGIFT_DISCLOSURE_ATTESTATION_KEY and private store, with domain anygift.assignment.disclosure.v1. Arm and verification have distinct fixed purposes. Exact internal UTF8 JSON is HMAC-SHA256 authenticated; envelopes expire after90s, are rechecked after waits and never enter frontend requests/results. The initial-draw key/domain cannot authorize this operation. Configure/rotate generates keys in PostgreSQL without key literals in SQL statements, captures values only in memory and writes ignored local environment atomically. Rotation rejects unaccepted attestations; already authorized bounded scopes retain expiry/revocation. No general privileged client or execution endpoint is introduced.

## Transactions, revocation, audit and recovery

Challenge quota reservation serializes the actor with Auth UPDATE, then sessions/profiles/event before challenge writes. Other phases take disclosure key SHARE first when relevant, then Auth SHARE, sorted applicable sessions SHARE, profile SHARE, event SHARE and authorization UPDATE. Unrelated callers fail before costly event locks. Identity and not_after are rechecked after waits. Provider calls happen outside the database transaction. Trusted physical administration must retain the documented lock order; arbitrary inverted administration can deadlock and fails closed.

Disclosure independently revalidates active controlling authority, both sessions, actual active draw/lifecycle, fixed purpose, resulting session, expiry, unconsumed scope and confirmation. Audit insertion, authorization consumption and minimal projection commit together. Immediate and deferred audit failures leave no mapping/audit/consumption; genuine independent backends prove one winner under competing consumption. Successful delivery loss stays consumed and audited, needs fresh verification and changes no event version, draw, assignment or personal reveal timestamp.

Profile status, Auth email/eligibility, session deletion/expiry and event/draw changes cancel pending/armed/authorized scopes durably. Reactivation or restoration does not revive them. Actual provider logout and ban-race tests exercise the live boundary. Audit update/delete is denied even to ordinary physical maintenance without the explicit existing transaction-local fictional-maintenance opt-in; normal PostgREST callers cannot enable that boundary. Raw audit/challenge/key access is denied to every application/provider role. Audit proves an authorized release transaction, not human observation, and intentionally records successful disclosures only. Retention/anonymisation/deletion integration remains separately approved work; no general audit platform or purge API exists.

## Privilege matrix and confidentiality review

| Identity | Private relations/helpers | New public RPCs |
|---|---|---|
| PUBLIC / anon | No schema/raw/helper access | Denied |
| authenticated | No raw access | Narrow authenticated operations; arm/authorize additionally HMAC-gated |
| service_role / authenticator / supabase_auth_admin | No new raw/helper access | Denied |
| postgres / trusted physical admin | Owner authority | Outside ordinary-client confidentiality guarantees |

Definers are postgres-owned with secure empty search_path and qualified objects; explicit revocation precedes grants. All new private tables have RLS and no client policies. The latest user Task5.4 explicitly authorizes this narrowly verified organiser exception to AGENTS' ordinary-client full-map rule. Existing ordinary secrecy, frozen exclusions, successful ledger, immutable history, deferred FKs, role boundaries and lifecycle restrictions are preserved. No policy is disabled, inherited grant assumed safe, service key added to the application or remote database connected.

The new UI requires confirmation before requesting a code and a final deliberate release, starts on safe Cancel, labels/clears OTP input, announces errors/progress, restores focus on Hide and renders a bounded accessible table. Mapping stays only in component state; Hide, focus/blur/visibility/pagehide/navigation clear it. A per-server-render React key prevents App Router refresh from retaining sensitive client state. No map appears automatically on focus/refresh, in local/session storage, or as export/share/print output. Raw previously seen information cannot be undone and idle visible views are not instantaneously remotely erased. Conditional matching fairness, small-group inference and physical-admin limitations remain explicitly documented.

## Verification ledger

Focused runs overlap the complete suites and are not added to final unique totals.

| Check | Actual current result |
|---|---|
| Complete database chain | Passed: 1,665 pgTAP / 15 files and 290 JWT/REST checks / 19 suites; no skips |
| Disposable replay | All 32 migrations passed; disposable DB removed, primary preserved |
| Recipient browser rerun | All 7 draw/recipient journeys passed, no skips, 2.2 minutes; final recipient screenshots regenerated |
| Administrative focused | Initial8 passed; final 15 passed inside the complete chain |
| Real administrative/OTP expiry |3 passed; actual five/ten-minute waits,628.8s overall |
| Matching/worker/oracle |70 passed;4280 comparisons retained |
| Infrastructure |65 passed after environment-name contract update |
| Corrected disclosure browser file | All 5 passed, no skips, 4.2 minutes; includes the previously failing participating-organiser case and cancellation after commit |
| Complete final browser invocation | 122 passed, 1 measurement-timing failure, no skips; 16.9 minutes. The visibility-wait correction is followed by a complete affected-file rerun |
| Lint/typecheck/build | All passed on the final application, including isolated provider verification; lint also passed after test corrections |
| Strict SQL lint/boundary | No public/private schema errors; both worker traces and all 32 production browser chunks passed. Live health passed: all services available, public tables have RLS, actual public environment matches CLI |
| Existing Auth expiry/Mailpit | 1 genuine expiry check passed (611.5s); 1 Mailpit rendering check passed |
| Private artifact review | Passed: 755 trackable files against 7 actual protected local values; 40 local log/text reports additionally checked; no session/privileged JWT literals |
| Git/whitespace | Passed; checkpoint c3740ef unchanged, no staged changes, package-lock unchanged and .env.local ignored |

Corrections: Docker Linux engine was initially stopped; installed Desktop was started hidden and the unchanged guard verified loopback before migration. The initial recipient effect triggered lint warnings; scheduling/lifecycle guards were corrected. An infrastructure environment allowlist needed the two new server-only names. A browser error assertion initially matched Next's empty route announcer as well as the actual dialog error; it was scoped to the dialog, preserving the real wrong-code test. Review also caught and restored the existing first-history readiness gate that had been omitted while adding names; no second draw was possible, and a new rolled-back metadata test asserts this read boundary. Final session clocks are checked after contended scope/projection work. Name-save HTTP intent now binds the original member, preventing an old account tab from renaming another current account even when numeric versions match. Visual review found small unstyled inputs; existing approved auth-field styles are reused for final verification. The new input-height assertion initially measured a streamed form while hidden by the loading boundary; it now waits for visible content before measuring, and the whole disclosure file passed all 5 cases when rerun. A duplicate browser-test variable initially prevented test discovery and was corrected before the complete rerun; infrastructure child processes initially needed sandbox escalation (spawn EPERM), then passed. Historical fixed-cycle fixture readiness expectations now explicitly assert the new name blocker instead of pretending a nullable participating owner is newly draw-ready. These fixtures are historical-storage compatibility, not operational generation evidence. Earlier artifacts are preserved; new timing output belongs to Task5.4, not Task5.3.

Actual commands include read-only Docker version/info/container-port/listener inspection and hidden Desktop startup. The implementation used the following project commands; focused reruns overlap the final suites and are not extra unique test counts:

```powershell
npm run supabase:start
npx --no-install supabase db push --local --yes --agent no
npm run db:types
npm run disclosure:configure
npm run lint
npm run build
npm run typecheck
npm test
npm test -- tests/e2e/disclosure.spec.js --workers=1
npm test -- tests/e2e/draw.spec.js --workers=1
npm run test:db
npm run test:sql
npm run test:infra
npm run test:matching
npm run test:matching:boundary
npm run test:recipient
npm run test:disclosure
npm run test:disclosure:expiry
npm run test:auth:expiry
npm run test:auth:mail
npx --no-install supabase db lint --local --schema public --schema private --fail-on warning --agent no
npm run test:secrets
npm run supabase:health
git diff --check
```

`test:db` executes all 19 integration suites (including existing capacity, membership, gifting, readiness, assignments, exclusions, feasibility, all four test:draw suites, recipient and disclosure) plus pgTAP and disposable replay. Type stability was checked after actual generation. Local migrations were applied incrementally; no applied migration was edited and the primary database was not reset. No dependency installation/upgrade or package-lock change occurred. Node24.13.0/npm11.8.0, Next16.5.0/React19.3.1, Supabase JS2.120.0/SSR0.12.7/CLI3.5.0, Docker client/engine29.10.1 and actual GoTrue image v2.199.0 were retained.

## Local setup, manual review and remaining scope

Use the current README. Start Docker Desktop Localhost-only, run supabase:start, apply only pending local migrations, supabase:env, db:types and health. Configure only absent draw/disclosure keys once; skip existing keys and rotate deliberately with --rotate if needed, then restart Next. Run npm run dev -- --hostname 127.0.0.1. App3000/API54321/PostgreSQL54322/Studio54323/Mailpit54324 remain local; tests use3100. Environment names are NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, APP_BASE_URL, INVITATION_CONTEXT_SECRET, ANYGIFT_DRAW_KEY_ID, ANYGIFT_DRAW_ATTESTATION_KEY, ANYGIFT_DISCLOSURE_KEY_ID and ANYGIFT_DISCLOSURE_ATTESTATION_KEY. No values belong in this report. `.env.local` is ignored; `.env.example` stays trackable. Stop with supabase:stop.

For manual review use fictional@example.test identities in separate browser profiles on this machine. Create/publish, register at least3, save meaningful event names and complete genuine Wishlist/Surprise me profiles. Configure restrictions and deliberately draw. Before personal reveal verify no recipient/preferences; reveal, skip/reduce motion, refresh and inspect only the real recipient's guidance/links. An organising-only owner has no personal recipient. On organiser Draw verify mapping hidden, confirm impact, request a fresh code after the sixty-second cooldown, read it only in local Mailpit, verify and explicitly Reveal. Check row count/versions/duplicate-name numbers; Hide/Escape/keyboard/refresh must not redisplay the mapping. A failed/lost disclosure needs fresh verification. Do not put live OTPs in screenshots or logs.

Physical iOS/Android keyboards, real screen readers and an external-device negative network probe were not performed. Automated Chromium sizes/axe do not certify WCAG or production scale. Manual external isolation check: from another device on the same private network, attempt the host's private IPv4/IPv6 addresses at54321-54324; all must fail, while localhost stays reachable on the host. Never change bindings or expose/tunnel services to run this check. Live host-side listener/connectivity evidence is recorded after final health.

No post-draw editing, anonymous chat, progress/receipts, final event-wide identity reveal, repair/reset/removal, external notification delivery, WhatsApp/SMS/production SMTP, photos/scraping/payments or deployment was built. Production HTTPS/trusted proxy and abuse/distributed resource controls, provider/worker-host validation, shared-history/challenge/audit retention/privacy policy and upgrade re-verification remain necessary before launch. Sprint6 is a separate authorization, not automatically started.

Files and maximum-size observations are recorded below. Final health, cleanup and completion observations are recorded below.

## Complete journeys and maximum-size observations

The real multi-user journeys create/publish, register, complete profiles, check restrictions/readiness, commit a generated draw, reveal only the current participant and retrieve that exact recipient. Both owner participation modes are covered. Administrative journeys use a newly issued provider OTP, a separate release action and persisted audit; ordinary pages have no map, Hide/refresh clear it and replay fails. The final browser suite also tests a committed response lost in transit and cancellation before a delayed committed response arrives. Backend state is real; only response transport is deliberately intercepted.

Actual size cases retain worker generation, exclusion validity, atomic complete commitment, aggregate recovery, personal reveal and narrow recipient access. Both 50-person cases have 48 exclusion edges and return exactly 50 unique givers and recipients through fresh verified administrative disclosure, with a single audit and rejected replay. A separate real 50-person browser journey exercises all six widths, both themes, table scrolling, accessibility and Hide/refresh.

| Participants | Organiser gifts | Exclusions | Draw prepare + commit (ms) | Recipient read (ms) | Administrative disclosure (ms) |
|---|---|---|---|---|---|
| 3 | No | 0 | 439.11 | 23.31 | Not measured at this size |
| 3 | Yes | 0 | 367.73 | 24.68 | Not measured at this size |
| 10 | No | 1 | 404.38 | 23.74 | Not measured at this size |
| 10 | Yes | 1 | 375.82 | 31.60 | Not measured at this size |
| 25 | No | 2 | 475.54 | 18.90 | Not measured at this size |
| 25 | Yes | 2 | 428.42 | 18.65 | Not measured at this size |
| 50 | No | 48 | 974.61 | 17.11 | 215.76 |
| 50 | Yes | 48 | 1015.66 | 20.73 | 289.04 |

These are single local Docker Desktop observations; setup, genuine code issuance/verification and deliberate cooldown are outside the individual disclosure RPC measurement. They are not production latency or scalability claims. [Timing data](../artifacts/task-5-4/draw-timings.json) contains no identities or assignments. [Screenshot index](../artifacts/task-5-4/README.md) links 48 fictional mobile/desktop light/dark captures, including unavailable preferences, cleared verification failure and both ends of the 50-row table.

## Files created and modified

The following inventory is relative to checkpoint c3740ef. No dependency version or package-lock change was made. `.env.local` was updated locally for the new separate authority and remains ignored; its values are omitted.

Created application, migration, test, script and report files:

- `docs/SPRINT_5_SUMMARY.md`
- `docs/TASK_5_4_REPORT.md`
- `scripts/check-private-artifacts.mjs`
- `scripts/configure-disclosure-authority.mjs`
- `src/app/api/v1/events/[id]/draw/admin-reveal/cancel/route.ts`
- `src/app/api/v1/events/[id]/draw/admin-reveal/request/route.ts`
- `src/app/api/v1/events/[id]/draw/admin-reveal/route.ts`
- `src/app/api/v1/events/[id]/draw/admin-reveal/verify/route.ts`
- `src/app/api/v1/events/[id]/my-name/route.ts`
- `src/app/api/v1/events/[id]/my-recipient/route.ts`
- `src/features/draw/disclosure-api.ts`
- `src/features/draw/disclosure-model.ts`
- `src/features/draw/disclosure-provenance.ts`
- `src/features/draw/disclosure-workspace.tsx`
- `src/features/draw/event-name.tsx`
- `src/features/draw/recipient-api.ts`
- `src/features/draw/recipient-model.ts`
- `src/features/draw/recipient-profile.tsx`
- `src/lib/supabase/verification.ts`
- `supabase/migrations/20261214120000_recipient_names_and_access.sql`
- `supabase/migrations/20261214123000_administrative_disclosure.sql`
- `supabase/migrations/20261214124500_disclosure_revocation.sql`
- `supabase/migrations/20261214125000_draw_session_lifetime.sql`
- `supabase/migrations/20261214130000_draw_recovery_session_checks.sql`
- `supabase/migrations/20261214131500_disclosure_row_references.sql`
- `supabase/migrations/20261214140000_scope_deadline_rechecks.sql`
- `supabase/migrations/20261214141500_readiness_durable_history.sql`
- `supabase/tests/database/disclosure.test.sql`
- `supabase/tests/database/recipient.test.sql`
- `tests/e2e/disclosure-maximum.spec.js`
- `tests/e2e/disclosure.spec.js`
- `tests/integration/assignment-disclosure.test.mjs`
- `tests/integration/disclosure-expiry.test.mjs`
- `tests/integration/recipient-profile.test.mjs`
- `tests/support/disclosure-fixture.mjs`

Created artifacts: `artifacts/task-5-4/README.md`, `draw-timings.json` and the 48 PNGs individually linked in that index. Earlier artifacts are unchanged.

Modified files:

- `.env.example`
- `CHANGELOG.md`
- `README.md`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/BUSINESS_RULES.md`
- `docs/DATABASE.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/DRAW_TRANSACTION_DESIGN.md`
- `docs/MATCHING_ENGINE.md`
- `docs/PRD.md`
- `docs/ROADMAP.md`
- `docs/SECURITY.md`
- `docs/TEST_PLAN.md`
- `package.json`
- `scripts/check-matching-boundary.mjs`
- `scripts/test-identity-replay.mjs`
- `src/app/events/[eventId]/draw/page.tsx`
- `src/app/events/[eventId]/participant/page.tsx`
- `src/app/events/[eventId]/participant/profile/page.tsx`
- `src/app/globals.css`
- `src/features/draw/assignment-api.ts`
- `src/features/draw/initiation.tsx`
- `src/features/draw/reveal-workspace.tsx`
- `src/features/gifting/readiness-model.ts`
- `src/features/gifting/readiness-panel.tsx`
- `src/lib/supabase/database.types.ts`
- `supabase/tests/database/readiness.test.sql`
- `tests/e2e/draw.spec.js`
- `tests/e2e/readiness.spec.js`
- `tests/infrastructure/supabase.test.mjs`
- `tests/integration/draw-sizes.test.mjs`
- `tests/integration/readiness.test.mjs`
- `tests/support/assignment-fixture.mjs`
- `tests/support/draw-fixture.mjs`
- `tests/support/exclusion-fixture.mjs`

## Local health and screenshot review

The final live health command passed on 15 December 2026. PostgreSQL is ready; the Data API, Auth, Studio and Mailpit are reachable. Eight approved public application tables retain RLS. The public environment matches the actual CLI and `.env.local` remains ignored. Live host probes verified IPv4/IPv6 loopback connectivity and failed against eight non-loopback addresses per configured port, with no non-loopback TCP or UDP listeners. Native Docker Desktop localhost-only publishing and the existing guard were retained; no firewall, port-binding or provider-security setting was changed. External-device testing was not performed.

Local URLs/ports remain API http://127.0.0.1:54321, PostgreSQL127.0.0.1:54322, Studio http://127.0.0.1:54323 and Mailpit http://127.0.0.1:54324. App development uses http://127.0.0.1:3000 and automated production browser runs use3100. The browser test server stops after each command. Six-digit/600-second OTPs, sixty-second resend and thirty requests/verifications per five minutes/IP are unchanged. The prior CLI Mailpit hourly360000 override remains documented.

All 48 indexed screenshots are present. Administrative captures were regenerated with the final verification controls; recipient captures were regenerated in the final seven-case rerun. Manual image review included mobile dark recipient optional guidance, the blank fresh-code form, the fifty-person table and desktop variants. Only fictional assignments/preferences are shown; no OTP, session token, signing key or contact information is included. Earlier milestone screenshots remain unchanged.

## Final cleanup, security gate and completion

The complete final database invocation passed 1,665 pgTAP checks and 290 genuine JWT/REST checks across 19 suites, with zero failures or skips, then replayed all 32 migrations and removed its disposable database. The new recipient suite passed 19 checks; the administrative suite passed 15. The added read-timeout test observed a real blocked backend, returned no preferences on PostgreSQL lock timeout, preserved first reveal and recovered through a real retry. The added lifecycle race used scoped physical maintenance on a fictional event with constraints/triggers active; an archive winning the observed event wait prevented disclosure and durably cancelled the grant even after restoring the event. It creates no ordinary archive interface.

After fixture teardown, aggregate-only inspection found zero events, memberships, invitations, requests, gifting profiles/items, draws/roster/assignments, draw receipts/exclusions, disclosure authorizations or audit fixtures. Two Auth users and two profiles remain; no unrelated records were deleted. Exactly one initial-draw key and one separate disclosure key remain configured. There are 32 installed migrations, no replay database, no temporary Task5.3/5.4 fault functions and no disabled application/Auth triggers. Private-table RLS remains enabled. Successful fictional audit records were verified before explicitly authorized scoped physical teardown; ordinary audit deletion remains forbidden.

Public types were regenerated once more from the actual local schema and remained byte-for-byte stable. Final strict public/private SQL lint found no errors. Production build, strict TypeScript, zero-warning ESLint, infrastructure65 and matching70/4280 oracle comparisons passed. Browser coverage preserves all previous 116 cases and adds seven: the full invocation passed122 with one test-measurement timing failure; after the visibility correction all five administrative cases passed, followed by all seven draw/recipient cases. All123 distinct scenarios have passing coverage across those runs; a second complete123-case invocation after the test-only correction was not performed. Focused runs and repeated SQL/expiry runs are not double-counted.

Real five-/ten-minute administrative/provider expiry, the existing genuine OTP expiry and Mailpit rendering passed as recorded above, without shortened clocks or provider limits. No mandated suite was skipped. Physical devices, real screen readers and an external-device negative network probe were not performed; their manual instructions and production limitations remain above. Existing Node module-type/colour and CLI --local deprecation warnings are diagnostic, not SQL/test failures; no unrelated package upgrade or module-format change was introduced.

Task5.4 is complete locally for review, with no unresolved mandatory recipient/disclosure security gate. Earlier functionality remains operational under the preserved regression coverage. This is readiness for a separately authorized Sprint6 design/implementation review, not production certification. No Sprint6 feature, commit, push or deployment was started.

Final artifact inventory: 36 tracked files modified and 85 new reviewable files, including the 50-file screenshot/timing package. The exact source/document inventory and all 48 image links are above. Final Git checks confirm the checkpoint and empty index were preserved; nothing was committed or pushed. The CLI advertised v3.6.0 during final lint; pinned v3.5.0 was retained as required, with no unrelated dependency upgrade.
