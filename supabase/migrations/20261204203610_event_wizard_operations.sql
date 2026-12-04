-- Task 3.2: optional calendar intent, owner-only draft editing and publication.
-- Do not edit the applied v1 creation function or its idempotency projection.
alter table public.events add column exchange_date date,
  add column exchange_time time without time zone,
  add column published_at timestamptz;
do $$ begin
  if exists(select 1 from public.events where exchange_at is not null and timezone is null) then
    raise exception 'Resolve legacy event timezone before applying calendar refinement';
  end if;
end $$;
update public.events set exchange_date=(exchange_at at time zone timezone)::date,
  exchange_time=(exchange_at at time zone timezone)::time where exchange_at is not null;

-- Compatibility for existing timestamp-based creation callers. New wizard
-- callers supply explicit date/time intent; NULL time never means midnight.
create function private.event_calendar_intent() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.exchange_at is not null and new.timezone is not null and new.exchange_date is null and new.exchange_time is null then
    new.exchange_date:=(new.exchange_at at time zone new.timezone)::date;
    new.exchange_time:=(new.exchange_at at time zone new.timezone)::time;
  end if;
  return new;
end $$;
create trigger events_calendar before insert or update on public.events for each row execute function private.event_calendar_intent();
alter table public.events drop constraint events_complete_non_draft;
alter table public.events add constraint events_complete_non_draft check (status in ('draft','cancelled') or (
  name is not null and timezone is not null and exchange_type is not null and
  (budget_type='none' or (currency in ('NGN','USD','GBP','EUR') and currency is not null and budget_max is not null and (budget_type<>'range' or budget_min is not null))))),
  add constraint events_calendar_valid check (
    (exchange_date is null and exchange_time is null and exchange_at is null) or
    (exchange_date is not null and pg_catalog.isfinite(exchange_date) and timezone is not null and
      ((exchange_time is null and exchange_at is null) or
       (exchange_time is not null and exchange_time<'24:00'::time and exchange_at is not null and
        exchange_date+exchange_time=exchange_at at time zone timezone)))),
  add constraint events_calendar_deadline check (exchange_date is null or registration_deadline is null or
    (registration_deadline at time zone timezone)::date<=exchange_date),
  add constraint events_published_at_valid check (published_at is null or
    (status<>'draft' and pg_catalog.isfinite(published_at) and published_at>=created_at));
grant select(exchange_date,exchange_time,published_at) on public.events to authenticated;

create function private.event_summary(e public.events) returns jsonb
language sql stable set search_path='' as $$
  select pg_catalog.jsonb_build_object(
    'id',e.id,'name',e.name,'description',e.description,'theme',e.theme,'status',e.status,
    'exchange_date',e.exchange_date,'exchange_time',e.exchange_time,'exchange_at',e.exchange_at,
    'timezone',e.timezone,'exchange_type',e.exchange_type,'location',e.location,
    'budget_type',e.budget_type,'budget_min',e.budget_min::text,'budget_max',e.budget_max::text,'currency',e.currency,
    'registration_mode',e.registration_mode,'participant_limit',e.participant_limit,
    'organiser_participates',e.organiser_participates,'registration_deadline',e.registration_deadline,
    'anonymous_chat_enabled',e.anonymous_chat_enabled,'identity_reveal_enabled',e.identity_reveal_enabled,
    'instructions',e.instructions,'version',e.version,'created_at',e.created_at,'updated_at',e.updated_at,'published_at',e.published_at)
$$;

