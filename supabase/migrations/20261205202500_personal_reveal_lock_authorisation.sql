-- Reject unrelated and inactive callers before an event lock, preserving the
-- missing/inaccessible response even when another event is busy. Final scope
-- checks still run independently after acquiring the event lock.
create or replace function public.reveal_my_assignment(p_event_id uuid,p_expected_member uuid,p_expected_epoch text,p_expected_context text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid();e public.events;state jsonb;
begin
 if actor is null or auth.role() is distinct from 'authenticated' then raise exception using errcode='42501',message='Current participant required';end if;
 if p_expected_member is null or p_expected_epoch is null or p_expected_context is null or p_expected_context !~ '^[0-9a-f]{64}$' then raise exception using errcode='22023',message='Current participation and draw intent required';end if;
 perform 1 from auth.users where id=actor for share;
 perform 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor for share;
 if not found then raise exception using errcode='42501',message='Current session required';end if;
 perform 1 from public.profiles where id=actor for share;
 if not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active verified participant required';end if;
 perform 1 from public.event_members where event_id=p_event_id and user_id=actor;
 if not found then raise exception using errcode='P0002',message='Assignment unavailable';end if;
 select * into e from public.events where id=p_event_id for update;
 if not found then raise exception using errcode='P0002',message='Assignment unavailable';end if;
 state:=private.personal_assignment_state(e.id,p_expected_member,p_expected_epoch,false,p_expected_context);
 if state->>'state' not in('ready','revealed') then raise exception using errcode='P2001',message='Personal assignment unavailable';end if;
 update private.assignments set revealed_at=clock_timestamp() where event_id=e.id and draw_id=e.active_draw_id and giver_member_id=(state->>'member_id')::uuid and revealed_at is null;
 return private.personal_assignment_state(e.id,p_expected_member,p_expected_epoch,true,p_expected_context);
end $$;
alter function public.reveal_my_assignment(uuid,uuid,text,text) owner to postgres;
revoke all on function public.reveal_my_assignment(uuid,uuid,text,text) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.reveal_my_assignment(uuid,uuid,text,text) to authenticated;
