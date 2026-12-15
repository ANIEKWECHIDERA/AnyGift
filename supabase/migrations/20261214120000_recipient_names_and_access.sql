-- Task 5.4A: own event names and assignment-aware recipient projection.
-- Existing historical draws remain valid; this gate applies to NEW draws only.
create function private.participant_name_valid(value text) returns boolean
language sql immutable set search_path='' as $$
 select value is not null and private.gift_trim(value)<>'' and private.gift_text_valid(value,200,false)
$$;
alter function private.participant_name_valid(text) owner to postgres;
revoke all on function private.participant_name_valid(text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;

create function public.save_my_event_name(p_event_id uuid,p_expected_version integer,p_expected_event_version integer,p_display_name text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid(); e public.events; m public.event_members; name text:=private.gift_trim(p_display_name);
begin
 if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Active participant required';end if;
 perform 1 from auth.users where id=actor for share;
 perform 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor for share;
 if not found then raise exception using errcode='42501',message='Current session required';end if;
 perform 1 from public.profiles where id=actor for share;
 if not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active participant required';end if;
 select * into m from public.event_members where event_id=p_event_id and user_id=actor;
 if not found or not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in('approved','not_required') then raise exception using errcode='P0002',message='Membership unavailable';end if;
 select * into e from public.events where id=p_event_id for update;
 select * into m from public.event_members where event_id=e.id and user_id=actor for update;
 if e.first_draw_id is not null or e.status not in('registration_open','registration_closed') or e.archived_at is not null then raise exception using errcode='P2001',message='Names are fixed after the first draw';end if;
 if not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in('approved','not_required') then raise exception using errcode='P0002',message='Membership unavailable';end if;
 if p_expected_version is null or p_expected_event_version is null or m.version<>p_expected_version or e.version<>p_expected_event_version then raise exception using errcode='40001',message='Saved configuration changed';end if;
 if not private.participant_name_valid(name) then raise exception using errcode='22023',message='Meaningful event name of 1-200 characters required';end if;
 if m.display_name is distinct from name then
  update public.event_members set display_name=name,version=version+1 where id=m.id returning * into m;
  update public.events set version=version+1 where id=e.id returning * into e;
 end if;
 return jsonb_build_object('display_name',m.display_name,'member_version',m.version,'event_version',e.version);
end $$;
alter function public.save_my_event_name(uuid,integer,integer,text) owner to postgres;
revoke all on function public.save_my_event_name(uuid,integer,integer,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.save_my_event_name(uuid,integer,integer,text) to authenticated;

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
  available:=e.status in ('registration_open','registration_closed') and e.archived_at is null and e.identity_revealed_at is null;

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

create or replace function private.initial_draw_state(e public.events) returns jsonb language plpgsql volatile set search_path='' as $$
declare state jsonb; roster jsonb; gifts jsonb; ready boolean;
begin
 state:=private.matching_state(e);
 select coalesce(jsonb_agg(jsonb_build_object('member_id',m.id,'epoch',m.gifting_epoch::text) order by m.id),'[]'::jsonb),
  coalesce(jsonb_agg(jsonb_build_array(m.id,m.user_id,m.gifting_epoch,p.version,p.confirmed_epoch,p.completed_at) order by m.id),'[]'::jsonb),
  coalesce(bool_and(private.participant_name_valid(m.display_name) and private.draw_identity_eligible(m.user_id) and p.completed_at is not null and p.confirmed_epoch=m.gifting_epoch and private.gifting_structure_valid(p)),false)
 into roster,gifts,ready
 from public.event_members m left join public.gift_profiles p on p.event_id=m.event_id and p.member_id=m.id
 where m.event_id=e.id and m.is_participant and m.membership_status='accepted' and m.approval_status in('approved','not_required');
 ready:=ready and private.draw_identity_eligible(e.organiser_id) and e.first_draw_id is null
  and e.status in('registration_open','registration_closed') and e.archived_at is null and e.identity_revealed_at is null
  and jsonb_array_length(roster) between 3 and 50 and e.participant_limit between 3 and 50 and jsonb_array_length(roster)<=e.participant_limit
  and not exists(select 1 from public.join_requests r join public.event_members m on m.event_id=r.event_id and m.id=r.member_id
   where r.event_id=e.id and r.status='pending' and r.registration_round=jsonb_array_length(m.registration_history)+1)
  and (select count(*)=1 and coalesce(bool_and(m.user_id=e.organiser_id and m.membership_status='accepted' and m.approval_status='not_required' and m.is_participant=e.organiser_participates),false)
   from public.event_members m where m.event_id=e.id and m.is_organiser);
 return state||jsonb_build_object('roster',roster,'ready',coalesce(ready,false),'input_context',
  encode(extensions.digest(jsonb_build_array(state->>'input_context',gifts)::text,'sha256'),'hex'));
end $$;

-- Pre-generation is a coherent read-only calling-statement snapshot. Final
-- commitment deliberately retains the separate VOLATILE post-lock base reads.
create or replace function private.initial_draw_snapshot(e public.events) returns jsonb
language sql stable security definer set search_path='' as $$
 with state as materialized(select private.matching_state(e) value),
 roster as materialized(select m.id,m.user_id,m.gifting_epoch,p.version,p.confirmed_epoch,p.completed_at
  from public.event_members m left join public.gift_profiles p on p.event_id=m.event_id and p.member_id=m.id
  where m.event_id=e.id and m.is_participant and m.membership_status='accepted' and m.approval_status in('approved','not_required')),
 payload as(select coalesce(jsonb_agg(jsonb_build_object('member_id',id,'epoch',gifting_epoch::text) order by id),'[]'::jsonb) members,
  coalesce(jsonb_agg(jsonb_build_array(id,user_id,gifting_epoch,version,confirmed_epoch,completed_at) order by id),'[]'::jsonb) gifts from roster)
 select state.value||jsonb_build_object('roster',payload.members,'ready',
  coalesce((public.event_draw_readiness(e.id)->>'preliminary_ready')::boolean,false) and e.first_draw_id is null
  and exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=e.organiser_id and p.account_status='active'
   and u.email is not null and btrim(u.email)<>'' and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
   and (u.banned_until is null or u.banned_until<=statement_timestamp())),
  'input_context',encode(extensions.digest(jsonb_build_array(state.value->>'input_context',payload.gifts)::text,'sha256'),'hex'))
 from state cross join payload
$$;
alter function private.initial_draw_snapshot(public.events) owner to postgres;
alter function private.initial_draw_state(public.events) owner to postgres;
revoke all on function private.initial_draw_snapshot(public.events),private.initial_draw_state(public.events) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;

-- Serialize current account/session eligibility with provider changes. Resolve
-- only a personally revealed assignment before acquiring any event lock.
create function public.my_recipient_profile(p_event_id uuid,p_expected_member uuid,p_expected_epoch text,p_expected_context text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid(); recipient_user uuid; recipient_member uuid; e public.events;
 state jsonb; m public.event_members; p public.gift_profiles; result jsonb; items jsonb;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active participant required';end if;
 if p_expected_member is null or p_expected_epoch is null or p_expected_context is null or p_expected_context !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='Current participation intent required';end if;
 state:=private.personal_assignment_state(p_event_id,p_expected_member,p_expected_epoch,false,p_expected_context);
 if state->>'state'<>'revealed' then raise exception using errcode='P0002',message='Recipient unavailable';end if;
 select r.user_id,r.id into recipient_user,recipient_member from public.events ev
  join private.assignments a on a.event_id=ev.id and a.draw_id=ev.active_draw_id and a.giver_member_id=p_expected_member
  join public.event_members r on r.event_id=a.event_id and r.id=a.recipient_member_id where ev.id=p_event_id;
 if not found then raise exception using errcode='P0002',message='Recipient unavailable';end if;
 perform 1 from auth.users where id in(actor,recipient_user) order by id for share;
 perform 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor for share;
 if not found then raise exception using errcode='42501',message='Current session required';end if;
 perform 1 from public.profiles where id in(actor,recipient_user) order by id for share;
 if not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active participant required';end if;
 select * into e from public.events where id=p_event_id for share;
 state:=private.personal_assignment_state(e.id,p_expected_member,p_expected_epoch,false,p_expected_context);
 if state->>'state'<>'revealed' or e.archived_at is not null or e.identity_revealed_at is not null then raise exception using errcode='P0002',message='Recipient unavailable';end if;
 select r.* into m from private.assignments a join public.event_members r on r.id=a.recipient_member_id and r.event_id=a.event_id
  join private.draw_members dm on dm.event_id=a.event_id and dm.draw_id=a.draw_id and dm.member_id=r.id and dm.gifting_epoch=r.gifting_epoch
  where a.event_id=e.id and a.draw_id=e.active_draw_id and a.giver_member_id=p_expected_member and a.revealed_at is not null;
 if not found or m.id<>recipient_member or m.user_id<>recipient_user then raise exception using errcode='40001',message='Assignment context changed';end if;
 result:=jsonb_build_object('event_id',e.id,'member_id',p_expected_member,'participation_epoch',state->>'participation_epoch',
  'draw_context',state->>'draw_context','recipient_display_name',m.display_name,'preferences_available',false,'preferences',null);
 select * into p from public.gift_profiles where event_id=e.id and member_id=m.id;
 if not found or not private.draw_identity_eligible(m.user_id) or not m.is_participant or m.membership_status<>'accepted'
  or m.approval_status not in('approved','not_required') or p.completed_at is null or p.confirmed_epoch<>m.gifting_epoch or not private.gifting_structure_valid(p) then return result;end if;
 select coalesce(jsonb_agg(jsonb_build_object('item_name',w.item_name,'description',w.description,'product_url',w.product_url,'display_order',w.display_order) order by w.display_order),'[]'::jsonb)
  into items from public.wishlist_items w where w.gift_profile_id=p.id;
 return result||jsonb_build_object('preferences_available',true,'preferences',jsonb_build_object(
  'gift_preference_mode',p.gift_preference_mode,'wishlist_items',items,'favourite_colours',p.favourite_colours,'hobbies',p.hobbies,
  'favourite_brands',p.favourite_brands,'clothing_size',p.clothing_size,'shoe_size',p.shoe_size,'gifts_to_avoid',p.gifts_to_avoid,
  'gift_restrictions',p.gift_restrictions,'personal_note',p.personal_note));
end $$;
alter function public.my_recipient_profile(uuid,uuid,text,text) owner to postgres;
revoke all on function public.my_recipient_profile(uuid,uuid,text,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.my_recipient_profile(uuid,uuid,text,text) to authenticated;
