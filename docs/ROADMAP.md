# Implementation roadmap

## Sprint 6 Task 6.1 current backend milestone

Task6.1 establishes confidential exact-assignment conversations, plain-text messages, monotonic read positions, private abuse reports, lazy first-send initialisation, current-authority idempotency, bounded histories/unread state, quotas and protected HTTP/RPC contracts. Current implementation and verification: MESSAGING_ARCHITECTURE.md and TASK_6_1_REPORT.md. Earlier milestone sections below are historical.

Stop after Task6.1. Task6.2 needs a separate instruction for the actual chat interface, safe rendering, composition/retries, pagination, explicit read acknowledgement/reporting and context-loss clearing. Realtime, notifications/outbox/external delivery, post-draw gifting edits, media, presence/read receipts, moderation console, repair, progress/final reveal and deployment remain separate. Public launch also needs moderation/retention/privacy/abuse and production-host review.

## Sprint 5 Task 5.4 current milestone

Task5.4 completes assignment-aware read-only recipient preferences, own event-name integrity for new draws, fresh operation-scoped OTP authorisation, one-use audited organiser disclosure and Sprint5 verification/consolidation. See TASK_5_4_REPORT.md for actual gate outcomes/results and SPRINT_5_SUMMARY.md for the current contract. Earlier milestone future-only statements are historical.

Stop after Task5.4. Sprint6 requires separate authorization. Post-draw gifting edits, anonymous messaging, notifications/outbox/WhatsApp/SMS/external email, gift progress/receipts, final event-wide reveal, ordinary reset/redraw, emergency repair/removal and deployment remain unimplemented. Production retention/abuse/provider/worker/privacy readiness must be addressed before a pilot; local maximum-size observations are not a launch certification.

## Sprint 5 Task 5.3 local milestone

Task5.3 implements trusted internal candidate transport/attestation, private durable successful ledger, account/Auth/session/event lock protocol, fresh final revalidation, atomic initial draw, permanent registration lock and safe organiser receipt/recovery. Personal own-assignment availability/reveal records the first timestamp, retains the same recipient and integrates a cosmetic wheel/skip/reduced motion into Gifting. Task5.1 confidentiality/history and Task5.2 solver/exclusions remain in force. Final executed evidence and launch limitations are in TASK_5_3_REPORT.md.

Stop after Task5.3. Task5.4 recipient gifting-profile access and reauthenticated audited organiser reveal remain separate authorisations. Ordinary redraw/reset, post-draw repair/removal/editing, messaging/progress/final identity reveal, external delivery and production deployment remain unimplemented. Earlier milestones below are historical.

## Sprint 5 Task 5.2 current milestone

Task5.2 implements private owner-managed exclusions and bounded server-only mathematical feasibility, including cryptographic full-permutation sampling, exact reciprocal branching, independent TS/SQL validation, coherent authoritative snapshots, safe organiser status and oracle/benchmark/security coverage. Task5.1 confidential draw storage remains unchanged in authority and immutability. No operational draw/commit/reveal has been enabled.

Task5.3 remains blocked from activation until current account/Auth/provider coordination and lock ordering, gifting/epoch/pending/exclusion revalidation, independent server candidate regeneration/provenance, durable request ledger/recovery, atomic assignment/history/version commitment and safe receipts are implemented and genuinely tested. Production Node worker hosting, distributed resource limits and realistic load also need validation. Feasibility results never substitute for those requirements. Stop after Task5.2; later reveals, repair and delivery remain separate authorisations. See MATCHING_ENGINE.md and TASK_5_2_REPORT.md.


## Sprint 5 Task 5.1 milestone

Task5.1 implements confidential successful draw storage, immutable epoch snapshots/mappings, complete-candidate and deferred final-state checks, protected active/first history, least-privilege private access and regression tests. See TASK_5_1_REPORT.md for actual verification. No actual draw, solver, operational commit, reveal, repair or reset has been introduced.

Task5.2 remains future work: cryptographic randomness, bounded solver, exclusions where approved, independent validation extension, rigorous feasible/impossible/unresolved distinctions and performance testing. Task5.3 remains future work: transactional authenticated draw commit, durable idempotency ledger, final full-roster/current-epoch/gifting/account/Auth validation, provider/admin lock-order proof and all commit/concurrency/recovery tests described in DRAW_TRANSACTION_DESIGN.md. Reveal, audited organiser access and exceptional repair remain later authorised tasks. Stop at Task5.1.


