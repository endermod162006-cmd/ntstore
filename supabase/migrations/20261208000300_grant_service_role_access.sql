-- Ensure Supabase service_role (Edge Functions) has explicit access to all public objects
-- even when migrations are applied via the CLI login role.
begin;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

commit;
