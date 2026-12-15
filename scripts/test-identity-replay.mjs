import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const database = `anygift_identity_replay_${randomUUID().replaceAll("-", "")}`;
if (!/^anygift_identity_replay_[a-f0-9]{32}$/.test(database)) throw new Error("Unsafe disposable database name.");
const container = "supabase_db_anygift";

function docker(args, input) {
  const result = spawnSync("docker", args, { input, encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error(`Disposable identity replay failed (${result.error?.code ?? result.status}). ${result.stderr?.trim() || "Docker command failed."}`);
  }
  return result.stdout;
}
function sql(target, source) {
  return docker(["exec", "-i", container, "psql", "-U", "postgres", "-d", target, "-X", "-v", "ON_ERROR_STOP=1"], source);
}

let created = false;
try {
  // Copy managed Auth schema definitions only, never user data or credentials.
  // Remove just this task's trigger so the disposable DB starts pre-migration.
  let authSchema = docker(["exec", container, "pg_dump", "-U", "postgres", "-d", "postgres", "--schema-only", "--schema=auth", "--no-owner", "--no-privileges"]);
  const trigger = /^CREATE TRIGGER anygift_initialize_auth_identity .*;\r?\n/gm;
  if ((authSchema.match(trigger) ?? []).length !== 1) throw new Error("Expected exactly one AnyGift trigger in the Auth schema dump.");
  authSchema = authSchema.replace(trigger, "");
  // These triggers are owned by the later application migration, not Auth's
  // base schema. Recreate them only after their private function exists.
  const disclosureTriggers=/^CREATE TRIGGER disclosure_(?:auth|session)_revocation .*;\r?\n/gm;
  if((authSchema.match(disclosureTriggers)??[]).length!==2)throw new Error("Expected the two application disclosure revocation triggers");
  authSchema=authSchema.replace(disclosureTriggers,"");
  sql("postgres", `create database "${database}" template template0;`);
  created = true;
  sql(database, "create schema extensions; create extension pgcrypto with schema extensions; create extension \"uuid-ossp\" with schema extensions;\n" + authSchema);
  const directory=new URL("../supabase/migrations/",import.meta.url);
  const migrationFiles=readdirSync(directory).filter(file=>file.endsWith(".sql")).sort();
  if(!migrationFiles.length||migrationFiles.some(file=>!/^\d{14}_[a-z0-9_]+\.sql$/.test(file)))throw new Error("Invalid migration inventory.");
  const versions=new Set(migrationFiles.map(file=>file.slice(0,14)));
  if(versions.size!==migrationFiles.length)throw new Error("Duplicate migration timestamp.");
  const applied=docker(["exec",container,"psql","-U","postgres","-d","postgres","-X","-At","-c","select version from supabase_migrations.schema_migrations order by version;"]).trim().split(/\r?\n/).filter(Boolean);
  if(applied.some(version=>!versions.has(version)))throw new Error("An installed migration has no corresponding source file.");
  const migration=migrationFiles.map(file=>readFileSync(new URL(file,directory),"utf8")).join("\n");
  sql(database, "begin;\n" + migration + "\ncommit;");
  sql(database, `
    insert into auth.users (id, raw_user_meta_data)
      values ('33333333-3333-4333-8333-000000000001', '{"account_status":"suspended","role":"admin"}');
    do $$ begin
      if to_regprocedure('public.my_event_conversations(uuid,uuid,text,text)') is null
        or to_regprocedure('public.send_my_event_message(uuid,text,uuid,text,text,uuid,text)') is null
        or to_regprocedure('public.send_conversation_message(uuid,uuid,text,text,uuid,text)') is null
        or to_regprocedure('public.conversation_messages(uuid,uuid,text,text,text,text,integer)') is null
        or to_regprocedure('public.acknowledge_conversation_read(uuid,uuid,text,text,text)') is null
        or to_regprocedure('public.report_conversation_message(uuid,uuid,text,text,text,text)') is null
        or (select count(*) from pg_class where oid in('private.conversations'::regclass,'private.messages'::regclass,
          'private.conversation_reads'::regclass,'private.abuse_reports'::regclass) and relrowsecurity)<>4
        or has_table_privilege('authenticated','private.messages','SELECT')
        or has_function_privilege('service_role','public.conversation_messages(uuid,uuid,text,text,text,text,integer)','EXECUTE') then
        raise exception 'Replayed private messaging architecture missing or unsafe';
      end if;
      if to_regprocedure('public.commit_initial_draw(text,uuid,text)') is null or to_regprocedure('public.reveal_my_assignment(uuid,uuid,text,text)') is null
        or to_regprocedure('public.my_assignment_availability(uuid,uuid,text,boolean)') is null or to_regprocedure('public.initial_draw_receipt(uuid)') is null
        or (select count(*) from pg_class where oid in('private.draw_requests'::regclass,'private.draw_attestation_keys'::regclass) and relrowsecurity)<>2
        or exists(select 1 from private.draw_attestation_keys) or has_table_privilege('service_role','private.draw_requests','SELECT') then
        raise exception 'Replayed protected operational draw architecture missing or unsafe';
      end if;
      if not exists (select 1 from public.profiles where id='33333333-3333-4333-8333-000000000001'
        and full_name is null and account_status='active' and theme_preference='system') then
        raise exception 'Replayed profile initialisation failed';
      end if;
      if not exists (select 1 from public.contact_preferences where user_id='33333333-3333-4333-8333-000000000001'
        and preferred_channel='in_app' and email_verified_at is null and email_consent_at is null) then
        raise exception 'Replayed contact initialisation failed';
      end if;
      if to_regprocedure('public.event_matching_configuration(uuid,uuid)') is null or to_regprocedure('public.change_matching_exclusions(uuid,integer,uuid,uuid,boolean,text)') is null or not (select relrowsecurity from pg_class where oid='private.matching_exclusions'::regclass) then
        raise exception 'Replayed matching architecture missing';
      end if;
      if to_regprocedure('public.event_draw_readiness(uuid)') is null or
        (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname in ('draw_runs','draw_members','assignments') and c.relrowsecurity)<>3 then
        raise exception 'Replayed readiness/assignment architecture missing';
      end if;
      if not (select bool_and(relrowsecurity) from pg_class
        where oid in ('public.profiles'::regclass,'public.contact_preferences'::regclass)) then
        raise exception 'Replayed RLS missing';
      end if;
      if has_table_privilege('authenticated','public.profiles','UPDATE')
        or has_column_privilege('authenticated','public.profiles','account_status','UPDATE') then
        raise exception 'Replayed grants are too broad';
      end if;
    end $$;
  `);
  // Exercise actual creation/ACL/invariants after all ordered migrations. An
  // unrelated column exists ONLY inside this disposable verification DB.
  sql(database, `
    begin;
    set local role authenticated;
    select set_config('request.jwt.claims','{"sub":"33333333-3333-4333-8333-000000000001","role":"authenticated"}',true);
    select * from public.create_draft_event('33333333-3333-4333-8333-000000000002','{}');
    reset role;
    set constraints all immediate;
    alter table public.events add column replay_only_unrelated text;
    set local role authenticated;
    select * from public.create_draft_event('33333333-3333-4333-8333-000000000002','{"organiser_participates":false}');
    reset role;
    do $$ begin
      if (select count(*) from public.events)<>1 or (select count(*) from public.event_members)<>1 then
        raise exception 'Replayed event creation/retry failed';
      end if;
      if not (select bool_and(relrowsecurity) from pg_class where oid in ('public.events'::regclass,'public.event_members'::regclass))
        or has_table_privilege('authenticated','public.events','UPDATE')
        or has_column_privilege('authenticated','public.events','creation_key','SELECT')
        or has_column_privilege('authenticated','public.event_members','removal_reason','SELECT')
        or has_table_privilege('service_role','public.events','DELETE') then
        raise exception 'Replayed event access boundary failed';
      end if;
      begin
        delete from auth.users where id='33333333-3333-4333-8333-000000000001';
        raise exception 'Shared event retention missing';
      exception when foreign_key_violation then null;
      end;
    end $$;
    set constraints all immediate;
    rollback;
  `);
  console.log(`Disposable migration replay: ${migrationFiles.length} migrations passed against a fresh database with copied Auth schema definitions; ${applied.length} installed migrations verified against discovered sources; no source data reset.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Disposable replay failed.");
  process.exitCode = 1;
} finally {
  if (created) {
    sql("postgres", `drop database "${database}";`);
    console.log("Disposable replay database removed; the primary local database was preserved.");
  }
}
