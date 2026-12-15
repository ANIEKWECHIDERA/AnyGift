-- Final Sprint 5 review: even aggregate recovery/preparation reads must
-- reject a revoked or provider-expired caller session independently of JWT TTL.
create or replace function public.prepare_initial_draw(p_event_id uuid,p_request_id uuid,p_expected_version integer,p_confirmed boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();e public.events;r private.draw_requests;state jsonb;hash text;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from auth.sessions s where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp())) or not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=actor and p.account_status='active' and u.email is not null and btrim(u.email)<>'' and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=statement_timestamp())) then raise exception using errcode='42501',message='Active verified organiser required';end if;
 select * into e from public.events where id=p_event_id and organiser_id=actor;
 if not found then raise exception using errcode='P0002',message='Draw unavailable';end if;
 if p_request_id is null or p_expected_version is null or p_expected_version<1 or p_confirmed is distinct from true then raise exception using errcode='22023',message='Confirm the saved event and permanent registration lock';end if;
 hash:=private.draw_request_hash(e.id,actor,p_request_id,p_expected_version,p_confirmed);
 select * into r from private.draw_requests where event_id=e.id and actor_id=actor and request_id=p_request_id and operation='initial_draw';
 if found then
  if r.request_hash<>hash then raise exception using errcode='P2002',message='Draw request identifier conflict';end if;
  return jsonb_build_object('receipt',r.receipt);
 end if;
 if e.first_draw_id is not null then raise exception using errcode='P2003',message='Initial draw already committed';end if;
 if e.version<>p_expected_version then raise exception using errcode='40001',message='Event changed';end if;
 state:=private.initial_draw_snapshot(e);
 if not (state->>'ready')::boolean then raise exception using errcode='P2004',message='Draw requirements are outstanding';end if;
 return jsonb_build_object('snapshot',state);
end $$;
alter function private.initial_draw_snapshot(public.events) owner to postgres;
alter function public.prepare_initial_draw(uuid,uuid,integer,boolean) owner to postgres;
revoke all on function private.initial_draw_snapshot(public.events),public.prepare_initial_draw(uuid,uuid,integer,boolean) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.prepare_initial_draw(uuid,uuid,integer,boolean) to authenticated;
-- An owner may view aggregate completion even after losing the HTTP request ID.
create or replace function public.initial_draw_receipt(p_event_id uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();e public.events;r jsonb;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not private.draw_identity_eligible(actor) or not private.draw_session_live(actor,(auth.jwt()->>'session_id')::uuid) then raise exception using errcode='42501',message='Active verified organiser required';end if;
 select * into e from public.events where id=p_event_id and organiser_id=actor;
 if not found then raise exception using errcode='P0002',message='Draw unavailable';end if;
 select receipt into r from private.draw_requests where event_id=e.id and actor_id=actor and draw_id=e.first_draw_id;
 return r;
end $$;
alter function public.initial_draw_receipt(uuid) owner to postgres;
revoke all on function public.initial_draw_receipt(uuid) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.initial_draw_receipt(uuid) to authenticated;
