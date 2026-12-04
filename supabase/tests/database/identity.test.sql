begin;
set local search_path = public, extensions;
select no_plan();

select has_table('public', 'profiles', 'profiles exists');
select has_table('public', 'contact_preferences', 'contact_preferences exists');
select columns_are('public', 'profiles', array['id','full_name','avatar_path','preferred_locale','timezone','theme_preference','account_status','created_at','updated_at'], 'profile columns are identity-only');
select columns_are('public', 'contact_preferences', array['user_id','whatsapp_number','notification_email','preferred_channel','whatsapp_verified_at','email_verified_at','whatsapp_consent_at','email_consent_at','consent_version','updated_at'], 'contact columns match the contract');
select has_pk('public', 'profiles', 'profile primary key exists');
select has_pk('public', 'contact_preferences', 'contact primary key exists');
select ok(exists(select 1 from pg_constraint where conrelid='public.profiles'::regclass and contype='f' and confrelid='auth.users'::regclass and confdeltype='c'), 'profile FK cascades from Auth');
select ok(exists(select 1 from pg_constraint where conrelid='public.contact_preferences'::regclass and contype='f' and confrelid='public.profiles'::regclass and confdeltype='c'), 'contact FK cascades from profile');
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.profiles'::regclass,'public.contact_preferences'::regclass)), 'both identity tables enforce RLS');
select is((select array_agg(enumlabel::text order by enumsortorder) from pg_enum where enumtypid='public.theme_preference'::regtype), array['system','light','dark'], 'theme enum values');
select is((select array_agg(enumlabel::text order by enumsortorder) from pg_enum where enumtypid='public.account_status'::regtype), array['active','suspended','deletion_pending'], 'account status enum values');
select is((select array_agg(enumlabel::text order by enumsortorder) from pg_enum where enumtypid='public.notification_channel'::regtype), array['whatsapp','email','in_app'], 'notification channel enum values');

