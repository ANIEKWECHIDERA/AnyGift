begin;
select no_plan();
select has_table('public','join_requests','request history table exists');
select columns_are('public','join_requests',array['id','event_id','member_id','invitation_id','status','requested_at','reviewed_at','reviewed_by','internal_note','resolution_source','version','created_at','updated_at','registration_round'],'narrow request schema');
select has_column('public','event_members','invitation_id','membership invitation link activated');
select has_column('public','event_members','withdrawn_at','withdrawal timestamp');
select has_column('public','invitations','declined_at','decline timestamp');
select ok((select relrowsecurity from pg_class where oid='public.join_requests'::regclass),'RLS enabled');
select ok(not has_table_privilege(role,'public.join_requests',privilege),role||' denied raw request '||privilege) from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) privilege;
select ok(not has_function_privilege(role,signature,'EXECUTE'),role||' denied registration function') from unnest(array['anon','service_role']) role cross join unnest(array['public.accept_event_invitation(text,text,integer)','public.decline_event_invitation(text)','public.event_join_requests(uuid)','public.review_join_request(uuid,integer,integer,text,text)','public.withdraw_event_membership(uuid,integer,integer)','public.participant_workspace(uuid)','public.my_event_summaries()']) signature;
select ok(p.prosecdef and p.proconfig @> array['search_path=""'] and pg_get_userbyid(p.proowner)='postgres','secured '||p.proname)
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('accept_event_invitation','decline_event_invitation','event_join_requests','review_join_request','withdraw_event_membership','participant_workspace','my_event_summaries','invitation_registration_context');
select ok(not has_function_privilege('authenticated','private.registration_actor(boolean)','EXECUTE'),'identity helper private');
select ok(not has_function_privilege('authenticated','private.registration_token_digest(text)','EXECUTE'),'secret proof helper private');
select is(pg_get_expr(d.adbin,d.adrelid),'statement_timestamp()','coherent database default '||a.attname)
 from pg_attribute a join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid='public.join_requests'::regclass and a.attname in ('requested_at','created_at','updated_at');
select ok(not has_function_privilege('authenticated','private.participant_summary(public.events,public.event_members)','EXECUTE'),'participant projection private');
select ok((select condeferrable and condeferred from pg_constraint where conname='event_members_invitation_same_event'),'same-event membership invitation FK deferred');
insert into auth.users(id,email,email_confirmed_at) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000001','fixture-organiser@example.test',clock_timestamp()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002','fixture-applicant@example.test',clock_timestamp()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000003','fixture-other@example.test',clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000001","role":"authenticated"}',true);
select set_config('test.registration_event',(select event_id::text from public.create_draft_event('aaaaaaaa-aaaa-4aaa-8aaa-100000000001','{"name":"Fictional request exchange","timezone":"UTC","exchange_type":"physical","registration_mode":"approval_required"}')),true);
select lives_ok($$select public.publish_draft_event(current_setting('test.registration_event')::uuid,1)$$,'publish without minimum draw roster');
-- Secrets exist only in rollback-only session memory, never records/output/files.
do $$declare r jsonb;begin r:=public.issue_event_invitation(current_setting('test.registration_event')::uuid,2,'aaaaaaaa-aaaa-4aaa-8aaa-200000000001','{"invitation_type":"general"}');perform set_config('test.registration_hash',encode(extensions.digest(r->>'token','sha256'),'hex'),true);perform set_config('test.registration_token',r->>'token',true);end$$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000002","role":"authenticated"}',true);
select is(public.invitation_registration_context(current_setting('test.registration_token'))->>'state','ready','authenticated context ready');
select throws_ok($$select public.accept_event_invitation(current_setting('test.registration_hash'),'Fictional participant',2)$$,'P1002',null,'digest possession cannot substitute for secret proof');
select throws_ok($$select public.accept_event_invitation(current_setting('test.registration_token'),' ',2)$$,'22023',null,'empty display name rejected');
select throws_ok($$select public.accept_event_invitation(current_setting('test.registration_token'),'Fictional participant',1)$$,'40001',null,'stale event rejected');
select lives_ok($$select public.accept_event_invitation(current_setting('test.registration_token'),'Fictional participant',2)$$,'general approval submission succeeds');
select is(public.participant_workspace(current_setting('test.registration_event')::uuid)->0->'membership'->>'approval_status','pending','actual pending state');
select ok(not(public.participant_workspace(current_setting('test.registration_event')::uuid)->0->'event' ?| array['location','instructions','organiser_id','management_receipt']),'pending private event fields absent');
select is(jsonb_array_length(public.event_workspace(current_setting('test.registration_event')::uuid)),0,'pending cannot read organiser event view');
select lives_ok($$select public.accept_event_invitation(current_setting('test.registration_token'),'Changed display name',2)$$,'retry returns existing request without duplication');
select throws_ok($$select public.event_join_requests(current_setting('test.registration_event')::uuid)$$,'P0002',null,'applicant cannot inspect owner requests');
select throws_ok($$select * from public.join_requests$$,'42501',null,'applicant raw note access denied');
reset role;
select is((select count(*) from public.join_requests where event_id=current_setting('test.registration_event')::uuid),1::bigint,'one genuine request');
select is((select count(*) from public.event_members where event_id=current_setting('test.registration_event')::uuid),2::bigint,'one owner plus one applicant');
select set_config('test.registration_request',(select id::text from public.join_requests where event_id=current_setting('test.registration_event')::uuid),true);
select set_config('test.registration_member',(select member_id::text from public.join_requests where event_id=current_setting('test.registration_event')::uuid),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000001","role":"authenticated"}',true);
select is(public.event_workspace(current_setting('test.registration_event')::uuid)->0->>'occupied_places','0','pending reserves no capacity');
select lives_ok($$select public.manage_event_registration(current_setting('test.registration_event')::uuid,3,'close')$$,'close applications before review');
select lives_ok($$select public.review_join_request(current_setting('test.registration_request')::uuid,1,4,'approved','Confidential fixture note')$$,'approve existing pending request while closed');
select lives_ok($$select public.review_join_request(current_setting('test.registration_request')::uuid,1,4,'approved','Confidential fixture note')$$,'approval exact retry safe');
select is(public.event_workspace(current_setting('test.registration_event')::uuid)->0->>'occupied_places','1','approved reserves exactly one');
select throws_ok($$select public.review_join_request(current_setting('test.registration_request')::uuid,1,5,'rejected')$$,'40001',null,'conflicting terminal decision rejected');
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-000000000002","role":"authenticated"}',true);
select ok(not(public.participant_workspace(current_setting('test.registration_event')::uuid)->0->'request' ?| array['internal_note','reviewed_by']),'applicant cannot retrieve private review metadata');
select lives_ok($$select public.withdraw_event_membership(current_setting('test.registration_member')::uuid,2,5)$$,'participant can withdraw before draw');
select lives_ok($$select public.withdraw_event_membership(current_setting('test.registration_member')::uuid,2,5)$$,'withdrawal retry safe');
select is(public.participant_workspace(current_setting('test.registration_event')::uuid)->0->'membership'->>'membership_status','withdrawn','history retained');
select lives_ok($$select public.accept_event_invitation(current_setting('test.registration_token'),'Fictional participant',1)$$,'terminal retry recovers historical outcome');
select is(public.participant_workspace(current_setting('test.registration_event')::uuid)->0->'membership'->>'membership_status','withdrawn','retry cannot reinstate');
reset role;
set constraints all immediate;
select * from finish();
rollback;
