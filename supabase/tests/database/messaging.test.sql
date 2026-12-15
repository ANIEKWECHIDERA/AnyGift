begin;
set local search_path=public,extensions;
select no_plan();
select has_table('private',t,'private messaging relation exists') from unnest(array['conversations','messages','conversation_reads','abuse_reports']) t;
select has_pk('private',t,'messaging primary key') from unnest(array['conversations','messages','conversation_reads','abuse_reports']) t;
select ok(c.relrowsecurity and c.relowner='postgres'::regrole,'private RLS and trusted owner') from pg_class c
 where c.oid in('private.conversations'::regclass,'private.messages'::regclass,'private.conversation_reads'::regclass,'private.abuse_reports'::regclass);
select columns_are('private','conversations',array['id','event_id','assignment_id','giver_member_id','recipient_member_id','status','last_position','created_at','closed_at'],'exact retained relationship');
select columns_are('private','messages',array['id','conversation_id','sender_member_id','client_message_id','content','position','moderation_status','created_at'],'private text, request and ordering');
select columns_are('private','conversation_reads',array['conversation_id','member_id','last_position','updated_at'],'own positions only');
select columns_are('private','abuse_reports',array['id','event_id','conversation_id','message_id','reporter_member_id','reason','explanation','review_status','created_at'],'minimal retained report evidence');
select ok(not has_table_privilege(r,'private.'||t,p),r||' denied '||p||' '||t)
 from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) r
 cross join unnest(array['conversations','messages','conversation_reads','abuse_reports']) t
 cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p;
select ok(not has_schema_privilege(r,'private','USAGE'),'no private schema access')
 from unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) r;
select is((select count(*) from pg_policy where polrelid in('private.conversations'::regclass,'private.messages'::regclass,'private.conversation_reads'::regclass,'private.abuse_reports'::regclass)),0::bigint,'no ordinary messaging policies');
select is((select count(*) from pg_publication_tables where schemaname='private' and tablename in('conversations','messages','conversation_reads','abuse_reports')),0::bigint,'no Realtime publication');
select ok(not has_function_privilege(r,p.oid,'EXECUTE'),'private helper execution denied')
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 cross join unnest(array['anon','authenticated','service_role','authenticator','supabase_auth_admin']) r
 where n.nspname='private' and p.proname in('message_text_valid','protect_messaging_record','messaging_positions_valid','messaging_session_check','messaging_scope','messaging_resource','messaging_projection','messaging_position','send_conversation_message');
select ok(not has_function_privilege(r,p.oid,'EXECUTE'),'anonymous/provider/service RPC denied')
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 cross join unnest(array['anon','service_role','authenticator','supabase_auth_admin']) r
 where n.nspname='public' and p.proname in('my_event_conversations','send_my_event_message','send_conversation_message','conversation_messages','acknowledge_conversation_read','report_conversation_message');
select ok(p.prosecdef and p.proowner='postgres'::regrole and p.proconfig @> array['search_path=""']
 and has_function_privilege('authenticated',p.oid,'EXECUTE'),'restricted authenticated definer')
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
 and p.proname in('my_event_conversations','send_my_event_message','send_conversation_message','conversation_messages','acknowledge_conversation_read','report_conversation_message');
select ok(p.proowner='postgres'::regrole and p.proconfig @> array['search_path=""'],'private helper owner and secure path')
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'
 and p.proname in('message_text_valid','protect_messaging_record','messaging_positions_valid','messaging_session_check','messaging_scope','messaging_resource','messaging_projection','messaging_position','send_conversation_message');
