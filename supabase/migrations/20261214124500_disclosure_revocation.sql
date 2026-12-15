-- Revocation is durable: restoring an account or event must not revive a
-- previously authorized disclosure. No trigger stores mappings or OTPs.
create function private.revoke_assignment_disclosures() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_schema='public' and tg_table_name='profiles' then
  if new.account_status is distinct from old.account_status then
   update private.disclosure_authorizations set state='cancelled' where actor_id=new.id and state in('pending','armed','authorized');
  end if;
 elsif tg_table_schema='auth' and tg_table_name='users' then
  if new.email is distinct from old.email or new.email_confirmed_at is null or new.deleted_at is not null or coalesce(new.is_anonymous,false) or new.banned_until>clock_timestamp() then
   update private.disclosure_authorizations set state='cancelled' where actor_id=new.id and state in('pending','armed','authorized');
  end if;
 elsif tg_table_schema='auth' and tg_table_name='sessions' then
  if tg_op='DELETE' then
   update private.disclosure_authorizations set state='cancelled' where (origin_session_id=old.id or verified_session_id=old.id) and state in('pending','armed','authorized');
   return old;
  elsif new.user_id is distinct from old.user_id or new.not_after<=clock_timestamp() then
   update private.disclosure_authorizations set state='cancelled' where (origin_session_id=new.id or verified_session_id=new.id) and state in('pending','armed','authorized');
  end if;
 elsif tg_table_schema='public' and tg_table_name='events' then
  if new.active_draw_id is distinct from old.active_draw_id or new.organiser_id is distinct from old.organiser_id or new.status<>'draw_completed' or new.archived_at is not null or new.identity_revealed_at is not null then
   update private.disclosure_authorizations set state='cancelled' where event_id=new.id and state in('pending','armed','authorized');
  end if;
 end if;
 return new;
end $$;
alter function private.revoke_assignment_disclosures() owner to postgres;
revoke all on function private.revoke_assignment_disclosures() from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
create trigger disclosure_profile_revocation after update on public.profiles for each row execute function private.revoke_assignment_disclosures();
create trigger disclosure_auth_revocation after update on auth.users for each row execute function private.revoke_assignment_disclosures();
create trigger disclosure_session_revocation after update or delete on auth.sessions for each row execute function private.revoke_assignment_disclosures();
create trigger disclosure_event_revocation after update on public.events for each row execute function private.revoke_assignment_disclosures();
