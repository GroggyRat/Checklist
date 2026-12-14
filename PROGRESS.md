# PROGRESS — loop log

## Questions for Kartik
<!-- The loop writes blocking questions here and stops. Answer inline, delete the question, then run /loop again. -->

---

<!-- Iteration entries go below, newest last. -->

## T00–T20 Full v1 build — 2026-12-03 (Fiji)

Built in one pass in a cloud session (not via `/loop`) at Kartik's request ("make a working app, push to GitHub,
then connect Supabase"). Verified against a **local Supabase stack** (`supabase start` in Docker) because no hosted
project is connected yet. Hosted hook-up is D01.

**Result:** `npm run lint` ✓ · `npm run build` ✓ · `npm run test:e2e` ✓ **68/68** (26 unit + 42 e2e) ·
`npm run check:bundle` ✓ · `npm run seed` twice ✓ · teardown leaves no `e2e-` rows ✓.

### What's where
- Scaffold: Next.js **16.5** (App Router, TS, Turbopack), Tailwind v4, React 19. `src/` layout, `@/*` alias.
- Migrations: `20261202000001_schema.sql` (tables, indexes, triggers, `fiji_today()`, `is_admin()`,
  `is_active_cleaner()`, `is_assigned()`), `…02_rls_and_functions.sql` (RLS, column grants,
  `start_submission` / `submit_submission` / `reopen_submission`), `…03_storage.sql` (private `signatures` bucket).
- Types: `src/types/database.ts` generated from the local DB.
- Seed: `scripts/seed.ts` + shared fixtures in `scripts/lib/e2e.ts` (also used by Playwright global setup/teardown).
- Tests: `tests/lib.unit.spec.ts`, `tests/e2e/01…07-*.spec.ts`. Sample PDF: `docs/sample-eod.pdf`.

### Decisions (simplest reading of SPEC where it was open)
- **Next 16 specifics:** middleware is now `src/proxy.ts`. `cacheComponents` (on by default in the template) is
  **off**: every page reads the session cookie, and Cache Components would require Suspense around each read.
- **Submissions are written only through security-definer SQL functions.** Cleaners have column-level UPDATE only on
  `submissions.general_notes` and `submission_items.done/note`, and RLS limits that to their own *draft* for
  `fiji_today()` at an assigned site. Status/revision/dates can't be forged; the midnight lock is pure RLS.
- **Rule 5 is enforced in the database** too (`submit_submission` checks items + that the signature object exists).
- **Revision:** first submit = revision 0 (`{id}/0.png`); each re-submit = +1. "Edit" sets status back to `draft`
  (keeps `first_submitted_at`); re-submit needs a new signature. If not re-submitted by midnight it stays a draft —
  admin sees "Editing (was submitted)".
- **"Locked"** status appears for past dates (history). On Today every site is today's, so it shows
  Not started / In progress / Editing – not re-submitted / Submitted at h:mm AM.
- Added `submission_items.description_snapshot` so cleaners see the item description from the snapshot.
- Cleaners can read their **own** past submissions even if later unassigned from the site (history);
  creating/changing still requires an assignment.
- Lockout: 5th wrong PIN locks for 15 min and says so; an expired lock restarts the count; success or an
  admin PIN reset clears it. Inactive/banned cleaners get the same generic error (counted as a failure).
- Admin login errors are generic ("Email or password is incorrect"); a cleaner's synthetic email can't log in as admin.
- CSV: also honours `status`; dates in Fiji time; values starting `=`, `@`, `+x`/`-x` (non-digit) are
  prefixed with `'` to stop formula injection (phone numbers like `+679…` are untouched).
- Test cleaners use the reserved **+679 700 xxxx** range; global teardown removes everything `e2e-`/test-range.

### Gotchas for later
- **Hosted Supabase dashboard:** min password length ≤ 6, no character requirements, **leaked-password protection
  off** (or PINs get rejected), sign-ups disabled, raise sign-in rate limit (all logins come from Vercel IPs).
