-- Task 5.2: informational feasibility and pre-draw restrictions only.
create table private.matching_exclusions (
 id uuid primary key default pg_catalog.gen_random_uuid(),
 event_id uuid not null references public.events(id) on delete restrict,
 giver_member_id uuid not null,
 recipient_member_id uuid not null,
 created_by uuid not null references public.profiles(id) on delete restrict,
 created_at timestamptz not null default pg_catalog.statement_timestamp() check(pg_catalog.isfinite(created_at)),
 constraint matching_exclusions_not_self check(giver_member_id<>recipient_member_id),
 constraint matching_exclusions_direction_unique unique(event_id,giver_member_id,recipient_member_id),
 constraint matching_exclusions_giver_event foreign key(event_id,giver_member_id) references public.event_members(event_id,id) on delete restrict,
 constraint matching_exclusions_recipient_event foreign key(event_id,recipient_member_id) references public.event_members(event_id,id) on delete restrict
);
alter table private.matching_exclusions owner to postgres;
alter table private.matching_exclusions enable row level security;
revoke all on private.matching_exclusions from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
create index matching_exclusions_page_idx on private.matching_exclusions(event_id,id);
create index matching_exclusions_recipient_idx on private.matching_exclusions(event_id,recipient_member_id);
create index matching_exclusions_actor_idx on private.matching_exclusions(created_by);
create function private.protect_matching_exclusion() returns trigger
language plpgsql security definer set search_path='' as $$
declare e public.events; target uuid;
begin
 if private.assignment_maintenance() then if tg_op='DELETE' then return old;end if;return new;end if;
 if tg_op='UPDATE' then raise exception using errcode='23514',message='Remove and recreate a restriction through its protected operation';end if;
 if tg_op='DELETE' then target:=old.event_id;else target:=new.event_id;end if;
 select * into e from public.events where id=target;
 if not found or e.first_draw_id is not null or e.status not in('registration_open','registration_closed') then
  raise exception using errcode='23514',message='Matching restrictions are frozen in this lifecycle';end if;
 if tg_op='INSERT' then
  if new.created_by<>e.organiser_id or (select count(*) from public.event_members m where m.event_id=e.id and m.id in(new.giver_member_id,new.recipient_member_id) and m.is_participant and m.membership_status='accepted' and m.approval_status in('approved','not_required'))<>2 then
   raise exception using errcode='23514',message='New restrictions require current registered gift participants';end if;
  return new;
 end if;
 return old;
end $$;
create trigger matching_exclusions_a_lock before insert or update or delete on private.matching_exclusions for each row execute function private.lock_draw_event();
create trigger matching_exclusions_b_protect before insert or update or delete on private.matching_exclusions for each row execute function private.protect_matching_exclusion();
alter function private.protect_matching_exclusion() owner to postgres;
revoke all on function private.protect_matching_exclusion() from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;

-- One calling-statement snapshot; accepted inactive/incomplete accounts remain
-- in the intended roster. Applicability is independent of account eligibility.
create function private.matching_state(e public.events) returns jsonb
language sql stable set search_path='' as $$
 with roster as materialized (
  select m.id,m.display_name,m.is_organiser,m.gifting_epoch from public.event_members m where m.event_id=e.id and m.is_participant and m.membership_status='accepted' and m.approval_status in('approved','not_required')
 ), edges as materialized (
  select x.giver_member_id,x.recipient_member_id from private.matching_exclusions x where x.event_id=e.id and x.giver_member_id in(select id from roster) and x.recipient_member_id in(select id from roster)
 ), payload as (
  select coalesce((select jsonb_agg(jsonb_build_object('member_id',id,'display_name',display_name,'is_organiser',is_organiser,'gifting_epoch',gifting_epoch) order by id) from roster),'[]'::jsonb) as members,
   coalesce((select jsonb_agg(jsonb_build_object('giver_member_id',giver_member_id,'recipient_member_id',recipient_member_id) order by giver_member_id,recipient_member_id) from edges),'[]'::jsonb) as restrictions
 ) select jsonb_build_object('event_id',e.id,'event_version',e.version,'event_status',e.status,'measured_at',statement_timestamp(),
  'editable',e.first_draw_id is null and e.status in('registration_open','registration_closed'),
  'members',members,'applicable_exclusions',restrictions,'registered_count',jsonb_array_length(members),'applicable_exclusion_count',jsonb_array_length(restrictions),
  'input_context',encode(extensions.digest(jsonb_build_object('event_id',e.id,'version',e.version,'status',e.status,'drawn',e.first_draw_id is not null,
   'members',(select coalesce(jsonb_agg(jsonb_build_array(id,gifting_epoch) order by id),'[]'::jsonb) from roster),'restrictions',restrictions)::text,'sha256'),'hex')) from payload
$$;
alter function private.matching_state(public.events) owner to postgres;
revoke all on function private.matching_state(public.events) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;

