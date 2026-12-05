# Task 3.6 - Membership management, capacity and lifecycle verification

5 December 2026, Africa/Lagos. Local implementation only. Sprint 4 has not started.

## Implementation and checkpoints

The repository began clean at `f9c55e9` (Task 3.5). Existing frontend, OTP, account, wizard, event management, invitation and registration work was preserved. Actual inspection found ten applied migrations, including the security-proof migration omitted from the task's abbreviated migration list. The current complete contracts and both state-transition matrices are in [SPRINT_3_SUMMARY.md](SPRINT_3_SUMMARY.md); earlier reports remain unchanged historical checkpoints.

Implemented: protected pre-draw removal, same-account two-stage rejoining, private removal metadata, completed registration-round preservation, owner People controls, explicit participant acceptance/history, strict versioned APIs and cancelled-event participant messaging. No new dependency, public table, external service, fake draw, notification or delivery was introduced.

## Participant removal and organiser ownership

`remove_event_participant(member_id, member_version, event_version, reason)` derives an active caller from Auth, locks the owned event and target member, prohibits the controlling organiser, validates registered gift participation and registration_open/closed lifecycle, and requires a trimmed 1-1,000-character private reason. Newline/tab are allowed, other controls rejected. It atomically records removed_at/reason/status, advances member/event versions once and releases the occupied place. No member, invitation or historical request is deleted. Pending applications must be rejected separately. Cancelled/post-draw/completed/archived and ordinary owner removal are denied.

Same reason plus the immediate original/current member version recovers an already committed removal without another write. A later conflicting transition/version is not silently overwritten. Safe acknowledgements of a prior committed operation are distinct from a prohibited new lifecycle mutation. UI success is shown only after a successful database response; network uncertainty retains a frozen retry payload.

Owner participation remains the original protected event-settings operation. Removal/withdrawal cannot transfer ownership, create another organiser or contradict organiser_participates/member role parity.

## Authorised rejoining and history

Stage 1, `authorise_member_rejoining`, permits only an existing rejected/withdrawn/removed non-owner participant. The owner selects the account through its existing same-event member, never through submitted phone/contact metadata. It reuses individual invitation storage with `rejoining_member_id` and `rejoining_from_version`, no contact target or shareable token. Default seven days, integer 1-90 through API/RPC, capped by the earlier event deadline. The UI uses seven days. One active opportunity per member/event and the existing 200-active-individual quota apply. Registration must be open with a future/absent deadline; a full event may authorise because this reserves nothing. Target account must currently be active with verified Auth email. No member/global profile/contact/capacity/event-version change occurs.

A stable owner request UUID and hash of operation/member/original-member-version/validity recover the original grant after a lost response. Reusing the key for conflicting input fails. There is no lost bearer-link problem: discovery is in the protected own participant workspace. Owner revocation uses the existing invitation revoke RPC and People control.

Stage 2, `accept_member_rejoining`, requires that same authenticated active verified account, explicit acceptance/name, current member/event versions, unexpired/unrevoked permission bound to this terminal member version and effective open/deadline/capacity checks under the event lock. The original member is reused, prior completed round snapshotted, approval becomes not_required (owner authorisation is prior approval), old current withdrawal/removal fields are cleared, authorisation is claimed and member/event versions advance atomically. A full failure consumes nothing. Exact self-retries recover current state. A consumed grant retried after a later removal acknowledges that later removed state without reactivating it. General/email invitation retries cannot bypass Stage 1.

The prior schema tied all historical join_requests to the current member state and had only one current removal reason/time. Rejoining would otherwise destroy earlier outcomes or violate deferred parity. The minimal correction is append-only `event_members.registration_history` plus `join_requests.registration_round`. Current member state remains authoritative; round = history length + 1. Historical terminal requests retain decisions/reviewers/notes; current-round parity remains enforced. Explicit snapshots retain prior display name, approval/membership, accepted/approved/withdrawal/removal times, private reason, source invitation and recording time. Ordinary clients cannot edit raw history. The trigger also rejects trusted maintenance truncation/rewrite. Participants receive sanitised own snapshots, excluding private reasons and source invitation IDs; owners receive internal reasons through a separate projection.

This is not a complete audit trail: arbitrary previous settings/lifecycle values, unsuccessful attempts, every intermediate display-name change and full actor/reason history are not recorded comprehensively. Retention/growth/erasure and a full future audit/outbox require later design.

