begin;
set local search_path=public,extensions;
select no_plan();
select has_table('private','matching_exclusions','restricted directional storage exists');
select columns_are('private','matching_exclusions',array['id','event_id','giver_member_id','recipient_member_id','created_by','created_at'],'minimal schema without relationship reasons');
select ok((select relrowsecurity and relowner='postgres'::regrole from pg_class where oid='private.matching_exclusions'::regclass),'private table owner and RLS');
select is((select count(*) from pg_constraint where conrelid='private.matching_exclusions'::regclass and contype='f' and confdeltype='r'),4::bigint,'all four parent relationships retain records');
select ok(not has_table_privilege(role,'private.matching_exclusions',privilege),role||' denied '||privilege) from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) privilege;
select ok(not has_schema_privilege(role,'private','USAGE'),role||' has no private schema usage') from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role;
select ok(not has_function_privilege(role,func,'EXECUTE'),role||' has no private helper execution') from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) role cross join unnest(array['private.matching_state(public.events)','private.protect_matching_exclusion()']) func;
select ok(not has_function_privilege(role,func,'EXECUTE'),role||' has no matching RPC execution') from unnest(array['anon','service_role','authenticator','supabase_auth_admin']) role cross join unnest(array['public.event_matching_configuration(uuid,uuid)','public.change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text)']) func;
select ok(has_function_privilege('authenticated',func,'EXECUTE'),'authenticated RPC with internal authority checks') from unnest(array['public.event_matching_configuration(uuid,uuid)','public.change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text)']) func;
select ok((select proowner='postgres'::regrole and proconfig @> array['search_path=""'] from pg_proc where oid=func::regprocedure),'secure function owner/path') from unnest(array['private.matching_state(public.events)','private.protect_matching_exclusion()','public.event_matching_configuration(uuid,uuid)','public.change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text)']) func;
select is((select provolatile::text from pg_proc where oid='public.event_matching_configuration(uuid,uuid)'::regprocedure),'s','coherent statement snapshot');
select is((select count(*) from pg_policy where polrelid='private.matching_exclusions'::regclass),0::bigint,'no ordinary raw table policies');
select ok(not exists(select 1 from pg_class c cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where c.oid='private.matching_exclusions'::regclass and a.grantee=0),'no PUBLIC table grants');

create function pg_temp.exclusion_seed(n integer) returns uuid language plpgsql as $$
declare actor uuid:=gen_random_uuid(); e uuid; u uuid;
begin
 insert into auth.users(id,email,email_confirmed_at) values(actor,actor||'@example.test',clock_timestamp());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
 select event_id into e from public.create_draft_event(gen_random_uuid(),'{"name":"Fictional matching exchange","timezone":"UTC","exchange_type":"physical","participant_limit":50}');
 perform public.publish_draft_event(e,1);
 for i in 1..n loop
  u:=gen_random_uuid();insert into auth.users(id,email,email_confirmed_at) values(u,u||'@example.test',clock_timestamp());
  insert into public.event_members(event_id,user_id,is_participant,display_name,membership_status,approval_status,accepted_at) values(e,u,true,'Fictional participant','accepted','not_required',clock_timestamp());
 end loop;
 return e;
