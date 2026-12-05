# Sprint 3 implementation summary

5 December 2026, Africa/Lagos. This is the current Sprint 3 contract. Earlier milestone reports are historical snapshots; their deferred-feature statements apply at that checkpoint. Local verification is described in [TASK_3_6_REPORT.md](TASK_3_6_REPORT.md). Sprint 4 is not implemented.

## Completed event functionality

The five-step authenticated wizard creates one idempotent draft, saves versioned changes and publishes separately. Details support Classic/Christmas, optional description, separate optional exchange date/time, canonical IANA timezone and physical/virtual arrangements. Budgets use exact decimal strings and PostgreSQL numeric(14,2), with none/fixed/range/maximum and NGN/USD/GBP/EUR. There is no currency conversion. Publication opens registration without a minimum roster, draw, invitation or notification.

My Events, organiser Overview/People/Requests/Invitations/More and participant Home read actual PostgreSQL records. Owners edit permitted pre-draw settings, close/reopen registration and cancel. Role switching changes navigation, not authority. Participant Gifting/Chats/event-specific Profile and organiser Draw/Updates remain honest placeholders.

General links are reusable: open mode registers directly; approval mode creates a pending request without reserving capacity. Individual email selection serves as prior approval, but claiming/declining requires the intended current verified Auth email. Phone links can be issued/manually shared but cannot be claimed or formally declined. No phone verification, automated WhatsApp/email/SMS or notification queue exists. Consent and global contacts are not inferred from registration.

Pre-draw removal and two-stage account-bound rejoining are now implemented. A controlling active owner removes an accepted/approved gift participant with an internal reason. The original member remains. The owner can authorise a rejected, withdrawn or removed member; that same active verified account must explicitly accept while registration and capacity permit. Authorisation serves as approval for that attempt. It reserves nothing, produces no shareable bearer link and sends nothing. Rejoining reuses the member and preserves completed rounds.

## Actual public schema inventory

All six public tables have RLS; no business table for future gifting, assignments, messaging, audit or notification delivery exists.

| Table | Columns | Purpose and retention |
|---|---:|---|
| profiles | 9 | Auth-linked identity, locale/timezone/appearance, authoritative account status |
| contact_preferences | 10 | Separate optional notification contacts/verification/consent; no automatic joining updates |
| events | 35 | Owner, settings, lifecycle/version, protected timestamps and scoped idempotency receipts |
| event_members | 19 | Unique(event_id,user_id), organiser/participant flags, current membership/approval/version, append-only completed-round history |
| invitations | 23 | General or individual; exactly one phone/email/bound-member target for individual rows; SHA-256 token hashes, expiry/status/replacement/receipt, optional exact terminal-member version binding |
| join_requests | 14 | Same-event member/invitation references, pending/approved/rejected/withdrawn, private review metadata and registration_round |

There are eleven ordered migrations through `20261205093130_membership_management.sql`. The Task 3.5 secret-proof migration `20261205015831_registration_secret_proof.sql` is included, although omitted from the task's abbreviated latest-migration list. No earlier applied migration was edited; primary data was not reset. Generated TypeScript reflects the live local schema. Restrictive profile FKs intentionally prevent erasing shared history by deleting an Auth account.

## Membership state and transitions

Only `membership_status=accepted`, `is_participant=true`, and `approval_status IN (not_required,approved)` occupy a place. A participating owner occupies exactly one; an organising-only owner occupies zero. Pending, rejected, withdrawn, removed, declined/unanswered invitations and unaccepted rejoining opportunities occupy zero.

| Current outcome | Actual current flags | Permitted action and resulting state |
|---|---|---|
| No member | None | General/open or verified individual email -> accepted/not_required; general/approval -> accepted/pending plus pending request |
| Organising-only owner | accepted/not_required; organiser true; participant false | Existing owner settings can enable participation under capacity/lifecycle rules; no withdrawal/removal/ownership transfer |
| Participating owner | accepted/not_required; both role flags true | Existing owner settings can disable participation before draw; ownership always remains |
| Pending application | accepted/pending | Owner approves -> accepted/approved; rejects -> accepted/rejected; applicant withdraws -> withdrawn/pending and withdrawn request; targeted email selection can resolve to accepted/not_required |
| Registered gift participant | accepted/not_required or accepted/approved | Self withdraw -> withdrawn with prior approval retained; owner remove -> removed with prior approval retained and required internal reason |
| Rejected | accepted/rejected with rejected request | Owner may authorise account-bound rejoining; state unchanged until participant accepts |
| Withdrawn application/participant | withdrawn with previous approval | Same two-stage rejoining; old request remains withdrawn/approved as appropriate |
| Removed | removed with previous confirmed approval, removed_at/reason | Same two-stage rejoining; old removal data retained privately |
| Authorised terminal member | Still terminal, active bound invitation | Same account accepts -> accepted/not_required, new accepted_at, original member reused, completed prior round appended, authorisation claimed |
| Declined individual invitation | Invitation declined; ordinarily no member | No automatic reversal; owner can issue a fresh ordinary selection; not a membership rejoining flow |

