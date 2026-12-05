-- Task 3.3: pre-draw management only. Existing draft/publication contracts stay intact.
alter table public.events add column cancelled_at timestamptz,
  add column cancellation_reason text,
  add column management_receipt jsonb,
  add constraint events_cancellation_metadata check (
    (cancelled_at is null or (status='cancelled' and pg_catalog.isfinite(cancelled_at) and cancelled_at>=created_at)) and
    (cancellation_reason is null or (cancelled_at is not null and pg_catalog.char_length(pg_catalog.btrim(cancellation_reason)) between 1 and 1000 and
      pg_catalog.translate(cancellation_reason,E'\n\r\t','') !~ '[[:cntrl:]]'))),
  add constraint events_management_receipt_valid check (management_receipt is null or pg_catalog.jsonb_typeof(management_receipt)='object');
-- No ordinary SELECT or write grants for these columns. Confidential reasons
-- are projected only by the controlling-owner branch below. No history invented.

create function private.occupied_event_places(target uuid) returns integer
language sql stable set search_path='' as $$
  select count(*)::integer from public.event_members m where m.event_id=target
    and m.is_participant and m.membership_status='accepted' and m.approval_status in ('not_required','approved')
$$;
create function private.registration_availability(e public.events,seats integer,measured_at timestamptz) returns text
language sql immutable set search_path='' as $$
  select case when e.status<>'registration_open' then 'not_open'
    when e.registration_deadline is not null and e.registration_deadline<=measured_at then 'deadline_passed'
    when seats>=e.participant_limit then 'full' else 'available' end
$$;
create function private.assert_management_dates(e public.events) returns void
language plpgsql set search_path='' as $$
begin
  if (e.registration_deadline is not null and e.registration_deadline<=pg_catalog.clock_timestamp()) or
    (e.exchange_at is not null and e.exchange_at<=pg_catalog.clock_timestamp()) or
    (e.exchange_date is not null and e.exchange_time is null and e.exchange_date<(pg_catalog.clock_timestamp() at time zone e.timezone)::date) then
    raise exception using errcode='22023',message='Correct or remove expired dates and deadlines';
  end if;
end $$;

create function public.event_workspace(p_event_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); measured_at timestamptz:=pg_catalog.statement_timestamp(); result jsonb;
begin
  if actor is null or auth.role() is distinct from 'authenticated' or not exists(
    select 1 from public.profiles where id=actor and account_status='active') then
    raise exception using errcode='42501',message='Active account required';
  end if;
  select coalesce(pg_catalog.jsonb_agg(row_data order by created_at desc,id),'[]'::jsonb) into result from (
    select e.id,e.created_at,private.event_summary(e)||pg_catalog.jsonb_build_object(
      'viewer_is_organiser',e.organiser_id=actor,
      'viewer_is_participant',coalesce(m.is_participant and m.membership_status='accepted' and m.approval_status in ('not_required','approved'),false),
      'occupied_places',seats.value,'available_places',e.participant_limit-seats.value,
      'server_now',measured_at,'registration_availability',private.registration_availability(e,seats.value,measured_at),
      'cancelled_at',e.cancelled_at)||case when e.organiser_id=actor then pg_catalog.jsonb_build_object('cancellation_reason',e.cancellation_reason) else '{}'::jsonb end as row_data
    from public.events e left join public.event_members m on m.event_id=e.id and m.user_id=actor
    cross join lateral (select private.occupied_event_places(e.id) as value) seats
    where (p_event_id is null or e.id=p_event_id) and (e.organiser_id=actor or
      (e.status<>'draft' and m.is_participant and m.membership_status='accepted' and m.approval_status in ('not_required','approved')))
  ) authorised;
  return result;
end $$;

create function public.event_members_safe(p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
  if actor is null or auth.role() is distinct from 'authenticated' or not exists(
    select 1 from public.profiles where id=actor and account_status='active') then
    raise exception using errcode='42501',message='Active account required';
  end if;
  if not exists(select 1 from public.events where id=p_event_id and organiser_id=actor) then
    raise exception using errcode='P0002',message='Event unavailable';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',m.id,'display_name',m.display_name,
    'is_organiser',m.is_organiser,'is_participant',m.is_participant,'membership_status',m.membership_status,
    'approval_status',m.approval_status,'joined_at',m.joined_at,'accepted_at',m.accepted_at)
    order by m.is_organiser desc,m.joined_at,m.id),'[]'::jsonb) into result from public.event_members m where m.event_id=p_event_id;
  return result;
end $$;

