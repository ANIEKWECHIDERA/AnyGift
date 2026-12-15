# Confidential messaging architecture

Task 6.1, 15 December 2026. This is the implemented backend contract. Task 6.2 chat UI, Realtime, notifications, editing/deletion, attachments and moderator console remain separate work.

## Relationships and reveal

One conversation belongs to one exact immutable assignment, not a client-selected pair. Incoming “My Secret Santa” and outgoing “My Recipient” are caller-relative perspectives on those records. Each participant has at most two current perspectives; fifty participants have at most fifty effective active conversations. Independent assignment cycles require no group channel.

Incoming access is permitted after the active draw when chat is enabled. A recipient may first-send incoming before the giver has personally revealed. The message remains bound to that exact relationship. Until reveal, the giver's outgoing perspective cannot expose its conversation ID, unread count, recipient name or payload, including through a known opaque conversation ID. Messaging never sets revealed_at.

Discovery creates nothing. No work was added to draw commitment or organiser pages. First deliberate send creates the conversation and message in one transaction; failure leaves no empty conversation. An uninitialised permitted perspective is honestly not_started.

## Private schema

| Relation | Columns |
|---|---|
| conversations | id, event_id, assignment_id, giver_member_id, recipient_member_id, status, last_position, created_at, closed_at |
| messages | id, conversation_id, sender_member_id, client_message_id, content, position, moderation_status, created_at |
| conversation_reads | conversation_id, member_id, last_position, updated_at |
| abuse_reports | id, event_id, conversation_id, message_id, reporter_member_id, reason, explanation, review_status, created_at |

All four tables are postgres-owned, RLS-enabled, without ordinary policies/raw grants or Realtime publication. A new assignment unique(event_id,id,giver_member_id,recipient_member_id) reference key supports an exact composite conversation FK. Unique assignment_id prevents duplicate conversations even after closure. Assignment rows, grants and history protection are unchanged.

Messages have unique(conversation_id,position), unique(conversation_id,sender_member_id,client_message_id) and unique(conversation_id,id). Guards enforce exact sender endpoints, immutable core content/identity/timestamps and no ordinary deletion. Read positions have an exact-endpoint composite primary key and monotonic bounds. Reports have same-event conversation/member and same-conversation message FKs, received-message-only validation and unique(message_id,reporter_member_id). All new retention FKs are RESTRICT.

Normal timestamps come from the database. Conversation states are active/restricted/closed; closed_at is database-managed and closed is terminal. Messages are visible/hidden. Reports start submitted; reviewed/dismissed are prepared storage states, not a moderation workflow. Existing physical-only transaction-scoped maintenance supports exact fictional fixture teardown/imports, without disabling FK/check/deferred constraints.

## Current authority and lifecycle

Every operation independently validates trusted Auth identity, active eligibility, live JWT session including not_after, accepted approved/not_required gift membership, participation epoch, actual active draw/roster/assignment and chat enabled. Supported lifecycle is draw_completed without archival/final identity reveal. A mutable status alone grants nothing.

Member/period/draw intent headers never grant authority. Resource operations derive event and perspective from the conversation and authenticated member, then revalidate the current assignment. Unrelated callers fail before costly event/conversation locks. Ownership and freshly reauthenticated administrative assignment disclosure confer no chat/report authority. A participating owner has ordinary own-only relationship permissions.

If either endpoint is ineligible, new communication and ordinary history retrieval are generically unavailable. Records and assignments remain retained; no specific moderation reason is disclosed. This conservative milestone policy distinguishes retention from current read/send permission. Restoring account eligibility can restore access only while the same relationship remains current and the caller has a live session; this is a fresh authority check, not revival of an administrative disclosure grant. Closed/restricted conversations and superseded scopes remain unavailable. Completed/archived read-only history requires separate approval.

Stored active is insufficient: a superseded relationship is effectively unavailable even if its retained row has not been explicitly closed. Future changed assignments cannot inherit old contents. Continuity for unchanged pairs also needs explicit review; no automatic cross-version migration or operational repair is implemented. A constrained physical successor fixture tests compatibility only.

## Locks, ordering and quotas

Operations use READ COMMITTED with fresh post-lock reads and a three-second lock timeout:

