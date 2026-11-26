-- Physical Training: private shared workspace foundation, 2026-11-26.
-- This migration creates no athlete data and exposes only a service-only status RPC.
begin;

create schema if not exists training;
revoke all on schema training from public, anon, authenticated;
alter default privileges in schema training revoke all on tables from public, anon, authenticated;
alter default privileges in schema training revoke all on sequences from public, anon, authenticated;
alter default privileges in schema training revoke execute on functions from public, anon, authenticated;

create table training.schema_versions (
  version integer primary key,
  description text not null,
  applied_at timestamptz not null default now()
);

create table training.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  generation bigint not null default 0 check (generation >= 0),
  created_at timestamptz not null default now()
);

create table training.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references training.workspaces(id),
  email text not null check (email = lower(email) and email like '%@%'),
  role text not null check (role in ('owner', 'editor')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (workspace_id, email),
  unique (workspace_id, id)
);

create table training.workspace_settings (
  workspace_id uuid primary key references training.workspaces(id),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  foreign key (workspace_id, updated_by) references training.workspace_members(workspace_id, id)
);

create table training.athletes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references training.workspaces(id),
  source_id text,
  name text not null check (length(name) between 1 and 200),
  profile jsonb not null default '{}' check (jsonb_typeof(profile) = 'object'),
  progression jsonb not null default '{}' check (jsonb_typeof(progression) = 'object'),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  deleted_at timestamptz,
  unique (workspace_id, id),
  unique (workspace_id, source_id),
  foreign key (workspace_id, updated_by) references training.workspace_members(workspace_id, id)
);

create table training.plans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references training.workspaces(id),
  athlete_id uuid not null,
  source_id text,
  name text not null check (length(name) between 1 and 200),
  engine_version text not null,
  generation_config jsonb not null check (jsonb_typeof(generation_config) = 'object'),
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object'),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  deleted_at timestamptz,
  unique (workspace_id, id),
  unique (workspace_id, source_id),
  foreign key (workspace_id, athlete_id) references training.athletes(workspace_id, id),
  foreign key (workspace_id, updated_by) references training.workspace_members(workspace_id, id)
);

create table training.plan_branches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  plan_id uuid not null,
  name text not null check (length(name) between 1 and 160),
  kind text not null check (kind in ('main', 'draft')),
  status text not null default 'active' check (status in ('active', 'merged', 'archived')),
  base_commit_id uuid,
  head_commit_id uuid,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (workspace_id, plan_id, id),
  foreign key (workspace_id, plan_id) references training.plans(workspace_id, id),
  foreign key (workspace_id, updated_by) references training.workspace_members(workspace_id, id)
);
create unique index plan_one_active_main on training.plan_branches(workspace_id, plan_id)
  where kind = 'main' and status = 'active';

create table training.plan_commits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  plan_id uuid not null,
  branch_id uuid not null,
  parent_id uuid,
  merge_parent_id uuid,
  message text not null check (length(message) between 1 and 1000),
  author_id uuid not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, plan_id, id),
  foreign key (workspace_id, plan_id, branch_id) references training.plan_branches(workspace_id, plan_id, id),
  foreign key (workspace_id, plan_id, parent_id) references training.plan_commits(workspace_id, plan_id, id),
  foreign key (workspace_id, plan_id, merge_parent_id) references training.plan_commits(workspace_id, plan_id, id),
  foreign key (workspace_id, author_id) references training.workspace_members(workspace_id, id),
  check (parent_id is distinct from id and merge_parent_id is distinct from id),
  check (merge_parent_id is null or (parent_id is not null and merge_parent_id <> parent_id))
);
alter table training.plan_branches add constraint branch_base_commit_fk
  foreign key (workspace_id, plan_id, base_commit_id) references training.plan_commits(workspace_id, plan_id, id);
alter table training.plan_branches add constraint branch_head_commit_fk
  foreign key (workspace_id, plan_id, head_commit_id) references training.plan_commits(workspace_id, plan_id, id);

