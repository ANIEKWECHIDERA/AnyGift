-- Explicit JSON initializer casts and unused-result cleanup found by strict SQL lint.
-- Previously applied migrations remain unchanged.
create or replace function private.messaging_scope(target uuid,member uuid,period text,context text,
 side text default null,sending boolean default false) returns jsonb
language plpgsql volatile set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid(); state jsonb; fresh jsonb; e public.events;
 m public.event_members; a private.assignments; peer public.event_members;
 accounts uuid[]; current_accounts uuid[]; account uuid; result jsonb; paths jsonb:='{}'::jsonb;
begin
 perform private.messaging_session_check();
 if member is null or period is null or period !~ '^[1-9][0-9]{0,18}$'
  or (side is not null and side not in('incoming','outgoing'))
  or (context is not null and context !~ '^[0-9a-f]{64}$') then
  raise exception using errcode='22023',message='Current messaging intent required';end if;
 state:=private.personal_assignment_state(target,member,period,false,context);
 select * into m from public.event_members where id=member and event_id=target and user_id=actor;
 if not found or not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in('approved','not_required') then
  raise exception using errcode='P0002',message='Conversation unavailable';end if;
 -- Authorised pre-draw discovery is an honest empty state, never a write.
 if state->>'draw_context' is null then
  if side is not null or sending then raise exception using errcode='P6101',message='Messaging unavailable';end if;
  perform 1 from auth.users where id=actor for share;
  perform 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor for share;
  perform 1 from public.profiles where id=actor for share;
  perform 1 from public.events where id=target for share;
  fresh:=private.personal_assignment_state(target,member,period,false,context);
  if fresh->>'draw_context' is not null then raise exception using errcode='40001',message='Draw intent changed';end if;
  perform private.messaging_session_check();
  return jsonb_build_object('event_id',target,'member_id',member,'participation_epoch',period,
   'draw_context',null,'available',false,'paths','{}'::jsonb);
 end if;
 if context is null or context is distinct from state->>'draw_context' then
  raise exception using errcode='40001',message='Draw intent changed';end if;
 select * into e from public.events where id=target;
 select array_agg(distinct em.user_id order by em.user_id) into accounts
  from private.assignments x join public.event_members em on em.event_id=x.event_id
   and em.id in(x.giver_member_id,x.recipient_member_id)
  where x.event_id=target and x.draw_id=e.active_draw_id
   and ((side is null and member in(x.giver_member_id,x.recipient_member_id))
    or (side='incoming' and x.recipient_member_id=member)
    or (side='outgoing' and x.giver_member_id=member));
 if accounts is null or not actor=any(accounts) then raise exception using errcode='P0002',message='Conversation unavailable';end if;
 -- One global UUID order, strongest mode initially. Sender UPDATE serializes
 -- the account quota across both perspectives and across different events.
 foreach account in array accounts loop
  if sending and account=actor then perform 1 from auth.users where id=account for update;
  else perform 1 from auth.users where id=account for share;end if;
 end loop;
 perform 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor for share;
 perform 1 from public.profiles where id=any(accounts) order by id for share;
 select * into e from public.events where id=target for share;
 fresh:=private.personal_assignment_state(target,member,period,false,context);
 if fresh->>'state' not in('ready','revealed') or e.status<>'draw_completed' or not e.anonymous_chat_enabled
  or e.first_draw_id is null or e.active_draw_id is null or e.archived_at is not null
  or e.identity_revealed_at is not null then raise exception using errcode='P6101',message='Messaging unavailable';end if;
 select array_agg(distinct em.user_id order by em.user_id) into current_accounts
  from private.assignments x join public.event_members em on em.event_id=x.event_id
   and em.id in(x.giver_member_id,x.recipient_member_id)
  where x.event_id=target and x.draw_id=e.active_draw_id
   and ((side is null and member in(x.giver_member_id,x.recipient_member_id))
    or (side='incoming' and x.recipient_member_id=member)
    or (side='outgoing' and x.giver_member_id=member));
 if accounts is distinct from current_accounts then raise exception using errcode='40001',message='Relationship changed';end if;
 for a in select * from private.assignments x where x.event_id=target and x.draw_id=e.active_draw_id
   and ((side is null and member in(x.giver_member_id,x.recipient_member_id))
    or (side='incoming' and x.recipient_member_id=member) or(side='outgoing' and x.giver_member_id=member))
   order by x.id loop
  select * into peer from public.event_members where event_id=target
   and id=case when a.giver_member_id=member then a.recipient_member_id else a.giver_member_id end;
  if not found or not exists(select 1 from private.draw_members dm where dm.event_id=target and dm.draw_id=e.active_draw_id
    and dm.member_id=peer.id and dm.gifting_epoch=peer.gifting_epoch) then
   raise exception using errcode='40001',message='Relationship changed';end if;
  paths:=paths||jsonb_build_object(case when a.giver_member_id=member then 'outgoing' else 'incoming' end,
   jsonb_build_object('assignment_id',a.id,'giver',a.giver_member_id,'recipient',a.recipient_member_id,
    'peer',peer.id,'peer_name',peer.display_name,
    'available',private.draw_identity_eligible(peer.user_id) and peer.is_participant and peer.membership_status='accepted'
     and peer.approval_status in('approved','not_required'),
    'revealed',a.revealed_at is not null));
 end loop;
 if side is null and (not paths?'incoming' or not paths?'outgoing') then
  raise exception using errcode='P6101',message='Messaging unavailable';end if;
 if side is not null and (not paths?side or not coalesce((paths->side->>'available')::boolean,false)
   or (side='outgoing' and not (paths->side->>'revealed')::boolean)) then
  raise exception using errcode='P6101',message='Messaging unavailable';end if;
 perform private.messaging_session_check();
 result:=jsonb_build_object('event_id',target,'member_id',member,'participation_epoch',period,
  'draw_context',context,'available',true,'paths',paths);
 return result;
