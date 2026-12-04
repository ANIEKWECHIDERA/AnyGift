# Task 2.4 completion report

Verified locally on 4 December 2026. Sprint 2 Tasks 2.1-2.4 are complete within the approved email/account scope. Stop here; Sprint 3 has not started.

## Implemented functionality and routes

| Route | Actual behaviour |
| --- | --- |
| `/dashboard` | Permanent My Events workspace; available-name greeting/null-name fallback, honest empty state, optional basic-name completion prompt, create/join preview links |
| `/account/profile` | Own actual profile, safe initials, read-only verified authentication email/status, name/timezone/English-locale editing |
| `/account/settings` | Account appearance, actual read-only notification preference/configuration/verification/consent status, authentication method/status and sign-out |
| `/create` | Existing protected event creation placeholder |
| `/join` | Existing public join placeholder |
| `/account/restricted` | Existing restricted/unavailable state with sign-out; no redirect loops |
| `/`, `/sign-in`, `/privacy`, `/terms` | Existing public/auth content preserved; appearance follows the active account when signed in |

The shared WorkspaceShell provides wordmark, safe text initials, active three-link account navigation, visible mobile navigation, desktop sidebar and functional local-session sign-out. It is an equivalent shared structure rather than a layout authorization boundary. No fake events, counts, notifications or activity records are shown. Basic profile completion means a nonblank account name, not gifting-profile readiness or draw eligibility. Names remain optional and access never requires onboarding.

## Profile update architecture

`PATCH /api/account/profile` accepts exactly all three fields: full_name, timezone, preferred_locale. Unknown fields are rejected (400), not silently mass-assigned. Names are nullable, trimmed, NFC-normalized, limited to 200 Unicode code points and reject C0/C1 controls before trimming. HTML allows up to 400 UTF-16 units so 200 supplementary Unicode characters remain possible. Blank input becomes null. English (`en`) is the only supported interface locale. An existing unsupported stored locale is explicitly identified; saving selects English, never silently on load.

The native timezone input/datalist contains server-supported IANA identifiers plus UTC and the stored value. Server Intl validates/canonicalizes IANA-style identifiers/aliases; PostgreSQL's existing trigger provides the final check. Stored timezone is the default. Device suggestion changes only the draft and clearly requires Save. No Nigerian timezone is imposed.

The handler obtains the real user via the existing writable public-key SSR client, reads the current own profile status, derives target ID from verified identity and updates that ID with an active-status predicate under existing RLS. It returns success only after a real updated row is confirmed. Safe 400 field errors, 401 identity errors, 403 status/missing-row denial and 503 service/database failures never expose raw SQL/provider details. Client loading/live messages distinguish saved changes from unsaved drafts. Success refreshes server-rendered name/initials; failures retain the draft without claiming it was saved.

Native form submission uses POST rather than GET before hydration/without JavaScript, keeping private values out of URL queries. Profile saving requires JavaScript; unsupported native POST is rejected without saving, verified with a genuine-session browser test. Sign-in forms receive the same POST fallback hardening. Authentication email is read-only and absent from mutation fields. Avatar paths are neither edited nor rendered/fetched as URLs; no bucket/upload was introduced. Contact/status/audit/verification/consent fields are forbidden.

## Security and authorization

Every account page independently calls requireActive. Profile and appearance mutation handlers independently verify Auth identity/current own status, use no privileged application client and never accept a caller's target ID. Existing active-profile-write RLS and column grants remain unchanged; a status race after the precheck still cannot update an inactive row. Missing/failed profiles fail closed. Safe owner reads and sign-out remain available to restricted accounts.

Existing exact Origin/actual HTTP Host/protocol checks, cross-site metadata checks and bounded JSON (2 KiB) are reused. Profile/appearance endpoints and rendered responses are private/no-store. Verified identity/profile reads are uncached; React cache deduplicates only within a single server render, never across requests/users. No private profile is placed in shared caches. Only current own ID/theme reach the root appearance controller; only own account data appears on profile/settings pages. Existing local sign-out scope and access-JWT-until-expiry limitation remain unchanged.

Return paths are exactly `/dashboard`, `/create`, `/account/profile`, `/account/settings`; external, encoded, protocol-relative or modified paths fall back to dashboard. Existing OTP assertions changed only for the new dashboard heading/greeting. Cookie refresh/cache-header behavior remains intact and is still exercised with genuine refresh-token rotation.

