-- Recheck session clocks after challenge-row waits and all projection/writes.
-- A row lock prevents logout, but cannot stop a configured lifetime elapsing.
create or replace function public.arm_assignment_disclosure(p_payload text,p_key_id uuid,p_mac text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare b jsonb;e public.events;c private.disclosure_authorizations;u auth.users;fingerprint text;
begin
 b:=private.disclosure_attestation(p_payload,p_key_id,p_mac);
 if b->>'purpose' is distinct from 'arm_disclosure' or b->>'actor' is distinct from auth.uid()::text
  or (select count(*) from jsonb_object_keys(b))<>5 then raise exception using errcode='42501',message='Disclosure authority unavailable';end if;
 e:=private.disclosure_event((b->>'event')::uuid);
 select * into c from private.disclosure_authorizations where id=(b->>'challenge')::uuid and event_id=e.id and actor_id=auth.uid() for update;
 if not found or c.origin_session_id is distinct from (auth.jwt()->>'session_id')::uuid or c.draw_id<>e.active_draw_id or c.state<>'pending' or c.challenge_expires_at<=clock_timestamp()
  or (b->>'expires')::numeric<extract(epoch from clock_timestamp()) then raise exception using errcode='P5402',message='Request a fresh disclosure code';end if;
 select * into u from auth.users where id=auth.uid();
 fingerprint:=encode(extensions.digest(regexp_replace(coalesce(u.recovery_token,''),'^pkce_',''),'sha256'),'hex');
 if regexp_replace(coalesce(u.recovery_token,''),'^pkce_','') !~ '^[0-9a-f]{56}$' or u.recovery_sent_at is null or u.recovery_sent_at<c.created_at
  or fingerprint=c.previous_otp_fingerprint or encode(extensions.digest(lower(u.email),'sha256'),'hex')<>c.email_fingerprint then raise exception using errcode='P5402',message='A newly issued verification code is required';end if;
 update private.disclosure_authorizations set state='armed',otp_fingerprint=fingerprint,provider_sent_at=u.recovery_sent_at where id=c.id;
 if not private.draw_session_live(auth.uid(),c.origin_session_id) or not private.draw_session_live(auth.uid(),(auth.jwt()->>'session_id')::uuid) then raise exception using errcode='42501',message='Current session required';end if;
 if (b->>'expires')::numeric<extract(epoch from clock_timestamp()) or c.challenge_expires_at<=clock_timestamp() then raise exception using errcode='P5402',message='Fresh verification required';end if;
 return jsonb_build_object('challenge_id',c.id,'challenge_expires_at',c.challenge_expires_at);
end $$;

create or replace function public.authorize_assignment_disclosure(p_payload text,p_key_id uuid,p_mac text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare b jsonb;e public.events;c private.disclosure_authorizations;measured timestamptz;session uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 b:=private.disclosure_attestation(p_payload,p_key_id,p_mac);
 if b->>'purpose' is distinct from 'verify_disclosure' or b->>'actor' is distinct from auth.uid()::text or b->>'session' is distinct from session::text
  or (select count(*) from jsonb_object_keys(b))<>7 then raise exception using errcode='42501',message='Disclosure authority unavailable';end if;
 select * into c from private.disclosure_authorizations where id=(b->>'challenge')::uuid and event_id=(b->>'event')::uuid and actor_id=auth.uid();
 if not found then raise exception using errcode='P5402',message='Request a fresh disclosure code';end if;
 e:=private.disclosure_event(c.event_id,c.origin_session_id);
 select * into c from private.disclosure_authorizations where id=c.id for update;
 measured:=clock_timestamp();
 if c.state<>'armed' or c.draw_id<>e.active_draw_id or c.challenge_expires_at<=measured or c.origin_session_id=session or b->>'otp_fingerprint' is distinct from c.otp_fingerprint
  or (b->>'expires')::numeric<extract(epoch from measured) or not exists(select 1 from auth.sessions s join auth.mfa_amr_claims amr on amr.session_id=s.id
   where s.id=session and s.user_id=auth.uid() and s.created_at>=c.provider_sent_at and amr.authentication_method='otp' and amr.created_at>=c.provider_sent_at)
  or not exists(select 1 from auth.users u where u.id=auth.uid() and encode(extensions.digest(lower(u.email),'sha256'),'hex')=c.email_fingerprint) then raise exception using errcode='P5402',message='Fresh verification for this operation required';end if;
 update private.disclosure_authorizations set state='authorized',verified_session_id=session,verified_at=measured,authorization_expires_at=least(measured+interval '5 minutes',challenge_expires_at) where id=c.id returning * into c;
 if not private.draw_session_live(auth.uid(),c.origin_session_id) or not private.draw_session_live(auth.uid(),(auth.jwt()->>'session_id')::uuid) then raise exception using errcode='42501',message='Current session required';end if;
 if (b->>'expires')::numeric<extract(epoch from clock_timestamp()) or c.challenge_expires_at<=clock_timestamp() then raise exception using errcode='P5402',message='Fresh verification required';end if;
 return jsonb_build_object('authorization_id',c.id,'expires_at',c.authorization_expires_at);
end $$;

-- Deliberate one-use disclosure. Audit failure rolls back consumption; a lost
-- successful response requires fresh verification, never mapping recovery.
create or replace function public.disclose_event_assignments(p_event_id uuid,p_authorization_id uuid,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare e public.events;c private.disclosure_authorizations;version integer;occurred timestamptz;rows jsonb;
begin
 if p_confirmed is distinct from true then raise exception using errcode='42501',message='Deliberate disclosure confirmation required';end if;
 select * into c from private.disclosure_authorizations where id=p_authorization_id and event_id=p_event_id and actor_id=auth.uid();
 if not found then raise exception using errcode='P5402',message='Fresh disclosure verification required';end if;
 e:=private.disclosure_event(p_event_id,c.origin_session_id);
 select * into c from private.disclosure_authorizations where id=c.id for update;
 occurred:=clock_timestamp();
 if c.state<>'authorized' or c.verified_session_id is distinct from (auth.jwt()->>'session_id')::uuid or c.draw_id<>e.active_draw_id
  or c.authorization_expires_at<=occurred or c.challenge_expires_at<=occurred then raise exception using errcode='P5402',message='Fresh disclosure verification required';end if;
 select version_number into version from private.draw_runs where id=e.active_draw_id and event_id=e.id and status='active';
 insert into private.assignment_disclosure_audit(event_id,draw_id,draw_version,actor_id,authorization_id,occurred_at) values(e.id,e.active_draw_id,version,auth.uid(),c.id,occurred);
 update private.disclosure_authorizations set state='consumed',consumed_at=occurred where id=c.id;
 with roster as materialized(select member_id,row_number() over(order by member_id) as reference from private.draw_members where event_id=e.id and draw_id=e.active_draw_id)
 select jsonb_agg(jsonb_build_object('row',gref.reference,'recipient_row',rref.reference,'giver_display_name',g.display_name,'recipient_display_name',r.display_name) order by gref.reference) into rows
  from private.assignments a join public.event_members g on g.event_id=a.event_id and g.id=a.giver_member_id
   join public.event_members r on r.event_id=a.event_id and r.id=a.recipient_member_id
   join roster gref on gref.member_id=a.giver_member_id join roster rref on rref.member_id=a.recipient_member_id
  where a.event_id=e.id and a.draw_id=e.active_draw_id;
 if not private.draw_session_live(auth.uid(),c.origin_session_id) or not private.draw_session_live(auth.uid(),c.verified_session_id) then raise exception using errcode='42501',message='Current session required';end if;
 if c.authorization_expires_at<=clock_timestamp() or c.challenge_expires_at<=clock_timestamp() then raise exception using errcode='P5402',message='Fresh verification required';end if;
 return jsonb_build_object('event_id',e.id,'draw_version',version,'disclosed_at',occurred,'assignments',rows);
end $$;

create or replace function public.my_recipient_profile(p_event_id uuid,p_expected_member uuid,p_expected_epoch text,p_expected_context text) returns jsonb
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
  or m.approval_status not in('approved','not_required') or p.completed_at is null or p.confirmed_epoch<>m.gifting_epoch or not private.gifting_structure_valid(p) then if not private.draw_session_live(actor,(auth.jwt()->>'session_id')::uuid) then raise exception using errcode='42501',message='Current session required';end if;return result;end if;
 select coalesce(jsonb_agg(jsonb_build_object('item_name',w.item_name,'description',w.description,'product_url',w.product_url,'display_order',w.display_order) order by w.display_order),'[]'::jsonb)
  into items from public.wishlist_items w where w.gift_profile_id=p.id;
 if not private.draw_session_live(actor,(auth.jwt()->>'session_id')::uuid) then raise exception using errcode='42501',message='Current session required';end if;
 return result||jsonb_build_object('preferences_available',true,'preferences',jsonb_build_object(
  'gift_preference_mode',p.gift_preference_mode,'wishlist_items',items,'favourite_colours',p.favourite_colours,'hobbies',p.hobbies,
  'favourite_brands',p.favourite_brands,'clothing_size',p.clothing_size,'shoe_size',p.shoe_size,'gifts_to_avoid',p.gifts_to_avoid,
  'gift_restrictions',p.gift_restrictions,'personal_note',p.personal_note));
end $$;
alter function public.my_recipient_profile(uuid,uuid,text,text) owner to postgres;
revoke all on function public.my_recipient_profile(uuid,uuid,text,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.my_recipient_profile(uuid,uuid,text,text) to authenticated;
alter function public.arm_assignment_disclosure(text,uuid,text) owner to postgres;
revoke all on function public.arm_assignment_disclosure(text,uuid,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.arm_assignment_disclosure(text,uuid,text) to authenticated;
alter function public.authorize_assignment_disclosure(text,uuid,text) owner to postgres;
revoke all on function public.authorize_assignment_disclosure(text,uuid,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.authorize_assignment_disclosure(text,uuid,text) to authenticated;
alter function public.disclose_event_assignments(uuid,uuid,boolean) owner to postgres;
revoke all on function public.disclose_event_assignments(uuid,uuid,boolean) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.disclose_event_assignments(uuid,uuid,boolean) to authenticated;
