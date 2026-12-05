-- Task 4.1: private, event-specific gifting drafts and transactional wishlists.
create type public.gift_preference_mode as enum ('wishlist','surprise');
revoke all on type public.gift_preference_mode from public,anon,authenticated,service_role;
grant usage on type public.gift_preference_mode to authenticated;

-- A roster eligibility transition starts a new confirmation period. Retaining
-- preferences never retains draw readiness across withdrawal/removal/rejoining
-- or the controlling organiser stopping/resuming gift participation.
alter table public.event_members add column gifting_epoch bigint not null default 1 check(gifting_epoch>0);
create function private.advance_gifting_epoch() returns trigger
language plpgsql set search_path='' as $$
declare was_eligible boolean; now_eligible boolean;
begin
  if tg_op='INSERT' then
    if new.gifting_epoch<>1 then raise exception using errcode='23514',message='Protected participation epoch'; end if;
  else
    if new.gifting_epoch<>old.gifting_epoch then raise exception using errcode='23514',message='Protected participation epoch'; end if;
    was_eligible:=old.is_participant and old.membership_status='accepted' and old.approval_status in ('approved','not_required');
    now_eligible:=new.is_participant and new.membership_status='accepted' and new.approval_status in ('approved','not_required');
    if was_eligible is distinct from now_eligible then new.gifting_epoch:=old.gifting_epoch+1; end if;
  end if;
  return new;
end $$;
create trigger event_members_gifting_epoch before insert or update on public.event_members for each row execute function private.advance_gifting_epoch();

