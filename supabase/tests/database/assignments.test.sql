begin;
set local search_path=public,extensions;
select no_plan();
select has_table('private',t,'confidential table exists: '||t) from unnest(array['draw_runs','draw_members','assignments']) t;
select columns_are('private','draw_runs',array['id','event_id','version_number','draw_type','previous_draw_id','participant_count','algorithm_version','initiated_by','status','reason','created_at'],'successful history only');
select columns_are('private','draw_members',array['draw_id','event_id','member_id','gifting_epoch','created_at'],'minimal epoch roster without preferences or contacts');
select columns_are('private','assignments',array['id','event_id','draw_id','giver_member_id','recipient_member_id','revealed_at','created_at'],'confidential mapping and future metadata');
select is((select array_agg(enumlabel::text order by enumsortorder) from pg_enum where enumtypid='private.draw_type'::regtype),array['initial','repair'],'initial and repair schema');
select is((select array_agg(enumlabel::text order by enumsortorder) from pg_enum where enumtypid='private.draw_status'::regtype),array['active','superseded','cancelled'],'successful status vocabulary');
select ok(c.relrowsecurity and c.relowner='postgres'::regrole,'RLS and trusted owner: '||c.relname) from pg_class c where c.oid in ('private.draw_runs'::regclass,'private.draw_members'::regclass,'private.assignments'::regclass);
select ok(not has_schema_privilege(r,'private','USAGE'),'no private namespace: '||r) from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) r;
select ok(not has_table_privilege(r,'private.'||t,p),r||' denied '||p||' '||t) from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) r cross join unnest(array['draw_runs','draw_members','assignments']) t cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p;
select ok(not has_column_privilege(r,'public.events',c,p),r||' denied draw metadata '||p||' '||c) from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['active_draw_id','first_draw_id','first_draw_at']) c cross join unnest(array['SELECT','UPDATE','INSERT']) p;
select ok(has_column_privilege('service_role','public.events','id','SELECT'),'existing service fixture ID access preserved');
select ok(not has_function_privilege(r,p.oid,'EXECUTE'),r||' cannot invoke '||p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) r where n.nspname='private' and p.proname in ('assignment_maintenance','validate_assignment_candidate','assert_draw_integrity','check_draw_integrity','lock_draw_event','protect_draw_row','protect_event_draw_history','freeze_drawn_membership');
select ok(p.proowner='postgres'::regrole and 'search_path=""'=any(p.proconfig),'secure owner/path '||p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname in ('assignment_maintenance','validate_assignment_candidate','assert_draw_integrity','check_draw_integrity','lock_draw_event','protect_draw_row','protect_event_draw_history','freeze_drawn_membership');
select is((select count(*) from pg_policy where polrelid in ('private.draw_runs'::regclass,'private.draw_members'::regclass,'private.assignments'::regclass)),0::bigint,'no client draw policies');
select is((select count(*) from pg_trigger where tgname in ('draw_runs_complete','draw_members_complete','assignments_complete','events_draw_consistency') and tgdeferrable and tginitdeferred),4::bigint,'all changed sides enforce deferred completeness');
select has_index('private','draw_runs','draw_runs_one_active_per_event','database active uniqueness');
select has_index('private','assignments','assignments_no_reciprocal_pair','unordered UUID pair uniqueness');
select ok((select indpred is not null and indisunique from pg_index where indexrelid='private.draw_runs_one_active_per_event'::regclass),'active uniqueness is partial and unique');
select ok(not private.assignment_maintenance(),'physical maintenance opt-in defaults off');

-- Transaction-local fixture builders only. No installed application commit RPC.
create function pg_temp.seed_event(n integer, participating boolean default false) returns uuid language plpgsql as $$
declare actor uuid:=gen_random_uuid(); e uuid; u uuid;
begin
 insert into auth.users(id,email,email_confirmed_at) values(actor,actor||'@example.test',clock_timestamp());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
 select event_id into e from public.create_draft_event(gen_random_uuid(),jsonb_build_object('name','Fictional assignment fixture','timezone','UTC','exchange_type','physical','participant_limit',50,'organiser_participates',participating));
 perform public.publish_draft_event(e,1);
 for i in 1..(n-case when participating then 1 else 0 end) loop
  u:=gen_random_uuid();insert into auth.users(id,email,email_confirmed_at) values(u,u||'@example.test',clock_timestamp());
  insert into public.event_members(event_id,user_id,is_participant,display_name,membership_status,approval_status,accepted_at) values(e,u,true,'Fictional participant','accepted','not_required',clock_timestamp());
 end loop;
 return e;
end $$;
create function pg_temp.assemble(e uuid, d uuid default gen_random_uuid()) returns uuid language plpgsql as $$
declare created timestamptz;
begin
 insert into private.draw_runs(id,event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by)
 select d,e,1,'initial',count(m.id),'fixture-cycle-v1',v.organiser_id from public.events v join public.event_members m on m.event_id=v.id and m.is_participant and m.membership_status='accepted' and m.approval_status in ('approved','not_required') where v.id=e group by v.organiser_id returning created_at into created;
 insert into private.draw_members(draw_id,event_id,member_id,gifting_epoch) select d,e,id,gifting_epoch from public.event_members where event_id=e and is_participant and membership_status='accepted' and approval_status in ('approved','not_required');
 insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) select e,d,member_id,coalesce(lead(member_id) over(order by member_id),first_value(member_id) over(order by member_id)) from private.draw_members where draw_id=d;
 update public.events set status='draw_completed',active_draw_id=d,first_draw_id=d,first_draw_at=created,version=version+1 where id=e;
 return d;
