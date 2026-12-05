# Sprint 4 implementation summary

> Verification correction discovered during Task 5.1 (5 December 2026): the former hardcoded disposable replay list contained fourteen migrations, omitting `20261205140423_event_preliminary_readiness.sql`. The historical claim that all fifteen replayed was inaccurate. Task 5.1 replaces that list with ordered discovery and asserts readiness and confidential draw objects exist. See TASK_5_1_REPORT.md for the corrected executed replay result.

5 December 2026, Africa/Lagos. Tasks4.1-4.3 complete the local gifting subsystem and preliminary organiser preparation. Task4.3 started from Git checkpoint738f084. Earlier task reports are historical. This inventory supersedes older statements that gifting or organiser readiness is wholly unavailable. Sprint5 is not started; no production readiness or matching guarantee is implied.

## Completed gifting features and routes

- Participant Profile `/events/[eventId]/participant/profile`: private, event-specific three-section editor; Wishlist0-4 draft/1-4 completed ideas or explicit Surprise me with zero; add/edit/remove/one local undo/reorder; safe optional HTTP(S) product links and all approved optional preferences.
- Stable server item identities, full replacement snapshots, explicit draft saves/completion, destructive saved-wishlist confirmation, immutable uncertain retries, profile/event conflict review and deliberate event-only retry. Unsaved sensitive data stays in memory; saved drafts survive refresh.
- Participation-period confirmation after rejoining or organiser resumption; inactive/terminal memberships retain private records without active access. A participating organiser edits only their own profile in the participant workspace, retaining organiser authority.
- Organiser Draw `/events/[eventId]/draw`: preliminary outcome, coherent counts/checklist, C/N progress, All/Complete/Outstanding member filters, explicit refresh and existing People/Requests/More actions. Matching feasibility is not evaluated; no draw action exists.
- Organiser Overview reuses compact readiness, People shows minimal gifting indicators, and participant Home separates reserved registration from gifting confirmation/account eligibility/future matching. Gifting remains the future recipient/preparation workspace; global account profile is separate.

## Actual database and API inventory

All eight public tables retain RLS and explicit least-privilege grants.

| Table | Columns | Implemented role |
|---|---:|---|
| profiles |9| Auth-linked identity, account status and appearance/locale/timezone |
| contact_preferences |10| Separate optional notification verification/consent |
| events |35| Owner, settings, lifecycle/version and idempotency metadata |
| event_members |20| Event/account identity, roles, participation, current membership/approval/version, completed registration history and gifting_epoch |
| invitations |23| Hashed general/email/phone/bound-rejoining opportunities, expiry/status/history; no automated delivery |
| join_requests |14| Current/prior registration decisions with restricted private notes |
| gift_profiles |18| Unique same-event member profile, optional preferences, mode/confirmation/epoch/version and private last-save receipt |
| wishlist_items |8| Up to four identity-preserving suggestions with constrained positions and URLs |

Fifteen ordered applied migrations include the unchanged fourteen through20261205110456_gifting_save_type_clarity.sql and new20261205140423_event_preliminary_readiness.sql. Task4.3 adds one function and no table/column/policy/grant expansion. Actual generated types come from the live local schema.

| HTTP operation | Actual RPC | Authority / projection |
|---|---|---|
| GET /api/v1/events/:id/my-profile | my_gift_profile | Current accepted active gift participant's own safe preferences/items; no row created by GET |
| PUT same path | save_my_gift_profile | Transactional full snapshot; current profile/event versions, stable request UUID, explicit complete/discard |
| GET /api/v1/events/:id/gifting-completion | event_gifting_completion | Legacy owner-only active accepted participant states/counts; unchanged and unsuitable as the full registered denominator |
| GET /api/v1/events/:id/draw/readiness | event_draw_readiness | Active controlling-owner-only coherent preliminary snapshot, registered roster and minimal states |

The existing Auth/account/event/invitation/registration/membership endpoints remain operational; their complete inventory is in API_SPEC.md and SPRINT_3_SUMMARY.md. All private responses are no-store. No assigned-giver/recipient/draw/messaging endpoint exists.

## Privacy and authorisation

Preferences belong to the authenticated event member, not the event organiser. Normal roles have no raw gift_profiles/wishlist_items access, including service_role. RLS owner predicates remain defence in depth; filtered secured RPCs enforce active account, event/member identity, lifecycle, versions, structural constraints and confirmation period. No ordinary client can set ownership, protected timestamps/epochs/receipts or arbitrary memberships.

