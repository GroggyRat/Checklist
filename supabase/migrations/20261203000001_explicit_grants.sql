-- KaiTech EOD — explicit API-role grants.
--
-- Newer hosted Supabase projects no longer grant table/function privileges to the
-- API roles by default (the local Docker image still does). Grant exactly what the
-- app needs; RLS (migration 02) still decides which rows each role can touch.

-- anon: nothing, ever.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;

-- service_role (server-only key; bypasses RLS): full table access.
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- authenticated (cleaners and admins; RLS restricts rows):
-- admin-managed tables
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.sites to authenticated;
grant select, insert, update, delete on public.site_assignments to authenticated;
grant select, insert, update, delete on public.checklist_items to authenticated;

-- submissions: read via RLS; writes only through the workflow functions, except
-- the two editable columns (same as migration 02).
grant select on public.submissions to authenticated;
grant select on public.submission_items to authenticated;
revoke insert, update, delete on public.submissions from authenticated;
revoke insert, update, delete on public.submission_items from authenticated;
grant update (general_notes) on public.submissions to authenticated;
grant update (done, note) on public.submission_items to authenticated;

-- login_attempts: service role only.
revoke all on public.login_attempts from authenticated;

-- Helper functions called from RLS policies run as the caller, so the caller needs EXECUTE.
grant execute on function public.fiji_today() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_active_cleaner() to authenticated;
grant execute on function public.is_assigned(uuid) to authenticated;
grant execute on function public.can_upload_signature(text) to authenticated;
grant execute on function public.start_submission(uuid) to authenticated;
grant execute on function public.submit_submission(uuid) to authenticated;
grant execute on function public.reopen_submission(uuid) to authenticated;