## Appearance behavior

Anonymous visitors keep browser preference, falling back to system. Active authenticated accounts use stored theme_preference after successful loading. The root loads it during server rendering, writes trusted enum attributes before paint, and the early bootstrap resolves system mode without overwriting it as manual light/dark. As a deliberate tradeoff, public HTML now renders dynamically/private instead of statically so authenticated public selectors can start with the correct account theme. Current static assets remain outside session refresh/cache restrictions. Public page design/content remains intact.

Settings and the public footer use one provider/controller. A manual change applies to the DOM optimistically, persists through `POST /api/account/appearance`, then updates browser storage and announces a confirmed save. Failure restores the last confirmed account preference and browser value and announces failure. Both selectors disable while a save is pending. Storage-unavailable success explicitly says account persistence succeeded while browser storage is unavailable. Media/device changes update display only, never the DB. Cross-tab storage events GET the current owner's preference and detect changed identity; no cross-tab automatic writes occur. `GET /api/account/appearance` returns only that active owner's ID/theme, privately.

Real tests verify DB/browser persistence, public selector policy, first-render theme attributes, device changes without updated_at changes, cross-tab synchronization, rollback, refresh and genuine reauthentication in a fresh browser context.

## Notification limits and database assessment

Settings reads the actual owner contact row under RLS. It displays preferred_channel and contact configuration/verification/consent status while keeping raw contact details out of the view. Missing/failed contact reads show an error, never a fake default. Authentication email does not fill notification email or imply contact verification/consent. No nonfunctional notification save controls, contact-management/verification workflow or external delivery exists. In-app preference is explicitly not a claim that a notification feed is implemented.

No migration, table, column, enum, function, grant or generated-type changes were necessary. Both original migrations, least-privilege privileges, initialization trigger and active-write policy are preserved. All 159 database assertions still pass. No primary reset or second initializer was used. Test-only missing-profile cases delete/restore only their own fictional fixture; cleanup cascades only owned Auth accounts. Notification UI tests seed a fictional configured/verified contact through the trusted fixture client in two explicit operations; that is not an application verification implementation and sends nothing externally.

## Actual automated results

| Command/check | Actual result for Task 2.4 |
| --- | --- |
| `npm run lint` | Passed, zero final errors/warnings |
| `npm run typecheck` | Passed, strict TypeScript and Next route types |
| `npm run build` | Passed; all rendered content dynamic, icon static, Proxy compiled |
| `npm test` | **55 passed**, no failures/skips; 39 unchanged foundation + seven OTP + nine account cases; final full run passed |
| `npm run test:account:e2e` | **Nine passed**; focused account run with genuine local Auth/DB |
| `npm run test:infra` | **29 passed**, no failures/skips; original 26 plus three account validation cases |
| `npm run test:db` | **159 pgTAP assertions passed**; original Auth/REST and disposable replay passed |
| Existing `test:auth` (invoked by test:db) | Four subtests plus parent: **five Node tests passed** |
| `npm run test:db:replay` | Passed again; disposable database removed, primary preserved |
| Local SQL lint, public/private | Passed; no schema errors |
| `npm run supabase:health` | Passed: PostgreSQL/API/Auth/Studio/Mailpit, existing RLS, ignored local env, runtime Auth settings and loopback proof |
| `git diff --check` | Passed; CRLF conversion notices are non-failing |
| Fixture cleanup | Zero Auth users/profiles/contacts/Mailpit messages and zero replay databases remained |

The nine account cases cover:

- Anonymous/invalid sessions, private headers, empty My Events/null-name fallback, preview navigation, actual read-only identity data.
- Genuine Unicode name/timezone/English profile saves, refresh persistence, basic completion prompt removal and fresh-context OTP reauthentication using the same identity.
- Crafted ID/status/audit/avatar/email/contact verification/consent fields, cross-origin requests, cross-account direct REST denial and absence of the other fixture's email from SSR responses.
- All three workspace page status gates, missing profile failure and both mutation endpoints denying suspended/deletion_pending accounts; direct REST inactive writes remain denied.
- Stored account SSR theme versus conflicting browser storage, successful writes/local storage, signed-in cross-tab reads, public/footer policy, system changes without DB writes and no untrusted avatar requests.
- Invalid profile input and controlled profile/appearance service failures with retained data, explicit error and theme rollback (no false success).
- Real notification defaults and a trusted fictional configured/verified contact with no consent, displayed read-only from actual DB values.
- No overflow at 280/320/390/768/1024/1440 in both themes; mobile/desktop navigation/focus; **12 axe scans** across three pages/two themes/two viewports; no browser/hydration errors in those checks; **12 redacted screenshots**.

