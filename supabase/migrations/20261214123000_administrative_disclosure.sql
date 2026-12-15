-- A distinct purpose and key; initial-draw attestation cannot authorize this.
create table private.disclosure_attestation_keys(
 id uuid primary key,secret bytea not null check(octet_length(secret)=32),
 created_at timestamptz not null default clock_timestamp() check(isfinite(created_at))
);
create table private.disclosure_authorizations(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id) on delete restrict,
 draw_id uuid not null,actor_id uuid not null references public.profiles(id) on delete restrict,
 origin_session_id uuid not null,verified_session_id uuid,
 purpose text not null default 'admin_assignment_disclosure' check(purpose='admin_assignment_disclosure'),
 state text not null default 'pending' check(state in('pending','armed','authorized','consumed','cancelled')),
 email_fingerprint text not null check(email_fingerprint ~ '^[0-9a-f]{64}$'),
 previous_otp_fingerprint text not null check(previous_otp_fingerprint ~ '^[0-9a-f]{64}$'),
 otp_fingerprint text check(otp_fingerprint ~ '^[0-9a-f]{64}$'),provider_sent_at timestamptz,
 created_at timestamptz not null default clock_timestamp() check(isfinite(created_at)),
 challenge_expires_at timestamptz not null check(isfinite(challenge_expires_at)),
 verified_at timestamptz,authorization_expires_at timestamptz,consumed_at timestamptz,
 foreign key(event_id,draw_id) references private.draw_runs(event_id,id) on delete restrict,
 check(challenge_expires_at>created_at and challenge_expires_at<=created_at+interval '600 seconds'),
 check(state not in('armed','authorized','consumed') or (otp_fingerprint is not null and provider_sent_at is not null)),
 check(state not in('authorized','consumed') or (verified_session_id is not null and verified_at is not null and authorization_expires_at>verified_at and authorization_expires_at<=verified_at+interval '5 minutes')),
 check(state<>'consumed' or consumed_at is not null)
);
create index disclosure_actor_time_idx on private.disclosure_authorizations(actor_id,created_at desc);
create index disclosure_draw_idx on private.disclosure_authorizations(event_id,draw_id);
create table private.assignment_disclosure_audit(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id) on delete restrict,
 draw_id uuid not null,draw_version integer not null check(draw_version>0),actor_id uuid not null references public.profiles(id) on delete restrict,
 authorization_id uuid not null unique references private.disclosure_authorizations(id) on delete restrict,
 action text not null default 'admin_assignment_disclosure' check(action='admin_assignment_disclosure'),
 occurred_at timestamptz not null default clock_timestamp() check(isfinite(occurred_at)),
 successful boolean not null default true check(successful),
 foreign key(event_id,draw_id) references private.draw_runs(event_id,id) on delete restrict
);
create index disclosure_audit_event_idx on private.assignment_disclosure_audit(event_id,draw_id);
alter table private.disclosure_attestation_keys owner to postgres;
alter table private.disclosure_authorizations owner to postgres;
alter table private.assignment_disclosure_audit owner to postgres;
alter table private.disclosure_attestation_keys enable row level security;
alter table private.disclosure_authorizations enable row level security;
alter table private.assignment_disclosure_audit enable row level security;
revoke all on private.disclosure_attestation_keys,private.disclosure_authorizations,private.assignment_disclosure_audit from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;

create function private.protect_disclosure_audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if private.assignment_maintenance() then if tg_op='DELETE' then return old;end if;return new;end if;
 raise exception using errcode='23514',message='Disclosure audit is append-only';
end $$;
create trigger disclosure_audit_append_only before update or delete on private.assignment_disclosure_audit for each row execute function private.protect_disclosure_audit();

create function private.draw_session_live(actor uuid,session uuid) returns boolean language sql volatile set search_path='' as $$
 select exists(select 1 from auth.sessions s where s.id=session and s.user_id=actor and (s.not_after is null or s.not_after>clock_timestamp()))
