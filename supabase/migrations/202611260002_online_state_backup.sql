-- Initial online release: one shared document with compare-and-swap, no silent merge.
begin;
create table training.app_state (
 workspace_id uuid primary key references training.workspaces(id),
 revision bigint not null default 0,
 data jsonb,
 updated_at timestamptz not null default now(),
 updated_by uuid references training.workspace_members(id),
 check (data is null or (jsonb_typeof(data)='object' and jsonb_typeof(data->'students')='array' and jsonb_typeof(data->'plans')='array'))
);
insert into training.app_state(workspace_id) values ('7b1e7100-0000-4000-8000-000000000001');
create table training.backup_runs (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 success boolean not null,
 filename text,
 sha256 text,
 bytes bigint,
 error_code text
);
alter table training.app_state enable row level security;
alter table training.backup_runs enable row level security;
revoke all on training.app_state, training.backup_runs from public, anon, authenticated, service_role;

create function public.training_state_read(p_actor_email text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,training as $$
declare ctx jsonb; result jsonb;
begin
 ctx := public.training_workspace_context(p_actor_email);
 select jsonb_build_object('revision',revision,'state',data,'updated_at',updated_at) into result
 from training.app_state where workspace_id=(ctx->>'workspace_id')::uuid;
 return result;
end; $$;

create function public.training_state_write(p_actor_email text,p_expected_revision bigint,p_request_id uuid,p_state jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,training as $$
declare ctx jsonb; wid uuid; actor uuid; current_row record; receipt record; result jsonb; payload text;
begin
 ctx := public.training_workspace_context(p_actor_email);
 wid := (ctx->>'workspace_id')::uuid; actor := (ctx->>'member_id')::uuid;
 if p_request_id is null or p_expected_revision is null or p_expected_revision<0 or p_state is null
   or jsonb_typeof(p_state)<>'object' or jsonb_typeof(p_state->'students') is distinct from 'array'
   or jsonb_typeof(p_state->'plans') is distinct from 'array' or p_state->>'schemaVersion' is distinct from '3'
   or octet_length(p_state::text)>10000000 then
  raise exception 'invalid shared state' using errcode='22023';
 end if;
 payload := encode(sha256(convert_to(p_state::text || ':' || p_expected_revision::text,'UTF8')),'hex');
 select * into current_row from training.app_state where workspace_id=wid for update;
 select * into receipt from training.mutation_receipts where workspace_id=wid and request_id=p_request_id;
 if found then
  if receipt.actor_id<>actor or receipt.payload_hash<>payload then
   raise exception 'request id reused' using errcode='22023';
  end if;
  return receipt.result;
 end if;
 if current_row.revision<>p_expected_revision then
  return jsonb_build_object('conflict',true,'revision',current_row.revision);
 end if;
 update training.app_state set data=p_state,revision=revision+1,updated_at=now(),updated_by=actor where workspace_id=wid;
 update training.workspaces set generation=generation+1 where id=wid;
 result:=jsonb_build_object('revision',current_row.revision+1,'request_id',p_request_id);
 insert into training.mutation_receipts(workspace_id,request_id,actor_id,payload_hash,result) values(wid,p_request_id,actor,payload,result);
 insert into training.audit_events(workspace_id,actor_id,request_id,action,entity_type,detail)
 values(wid,actor,p_request_id,'save','app_state',jsonb_build_object('revision',current_row.revision+1));
 return result;
end; $$;

-- STABLE makes every table read use the same statement snapshot.
create function public.training_backup_export() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,training as $$
declare result jsonb:='{}'; tab text; rows jsonb;
begin
 for tab in select tablename from pg_tables where schemaname='training' order by tablename loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from training.%I t',tab) into rows;
  result := result || jsonb_build_object(tab,rows);
 end loop;
 return jsonb_build_object('format','physical-training-backup-v1','project_ref','crshquvrlhcmcewhguli','exported_at',now(),'schema_version',2,'tables',result);
end; $$;
create function public.training_backup_record(p_success boolean,p_filename text,p_sha256 text,p_bytes bigint,p_error_code text) returns void
language sql security definer set search_path=pg_catalog,training as $$
 insert into training.backup_runs(success,filename,sha256,bytes,error_code)
 values(p_success,p_filename,p_sha256,p_bytes,p_error_code);
$$;
create function public.training_backup_status(p_actor_email text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,training as $$
declare ctx jsonb; result jsonb;
begin
 ctx:=public.training_workspace_context(p_actor_email);
 if ctx->>'role'<>'owner' then raise exception 'owner required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from
 (select * from training.backup_runs order by created_at desc limit 10) t;
 return result;
end; $$;
revoke all on function public.training_state_read(text),public.training_state_write(text,bigint,uuid,jsonb),public.training_backup_export(),public.training_backup_record(boolean,text,text,bigint,text),public.training_backup_status(text) from public,anon,authenticated;
grant execute on function public.training_state_read(text),public.training_state_write(text,bigint,uuid,jsonb),public.training_backup_export(),public.training_backup_record(boolean,text,text,bigint,text),public.training_backup_status(text) to service_role;
insert into training.schema_versions(version,description) values(2,'Shared document CAS, idempotent writes and service-only consistent backups');
notify pgrst,'reload schema';
commit;
