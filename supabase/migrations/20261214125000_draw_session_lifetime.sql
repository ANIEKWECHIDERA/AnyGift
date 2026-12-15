-- Session lifetime is independent from JWT expiry; old stateless JWTs must
-- not retrieve assignments after revocation or provider session expiration.
-- Task 5.3C: personal availability and deliberate reveal, never raw SELECT.
create or replace function private.personal_assignment_state(p_event_id uuid,p_expected_member uuid,p_expected_epoch text,p_include_recipient boolean,p_expected_context text default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();e public.events;m public.event_members;a private.assignments;context text;result jsonb;draw_version integer;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not private.draw_identity_eligible(actor) or not private.draw_session_live(actor,(auth.jwt()->>'session_id')::uuid) then raise exception using errcode='42501',message='Active verified participant required';end if;
 select * into m from public.event_members where event_id=p_event_id and user_id=actor;
 if not found then raise exception using errcode='P0002',message='Assignment unavailable';end if;
 select * into e from public.events where id=m.event_id;
 if (p_expected_member is not null or p_expected_epoch is not null) and (p_expected_member is distinct from m.id or p_expected_epoch is distinct from m.gifting_epoch::text) then raise exception using errcode='40001',message='Participation intent changed';end if;
 result:=jsonb_build_object('event_id',e.id,'member_id',m.id,'participation_epoch',m.gifting_epoch::text,'state','unavailable','draw_context',null,'draw_version',null,'revealed_at',null);
 if not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in('approved','not_required') then return result;end if;
 if e.first_draw_id is null and e.status in('registration_open','registration_closed') then return result||jsonb_build_object('state','waiting');end if;
 -- Cancelled/archived and future lifecycle transitions require explicit review.
 if e.status<>'draw_completed' or e.active_draw_id is null then return result;end if;
 select d.version_number into draw_version from private.draw_runs d join private.draw_members s on s.draw_id=d.id and s.event_id=d.event_id
  where d.id=e.active_draw_id and d.event_id=e.id and d.status='active' and s.member_id=m.id and s.gifting_epoch=m.gifting_epoch;
 if not found then return result;end if;
 select * into a from private.assignments where event_id=e.id and draw_id=e.active_draw_id and giver_member_id=m.id;
 if not found then return result;end if;
 context:=encode(extensions.digest(jsonb_build_array('personal_reveal',e.id,e.active_draw_id,m.id,actor,m.gifting_epoch)::text,'sha256'),'hex');
 if p_expected_context is not null and p_expected_context is distinct from context then raise exception using errcode='40001',message='Active draw intent changed';end if;
 result:=result||jsonb_build_object('state',case when a.revealed_at is null then 'ready' else 'revealed' end,'draw_context',context,'draw_version',draw_version,'revealed_at',a.revealed_at);
 if a.revealed_at is not null and p_include_recipient then
  return result||jsonb_build_object('recipient_display_name',(select display_name from public.event_members where event_id=e.id and id=a.recipient_member_id));
 end if;
 return result;
end $$;
alter function private.personal_assignment_state(uuid,uuid,text,boolean,text) owner to postgres;
revoke all on function private.personal_assignment_state(uuid,uuid,text,boolean,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
create or replace function public.save_my_event_name(p_event_id uuid,p_expected_version integer,p_expected_event_version integer,p_display_name text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid(); e public.events; m public.event_members; name text:=private.gift_trim(p_display_name);
begin
 if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active participant required';end if;
 perform 1 from auth.users where id=actor for share;
 perform 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor for share;
 if not found then raise exception using errcode='42501',message='Current session required';end if;
 perform 1 from public.profiles where id=actor for share;
 if not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active participant required';end if;
 select * into m from public.event_members where event_id=p_event_id and user_id=actor;
 if not found or not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in('approved','not_required') then raise exception using errcode='P0002',message='Membership unavailable';end if;
 select * into e from public.events where id=p_event_id for update;
 select * into m from public.event_members where event_id=e.id and user_id=actor for update;
 if not private.draw_session_live(actor,(auth.jwt()->>'session_id')::uuid) then raise exception using errcode='42501',message='Current session required';end if;
 if e.first_draw_id is not null or e.status not in('registration_open','registration_closed') or e.archived_at is not null then raise exception using errcode='P2001',message='Names are fixed after the first draw';end if;
 if not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in('approved','not_required') then raise exception using errcode='P0002',message='Membership unavailable';end if;
 if p_expected_version is null or p_expected_event_version is null or m.version<>p_expected_version or e.version<>p_expected_event_version then raise exception using errcode='40001',message='Saved configuration changed';end if;
 if not private.participant_name_valid(name) then raise exception using errcode='22023',message='Meaningful event name of 1-200 characters required';end if;
 if m.display_name is distinct from name then
  update public.event_members set display_name=name,version=version+1 where id=m.id returning * into m;
  update public.events set version=version+1 where id=e.id returning * into e;
 end if;
 return jsonb_build_object('display_name',m.display_name,'member_version',m.version,'event_version',e.version);
end $$;
alter function public.save_my_event_name(uuid,integer,integer,text) owner to postgres;
revoke all on function public.save_my_event_name(uuid,integer,integer,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.save_my_event_name(uuid,integer,integer,text) to authenticated;

-- Protect an already-verified authority key through COMMIT: rotation waits for
-- accepted in-flight transactions, then revokes old envelopes. Recheck expiry
-- after all lock waits and reject malformed signed server payload types.
create or replace function public.commit_initial_draw(p_payload text,p_key_id uuid,p_mac text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid();e public.events;r private.draw_requests;v jsonb;state jsonb;key bytea;expected bytea;received bytea;
 diff integer:=0;accounts uuid[];current_accounts uuid[];roster uuid[];account_id uuid;session_id uuid;hash text;draw uuid;stamp timestamptz;receipt jsonb;
begin
 if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Authorised organiser required';end if;
 if p_payload is null or octet_length(p_payload)>24576 or p_mac is null or p_mac !~ '^[0-9a-f]{64}$' then raise exception using errcode='42501',message='Draw authority invalid';end if;
 select secret into key from private.draw_attestation_keys where id=p_key_id for share;
 if key is null then raise exception using errcode='42501',message='Draw authority unavailable';end if;
 expected:=extensions.hmac(convert_to('anygift.draw.initial.v1'||chr(10)||p_payload,'UTF8'),key,'sha256');received:=decode(p_mac,'hex');
 for i in 0..31 loop diff:=diff | (get_byte(expected,i) # get_byte(received,i));end loop;
 if diff<>0 then raise exception using errcode='42501',message='Draw authority invalid';end if;
 v:=p_payload::jsonb;
 if jsonb_typeof(v)<>'object' or (select count(*) from jsonb_object_keys(v))<>11
  or not(v ?& array['actor','event','request_id','expected_version','confirmed','input_context','roster','candidate','algorithm','expires','purpose'])
  or v->>'purpose' is distinct from 'initial_draw' or v->>'actor' is distinct from actor::text or v->>'algorithm' is distinct from 'anygift-permutation-v1'
  or jsonb_typeof(v->'expected_version') is distinct from 'number' or (v->>'expected_version') !~ '^[1-9][0-9]{0,9}$'
  or jsonb_typeof(v->'expires') is distinct from 'number' or (v->>'expires') !~ '^[0-9]{1,12}$'
  or jsonb_typeof(v->'candidate') is distinct from 'array'
  or jsonb_typeof(v->'confirmed') is distinct from 'boolean' or v->'confirmed'<>'true'::jsonb
  or v->>'input_context' !~ '^[0-9a-f]{64}$' or jsonb_typeof(v->'roster')<>'array'
  or (v->>'expires')::bigint<extract(epoch from clock_timestamp()) or (v->>'expires')::bigint>extract(epoch from clock_timestamp())+120 then
  raise exception using errcode='42501',message='Draw authority context invalid';end if;
 -- Snapshot account set without a row lock. Never acquire a newly discovered
 -- account after taking the event lock: exact set is checked again below.
 select * into e from public.events where id=(v->>'event')::uuid and organiser_id=actor;
 if not found then raise exception using errcode='P0002',message='Draw unavailable';end if;
 select array_agg(id order by id) into accounts from(select actor id union select user_id from public.event_members where event_id=e.id and is_participant and membership_status='accepted' and approval_status in('approved','not_required')) a;
 foreach account_id in array accounts loop perform 1 from auth.users where id=account_id for share;if not found then raise exception using errcode='40001',message='Identity context changed';end if;end loop;
 session_id:=(auth.jwt()->>'session_id')::uuid;
 if session_id is null then raise exception using errcode='42501',message='Current session required';end if;
 perform 1 from auth.sessions where id=session_id and user_id=actor for share;
 if not found then raise exception using errcode='42501',message='Current session required';end if;
 foreach account_id in array accounts loop perform 1 from public.profiles where id=account_id for share;if not found then raise exception using errcode='40001',message='Identity context changed';end if;end loop;
 select * into e from public.events where id=e.id and organiser_id=actor for update;
 if not private.draw_session_live(actor,session_id) then raise exception using errcode='42501',message='Current session required';end if;
 if not found then raise exception using errcode='P0002',message='Draw unavailable';end if;
 if not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active verified organiser required';end if;
 hash:=private.draw_request_hash(e.id,actor,(v->>'request_id')::uuid,(v->>'expected_version')::integer,true);
 select * into r from private.draw_requests where event_id=e.id and actor_id=actor and request_id=(v->>'request_id')::uuid and operation='initial_draw';
 if found then if r.request_hash<>hash then raise exception using errcode='P2002',message='Draw request identifier conflict';end if;return r.receipt;end if;
 if e.first_draw_id is not null then raise exception using errcode='P2003',message='Initial draw already committed';end if;
 if e.version<>(v->>'expected_version')::integer then raise exception using errcode='40001',message='Event changed';end if;
 select array_agg(id order by id) into current_accounts from(select actor id union select user_id from public.event_members where event_id=e.id and is_participant and membership_status='accepted' and approval_status in('approved','not_required')) a;
 if current_accounts is distinct from accounts then raise exception using errcode='40001',message='Roster changed';end if;
 if (v->>'expires')::bigint<extract(epoch from clock_timestamp()) then raise exception using errcode='42501',message='Draw authority expired';end if;
 state:=private.initial_draw_state(e);
 if not (state->>'ready')::boolean then raise exception using errcode='P2004',message='Draw requirements are outstanding';end if;
 if state->>'input_context' is distinct from v->>'input_context' or state->'roster' is distinct from v->'roster' then raise exception using errcode='40001',message='Draw configuration changed';end if;
 select array_agg((value->>'member_id')::uuid order by value->>'member_id') into roster from jsonb_array_elements(state->'roster');
 perform private.validate_assignment_candidate(e.id,roster,v->'candidate');
 insert into private.draw_runs(event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by)
 values(e.id,1,'initial',cardinality(roster),'anygift-permutation-v1',actor) returning id,created_at into draw,stamp;
 insert into private.draw_members(draw_id,event_id,member_id,gifting_epoch) select draw,e.id,m.id,m.gifting_epoch from public.event_members m where m.event_id=e.id and m.id=any(roster);
 insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id)
 select e.id,draw,(value->>'giver_member_id')::uuid,(value->>'recipient_member_id')::uuid from jsonb_array_elements(v->'candidate');
 update public.events set status='draw_completed',first_draw_id=draw,first_draw_at=stamp,active_draw_id=draw,version=version+1,updated_at=clock_timestamp() where id=e.id returning * into e;
 perform private.assert_draw_integrity(e.id);
 receipt:=jsonb_build_object('event_id',e.id,'request_id',(v->>'request_id')::uuid,'draw_version',1,'event_version',e.version,
  'participant_count',cardinality(roster),'assignment_count',cardinality(roster),'completed_at',stamp,'registration_permanently_locked',true,'status','draw_completed');
 insert into private.draw_requests(event_id,actor_id,request_id,request_hash,draw_id,receipt) values(e.id,actor,(v->>'request_id')::uuid,hash,draw,receipt);
 -- Deferred constraints still run at real COMMIT. PostgREST only delivers this
 -- result after its transaction commits; failures never become HTTP success.
 return receipt;
end $$;
alter function public.commit_initial_draw(text,uuid,text) owner to postgres;
revoke all on function public.commit_initial_draw(text,uuid,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.commit_initial_draw(text,uuid,text) to authenticated;

create function public.cancel_assignment_disclosure(p_event_id uuid,p_challenge_id uuid) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid();session uuid:=(auth.jwt()->>'session_id')::uuid;e public.events;
begin
 e:=private.disclosure_event(p_event_id);
 update private.disclosure_authorizations set state='cancelled' where id=p_challenge_id and event_id=e.id and actor_id=actor
  and session in(origin_session_id,verified_session_id) and state in('pending','armed','authorized');
 return jsonb_build_object('cancelled',true);
end $$;
alter function public.cancel_assignment_disclosure(uuid,uuid) owner to postgres;
revoke all on function public.cancel_assignment_disclosure(uuid,uuid) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.cancel_assignment_disclosure(uuid,uuid) to authenticated;
