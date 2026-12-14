-- Task 5.3C: personal availability and deliberate reveal, never raw SELECT.
create function private.personal_assignment_state(p_event_id uuid,p_expected_member uuid,p_expected_epoch text,p_include_recipient boolean,p_expected_context text default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();e public.events;m public.event_members;a private.assignments;context text;result jsonb;draw_version integer;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active verified participant required';end if;
 select * into m from public.event_members where event_id=p_event_id and user_id=actor;
 if not found then raise exception using errcode='P0002',message='Assignment unavailable';end if;
 select * into e from public.events where id=m.event_id;
 if (p_expected_member is not null or p_expected_epoch is not null) and (p_expected_member is distinct from m.id or p_expected_epoch is distinct from m.gifting_epoch::text) then raise exception using errcode='40001',message='Participation intent changed';end if;
 result:=jsonb_build_object('event_id',e.id,'member_id',m.id,'participation_epoch',m.gifting_epoch::text,'state','unavailable','draw_context',null,'draw_version',null,'revealed_at',null);
 if not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in('approved','not_required') then return result;end if;
 if e.first_draw_id is null and e.status in('registration_open','registration_closed') then return result||jsonb_build_object('state','waiting');end if;
 -- Cancelled/archived and future lifecycle transitions require explicit review.
 if e.status<>'draw_completed' or e.active_draw_id is null then return result;end if;
 select d.version_number into draw_version from private.draw_runs d join private.draw_members s on s.draw_id=d.id and s.event_id=d.event_id
  where d.id=e.active_draw_id and d.event_id=e.id and d.status='active' and s.member_id=m.id and s.gifting_epoch=m.gifting_epoch;
 if not found then return result;end if;
 select * into a from private.assignments where event_id=e.id and draw_id=e.active_draw_id and giver_member_id=m.id;
 if not found then return result;end if;
 context:=encode(extensions.digest(jsonb_build_array('personal_reveal',e.id,e.active_draw_id,m.id,actor,m.gifting_epoch)::text,'sha256'),'hex');
 if p_expected_context is not null and p_expected_context is distinct from context then raise exception using errcode='40001',message='Active draw intent changed';end if;
 result:=result||jsonb_build_object('state',case when a.revealed_at is null then 'ready' else 'revealed' end,'draw_context',context,'draw_version',draw_version,'revealed_at',a.revealed_at);
 if a.revealed_at is not null and p_include_recipient then
  return result||jsonb_build_object('recipient_display_name',(select display_name from public.event_members where event_id=e.id and id=a.recipient_member_id));
 end if;
 return result;
end $$;
create function public.my_assignment_availability(p_event_id uuid,p_expected_member uuid default null,p_expected_epoch text default null,p_include_recipient boolean default true) returns jsonb
language sql volatile security definer set search_path='' as $$
 select private.personal_assignment_state(p_event_id,p_expected_member,p_expected_epoch,p_include_recipient)
$$;
create function public.reveal_my_assignment(p_event_id uuid,p_expected_member uuid,p_expected_epoch text,p_expected_context text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid();e public.events;state jsonb;
begin
 if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Current participant required';end if;
 if p_expected_member is null or p_expected_epoch is null or p_expected_context is null or p_expected_context !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='Current participation and draw intent required';end if;
 perform 1 from auth.users where id=actor for share;
 perform 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor for share;
 if not found then raise exception using errcode='42501',message='Current session required';end if;
 perform 1 from public.profiles where id=actor for share;
 select * into e from public.events where id=p_event_id for update;
 if not found then raise exception using errcode='P0002',message='Assignment unavailable';end if;
 state:=private.personal_assignment_state(e.id,p_expected_member,p_expected_epoch,false,p_expected_context);
 if state->>'state' not in('ready','revealed') then raise exception using errcode='P2001',message='Personal assignment unavailable';end if;
 update private.assignments set revealed_at=clock_timestamp() where event_id=e.id and draw_id=e.active_draw_id and giver_member_id=(state->>'member_id')::uuid and revealed_at is null;
 return private.personal_assignment_state(e.id,p_expected_member,p_expected_epoch,true,p_expected_context);
end $$;
alter function private.personal_assignment_state(uuid,uuid,text,boolean,text) owner to postgres;
alter function public.my_assignment_availability(uuid,uuid,text,boolean) owner to postgres;
alter function public.reveal_my_assignment(uuid,uuid,text,text) owner to postgres;
revoke all on function private.personal_assignment_state(uuid,uuid,text,boolean,text),public.my_assignment_availability(uuid,uuid,text,boolean),public.reveal_my_assignment(uuid,uuid,text,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.my_assignment_availability(uuid,uuid,text,boolean),public.reveal_my_assignment(uuid,uuid,text,text) to authenticated;