1. Resolve caller/event/assignment before costly child locks.
2. Lock relevant Auth users in global UUID order. Discovery covers caller and both counterparties; resource operations cover two endpoints. Reads/acknowledgements/reports take SHARE. Sending takes UPDATE on the caller and SHARE on the counterpart, using the strongest mode initially.
3. Lock the caller's JWT session SHARE, then relevant profiles SHARE in UUID order.
4. Lock the event SHARE and revalidate the captured account/assignment/context set. New accounts abort; no account lock is acquired after the event.
5. Lock conversations in ID order SHARE for discovery/history, UPDATE for send/read/report; then mutate children.
6. Recheck session lifetime immediately before returning. Expiry during a child-row wait rolls back writes.

Caller Auth UPDATE serializes account quota across perspectives and events. Conversation UPDATE serializes its hourly quota and position counter. Reads do not take event UPDATE. Provider/physical administration must coordinate lock order; arbitrary inverted administration may deadlock and fails closed. Existing authenticated statement limits remain. Retries retain the logical request identity.

Sending increments last_position once and inserts that position. Deferred checks require each allocation's committed message and each inserted position's predecessor. Ordinary checks use indexed positions rather than counting all retained history on each send. Immediate/deferred failures roll back allocation, first initialisation and message together.

Limits: twenty new messages per Auth account per rolling minute, 120 per conversation per rolling hour. Persisted DB timestamps, membership-to-account authority and indexed windows are used; quota counting stops at the rejection threshold. Hidden/reported messages still count. Identical authorised recovery is checked before charging, after all current authority/lifecycle checks. There is no separate unbounded quota ledger or new signing authority.

Indexes cover request identity, conversation/position ranges, sender/account time windows, conversation time windows and visible incoming unread positions. Exact counts still scale with unread/window size. These are basic controls, not comprehensive production spam/DoS protection.

## Text, idempotency and projections

Content is literal plain text, 1–2,000 Unicode codepoints with a meaningful non-whitespace character. International text, emoji/ZWJ, punctuation, tabs and CR/LF are preserved exactly. Other controls, malformed Unicode and malformed UTF-8 are rejected. No HTML/Markdown execution, URL fetching/preview or media processing occurs.

Wire limits are 32 KiB send, 16 KiB report and 256 bytes read acknowledgement. This permits worst-case valid JSON surrogate escapes at the decoded limits. Only messaging enables strict UTF-8 on the existing bounded JSON reader; earlier routes retain the existing default.

client_message_id is a stable UUID scoped by conversation and derived sender. Identical content recovers the same ID/position/timestamp with current safe moderation presentation. Different content conflicts. Recovery never bypasses logout, restriction, reveal or active assignment authority. Lost successful delivery is retried using the same UUID and exact content; a new UUID can mean a new message.

Message DTO fields are exactly:

    id, position, direction, sender_label, content, created_at, state

Positions are canonical decimal strings, preserving full positive bigint precision. Direction is mine/theirs. Labels are You, My Secret Santa or My Recipient. Hidden messages retain ID/position/time as content:null/state:unavailable tombstones. No sender/member/user foreign keys, assignment IDs, other request IDs, contacts, avatars, moderation reasons or counterpart read positions are returned. HTTP models project explicit fields again.

Metadata hides the giver; voluntary message text, collusion, small groups and prior administrative disclosure can permit inference. Plaintext is accessible to trusted infrastructure administrators; this is not end-to-end encryption. Previously viewed data cannot be erased remotely.

## Pagination, reads and unread state

History defaults to thirty, maximum fifty. Initial retrieval is recent; before gets older and after newer positions. They are mutually exclusive. Cursors are validated decimal positions bounded by the conversation maximum, not global identifiers. Separate indexed range queries fetch at most limit+1 records, then return chronological output. has_more/next_cursor follow the requested direction. Empty history is an empty page.

GET never creates conversations/messages/read markers. Explicit acknowledgement uses greatest(existing,requested) under the conversation lock for the current member only, bounded by the latest permitted position. Tombstones remain permitted positions. Lower repeated acknowledgements return the current higher value.

Unread means visible messages from the exact other endpoint after the caller's position. Own messages and hidden tombstones are excluded. Reports alone do not change visibility or unread counts. No counterpart read receipt, last_seen, presence or notification badge is implemented.