end $$;
create function pg_temp.force_check(command text) returns void language plpgsql as $$ begin execute command;set constraints all immediate;set constraints all deferred;end $$;
select set_config('test.draw_event',pg_temp.seed_event(3)::text,true);
select lives_ok($$select pg_temp.force_check(format('select pg_temp.assemble(%L)',current_setting('test.draw_event')))$$,'complete three-person configuration passes transaction boundary');
select set_config('test.draw_id',(select active_draw_id::text from public.events where id=current_setting('test.draw_event')::uuid),true);
select is((select count(*) from private.assignments where draw_id=current_setting('test.draw_id')::uuid),3::bigint,'one complete three-cycle');
select lives_ok($$select pg_temp.force_check('select pg_temp.assemble(pg_temp.seed_event(50,true))')$$,'complete fifty-person configuration includes participating owner');

select throws_ok($$select pg_temp.force_check(format('insert into private.draw_runs(event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by) select id,1,''initial'',3,''fixture'',organiser_id from public.events where id=%L',pg_temp.seed_event(3)))$$,'23514',null,'incomplete active result fails deferred boundary');
select throws_ok($$update private.draw_runs set participant_count=4 where id=current_setting('test.draw_id')::uuid$$,'23514',null,'committed count is immutable');
select throws_ok($$update private.assignments set recipient_member_id=giver_member_id where draw_id=current_setting('test.draw_id')::uuid$$,'23514',null,'committed mapping immutable');
select throws_ok($$delete from private.assignments where draw_id=current_setting('test.draw_id')::uuid$$,'23514',null,'history cannot be deleted');
select throws_ok($$delete from private.draw_runs where id=current_setting('test.draw_id')::uuid$$,'23514',null,'run cannot be deleted');
select throws_ok($$update private.draw_members set gifting_epoch=gifting_epoch+1 where draw_id=current_setting('test.draw_id')::uuid$$,'23514',null,'snapshot epoch immutable');
select throws_ok($$update public.events set first_draw_id=null,first_draw_at=null,version=version+1 where id=current_setting('test.draw_event')::uuid$$,'23514',null,'first history cannot clear');
select throws_ok($$update public.events set status='registration_open' where id=current_setting('test.draw_event')::uuid$$,'23514',null,'mutable status cannot reopen durable history');
select throws_ok($$update public.events set participant_limit=49 where id=current_setting('test.draw_event')::uuid$$,'23514',null,'pre-draw settings permanently frozen');
select throws_ok($$update public.event_members set membership_status='withdrawn',withdrawn_at=clock_timestamp() where event_id=current_setting('test.draw_event')::uuid and is_participant$$,'23514',null,'ordinary roster mutations blocked');
select throws_ok($$select pg_temp.force_check(format('update public.events set active_draw_id=null,version=version+1 where id=%L',current_setting('test.draw_event')))$$,'23514',null,'clearing only active reference fails deferred check');

