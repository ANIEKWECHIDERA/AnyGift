begin;
select no_plan();
select ok(relrowsecurity,'private disclosure table has RLS') from pg_class where oid in('private.disclosure_attestation_keys'::regclass,'private.disclosure_authorizations'::regclass,'private.assignment_disclosure_audit'::regclass);
select ok(not has_table_privilege(role,relation,privilege),'no raw disclosure privilege')
 from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role
 cross join unnest(array['private.disclosure_attestation_keys','private.disclosure_authorizations','private.assignment_disclosure_audit']) relation
 cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) privilege;
select ok(not has_function_privilege(role,operation,'EXECUTE'),'no disclosure operation execution for provider/anonymous role')
 from unnest(array['anon','service_role','authenticator','supabase_auth_admin']) role
 cross join unnest(array['public.request_assignment_disclosure(uuid,boolean)','public.arm_assignment_disclosure(text,uuid,text)','public.assignment_disclosure_challenge(uuid,uuid)',
 'public.authorize_assignment_disclosure(text,uuid,text)','public.disclose_event_assignments(uuid,uuid,boolean)','public.cancel_assignment_disclosure(uuid,uuid)']) operation;
select ok(prosecdef and pg_get_userbyid(proowner)='postgres' and proconfig @> array['search_path=""'],'public disclosure functions have explicit owner and secure search path') from pg_proc
 where oid in('public.request_assignment_disclosure(uuid,boolean)'::regprocedure,'public.arm_assignment_disclosure(text,uuid,text)'::regprocedure,'public.assignment_disclosure_challenge(uuid,uuid)'::regprocedure,
 'public.authorize_assignment_disclosure(text,uuid,text)'::regprocedure,'public.disclose_event_assignments(uuid,uuid,boolean)'::regprocedure,'public.cancel_assignment_disclosure(uuid,uuid)'::regprocedure);
select ok(not has_function_privilege(role,operation,'EXECUTE'),'private disclosure helper execution denied')
 from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role
 cross join unnest(array['private.disclosure_event(uuid,uuid)','private.disclosure_attestation(text,uuid,text)','private.revoke_assignment_disclosures()','private.protect_disclosure_audit()','private.draw_session_live(uuid,uuid)']) operation;
select is((select count(*) from information_schema.columns where table_schema='private' and table_name='assignment_disclosure_audit' and data_type='jsonb'),0::bigint,'audit has no JSON mapping or payload field');
select is((select count(*) from information_schema.columns where table_schema='private' and table_name='assignment_disclosure_audit' and column_name in('otp','code','secret','token','giver_member_id','recipient_member_id')),0::bigint,'audit never stores codes, keys or mappings');
select has_trigger('private','assignment_disclosure_audit','disclosure_audit_append_only','audit has immutable-row guard');
select has_trigger('auth','users','disclosure_auth_revocation','email and Auth eligibility revoke grants');
select has_trigger('auth','sessions','disclosure_session_revocation','provider logout revokes grants');
select has_trigger('public','profiles','disclosure_profile_revocation','account status changes revoke grants');
select has_trigger('public','events','disclosure_event_revocation','event or draw changes revoke grants');
select * from finish();
rollback;