All browser files use one worker to keep real provider rate-limit usage serial. Success/persistence/security tests use genuine local Auth/DB. Only failure-state UX uses controlled HTTP 503 responses; an intentional live DB/provider outage was not induced. Auth tests retain disabled traces/videos/automatic screenshots; live codes/tokens stay in memory and code fields are cleared before failure snapshots. Screenshot names are fictional and authentication email is masked.

Initial development checks caught a React set-state-in-effect lint issue, an unused test fixture parameter and a trailing-control validation mismatch. These were fixed and successful reruns are recorded above. The deliberately invalid-session test emits a non-secret SDK invalid-refresh diagnostic; it is expected and the request is denied. Node module-format/NO_COLOR and CLI .gitkeep notices remain non-failing.

**Not rerun:** the unchanged ten-minute OTP-expiry and separate Mailpit-render tests from Task 2.3. Their prior results are recorded in TASK_2_3_REPORT.md, not claimed as new Task 2.4 runs. The existing OTP browser/session suite and real email delivery needed for account fixtures did run successfully. No expiry/resend/rate-limit settings were weakened.

## Dependencies and files

No dependencies added, removed or upgraded. package-lock.json is unchanged. Added only npm script `test:account:e2e`; test worker count is now one. Next 16.5.0, React 19.3.1, Supabase JS 2.120.0, SSR 0.12.7 and CLI 3.5.0 remain installed. Generated database types, both migration files, Supabase configuration, network/startup guards and the foundation test source are unchanged.

### Created

- `docs/TASK_2_4_REPORT.md`
- `src/app/account/profile/page.tsx`
- `src/app/account/settings/page.tsx`
- `src/app/api/account/appearance/route.ts`
- `src/app/api/account/profile/route.ts`
- `src/components/layout/skip-link.tsx`
- `src/features/account/mutation.ts`
- `src/features/account/profile-form.tsx`
- `src/features/account/validation.ts`
- `src/features/account/workspace-shell.tsx`
- `src/features/appearance/appearance-provider.tsx`
- `src/features/appearance/store.ts`
- `tests/e2e/account.spec.js`
- `tests/infrastructure/account.test.mjs`

### Modified

- `CHANGELOG.md`
- `README.md`
- `docs/API_SPEC.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/ROADMAP.md`
- `docs/SECURITY.md`
- `docs/TEST_PLAN.md`
- `package.json`
- `playwright.config.ts`
- `src/app/dashboard/page.tsx`
- `src/app/globals.css`
- `src/app/layout.tsx`
- `src/components/layout/site-footer.tsx`
- `src/components/layout/site-header.tsx`
- `src/features/appearance/appearance-select.tsx`
- `src/features/appearance/theme.ts`
- `src/features/auth/account.ts`
- `src/features/auth/sign-in-form.tsx`
- `src/features/auth/validation.ts`
- `src/proxy.ts`
- `tests/e2e/auth.spec.js`

## Commands executed

Inspected Git status/history/diffs, package/lockfile, installed Node/npm/Git and Docker publications, schema constraints, installed Next.js guides, account/auth/theme code and prior report. Queried current official Next.js guidance through Context7. Ran:

```powershell
node -v
npm -v
git --version
docker ps --format '{{.Names}} {{.Ports}}'
npm run lint
npm run typecheck
npm run build
npm run test:account:e2e
npm test
npm run test:infra
npm run test:db
npm run test:db:replay
npx --no-install supabase db lint --schema public,private --fail-on error
npm run supabase:health
git diff --check
git check-ignore .env.local
git ls-files .env.local
```

Also used read-only counts for fixture/replay/Mailpit cleanup. No install, Supabase restart, primary reset, hosted link, external send, firewall change, commit, push or deployment was performed. Actual existing local public values remain in ignored/untracked .env.local; no credential values are printed here. No credential variables were added.

## Local services and manual testing