-- Probe row constraints in a subtransaction that always rolls back on failure;
-- temporary partial assembly is never mistaken for a valid committed draw.
create function pg_temp.probe(kind text) returns void language plpgsql as $$
declare e uuid:=pg_temp.seed_event(4); e2 uuid; d uuid:=gen_random_uuid(); m uuid[]; other uuid;
begin
 insert into private.draw_runs(id,event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by) select d,e,1,'initial',4,'fixture',organiser_id from public.events where id=e;
 select array_agg(id order by id) into m from public.event_members where event_id=e and is_participant;
 insert into private.draw_members select d,e,id,gifting_epoch,statement_timestamp() from public.event_members where event_id=e and is_participant;
 if kind='count_low' or kind='count_high' then
  e2:=pg_temp.seed_event(3);insert into private.draw_runs(event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by) select e2,1,'initial',case when kind='count_low' then 2 else 51 end,'fixture',organiser_id from public.events where id=e2;
 elsif kind='version' then
  insert into private.draw_runs(event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by) select e,1,'initial',4,'fixture',organiser_id from public.events where id=e;
 elsif kind='active' then
  insert into private.draw_runs(event_id,version_number,draw_type,previous_draw_id,participant_count,algorithm_version,initiated_by,reason) select e,2,'repair',d,4,'fixture',organiser_id,'Fictional repair' from public.events where id=e;
 elsif kind='repair_first' then
  insert into private.draw_runs(event_id,version_number,draw_type,previous_draw_id,participant_count,algorithm_version,initiated_by,reason) select pg_temp.seed_event(3),1,'repair',d,3,'fixture',organiser_id,'Fictional reason' from public.events where id=e;
 elsif kind='self_previous' then
  other:=gen_random_uuid();insert into private.draw_runs(id,event_id,version_number,draw_type,previous_draw_id,participant_count,algorithm_version,initiated_by,reason) select other,pg_temp.seed_event(3),2,'repair',other,3,'fixture',organiser_id,'Fictional reason' from public.events where id=e;
 elsif kind='duplicate_member' then insert into private.draw_members values(d,e,m[1],1,statement_timestamp());
 elsif kind='cross_member' then
  e2:=pg_temp.seed_event(3);select id into other from public.event_members where event_id=e2 and is_participant limit 1;insert into private.draw_members values(d,e,other,1,statement_timestamp());
 elsif kind='cross_draw' then
  e2:=pg_temp.seed_event(3);select id into other from public.event_members where event_id=e2 and is_participant limit 1;insert into private.draw_members values(d,e2,other,1,statement_timestamp());
 elsif kind='missing_roster' then
  select id into other from public.event_members where event_id=e and not is_participant;insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(e,d,m[1],other);
 elsif kind='cross_assignment' then insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(pg_temp.seed_event(3),d,m[1],m[2]);
 elsif kind='self' then insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(e,d,m[1],m[1]);
 else
  insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(e,d,m[1],m[2]);
  if kind='giver' then insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(e,d,m[1],m[3]);
  elsif kind='recipient' then insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(e,d,m[3],m[2]);
  elsif kind='reciprocal' then insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(e,d,m[2],m[1]);end if;
 end if;
end $$;
select throws_ok(format('select pg_temp.probe(%L)',kind),'23514',null,'row check rejects '||kind) from unnest(array['count_low','count_high','repair_first','self_previous','self']) kind;
select throws_ok(format('select pg_temp.probe(%L)',kind),'23505',null,'unique constraint rejects '||kind) from unnest(array['version','active','duplicate_member','giver','recipient','reciprocal']) kind;
select throws_ok(format('select pg_temp.probe(%L)',kind),'23503',null,'same-event/roster FK rejects '||kind) from unnest(array['cross_member','cross_draw','missing_roster','cross_assignment']) kind;

