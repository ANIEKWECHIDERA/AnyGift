# Design system

## Task 5.4 recipient and confidentiality interfaces

Gifting retains the existing restrained botanical/neutral workspace and wheel, then shows read-only wishlist cards or explicit Surprise me, budget/date and optional native details disclosure. Empty optional sections are omitted. URLs are labelled external with noopener/noreferrer/no-referrer and never previewed/fetched. Plain text, wrapping, native labels and existing tokens support compact screens and all appearances.

Event Profile adds an own event-name form with explicit save, version-conflict recovery and accessible feedback. Completed organiser Draw adds a secondary confidential-access card. A native dialog starts on safe Cancel, requires impact confirmation, labels the fresh OTP, announces progress/errors, and requires a distinct final Reveal. The mapping uses an accessible caption/header table, stable draw-local participant numbers for duplicate names and an explicit keyboard-accessible Hide action with focus restoration. Hide/context loss/refresh clear sensitive state; there is no export/share/print action or decorative animation. Existing light/dark/system, Inter, reduced-motion and safe-area rules remain.

Task5.4 artifacts use fictional real local journeys, with blank code fields and no contact/session/key values. Tests cover280/320/390/768/1024/1440, mobile/desktop light/dark, focus/Escape/Enter, overflow and representative axe scans. Automated scans are not a claim of complete WCAG or real-device certification. Actual results/screenshots: TASK_5_4_REPORT.md and artifacts/task-5-4/README.md.

## Task 5.3 organiser confirmation and personal wheel

Draw adds a restrained action card to the existing roster/readiness/matching workspace. The native themed event-dialog identifies event/version/final count and requires a checkbox confirming permanent lock; Keep preparing receives safe initial focus, Escape works while idle, and duplicates are guarded. Real completion replaces preparation with aggregate information and confidentiality/no-delivery guidance. Error/uncertain/conflict states offer exact retry/reload and never fabricate success.

Participant Gifting uses compact existing botanical/neutral cards, Inter and Lucide Gift/Lock icons. After a confirmed reveal, a neutral eight-gift wheel rotates for2.4s with acceleration/deceleration, no roster/name segments, sound or confetti. Skip/reduced motion produce the same immediate actual result; completion moves focus and announces only the authorised recipient. Long names wrap, controls remain touch-friendly and existing safe areas/themes are retained. Screenshots use fictional data and actual business responses; appearance variants use the existing CSS tokens. See TASK_5_3_REPORT.md/artifacts for actual responsive/keyboard/axe results and limitations; no full WCAG/device certification is implied.

## Task 5.2 organiser matching workspace

Draw retains the preliminary readiness checklist and appends compact matching cards within EventShell. Native selects have explicit unique label/control associations and real registered participant options. Native Mutual/Directional radios default to Mutual; explanatory text distinguishes exclusions from the mandatory no-reciprocal rule. No relationship reason, decorative diagram or animation is required. Saved directional rows show name->name, current applicability, retained inactive status and a protected remove action. Fixed-size pages have an explicit next-page control and refresh returns to the beginning.

Feasibility is an explicit button with checking/status/error announcements, safe feasible/impossible/unresolved/insufficient labels, checked version/context/time and an explicit no-commit/no-reveal explanation. Older results become labelled Previous check and stale/unknown after detected changes or failures. Read-only cancelled/post-draw states disable operations. Controls remain48px+, long names wrap, fieldsets shrink safely at280px, and all surfaces/borders/typography use existing botanical/neutral Inter tokens. No new library, chart or wheel is added.

Removal uses native dialog, safe Keep focus, Escape while idle, explicit optional both-directions checkbox and focus restoration to trigger or saved-list heading after deletion. Client submission guards and server versioning prevent repeated writes; failed/conflicting changes preserve inputs and offer explicit refresh. Photos cover mobile390/desktop1440 in light/dark; automated checks additionally cover280/320/768/1024, keyboard, system appearance and axe. The unresolved screenshot is clearly labelled injected presentation, with genuine engine budget tests separate. Full device/screen-reader/WCAG certification is not claimed.


> Current implementation and Sprint 4 consolidation: [SPRINT_4_SUMMARY.md](SPRINT_4_SUMMARY.md). Actual Task 4.3 verification: [TASK_4_3_REPORT.md](TASK_4_3_REPORT.md). Earlier milestone sections and proposals are historical; current implemented sections take precedence.
AnyGift — Make giving effortless. Modern Minimalism, botanical green, neutral surfaces, Christmas and Classic at launch. Year-round brand; provisional gift icon/wordmark, no final logo clearance. System theme default with persistent manual light/dark override.

