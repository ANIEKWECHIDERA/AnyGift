begin;
select no_plan();
select has_table('public','gift_profiles','private per-membership gifting profiles');
select has_table('public','wishlist_items','private bounded wishlist items');
select enum_has_labels('public','gift_preference_mode',array['wishlist','surprise'],'only approved gifting modes');
select columns_are('public','gift_profiles',array['id','event_id','member_id','gift_preference_mode','favourite_colours','hobbies','favourite_brands','clothing_size','shoe_size','gifts_to_avoid','gift_restrictions','personal_note','completed_at','confirmed_epoch','version','save_receipt','created_at','updated_at'],'actual scoped profile schema');
select columns_are('public','wishlist_items',array['id','gift_profile_id','item_name','description','product_url','display_order','created_at','updated_at'],'actual item schema without merchant/payment/media');
select ok((select bool_and(relrowsecurity) from pg_class where oid in('public.gift_profiles'::regclass,'public.wishlist_items'::regclass)),'RLS on both tables');
select ok(not has_table_privilege(role,relation,privilege),role||' denied raw '||relation||' '||privilege)
 from unnest(array['anon','authenticated','service_role','supabase_auth_admin']) role cross join unnest(array['public.gift_profiles','public.wishlist_items']) relation cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) privilege;
select ok(not has_column_privilege('authenticated','public.gift_profiles',col,'UPDATE'),'cannot assign protected '||col)
 from unnest(array['id','event_id','member_id','completed_at','confirmed_epoch','version','save_receipt','created_at','updated_at']) col;
select ok(not has_column_privilege('authenticated','public.event_members','gifting_epoch','UPDATE'),'participation epoch protected');
select ok(p.prosecdef and p.proconfig @> array['search_path=""'] and pg_get_userbyid(p.proowner)='postgres','secured gifting entry point '||p.proname)
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in('my_gift_profile','save_my_gift_profile','event_gifting_completion');
select ok(not has_function_privilege(role,signature,'EXECUTE'),role||' denied gifting RPC '||signature)
 from unnest(array['anon','service_role','supabase_auth_admin']) role cross join unnest(array['public.my_gift_profile(uuid)','public.save_my_gift_profile(uuid,integer,integer,uuid,jsonb,boolean,boolean)','public.event_gifting_completion(uuid)']) signature;
select ok(not has_function_privilege(role,signature,'EXECUTE'),role||' denied private helper '||signature)
 from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['private.gifting_ready(uuid)','private.gift_url_valid(text)','private.gift_optional(jsonb,text,integer,boolean)','private.check_gifting_consistency()','private.lock_gifting_event()','private.advance_gifting_epoch()']) signature;
select ok((select condeferrable and condeferred from pg_constraint where conname='wishlist_items_positions'),'position uniqueness deferred for transactional swaps');
select ok((select contype='f' from pg_constraint where conname='gift_profiles_member_same_event'),'profile/member composite event FK');
select ok(private.gift_text_valid(null,500),'optional preferences nullable');
select ok(private.gift_colours_valid('{}'),'colours optional');
select ok(private.gift_colours_valid(array[U&'\9752','Botanical green']),'international colours');
select ok(not private.gift_colours_valid(array_fill('green'::text,array[11])),'maximum ten colours');
select ok(not private.gift_colours_valid(array[' ']),'blank colour denied');
select ok(not private.gift_text_valid(repeat('x',501),500),'bounded preference text');
select ok(not private.gift_url_valid(url),'invalid URL rejected '||ordinality)
 from unnest(array['javascript:alert(1)','data:text/html,test','file:///test','https://user:pass@example.test/','https://@example.test/','https://%65xample.test/','https://example.test/%0d','https://example.test/%7f','https://example.test/%5c','https://example.test/%zz','https://example.test/%','https://example.test:0/','https://example.test:99999/','https:///example.test','https://999.999.999.999/',E'https://example.test/\n','https://example.test/'||repeat('x',2048)]) with ordinality u(url,ordinality);
select ok(private.gift_url_valid(url),'ordinary canonical URL accepted '||ordinality)
 from unnest(array['http://example.test/gift','https://example.test/path?q=1#gift','https://[2001:db8::1]/']) with ordinality u(url,ordinality);
insert into auth.users(id,email,email_confirmed_at) values
 ('cccccccc-cccc-4ccc-8ccc-000000000001','fixture-gift-owner@example.test',clock_timestamp()),
 ('cccccccc-cccc-4ccc-8ccc-000000000002','fixture-gift-participant@example.test',clock_timestamp()),
 ('cccccccc-cccc-4ccc-8ccc-000000000003','fixture-gift-unrelated@example.test',clock_timestamp());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"cccccccc-cccc-4ccc-8ccc-000000000001","role":"authenticated"}',true);
