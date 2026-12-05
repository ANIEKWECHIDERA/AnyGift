-- Keep the existing confirmed-event workspace/RLS contract unchanged. The
-- dashboard gets a separate minimal card projection for historical applicants.
create function public.my_event_summaries() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
  if actor is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=actor and account_status='active') then
    raise exception using errcode='42501',message='Active account required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'theme',e.theme,'status',e.status,'exchange_date',e.exchange_date,
    'viewer_is_organiser',e.organiser_id=actor,
    'viewer_is_participant',coalesce(m.is_participant and m.membership_status='accepted' and m.approval_status in ('approved','not_required'),false),
    'participant_access',coalesce(m.is_participant and e.status<>'draft',false),
    'participant_outcome',case when not coalesce(m.is_participant,false) then null when m.membership_status='withdrawn' then 'Withdrawn'
      when m.membership_status='removed' then 'Removed' when m.approval_status='pending' then 'Pending approval' when m.approval_status='rejected' then 'Request rejected' else 'Registered' end)
    order by e.created_at desc,e.id),'[]'::jsonb) into result from public.events e
    left join public.event_members m on m.event_id=e.id and m.user_id=actor
    where e.organiser_id=actor or (e.status<>'draft' and m.is_participant);
  return result;
end $$;
alter function public.my_event_summaries() owner to postgres;
revoke all on function public.my_event_summaries() from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.my_event_summaries() to authenticated;