- With `loading.tsx`, `notFound()` returns HTTP 200 with the 404 UI (streaming). Tests assert content, not status.
- Next renders a hidden `role="alert"` route announcer — scope alert locators to `main` or a form.
- Playwright 1.65 wants its own Chromium; in this container use `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.

### SPEC §10 security checklist — evidence
| Item | Evidence |
|---|---|
| RLS on every table; nothing readable by `anon` | Migration 02 enables RLS on all 7 tables and revokes anon grants; test `06 › anon can read nothing` |
| Service role key never in browser bundle | `npm run check:bundle` scans `.next/static` for the key name and value → OK; `admin.ts` has `import "server-only"`, imported only by 2 server-action files |
| `signatures` bucket private; signed URLs | Migration 03 (`public=false`); test `06 › signatures bucket is private`; admin detail uses 300-s signed URL (test `07` checks `token=`) |
| Midnight lock + own-rows-only in RLS | Tests `06 › …another cleaner's submission…`, `…can't update yesterday's…`, `…forge protected columns…`, `…not assigned…` call Supabase directly as a cleaner |
| PIN lockout | Tests `02 › 5 wrong PINs locks…`, `…locked phone is refused even with the right PIN` |
| No secrets in git/logs/tests/PROGRESS | `.env*` git-ignored (except `.env.example`, no values); seed/test output prints no keys; only local-dev keys used |

## D01 Connect hosted Supabase — 2026-12-03 (Fiji)

Project **Checklist** (`okobviuddrylndbsekjy`, Sydney, free plan) created by Kartik in org `kaitechfj`.
Done from a cloud session via the Supabase Management API (token saved as a network secret on the session
environment, never in chat/git):
- Applied migrations 01–03 and recorded them in `supabase_migrations.schema_migrations` (so `supabase db push`
  sees them as applied).
- **New:** `20261203000001_explicit_grants.sql` — hosted projects no longer auto-grant table/function privileges to
  `authenticated` / `service_role` (local Docker still does), so everything failed with "permission denied".
  Grants are least-privilege and mirror migration 02 (cleaners: SELECT on submissions/items + UPDATE on the
  editable columns only).
- **New:** `20261203000002_revoke_truncate.sql` — hosted defaults also gave `authenticated` TRUNCATE/TRIGGER/REFERENCES;
  TRUNCATE bypasses RLS, so revoked (plus default privileges).
- Auth config: `disable_signup = true`. Already OK by default: min password length 6, no required characters,
  leaked-password (HIBP) check off. Rate limits left at defaults (`/token` 150 per 5 min per IP).
  `site_url` still `http://localhost:3000` → set to the Vercel URL in D02.
- `.env.local` written with the project URL + legacy anon/service_role keys (local Docker values kept in
  `.env.local.docker`; both git-ignored).

**Result against hosted:** `npm run test:e2e` ✓ **68/68**, `npm run check:bundle` ✓, teardown leaves 0 rows / 0 auth users.

Test fixes (timing exposed by the real network, no app changes): exact-match the cleaner's "Sites:" line after
saving assignments (the old `toContainText` passed before the save landed); poll for the signed-URL signature image.
Playwright gained opt-in `PW_PROXY_SERVER` (`use.proxy`) for sandboxed runs; the server needs `NODE_USE_ENV_PROXY=1`.

