-- Confidential storage only. No application commit, matching or reveal RPC.
create type private.draw_type as enum ('initial','repair');
create type private.draw_status as enum ('active','superseded','cancelled');
alter type private.draw_type owner to postgres;
alter type private.draw_status owner to postgres;
revoke all on type private.draw_type,private.draw_status from public,anon,authenticated,service_role,supabase_auth_admin,authenticator;

create table private.draw_runs (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 event_id uuid not null references public.events(id) on delete restrict,
 version_number integer not null check(version_number>0),
 draw_type private.draw_type not null,
 previous_draw_id uuid,
 participant_count integer not null check(participant_count between 3 and 50),
 algorithm_version text not null check(char_length(algorithm_version) between 1 and 100 and btrim(algorithm_version)=algorithm_version and algorithm_version !~ '[[:cntrl:]]'),
 initiated_by uuid not null references public.profiles(id) on delete restrict,
 status private.draw_status not null default 'active',
 reason text,
 created_at timestamptz not null default statement_timestamp() check(isfinite(created_at)),
 constraint draw_runs_event_id_unique unique(event_id,id),
 constraint draw_runs_event_version_unique unique(event_id,version_number),
 constraint draw_runs_previous_same_event foreign key(event_id,previous_draw_id) references private.draw_runs(event_id,id) deferrable initially deferred,
 constraint draw_runs_previous_not_self check(previous_draw_id is null or previous_draw_id<>id),
 constraint draw_runs_version_shape check(
  (draw_type='initial' and version_number=1 and previous_draw_id is null and reason is null) or
  (draw_type='repair' and version_number>1 and previous_draw_id is not null and reason is not null
   and reason=private.gift_trim(reason) and char_length(reason)>0 and private.gift_text_valid(reason,1000)))
);
create unique index draw_runs_one_active_per_event on private.draw_runs(event_id) where status='active';
create index draw_runs_actor_idx on private.draw_runs(initiated_by);
create index draw_runs_previous_idx on private.draw_runs(event_id,previous_draw_id) where previous_draw_id is not null;

create table private.draw_members (
 draw_id uuid not null,
 event_id uuid not null,
 member_id uuid not null,
 gifting_epoch bigint not null check(gifting_epoch>0),
 created_at timestamptz not null default statement_timestamp() check(isfinite(created_at)),
 primary key(draw_id,member_id),
 constraint draw_members_draw_same_event foreign key(event_id,draw_id) references private.draw_runs(event_id,id) on delete restrict,
 constraint draw_members_member_same_event foreign key(event_id,member_id) references public.event_members(event_id,id) on delete restrict
);
create index draw_members_member_idx on private.draw_members(event_id,member_id);

create table private.assignments (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 event_id uuid not null,
 draw_id uuid not null,
 giver_member_id uuid not null,
 recipient_member_id uuid not null,
 revealed_at timestamptz,
 created_at timestamptz not null default statement_timestamp() check(isfinite(created_at)),
 constraint assignments_draw_same_event foreign key(event_id,draw_id) references private.draw_runs(event_id,id) on delete restrict,
 constraint assignments_giver_in_roster foreign key(draw_id,giver_member_id) references private.draw_members(draw_id,member_id) on delete restrict,
 constraint assignments_recipient_in_roster foreign key(draw_id,recipient_member_id) references private.draw_members(draw_id,member_id) on delete restrict,
 constraint assignments_no_self check(giver_member_id<>recipient_member_id),
 constraint assignments_giver_unique unique(draw_id,giver_member_id),
 constraint assignments_recipient_unique unique(draw_id,recipient_member_id),
 constraint assignments_reveal_time check(revealed_at is null or (isfinite(revealed_at) and revealed_at>=created_at))
);
create unique index assignments_no_reciprocal_pair on private.assignments(draw_id,(least(giver_member_id,recipient_member_id)),(greatest(giver_member_id,recipient_member_id)));
-- Roster pair indexes cover both assignment FK directions and event/draw lookup.
alter table private.draw_runs owner to postgres;
alter table private.draw_members owner to postgres;
alter table private.assignments owner to postgres;
revoke all on private.draw_runs,private.draw_members,private.assignments from public,anon,authenticated,service_role,supabase_auth_admin,authenticator;
alter table private.draw_runs enable row level security;
alter table private.draw_members enable row level security;
alter table private.assignments enable row level security;
-- Deliberately no ordinary RLS policies, schema USAGE or client grants.