select set_config('test.candidate_members',(select array_agg(member_id order by member_id)::text from private.draw_members where draw_id=current_setting('test.draw_id')::uuid),true);
select set_config('test.candidate_edges',(select jsonb_agg(jsonb_build_object('giver_member_id',giver_member_id,'recipient_member_id',recipient_member_id))::text from private.assignments where draw_id=current_setting('test.draw_id')::uuid),true);
select lives_ok($$select private.validate_assignment_candidate(current_setting('test.draw_event')::uuid,current_setting('test.candidate_members')::uuid[],current_setting('test.candidate_edges')::jsonb)$$,'independent validator accepts complete candidate');
select throws_ok(format('select private.validate_assignment_candidate(current_setting(''test.draw_event'')::uuid,current_setting(''test.candidate_members'')::uuid[],%L::jsonb)',v),'23514','Assignment candidate is invalid','validator rejects malformed/incomplete JSON') from unnest(array['null','{}','[]','[null,null,null]','[1,2,3]','[{},{},{}]']) v;
select throws_ok($$select private.validate_assignment_candidate(gen_random_uuid(),current_setting('test.candidate_members')::uuid[],current_setting('test.candidate_edges')::jsonb)$$,'23514',null,'candidate event must exist');
select throws_ok($$select private.validate_assignment_candidate(current_setting('test.draw_event')::uuid,array_fill(gen_random_uuid(),array[3]),current_setting('test.candidate_edges')::jsonb)$$,'23514',null,'candidate distinct roster required');
select throws_ok($$select private.validate_assignment_candidate(current_setting('test.draw_event')::uuid,current_setting('test.candidate_members')::uuid[],jsonb_set(current_setting('test.candidate_edges')::jsonb,'{0,giver_member_id}',to_jsonb(gen_random_uuid())))$$,'23514',null,'out-of-roster candidate rejected');
select throws_ok($$select private.validate_assignment_candidate(current_setting('test.draw_event')::uuid,current_setting('test.candidate_members')::uuid[],jsonb_set(current_setting('test.candidate_edges')::jsonb,'{0,giver_member_id}',current_setting('test.candidate_edges')::jsonb->0->'recipient_member_id'))$$,'23514',null,'independent self check');
-- Exercise the invariant validator against malformed *uncommitted* fixtures.
-- Physical maintenance bypasses row immutability only while building each
-- negative probe; it is OFF before deferred constraints are forced.
create function pg_temp.invalid_final(kind text) returns void language plpgsql as $$
declare e uuid:=pg_temp.seed_event(3); d uuid; other uuid;
begin
 d:=pg_temp.assemble(e);
 perform set_config('anygift.assignment_maintenance','on',true);
 if kind='missing_assignment' then delete from private.assignments where id=(select id from private.assignments where draw_id=d limit 1);
 elsif kind='count_mismatch' then update private.draw_runs set participant_count=4 where id=d;
 elsif kind='epoch_mismatch' then update private.draw_members set gifting_epoch=gifting_epoch+1 where draw_id=d;
 elsif kind='wrong_actor' then select user_id into other from public.event_members where event_id=e and not is_organiser limit 1;update private.draw_runs set initiated_by=other where id=d;
 elsif kind='no_first' then update public.events set first_draw_id=null,first_draw_at=null where id=e;
 elsif kind='no_active' then update public.events set active_draw_id=null where id=e;
 elsif kind='active_cancelled_event' then update public.events set status='cancelled' where id=e;
 elsif kind='superseded_without_successor' then update private.draw_runs set status='superseded' where id=d;update public.events set status='cancelled',active_draw_id=null where id=e;
 elsif kind='pre_draw_lifecycle' then update public.events set status='registration_open' where id=e;
 elsif kind='omitted_incomplete_member' then
  other:=gen_random_uuid();insert into auth.users(id,email,email_confirmed_at) values(other,other||'@example.test',clock_timestamp());
  insert into public.event_members(event_id,user_id,is_participant,display_name,membership_status,approval_status,accepted_at) values(e,other,true,'Fictional incomplete participant','accepted','not_required',clock_timestamp());
 end if;
 perform set_config('anygift.assignment_maintenance','off',true);
 set constraints all immediate;
 set constraints all deferred;
end $$;
select throws_ok(format('select pg_temp.invalid_final(%L)',kind),'23514',null,'invalid final state rejected: '||kind) from unnest(array['missing_assignment','count_mismatch','epoch_mismatch','wrong_actor','no_first','no_active','active_cancelled_event','superseded_without_successor','pre_draw_lifecycle']) kind;
select throws_ok($$select pg_temp.invalid_final('omitted_incomplete_member')$$,'23514','Draw roster does not match registered participation','an incomplete accepted participant cannot be omitted from an otherwise complete subset');

create function pg_temp.candidate_probe(kind text) returns void language plpgsql as $$
declare e uuid:=pg_temp.seed_event(4); members uuid[]; recipients uuid[]; edges jsonb;
begin
 select array_agg(id order by id) into members from public.event_members where event_id=e and is_participant;
 recipients:=array[members[2],members[3],members[4],members[1]];
 if kind='reciprocal' then recipients:=array[members[2],members[1],members[4],members[3]];end if;
 select jsonb_agg(jsonb_build_object('giver_member_id',members[i],'recipient_member_id',recipients[i])) into edges from generate_series(1,4) i;
 if kind='duplicate_giver' then edges:=jsonb_set(edges,'{1,giver_member_id}',to_jsonb(members[1]));end if;
 if kind='duplicate_recipient' then edges:=jsonb_set(edges,'{1,recipient_member_id}',to_jsonb(members[2]));end if;
 perform private.validate_assignment_candidate(e,members,edges);
