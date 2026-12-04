-- Task 3.1: shared event foundation only; no registration/lifecycle operations.
-- Defaults inspected locally: postgres/public table defaults are owner-only.
create type public.event_theme as enum ('christmas', 'classic');
create type public.event_status as enum ('draft','registration_open','registration_closed','draw_completed','exchange_in_progress','completed','archived','cancelled');
create type public.budget_type as enum ('fixed','range','maximum','none');
create type public.registration_mode as enum ('open','approval_required');
create type public.exchange_type as enum ('physical','virtual');
create type public.membership_status as enum ('accepted','withdrawn','removed');
create type public.approval_status as enum ('not_required','pending','approved','rejected');
revoke all on type public.event_theme, public.event_status, public.budget_type,
  public.registration_mode, public.exchange_type, public.membership_status,
  public.approval_status from public, anon, authenticated, service_role;
grant usage on type public.event_theme, public.event_status, public.budget_type,
  public.registration_mode, public.exchange_type, public.membership_status,
  public.approval_status to authenticated, service_role;

create table public.events (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  organiser_id uuid not null references public.profiles(id) on delete restrict,
  name text,
  description text,
  theme public.event_theme not null default 'classic',
  cover_image_path text,
  status public.event_status not null default 'draft',
  exchange_at timestamptz,
  registration_deadline timestamptz,
  timezone text,
  location text,
  exchange_type public.exchange_type,
  budget_type public.budget_type not null default 'none',
  budget_min numeric(14,2),
  budget_max numeric(14,2),
  currency text,
  registration_mode public.registration_mode not null default 'open',
  participant_limit integer not null default 50,
  organiser_participates boolean not null default false,
  anonymous_chat_enabled boolean not null default true,
  identity_reveal_enabled boolean not null default false,
  identity_revealed_at timestamptz,
  instructions text,
  version integer not null default 1,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  archived_at timestamptz,
  -- Actor + operation(create) + key; original normalized configuration hash.
  creation_key uuid not null,
  creation_request_hash bytea not null,
  constraint events_creation_unique unique (organiser_id, creation_key),
  constraint events_hash_valid check (pg_catalog.octet_length(creation_request_hash)=32),
  constraint events_name_valid check (name is null or (pg_catalog.char_length(name)<=100 and pg_catalog.char_length(pg_catalog.btrim(name))>=3 and name !~ '[[:cntrl:]]')),
  constraint events_description_valid check (description is null or pg_catalog.char_length(description)<=1000),
  constraint events_cover_valid check (cover_image_path is null or (pg_catalog.char_length(cover_image_path) between 1 and 1024 and pg_catalog.btrim(cover_image_path)<>'' and cover_image_path !~ '[[:cntrl:]]')),
  constraint events_timezone_length check (timezone is null or pg_catalog.char_length(timezone) between 1 and 100),
  constraint events_location_valid check (location is null or pg_catalog.char_length(location)<=500),
  constraint events_instructions_valid check (instructions is null or pg_catalog.char_length(instructions)<=2000),
  constraint events_capacity_valid check (participant_limit between 3 and 50),
  constraint events_version_valid check (version>=1),
  constraint events_currency_format check (currency is null or currency ~ '^[A-Z]{3}$'),
  constraint events_amounts_valid check (
    (budget_min is null or (budget_min>=0 and budget_min<>'NaN'::numeric)) and
    (budget_max is null or (budget_max>0 and budget_max<>'NaN'::numeric)) and
    (budget_min is null or budget_max is null or budget_min<=budget_max)),
  constraint events_budget_shape check (
    (budget_type='none' and budget_min is null and budget_max is null and currency is null) or
    (budget_type in ('fixed','maximum') and budget_min is null) or budget_type='range'),
  constraint events_dates_valid check (
    (exchange_at is null or pg_catalog.isfinite(exchange_at)) and
    (registration_deadline is null or pg_catalog.isfinite(registration_deadline)) and
    (exchange_at is null or registration_deadline is null or registration_deadline<=exchange_at)),
  -- Cancelled drafts can remain incomplete. Future publication must ALSO check
  -- deadlines against its current clock and implement the lifecycle transition.
  constraint events_complete_non_draft check (status in ('draft','cancelled') or (
    name is not null and exchange_at is not null and registration_deadline is not null and
    timezone is not null and exchange_type is not null and
    (budget_type='none' or (currency in ('NGN','USD','GBP','EUR') and currency is not null and budget_max is not null and (budget_type<>'range' or budget_min is not null))))),
  constraint events_archive_consistent check ((status='archived')=(archived_at is not null)),
  constraint events_reveal_consistent check (identity_revealed_at is null or (identity_reveal_enabled and status in ('exchange_in_progress','completed','archived','cancelled'))),
  constraint events_audit_valid check (pg_catalog.isfinite(created_at) and pg_catalog.isfinite(updated_at) and updated_at>=created_at and
    (archived_at is null or (pg_catalog.isfinite(archived_at) and archived_at>=created_at)) and
    (identity_revealed_at is null or (pg_catalog.isfinite(identity_revealed_at) and identity_revealed_at>=created_at)))
);