create function private.gift_trim(value text) returns text
language sql immutable set search_path='' as $$
 select pg_catalog.btrim(value,E' \t\n\r\f\013'||U&'\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$$;
create function private.gift_text_valid(value text,maximum integer,multiline boolean default true) returns boolean
language sql immutable set search_path='' as $$
 select value is null or (value=private.gift_trim(value) and char_length(value) between 1 and maximum and
   (case when multiline then translate(value,E'\n\r\t','') else value end) !~ '[[:cntrl:]]')
$$;
create function private.gift_colours_valid(value text[]) returns boolean
language sql immutable set search_path='' as $$
 select value is not null and cardinality(value)<=10 and coalesce(array_ndims(value),1)=1 and
   not exists(select 1 from unnest(value) colour where colour is null or not private.gift_text_valid(colour,40,false))
$$;
create function private.gift_url_valid(value text) returns boolean
language plpgsql immutable set search_path='' as $$
declare authority text; host text; port text;
begin
  if value is null then return true; end if;
  if char_length(value)>2048 or value ~ '[^!-~]' or position(E'\\' in value)>0 or
    value ~* '%(0[0-9a-f]|1[0-9a-f]|7f|5c)' or value !~ '^https?://' then return false; end if;
  authority:=substring(value from '^https?://([^/?#]+)');
  if authority is null or position('@' in authority)>0 or position('%' in authority)>0 then return false; end if;
  if left(authority,1)='[' then
    if authority !~ '^\[[0-9A-Fa-f:.]+\](:[0-9]{1,5})?$' then return false; end if;
    host:=substring(authority from '^\[([^]]+)\]');
    if pg_catalog.family(host::inet)<>6 then return false; end if;
    port:=substring(authority from '\]:([0-9]+)$');
  else
    if authority !~ '^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?$' then return false; end if;
    host:=split_part(authority,':',1); port:=nullif(split_part(authority,':',2),'');
    if host ~ '(^|\.)-|-(\.|$)|\.\.' then return false; end if;
  end if;
  return port is null or port::integer between 1 and 65535;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end $$;

create table public.gift_profiles (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.events(id) on delete cascade,
 member_id uuid not null unique,
 gift_preference_mode public.gift_preference_mode,
 favourite_colours text[] not null default '{}',
 hobbies text,
 favourite_brands text,
 clothing_size text,
 shoe_size text,
 gifts_to_avoid text,
 gift_restrictions text,
 personal_note text,
 completed_at timestamptz,
 confirmed_epoch bigint,
 version integer not null default 1 check(version>0),
 save_receipt jsonb,
 created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(),
 constraint gift_profiles_event_id_unique unique(event_id,id),
 constraint gift_profiles_member_same_event foreign key(event_id,member_id) references public.event_members(event_id,id) on delete cascade,
 constraint gift_profiles_colours check(private.gift_colours_valid(favourite_colours)),
 constraint gift_profiles_preferences check(private.gift_text_valid(hobbies,500) and private.gift_text_valid(favourite_brands,300) and
   private.gift_text_valid(clothing_size,80,false) and private.gift_text_valid(shoe_size,80,false) and
   private.gift_text_valid(gifts_to_avoid,500) and private.gift_text_valid(gift_restrictions,500) and private.gift_text_valid(personal_note,1000)),
 constraint gift_profiles_confirmation check((completed_at is null and confirmed_epoch is null) or
   (completed_at is not null and isfinite(completed_at) and completed_at>=created_at and confirmed_epoch is not null and confirmed_epoch>0)),
 constraint gift_profiles_times check(isfinite(created_at) and isfinite(updated_at) and updated_at>=created_at),
 constraint gift_profiles_receipt check(save_receipt is null or jsonb_typeof(save_receipt)='object')
);
create table public.wishlist_items (
 id uuid primary key default gen_random_uuid(),
 gift_profile_id uuid not null references public.gift_profiles(id) on delete cascade,
 item_name text not null,
 description text,
 product_url text,
 display_order integer not null check(display_order between 1 and 4),
 created_at timestamptz not null default statement_timestamp(),
 updated_at timestamptz not null default statement_timestamp(),
 constraint wishlist_items_name check(private.gift_text_valid(item_name,120,false)),
 constraint wishlist_items_description check(private.gift_text_valid(description,500)),
 constraint wishlist_items_url check(private.gift_url_valid(product_url)),
 constraint wishlist_items_positions unique(gift_profile_id,display_order) deferrable initially deferred,
 constraint wishlist_items_times check(isfinite(created_at) and isfinite(updated_at) and updated_at>=created_at)
);
-- No inherited Supabase grants, including privileged API-role defaults.
revoke all on public.gift_profiles,public.wishlist_items from public,anon,authenticated,service_role,supabase_auth_admin;
alter table public.gift_profiles enable row level security;
alter table public.wishlist_items enable row level security;

create function private.gifting_is_owned(target_event uuid,target_member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.role()='authenticated' and exists(select 1 from public.event_members m join public.events e on e.id=m.event_id
   join public.profiles a on a.id=m.user_id where m.id=target_member and m.event_id=target_event and m.user_id=(select auth.uid())
   and a.account_status='active' and m.is_participant and m.membership_status='accepted' and m.approval_status in ('approved','not_required')
   and e.status in ('registration_open','registration_closed'))
$$;
create function private.wishlist_is_owned(target_profile uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.gift_profiles p where p.id=target_profile and private.gifting_is_owned(p.event_id,p.member_id))
$$;
create policy gift_profiles_select_eligible_owner on public.gift_profiles for select to authenticated using(private.gifting_is_owned(event_id,member_id));
create policy wishlist_items_select_eligible_owner on public.wishlist_items for select to authenticated using(private.wishlist_is_owned(gift_profile_id));
-- Policies remain defence in depth; even eligible owners use filtered RPCs,
-- not raw SELECT, and no ordinary mutation policy/grant is installed.

create function private.protect_gifting_identity() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_table_name='gift_profiles' then
   if (new.id,new.event_id,new.member_id,new.created_at) is distinct from (old.id,old.event_id,old.member_id,old.created_at) then
     raise exception using errcode='23514',message='Gifting ownership is immutable'; end if;
 else
   if (new.id,new.gift_profile_id,new.created_at) is distinct from (old.id,old.gift_profile_id,old.created_at) then
     raise exception using errcode='23514',message='Wishlist identity is immutable'; end if;
 end if;
 return new;
end $$;
create trigger gift_profiles_identity before update on public.gift_profiles for each row execute function private.protect_gifting_identity();
create trigger wishlist_items_identity before update on public.wishlist_items for each row execute function private.protect_gifting_identity();
create trigger gift_profiles_updated before update on public.gift_profiles for each row execute function private.set_updated_at();
create trigger wishlist_items_updated before update on public.wishlist_items for each row execute function private.set_updated_at();

create function private.gifting_structure_valid(p public.gift_profiles) returns boolean
language sql stable set search_path='' as $$
 select case when p.gift_preference_mode='surprise' then count(*)=0 when p.gift_preference_mode='wishlist' then count(*) between 1 and 4 else false end
   from public.wishlist_items w where w.gift_profile_id=p.id
$$;
create function private.check_gifting_consistency() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; p public.gift_profiles; item_count integer;
begin
 if tg_table_name='gift_profiles' then target:=new.id;
 elsif tg_op='DELETE' then target:=old.gift_profile_id; else target:=new.gift_profile_id; end if;
 select * into p from public.gift_profiles where id=target; if not found then return null; end if;
 select count(*) into item_count from public.wishlist_items where gift_profile_id=p.id;
 if (p.gift_preference_mode is distinct from 'wishlist'::public.gift_preference_mode and item_count<>0) or item_count>4 or
   (p.completed_at is not null and not private.gifting_structure_valid(p)) then
   raise exception using errcode='23514',message='Gifting configuration is inconsistent'; end if;
 return null;
end $$;
create constraint trigger gift_profiles_consistency after insert or update on public.gift_profiles deferrable initially deferred for each row execute function private.check_gifting_consistency();
create constraint trigger wishlist_items_consistency after insert or update or delete on public.wishlist_items deferrable initially deferred for each row execute function private.check_gifting_consistency();

create function private.gifting_ready(target_member uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from public.gift_profiles p join public.event_members m on m.id=p.member_id and m.event_id=p.event_id
   join public.profiles a on a.id=m.user_id join public.events e on e.id=m.event_id where m.id=target_member
   and a.account_status='active' and m.is_participant and m.membership_status='accepted' and m.approval_status in ('approved','not_required')
   and e.status in ('registration_open','registration_closed') and p.completed_at is not null and p.confirmed_epoch=m.gifting_epoch
   and private.gifting_structure_valid(p))
$$;
create function private.own_gifting_summary(e public.events,m public.event_members) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('event_id',e.id,'event_version',e.version,'member_id',m.id,'participation_epoch',m.gifting_epoch,
   'state',case when p.id is null then 'not_started' when private.gifting_ready(m.id) then 'complete' else 'incomplete' end,
   'requires_confirmation',p.id is not null and (p.completed_at is null or p.confirmed_epoch is distinct from m.gifting_epoch),
   'profile',case when p.id is null then null else jsonb_build_object('id',p.id,'gift_preference_mode',p.gift_preference_mode,
     'favourite_colours',p.favourite_colours,'hobbies',p.hobbies,'favourite_brands',p.favourite_brands,'clothing_size',p.clothing_size,
     'shoe_size',p.shoe_size,'gifts_to_avoid',p.gifts_to_avoid,'gift_restrictions',p.gift_restrictions,'personal_note',p.personal_note,
     'completed_at',p.completed_at,'version',p.version,'created_at',p.created_at,'updated_at',p.updated_at) end,
   'wishlist_items',(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'item_name',w.item_name,'description',w.description,
     'product_url',w.product_url,'display_order',w.display_order,'created_at',w.created_at,'updated_at',w.updated_at) order by w.display_order),'[]'::jsonb)
     from public.wishlist_items w where w.gift_profile_id=p.id)) from (select 1) singleton left join public.gift_profiles p on p.member_id=m.id and p.event_id=e.id