## Migration, API and date decisions

Added and applied only `supabase/migrations/20261205093130_membership_management.sql`. All ten earlier migration files are unchanged. It adds one member column, one request column and two invitation columns, same-event deferred FK, target constraints/active unique index, private helpers/history protection and restricted RPCs. It narrows existing ordinary invitation functions to exclude bound opportunities. No table or seed is added. Actual local database types were regenerated, and all eleven migrations replay in a disposable database without resetting primary data.

New operations:

| HTTP contract | Authority / payload |
|---|---|
| GET /api/v1/events/:id/membership-management | Active owner; safe member/version/round, private reason/history, latest rejoining metadata |
| POST /api/v1/members/:id/remove | Owner; expected_version(member), expected_event_version, reason, confirmed:true |
| POST /api/v1/members/:id/rejoining | Owner; expected_version(member), expected_event_version, stable request_id, optional expiry_days, confirmed:true |
| POST /api/v1/rejoining/:id/accept | Same bound account; expected_version(member), expected_event_version, display_name, confirmed:true |
| POST /api/v1/invitations/:id/revoke | Existing owner revocation; expected_version(invitation), confirmed:true |

All use the existing success/error envelopes, public-key SSR client, no-store/private response, strict keys, 4 KiB JSON limit, origin/CSRF safeguards and non-disclosing errors. Missing/non-owned targets share 404; invalid fields400; missing session401; inactive/origin403; stale/state/full/closed/unusable permission409; uncertain infrastructure503. Protected IDs/roles/lifecycle/timestamps/history are never writable payload fields. Full endpoint and RPC contracts are in API_SPEC.md.

No calendar schema change was necessary. Exchange date-only versus explicit midnight remains represented separately, with explicit canonical IANA timezone and Temporal conversion. Registration deadline is an optional explicit instant, not a date-only value. A date-only deadline test was therefore not fabricated; this representation difference is explicitly documented. Deadline <= authoritative database clock means closed. Tests cover no deadline, before/equal/after (microsecond boundary), real expired refusal, authorised extension/removal, reopen rules and independent invitation expiry. A held-lock test queues direct/rejoining requests, sets the deadline to clock_timestamp() inside that transaction, then releases; both refuse without partial changes. Existing international/DST gap/fold and date-only exchange tests remain.

## Concurrency and final invariants

All relevant operations retain event-first locking before mutable child records. The harness observes distinct backend PIDs blocked on the exact event row before releasing them. Stress runs four independent authenticated request workers and bounded explicit CAS retries, not a sequential loop labelled concurrent. No provider setting or security constraint was weakened. Auth test identity setup uses genuine password-grant JWTs paced 2.1 seconds apart; the browser scenario uses genuine email OTP.

| Race | Valid serial outcomes verified |
|---|---|
| Direct / direct, approval / approval, direct / approval | One final-place winner; other full or stale; pending requests and failed individual claims remain unconsumed |
| Registration / capacity reduction or owner participation | One compatible update wins; stale competitor reloads; occupancy never exceeds resulting limit and owner parity holds |
| Registration / close or cancel | Registration can win first (management stale), or restriction commits first (registration closed/stale); no post-restriction new acceptance |
| Individual claim / revoke | Claimed winner prevents revoke, or revoked winner prevents claim; one coherent terminal invitation state |
| Individual claim / valid regeneration | Claim advances event version and replacement is stale, or replacement revokes old token and claim fails; no forked claim |
| Approval / rejection or same-applicant withdrawal | One decision wins; other stale; request/member parity remains valid |
| Withdrawal / different pending approval | One event-version winner; other stale; capacity and request states remain coherent |
| Removal / withdrawal | Exactly one terminal transition/version increment/capacity release |
| Removal / new registration while full | Removal succeeds; competing original-version registration is full or stale; explicit fresh retry can take the freed place |
| Rejoining / direct final-place registration | One winner; loser full; failed rejoining grant remains active |
| Rejoining / revoke | Claimed or revoked serial outcome; no new acceptance after committed revoke |
| Rejoining / cancel | Acceptance first makes cancellation stale, or cancellation first blocks acceptance; no new activation after committed cancel |
| Duplicate rejoining acceptance | Both recover one member/result; one version increment and one consumed permission |
| Queued acceptance / deadline | Post-lock database-clock check rejects both direct and rejoining at/past the deadline |

