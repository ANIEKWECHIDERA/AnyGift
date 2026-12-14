-- Task 5.3A/B. Empty key store: installation alone never authorises a draw.
create table private.draw_attestation_keys (
 id uuid primary key, secret bytea not null check(octet_length(secret)=32),
 created_at timestamptz not null default clock_timestamp() check(isfinite(created_at))
);
create table private.draw_requests (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.events(id) on delete restrict,
 actor_id uuid not null references public.profiles(id) on delete restrict,
 operation text not null default 'initial_draw' check(operation='initial_draw'),
 request_id uuid not null, request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),
 draw_id uuid not null, receipt jsonb not null check(jsonb_typeof(receipt)='object'),
 created_at timestamptz not null default clock_timestamp() check(isfinite(created_at)),
 constraint draw_requests_identity unique(event_id,actor_id,operation,request_id),
 constraint draw_requests_draw foreign key(event_id,draw_id) references private.draw_runs(event_id,id) on delete restrict
);
create index draw_requests_actor_idx on private.draw_requests(actor_id);
create index draw_requests_draw_idx on private.draw_requests(event_id,draw_id);
alter table private.draw_attestation_keys owner to postgres;
alter table private.draw_requests owner to postgres;
alter table private.draw_attestation_keys enable row level security;
alter table private.draw_requests enable row level security;
revoke all on private.draw_attestation_keys,private.draw_requests from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;

create function private.protect_draw_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if private.assignment_maintenance() then if tg_op='DELETE' then return old;end if;return new;end if;
 raise exception using errcode='23514',message='Successful draw requests are immutable';
end $$;
create trigger draw_requests_immutable before update or delete on private.draw_requests for each row execute function private.protect_draw_request();

create function private.draw_request_hash(e uuid,a uuid,r uuid,v integer,c boolean) returns text
language sql immutable set search_path='' as $$
 select encode(extensions.digest(jsonb_build_array('initial_draw',e,a,r,v,c)::text,'sha256'),'hex')
$$;
create function private.draw_identity_eligible(a uuid) returns boolean language sql volatile set search_path='' as $$
 select exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=a and p.account_status='active'
  and u.email is not null and btrim(u.email)<>'' and u.email_confirmed_at is not null and u.deleted_at is null
  and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=clock_timestamp()))
$$;
-- New statements after the final locks see current base rows. This is not the
-- earlier STABLE preliminary-readiness result, nor a filtered eligible roster.
create function private.initial_draw_state(e public.events) returns jsonb language plpgsql volatile set search_path='' as $$
declare state jsonb; roster jsonb; gifts jsonb; ready boolean;
begin
 state:=private.matching_state(e);
 select coalesce(jsonb_agg(jsonb_build_object('member_id',m.id,'epoch',m.gifting_epoch::text) order by m.id),'[]'::jsonb),
  coalesce(jsonb_agg(jsonb_build_array(m.id,m.user_id,m.gifting_epoch,p.version,p.confirmed_epoch,p.completed_at) order by m.id),'[]'::jsonb),
  coalesce(bool_and(private.draw_identity_eligible(m.user_id) and p.completed_at is not null and p.confirmed_epoch=m.gifting_epoch and private.gifting_structure_valid(p)),false)
 into roster,gifts,ready
 from public.event_members m left join public.gift_profiles p on p.event_id=m.event_id and p.member_id=m.id
 where m.event_id=e.id and m.is_participant and m.membership_status='accepted' and m.approval_status in('approved','not_required');
 ready:=ready and private.draw_identity_eligible(e.organiser_id) and e.first_draw_id is null
  and e.status in('registration_open','registration_closed') and e.archived_at is null and e.identity_revealed_at is null
  and jsonb_array_length(roster) between 3 and 50 and e.participant_limit between 3 and 50 and jsonb_array_length(roster)<=e.participant_limit
  and not exists(select 1 from public.join_requests r join public.event_members m on m.event_id=r.event_id and m.id=r.member_id
   where r.event_id=e.id and r.status='pending' and r.registration_round=jsonb_array_length(m.registration_history)+1)
  and (select count(*)=1 and coalesce(bool_and(m.user_id=e.organiser_id and m.membership_status='accepted' and m.approval_status='not_required' and m.is_participant=e.organiser_participates),false)
   from public.event_members m where m.event_id=e.id and m.is_organiser);
 return state||jsonb_build_object('roster',roster,'ready',coalesce(ready,false),'input_context',
  encode(extensions.digest(jsonb_build_array(state->>'input_context',gifts)::text,'sha256'),'hex'));
