# Hallmark EOD

A mobile-first web app (installable PWA) for end-of-day (EOD) cleaning checklists.

- **Cleaners** log in with **phone number + 6-digit PIN**. They see today's assigned sites (Vancouver time), tick
  each checklist item or note why it wasn't done, report issues, **sign on screen** and submit.
  **Once submitted, a checklist is final**; an unfinished draft locks at midnight Vancouver time.
- **Admins** log in with **email + password**. They manage sites, each site's checklist, and cleaners
  (phone, PIN, site assignments, deactivate), and review submissions with filters, a **PDF per submission**
  and a **CSV export**.

`SPEC.md` is the source of truth; `PLAN.md` / `PROGRESS.md` track the build.

## Stack

- Next.js 16 (App Router, TypeScript, Turbopack) + Tailwind CSS v4
- Supabase: Postgres + RLS, Auth, Storage (`@supabase/ssr`, `@supabase/supabase-js`)
- `@react-pdf/renderer` for PDFs, `signature_pad` for signatures
- Playwright for unit + end-to-end tests
- Deploys to Vercel

## Project layout

```
src/app/login              Login (Cleaner / Admin tabs) + server actions (lockout, generic errors)
src/app/app/…              Cleaner screens: Today, site checklist, history
src/app/admin/…            Admin screens: submissions, sites, checklist builder, cleaners
src/app/api/…              PDF (/api/submissions/[id]/pdf) and CSV (/api/exports/submissions.csv)
src/proxy.ts               Session refresh + role routing (Next 16's name for middleware)
src/lib/supabase/          browser / server / admin (service role, server-only) clients
src/lib/phone.ts           Canadian phone normalisation (+1 + 10 digits)
src/lib/time.ts            Vancouver-time date helpers (never the machine clock)
supabase/migrations/       Schema, RLS + workflow functions, storage bucket/policies
scripts/seed.ts            Creates the first admin (+ e2e fixtures with --e2e)
tests/                     Playwright: *.unit.spec.ts and e2e/*.spec.ts
```

## Setup

Requires Node 20+ and a **dev/staging** Supabase project (the e2e tests create and delete data).

```bash
npm install
```

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page → `anon` / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page → `service_role` / secret key. **Server only — never expose it.** |
| `CLEANER_EMAIL_DOMAIN` | Domain for cleaners' synthetic login emails. Default `cleaners.kaitechfj.com`. No mail is sent. |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | The first admin's login (used only by `npm run seed`). |

### Database

Link the project once, then push the migrations:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <your-project-ref>
```

```bash
npm run db:push
```

Optionally regenerate the TypeScript types after schema changes:

```bash
npm run db:types
```

> **Grants:** newer hosted Supabase projects don't give the API roles table/function privileges by default
> (the local Docker image does). Migrations `20261203000001_explicit_grants.sql` and `…02_revoke_truncate.sql`
> grant exactly what the app needs. Any **new table** needs its own `grant … to authenticated / service_role`
> in its migration, or the app will get "permission denied".

Schema changes always go in a **new** file in `supabase/migrations/` — never edit one that's been pushed.

### Supabase dashboard settings (important for PIN logins)

Cleaners' PINs are their Supabase Auth passwords, so in **Authentication → Providers → Email / Password settings**:

- **Minimum password length: 6** (or less). Password requirements: **no character-class requirements**.
- **Leaked password protection: off** — common 6-digit PINs would otherwise be rejected.
- **Email confirmations** don't matter (cleaners are created already confirmed), but keep **sign-ups disabled**
  (Authentication → Sign In / Providers → "Allow new users to sign up": off). The app has no self sign-up.
- **Rate limits** (Authentication → Rate Limits): every login goes through the server, so on Vercel many cleaners
  can share a few server IPs. Raise "sign-ups and sign-ins" if a whole shift logs in at once.
  The app adds its own per-phone lockout (5 wrong PINs → 15 minutes).

### First admin

```bash
npm run seed
```

Idempotent: creates (or repairs) the admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Log in on the
**Admin** tab, then add sites, checklists and cleaners from the app.

### Run it

```bash
npm run dev
```

Open http://localhost:3000.

## Tests

```bash
npm run lint
```

```bash
npm run build
```

```bash
npm run test:e2e
```

- `npm run test:e2e` starts `next start` on port 3100 (so run `npm run build` first), seeds `e2e-` fixtures
  (2 sites × 5 items, 3 cleaners, an `e2e-admin@hallmark.test` admin) and deletes them all afterwards.
  Test cleaners use phones in the fictional **(604) 555-01xx** range — don't give real cleaners those numbers
  in the dev project.
- `npm run test:unit` runs only the fast unit tests (phone normalisation, CSV quoting, Vancouver dates).
- If Playwright says its browser is missing: `npx playwright install chromium`
  (or set `PW_CHROMIUM_PATH` to an existing Chromium binary).
- `KEEP_E2E_DATA=1 npm run test:e2e` keeps the fixtures for poking around afterwards;
  `npm run seed -- --e2e-cleanup` removes them.
- Behind an HTTPS proxy (e.g. a sandboxed CI/agent container), also set `NODE_USE_ENV_PROXY=1` (Node ≥ 22.21) and
  `PW_PROXY_SERVER=$HTTPS_PROXY` so the server and the test browser reach Supabase.
- `npm run check:bundle` (after a build) proves the service role key isn't in the browser bundle.

### Running everything locally without a hosted project

With Docker running you can use a throwaway local Supabase:

```bash
npx supabase start
```

`npx supabase status` prints the local URL and keys for `.env.local`. Migrations apply automatically on start.

## Deploying to Vercel

**Live:** https://checklist-sigma-puce.vercel.app (Vercel project `checklist`, production branch
`claude/dreamy-lamport-vugrv1`; every push to that branch redeploys). Supabase env vars come from the
Supabase ↔ Vercel integration; `CLEANER_EMAIL_DOMAIN` was added by hand.

1. Import the GitHub repo in Vercel (framework: Next.js; defaults are fine).
2. Add environment variables (Production, and Preview if you use it):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLEANER_EMAIL_DOMAIN`.
   (`SEED_ADMIN_*` are not needed on Vercel.)