$$;
create function public.my_gift_profile(p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare e public.events; m public.event_members;
begin
 if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then
   raise exception using errcode='42501',message='Active account required'; end if;
 select * into m from public.event_members where event_id=p_event_id and user_id=auth.uid();
 if not found or not private.gifting_is_owned(p_event_id,m.id) then raise exception using errcode='P0002',message='Gifting profile unavailable'; end if;
 select * into e from public.events where id=p_event_id;
 return private.own_gifting_summary(e,m);
end $$;
create function public.event_gifting_completion(p_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare e public.events; states jsonb;
begin
 if auth.uid() is null or auth.role() is distinct from 'authenticated' or not exists(select 1 from public.profiles where id=auth.uid() and account_status='active') then
   raise exception using errcode='42501',message='Active account required'; end if;
 select * into e from public.events where id=p_event_id and organiser_id=auth.uid();
 if not found then raise exception using errcode='P0002',message='Completion indicators unavailable'; end if;
 if e.status not in ('registration_open','registration_closed') then raise exception using errcode='P2001',message='Gifting unavailable in this lifecycle'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('member_id',m.id,'state',case when p.id is null then 'not_started'
   when private.gifting_ready(m.id) then 'complete' else 'incomplete' end) order by m.joined_at,m.id),'[]'::jsonb) into states
   from public.event_members m join public.profiles a on a.id=m.user_id left join public.gift_profiles p on p.member_id=m.id and p.event_id=m.event_id
   where m.event_id=e.id and m.is_participant and m.membership_status='accepted' and m.approval_status in ('approved','not_required') and a.account_status='active';
 return jsonb_build_object('event_id',e.id,'event_version',e.version,'participants',states,'counts',(select jsonb_build_object(
   'not_started',count(*) filter(where value->>'state'='not_started'),'incomplete',count(*) filter(where value->>'state'='incomplete'),
   'complete',count(*) filter(where value->>'state'='complete')) from jsonb_array_elements(states)));