Readiness adds only member_id, authorised display_name, is_organiser, gifting_state, account_eligible, generic state and preliminarily_eligible. It returns no mode, wishes, description, URL, colours, interests, brands, sizes, restriction/note, profile ID/receipt, Auth UID, email/phone or moderation reason. Organiser's own preferences remain in their own participant workspace. Public previews and unrelated/participant views do not gain organiser reports.

The new postgres-owned STABLE SECURITY DEFINER function uses empty search_path and qualified objects; only authenticated EXECUTE is granted, with internal owner checks. Existing table/column grants and policies are untouched. No service key is imported into application components. Stale account/member save-intent headers from Task4.2 remain; losing organiser read access clears projections and replaces the document. Preferences/retries/undo are not stored in browser storage. Product links remain plain validated external anchors with noopener/noreferrer/no-referrer and no automatic fetching.

## Gifting state-transition matrix

| Situation/action | Authoritative result |
|---|---|
| GET without profile | not_started; no insert, fabricated mode or ideas |
| Null mode or empty Wishlist saved as a valid draft | incomplete |
| Wishlist1-4 valid ideas plus deliberate completion | complete for current epoch |
| Explicit Surprise me, zero items, deliberate completion | complete; optional preferences not required |
| Valid same-mode ordinary edit | Existing valid confirmation retained |
| Empty Wishlist or mode change saved without completion | Incomplete; confirmation cleared |
| Saved Wishlist -> Surprise me | Explicit destructive confirmation; discard_wishlist:true; transaction removes ideas only on success |
| Removal/withdrawal/owner stops gifting | Profile/items retained; not in registered roster; active own access denied |
| Rejoin/owner resumes gifting | Same profile/items retained; epoch differs; confirmation_required if old completion retained, otherwise incomplete |
| Fresh deliberate reconfirmation | Current epoch confirmed; eligible if current account/lifecycle requirements also hold |
| Account ineligible | Accepted membership stays in registered roster as generic account_issue; raw profile confirmation may remain |
| Account restored without a new participation period | Same-period valid confirmation can become eligible again |
| Cancelled/post-draw | Own active editing unavailable; organiser snapshot read-only/unavailable; no active preliminary readiness |

Readiness state precedence is generic account_issue over the safe gifting state. Raw gifting counts and eligible_count are separately exposed and labelled. completed_at alone never establishes current confirmation. No historical as-of-draw snapshot or full edit/audit ledger is fabricated.

## Preliminary readiness and pending policy

Registered roster N exactly equals occupied places: is_participant AND membership_status=accepted AND approval_status in(approved,not_required). Include participating controlling owners and inactive accepted accounts. Exclude organising-only owners, pending/rejected/withdrawn/removed members and unanswered/declined invitations. No silent subset or automatic membership change is allowed.

Account eligibility requires active authoritative profile and current nonblank verified Auth email, no Auth deletion, no active Auth ban and no anonymous account. Notification verification, metadata and phone-only confirmation do not satisfy the current email-only implementation. No confidential reason is disclosed.

C is the number of all registered members satisfying account eligibility plus structurally valid explicit gifting confirmation for their current epoch. Display C/N and rounded C/N*100; display0 for N=0, never100 for an empty roster. Raw profile completion may exceed C when accounts are ineligible. Preliminary event readiness additionally requires current published open/closed pre-draw lifecycle, N>=3, valid3-50 configured capacity with N<=capacity, coherent occupied/registered count, consistent controlling-owner participation and zero unresolved current pending requests.

Pending applications reserve no place and do not contribute to gifting statistics. Task4.3 adopts the conservative requirement to resolve them before establishing the final roster. Existing Requests can review them after closure/deadline while pre-draw. This supersedes older proposed exclusion wording; there is no waitlist, auto-approval/rejection or bulk exclusion. An open event may satisfy preliminary checks; readiness never closes it automatically. Accepted participants can still complete profiles after registration closes or expires.

Matching feasibility is always not_evaluated. Current lifecycle is the implemented evidence of pre-draw state; no durable first-draw reference exists yet. Future draw initiation must record permanent first-draw history/registration locking and validate the final policy, not trust this boolean.

## Snapshot consistency and concurrency findings

All readiness values come from one STABLE calling-statement MVCC snapshot, including Auth/profile state, event/settings, materialised accepted roster, gifting/epoch structure, requests and capacity. One statement timestamp evaluates availability/ban expiry. Ordinary dashboard reads take no exclusive row lock and perform no writes. An earlier committed snapshot is legitimate while a mutation waits; a fresh read after commit reflects the change.

