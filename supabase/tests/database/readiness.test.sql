begin;
select no_plan();
select has_function('public','event_draw_readiness',array['uuid'],'narrow readiness RPC exists');
select is((select provolatile::text from pg_proc where oid='public.event_draw_readiness(uuid)'::regprocedure),'s','calling-statement stable snapshot');
select ok((select prosecdef from pg_proc where oid='public.event_draw_readiness(uuid)'::regprocedure),'secured definer projection');
select is((select pg_get_userbyid(proowner)::text from pg_proc where oid='public.event_draw_readiness(uuid)'::regprocedure),'postgres','trusted owner');
select ok((select proconfig @> array['search_path=""'] from pg_proc where oid='public.event_draw_readiness(uuid)'::regprocedure),'empty secure search path');
select ok(not has_function_privilege(role,'public.event_draw_readiness(uuid)','EXECUTE'),role||' cannot execute readiness') from unnest(array['anon','service_role','supabase_auth_admin']) role;
select ok(has_function_privilege('authenticated','public.event_draw_readiness(uuid)','EXECUTE'),'authenticated execution only with internal authorisation');
select ok(not has_table_privilege(role,relation,privilege),'raw gifting access remains denied') from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['public.gift_profiles','public.wishlist_items']) relation cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) privilege;
insert into auth.users(id,email,email_confirmed_at) values
 ('f0430000-0000-4000-8000-000000000001','fictional-readiness-owner@example.test',clock_timestamp()),
 ('f0430000-0000-4000-8000-000000000002','fictional-readiness-member@example.test',clock_timestamp()),
 ('f0430000-0000-4000-8000-000000000003','fictional-readiness-other@example.test',clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f0430000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select set_config('test.readiness_event',(select event_id::text from public.create_draft_event('f0430000-0000-4000-8000-100000000001','{"name":"Fictional readiness","timezone":"UTC","exchange_type":"physical","participant_limit":50}')),true);
select throws_ok($$select public.event_draw_readiness(current_setting('test.readiness_event')::uuid)$$,'P2001','Readiness unavailable','draft has no active readiness');
select public.publish_draft_event(current_setting('test.readiness_event')::uuid,1);
select set_config('test.readiness_snapshot',public.event_draw_readiness(current_setting('test.readiness_event')::uuid)::text,true);
select is((current_setting('test.readiness_snapshot')::jsonb->>'registered_count')::integer,0,'non-participating owner excluded');
select is((current_setting('test.readiness_snapshot')::jsonb->>'eligible_count')::integer,0,'empty event not 100 percent');
select is((current_setting('test.readiness_snapshot')::jsonb->>'preliminary_ready')::boolean,false,'empty event blocked');
select ok(current_setting('test.readiness_snapshot')::jsonb->'blockers' ? 'MINIMUM_PARTICIPANTS','minimum three explicit');
select is(current_setting('test.readiness_snapshot')::jsonb->>'matching_feasibility','not_evaluated','no feasibility claim');
select is((current_setting('test.readiness_snapshot')::jsonb->>'participant_limit')::integer,50,'maximum configured capacity retained');
select is(public.event_draw_readiness(current_setting('test.readiness_event')::uuid)->>'event_version','2','reads do not advance versions');
do $$declare r jsonb;begin r:=public.issue_event_invitation(current_setting('test.readiness_event')::uuid,2,'f0430000-0000-4000-8000-200000000001','{"invitation_type":"general"}');perform set_config('test.readiness_token',r->>'token',true);end$$;
select set_config('request.jwt.claims','{"sub":"f0430000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_event_invitation(current_setting('test.readiness_token'),'Fictional member',2);
select throws_ok($$select public.event_draw_readiness(current_setting('test.readiness_event')::uuid)$$,'P0002','Readiness unavailable','participant denied owner report');
select public.save_my_gift_profile(current_setting('test.readiness_event')::uuid,0,3,'f0430000-0000-4000-8000-300000000001','{"gift_preference_mode":"surprise","personal_note":"PRIVATE_READINESS_CANARY"}',true,false);
select set_config('request.jwt.claims','{"sub":"f0430000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select set_config('test.readiness_snapshot',public.event_draw_readiness(current_setting('test.readiness_event')::uuid)::text,true);
select is((current_setting('test.readiness_snapshot')::jsonb->>'registered_count')::integer,1,'one accepted member');
select is((current_setting('test.readiness_snapshot')::jsonb->>'eligible_count')::integer,1,'confirmed member satisfies own requirements');
select is((current_setting('test.readiness_snapshot')::jsonb->>'preliminary_ready')::boolean,false,'one confirmed participant cannot satisfy minimum');
select ok(position('PRIVATE_READINESS_CANARY' in current_setting('test.readiness_snapshot'))=0,'private preferences absent');
select ok(not exists(select 1 from jsonb_object_keys(current_setting('test.readiness_snapshot')::jsonb->'participants'->0) k where k not in ('member_id','display_name','is_organiser','name_valid','gifting_state','account_eligible','state','preliminarily_eligible')),'exact minimal member allowlist');
set local role postgres;
update public.profiles set account_status='suspended' where id='f0430000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('test.readiness_snapshot',public.event_draw_readiness(current_setting('test.readiness_event')::uuid)::text,true);
select is((current_setting('test.readiness_snapshot')::jsonb->>'registered_count')::integer,1,'inactive accepted member retained in denominator');
select is((current_setting('test.readiness_snapshot')::jsonb->>'occupied_places')::integer,1,'same capacity predicate');
select is((current_setting('test.readiness_snapshot')::jsonb->>'eligible_count')::integer,0,'inactive member blocked');
select is(current_setting('test.readiness_snapshot')::jsonb->'participants'->0->>'state','account_issue','generic account issue only');
select ok(position('suspended' in current_setting('test.readiness_snapshot'))=0,'moderation status not disclosed');
select is(jsonb_array_length(public.event_gifting_completion(current_setting('test.readiness_event')::uuid)->'participants'),0,'legacy active-only completion contract preserved');
select set_config('request.jwt.claims','{"sub":"f0430000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select throws_ok($$select public.event_draw_readiness(current_setting('test.readiness_event')::uuid)$$,'P0002','Readiness unavailable','cross-event owner report denied');
select throws_ok($$select public.event_draw_readiness('f0430000-0000-4000-8000-999999999999')$$,'P0002','Readiness unavailable','absent event indistinguishable');
select set_config('request.jwt.claims','{"sub":"f0430000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select public.manage_event_registration(current_setting('test.readiness_event')::uuid,4,'cancel','Fictional cancellation');
select is((public.event_draw_readiness(current_setting('test.readiness_event')::uuid)->>'readiness_available')::boolean,false,'cancellation is read-only unavailable');
select is((public.event_draw_readiness(current_setting('test.readiness_event')::uuid)->>'preliminary_ready')::boolean,false,'cancelled event never actively ready');
-- Real schema fixtures at the maximum size; no policy or constraint is relaxed.
select set_config('test.readiness_max',(select event_id::text from public.create_draft_event('f0430000-0000-4000-8000-100000000002','{"name":"Fictional maximum readiness","timezone":"UTC","exchange_type":"physical","participant_limit":50}')),true);
select public.publish_draft_event(current_setting('test.readiness_max')::uuid,1);
set local role postgres;
insert into auth.users(id,email,email_confirmed_at)
 select ('f0430000-0000-4000-8000-'||lpad((100+n)::text,12,'0'))::uuid,'fictional-readiness-max-'||n||'@example.test',clock_timestamp() from generate_series(1,51) n;
insert into public.event_members(event_id,user_id,display_name)
 select current_setting('test.readiness_max')::uuid,('f0430000-0000-4000-8000-'||lpad((100+n)::text,12,'0'))::uuid,'Fictional maximum participant '||n from generate_series(1,50) n;
insert into public.gift_profiles(event_id,member_id,gift_preference_mode,completed_at,confirmed_epoch)
 select event_id,id,'surprise',clock_timestamp(),gifting_epoch from public.event_members where event_id=current_setting('test.readiness_max')::uuid and is_participant;
select throws_ok($attempt$do $body$begin insert into public.event_members(event_id,user_id,display_name) values(current_setting('test.readiness_max')::uuid,'f0430000-0000-4000-8000-000000000151','Fictional excess participant');set constraints all immediate;end; $body$;$attempt$,'23514','Event participant capacity exceeded','fifty-first participant cannot bypass capacity');
set local role authenticated;
select is((public.event_draw_readiness(current_setting('test.readiness_max')::uuid)->>'registered_count')::integer,50,'all fifty accepted participants represented');
select is((public.event_draw_readiness(current_setting('test.readiness_max')::uuid)->>'eligible_count')::integer,50,'fifty real confirmed profiles and verified accounts');
select is((public.event_draw_readiness(current_setting('test.readiness_max')::uuid)->>'preliminary_ready')::boolean,true,'maximum valid roster preliminarily satisfied');
select is((select count(*)::integer from information_schema.tables where table_schema='public' and table_name in ('assignments','draw_runs','draw_members','matching_exclusions')),0,'no draw machinery introduced');
select * from finish();
rollback;