| Token | Light | Dark |
|---|---|---|
| primary | #245C46 | #A8D8B9 |
| on-primary | #FFFFFF | #17251E |
| background | #F7F8F5 | #111815 |
| surface | #FFFFFF | #1C2822 |
| text | #17251E | #EDF4EF |
| muted | #59675F | #A7B8AD |
| border | #DFE5DF | #35443B |
| accent | #E6EDE1 | #2A4234 |

Status base colours success #18834B, warning #B47B18, error #C23F42, info #3973B5; adapt for contrast per theme. Christmas accents #174C36/#AA3944/#D6B774; Classic #245C46/#ABC2AC/#E6EDE1. Seasonal accents never override accessibility. Inter/system fallback; body/forms 16px, supporting 12–14px, card heading 16–18, section 20, page 24–28, hero 32–40. Four-pixel spacing scale 4/8/12/16/20/24/32/40/48/64. Card radius 16, button/input 12, touch ≥44px, buttons 48–52px. Borders rather than heavy shadows. Lucide outline icons.

Mobile 280–479 compact single column; 480–767 spacious mobile; 768–1023 adaptive tablet/foldable; ≥1024 sidebar, ≥1440 controlled width. Use content-driven breakpoints, safe areas, keyboard and orientation handling; no horizontal overflow. Participant bottom nav Home/Gifting/Chats/Profile; organiser Overview/People/Draw/Updates/More. Header notifications and event/role switching. Waiting/empty/error/loading states. One primary action per screen. Dashboard next action changes by event status. Wheel uses anonymous segments, 2–3s max, skip and reduced-motion, no sound or heavy confetti. Other transitions 100–200ms, no background animation.

Landing: brand, headline, create/join/sign in, Invite/Draw/Give, privacy/terms. Invitation shows event, organiser, budget/date/deadline and accept/decline. Event wizard five steps. Profile progressively discloses optional preferences. Target WCAG 2.2 AA, 4.5:1 normal text, 3:1 large text, keyboard/focus/screen reader; test actual contrast and controls. Targets LCP ≤2.5s, INP ≤200ms, CLS ≤0.1; onboarding 1–3 min. Not verified yet.

## Task 2.4 implemented account patterns

Account pages share a wordmark/initials header and persistent three-link navigation (My Events, My Profile, Settings). At compact widths the navigation is a visible row with icons/text and 64px targets; at >=1024px it becomes a 208px sidebar. No hidden drawer/menu is required. Active links use accent/primary tokens and aria-current=page. The skip link targets account content. Names and settings wrap safely; input/select/button targets are at least 44px. The original public landing layout is retained.

My Events has an icon-led empty card, one primary create action, secondary join action and an optional basic-name prompt. No fabricated records or counts. Profile/settings use border-only surface cards, labelled 16px native controls, a timezone datalist, clear read-only identity/contact status, and live save/error feedback. Initials are safe text; stored avatar paths never render. Colors/fonts/motion reuse approved tokens and reduced-motion rules.

Account appearance is authoritative after loading; visitor preference remains browser/system. Both available selectors share one save/rollback policy. SSR supplies manual theme before paint and system mode uses media fallback. Settings labels are distinct from the footer to avoid duplicate IDs/accessible names. Auth email is masked in exported profile screenshots; all displayed names are fictional fixtures. Emulation and axe do not establish real-device or full WCAG conformance.

## Task 3.2 implemented event wizard

Create/resume/summary reuse the account wordmark/sidebar/mobile navigation, Inter, approved botanical/neutral light/dark/system tokens and safe-area handling. Five numbered text-labelled progress buttons use aria-current=step; completed steps include a check icon. Only visited steps are unlocked on a new draft; all sections are available on a saved draft. Native labelled controls, compact Lucide Gift/TreePine theme motifs, 44px+ controls, visible focus, field errors, live saving/error feedback and focus movement to the step heading support keyboard use. Date/time is optional and explicit; money fields use decimal keyboards without float parsing. Review sections have named Edit actions.

