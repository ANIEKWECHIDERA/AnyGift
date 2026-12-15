-- Preserve the Task 5.1 first-history readiness guard alongside the new
-- name gate. Published status alone must never imply an undrawn lifecycle.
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
    'name_valid',private.participant_name_valid(display_name),'preliminarily_eligible',account_eligible and gifting_state='complete' and private.participant_name_valid(display_name)) order by joined_at,id),'[]'::jsonb)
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
  if exists(select 1 from jsonb_array_elements(roster) v where not (v->>'name_valid')::boolean) then blockers:=array_append(blockers,'DISPLAY_NAME_REQUIRED');end if;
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
revoke all on function public.event_draw_readiness(uuid) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.event_draw_readiness(uuid) to authenticated;
comment on function public.event_draw_readiness(uuid) is 'Owner-only preliminary readiness; STABLE calling-statement snapshot, no writes or row locks. Auth email verification is independent from notification contacts. No matching feasibility or draw guarantee.';

