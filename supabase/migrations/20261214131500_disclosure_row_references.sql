-- Event display names need not be unique. Stable draw-local numbers make
-- the authorized permutation unambiguous without exposing private row UUIDs.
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
 return jsonb_build_object('event_id',e.id,'draw_version',version,'disclosed_at',occurred,'assignments',rows);
end $$;

alter function public.disclose_event_assignments(uuid,uuid,boolean) owner to postgres;
revoke all on function public.disclose_event_assignments(uuid,uuid,boolean) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.disclose_event_assignments(uuid,uuid,boolean) to authenticated;