create table public.event_members (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  is_organiser boolean not null default false,
  is_participant boolean not null default true,
  display_name text,
  membership_status public.membership_status not null default 'accepted',
  approval_status public.approval_status not null default 'not_required',
  accepted_at timestamptz not null default pg_catalog.now(),
  approved_at timestamptz,
  joined_at timestamptz not null default pg_catalog.now(),
  removed_at timestamptz,
  removal_reason text,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint event_members_event_user_unique unique(event_id,user_id),
  constraint event_members_event_id_unique unique(event_id,id),
  constraint event_members_role_valid check (is_organiser or is_participant),
  constraint event_members_organiser_state check (not is_organiser or (membership_status='accepted' and approval_status='not_required')),
  constraint event_members_name_valid check (display_name is null or (pg_catalog.char_length(display_name) between 1 and 200 and pg_catalog.btrim(display_name)<>'' and display_name !~ '[[:cntrl:]]')),
  constraint event_members_approval_consistent check ((approval_status='approved')=(approved_at is not null)),
  constraint event_members_removal_consistent check (
    (membership_status='removed' and removed_at is not null and removal_reason is not null and pg_catalog.char_length(pg_catalog.btrim(removal_reason)) between 1 and 1000) or
    (membership_status<>'removed' and removed_at is null and removal_reason is null)),
  constraint event_members_times_valid check (pg_catalog.isfinite(accepted_at) and pg_catalog.isfinite(joined_at) and
    pg_catalog.isfinite(created_at) and pg_catalog.isfinite(updated_at) and updated_at>=created_at and
    (approved_at is null or (pg_catalog.isfinite(approved_at) and approved_at>=accepted_at)) and
    (removed_at is null or (pg_catalog.isfinite(removed_at) and removed_at>=accepted_at)))
);
-- Unique (organiser_id,creation_key) also serves events-by-organiser. Unique
-- (event_id,user_id) serves event roster/FK lookups; no duplicate event index.
create index event_members_user_idx on public.event_members(user_id,event_id);
create unique index event_members_one_organiser_idx on public.event_members(event_id) where is_organiser;

revoke all on public.events, public.event_members from public, anon, authenticated, service_role;
grant select (id,organiser_id,name,description,theme,cover_image_path,status,exchange_at,
  registration_deadline,timezone,location,exchange_type,budget_type,budget_min,budget_max,currency,
  registration_mode,participant_limit,organiser_participates,anonymous_chat_enabled,
  identity_reveal_enabled,identity_revealed_at,instructions,version,created_at,updated_at,archived_at)
  on public.events to authenticated;
grant select (id,event_id,user_id,is_organiser,is_participant,display_name,membership_status,
  approval_status,accepted_at,approved_at,joined_at,removed_at,created_at,updated_at)
  on public.event_members to authenticated;
-- Read-only trusted inspection; even service_role cannot bypass the operation
-- boundary with raw writes. Maintenance/fixture removal uses scoped owner SQL.
grant select on public.events, public.event_members to service_role;
alter table public.events enable row level security;
alter table public.event_members enable row level security;

create function private.validate_event_record() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.timezone is not null and not exists(select 1 from pg_catalog.pg_timezone_names tz where tz.name=new.timezone) then
    raise exception using errcode='23514', message='Invalid event timezone', constraint='events_timezone_valid';
  end if;
  if tg_op='INSERT' and (new.status<>'draft' or new.version<>1 or new.identity_revealed_at is not null or new.archived_at is not null) then
    raise exception using errcode='23514', message='New events must start as version-one drafts';
  end if;
  if tg_op='UPDATE' and (new.created_at is distinct from old.created_at or new.creation_key is distinct from old.creation_key or new.creation_request_hash is distinct from old.creation_request_hash) then
    raise exception using errcode='23514', message='Creation metadata is immutable';
  end if;
  return new;
end $$;
create trigger events_validate before insert or update on public.events for each row execute function private.validate_event_record();
create trigger events_updated_at before update on public.events for each row execute function private.set_updated_at();
create trigger event_members_updated_at before update on public.event_members for each row execute function private.set_updated_at();

-- Lock parents before any trusted membership write. Future public operations
-- must take this lock FIRST, check expected version and increment once/operation.
create function private.lock_membership_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare old_id uuid; new_id uuid;
begin
  if tg_op<>'INSERT' then old_id:=old.event_id; end if;
  if tg_op<>'DELETE' then new_id:=new.event_id; end if;
  perform e.id from public.events e where e.id in (old_id,new_id) order by e.id for update;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger event_members_lock_parent before insert or update or delete on public.event_members for each row execute function private.lock_membership_event();

