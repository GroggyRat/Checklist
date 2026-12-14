# PLAN — build tasks for the loop

Rules: do tasks **in order**, **one per iteration**. Tick `[x]` only when every "Done when" holds and
lint + build + the relevant Playwright tests pass. Mark `[!]` if blocked (reason goes in PROGRESS.md).
New work you discover goes under "Discovered" at the bottom — don't silently expand a task.

---

- [x] **T00 Repo check & tooling**
  Inspect the repo (Next.js version, App Router, TS, Tailwind, Supabase libs, lint config, `supabase/` folder,
  linked project). Add any missing deps. Ensure scripts: `lint`, `build`, `test:e2e` (Playwright), `seed`.
  Install Playwright + Chromium. Add `.env.example` with every var from SPEC §2 (no values).
  Confirm `.env.local` and `.env*` are git-ignored.
  *Done when:* `npm run lint` and `npm run build` pass; `npx playwright test` runs (0 tests OK);
  findings written to PROGRESS.md.

- [x] **T01 Theme & app shell**
  Tailwind tokens (`navy`, `brand`), base layout, header with "KaiTech EOD", mobile-first container,
  shared Button/Input/Card components.
  *Done when:* home page renders with theme; Playwright smoke test loads `/login` placeholder.

- [x] **T02 Database schema migration**
  Migration for all tables in SPEC §5, constraints, indexes (FKs, `submissions(work_date)`,
  `submissions(site_id, work_date)`), `updated_at` trigger, `fiji_today()`, `is_admin()`.
  Apply with `npx supabase db push`. Generate types to `src/types/database.ts`.
  *Done when:* push succeeds; types generated; build passes.

- [x] **T03 RLS & storage policies**
  Enable RLS everywhere. Policies per SPEC §6 rules 7–9 and §10 (cleaner: own profile, assigned sites,
  active items of assigned sites, own submissions/items; insert/update only when
  `work_date = fiji_today()` and site is assigned; admin: full read, write on sites/items/profiles/assignments).
  `login_attempts`: no policies (service role only). Private bucket `signatures` with policies:
  cleaner may upload to `{own submission_id}/…` for today's submission; admin read.
  *Done when:* migration applied; a Node test script (or Playwright API test) proves a cleaner
  can't read another cleaner's submission and can't update yesterday's.

- [x] **T04 Supabase clients & middleware**
  `lib/supabase/browser.ts`, `server.ts`, `admin.ts` (service role, `import 'server-only'`).
  Middleware: refresh session, role routing per SPEC §4.
  *Done when:* unauthenticated visit to `/app` and `/admin` redirects to `/login` (Playwright).

- [x] **T05 Seed script**
  `npm run seed`: idempotent. Creates the first admin from `SEED_ADMIN_*`. With `--e2e` flag also creates
  fixtures prefixed `e2e-`: 2 sites, 5 items each, 2 cleaners (known test phones/PINs), assignments.
  Playwright `globalSetup` runs the e2e seed; `globalTeardown` deletes `e2e-` data (auth users too).
  *Done when:* seed runs twice without error; teardown leaves no `e2e-` rows.

- [x] **T06 Login (cleaner phone+PIN, admin email+password)**
  `/login` with two tabs, server actions per SPEC §4 incl. phone normalisation, lockout, generic errors,
  inactive-cleaner refusal, logout. Unit-test `normalizeFijiPhone()`.
  *Done when:* e2e: cleaner logs in with `7xx xxxx` format and with `+679…`; wrong PIN shows generic error;
  5 wrong PINs locks; admin logs in; each lands on the right home.

- [x] **T07 Admin: sites**
  `/admin/sites` list/add/edit/deactivate.
  *Done when:* e2e admin creates and edits a site.

- [x] **T08 Admin: checklist builder**
  `/admin/sites/[id]/checklist`: add, inline edit, move up/down, deactivate; optional description.
  *Done when:* e2e admin adds 3 items, reorders, deactivates one; order persists after reload.

- [x] **T09 Admin: cleaners**
  `/admin/cleaners`: add (name, phone, PIN — 6 digits, confirm field), reset PIN, deactivate/reactivate,
  assign sites. Duplicate phone shows a friendly error.
  *Done when:* e2e admin creates a cleaner, the cleaner can log in; after deactivation they can't;
  after PIN reset old PIN fails and new PIN works.

- [x] **T10 Cleaner: Today screen**
  `/app` per SPEC §7 with Fiji date and per-site status; single-site redirect.
  *Done when:* e2e (mobile viewport) shows correct sites and statuses.

- [x] **T11 Cleaner: checklist & autosave**
  `/app/sites/[siteId]`: draft creation with snapshot (rule 2), tick + notes + issues, debounced autosave,
  progress counter, "Saved" indicator.
  *Done when:* e2e ticks items, adds a note, reloads, state persists; admin edits to the checklist after
  draft creation don't change the draft.