end $$;

create function public.prepare_initial_draw(p_event_id uuid,p_request_id uuid,p_expected_version integer,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();e public.events;r private.draw_requests;state jsonb;hash text;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active verified organiser required';end if;
 select * into e from public.events where id=p_event_id and organiser_id=actor;
 if not found then raise exception using errcode='P0002',message='Draw unavailable';end if;
 if p_request_id is null or p_expected_version is null or p_expected_version<1 or p_confirmed is distinct from true then raise exception using errcode='22023',message='Confirm the saved event and permanent registration lock';end if;
 hash:=private.draw_request_hash(e.id,actor,p_request_id,p_expected_version,p_confirmed);
 select * into r from private.draw_requests where event_id=e.id and actor_id=actor and request_id=p_request_id and operation='initial_draw';
 if found then
  if r.request_hash<>hash then raise exception using errcode='P2002',message='Draw request identifier conflict';end if;
  return jsonb_build_object('receipt',r.receipt);
 end if;
 if e.first_draw_id is not null then raise exception using errcode='P2003',message='Initial draw already committed';end if;
 if e.version<>p_expected_version then raise exception using errcode='40001',message='Event changed';end if;
 state:=private.initial_draw_state(e);
 if not (state->>'ready')::boolean then raise exception using errcode='P2004',message='Draw requirements are outstanding';end if;
 return jsonb_build_object('snapshot',state);
end $$;

-- HMAC authenticates exact UTF-8 bytes, prefixed with a purpose/version domain.
-- Only the server constructs JSON (fixed fields, sorted roster/edges, integers
-- and canonical IDs). The envelope never passes through ordinary HTTP input.
create function public.commit_initial_draw(p_payload text,p_key_id uuid,p_mac text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid();e public.events;r private.draw_requests;v jsonb;state jsonb;key bytea;expected bytea;received bytea;
 diff integer:=0;accounts uuid[];current_accounts uuid[];roster uuid[];account_id uuid;session_id uuid;hash text;draw uuid;stamp timestamptz;receipt jsonb;
begin
 if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Authorised organiser required';end if;
 if p_payload is null or octet_length(p_payload)>24576 or p_mac is null or p_mac !~ '^[0-9a-f]{64}$' then raise exception using errcode='42501',message='Draw authority invalid';end if;
 select secret into key from private.draw_attestation_keys where id=p_key_id;
 if key is null then raise exception using errcode='42501',message='Draw authority unavailable';end if;
 expected:=extensions.hmac(convert_to('anygift.draw.initial.v1'||chr(10)||p_payload,'UTF8'),key,'sha256');received:=decode(p_mac,'hex');
 for i in 0..31 loop diff:=diff | (get_byte(expected,i) # get_byte(received,i));end loop;
 if diff<>0 then raise exception using errcode='42501',message='Draw authority invalid';end if;
 v:=p_payload::jsonb;
 if jsonb_typeof(v)<>'object' or (select count(*) from jsonb_object_keys(v))<>11
  or not(v ?& array['actor','event','request_id','expected_version','confirmed','input_context','roster','candidate','algorithm','expires','purpose'])
  or v->>'purpose'<>'initial_draw' or v->>'actor'<>actor::text or v->>'algorithm'<>'anygift-permutation-v1'
  or jsonb_typeof(v->'confirmed')<>'boolean' or v->'confirmed'<>'true'::jsonb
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

-- No default PUBLIC execution, private schema usage or table privilege is added.
alter function private.protect_draw_request() owner to postgres;
alter function private.draw_request_hash(uuid,uuid,uuid,integer,boolean) owner to postgres;
alter function private.draw_identity_eligible(uuid) owner to postgres;
alter function private.initial_draw_state(public.events) owner to postgres;
alter function public.prepare_initial_draw(uuid,uuid,integer,boolean) owner to postgres;
alter function public.commit_initial_draw(text,uuid,text) owner to postgres;
revoke all on function private.protect_draw_request(),private.draw_request_hash(uuid,uuid,uuid,integer,boolean),private.draw_identity_eligible(uuid),private.initial_draw_state(public.events),public.prepare_initial_draw(uuid,uuid,integer,boolean),public.commit_initial_draw(text,uuid,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.prepare_initial_draw(uuid,uuid,integer,boolean),public.commit_initial_draw(text,uuid,text) to authenticated;
comment on table private.draw_requests is 'Successful initial draw receipts only. Retain with shared draw history; no ordinary purge or generic job platform.';