Forms stack on small screens; date/time share two columns where space permits. Review rows wrap and become two columns at 640px. No decorative image uploads, form library or new animation system. Existing reduced-motion and appearance settings remain. Screenshots and automated width/theme/axe results are recorded in TASK_3_2_REPORT.md; emulation does not establish full WCAG or physical-device conformance.

## Task 3.3 event workspace patterns

EventShell replaces duplicate account/event sidebars with a compact account header, event identity/theme/status/role, My Events back link, authorised switcher, five labelled organiser links (Overview, People, Draw, Updates, More) and existing sign-out. Mobile uses five visible links; >=1024px uses a 208px sidebar. Participant-only summaries show Overview without organiser controls. All reuse Inter/Lucide/botanical tokens and persistent light/dark/system behaviour.

Overview uses actual capacity text/progress and timestamped availability guidance; People uses wrapping read-only membership cards; More reuses all five wizard sections for published settings. My Events has four 44px filter links and role labels. No invented readiness, assignments or notification counts. Cancelled/post-draw settings have a clear read-only state.

Native dialog confirmations identify event/action, focus the safe dismissal button first, trap modal focus, support Escape while idle and restore trigger focus. Cancellation requires checkbox confirmation and a confidential reason for published events. Pending requests disable controls; failed requests keep inputs and never report success. Dialog width/height/scroll respect compact screens and safe areas. Error/success text and status labels do not depend on colour alone. Screenshots/axe/viewport results and manual limits are in TASK_3_3_REPORT.md.

Task 3.3 regression correction: button backgrounds change immediately between appearance tokens. The former background-only transition could temporarily interpolate a low-contrast colour while text had already switched themes; removing it preserves contrast and the minimal-motion policy.

## Task 3.4 invitation interface

People sections use wrapping, labelled 44px navigation links with aria-current=page. Invitation forms/history reuse EventShell, Inter, approved botanical/neutral light/dark/system tokens, single-column mobile spacing, safe wrapping and restrained Lucide icons. Nigeria is first in a native country selector with calling codes; all library-supported countries remain available. Names, country, contact, expiry and intended manual method are explicitly labelled. Native validation, live saving/status text, generic error announcements, selectable readonly fresh-link/message fields and disabled pending controls make persistence honest. No new form/animation library.

Revoke/regenerate use native modal dialogs, safe initial focus, Escape dismissal while idle, explicit acknowledgement, contained scroll and restored trigger focus. Replacement warns that the predecessor cannot be restored. History distinguishes stored/effective status and never fabricates delivery. The public preview has restrained Classic/Christmas Lucide motifs, a compact allowlisted summary and a clear registration-not-yet-available notice. No participant/identity/private-place data is included.

Token previews use visitor appearance to avoid personal account data on bearer URLs; normal owner workspaces retain account-authoritative appearance. Browser checks cover 280/320/390/768/1024/1440 widths, light/dark, keyboard modal focus and axe. Exported 390/1440 screenshots replace visible raw links/messages with synthetic-demo-only before capture and contain fictional contacts only. Full physical-device/screen-reader/WCAG conformance is not claimed.

## Task 3.5 participant and approval interface

Continuation uses a compact onboarding card with a 15-minute context lifetime, labelled Unicode display-name field, explicit expectation acknowledgement, exact budget/calendar summary, honest saving/errors and committed outcome. Public token pages remain visitor-themed and identity-free; authenticated continuation/workspaces use normal account appearance. Phone verification limitation and wrong-identity messages reveal no target contact.

Participant navigation has four 44px+ labelled Home/Gifting/Chats/Profile links, a global-profile distinction, authorised event switching and dual-role workspace links. Home shows actual status, saved event details appropriate to membership, refresh, pending/no-reservation guidance and confirmed pre-draw withdrawal. Gifting/Chats/event-specific Profile remain unavailable without invented readiness or progress. Requests uses real status counts/filters, wrapping applicant cards and approve/reject confirmation with private internal notes. Dialogs use safe initial focus, native focus trapping/Escape and restored trigger focus; failed/stale actions retain inputs and require explicit retry/reload.

All reuse Inter, Lucide, botanical/neutral tokens, light/dark/system, reduced motion and existing safe areas. Screenshot/axe checks cover 12 representative views at 390/1440 in both appearances, with overflow checks 280/320/390/768/1024/1440. Genuine secrets/cookies/OTPs are excluded; public capture history is temporarily replaced with a synthetic nonfunctional path. No animation/form library added. Physical devices, screen readers and complete WCAG conformance remain manual.

