# Task 2.3 completion report

Verified locally on 4 December 2026. Stop at Task 2.3; Task 2.4 has not started.

## Implementation

Real local passwordless email sign-in/registration now uses Supabase `signInWithOtp` and `verifyOtp(type: 'email')`. New and returning accounts use the existing initializer, with no second profile-creation path. The two-stage form provides validation, loading/errors, accessible single text code input, clipboard paste/leading zeroes, resend cooldown and change-email controls. Botanical tokens, local Inter, system/manual appearance, public routes and responsive shell remain operational.

`/dashboard` is a minimal authenticated workspace with only the current user's safe account information and sign-out. `/create` is protected but still a placeholder. No events, onboarding, contact/profile editing, theme database synchronization or later milestone features were built.

## Actual authentication configuration

| Setting | Configured / verified runtime |
| --- | --- |
| CLI / JS / SSR | 3.5.0 / 2.120.0 / 0.12.7; unchanged |
| Signup / email confirmation | Enabled / required |
| Email OTP | Six digits; 600-second validity |
| Per-recipient resend | 60 seconds; provider enforced, with UI countdown |
| OTP request limit | 30 per five minutes per IP |
| Verification limit | 30 per five minutes per IP |
| Hourly email limit | Configured 30; **CLI built-in Mailpit overrides runtime to 360,000** |
| Access JWT / refresh | 3,600 seconds; refresh rotation enabled, 10-second reuse interval |
| Email transport | Existing internal `supabase_inbucket_anygift:1025` Mailpit; no external SMTP |
| Email templates | Both confirmation and magic_link use `supabase/templates/email-otp.html`, `.Token`, subject ?Your AnyGift verification code? |
| Phone/SMS/WhatsApp/social auth | Not configured; phone disabled, SMS limit zero |

The hourly discrepancy was found by inspecting named non-secret container settings. The installed CLI rejects custom SMTP without user/pass. That exploratory configuration was reverted rather than inventing credentials or enabling external delivery. Effective OTP/IP verification limits and the resend cooldown remain enforced. Runtime health checks now verify the actual values and explicitly report the Mailpit override. Production delivery/hourly limits require separate review; no claim that local email_sent 30 is enforced is made.

## Routes

| Route | Behaviour |
| --- | --- |
| GET `/sign-in` | Unified OTP flow; verified active users redirect to allowed destination |
| POST `/auth/request-code` | Validated email request, generic acknowledgement; 400/429/503 safe errors |
| POST `/auth/verify-code` | Genuine code verification, session cookies, allowed destination; 400/429/503 errors |
| POST `/auth/sign-out` | Same-origin form, local/current-session sign-out, relative 303 home |
| GET `/dashboard` | Independent verified identity and active profile required |
| GET `/create` | Same checks; existing event creation placeholder |
| GET `/account/restricted` | Restricted/unavailable state, retry and sign-out; avoids redirect loops |
| `/`, `/join`, `/privacy`, `/terms` | Public; join/legal content remains labelled placeholders |

Only exact `/dashboard` and `/create` return paths are accepted. External, protocol-relative, encoded, malformed, query/hash and trailing-slash variations fall back to dashboard. No email/code is put in URLs.

## Sessions, account status and security

Next.js 16 `src/proxy.ts` refreshes through the real Auth service on auth/protected paths and propagates cookies into the downstream request and returned response, including SSR cache headers. Proxy itself creates no redirect. Protected pages independently call `getUser()` and read the current owner profile using uncached fetches. No server authorization relies on `getSession()` alone. Server Components are read-only; route handlers return their actual writable NextResponse. Secure cookies follow HTTPS; local HTTP works; SameSite is Lax. SDK-compatible cookies remain browser-readable, so this is not a claim of HttpOnly/XSS immunity.

