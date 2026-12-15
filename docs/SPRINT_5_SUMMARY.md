# Sprint 5 implementation summary

Implemented 14 December 2026; final verification review 15 December 2026, Africa/Lagos. This is the current implemented contract for Tasks5.1-5.4. Earlier milestone reports are historical. Actual Task5.4 verification and limitations are recorded in [TASK_5_4_REPORT.md](TASK_5_4_REPORT.md).

## Confidential storage and matching

There are8 public application tables and9 private draw/matching/disclosure relations. Confidential successful draw runs, exact membership/epoch snapshots and complete assignments are private, immutable and retained through restrictive history FKs. Same-event references, one giver/recipient each, no self, reciprocal, duplicate or excluded edge, complete3-50 roster, active history and permanent first-draw metadata are enforced independently in PostgreSQL, including deferred transaction-boundary checks. Ordinary raw private access is denied even to service-role API callers. Trusted physical administrators are outside that confidentiality boundary.

The server uses cryptographic Fisher-Yates permutation rejection sampling, then bounded exact bipartite matching/reciprocal branching. Multiple cycles of length>=3 are valid. Successful rejection sampling is conditionally uniform; bounded fallback has no global uniformity guarantee. Unresolved limits do not prove impossibility. Fixed workers enforce128 random attempts,10,000 exact nodes/150ms cooperative budget and a1,500ms parent watchdog with bounded memory; two computations/process and six/account/minute remain local, not distributed launch protection. Informational feasibility returns no candidate and authorizes no draw. See MATCHING_ENGINE.md.

## Initial draw and permanent lifecycle

Only an active verified controlling organiser with a live session may initiate the first draw after deliberate confirmation. The entire accepted approved/not_required gift roster is included, including a participating owner; inactive, unverified, incomplete, unnamed or unconfirmed accounts remain blockers rather than being silently dropped. Capacity is3-50 and unresolved pending applications block. Registration may still be open. Every gift participant needs a meaningful event-specific name; duplicate/international names are allowed and organising-only owners need none.

Coherent preparation releases its read before server generation. A purpose/actor/event/request/version/context/roster/candidate/algorithm/expiry HMAC proves server authority. Final sorted Auth/session/profile locks and event UPDATE protect fresh revalidation; the disclosure key is separate. Run, roster, every assignment, permanent registration lock, version and durable successful-request ledger commit atomically. Exact request retries recover only aggregate completion; conflicting payloads/versions never overwrite state or permit ordinary redraw. The wheel never generates assignments. Current membership/settings/gifting/exclusion mutations remain pre-draw. Removal/repair/reset require separate future work; no ordinary fallback exists.

## Personal reveal and recipient preferences

Personal availability/reveal derive only the current authenticated giver. Explicit POST records the first reveal timestamp once; repeat returns the same committed recipient. The neutral2.4-second wheel, skip and reduced motion affect presentation only. Before reveal no recipient name/preferences enter HTML, RSC, prefetch or the recipient API. Home remains identity-free.

GET my-recipient independently requires active eligible identity, live session/not_after, exact member/epoch/draw intent, active draw membership, personally revealed assignment and the committed same-event recipient/profile relationship. Relevant identity/session/profile/event locks protect the read. Explicit preferences include mode,1-4 wishlist ideas or Surprise me, descriptions/safe links and optional colours/interests/brands/sizes/avoid/restrictions/note. No Auth contacts/global IDs/administrative notes/receipts/incoming giver or other profiles are projected. Unavailable recipients return a limited state without replacing mappings. Historical missing names stay honest. Product links are plain external HTTP(S), never fetched or previewed. Post-draw gifting edits await separately authorized Sprint6 notification work.

## Fresh administrative disclosure

Ordinary ownership is insufficient. The hidden-by-default action requires confidentiality confirmation, a newly issued real OTP to the existing verified Auth email, genuine verification for that challenge and a separate final Reveal. A distinct key/domain arms only an actual newly issued provider-token fingerprint after challenge creation, then attests successful server-observed verification. Current actor, originating session, new genuine OTP session/AMR, event, active draw and fixed purpose are bound. Client booleans, refreshed JWTs and ordinary login success cannot manufacture this authority.