## Reports and moderation

Categories: harassment, spam_scam, inappropriate_content, threatening_content, other. Optional explanation is literal, nonblank when supplied and bounded at 1,000 codepoints; omit/null when absent. Only an authorised receiver reports accessible received messages. Identical repeated submission returns the same report_id/submitted receipt; conflicting reuse fails. No report contents, review state or reporter metadata are exposed to counterparties or organisers.

Submission is not proof of wrongdoing and never automatically hides content. Public launch needs trusted reviewer access, escalation/response policy, retention/evidence/anonymisation and deletion design. No ordinary edit/delete or moderator console exists.

## Versioned HTTP contracts

| Method/path | Exact request |
|---|---|
| GET /api/v1/events/:id/conversations | Own intent headers; draw omitted only before draw; no query/body |
| POST /api/v1/events/:id/conversations/:perspective/messages | incoming/outgoing; client_message_id, content |
| GET /api/v1/conversations/:id/messages | Optional before or after, optional limit 1–50 |
| POST /api/v1/conversations/:id/messages | client_message_id, content |
| POST /api/v1/conversations/:id/read | position decimal string |
| POST /api/v1/messages/:id/report | reason, optional explanation |

All require X-AnyGift-Member/Period; active-resource operations additionally require X-AnyGift-Draw. Mutations retain existing same-origin Host/protocol/fetch-metadata/JSON protections. Responses preserve refreshed cookies and private/no-store/no-referrer headers. Envelopes remain success/data or success:false/error:{code,message}. No privileged application client is used.

Discovery returns own event_id,member_id,participation_epoch,draw_context,available,conversations. Each perspective has perspective,label,state,conversation_id,recipient_display_name,unread_count. Incoming never names its giver. Unrevealed outgoing is reveal_required with null ID/name/unread; unavailable also withholds these. Permitted not_started has null ID and actual zero unread.

Send returns conversation_id,perspective,message. History returns conversation_id,perspective,messages,direction,has_more,next_cursor. Read returns conversation_id,last_read_position,unread_count. Report returns report_id,submitted:true.

Errors: 400 invalid input/page/text; 401 unauthenticated; 403 inactive/session/origin; indistinguishable 404 absent/inaccessible; 409 stale/unavailable/conflicting request; 429 quota; 503 unavailable/unconfirmed. No SQL/provider errors or content is logged/exposed. Retry-After:60 is a minimum retry delay, not a promise the hourly window has cleared.

Public RPCs, all jsonb: my_event_conversations, send_my_event_message, send_conversation_message, conversation_messages, acknowledge_conversation_read, report_conversation_message. Exact arguments are generated from the actual schema and recorded in TASK_6_1_REPORT.md. Internal helpers have no application/provider execution grants.

## Privileges and future work

| Role | Raw tables/helpers | Public messaging operations |
|---|---|---|
| PUBLIC/anon | Denied | Denied |
| authenticated | Denied | Narrow current identity/context checks |
| service_role/authenticator/supabase_auth_admin | Denied | Denied |
| postgres/trusted physical administrator | Owner | Outside ordinary-client confidentiality guarantees |

Private relations remain outside generated public relation types. Existing gifting/assignment privileges, signing keys, permanent history and account retention are preserved.

Task 6.2 can integrate safe lists/history/composition, memory-only request UUIDs and retry payloads, plain-text rendering, focus/errors, explicit read acknowledgement/reporting and context-loss clearing. Prefetch must not mark read. Existing Chats stays an honest placeholder.

Future Realtime requires independently authorised participant scopes and minimal change hints followed by these protected projections. Never publish/broadcast raw rows, hidden sender/assignment IDs, text or report metadata. No subscriptions, broadcast or polling UI exist now.

Future notifications/outbox must originate atomically with a committed message and recheck current account/relationship/reveal/channel consent before delivery. Hints must exclude hidden giver, counterpart identifiers, message text and private assignment IDs. Delivery, batching, quotas and job durability need separate review; no notification records/services are created here.

See TASK_6_1_REPORT.md for actual migrations, executed results, controlled historical/failure fixtures, performance and manual review.
