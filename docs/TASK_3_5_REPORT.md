# Task 3.5 - Participant registration and approvals

Date: 5 December 2026 (Africa/Lagos). Local implementation only; Task 3.6 has not started.

## Implementation and actual routes

General and personalised email invitations now support genuine multi-user registration using existing email OTP. Basic event-specific display names, open registration, pending requests, organiser approval/rejection, personal email decline, pre-draw withdrawal and participant Home/navigation are implemented. My Events and People show actual records; no membership, delivery, assignment or readiness is simulated.

| Route | Actual behaviour |
|---|---|
| /join/[token] | Original anonymous allowlisted preview; explicit Continue to respond; GET never registers/declines |
| /join/continue | Protected authenticated onboarding or actual registration/recovery/error outcome |
| /events/[eventId]/people | Genuine safe membership states/registered roles/capacity |
| /events/[eventId]/people/requests | Controlling-owner real requests, filters/counts and confirmed decisions |
| /events/[eventId]/participant | Own Home, accepted/pending/limited historical outcome and pre-draw withdrawal |
| /events/[eventId]/participant/gifting | Independently protected future-feature state |
| /events/[eventId]/participant/chats | Independently protected future-feature state |
| /events/[eventId]/participant/profile | Future event-specific gifting profile, distinct from global profile |
| /dashboard | Actual owned/accepted/pending/rejected/withdrawn cards, role filters and deduplicated All |

Actual versioned endpoints: POST /api/v1/join/context, /join/accept, /join/decline; GET /api/v1/events/:id/requests; POST /api/v1/requests/:id/approve and /reject; POST /api/v1/members/:id/withdraw. Detailed JSON/HTTP contracts are in API_SPEC.md. Request IDs deliberately bind a specific application for review; constant join endpoints avoid extra bearer-token URLs.

## Authentication continuation and original-secret proof

Public GET keeps the original public field allowlist and identity-free rendering. The user explicitly POSTs the original token in a bounded same-origin JSON body to create a 15-minute encrypted continuation cookie. AES-256-GCM uses a random 96-bit IV, authentication tag and fixed purpose-bound associated data. The plaintext is only token/version/expiry; ciphertext is HttpOnly/SameSite=Lax, Secure under HTTPS, host-only with path/. No raw token enters another URL, browser localStorage, database record or persisted test fixture.

The one new server-only INVITATION_CONTEXT_SECRET is generated as 32 random bytes by supabase:env into ignored .env.local, never printed or committed. It is not a Supabase service credential. Restart after key changes; deliberate rotation invalidates old contexts. This transient encrypted continuation is the narrowly justified Task 3.5 refinement, not reversible storage of old organiser-issued tokens: original database rows remain SHA256-only and cannot reconstruct links.

Sign-in next is one exact constant /join/continue. Existing redirect allowlists remain closed to arbitrary/query-bearing/encoded destinations; only literal UUID participant routes are additionally accepted. Authentication alone creates no membership. After verification the user must enter/confirm an event display name and explicitly register/request/decline. A non-secret fingerprint of the encrypted cookie binds the form to its current context, rejecting wrong-event submission if another tab replaces the cookie. Expiry, tampering and missing key fail closed. Invitation-specific sign-out uses one literal flow flag to return to the same constant sign-in continuation while preserving the encrypted cookie until expiry; normal sign-out still returns home.

Final security review rejected a pass-the-hash design: registration, decline and authenticated recipient-context RPCs now require the original canonical 43-character base64url/32-byte secret, hash it inside PostgreSQL and compare the stored digest. Neither the 64-hex stored hash nor its base64url representation is accepted as registration proof. This was fixed before completion in a new migration; previously applied files were not edited. The older narrow public digest preview remains read-only. No normal app operation uses service-role credentials.

## Identity and registration rules

Trusted identity is auth.uid plus current active profile and current auth.users.email with non-null email_confirmed_at. Whole-address trim/lowercase matches existing OTP canonicalisation; dots/+aliases are preserved. Caller email, profile contacts, metadata, role flags and submitted IDs never establish contact ownership. A verified email does not verify a phone. Phone issuance/manual sharing remains functional, but phone claiming/formal decline always returns CONTACT_VERIFICATION_REQUIRED; no bypass/provider/account linking is introduced.

