# AnyGift — Make giving effortless.

AnyGift is a mobile-first, year-round gift exchange application. Sprint 1's public frontend is complete. Sprint 2, Task 2.1 adds local Supabase tooling and client infrastructure; live infrastructure verification is currently blocked by Docker Desktop network binding behaviour and the required Administrator firewall setup. Gift exchange services are not implemented.

## Run locally

Use Node.js 24 and npm. Verified on Windows PowerShell with Node.js 24.13.0 and npm 11.8.0.

```powershell
npm ci
npm run dev
```

Open http://localhost:3000. The existing public frontend still runs without environment variables or Supabase. Client utilities validate environment variables only when called. Local environment files are ignored by Git; `.env.example` contains documented placeholders only.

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

## Local Supabase infrastructure — Task 2.1

### Current status and blocker

Node.js 24.13.0, npm 11.8.0, Git 2.51.0, Docker Engine 29.10.1 and Docker Desktop 4.101.0 were detected. The Linux Docker daemon is operational. Supabase CLI 3.5.0 initialisation and configuration validation succeeded with no warnings and no hosted remotes.

The first CLI startup reached running containers, but Docker published Studio on `0.0.0.0` and `::` despite a project-specific bridge with `com.docker.network.bridge.host_binding_ipv4=127.0.0.1`. The startup guard stopped the stack. A separate container running only `sleep`, with no database server, reproduced this Docker Desktop behaviour. All Supabase services are now stopped; the stopped diagnostic container `anygift-binding-probe` and downloaded images remain locally.

The CLI has no supported host-binding setting for this backend. A narrowly scoped Windows Firewall fallback has been prepared in `scripts/Protect-LocalSupabase.ps1`, but **has not been applied**. This session lacks an Administrator token. Applying the rule requires explicit approval and an Administrator PowerShell window. The startup helper now refuses before creating containers when that rule is absent on Windows. Never bypass this guard by starting the raw CLI on this machine.

PostgreSQL readiness, Studio, Auth, Mailpit and schema-derived types have **not been verified**. `supabase:health` and `db:types` were attempted and failed because the stack is stopped. No `.env.local` or fabricated database types were created. Task 2.1 remains incomplete until this blocker is resolved and live checks pass.

### Prerequisites and startup

Use Node.js 24, npm and a running Docker Desktop with Linux containers. Allow several GB of disk space and time for the initial free Docker image downloads. No hosted Supabase account, login, project link or paid service is needed.

```powershell
npm ci
docker version
npx --no-install supabase --version
npx --no-install supabase config validate
```

The committed configuration is already initialised. Do not run `init --force` over it. This project uses the stable CLI backend, not the experimental stack offered by the CLI.

After approval, review and run the following **once in Administrator PowerShell** from this checkout:

```powershell
.\scripts\Protect-LocalSupabase.ps1 -Apply
```

The script creates one named inbound block rule for TCP ports **54321–54324**, for non-loopback IPv4 and IPv6 sources, on all firewall profiles. It leaves loopback source addresses available and changes no global firewall defaults. An existing rule with this name is inspected rather than overwritten. Without `-Apply`, the script only validates the rule. Keep Windows Firewall enabled; stop Supabase before disabling or removing the rule. If these ports are changed, review both the configuration and firewall policy first.

Then, in a normal development terminal:

```powershell
npm run supabase:start
npm run supabase:env
npm run supabase:health
npm run db:types
npm run dev
```

The startup helper creates/reuses the labelled `anygift-local` bridge, checks network protection and container health, and invokes the **project-scoped CLI through npx**. Windows uses the reviewed firewall fallback if Docker publishes wildcard ports; other platforms require actual loopback bindings. Helpers suppress raw CLI output containing privileged local credentials. No public health/debug endpoint is added to the application.

Configured local addresses, available only after successful startup:

| Service | Address |
| --- | --- |
| Next.js public frontend | http://localhost:3000 |
| Supabase API | http://127.0.0.1:54321 |
| PostgreSQL | `127.0.0.1:54322`, database `postgres` |
| Studio | http://127.0.0.1:54323 |
| Mailpit development inbox | http://127.0.0.1:54324 |

These are configured destinations, not a claim that services are currently accessible. There is no external SMTP server, SMS provider or WhatsApp authentication. Email verification is required, with six-digit codes, a ten-minute expiry and a 60-second resend interval, ready for later OTP work. No OTP flow or test user has been implemented. Mailpit captures future local test email instead of delivering it externally. Realtime, Storage, Edge Runtime, analytics and the pooler remain disabled until needed.