end $$;

create function private.gift_optional(config jsonb,key text,maximum integer,multiline boolean default true) returns text
language plpgsql immutable set search_path='' as $$
declare value text;
begin
 if config->key is null or config->key='null'::jsonb then return null; end if;
 if jsonb_typeof(config->key)<>'string' then raise exception using errcode='22023',message='Invalid gifting text'; end if;
 value:=nullif(private.gift_trim(config->>key),'');
 if not private.gift_text_valid(value,maximum,multiline) then raise exception using errcode='22023',message='Invalid gifting text'; end if;
 return value;
end $$;
create function public.save_my_gift_profile(p_event_id uuid,p_expected_version integer,p_expected_event_version integer,p_request_id uuid,
  p_config jsonb,p_complete boolean default false,p_discard_wishlist boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(); e public.events; m public.event_members; p public.gift_profiles; existed boolean;
 normalized jsonb; item jsonb; items jsonb:='[]'; colours text[]:='{}'; colour jsonb; value text; mode public.gift_preference_mode;
 signature text; positions integer[]:='{}'; item_ids uuid[]:='{}'; item_id uuid; slot integer; completed timestamptz; epoch bigint;
 measured_at timestamptz; old_count integer; new_id uuid;
begin
 select * into e from public.events where id=p_event_id for update;
 select * into m from public.event_members where event_id=p_event_id and user_id=actor for update;
 if not found or not m.is_participant or m.membership_status<>'accepted' or m.approval_status not in ('approved','not_required') then
   raise exception using errcode='P0002',message='Gifting profile unavailable'; end if;
 if e.status not in ('registration_open','registration_closed') then raise exception using errcode='P2001',message='Gifting unavailable in this lifecycle'; end if;
 if p_request_id is null or p_config is null or jsonb_typeof(p_config)<>'object' or octet_length(p_config::text)>65536 or p_complete is null or p_discard_wishlist is null or
   exists(select 1 from jsonb_object_keys(p_config) k where k not in ('gift_preference_mode','favourite_colours','hobbies','favourite_brands','clothing_size','shoe_size','gifts_to_avoid','gift_restrictions','personal_note','wishlist_items')) then
   raise exception using errcode='22023',message='Invalid gifting configuration'; end if;
 if p_config->'gift_preference_mode' is not null and p_config->'gift_preference_mode'<>'null'::jsonb then
   if jsonb_typeof(p_config->'gift_preference_mode')<>'string' then raise exception using errcode='22023',message='Invalid gifting mode'; end if;
   mode:=(p_config->>'gift_preference_mode')::public.gift_preference_mode;
 end if;
 if p_config ? 'favourite_colours' then
   if jsonb_typeof(p_config->'favourite_colours')<>'array' or jsonb_array_length(p_config->'favourite_colours')>10 then raise exception using errcode='22023',message='Invalid colours'; end if;
   for colour in select * from jsonb_array_elements(p_config->'favourite_colours') loop
     if jsonb_typeof(colour)<>'string' then raise exception using errcode='22023',message='Invalid colour'; end if;
     value:=private.gift_trim(colour#>>'{}');
     if value is null or value='' or not private.gift_text_valid(value,40,false) then raise exception using errcode='22023',message='Invalid colour'; end if;
     colours:=array_append(colours,value);
   end loop;
 end if;
 if p_config ? 'wishlist_items' and jsonb_typeof(p_config->'wishlist_items')<>'array' then raise exception using errcode='22023',message='Invalid wishlist'; end if;
 if jsonb_array_length(coalesce(p_config->'wishlist_items','[]'::jsonb))>4 then raise exception using errcode='22023',message='At most four suggestions'; end if;
 for item in select * from jsonb_array_elements(coalesce(p_config->'wishlist_items','[]'::jsonb)) loop
   if jsonb_typeof(item)<>'object' or exists(select 1 from jsonb_object_keys(item) k where k not in ('id','item_name','description','product_url','display_order')) or
     jsonb_typeof(item->'display_order') is distinct from 'number' or (item->>'display_order')!~ '^[1-4]$' then raise exception using errcode='22023',message='Invalid wishlist item'; end if;
   slot:=(item->>'display_order')::integer;
   if slot=any(positions) then raise exception using errcode='22023',message='Duplicate wishlist position'; end if; positions:=array_append(positions,slot);
   if item ? 'id' and jsonb_typeof(item->'id')<>'string' then raise exception using errcode='22023',message='Invalid wishlist identity'; end if;
   item_id:=(item->>'id')::uuid;
   if item_id is not null and item_id=any(item_ids) then raise exception using errcode='22023',message='Duplicate wishlist identity'; end if;
   if item_id is not null then item_ids:=array_append(item_ids,item_id); end if;
   value:=private.gift_optional(item,'item_name',120,false);
   if value is null then raise exception using errcode='22023',message='Suggestion name required'; end if;
   if not private.gift_url_valid(private.gift_optional(item,'product_url',2048,false)) then raise exception using errcode='22023',message='Invalid product URL'; end if;
   items:=items||jsonb_build_array(jsonb_build_object('id',item_id,'item_name',value,'description',private.gift_optional(item,'description',500),
     'product_url',private.gift_optional(item,'product_url',2048,false),'display_order',slot));
 end loop;
 select coalesce(jsonb_agg(x.value order by (x.value->>'display_order')::integer),'[]') into items from jsonb_array_elements(items) x;
 if mode is distinct from 'wishlist'::public.gift_preference_mode and jsonb_array_length(items)<>0 then raise exception using errcode='22023',message='Only wishlist mode has suggestions'; end if;
 if p_complete and (mode is null or (mode='wishlist' and jsonb_array_length(items)=0)) then raise exception using errcode='22023',message='Completed profile needs explicit valid mode'; end if;
 normalized:=jsonb_build_object('gift_preference_mode',mode,'favourite_colours',to_jsonb(colours),
   'hobbies',private.gift_optional(p_config,'hobbies',500),'favourite_brands',private.gift_optional(p_config,'favourite_brands',300),
   'clothing_size',private.gift_optional(p_config,'clothing_size',80,false),'shoe_size',private.gift_optional(p_config,'shoe_size',80,false),
   'gifts_to_avoid',private.gift_optional(p_config,'gifts_to_avoid',500),'gift_restrictions',private.gift_optional(p_config,'gift_restrictions',500),
   'personal_note',private.gift_optional(p_config,'personal_note',1000));
 signature:=encode(extensions.digest(jsonb_build_object('config',normalized,'items',items,'complete',p_complete,'discard',p_discard_wishlist)::text,'sha256'),'hex');
 select * into p from public.gift_profiles where member_id=m.id and event_id=e.id for update; existed:=found;
 if existed and p.save_receipt->>'request_id'=p_request_id::text then
   if p.save_receipt->>'hash'<>signature then raise exception using errcode='40001',message='Conflicting gifting request'; end if;
   return private.own_gifting_summary(e,m);
 end if;
 if p_expected_version is null or p_expected_version<>(case when existed then p.version else 0 end) or p_expected_event_version is null or e.version<>p_expected_event_version then
   raise exception using errcode='40001',message='Gifting version conflict'; end if;
 if exists(select 1 from unnest(item_ids) supplied where not exists(select 1 from public.wishlist_items w where w.id=supplied and w.gift_profile_id=p.id)) then
   raise exception using errcode='22023',message='Wishlist identity does not belong to this profile'; end if;
 select count(*) into old_count from public.wishlist_items where gift_profile_id=p.id;
 if mode='surprise' and old_count>0 and not p_discard_wishlist then raise exception using errcode='P2002',message='Explicit wishlist discard confirmation required'; end if;
 measured_at:=clock_timestamp();
 if p_complete then completed:=case when existed and p.completed_at is not null and p.confirmed_epoch=m.gifting_epoch and p.gift_preference_mode is not distinct from mode then p.completed_at else measured_at end; epoch:=m.gifting_epoch;
 elsif existed and p.completed_at is not null and p.confirmed_epoch=m.gifting_epoch and p.gift_preference_mode is not distinct from mode and
   (mode='surprise' or (mode='wishlist' and jsonb_array_length(items)>0)) then completed:=p.completed_at; epoch:=m.gifting_epoch;
 end if;
 if existed and normalized=(to_jsonb(p)-array['id','event_id','member_id','completed_at','confirmed_epoch','version','save_receipt','created_at','updated_at']) and
   completed is not distinct from p.completed_at and epoch is not distinct from p.confirmed_epoch and
   items=(select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'item_name',w.item_name,'description',w.description,'product_url',w.product_url,'display_order',w.display_order) order by w.display_order),'[]') from public.wishlist_items w where w.gift_profile_id=p.id) then
   return private.own_gifting_summary(e,m);
 end if;
 if not existed then
   insert into public.gift_profiles(event_id,member_id,created_at,updated_at) values(e.id,m.id,measured_at,measured_at) returning * into p;
 end if;
 update public.gift_profiles set gift_preference_mode=mode,favourite_colours=colours,hobbies=normalized->>'hobbies',favourite_brands=normalized->>'favourite_brands',
   clothing_size=normalized->>'clothing_size',shoe_size=normalized->>'shoe_size',gifts_to_avoid=normalized->>'gifts_to_avoid',gift_restrictions=normalized->>'gift_restrictions',personal_note=normalized->>'personal_note',
   completed_at=completed,confirmed_epoch=epoch,version=case when existed then version+1 else version end,
   save_receipt=jsonb_build_object('request_id',p_request_id,'hash',signature) where id=p.id returning * into p;
 delete from public.wishlist_items where gift_profile_id=p.id and not(id=any(item_ids));
 -- The deferrable unique position constraint permits swaps without temporary
 -- out-of-range positions or delete/reinsert of unchanged suggestion IDs.
 for item in select * from jsonb_array_elements(items) loop
   item_id:=(item->>'id')::uuid;
   if item_id is null then
     insert into public.wishlist_items(gift_profile_id,item_name,description,product_url,display_order,created_at,updated_at)
       values(p.id,item->>'item_name',item->>'description',item->>'product_url',(item->>'display_order')::integer,measured_at,measured_at) returning id into new_id;
   else
     update public.wishlist_items set item_name=item->>'item_name',description=item->>'description',product_url=item->>'product_url',display_order=(item->>'display_order')::integer
       where id=item_id and gift_profile_id=p.id and (item_name,description,product_url,display_order) is distinct from
       (item->>'item_name',item->>'description',item->>'product_url',(item->>'display_order')::integer);
   end if;
 end loop;
 update public.events set version=version+1 where id=e.id returning * into e;
 return private.own_gifting_summary(e,m);