| Source | Result for a new eligible account |
|---|---|
| General + open | accepted/not_required participant; one occupied place |
| General + approval_required | accepted/pending member plus one pending request; no occupied place |
| Verified intended personal email | accepted/not_required, even for general approval-required events; prior organiser selection |
| Personal phone | Claim/decline blocked pending secure phone verification |

New submissions require current usable invitation, open pre-draw registration, authoritative deadline/capacity check and saved event version. Names are trimmed nonblank 1-200 Unicode characters without controls; single-character international names remain valid. Event names do not unexpectedly modify global profiles. No gifting profile is required to join, no draw minimum is imposed, no contacts/notification consent are inferred and WhatsApp is not required.

Already registered recipients recover their existing membership without consuming another individual invitation. General pending retries recover the same application even if its reusable link later expires/revokes/closes. A valid verified targeted email can resolve an existing pending general application without another member: request becomes approved with resolution_source=individual_invitation, selecting-owner attribution and real resolution timestamp. This records prior selection, not a manual-review action. Rejected/withdrawn/removed outcomes recover historical status without consuming another link or automatically reinstating.

## Actual schema and migrations

Applied only to the verified local stack, without primary reset:

1. 20261205013204_participant_registration.sql - request history, same-event association, protected transactions and projections.
2. 20261205014112_registration_workspace_views.sql - narrow actual My Events cards without widening event RLS.
3. 20261205015831_registration_secret_proof.sql - original-secret validation and coherent request timestamp defaults.

All seven pre-task migrations remain unchanged. Actual types were regenerated from PostgreSQL.

| join_requests column | Representation / protection |
|---|---|
| id | UUID primary key, database default |
| event_id | UUID events FK CASCADE |
| member_id | UUID, same-event membership FK CASCADE |
| invitation_id | UUID, same-event invitation FK deferred NO ACTION |
| status | pending/approved/rejected/withdrawn enum, default pending |
| requested_at | finite TIMESTAMPTZ, database statement_timestamp default |
| reviewed_at | nullable finite TIMESTAMPTZ, ordered after request |
| reviewed_by | nullable profiles UUID FK RESTRICT, controlling owner when reviewed |
| internal_note | nullable trimmed 1-1000 characters; no controls except newline/tab/CR; owner-only projection |
| resolution_source | organiser/individual_invitation/withdrawal, constrained by outcome |
| version | positive integer, starts 1 |
| created_at, updated_at | coherent database statement_timestamp defaults, finite/ordered |

Unique(event_id,id), and a STATIC partial unique(event_id,member_id) WHERE status=pending. Indexes cover event/status/request ordering, member/invitation FKs and reviewer. Review metadata is null while pending; terminal review fields are consistent with status/source. Deferred request/member consistency checks coexist with original owner/capacity invariants.

Membership gains invitation_id with same-event deferred NO ACTION FK, version positive default 1, and nullable withdrawn_at. Invitations gain nullable declined_at. New operations record real times; historical trusted fixtures need not fabricate previously unknown timestamps. No gifting, assignment, notification, audit, chat or continuation table was created. Profile/member/reviewer shared-history deletion protections remain; only fixture-owned events are removed before Auth fixtures.

## State transitions, approval and withdrawal

| Action | Member/request/invitation result |
|---|---|
| Open/general accept | New accepted/not_required member; general stays reusable |
| Approval/general submit | New accepted/pending member + pending request |
| Valid individual email accept | New accepted/not_required member; invitation claimed with actor/time |
| Individual selection for existing pending member | Same member -> not_required; request approved with prior-selection source; individual claimed |
| Approve pending request | Member approval approved with actual approved_at; request approved with reviewer/time/note |
| Reject pending request | Member approval rejected; request rejected/history retained; no place |
| Pending withdrawal | Membership withdrawn/time; request withdrawn with withdrawal resolution |
| Approved/direct withdrawal | Membership withdrawn/time; prior approved decision remains historical |
| Personal email decline | Invitation declined/time; no member/place |
| General dismissal | No mutation; reusable invitation unchanged |

Existing requests may be reviewed after registration closes or the deadline passes while pre-draw open/closed and not cancelled. This explicit Task 3.5 policy supersedes any assumption that closing applications prevents roster finalisation. General-link revocation does not invalidate prior requests. Approval never silently reopens registration and requires current applicant active/verified status plus capacity. Reject cannot substitute for participant removal. Exact repeated decision/version/note is safe; conflicting/stale decisions require reload.

