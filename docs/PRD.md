# Product requirements v1.2 — 4 December 2026

## Task 5.4 confirmed refinement

Before every new initial draw, every registered gift participant must have a meaningful event-specific display name (1-200 Unicode characters, canonical whitespace trimming, no controls). This includes a participating organiser; organising-only owners need no gift name. Duplicate and international names are valid. Participants can supply/correct only their own name before the first draw. No email/phone/account-name substitution is made. Historical null names are preserved without rewriting mappings.

Personally revealed recipient access includes only the approved read-only gifting projection. Administrative full-map disclosure is a separate, hidden-by-default, freshly OTP-verified, operation-scoped and audited exception for the controlling organiser. It never grants others' preferences, reveals everyone to participants or changes personal reveal state. Post-draw gifting editing remains deferred until the separately authorized Sprint6 notification work. The current contract and actual verification are in SPRINT_5_SUMMARY.md and TASK_5_4_REPORT.md; older future-only paragraphs are historical.

> Current implementation and Sprint 4 consolidation: [SPRINT_4_SUMMARY.md](SPRINT_4_SUMMARY.md). Actual Task 4.3 verification: [TASK_4_3_REPORT.md](TASK_4_3_REPORT.md). Earlier milestone sections and proposals are historical; current implemented sections take precedence.
AnyGift (working name pending clearance): Make giving effortless. Public year-round gift exchange, Christmas flagship; free initially, monetisation later. Nigeria-first, international support; private pilot before public launch. Mobile-first iPhone, Samsung, compact phones, foldables, tablets and desktop; system/light/dark; Modern Minimalism; Christmas and Classic themes; minimal motion, spinning wheel.

## Confirmed decisions
1. Anyone can create an event. 2. General and individual invitations. 3. Optional organiser participation. 4. Minimum three eligible participants. 5. No late entry after draw. 6. Organiser assignments hidden by default, deliberate reveal. 7. No voluntary withdrawal after draw. 8. Optional organiser-controlled identity reveal. 9. WhatsApp primary notifications, email alternative. 10. One to four wishlist suggestions or Surprise Me. 11. Free initially. 12. Open or approval-based general registration, organiser chooses. 13. Exceptional organiser removal with repair. 14. No reciprocal assignments. 15. Maximum 50 participants.

## Functional scope
- Account: one verified identity across events; passwordless email or SMS OTP, persistent sessions, secure recovery and explicit verified contact linking. WhatsApp primarily delivers notifications and invitations; not required authentication. Individual phone/email invitation targets verified before claim; general link never authenticates. Manual WhatsApp share when consent absent. SMS provider undecided.
- Event: draft, publish, name, description, optional cover, theme, exchange date/time/timezone, physical/virtual location, deadline, instructions, optional fixed/range/max/no budget and currency, participation and messaging/reveal controls, exclusions. Organiser may choose lower capacity; owner counted only if gifting. Multiple events per account.
- Invitations: shareable revocable general link, individual links, accept/decline, resend, expiry, approval queue. Individually invited verified users bypass approval (proposed). Pending requests and unanswered invitations do not reserve slots; approved accepted memberships do. Capacity protected transactionally.
- Profile: full name, one to four suggestions with optional product links or Surprise Me; optional photo, colours, hobbies, brands, clothing/shoe sizes, gifts to avoid, restrictions, note. Separate per event. Changes allowed after draw if valid; notify giver of significant changes. Preferences not obligations.
- Draw: organiser previews eligible roster, exclusions, confirms lock; all assignments generated simultaneously; individual reveal via short wheel/skip, persistent result. No reciprocal, duplicate, self or cross-event matches. Directional exclusions, symmetric option in UI. Invalid or timed-out search leaves event unchanged.
- Organiser dashboard: invitation and approval status, roster, profile readiness, draw/reveal progress, preparation/receipt progress, reminders, settings, explicit confidential reveal with fresh auth and audit; emergency repair/removal/reset only, no registration reopening after draw.
- Participant dashboard: event switching, next action, countdown, budget, profile, recipient after reveal, gift checklist, anonymous chats, notifications, receipt and optional final reveal.
- Chat: two relationship-specific channels (my giver and my recipient); text/emoji/links only; report abuse; no raw sender identifiers, contact details or photos of hidden giver. Close changed relationships; preserve unchanged ones.
- Exchange: optional selected/purchased/wrapped/ready tracker, receipt confirmation, organiser-controlled final reveal, conclude/archive/cancel. No evidence of purchase required.
- Notifications: in-app, WhatsApp primary if verified/consented, email alternative where verified/consented; invitations, approval, reminders, draw, changed wishlist, unread messages, repair, cancellation, final reveal. No secret identities in payload. Group routine alerts.