select has_index('private','messages',i,'indexed request, order or quota') from unnest(array['messages_account_window_idx','messages_conversation_window_idx','messages_unread_idx']) i;
select is((select count(*) from pg_constraint where conrelid in('private.conversations'::regclass,'private.messages'::regclass,'private.conversation_reads'::regclass,'private.abuse_reports'::regclass) and contype='f' and confdeltype<>'r'),0::bigint,'all new retention FKs are RESTRICT');
select is((select count(*) from pg_trigger where tgname in('conversations_positions','messages_positions') and tgdeferrable and tginitdeferred),2::bigint,'deferred ordering covers both allocation and insertion');
select ok(private.message_text_valid('日本語 🎁 👩‍💻'||E'\nsecond\r\nthird\tcolumn',2000),'international and legitimate multiline text');
select ok(private.message_text_valid(repeat('🎁',2000),2000),'2000 Unicode codepoints allowed');
select ok(not private.message_text_valid(repeat('🎁',2001),2000),'2001 Unicode codepoints rejected');
select ok(not private.message_text_valid(v,2000),'empty/whitespace/control rejected') from unnest(array['',E' \t\n\r',U&'\00A0\2003\3000',chr(1),chr(127),chr(133)]) v;
select is(private.messaging_position('9223372036854775807'),9223372036854775807::bigint,'positions preserve full bigint without floats');
select throws_ok($$select private.messaging_position('9223372036854775808')$$,'22023',null,'position overflow denied');
select throws_ok($$select private.messaging_position('-1')$$,'22023',null,'negative position denied');
select throws_ok($$select private.messaging_position('1e3')$$,'22023',null,'noncanonical position denied');
-- Relational fixture checks follow below. These fixed-cycle SQL fixtures test
-- storage integrity only; the primary JWT journeys use the actual worker.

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

select set_config('test.msg_event',pg_temp.seed_event(3)::text,true);
select pg_temp.assemble(current_setting('test.msg_event')::uuid);
select set_config('test.msg_other_event',pg_temp.seed_event(3)::text,true);
select pg_temp.assemble(current_setting('test.msg_other_event')::uuid);
set constraints all immediate;
set constraints all deferred;
create function pg_temp.msg_conversation(e uuid,offset_number integer default 0) returns uuid language plpgsql as $$
declare result uuid;
begin
 insert into private.conversations(event_id,assignment_id,giver_member_id,recipient_member_id)
 select event_id,id,giver_member_id,recipient_member_id from private.assignments where event_id=e order by id offset offset_number limit 1 returning id into result;
 return result;
end $$;
select set_config('test.msg_conversation',pg_temp.msg_conversation(current_setting('test.msg_event')::uuid)::text,true);
select set_config('test.msg_other_conversation',pg_temp.msg_conversation(current_setting('test.msg_event')::uuid,1)::text,true);
create function pg_temp.msg_insert(body text default 'Fictional message',sender uuid default null,request uuid default gen_random_uuid()) returns uuid language plpgsql as $$
declare c private.conversations; result uuid;
begin
 update private.conversations set last_position=last_position+1 where id=current_setting('test.msg_conversation')::uuid returning * into c;
 insert into private.messages(conversation_id,sender_member_id,client_message_id,content,position)
 values(c.id,coalesce(sender,c.giver_member_id),request,body,c.last_position) returning id into result;
 set constraints all immediate;set constraints all deferred;return result;
