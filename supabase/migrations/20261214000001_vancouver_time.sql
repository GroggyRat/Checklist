-- Hallmark EOD — switch the app's day from Fiji time to Vancouver time (Kartik, 2026-12-14).
-- Hallmark runs in Vancouver. "Today" (which day a checklist belongs to, and when an
-- unfinished draft locks) now follows America/Vancouver, (B.C. has been on UTC-7 year-round since March 2026).
-- The function keeps its old name so every RLS policy that calls it picks this up as is.

create or replace function public.fiji_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Vancouver')::date;
$$;

comment on function public.fiji_today() is 'Today''s date in Vancouver (America/Vancouver). Name kept from the Fiji build.';

-- Same as 20261203000003, with the lock message updated.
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
    raise exception 'This checklist is locked (after midnight Vancouver time)' using errcode = '42501';
  end if;
  if not public.is_assigned(v_sub.site_id) then
    raise exception 'You are not assigned to this site' using errcode = '42501';
  end if;
  if v_sub.status <> 'draft' then
    raise exception 'This checklist has already been submitted' using errcode = 'P0001';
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

revoke execute on function public.submit_submission(uuid) from public, anon;
grant execute on function public.submit_submission(uuid) to authenticated, service_role;