end $$;
select set_config('test.match_event',pg_temp.exclusion_seed(3)::text,true);
select set_config('test.match_owner',(select organiser_id::text from public.events where id=current_setting('test.match_event')::uuid),true);
select set_config('test.match_members',(select array_agg(id order by id)::text from public.event_members where event_id=current_setting('test.match_event')::uuid and is_participant),true);
create function pg_temp.change_exclusion(mutual boolean,action text default 'add') returns jsonb language plpgsql as $$
declare e uuid:=current_setting('test.match_event')::uuid;m uuid[]:=current_setting('test.match_members')::uuid[];
begin return public.change_matching_exclusions(e,(select version from public.events where id=e),m[1],m[2],mutual,action);end $$;
select is((public.event_matching_configuration(current_setting('test.match_event')::uuid)->>'registered_count')::integer,3,'all accepted gift participants remain in mathematical roster');
select is((public.event_matching_configuration(current_setting('test.match_event')::uuid)->>'preliminary_ready')::boolean,false,'missing gifting does not hide members or imply draw readiness');
select set_config('test.match_version',(select version::text from public.events where id=current_setting('test.match_event')::uuid),true);
select is((pg_temp.change_exclusion(false)->>'changed_count')::integer,1,'directional add writes one edge');
select is((select version from public.events where id=current_setting('test.match_event')::uuid),current_setting('test.match_version')::integer+1,'meaningful operation increments event version once');
select is((pg_temp.change_exclusion(true)->>'changed_count')::integer,1,'mutual add creates only its missing direction');
select set_config('test.match_version',(select version::text from public.events where id=current_setting('test.match_event')::uuid),true);
select is((pg_temp.change_exclusion(true)->>'changed_count')::integer,0,'duplicate mutual add is honest no-op');
select is((select version from public.events where id=current_setting('test.match_event')::uuid),current_setting('test.match_version')::integer,'no-op preserves event version');
select throws_ok($$select public.change_matching_exclusions(current_setting('test.match_event')::uuid,1,(current_setting('test.match_members')::uuid[])[1],(current_setting('test.match_members')::uuid[])[2],true,'remove')$$,'40001',null,'stale removal cannot overwrite newer state');
select throws_ok($$insert into private.matching_exclusions(event_id,giver_member_id,recipient_member_id,created_by) select event_id,giver_member_id,recipient_member_id,created_by from private.matching_exclusions limit 1$$,'23505',null,'database uniqueness prevents directional duplicate');
select throws_ok($$select public.change_matching_exclusions(current_setting('test.match_event')::uuid,current_setting('test.match_version')::integer,(current_setting('test.match_members')::uuid[])[1],(current_setting('test.match_members')::uuid[])[1],false,'add')$$,'22023',null,'self exclusion rejected');
select throws_ok($$delete from public.event_members where id=(current_setting('test.match_members')::uuid[])[1]$$,'23503',null,'retained restriction prevents member deletion');
select is((pg_temp.change_exclusion(true,'remove')->>'changed_count')::integer,2,'mutual removal is atomic');
select is((select count(*) from private.matching_exclusions where event_id=current_setting('test.match_event')::uuid),0::bigint,'both directions removed');
select is((pg_temp.change_exclusion(false)->>'changed_count')::integer,1,'directional restriction restored for independent validation');
select set_config('test.match_candidate',(select jsonb_agg(jsonb_build_object('giver_member_id',id,'recipient_member_id',recipient))::text from(select id,coalesce(lead(id) over(order by id),first_value(id) over(order by id)) recipient from public.event_members where event_id=current_setting('test.match_event')::uuid and is_participant) edges),true);
select throws_ok($$select private.validate_assignment_candidate(current_setting('test.match_event')::uuid,current_setting('test.match_members')::uuid[],current_setting('test.match_candidate')::jsonb)$$,'23514','Assignment candidate violates matching restrictions','private independent validator rejects forbidden edge');
update public.event_members set membership_status='withdrawn',withdrawn_at=clock_timestamp(),version=version+1 where id=(current_setting('test.match_members')::uuid[])[1];
select is((public.event_matching_configuration(current_setting('test.match_event')::uuid)->>'registered_count')::integer,2,'withdrawn endpoint leaves the current roster');
select is((public.event_matching_configuration(current_setting('test.match_event')::uuid)->>'applicable_exclusion_count')::integer,0,'retained restriction is not currently applied');
select is((select count(*) from private.matching_exclusions where event_id=current_setting('test.match_event')::uuid),1::bigint,'retained record survives withdrawal');
select throws_ok($$select private.validate_assignment_candidate(current_setting('test.match_event')::uuid,current_setting('test.match_members')::uuid[],current_setting('test.match_candidate')::jsonb)$$,'23514','Assignment candidate violates matching restrictions','snapshot candidate still respects its restriction even after current membership changes');
select is((pg_temp.change_exclusion(false,'remove')->>'changed_count')::integer,1,'owner can remove retained inactive restriction');
select lives_ok($$select private.validate_assignment_candidate(current_setting('test.match_event')::uuid,current_setting('test.match_members')::uuid[],current_setting('test.match_candidate')::jsonb)$$,'independent structural validation permits same-event historical roster');
create function pg_temp.fk_probe() returns void language plpgsql as $$
declare other_event uuid;foreign_member uuid;
begin
 other_event:=pg_temp.exclusion_seed(3);select id into foreign_member from public.event_members where event_id=other_event and is_participant limit 1;
 perform set_config('anygift.assignment_maintenance','on',true);
 insert into private.matching_exclusions(event_id,giver_member_id,recipient_member_id,created_by) values(current_setting('test.match_event')::uuid,foreign_member,(current_setting('test.match_members')::uuid[])[2],current_setting('test.match_owner')::uuid);
end $$;
select throws_ok($$select pg_temp.fk_probe()$$,'23503',null,'actual composite FK rejects cross-event member even in physical maintenance');
set local role authenticated;
select throws_ok($$select * from private.matching_exclusions$$,'42501',null,'ordinary authenticated SQL cannot read private relation');
select throws_ok($$select private.matching_state(null::public.events)$$,'42501',null,'ordinary authenticated SQL cannot execute private snapshot helper');
reset role;

-- The entire finite current 50*49 directed space is supported; no arbitrary
-- quota prevents a valid request. This negative graph cannot produce a draw.
select set_config('test.full_match_event',pg_temp.exclusion_seed(50)::text,true);
insert into private.matching_exclusions(event_id,giver_member_id,recipient_member_id,created_by)
select g.event_id,g.id,r.id,e.organiser_id from public.event_members g join public.event_members r on r.event_id=g.event_id and r.id<>g.id and r.is_participant join public.events e on e.id=g.event_id where g.event_id=current_setting('test.full_match_event')::uuid and g.is_participant;
select is((select count(*) from private.matching_exclusions where event_id=current_setting('test.full_match_event')::uuid),2450::bigint,'complete finite directed exclusion space');
select is((public.event_matching_configuration(current_setting('test.full_match_event')::uuid)->>'applicable_exclusion_count')::integer,2450,'coherent snapshot includes all applicable edges');
select is(jsonb_array_length(public.event_matching_configuration(current_setting('test.full_match_event')::uuid)->'exclusions'),50,'administrative result page remains bounded');
select is((public.event_matching_configuration(current_setting('test.full_match_event')::uuid)->>'has_more')::boolean,true,'history has an explicit cursor');
set constraints all immediate;
select * from finish();
rollback;
