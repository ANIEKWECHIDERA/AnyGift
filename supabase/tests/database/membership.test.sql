begin;
select no_plan();
select has_column('public','event_members','registration_history','completed registration rounds retained');
select has_column('public','join_requests','registration_round','request belongs to one round');
select has_column('public','invitations','rejoining_member_id','account binding uses existing membership');
select has_column('public','invitations','rejoining_from_version','authorisation binds exact terminal state');
select is((select count(*)::integer from pg_tables where schemaname='public'),8,'only approved tables, no premature audit/notification tables');
select ok(not has_column_privilege(role,'public.event_members','registration_history',privilege),role||' cannot access history via raw '||privilege)
 from unnest(array['anon','authenticated']) role cross join unnest(array['SELECT','INSERT','UPDATE']) privilege;
select ok(has_column_privilege('service_role','public.event_members','registration_history','SELECT'),'existing trusted read-only inspection grant retained');
select ok(not has_column_privilege(role,'public.invitations',column_name,privilege),role||' cannot access bound authorisation '||column_name||' via '||privilege)
 from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['rejoining_member_id','rejoining_from_version']) column_name cross join unnest(array['SELECT','INSERT','UPDATE']) privilege;
select ok(has_function_privilege('authenticated',signature,'EXECUTE'),'authenticated entry point '||signature)
 from unnest(array['public.membership_management(uuid)','public.remove_event_participant(uuid,integer,integer,text)','public.authorise_member_rejoining(uuid,integer,integer,uuid,integer)','public.accept_member_rejoining(uuid,integer,integer,text)']) signature;
select ok(not has_function_privilege(role,signature,'EXECUTE'),role||' denied '||signature)
 from unnest(array['anon','service_role','supabase_auth_admin']) role cross join unnest(array['public.membership_management(uuid)','public.remove_event_participant(uuid,integer,integer,text)','public.authorise_member_rejoining(uuid,integer,integer,uuid,integer)','public.accept_member_rejoining(uuid,integer,integer,text)']) signature;
select ok(p.prosecdef and p.proconfig @> array['search_path=""'] and pg_get_userbyid(p.proowner)='postgres','secured owner entry point '||p.proname)
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('membership_management','remove_event_participant','authorise_member_rejoining','accept_member_rejoining');
select ok(not has_function_privilege(role,signature,'EXECUTE'),role||' denied private helper '||signature)
 from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['private.membership_snapshot(public.event_members,timestamptz)','private.protect_membership_history()','private.rejoining_summary(public.invitations,public.events)']) signature;
select ok((select indisunique from pg_index where indexrelid='public.invitations_one_rejoining'::regclass),'one active opportunity per event/member');
select ok((select condeferrable and condeferred from pg_constraint where conname='invitations_rejoining_member'),'same-event rejoining FK deferred for retained history');
insert into auth.users(id,email,email_confirmed_at) values
 ('bbbbbbbb-bbbb-4bbb-8bbb-000000000001','fixture-owner@example.test',clock_timestamp()),
 ('bbbbbbbb-bbbb-4bbb-8bbb-000000000002','fixture-returning@example.test',clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-000000000001","role":"authenticated"}',true);
select set_config('test.member_event',(select event_id::text from public.create_draft_event('bbbbbbbb-bbbb-4bbb-8bbb-100000000001','{"name":"Fictional history exchange","timezone":"UTC","exchange_type":"physical"}')),true);
select lives_ok($$select public.publish_draft_event(current_setting('test.member_event')::uuid,1)$$,'publish actual draft');
do $$declare r jsonb;begin r:=public.issue_event_invitation(current_setting('test.member_event')::uuid,2,'bbbbbbbb-bbbb-4bbb-8bbb-200000000001','{"invitation_type":"general"}');perform set_config('test.member_token',r->>'token',true);end$$;
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-000000000002","role":"authenticated"}',true);
select lives_ok($$select public.accept_event_invitation(current_setting('test.member_token'),'Fictional person',2)$$,'actual participant accepted');
select set_config('test.member_id',public.participant_workspace(current_setting('test.member_event')::uuid)->0->'membership'->>'id',true);
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-000000000001","role":"authenticated"}',true);
select lives_ok($$select public.remove_event_participant(current_setting('test.member_id')::uuid,1,3,'Internal fictional reason')$$,'owner removes participant atomically');
select is(public.event_workspace(current_setting('test.member_event')::uuid)->0->>'occupied_places','0','removed occupies no place');
do $$declare r jsonb;begin r:=public.authorise_member_rejoining(current_setting('test.member_id')::uuid,2,4,'bbbbbbbb-bbbb-4bbb-8bbb-300000000001');perform set_config('test.grant_id',r->>'id',true);end$$;
select is(public.event_workspace(current_setting('test.member_event')::uuid)->0->>'version','4','authorisation does not mutate roster version');
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-000000000002","role":"authenticated"}',true);
select lives_ok($$select public.accept_member_rejoining(current_setting('test.grant_id')::uuid,2,4,'Fictional returning person')$$,'same person explicitly accepts');
select is(public.participant_workspace(current_setting('test.member_event')::uuid)->0->'membership'->>'round','2','current round advanced');
select ok(not(public.participant_workspace(current_setting('test.member_event')::uuid)->0->'history'->0 ?| array['removal_reason','invitation_id']),'own historical view sanitised');
reset role;
select is((select registration_history->0->>'removal_reason' from public.event_members where id=current_setting('test.member_id')::uuid),'Internal fictional reason','reason retained privately');
select throws_ok($$update public.event_members set registration_history='[]' where id=current_setting('test.member_id')::uuid$$,'23514',null,'even trusted maintenance cannot truncate round history');
select throws_ok($$update public.event_members set registration_history=jsonb_set(registration_history,'{0,removal_reason}','"rewritten"') where id=current_setting('test.member_id')::uuid$$,'23514',null,'prior snapshot cannot be rewritten');
select is((select count(*) from public.event_members where event_id=current_setting('test.member_event')::uuid),2::bigint,'owner and original member only');
select is((select status::text from public.invitations where id=current_setting('test.grant_id')::uuid),'claimed','authorisation consumed only by successful acceptance');
set constraints all immediate;
select * from finish();
rollback;