select set_config('test.gift_event',(select event_id::text from public.create_draft_event('cccccccc-cccc-4ccc-8ccc-100000000001','{"name":"Fictional gifting exchange","timezone":"UTC","exchange_type":"physical"}')),true);
select lives_ok($$select public.publish_draft_event(current_setting('test.gift_event')::uuid,1)$$,'publish without gifting data');
do $$declare r jsonb;begin r:=public.issue_event_invitation(current_setting('test.gift_event')::uuid,2,'cccccccc-cccc-4ccc-8ccc-200000000001','{"invitation_type":"general"}');perform set_config('test.gift_token',r->>'token',true);end$$;
select set_config('test.other_event',(select event_id::text from public.create_draft_event('cccccccc-cccc-4ccc-8ccc-100000000002','{}')),true);
select set_config('request.jwt.claims','{"sub":"cccccccc-cccc-4ccc-8ccc-000000000002","role":"authenticated"}',true);
select lives_ok($$select public.accept_event_invitation(current_setting('test.gift_token'),'Fictional gift participant',2)$$,'actual accepted participant');
select is(public.my_gift_profile(current_setting('test.gift_event')::uuid)->>'state','not_started','read does not initialise profile');
select throws_ok($$select public.save_my_gift_profile(current_setting('test.gift_event')::uuid,0,3,'cccccccc-cccc-4ccc-8ccc-300000000001','{}',true)$$,'22023',null,'empty mode cannot complete');
select lives_ok($$select public.save_my_gift_profile(current_setting('test.gift_event')::uuid,0,3,'cccccccc-cccc-4ccc-8ccc-300000000001','{}')$$,'lazy incomplete draft with all optional preferences absent');
select is(public.my_gift_profile(current_setting('test.gift_event')::uuid)->>'state','incomplete','draft incomplete');
select lives_ok($$select public.save_my_gift_profile(current_setting('test.gift_event')::uuid,1,4,'cccccccc-cccc-4ccc-8ccc-300000000002','{"gift_preference_mode":"wishlist","wishlist_items":[{"item_name":"Fictional thoughtful gift","display_order":1}]}',true)$$,'valid wishlist explicit completion');
select is(public.my_gift_profile(current_setting('test.gift_event')::uuid)->>'state','complete','authoritative valid completion');
select set_config('test.gift_profile',public.my_gift_profile(current_setting('test.gift_event')::uuid)->'profile'->>'id',true);
select set_config('test.gift_member',public.my_gift_profile(current_setting('test.gift_event')::uuid)->>'member_id',true);
select throws_ok($$select public.save_my_gift_profile(current_setting('test.gift_event')::uuid,2,5,'cccccccc-cccc-4ccc-8ccc-300000000003','{"gift_preference_mode":"surprise"}',true)$$,'P2002',null,'Surprise me cannot silently discard saved suggestions');
select throws_ok($$select public.save_my_gift_profile(current_setting('test.gift_event')::uuid,2,5,'cccccccc-cccc-4ccc-8ccc-300000000003','{"completed_at":null}')$$,'22023',null,'protected completion metadata rejected');
select throws_ok($$select * from public.gift_profiles$$,'42501',null,'even own raw preference rows denied');
reset role;
set constraints all immediate;
select is((select count(*) from public.gift_profiles where member_id=current_setting('test.gift_member')::uuid),1::bigint,'one profile per membership');
select ok(private.gifting_ready(current_setting('test.gift_member')::uuid),'reusable gifting-only readiness true');
select throws_ok($$insert into public.gift_profiles(event_id,member_id) values(current_setting('test.gift_event')::uuid,current_setting('test.gift_member')::uuid)$$,'23505',null,'duplicate membership profile rejected');
select throws_ok($$insert into public.gift_profiles(event_id,member_id) select current_setting('test.gift_event')::uuid,id from public.event_members where event_id=current_setting('test.other_event')::uuid$$,'23503',null,'cross-event member association rejected');
select throws_ok($$insert into public.wishlist_items(gift_profile_id,item_name,display_order) values('cccccccc-cccc-4ccc-8ccc-999999999999','Fictional',1)$$,'23503',null,'wishlist FK enforced');
select throws_ok($$insert into public.wishlist_items(gift_profile_id,item_name,display_order) values(current_setting('test.gift_profile')::uuid,' ',2)$$,'23514',null,'blank item constraint');
select throws_ok($$insert into public.wishlist_items(gift_profile_id,item_name,display_order) values(current_setting('test.gift_profile')::uuid,repeat('x',121),2)$$,'23514',null,'item maximum name constraint');
select throws_ok($$insert into public.wishlist_items(gift_profile_id,item_name,display_order) values(current_setting('test.gift_profile')::uuid,'Fictional',5)$$,'23514',null,'fifth slot rejected');
select throws_ok($$insert into public.wishlist_items(gift_profile_id,item_name,display_order) values(current_setting('test.gift_profile')::uuid,'Fictional duplicate',1)$$,'23505',null,'duplicate slot rejected');
select throws_ok($$update public.gift_profiles set favourite_colours=array_fill('green'::text,array[11]) where id=current_setting('test.gift_profile')::uuid$$,'23514',null,'stored colour count bound');
select throws_ok($$update public.gift_profiles set personal_note=repeat('x',1001) where id=current_setting('test.gift_profile')::uuid$$,'23514',null,'stored note bound');
select throws_ok($$update public.wishlist_items set product_url='javascript:alert(1)' where gift_profile_id=current_setting('test.gift_profile')::uuid$$,'23514',null,'stored unsafe URL rejected');
select throws_ok($$update public.gift_profiles set gift_preference_mode='surprise' where id=current_setting('test.gift_profile')::uuid$$,'23514',null,'contradictory mode/items cannot commit');
select throws_ok($$delete from public.wishlist_items where gift_profile_id=current_setting('test.gift_profile')::uuid$$,'23514',null,'completed timestamp cannot survive removal of last item');
select throws_ok($$update public.gift_profiles set member_id='cccccccc-cccc-4ccc-8ccc-999999999999' where id=current_setting('test.gift_profile')::uuid$$,'23514',null,'trusted writes cannot reassign profile identity');
-- Exercise the RLS predicate independently of the stronger RPC-only ACL. This
-- grant is uncommitted, rollback-only and invisible to all other connections.
grant select on public.gift_profiles,public.wishlist_items to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"cccccccc-cccc-4ccc-8ccc-000000000002","role":"authenticated"}',true);
select is((select count(*) from public.gift_profiles),1::bigint,'defence-in-depth RLS permits only eligible owner');
select is((select count(*) from public.wishlist_items),1::bigint,'item owner RLS');
select set_config('request.jwt.claims','{"sub":"cccccccc-cccc-4ccc-8ccc-000000000001","role":"authenticated"}',true);
select is((select count(*) from public.gift_profiles),0::bigint,'controlling organiser cannot read other preferences');
select is((select count(*) from public.wishlist_items),0::bigint,'organiser cannot read participant wishlist');
select set_config('request.jwt.claims','{"sub":"cccccccc-cccc-4ccc-8ccc-000000000003","role":"authenticated"}',true);
select is((select count(*) from public.gift_profiles),0::bigint,'unrelated account RLS');
reset role;
revoke select on public.gift_profiles,public.wishlist_items from authenticated;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"cccccccc-cccc-4ccc-8ccc-000000000002","role":"authenticated"}',true);
select lives_ok($$select public.save_my_gift_profile(current_setting('test.gift_event')::uuid,2,5,'cccccccc-cccc-4ccc-8ccc-300000000004','{"gift_preference_mode":"surprise"}',true,true)$$,'confirmed mode switch atomic');
select is(public.my_gift_profile(current_setting('test.gift_event')::uuid)->>'state','complete','Surprise me complete without optional data');
reset role;
select is((select count(*) from public.wishlist_items where gift_profile_id=current_setting('test.gift_profile')::uuid),0::bigint,'Surprise me exposes no hidden active suggestions');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"cccccccc-cccc-4ccc-8ccc-000000000002","role":"authenticated"}',true);
select lives_ok($$select public.save_my_gift_profile(current_setting('test.gift_event')::uuid,3,6,'cccccccc-cccc-4ccc-8ccc-300000000005','{"gift_preference_mode":"wishlist","wishlist_items":[]}')$$,'later incomplete configuration clears confirmation atomically');
select is(public.my_gift_profile(current_setting('test.gift_event')::uuid)->'profile'->>'completed_at',null,'incomplete completion timestamp cleared');
reset role;
select ok(not private.gifting_ready(current_setting('test.gift_member')::uuid),'timestamp-independent readiness incomplete');
select throws_ok($$delete from auth.users where id='cccccccc-cccc-4ccc-8ccc-000000000002'$$,'23503',null,'shared history retains identity');
set constraints all immediate;
select * from finish();
rollback;