All authentication/protected responses are private/no-store, including redirects. Successful verification uses full navigation to avoid stale anonymous Router state. Mutations require same-origin Origin/actual HTTP Host/protocol, reject cross-site fetch metadata and ignore Forwarded-Host. JSON reads are bounded to 2 KiB including chunked bodies. Input is revalidated server-side. Errors omit raw provider/database details and unnecessary account-existence information. Application flows use only public credentials; no application admin client exists. Codes/session details never enter logs, URLs or JSON responses; session cookies are the intended token transport.

Only active profiles can access protected pages. Suspended/deletion_pending accounts are restricted; missing/failed profile lookups fail closed. Owner reads and sign-out remain available. Auth email verification does not infer notification contact verification or consent. Local sign-out clears browser cookies and revokes the current refresh session, preserving account data/other sessions. Existing access JWTs may remain valid until expiry; no immediate global JWT revocation is claimed. Fresh profile status/RLS apply separately.

Server-proxied provider IP buckets are shared. Public-launch CAPTCHA/distributed per-client abuse controls, HTTPS/trusted reverse proxies, reviewed SMTP, final legal text and security review remain prerequisites.

## Migration and types

Added only `20261204190000_active_profile_writes.sql`: existing profile UPDATE policy now requires owner identity **and active status** in both USING and WITH CHECK. The first migration is unchanged. No table/column/enum/function or extra grant was added; existing least-privilege column grants and contact protections remain. AGENTS.md now permanently requires explicit grants and RLS for future migrations.

Applied pending migration with the project CLI; no reset. Both migration versions appear applied locally. Regenerated types from the actual public schema; generated contents are unchanged because this is a policy-only migration. Disposable replay applies both migrations and removes its own database.

## Actual verification results

| Check | Result |
| --- | --- |
| `npm run lint` | Passed, zero warnings |
| `npm run typecheck` | Passed, strict TypeScript/Next route types |
| `npm run build` | Passed; public content remains static, auth/protected routes dynamic, Proxy compiled |
| `npm test` | **46 passed**, no failures/skips: all 39 foundation cases plus seven serial real-auth cases |
| `npm run test:auth:e2e` | **Seven passed**, including a final actual clipboard-paste check |
| `npm run test:infra` | **26 passed**, no failures/skips (original 21 plus five auth/runtime checks) |
| `npm run test:db` | **159 pgTAP assertions passed** (original 151 plus eight); existing Auth/REST and disposable replay passed |
| Existing `npm run test:auth` | Four subtests plus parent: **five Node tests passed** |
| `npm run test:auth:expiry` | **One passed**; genuine email code rejected after waiting 605 seconds, without changing expiry |
| `npm run test:auth:mail` | **One passed**; actual Mailpit HTML rendered and verified; screenshot saved only after removing the live code |
| `npm run supabase:health` | Passed: PostgreSQL/API/Auth/Studio/Mailpit, RLS, ignored local env, actual OTP settings and loopback isolation |
| Config validation / local SQL lint | Valid config; public/private schemas have no lint errors |
| Migration history / actual types | Both migrations applied; regenerated from running schema, no structural diff |
| Whitespace / env exclusion | `git diff --check` passed; .env.local ignored/untracked; .env.example tracked |
| Cleanup | Zero local Auth users/profiles/contacts/Mailpit messages remained; zero replay databases |

Browser verification includes new/returning account reuse and preserved profile/contact values, genuine branded code delivery, invalid/consumed codes, provider cooldown rejection, persistence/navigation/refresh, refresh-token rotation through Proxy and cookies/no-store on redirect, strict redirect paths, restricted/missing profiles, direct REST write denial, restricted and active sign-out, and normal browser back/refresh protection. Failed profile reads are additionally covered by the shared fail-closed classification test. Only failure-state UI uses mocked network/429 responses; all successful authentication is genuine.

Layouts and axe scans passed in both themes with widths 280/320/390/768/1024/1440, no horizontal overflow. Keyboard submission/focus, system appearance, reduced motion and the original public navigation/accessibility coverage remain. The 39-case count is preserved; only expectations affected by functional sign-in/protected create were corrected. Seven safe auth screenshots were visually inspected (six UI views and one redacted email).