> Current matching milestone: [TASK_5_2_REPORT.md](TASK_5_2_REPORT.md); future operations: [DRAW_TRANSACTION_DESIGN.md](DRAW_TRANSACTION_DESIGN.md). Existing gifting/UI contract: [SPRINT_4_SUMMARY.md](SPRINT_4_SUMMARY.md). Earlier milestone sections and proposals are historical; current implemented sections take precedence.
Sprints 1 and 2 (Tasks 2.1-2.4) are complete locally within the approved scope. Sprint 3 Task 3.1 is complete locally; Tasks 3.2 and 3.3 are complete locally; see TASK_3_3_REPORT.md for verification. Use local Windows Codex, intermediate coding experience. Human review per milestone; free development tiers, private pilot first.

1. Foundation: scaffold Next.js App Router TS/Tailwind/ESLint; design tokens, light/dark/system theme, landing page, responsive shell, tests/build. No live backend yet.
2. Database/auth: Supabase local/dev setup, migrations + RLS, verified identities, session and recovery, profile and contact preferences. Evaluate SMS provider independently.
3. Events: wizard, settings, ownership, general and individual invitations, approvals, concurrency capacity.
4. Gifting: onboarding, event-specific profile, one–four or Surprise Me, readiness.
5. Draw: solver benchmark, validated transactions, private assignments, wheel, exhaustive invariants tests.
6. Communication: masked chat, notification outbox, Resend, Meta Cloud API, consent, retry/quotas. Start Meta onboarding early; no paid/send without approval.
7. Exception and completion: admin reveal, repair/removal/reset, progress, receipts, identity reveal, archive/cancel.
8. QA/pilot: security, device/accessibility/performance, cost caps, brand/privacy review, staging private pilot, feedback and production plan. Public launch separate approval.

Future: PWA, QR/calendar, expanded themes, AI gifts, yearly events, premium features. Do not implement early. Keep CHANGELOG and decisions current.

## Sprint 2 local completion - Task 2.4

Verified local infrastructure, identity schema/least-privilege RLS, genuine email OTP/sessions, My Events, basic profile editing, account appearance and read-only notification status are implemented. SMS/provider selection, protected contact linking/replacement/verification, account deletion, expanded recovery and external delivery remain deferred under the current task restrictions. Existing email OTP can reauthenticate the same account on a new browser; no additional recovery mechanism is claimed.

See TASK_2_4_REPORT.md for actual verification and manual limits. No event tables/workflows or production readiness are implied. Sprint 3 requires a new instruction; do not proceed automatically.

## Sprint 3 Task 3.1 local completion

Event/membership tables, seven enums, structural/lifecycle checks, restrictive identity retention, exact owner consistency, safe reads and atomic idempotent draft creation are implemented. Runtime-generated types and database/JWT/replay/regression results are recorded in TASK_3_1_REPORT.md. My Events and create/join interfaces remain unchanged and unintegrated. Task 3.2 (including actual event editing/publication workflows) requires a new instruction. Registration concurrency, invitations, gift profiles, exclusions, draw, messaging and delivery remain later milestones; no production readiness is implied.

## Sprint 3 Task 3.2 scope

Five-step creation, versioned draft save/resume, separate atomic publication, precise optional calendar/timezone representation, minimal owned My Events and event summaries are implemented locally. Final verification results are in TASK_3_2_REPORT.md. Stop after this milestone. Task 3.3 full My Events/organiser dashboard, registration/invitations, approvals, gifting, matching and delivery remain unimplemented.

## Sprint 3 Task 3.3 local management

Organiser Overview/People/More, role-aware My Events filters, pre-draw settings and close/reopen/cancel operations are implemented locally with protected metadata, locks, versioning, exact retries, capacity and DB-clock availability. Draw/Updates stay explicit future pages; participant-only access is a minimal authorised summary. See TASK_3_3_REPORT.md for final verification. Task 3.4 and all invitation/registration/approval/gifting/matching/communication/post-draw workflows are not started.

## Task 3.4 milestone