alter table public.events add column active_draw_id uuid,add column first_draw_id uuid,add column first_draw_at timestamptz,
 add constraint events_first_draw_pair check((first_draw_id is null)=(first_draw_at is null)),
 add constraint events_first_draw_time check(first_draw_at is null or (isfinite(first_draw_at) and first_draw_at>=created_at)),
 add constraint events_active_draw_same_event foreign key(id,active_draw_id) references private.draw_runs(event_id,id) deferrable initially deferred,
 add constraint events_first_draw_same_event foreign key(id,first_draw_id) references private.draw_runs(event_id,id) deferrable initially deferred;
-- Preserve existing service SELECT on all previous columns, without implicitly
-- extending it to the new protected draw metadata.
revoke select on public.events from service_role;
grant select(id,organiser_id,name,description,theme,cover_image_path,status,exchange_at,registration_deadline,timezone,location,exchange_type,budget_type,budget_min,budget_max,currency,registration_mode,participant_limit,organiser_participates,anonymous_chat_enabled,identity_reveal_enabled,identity_revealed_at,instructions,version,created_at,updated_at,archived_at,creation_key,creation_request_hash,exchange_date,exchange_time,published_at,cancelled_at,cancellation_reason,management_receipt) on public.events to service_role;
revoke all(active_draw_id,first_draw_id,first_draw_at) on public.events from public,anon,authenticated,service_role,supabase_auth_admin,authenticator;

-- A physical, explicitly opted-in database maintenance session can clean up
-- isolated fixtures/perform separately approved retention work. PostgREST's
-- authenticator session cannot opt in, including through a definer function.
create function private.assignment_maintenance() returns boolean
language sql stable set search_path='' as $$
 select session_user in ('postgres','supabase_admin') and coalesce(current_setting('anygift.assignment_maintenance',true)='on',false)
$$;

