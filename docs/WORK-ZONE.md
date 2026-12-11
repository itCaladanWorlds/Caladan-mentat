# The work zone: work as part of the brain

Decided by the founders on 25 November 2026 (see [REVIEW-2026-11-25.md](REVIEW-2026-11-25.md), section 4). This replaces the separate-database design in the first version of `PLAN.md`, `ARCHITECTURE.md` and `BRAIN.md`, and the snapshot, layer and write-back in today's app.

## The rule

**One database. Everyone and everything reads and writes the same rows.** There is nothing to sync, so nothing can drift: when Grok closes a step, Mentat shows it because it is the same row; when a founder ticks a task in Mentat, Grok sees it on its next question.

- **Knowledge zone** (`public.docs`, as today): people, organisations, signals, touchpoints, decisions, goals, promises as facts. Founders only. Written by intake and bots, never by hand.
- **Work zone** (schema `work`, new): objectives, milestones, tasks and steps, what waits for what, the schedule, proposals. Visible by space. Written by people through Mentat, and by bots and agents through the same functions.
- **Links** join the two: a work item points at the knowledge records it concerns.

## Tables (schema `work`)

Column detail is in [DATA-MODEL.md](DATA-MODEL.md); what differs from it is stated here.

| Table | Notes |
| --- | --- |
| `people` | Everyone who can sign in to Mentat: `id`, `email`, `name`, `role` (`founder`, `member`, `guest`), `brain_identity` (`eugenio`, `alex`, or null), `capacity`, `workdays`, `colour`, `active`. Founders here must also be in `public.members`; nobody else ever is. |
| `spaces`, `space_people` | Access boundaries. Start: `company` (founders only) and `tech`. |
| `workstreams` | Labels. |
| `items` | As DATA-MODEL. `id` uuid, `key` `MNT-<n>` from one sequence in the database, so a key means the same thing for everyone. `source` adds `brain` for items born from a knowledge record's step. |
| `item_links` | `item_id`, `doc` (`collection/id` in the knowledge zone), `role`: `about` (the person, organisation, deal or investor a step is with), `promise` (the commitment record), `goal`, `roadmap`, `event` (the email or meeting it came from). Founders only. |
| `deps` | As DATA-MODEL, with a cycle check. |
| `comments`, `change_sets`, `policy` | As DATA-MODEL. |
| `changes` | Audit log for the work zone, by trigger: who, which row, before, after, change set. `brain_changes` also returns these, as `items/<key>`. |
| `schedule`, `objective_health` | Written by the scheduler only. |

Nothing is deleted: items are archived; a trigger refuses deletes on `items`.

## Steps and promises become rows

Today a next step is a field (`next`) copied onto each record it concerns, and a promise is a `commitments` record. From this migration on:

- **Each step is one row in `work.items`**, linked (`about`) to every record it concerns. Each open promise is one row with a hard date, linked (`promise`) to its `commitments` record, which keeps the facts (who promised whom, source).
- **Backfill.** One item per distinct step, merged exactly as `brain_todo` merges today (`public.step_key(date, action)` across people, organisations, deals, investors and promises), covering every open step, dated or not. Owner from `who` through `people.brain_identity`. All in space `company`.
- **Goals and roadmap themes.** Each goal that is not done gets an objective item linked `goal`; each roadmap theme a task or objective linked `roadmap`. The goal's number, target and status stay in the knowledge record.

### `next` stays readable, as a mirror

Grok, the control room and `brain_todo` all read `next` on records and `status`/`due`/`what` on promises. They keep working unchanged:

- **Reading.** `next` on a record is a mirror of the earliest open item linked `about` to it (or its most recently closed one if none is open): `{date, action, who, kind, status, itemId, doneAt…}`. A trigger on `work.items` and `work.item_links` rewrites it, in the same transaction. A promise's `status`, `due` and `what` mirror its item the same way.
- **Writing.** One trigger on `public.docs` catches every writer (`brain_put`, `brain_step`, the control room's `doc_merge`, undo) and turns a change to `next` (or a promise's `status`/`due`/`what`) into a change to the item:
  - same step (same `itemId`, or the same `step_key` as before) with a new status, date, action or owner → update the item;
  - a different step → a new item linked to that record; the old item loses its link to this record, and is dropped with the note "replaced" if no record links to it any more;
  - `next` removed or emptied → the item loses its link to this record, as above.
- The mirror writer marks its own writes (a transaction setting) so the two triggers never loop.

So existing callers need no change, and there is still exactly one place a step lives. The mirror is transitional: when the control room and `brain_todo` read items directly, `next` is removed.

## Access

- Knowledge zone: unchanged. `public.docs` policies still require `public.members`. A team member's sign-in is not in that table and gets no rows from any knowledge table or function.
- Work zone: `work.me()`, `work.is_founder()`, `work.my_spaces()` as in the foundation migration. Founders see everything. Members see items in their non-founders-only spaces that are not marked founders-only. `item_links`, `policy` and anything derived from the knowledge zone are founders only.
- `public.writer()` learns to name a signed-in person from `work.people`, so the logs say who.
- Tests sign in as founder, member, guest, a stranger and anonymous and try every table and function in both zones.

## What bots call

Unchanged for now: `brain_start`, `brain_todo`, `brain_search`, `brain_get`, `brain_put`, `brain_step`. Added later (review, block F): `work_start`, `work_list`, `work_get`, `work_capture`, `work_propose`, with a key per person per bot.

## Status

**25 Nov 2026:** step 1 is written and tested, not yet run on the live brain. `patch-7-work-zone.sql` and `test/test7.mjs` are in the brain's `supabase/` folder; the test builds an in-memory copy of the brain from the schema, patches 1 to 6 and the 18 November export, and passes 119 checks (re-run independently). On that data: 69 items from 79 records' steps, 9 of them shared across records, 2 goal objectives, 8 roadmap items; `brain_todo` returns the same lists before and after. Not verifiable in the in-memory copy, so still to check on a real Supabase: the `work` schema exposed through the API, live updates respecting access rules, real sign-in, and default grants on a new schema. Rehearse on a staging project before the live run.

Known edges, accepted for now: steps with the same date and the same first 40 letters merge into one item (as `brain_todo` already does); the backfill writes each affected record once, so Grok's undo of its own earlier change to those records will refuse; a promise's `who` is not mirrored; members can see teammates' email and capacity.

## Order of work

1. **The migration** (`patch-7-work-zone.sql` in the brain's `supabase/` folder, tested on a local copy of the brain, run by a founder). Tables, access rules, audit, backfill, the two mirror triggers.
2. **Mentat reads and writes the work zone** directly with sign-in and live updates; the snapshot, the browser layer, `brainLink` and the dev-server brain endpoints are deleted.
3. **Change sets in one transaction**; Ask Mentat's proposals and the policy stored in the database.
4. **`brain_todo` and the control room read items directly**; the `next` mirror is removed.
5. The event list and the background agents: [STATION.md](STATION.md). Then the bot door and the real scheduler: review blocks D and F.

## What a founder must do

- Run the migration in the Supabase SQL editor after reading the test output.
- In the Supabase dashboard, add `work` to the API's exposed schemas.
- Turn sign-ups off; add team members to `work.people` only.
- Decide on a staging project so later migrations can be rehearsed against a real Supabase, not only the in-process copy.