Pending review/withdrawal/removal operate only during registration_open/closed, before draw, and not cancelled. Existing pending review remains allowed after deadline/closure (Task 3.5 policy); approval always rechecks eligibility/capacity. New registrations and both stages of rejoining require open registration with a future/absent deadline. Stage 1 may be authorised while full because it reserves no place; stage 2 requires a free place. Expired/revoked/consumed grants cannot create a new transition. Successful self-retries return the actual current outcome and do not reactivate later terminal states. Ordinary general/email retries never reinstate terminal members.

Current round is `jsonb_array_length(registration_history)+1`. Rejoining snapshots the explicit prior display name, state, decision/withdrawal/removal times, source invitation and private reason, plus round/recording time. The append-only trigger prevents truncation/rewrite and permits only a valid terminal-to-accepted round transition. Historical join_requests keep their decision, reviewer, note and round. Current-round request/member parity remains deferred-constraint enforced. Participant history omits internal reasons and source invitation IDs; owner-only management includes reasons. This is limited registration accountability, not a complete immutable audit platform or a comprehensive history of every lifecycle/settings change.

## Event lifecycle matrix

| Current lifecycle | Implemented transitions/operations | Prohibited operations |
|---|---|---|
| draft | Versioned draft settings; publish -> registration_open; existing pre-draw cancellation -> cancelled | Registration, invitations, ordinary participant removal/rejoining |
| registration_open | Published settings; close -> registration_closed; cancel -> cancelled; availability-dependent invitations/registration/rejoining; pending review and registered removal/withdrawal | Re-publication, arbitrary lifecycle/owner/protected-field updates |
| registration_closed | Permitted published settings; reopen -> registration_open with valid deadline; cancel -> cancelled; existing pending review and registered removal/withdrawal | New registration/claims, new invitations/rejoining |
| cancelled | Safe history reads and safe acknowledgements of already committed operations; invitation revocation may still retire a link | Reopen, publish, ordinary settings, new invitations/registrations/claims/review/removal/rejoining |
| draw_completed/exchange_in_progress/completed/archived | Read-only controlled fixtures for restriction verification | No operational transition to these states implemented; pre-draw mutations denied |

The first-draw permanent registration closure requirement remains authoritative. No draw can run in this implementation. Controlled post-draw test fixtures are not a simulated draw feature. Cancellation retains member/request/invitation history; participant headings explicitly say Event cancelled and do not claim operational participation.

## Implemented HTTP API inventory

All private responses use private/no-store; sensitive operations use the normal public-key SSR client and authenticated restricted RPCs.

| Method and path | Operation |
|---|---|
| GET, POST /api/v1/events | Owner/confirmed event list; atomic initial draft |
| GET, PATCH /api/v1/events/:id | Authorised summary; versioned draft update |
| POST /api/v1/events/:id/publish | Atomic publication |
| PATCH /api/v1/events/:id/settings | Restricted published settings |
| POST /api/v1/events/:id/close-registration, reopen-registration, cancel | Confirmed pre-draw lifecycle operations |
| GET /api/v1/events/:id/members | Safe owner membership projection |
| GET, POST /api/v1/events/:id/invitations | Owner ordinary invitation history/issuance |
| POST /api/v1/invitations/:id/revoke, regenerate | Confirmed revoke or explicit ordinary replacement |
| POST /api/v1/join/context | Original-secret encrypted 15-minute HttpOnly continuation; fixed authentication destination |
| POST /api/v1/join/accept, decline | Explicit current verified email registration/request/decline |
| GET /api/v1/events/:id/requests | Owner-only request history |
| POST /api/v1/requests/:id/approve, reject | Versioned owner decision and private optional note |
| POST /api/v1/members/:id/withdraw | Own pre-draw withdrawal |
| GET /api/v1/events/:id/membership-management | Owner-only reason/history/rejoining projection |
| POST /api/v1/members/:id/remove | Owner confirmed removal with mandatory private reason |
| POST /api/v1/members/:id/rejoining | Owner account-bound authorisation with stable request UUID |
| POST /api/v1/rejoining/:id/accept | Same-account explicit versioned acceptance |

