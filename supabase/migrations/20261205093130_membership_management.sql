-- Task 3.6: one current member, append-only completed registration rounds.
-- Account-bound opportunities reuse invitation expiry/revocation/claim storage;
-- they have no shared link or contact target and never verify a phone number.
alter table public.event_members add column registration_history jsonb not null default '[]'::jsonb
  check(jsonb_typeof(registration_history)='array');
alter table public.join_requests add column registration_round integer not null default 1 check(registration_round>0);
alter table public.invitations add column rejoining_member_id uuid,
  add column rejoining_from_version integer,
  add constraint invitations_rejoining_member foreign key(event_id,rejoining_member_id) references public.event_members(event_id,id)
    on delete no action deferrable initially deferred,
  add constraint invitations_rejoining_version check ((rejoining_member_id is null and rejoining_from_version is null) or
    (rejoining_member_id is not null and rejoining_from_version is not null and rejoining_from_version>0 and invitation_type='individual' and delivery_channel='copy'));
alter table public.invitations drop constraint invitations_contacts;
alter table public.invitations add constraint invitations_contacts check (
  (invitation_type='general' and invitee_name is null and invitee_phone is null and invitee_email is null and rejoining_member_id is null) or
  (invitation_type='individual' and ((invitee_phone is not null)::integer+(invitee_email is not null)::integer+(rejoining_member_id is not null)::integer)=1));
create unique index invitations_one_rejoining on public.invitations(event_id,rejoining_member_id) where rejoining_member_id is not null and status='active';
-- No new table/column grants. Even owners read filtered management projections.

create function private.membership_snapshot(m public.event_members,recorded timestamptz) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('round',jsonb_array_length(m.registration_history)+1,'display_name',m.display_name,
    'membership_status',m.membership_status,'approval_status',m.approval_status,'accepted_at',m.accepted_at,'approved_at',m.approved_at,
    'withdrawn_at',m.withdrawn_at,'removed_at',m.removed_at,'removal_reason',m.removal_reason,'invitation_id',m.invitation_id,'recorded_at',recorded)
$$;
create function private.protect_membership_history() returns trigger
language plpgsql set search_path='' as $$
declare old_count integer:=jsonb_array_length(old.registration_history); prefix jsonb; recorded timestamptz;
begin
  if new.registration_history=old.registration_history then return new; end if;
  if old.is_organiser or new.is_organiser or jsonb_array_length(new.registration_history)<>old_count+1 or
    not(old.membership_status in ('withdrawn','removed') or (old.membership_status='accepted' and old.approval_status='rejected')) or
    new.membership_status<>'accepted' or new.approval_status<>'not_required' then raise exception using errcode='23514',message='Invalid registration history transition'; end if;
  select coalesce(jsonb_agg(value order by ordinal),'[]'::jsonb) into prefix from jsonb_array_elements(new.registration_history) with ordinality x(value,ordinal) where ordinal<=old_count;
  recorded:=(new.registration_history->old_count->>'recorded_at')::timestamptz;
  if prefix<>old.registration_history or recorded is null or not isfinite(recorded) or recorded<old.accepted_at or
    new.registration_history->old_count is distinct from private.membership_snapshot(old,recorded) then
    raise exception using errcode='23514',message='Prior registration history is immutable'; end if;
  return new;
end $$;
create trigger event_members_history before update on public.event_members for each row execute function private.protect_membership_history();

create or replace function private.check_join_request_consistency() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; r public.join_requests; m public.event_members; e public.events; current_round integer;
begin
  if tg_table_name='event_members' then target:=new.id; else if tg_op='DELETE' then target:=old.member_id; else target:=new.member_id; end if; end if;
  for r in select * from public.join_requests where member_id=target loop
    select * into m from public.event_members where id=r.member_id and event_id=r.event_id;
    select * into e from public.events where id=r.event_id;
    if not found then continue; end if;
    current_round:=jsonb_array_length(m.registration_history)+1;
    if m.is_organiser or (r.reviewed_by is not null and r.reviewed_by<>e.organiser_id) or r.registration_round>current_round or
      (r.registration_round<current_round and r.status='pending') then raise exception using errcode='23514',message='Request history inconsistent'; end if;
    if r.registration_round=current_round and (
      (r.status='pending' and (m.membership_status<>'accepted' or m.approval_status<>'pending')) or
      (r.status='approved' and m.approval_status not in ('approved','not_required')) or
      (r.status='rejected' and m.approval_status<>'rejected') or (r.status='withdrawn' and m.membership_status<>'withdrawn')) then
      raise exception using errcode='23514',message='Request membership inconsistent'; end if;
  end loop;
  return null;
