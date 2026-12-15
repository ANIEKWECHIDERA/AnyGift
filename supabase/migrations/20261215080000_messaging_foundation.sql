-- Task 6.1: private assignment-bound storage. No draw mutation or Realtime.
create function private.message_text_valid(value text, maximum integer) returns boolean
language sql immutable set search_path='' as $$
 select value is not null and char_length(value) between 1 and maximum
  and char_length(private.gift_trim(value))>0
  and regexp_replace(value,E'[\t\n\r]','','g') !~ '[[:cntrl:]]'
$$;

-- The redundant endpoints below are constrained to the immutable assignment.
alter table private.assignments add constraint assignments_conversation_reference
 unique(event_id,id,giver_member_id,recipient_member_id);
create table private.conversations (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 event_id uuid not null references public.events(id) on delete restrict,
 assignment_id uuid not null unique,
 giver_member_id uuid not null,
 recipient_member_id uuid not null,
 status text not null default 'active' check(status in('active','closed','restricted')),
 last_position bigint not null default 0 check(last_position>=0),
 created_at timestamptz not null default clock_timestamp() check(isfinite(created_at)),
 closed_at timestamptz,
 unique(event_id,id),
 constraint conversations_exact_assignment foreign key(event_id,assignment_id,giver_member_id,recipient_member_id)
  references private.assignments(event_id,id,giver_member_id,recipient_member_id) on delete restrict,
 constraint conversations_closure check((status='closed')=(closed_at is not null)
  and (closed_at is null or (isfinite(closed_at) and closed_at>=created_at)))
);
create index conversations_event_idx on private.conversations(event_id,id);

create table private.messages (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 conversation_id uuid not null references private.conversations(id) on delete restrict,
 sender_member_id uuid not null references public.event_members(id) on delete restrict,
 client_message_id uuid not null,
 content text not null check(private.message_text_valid(content,2000)),
 position bigint not null check(position>0),
 moderation_status text not null default 'visible' check(moderation_status in('visible','hidden')),
 created_at timestamptz not null default clock_timestamp() check(isfinite(created_at)),
 unique(conversation_id,id),
 unique(conversation_id,position),
 unique(conversation_id,sender_member_id,client_message_id)
);
create index messages_account_window_idx on private.messages(sender_member_id,created_at desc);
create index messages_conversation_window_idx on private.messages(conversation_id,created_at desc);
create index messages_unread_idx on private.messages(conversation_id,sender_member_id,position)
 where moderation_status='visible';

create table private.conversation_reads (
 conversation_id uuid not null references private.conversations(id) on delete restrict,
 member_id uuid not null references public.event_members(id) on delete restrict,
 last_position bigint not null default 0 check(last_position>=0),
 updated_at timestamptz not null default clock_timestamp() check(isfinite(updated_at)),
 primary key(conversation_id,member_id)
);
create index conversation_reads_member_idx on private.conversation_reads(member_id);

create table private.abuse_reports (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 event_id uuid not null,
 conversation_id uuid not null,
 message_id uuid not null,
 reporter_member_id uuid not null,
 reason text not null check(reason in('harassment','spam_scam','inappropriate_content','threatening_content','other')),
 explanation text check(explanation is null or private.message_text_valid(explanation,1000)),
 review_status text not null default 'submitted' check(review_status in('submitted','reviewed','dismissed')),
 created_at timestamptz not null default clock_timestamp() check(isfinite(created_at)),
 unique(message_id,reporter_member_id),
 constraint abuse_reports_conversation_event foreign key(event_id,conversation_id)
  references private.conversations(event_id,id) on delete restrict,
 constraint abuse_reports_message_conversation foreign key(conversation_id,message_id)
  references private.messages(conversation_id,id) on delete restrict,
 constraint abuse_reports_reporter_event foreign key(event_id,reporter_member_id)
  references public.event_members(event_id,id) on delete restrict
);
create index abuse_reports_conversation_idx on private.abuse_reports(conversation_id);
create index abuse_reports_reporter_idx on private.abuse_reports(reporter_member_id);