create function public.owned_event_summaries(p_event_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
  if actor is null or auth.role() is distinct from 'authenticated' or not exists(
    select 1 from public.profiles where id=actor and account_status='active') then
    raise exception using errcode='42501',message='Active account required';
  end if;
  select coalesce(pg_catalog.jsonb_agg(private.event_summary(e) order by e.created_at desc,e.id),'[]'::jsonb) into result
    from public.events e where e.organiser_id=actor and (p_event_id is null or e.id=p_event_id);
  return result;
end $$;

-- Validate BEFORE jsonb_populate_record applies numeric(14,2) rounding.
create function private.wizard_candidate(current_event public.events, patch jsonb) returns public.events
language plpgsql set search_path='' set timezone='UTC' as $$
declare item record; result public.events; kind text;
begin
  if patch is null or pg_catalog.jsonb_typeof(patch)<>'object' then
    raise exception using errcode='22023',message='Configuration object required';
  end if;
  for item in select key,value from pg_catalog.jsonb_each(patch) loop
    if item.key not in ('name','description','theme','exchange_date','exchange_time','exchange_at','registration_deadline','timezone','location','exchange_type',
      'budget_type','budget_min','budget_max','currency','registration_mode','participant_limit','organiser_participates','anonymous_chat_enabled','identity_reveal_enabled','instructions') then
      raise exception using errcode='22023',message='Unexpected configuration field';
    end if;
    if item.value='null'::jsonb then
      if item.key in ('name','timezone','exchange_type','theme','budget_type','registration_mode','participant_limit','organiser_participates','anonymous_chat_enabled','identity_reveal_enabled') then
        raise exception using errcode='22023',message='Required configuration field';
      end if;
      continue;
    end if;
    kind:=case when item.key='participant_limit' then 'number'
      when item.key in ('organiser_participates','anonymous_chat_enabled','identity_reveal_enabled') then 'boolean' else 'string' end;
    if pg_catalog.jsonb_typeof(item.value)<>kind then raise exception using errcode='22023',message='Invalid configuration type'; end if;
    if item.key in ('budget_min','budget_max') and (patch->>item.key)!~ '^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$' then
      raise exception using errcode='22023',message='Invalid exact decimal amount';
    end if;
    if item.key='participant_limit' and (patch->>item.key)!~ '^[0-9]+$' then raise exception using errcode='22023',message='Integer capacity required'; end if;
    if item.key in ('exchange_at','registration_deadline') and (patch->>item.key)!~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?([Zz]|[+-]\d{2}:\d{2})$' then
      raise exception using errcode='22023',message='Explicit timestamp offset required';
    end if;
    if item.key='exchange_date' and (patch->>item.key)!~ '^\d{4}-\d{2}-\d{2}$' then raise exception using errcode='22023',message='ISO calendar date required'; end if;
    if item.key='exchange_time' and (patch->>item.key)!~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9](\.\d{1,6})?)?$' then raise exception using errcode='22023',message='Local exchange time required'; end if;
  end loop;
  select * into result from pg_catalog.jsonb_populate_record(current_event,patch);
  result.name:=nullif(pg_catalog.btrim(result.name),'');
  result.description:=nullif(pg_catalog.btrim(result.description),'');
  result.location:=nullif(pg_catalog.btrim(result.location),'');
  result.instructions:=nullif(pg_catalog.btrim(result.instructions),'');
  if result.name is null or result.timezone is null or result.exchange_type is null or
    result.timezone!~ '^(UTC|[A-Za-z_]+/[A-Za-z0-9_+./-]+)$' or
    not exists(select 1 from pg_catalog.pg_timezone_names where name=result.timezone) then
    raise exception using errcode='22023',message='Name, IANA timezone and exchange type required';
  end if;
  if result.budget_type<>'none' and (result.currency is null or result.currency not in ('NGN','USD','GBP','EUR') or result.budget_max is null or
    (result.budget_type='range' and result.budget_min is null)) then
    raise exception using errcode='22023',message='Complete supported budget required';
  end if;
  -- Table checks enforce lengths, amounts, calendar/instant equality and capacity.
  return result;
end $$;