create function private.validate_assignment_candidate(p_event_id uuid,p_members uuid[],p_edges jsonb) returns void
language plpgsql set search_path='' as $$
declare n integer; edge jsonb; giver uuid; recipient uuid; givers uuid[]:=array[]::uuid[]; recipients uuid[]:=array[]::uuid[]; i integer;
begin
 n:=cardinality(p_members);
 if p_event_id is null or not exists(select 1 from public.events where id=p_event_id) or p_members is null
   or n not between 3 and 50 or array_ndims(p_members)<>1 or array_lower(p_members,1)<>1 or array_position(p_members,null) is not null
   or (select count(distinct x) from unnest(p_members) x)<>n
   or (select count(*) from public.event_members where event_id=p_event_id and id=any(p_members))<>n
   or jsonb_typeof(p_edges) is distinct from 'array' then
   raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
 if jsonb_array_length(p_edges)<>n then raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
 for edge in select value from jsonb_array_elements(p_edges) loop
  if jsonb_typeof(edge) is distinct from 'object' then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
  if (select count(*) from jsonb_object_keys(edge))<>2
    or not(edge ? 'giver_member_id' and edge ? 'recipient_member_id')
    or jsonb_typeof(edge->'giver_member_id') is distinct from 'string' or jsonb_typeof(edge->'recipient_member_id') is distinct from 'string'
    or (edge->>'giver_member_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or (edge->>'recipient_member_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
  giver:=(edge->>'giver_member_id')::uuid;recipient:=(edge->>'recipient_member_id')::uuid;
  if not(giver=any(p_members)) or not(recipient=any(p_members)) or giver=recipient
    or giver=any(givers) or recipient=any(recipients) then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
  givers:=array_append(givers,giver);recipients:=array_append(recipients,recipient);
 end loop;
 for i in 1..n loop
  if exists(select 1 from generate_subscripts(givers,1) j where givers[j]=recipients[i] and recipients[j]=givers[i]) then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
 end loop;
 -- Exact unique coverage plus n edges proves one giver and recipient per member.
 -- Matching exclusions and account eligibility are separate future commit checks.
end $$;

create function private.assert_draw_integrity(target uuid) returns void
language plpgsql security definer set search_path='' as $$
declare e public.events; d private.draw_runs; previous private.draw_runs; first_run private.draw_runs;
 n integer; maximum integer; active_ids uuid[]; members uuid[]; edges jsonb;
begin
 if private.assignment_maintenance() then return; end if;
 select * into e from public.events where id=target for update;
 if not found then return; end if;
 select count(*)::integer,max(version_number) into n,maximum from private.draw_runs where event_id=target;
 if n=0 then
  if e.first_draw_id is not null or e.active_draw_id is not null then raise exception using errcode='23514',message='Draw history is inconsistent',constraint='draw_history_valid'; end if;
  -- Legacy lifecycle-only read-only fixtures are not successful draw records.
  return;
 end if;
 select * into first_run from private.draw_runs where event_id=target and id=e.first_draw_id;
 if not found or first_run.version_number<>1 or first_run.draw_type<>'initial' or e.first_draw_at is distinct from first_run.created_at
   or e.status in ('draft','registration_open','registration_closed') or maximum<>n then
   raise exception using errcode='23514',message='Draw history is inconsistent',constraint='draw_history_valid'; end if;
 select coalesce(array_agg(id),array[]::uuid[]) into active_ids from private.draw_runs where event_id=target and status='active';
 if cardinality(active_ids)=1 then
  if e.active_draw_id is distinct from active_ids[1] or e.status='cancelled' then
    raise exception using errcode='23514',message='Active draw reference is inconsistent',constraint='draw_active_reference_valid'; end if;
 elsif cardinality(active_ids)<>0 or e.active_draw_id is not null or e.status<>'cancelled' then
  raise exception using errcode='23514',message='Active draw reference is inconsistent',constraint='draw_active_reference_valid';
 end if;
 for d in select * from private.draw_runs where event_id=target order by version_number loop
  if d.initiated_by<>e.organiser_id then raise exception using errcode='23514',message='Draw actor is inconsistent',constraint='draw_history_valid'; end if;
  if d.version_number>1 then
   select * into previous from private.draw_runs where event_id=target and id=d.previous_draw_id;
   if not found or previous.version_number<>d.version_number-1 or previous.status<>'superseded' then
    raise exception using errcode='23514',message='Draw version relationship is inconsistent',constraint='draw_history_valid'; end if;
  end if;
  if (d.version_number=maximum and cardinality(active_ids)=0 and d.status<>'cancelled') or (d.version_number<maximum and d.status<>'superseded') then raise exception using errcode='23514',message='Draw version relationship is inconsistent',constraint='draw_history_valid'; end if;
  if d.status='active' and d.version_number<>maximum then raise exception using errcode='23514',message='Active draw reference is inconsistent',constraint='draw_active_reference_valid'; end if;
  select coalesce(array_agg(member_id order by member_id),array[]::uuid[]) into members from private.draw_members where draw_id=d.id;
  if cardinality(members)<>d.participant_count then raise exception using errcode='23514',message='Draw roster is incomplete',constraint='draw_complete'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('giver_member_id',giver_member_id,'recipient_member_id',recipient_member_id)),'[]'::jsonb) into edges from private.assignments where draw_id=d.id;
  perform private.validate_assignment_candidate(target,members,edges);
  if d.status='active' then
   if exists(select 1 from public.event_members m where m.event_id=target and m.is_participant and m.membership_status='accepted' and m.approval_status in ('approved','not_required') and not(m.id=any(members)))
    or exists(select 1 from private.draw_members s join public.event_members m on m.id=s.member_id and m.event_id=s.event_id where s.draw_id=d.id
      and (not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in ('approved','not_required') or m.gifting_epoch<>s.gifting_epoch))
    or exists(select 1 from public.join_requests r join public.event_members m on m.id=r.member_id and m.event_id=r.event_id where r.event_id=target and r.status='pending' and r.registration_round=jsonb_array_length(m.registration_history)+1) then
     raise exception using errcode='23514',message='Draw roster does not match registered participation',constraint='draw_full_roster'; end if;
  end if;
 end loop;