$$;
-- No untrusted destination, member selector or draw selector enters this helper.
-- Reject unrelated callers before locks. Provider/Auth -> sessions -> profiles
-- -> event -> challenge is the shared order; eligibility is checked after waits.
create function private.disclosure_event(target uuid,origin_session uuid default null) returns public.events
language plpgsql volatile set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid();session uuid:=(auth.jwt()->>'session_id')::uuid;e public.events;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or not private.draw_identity_eligible(actor) then raise exception using errcode='42501',message='Active organiser required';end if;
 if not exists(select 1 from public.events where id=target and organiser_id=actor) then raise exception using errcode='P0002',message='Disclosure unavailable';end if;
 perform 1 from auth.users where id=actor for share;
 perform 1 from auth.sessions where user_id=actor and id in(session,origin_session) order by id for share;
 perform 1 from public.profiles where id=actor for share;
 select * into e from public.events where id=target and organiser_id=actor for share;
 if not found then raise exception using errcode='P0002',message='Disclosure unavailable';end if;
 if not private.draw_identity_eligible(actor) or not private.draw_session_live(actor,session)
  or (origin_session is not null and not private.draw_session_live(actor,origin_session)) then raise exception using errcode='42501',message='Current identity and session required';end if;
 if e.status<>'draw_completed' or e.archived_at is not null or e.identity_revealed_at is not null or not exists(select 1 from private.draw_runs d where d.event_id=e.id and d.id=e.active_draw_id and d.status='active') then raise exception using errcode='P2001',message='Disclosure unavailable';end if;
 return e;
end $$;