Withdrawal requires current own non-organiser accepted/pending member, confirmation, membership/event versions and open/closed pre-draw status. It releases capacity and preserves history. Cancelled events retain read-only history; no new ordinary withdrawal/reinstatement is introduced there. After the first draw, voluntary withdrawal/additions/review are prohibited. Owner participation uses existing invariant-preserving settings; ownership cannot be withdrawn. Automatic rejoining/reinstatement and organiser removal remain deferred.

## Capacity, locks, retries and actual concurrency proof

Occupied = is_participant AND accepted AND approval in approved/not_required. A participating organiser counts; organising-only owner, pending/rejected/withdrawn/removed memberships and unanswered invitations do not. Event capacity remains 3-50. New submissions when full are rejected, including new pending applications; there is no waitlist. Existing pending applications remain pending until approval can reserve one place.

New mutators take the active profile SHARE lock and established event FOR UPDATE lock, then recheck relevant invitation/request/member identity, state, current DB clock and capacity. Individual claim and membership/request changes commit together, with no partial consumption on failure. Meaningful accept/request/review/withdraw increments event.version once; member/request versions guard their own decisions. Decline changes invitation version/time, not roster version. Existing-member/decision/withdrawal retries do not duplicate rows/places or silently overwrite newer information. Lost-response browser tests use actual committed requests followed by an aborted response and recover actual outcomes.

The concurrency harness uses genuine separately authenticated JWT HTTP RPCs, starts lazy PostgREST thenables before observation, holds the exact parent row in a third PostgreSQL connection and observes distinct blocked backend PIDs through that lock's recursive blocking graph before release. It does not infer concurrency from sequential calls.

Verified race scenarios: final-place direct/direct, approval/approval, direct targeted registration/approval, organiser participation/registration, capacity reduction/registration, close/accept, cancel/accept, revoke/personal claim and repeated concurrent self-claims. Winners preserve capacity/parity; losers return full/stale/lifecycle errors without partial data. Repeated self-claims recover one membership and one claimed invitation. Failed full claims leave invitations active. Tests use real separate database connections; no RLS/FK bypass is used to make public operations pass.

## Participant access and role switching

Each participant page independently verifies Auth/active status and own participant association. Home shows accepted details or limited pending/rejected/withdrawn history, current outcome/refresh, budget/calendar and permitted withdrawal. Gifting/Chats/event-specific Profile are honest placeholders, with global profile clearly separate. No participant is marked draw eligible before gifting requirements exist.

Owner and confirmed-participant event RLS/event_workspace are unchanged. New participant_workspace gives own accepted safe details or the public field allowlist plus own event ID/lifecycle/optimistic version metadata; no private venue/instructions, reviewer IDs, notes, other applicants or target contacts appear in pending/terminal results. New my_event_summaries returns minimal cards ordered by actual creation time/UUID and includes real historical outcomes without private row access. Dual-role switch links change visible routes only. Manipulated route parameters do not change roles; owner-only pages/APIs/RPCs still deny participants/unrelated accounts.

## RLS and privilege matrix

| Caller | join_requests table | Registration / decline | Owner request review | Participant/history read |
|---|---|---|---|---|
| anon | No SELECT/write | Denied | Denied | Denied |
| Active verified invitee | No SELECT/write | Policy/contact/token checked | Denied unless controlling owner | Own association only, safe projection |
| Active owner | No raw SELECT/write | No owner-role bypass; settings for own participation | Own event only, notes included | Own participating role only |
| Pending/rejected/withdrawn member | No raw SELECT/write | Existing outcome only, no reinstatement | Denied | Limited own outcome; no private event data |
| Suspended/deletion_pending | Denied | Denied | Denied | Denied |
| service_role ordinary client | No request table privileges; no new RPC EXECUTE | Denied | Denied | Denied |
| postgres maintenance | Trusted constrained maintenance | Owner | Owner | Trusted |

RLS is enabled on requests with active-owner policy as defence in depth, while table privileges are revoked from ordinary roles. Existing event/member grants/RLS remain. New functions are postgres-owned SECURITY DEFINER, empty search_path, fully qualified domain objects and explicit restricted EXECUTE; private helpers have no client execution. Normal app clients are public-key SSR, never privileged. HTTP mutations use same-origin JSON, bounded bodies, strict field allowlists/versions, refreshed cookies, confirmation and safe errors. Inaccessible owner targets consistently return404. Notes and SQL errors never pass to applicants.

## Security findings, deviations and limitations

