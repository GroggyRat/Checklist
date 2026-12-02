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