create function public.update_draft_event(p_event_id uuid,p_expected_version integer,p_patch jsonb) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare actor uuid:=auth.uid(); current_event public.events; candidate public.events;
begin
  if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active account required'; end if;
  perform 1 from public.profiles where id=actor and account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Active account required'; end if;
  select * into current_event from public.events where id=p_event_id and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Event unavailable'; end if;
  if current_event.status<>'draft' then raise exception using errcode='55000',message='Only drafts can be edited'; end if;
  if p_expected_version is null or current_event.version<>p_expected_version then raise exception using errcode='40001',message='Event version conflict'; end if;
  candidate:=private.wizard_candidate(current_event,p_patch);
  if private.event_summary(candidate)=private.event_summary(current_event) then return private.event_summary(current_event); end if;
  update public.events set name=candidate.name,description=candidate.description,theme=candidate.theme,
    exchange_date=candidate.exchange_date,exchange_time=candidate.exchange_time,exchange_at=candidate.exchange_at,
    timezone=candidate.timezone,exchange_type=candidate.exchange_type,location=candidate.location,
    budget_type=candidate.budget_type,budget_min=candidate.budget_min,budget_max=candidate.budget_max,currency=candidate.currency,
    registration_mode=candidate.registration_mode,participant_limit=candidate.participant_limit,
    organiser_participates=candidate.organiser_participates,registration_deadline=candidate.registration_deadline,
    anonymous_chat_enabled=candidate.anonymous_chat_enabled,identity_reveal_enabled=candidate.identity_reveal_enabled,instructions=candidate.instructions,
    version=current_event.version+1 where id=current_event.id returning * into candidate;
  if current_event.organiser_participates<>candidate.organiser_participates then
    update public.event_members set is_participant=candidate.organiser_participates
      where event_id=candidate.id and user_id=actor and is_organiser;
  end if;
  return private.event_summary(candidate);
exception when data_exception or not_null_violation or check_violation then
  raise exception using errcode='22023',message='Invalid draft configuration';
end $$;

create function public.publish_draft_event(p_event_id uuid,p_expected_version integer) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare actor uuid:=auth.uid(); e public.events; seats bigint;
begin
  if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active account required'; end if;
  perform 1 from public.profiles where id=actor and account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Active account required'; end if;
  select * into e from public.events where id=p_event_id and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Event unavailable'; end if;
  -- Only the immediately successful transition may be retried with its old version.
  if e.status='registration_open' and p_expected_version is not null and e.version=p_expected_version+1 then return private.event_summary(e); end if;
  if e.status<>'draft' then raise exception using errcode='55000',message='Event is no longer a draft'; end if;
  if p_expected_version is null or e.version<>p_expected_version then raise exception using errcode='40001',message='Event version conflict'; end if;
  e:=private.wizard_candidate(e,'{}'::jsonb);
  if (e.registration_deadline is not null and e.registration_deadline<=pg_catalog.clock_timestamp()) or
     (e.exchange_at is not null and e.exchange_at<=pg_catalog.clock_timestamp()) or
     (e.exchange_date is not null and e.exchange_time is null and e.exchange_date<(pg_catalog.clock_timestamp() at time zone e.timezone)::date) then
    raise exception using errcode='22023',message='Correct past exchange dates or registration deadlines before publishing';
  end if;
  if not exists(select 1 from public.event_members m where m.event_id=e.id and m.user_id=actor and m.is_organiser
    and m.is_participant=e.organiser_participates and m.membership_status='accepted' and m.approval_status='not_required') then
    raise exception using errcode='22023',message='Organiser membership inconsistent';
  end if;
  select count(*) into seats from public.event_members m where m.event_id=e.id and m.is_participant and m.membership_status='accepted' and m.approval_status in ('not_required','approved');
  if seats>e.participant_limit then raise exception using errcode='22023',message='Capacity exceeded'; end if;
  update public.events set status='registration_open',version=e.version+1,published_at=pg_catalog.clock_timestamp() where id=e.id returning * into e;
  return private.event_summary(e);
exception when data_exception or not_null_violation or check_violation then
  raise exception using errcode='22023',message='Invalid publication configuration';
end $$;

alter function private.event_calendar_intent() owner to postgres;
alter function private.event_summary(public.events) owner to postgres;
alter function private.wizard_candidate(public.events,jsonb) owner to postgres;
alter function public.owned_event_summaries(uuid) owner to postgres;
alter function public.update_draft_event(uuid,integer,jsonb) owner to postgres;
alter function public.publish_draft_event(uuid,integer) owner to postgres;
revoke all on function private.event_calendar_intent(),private.event_summary(public.events),private.wizard_candidate(public.events,jsonb),
  public.owned_event_summaries(uuid),public.update_draft_event(uuid,integer,jsonb),public.publish_draft_event(uuid,integer)
  from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.owned_event_summaries(uuid),public.update_draft_event(uuid,integer,jsonb),public.publish_draft_event(uuid,integer) to authenticated;
