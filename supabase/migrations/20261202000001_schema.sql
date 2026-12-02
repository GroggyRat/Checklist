-- KaiTech EOD — core schema (SPEC §5)

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- All "today" logic uses Fiji time, never the server clock's zone.
create or replace function public.fiji_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Pacific/Fiji')::date;
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'cleaner')),
  full_name text not null check (length(btrim(full_name)) > 0),
  phone text unique,
  email text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_e164 check (phone is null or phone ~ '^\+679[0-9]{7}$'),
  constraint profiles_cleaner_has_phone check (role <> 'cleaner' or phone is not null)
);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  address text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.site_assignments (
  cleaner_id uuid not null references public.profiles (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (cleaner_id, site_id)
);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  label text not null check (length(btrim(label)) > 0),
  description text,
  sort_order int not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  cleaner_id uuid not null references public.profiles (id),
  site_id uuid not null references public.sites (id),
  work_date date not null,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  general_notes text,
  signature_path text,
  first_submitted_at timestamptz,
  submitted_at timestamptz,
  revision int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint submissions_one_per_day unique (cleaner_id, site_id, work_date)
);

create table public.submission_items (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  checklist_item_id uuid references public.checklist_items (id) on delete set null,
  label_snapshot text not null,
  description_snapshot text,
  sort_order int,
  done boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.login_attempts (
  phone text primary key,
  failed_count int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index site_assignments_site_id_idx on public.site_assignments (site_id);
create index checklist_items_site_id_idx on public.checklist_items (site_id, sort_order);
create index submissions_work_date_idx on public.submissions (work_date);
create index submissions_site_work_date_idx on public.submissions (site_id, work_date);
create index submissions_cleaner_id_idx on public.submissions (cleaner_id);
create index submission_items_submission_id_idx on public.submission_items (submission_id, sort_order);
create index submission_items_checklist_item_id_idx on public.submission_items (checklist_item_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger sites_updated_at before update on public.sites
  for each row execute function public.set_updated_at();
create trigger checklist_items_updated_at before update on public.checklist_items
  for each row execute function public.set_updated_at();
create trigger submissions_updated_at before update on public.submissions
  for each row execute function public.set_updated_at();
create trigger submission_items_updated_at before update on public.submission_items
  for each row execute function public.set_updated_at();
create trigger login_attempts_updated_at before update on public.login_attempts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Role helpers (security definer so policies can call them without recursion)
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.active
  );
$$;

create or replace function public.is_active_cleaner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'cleaner' and p.active
  );
$$;

create or replace function public.is_assigned(p_site_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_assignments a
    where a.cleaner_id = auth.uid() and a.site_id = p_site_id
  );
$$;
