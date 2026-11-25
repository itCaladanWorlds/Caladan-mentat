# Brief 22: brain bridge and bots

**Model:** Opus. **Runs:** Phase 2, own worktree. **Owns:** `supabase/functions/brain-sync/`, `supabase/functions/_shared/brain.ts`, `docs/BOTS.md`, and new patch files in the brain's `supabase/` folder.

## Goal

Founders see the brain's next steps and promises inside Mentat without retyping, can close or move them from Mentat, and Grok and Claude can read and feed Mentat. Staff see none of it.

## Read first

- `docs/BRAIN.md` in this repository: the specification.
- In `"/Users/odin/Git/Caladan Brain /"` (the folder name ends with a space; quote it): `CLAUDE.md`, then `control-room/GROK.md` sections 2, 3 and 4, `supabase/patch-3.sql` (how `brain_todo` merges steps), `supabase/patch-4.sql` (`brain_step`), `supabase/patch-5-alex-key.sql` (how a bot key is added), `supabase/test/README.md`.

## Hard rules for the brain

- The brain is live and confidential. **Do not call it.** No `brain.py`, no HTTP requests to it, during this brief. Build and test against the local PGlite copy described in `supabase/test/README.md`.
- Never run a patch against Supabase. Write patch files, test them locally, hand them over.
- Never print, quote or copy key values. Refer to variables by name. Do not read `.env`, `GROK-SETUP.md` or `ALEX-SETUP.md` beyond variable names.
- Nothing from the brain (names, ids, text) goes into the Mentat repository: not in tests, fixtures, comments or docs. Mentat's tests use an invented fake brain.
- Do not edit `control-room/` files. Draft the `GROK.md` change as a patch in your report for a founder to apply.

## Build

1. **Brain patch 7** (`"…/Caladan Brain /supabase/patch-7-mentat.sql"`): `brain_steps(key)` returning every open step and open promise, future ones included, merged by the same `step_key` as `brain_todo`, each with `key`, `date`, `action`, `owner`, `kind`, `goal`, `docs`, `hard` (true for promises). Reuse the existing helper functions. Grant as the other `brain_*` functions are granted.
2. **Brain patch 8** (`patch-8-mentat-key.sql`): a `mentat` row in `bot_keys` following patch 5's pattern, with a placeholder for the hash and a comment telling the founder how to generate the key and hash locally.
3. **Local proof**: a test script beside the others in `supabase/test/` that builds the local copy with both patches and checks `brain_steps` against `brain_todo` (every due step in `brain_todo` appears in `brain_steps` with the same `docs`), and that `brain_step` closes a step it returned.
4. **`_shared/brain.ts`**: a small client (`steps`, `step`, `search`, `get`, `todo`) reading `BRAIN_URL`, `BRAIN_PUBLISHABLE_KEY`, `BRAIN_KEY_MENTAT` from the function environment; returns a clear "not configured" result when they are absent.
5. **`brain-sync`**: the five steps and the write-through in BRAIN.md. Idempotent; a second run with no brain changes writes nothing. Maps owners through `members.brain_identity`. The `brain.step` operation's server side lives here: only callable with a founder's token.
6. **A fake brain** for Mentat's tests: an in-memory implementation of the client with invented steps.
7. **Web touch points** (small; coordinate through the integrating session): the brain mark on mirrored tasks, "the brain did not accept this" errors, a "release to team" action on founders-only items, a Settings line showing last sync time and result.
8. **`docs/BOTS.md`**: the manual for Grok and Claude, under 80 lines, in the style of `GROK.md`: how to call, the six functions with arguments and sizes, what goes to the brain and what goes to Mentat, the routine after a meeting, hard limits. No keys. Plus the paste-in prompt for Grok's instructions with placeholders for the URL and keys.
9. **Draft `GROK.md` change**: at most six lines for section 4 pointing to BOTS.md, as a diff in your report.

## Done

- Local proof script passes and its output is in the report.
- `brain-sync` tests against the fake brain: create, update, close, reopen, idempotence, owner mapping, write-through success and refusal.
- A member signed in sees no mirrored item, no `brain_links` row and no brain mark, anywhere.
- Typecheck, lint, tests pass. A grep of the Mentat diff for brain ids, the brain's URL and key prefixes finds nothing.

## Report

The two patch files (paths), the proof output, the `GROK.md` diff, the list of steps a founder must do (run patches, generate the key, set three function secrets, paste the Grok prompt), anything unverified. Say plainly that nothing was run against the live brain.

## Limits

As above. No commits in either repository.
