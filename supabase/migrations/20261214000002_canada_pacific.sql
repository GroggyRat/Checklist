-- D06: the business moved to Canada (Vancouver, BC).
-- 1. "Today" is now the date in America/Vancouver (Pacific time, DST-aware).
-- 2. Cleaner phones are Canadian E.164 (+1 + 10 digits). Old Fiji numbers already stored
--    stay valid so existing rows can still be edited or deactivated; the app no longer accepts new ones.

create or replace function public.app_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Vancouver')::date;
$$;

grant execute on function public.app_today() to authenticated, service_role;
revoke execute on function public.app_today() from anon, public;

-- Policies and functions created earlier call fiji_today(); keep it as a thin alias so they all
-- move to Vancouver time at once. New code should call app_today().
create or replace function public.fiji_today()
returns date
language sql
stable
set search_path = ''
as $$
  select public.app_today();
$$;

comment on function public.fiji_today() is 'Deprecated alias for app_today() (America/Vancouver). Name kept for existing policies.';

-- Same rules as before; only the zone and the lock message change.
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
  if v_sub.work_date <> public.app_today() then
    raise exception 'This checklist is locked (the day it was for is over)' using errcode = '42501';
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

alter table public.profiles drop constraint profiles_phone_e164;
alter table public.profiles add constraint profiles_phone_e164 check (
  phone is null
  or phone ~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$'
  or phone ~ '^\+679[0-9]{7}$'  -- legacy Fiji numbers from before the move
);
