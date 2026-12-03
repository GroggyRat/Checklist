-- KaiTech EOD — remove default TRUNCATE/TRIGGER/REFERENCES from client roles.
-- TRUNCATE bypasses row level security; logged-in users must never hold it.

revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;
