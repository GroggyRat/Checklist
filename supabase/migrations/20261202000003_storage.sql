-- KaiTech EOD — private signatures bucket (SPEC §6 rule 6, §10)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signatures', 'signatures', false, 1048576, array['image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- True when `object_name` is "{submission_id}/{n}.png" for the caller's own
-- draft submission for today (Fiji) at a site they are assigned to.
create or replace function public.can_upload_signature(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select object_name ~ '^[0-9a-f-]{36}/[0-9]+\.png$'
    and public.is_active_cleaner()
    and exists (
      select 1 from public.submissions s
      where s.id::text = split_part(object_name, '/', 1)
        and s.cleaner_id = auth.uid()
        and s.work_date = public.fiji_today()
        and s.status = 'draft'
        and public.is_assigned(s.site_id)
    );
$$;

revoke execute on function public.can_upload_signature(text) from public, anon;
grant execute on function public.can_upload_signature(text) to authenticated;

create policy signatures_cleaner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'signatures' and public.can_upload_signature(name));

-- Needed for upsert when a cleaner re-signs before the submit succeeds.
create policy signatures_cleaner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'signatures' and public.can_upload_signature(name))
  with check (bucket_id = 'signatures' and public.can_upload_signature(name));

-- Admins read all signatures (through short-lived signed URLs); cleaners their own.
create policy signatures_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'signatures'
    and (
      public.is_admin()
      or exists (
        select 1 from public.submissions s
        where s.id::text = split_part(name, '/', 1) and s.cleaner_id = auth.uid()
      )
    )
  );