3. Point production at the **production** Supabase project (push migrations there with `supabase link` + `db push`,
   then run `npm run seed` once against it from your machine with production values in `.env.local`).
4. In Supabase → Authentication → URL Configuration, set the Site URL to your Vercel domain.

## Changing brand colours

Colours live in one place for the app — the `@theme` block in `src/app/globals.css`
(`--color-navy`, `--color-brand`, …) — plus `src/lib/brand.ts` for the PWA manifest/theme-colour and the PDF.
After changing them, regenerate the placeholder icons:

```bash
ICON_NAVY="#0B1F3A" ICON_BLUE="#1E6FD9" npm run icons
```

Or drop real icons into `public/icons/` (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`).

## How it works (short)

- **Phone + PIN login:** each cleaner is a Supabase Auth user with email `<1XXXXXXXXXX>@CLEANER_EMAIL_DOMAIN` and
  password = PIN, created server-side (no email is sent). Login is a server action: normalise phone → check
  `login_attempts` lockout → sign in → refuse inactive cleaners. Errors are always "Phone number or PIN is incorrect".
- **Snapshot on start:** opening a site's checklist calls `start_submission()`, which creates today's draft and copies
  the site's active items. Later checklist edits don't change existing submissions.
- **Business day:** `app_today()` in SQL; `America/Vancouver` in code (`src/lib/time.ts`). The UTC offset comes
  from the tz database (B.C. has been on UTC-7 year-round since March 2026). One submission per cleaner/site/day (unique constraint).
- **Submit (final):** the signature PNG is uploaded to the private `signatures` bucket at `{submission_id}/0.png`,
  then `submit_submission()` re-checks every rule in the database (all items ticked or noted, signature present,
  today, assigned). There is no way back to draft, so a submitted checklist can't be changed by anyone.
- **Security in the database:** RLS on every table; cleaners can only update `general_notes` and item `done`/`note`
  on their own **draft for today** at an assigned site. Status, revision and dates only change through the
  functions above. Once submitted (or after midnight Vancouver time for a draft) the RLS policies stop matching,
  so the row is read-only.

## Known limitations (v1)

- Online only: autosave retries while offline and Submit is disabled until the connection is back; there's no
  offline queue.
- Submitted checklists can't be corrected — by the cleaner or an admin. A mistake means a note to the office.
- The hidden login domain for cleaners is still `cleaners.kaitechfj.com` (never shown to anyone; changing it would
  break existing cleaner logins).
- Admins can't edit cleaners' submissions (by design for v1).
- The admin list shows at most 500 rows per filter (CSV exports up to 10,000 submissions).
- Out of scope: GPS, photos, clock in/out, SMS, multi-company, email summaries, supervisor role.
