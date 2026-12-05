-- Task 3.4. No claiming, memberships, delivery queue or business-table write grants.
create type public.invitation_type as enum ('general','individual');
create type public.invitation_status as enum ('active','revoked','expired','claimed','declined');
create type public.invitation_delivery as enum ('copy','manual_whatsapp','manual_email');

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  invitation_type public.invitation_type not null,
  invitee_name text,
  invitee_phone text,
  invitee_email text,
  token_hash bytea not null unique check (octet_length(token_hash)=32),
  delivery_channel public.invitation_delivery not null default 'copy',
  status public.invitation_status not null default 'active',
  expires_at timestamptz not null,
  claimed_by uuid references public.profiles(id) on delete restrict,
  claimed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  version integer not null default 1 check (version>0),
  request_id uuid not null,
  request_hash bytea not null check (octet_length(request_hash)=32),
  replaces_invitation_id uuid,
  unique(event_id,id),
  unique(event_id,created_by,request_id),
  unique(event_id,replaces_invitation_id),
  foreign key(event_id,replaces_invitation_id) references public.invitations(event_id,id) on delete no action deferrable initially deferred,
  constraint invitations_contacts check (
    (invitation_type='general' and invitee_name is null and invitee_phone is null and invitee_email is null) or
    (invitation_type='individual' and ((invitee_phone is not null)::integer+(invitee_email is not null)::integer)=1)),
  constraint invitations_name check (invitee_name is null or (char_length(btrim(invitee_name)) between 1 and 200 and invitee_name !~ '[[:cntrl:]]')),
  constraint invitations_phone check (invitee_phone is null or invitee_phone ~ '^\+[1-9][0-9]{6,14}$'),
  constraint invitations_email check (invitee_email is null or (char_length(invitee_email) between 3 and 254 and invitee_email=lower(btrim(invitee_email))
    and invitee_email !~ '[[:cntrl:]]' and invitee_email ~ '^[^[:space:]@]+@[^[:space:]@.]+([.][^[:space:]@.]+)+$')),
  constraint invitations_delivery check (invitation_type='general' or delivery_channel='copy' or
    (delivery_channel='manual_whatsapp' and invitee_phone is not null) or (delivery_channel='manual_email' and invitee_email is not null)),
  constraint invitations_expiry check (isfinite(expires_at) and isfinite(created_at) and expires_at>created_at and expires_at<=created_at+interval '90 days'),
  constraint invitations_claim check ((status='claimed' and invitation_type='individual' and claimed_by is not null and claimed_at is not null and isfinite(claimed_at) and claimed_at>=created_at) or
    (status<>'claimed' and claimed_by is null and claimed_at is null)),
  constraint invitations_decline check (status<>'declined' or invitation_type='individual'),
  constraint invitations_revocation check ((status='revoked' and revoked_at is not null and isfinite(revoked_at) and revoked_at>=created_at) or (status<>'revoked' and revoked_at is null)),
  constraint invitations_timestamps check (isfinite(updated_at) and updated_at>=created_at),
  constraint invitations_replacement check (replaces_invitation_id is distinct from id)
);
create unique index invitations_one_general on public.invitations(event_id) where invitation_type='general' and status='active';
create index invitations_event_created on public.invitations(event_id,created_at desc,id);
create index invitations_individual_expiry on public.invitations(event_id,expires_at) where invitation_type='individual' and status='active';
create index invitations_creator on public.invitations(created_by);
create index invitations_claimant on public.invitations(claimed_by) where claimed_by is not null;
alter table public.invitations enable row level security;
create policy invitations_owner on public.invitations for select to authenticated using (private.event_is_owned(event_id));
revoke all on table public.invitations from public,anon,authenticated,service_role,supabase_auth_admin;
-- Even the owner reads a filtered RPC, never SELECT * or the token/request hashes.

create function private.lock_invitation_event(target uuid) returns public.events
language plpgsql set search_path='' as $$
declare actor uuid:=auth.uid(); e public.events;
begin
  if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active account required'; end if;
  perform 1 from public.profiles where id=actor and account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Active account required'; end if;
  select * into e from public.events where id=target and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Invitation unavailable'; end if;
  return e;
end $$;
create function private.invitation_summary(i public.invitations,e public.events,measured_at timestamptz) returns jsonb
language sql stable set search_path='' as $$
  select pg_catalog.jsonb_build_object('id',i.id,'event_id',i.event_id,'invitation_type',i.invitation_type,
    'invitee_name',i.invitee_name,'invitee_phone',i.invitee_phone,'invitee_email',i.invitee_email,'delivery_channel',i.delivery_channel,
    'status',i.status,'effective_status',case when i.status<>'active' then i.status::text when i.expires_at<=measured_at then 'expired'
      when private.registration_availability(e,private.occupied_event_places(e.id),measured_at)<>'available' then 'unavailable' else 'active' end,
    'expires_at',i.expires_at,'revoked_at',i.revoked_at,'created_at',i.created_at,'updated_at',i.updated_at,
    'version',i.version,'replaces_invitation_id',i.replaces_invitation_id)
