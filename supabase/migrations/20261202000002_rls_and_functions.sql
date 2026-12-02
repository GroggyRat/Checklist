-- KaiTech EOD — row level security, privileges and submission workflow functions
-- (SPEC §6 rules 2, 3, 5–9 and §10)

-- ---------------------------------------------------------------------------
-- Privileges: anon gets nothing; cleaners may only touch a few columns.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;

-- login_attempts is service-role only.
revoke all on public.login_attempts from anon, authenticated;

-- Submissions are created and change status only through the functions below.
-- Directly, a cleaner may only edit their notes (and, on items, done/note).
revoke insert, update, delete on public.submissions from authenticated;
grant update (general_notes) on public.submissions to authenticated;

revoke insert, update, delete on public.submission_items from authenticated;
grant update (done, note) on public.submission_items to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.sites enable row level security;
alter table public.site_assignments enable row level security;
alter table public.checklist_items enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_items enable row level security;
alter table public.login_attempts enable row level security;
-- login_attempts: deliberately no policies.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy profiles_admin_insert on public.profiles
  for insert to authenticated
  with check ((select public.is_admin()));

create policy profiles_admin_update on public.profiles
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy profiles_admin_delete on public.profiles
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- sites
-- ---------------------------------------------------------------------------

create policy sites_select on public.sites
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_active_cleaner())
      and (
        public.is_assigned(id)
        or exists (
          select 1 from public.submissions s
          where s.site_id = sites.id and s.cleaner_id = (select auth.uid())
        )
      )
    )
  );

create policy sites_admin_insert on public.sites
  for insert to authenticated with check ((select public.is_admin()));
create policy sites_admin_update on public.sites
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy sites_admin_delete on public.sites
  for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- site_assignments
-- ---------------------------------------------------------------------------

create policy site_assignments_select on public.site_assignments
  for select to authenticated
  using (cleaner_id = (select auth.uid()) or (select public.is_admin()));

create policy site_assignments_admin_insert on public.site_assignments
  for insert to authenticated with check ((select public.is_admin()));
create policy site_assignments_admin_update on public.site_assignments
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy site_assignments_admin_delete on public.site_assignments
  for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- checklist_items
-- ---------------------------------------------------------------------------

create policy checklist_items_select on public.checklist_items
  for select to authenticated
  using (
    (select public.is_admin())
    or (active and (select public.is_active_cleaner()) and public.is_assigned(site_id))
  );

create policy checklist_items_admin_insert on public.checklist_items
  for insert to authenticated with check ((select public.is_admin()));
create policy checklist_items_admin_update on public.checklist_items
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy checklist_items_admin_delete on public.checklist_items
  for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- submissions
-- ---------------------------------------------------------------------------

create policy submissions_select on public.submissions
  for select to authenticated
  using (cleaner_id = (select auth.uid()) or (select public.is_admin()));

-- Cleaner may edit only their own draft for today (Fiji), at an assigned site.
-- After midnight Fiji time this policy no longer matches: the row is read-only.
create policy submissions_cleaner_update on public.submissions
  for update to authenticated
  using (
    cleaner_id = (select auth.uid())
    and (select public.is_active_cleaner())
    and work_date = (select public.fiji_today())
    and status = 'draft'
    and public.is_assigned(site_id)
  )
  with check (
    cleaner_id = (select auth.uid())
    and work_date = (select public.fiji_today())
    and status = 'draft'
    and public.is_assigned(site_id)
  );

-- ---------------------------------------------------------------------------
-- submission_items
-- ---------------------------------------------------------------------------

create policy submission_items_select on public.submission_items
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.submissions s
      where s.id = submission_items.submission_id and s.cleaner_id = (select auth.uid())
    )
  );

create policy submission_items_cleaner_update on public.submission_items
  for update to authenticated
  using (
    (select public.is_active_cleaner())
    and exists (
      select 1 from public.submissions s
      where s.id = submission_items.submission_id
        and s.cleaner_id = (select auth.uid())
        and s.work_date = (select public.fiji_today())
        and s.status = 'draft'
        and public.is_assigned(s.site_id)
    )
  )
  with check (
    exists (
      select 1 from public.submissions s
      where s.id = submission_items.submission_id
        and s.cleaner_id = (select auth.uid())
        and s.work_date = (select public.fiji_today())
        and s.status = 'draft'
    )
  );

-- ---------------------------------------------------------------------------
-- Workflow functions (security definer, each re-checks ownership/date/assignment)
-- ---------------------------------------------------------------------------