Every scenario inspects persisted occupancy, event/member versions, member uniqueness, owner count/role parity and relevant invitation/request state. Occupancy never exceeds configured capacity. Participating owner counts once, non-participating owner zero. Pending/rejected/withdrawn/removed/unanswered/declined/unaccepted authorisations count zero. Failures do not consume selected invitations or authorisations. No deadlock, unexplained transaction failure, transport/auth/pool exhaustion or silent lost update remains in final passing runs.

## Capacity and performance results

Actual last stress run: 2026-12-05T10:13:28.938Z. Four workers; each candidate has a genuine verified Auth JWT. Version retries are measured separately from eligible account attempts.

| Limit | Owner occupies place | Eligible accounts | Accepted new members | Capacity rejected | Version retries | Final occupied | RPC p50 / p95 ms |
|---:|---|---:|---:|---:|---:|---:|---:|
| 3 | No | 7 | 3 | 4 | 6 | 3 | 37 / 52 |
| 3 | Yes | 7 | 2 | 5 | 3 | 3 | 30 / 31 |
| 10 | No | 14 | 10 | 4 | 27 | 10 | 30 / 39 |
| 10 | Yes | 14 | 9 | 5 | 24 | 10 | 31 / 39 |
| 25 | No | 29 | 25 | 4 | 72 | 25 | 29 / 38 |
| 25 | Yes | 29 | 24 | 5 | 69 | 25 | 28 / 30 |
| 50 | No | 60 | 50 | 10 | 147 | 50 | 30 / 42 |
| 50 | Yes | 60 | 49 | 11 | 144 | 50 | 29 / 38 |

All eight scenarios passed with zero other failures. Each asserted occupied <= capacity, unique account/member counts, exactly one owner, owner participation parity, reusable invitation still active and no spurious requests. In the 50-place runs there were 51 member rows with an organising-only owner, and 50 with a participating owner. Capacity failures were distinct P1006 outcomes, not transport/Auth/timeouts/pool failures.

The 50-member occupancy EXPLAIN ANALYZE used existing event_members_event_id_unique through an Index Scan; execution 0.122 ms, planning 0.518 ms, no temporary writes. Existing event/member FK/unique indexes and owner filters were inspected. The added active rejoining unique index enforces a semantic invariant, not a speculative tuning change.

Measured production Next.js browser/API samples from the final focused journey:

| Request class | Samples | Min / p50 / p95 / max ms |
|---|---:|---:|
| /api/v1/events | 1 | 102 / 102 / 102 / 102 |
| /api/v1/requests/:id/approve | 1 | 75 / 75 / 75 / 75 |
| /api/v1/events/:id/members | 1 | 45 / 45 / 45 / 45 |
| My Events page | 47 | 14 / 46 / 103 / 162 |
| Public invitation preview | 4 | 22 / 31 / 51 / 51 |
| Registration transaction | 4 | 65 / 78 / 82 / 82 |
| People page | 5 | 58 / 82 / 94 / 94 |
| Removal committed before simulated response loss | 1 | 72 / 72 / 72 / 72 |
| Removal transaction | 1 | 55 / 55 / 55 / 55 |
| Rejoining committed before simulated response loss | 1 | 65 / 65 / 65 / 65 |
| Rejoining acceptance transaction | 1 | 43 / 43 / 43 / 43 |

My Events/People page samples include Next.js page/RSC/prefetch requests, not independent full navigations. The committed-before-loss samples measure the actual first removal/rejoining response inside route.fetch; the other removal/rejoining samples are idempotent retry acknowledgements after deliberately discarded responses. Single samples are examples, not distributions. Approval timing is an actual successful transaction; failed full approval is separately asserted as409. See [capacity/query-plan JSON](../artifacts/task-3-6/capacity-results.json) and [sanitised HTTP timing JSON](../artifacts/task-3-6/journey-api-timings.json).

These are local Docker Desktop observations under a mixed local test workload. Stress RPC quantiles include successful, version-conflict and capacity responses. HTTP/RPC timings include transport; Auth account setup, context/version reads and fixture cleanup are excluded from registration RPC distributions. Real production network latency, multi-instance abuse controls, load, retained-history size and connection pooling will differ. No production scalability or SLA is claimed. Existing indexes sufficed for the observed bounded 50-person workload; no speculative performance index was added.

## Five-account browser journey and visual checks