end $$;

create function private.check_draw_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if tg_table_name='events' then target:=new.id;
 elsif tg_op='DELETE' then target:=old.event_id;else target:=new.event_id;end if;
 perform private.assert_draw_integrity(target);return null;
end $$;
create function private.lock_draw_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare before_id uuid;after_id uuid;
begin
 if tg_op<>'INSERT' then before_id:=old.event_id;end if;
 if tg_op<>'DELETE' then after_id:=new.event_id;end if;
 perform id from public.events where id in(before_id,after_id) order by id for update;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create function private.protect_draw_row() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if private.assignment_maintenance() then if tg_op='DELETE' then return old;end if;return new;end if;
 if tg_op='DELETE' then raise exception using errcode='23514',message='Committed draw history is immutable',constraint='draw_history_immutable'; end if;
 if tg_op='INSERT' then
  if tg_table_name='draw_runs' and new.status<>'active' then raise exception using errcode='23514',message='A new draw record must start active',constraint='draw_history_immutable'; end if;
  return new;
 end if;
 if tg_table_name='draw_runs' then
  if (new.id,new.event_id,new.version_number,new.draw_type,new.previous_draw_id,new.participant_count,new.algorithm_version,new.initiated_by,new.reason,new.created_at)
    is distinct from (old.id,old.event_id,old.version_number,old.draw_type,old.previous_draw_id,old.participant_count,old.algorithm_version,old.initiated_by,old.reason,old.created_at)
    or (new.status<>old.status and (old.status<>'active' or new.status not in ('superseded','cancelled'))) then
    raise exception using errcode='23514',message='Committed draw history is immutable',constraint='draw_history_immutable'; end if;
 elsif tg_table_name='draw_members' then
  if new is distinct from old then raise exception using errcode='23514',message='Draw roster snapshots are immutable',constraint='draw_history_immutable'; end if;
 else
  if (new.id,new.event_id,new.draw_id,new.giver_member_id,new.recipient_member_id,new.created_at)
    is distinct from (old.id,old.event_id,old.draw_id,old.giver_member_id,old.recipient_member_id,old.created_at)
    or (old.revealed_at is not null and new.revealed_at is distinct from old.revealed_at) then
    raise exception using errcode='23514',message='Assignment mappings are immutable',constraint='draw_history_immutable'; end if;
 end if;
 return new;
