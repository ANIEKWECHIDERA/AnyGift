# Acceptance and test plan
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