create function private.assert_event_consistency() returns trigger
language plpgsql security definer set search_path='' as $$
declare target_id uuid; targets uuid[]; parent public.events; owner_member public.event_members; seats bigint;
begin
  -- Moving a membership checks BOTH old and new parents; deletion cascade
  -- skips parents which no longer exist. Checks run on the final transaction.
  if tg_table_name='events' then targets:=array[new.id];
  elsif tg_op='INSERT' then targets:=array[new.event_id];
  elsif tg_op='DELETE' then targets:=array[old.event_id];
  else targets:=array[old.event_id,new.event_id]; end if;
  for target_id in select distinct x from pg_catalog.unnest(targets) x loop
    select * into parent from public.events e where e.id=target_id;
    if not found then continue; end if;
    select * into owner_member from public.event_members m where m.event_id=target_id and m.user_id=parent.organiser_id;
    if not found or not owner_member.is_organiser or owner_member.membership_status<>'accepted' or
      owner_member.approval_status<>'not_required' or owner_member.is_participant<>parent.organiser_participates then
      raise exception using errcode='23514', message='Event organiser membership is inconsistent', constraint='events_organiser_membership_consistent';
    end if;
    select count(*) into seats from public.event_members m where m.event_id=target_id and m.is_participant
      and m.membership_status='accepted' and m.approval_status in ('not_required','approved');
    if seats>parent.participant_limit then
      raise exception using errcode='23514', message='Event participant capacity exceeded', constraint='events_capacity_reserved';
    end if;
  end loop;
  return null;
end $$;
create constraint trigger events_consistency after insert or update on public.events deferrable initially deferred for each row execute function private.assert_event_consistency();
create constraint trigger event_members_consistency after insert or update or delete on public.event_members deferrable initially deferred for each row execute function private.assert_event_consistency();

-- Helpers bypass recursive table RLS but always derive the caller from Auth.
-- No schema USAGE for authenticated: stored policy OIDs can call these; clients
-- cannot resolve private helper names or access private REST schemas.
create function private.event_is_owned(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p join public.events e on e.organiser_id=p.id
    where p.id=(select auth.uid()) and p.account_status='active' and e.id=target)
$$;
create function private.event_is_readable(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p join public.events e on e.id=target
    where p.id=(select auth.uid()) and p.account_status='active' and
    (e.organiser_id=p.id or (e.status<>'draft' and exists(select 1 from public.event_members m
      where m.event_id=e.id and m.user_id=p.id and m.is_participant and m.membership_status='accepted' and m.approval_status in ('not_required','approved')))))
$$;
create function private.event_member_is_readable(target uuid, member_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_status='active'
    and (member_user=p.id or exists(select 1 from public.events e where e.id=target and e.organiser_id=p.id)))
$$;
create policy events_read_authorised on public.events for select to authenticated using(private.event_is_readable(id));
create policy event_members_read_authorised on public.event_members for select to authenticated using(private.event_member_is_readable(event_id,user_id));

create function public.create_draft_event(p_creation_key uuid, p_config jsonb default '{}'::jsonb)
returns table(event_id uuid,organiser_membership_id uuid,version integer,status public.event_status)
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare actor uuid:=auth.uid(); input jsonb:=coalesce(p_config,'{}'::jsonb); item record;
  candidate public.events; signature bytea; existing public.events; result_id uuid;