end $$;
create function private.protect_event_draw_history() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if private.assignment_maintenance() then return new;end if;
 if old.first_draw_id is not null then
  if (new.first_draw_id,new.first_draw_at) is distinct from (old.first_draw_id,old.first_draw_at)
    or new.status in ('draft','registration_open','registration_closed')
    or (new.organiser_id,new.name,new.description,new.theme,new.cover_image_path,new.exchange_at,new.exchange_date,new.exchange_time,new.registration_deadline,new.timezone,new.location,new.exchange_type,new.budget_type,new.budget_min,new.budget_max,new.currency,new.registration_mode,new.participant_limit,new.organiser_participates,new.anonymous_chat_enabled,new.identity_reveal_enabled,new.instructions)
      is distinct from (old.organiser_id,old.name,old.description,old.theme,old.cover_image_path,old.exchange_at,old.exchange_date,old.exchange_time,old.registration_deadline,old.timezone,old.location,old.exchange_type,old.budget_type,old.budget_min,old.budget_max,old.currency,old.registration_mode,old.participant_limit,old.organiser_participates,old.anonymous_chat_enabled,old.identity_reveal_enabled,old.instructions) then
    raise exception using errcode='23514',message='First-draw history permanently closes ordinary registration and settings',constraint='events_draw_history_permanent'; end if;
 end if;
 if (new.active_draw_id,new.first_draw_id,new.first_draw_at) is distinct from (old.active_draw_id,old.first_draw_id,old.first_draw_at) and new.version<>old.version+1 then
  raise exception using errcode='23514',message='Draw metadata requires the next event version',constraint='events_draw_version';end if;
 return new;
end $$;
create function private.freeze_drawn_membership() returns trigger
language plpgsql security definer set search_path='' as $$
declare before_id uuid;after_id uuid;
begin
 if private.assignment_maintenance() then if tg_op='DELETE' then return old;end if;return new;end if;
 if tg_op<>'INSERT' then before_id:=old.event_id;end if;
 if tg_op<>'DELETE' then after_id:=new.event_id;end if;
 if exists(select 1 from public.events where id in(before_id,after_id) and first_draw_id is not null) then
  raise exception using errcode='23514',message='Ordinary membership changes stop permanently after the first draw',constraint='event_members_draw_frozen';end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;

create trigger draw_runs_a_lock before insert or update or delete on private.draw_runs for each row execute function private.lock_draw_event();
create trigger draw_runs_b_protect before insert or update or delete on private.draw_runs for each row execute function private.protect_draw_row();
create trigger draw_members_a_lock before insert or update or delete on private.draw_members for each row execute function private.lock_draw_event();
create trigger draw_members_b_protect before update or delete on private.draw_members for each row execute function private.protect_draw_row();
create trigger assignments_a_lock before insert or update or delete on private.assignments for each row execute function private.lock_draw_event();
create trigger assignments_b_protect before update or delete on private.assignments for each row execute function private.protect_draw_row();
create trigger events_draw_history_protect before update on public.events for each row execute function private.protect_event_draw_history();
-- Run after the existing parent-lock trigger, so a queued raw membership write
-- rechecks committed first-draw history once it has acquired the event lock.
create trigger event_members_z_draw_freeze before insert or update or delete on public.event_members for each row execute function private.freeze_drawn_membership();
create constraint trigger draw_runs_complete after insert or update or delete on private.draw_runs deferrable initially deferred for each row execute function private.check_draw_integrity();
create constraint trigger draw_members_complete after insert or update or delete on private.draw_members deferrable initially deferred for each row execute function private.check_draw_integrity();
create constraint trigger assignments_complete after insert or update or delete on private.assignments deferrable initially deferred for each row execute function private.check_draw_integrity();
create constraint trigger events_draw_consistency after insert or update on public.events deferrable initially deferred for each row execute function private.check_draw_integrity();

alter function private.assignment_maintenance() owner to postgres;
alter function private.validate_assignment_candidate(uuid,uuid[],jsonb) owner to postgres;
alter function private.assert_draw_integrity(uuid) owner to postgres;
alter function private.check_draw_integrity() owner to postgres;
alter function private.lock_draw_event() owner to postgres;
alter function private.protect_draw_row() owner to postgres;
alter function private.protect_event_draw_history() owner to postgres;
alter function private.freeze_drawn_membership() owner to postgres;
revoke all on function private.assignment_maintenance(),private.validate_assignment_candidate(uuid,uuid[],jsonb),private.assert_draw_integrity(uuid),private.check_draw_integrity(),private.lock_draw_event(),private.protect_draw_row(),private.protect_event_draw_history(),private.freeze_drawn_membership() from public,anon,authenticated,service_role,supabase_auth_admin,authenticator;

