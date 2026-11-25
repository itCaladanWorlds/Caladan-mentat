# Brief 10: database, change sets, bot API

**Model:** Opus. **Runs:** Phase 1, own worktree. **Owns:** `supabase/migrations/`, `supabase/tests/`, `supabase/seed.sql`.

## Goal

The complete data layer from `docs/DATA-MODEL.md`: every table, the access rules, change sets with apply, partial apply, reject and undo, the audit log, the job queue, and the bot API. It is the part where a mistake leaks private work to staff, so tests are the deliverable as much as the SQL.

## Known

- Foundation created `members`, `spaces`, `space_members`, `workstreams`, `items`, `deps`, the helpers in `private` (`me`, `my_role`, `is_founder`, `my_spaces`) and `claim_membership()`, with simple rules. Extend with new migration files; do not rewrite the first one. Grants start from nothing (Supabase grants everything to `anon` and `authenticated` by default; the foundation revokes it), so every new table needs explicit grants.
- `supabase/tests/` runs the migrations in PGlite with a shim for Supabase roles and `auth`; add your access-rule tests there in the same style, and also run them against local Supabase once Docker is available.
- The seed comes from `scripts/seed.ts`; extend it there and run `npm run seed`.
- The brain's schema (`"/Users/odin/Git/Caladan Brain /supabase/schema.sql"`, read only) shows the house style for the change log, undo that refuses when the row changed since, and bot keys stored as SHA-256 hashes checked inside `security definer` functions. Follow the pattern; do not copy brain data or keys.
- Supabase specifics verified in `docs/RESEARCH.md`: helper functions in a private schema, cron calling functions through pg_net with a sweep for unclaimed jobs, new-style keys.

## Build

1. Remaining tables: `schedule`, `objective_health`, `baselines`, `links`, `brain_links`, `comments`, `field_defs`, `views`, `change_sets`, `changes`, `policy`, `jobs`, `agent_runs`, `captures`, `bot_keys`, `settings`, `time_off`.
2. Helpers in `private`: `me()`, `is_founder()`, `my_spaces()`. Access rules per the table in DATA-MODEL. `visible_stubs()` for redacted dependencies.
3. Audit triggers writing `changes` with actor and `change_set_id` (from a transaction setting). Archive instead of delete; a trigger refuses hard deletes on `items`.
4. `deps` guard: no self-links, no cycles (recursive check), both ends visible to the writer.
5. `propose`, `apply_change_set`, `reject_change_set`, `undo_change_set`, with operation classing and the `policy` lookup exactly as specified. Temporary ids resolved in order. Partial apply drops dependants of rejected operations and returns which.
6. Bot API: `mentat_start`, `mentat_list`, `mentat_get`, `mentat_propose`, `mentat_capture`, `mentat_brief`, `mentat_manual`. Key check, scopes, `acts_for`. Responses small: chosen fields, short labels.
7. Queue: trigger on `jobs` insert posting to the function URL through pg_net; a one-minute cron sweep; `claim_job()` using `for update skip locked`. A trigger on `items` and `deps` changes that queues one debounced `resched` job.
8. Seed additions: a few change sets in each status, default `policy` rows, one bot key for tests (value in the test file only, never a real key).

## Done

- `npx supabase db reset` applies cleanly from empty.
- Tests in `supabase/tests/` (pgTAP, or a Node runner against local Supabase) that sign in as founder, member in `tech`, member in no space, and guest, and prove:
  - a member cannot read or write founders-only items, `brain_links`, `policy`, `bot_keys`, other spaces, or change sets marked `used_brain`;
  - a member sees a stub, and only a stub, for a private item their task depends on;
  - `apply` then `undo` returns every row to its previous value; undo refuses after a later edit;
  - partial apply behaves as specified; a cycle is rejected; a hard delete is refused;
  - every bot function rejects a bad key and respects scopes; `brain.step` cannot be auto-applied.
- Generated TypeScript types for the schema are written to `packages/shared` only if the integrating session agrees; otherwise report the command to produce them.

## Report

Migration files in order, the test list with pass or fail output, any place where DATA-MODEL.md was ambiguous or wrong and what you chose, anything unverified.

## Limits

Local database only. Never `db push`. Do not edit `web/`, `packages/engine`, or `packages/shared` (report needed contract changes instead). No commits.
