begin;
select no_plan();
select has_table('public','invitations','invitation storage exists');
select columns_are('public','invitations',array['id','event_id','created_by','invitation_type','invitee_name','invitee_phone','invitee_email','token_hash','delivery_channel','status','expires_at','claimed_by','claimed_at','revoked_at','created_at','updated_at','version','request_id','request_hash','replaces_invitation_id','declined_at','rejoining_member_id','rejoining_from_version'],'exact invitation contract without plaintext token');
select ok((select relrowsecurity from pg_class where oid='public.invitations'::regclass),'RLS enabled');
select ok(not has_table_privilege(role,'public.invitations',privilege),role||' cannot '||privilege||' invitations') from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) privilege;
select ok(not has_function_privilege(role,signature,'EXECUTE'),role||' cannot call '||signature) from unnest(array['anon','service_role']) role cross join unnest(array['public.event_invitations(uuid,uuid)','public.issue_event_invitation(uuid,integer,uuid,jsonb,uuid,integer)','public.revoke_event_invitation(uuid,integer)']) signature;
select ok(has_function_privilege('anon','public.preview_invitation(text)','EXECUTE'),'public narrow lookup allowed');
select ok(not has_function_privilege('authenticated','private.lock_invitation_event(uuid)','EXECUTE'),'lock helper inaccessible');
select ok(not has_function_privilege('anon','private.invitation_summary(public.invitations,public.events,timestamptz)','EXECUTE'),'owner projection inaccessible');
select ok(p.prosecdef and p.proconfig @> array['search_path=""'] and pg_get_userbyid(p.proowner)='postgres','secured function '||p.proname)
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('event_invitations','issue_event_invitation','revoke_event_invitation','preview_invitation');
insert into auth.users(id) values('99999999-9999-4999-8999-000000000001'),('99999999-9999-4999-8999-000000000002'),('99999999-9999-4999-8999-000000000003');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"99999999-9999-4999-8999-000000000001","role":"authenticated"}',true);
select set_config('test.inv_event',(select event_id::text from public.create_draft_event('99999999-9999-4999-8999-100000000001','{"name":"Fictional invitation exchange","timezone":"UTC","exchange_type":"physical"}')),true);
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,1,gen_random_uuid(),'{"invitation_type":"general"}')$$,'55000',null,'draft issuance rejected');
select lives_ok($$select public.publish_draft_event(current_setting('test.inv_event')::uuid,1)$$,'publication without participants remains supported');
-- Secrets stay in function memory; only stripped metadata/boolean enters test settings/output.
do $$declare r jsonb;begin
  r:=public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,'99999999-9999-4999-8999-200000000001','{"invitation_type":"general"}');
  perform set_config('test.inv_general',(r-'token')::text,true);
  perform set_config('test.inv_secret_valid',((r->>'token') ~ '^[A-Za-z0-9_-]{43}$')::text,true);
end$$;
select is(current_setting('test.inv_secret_valid'),'true','256-bit URL-safe secret returned once');
select is((current_setting('test.inv_general')::jsonb)->>'replayed','false','first issuance is not a replay');
select is(jsonb_array_length(public.event_invitations(current_setting('test.inv_event')::uuid)),1,'owner list reads genuine record');
select ok(not ((public.event_invitations(current_setting('test.inv_event')::uuid)->0) ?| array['token','token_hash','request_hash','created_by','claimed_by']),'management projection omits hashes, credentials and account identifiers');
select is(public.issue_event_invitation(current_setting('test.inv_event')::uuid,1,'99999999-9999-4999-8999-200000000001','{"invitation_type":"general"}')->>'token',null,'lost-response retry has no recoverable secret');
select is(public.issue_event_invitation(current_setting('test.inv_event')::uuid,1,'99999999-9999-4999-8999-200000000001','{"invitation_type":"general"}')->>'replayed','true','retry precedes stale event check');
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,'99999999-9999-4999-8999-200000000001','{"invitation_type":"general","expiry_days":7}')$$,'40001',null,'conflicting retry denied');
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,gen_random_uuid(),'{"invitation_type":"general"}')$$,'55000',null,'second active general denied');
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,1,gen_random_uuid(),'{"invitation_type":"individual","invitee_email":"fictional@example.test"}')$$,'40001',null,'stale event rejected');
select throws_ok(format('select public.issue_event_invitation(%L::uuid,2,gen_random_uuid(),%L::jsonb)',current_setting('test.inv_event'),config),'22023',null,'invalid strict config '||config) from unnest(array[
  '{"invitation_type":"other"}',
  '{"invitation_type":"individual"}', '{"invitation_type":"individual","invitee_email":"fictional@example.test","invitee_phone":"+12025550123"}',
  '{"invitation_type":"individual","invitee_phone":"2025550123"}', '{"invitation_type":"individual","invitee_email":"invalid"}',
  '{"invitation_type":"individual","invitee_email":"Upper@Example.Test"}', '{"invitation_type":"individual","invitee_email":"fictional@example.test","delivery_channel":"manual_whatsapp"}',
  '{"invitation_type":"individual","invitee_email":"fictional@example.test","expiry_days":0}', '{"invitation_type":"individual","invitee_email":"fictional@example.test","expiry_days":91}',
  '{"invitation_type":"individual","invitee_email":"fictional@example.test","expiry_days":"7"}', '{"invitation_type":"individual","invitee_email":"fictional@example.test","created_by":"forged"}',
  '{"invitation_type":"individual","invitee_email":"fictional@example.test","token_hash":"forged"}']) config;