create function public.event_matching_configuration(p_event_id uuid,p_after uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();e public.events;state jsonb;roster uuid[];page jsonb;more boolean;cursor_id uuid;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=actor and account_status='active') then
  raise exception using errcode='42501',message='Active authorised account required';end if;
 select * into e from public.events where id=p_event_id and organiser_id=actor;
 if not found then raise exception using errcode='P0002',message='Matching configuration unavailable';end if;
 if e.status='draft' then raise exception using errcode='P2001',message='Matching configuration unavailable in this lifecycle';end if;
 state:=private.matching_state(e);
 select coalesce(array_agg((member->>'member_id')::uuid),array[]::uuid[]) into roster from jsonb_array_elements(state->'members') member;
 select count(*)>50 into more from(select id from private.matching_exclusions where event_id=e.id and (p_after is null or id>p_after) order by id limit 51) entries;
 select coalesce(jsonb_agg(item order by id),'[]'::jsonb),(array_agg(id order by id desc))[1] into page,cursor_id from(
  select x.id,jsonb_build_object('id',x.id,'giver_member_id',x.giver_member_id,'recipient_member_id',x.recipient_member_id,
   'giver_name',g.display_name,'recipient_name',r.display_name,'applicable',x.giver_member_id=any(roster) and x.recipient_member_id=any(roster),'created_at',x.created_at) item
  from private.matching_exclusions x join public.event_members g on g.event_id=x.event_id and g.id=x.giver_member_id join public.event_members r on r.event_id=x.event_id and r.id=x.recipient_member_id
  where x.event_id=e.id and (p_after is null or x.id>p_after) order by x.id limit 50
 ) entries;
 return state||jsonb_build_object('preliminary_ready',(public.event_draw_readiness(e.id)->'preliminary_ready'),'exclusions',page,'has_more',more,'next_cursor',case when more then cursor_id else null end);
end $$;
alter function public.event_matching_configuration(uuid,uuid) owner to postgres;
revoke all on function public.event_matching_configuration(uuid,uuid) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.event_matching_configuration(uuid,uuid) to authenticated;

create function public.change_matching_exclusions(p_event_id uuid,p_expected_version integer,p_giver_member_id uuid,p_recipient_member_id uuid,p_mutual boolean,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor();e public.events;changed integer;
begin
 select * into e from public.events where id=p_event_id and organiser_id=actor for update;
 if not found then raise exception using errcode='P0002',message='Matching configuration unavailable';end if;
 if p_expected_version is null or p_expected_version<>e.version then raise exception using errcode='40001',message='Matching configuration version conflict';end if;
 if e.first_draw_id is not null or e.status not in('registration_open','registration_closed') then raise exception using errcode='P2001',message='Matching configuration unavailable in this lifecycle';end if;
 if p_action is null or p_action not in('add','remove') or p_mutual is null or p_giver_member_id is null or p_recipient_member_id is null or p_giver_member_id=p_recipient_member_id
  or (select count(*) from public.event_members where event_id=e.id and id in(p_giver_member_id,p_recipient_member_id))<>2 then
  raise exception using errcode='22023',message='Invalid matching restriction';end if;
 if p_action='add' then
  if (select count(*) from public.event_members where event_id=e.id and id in(p_giver_member_id,p_recipient_member_id) and is_participant and membership_status='accepted' and approval_status in('approved','not_required'))<>2 then
   raise exception using errcode='22023',message='Choose current registered gift participants';end if;
  insert into private.matching_exclusions(event_id,giver_member_id,recipient_member_id,created_by)
  select e.id,p_giver_member_id,p_recipient_member_id,actor union all select e.id,p_recipient_member_id,p_giver_member_id,actor where p_mutual
  on conflict(event_id,giver_member_id,recipient_member_id) do nothing;
 else
  delete from private.matching_exclusions where event_id=e.id and ((giver_member_id=p_giver_member_id and recipient_member_id=p_recipient_member_id) or (p_mutual and giver_member_id=p_recipient_member_id and recipient_member_id=p_giver_member_id));
 end if;
 get diagnostics changed=row_count;
 if changed>0 then update public.events set version=version+1,updated_at=clock_timestamp() where id=e.id;end if;
 return public.event_matching_configuration(e.id)||jsonb_build_object('changed_count',changed);
end $$;
alter function public.change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text) owner to postgres;
revoke all on function public.change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text) to authenticated;
comment on table private.matching_exclusions is 'Frozen after first draw; retained membership-bound directional restrictions, no personal reasons. Mutual is two atomic directions. History pagination is bounded, not the current 50*49 edge space.';

create or replace function private.validate_assignment_candidate(p_event_id uuid,p_members uuid[],p_edges jsonb) returns void
language plpgsql set search_path='' as $$
declare n integer; edge jsonb; giver uuid; recipient uuid; givers uuid[]:=array[]::uuid[]; recipients uuid[]:=array[]::uuid[];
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
  if exists(select 1 from private.matching_exclusions x where x.event_id=p_event_id and x.giver_member_id=giver and x.recipient_member_id=recipient) then
   raise exception using errcode='23514',message='Assignment candidate violates matching restrictions',constraint='assignment_candidate_exclusions';end if;
  givers:=array_append(givers,giver);recipients:=array_append(recipients,recipient);
 end loop;
 for i in 1..n loop
  if exists(select 1 from generate_subscripts(givers,1) j where givers[j]=recipients[i] and recipients[j]=givers[i]) then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
 end loop;
 -- Exact unique coverage plus n edges proves one giver and recipient per member.
 -- Frozen exclusions apply to this candidate/snapshot roster, not current account or membership status.
 -- Current account/gifting eligibility remains a separate final commit requirement.
end $$;

alter function private.validate_assignment_candidate(uuid,uuid[],jsonb) owner to postgres;
revoke all on function private.validate_assignment_candidate(uuid,uuid[],jsonb) from public,anon,authenticated,service_role,supabase_auth_admin,authenticator;