end $$;
alter function private.messaging_scope(uuid,uuid,text,text,text,boolean) owner to postgres;
revoke all on function private.messaging_scope(uuid,uuid,text,text,text,boolean) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
create or replace function public.my_event_conversations(p_event_id uuid,p_expected_member uuid,p_expected_epoch text,p_expected_context text default null)
returns jsonb language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare scope jsonb; path jsonb; side text; c private.conversations; rows jsonb:='[]'::jsonb; item jsonb; unread bigint; read_position bigint; allowed boolean;
begin
 scope:=private.messaging_scope(p_event_id,p_expected_member,p_expected_epoch,p_expected_context);
 if (scope->>'available')::boolean then
  -- Deterministic child order; discovery creates no rows or read positions.
  perform 1 from private.conversations where assignment_id in(
   (scope->'paths'->'incoming'->>'assignment_id')::uuid,(scope->'paths'->'outgoing'->>'assignment_id')::uuid) order by id for share;
  foreach side in array array['incoming','outgoing'] loop
   path:=scope->'paths'->side;
   select * into c from private.conversations where assignment_id=(path->>'assignment_id')::uuid;
   allowed:=(path->>'available')::boolean and (side='incoming' or (path->>'revealed')::boolean)
    and (c.id is null or c.status='active');
   item:=jsonb_build_object('perspective',side,'label',case when side='incoming' then 'My Secret Santa' else 'My Recipient' end,
    'state',case when side='outgoing' and not (path->>'revealed')::boolean then 'reveal_required'
     when not allowed then 'unavailable' when c.id is null then 'not_started' else 'active' end,
    'conversation_id',case when allowed then c.id else null end,
    'recipient_display_name',case when allowed and side='outgoing' then path->>'peer_name' else null end,
    'unread_count',null);
   if allowed then
    select coalesce((select last_position from private.conversation_reads
     where conversation_id=c.id and member_id=p_expected_member),0) into read_position;
    select count(*) into unread from private.messages where conversation_id=c.id
     and sender_member_id=(path->>'peer')::uuid and moderation_status='visible' and position>read_position;
    item:=item||jsonb_build_object('unread_count',unread);
   end if;
   rows:=rows||jsonb_build_array(item);
  end loop;
 end if;
 perform private.messaging_session_check();
 return jsonb_build_object('event_id',p_event_id,'member_id',p_expected_member,'participation_epoch',p_expected_epoch,
  'draw_context',scope->>'draw_context','available',(scope->>'available')::boolean,'conversations',rows);