Fresh verification runs in a request-local public-key client with persistence, automatic refresh and URL detection disabled. It writes no cookies. The server checks the verified user against the original actor and completes the scoped database authorization using that new session before copying it to the existing SSR cookie client. Failed or mismatched verification never replaces the original account session; an unused new session is revoked on a best-effort basis. Tokens remain in server memory and the existing SSR session cookies, never JSON or logs.

Challenges last600s; authorization lasts<=300s and is single-use. Relevant account/Auth email/eligibility/session/event changes revoke it durably; restoration never revives a cancelled grant. PostgreSQL inserts append-only audit, consumes authorization and projects the mapping in one transaction. Audit failure, including deferred COMMIT failure, returns no map and rolls back consumption. Competing consumption has one winner. Lost successful delivery remains audited/consumed and requires fresh verification; aggregate draw recovery contains no map.

The authorized projection is event, draw version, disclosure time and draw-local giver/recipient numbers plus event display names. The numbers distinguish duplicate names without exposing private row UUIDs. No preferences or contacts are included, and administrative access marks no personal reveal. The UI clears on Hide/context loss/refresh and stores no map in browser storage. Audit records authorization to release, not human observation, and contain no map, code, token or key. This explicit Task5.4 administrative exception does not broaden ordinary-client privileges or implement final event-wide identity reveal.

## Privileges and key management

| Role | Private storage/helpers | New public operations |
|---|---|---|
| PUBLIC / anon | Denied | Denied |
| authenticated | No raw access | Narrow operations with independent identity/scope checks; arm/authorize additionally need HMAC |
| service_role / authenticator / supabase_auth_admin | No new raw access | Denied |
| postgres / trusted physical administrator | Owner authority | Outside ordinary-client secrecy; explicit scoped maintenance for fictional cleanup |

All new private tables have RLS with no client policies. Definers are postgres-owned, empty-search-path and object-qualified with explicit least-privilege grants. Application-owned Auth revocation triggers can revoke grants without granting the provider private-table access. Auth-schema replay removes only their base-dump definitions and recreates them through ordered application migrations.

Initial draw and administrative disclosure use separate32-byte random keys/stores and domains. Configure only absent keys with draw:configure / disclosure:configure; values are generated in PostgreSQL, captured only in memory and atomically saved to ignored local environment, never printed. Rotate deliberately with --rotate, restart Next and preserve successful history. Unaccepted attestations fail after rotation; bounded already-authorized disclosure scopes follow their existing expiry/revocation rules. No privileged Supabase application client exists. Public database types omit private relations and never grant table access.

## Scope, verification and Sprint 6

The report records final executed counts, complete journeys, genuine expiry, maximum-size observations,32-migration replay, lint/type/build, worker/browser/secret boundaries, local IPv4/IPv6 isolation and corrections. Fictional screenshots are indexed under artifacts/task-5-4. Local results are not production scalability, fairness, WCAG or real-device certification. Small/restrictive groups may permit mathematical inference. Already disclosed information cannot be erased, and idle visible pages are not remotely erased instantaneously.

No anonymous messaging, notification outbox/delivery, WhatsApp/SMS/production SMTP, progress/receipt tracking, final event-wide reveal, post-draw editing/removal, repair/reset, photos/scraping/payments, hosted project or deployment is implemented. No primary reset, purchase, external send, commit or push occurred. Shared-history/challenge/audit retention and anonymisation, trusted production abuse controls/HTTPS, provider upgrades and worker-host validation remain launch work. Sprint6 requires separate authorization; do not begin it automatically.

Final local results: 1,665 pgTAP,290 JWT/REST,65 infrastructure,70 matching/4280 oracle comparisons and32-migration replay passed. All123 browser scenarios have passing coverage; the report records122 passes plus one timing failure in the full invocation and successful corrected-file reruns (5 administrative,7 draw/recipient). Genuine expiry/Mailpit, build/typecheck/lint, strict SQL lint, actual type stability and live loopback health passed. Forty-eight fictional screenshots are indexed for review. No mandatory local security gate remains unresolved; manual device/screen-reader/external-device checks and production limitations remain explicit.
