begin;
select no_plan();
select has_function('public','my_recipient_profile',array['uuid','uuid','text','text'],'recipient operation exists');
select has_function('public','save_my_event_name',array['uuid','integer','integer','text'],'own name operation exists');
select ok(prosecdef and pg_get_userbyid(proowner)='postgres' and proconfig @> array['search_path=""'],'restricted owner and empty search path')
 from pg_proc where oid in('public.my_recipient_profile(uuid,uuid,text,text)'::regprocedure,'public.save_my_event_name(uuid,integer,integer,text)'::regprocedure);
select ok(not has_function_privilege(role,operation,'EXECUTE'),role||' cannot call '||operation)
 from unnest(array['anon','service_role','authenticator','supabase_auth_admin']) role
 cross join unnest(array['public.my_recipient_profile(uuid,uuid,text,text)','public.save_my_event_name(uuid,integer,integer,text)']) operation;
select ok(has_function_privilege('authenticated',operation,'EXECUTE'),'authenticated restricted operation')
 from unnest(array['public.my_recipient_profile(uuid,uuid,text,text)','public.save_my_event_name(uuid,integer,integer,text)']) operation;
select ok(not has_function_privilege(role,'private.participant_name_valid(text)','EXECUTE'),'private name helper denied') from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role;
select ok(not private.participant_name_valid(null),'null name blocked for a new draw');
select ok(not private.participant_name_valid(''),'empty name blocked');
select ok(not private.participant_name_valid('    '),'blank name blocked');
select ok(not private.participant_name_valid(U&'\00A0\2003\3000'),'Unicode whitespace-only name blocked');
select ok(private.participant_name_valid(U&'\00C1da \65E5\672C\8A9E'),'meaningful international name valid');
select ok(not private.participant_name_valid(E'name\ncontrol'),'name controls blocked');
select ok(private.participant_name_valid(repeat('x',200)),'two hundred characters valid');
select ok(not private.participant_name_valid(repeat('x',201)),'overlong name blocked');
select ok(not has_table_privilege(role,relation,'SELECT'),'raw confidential data remains inaccessible')
 from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['private.assignments','private.draw_members','private.draw_runs','public.gift_profiles','public.wishlist_items']) relation;
-- A deliberately transient, rolled-back metadata fixture tests the read gate;
-- it is not a committed draw and does not bypass deferred history constraints.
insert into auth.users(id,email,email_confirmed_at) values('f0540000-0000-4000-8000-000000000001','fictional-name-readiness@example.test',clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f0540000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select set_config('test.name_history_event',(select event_id::text from public.create_draft_event('f0540000-0000-4000-8000-100000000001','{"name":"Fictional history gate","timezone":"UTC","exchange_type":"physical","participant_limit":3}')),true);
select public.publish_draft_event(current_setting('test.name_history_event')::uuid,1);
reset role;
set local anygift.assignment_maintenance='on';
set constraints all deferred;
update public.events set first_draw_id='f0540000-0000-4000-8000-100000000002',first_draw_at=clock_timestamp(),version=version+1 where id=current_setting('test.name_history_event')::uuid;
set local role authenticated;
select is((public.event_draw_readiness(current_setting('test.name_history_event')::uuid)->>'readiness_available')::boolean,false,'durable first history denies readiness even with a pre-draw status marker');
select ok(public.event_draw_readiness(current_setting('test.name_history_event')::uuid)->'blockers' ? 'LIFECYCLE_UNAVAILABLE','name refinement preserves the existing first-history blocker');
reset role;
select * from finish();
rollback;