During development, initial checks exposed sandbox child-process EPERM, Playwright's CJS transform of CLI import.meta, a localhost-normalized origin comparison and a test selector colliding with Next's route announcer. Those were resolved and successful reruns are recorded above. The exploratory custom SMTP config failed validation and was reverted. Final checks have no failures/skips. Existing Node module-type, NO_COLOR/FORCE_COLOR and migration .gitkeep notices are non-failing.

## Local infrastructure and environment

| Service | Local address | Publication |
| --- | --- | --- |
| API / Auth / REST | `http://127.0.0.1:54321` | IPv4 and IPv6 loopback only |
| PostgreSQL | `127.0.0.1:54322` | IPv4 and IPv6 loopback only |
| Studio | `http://127.0.0.1:54323` | IPv4 and IPv6 loopback only |
| Mailpit | `http://127.0.0.1:54324` | IPv4 and IPv6 loopback only |

All seven containers are healthy. Auth 9999, REST 3000, metadata 8080 and SMTP 1025 remain internal. The unchanged network guard confirmed positive IPv4/IPv6 localhost connectivity, no non-loopback TCP/UDP listeners and no connections through eight non-loopback addresses per port. No firewall/remote/paid service changes. A physical second-device test remains manual. Next.js test servers on loopback port 3100 stop after tests; run dev on port 3000 yourself.

Only environment variable names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. `.env.local` was updated from actual local CLI values, stays ignored and is untracked. `.env.example` contains placeholders and remains tracked. No privileged values or credentials are included here.

## Dependencies and commands

No dependencies added, removed or upgraded; package-lock.json is unchanged. Next 16.5.0, React 19.3.1, JS 2.120.0, SSR 0.12.7 and CLI 3.5.0 remain installed. Added npm scripts only: `test:auth:e2e`, `test:auth:expiry`, `test:auth:mail`.

Executed project commands (some repeated while resolving failures):

```powershell
npm run supabase:stop
npm run supabase:start
npx --no-install supabase config validate --agent no
npx --no-install supabase migration up --local --agent no
npx --no-install supabase migration list --agent no
npm run supabase:env
npm run db:types
npm run lint
npm run typecheck
npm run build
npm test
npm run test:auth:e2e
npm run test:auth:expiry
npm run test:auth:mail
npm run test:infra
npm run test:db
npm run supabase:health
npx --no-install supabase db lint --schema public,private --fail-on error
git diff --check
git check-ignore .env.local
git ls-files --error-unmatch .env.example
```

Also inspected Git status/diffs, installed versions/docs, Docker published ports and named non-secret Auth environment fields; used read-only SQL counts for cleanup. `test:db` invokes Auth/REST and disposable replay. Services were restarted with data volumes retained; the primary database was never reset. The CLI notes --local is redundant in v3.5; ordinary setup can omit it.

## Manual local steps

1. With Docker Desktop running in its native Localhost-only mode, run `npm ci`, `npm run supabase:start`, `npx --no-install supabase migration up`, `npm run supabase:env`, `npm run db:types`, `npm run supabase:health`.
2. Run `npm run dev`; open `http://localhost:3000/sign-in`. Use a fictional email such as `giver@example.test`.
3. Open Mailpit at port 54324, copy the newest six-digit code, and submit it in the sign-in tab. Keep that tab open; challenge UI state is intentionally held in memory.
4. Check dashboard, create placeholder, refresh/navigation and both themes. Sign out; revisit dashboard/create and confirm sign-in is required. Wait at least 60 seconds to resend; codes expire after ten minutes.
5. For a production-build browser check run `npm run build` then `npm test`. Run only one browser command at a time; it owns port 3100. The expiry test deliberately takes about ten minutes. Stop infrastructure with `npm run supabase:stop` (retains data).

## Screenshots

Generated files are ignored local artifacts; rerunning Playwright can replace them. The verification input is empty and dashboard email is a fictional, already-cleaned fixture. No live code/session details are included.

