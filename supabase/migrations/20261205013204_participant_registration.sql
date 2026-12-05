-- Task 3.5: registration only; no profiles, draws, notifications or phone bypass.
create type public.join_request_status as enum ('pending','approved','rejected','withdrawn');
alter table public.event_members add column invitation_id uuid,
  add column version integer not null default 1 check (version>0),
  add column withdrawn_at timestamptz,
  add constraint event_members_invitation_same_event foreign key(event_id,invitation_id)
    references public.invitations(event_id,id) on delete no action deferrable initially deferred,
  add constraint event_members_withdrawal_time check (withdrawn_at is null or (membership_status='withdrawn' and isfinite(withdrawn_at) and withdrawn_at>=accepted_at));
create index event_members_invitation_idx on public.event_members(event_id,invitation_id) where invitation_id is not null;
alter table public.invitations add column declined_at timestamptz,
  add constraint invitations_decline_time check (declined_at is null or (status='declined' and isfinite(declined_at) and declined_at>=created_at));
-- Existing historical declined/withdrawn fixtures need not invent timestamps.
create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null,
  invitation_id uuid not null,
  status public.join_request_status not null default 'pending',
  requested_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete restrict,
  internal_note text,
  resolution_source text,
  version integer not null default 1 check (version>0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique(event_id,id),
  foreign key(event_id,member_id) references public.event_members(event_id,id) on delete cascade,
  foreign key(event_id,invitation_id) references public.invitations(event_id,id) on delete no action deferrable initially deferred,
  constraint join_requests_review check (
    (status='pending' and reviewed_at is null and reviewed_by is null and internal_note is null and resolution_source is null) or
    (status in ('approved','rejected') and reviewed_at is not null and reviewed_by is not null and
      (resolution_source='organiser' or (status='approved' and resolution_source='individual_invitation'))) or
    (status='withdrawn' and reviewed_at is not null and reviewed_by is null and internal_note is null and resolution_source='withdrawal')),
  constraint join_requests_note check (internal_note is null or (char_length(btrim(internal_note)) between 1 and 1000 and translate(internal_note,E'\n\r\t','') !~ '[[:cntrl:]]')),
  constraint join_requests_times check (isfinite(requested_at) and isfinite(created_at) and isfinite(updated_at) and updated_at>=created_at and requested_at>=created_at
    and (reviewed_at is null or (isfinite(reviewed_at) and reviewed_at>=requested_at)))
);
create unique index join_requests_one_pending on public.join_requests(event_id,member_id) where status='pending';
create index join_requests_event_status on public.join_requests(event_id,status,requested_at,id);
create index join_requests_member on public.join_requests(event_id,member_id);
create index join_requests_invitation on public.join_requests(event_id,invitation_id);
create index join_requests_reviewer on public.join_requests(reviewed_by) where reviewed_by is not null;
alter table public.join_requests enable row level security;
revoke all on public.join_requests from public,anon,authenticated,service_role,supabase_auth_admin;
revoke all on type public.join_request_status from public,anon,authenticated,service_role,supabase_auth_admin;
grant usage on type public.join_request_status to authenticated;
create policy join_requests_owner on public.join_requests for select to authenticated using (private.event_is_owned(event_id));
-- No ordinary SELECT, including notes; applicant reads use a separate projection.

create function private.registration_actor(verified boolean default false) returns uuid
language plpgsql set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active account required'; end if;
  perform 1 from public.profiles where id=actor and account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Active account required'; end if;
  if verified and not exists(select 1 from auth.users where id=actor and email is not null and email_confirmed_at is not null) then
    raise exception using errcode='P1001',message='Verified email required'; end if;
  return actor;
end $$;
create function private.public_registration_event(e public.events) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('name',e.name,'theme',e.theme,'description',e.description,'exchange_date',e.exchange_date,'exchange_time',e.exchange_time,
    'exchange_at',e.exchange_at,'timezone',e.timezone,'budget_type',e.budget_type,'budget_min',e.budget_min::text,'budget_max',e.budget_max::text,
    'currency',e.currency,'registration_mode',e.registration_mode,'registration_deadline',e.registration_deadline)
$$;
create function private.participant_summary(e public.events,m public.event_members) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('event',case when m.membership_status='accepted' and m.approval_status in ('approved','not_required') then private.event_summary(e)
    else private.public_registration_event(e)||jsonb_build_object('id',e.id,'status',e.status) end,
    'event_version',e.version,'is_organiser',e.organiser_id=auth.uid(),
    'membership',jsonb_build_object('id',m.id,'display_name',m.display_name,'membership_status',m.membership_status,'approval_status',m.approval_status,
      'is_participant',m.is_participant,'version',m.version,'withdrawn_at',m.withdrawn_at),
    'request',(select jsonb_build_object('id',r.id,'status',r.status,'requested_at',r.requested_at,'reviewed_at',r.reviewed_at,'version',r.version,'resolution_source',r.resolution_source)
      from public.join_requests r where r.event_id=e.id and r.member_id=m.id order by r.requested_at desc,r.id limit 1))
