-- Task 3.5 security review: a stored digest must not itself authorise joining.
-- Continuation is encrypted app-side; authenticated RPCs require the original
-- 256-bit secret and hash it inside PostgreSQL. No new tables or stored secrets.
alter table public.join_requests alter column requested_at set default statement_timestamp(),
 alter column created_at set default statement_timestamp(), alter column updated_at set default statement_timestamp();
create function private.registration_token_digest(token text) returns bytea
language plpgsql immutable set search_path='' as $$
declare decoded bytea;
begin
 if token is null or token !~ '^[A-Za-z0-9_-]{43}$' then return null; end if;
 decoded:=decode(translate(token,'-_','+/')||'=','base64');
 if octet_length(decoded)<>32 or rtrim(translate(encode(decoded,'base64'),'+/','-_'),'=')<>token then return null; end if;
 return extensions.digest(token,'sha256');
exception when data_exception then return null;
end $$;
alter function private.registration_token_digest(text) owner to postgres;
revoke all on function private.registration_token_digest(text) from public,anon,authenticated,service_role,supabase_auth_admin;
drop function public.invitation_registration_context(text),public.accept_event_invitation(text,text,integer),public.decline_event_invitation(text);

create function public.invitation_registration_context(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; m public.event_members; email text; state text;
begin
  if p_token is null or private.registration_token_digest(p_token) is null then return jsonb_build_object('state','unavailable'); end if;
  select * into i from public.invitations where token_hash=private.registration_token_digest(p_token);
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

create function public.accept_event_invitation(p_token text,p_display_name text,p_expected_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; m public.event_members; email text;
  target uuid; measured_at timestamptz; pending boolean; availability text; name text:=btrim(p_display_name);
begin
  if p_token is null or private.registration_token_digest(p_token) is null then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select event_id into target from public.invitations where token_hash=private.registration_token_digest(p_token);
  if not found then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select * into e from public.events where id=target for update;
  select * into i from public.invitations where token_hash=private.registration_token_digest(p_token) and event_id=e.id for update;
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

create function public.decline_event_invitation(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(true); i public.invitations; e public.events; target uuid; email text; measured_at timestamptz;
begin
  if p_token is null or private.registration_token_digest(p_token) is null then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select event_id into target from public.invitations where token_hash=private.registration_token_digest(p_token);
  if not found then raise exception using errcode='P1002',message='Invitation unavailable'; end if;
  select * into e from public.events where id=target for update;
  select * into i from public.invitations where token_hash=private.registration_token_digest(p_token) and event_id=e.id for update;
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

alter function public.invitation_registration_context(text) owner to postgres;
alter function public.accept_event_invitation(text,text,integer) owner to postgres;
alter function public.decline_event_invitation(text) owner to postgres;
revoke all on function public.invitation_registration_context(text),public.accept_event_invitation(text,text,integer),public.decline_event_invitation(text)
 from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.invitation_registration_context(text),public.accept_event_invitation(text,text,integer),public.decline_event_invitation(text) to authenticated;