create function public.update_published_event(p_event_id uuid,p_expected_version integer,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare actor uuid:=auth.uid(); current_event public.events; candidate public.events; seats integer;
begin
  if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active account required'; end if;
  perform 1 from public.profiles where id=actor and account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Active account required'; end if;
  select * into current_event from public.events where id=p_event_id and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Event unavailable'; end if;
  if current_event.status not in ('registration_open','registration_closed') then raise exception using errcode='55000',message='Only pre-draw published events can be edited'; end if;
  if p_expected_version is null or p_expected_version<>current_event.version then raise exception using errcode='40001',message='Event version conflict'; end if;
  candidate:=private.wizard_candidate(current_event,p_patch);
  perform private.assert_management_dates(candidate);
  seats:=private.occupied_event_places(current_event.id) + candidate.organiser_participates::integer-current_event.organiser_participates::integer;
  if seats>candidate.participant_limit then raise exception using errcode='22023',message='Capacity would be exceeded'; end if;
  if private.event_summary(candidate)=private.event_summary(current_event) then return private.event_summary(current_event); end if;
  update public.events set name=candidate.name,description=candidate.description,theme=candidate.theme,
    exchange_date=candidate.exchange_date,exchange_time=candidate.exchange_time,exchange_at=candidate.exchange_at,
    timezone=candidate.timezone,exchange_type=candidate.exchange_type,location=candidate.location,
    budget_type=candidate.budget_type,budget_min=candidate.budget_min,budget_max=candidate.budget_max,currency=candidate.currency,
    registration_mode=candidate.registration_mode,participant_limit=candidate.participant_limit,
    organiser_participates=candidate.organiser_participates,registration_deadline=candidate.registration_deadline,
    anonymous_chat_enabled=candidate.anonymous_chat_enabled,identity_reveal_enabled=candidate.identity_reveal_enabled,instructions=candidate.instructions,
    version=current_event.version+1 where id=current_event.id returning * into candidate;
  if candidate.organiser_participates<>current_event.organiser_participates then
    update public.event_members set is_participant=candidate.organiser_participates
      where event_id=candidate.id and user_id=actor and is_organiser;
  end if;
  return private.event_summary(candidate);
exception when data_exception or not_null_violation or check_violation then
  raise exception using errcode='22023',message='Invalid published event configuration';
end $$;

-- A single protected last-operation receipt, not a full audit log. Exact retries
-- require action, prior/result versions and matching normalized reason hash.
create function public.manage_event_registration(p_event_id uuid,p_expected_version integer,p_action text,p_reason text default null) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare actor uuid:=auth.uid(); e public.events; next_status public.event_status; reason text:=nullif(pg_catalog.btrim(p_reason),''); signature text; receipt jsonb;
begin
  if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active account required'; end if;
  perform 1 from public.profiles where id=actor and account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Active account required'; end if;
  select * into e from public.events where id=p_event_id and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Event unavailable'; end if;
  if p_action is null or p_action not in ('close','reopen','cancel') or
    (p_action<>'cancel' and p_reason is not null) or
    (reason is not null and (pg_catalog.char_length(reason)>1000 or pg_catalog.translate(reason,E'\n\r\t','') ~ '[[:cntrl:]]')) then
    raise exception using errcode='22023',message='Invalid management request';
  end if;
  signature:=pg_catalog.encode(extensions.digest(pg_catalog.convert_to(coalesce(reason,''),'UTF8'),'sha256'),'hex');
  receipt:=pg_catalog.jsonb_build_object('action',p_action,'expected_version',p_expected_version,'version',e.version,'hash',signature);
  if p_expected_version is not null and e.version::bigint=p_expected_version::bigint+1 and e.management_receipt=receipt then
    return private.event_summary(e);
  end if;
  if p_expected_version is null or p_expected_version<>e.version then raise exception using errcode='40001',message='Event version conflict'; end if;
  if p_action='close' and e.status='registration_open' then next_status:='registration_closed';
  elsif p_action='reopen' and e.status='registration_closed' then
    e:=private.wizard_candidate(e,'{}'::jsonb);
    perform private.assert_management_dates(e);
    next_status:='registration_open';
  elsif p_action='cancel' and e.status in ('draft','registration_open','registration_closed') then
    if e.status<>'draft' and reason is null then raise exception using errcode='22023',message='Published cancellation reason required'; end if;
    next_status:='cancelled';
  else raise exception using errcode='55000',message='Transition unavailable in this lifecycle state'; end if;
  update public.events set status=next_status,version=e.version+1,
    cancelled_at=case when p_action='cancel' then pg_catalog.clock_timestamp() else cancelled_at end,
    cancellation_reason=case when p_action='cancel' then reason else cancellation_reason end,
    management_receipt=receipt||pg_catalog.jsonb_build_object('version',e.version+1)
    where id=e.id returning * into e;
  return private.event_summary(e);
exception when data_exception or not_null_violation or check_violation then
  raise exception using errcode='22023',message='Invalid event management request';
end $$;

alter function private.occupied_event_places(uuid) owner to postgres;
alter function private.registration_availability(public.events,integer,timestamptz) owner to postgres;
alter function private.assert_management_dates(public.events) owner to postgres;
alter function public.event_workspace(uuid) owner to postgres;
alter function public.event_members_safe(uuid) owner to postgres;
alter function public.update_published_event(uuid,integer,jsonb) owner to postgres;
alter function public.manage_event_registration(uuid,integer,text,text) owner to postgres;
revoke all on function private.occupied_event_places(uuid),private.registration_availability(public.events,integer,timestamptz),
  private.assert_management_dates(public.events),public.event_workspace(uuid),public.event_members_safe(uuid),
  public.update_published_event(uuid,integer,jsonb),public.manage_event_registration(uuid,integer,text,text)
  from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.event_workspace(uuid),public.event_members_safe(uuid),public.update_published_event(uuid,integer,jsonb),
  public.manage_event_registration(uuid,integer,text,text) to authenticated;
