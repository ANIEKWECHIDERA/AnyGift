-- Remove the redundant integer loop declaration reported by plpgsql_check.
-- Behaviour and permissions are unchanged; prior applied migration is preserved.
create or replace function private.validate_assignment_candidate(p_event_id uuid,p_members uuid[],p_edges jsonb) returns void
language plpgsql set search_path='' as $$
declare n integer; edge jsonb; giver uuid; recipient uuid; givers uuid[]:=array[]::uuid[]; recipients uuid[]:=array[]::uuid[];
begin
 n:=cardinality(p_members);
 if p_event_id is null or not exists(select 1 from public.events where id=p_event_id) or p_members is null
   or n not between 3 and 50 or array_ndims(p_members)<>1 or array_lower(p_members,1)<>1 or array_position(p_members,null) is not null
   or (select count(distinct x) from unnest(p_members) x)<>n
   or (select count(*) from public.event_members where event_id=p_event_id and id=any(p_members))<>n
   or jsonb_typeof(p_edges) is distinct from 'array' then
   raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
 if jsonb_array_length(p_edges)<>n then raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
 for edge in select value from jsonb_array_elements(p_edges) loop
  if jsonb_typeof(edge) is distinct from 'object' then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
  if (select count(*) from jsonb_object_keys(edge))<>2
    or not(edge ? 'giver_member_id' and edge ? 'recipient_member_id')
    or jsonb_typeof(edge->'giver_member_id') is distinct from 'string' or jsonb_typeof(edge->'recipient_member_id') is distinct from 'string'
    or (edge->>'giver_member_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or (edge->>'recipient_member_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
  giver:=(edge->>'giver_member_id')::uuid;recipient:=(edge->>'recipient_member_id')::uuid;
  if not(giver=any(p_members)) or not(recipient=any(p_members)) or giver=recipient
    or giver=any(givers) or recipient=any(recipients) then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
  givers:=array_append(givers,giver);recipients:=array_append(recipients,recipient);
 end loop;
 for i in 1..n loop
  if exists(select 1 from generate_subscripts(givers,1) j where givers[j]=recipients[i] and recipients[j]=givers[i]) then
    raise exception using errcode='23514',message='Assignment candidate is invalid',constraint='assignment_candidate_valid'; end if;
 end loop;
 -- Exact unique coverage plus n edges proves one giver and recipient per member.
 -- Matching exclusions and account eligibility are separate future commit checks.
end $$;

alter function private.validate_assignment_candidate(uuid,uuid[],jsonb) owner to postgres;
revoke all on function private.validate_assignment_candidate(uuid,uuid[],jsonb) from public,anon,authenticated,service_role,supabase_auth_admin,authenticator;