$$;
create function public.event_invitations(p_event_id uuid,p_request_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare e public.events; result jsonb;
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then
    raise exception using errcode='42501',message='Active account required'; end if;
  select * into e from public.events where id=p_event_id and organiser_id=auth.uid();
  if not found then raise exception using errcode='P0002',message='Invitation unavailable'; end if;
  select coalesce(jsonb_agg(private.invitation_summary(i,e,statement_timestamp()) order by i.created_at desc,i.id),'[]'::jsonb) into result
    from public.invitations i where i.event_id=e.id and (p_request_id is null or i.request_id=p_request_id);
  return result;
end $$;

create function public.issue_event_invitation(p_event_id uuid,p_expected_version integer,p_request_id uuid,p_config jsonb,
  p_replaces_id uuid default null,p_invitation_version integer default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e public.events; i public.invitations; prior public.invitations; existing public.invitations;
  measured_at timestamptz; days integer; secret text; fingerprint bytea; config jsonb; kind public.invitation_type;
  target_name text; phone text; email text; channel public.invitation_delivery;
begin
  e:=private.lock_invitation_event(p_event_id);
  if p_request_id is null or p_config is null or jsonb_typeof(p_config)<>'object' then raise exception using errcode='22023',message='Invalid invitation request'; end if;
  if p_replaces_id is null then
    if exists(select 1 from jsonb_object_keys(p_config) k where k not in ('invitation_type','invitee_name','invitee_phone','invitee_email','delivery_channel','expiry_days')) then
      raise exception using errcode='22023',message='Unsupported invitation field'; end if;
  elsif exists(select 1 from jsonb_object_keys(p_config) k where k<>'expiry_days') then
    raise exception using errcode='22023',message='Replacement may only change expiry';
  end if;
  -- Canonical API inputs; SQL also enforces canonical E.164/email syntax for direct JWT callers.
  if exists(select 1 from jsonb_each(p_config) v where v.key<>'expiry_days' and jsonb_typeof(v.value) not in ('string','null')) or
    (p_config ? 'expiry_days' and (jsonb_typeof(p_config->'expiry_days')<>'number' or (p_config->>'expiry_days')!~ '^[0-9]+$')) then
    raise exception using errcode='22023',message='Invalid invitation values'; end if;
  config:=jsonb_build_object('replacement',p_replaces_id,'config',p_config);
  fingerprint:=extensions.digest(config::text,'sha256');
  select * into existing from public.invitations where event_id=e.id and created_by=auth.uid() and request_id=p_request_id;
  if found then
    if existing.request_hash<>fingerprint then raise exception using errcode='40001',message='Conflicting invitation request'; end if;
    return jsonb_build_object('invitation',private.invitation_summary(existing,e,clock_timestamp()),'token',null,'replayed',true);
  end if;
  if p_expected_version is null or e.version<>p_expected_version then raise exception using errcode='40001',message='Event version conflict'; end if;
  measured_at:=clock_timestamp();
  if private.registration_availability(e,private.occupied_event_places(e.id),measured_at)<>'available' then
    raise exception using errcode='55000',message='Registration unavailable'; end if;
  if p_replaces_id is not null then
    select * into prior from public.invitations where id=p_replaces_id and event_id=e.id for update;
    if not found then raise exception using errcode='P0002',message='Invitation unavailable'; end if;
    if prior.status in ('claimed','declined') or exists(select 1 from public.invitations where event_id=e.id and replaces_invitation_id=prior.id) then
      raise exception using errcode='55000',message='Invitation cannot be replaced'; end if;
    if p_invitation_version is null or prior.version<>p_invitation_version then raise exception using errcode='40001',message='Invitation version conflict'; end if;
    kind:=prior.invitation_type; target_name:=prior.invitee_name; phone:=prior.invitee_phone; email:=prior.invitee_email; channel:=prior.delivery_channel;
    if prior.status<>'revoked' then update public.invitations set status='revoked',revoked_at=measured_at,updated_at=measured_at,version=version+1 where id=prior.id; end if;
  else
    kind:=(p_config->>'invitation_type')::public.invitation_type;
    if kind is null then raise exception using errcode='22023',message='Invitation type required'; end if;
    target_name:=nullif(btrim(p_config->>'invitee_name'),''); phone:=p_config->>'invitee_phone'; email:=p_config->>'invitee_email';
    channel:=coalesce(p_config->>'delivery_channel','copy')::public.invitation_delivery;
  end if;
  days:=coalesce((p_config->>'expiry_days')::integer,case when kind='general' then 30 else 7 end);
  if days<1 or days>90 then raise exception using errcode='22023',message='Expiry must be 1-90 days'; end if;
  -- Static partial uniqueness, with expiry reconciliation under the common event lock.
  update public.invitations set status='expired',updated_at=measured_at,version=version+1
    where event_id=e.id and invitation_type='general' and status='active' and expires_at<=measured_at;
  if kind='general' and exists(select 1 from public.invitations where event_id=e.id and invitation_type='general' and status='active') then
    raise exception using errcode='55000',message='An active general invitation already exists'; end if;
  if kind='individual' and (select count(*) from public.invitations where event_id=e.id and invitation_type='individual' and status='active' and expires_at>measured_at)>=200 then
    raise exception using errcode='55000',message='Revoke an active individual invitation before issuing another'; end if;
  secret:=rtrim(translate(encode(extensions.gen_random_bytes(32),'base64'),'+/','-_'),'=');
  insert into public.invitations(event_id,created_by,invitation_type,invitee_name,invitee_phone,invitee_email,token_hash,delivery_channel,
    expires_at,created_at,updated_at,request_id,request_hash,replaces_invitation_id)
  values(e.id,auth.uid(),kind,target_name,phone,email,extensions.digest(secret,'sha256'),channel,
    least(measured_at+pg_catalog.make_interval(days=>days),coalesce(e.registration_deadline,'infinity'::timestamptz)),measured_at,measured_at,p_request_id,fingerprint,p_replaces_id) returning * into i;
  return jsonb_build_object('invitation',private.invitation_summary(i,e,measured_at),'token',secret,'replayed',false);
exception when data_exception or not_null_violation or check_violation then
  raise exception using errcode='22023',message='Invalid invitation configuration';
end $$;

create function public.revoke_event_invitation(p_invitation_id uuid,p_expected_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e public.events; i public.invitations; target uuid; measured_at timestamptz;
begin
  -- Authorise the event before locking or reporting the invitation's existence.
  select event_id into target from public.invitations where id=p_invitation_id;
  e:=private.lock_invitation_event(target);
  select * into i from public.invitations where id=p_invitation_id and event_id=e.id for update;
  if not found then raise exception using errcode='P0002',message='Invitation unavailable'; end if;
  if i.status='revoked' and p_expected_version in (i.version,i.version-1) then return private.invitation_summary(i,e,clock_timestamp()); end if;
  if i.status in ('claimed','declined','revoked') then raise exception using errcode='55000',message='Invitation cannot be revoked'; end if;
  if p_expected_version is null or p_expected_version<>i.version then raise exception using errcode='40001',message='Invitation version conflict'; end if;
  measured_at:=clock_timestamp();
  update public.invitations set status='revoked',revoked_at=measured_at,updated_at=measured_at,version=version+1 where id=i.id returning * into i;
  return private.invitation_summary(i,e,measured_at);
end $$;

create function public.preview_invitation(p_token_hash text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare i public.invitations; e public.events; measured_at timestamptz:=statement_timestamp();
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('state','invalid'); end if;
  select * into i from public.invitations where token_hash=decode(p_token_hash,'hex');
  if not found then return jsonb_build_object('state','invalid'); end if;
  if i.status='revoked' then return jsonb_build_object('state','revoked'); end if;
  if i.status='expired' or i.expires_at<=measured_at then return jsonb_build_object('state','expired'); end if;
  if i.status<>'active' then return jsonb_build_object('state','unavailable'); end if;
  select * into e from public.events where id=i.event_id;
  if not found or private.registration_availability(e,private.occupied_event_places(e.id),measured_at)<>'available' then return jsonb_build_object('state','unavailable'); end if;
  return jsonb_build_object('state','valid','event',jsonb_build_object('name',e.name,'theme',e.theme,'description',e.description,
    'exchange_date',e.exchange_date,'exchange_time',e.exchange_time,'exchange_at',e.exchange_at,'timezone',e.timezone,
    'budget_type',e.budget_type,'budget_min',e.budget_min::text,'budget_max',e.budget_max::text,'currency',e.currency,
    'registration_mode',e.registration_mode,'registration_deadline',e.registration_deadline));
end $$;

alter function private.lock_invitation_event(uuid) owner to postgres;
alter function private.invitation_summary(public.invitations,public.events,timestamptz) owner to postgres;
alter function public.event_invitations(uuid,uuid) owner to postgres;
alter function public.issue_event_invitation(uuid,integer,uuid,jsonb,uuid,integer) owner to postgres;
alter function public.revoke_event_invitation(uuid,integer) owner to postgres;
alter function public.preview_invitation(text) owner to postgres;
revoke all on function private.lock_invitation_event(uuid),private.invitation_summary(public.invitations,public.events,timestamptz),
  public.event_invitations(uuid,uuid),public.issue_event_invitation(uuid,integer,uuid,jsonb,uuid,integer),public.revoke_event_invitation(uuid,integer),public.preview_invitation(text)
  from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.event_invitations(uuid,uuid),public.issue_event_invitation(uuid,integer,uuid,jsonb,uuid,integer),public.revoke_event_invitation(uuid,integer) to authenticated;
grant execute on function public.preview_invitation(text) to anon,authenticated;
revoke all on type public.invitation_type,public.invitation_status,public.invitation_delivery from public,anon,authenticated,service_role,supabase_auth_admin;
grant usage on type public.invitation_type,public.invitation_status,public.invitation_delivery to authenticated;