create function private.protect_messaging_record() returns trigger
language plpgsql security definer set search_path='' as $$
declare c private.conversations; msg private.messages;
begin
 -- Existing, physical-only, transaction-scoped fixture maintenance; no client
 -- may enable it. FK/check/deferred-integrity constraints remain active.
 if private.assignment_maintenance() then
  if tg_op='DELETE' then return old;end if;return new;
 end if;
 if tg_op='DELETE' then raise exception using errcode='23514',message='Messaging history is retained';end if;
 if tg_table_name='conversations' then
  if tg_op='INSERT' then
   if new.status<>'active' or new.last_position<>0 or new.closed_at is not null then
    raise exception using errcode='23514',message='New conversations start empty and active';end if;
   new.created_at:=clock_timestamp();
  else
   if (new.id,new.event_id,new.assignment_id,new.giver_member_id,new.recipient_member_id,new.created_at)
    is distinct from (old.id,old.event_id,old.assignment_id,old.giver_member_id,old.recipient_member_id,old.created_at)
    or (new.last_position<>old.last_position and new.last_position<>old.last_position+1)
    or (old.status='closed' and new.status<>'closed') then
     raise exception using errcode='23514',message='Protected conversation history';end if;
   if new.status='closed' and old.status<>'closed' then new.closed_at:=clock_timestamp();
   elsif new.closed_at is distinct from old.closed_at then
    raise exception using errcode='23514',message='Protected closure timestamp';end if;
  end if;
 elsif tg_table_name='messages' then
  if tg_op='UPDATE' then
   if (new.id,new.conversation_id,new.sender_member_id,new.client_message_id,new.content,new.position,new.created_at)
    is distinct from (old.id,old.conversation_id,old.sender_member_id,old.client_message_id,old.content,old.position,old.created_at) then
     raise exception using errcode='23514',message='Messages cannot be edited';end if;
  else
   select * into c from private.conversations where id=new.conversation_id;
   if not found or new.sender_member_id not in(c.giver_member_id,c.recipient_member_id)
    or c.status<>'active' or new.position<>c.last_position or new.moderation_status<>'visible' then
     raise exception using errcode='23514',message='Invalid conversation message';end if;
   new.created_at:=clock_timestamp();
  end if;
 elsif tg_table_name='conversation_reads' then
  select * into c from private.conversations where id=new.conversation_id;
  if not found or new.member_id not in(c.giver_member_id,c.recipient_member_id) or new.last_position>c.last_position
   or (tg_op='UPDATE' and ((new.conversation_id,new.member_id) is distinct from (old.conversation_id,old.member_id)
    or new.last_position<old.last_position)) then
    raise exception using errcode='23514',message='Invalid read position';end if;
  new.updated_at:=clock_timestamp();
 else
  if tg_op='UPDATE' then
   if (new.id,new.event_id,new.conversation_id,new.message_id,new.reporter_member_id,new.reason,new.explanation,new.created_at)
    is distinct from (old.id,old.event_id,old.conversation_id,old.message_id,old.reporter_member_id,old.reason,old.explanation,old.created_at) then
     raise exception using errcode='23514',message='Protected report evidence';end if;
  else
   select * into c from private.conversations where id=new.conversation_id;
   select * into msg from private.messages where id=new.message_id and conversation_id=new.conversation_id;
   if c.id is null or msg.id is null or new.event_id<>c.event_id
    or new.reporter_member_id not in(c.giver_member_id,c.recipient_member_id)
    or new.reporter_member_id=msg.sender_member_id or new.review_status<>'submitted' then
     raise exception using errcode='23514',message='Invalid message report';end if;
   new.created_at:=clock_timestamp();
  end if;
 end if;
 return new;
end $$;

-- A counter allocation and its message must commit together, even for a
-- trusted direct SQL writer. Immutable positions form the dense prefix 1..N.
create function private.messaging_positions_valid() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; last bigint; total bigint;
begin
 if tg_table_name='conversations' then
  if tg_op='DELETE' then target:=old.id;else target:=new.id;end if;
 else
  if tg_op='DELETE' then target:=old.conversation_id;else target:=new.conversation_id;end if;
 end if;
 select last_position into last from private.conversations where id=target;
 if not found then return null;end if;
 if tg_table_name='conversations' then
  if tg_op='INSERT' then
   -- Normally an empty conversation. Also validates explicit physical fixture
   -- imports in one bounded setup transaction, never every ordinary send.
   select count(*) into total from private.messages where conversation_id=target;
   if total<>last then raise exception using errcode='23514',message='Invalid initial positions';end if;
  elsif tg_op='UPDATE' and new.last_position<>old.last_position then
   select count(*) into total from private.messages where conversation_id=target
    and position>old.last_position and position<=new.last_position;
   if total<>new.last_position-old.last_position then
    raise exception using errcode='23514',message='Message allocation must commit atomically';end if;
  end if;
 elsif tg_op='DELETE' then
  raise exception using errcode='23514',message='Retained conversation messages cannot disappear';
 elsif tg_op='INSERT' then
  if new.position>last or (new.position>1 and not exists(select 1 from private.messages
    where conversation_id=target and position=new.position-1)) then
   raise exception using errcode='23514',message='Message positions must be contiguous';end if;
 end if;
 return null;
end $$;

create trigger conversations_protect before insert or update or delete on private.conversations
 for each row execute function private.protect_messaging_record();
create trigger messages_protect before insert or update or delete on private.messages
 for each row execute function private.protect_messaging_record();
create trigger conversation_reads_protect before insert or update or delete on private.conversation_reads
 for each row execute function private.protect_messaging_record();
create trigger abuse_reports_protect before insert or update or delete on private.abuse_reports
 for each row execute function private.protect_messaging_record();
create constraint trigger conversations_positions after insert or update or delete on private.conversations
 deferrable initially deferred for each row execute function private.messaging_positions_valid();
create constraint trigger messages_positions after insert or update or delete on private.messages
 deferrable initially deferred for each row execute function private.messaging_positions_valid();

alter table private.conversations owner to postgres;
alter table private.messages owner to postgres;
alter table private.conversation_reads owner to postgres;
alter table private.abuse_reports owner to postgres;
alter table private.conversations enable row level security;
alter table private.messages enable row level security;
alter table private.conversation_reads enable row level security;
alter table private.abuse_reports enable row level security;
revoke all on private.conversations,private.messages,private.conversation_reads,private.abuse_reports
 from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
alter function private.message_text_valid(text,integer) owner to postgres;
alter function private.protect_messaging_record() owner to postgres;
alter function private.messaging_positions_valid() owner to postgres;
revoke all on function private.message_text_valid(text,integer),private.protect_messaging_record(),private.messaging_positions_valid()
 from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
-- No RLS client policies, publication membership, broad helpers or providers.