Account A authenticates by genuine email OTP, creates/publishes through the actual five-step UI and participates. B registers from a general/open link. A changes to approval-required; C and E submit pending requests without capacity. D uses the intended verified email to claim a personalised selection, filling the event. C approval fails honestly while full. A removes B with a private reason; C can then be approved into the freed place, while E is rejected without seeing the private note. D explicitly withdraws. A authorises B; B explicitly accepts into the free place. My Events, People and Requests reflect persisted state. A closes/reopens/cancels, and accepted/rejected participant views clearly show cancelled history.

Five separate browser contexts use actual OTP/SSR cookies, existing public API operations and local PostgreSQL. The main journey does not insert privileged business fixtures. Lost removal and acceptance responses are deliberately discarded after database commit, then retried through the real UI. Each recovers one membership/capacity change. Final journey persisted state: five distinct member accounts, five member records, three occupied historical registrations under a cancelled event; no duplicate membership or fictitious draw.

The [screenshot index](../artifacts/task-3-6/README.md) contains 36 PNGs: People, removal confirmation, removed outcome, authorisation confirmation, participant acceptance, updated capacity, full, closed and cancelled-participant, each 390/1440px and light/dark. Automated overflow checks also cover 280/320/768/1024. Axe uses WCAG2A/AA, 2.1AA and 2.2AA tags. Dialog safe focus, Escape restoration, labelled confirmations and honest success/error/retry states are checked. Existing theme/system/reduced-motion/safe-area coverage is retained. Screenshots contain fictional names only, no contacts, invitation secrets, OTPs, credentials or cookies. Representative mobile acceptance and desktop removal captures were also visually inspected.

## Focused access-control review

Reviewed actual RLS, table/column grants, SECURITY DEFINER ownership/search_path/EXECUTE, event/member FK integrity, active/owner/participant checks, metadata usage, input/origin checks, redirect allowlists, continuation, public preview fields, caching and errors. No material unresolved new event-authorisation defect was identified. The current trusted-service read-only grant and denied ordinary raw history/invitation/request access are explicitly tested, rather than claiming service_role is an ordinary frontend client.

The verified data-model limitation was historical request/current-member coupling; it is corrected without widening RLS. Ordinary token preview/context/claim/decline/regeneration reject account-bound grants, including a controlled fixture with known secret/hash. Original-secret proof, intended verified email checks and blocked phone claiming are preserved. Direct authenticated REST/RPC tests cover inactive/cross-account/owner/protected-field boundaries; UI visibility is not relied on for authority. No normal application code uses a privileged key.

Public bearer URLs can still appear in original browser history/upstream logs; infrastructure redaction and distributed throttling remain required before deployment. Current AES-GCM continuation, fixed redirect, cookie binding, no-store/no-referrer/noindex, safe errors and disabled sensitive browser traces reduce additional exposure. Full security, independent-device network reachability and production readiness are not claimed.

## Actual verification

| Verification | Actual result |
|---|---|
| npm run lint | Passed, no ESLint errors/warnings |
| npm run typecheck | Passed, Next route generation and strict TypeScript |
| npm run build | Passed, optimised Next.js 16.5.0 production build |
| npm test | 85 passed (7.7 minutes); all 84 previous cases retained plus the new five-account journey |
| Final focused new browser journey | 1 passed (44 seconds) after final timing/cleanup instrumentation; overlaps the 85, not extra unique coverage |
| npm run test:db SQL | 671 pgTAP checks passed: 597 retained + 74 new; eight SQL files |
| Auth / event / wizard / management / invitation / registration JWT suites | 5 / 8 / 10 / 12 / 14 / 18 passed = 67 retained |
| New membership JWT/concurrency | 20 passed (19 subtests plus parent) |
| New capacity JWT stress | 9 passed (eight scenarios plus parent), final run ~153 seconds including paced Auth setup |
| Total test:db JWT/REST Node tests | 96 passed (67 retained +20 membership +9 capacity); no final failures/skips |
| Eleven-migration disposable replay | Passed; disposable database removed, primary preserved |
| npm run test:infra | All 49 retained tests passed |
| Genuine OTP expiry | 1 passed; actual configured 600-second expiry, 605-second wait, ~609 seconds total; no setting changes |
| Genuine branded Mailpit rendering | 1 passed; live code redacted in saved preview |
| SQL lint (public and private, fail-on warning) | Passed, no schema errors |
| Live database type regeneration | Passed and SHA-256 stable on regeneration |
| Live Supabase health/isolation | Passed; seven healthy containers, PostgreSQL/API/Auth/Studio/local inbox operational, six RLS tables |
| Actual local publications/listeners | API54321, PostgreSQL54322, Studio54323, Mailpit54324: positive IPv4/IPv6 loopback and negative probes to eight non-loopback addresses per port; no non-loopback TCP/UDP listener; no guard/firewall/config weakening |
| Environment | Actual public values match local CLI; .env.local ignored/untracked; no new variable or exposed privileged key |
| Responsive/keyboard/axe | Passed new journey checks at 280/320/390/768/1024/1440, light/dark, dialog focus/Escape and axe-tagged scans; baseline system/reduced-motion checks retained |
| Git whitespace and preservation | Passed; previous migration files, package-lock.json, network/firewall guard/config and historical screenshots unchanged |