-- Rule 2: open today's checklist for a site, creating a draft with a snapshot of
-- the site's active items if none exists yet. Returns the submission id.
create or replace function public.start_submission(p_site_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := public.fiji_today();
  v_id uuid;
begin
  if v_uid is null or not public.is_active_cleaner() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if not public.is_assigned(p_site_id) then
    raise exception 'You are not assigned to this site' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sites where id = p_site_id and active) then
    raise exception 'This site is not active' using errcode = '42501';
  end if;

  insert into public.submissions (cleaner_id, site_id, work_date, status)
  values (v_uid, p_site_id, v_today, 'draft')
  on conflict (cleaner_id, site_id, work_date) do nothing
  returning id into v_id;

  if v_id is not null then
    insert into public.submission_items
      (submission_id, checklist_item_id, label_snapshot, description_snapshot, sort_order)
    select v_id, ci.id, ci.label, ci.description, ci.sort_order
    from public.checklist_items ci
    where ci.site_id = p_site_id and ci.active
    order by ci.sort_order;
  else
    select id into v_id from public.submissions
    where cleaner_id = v_uid and site_id = p_site_id and work_date = v_today;
  end if;

  return v_id;
end;
$$;

-- Rules 5–7: submit (or re-submit) today's draft. The signature PNG must already
-- be uploaded to signatures/{id}/{revision}.png. First submit is revision 0;
-- every re-submit bumps the revision and keeps first_submitted_at.
create or replace function public.submit_submission(p_submission_id uuid)
returns public.submissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.submissions;
  v_rev int;
  v_path text;
begin
  select * into v_sub from public.submissions where id = p_submission_id for update;

  if v_sub.id is null or v_sub.cleaner_id <> auth.uid() or not public.is_active_cleaner() then
    raise exception 'Submission not found' using errcode = '42501';
  end if;
  if v_sub.work_date <> public.fiji_today() then
    raise exception 'This checklist is locked (after midnight Fiji time)' using errcode = '42501';
  end if;
  if not public.is_assigned(v_sub.site_id) then
    raise exception 'You are not assigned to this site' using errcode = '42501';
  end if;
  if v_sub.status <> 'draft' then
    raise exception 'Already submitted. Tap Edit to make changes.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.submission_items i
    where i.submission_id = v_sub.id
      and not i.done
      and coalesce(btrim(i.note), '') = ''
  ) then
    raise exception 'Tick every item or add a note explaining why it was not done' using errcode = 'P0001';
  end if;

  v_rev := case when v_sub.first_submitted_at is null then v_sub.revision else v_sub.revision + 1 end;
  v_path := v_sub.id::text || '/' || v_rev::text || '.png';

  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'signatures' and o.name = v_path
  ) then
    raise exception 'Please sign before submitting' using errcode = 'P0001';
  end if;

  update public.submissions
  set status = 'submitted',
      revision = v_rev,
      signature_path = v_path,
      submitted_at = now(),
      first_submitted_at = coalesce(first_submitted_at, now())
  where id = v_sub.id
  returning * into v_sub;

  return v_sub;
end;
$$;

-- Rule 7: reopen a submitted EOD for editing, only while it is still today in Fiji.
create or replace function public.reopen_submission(p_submission_id uuid)
returns public.submissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.submissions;
begin
  select * into v_sub from public.submissions where id = p_submission_id for update;

  if v_sub.id is null or v_sub.cleaner_id <> auth.uid() or not public.is_active_cleaner() then
    raise exception 'Submission not found' using errcode = '42501';
  end if;
  if v_sub.work_date <> public.fiji_today() then
    raise exception 'This checklist is locked (after midnight Fiji time)' using errcode = '42501';
  end if;
  if not public.is_assigned(v_sub.site_id) then
    raise exception 'You are not assigned to this site' using errcode = '42501';
  end if;

  if v_sub.status = 'submitted' then
    update public.submissions set status = 'draft' where id = v_sub.id returning * into v_sub;
  end if;
  return v_sub;
end;
$$;

revoke execute on function public.start_submission(uuid) from public, anon;
revoke execute on function public.submit_submission(uuid) from public, anon;
revoke execute on function public.reopen_submission(uuid) from public, anon;
grant execute on function public.start_submission(uuid) to authenticated;
grant execute on function public.submit_submission(uuid) to authenticated;
grant execute on function public.reopen_submission(uuid) to authenticated;
