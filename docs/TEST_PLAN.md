# Acceptance and test plan

## Task 2.2 executed checks — 4 December 2026

| Check | Actual result |
| --- | --- |
| pgTAP `supabase/tests/database/identity.test.sql` | 151 passed; no skipped/failed assertions |
| Local Auth/REST integration | Four subtests plus parent: five Node tests passed, none skipped/failed |
| Disposable migration replay | Passed; primary local data preserved; disposable database removed |
| Frontend Playwright suite | All original 39 passed in 36.2 seconds |
| Existing infrastructure suite | 21 passed; count preserved |
| Lint / typecheck / production build | Passed |
| Local SQL lint (`public` and `private`) | Passed, no schema errors |
| Local migration history | `20261204154846` applied; no pending migration |
| Infrastructure health | Passed, including exact two-table/RLS scope and original loopback/network checks |
| Type generation | Regenerated from actual migrated schema, not hand-authored |

Commands:

```powershell
npm run test:db
# Individual stages:
npx --no-install supabase test db --network-id anygift-local
npm run test:auth
npm run test:db:replay
npx --no-install supabase db lint --schema public --schema private --fail-on warning
npx --no-install supabase migration list
npm run db:types
npm run lint
npm run typecheck
npm run build
npm test
npm run test:infra
npm run supabase:health
```

Coverage includes schema/enums/keys/defaults, name/phone/email validation, independent notification consent, Auth metadata injection, real-role RLS, every approved profile field, cross-user access, protected columns, INSERT/DELETE/upsert/TRUNCATE denial, private-function ACL/search paths, contact invalidation, timestamps, repeated initialisation/backfill and cascading deletion. pgTAP uses fictional contacts and rolls back the whole test transaction, including its duplicate-trigger/backfill fixtures.

Auth integration uses Admin createUser with confirmed fictional example.test email addresses, then test-only random passwords to obtain real local Auth JWTs for REST authorisation tests. This is test scaffolding, not a change to the planned passwordless product. No email, SMS or WhatsApp delivery is invoked. The Admin API deletes only IDs created by that run; both application rows are checked absent afterward. Privileged keys/passwords/JWTs remain in memory. The final local Auth account count was zero.

Replay creates a uniquely named disposable database inside the existing local PostgreSQL container, copies only managed Auth schema definitions (no user data), applies the exact migration, validates initialisation/RLS/grants, then removes only that generated database. No primary reset, security-policy disablement or hosted command is used.

One baseline infrastructure assertion was necessarily updated: the former zero-migration check now requires exactly the approved identity migration while retaining no seeds and explicit grants. The health command likewise now requires exactly `profiles`/`contact_preferences` with RLS. The 39 frontend tests and 21 infrastructure test counts are preserved; the networking guard is unchanged.

The first direct pgTAP attempt failed before assertions because CLI 3.5.0 assumed `supabase_network_anygift`. Supplying `--network-id anygift-local` fixed that runner configuration. Generated CLI whitespace also needed normalisation to pass `git diff --check`; no generated schema content was fabricated. Existing Node module-format and browser colour-environment notices remain non-failing.

Independent device/browser/network verification, production flows, OTP/linking, event authorisation and the remaining product test matrix below are not claimed complete.

## Product acceptance matrix (future cases remain pending)
Use Vitest unit/property tests, PostgreSQL integration tests and Playwright browser tests. Real-device tests supplement emulation. All pending until executed; record commands and results.

| Area | Required cases |
|---|---|
| Identity | email/SMS verification, expired/incorrect code, resend throttles, recovery, verified contact linking, forwarded individual invite rejected, general link cannot grant dashboard access |
| Membership | multi-event roles, duplicate join, open vs approval, individual bypass verified, reject/decline, deadline/expired/revoked links, concurrent last slot, organiser included only if gifting, no post-draw join/withdraw |
| Profiles | 0/1/4/5 items, Surprise Me, empty/invalid entries, optional fields, atomic edit after draw, notification batching |
| Draw | every n=3..50, repeated random samples, no self/duplicate/reciprocal/cross-event/excluded pairs, exact pool coverage, impossible constraints vs timeout, multi-cycle valid case, concurrent draws, stale snapshot, rollback and idempotency |
| Reveal | no secret preloaded, refresh/retry stable, skip/reduced motion, outgoing chat gated, organiser reveal requires fresh auth and audit |
| Repair | removal, below 3 rejected, impossible restrictions, purchased gift warning, stale proposal rejected, unchanged pair retains progress/chat, changed pair resets and closes old chat, notifications safe, no reopening |
| Permissions | test actual anon/authenticated roles, cross-event ID tampering, direct table access, raw realtime sender metadata, organiser without explicit reveal, revoked member, storage links, safe API errors |
| Notifications | durable outbox atomic with draw, provider down, retry/lease recovery, duplicate webhook, invalid signature, consent revoked, obsolete jobs, fallback, quotas/cost caps, no identities in templates |
| Exchange | receipt ownership, optional final reveal only when enabled, cancelled/archive restrictions, event completion |
| UI | iPhone Safari, Samsung Internet, Chrome Android, WhatsApp browser, fold/unfold, iPad/tablet portrait/landscape, 280px compact, keyboard, dark/system theme, contrast, 200% zoom, screen reader, slow network |
| Operations | clean migrations/reset, synthetic seed, production backup restore, no secrets in logs/repo, monitoring and pilot gating |

Gate each sprint on relevant tests; no claims of production readiness before independent review and pilot.