### Environment variables and client use

`.env.example` is trackable; `.env.local`, signing material and CLI state are ignored. `npm run supabase:env` reads local CLI status in memory and writes only:

- `NEXT_PUBLIC_SUPABASE_URL` ← local `API_URL`.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ← local `PUBLISHABLE_KEY` (`sb_publishable_...`). If a CLI only provides legacy `ANON_KEY`, map its anon JWT to this same variable. The validator checks its `anon` role and rejects privileged keys.

Do not use `SECRET_KEY`, `SERVICE_ROLE_KEY`, `sb_secret_...`, JWT signing material or database passwords in frontend variables. No such values are written to `.env.example` or printed by the helpers. Unrelated `.env.local` entries are preserved. Restart development or rebuild after changing public variables; Next.js inlines browser values at build time.

Import browser code from `@/lib/supabase/browser` and server code from `@/lib/supabase/server` separately. Both expose `createClient`; the server module has a `server-only` guard, awaits Next.js cookies and creates a fresh instance per request with uncached fetches. Nothing imports these utilities from the public landing page.

Server cookie reads work without a writable response. A future Route Handler must pass its actual `NextResponse` and return that same response so cookie changes and the SSR package's cache-protection headers travel together. A cookie write without a response fails explicitly. This is a deliberate infrastructure boundary: session-refresh Proxy, Server Action auth integration and verified identity flows are deferred. These helpers alone do not implement authentication or authorisation.

### Migration and database type workflow

`supabase/migrations/` is tracked and empty. No application tables, policies, seed users or custom SQL migrations were added. Auto-exposure of future public tables is disabled; future migrations must explicitly grant appropriate access and enable RLS alongside tests.

For a later **approved schema task**, create a migration with `npx --no-install supabase migration new <name>`, review its SQL/RLS/grants, and apply it locally with `npx --no-install supabase migration up`. CLI 3 targets the local stack by default; do not add `--remote`, run `link`, or use `db push` for this task. Do not reset data without approval.

```powershell
npx --no-install supabase migration list
npx --no-install supabase db lint --schema public --fail-on warning
npm run db:types
```

`db:types` invokes `npx --no-install supabase gen types --lang typescript --schema public`, targeting the current local project. It replaces `src/lib/supabase/database.types.ts` only after successful generation; failed commands leave existing types untouched. This CLI version uses local-by-default targeting rather than the older `--local` flag. Types are currently absent because generation could not run against the stopped stack. The client factories default their schema generic to `unknown`, keeping table access unavailable until verified types exist. After generation, import `Database` and call `createClient<Database>()` when adding approved data queries.

Stop this project's services while retaining local data:

```powershell
npm run supabase:stop
```

Do not use `--no-backup` or `--all`. The first deletes data and the second affects other projects.

### Troubleshooting and verification limits

- Docker pipe access denied: verify Docker Desktop is running in Linux-container mode and the terminal has daemon access. A coding sandbox may require a permitted execution context; this is separate from an Administrator token.
- Startup refuses for a missing firewall rule: services remain stopped. Review the script and obtain approval for the Administrator setup step; do not bypass the guard or disable firewall profiles.
- Port conflict or startup failure: inspect `docker ps` and check the four configured ports. The helper stops its own partial stack on startup failure and retains data. Raw CLI debug/status output can contain keys; do not paste it into logs or tickets.
- Health/type generation fails: start the secured stack first. The health helper checks container state, published ports, PostgreSQL readiness, absence of application tables, API/Auth endpoints, Auth settings, Studio and the captured-email inbox. It sends no OTP or email.
- Environment helper fails: it requires running local CLI status. It rejects a non-loopback URL and privileged keys rather than writing them. No hosted fallback is used.
- Native Node execution of the small TypeScript utility in infrastructure tests/helpers emits a harmless `MODULE_TYPELESS_PACKAGE_JSON` warning; the Next.js package format was preserved. The existing ESLint 9 deprecation notice remains unchanged.

After the blocker is resolved, rerun health and type generation, then lint, typecheck, build, infrastructure tests and all 39 frontend tests. Also confirm localhost access works and a second device on the LAN cannot reach ports 54321–54324. Firewall rule installation and its real network effect are currently unverified.

