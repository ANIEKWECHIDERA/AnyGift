# AnyGift — Make giving effortless.
Planning baseline, 4 December 2026. Documentation-only starter package for Codex. No running app yet. Extract into your local workspace, open the folder in Codex, and use prompts/01-foundation.md.

## Setup (Windows PowerShell)
Install current supported Node.js LTS (Next.js documented minimum 20.9; prefer supported LTS), Git, and Codex CLI or desktop/IDE integration. Verify `node -v`, `npm -v`, `git --version`; for CLI verify `codex --version`. Initialise Git in extracted folder with `git init`. Do not create a remote or paid account yet. Codex may scaffold in a temporary sibling directory if create-next-app rejects nonempty documentation folder; merge generated files carefully preserving docs. Never delete existing docs. After scaffolding run `npm run dev`, open http://localhost:3000, and run the verification commands in the prompt.

## Documentation
- AGENTS.md — agent instructions
- docs/PRD.md — requirements and journeys
- docs/ARCHITECTURE.md — stack, infrastructure and cost assumptions
- docs/DATABASE.md — logical schema
- docs/BUSINESS_RULES.md — state, matching, repair, notification rules
- docs/DESIGN_SYSTEM.md — design tokens and responsive patterns
- docs/API_SPEC.md — proposed endpoints
- docs/SECURITY.md — access control, privacy and launch gates
- docs/TEST_PLAN.md — acceptance tests
- docs/ROADMAP.md — milestone order
- CHANGELOG.md — history

## Open decisions
AnyGift name conflicts with existing gifting service; clearance pending. SMS provider, exact matching solver, Meta sender/templates/consent, production cost and legal review pending. Proposed limits, retention and additional capacity settings subject to review. Logical schema is not executable DDL. No production claims. Official references: https://nextjs.org/docs/app/getting-started/installation ; https://developers.openai.com/learn/codex ; https://supabase.com/docs ; https://developers.facebook.com/docs/whatsapp/ .
