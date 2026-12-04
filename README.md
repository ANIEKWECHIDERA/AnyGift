# AnyGift — Make giving effortless.

Sprint 1, Task 01: local frontend foundation, 4 December 2026. AnyGift is a mobile-first, year-round gift exchange application. This milestone supplies the public landing page and appearance system; gift exchange services are not implemented.

## Run locally

Use Node.js 24 and npm. Verified on Windows PowerShell with Node.js 24.13.0 and npm 11.8.0.

```powershell
npm ci
npm run dev
```

Open http://localhost:3000. No environment variables, accounts or API credentials are needed. Local environment files are ignored by Git; a future `.env.example` may contain documented placeholders only.

For the production build locally:

```powershell
npm run build
npm start
```

## Included functionality

- Landing page with the AnyGift wordmark, “Make giving effortless.” tagline, Invite / Draw / Give explanation and year-round messaging.
- Shared responsive header and footer, labelled navigation, skip link, visible focus and controls at least 44px tall.
- Approved botanical green and neutral semantic tokens for light and dark appearance. System is the default; manual choices persist in browser local storage and sync across tabs. A static script restores the choice before paint where practical. Blocked storage still permits a temporary choice in the current tab.
- Locally served Inter variable font with system fallbacks, a provisional gift favicon and a botanical gift illustration. No remote font requests or analytics.
- Minimal transitions with reduced-motion support and layouts from 280px to controlled desktop widths.

| Route | Behaviour |
| --- | --- |
| `/` | Public landing page |
| `/#how-it-works` | Invite / Draw / Give section |
| `/create` | Event creation placeholder |
| `/join` | Invitation/join placeholder |
| `/sign-in` | Authentication placeholder; no details collected |
| `/privacy` | Clearly labelled privacy notice placeholder |
| `/terms` | Clearly labelled terms placeholder |
| Other paths | 404 with a link home |

## Structure and changed files

All files under `docs/`, `prompts/` and `AGENTS.md` are preserved unchanged. README and CHANGELOG were updated. The application files below are new:

```text
.gitignore
eslint.config.mjs
next.config.ts
package.json
package-lock.json
playwright.config.ts
tsconfig.json
src/
  app/
    globals.css
    icon.svg
    layout.tsx
    not-found.tsx
    page.tsx
    create/page.tsx
    join/page.tsx
    sign-in/page.tsx
    privacy/page.tsx
    terms/page.tsx
  components/
    placeholder-page.tsx
    layout/site-header.tsx
    layout/site-footer.tsx
  features/
    appearance/theme.ts
    appearance/appearance-select.tsx
    landing/gift-illustration.tsx
tests/e2e/foundation.spec.ts
```

Routes compose shared layout and components; appearance and landing concerns live in feature folders. Later domain modules should be added only with their approved milestones. Generated `.next/`, `next-env.d.ts`, test results and dependencies are ignored. Unused scaffold graphics were removed.

## Dependencies

Installed direct versions are recorded below; `package-lock.json` records the complete dependency tree.

| Purpose | Installed packages |
| --- | --- |
| Application | `next@16.5.0`, `react@19.3.1`, `react-dom@19.3.1` |
| Icons and local typography | `lucide-react@1.87.0`, `@fontsource-variable/inter@5.3.0` |
| Styling | `tailwindcss@4.3.3`, `@tailwindcss/turbopack@4.3.3` |
| Type checking | `typescript@5.9.3`, `@types/node@20.19.43`, `@types/react@19.3.3`, `@types/react-dom@19.3.0` |
| Lint | `eslint@9.39.5`, `eslint-config-next@16.5.0` |
| Browser and accessibility tests | `@playwright/test@1.65.2`, `@axe-core/playwright@4.14.1` |

Next.js 16.5.0 matched the npm registry's stable `latest` tag during setup. ESLint 9 was selected because the generated Next.js config's React, import and accessibility plugins declare peer support through version 9. npm marks ESLint 9 deprecated; revisit this development tooling choice when those plugins support ESLint 10. No UI component library was needed for this small milestone.

## Verification

Install the test browser once, then build before running the browser suite:

```powershell
npx playwright install chromium
npm run lint
npm run typecheck
npm run build
npm test
```

`typecheck` generates Next.js route types before running strict TypeScript checks. `npm test` starts and stops its own production server at http://127.0.0.1:3100; keep that port free. `npm run test:ui` opens the optional Playwright test interface after a build.

Actual results on 4 December 2026:

