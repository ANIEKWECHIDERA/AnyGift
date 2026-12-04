-- Retain safe owner reads, but require current active status for every ordinary
-- profile write. Existing column grants still protect status and audit fields.
alter policy profiles_update_own on public.profiles
  using ((select auth.uid()) = id and account_status = 'active'::public.account_status)
  with check ((select auth.uid()) = id and account_status = 'active'::public.account_status);