| View | Light | Dark |
| --- | --- | --- |
| Sign-in | [Light](../test-results/auth-genuine-new-user-OTP--969c9-ssible-UI-and-safe-defaults-chromium/sign-in-light.png) | [Dark](../test-results/auth-genuine-new-user-OTP--969c9-ssible-UI-and-safe-defaults-chromium/sign-in-dark.png) |
| Verification | [Light](../test-results/auth-genuine-new-user-OTP--969c9-ssible-UI-and-safe-defaults-chromium/verification-light.png) | [Dark](../test-results/auth-genuine-new-user-OTP--969c9-ssible-UI-and-safe-defaults-chromium/verification-dark.png) |
| Workspace | [Light](../test-results/auth-genuine-new-user-OTP--969c9-ssible-UI-and-safe-defaults-chromium/workspace-light.png) | [Dark](../test-results/auth-genuine-new-user-OTP--969c9-ssible-UI-and-safe-defaults-chromium/workspace-dark.png) |

[Rendered genuine email, code removed before screenshot](../test-results/email-template-redacted.png).

## Remaining limitations

Local Mailpit hourly override, shared provider IP bucket, ordinary access-token validity after sign-out, browser-readable SDK cookies, placeholder legal text and future production abuse/SMTP/HTTPS configuration are documented above. No production authentication readiness is claimed. Chromium tests do not establish Safari/mobile-device/screen-reader compatibility or full WCAG conformance. Physical remote-device isolation remains manual. Failed-provider UI responses are exercised with controlled failures; a deliberate live Auth outage was not induced. No expiry/refresh settings were weakened for tests.

No hosted link, external notification, business table, primary reset, production deployment, commit or push occurred. No blocker requiring user intervention remains for local Task 2.3.

## Files created or modified

### Created

- `docs/TASK_2_3_REPORT.md`
- `scripts/supabase-auth.mjs`
- `src/app/account/restricted/page.tsx`
- `src/app/auth/request-code/route.ts`
- `src/app/auth/sign-out/route.ts`
- `src/app/auth/verify-code/route.ts`
- `src/app/dashboard/page.tsx`
- `src/features/auth/account.ts`
- `src/features/auth/http.ts`
- `src/features/auth/sign-in-form.tsx`
- `src/features/auth/sign-out.tsx`
- `src/features/auth/validation.ts`
- `src/proxy.ts`
- `supabase/migrations/20261204190000_active_profile_writes.sql`
- `supabase/templates/email-otp.html`
- `supabase/tests/database/active_profile_writes.test.sql`
- `tests/e2e/auth.spec.js`
- `tests/infrastructure/auth.test.mjs`
- `tests/integration/otp-expiry.test.mjs`
- `tests/integration/otp-mailpit.test.mjs`
- `tests/support/local-auth.mjs`

### Modified

- `AGENTS.md`
- `CHANGELOG.md`
- `README.md`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE.md`
- `docs/SECURITY.md`
- `docs/TEST_PLAN.md`
- `package.json`
- `scripts/supabase-local.mjs`
- `scripts/test-identity-replay.mjs`
- `src/app/create/page.tsx`
- `src/app/globals.css`
- `src/app/sign-in/page.tsx`
- `src/lib/supabase/browser.ts`
- `src/lib/supabase/cookies.ts`
- `src/lib/supabase/server.ts`
- `supabase/config.jsonc`
- `tests/e2e/foundation.spec.ts`
- `tests/infrastructure/supabase.test.mjs`

Regenerated `src/lib/supabase/database.types.ts` has identical contents. Updated ignored `.env.local` and ignored screenshots are not Git changes. The original identity migration, package lockfile, planning requirements and network guard are preserved.

## Documentation consulted

Installed Next.js 16.5 guides under node_modules/next/dist/docs, installed SDK source, [Supabase email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless), [email template variables](https://supabase.com/docs/guides/auth/auth-email-templates), [SSR client guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [CLI configuration schema](https://supabase.com/schemas/config/v1.json) and [Mailpit API](https://mailpit.axllent.org/docs/api-v1/) informed the implementation. Runtime settings were measured locally rather than inferred from documentation.
