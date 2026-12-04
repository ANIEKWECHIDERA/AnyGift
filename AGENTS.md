# AnyGift — repository instructions
Read README.md, docs/PRD.md, docs/BUSINESS_RULES.md and the relevant specialist documents before editing. Follow the current task only; do not implement later milestones without approval. The latest confirmed product decisions override older proposals. Flag conflicts rather than silently changing requirements.

- Use Next.js App Router, TypeScript strict mode, Tailwind, shadcn/ui where useful, PostgreSQL/Supabase. Prefer simple modular architecture and server-side sensitive operations.
- Never expose secrets, full assignments, raw chat identities or cross-event data to clients. Never disable security policies to fix tests. Never use real contacts in seed data.
- Draws are server-generated, atomic, versioned, idempotent; no self, reciprocal, duplicate or cross-event assignments. Wheel reveals only. 3–50 eligible participants.
- WhatsApp is notification/invitation delivery, NOT required authentication. Email/SMS verification separate. Verify intended contact before claiming an individual invitation.
- Every future migration must use explicit least-privilege grants and appropriate RLS policies; never rely on inherited Supabase grants or disable policies to pass tests.
- Use migrations and tests for database changes; no production deployments, paid services, destructive commands or external sends without explicit approval.
- Work in small increments. Before completion run relevant lint, typecheck, tests and build; report actual results, changed files, unresolved issues and manual verification steps. Do not claim tests passed if not run.
- Keep README and CHANGELOG current. Do not commit credentials or .env.local. Do not commit or push without approval.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