Supabase was already running and remains healthy. API/Auth/REST 54321, PostgreSQL 54322, Studio 54323 and Mailpit 54324 publish only on 127.0.0.1/::1. Existing host audit confirms IPv4/IPv6 localhost connectivity and no connections through eight preferred non-loopback addresses per port, with no non-loopback TCP/UDP listeners. Physical second-device verification remains manual. The CLI's known built-in Mailpit hourly-limit override remains unchanged (configured 30, effective 360000); verified resend 60 seconds and request/verification IP limits 30 per five minutes remain active. Existing access-JWT-after-sign-out caveats still apply.

For a fresh checkout with Docker Desktop's native Localhost-only mode:

```powershell
npm ci
npm run supabase:start
npx --no-install supabase migration up
npm run supabase:env
npm run supabase:health
npm run dev
```

1. Open http://localhost:3000/sign-in. Use a fictional email and retrieve its genuine code from http://127.0.0.1:54324. Avoid screenshots while a live code is entered.
2. Open My Events; verify empty state and optional profile prompt. Create/join go to existing labelled previews.
3. Open My Profile; edit name/timezone, choose only English and save. Reload and verify actual persistence. Authentication email is read-only. Device suggestion requires a subsequent save.
4. Open Settings; change appearance and verify Settings/footer match. Select Follow device settings, change OS appearance and confirm display follows. Reload or sign in from another browser to recover the account preference.
5. Review actual read-only notification status. Sign-in email is not a notification address. No contact/consent/notification save or deletion/upload actions exist.
6. Sign out and verify dashboard/profile/settings require sign-in. Run `npm run build` then `npm test` for all tests, or `npm run test:account:e2e` for account-only tests. Run one browser command at a time; test servers own loopback 3100 and stop afterward.
7. Stop infrastructure, when desired, with `npm run supabase:stop` (retains data).

## Screenshots

Generated ignored artifacts are recreated by the account browser tests. All fixtures are fictional and cleaned up; authentication email is masked. Settings may show a trusted fictional verified-contact fixture with no consent; no real contact verification/delivery workflow is implied.

| View | Mobile light (390) | Mobile dark (390) | Desktop light (1440) | Desktop dark (1440) |
| --- | --- | --- | --- | --- |
| My Events | [light 390](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/dashboard-light-390.png) | [dark 390](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/dashboard-dark-390.png) | [light 1440](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/dashboard-light-1440.png) | [dark 1440](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/dashboard-dark-1440.png) |
| My Profile | [light 390](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/profile-light-390.png) | [dark 390](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/profile-dark-390.png) | [light 1440](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/profile-light-1440.png) | [dark 1440](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/profile-dark-1440.png) |
| Account Settings | [light 390](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/settings-light-390.png) | [dark 390](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/settings-dark-390.png) | [light 1440](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/settings-light-1440.png) | [dark 1440](../test-results/account-responsive-workspa-30e3e-th-themes-and-accessibility-chromium/settings-dark-1440.png) |

## Limitations and completion status

No event/participant/invitation/gifting/wishlist/matching/chat tables or functionality, notification editing/delivery/contact verification, avatar upload, deletion, SMS/social auth, monetization, hosted infrastructure or production deployment. Account profiles are basic and distinct from future gifting profiles. Expanded contact/recovery/SMS work remains deferred under the approved scope.

Safari, Samsung Internet, physical foldables/tablets, screen readers, actual browser zoom, independent remote-device isolation, production HTTPS/proxy/SMTP, full WCAG conformance and performance targets were not established by Chromium emulation. Native datalist/Intl behavior depends on browser/runtime timezone data. Public HTML is now request-rendered for personal appearance; production performance needs measurement. Controlled error responses verify failure UX; live DB outage/transport fault injection was not performed. Existing legal placeholders, local-only email/rate-limit caveats and public-launch security prerequisites remain.

All previous foundation/OTP/database security regression suites applicable to this change passed. No unresolved local Task 2.4 blocker remains. Sprint 2 Tasks 2.1-2.4 are complete locally within their approved scope. Sprint 3 requires a new instruction.

## Technical references

Read the installed Next.js 16.5 guides and consulted official [layouts/pages guidance](https://nextjs.org/docs/app/getting-started/layouts-and-pages) and [authentication guidance](https://nextjs.org/docs/app/guides/authentication). Existing Supabase SSR/cookie/RLS implementation and configuration were inspected in the installed SDK and preserved. The implementation uses current verified project versions rather than upgrading dependencies.