Task 2.1 additions: `.env.example`; `supabase/config.jsonc`, `.gitignore` and `migrations/.gitkeep`; `src/lib/supabase/{browser,server,cookies,env}.ts`; `scripts/supabase-local.mjs`; `scripts/Protect-LocalSupabase.ps1`; `tests/infrastructure/supabase.test.mjs`. Modified: root `.gitignore`, `package.json`, `package-lock.json`, README, CHANGELOG and the architecture implementation note. No frontend source or existing browser tests were changed.

### Task 2.1 verification record — 4 December 2026

| Check | Actual result |
| --- | --- |
| `npm run lint` | Passed, zero warnings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; public routes still prerendered |
| `npm test` | All original 39 Chromium tests passed in 41.3 seconds |
| `npm run test:infra` | 14 passed, zero skipped |
| `npx --no-install supabase config validate` | Valid/complete; no errors, warnings or remotes |
| First `npm run supabase:start` | Failed the post-start network guard; stack stopped with data retained |
| Final `npm run supabase:start` | Refused before startup because the reviewed firewall rule is absent |
| `npm run supabase:health` | Failed: no running local services; live health not verified |
| `npm run db:types` | Failed: local stack stopped; no types file created |
| Firewall script | PowerShell syntax parsed successfully; no rule applied, behaviour not verified |
| Final `docker ps` | No running containers or published ports |

The existing browser tests and frontend source are unchanged. No auth/signup, email delivery or business SQL tests were run because those features are outside Task 2.1. Migration application and SQL lint remain unverified with the services stopped. The browser runner still emits the inherited `NO_COLOR` / `FORCE_COLOR` warning.

Setup and inspection commands executed included `node --version`, `npm --version`, `git --version`, `git status --short`, `git log -1 --oneline`, `git ls-files`, `rg --files`, `Get-Content`, `docker version`, `docker info`, `docker ps`, `docker image ls`, and project network/container inspection. npm registry version/compatibility checks preceded:

```powershell
npm install --save-exact @supabase/supabase-js@2.120.0 @supabase/ssr@0.12.7 server-only@0.0.1
npm install --save-dev --save-exact supabase@3.5.0
npx --no-install supabase init
npx --no-install supabase config validate
npm run supabase:start
npx --no-install supabase stop --project-id anygift
npm run db:types
npm run supabase:health
npm run lint
npm run typecheck
npm run build
npm test
npm run test:infra
git diff --check
git check-ignore .env.local supabase/.temp/cli-latest supabase/signing_keys.json
```

CLI help for init/start/status/stop/config/telemetry/migration list/db lint/type generation was inspected. Read-only Windows firewall/profile/Administrator checks, PowerShell script syntax parsing, and a no-server Docker binding probe were also executed. Initial sandbox daemon access and CLI settings writes were denied; permitted execution contexts resolved those access errors. No production or remote database command was executed. Installation reported zero audited vulnerabilities.

## Structure and changed files

The Sprint 1 files below are retained. Planning documents remain in place; Task 2.1 appends an implementation note to the architecture document. The original frontend foundation inventory is:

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
| Supabase clients | `@supabase/supabase-js@2.120.0`, `@supabase/ssr@0.12.7`, `server-only@0.0.1` |
| Project-local Supabase CLI (development only) | `supabase@3.5.0` |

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

Sprint 1 results on 4 December 2026 (historical):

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

The public app remains a frontend preview. Task 2.1 adds local infrastructure preparation only. Business database migrations, authentication flows, event creation, matching, messaging, WhatsApp, external email/SMS, payments and deployment remain outside this task. Privacy and terms pages require legal content and review before launch. The name and provisional wordmark/icon still need clearance.

Chromium emulation and automated scans do not establish full WCAG conformance, real-device compatibility or performance targets. Safari/iPhone, Samsung Internet, Android Chrome, WhatsApp's browser, iPad, fold/unfold transitions, screen readers, actual browser zoom and slow-network/performance measurements remain unverified. The 200% check is text resizing, not a claim of manual browser zoom testing.

Manual review steps:

1. Run the app and inspect the landing page on desktop and actual target phones/tablets, including landscape and safe areas.
2. Use Tab, Shift+Tab and Enter through the header, calls to action, footer and Appearance menu. Check the skip link and visible focus.
3. Change Appearance between System, Light and Dark, reload and navigate between placeholders. With System selected, change the OS preference.
4. Open each navigation destination, confirm its placeholder label, return home and try an unknown URL.
5. Check 200% browser zoom, screen reader landmarks/headings/control labels, and slow-network/font loading on target browsers.

Stop at Task 2.1. Resolve the local network blocker and review its verification results before starting Task 2.2.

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
