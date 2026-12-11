# Mentat: data model

> **Superseded in part (25 Nov 2026).** The founders decided that work lives in the brain's own database as a "work zone", with Mentat as its window. Where this file says Mentat has a separate Supabase project, or describes a sync, mirror or `brain-sync`, read [WORK-ZONE.md](WORK-ZONE.md) instead. The rest (principles, views, engine, agents) stands.

Postgres in Mentat's own Supabase project. Tables in `public`, helper functions in `private`. Every table has row level security on. This file and `packages/shared` are the contract; change them together, through the integrating session.

## Tables

### People and access

**`members`**: `user_id` (auth user, null until first sign-in), `email`, `name`, `role` (`founder` | `member` | `guest`), `brain_identity` (`eugenio` | `alex` | null; founders only), `capacity` (share of a working day available for planned work, 0 to 1; default 0.6 for founders, 0.8 for members), `workdays` (default Mon to Fri), `colour`, `active`.

**`time_off`**: `member_id`, `from_day`, `to_day`, `note`.

**`spaces`**: `id`, `key`, `name`, `founders_only` (bool). A space is an access boundary, not a container with its own columns. Start with `company` (founders only) and `tech`.

**`space_members`**: `space_id`, `member_id`.

**`workstreams`**: `id`, `name`, `colour`. A label for "which line of effort" (Customers, Raise, Product, Hiring, Operations). Not an access boundary.

### Work

**`items`**: the one table for everything that can be planned.

| Column | Notes |
| --- | --- |
| `id` uuid, `key` text | `key` is `MNT-<n>` from a sequence, stable, shown to people and used in branch names |
| `kind` | `objective` (an outcome with a target date), `milestone` (a checkpoint, no duration), `task` (work) |
| `parent_id` | Any depth. A task with children is a summary: its dates span its children. |
| `space_id`, `workstream_id` | |
| `founders_only` bool | Hides one item inside a shared space |
| `title`, `description` (markdown) | |
| `status` | `backlog`, `todo`, `doing`, `waiting`, `blocked`, `done`, `dropped`. Fixed list; changing it means changing this file, the shared types and the app together. |
| `priority` | 0 none, 1 urgent, 2 high, 3 normal, 4 low |
| `assignee_id` | A member, or null |
| `estimate_days` numeric | Effort in working days for a leaf task. Null is allowed and flagged. |
| `progress` | 0 to 100, optional; used for remaining work on `doing` tasks |
| `due_on`, `due_kind` | The date wanted, and whether it is `hard` (promised outside) or `soft` (a target) |
| `not_before` | Earliest allowed start |
| `pinned_start`, `pinned_end` | Fixed by a person; the engine will not move it (a booked meeting, a trade show) |
| `waiting_on` text | Who or what, when `status` is `waiting` or `blocked` |
| `started_on`, `finished_on` | Actuals, set when status changes |
| `rank` text | Fractional index for manual order |
| `source` | `manual`, `agent`, `brain`, `granola`, `grok`, `claude`, `github`, `drive` |
| `source_ref` jsonb | Where it came from (meeting id and title, capture id). Never brain ids. |
| `fields` jsonb | Custom fields, defined in `field_defs` |
| `created_by`, `created_at`, `updated_at`, `archived_at` | Archived, never deleted |

**`deps`**: `from_id`, `to_id`, `lag_days` (default 0). Finish-to-start only: `to` cannot start until `from` ends plus lag. A function rejects cycles and self-links.

**`schedule`**: one row per item, written only by the `resched` function: `start_day`, `end_day`, `late_start`, `late_end`, `slack_days`, `critical` (bool), `state` (`ok`, `at_risk`, `late`, `unschedulable`), `reasons` jsonb, `run_id`, `computed_at`. Kept apart from `items` so re-planning never floods the audit log.

**`objective_health`**: one row per objective per run: `projected_end`, `margin_days`, `state`, `critical_path` (item ids). The history draws the "projected date over time" line.

**`baselines`**: `id`, `name`, `objective_id` (optional), `taken_at`, `taken_by`, `days` jsonb (`{item_id: [start, end]}`). Taken automatically when a plan is accepted; "slip against plan" is measured from it.