Invitation storage, hash-only links, general/phone/email issuance, expiry/quota/history, explicit revoke/replacement, People management, manual composition and narrow public previews are implemented locally. This supersedes earlier statements that invitations are wholly unimplemented; historical milestone reports remain unchanged. See TASK_3_4_REPORT.md for verification. Task 3.5 has NOT started: no claiming, Accept/Decline, participant registration, join requests or approvals. Automated delivery, audit/outbox, retention cleanup, production distributed throttling/log redaction and all gifting/draw/messaging/hosted work remain deferred.

## Task 3.5 milestone

General/email registration, encrypted authentication continuation, event-specific names, pending requests, owner approval/rejection, pre-draw withdrawal, verified personal email decline, participant Home/navigation and role-aware history are implemented locally. Phone issuance/manual sharing remains, but secure phone claiming/decline is blocked. Email-only pilot scope must state that limit; phone verification is required before a phone-claim pilot. See TASK_3_5_REPORT.md for final verification. Task 3.6 has NOT started. Gifting profiles, wishlists, draw eligibility/matching, chats, external notification/audit delivery, reinstatement/removal, production abuse/log/retention controls and deployment remain deferred.

## Sprint 3 Task 3.6 completion scope

Pre-draw registered-participant removal, required private reasons, two-stage same-account rejoining, preserved completed registration rounds, owner controls/participant acceptance, capacity stress and lifecycle/security/concurrency consolidation complete Sprint 3 locally. This supersedes earlier statements deferring removal/reinstatement or stating Task 3.6 has not started. Current inventory/matrices/privileges and launch gaps are in [SPRINT_3_SUMMARY.md](SPRINT_3_SUMMARY.md); actual verification is in TASK_3_6_REPORT.md.

Sprint 4 gifting profiles and all wishlists/exclusions/draw eligibility/algorithms/assignments/wheel/messaging/progress/reveal/post-draw repair remain unimplemented and require a new task. Secure phone verification is required before a phone-claim pilot; distributed abuse controls, infrastructure secret-log redaction, privacy retention/erasure, full audit/outbox, delivery configuration and physical-device/security/performance review remain launch dependencies. No hosted deployment or production readiness is implied.

## Sprint 4 Task 4.1 scope

The private gifting profile/wishlist database foundation, protected transactional saves, participation-period confirmation, own data API, minimal owner-only completion indicator API, generated contracts and tests are implemented locally. This supersedes older statements that all gifting storage is absent. See [TASK_4_1_REPORT.md](TASK_4_1_REPORT.md) for actual verification.

Task4.2 full participant forms/wishlist interface, Task4.3 readiness dashboard and later exclusions, assignments/draw/reveal, assigned-giver access, post-draw profile notifications, photos, messaging and delivery remain unimplemented. The current Gifting page remains upcoming. No complete draw readiness or production readiness is claimed; no automatic progression to Task4.2.

## Sprint 4 Task 4.2 scope

The participant Profile editor, Wishlist/Surprise me management, optional preferences, stable IDs, drafts, explicit completion, destructive confirmation, safe retry/version recovery, participation-period review and minimal genuine Home status are implemented locally. This supersedes earlier references to Task4.2 being unimplemented. Gifting remains the future recipient/preparation workspace. Evidence and manual limitations are in TASK_4_2_REPORT.md.

Task4.3 full organiser readiness/dashboard integration is not started. Matching exclusions, draw/assignments/wheel, assigned-giver access, post-draw editing/notifications, messaging/progress/reveal, photos, delivery, full audit/retention and deployment remain deferred. No automatic transition to the next milestone or production readiness is implied.

## Sprint 4 completion - Task 4.3

Gifting storage, owner-private editor/wishlists, explicit confirmation/rejoining semantics and preliminary organiser readiness are implemented and verified locally. Draw preparation, compact Overview, People indicators and participant Home reuse genuine authoritative data without assignments or preference disclosure. The complete inventory, state matrix, privacy/snapshot findings and future dependencies are in SPRINT_4_SUMMARY.md; actual results are in TASK_4_3_REPORT.md. This supersedes older statements that Task4.3 is not started.

Sprint5 remains unstarted. It must establish final approved pending-request and roster validation, matching exclusions/feasibility/solver, transactional assignment/draw persistence, permanent registration lock, idempotency and assignment-aware privacy/reveal. Preliminary readiness is no guarantee of a match. Production abuse/log redaction, privacy retention/erasure, full audit/outbox, secure phone verification/provider/delivery, physical-device/security/performance review and deployment remain separate launch dependencies. No production readiness or automatic progression is implied.