select lives_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,gen_random_uuid(),'{"invitation_type":"individual","invitee_phone":"+12025550123","delivery_channel":"manual_whatsapp","invitee_name":"Fictional friend"}')$$,'canonical fictional phone accepted without verification or delivery');
select lives_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,gen_random_uuid(),'{"invitation_type":"individual","invitee_email":"fictional+gift@example.test","delivery_channel":"manual_email"}')$$,'canonical fictional email accepted without verification or delivery');
select is(public.event_workspace(current_setting('test.inv_event')::uuid)->0->>'occupied_places','0','invitations reserve no capacity');
select is(public.event_workspace(current_setting('test.inv_event')::uuid)->0->>'version','2','invitations do not change event version');
select throws_ok($$select * from public.invitations$$,'42501',null,'raw owner reads denied');
reset role;
select is((select count(*) from public.event_members where event_id=current_setting('test.inv_event')::uuid),1::bigint,'issuance creates no memberships');
select ok((select bool_and(octet_length(token_hash)=32) from public.invitations where event_id=current_setting('test.inv_event')::uuid),'all hashes exactly SHA256 size');
select ok((select bool_and(claimed_by is null and claimed_at is null) from public.invitations where event_id=current_setting('test.inv_event')::uuid),'no claim metadata invented');
select is((select count(distinct token_hash)=count(*) from public.invitations where event_id=current_setting('test.inv_event')::uuid),true,'hashes unique');
select set_config('test.inv_hash',(select encode(token_hash,'hex') from public.invitations where id=(current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid),true);
set local role anon;
select is(public.preview_invitation(current_setting('test.inv_hash'))->>'state','valid','anonymous narrow hash preview works');
select ok(not (public.preview_invitation(current_setting('test.inv_hash'))->'event' ?| array['id','organiser_id','invitee_phone','invitee_email','location','instructions','token_hash','members','creation_key']),'public allowlist excludes private fields');
select is(public.preview_invitation('not-a-hash')->>'state','invalid','malformed hash safely rejected');
select is(public.preview_invitation(repeat('0',64))->>'state','invalid','unknown hash safely rejected');
select throws_ok($$select * from public.invitations$$,'42501',null,'anonymous enumeration denied');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"99999999-9999-4999-8999-000000000002","role":"authenticated"}',true);
select throws_ok($$select public.event_invitations(current_setting('test.inv_event')::uuid)$$,'P0002',null,'unrelated organiser list denied');
select throws_ok($$select public.revoke_event_invitation((current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid,1)$$,'P0002',null,'unrelated revoke hides existence');
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,gen_random_uuid(),'{"invitation_type":"general"}')$$,'P0002',null,'unrelated creation denied');
select set_config('request.jwt.claims','{"sub":"99999999-9999-4999-8999-000000000001","role":"authenticated"}',true);
select lives_ok($$select public.revoke_event_invitation((current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid,1)$$,'owner revocation succeeds');
select lives_ok($$select public.revoke_event_invitation((current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid,1)$$,'repeated revocation is safe');
select is(public.preview_invitation(current_setting('test.inv_hash'))->>'state','revoked','revoked link cannot preview');
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,gen_random_uuid(),'{"invitation_type":"general","invitee_email":"fictional@example.test"}')$$,'22023',null,'general invitation cannot target a contact');
select lives_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,'99999999-9999-4999-8999-200000000002','{"expiry_days":7}',(current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid,2)$$,'explicit replacement creates a new record');
select is(public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,'99999999-9999-4999-8999-200000000002','{"expiry_days":7}',(current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid,2)->>'token',null,'replacement retry has no secret');
select is(public.preview_invitation(current_setting('test.inv_hash'))->>'state','revoked','replacement never reactivates old record');
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,gen_random_uuid(),'{"expiry_days":7}',(current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid,2)$$,'55000',null,'replacement chain cannot fork');
reset role;
update public.profiles set account_status='suspended' where id='99999999-9999-4999-8999-000000000001';
set local role authenticated;
select throws_ok($$select public.event_invitations(current_setting('test.inv_event')::uuid)$$,'42501',null,'suspended owner read denied');
select throws_ok($$select public.issue_event_invitation(current_setting('test.inv_event')::uuid,2,gen_random_uuid(),'{"invitation_type":"general"}')$$,'42501',null,'suspended owner issue denied');
select throws_ok($$select public.revoke_event_invitation((current_setting('test.inv_general')::jsonb->'invitation'->>'id')::uuid,2)$$,'42501',null,'suspended owner revoke denied');
reset role;
select * from finish();
rollback;
