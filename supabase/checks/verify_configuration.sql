-- Read-only configuration verification; contains no athlete data or credentials.
select version, description from training.schema_versions order by version;
select m.email, m.role, m.active, w.name as workspace
  from training.workspace_members m join training.workspaces w on w.id=m.workspace_id order by m.role desc;
select c.relname as table_name, c.relrowsecurity as rls_enabled
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='training' and c.relkind='r' order by c.relname;
select role_name,
  has_function_privilege(role_name, 'public.training_workspace_context(text)', 'execute') as can_execute_context,
  has_schema_privilege(role_name, 'training', 'usage') as can_access_private_schema
  from (values ('anon'), ('authenticated'), ('service_role')) roles(role_name);
select public.training_workspace_context('y6756428@gmail.com') as maintainer,
       public.training_workspace_context('rz3137007@gmail.com') as primary_user;
select count(*) as athlete_count from training.athletes;
