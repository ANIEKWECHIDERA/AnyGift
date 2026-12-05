-- Strict SQL lint requires explicit literal types. Behaviour is unchanged;
-- remove an unused INSERT result while preserving returned stable item IDs.
create or replace function public.save_my_gift_profile(p_event_id uuid,p_expected_version integer,p_expected_event_version integer,p_request_id uuid,
  p_config jsonb,p_complete boolean default false,p_discard_wishlist boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.registration_actor(); e public.events; m public.event_members; p public.gift_profiles; existed boolean;
 normalized jsonb; item jsonb; items jsonb:='[]'::jsonb; colours text[]:=array[]::text[]; colour jsonb; value text; mode public.gift_preference_mode;
 signature text; positions integer[]:=array[]::integer[]; item_ids uuid[]:=array[]::uuid[]; item_id uuid; slot integer; completed timestamptz; epoch bigint;
 measured_at timestamptz; old_count integer;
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
       values(p.id,item->>'item_name',item->>'description',item->>'product_url',(item->>'display_order')::integer,measured_at,measured_at);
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

alter function public.save_my_gift_profile(uuid,integer,integer,uuid,jsonb,boolean,boolean) owner to postgres;
revoke all on function public.save_my_gift_profile(uuid,integer,integer,uuid,jsonb,boolean,boolean) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.save_my_gift_profile(uuid,integer,integer,uuid,jsonb,boolean,boolean) to authenticated;