create function public.request_assignment_disclosure(p_event_id uuid,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare actor uuid:=auth.uid();e public.events;u auth.users;c private.disclosure_authorizations;measured timestamptz;
begin
 if actor is null or auth.role() is distinct from 'authenticated' or p_confirmed is distinct from true then raise exception using errcode='42501',message='Deliberate organiser confirmation required';end if;
 if not exists(select 1 from public.events where id=p_event_id and organiser_id=actor) then raise exception using errcode='P0002',message='Disclosure unavailable';end if;
 -- Serializes an actor's challenge quota across different owned events.
 select * into u from auth.users where id=actor for update;
 e:=private.disclosure_event(p_event_id);measured:=clock_timestamp();
 if exists(select 1 from private.disclosure_authorizations where actor_id=actor and created_at>measured-interval '60 seconds')
  or (select count(*) from private.disclosure_authorizations where actor_id=actor and created_at>measured-interval '10 minutes')>=6 then raise exception using errcode='P5401',message='Wait before requesting another code';end if;
 update private.disclosure_authorizations set state='cancelled' where actor_id=actor and state in('pending','armed','authorized');
 insert into private.disclosure_authorizations(event_id,draw_id,actor_id,origin_session_id,email_fingerprint,previous_otp_fingerprint,created_at,challenge_expires_at)
 values(e.id,e.active_draw_id,actor,(auth.jwt()->>'session_id')::uuid,encode(extensions.digest(lower(u.email),'sha256'),'hex'),
  encode(extensions.digest(regexp_replace(coalesce(u.recovery_token,''),'^pkce_',''),'sha256'),'hex'),measured,measured+interval '600 seconds') returning * into c;
 return jsonb_build_object('challenge_id',c.id,'challenge_expires_at',c.challenge_expires_at);
end $$;

-- Authenticate exact internal UTF8 bytes, never accepting a generic operation.
create function private.disclosure_attestation(payload text,key_id uuid,mac text) returns jsonb
language plpgsql volatile set search_path='' as $$
declare key bytea;expected bytea;given bytea;difference integer:=0;body jsonb;
begin
 if payload is null or octet_length(payload)>2048 or mac is null or mac !~ '^[0-9a-f]{64}$' then raise exception using errcode='42501',message='Disclosure authority unavailable';end if;
 select secret into key from private.disclosure_attestation_keys where id=key_id for share;
 if not found then raise exception using errcode='42501',message='Disclosure authority unavailable';end if;
 expected:=extensions.hmac(convert_to(E'anygift.assignment.disclosure.v1\n'||payload,'UTF8'),key,'sha256');given:=decode(mac,'hex');
 for i in 0..31 loop difference:=difference | (get_byte(expected,i)#get_byte(given,i));end loop;
 if difference<>0 then raise exception using errcode='42501',message='Disclosure authority unavailable';end if;
 body:=payload::jsonb;
 if jsonb_typeof(body)<>'object' or jsonb_typeof(body->'expires') is distinct from 'number' or (body->>'expires')::numeric<>trunc((body->>'expires')::numeric)
  or (body->>'expires')::numeric<extract(epoch from clock_timestamp()) or (body->>'expires')::numeric>extract(epoch from clock_timestamp())+120 then raise exception using errcode='42501',message='Disclosure authority expired';end if;
 return body;
end $$;

create function public.arm_assignment_disclosure(p_payload text,p_key_id uuid,p_mac text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare b jsonb;e public.events;c private.disclosure_authorizations;u auth.users;fingerprint text;
begin
 b:=private.disclosure_attestation(p_payload,p_key_id,p_mac);
 if b->>'purpose' is distinct from 'arm_disclosure' or b->>'actor' is distinct from auth.uid()::text
  or (select count(*) from jsonb_object_keys(b))<>5 then raise exception using errcode='42501',message='Disclosure authority unavailable';end if;
 e:=private.disclosure_event((b->>'event')::uuid);
 select * into c from private.disclosure_authorizations where id=(b->>'challenge')::uuid and event_id=e.id and actor_id=auth.uid() for update;
 if not found or c.origin_session_id is distinct from (auth.jwt()->>'session_id')::uuid or c.draw_id<>e.active_draw_id or c.state<>'pending' or c.challenge_expires_at<=clock_timestamp()
  or (b->>'expires')::numeric<extract(epoch from clock_timestamp()) then raise exception using errcode='P5402',message='Request a fresh disclosure code';end if;
 select * into u from auth.users where id=auth.uid();
 fingerprint:=encode(extensions.digest(regexp_replace(coalesce(u.recovery_token,''),'^pkce_',''),'sha256'),'hex');
 if regexp_replace(coalesce(u.recovery_token,''),'^pkce_','') !~ '^[0-9a-f]{56}$' or u.recovery_sent_at is null or u.recovery_sent_at<c.created_at
  or fingerprint=c.previous_otp_fingerprint or encode(extensions.digest(lower(u.email),'sha256'),'hex')<>c.email_fingerprint then raise exception using errcode='P5402',message='A newly issued verification code is required';end if;
 update private.disclosure_authorizations set state='armed',otp_fingerprint=fingerprint,provider_sent_at=u.recovery_sent_at where id=c.id;
 return jsonb_build_object('challenge_id',c.id,'challenge_expires_at',c.challenge_expires_at);
end $$;

create function public.assignment_disclosure_challenge(p_event_id uuid,p_challenge_id uuid) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare e public.events;c private.disclosure_authorizations;
begin
 e:=private.disclosure_event(p_event_id);
 select * into c from private.disclosure_authorizations where id=p_challenge_id and event_id=e.id and actor_id=auth.uid();
 if not found or c.origin_session_id is distinct from (auth.jwt()->>'session_id')::uuid or c.draw_id<>e.active_draw_id or c.state<>'armed' or c.challenge_expires_at<=clock_timestamp() then raise exception using errcode='P5402',message='Request a fresh disclosure code';end if;
 return jsonb_build_object('challenge_id',c.id,'challenge_expires_at',c.challenge_expires_at);
end $$;

create function public.authorize_assignment_disclosure(p_payload text,p_key_id uuid,p_mac text) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare b jsonb;e public.events;c private.disclosure_authorizations;measured timestamptz;session uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 b:=private.disclosure_attestation(p_payload,p_key_id,p_mac);
 if b->>'purpose' is distinct from 'verify_disclosure' or b->>'actor' is distinct from auth.uid()::text or b->>'session' is distinct from session::text
  or (select count(*) from jsonb_object_keys(b))<>7 then raise exception using errcode='42501',message='Disclosure authority unavailable';end if;
 select * into c from private.disclosure_authorizations where id=(b->>'challenge')::uuid and event_id=(b->>'event')::uuid and actor_id=auth.uid();
 if not found then raise exception using errcode='P5402',message='Request a fresh disclosure code';end if;
 e:=private.disclosure_event(c.event_id,c.origin_session_id);
 select * into c from private.disclosure_authorizations where id=c.id for update;
 measured:=clock_timestamp();
 if c.state<>'armed' or c.draw_id<>e.active_draw_id or c.challenge_expires_at<=measured or c.origin_session_id=session or b->>'otp_fingerprint' is distinct from c.otp_fingerprint
  or (b->>'expires')::numeric<extract(epoch from measured) or not exists(select 1 from auth.sessions s join auth.mfa_amr_claims amr on amr.session_id=s.id
   where s.id=session and s.user_id=auth.uid() and s.created_at>=c.provider_sent_at and amr.authentication_method='otp' and amr.created_at>=c.provider_sent_at)
  or not exists(select 1 from auth.users u where u.id=auth.uid() and encode(extensions.digest(lower(u.email),'sha256'),'hex')=c.email_fingerprint) then raise exception using errcode='P5402',message='Fresh verification for this operation required';end if;
 update private.disclosure_authorizations set state='authorized',verified_session_id=session,verified_at=measured,authorization_expires_at=least(measured+interval '5 minutes',challenge_expires_at) where id=c.id returning * into c;
 return jsonb_build_object('authorization_id',c.id,'expires_at',c.authorization_expires_at);
end $$;

-- Deliberate one-use disclosure. Audit failure rolls back consumption; a lost
-- successful response requires fresh verification, never mapping recovery.
create function public.disclose_event_assignments(p_event_id uuid,p_authorization_id uuid,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' set lock_timeout='3s' as $$
declare e public.events;c private.disclosure_authorizations;version integer;occurred timestamptz;rows jsonb;
begin
 if p_confirmed is distinct from true then raise exception using errcode='42501',message='Deliberate disclosure confirmation required';end if;
 select * into c from private.disclosure_authorizations where id=p_authorization_id and event_id=p_event_id and actor_id=auth.uid();
 if not found then raise exception using errcode='P5402',message='Fresh disclosure verification required';end if;
 e:=private.disclosure_event(p_event_id,c.origin_session_id);
 select * into c from private.disclosure_authorizations where id=c.id for update;
 occurred:=clock_timestamp();
 if c.state<>'authorized' or c.verified_session_id is distinct from (auth.jwt()->>'session_id')::uuid or c.draw_id<>e.active_draw_id
  or c.authorization_expires_at<=occurred or c.challenge_expires_at<=occurred then raise exception using errcode='P5402',message='Fresh disclosure verification required';end if;
 select version_number into version from private.draw_runs where id=e.active_draw_id and event_id=e.id and status='active';
 insert into private.assignment_disclosure_audit(event_id,draw_id,draw_version,actor_id,authorization_id,occurred_at) values(e.id,e.active_draw_id,version,auth.uid(),c.id,occurred);
 update private.disclosure_authorizations set state='consumed',consumed_at=occurred where id=c.id;
 select jsonb_agg(jsonb_build_object('row',q.row,'giver_display_name',q.giver_name,'recipient_display_name',q.recipient_name) order by q.row) into rows
  from(select row_number() over(order by a.giver_member_id) as row,g.display_name as giver_name,r.display_name as recipient_name
   from private.assignments a join public.event_members g on g.event_id=a.event_id and g.id=a.giver_member_id
    join public.event_members r on r.event_id=a.event_id and r.id=a.recipient_member_id where a.event_id=e.id and a.draw_id=e.active_draw_id) q;
 return jsonb_build_object('event_id',e.id,'draw_version',version,'disclosed_at',occurred,'assignments',rows);
end $$;

alter function private.protect_disclosure_audit() owner to postgres;
alter function private.draw_session_live(uuid,uuid) owner to postgres;
alter function private.disclosure_event(uuid,uuid) owner to postgres;
alter function private.disclosure_attestation(text,uuid,text) owner to postgres;
alter function public.request_assignment_disclosure(uuid,boolean) owner to postgres;
alter function public.arm_assignment_disclosure(text,uuid,text) owner to postgres;
alter function public.assignment_disclosure_challenge(uuid,uuid) owner to postgres;
alter function public.authorize_assignment_disclosure(text,uuid,text) owner to postgres;
alter function public.disclose_event_assignments(uuid,uuid,boolean) owner to postgres;
revoke all on function private.protect_disclosure_audit(),private.draw_session_live(uuid,uuid),private.disclosure_event(uuid,uuid),private.disclosure_attestation(text,uuid,text),
 public.request_assignment_disclosure(uuid,boolean),public.arm_assignment_disclosure(text,uuid,text),public.assignment_disclosure_challenge(uuid,uuid),
 public.authorize_assignment_disclosure(text,uuid,text),public.disclose_event_assignments(uuid,uuid,boolean) from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;
grant execute on function public.request_assignment_disclosure(uuid,boolean),public.arm_assignment_disclosure(text,uuid,text),public.assignment_disclosure_challenge(uuid,uuid),
 public.authorize_assignment_disclosure(text,uuid,text),public.disclose_event_assignments(uuid,uuid,boolean) to authenticated;