begin
  if actor is null or auth.role() is distinct from 'authenticated' then
    raise exception using errcode='42501',message='Authenticated active account required';
  end if;
  perform 1 from public.profiles p where p.id=actor and p.account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Authenticated active account required'; end if;
  if p_creation_key is null or pg_catalog.jsonb_typeof(input)<>'object' then
    raise exception using errcode='22023',message='A creation key and draft configuration object are required';
  end if;
  for item in select key,value from pg_catalog.jsonb_each(input) loop
    if item.key not in ('name','description','theme','cover_image_path','exchange_at','registration_deadline','timezone','location','exchange_type',
      'budget_type','budget_min','budget_max','currency','registration_mode','participant_limit','organiser_participates','anonymous_chat_enabled','identity_reveal_enabled','instructions') then
      raise exception using errcode='22023',message='Unexpected draft configuration field';
    end if;
    if item.value='null'::jsonb then
      if item.key in ('theme','budget_type','registration_mode','participant_limit','organiser_participates','anonymous_chat_enabled','identity_reveal_enabled') then
        raise exception using errcode='22023',message='Invalid draft configuration';
      end if;
      continue;
    end if;
    if pg_catalog.jsonb_typeof(item.value) <> (case when item.key in ('budget_min','budget_max','participant_limit') then 'number'
      when item.key in ('organiser_participates','anonymous_chat_enabled','identity_reveal_enabled') then 'boolean' else 'string' end) then
      raise exception using errcode='22023',message='Invalid draft configuration value type';
    end if;
    if item.key in ('budget_min','budget_max') and pg_catalog.scale((input->>item.key)::numeric)>2 then
      raise exception using errcode='22023',message='Amounts support at most two decimal places';
    end if;
    if item.key in ('exchange_at','registration_deadline') and (input->>item.key) !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?([Zz]|[+-]\d{2}:\d{2})$' then
      raise exception using errcode='22023',message='Dates require ISO 8601 timestamps with an explicit offset';
    end if;
  end loop;
  select * into candidate from pg_catalog.jsonb_populate_record(null::public.events,input);
  candidate.name:=nullif(pg_catalog.btrim(candidate.name),'');
  candidate.description:=nullif(pg_catalog.btrim(candidate.description),'');
  candidate.location:=nullif(pg_catalog.btrim(candidate.location),'');
  candidate.instructions:=nullif(pg_catalog.btrim(candidate.instructions),'');
  candidate.theme:=coalesce(candidate.theme,'classic');
  candidate.budget_type:=coalesce(candidate.budget_type,'none');
  candidate.registration_mode:=coalesce(candidate.registration_mode,'open');
  candidate.participant_limit:=coalesce(candidate.participant_limit,50);
  candidate.organiser_participates:=coalesce(candidate.organiser_participates,false);
  candidate.anonymous_chat_enabled:=coalesce(candidate.anonymous_chat_enabled,true);
  candidate.identity_reveal_enabled:=coalesce(candidate.identity_reveal_enabled,false);
  signature:=extensions.digest(pg_catalog.convert_to((pg_catalog.to_jsonb(candidate)-array['id','organiser_id','status','identity_revealed_at','version','created_at','updated_at','archived_at','creation_key','creation_request_hash'])::text,'UTF8'),'sha256');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('anygift:create:'||actor::text||':'||p_creation_key::text,0));
  select * into existing from public.events e where e.organiser_id=actor and e.creation_key=p_creation_key;
  if found then
    if existing.creation_request_hash<>signature then raise exception using errcode='23505',message='Creation key already used with different configuration'; end if;
    result_id:=existing.id;
  else
    insert into public.events(organiser_id,name,description,theme,cover_image_path,exchange_at,registration_deadline,timezone,location,exchange_type,
      budget_type,budget_min,budget_max,currency,registration_mode,participant_limit,organiser_participates,anonymous_chat_enabled,identity_reveal_enabled,instructions,creation_key,creation_request_hash)
    values(actor,candidate.name,candidate.description,candidate.theme,candidate.cover_image_path,candidate.exchange_at,candidate.registration_deadline,candidate.timezone,candidate.location,candidate.exchange_type,
      candidate.budget_type,candidate.budget_min,candidate.budget_max,candidate.currency,candidate.registration_mode,candidate.participant_limit,candidate.organiser_participates,candidate.anonymous_chat_enabled,candidate.identity_reveal_enabled,candidate.instructions,p_creation_key,signature)
    returning id into result_id;
    insert into public.event_members(event_id,user_id,is_organiser,is_participant,display_name)
      select result_id,actor,true,candidate.organiser_participates,p.full_name from public.profiles p where p.id=actor;
  end if;
  return query select e.id,m.id,e.version,e.status from public.events e join public.event_members m on m.event_id=e.id and m.is_organiser where e.id=result_id;
exception when invalid_text_representation or numeric_value_out_of_range or not_null_violation or check_violation or datetime_field_overflow then
  raise exception using errcode='22023',message='Invalid draft event configuration';
end $$;

create function public.event_members_for_organiser(p_event_id uuid) returns setof public.event_members
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.event_is_owned(p_event_id) then raise exception using errcode='42501',message='Active event organiser required'; end if;
  return query select m.* from public.event_members m where m.event_id=p_event_id order by m.joined_at,m.id;
end $$;

revoke all on function private.validate_event_record(), private.lock_membership_event(), private.assert_event_consistency(),
  private.event_is_owned(uuid), private.event_is_readable(uuid), private.event_member_is_readable(uuid,uuid),
  public.create_draft_event(uuid,jsonb), public.event_members_for_organiser(uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function private.event_is_owned(uuid),private.event_is_readable(uuid),private.event_member_is_readable(uuid,uuid),
  public.create_draft_event(uuid,jsonb), public.event_members_for_organiser(uuid) to authenticated;
-- All functions/tables are created by the local postgres migration owner.
-- No schema USAGE on private or raw write privilege is added for API roles.
