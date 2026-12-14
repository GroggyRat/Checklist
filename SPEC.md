# SPEC — Cleaner EOD Checklist (v1)

> **Changed by Kartik, 2026-12-03:** rebranded KaiTech → **Hallmark**; submissions are **final once submitted**
> (no "edit until midnight"). Rules 6–7, §1, §7, §8, §9 and §10 below are updated to match.
> **Changed by Kartik, 2026-12-14:** the business is in **Canada (Vancouver, BC)**. "Today" = the date in
> `America/Vancouver`; cleaner phones are Canadian (+1, 10 digits). Phone and time rules below are updated to match.

> Source of truth for the build. The loop must NOT edit this file. If something here is
> wrong or impossible, write it under "Questions for Kartik" in PROGRESS.md and stop.

## 1. What we're building
A mobile-first web app (installable PWA) for **one cleaning company**.
- **Cleaners** log in with **phone number + 6-digit PIN**, see the sites they're assigned to,
  and fill in that site's **end-of-day (EOD) checklist**: tick each item, add notes/issues,
  **sign on screen**, submit. **Once submitted, a checklist is final** — it can’t be edited.
- **Admins** log in with **email + password**, manage sites, write each site's checklist,
  manage cleaners (name, phone, PIN, site assignments), and pull **reports**:
  a **PDF per submission** and a **CSV export for a date range**.

Working name: **Hallmark EOD**. Brand: navy & blue placeholders (see §8).

## 2. Stack (already set up — follow what's in the repo)
- Next.js (App Router, TypeScript), Tailwind CSS
- Supabase (Postgres, Auth, Storage) via `@supabase/ssr` and `@supabase/supabase-js`
- Deployed on Vercel (the loop does not deploy or push)
- Migrations in `supabase/migrations/`, applied with `npx supabase db push` (project is already linked)
- Tests: Playwright (e2e), ESLint, `next build`

