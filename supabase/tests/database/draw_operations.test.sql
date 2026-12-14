begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();
select has_table('private','draw_requests','Durable successful request ledger');
select has_table('private','draw_attestation_keys','Private server key store');
select ok((select relrowsecurity from pg_class where oid=relation::regclass),'New private relation has RLS') from unnest(array['private.draw_requests','private.draw_attestation_keys']) relation;
select ok(not has_schema_privilege(role,'private','USAGE'),role||' has no private schema usage') from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role;
select ok(not has_table_privilege(role,relation,privilege),role||' cannot directly '||privilege||' protected storage')
 from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role
 cross join unnest(array['private.draw_requests','private.draw_attestation_keys','private.assignments']) relation
 cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES']) privilege;
select ok(not has_function_privilege(role,func,'EXECUTE'),role||' cannot invoke private draw helper')
 from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role
 cross join unnest(array['private.protect_draw_request()','private.draw_request_hash(uuid,uuid,uuid,integer,boolean)','private.draw_identity_eligible(uuid)','private.initial_draw_state(public.events)','private.initial_draw_snapshot(public.events)','private.personal_assignment_state(uuid,uuid,text,boolean,text)']) func;
select ok(has_function_privilege('authenticated',func,'EXECUTE'),'Authenticated narrow operation with internal authority checks') from unnest(array[
 'public.prepare_initial_draw(uuid,uuid,integer,boolean)','public.commit_initial_draw(text,uuid,text)','public.initial_draw_receipt(uuid)',
 'public.my_assignment_availability(uuid,uuid,text,boolean)','public.reveal_my_assignment(uuid,uuid,text,text)']) func;
select ok(not has_function_privilege(role,func,'EXECUTE'),role||' has no draw RPC execution') from unnest(array['anon','service_role','authenticator','supabase_auth_admin']) role
 cross join unnest(array['public.prepare_initial_draw(uuid,uuid,integer,boolean)','public.commit_initial_draw(text,uuid,text)','public.initial_draw_receipt(uuid)','public.my_assignment_availability(uuid,uuid,text,boolean)','public.reveal_my_assignment(uuid,uuid,text,text)']) func;
select ok((select proowner='postgres'::regrole and proconfig @> array['search_path=""'] from pg_proc where oid=func::regprocedure),'Explicit owner and secure search path') from unnest(array[
 'private.protect_draw_request()','private.initial_draw_state(public.events)','private.initial_draw_snapshot(public.events)','private.personal_assignment_state(uuid,uuid,text,boolean,text)',
 'public.prepare_initial_draw(uuid,uuid,integer,boolean)','public.commit_initial_draw(text,uuid,text)','public.initial_draw_receipt(uuid)','public.my_assignment_availability(uuid,uuid,text,boolean)','public.reveal_my_assignment(uuid,uuid,text,text)']) func;
select is((select provolatile::text from pg_proc where oid='public.prepare_initial_draw(uuid,uuid,integer,boolean)'::regprocedure),'s','Pre-generation uses a coherent calling-statement snapshot');
select is((select provolatile::text from pg_proc where oid='private.initial_draw_state(public.events)'::regprocedure),'v','Final locked revalidation uses fresh base statements');
select has_pk('private','draw_requests','Ledger has a primary key');
select has_unique('private','draw_requests','Request identity is unique');
select is((select array_agg(a.attname::text order by x.ordinality) from pg_constraint c cross join unnest(c.conkey) with ordinality x(attnum,ordinality) join pg_attribute a on a.attrelid=c.conrelid and a.attnum=x.attnum where c.conrelid='private.draw_requests'::regclass and c.conname='draw_requests_identity'),array['event_id','actor_id','operation','request_id'],'Exact request identity scope');
select ok((select count(*)=3 and bool_and(confdeltype='r') from pg_constraint where conrelid='private.draw_requests'::regclass and contype='f'),'Shared history has restrictive retention FKs');
select ok(exists(select 1 from pg_trigger where tgrelid='private.draw_requests'::regclass and tgname='draw_requests_immutable' and not tgisinternal),'Successful receipt immutable trigger');
select ok(not exists(select 1 from pg_policy where polrelid in('private.draw_requests'::regclass,'private.draw_attestation_keys'::regclass)),'No client key/ledger policies');
select throws_ok($$select public.prepare_initial_draw(gen_random_uuid(),gen_random_uuid(),1,true)$$,'42501',null,'Anonymous preparation denied');
select throws_ok($$select public.reveal_my_assignment(gen_random_uuid(),gen_random_uuid(),'1',repeat('0',64))$$,'42501',null,'Anonymous reveal denied');
select throws_ok($$select public.my_assignment_availability(gen_random_uuid())$$,'42501',null,'Anonymous lookup denied');
select set_config('request.jwt.claims','{"sub":"55555555-5555-4555-8555-555555555553","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.commit_initial_draw('{}',gen_random_uuid(),repeat('0',64))$$,'42501',null,'Unknown key cannot authorise a chosen mapping');
select throws_ok($$select public.commit_initial_draw('{}',gen_random_uuid(),null)$$,'42501',null,'Null authority fails closed');
select throws_ok($$select * from private.draw_attestation_keys$$,'42501',null,'Key material denied');
select throws_ok($$select * from private.draw_requests$$,'42501',null,'Raw request ledger denied');
reset role;
select * from finish();
rollback;