create or replace function private.registration_availability(e public.events,seats integer,measured_at timestamptz) returns text
language sql immutable set search_path='' as $$
 select case when e.first_draw_id is not null or e.status<>'registration_open' then 'not_open'
  when e.registration_deadline is not null and e.registration_deadline<=measured_at then 'deadline_passed'
  when seats>=e.participant_limit then 'full' else 'available' end
$$;
comment on table private.draw_runs is 'Successful complete draw history only; no operational draw API or failed-attempt ledger. Repair versions are schema preparation, not an implemented repair operation.';
comment on table private.draw_members is 'Immutable same-event roster and participation epoch; no copied personal preferences or contacts.';
comment on table private.assignments is 'Confidential immutable mappings. Future reveal metadata does not grant retrieval access. No current reveal operation.';
comment on function private.validate_assignment_candidate(uuid,uuid[],jsonb) is 'Independent structural validator only. No solver, feasibility, exclusions, permission or final account-eligibility guarantee.';

-- Keep the existing readiness contract, with durable pre-draw gating.
-- Informational, single-statement MVCC snapshot. No roster lock, writes,
-- preference disclosure, draw feasibility claim or draw operation.
create or replace function public.event_draw_readiness(p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); e public.events; measured_at timestamptz:=pg_catalog.statement_timestamp();
  roster jsonb; totals jsonb; blockers text[]:=array[]::text[]; seats integer; pending integer;
  registered integer; eligible integer; accounts integer; owner_valid boolean; available boolean;