## Task 3.6 People and rejoining controls

People preserves existing cards/capacity and adds only eligible actions, current registration round, private owner-only removal reason/history and account-bound rejoining metadata. Removal and authorisation reuse native dialogs with safe initial focus on Keep unchanged, logical labels, explicit checkbox, keyboard focus trap/Escape and restored trigger focus. Removal names the participant/event, requires a reason and explains released capacity. Uncertain responses retain a frozen retry payload; stale conflicts offer reload. Success appears only after a committed response. A non-sensitive one-use sessionStorage message survives reload; no identity/token/contact is stored.

Participant Home preserves limited terminal history and provides labelled explicit acceptance only for an available own grant. Full/expired/revoked/closed outcomes explain no reservation and refresh/recovery. Accepted and pending cancelled views clearly state Event cancelled and that the exchange no longer operates. Prior private reasons/notes never enter participant markup.

Existing botanical/neutral tokens, Inter, light/dark/system, reduced motion, safe areas, visible focus and touch sizes are reused without animation/form dependencies. The new journey checks six widths (280-1440), modal keyboard behaviour and WCAG-tagged axe scans; 36 fictional mobile/desktop light/dark captures are in artifacts/task-3-6. Physical devices, screen readers and complete WCAG conformance remain manual. See [SPRINT_3_SUMMARY.md](SPRINT_3_SUMMARY.md) for implemented versus deferred product behaviour.

## Task 4.2 gifting profile interface

The participant shell retains Home/Gifting/Chats/Profile; Profile now contains one mobile-first form capped at840px. Three numbered sections use existing botanical/neutral tokens, Inter, Lucide, light/dark/system appearance and safe areas. Gift mode and up to four idea cards stay visible; native expandable sections retain optional fields and show counts while collapsed. Text labels accompany colour swatches and custom colours, so colour alone conveys no setting.

Mode radios have concise accessible names and separate descriptions. Suggestion names/descriptions and optional preferences show Unicode character counts; labels, field error associations, status/error announcements and visible focus reuse existing controls. Accessible Up/Down buttons preserve item identity and move focus to the reordered heading; adding focuses the new name. Remove has one local undo until a successful save. Native destructive-mode confirmation focuses Keep wishlist, traps focus, supports Escape and restores the mode control. Controls remain touch-friendly with safe wrapping for long Unicode text/URLs and no new animation/form library.

Authoritative completion, local unsaved edits, saving, failures, uncertainty and conflicts have distinct text. Conflict review is read-only until a deliberate recovery choice; uncertain requests pause editing. Completion guidance avoids promising full draw eligibility. Automated viewport/axe evidence and fictional mobile/desktop light/dark screenshots are in TASK_4_2_REPORT.md and artifacts/task-4-2. Full WCAG, physical-device and screen-reader conformance is not inferred from automated scans.

## Task 4.3 organiser readiness interface

Draw reuses EventShell, Inter, Lucide and existing botanical/neutral light/dark/system tokens. It shows labelled preliminary outcome, C/N progress, separate pending applications, a text checklist and small All/Complete/Outstanding filters for the actual maximum50-person roster. Complete in this filter means account and gifting requirements, never matching feasibility. Every status has text; icons are decorative. Native progress has explicit accessible C/N naming, a zero-value empty representation and token-styled WebKit/Firefox bars. Buttons are44px+, cards and long display names wrap safely, and no chart/animation library is added.

Overview reuses compact readiness totals; People only appends minimal status labels and refresh guidance. Participant Home separates reserved registration from gifting confirmation, current account eligibility and future matching. Organisers see no preferences, and participating organisers retain role switching to their own editor. Authorised Draw loading uses a Suspense fallback after the permission guard. Manual refresh announces loading; initial failure assumes neither zero nor success; failed subsequent reads clearly label the prior snapshot stale and current readiness unknown. Permission loss clears projections and replaces the document.

Cancelled/post-draw views are read-only/unavailable with no active preparation success. Matching feasibility and draw initiation remain explicitly unavailable; no fake Start/Send reminder button exists. Forty fictional captures cover ten representative views at390/1440 in both appearances, with six-width overflow checks and axe/keyboard coverage. Physical-device, screen-reader and full WCAG conformance remain manual. See artifacts/task-4-3/README.md and TASK_4_3_REPORT.md.