exception when data_exception or not_null_violation or check_violation or unique_violation or foreign_key_violation then
 raise exception using errcode='22023',message='Invalid gifting configuration';
end $$;

alter function private.advance_gifting_epoch() owner to postgres;
alter function private.gift_trim(text) owner to postgres;
alter function private.gift_text_valid(text,integer,boolean) owner to postgres;
alter function private.gift_colours_valid(text[]) owner to postgres;
alter function private.gift_url_valid(text) owner to postgres;
alter function private.gifting_is_owned(uuid,uuid) owner to postgres;
alter function private.wishlist_is_owned(uuid) owner to postgres;
alter function private.protect_gifting_identity() owner to postgres;
alter function private.gifting_structure_valid(public.gift_profiles) owner to postgres;
alter function private.check_gifting_consistency() owner to postgres;
alter function private.gifting_ready(uuid) owner to postgres;
alter function private.own_gifting_summary(public.events,public.event_members) owner to postgres;
alter function private.gift_optional(jsonb,text,integer,boolean) owner to postgres;

-- Explicit, versioned least-privilege contract: private helpers are not RPCs.
alter function public.my_gift_profile(uuid) owner to postgres;
alter function public.save_my_gift_profile(uuid,integer,integer,uuid,jsonb,boolean,boolean) owner to postgres;
alter function public.event_gifting_completion(uuid) owner to postgres;
revoke all on function private.advance_gifting_epoch(),private.gift_trim(text),private.gift_text_valid(text,integer,boolean),private.gift_colours_valid(text[]),private.gift_url_valid(text),
 private.gifting_is_owned(uuid,uuid),private.wishlist_is_owned(uuid),private.protect_gifting_identity(),private.gifting_structure_valid(public.gift_profiles),private.check_gifting_consistency(),
 private.gifting_ready(uuid),private.own_gifting_summary(public.events,public.event_members),private.gift_optional(jsonb,text,integer,boolean),
 public.my_gift_profile(uuid),public.save_my_gift_profile(uuid,integer,integer,uuid,jsonb,boolean,boolean),public.event_gifting_completion(uuid)
 from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function private.gifting_is_owned(uuid,uuid),private.wishlist_is_owned(uuid) to authenticated;
grant execute on function public.my_gift_profile(uuid),public.save_my_gift_profile(uuid,integer,integer,uuid,jsonb,boolean,boolean),public.event_gifting_completion(uuid) to authenticated;