create table training.plan_days (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  plan_id uuid not null,
  branch_id uuid not null,
  logical_id uuid not null,
  date date not null,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  deleted_at timestamptz,
  unique (workspace_id, plan_id, branch_id, id),
  unique (workspace_id, plan_id, branch_id, logical_id),
  foreign key (workspace_id, plan_id, branch_id) references training.plan_branches(workspace_id, plan_id, id),
  foreign key (workspace_id, updated_by) references training.workspace_members(workspace_id, id)
);

create table training.plan_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  plan_id uuid not null,
  branch_id uuid not null,
  day_id uuid not null,
  logical_id uuid not null,
  sort_order integer not null check (sort_order >= 0),
  exercise_id text,
  prescription jsonb not null check (jsonb_typeof(prescription) = 'object'),
  status text not null default 'planned' check (status in ('planned', 'locked')),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  deleted_at timestamptz,
  unique (workspace_id, plan_id, branch_id, id),
  unique (workspace_id, plan_id, branch_id, logical_id),
  foreign key (workspace_id, plan_id, branch_id, day_id) references training.plan_days(workspace_id, plan_id, branch_id, id),
  foreign key (workspace_id, updated_by) references training.workspace_members(workspace_id, id)
);

create table training.plan_commit_changes (
  workspace_id uuid not null,
  plan_id uuid not null,
  commit_id uuid not null,
  ordinal integer not null check (ordinal >= 0),
  entity_type text not null check (entity_type in ('plan', 'day', 'item')),
  logical_id uuid not null,
  change jsonb not null check (jsonb_typeof(change) = 'object'),
  primary key (workspace_id, commit_id, ordinal),
  foreign key (workspace_id, plan_id, commit_id) references training.plan_commits(workspace_id, plan_id, id)
);

create table training.training_sessions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  athlete_id uuid not null,
  plan_id uuid,
  plan_commit_id uuid,
  performed_on date not null,
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object'),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  deleted_at timestamptz,
  unique (workspace_id, id),
  foreign key (workspace_id, athlete_id) references training.athletes(workspace_id, id),
  foreign key (workspace_id, plan_id, plan_commit_id) references training.plan_commits(workspace_id, plan_id, id),
  foreign key (workspace_id, updated_by) references training.workspace_members(workspace_id, id),
  check ((plan_id is null) = (plan_commit_id is null))
);

create table training.training_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  session_id uuid not null,
  source_id text,
  logical_item_id uuid,
  exercise_id text not null,
  prescribed jsonb not null check (jsonb_typeof(prescribed) = 'object'),
  actual jsonb not null check (jsonb_typeof(actual) = 'object'),
  pain boolean not null default false,
  supersedes_id uuid,
  author_id uuid not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, source_id),
  foreign key (workspace_id, session_id) references training.training_sessions(workspace_id, id),
  foreign key (workspace_id, supersedes_id) references training.training_entries(workspace_id, id),
  foreign key (workspace_id, author_id) references training.workspace_members(workspace_id, id),
  check (supersedes_id is distinct from id)
);

create table training.audit_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references training.workspaces(id),
  actor_id uuid not null,
  request_id uuid not null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  detail jsonb not null default '{}' check (jsonb_typeof(detail) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, actor_id) references training.workspace_members(workspace_id, id)
);

create table training.sync_changes (
  workspace_id uuid not null references training.workspaces(id),
  generation bigint not null check (generation > 0),
  ordinal integer not null check (ordinal >= 0),
  entity_type text not null,
  entity_id uuid not null,
  entity_version bigint not null check (entity_version > 0),
  operation text not null check (operation in ('upsert', 'delete')),
  data jsonb,
  created_at timestamptz not null default now(),
  primary key (workspace_id, generation, ordinal)
);

create table training.mutation_receipts (
  workspace_id uuid not null references training.workspaces(id),
  request_id uuid not null,
  actor_id uuid not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, request_id),
  foreign key (workspace_id, actor_id) references training.workspace_members(workspace_id, id)
);