- [x] **T12 Signature & submit**
  Signature pad (e.g. `signature_pad`), validation (rule 5), upload to Storage, status → submitted,
  success screen. Clear/redo signature button.
  *Done when:* e2e: submit blocked with an unticked item lacking a note; blocked without a signature;
  succeeds when valid; signature file exists in Storage.

- [x] **T13 Edit until midnight & lock**
  Edit flow after submit (re-sign, revision++). Read-only "Locked" view for past dates. `/app/history`.
  *Done when:* e2e edits and resubmits (revision 1); a submission seeded with yesterday's `work_date`
  shows Locked and a direct Supabase update as the cleaner is rejected by RLS.

- [x] **T14 Admin: submissions list & detail**
  Filters (date range default = today, site, cleaner, status), badges for missed items/issues,
  detail page with signed-URL signature.
  *Done when:* e2e admin filters and opens the submission created in T12.

- [x] **T15 PDF export**
  `/api/submissions/[id]/pdf` per SPEC §9, admin only (cleaner gets 403).
  *Done when:* e2e downloads the PDF (status 200, `application/pdf`, > 5 KB); a cleaner request is refused.
  Save one sample to `docs/sample-eod.pdf` for Kartik to eyeball.

- [x] **T16 CSV export**
  `/api/exports/submissions.csv` per SPEC §9 using current filters; BOM; proper quoting of commas/newlines.
  *Done when:* e2e downloads CSV, header row matches spec, a note containing a comma survives intact.

- [x] **T17 PWA & offline banner**
  Manifest, icons, theme colour, install-friendly meta; offline banner + disabled Submit when offline.
  *Done when:* Lighthouse-style check: manifest valid & icons load (e2e fetch); e2e with
  `context.setOffline(true)` shows banner and disables Submit.

- [x] **T18 Hardening pass**
  Loading/empty/error states on every screen, form labels & a11y, 404/403 pages, no console errors
  in e2e runs, mobile layout check at 375px.
  *Done when:* full e2e suite green; no console errors captured.

- [x] **T19 Security verification (SPEC §10)**
  Walk every item in SPEC §10 and prove it (tests or commands). Grep built client bundle for the
  service role key name/value. Write results table in PROGRESS.md.
  *Done when:* every §10 item has evidence.

- [x] **T20 README & handover**
  README: what it is, setup, env vars, `supabase db push`, seeding the first admin, running tests,
  deploying to Vercel (env vars to add there), how to change brand colours, known limitations.
  *Done when:* README complete; full `lint` + `build` + `test:e2e` green from a clean run.

- [ ] **T99 FINAL CHECK** — re-run everything, confirm every box above is `[x]`, write the final
  summary in PROGRESS.md, then stop the loop.

---

## Discovered
<!-- The loop adds small follow-up tasks here, e.g. "- [ ] D01 …" -->

- [x] **D01 Connect the hosted dev/staging Supabase project** (needs Kartik)
  Create `.env.local` from `.env.example` with the dev/staging project's URL/keys and `SEED_ADMIN_*`;
  `npx supabase link --project-ref <ref>`; `npm run db:push`; apply the dashboard settings in README
  ("Supabase dashboard settings"); `npm run seed`; `npm run db:types` (should produce no diff).
  *Done when:* `npm run lint`, `npm run build`, `npm run test:e2e` (all 68) and `npm run check:bundle`
  are green against the hosted project.

- [x] **D02 Deploy to Vercel** (needs Kartik — the loop never deploys)
  Import the repo, add the env vars listed in README, set Supabase Site URL. Smoke-test login on a phone
  and "Add to Home Screen".

- [x] **D04 Rebrand to Hallmark; submissions final once submitted** (Kartik's request, 2026-12-03)
  Remove "Edit (until midnight)"/reopen (migration `20261203000003_submissions_final.sql`), Hallmark branding.
  *Done when:* full e2e green, incl. a test that the DB refuses any change to a submitted checklist.

- [x] **D06 Move to Canada: Vancouver time + Canadian phones** (Kartik's request, 2026-12-14)
  Migration `20261214000002_canada_pacific.sql` (`app_today()`, phone check), `src/lib/time.ts`, `normalizePhone()`.
  *Done when:* full e2e green on the live site with +1 test phones; unit tests cover Canadian formats and Vancouver dates.

- [x] **D07 "Add to Home Screen" card** (Kartik's request, 2026-12-14)
  `src/components/InstallPrompt.tsx` on the login page and cleaner screens: Chrome install button, iOS Share steps,
  other-Android menu hint; hidden when installed/standalone or for 14 days after "Not now".
  *Done when:* `tests/e2e/08-install-prompt.spec.ts` green and the full suite still passes.

- [x] **D03 Create the first real admin** (needs Kartik's admin email)
  Fill `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `.env.local`, run `npm run seed`, log in on the Admin tab.