Account profile/appearance APIs and email OTP/sign-out handlers remain available. Public `/join/:token` GET is preview-only; authentication/preview/continuation GET never registers, declines or consumes an invitation. See API_SPEC.md for payloads and errors.

## Privileges, concurrency and security findings

Ordinary clients cannot insert/update/delete events, members, invitations or requests. Owner/confirmed-member SELECT uses existing explicit safe column grants and RLS. Invitation and request raw SELECT remains denied; reasons/history are exposed through dedicated owner-only projections. Existing service_role read-only inspection of events/members is retained; service_role has no normal mutation RPC execution or invitation/request raw access. Application modules import no privileged client. Private helper EXECUTE is revoked. Public mutation functions are postgres-owned SECURITY DEFINER with empty search_path, qualified objects, authenticated-only EXECUTE, current active-profile verification and authenticated identity-derived authority.

Every roster/settings/lifecycle write locks the same event row before mutable children and checks expected versions. Meaningful removal/acceptance advances member and event versions once. Authorisation/revocation changes invitation metadata only; a stable request UUID plus configuration fingerprint recovers lost Stage 1 responses. A grant binds a specific member/version; later rounds cannot consume an older grant. Claim retries return committed state. Stale writes produce 409 VERSION_CONFLICT and require explicit reload, never silent merge. New HTTP operations also enforce exact field allowlists, 4 KiB bodies, same-origin/CSRF protection and confirmation; database authorisation remains effective against direct REST/RPC.

Separate-backend tests observe requests blocked on the exact event lock before release. Four-worker stress uses genuine independently issued JWTs, fresh-version retries and persisted invariant checks. Auth setup is paced at 2.1 seconds per identity, without provider-limit changes. Context/verification/rate failures cannot be counted as capacity rejection. Registration-versus-registration/approval/settings/closure/cancellation/revoke and new removal/rejoining races have valid serial outcomes documented in TASK_3_6_REPORT.md. No deadlock or unexplained failure remains in the passing runs.

Date-only **exchange** dates and explicit midnight remain distinct. Registration deadline is an optional instant with an explicit local date/time and IANA timezone conversion. There is no approved date-only deadline representation; none was invented. The authoritative rule is deadline <= database clock means closed. Equality is tested at microsecond precision, and queued acceptance tests move the deadline to the lock-holder's database clock before releasing waiting requests. Temporal tests retain DST gaps/repeated-time disambiguation and international zone behaviour. Invitation expiry is independently enforced even with no event deadline.

Phone claiming/decline remains blocked regardless of email verification or unverified contact metadata. Rejoining binds an existing account rather than deriving identity from any phone/contact. Ordinary links continue to require original-secret proof; stored digests do not authorise claims. Bound opportunities cannot be previewed/regenerated/claimed through ordinary token operations. Internal reasons, notes, Auth IDs, contact targets and hashes are not exposed to other participants.

Public bearer paths can remain in browser history and upstream access logs. Current no-referrer/no-store/noindex and encrypted fixed-destination continuation reduce additional propagation but cannot redact Docker/gateway/hosting logs. Sensitive browser tests disable traces/video/automatic screenshots and scrub live tokens/OTPs. Deployment log redaction, distributed throttling, privacy retention/erasure, full audit/outbox, secure phone verification, real-device/screen-reader QA and production performance/SMTP remain launch dependencies. Screenshots use only fictional names and no contacts, tokens or credentials.

## Readiness

Local Sprint 3 is assessed against the actual regression, race, stress and browser results in TASK_3_6_REPORT.md. This supports review for Sprint 4 gifting-profile work under a new instruction. It does not establish draw readiness, complete security, public-pilot or production readiness. No hosted link, primary reset, external send, paid service, commit, push or deployment occurred.

## Final local regression evidence

Task 3.6 passed 85 browser tests (84 retained + one five-account journey), 671 pgTAP checks (597 retained +74), 96 genuine JWT/REST Node tests (67 retained +20 membership +9 capacity), all49 infrastructure tests, genuine OTP expiry and Mailpit rendering, lint/typecheck/production build, eleven-migration replay, SQL lint, type stability, git whitespace and live IPv4/IPv6 isolation health. Focused reruns overlap these totals. Eight capacity scenarios passed at3/10/25/50 in both owner modes, including60 eligible account attempts for each50-place case with no overbooking, duplicates or unrelated failures. See TASK_3_6_REPORT.md for measured timings, exact commands and manual limits.

After fixture cleanup, the two pre-existing Auth accounts/profiles and three pre-existing Mailpit messages remain; no test accounts, events, memberships, invitations or requests remain. No primary reset or guard weakening occurred. Supabase stays local and running. This confirms the prior implementation through retained tests, not universal device/security/production readiness.