end $$;
select throws_ok(format('select pg_temp.candidate_probe(%L)',kind),'23514','Assignment candidate is invalid','independent candidate rejects '||kind) from unnest(array['reciprocal','duplicate_giver','duplicate_recipient']) kind;

create function pg_temp.repair_fixture(e uuid) returns void language plpgsql as $$
declare previous uuid; d uuid:=gen_random_uuid();
begin
 select active_draw_id into previous from public.events where id=e for update;
 update private.draw_runs set status='superseded' where id=previous;
 insert into private.draw_runs(id,event_id,version_number,draw_type,previous_draw_id,participant_count,algorithm_version,initiated_by,reason)
 select d,e,version_number+1,'repair',previous,participant_count,'fictional-repair-schema',initiated_by,'CONFIDENTIAL_REPAIR_REASON' from private.draw_runs where id=previous;
 insert into private.draw_members select d,event_id,member_id,gifting_epoch,statement_timestamp() from private.draw_members where draw_id=previous;
 insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) select event_id,d,giver_member_id,recipient_member_id from private.assignments where draw_id=previous;
 update public.events set active_draw_id=d,version=version+1 where id=e;
 set constraints all immediate;set constraints all deferred;
end $$;
select lives_ok($$select pg_temp.repair_fixture(current_setting('test.draw_event')::uuid)$$,'schema can represent a complete successor without rewriting history');
select is((select status::text from private.draw_runs where id=current_setting('test.draw_id')::uuid),'superseded','original remains permanently recorded');
select is((select first_draw_id::text from public.events where id=current_setting('test.draw_event')::uuid),current_setting('test.draw_id'),'first reference survives successor');
select is((select count(*) from private.assignments where draw_id=current_setting('test.draw_id')::uuid),3::bigint,'original mappings preserved');
select throws_ok($$select pg_temp.force_check(format('update private.draw_runs set status=''active'' where id=%L',current_setting('test.draw_id')))$$,'23514',null,'superseded history cannot reactivate');
select lives_ok($$select pg_temp.force_check(format('update private.draw_runs set status=''cancelled'' where id=(select active_draw_id from public.events where id=%L);update public.events set status=''cancelled'',active_draw_id=null,version=version+1 where id=%L',current_setting('test.draw_event'),current_setting('test.draw_event')))$$,'cancelled final version retains complete permanent history');
select throws_ok($$update public.events set status='registration_open' where id=current_setting('test.draw_event')::uuid$$,'23514',null,'no active draw still cannot restore registration');
select throws_ok($$delete from public.events where id=current_setting('test.draw_event')::uuid$$,'23503',null,'history restricts event deletion');
select ok(not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('start_draw','commit_draw','reveal_assignment','repair_draw','reset_draw')),'no operational draw or reveal API');
select ok(not exists(select 1 from pg_class c cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where c.oid in ('private.draw_runs'::regclass,'private.draw_members'::regclass,'private.assignments'::regclass) and a.grantee=0),'PUBLIC has no relation grant');
create function pg_temp.previous_probe(kind text) returns void language plpgsql as $$
declare e uuid:=pg_temp.seed_event(3); other_event uuid:=pg_temp.seed_event(3); previous uuid; other_draw uuid; d uuid:=gen_random_uuid();
begin
 previous:=pg_temp.assemble(e);other_draw:=pg_temp.assemble(other_event);
 if kind='event_reference' then
  update public.events set active_draw_id=other_draw,version=version+1 where id=e;
  set constraints events_active_draw_same_event immediate;
 else
  update private.draw_runs set status='superseded' where id=previous;
  insert into private.draw_runs(id,event_id,version_number,draw_type,previous_draw_id,participant_count,algorithm_version,initiated_by,reason)
  select d,e,2,'repair',other_draw,3,'fictional-cross-previous',organiser_id,'Fictional reason' from public.events where id=e;
  set constraints private.draw_runs_previous_same_event immediate;
 end if;
end $$;
select throws_ok($$select pg_temp.previous_probe('event_reference')$$,'23503',null,'event active reference cannot cross event');
select throws_ok($$select pg_temp.previous_probe('previous')$$,'23503',null,'previous draw reference cannot cross event');
select * from finish();
rollback;
