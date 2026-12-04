# Design system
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