end $$;

create function private.rejoining_summary(i public.invitations,e public.events) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',i.id,'version',i.version,'status',i.status,'expires_at',i.expires_at,'from_version',i.rejoining_from_version,
    'availability',case when i.status<>'active' then i.status::text when i.expires_at<=statement_timestamp() then 'expired'
      else private.registration_availability(e,private.occupied_event_places(e.id),statement_timestamp()) end)
$$;
create function public.membership_management(p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare e public.events; result jsonb;
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then raise exception using errcode='42501',message='Active account required'; end if;
  select * into e from public.events where id=p_event_id and organiser_id=auth.uid();
  if not found then raise exception using errcode='P0002',message='Membership unavailable'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'version',m.version,'round',jsonb_array_length(m.registration_history)+1,
    'removed_at',m.removed_at,'removal_reason',m.removal_reason,'history',m.registration_history,
    'rejoining',(select private.rejoining_summary(i,e) from public.invitations i where i.event_id=e.id and i.rejoining_member_id=m.id order by i.created_at desc,i.id limit 1)) order by m.joined_at,m.id),'[]'::jsonb)
    into result from public.event_members m where m.event_id=e.id;
  return result;
end $$;
create function public.remove_event_participant(p_member_id uuid,p_expected_version integer,p_expected_event_version integer,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(); target uuid; e public.events; m public.event_members; reason text:=nullif(btrim(p_reason),''); measured_at timestamptz;
begin
  select event_id into target from public.event_members where id=p_member_id;
  select * into e from public.events where id=target and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Membership unavailable'; end if;
  select * into m from public.event_members where id=p_member_id and event_id=e.id for update;
  if reason is null or char_length(reason)>1000 or translate(reason,E'\n\r\t','') ~ '[[:cntrl:]]' then raise exception using errcode='22023',message='Internal removal reason required'; end if;
  if m.is_organiser or m.user_id=e.organiser_id then raise exception using errcode='P1005',message='Use organiser participation settings'; end if;
  if m.membership_status='removed' and p_expected_version in(m.version,m.version-1) and m.removal_reason=reason then return private.participant_summary(e,m); end if;
  if p_expected_version is null or m.version<>p_expected_version or p_expected_event_version is null or e.version<>p_expected_event_version then raise exception using errcode='40001',message='Membership version conflict'; end if;
  if e.status not in ('registration_open','registration_closed') or not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in ('approved','not_required') then
    raise exception using errcode='P1005',message='Participant removal unavailable'; end if;
  measured_at:=clock_timestamp();
  update public.event_members set membership_status='removed',removed_at=measured_at,removal_reason=reason,version=version+1 where id=m.id returning * into m;
  update public.events set version=version+1 where id=e.id returning * into e;
  return private.participant_summary(e,m);
end $$;
create function public.authorise_member_rejoining(p_member_id uuid,p_expected_version integer,p_expected_event_version integer,p_request_id uuid,p_expiry_days integer default 7) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(); e public.events; m public.event_members; target uuid; i public.invitations;
  signature bytea; measured_at timestamptz; secret text;
begin
  select event_id into target from public.event_members where id=p_member_id;
  select * into e from public.events where id=target and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Membership unavailable'; end if;
  select * into m from public.event_members where id=p_member_id and event_id=e.id for update;
  if p_request_id is null or p_expiry_days is null or p_expiry_days not between 1 and 90 then raise exception using errcode='22023',message='Invalid rejoining request'; end if;
  signature:=extensions.digest(jsonb_build_object('operation','authorise_rejoining','member',m.id,'version',p_expected_version,'days',p_expiry_days)::text,'sha256');
  select * into i from public.invitations where event_id=e.id and created_by=actor and request_id=p_request_id;
  if found then
    if i.request_hash<>signature or i.rejoining_member_id is distinct from m.id then raise exception using errcode='40001',message='Conflicting authorisation request'; end if;
    return private.rejoining_summary(i,e);
  end if;
  if p_expected_version is null or m.version<>p_expected_version or p_expected_event_version is null or e.version<>p_expected_event_version then raise exception using errcode='40001',message='Membership version conflict'; end if;
  if m.is_organiser or not m.is_participant or not(m.membership_status in('withdrawn','removed') or (m.membership_status='accepted' and m.approval_status='rejected')) then
    raise exception using errcode='P1005',message='Rejoining authorisation unavailable'; end if;
  measured_at:=clock_timestamp();
  if e.status<>'registration_open' or (e.registration_deadline is not null and e.registration_deadline<=measured_at) then raise exception using errcode='P1007',message='Registration closed'; end if;
  perform 1 from public.profiles p join auth.users u on u.id=p.id where p.id=m.user_id and p.account_status='active' and u.email is not null and u.email_confirmed_at is not null for share of p;
  if not found then raise exception using errcode='P1008',message='Participant is not currently eligible'; end if;
  update public.invitations set status='expired',updated_at=measured_at,version=version+1 where event_id=e.id and rejoining_member_id=m.id and status='active' and expires_at<=measured_at;
  if exists(select 1 from public.invitations where event_id=e.id and rejoining_member_id=m.id and status='active') then raise exception using errcode='55000',message='An active rejoining opportunity already exists'; end if;
  if (select count(*) from public.invitations where event_id=e.id and invitation_type='individual' and status='active' and expires_at>measured_at)>=200 then raise exception using errcode='55000',message='Active individual invitation quota reached'; end if;
  secret:=rtrim(translate(encode(extensions.gen_random_bytes(32),'base64'),'+/','-_'),'=');
  insert into public.invitations(event_id,created_by,invitation_type,token_hash,rejoining_member_id,rejoining_from_version,
    request_id,request_hash,expires_at,created_at,updated_at)
    values(e.id,actor,'individual',extensions.digest(secret,'sha256'),m.id,m.version,p_request_id,signature,
      least(measured_at+make_interval(days=>p_expiry_days),coalesce(e.registration_deadline,'infinity'::timestamptz)),measured_at,measured_at) returning * into i;
  -- There is intentionally no shared link or raw secret response. Only this
  -- existing account can discover and accept its opportunity in its workspace.
  return private.rejoining_summary(i,e);
end $$;
create function public.accept_member_rejoining(p_invitation_id uuid,p_expected_version integer,p_expected_event_version integer,p_display_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); e public.events; m public.event_members; i public.invitations; target uuid;
  measured_at timestamptz; availability text; name text:=btrim(p_display_name);
begin
  select i0.event_id into target from public.invitations i0 join public.event_members m0 on m0.id=i0.rejoining_member_id and m0.event_id=i0.event_id
    where i0.id=p_invitation_id and m0.user_id=actor;
  select * into e from public.events where id=target for update;
  if not found then raise exception using errcode='P0002',message='Rejoining opportunity unavailable'; end if;
  select * into i from public.invitations where id=p_invitation_id and event_id=e.id for update;
  select * into m from public.event_members where id=i.rejoining_member_id and event_id=e.id and user_id=actor for update;
  if m.is_organiser then raise exception using errcode='P1005',message='Use organiser participation settings'; end if;
  if i.status='claimed' and i.claimed_by=actor then return private.participant_summary(e,m); end if;
  measured_at:=clock_timestamp();
  if i.status<>'active' or i.expires_at<=measured_at then raise exception using errcode='P1002',message='Rejoining opportunity unavailable'; end if;
  if m.version<>i.rejoining_from_version or not(m.membership_status in('withdrawn','removed') or (m.membership_status='accepted' and m.approval_status='rejected')) then
    raise exception using errcode='P1005',message='Registration state changed'; end if;
  availability:=private.registration_availability(e,private.occupied_event_places(e.id),measured_at);
  if availability='full' then raise exception using errcode='P1006',message='Event full'; end if;
  if availability<>'available' then raise exception using errcode='P1007',message='Registration closed'; end if;
  if p_expected_version is null or m.version<>p_expected_version or p_expected_event_version is null or e.version<>p_expected_event_version then raise exception using errcode='40001',message='Membership version conflict'; end if;
  if name is null or char_length(name) not between 1 and 200 or name ~ '[[:cntrl:]]' then raise exception using errcode='22023',message='Participant name required'; end if;
  update public.event_members set registration_history=registration_history||jsonb_build_array(private.membership_snapshot(m,measured_at)),
    display_name=name,membership_status='accepted',approval_status='not_required',approved_at=null,accepted_at=measured_at,
    withdrawn_at=null,removed_at=null,removal_reason=null,invitation_id=i.id,version=version+1 where id=m.id returning * into m;
  update public.invitations set status='claimed',claimed_by=actor,claimed_at=measured_at,updated_at=measured_at,version=version+1 where id=i.id;
  update public.events set version=version+1 where id=e.id returning * into e;
  return private.participant_summary(e,m);
end $$;

alter function private.membership_snapshot(public.event_members,timestamptz) owner to postgres;
alter function private.protect_membership_history() owner to postgres;
alter function private.rejoining_summary(public.invitations,public.events) owner to postgres;
alter function public.membership_management(uuid) owner to postgres;
alter function public.remove_event_participant(uuid,integer,integer,text) owner to postgres;
alter function public.authorise_member_rejoining(uuid,integer,integer,uuid,integer) owner to postgres;
alter function public.accept_member_rejoining(uuid,integer,integer,text) owner to postgres;
revoke all on function private.membership_snapshot(public.event_members,timestamptz),private.protect_membership_history(),private.rejoining_summary(public.invitations,public.events),
  public.membership_management(uuid),public.remove_event_participant(uuid,integer,integer,text),public.authorise_member_rejoining(uuid,integer,integer,uuid,integer),public.accept_member_rejoining(uuid,integer,integer,text)
  from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.membership_management(uuid),public.remove_event_participant(uuid,integer,integer,text),public.authorise_member_rejoining(uuid,integer,integer,uuid,integer),
  public.accept_member_rejoining(uuid,integer,integer,text) to authenticated;

create or replace function private.participant_summary(e public.events,m public.event_members) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('event',case when m.membership_status='accepted' and m.approval_status in ('approved','not_required') then private.event_summary(e)
    else private.public_registration_event(e)||jsonb_build_object('id',e.id,'status',e.status) end,
    'event_version',e.version,'is_organiser',e.organiser_id=auth.uid(),
    'membership',jsonb_build_object('id',m.id,'display_name',m.display_name,'membership_status',m.membership_status,'approval_status',m.approval_status,
      'is_participant',m.is_participant,'version',m.version,'withdrawn_at',m.withdrawn_at,'round',jsonb_array_length(m.registration_history)+1),
    'request',(select jsonb_build_object('id',r.id,'status',r.status,'requested_at',r.requested_at,'reviewed_at',r.reviewed_at,'version',r.version,'resolution_source',r.resolution_source,
      'registration_round',r.registration_round,'is_current',r.registration_round=jsonb_array_length(m.registration_history)+1)
      from public.join_requests r where r.event_id=e.id and r.member_id=m.id order by r.requested_at desc,r.id limit 1),
    'history',(select coalesce(jsonb_agg(value-'removal_reason'-'invitation_id' order by ordinal),'[]'::jsonb) from jsonb_array_elements(m.registration_history) with ordinality x(value,ordinal)),
    'rejoining',case when m.membership_status in ('withdrawn','removed') or m.approval_status='rejected' then
      (select private.rejoining_summary(i,e) from public.invitations i where i.event_id=e.id and i.rejoining_member_id=m.id and i.rejoining_from_version=m.version order by i.created_at desc,i.id limit 1) else null end)
$$;

create or replace function public.event_invitations(p_event_id uuid,p_request_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare e public.events; result jsonb;
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then
    raise exception using errcode='42501',message='Active account required'; end if;
  select * into e from public.events where id=p_event_id and organiser_id=auth.uid();
  if not found then raise exception using errcode='P0002',message='Invitation unavailable'; end if;
  select coalesce(jsonb_agg(private.invitation_summary(i,e,statement_timestamp()) order by i.created_at desc,i.id),'[]'::jsonb) into result
    from public.invitations i where i.event_id=e.id and i.rejoining_member_id is null and (p_request_id is null or i.request_id=p_request_id);
  return result;
end $$;

create or replace function public.preview_invitation(p_token_hash text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare i public.invitations; e public.events; measured_at timestamptz:=statement_timestamp();
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('state','invalid'); end if;
  select * into i from public.invitations where token_hash=decode(p_token_hash,'hex');
  if not found then return jsonb_build_object('state','invalid'); end if;
  if i.rejoining_member_id is not null then return jsonb_build_object('state','unavailable'); end if;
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

create or replace function public.issue_event_invitation(p_event_id uuid,p_expected_version integer,p_request_id uuid,p_config jsonb,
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
    if prior.rejoining_member_id is not null then raise exception using errcode='P1005',message='Use account rejoining management'; end if;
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

create or replace function public.event_join_requests(p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then raise exception using errcode='42501',message='Active account required'; end if;
  if not exists(select 1 from public.events where id=p_event_id and organiser_id=auth.uid()) then raise exception using errcode='P0002',message='Requests unavailable'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'event_id',r.event_id,'member_id',r.member_id,'display_name',m.display_name,
    'membership_status',m.membership_status,'approval_status',m.approval_status,'status',r.status,'requested_at',r.requested_at,'reviewed_at',r.reviewed_at,
    'internal_note',r.internal_note,'resolution_source',r.resolution_source,'version',r.version,'source','general invitation','registration_round',r.registration_round,'is_current',r.registration_round=jsonb_array_length(m.registration_history)+1) order by r.requested_at,r.id),'[]'::jsonb) into result
    from public.join_requests r join public.event_members m on m.event_id=r.event_id and m.id=r.member_id where r.event_id=p_event_id;
  return result;
end $$;

create or replace function public.invitation_registration_context(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; m public.event_members; email text; state text;
begin
  if p_token is null or private.registration_token_digest(p_token) is null then return jsonb_build_object('state','unavailable'); end if;
  select * into i from public.invitations where token_hash=private.registration_token_digest(p_token);
  if not found then return jsonb_build_object('state','unavailable'); end if;
  if i.rejoining_member_id is not null then return jsonb_build_object('state','unavailable'); end if;
  if i.invitee_phone is not null then return jsonb_build_object('state','phone_unavailable'); end if;
  select lower(btrim(u.email)) into email from auth.users u where u.id=actor and u.email_confirmed_at is not null;
  if i.invitation_type='individual' and i.invitee_email is distinct from email and not (i.status='claimed' and i.claimed_by=actor) then return jsonb_build_object('state','identity_mismatch'); end if;
  select * into e from public.events where id=i.event_id;
  select * into m from public.event_members where event_id=e.id and user_id=actor;
  if found then
    if m.is_organiser and not m.is_participant then return jsonb_build_object('state','organiser_settings','event_id',e.id); end if;
    if m.membership_status<>'accepted' or m.approval_status<>'pending' or i.invitation_type='general' then return jsonb_build_object('state','existing','registration',private.participant_summary(e,m)); end if;
  end if;
  if i.status<>'active' then return jsonb_build_object('state',case when i.status in ('revoked','expired','declined') then i.status::text else 'unavailable' end); end if;
  if i.expires_at<=clock_timestamp() then return jsonb_build_object('state','expired'); end if;
  state:=private.registration_availability(e,private.occupied_event_places(e.id),clock_timestamp());
  if state<>'available' then return jsonb_build_object('state',case when state='full' then 'full' else 'closed' end); end if;
  return jsonb_build_object('state','ready','event',private.public_registration_event(e),'event_version',e.version,
    'individual',i.invitation_type='individual');
end $$;

create or replace function public.accept_event_invitation(p_token text,p_display_name text,p_expected_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; m public.event_members; email text;
  target uuid; measured_at timestamptz; pending boolean; availability text; name text:=btrim(p_display_name);
begin
  if p_token is null or private.registration_token_digest(p_token) is null then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select event_id into target from public.invitations where token_hash=private.registration_token_digest(p_token);
  if not found then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select * into e from public.events where id=target for update;
  select * into i from public.invitations where token_hash=private.registration_token_digest(p_token) and event_id=e.id for update;
  if i.rejoining_member_id is not null then raise exception using errcode='P1005',message='Use account-bound rejoining acceptance'; end if;
  if i.invitee_phone is not null then raise exception using errcode='P1003',message='Phone verification unavailable'; end if;
  select lower(btrim(u.email)) into email from auth.users u where u.id=actor and u.email_confirmed_at is not null;
  if i.invitation_type='individual' and i.invitee_email is distinct from email and not (i.status='claimed' and i.claimed_by=actor) then
    raise exception using errcode='P1004',message='Invitation identity mismatch'; end if;
  select * into m from public.event_members where event_id=e.id and user_id=actor for update;
  if found then
    if m.is_organiser then
      if not m.is_participant then raise exception using errcode='P1005',message='Use organiser participation settings'; end if;
      return private.participant_summary(e,m);
    end if;
    if m.membership_status<>'accepted' or m.approval_status<>'pending' or i.invitation_type='general' then return private.participant_summary(e,m); end if;
  end if;
  measured_at:=clock_timestamp();
  if i.status<>'active' or i.expires_at<=measured_at then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  availability:=private.registration_availability(e,private.occupied_event_places(e.id),measured_at);
  if availability='full' then raise exception using errcode='P1006',message='Event full'; end if;
  if availability<>'available' then raise exception using errcode='P1007',message='Registration closed'; end if;
  if p_expected_version is null or p_expected_version<>e.version then raise exception using errcode='40001',message='Event version conflict'; end if;
  if name is null or char_length(name) not between 1 and 200 or name ~ '[[:cntrl:]]' then raise exception using errcode='22023',message='Participant name required'; end if;
  pending:=i.invitation_type='general' and e.registration_mode='approval_required';
  if m.id is null then
    insert into public.event_members(event_id,user_id,display_name,invitation_id,approval_status,accepted_at,joined_at,created_at,updated_at)
      values(e.id,actor,name,i.id,case when pending then 'pending'::public.approval_status else 'not_required'::public.approval_status end,measured_at,measured_at,measured_at,measured_at) returning * into m;
  else
    -- A verified individual selection may resolve an existing pending general application.
    update public.event_members set display_name=name,invitation_id=i.id,approval_status='not_required',approved_at=null,version=version+1 where id=m.id returning * into m;
    update public.join_requests set status='approved',reviewed_at=measured_at,reviewed_by=e.organiser_id,resolution_source='individual_invitation',version=version+1,updated_at=measured_at
      where event_id=e.id and member_id=m.id and status='pending';
  end if;
  if pending then insert into public.join_requests(event_id,member_id,invitation_id,requested_at,created_at,updated_at)
    values(e.id,m.id,i.id,measured_at,measured_at,measured_at); end if;
  if i.invitation_type='individual' then update public.invitations set status='claimed',claimed_by=actor,claimed_at=measured_at,updated_at=measured_at,version=version+1 where id=i.id; end if;
  update public.events set version=version+1 where id=e.id returning * into e;
  return private.participant_summary(e,m);
end $$;

create or replace function public.decline_event_invitation(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; target uuid; email text; measured_at timestamptz;
begin
  if p_token is null or private.registration_token_digest(p_token) is null then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select event_id into target from public.invitations where token_hash=private.registration_token_digest(p_token);
  if not found then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select * into e from public.events where id=target for update;
  select * into i from public.invitations where token_hash=private.registration_token_digest(p_token) and event_id=e.id for update;
  if i.rejoining_member_id is not null then raise exception using errcode='P1005',message='Use account-bound rejoining acceptance'; end if;
  if i.invitation_type='general' then return jsonb_build_object('state','dismissed'); end if;
  if i.invitee_phone is not null then raise exception using errcode='P1003',message='Phone verification unavailable'; end if;
  select lower(btrim(u.email)) into email from auth.users u where u.id=actor and u.email_confirmed_at is not null;
  if i.invitee_email is distinct from email then raise exception using errcode='P1004',message='Invitation identity mismatch'; end if;
  if i.status='declined' then return jsonb_build_object('state','declined'); end if;
  measured_at:=clock_timestamp();
  if i.status<>'active' or i.expires_at<=measured_at then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  if e.status not in ('registration_open','registration_closed') then raise exception using errcode='P1007',message='Registration unavailable'; end if;
  if exists(select 1 from public.event_members where event_id=e.id and user_id=actor) then raise exception using errcode='P1005',message='Use existing registration outcome'; end if;
  update public.invitations set status='declined',declined_at=measured_at,updated_at=measured_at,version=version+1 where id=i.id;
  return jsonb_build_object('state','declined');
end $$;

-- Reassert grants after all replacements; no inherited function access.
revoke all on function private.participant_summary(public.events,public.event_members),private.check_join_request_consistency(),public.event_invitations(uuid,uuid),
 public.preview_invitation(text),public.issue_event_invitation(uuid,integer,uuid,jsonb,uuid,integer),public.event_join_requests(uuid),
 public.invitation_registration_context(text),public.accept_event_invitation(text,text,integer),public.decline_event_invitation(text)
 from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.preview_invitation(text) to anon,authenticated;
grant execute on function public.event_invitations(uuid,uuid),public.issue_event_invitation(uuid,integer,uuid,jsonb,uuid,integer),public.event_join_requests(uuid),
 public.invitation_registration_context(text),public.accept_event_invitation(text,text,integer),public.decline_event_invitation(text) to authenticated;