end $$;
select set_config('test.msg_message',pg_temp.msg_insert()::text,true);
select throws_ok($$select pg_temp.msg_conversation(current_setting('test.msg_event')::uuid)$$,'23505',null,'duplicate exact assignment conversation denied');
-- Isolate the exact event FK: existing conversations would test uniqueness first.
select throws_ok($$insert into private.conversations(event_id,assignment_id,giver_member_id,recipient_member_id) select current_setting('test.msg_other_event')::uuid,a.id,a.giver_member_id,a.recipient_member_id from private.assignments a where a.event_id=current_setting('test.msg_event')::uuid and not exists(select 1 from private.conversations c where c.assignment_id=a.id) order by a.id limit 1$$,'23503',null,'cross-event conversation denied');
select throws_ok($$insert into private.conversations(event_id,assignment_id,giver_member_id,recipient_member_id) select event_id,id,recipient_member_id,giver_member_id from private.assignments where event_id=current_setting('test.msg_event')::uuid order by id offset 2 limit 1$$,'23503',null,'conversation endpoints must exactly match assignment');
select throws_ok($$select pg_temp.msg_insert('Fictional',id) from public.event_members where event_id=current_setting('test.msg_other_event')::uuid and is_participant limit 1$$,'23514',null,'unrelated message sender denied');
select throws_ok($$select pg_temp.msg_insert('')$$,'23514',null,'empty stored content denied');
select throws_ok($$select pg_temp.msg_insert(repeat('x',2001))$$,'23514',null,'excessive stored content denied');
select throws_ok($$select pg_temp.msg_insert(chr(1))$$,'23514',null,'control stored content denied');
select throws_ok($$select pg_temp.msg_insert('Duplicate',sender_member_id,client_message_id) from private.messages where id=current_setting('test.msg_message')::uuid$$,'23505',null,'duplicate logical message denied by database');
select throws_ok($$insert into private.messages(conversation_id,sender_member_id,client_message_id,content,position) select conversation_id,sender_member_id,gen_random_uuid(),'Duplicate position',position from private.messages where id=current_setting('test.msg_message')::uuid$$,'23505',null,'duplicate sequence denied');
select throws_ok($$select pg_temp.force_check(format('update private.conversations set last_position=last_position+1 where id=%L',current_setting('test.msg_conversation')))$$,'23514',null,'allocation without message rolls back at real constraint check');
select is((select last_position from private.conversations where id=current_setting('test.msg_conversation')::uuid),1::bigint,'failed allocations do not consume positions');
select throws_ok($$update private.messages set content='Edited' where id=current_setting('test.msg_message')::uuid$$,'23514',null,'ordinary stored messages immutable');
select throws_ok($$update private.messages set created_at='2000-01-01' where id=current_setting('test.msg_message')::uuid$$,'23514',null,'message timestamps protected');
select throws_ok($$update private.conversations set created_at='2000-01-01' where id=current_setting('test.msg_conversation')::uuid$$,'23514',null,'conversation timestamps protected');
select throws_ok($$insert into private.conversation_reads select id,giver_member_id,2,clock_timestamp() from private.conversations where id=current_setting('test.msg_conversation')::uuid$$,'23514',null,'read cannot exceed latest position');
select throws_ok($$insert into private.conversation_reads select current_setting('test.msg_conversation')::uuid,id,0,clock_timestamp() from public.event_members where event_id=current_setting('test.msg_other_event')::uuid limit 1$$,'23514',null,'unrelated read member denied');
select lives_ok($$insert into private.conversation_reads select id,giver_member_id,1,clock_timestamp() from private.conversations where id=current_setting('test.msg_conversation')::uuid$$,'authorised stored read position');
select throws_ok($$update private.conversation_reads set last_position=0 where conversation_id=current_setting('test.msg_conversation')::uuid$$,'23514',null,'stored read cannot go backwards');
select lives_ok($$insert into private.abuse_reports(event_id,conversation_id,message_id,reporter_member_id,reason) select c.event_id,c.id,m.id,c.recipient_member_id,'harassment' from private.conversations c join private.messages m on m.conversation_id=c.id where m.id=current_setting('test.msg_message')::uuid$$,'received message report has exact relationship');
select throws_ok($$insert into private.abuse_reports(event_id,conversation_id,message_id,reporter_member_id,reason) select c.event_id,c.id,m.id,c.giver_member_id,'harassment' from private.conversations c join private.messages m on m.conversation_id=c.id where m.id=current_setting('test.msg_message')::uuid$$,'23514',null,'self report denied');
select throws_ok($$insert into private.abuse_reports(event_id,conversation_id,message_id,reporter_member_id,reason) select c.event_id,c.id,current_setting('test.msg_message')::uuid,c.recipient_member_id,'harassment' from private.conversations c where c.id=current_setting('test.msg_other_conversation')::uuid$$,'23514',null,'cross-conversation report denied');
select throws_ok($$insert into private.abuse_reports(event_id,conversation_id,message_id,reporter_member_id,reason) select event_id,conversation_id,message_id,reporter_member_id,reason from private.abuse_reports where event_id=current_setting('test.msg_event')::uuid$$,'23505',null,'duplicate report denied');
select throws_ok($$update private.abuse_reports set explanation='Rewritten evidence' where event_id=current_setting('test.msg_event')::uuid$$,'23514',null,'report evidence immutable');
select throws_ok($$delete from private.messages where id=current_setting('test.msg_message')::uuid$$,'23514',null,'message deletion unavailable');
select throws_ok($$delete from private.conversations where id=current_setting('test.msg_conversation')::uuid$$,'23514',null,'conversation history retained');
select * from finish();
rollback;