select ok(not has_table_privilege(role_name, table_name, privilege), role_name || ' lacks ' || privilege || ' on ' || table_name)
from (values ('anon'),('authenticated'),('service_role')) r(role_name)
cross join (values ('public.profiles'),('public.contact_preferences')) t(table_name)
cross join (values ('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(privilege);
select ok(not has_table_privilege('authenticated','public.profiles','UPDATE'), 'no blanket profile UPDATE grant');
select ok(has_column_privilege('authenticated','public.profiles',column_name,'UPDATE'), 'editable profile column: ' || column_name)
from (values ('full_name'),('avatar_path'),('preferred_locale'),('timezone'),('theme_preference')) c(column_name);
select ok(not has_column_privilege('authenticated','public.profiles',column_name,'UPDATE'), 'protected profile column: ' || column_name)
from (values ('id'),('account_status'),('created_at'),('updated_at')) c(column_name);
select ok(not has_table_privilege('authenticated','public.contact_preferences','UPDATE'), 'contacts have no ordinary UPDATE grant');
select ok(not has_schema_privilege('authenticated','private','USAGE'), 'private schema is inaccessible to ordinary clients');
select ok(not has_schema_privilege('anon','public','CREATE'), 'anonymous cannot create public objects');
select ok(not has_schema_privilege('authenticated','public','CREATE'), 'authenticated cannot create public objects');
select ok(not has_function_privilege(r.role_name,p.oid,'EXECUTE'), r.role_name || ' cannot execute private.' || p.proname)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
cross join (values ('anon'),('authenticated'),('service_role'),('supabase_auth_admin')) r(role_name)
where n.nspname='private' and p.proname in ('initialize_auth_identity','set_updated_at','validate_profile_timezone','invalidate_changed_contacts');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname in ('initialize_auth_identity','set_updated_at','validate_profile_timezone','invalidate_changed_contacts') and p.prosecdef), 1::bigint, 'only the identity Auth initialiser needs security definer');
select ok((select bool_and(p.proconfig @> array['search_path=""']) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'), 'private functions pin an empty search path');
select ok((select bool_and(pg_get_userbyid(p.proowner)='postgres') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'), 'private functions have the migration owner');

-- Fictional fixtures are transaction-local. Never seed real contacts.
insert into auth.users (id,email,email_confirmed_at,raw_user_meta_data) values
('22222222-2222-4222-8222-000000000001','identity-a@example.test',now(),'{"full_name":"Injected","account_status":"suspended","role":"admin","theme_preference":"dark","whatsapp_verified_at":"2026-01-01","email_consent_at":"2026-01-01"}');
insert into auth.users (id,phone,phone_confirmed_at,raw_user_meta_data) values
('22222222-2222-4222-8222-000000000002','12025550101',now(),'{}');
insert into auth.users (id) values ('22222222-2222-4222-8222-000000000003');

select is((select count(*) from public.profiles where id='22222222-2222-4222-8222-000000000001'),1::bigint,'one profile per new email identity');
select is((select count(*) from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000001'),1::bigint,'one contact row per new email identity');
select ok((select full_name is null and avatar_path is null and preferred_locale='en' and timezone='UTC' and theme_preference='system' and account_status='active' and created_at is not null and updated_at is not null from public.profiles where id='22222222-2222-4222-8222-000000000001'), 'safe defaults ignore all user metadata');
select ok((select whatsapp_number is null and notification_email is null and preferred_channel='in_app' and whatsapp_verified_at is null and email_verified_at is null and whatsapp_consent_at is null and email_consent_at is null and consent_version is null from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000001'), 'Auth verification creates neither notification contacts nor verification/consent');
select ok((select full_name is null from public.profiles where id='22222222-2222-4222-8222-000000000002'), 'phone-only identity needs no name');
select ok(exists(select 1 from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000002'), 'phone-only identity has contact preferences');
select ok(exists(select 1 from public.profiles where id='22222222-2222-4222-8222-000000000003'), 'an identity without contact metadata initialises');
select throws_ok($$insert into public.profiles(id) values ('22222222-2222-4222-8222-000000000001')$$,'23505',null,'duplicate profiles rejected');
select throws_ok($$insert into public.contact_preferences(user_id) values ('22222222-2222-4222-8222-000000000001')$$,'23505',null,'duplicate contacts rejected');
select throws_ok($$insert into public.profiles(id) values ('22222222-2222-4222-8222-999999999999')$$,'23503',null,'profile cannot reference a missing Auth identity');
select throws_ok($$insert into public.contact_preferences(user_id) values ('22222222-2222-4222-8222-999999999999')$$,'23503',null,'contact preferences cannot reference a missing profile');
select set_config('test.a_created_at',(select created_at::text from public.profiles where id='22222222-2222-4222-8222-000000000001'),true);
select set_config('test.a_updated_at',(select updated_at::text from public.profiles where id='22222222-2222-4222-8222-000000000001'),true);

set local role anon;
select throws_ok('select * from public.profiles','42501',null,'anonymous profile SELECT denied');
select throws_ok('select * from public.contact_preferences','42501',null,'anonymous contact SELECT denied');
select throws_ok($$update public.profiles set full_name='Denied'$$,'42501',null,'anonymous UPDATE denied');
select throws_ok($$insert into public.profiles(id) values ('22222222-2222-4222-8222-999999999999')$$,'42501',null,'anonymous INSERT denied');
select throws_ok('delete from public.profiles','42501',null,'anonymous DELETE denied');
select throws_ok('truncate public.profiles cascade','42501',null,'anonymous TRUNCATE denied');
select throws_ok('select private.initialize_auth_identity()','42501',null,'anonymous direct initialiser execution denied');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-000000000001","role":"authenticated","user_metadata":{"role":"admin"}}',true);
select is((select count(*) from public.profiles),1::bigint,'A reads exactly own profile');
select is((select count(*) from public.profiles where id='22222222-2222-4222-8222-000000000002'),0::bigint,'A cannot read B profile');
select is((select count(*) from public.contact_preferences),1::bigint,'A reads own contacts');
select is((select count(*) from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000002'),0::bigint,'A cannot read B contacts');
with changed as (
  update public.profiles set full_name='O''Connor 李', avatar_path='synthetic/avatar.webp', preferred_locale='zh-Hant', timezone='Africa/Lagos', theme_preference='dark'
  where id='22222222-2222-4222-8222-000000000001' returning id
) select is(count(*),1::bigint,'A updates all five permitted fields') from changed;
select is((select created_at from public.profiles),current_setting('test.a_created_at')::timestamptz,'created_at is preserved');
select ok((select updated_at > current_setting('test.a_updated_at')::timestamptz from public.profiles),'updated_at advances automatically within a transaction');
with changed as (update public.profiles set full_name='Intrusion' where id='22222222-2222-4222-8222-000000000002' returning id)
select is(count(*),0::bigint,'A cannot update B profile') from changed;
select throws_ok($$update public.profiles set account_status='active'$$,'42501',null,'account status is protected');
select throws_ok($$update public.profiles set id='22222222-2222-4222-8222-000000000002'$$,'42501',null,'identity ID is protected');
select throws_ok('update public.profiles set created_at=now()','42501',null,'created_at is protected');
select throws_ok('update public.profiles set updated_at=now()','42501',null,'updated_at is protected');
select throws_ok($$insert into public.profiles(id) values ('22222222-2222-4222-8222-000000000001')$$,'42501',null,'direct profile creation denied');
select throws_ok('delete from public.profiles','42501',null,'direct profile deletion denied');
select throws_ok('truncate public.profiles cascade','42501',null,'TRUNCATE cannot bypass RLS');
select throws_ok($$insert into public.profiles(id,full_name) values ('22222222-2222-4222-8222-000000000001','Bypass') on conflict(id) do update set full_name=excluded.full_name$$,'42501',null,'profile upsert cannot bypass INSERT restrictions');
select throws_ok($$update public.profiles set full_name='   '$$,'23514',null,'blank names rejected');
select throws_ok($$update public.profiles set full_name=repeat('a',201)$$,'23514',null,'overlong names rejected');
select throws_ok($$update public.profiles set full_name=E'Name\nControl'$$,'23514',null,'control characters rejected');
select lives_ok($$update public.profiles set full_name='李'$$,'single-character international names allowed');
select lives_ok('update public.profiles set full_name=null','name remains optional globally');
select throws_ok($$update public.profiles set preferred_locale=''$$,'23514',null,'blank locale rejected');
select throws_ok($$update public.profiles set timezone='Mars/Olympus'$$,'23514',null,'unrecognised timezone rejected');
select throws_ok($$update public.profiles set avatar_path=''$$,'23514',null,'blank avatar path rejected');
select throws_ok('update public.contact_preferences set whatsapp_verified_at=now()','42501',null,'cannot fabricate WhatsApp verification');
select throws_ok('update public.contact_preferences set email_verified_at=now()','42501',null,'cannot fabricate email verification');
select throws_ok('update public.contact_preferences set whatsapp_consent_at=now()','42501',null,'cannot fabricate WhatsApp consent');
select throws_ok('update public.contact_preferences set email_consent_at=now()','42501',null,'cannot fabricate email consent');
select throws_ok($$update public.contact_preferences set whatsapp_number='+12025550101'$$,'42501',null,'cannot replace WhatsApp contact');
select throws_ok($$update public.contact_preferences set notification_email='changed@example.test'$$,'42501',null,'cannot replace notification email');
select throws_ok($$update public.contact_preferences set preferred_channel='email'$$,'42501',null,'channel is reserved for trusted workflow');
select throws_ok('update public.contact_preferences set updated_at=now()','42501',null,'contact timestamp is protected');
select throws_ok($$insert into public.contact_preferences(user_id) values ('22222222-2222-4222-8222-000000000001')$$,'42501',null,'direct contact insertion denied');
select throws_ok('delete from public.contact_preferences','42501',null,'direct contact deletion denied');
select throws_ok($$insert into public.contact_preferences(user_id) values ('22222222-2222-4222-8222-000000000001') on conflict(user_id) do update set email_verified_at=now()$$,'42501',null,'contact upsert denied');
select throws_ok('select private.initialize_auth_identity()','42501',null,'authenticated direct initialiser execution denied');
select set_config('request.jwt.claims','{}',true);
select is((select count(*) from public.profiles),0::bigint,'missing identity claims confer no profile access');
select is((select count(*) from public.contact_preferences),0::bigint,'missing identity claims confer no contact access');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-000000000002","role":"authenticated"}',true);
select ok((select full_name is null from public.profiles),'B profile was not modified by A');
select is((select count(*) from public.profiles),1::bigint,'B independently reads own profile');
reset role;

-- Trusted writes still obey data integrity constraints and contact invalidation.
set local role service_role;
select throws_ok($$update public.contact_preferences set whatsapp_number='12025550101' where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'E.164 requires plus');
select throws_ok($$update public.contact_preferences set whatsapp_number='+0123456' where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'E.164 cannot begin with zero');
select throws_ok($$update public.contact_preferences set whatsapp_number='+1234567890123456' where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'E.164 maximum 15 digits');
select throws_ok($$update public.contact_preferences set notification_email='not-an-email' where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'invalid email rejected');
select throws_ok($$update public.contact_preferences set notification_email=repeat('a',243)||'@example.test' where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'overlong email rejected');
select throws_ok($$update public.contact_preferences set notification_email='test user@example.test' where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'email whitespace rejected');
select throws_ok($$update public.contact_preferences set whatsapp_verified_at=now() where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'WhatsApp verification needs contact');
select throws_ok($$update public.contact_preferences set whatsapp_consent_at=now() where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'WhatsApp consent needs contact');
select throws_ok($$update public.contact_preferences set email_verified_at=now() where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'email verification needs contact');
select throws_ok($$update public.contact_preferences set email_consent_at=now() where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'email consent needs contact');
select throws_ok($$update public.contact_preferences set consent_version='' where user_id='22222222-2222-4222-8222-000000000003'$$,'23514',null,'blank consent version rejected');
update public.contact_preferences set whatsapp_number='+12025550101', notification_email='notify-a@example.test' where user_id='22222222-2222-4222-8222-000000000001';
update public.contact_preferences set whatsapp_verified_at=now(), whatsapp_consent_at=now(), email_verified_at=now(), email_consent_at=now(), consent_version='synthetic-v1' where user_id='22222222-2222-4222-8222-000000000001';
update public.contact_preferences set whatsapp_number='+12025550102', whatsapp_verified_at=now(), whatsapp_consent_at=now() where user_id='22222222-2222-4222-8222-000000000001';
select ok((select whatsapp_verified_at is null and whatsapp_consent_at is null from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000001'),'replacement phone invalidates old and simultaneous verification/consent');
select ok((select email_verified_at is not null and email_consent_at is not null and consent_version='synthetic-v1' from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000001'),'unchanged channel retains its own verification/consent');
update public.contact_preferences set notification_email='replacement@example.test', email_verified_at=now(), email_consent_at=now() where user_id='22222222-2222-4222-8222-000000000001';
select ok((select email_verified_at is null and email_consent_at is null and consent_version is null from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000001'),'replacement email invalidates old consent and obsolete shared version');
reset role;

-- A second firing proves that duplicate initialisation cannot duplicate rows.
create trigger zz_test_repeat_identity after insert on auth.users
  for each row execute function private.initialize_auth_identity();
insert into auth.users(id) values ('22222222-2222-4222-8222-000000000004');
select is((select count(*) from public.profiles where id='22222222-2222-4222-8222-000000000004'),1::bigint,'repeated initialisation keeps one profile');
select is((select count(*) from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000004'),1::bigint,'repeated initialisation keeps one contact row');

-- Simulate a pre-existing identity missing application rows, without disabling
-- any policy/trigger or touching a non-fixture account. Repeat migration backfill.
delete from public.profiles where id='22222222-2222-4222-8222-000000000003';
insert into public.profiles(id) select id from auth.users on conflict(id) do nothing;
insert into public.contact_preferences(user_id) select id from public.profiles on conflict(user_id) do nothing;
insert into public.profiles(id) select id from auth.users on conflict(id) do nothing;
insert into public.contact_preferences(user_id) select id from public.profiles on conflict(user_id) do nothing;
select is((select count(*) from public.profiles where id='22222222-2222-4222-8222-000000000003'),1::bigint,'backfill restores missing profile exactly once');
select is((select count(*) from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000003'),1::bigint,'backfill restores missing contact row exactly once');
select ok((select theme_preference='dark' and timezone='Africa/Lagos' and account_status='active' from public.profiles where id='22222222-2222-4222-8222-000000000001'),'backfill preserves existing profile preferences');
select is((select notification_email from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000001'),'replacement@example.test','backfill preserves existing contact data');
delete from auth.users where id='22222222-2222-4222-8222-000000000002';
select is((select count(*) from public.profiles where id='22222222-2222-4222-8222-000000000002'),0::bigint,'authorised Auth deletion cascades profile');
select is((select count(*) from public.contact_preferences where user_id='22222222-2222-4222-8222-000000000002'),0::bigint,'authorised Auth deletion cascades contacts');
select is((select count(*) from public.profiles p left join auth.users u on u.id=p.id where u.id is null),0::bigint,'no orphan profiles');
select is((select count(*) from public.contact_preferences c left join public.profiles p on p.id=c.user_id where p.id is null),0::bigint,'no orphan contact records');

select * from finish();
rollback;
