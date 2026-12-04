begin;
set local search_path = public, extensions;
select no_plan();
insert into auth.users(id) values ('44444444-4444-4444-8444-000000000001');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-8444-000000000001","role":"authenticated"}',true);
with changed as (update public.profiles set full_name='Active owner' returning id)
select is((select count(*) from changed), 1::bigint, 'active owner can update editable columns');
reset role;
update public.profiles set account_status='suspended' where id='44444444-4444-4444-8444-000000000001';
set local role authenticated;
select is((select count(*) from public.profiles),1::bigint,'suspended owner retains safe profile read');
select is((select count(*) from public.contact_preferences),1::bigint,'suspended owner retains contact read');
with changed as (update public.profiles set full_name='Denied' returning id)
select is((select count(*) from changed),0::bigint,'suspended owner cannot write');
select throws_ok($$update public.profiles set account_status='active'$$,'42501',null,'suspended owner cannot reactivate');
reset role;
update public.profiles set account_status='deletion_pending' where id='44444444-4444-4444-8444-000000000001';
set local role authenticated;
with changed as (update public.profiles set theme_preference='dark' returning id)
select is((select count(*) from changed),0::bigint,'deletion-pending owner cannot write');
select is((select full_name from public.profiles),'Active owner','denied writes preserve profile data');
reset role;
update public.profiles set account_status='active' where id='44444444-4444-4444-8444-000000000001';
set local role authenticated;
with changed as (update public.profiles set full_name='Restored owner' returning id)
select is((select count(*) from changed),1::bigint,'restored active owner can write');
select * from finish();
rollback;