## Deferred
QR codes, calendar integration, installable PWA, expanded themes, annual duplication/history exclusions, AI shopping, premium plans, advanced analytics, multilingual UI. No payment system at launch.

## User journeys
Organiser: sign in → create event (details, budget, registration, preferences, review) → publish → invite/approve → review roster/exclusions → draw → monitor/repair → exchange → optional reveal → archive. Participant: invitation → review → accept/decline → verify → profile → approval if required → waiting dashboard → draw notification → spin/skip → recipient → chat/preparation → receipt → summary. Handle expired/revoked links, full event, pending/rejected approval, incomplete profile, network failure, cancelled event and forbidden access explicitly.

## Task 3.2 confirmed publication clarification

The creation wizard has five steps: event details, gift budget, participation, event preferences, review/publish. Exchange date, exchange time and registration deadline are independently optional (a time requires a date). Name, valid IANA timezone, exchange type, capacity and complete selected budget are required before wizard saves/publication. This supersedes Task 3.1's stricter non-draft date/deadline gate. Publication opens registration even with fewer than three participants; three eligible participants are required only for the future draw. Publication sends nothing and creates no assignments. Invitations, joining and the full organiser dashboard remain deferred.

## Task 3.5 confirmed registration policies

General links use open or approval-required registration. Verified individual email invitations represent prior organiser selection and bypass general approval; this confirms the earlier proposed bypass. Email ownership comes from the current verified Auth email, never profile contacts or user metadata. Phone invitation claiming/decline remains unavailable until secure phone verification is implemented. General/email acceptance still requires active identity, explicit response, current lifecycle and capacity; invitations never authenticate an account.

Pending applications reserve no place. Organisers may review existing requests after registration closes or its deadline passes while still pre-draw and not cancelled; no implicit reopening occurs. New requests are rejected when full, without a waitlist. Terminal rejected/withdrawn/removed outcomes do not automatically rejoin; authorised reinstatement and organiser removal remain deferred. Participant Home is implemented, with Gifting/Chats/event-specific Profile explicitly unavailable and no draw eligibility claim.

## Sprint 3 completion clarification - Task 3.6

The latest confirmed policy permits an owner to authorise a rejected, withdrawn or removed existing member to rejoin; that same active verified account must explicitly accept. Authorisation can serve as approval for this attempt and reserves no place. Ordinary general links never reinstate terminal memberships. Pre-draw removal requires a private administrative reason and cannot remove the controlling organiser. Completed registration decisions/history remain available with private reasons restricted to the owner. This is limited membership history, not the future full audit platform.

Date-only optional semantics are implemented for exchange dates. Registration deadlines remain optional explicit instants; there is no implicit date-only end-of-day deadline. Email-only claiming is functional; phone claiming/decline requires future secure phone verification. [SPRINT_3_SUMMARY.md](SPRINT_3_SUMMARY.md) consolidates actual Sprint 3 scope and clearly distinguishes future gifting/draw/notification requirements.

## Task 4.3 confirmed preliminary-roster policy

The intended registered gift roster is every accepted is_participant membership with approved/not_required approval, including a participating organiser. An inactive/unverified accepted account remains in the roster and blocks preliminary readiness; incomplete or unconfirmed accepted participants cannot be silently omitted to obtain a smaller draw. Resolve participation through existing authorised membership operations. This supersedes older wording suggesting that merely confirming an exclusion of an incomplete accepted member can establish a final roster without resolving their membership.

Pending applications occupy no place and are excluded from gifting completion statistics, but must be resolved before establishing the final draw roster. This is the conservative Task4.3 policy; Sprint5 must enforce the final policy transactionally. Registration may remain open while preliminary requirements are satisfied. Preliminary readiness does not prove matching feasibility or enable a draw. Phone authentication, actual matching/assignments, recipient access and notification delivery remain deferred.

## Task 5.3 confirmed personal-reveal scope

Actual initial draws now commit all assignments atomically after deliberate organiser confirmation and permanently lock registration. Personal reveal is own-only, explicit and stable, with a decorative wheel/skip/reduced motion; its recipient data is limited to the event display name plus existing budget/date context. Recipient gifting preferences and reauthenticated audited organiser full-map reveal remain Task5.4. No external notification delivery, ordinary redraw/reset or post-draw editing is introduced. See TASK_5_3_REPORT.md for actual authority/concurrency/verification rather than treating a preliminary feasibility check as commit permission.