begin
  if actor is null or auth.role() is distinct from 'authenticated' or not exists(
    select 1 from public.profiles where id=actor and account_status='active') then
    raise exception using errcode='42501',message='Active account required';
  end if;
  select * into e from public.events where id=p_event_id and organiser_id=actor;
  if not found then raise exception using errcode='P0002',message='Readiness unavailable'; end if;
  if e.status='draft' then raise exception using errcode='P2001',message='Readiness unavailable'; end if;
  available:=e.first_draw_id is null and e.status in ('registration_open','registration_closed') and e.archived_at is null and e.identity_revealed_at is null;

  -- Exact occupied-capacity population, including inactive/unverified accounts.
  -- Never filter the denominator down to only the currently eligible subset.
  with states as materialized (
    select m.id,m.display_name,m.is_organiser,m.joined_at,
      coalesce(a.account_status='active' and u.email is not null and pg_catalog.btrim(u.email)<>''
        and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
        and (u.banned_until is null or u.banned_until<=measured_at),false) as account_eligible,
      case when p.id is null then 'not_started'
        when p.completed_at is not null and p.confirmed_epoch is distinct from m.gifting_epoch then 'confirmation_required'
        when p.completed_at is not null and p.confirmed_epoch=m.gifting_epoch and private.gifting_structure_valid(p) then 'complete'
        else 'incomplete' end as gifting_state
    from public.event_members m
    left join public.profiles a on a.id=m.user_id left join auth.users u on u.id=m.user_id
    left join public.gift_profiles p on p.event_id=m.event_id and p.member_id=m.id
    where m.event_id=e.id and m.is_participant and m.membership_status='accepted'
      and m.approval_status in ('approved','not_required')
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'member_id',id,'display_name',display_name,'is_organiser',is_organiser,
    'gifting_state',gifting_state,'account_eligible',account_eligible,
    'state',case when not account_eligible then 'account_issue' else gifting_state end,
    'preliminarily_eligible',account_eligible and gifting_state='complete') order by joined_at,id),'[]'::jsonb)
    into roster from states;
  select count(*)::integer,count(*) filter(where (value->>'account_eligible')::boolean)::integer,
    count(*) filter(where (value->>'preliminarily_eligible')::boolean)::integer,
    pg_catalog.jsonb_build_object('not_started',count(*) filter(where value->>'gifting_state'='not_started'),
      'incomplete',count(*) filter(where value->>'gifting_state'='incomplete'),
      'complete',count(*) filter(where value->>'gifting_state'='complete'),
      'confirmation_required',count(*) filter(where value->>'gifting_state'='confirmation_required'))
    into registered,accounts,eligible,totals from pg_catalog.jsonb_array_elements(roster);
  seats:=private.occupied_event_places(e.id);
  select count(*)::integer into pending from public.join_requests r join public.event_members m on m.id=r.member_id and m.event_id=r.event_id
    where r.event_id=e.id and r.status='pending' and r.registration_round=pg_catalog.jsonb_array_length(m.registration_history)+1;
  select count(*)=1 and coalesce(bool_and(m.user_id=e.organiser_id and m.membership_status='accepted'
    and m.approval_status='not_required' and m.is_participant=e.organiser_participates),false)
    into owner_valid from public.event_members m where m.event_id=e.id and m.is_organiser;
  if not available then blockers:=pg_catalog.array_append(blockers,'LIFECYCLE_UNAVAILABLE'); end if;
  if registered<3 then blockers:=pg_catalog.array_append(blockers,'MINIMUM_PARTICIPANTS'); end if;
  if e.participant_limit not between 3 and 50 then blockers:=pg_catalog.array_append(blockers,'INVALID_CAPACITY'); end if;
  if registered>e.participant_limit then blockers:=pg_catalog.array_append(blockers,'CAPACITY_EXCEEDED'); end if;
  if seats<>registered then blockers:=pg_catalog.array_append(blockers,'ROSTER_INCONSISTENT'); end if;
  if not owner_valid then blockers:=pg_catalog.array_append(blockers,'ORGANISER_INCONSISTENT'); end if;
  if accounts<registered then blockers:=pg_catalog.array_append(blockers,'ACCOUNT_ELIGIBILITY'); end if;
  if (totals->>'not_started')::integer>0 then blockers:=pg_catalog.array_append(blockers,'GIFTING_NOT_STARTED'); end if;
  if (totals->>'incomplete')::integer>0 then blockers:=pg_catalog.array_append(blockers,'GIFTING_INCOMPLETE'); end if;
  if (totals->>'confirmation_required')::integer>0 then blockers:=pg_catalog.array_append(blockers,'CONFIRMATION_REQUIRED'); end if;
  if pending>0 then blockers:=pg_catalog.array_append(blockers,'PENDING_APPLICATIONS'); end if;
  return pg_catalog.jsonb_build_object('event_id',e.id,'event_version',e.version,'event_status',e.status,'measured_at',measured_at,
    'readiness_available',available,'registration_availability',private.registration_availability(e,seats,measured_at),
    'participant_limit',e.participant_limit,'occupied_places',seats,'registered_count',registered,'eligible_account_count',accounts,
    'eligible_count',eligible,'account_issue_count',registered-accounts,'gifting_counts',totals,'pending_request_count',pending,
    'organiser_consistent',owner_valid,'capacity_valid',e.participant_limit between 3 and 50 and registered<=e.participant_limit,
    'preliminary_ready',pg_catalog.cardinality(blockers)=0,'blockers',pg_catalog.to_jsonb(blockers),
    'matching_feasibility','not_evaluated','participants',roster);
end $$;
alter function public.event_draw_readiness(uuid) owner to postgres;
revoke all on function public.event_draw_readiness(uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.event_draw_readiness(uuid) to authenticated;
comment on function public.event_draw_readiness(uuid) is 'Owner-only preliminary readiness; STABLE calling-statement snapshot, no writes or row locks. Auth email verification is independent from notification contacts. No matching feasibility or draw guarantee.';
