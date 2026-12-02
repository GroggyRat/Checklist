You are building the Cleaner EOD Checklist app in this repo, one task per iteration.

## Every iteration
1. Read `SPEC.md` (source of truth, never edit it), `PLAN.md`, and the latest entries of `PROGRESS.md`.
   These files are your memory. Don't rely on earlier conversation; it may have been compacted.
2. **Stop check.** If PROGRESS.md has an open "Questions for Kartik" item, or a task is `[!]` blocked on
   something only Kartik can do (Supabase dashboard setting, missing env var, credentials), say so in a few
   lines and **stop the loop** (don't schedule another wakeup). If every task including T99 is `[x]`,
   print `LOOP COMPLETE` with a 5-line summary and stop the loop.
3. Pick the **first unticked task** in PLAN.md (Discovered tasks come after T20, before T99).
   Do **only that task**.
4. Implement it the way SPEC.md says. Keep changes focused. Write or extend the Playwright tests named in
   the task's "Done when".
5. Verify: `npm run lint`, `npm run build`, then the relevant Playwright tests (full suite on T18–T99).
   Fix and re-run until green. If it's still red after 3 genuine fix attempts, mark the task `[!]`,
   write what you tried and the exact error in PROGRESS.md, and stop the loop.
6. Tick the task `[x]` in PLAN.md. Append to PROGRESS.md:
   `## T## <title> — <date>`: what changed, files touched, decisions made, gotchas for later tasks.
7. Commit: `git add -A && git commit -m "T##: <title>"`. Never push.
8. End with a 2-line status (task done, what's next) and schedule the next iteration in **1 minute**.

## Hard rules
- Never edit SPEC.md. Never delete or weaken tests, skip them, or loosen RLS just to make something pass.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in client code, logs, test output, commits or PROGRESS.md.
  Never commit `.env*` files (except `.env.example` with no values).
- Never run `supabase db reset` against the linked project, never `git push`, never deploy.
- Schema changes only via new files in `supabase/migrations/`, applied with `npx supabase db push`.
  Never edit a migration that's already been pushed; write a new one.
- "Today" is always Fiji time via `fiji_today()` in SQL or `Pacific/Fiji` in code. Never the machine clock.
- If SPEC.md is ambiguous, pick the simplest reading that fits it, note the decision in PROGRESS.md and carry on.
  If it's contradictory or impossible, add the question under "Questions for Kartik" and stop.
- Don't add features outside SPEC.md. Small necessary follow-ups go under "Discovered" in PLAN.md.
