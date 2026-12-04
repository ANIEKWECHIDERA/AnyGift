-- Preserve v1 hashes exactly while excluding unrelated future table columns.
-- Normalize all SQL data/parse errors, including invalid timezone displacement.
create or replace function public.create_draft_event(p_creation_key uuid, p_config jsonb default '{}'::jsonb)
returns table(event_id uuid,organiser_membership_id uuid,version integer,status public.event_status)
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare actor uuid:=auth.uid(); input jsonb:=coalesce(p_config,'{}'::jsonb); item record;
  candidate public.events; signature bytea; existing public.events; result_id uuid;
begin
  if actor is null or auth.role() is distinct from 'authenticated' then
    raise exception using errcode='42501',message='Authenticated active account required';
  end if;
  perform 1 from public.profiles p where p.id=actor and p.account_status='active' for share;
  if not found then raise exception using errcode='42501',message='Authenticated active account required'; end if;
  if p_creation_key is null or pg_catalog.jsonb_typeof(input)<>'object' then
    raise exception using errcode='22023',message='A creation key and draft configuration object are required';
  end if;
  for item in select key,value from pg_catalog.jsonb_each(input) loop
    if item.key not in ('name','description','theme','cover_image_path','exchange_at','registration_deadline','timezone','location','exchange_type',
      'budget_type','budget_min','budget_max','currency','registration_mode','participant_limit','organiser_participates','anonymous_chat_enabled','identity_reveal_enabled','instructions') then
      raise exception using errcode='22023',message='Unexpected draft configuration field';
    end if;
    if item.value='null'::jsonb then
      if item.key in ('theme','budget_type','registration_mode','participant_limit','organiser_participates','anonymous_chat_enabled','identity_reveal_enabled') then
        raise exception using errcode='22023',message='Invalid draft configuration';
      end if;
      continue;
    end if;
    if pg_catalog.jsonb_typeof(item.value) <> (case when item.key in ('budget_min','budget_max','participant_limit') then 'number'
      when item.key in ('organiser_participates','anonymous_chat_enabled','identity_reveal_enabled') then 'boolean' else 'string' end) then
      raise exception using errcode='22023',message='Invalid draft configuration value type';
    end if;
    if item.key in ('budget_min','budget_max') and pg_catalog.scale((input->>item.key)::numeric)>2 then
      raise exception using errcode='22023',message='Amounts support at most two decimal places';
    end if;
    if item.key in ('exchange_at','registration_deadline') and (input->>item.key) !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?([Zz]|[+-]\d{2}:\d{2})$' then
      raise exception using errcode='22023',message='Dates require ISO 8601 timestamps with an explicit offset';
    end if;
  end loop;
  select * into candidate from pg_catalog.jsonb_populate_record(null::public.events,input);
  candidate.name:=nullif(pg_catalog.btrim(candidate.name),'');
  candidate.description:=nullif(pg_catalog.btrim(candidate.description),'');
  candidate.location:=nullif(pg_catalog.btrim(candidate.location),'');
  candidate.instructions:=nullif(pg_catalog.btrim(candidate.instructions),'');
  candidate.theme:=coalesce(candidate.theme,'classic');
  candidate.budget_type:=coalesce(candidate.budget_type,'none');
  candidate.registration_mode:=coalesce(candidate.registration_mode,'open');
  candidate.participant_limit:=coalesce(candidate.participant_limit,50);
  candidate.organiser_participates:=coalesce(candidate.organiser_participates,false);
  candidate.anonymous_chat_enabled:=coalesce(candidate.anonymous_chat_enabled,true);
  candidate.identity_reveal_enabled:=coalesce(candidate.identity_reveal_enabled,false);
  signature:=extensions.digest(pg_catalog.convert_to((select pg_catalog.jsonb_object_agg(part.key,part.value) from pg_catalog.jsonb_each(pg_catalog.to_jsonb(candidate)) part where part.key=any(array['name','description','theme','cover_image_path','exchange_at','registration_deadline','timezone','location','exchange_type','budget_type','budget_min','budget_max','currency','registration_mode','participant_limit','organiser_participates','anonymous_chat_enabled','identity_reveal_enabled','instructions']))::text,'UTF8'),'sha256');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('anygift:create:'||actor::text||':'||p_creation_key::text,0));
  select * into existing from public.events e where e.organiser_id=actor and e.creation_key=p_creation_key;
  if found then
    if existing.creation_request_hash<>signature then raise exception using errcode='23505',message='Creation key already used with different configuration'; end if;
    result_id:=existing.id;
  else
    insert into public.events(organiser_id,name,description,theme,cover_image_path,exchange_at,registration_deadline,timezone,location,exchange_type,
      budget_type,budget_min,budget_max,currency,registration_mode,participant_limit,organiser_participates,anonymous_chat_enabled,identity_reveal_enabled,instructions,creation_key,creation_request_hash)
    values(actor,candidate.name,candidate.description,candidate.theme,candidate.cover_image_path,candidate.exchange_at,candidate.registration_deadline,candidate.timezone,candidate.location,candidate.exchange_type,
      candidate.budget_type,candidate.budget_min,candidate.budget_max,candidate.currency,candidate.registration_mode,candidate.participant_limit,candidate.organiser_participates,candidate.anonymous_chat_enabled,candidate.identity_reveal_enabled,candidate.instructions,p_creation_key,signature)
    returning id into result_id;
    insert into public.event_members(event_id,user_id,is_organiser,is_participant,display_name)
      select result_id,actor,true,candidate.organiser_participates,p.full_name from public.profiles p where p.id=actor;
  end if;
  return query select e.id,m.id,e.version,e.status from public.events e join public.event_members m on m.event_id=e.id and m.is_organiser where e.id=result_id;
exception when data_exception or not_null_violation or check_violation then
  raise exception using errcode='22023',message='Invalid draft event configuration';
end $$;

alter function public.create_draft_event(uuid,jsonb) owner to postgres;
revoke all on function public.create_draft_event(uuid,jsonb) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.create_draft_event(uuid,jsonb) to authenticated;
