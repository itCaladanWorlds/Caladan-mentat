# Brief 12: web core

**Status (25 Nov 2026):** partly built in the integrating session, at the founders' request. Done: the editable store with optimistic updates, Undo messages and demo persistence (`web/src/lib/store.ts`); the item drawer with steps, status, owner, effort, due date and notes; the board (status, person, objective) with drag and drop and "+ Add a card"; list rows that open the drawer and finish in one press; Today ("Focus now", later this week, waiting, objectives, done today). Read "Calm and card-first" in DESIGN.md before changing any of it. Still to do from the list below: filter bar and saved views, multi-select and bulk edit, the command bar, capture (`C`), proposals review, settings, keyboard map and `?` sheet, reordering within a column, moving the engine into a web worker, component tests.

**Model:** Opus. **Runs:** Phase 1, own worktree. **Owns:** `web/` except `web/src/roadmap/` (brief 20).

## Goal

The everyday tool: Today, Work (list and board), the item drawer, capture, the command bar's navigation half, saved views, proposals review, settings. A founder should be able to run their week in it before any agent exists.

## Known

- `docs/DESIGN.md` is the specification for every view and interaction rule here. Follow it; where it is silent, choose the simplest thing and say so.
- The foundation gives you the shell, sign-in, tokens, and a list reading from the database. Brief 10 is adding change-set functions in parallel: build proposals review against the `ChangeSet` type in `packages/shared` and seeded rows; call `apply_change_set` and friends by name and expect them to exist at merge.
- The engine placeholder returns naive dates. Read computed dates from the `schedule` table when present, else call the engine in the worker; do not write scheduling logic in the app.
- Library choices and the reasons are in `docs/ARCHITECTURE.md` "Stack". Check installed versions before using an API.

## Build

1. **Data layer.** Load the visible workspace once (items, deps, schedule, members, workstreams, views), keep it in the query cache, subscribe to Realtime, patch the cache on change. Optimistic mutations with rollback. One module; views never call Supabase directly.
2. **Work: list.** Virtualised indented tree, inline edit of title, status, owner, estimate, priority; group by status, owner, objective, workstream; column chooser; multi-select with bulk edit written as one applied change set.
3. **Work: board.** Columns by status, owner or workstream; drag between columns and within; keyboard move.
4. **Filter bar and saved views.** Chips, text search, save as a view, share a view.
5. **Item drawer.** Everything in DESIGN.md; the "why these dates" line uses the engine's `explain` when available and is hidden otherwise.
6. **Today.** The five sections, each hidden when empty. "Do" ordered by slack.
7. **Capture** (`C`): one text box, writes a `captures` row. Also a plain "new task" path that needs only a title.
8. **Command bar** (`Cmd K`): jump to items and views, run actions. Free text is handed to a stub that says agents arrive in brief 21.
9. **Proposals.** List and the diff view with per-operation ticks, accept, reject, undo.
10. **Settings.** Members and invites, spaces, working days and holidays, the autonomy table, theme.
11. **States and keys.** Loading, empty and error states everywhere; the keyboard map in DESIGN.md; a `?` sheet.

## Done

- With seeded data: create, edit, move, complete and archive tasks in list and board; filter and save a view; accept half of a seeded change set and undo it; all reflected in a second browser tab within a second.
- Signed in as a member: no founders-only items anywhere, including search and the command bar.
- Component tests for the data layer and the diff view. Typecheck, lint, tests pass.
- Screenshots of Today, Work list, Work board, the drawer and a proposal at 375, 768 and 1440, light and dark. Console clean. Every interactive element reachable by keyboard.
- An Unslop pass (see the control room's design rules) noted in the report.

## Report

What works end to end, screenshots, what waits on brief 10 or 11, deviations from DESIGN.md, anything unverified.

## Limits

Only `web/` (not `web/src/roadmap/`). No changes to `packages/shared` or migrations; report what you need. No new dependency heavier than 30 kB gzipped without saying why. No commits.