Still open: D02 (Vercel), D03 (first real admin — needs Kartik's email).

## D03 First admin — 2026-12-03 (Fiji)
Kartik created his auth user in the Supabase dashboard (password never shared); the loop added an active
`admin` profile for it (name "Kartik") and set `app_metadata.role = admin`. Next: D02 (Vercel).

## D02 Deploy to Vercel — 2026-12-03 (Fiji)
- Vercel project `checklist` (team `team_NbyjWat8SiJ5KAhQWKb2eXPy`) already existed, linked to the repo with production
  branch `claude/dreamy-lamport-vugrv1` and Supabase env vars from the Supabase↔Vercel integration (Production only).
- Added `CLEANER_EMAIL_DOMAIN` (all targets) and deployed via the Vercel API → **https://checklist-sigma-puce.vercel.app**.
  Standard Protection leaves the production domain public (checked: `/login` 200, `/app` → 307 `/login`).
- Supabase auth `site_url` = the Vercel URL; redirect allow-list = Vercel URL + localhost:3000.
- **Full suite against the live site: 68/68 ✓** (`E2E_BASE_URL=https://checklist-sigma-puce.vercel.app`); afterwards
  only Kartik's admin remains, 0 sites/submissions.
- Note: integration env vars are Production-only, so Preview deployments would have no Supabase config.

## D04 Rebrand to Hallmark + submissions are final — 2026-12-03 (Fiji)
Kartik's request ("rebrand to hallmark … once submitted that's that"). SPEC.md updated to match (his decision).
- Migration `20261203000003_submissions_final.sql`: drops `reopen_submission()`; `submit_submission()` message no longer
  mentions Edit. Applied to hosted + recorded. Cleaner UPDATE policies already require `status = 'draft'`, so a
  submitted row is immediately read-only; drafts still lock at Fiji midnight.
- UI: removed Edit button/action and "until midnight" copy; warning above Submit; history/detail/PDF show one
  "Submitted" time (no first/last/revision). Status labels: past drafts = "Locked – not submitted".
- PDF: added a declaration line above the signature (and the test now also checks the signature image is embedded).
- Branding: app name "Hallmark EOD", manifest, metadata, README, package name. Hidden cleaner login domain unchanged.
- Types regenerated from the hosted project.
- Tests: replaced the edit/re-submit test with "submitted checklist is final" (UI + direct DB writes refused);
  report tests now count only `e2e-` rows because the hosted project holds Kartik's own test data (left untouched).

## D05 Moved to a new Supabase project — 2026-12-03 (Fiji)
The original project (`okobviuddrylndbsekjy`) was paused, so Kartik made a token for another Supabase account and the
app now runs on project **Checklist** (`ztgiajytrtaalpdwesae`, Sydney, free plan) in that account. Started clean
(the old project only held test data).
- All 6 migrations applied via the Management API and recorded in `supabase_migrations.schema_migrations`.
- Auth: min password length 6, no character requirements, sign-ups disabled, site URL = the Vercel domain.
- Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` overwritten with the
  new project's values and redeployed. (The other `POSTGRES_*`/`SUPABASE_*` vars from the old integration are unused.)
- Full e2e suite (68/68) green against https://checklist-sigma-puce.vercel.app on the new project.
- Still to do: create the first admin in the new project.

## D06 Canada: Vancouver time + Canadian phones — 2026-12-14
Kartik's request ("change system to Canada"; chose Pacific / Vancouver). SPEC.md updated to match.
Two sessions did this in parallel: another pushed `c8a4194` (Vancouver time only, migration
`20261214000001_vancouver_time.sql`, not applied to the DB); this one also switched phones. Merged as follows:
- `20261214000001_vancouver_time.sql` kept unchanged (already pushed). This session's migration renumbered to
  `20261214000002_canada_pacific.sql`: new `app_today()` (America/Vancouver); `fiji_today()` becomes an alias so
  existing RLS policies/functions follow it; lock message "(the day it was for is over)"; phone check `+1` + 10 digits
  (legacy `+679` rows still allowed so they can be edited/deactivated). Both applied to hosted in order and recorded.
- Code: `src/lib/fiji.ts` → `src/lib/time.ts` (`appToday`, `formatLocalTime`, `formatLocalDateTime`, en-CA dates);
  `normalizePhone`/`formatPhone` for Canadian numbers, shown as `(604) 555-1234`. PDF says "Pacific time".
- B.C. has been on UTC-7 year-round since 8 March 2026 (no fall-back). Node's ICU (tz 2026e) and Supabase's Postgres
  agree; the unit test uses dates every tz version agrees on.
- Tests: fixtures use fictional 604-555-01xx numbers. Full suite 73/73.
- Admins added: kartik@kaitechfj.com, sahil@hallmarkjanitorial.com. Kartik's old test cleaner (+679 999 1115) left as is.

## D07 "Add to Home Screen" card — 2026-12-14
- `src/components/InstallPrompt.tsx` (client, `useSyncExternalStore`): captures `beforeinstallprompt` at module load and
  shows an "Add to Home Screen" button that calls the browser's prompt; iPhone/iPad get Share → "Add to Home Screen"
  steps (iOS has no install API); non-Chrome Android gets the browser-menu hint. Hidden in standalone mode, after
  `appinstalled`, or for 14 days after "Not now" (localStorage, wrapped in try/catch).
- Shown on `/login` (under the form) and at the top of every cleaner screen. Not on admin screens.
- No service worker needed (Next 16 PWA guide: install prompts don't need offline support).
- Tests: `08-install-prompt.spec.ts` (iPhone steps + dismissal persists, Today fits 375px, hidden when standalone,
  Chrome button triggers the prompt). Full suite 77/77 locally.