Seven independent real PostgreSQL event-lock backends stage genuine JWT completion, withdrawal, removal, rejoining, organiser participation, approval and cancellation calls. Parallel readiness reads complete before release, reconcile internally and match the preceding committed state. After release, fresh snapshots/persisted invariants reflect the committed outcome. An uncommitted moderation backend separately proves atomic read visibility and changed eligibility with unchanged event.version. No actual draw concurrency is claimed.

Version alone cannot represent out-of-band moderation or time-based eligibility/availability changes. Manual refresh, timestamp labels, explicit loading/error/stale states and no-store responses reflect that limit. No aggressive polling/Realtime is added. Overview/People have separate clearly dated projections; the readiness response itself is coherent, not a distributed transaction spanning every page query.

## Final verification

| Verification | Actual final result |
|---|---|
| Full browser suite |104 passed in7.8 minutes; all100 retained plus4 readiness cases, no final failures/skips |
| Focused readiness browser rerun |4 passed in1.1 minutes, including empty roster/long international name and real read failure; overlaps full totals |
| pgTAP |901 passed across10 files:839 retained plus62 new |
| Genuine JWT/REST |132 passed:115 retained plus17 readiness/snapshot cases |
| Infrastructure |65 passed:60 retained plus5 new |
| Lint / strict TypeScript / production build |Passed |
| Disposable migration replay |All15 passed; only disposable database removed |
| Genuine OTP expiry / Mailpit rendering |1 passed each; actual600-second expiry, not shortened |
| Strict SQL lint / live type regeneration stability |Passed; no schema errors or generated drift |
| Local infrastructure / host isolation |Passed;7 healthy containers,8 RLS tables, IPv4/IPv6 loopback positive and8 non-loopback addresses per port negative |
| Whitespace / screenshot inventory |Passed;40 unique PNGs, all index links resolve |

Existing100 browser,839 pgTAP,115 JWT/REST and60 infrastructure checks are retained; approved inventory/obsolete-placeholder changes are documented in TASK_4_3_REPORT.md. The full multi-user journey uses genuine OTP contexts, actual event publication/invitation/registration/profile operations, private organiser indicators, invalidation/reconfirmation, pending/account blockers and cancellation. Initial readiness and profile read failure/retry use real PostgreSQL statement timeouts without changing permissions, policies or timeouts. No success data is fabricated.

Forty screenshot links and responsive/axe evidence are in artifacts/task-4-3/README.md. Physical devices, screen readers, cross-browser coverage, full WCAG conformance, remote-device network probes and production penetration/load/security certification were not performed.

## Security findings and limitations

The active-only legacy completion population was deliberately preserved and not reused as a readiness denominator. Home's old unconditional unfinished-profile sentence was corrected. Loading now begins only after the organiser route guard to preserve non-streamed unauthorised404 behaviour. Access-loss clears old RSC projections through document replacement. No table privilege/RLS/URL/input/epoch regression was found in the passing checks.

Sensitive unsaved editor input/retry intent is memory-only and may be lost on refresh/shutdown. Leave warnings are practical, not a universal history blocker. Save recovery is bounded by the last meaningful receipt. Readiness is a dated snapshot, not continuously live; failed refresh explicitly marks it stale/unknown. Cancelled/post-draw projections show current retained records, not immutable historical draw results. Trusted physical administrators remain capable of maintenance; full privacy retention/erasure/export/audit is later work.

## Dependencies for the future assignment engine / Sprint 5 assessment

The local gifting prerequisite is established and suitable for the next scoped development task. Sprint5 is not started or production approved. It still needs:

1. Approved exclusion/constraint representation and a bounded matching solver, with distinct feasible/infeasible/timeout/error outcomes.
2. Actual draw/roster/assignment schema and least-privilege assignment-aware privacy; no premature tables were created here.
3. Final transaction authority, current Auth/account/member/profile/epoch revalidation, stable lock ordering, pending-request policy enforcement and protection against moderation that does not advance event.version.
4. Final candidate validation for no self, reciprocal, duplicate or cross-event assignments; exactly one giver/recipient each, minimum3/maximum50 and the full intended roster.
5. Atomic assignment persistence, durable first-draw reference, permanent joining lock and operation-specific idempotency/conflict recovery; no partial result on failure.
6. Future authorised reveal/wheel/skip and recipient access without pre-reveal identities; separate fresh-auth/audit controls for sensitive organiser disclosure.

Phone verification, delivery/providers/outbox, notifications/reminders, messaging/progress/reveal, post-draw preference edits/repair, photos/payments, distributed abuse/log protection, full retention/audit and production deployment remain separate future work. No external send, hosted project, purchase, primary reset, commit, push or deployment occurred. Stop after Task4.3.
