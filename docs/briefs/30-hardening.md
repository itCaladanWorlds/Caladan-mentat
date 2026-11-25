# Brief 30: hardening and release

**Model:** integrating session, with one Opus reviewer and one Sonnet visual checker. **Runs:** Phase 3, after everything is merged.

## Goal

Find what is wrong before a second person depends on it, then get it ready to host. Nothing here adds features.

## Do

1. **Access-rule attack review (Opus, unanchored).** Give the reviewer `supabase/migrations/`, `docs/DATA-MODEL.md` "Access rules", and the requirement: "a member must never read or infer founders-only items, brain links, policy, keys, or other spaces, by any table, view, function, Realtime channel, bot function or agent run". Do not tell it the rules are believed safe. Ask for concrete queries that leak, each run against local Supabase as a member. Fix every finding and add a test for it.
2. **End-to-end tests (Playwright).** Founder: sign in, capture, accept a proposal, drag an objective and confirm, undo. Member: sign in, see only their space, complete a task. Both: a change in one browser appears in the other.
3. **Visual check (Sonnet, read-only).** Every view at 375, 768 and 1440, light and dark, with seeded data and with an empty workspace. Report overflow, truncation, contrast and focus problems with screenshots. Fix what it finds.
4. **Failure paths.** Network off during an edit; the model key missing; the brain not configured; a job that fails three times; an expired session. Each must show a plain message and leave data intact.
5. **Performance.** First load, a click, a drag, with 2,000 seeded items. Compare against the budgets in DESIGN.md and SCHEDULER.md; report the numbers.
6. **Secrets and privacy sweep.** Grep the repository and its history for keys, the brain's URL, real names. Confirm `.env.example` has names only and nothing server-side is `VITE_`-prefixed.
7. **Deploy preparation, not deployment.** A GitHub Actions workflow that builds and tests on every push and builds the static app; hash routing and `base` set for Pages; a `docs/DEPLOY.md` with the exact steps for a founder: create the Supabase project, turn sign-ups off, `db push`, set function secrets, set the cron schedules, add redirect URLs, enable Pages. Then stop.
8. **Docs true-up.** Every doc in `docs/` matches what was built; anything that changed is corrected, not appended. `CLAUDE.md` is current and under 60 lines.

## Done

A report with: findings and fixes from the attack review, end-to-end results, screenshots, measured numbers against budgets, the sweep result, the deploy steps, and a short list of what is still weak.

## Limits

No deploy, no `db push`, no repository creation, no invitations, until a founder asks in that conversation. No commits unless asked.