create table training.import_batches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references training.workspaces(id),
  file_hash text not null check (file_hash ~ '^[0-9a-f]{64}$'),
  source_schema_version integer not null,
  actor_id uuid not null,
  summary jsonb not null check (jsonb_typeof(summary) = 'object'),
  imported_at timestamptz not null default now(),
  unique (workspace_id, file_hash),
  foreign key (workspace_id, actor_id) references training.workspace_members(workspace_id, id)
);

create index athletes_active on training.athletes(workspace_id, updated_at) where deleted_at is null;
create index plans_athlete on training.plans(workspace_id, athlete_id, updated_at) where deleted_at is null;
create index plan_days_by_date on training.plan_days(workspace_id, plan_id, branch_id, date) where deleted_at is null;
create index plan_items_by_day on training.plan_items(workspace_id, plan_id, branch_id, day_id, sort_order) where deleted_at is null;
create index sessions_athlete_date on training.training_sessions(workspace_id, athlete_id, performed_on desc);
create index entries_session on training.training_entries(workspace_id, session_id, created_at);
create index audit_workspace_time on training.audit_events(workspace_id, created_at desc);
create index changes_retention on training.sync_changes(created_at);

create function training.bump_version() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if new.id is distinct from old.id or new.workspace_id is distinct from old.workspace_id then
    raise exception 'record identity is immutable' using errcode = '23514';
  end if;
  new.version := old.version + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['athletes','plans','plan_branches','plan_days','plan_items','training_sessions'] loop
    execute format('create trigger bump_version before update on training.%I for each row execute function training.bump_version()', table_name);
  end loop;
  foreach table_name in array array['schema_versions','workspaces','workspace_members','workspace_settings','athletes','plans','plan_branches','plan_commits','plan_days','plan_items','plan_commit_changes','training_sessions','training_entries','audit_events','sync_changes','mutation_receipts','import_batches'] loop
    execute format('alter table training.%I enable row level security', table_name);
    execute format('revoke all on training.%I from public, anon, authenticated, service_role', table_name);
  end loop;
end;
$$;

create function training.reject_history_edit() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'history is append-only; create a revision instead' using errcode = '23514';
end;
$$;
create trigger immutable_training_entries before update or delete on training.training_entries
  for each row execute function training.reject_history_edit();
create trigger immutable_commits before update or delete on training.plan_commits
  for each row execute function training.reject_history_edit();
create trigger immutable_commit_changes before update or delete on training.plan_commit_changes
  for each row execute function training.reject_history_edit();
create trigger immutable_audit before update or delete on training.audit_events
  for each row execute function training.reject_history_edit();

insert into training.workspaces(id, name)
  values ('7b1e7100-0000-4000-8000-000000000001', '共享体能训练工作空间');
insert into training.workspace_members(workspace_id, email, role) values
  ('7b1e7100-0000-4000-8000-000000000001', 'y6756428@gmail.com', 'owner'),
  ('7b1e7100-0000-4000-8000-000000000001', 'rz3137007@gmail.com', 'editor');
insert into training.workspace_settings(workspace_id) values ('7b1e7100-0000-4000-8000-000000000001');
insert into training.schema_versions(version, description)
  values (1, 'Private shared workspace; maintainer owner and primary-use editor; service-only context RPC');

create function public.training_workspace_context(p_actor_email text) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, training as $$
declare member_record record;
begin
  select m.id, m.role, w.id as workspace_id, w.name, w.generation
    into member_record
    from training.workspace_members m join training.workspaces w on w.id = m.workspace_id
    where m.workspace_id = '7b1e7100-0000-4000-8000-000000000001'
      and m.email = lower(p_actor_email) and m.active;
  if not found then
    raise exception 'workspace access denied' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'schema_version', 1, 'workspace_id', member_record.workspace_id,
    'workspace_name', member_record.name, 'generation', member_record.generation,
    'member_id', member_record.id, 'role', member_record.role);
end;
$$;
revoke all on function public.training_workspace_context(text) from public, anon, authenticated;
grant execute on function public.training_workspace_context(text) to service_role;
revoke execute on all functions in schema training from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