Only informational existing Node module-type/NO_COLOR and Git line-ending notices occurred in final checks. The earlier milestone's separate focused 16 Auth/registration cases were not run as a separate subset command; those same cases ran in the full browser suite. Physical-device/screen-reader/independent-device/production checks remain manual as stated below. No final automated failure or skip remains.

After scoped cleanup: two pre-existing Auth users/profiles and three pre-existing Mailpit messages were preserved; zero otp-UUID fixture accounts, events, memberships, invitations or requests remained. No table truncation, primary reset or restrictive-FK bypass occurred. Local Supabase stays running on loopback. The test production server stopped; the pre-existing development process was left alone. All previous functionality covered by the retained 84 browser, 597 SQL, 67 JWT and49 infrastructure tests remains operational within those tested limits.

Installed environment checked: Node24.13.0, npm11.8.0, Git2.51.0.windows.2, Docker Engine29.10.1, project-scoped Supabase CLI3.5.0. No unrelated upgrades were made.

Initial focused runs found and corrected test setup errors: duplicate active-general issuance, lifecycle fixtures missing archived metadata, early URL capture, missing required invitation API configuration, and an ambiguous status locator. A first new SQL grant assertion incorrectly treated trusted service_role read-only inspection as an ordinary-client denial; it was corrected to assert the actual intentional grant. A source review also corrected the regeneration race fixture to use the real replacement payload/version and assert meaningful loser codes. These corrections did not loosen app/database protections or change baseline test counts. No final failure/skip is hidden as a success.

## Commands executed

Relevant implementation/verification commands (repeated focused debugging runs are not unique coverage):

```powershell
git status --short
git log -5 --oneline
npx --no-install supabase --version
docker version
npm run supabase:health
npx --no-install supabase db push --local --yes --agent no
npm run db:types
npm run test:sql
npx --no-install supabase test db --network-id anygift-local --agent no
npm run test:membership
npm run test:capacity
npm run test:db
npm run test:infra
npm run test:auth:expiry
npm run test:auth:mail
npm run lint
npm run typecheck
npm run build
npx --no-install playwright test tests/e2e/membership.spec.js --workers=1
npm test
npx --no-install supabase db lint --schema public --schema private --fail-on warning --agent no
git diff --check
git check-ignore .env.local
```

Also used scoped read-only Docker/psql catalog/invariant/EXPLAIN queries, actual local schema type hash comparison, file/document inspection, and owned fictional fixture cleanup. Raw CLI status/keys were retained only in test-helper memory and never printed. Primary data was not reset; disposable replay removed only its newly created database. A manual raw CLI SQL-test diagnostic initially omitted the project network; the supported wrapper/project-network invocation passed after test corrections. An accidental `npm exec -- node` cleanup invocation was aborted when npm attempted unrelated package resolution; cleanup used the installed Node instead. No workspace dependency/lockfile change resulted.

## Files and dependencies

Modified tracked files:

- `CHANGELOG.md`
- `README.md`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/BUSINESS_RULES.md`
- `docs/DATABASE.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/PRD.md`
- `docs/ROADMAP.md`
- `docs/SECURITY.md`
- `docs/TEST_PLAN.md`
- `package.json`
- `scripts/test-identity-replay.mjs`
- `src/app/events/[eventId]/participant/page.tsx`
- `src/app/events/[eventId]/people/page.tsx`
- `src/app/globals.css`
- `src/features/invitations/api.ts`
- `src/features/invitations/invitation-manager.tsx`
- `src/features/registration/action-dialog.tsx`
- `src/features/registration/api.ts`
- `src/features/registration/model.ts`
- `src/features/registration/onboarding.tsx`
- `src/features/registration/request-manager.tsx`
- `src/lib/supabase/database.types.ts`
- `supabase/tests/database/events.test.sql`
- `supabase/tests/database/invitations.test.sql`
- `supabase/tests/database/registration.test.sql`
- `tests/e2e/registration.spec.js`
- `tests/infrastructure/supabase.test.mjs`
- `tests/support/registration-concurrency.mjs`

Created application/migration/test/documentation files:

- `docs/SPRINT_3_SUMMARY.md`
- `docs/TASK_3_6_REPORT.md`
- `src/app/api/v1/events/[id]/membership-management/route.ts`
- `src/app/api/v1/members/[memberId]/rejoining/route.ts`
- `src/app/api/v1/members/[memberId]/remove/route.ts`
- `src/app/api/v1/rejoining/[invitationId]/accept/route.ts`
- `src/features/membership/api.ts`
- `src/features/membership/management-controls.tsx`
- `src/features/membership/model.ts`
- `src/features/membership/rejoining-form.tsx`
- `src/features/membership/server.ts`
- `supabase/migrations/20261205093130_membership_management.sql`
- `supabase/tests/database/membership.test.sql`
- `tests/e2e/membership.spec.js`
- `tests/integration/capacity.test.mjs`
- `tests/integration/membership.test.mjs`
- `tests/support/membership-fixture.mjs`

Created evidence: `artifacts/task-3-6/README.md`, 36 PNGs listed in that index, `capacity-results.json` and `journey-api-timings.json` (39 evidence files). No earlier screenshot artifact was overwritten.

No dependency version changed and package-lock.json is unchanged. package.json adds test:membership/test:capacity and includes them in test:db. No new environment variable; existing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, APP_BASE_URL and server-only INVITATION_CONTEXT_SECRET remain configured locally. `.env.local` stays ignored/untracked; no value is included here.

## Manual local verification and limitations

1. Start Docker Desktop with its existing native Localhost-only publication. Run npm ci, npm run supabase:start, the local db push above, supabase:env, db:types and supabase:health. Never expose/tunnel local services. App uses 127.0.0.1:3000, API54321, PostgreSQL54322, Studio54323 and Mailpit54324. Stop with npm run supabase:stop.
2. Run npm run dev -- --hostname 127.0.0.1. Use fictional reserved-domain emails in separate browser profiles and genuine Mailpit OTP. Create/publish a three-place exchange, register two people, and verify an additional acceptance fails as full. Pending requests/unanswered invitations reserve nothing.
3. In People remove a registered non-owner, confirm the correct person/event and a private reason; inspect the released capacity and retained member. That participant can see Removed/history, not private reasons/arrangements. Owner removal and pending removal are unavailable.
4. Authorise the terminal member in People. Confirm capacity/state does not change. In that same account's participant Home accept explicitly; verify the original member reactivates once and prior history remains. Try a wrong account, revoked/expired/full/closed state, stale tab or lost-response retry; reload actual state rather than overwriting.
5. Close/reopen while permitted, then cancel. Verify pending/accepted participant history clearly says cancelled, no new claim/approval/rejoin/settings/reopen is possible, and no draw or message was sent.
6. Inspect 280px mobile through desktop, keyboard dialogs/focus/labels, both appearances/system theme and reduced motion. Check screen readers and physical devices separately; automated Chromium/axe does not prove full WCAG conformance.

No independent physical-device isolation probe, screen-reader session, real-device test, production load/SMTP or external security review was performed. The local guard performs positive IPv4/IPv6 loopback, negative non-loopback and listener/publication checks; exact final status is above. Phone claiming/formal decline remains unavailable. No waitlist, owner transfer, post-draw removal/repair, full audit/notification platform, privacy erasure, gifting profile, wishlist, eligibility, matching/draw/assignment/wheel, chat, progress, reveal, hosted project or deployment is implemented. Launch still needs secure phone verification if offered, distributed abuse controls, infrastructure log redaction, retention/erasure, full audit/outbox/delivery design, physical-device/accessibility/security/performance review and explicit deployment approval.

Sprint 3 local functionality supports review for a new Sprint 4 instruction, subject to these limitations. Previous functionality is assessed by the retained regression results above, not inferred from old reports. No purchase, primary reset, remote operation, external send, commit, push or deployment occurred. Stop after Task 3.6.
