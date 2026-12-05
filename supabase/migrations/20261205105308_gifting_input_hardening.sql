-- Validation tests found that WHATWG URL accepts malformed percent escapes.
-- Reject those in both layers and prevent control trimming in raw RPC URLs.
create or replace function private.gift_url_valid(value text) returns boolean
language plpgsql immutable set search_path='' as $$
declare authority text; host text; port text;
begin
  if value is null then return true; end if;
  if position('%' in regexp_replace(value,'%[0-9A-Fa-f]{2}','','g'))>0 or char_length(value)>2048 or value ~ '[^!-~]' or position(E'\\' in value)>0 or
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
    if host !~ '[^0-9.]' and (host !~ '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' or pg_catalog.host(host::inet)<>host) then return false; end if;
  end if;
  return port is null or port::integer between 1 and 65535;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end $$;

-- Normal RPCs lock the event before every child. These triggers also serialize
-- trusted direct maintenance so cross-table deferred checks cannot write-skew.
create function private.lock_gifting_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare old_event uuid; new_event uuid; old_profile uuid; new_profile uuid;
begin
 if tg_table_name='gift_profiles' then
   if tg_op<>'INSERT' then old_event:=old.event_id; end if;
   if tg_op<>'DELETE' then new_event:=new.event_id; end if;
 else
   if tg_op<>'INSERT' then old_profile:=old.gift_profile_id; end if;
   if tg_op<>'DELETE' then new_profile:=new.gift_profile_id; end if;
   select event_id into old_event from public.gift_profiles where id=old_profile;
   select event_id into new_event from public.gift_profiles where id=new_profile;
 end if;
 perform e.id from public.events e where e.id in(old_event,new_event) order by e.id for update;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger gift_profiles_lock_parent before insert or update or delete on public.gift_profiles for each row execute function private.lock_gifting_event();
create trigger wishlist_items_lock_parent before insert or update or delete on public.wishlist_items for each row execute function private.lock_gifting_event();
alter function private.lock_gifting_event() owner to postgres;
revoke all on function private.lock_gifting_event() from public,anon,authenticated,service_role,supabase_auth_admin;

create or replace function private.gift_optional(config jsonb,key text,maximum integer,multiline boolean default true) returns text
language plpgsql immutable set search_path='' as $$
declare value text;
begin
 if config->key is null or config->key='null'::jsonb then return null; end if;
 if jsonb_typeof(config->key)<>'string' then raise exception using errcode='22023',message='Invalid gifting text'; end if;
 if key='product_url' and (config->>key) ~ '[[:cntrl:]]' then raise exception using errcode='22023',message='Invalid product URL'; end if;
 value:=nullif(private.gift_trim(config->>key),'');
 if not private.gift_text_valid(value,maximum,multiline) then raise exception using errcode='22023',message='Invalid gifting text'; end if;
 return value;
end $$;