- Original-secret proof was strengthened during final review to prevent digest replay; transient encrypted continuation replaces the initial digest-only context design. No pre-existing milestone contract/table policy was weakened.
- New request timestamp defaults were aligned to statement_timestamp so defaults satisfy their own ordered-timestamp constraints, without inventing historical times.
- Constant accept/decline paths and request-ID review routes deliberately refine the proposed URLs for secret privacy and precise request association.
- Targeted email approval bypass is now confirmed. Pending review after closure/deadline is explicit. Full events reject new requests without a waitlist. Terminal reinstatement/removal is deferred.
- Phone verification/claiming remains blocked. An email-only private pilot must state this; secure phone verification is required before any phone-claim pilot. No Meta/SMS provider, external SMTP/Resend or contact-linking bypass.
- Notifications for new request, confirmed registration, approval, rejection, withdrawal and cancellation remain future triggers; no queue, delivery record or consent is fabricated.
- Browser history and infrastructure request logs can retain original token URLs. API/cookie/body diagnostics must be redacted before hosting. Local PostgreSQL bind-parameter-on-error logging was inspected as 0; log_statement=ddl. This does not claim complete upstream log privacy. Per-process preview/context throttling is defence in depth, not production distributed abuse protection.
- No gifting/wishlists, draw eligibility/completion, exclusions/assignments, chats, gift tracking, identity reveal, automated notifications, audit infrastructure, payments, public deletion or deployment. Physical-device, screen-reader, independent-device network checks, performance and full WCAG conformance remain manual/unclaimed.

## Verification results

| Check | Actual result |
|---|---|
| npm run lint | Passed, zero warnings |
| npm run typecheck | Passed |
| npm run build | Passed, production build |
| npm test | 84 passed, zero skipped, including original-secret/encrypted-context flows |
| Final focused Auth/registration browser run | 16 passed, zero skipped after sign-out correction |
| npm run test:db | Passed: 597 SQL checks, all 67 JWT/REST tests and ten-migration disposable replay |
| Registration integration | 18 passed, with scoped distinct-connection race observation and digest-replay rejection |
| npm run test:infra | 49 passed, zero skipped |
| SQL lint public/private | Passed, no schema errors |
| Genuine OTP expiry | Passed after 605 seconds without changing configured 600-second expiry |
| Mailpit rendering | Passed; exported preview code redacted |
| Actual db:types regeneration | Passed; second generation byte-identical |
| git diff --check | Passed |

The encrypted-context production build passed the complete 84-case browser suite (5.0 minutes). After the final invitation-specific sign-out improvement, the latest build/lint/typecheck passed; all 16 focused Auth/registration browser checks then passed (1.8 minutes), including the no-referrer-safe sign-out correction. No result is assumed solely from a prior milestone. All requested automated check categories were actually rerun; physical-device/screen-reader checks remain manual.

Preserved baselines: 75 browser,524 SQL,49 integration,44 infra. Added 9 browser,73 SQL,18 integration (17 subtests+parent),5 infra. Original assertions remain except necessary obsolete table/column/migration inventories, the exact original trigger-name filter and Task 3.4 future-feature assertions superseded here. Historical Task 3.4 screenshots now write current regression images to ignored test-results/task-3-4-regression. No prior applied migration or committed historical screenshot was changed.

Final invitation sign-out verification exposed Origin:null on a native form under the no-referrer policy. It was corrected with an explicit same-origin JSON fetch and a fixed JSON destination, preserving strict CSRF checks and the referrer policy. Normal form sign-out remains unchanged.

Initial checks found harmless unused-variable/Next navigation lint warnings and obsolete schema inventory assertions; these were corrected. The first concurrency harness correctly refused to claim proof because lazy SDK builders had not started, and its broad schema-name matcher missed quoted SQL. It was corrected to start promises, then tightened to the exact blocking graph; final distinct-connection scenarios passed. Security review and timestamp-default corrections above were applied as an additional migration, with actual types/regression reruns. Initial failed/partial checks are not counted as passing results. Existing invalid-refresh SDK messages, Node module-type/CLI deprecation/terminal-colour warnings remain informational.

## Files created and modified

The working tree was clean at task start. Current task text/configuration/source files:

- `.env.example`
- `CHANGELOG.md`
- `README.md`
- `artifacts/task-3-5/README.md`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/BUSINESS_RULES.md`
- `docs/DATABASE.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/PRD.md`
- `docs/ROADMAP.md`
- `docs/SECURITY.md`
- `docs/TASK_3_5_REPORT.md`
- `docs/TEST_PLAN.md`
- `package.json`
- `scripts/supabase-local.mjs`
- `scripts/test-identity-replay.mjs`
- `src/app/api/v1/events/[id]/requests/route.ts`
- `src/app/api/v1/join/accept/route.ts`
- `src/app/api/v1/join/context/route.ts`
- `src/app/api/v1/join/decline/route.ts`
- `src/app/api/v1/members/[memberId]/withdraw/route.ts`
- `src/app/api/v1/requests/[requestId]/approve/route.ts`
- `src/app/api/v1/requests/[requestId]/reject/route.ts`
- `src/app/auth/sign-out/route.ts`
- `src/app/dashboard/page.tsx`
- `src/app/events/[eventId]/page.tsx`
- `src/app/events/[eventId]/participant/chats/page.tsx`
- `src/app/events/[eventId]/participant/gifting/page.tsx`
- `src/app/events/[eventId]/participant/page.tsx`
- `src/app/events/[eventId]/participant/profile/page.tsx`
- `src/app/events/[eventId]/people/page.tsx`
- `src/app/events/[eventId]/people/requests/page.tsx`
- `src/app/globals.css`
- `src/app/join/[token]/page.tsx`
- `src/app/join/continue/page.tsx`
- `src/app/join/page.tsx`
- `src/features/account/validation.ts`
- `src/features/auth/invitation-sign-out.tsx`
- `src/features/auth/sign-out.tsx`
- `src/features/auth/validation.ts`
- `src/features/events/event-shell.tsx`
- `src/features/events/management-model.ts`
- `src/features/events/server.ts`
- `src/features/invitations/invitation-manager.tsx`
- `src/features/invitations/model.ts`
- `src/features/registration/action-dialog.tsx`
- `src/features/registration/api.ts`
- `src/features/registration/continue-button.tsx`
- `src/features/registration/model.ts`
- `src/features/registration/onboarding.tsx`
- `src/features/registration/participant-shell.tsx`
- `src/features/registration/request-manager.tsx`
- `src/features/registration/server.ts`
- `src/lib/invitation-context.ts`
- `src/lib/supabase/database.types.ts`
- `src/proxy.ts`
- `supabase/migrations/20261205013204_participant_registration.sql`
- `supabase/migrations/20261205014112_registration_workspace_views.sql`
- `supabase/migrations/20261205015831_registration_secret_proof.sql`
- `supabase/tests/database/events.test.sql`
- `supabase/tests/database/invitations.test.sql`
- `supabase/tests/database/registration.test.sql`
- `tests/e2e/invitations.spec.js`
- `tests/e2e/registration.spec.js`
- `tests/infrastructure/registration.test.mjs`
- `tests/infrastructure/supabase.test.mjs`
- `tests/integration/registration.test.mjs`
- `tests/support/registration-concurrency.mjs`

Also created 48 PNGs under artifacts/task-3-5, individually linked in its README. Ignored .env.local gained only a locally generated private continuation key; its value is never included here. Existing package-lock.json, seven pre-task migrations and historical screenshots are unchanged.

## Dependencies and commands

No dependencies were added/upgraded; package-lock.json remains unchanged. Existing Node crypto, Supabase SSR/client, Temporal, React/Next, Lucide and phone parsing are reused. Local tools remain Node 24.13.0, npm 11.8.0, Git 2.51.0.windows.2, Docker 29.10.1, CLI 3.5.0. Installed Next async cookies/headers/proxy guides and Context7 official Supabase current-email/metadata/privileged-function guidance were consulted. [Official Auth user fields](https://supabase.com/docs/guides/auth/users), [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

```powershell
npm run supabase:health
npx --no-install supabase migration new participant_registration --agent no
npx --no-install supabase migration new registration_workspace_views --agent no
npx --no-install supabase migration new registration_secret_proof --agent no
npx --no-install supabase db push --local --yes --agent no
npm run supabase:env
npm run db:types
npm run lint
npm run typecheck
npm run build
npm run test:infra
npm run test:sql
npx --no-install supabase test db --network-id anygift-local --agent no
npm run test:registration
npm run test:db
npx --no-install supabase db lint --schema public --schema private --fail-on warning --agent no
npx --no-install playwright test tests/e2e/registration.spec.js
npx --no-install playwright test tests/e2e/auth.spec.js tests/e2e/registration.spec.js
npm test
npm run test:auth:expiry
npm run test:auth:mail
git diff --check
git check-ignore .env.local
```

Also performed read-only source/doc/schema/Git/lockfile inspections, scoped fictional fixture SQL/cleanup, backend-lock observation, generated-type hash comparison, screenshot inspection and whitespace/secret-artifact checks. No primary reset, remote link/operation, paid service, external send, commit, push or deployment.

## Screenshots and manual instructions

[48 screenshot index](../artifacts/task-3-5/README.md): invitation acceptance, authentication continuation, onboarding, open registration success, pending approval, organiser Requests, approval confirmation, rejected outcome, participant dashboard, full event, phone unavailable and dual-role switching. Each has 390px mobile/1440px desktop light/dark; overflow checked 280-1440 and axe at capture widths. Screenshots contain fictional data, no genuine token/code/cookie/Auth identity. Sensitive traces/video/automatic screenshots are off, test DOM/history is scrubbed and public capture paths are synthetic. Physical devices/screen readers remain manual.

1. Keep the existing Docker Localhost-only setting. Follow README setup; apply migrations, run supabase:env to generate the new private key, regenerate types, check health and start `npm run dev -- --hostname 127.0.0.1`. APP_BASE_URL must match the local origin. No tunnel/cross-device exposure.
2. Sign in as a fictional organiser with a real Mailpit code. Create/publish open and approval-required exchanges; publication needs no minimum draw roster. Generate general/email invitations. Phone issuance remains supported but cannot claim.
3. In a separate browser/profile open an invitation, continue, enter a fictional email and genuine OTP, then confirm the event-specific display name. Verify authentication alone does not create membership. General approval-required creates Pending approval; personal matching verified email registers directly.
4. In the organiser context open People > Registration requests. Check actual counts, capacity and names; confirm approve/reject with an optional private note. Close applications and verify an already pending request can still be reviewed before a draw. Refresh applicant Home to see the committed outcome; notes/private arrangements must remain absent before acceptance.
5. Check My Events and participant navigation. Dual-role owners can switch without changing version/roles; organising-only owners use settings. Gifting/Chats/Profile remain unavailable. Withdrawal confirmation releases a place/pending request and preserves history; another link must not automatically reinstate a terminal outcome.
6. For personal email invitations, the wrong identity cannot claim/decline or see the target. Use invitation-specific sign-out to change account while retaining context. Correct verified identity may register/decline; phone invitations show an explicit unavailable state, without a bypass.
7. Check full/closed/cancelled/expired/revoked contexts, keyboard Tab/Shift+Tab/modal Escape/focus restoration, small widths and both appearances. Opening/scanner GETs must not mutate. On network ambiguity retry the same action or reload actual status; on version/context conflict reload/reopen the intended invitation, never overwrite another tab.
8. Local links only work on this computer. Independent-device isolation remains a manual check: another device should fail to connect to this host's non-loopback address at 54321-54324. Do not alter bindings/firewall/tunnels to make it connect. Stop services with npm run supabase:stop when desired.

## Completion boundary

Stop after Task 3.5. All previously implemented functionality is retained and covered by the preserved suites. No later milestone is implemented. Remaining secure phone verification, authorised reinstatement/removal, gifting/draw/messaging, notification/audit delivery, production abuse/log/retention controls and deployment require their own approved work.

## Final local status and cleanup

The final guarded health check passed: positive IPv4/IPv6 loopback connectivity on API 54321, PostgreSQL 54322, Studio 54323 and Mailpit 54324; negative probes to eight non-loopback addresses per port all failed, with no non-loopback TCP/UDP listeners. All seven local containers are healthy and six public application tables retain RLS. API/Auth/Studio/local email are available. The local configuration includes the private continuation key without revealing it; .env.local is Git-ignored. No firewall/binding/guard weakening was performed.

After the last focused browser run, read-only checks found zero fixture-shaped Auth identities, zero events, memberships, invitations and join requests, and zero fixture-shaped Mailpit messages. Two unrelated non-fixture Auth/profile/contact records and three other Mailpit messages were preserved; cleanup did not select or delete unowned data. Test cleanup was scoped to owned events/identities and never reset the primary database.

All requested automated check categories ran successfully; no final failed/skipped automated check remains. Earlier failures and the sign-out correction are documented above. Independent physical-device and screen-reader checks remain unperformed/manual. No Task 3.6 work, external delivery, paid service, hosted link, commit, push or deployment occurred.
