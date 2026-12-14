-- An owner may view aggregate completion even after losing the HTTP request ID.
create function public.initial_draw_receipt(p_event_id uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();e public.events;r jsonb;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active verified organiser required';end if;
 select * into e from public.events where id=p_event_id and organiser_id=actor;
 if not found then raise exception using errcode='P0002',message='Draw unavailable';end if;
 select receipt into r from private.draw_requests where event_id=e.id and actor_id=actor and draw_id=e.first_draw_id;
 return r;
end $$;
alter function public.initial_draw_receipt(uuid) owner to postgres;
revoke all on function public.initial_draw_receipt(uuid) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.initial_draw_receipt(uuid) to authenticated;