| Command/check | Result |
| --- | --- |
| `npm run lint` | Passed, zero warnings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; public pages prerendered as static content |
| `npm test` | 39 Chromium tests passed in 37.3 seconds |
| Axe accessibility scans | No violations in 12 scans: six pages in light and dark modes |
| Responsive checks | No horizontal overflow on seven routes at 280, 320, 390, 768, 1024 and 1440px in both themes; tested controls at least 44px tall |
| Keyboard | Skip link, main focus, visible link focus, route activation and native appearance selection passed |
| Appearance | System changes, manual persistence across reload/navigation, tab sync, invalid preferences and blocked storage passed |
| Additional checks | 200% text resizing, reduced motion, no-JavaScript system dark appearance and link navigation passed |
| Landing browser console / requests | No errors or external requests observed in the test |
| Screenshot review | Desktop light, compact 280px light and 390px dark layouts visually inspected |

Initial build attempts hit a sandbox `spawn EPERM` restriction and then a scaffold favicon removal during a running build. The final build ran successfully with worker process permissions after source changes settled. Test runner output included a harmless inherited `NO_COLOR` / `FORCE_COLOR` environment warning. Installation reported zero audited vulnerabilities.

## Setup commands used

Read-only inspection used `rg --files`, `Get-Content`, `Get-Command`, `Get-Location`, `node --version`, `npm --version`, `git status --short` and `git rev-parse --show-toplevel`. Registry checks used `npm view next version` and `npm view create-next-app version`; the initial sandbox attempts failed because npm was offline/network restricted, and permitted network access succeeded.

The scaffold was created in a temporary OS directory with:

```powershell
npm exec --yes --package=create-next-app@16.5.0 -- create-next-app $scaffoldPath --ts --tailwind --eslint --app --src-dir --import-alias '@/*' --use-npm --no-react-compiler --disable-git --skip-install --no-agents-md --yes
npm install lucide-react @fontsource-variable/inter
npm install --save-dev @playwright/test @axe-core/playwright
npm install --save-dev eslint@^9
npm exec playwright install chromium
npm ls --depth=0
git diff --check
```

`$scaffoldPath` was an empty temporary directory named `anygift-foundation-20261204`. Generated files were copied only after checking for destination conflicts, excluding the generated README. Existing Git history and all planning documents were retained. No commit, push, external message or deployment was performed.

## Limitations and manual review

This is a frontend preview. Supabase, database migrations, authentication, event creation, matching, messaging, WhatsApp, email/SMS, payments and deployment are outside this milestone. Privacy and terms pages require legal content and review before launch. The name and provisional wordmark/icon still need clearance.

Chromium emulation and automated scans do not establish full WCAG conformance, real-device compatibility or performance targets. Safari/iPhone, Samsung Internet, Android Chrome, WhatsApp's browser, iPad, fold/unfold transitions, screen readers, actual browser zoom and slow-network/performance measurements remain unverified. The 200% check is text resizing, not a claim of manual browser zoom testing.

Manual review steps:

1. Run the app and inspect the landing page on desktop and actual target phones/tablets, including landscape and safe areas.
2. Use Tab, Shift+Tab and Enter through the header, calls to action, footer and Appearance menu. Check the skip link and visible focus.
3. Change Appearance between System, Light and Dark, reload and navigate between placeholders. With System selected, change the OS preference.
4. Open each navigation destination, confirm its placeholder label, return home and try an unknown URL.
5. Check 200% browser zoom, screen reader landmarks/headings/control labels, and slow-network/font loading on target browsers.

Stop here for milestone review before Sprint 2.

## Documentation

- [AGENTS.md](AGENTS.md) — repository instructions
- [Product requirements](docs/PRD.md) — requirements and journeys
- [Architecture](docs/ARCHITECTURE.md) — stack, infrastructure and cost assumptions
- [Database](docs/DATABASE.md) — logical schema
- [Business rules](docs/BUSINESS_RULES.md) — state, matching, repair and notification rules
- [Design system](docs/DESIGN_SYSTEM.md) — tokens and responsive patterns
- [API specification](docs/API_SPEC.md) — proposed endpoints
- [Security](docs/SECURITY.md) — access control, privacy and launch gates
- [Test plan](docs/TEST_PLAN.md) — acceptance tests
- [Roadmap](docs/ROADMAP.md) — milestone order
- [Foundation task](prompts/01-foundation.md) — current task scope
- [Changelog](CHANGELOG.md) — history

## Open decisions

AnyGift name conflicts with an existing gifting service; clearance pending. SMS provider, exact matching solver, Meta sender/templates/consent, production cost and legal review pending. Proposed limits, retention and additional capacity settings are subject to review. Logical schema is not executable DDL. No production claims.

Official references: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Codex](https://developers.openai.com/learn/codex), [Supabase](https://supabase.com/docs), [WhatsApp](https://developers.facebook.com/docs/whatsapp/).