$$;
create function public.participant_workspace(p_event_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then
    raise exception using errcode='42501',message='Active account required'; end if;
  select coalesce(jsonb_agg(private.participant_summary(e,m) order by e.created_at desc,e.id),'[]'::jsonb) into result
    from public.event_members m join public.events e on e.id=m.event_id where m.user_id=auth.uid() and m.is_participant and e.status<>'draft' and (p_event_id is null or e.id=p_event_id);
  return result;
end $$;
create function public.invitation_registration_context(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; m public.event_members; email text; state text;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('state','unavailable'); end if;
  select * into i from public.invitations where token_hash=decode(p_token_hash,'hex');
  if not found then return jsonb_build_object('state','unavailable'); end if;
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
create function public.accept_event_invitation(p_token_hash text,p_display_name text,p_expected_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; m public.event_members; email text;
  target uuid; measured_at timestamptz; pending boolean; availability text; name text:=btrim(p_display_name);
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select event_id into target from public.invitations where token_hash=decode(p_token_hash,'hex');
  if not found then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select * into e from public.events where id=target for update;
  select * into i from public.invitations where token_hash=decode(p_token_hash,'hex') and event_id=e.id for update;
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
create function public.decline_event_invitation(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; target uuid; email text; measured_at timestamptz;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select event_id into target from public.invitations where token_hash=decode(p_token_hash,'hex');
  if not found then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select * into e from public.events where id=target for update;
  select * into i from public.invitations where token_hash=decode(p_token_hash,'hex') and event_id=e.id for update;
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

create function public.event_join_requests(p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then raise exception using errcode='42501',message='Active account required'; end if;
  if not exists(select 1 from public.events where id=p_event_id and organiser_id=auth.uid()) then raise exception using errcode='P0002',message='Requests unavailable'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'event_id',r.event_id,'member_id',r.member_id,'display_name',m.display_name,
    'membership_status',m.membership_status,'approval_status',m.approval_status,'status',r.status,'requested_at',r.requested_at,'reviewed_at',r.reviewed_at,
    'internal_note',r.internal_note,'resolution_source',r.resolution_source,'version',r.version,'source','general invitation') order by r.requested_at,r.id),'[]'::jsonb) into result
    from public.join_requests r join public.event_members m on m.event_id=r.event_id and m.id=r.member_id where r.event_id=p_event_id;
  return result;
end $$;
create function public.review_join_request(p_request_id uuid,p_expected_version integer,p_expected_event_version integer,p_decision text,p_note text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(); e public.events; m public.event_members; r public.join_requests; target uuid;
  note text:=nullif(btrim(p_note),''); measured_at timestamptz;
begin
  select event_id into target from public.join_requests where id=p_request_id;
  select * into e from public.events where id=target and organiser_id=actor for update;
  if not found then raise exception using errcode='P0002',message='Request unavailable'; end if;
  select * into r from public.join_requests where id=p_request_id and event_id=e.id for update;
  select * into m from public.event_members where id=r.member_id and event_id=e.id for update;
  if p_decision is null or p_decision not in ('approved','rejected') or (note is not null and (char_length(note)>1000 or translate(note,E'\n\r\t','') ~ '[[:cntrl:]]')) then raise exception using errcode='22023',message='Invalid review'; end if;
  if r.status::text=p_decision and r.version=p_expected_version+1 and r.internal_note is not distinct from note and r.resolution_source='organiser' then return private.participant_summary(e,m); end if;
  if p_expected_version is null or r.version<>p_expected_version or p_expected_event_version is null or e.version<>p_expected_event_version then raise exception using errcode='40001',message='Registration version conflict'; end if;
  if e.status not in ('registration_open','registration_closed') or r.status<>'pending' or m.membership_status<>'accepted' or m.approval_status<>'pending' or m.is_organiser then
    raise exception using errcode='P1005',message='Request transition unavailable'; end if;
  if p_decision='approved' then
    perform 1 from public.profiles p join auth.users u on u.id=p.id where p.id=m.user_id and p.account_status='active' and u.email_confirmed_at is not null and u.email is not null for share of p;
    if not found then raise exception using errcode='P1008',message='Applicant is not currently eligible'; end if;
    if private.occupied_event_places(e.id)>=e.participant_limit then raise exception using errcode='P1006',message='Event full'; end if;
  end if;
  measured_at:=clock_timestamp();
  update public.join_requests set status=p_decision::public.join_request_status,reviewed_at=measured_at,reviewed_by=actor,internal_note=note,
    resolution_source='organiser',version=version+1,updated_at=measured_at where id=r.id;
  update public.event_members set approval_status=p_decision::public.approval_status,approved_at=case when p_decision='approved' then measured_at else null end,version=version+1 where id=m.id returning * into m;
  update public.events set version=version+1 where id=e.id returning * into e;
  return private.participant_summary(e,m);
end $$;
create function public.withdraw_event_membership(p_member_id uuid,p_expected_version integer,p_expected_event_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(); e public.events; m public.event_members; target uuid; measured_at timestamptz;
begin
  select event_id into target from public.event_members where id=p_member_id and user_id=actor;
  select * into e from public.events where id=target for update;
  if not found then raise exception using errcode='P0002',message='Membership unavailable'; end if;
  select * into m from public.event_members where id=p_member_id and user_id=actor and event_id=e.id for update;
  if m.is_organiser then raise exception using errcode='P1005',message='Use organiser participation settings'; end if;
  if m.membership_status='withdrawn' and p_expected_version in (m.version,m.version-1) then return private.participant_summary(e,m); end if;
  if p_expected_version is null or m.version<>p_expected_version or p_expected_event_version is null or e.version<>p_expected_event_version then raise exception using errcode='40001',message='Registration version conflict'; end if;
  if e.status not in ('registration_open','registration_closed') or m.membership_status<>'accepted' or m.approval_status='rejected' then raise exception using errcode='P1005',message='Withdrawal unavailable'; end if;
  measured_at:=clock_timestamp();
  update public.event_members set membership_status='withdrawn',withdrawn_at=measured_at,version=version+1 where id=m.id returning * into m;
  update public.join_requests set status='withdrawn',reviewed_at=measured_at,resolution_source='withdrawal',version=version+1,updated_at=measured_at where member_id=m.id and event_id=e.id and status='pending';
  update public.events set version=version+1 where id=e.id returning * into e;
  return private.participant_summary(e,m);
end $$;

create function private.check_join_request_consistency() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; r public.join_requests; m public.event_members; e public.events;
begin
  if tg_table_name='event_members' then target:=new.id; else if tg_op='DELETE' then target:=old.member_id; else target:=new.member_id; end if; end if;
  for r in select * from public.join_requests where member_id=target loop
    select * into m from public.event_members where id=r.member_id and event_id=r.event_id;
    select * into e from public.events where id=r.event_id;
    if not found then continue; end if;
    if m.is_organiser or (r.reviewed_by is not null and r.reviewed_by<>e.organiser_id) or
      (r.status='pending' and (m.membership_status<>'accepted' or m.approval_status<>'pending')) or
      (r.status='approved' and m.approval_status not in ('approved','not_required')) or
      (r.status='rejected' and m.approval_status<>'rejected') or (r.status='withdrawn' and m.membership_status<>'withdrawn') then
      raise exception using errcode='23514',message='Request membership inconsistent'; end if;
  end loop;
  return null;
end $$;
create constraint trigger join_requests_consistency after insert or update or delete on public.join_requests deferrable initially deferred for each row execute function private.check_join_request_consistency();
create constraint trigger member_join_requests_consistency after update on public.event_members deferrable initially deferred for each row execute function private.check_join_request_consistency();

alter function private.registration_actor(boolean) owner to postgres;
alter function private.public_registration_event(public.events) owner to postgres;
alter function private.participant_summary(public.events,public.event_members) owner to postgres;
alter function private.check_join_request_consistency() owner to postgres;
alter function public.participant_workspace(uuid) owner to postgres;
alter function public.invitation_registration_context(text) owner to postgres;
alter function public.accept_event_invitation(text,text,integer) owner to postgres;
alter function public.decline_event_invitation(text) owner to postgres;
alter function public.event_join_requests(uuid) owner to postgres;
alter function public.review_join_request(uuid,integer,integer,text,text) owner to postgres;
alter function public.withdraw_event_membership(uuid,integer,integer) owner to postgres;
revoke all on function private.registration_actor(boolean),private.public_registration_event(public.events),private.participant_summary(public.events,public.event_members),private.check_join_request_consistency(),
  public.participant_workspace(uuid),public.invitation_registration_context(text),public.accept_event_invitation(text,text,integer),public.decline_event_invitation(text),public.event_join_requests(uuid),
  public.review_join_request(uuid,integer,integer,text,text),public.withdraw_event_membership(uuid,integer,integer) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.participant_workspace(uuid),public.invitation_registration_context(text),public.accept_event_invitation(text,text,integer),public.decline_event_invitation(text),
  public.event_join_requests(uuid),public.review_join_request(uuid,integer,integer,text,text),public.withdraw_event_membership(uuid,integer,integer) to authenticated;
