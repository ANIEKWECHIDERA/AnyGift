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