Env vars (in `.env.local`, never committed, never printed in logs):
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — **server only**, imported only from files marked `import 'server-only'`
- `CLEANER_EMAIL_DOMAIN` — default `cleaners.kaitechfj.com`
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` — used only by the seed script

The Supabase project in `.env.local` must be a **dev/staging** project. Tests create and delete data.

## 3. Roles
| Role | Logs in with | Can |
|---|---|---|
| `admin` | email + password | everything in §6 |
| `cleaner` | phone + 6-digit PIN | see own assigned sites, fill/submit own EOD for today, view own past submissions (read-only) |

No self sign-up. Admins create cleaners. The first admin is created by the seed script.

## 4. Auth design (phone + PIN on Supabase)
Supabase has no native phone+PIN login, so:
- Each cleaner is a Supabase Auth user with a **synthetic email**:
  `<E.164 digits without +>@<CLEANER_EMAIL_DOMAIN>` e.g. `16045551234@cleaners.kaitechfj.com`,
  and **password = their 6-digit PIN**. Created server-side with the service role
  (`auth.admin.createUser`, `email_confirm: true`) so no email is ever sent.
- **Phone normalisation** (Canada): strip spaces/dashes/dots/brackets; accept `604 555 1234`, `(604) 555-1234`,
  `1 604 555 1234`, `+16045551234` → store `+16045551234`. Must be 10 digits (area code and exchange can't
  start with 0 or 1). Reject anything else with a clear message. Display as `(604) 555-1234`.
- Cleaner login is a **server action** that:
  1. normalises the phone,
  2. checks `login_attempts` — if `locked_until > now()`, refuse ("Too many attempts, try again in N minutes"),
  3. calls `signInWithPassword` with the synthetic email + PIN,
  4. on failure increments `failed_count`; at 5 failures sets `locked_until = now() + 15 min`;
     on success resets the row,
  5. refuses inactive cleaners.
- Error message on failure is always the generic "Phone number or PIN is incorrect" (no hint which one).
- **Reset PIN** (admin): `auth.admin.updateUserById(id, { password })`.
- **Deactivate cleaner** (admin): `profiles.active = false` + `auth.admin.updateUserById(id, { ban_duration: '876000h' })`.
  Reactivate reverses both.
- Middleware refreshes the session and routes by role: `/admin/**` admin only, `/app/**` cleaner only,
  logged-out users go to `/login`.

## 5. Data model (Postgres)
All tables: `id uuid pk default gen_random_uuid()` unless noted, `created_at timestamptz default now()`,
`updated_at` maintained by trigger where the row is editable.

- **profiles** — `id uuid pk references auth.users on delete cascade`, `role text check in ('admin','cleaner')`,
  `full_name text not null`, `phone text unique null` (cleaners only, E.164), `email text null` (admins),
  `active boolean default true`
- **sites** — `name text not null`, `address text`, `active boolean default true`
- **site_assignments** — `cleaner_id → profiles`, `site_id → sites`, pk `(cleaner_id, site_id)`
- **checklist_items** — `site_id → sites`, `label text not null`, `description text`,
  `sort_order int not null`, `active boolean default true`
- **submissions** — `cleaner_id → profiles`, `site_id → sites`, `work_date date not null`,
  `status text check in ('draft','submitted')`, `general_notes text` (issues to report),
  `signature_path text`, `first_submitted_at timestamptz`, `submitted_at timestamptz`,
  `revision int default 0`; **unique (cleaner_id, site_id, work_date)**
- **submission_items** — `submission_id → submissions on delete cascade`, `checklist_item_id → checklist_items null`,
  `label_snapshot text not null`, `sort_order int`, `done boolean default false`, `note text`
- **login_attempts** — `phone text pk`, `failed_count int default 0`, `locked_until timestamptz` (service role only)

Helper SQL functions:
- `is_admin()` — `security definer`, returns true if `auth.uid()` has an active admin profile.
- `app_today()` — `(now() at time zone 'America/Vancouver')::date` (`fiji_today()` is a legacy alias for it). **All "today" logic uses this, never the server/browser clock.**

## 6. Business rules
1. **Checklists are per site.** Admin adds, edits, reorders (up/down buttons) and deactivates items.
   Deactivated items disappear from new drafts but stay in history.
2. **Snapshot on start.** When a cleaner opens a site's checklist for today and no submission exists,
   create a `draft` submission with `work_date = app_today()` and copy the site's active items into
   `submission_items` (label + order). Later checklist edits don't change existing submissions.
3. **One submission per cleaner per site per day (Vancouver time)** (enforced by the unique constraint).
4. **Autosave**: ticks and notes save as the cleaner goes (debounced), so a dropped connection loses little.
5. **Submit requires**: every item either ticked **or** has a note explaining why not; a signature drawn
   on screen; the cleaner's typed full name is shown next to the signature (pre-filled, read-only).
6. **Signature**: drawn on a canvas pad, uploaded as PNG to private Storage bucket `signatures`
   at `{submission_id}/{revision}.png` (always `0.png` now that submissions are final).
7. **Submitted = final.** Once submitted, nobody can change the checklist (there is no reopen). A *draft* can be
   edited only while `work_date = app_today()`; after midnight (Vancouver time) an unsubmitted draft is locked.
   **Enforce in RLS**, not just the UI.
8. Cleaners can only see/change their own submissions, and only for sites they're assigned to.
9. Admins can read everything; admins do not edit cleaner submissions in v1.

## 7. Screens
**Shared**
- `/login` — two tabs: "Cleaner" (phone + PIN, numeric keypad, PIN masked) and "Admin" (email + password).

**Cleaner (`/app`)** — mobile-first, big tap targets (min 44px), works one-handed
- `/app` — "Today" (Vancouver date shown): list of assigned sites, each with status
  *Not started / In progress / Submitted at 6:42 PM / Locked*. If only one site, go straight to it.
- `/app/sites/[siteId]` — today's checklist: item rows with a large checkbox, label, optional description,
  "Add note" expanding a text field; "Issues to report" textarea; progress "7 / 12 done";
  signature pad + Submit (with a "can’t be changed after" warning). After submit: success screen; read-only.
- `/app/history` — own past submissions, read-only.
- Online-only: show a banner when offline and disable Submit until back online.

**Admin (`/admin`)** — desktop-first but usable on phone
- `/admin/sites` — list/add/edit/deactivate sites.
- `/admin/sites/[id]/checklist` — checklist builder (add, edit inline, move up/down, deactivate).
- `/admin/cleaners` — list/add (name, phone, PIN), reset PIN, deactivate/reactivate, assign sites (multi-select).
- `/admin/submissions` — table filterable by date range, site, cleaner, status; badge when items were missed
  or issues were reported; row opens detail.
- `/admin/submissions/[id]` — full detail: items, notes, issues, signature image (signed URL), submitted time.
  Button: **Download PDF**.
- **Export CSV** button on the submissions list for the current filters/date range.

## 8. Look & feel
- Tailwind theme tokens: `navy` `#0B1F3A`, `brand` `#1E6FD9`, plus neutral greys.
  (Placeholders — Kartik will swap in the exact Hallmark hex values; keep colours in one place.)
- Clean, high-contrast, large type on cleaner screens. App name "Hallmark EOD" in header.
- PWA: `manifest.webmanifest`, 192/512 icons (simple generated placeholder — navy square, blue tick),
  theme colour navy, `display: standalone`.

## 9. Reports
- **PDF per submission** (`/api/submissions/[id]/pdf`, admin only, Node runtime, `@react-pdf/renderer`):
  company/app name, site, cleaner, date, submitted time (Pacific time),
  each item with ✓/✗ and note, issues to report, signature image, footer "Generated <timestamp>".
- **CSV** (`/api/exports/submissions.csv?from=&to=&site=&cleaner=`, admin only): one row per
  submission item with columns: work_date, site, cleaner, phone, status, submitted_at, revision,
  item, done, item_note, general_notes. UTF-8 with BOM so Excel opens it cleanly.

## 10. Security checklist (must all hold at the end)
- RLS enabled on every table; no table readable by `anon`.
- Service role key never reaches the browser bundle (verify with a grep of `.next/static`).
- Storage bucket `signatures` is private; reads go through short-lived signed URLs.
- Submitted-is-final, the midnight lock on drafts, and own-rows-only enforced by RLS (tested by calling Supabase directly as a cleaner).
- PIN lockout works (tested).
- No secrets in git, logs, test output or PROGRESS.md.

## 11. Out of scope for v1
GPS, photos, clock in/out, offline mode, SMS, multi-company tenancy, daily email summary,
supervisor role, admin editing of submissions.
