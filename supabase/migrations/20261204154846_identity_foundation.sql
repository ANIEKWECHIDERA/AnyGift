-- Task 2.2: identity only. CLI applies migrations transactionally.
-- Do not inherit Supabase's remaining TRUNCATE/REFERENCES/TRIGGER/MAINTAIN
-- defaults for future postgres-owned application tables in public.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated, service_role;
revoke create on schema public from public, anon, authenticated;

create schema private authorization postgres;
revoke all on schema private from public, anon, authenticated, service_role;

create type public.theme_preference as enum ('system', 'light', 'dark');
create type public.account_status as enum ('active', 'suspended', 'deletion_pending');
create type public.notification_channel as enum ('whatsapp', 'email', 'in_app');

revoke all on type public.theme_preference, public.account_status,
  public.notification_channel from public, anon, authenticated, service_role;
grant usage on type public.theme_preference, public.account_status,
  public.notification_channel to authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_path text,
  preferred_locale text not null default 'en',
  timezone text not null default 'UTC',
  theme_preference public.theme_preference not null default 'system',
  account_status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_valid check (
    full_name is null or (
      pg_catalog.char_length(full_name) between 1 and 200
      and pg_catalog.btrim(full_name) <> ''
      and full_name !~ '[[:cntrl:]]'
    )
  ),
  constraint profiles_avatar_path_valid check (
    avatar_path is null or (
      pg_catalog.char_length(avatar_path) between 1 and 1024
      and pg_catalog.btrim(avatar_path) <> ''
      and avatar_path !~ '[[:cntrl:]]'
    )
  ),
  constraint profiles_preferred_locale_valid check (
    pg_catalog.char_length(preferred_locale) between 1 and 100
    and preferred_locale ~ '^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$'
  ),
  constraint profiles_timezone_length check (
    pg_catalog.char_length(timezone) between 1 and 100
  )
);

create table public.contact_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  whatsapp_number text,
  notification_email text,
  preferred_channel public.notification_channel not null default 'in_app',
  whatsapp_verified_at timestamptz,
  email_verified_at timestamptz,
  whatsapp_consent_at timestamptz,
  email_consent_at timestamptz,
  consent_version text,
  updated_at timestamptz not null default now(),
  constraint contact_preferences_whatsapp_e164 check (
    whatsapp_number is null or whatsapp_number ~ '^\+[1-9][0-9]{1,14}$'
  ),
  constraint contact_preferences_email_format check (
    notification_email is null or (
      pg_catalog.char_length(notification_email) between 3 and 254
      and notification_email !~ '[[:cntrl:]]'
      and notification_email ~ '^[^[:space:]@]+@[^[:space:]@.]+([.][^[:space:]@.]+)+$'
    )
  ),
  constraint contact_preferences_whatsapp_timestamps check (
    whatsapp_number is not null
    or (whatsapp_verified_at is null and whatsapp_consent_at is null)
  ),
  constraint contact_preferences_email_timestamps check (
    notification_email is not null
    or (email_verified_at is null and email_consent_at is null)
  ),
  constraint contact_preferences_consent_version_valid check (
    consent_version is null or (
      pg_catalog.char_length(consent_version) between 1 and 100
      and pg_catalog.btrim(consent_version) <> ''
      and consent_version !~ '[[:cntrl:]]'
    )
  )
);

alter table public.profiles enable row level security;
alter table public.contact_preferences enable row level security;

-- Revoke every table privilege before adding the precise allowlist. A
-- table-level UPDATE grant would override the column restrictions below.
revoke all on public.profiles, public.contact_preferences
  from public, anon, authenticated, service_role;
grant select on public.profiles, public.contact_preferences to authenticated;
grant update (full_name, avatar_path, preferred_locale, timezone, theme_preference)
  on public.profiles to authenticated;
-- This trusted bypass-RLS role is never used in application/browser clients.
grant select, insert, update, delete on public.profiles, public.contact_preferences
  to service_role;

create policy profiles_select_own on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy contact_preferences_select_own on public.contact_preferences
  for select to authenticated using ((select auth.uid()) = user_id);

create function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

create function private.validate_profile_timezone()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names as tz where tz.name = new.timezone) then
    raise exception using errcode = '23514', message = 'Invalid profile timezone',
      constraint = 'profiles_timezone_valid';
  end if;
  return new;
end;
$$;

create function private.invalidate_changed_contacts()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.whatsapp_number is distinct from old.whatsapp_number then
    new.whatsapp_verified_at := null;
    new.whatsapp_consent_at := null;
  end if;
  if new.notification_email is distinct from old.notification_email then
    new.email_verified_at := null;
    new.email_consent_at := null;
  end if;
  if (new.whatsapp_number is distinct from old.whatsapp_number
      or new.notification_email is distinct from old.notification_email)
      and new.whatsapp_consent_at is null and new.email_consent_at is null then
    new.consent_version := null;
  end if;
  return new;
end;
$$;

create function private.initialize_auth_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' or tg_table_schema <> 'auth' or tg_table_name <> 'users' then
    raise exception using errcode = '42501', message = 'Identity initialisation is restricted to new Auth users';
  end if;
  -- Ignore all user metadata and authentication verification/contact fields.
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  insert into public.contact_preferences (user_id) values (new.id)
    on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function private.set_updated_at(), private.validate_profile_timezone(),
  private.invalidate_changed_contacts(), private.initialize_auth_identity()
  from public, anon, authenticated, service_role, supabase_auth_admin;

create trigger profiles_validate_timezone
  before insert or update of timezone on public.profiles
  for each row execute function private.validate_profile_timezone();
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger contact_preferences_invalidate_contacts
  before update on public.contact_preferences
  for each row execute function private.invalidate_changed_contacts();
create trigger contact_preferences_set_updated_at
  before update on public.contact_preferences
  for each row execute function private.set_updated_at();
create trigger anygift_initialize_auth_identity
  after insert on auth.users
  for each row execute function private.initialize_auth_identity();

-- Safe for existing identities: no metadata copying, no overwrites. Both
-- inserts may be repeated by an authorised maintenance migration if needed.
insert into public.profiles (id) select id from auth.users
  on conflict (id) do nothing;
insert into public.contact_preferences (user_id) select id from public.profiles
  on conflict (user_id) do nothing;

comment on table public.profiles is 'Global identity preferences; event roles and mandatory event names are separate future concerns.';
comment on table public.contact_preferences is 'Owner-readable notification preferences; all writes require a trusted workflow. Verification and consent are independent from Auth.';
comment on function private.initialize_auth_identity() is 'Trigger-only safe defaults for Auth identities; no metadata-derived privileges, names, verification or consent.';