**`links`**: `item_id`, `type` (`url`, `github_issue`, `github_pr`, `github_branch`, `drive_file`, `granola_note`), `ref`, `url`, `title`, `state` (for example a pull request's `open` / `merged`). Visible with the item.

**`brain_links`**: `item_id`, `doc` (`collection/id`), `role` (`mirror` when the brain is master of this step, `about` when the item merely concerns that record), `step_key`. Founders only, always.

**`comments`**: `item_id`, `author` (member id or agent name), `body` (markdown), `kind` (`comment`, `update`, `system`).

**`field_defs`**: `key`, `label`, `type` (`text`, `number`, `date`, `select`, `person`, `url`), `options`, `space_id` (null = everywhere).

**`views`**: `id`, `name`, `owner_id`, `shared`, `layout` (`list`, `board`, `timeline`, `today`), `filter`, `group_by`, `sort`, `columns`. A view is a saved question over `items`.

### Change control

**`change_sets`**: `id`, `title`, `rationale`, `author` (member id, bot name or agent name), `on_behalf_of` (member), `origin` (`command`, `planner`, `intake`, `fix`, `pulse`, `bot`, `drag`, `brain_sync`), `origin_ref`, `ops` jsonb, `status` (`proposed`, `applied`, `partly_applied`, `rejected`, `undone`, `expired`), `scenario` (bool: never auto-apply, exists to be compared), `used_brain` (bool), `impact` jsonb (the engine's diff summary), `decided_by`, `decided_at`.

**`changes`**: the audit log, one row per row written: `n`, `at`, `actor`, `table_name`, `row_id`, `op`, `before`, `after`, `change_set_id`. Filled by triggers. Undo of a change set replays `before` values, and refuses if a later change touched the same rows (the brain's rule).

**`policy`**: one row per operation class: `class`, `mode` (`auto` | `ask`), `updated_by`. Founders edit it in Settings.

### Machinery

**`jobs`**: `id`, `kind` (`agent`, `resched`, `brain_sync`, `hook`), `payload`, `status` (`queued`, `running`, `done`, `failed`), `attempts`, `claimed_at`, `error`.

**`agent_runs`**: `id`, `job_id`, `agent`, `asked_by`, `input`, `status`, `steps` jsonb (progress lines the app streams), `change_set_id`, `answer` (markdown, when the result is words, not changes), `model`, `tokens_in`, `tokens_out`, `cost_usd`, `started_at`, `finished_at`, `error`.

**`captures`**: raw input waiting for intake: `id`, `by`, `text`, `source`, `source_ref`, `status`.

**`bot_keys`**: `name`, `key_hash` (SHA-256), `scopes` (`read`, `propose`, `capture`), `acts_for` (member, for bots tied to one founder).

**`settings`**: single row: holidays, default buffer, pulse hour, model choices.

## Operations: the one way to change work

A change set's `ops` is an ordered array. Validators live in `packages/shared`. Temporary ids (`tmp_1`) let later operations refer to items created earlier in the same set.

| Operation | Fields | Class |
| --- | --- | --- |
| `item.create` | `tmp`, `kind`, `title`, `parent`, plus any item column | `create` (or `create_for_self` when assignee is the requester and status is `backlog` or `todo`) |
| `item.update` | `id`, `set` | `edit`; `set_hard_date` if it touches `due_on` on a `hard` item or an objective; `assign_other` if it assigns someone else; `close` if it sets `done` or `dropped` |
| `item.move` | `id`, `parent`, `after` | `edit` |
| `item.archive` | `id` | `archive` |
| `dep.add`, `dep.remove` | `from`, `to`, `lag_days` | `edit` |
| `comment.add` | `item`, `body` | `comment` |
| `link.add` | `item`, `type`, `ref`, `url`, `title` | `comment` |
| `brain.step` | `item`, `change` (`done`, `dropped`, or a new date) | `brain_write` |

Each operation may carry a one-line `why`. Default policy: `create_for_self` and `comment` are `auto`; everything else is `ask`. `brain_write` can never be `auto` for a bot or agent; only a founder's own click performs it.

SQL functions (run as the caller, so access rules apply):

- `propose(change_set)` returns the id, and applies at once any operations the policy allows.
- `apply_change_set(id, op_indexes default all)` applies in one transaction; partial acceptance drops operations that depended on rejected ones and says which.
- `reject_change_set(id, reason)`.
- `undo_change_set(id)`.

Direct edits in the app (a person typing in a cell) write rows directly under access rules and are logged by the same audit triggers; they do not need a change set. Multi-row actions by a person (a drag that moves a target date, a bulk edit) are written as an already-applied change set so they undo as one.

## Access rules

Helper functions in `private`: `me()` (member row), `is_founder()`, `my_spaces()`.

| Table | Read | Write |
| --- | --- | --- |
| `items`, `deps`, `schedule`, `links`, `comments` | Founder: all. Member: item's space in `my_spaces()` and space not `founders_only` and item not `founders_only`. | Same rule; guests comment only |
| `brain_links`, `policy`, `bot_keys`, `settings`, `agent_runs.input` | Founders | Founders |
| `change_sets` | Author, `on_behalf_of`, or founder; a member only if every item touched is visible to them and `used_brain` is false | Via the functions above |
| `changes` | Founders; members see changes to rows they can see | Triggers only |
| `members` | Everyone signed in sees name, colour, role; email and capacity to founders and self | Founders |

A member's task may depend on an item they cannot see. `visible_stubs()` returns, for such items only, `id`, `kind`, `start_day`, `end_day` and the title "Private item", so their timeline and the engine still work.

Tests in `supabase/tests/` sign in as a founder, a member and a guest, and attempt every read and write that should fail. They are part of done for any change to this file.

## Bot API

Same shape as the brain, so Grok needs nothing new: `POST {MENTAT_URL}/rest/v1/rpc/{function}` with the publishable key in `apikey` and `{"key": "<bot key>", ...}` in the body.

| Function | Returns or does |
| --- | --- |
| `mentat_start` | Objectives with health and margin, counts by status for the bot's founder, proposals waiting, what changed since last call. Small; call first. |
| `mentat_list` | Items by filter (`assignee`, `status`, `objective`, `due_before`, `q`), chosen fields only |
| `mentat_get` | One item with its children, dependencies, links and schedule |
| `mentat_propose` | Takes `title`, `rationale`, `ops`, `source`; creates a change set under the bot's name; returns what was applied and what waits |
| `mentat_capture` | Takes free text and a source; queues intake; returns the capture id. The cheapest way for a bot to hand over meeting notes. |
| `mentat_brief` | For one person: what is due, what is at risk, what is waiting on them, in at most twelve lines |

The manual bots read is `docs/BOTS.md`, written in the bridge brief, served from the app's public path and from `mentat_manual()` so it works whether or not the repository is public.

## Streams

Added 11 Dec 2026. Two kinds of work must never mix in a view:

| Stream | What it holds | Where it comes from |
| --- | --- | --- |
| `build` | The product build plan: tasks agents carry out, and the founder's own tasks and approvals for it | The foundations plan seed (`docs/briefs/40-foundations-plan.md`) |
| `company` | Everything else a person does: mail, partners, raise, hiring, legal, promises | The brain, meetings, people |

- The stream is the custom field `fields.stream` (`build` or `company`). An item without one takes its nearest ancestor's; an item with none anywhere is `company`. So one field on an objective puts its whole tree in a stream, and everything mirrored from the brain is `company` without being touched. Code: `streamOf` in `packages/shared/src/stream.ts`.
- `fields.owner_key` = `agent` marks work an agent carries out rather than a person (`isAgentOwned`). Agents are not members.
- The scope bar (stream, and whose work: everyone, mine, agents, or one person) filters what Today, Work, Board and Roadmap show (`web/src/lib/scope.ts`). It never changes the schedule: dates are always computed from the whole workspace.
- A bot that starts work on its own (the build orchestrator) may only ever be given `build` items. That rule belongs in the bot door (`work_list` with a stream argument) when it is built; until then nothing starts work from Mentat.
