# Implementation roadmap
All implementation pending. Use local Windows Codex, intermediate coding experience. Human review per milestone; free development tiers, private pilot first.

1. Foundation: scaffold Next.js App Router TS/Tailwind/ESLint; design tokens, light/dark/system theme, landing page, responsive shell, tests/build. No live backend yet.
2. Database/auth: Supabase local/dev setup, migrations + RLS, verified identities, session and recovery, profile and contact preferences. Evaluate SMS provider independently.
3. Events: wizard, settings, ownership, general and individual invitations, approvals, concurrency capacity.
4. Gifting: onboarding, event-specific profile, one–four or Surprise Me, readiness.
5. Draw: solver benchmark, validated transactions, private assignments, wheel, exhaustive invariants tests.
6. Communication: masked chat, notification outbox, Resend, Meta Cloud API, consent, retry/quotas. Start Meta onboarding early; no paid/send without approval.
7. Exception and completion: admin reveal, repair/removal/reset, progress, receipts, identity reveal, archive/cancel.
8. QA/pilot: security, device/accessibility/performance, cost caps, brand/privacy review, staging private pilot, feedback and production plan. Public launch separate approval.

Future: PWA, QR/calendar, expanded themes, AI gifts, yearly events, premium features. Do not implement early. Keep CHANGELOG and decisions current.