end $$;
alter function public.my_event_conversations(uuid,uuid,text,text) owner to postgres;
revoke all on function public.my_event_conversations(uuid,uuid,text,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.my_event_conversations(uuid,uuid,text,text) to authenticated;
create or replace function public.conversation_messages(p_conversation_id uuid,p_expected_member uuid,p_expected_epoch text,p_expected_context text,
 p_before text default null,p_after text default null,p_limit integer default 30)
returns jsonb language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare scope jsonb; c private.conversations; cursor_position bigint; rows jsonb:='[]'::jsonb; total integer;
 next_position text; newer boolean:=p_after is not null; batch private.messages[]; msg private.messages; item_number integer:=0;
begin
 if p_limit is null or p_limit not between 1 and 50 or (p_before is not null and p_after is not null) then
  raise exception using errcode='22023',message='Invalid message page';end if;
 scope:=private.messaging_resource(p_conversation_id,p_expected_member,p_expected_epoch,p_expected_context);
 select * into c from private.conversations where id=p_conversation_id for share;
 if not found or c.status<>'active' then raise exception using errcode='P6101',message='Messaging unavailable';end if;
 if coalesce(p_before,p_after) is not null then
  cursor_position:=private.messaging_position(coalesce(p_before,p_after));
  if cursor_position>c.last_position then raise exception using errcode='22023',message='Invalid message page';end if;
 end if;
 -- Separate static indexed range scans avoid a CASE sort or generic-plan OR
 -- over the entire retained history. Only <=51 rows enter memory.
 if newer then
  select array_agg(x::private.messages order by x.position) into batch from(
   select * from private.messages where conversation_id=c.id and position>cursor_position order by position limit p_limit+1) x;
 elsif cursor_position is not null then
  select array_agg(x::private.messages order by x.position desc) into batch from(
   select * from private.messages where conversation_id=c.id and position<cursor_position order by position desc limit p_limit+1) x;
 else
  select array_agg(x::private.messages order by x.position desc) into batch from(
   select * from private.messages where conversation_id=c.id and position<=c.last_position order by position desc limit p_limit+1) x;
 end if;
 total:=coalesce(array_length(batch,1),0);
 if total>0 then
  foreach msg in array batch loop
   item_number:=item_number+1;
   if item_number>p_limit then exit;end if;
   rows:=rows||jsonb_build_array(private.messaging_projection(msg,p_expected_member,scope->>'side'));
   next_position:=msg.position::text;
  end loop;
 end if;
 select coalesce(jsonb_agg(value order by (value->>'position')::bigint),'[]'::jsonb) into rows from jsonb_array_elements(rows);
 perform private.messaging_session_check();
 return jsonb_build_object('conversation_id',c.id,'perspective',scope->>'side','messages',rows,
  'direction',case when newer then 'after' else 'before' end,'has_more',total>p_limit,
  'next_cursor',case when total>p_limit then next_position else null end);
end $$;
alter function public.conversation_messages(uuid,uuid,text,text,text,text,integer) owner to postgres;
revoke all on function public.conversation_messages(uuid,uuid,text,text,text,text,integer) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.conversation_messages(uuid,uuid,text,text,text,text,integer) to authenticated;
create or replace function public.report_conversation_message(p_message_id uuid,p_expected_member uuid,p_expected_epoch text,p_expected_context text,p_reason text,p_explanation text default null)
returns jsonb language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare target uuid; c private.conversations; msg private.messages; report private.abuse_reports;
begin
 if p_reason is null or p_reason not in('harassment','spam_scam','inappropriate_content','threatening_content','other')
  or (p_explanation is not null and not private.message_text_valid(p_explanation,1000)) then
  raise exception using errcode='22023',message='Invalid report';end if;
 perform private.messaging_session_check();
 select x.conversation_id into target from private.messages x join private.conversations cv on cv.id=x.conversation_id
  join public.event_members m on m.event_id=cv.event_id and m.id=p_expected_member and m.user_id=auth.uid()
   and m.id in(cv.giver_member_id,cv.recipient_member_id) where x.id=p_message_id;
 if not found then raise exception using errcode='P0002',message='Message unavailable';end if;
 perform private.messaging_resource(target,p_expected_member,p_expected_epoch,p_expected_context);
 select * into c from private.conversations where id=target for update;
 if c.status<>'active' then raise exception using errcode='P6101',message='Messaging unavailable';end if;
 select * into msg from private.messages where id=p_message_id and conversation_id=c.id;
 if msg.sender_member_id=p_expected_member then raise exception using errcode='22023',message='Report a received message';end if;
 select * into report from private.abuse_reports where message_id=msg.id and reporter_member_id=p_expected_member;
 if found then
  if report.reason is distinct from p_reason or report.explanation is distinct from p_explanation then
   raise exception using errcode='P6102',message='Report already submitted with different content';end if;
 else
  insert into private.abuse_reports(event_id,conversation_id,message_id,reporter_member_id,reason,explanation)
   values(c.event_id,c.id,msg.id,p_expected_member,p_reason,p_explanation) returning * into report;
 end if;
 perform private.messaging_session_check();
 return jsonb_build_object('report_id',report.id,'submitted',true);
end $$;
alter function public.report_conversation_message(uuid,uuid,text,text,text,text) owner to postgres;
revoke all on function public.report_conversation_message(uuid,uuid,text,text,text,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.report_conversation_message(uuid,uuid,text,text,text,text) to authenticated;
