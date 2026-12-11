# Mentat and the Caladan brain

> **Superseded in part (25 Nov 2026).** The founders decided that work lives in the brain's own database as a "work zone", with Mentat as its window. Where this file says Mentat has a separate Supabase project, or describes a sync, mirror or `brain-sync`, read [WORK-ZONE.md](WORK-ZONE.md) instead. The rest (principles, views, engine, agents) stands.

The brain's own manual is `control-room/GROK.md` in `"/Users/odin/Git/Caladan Brain /"`. This file does not repeat it. It records what was found on review (25 Nov 2026), what could be better, and exactly how Mentat connects.

## How the brain works today

- **Storage.** One Postgres table, `docs (collection, id, data jsonb, version)`, in a Supabase project. Collections: `nodes` (people and organisations), `edges`, `goals`, `pirs`, `theses`, `opportunities`, `raise`, `commitments`, `decisions`, `needs`, `roadmap`, `signals`, `valuations`, `research`, `findings`, `status`, `activity`, `settings`.
- **Safety.** Every write is versioned and logged in `changes` with before and after; deletes are refused by a trigger; any change can be undone.
- **People.** Only two emails in `members` can sign in to the control room; access rules check that table.
- **Bots.** Grok (one per founder) and Claude call `brain_*` SQL functions over HTTPS with a key whose hash is stored. Functions: `brain_start`, `brain_todo`, `brain_search`, `brain_list`, `brain_get`, `brain_put`, `brain_step`, `brain_changes`, `brain_undo`.
- **Routines.** Grok's email and calendar triage (woken by events), and a Saturday upkeep. Briefs are on request.
- **Control room.** A static page on GitHub Pages, plain JavaScript, mostly read-only: goals, needs doing, two pipeline boards, the network map, product and market.
- **Work in the brain.** One `next` step per person, organisation and pipeline card; `commitments` (promises); `decisions` (proposed until confirmed). `brain_todo` merges them into one due list.

## What could be better

Ordered by how much it matters to Mentat. None of these is done by this project unless marked.

**Needed for Mentat (done in the bridge brief, as patch files for a founder to run):**

1. **A bot identity for Mentat.** A `mentat` row in `bot_keys`, so its reads and writes are attributable. Same pattern as `patch-5-alex-key.sql`.
2. **All open steps, not only due ones.** `brain_todo` returns steps dated today or earlier. Planning needs future ones too. A new `brain_steps(key)` returns every open step and open promise with its date, owner, goal and `docs`, merged by the same key as `brain_todo`.

**Worth doing soon:**

3. **Steps are stored up to four times and matched by a fuzzy key** (date plus the first 40 letters of the action). Reword one copy and it becomes two steps. This is the weakest joint in the brain and the reason a task table exists. See "Longer term".
4. **The to-do rules live twice**, in the page's JavaScript and in `brain_todo`. It is documented as deliberate, but the page could call a founder-signed version of the same SQL function and there would be one implementation. Worth doing when either side next changes.
5. **Status words are enforced only by prose.** `brain_put` accepts any value. With a fourth writer arriving, a small check in `brain_put` (known `status` and `stage` words per collection, date shape) would turn drift into an error.
6. **Ingestion depends on a chat app being awake.** If Grok's routine does not fire, a meeting never reaches the brain. Granola now has a public API and webhooks; a server-side intake (Mentat builds one) removes the dependence for tasks, and the same pattern could feed the brain.
7. **The goals looked stale in the 18 November export**: two goals, both dated in the past, `current` empty, `status` unknown. Everything in the brain ranks by distance to a goal, so the ranking is only as good as these. Check the live values; Mentat's first use should be entering current objectives.
8. **The product roadmap is eight themes, all `idea`, no owner or quarter.** Mentat is where these become dated plans; each Mentat objective for product links back to its `roadmap` id so needs stay traceable.

**Minor:**

9. Sign-up is probably open at the auth layer (anyone can request a link and become a user who can see nothing). Harmless given the access rules, but turning sign-ups off removes noise.
10. `brain_search` scans every record as text. Fine at today's size; add a trigram index if it slows.
11. `changes` stores the whole record before and after each write. People with long touchpoint lists make large rows. Watch the size; prune or compress old entries after a year.
12. Keys sit in plain text in `GROK-SETUP.md`. Known and flagged in the brain's `CLAUDE.md`; a password manager would be better.

## The bridge

**Status (25 Nov 2026):** running in the local preview. The founders asked that Mentat and the brain be one source of truth with no discrepancy, so: the dev server re-reads the brain every 2 minutes and after every write; steps and promises write through with `brain_step` on every record holding them (under Claude's key until the `mentat` key exists); goals, deals, investors and roadmap themes are read-only in Mentat; on every refresh the brain's title, status, date and owner win. Mentat's own details (effort, order, links, steps, notes) still live only in the browser until Mentat's database runs, which is the one remaining gap: Eugenio's and Alex's Mentat-only details are not shared yet. `brain-sync` below is the server version of the same rules.

### Ownership: one home per fact

| Fact | Master | Mentat's part |
| --- | --- | --- |
| People, organisations, relationships, touchpoints | Brain | Links only (`brain_links`, founders-only) |
| Goals (the company's few numbered goals) | Brain | An objective may link to a goal; founders see its number beside the objective |
| A relationship's next step; a promise | Brain | Mirrored as a founders-only task. Title, date, owner and done-ness are the brain's; changing them in Mentat writes through `brain_step` first. Estimate, dependencies, parent and priority are Mentat's. |
| Decisions | Brain | Linked from the items they affect |
| Product needs and roadmap themes | Brain | Objectives link to `roadmap` ids |
| Objectives, milestones, tasks, dependencies, schedule | Mentat | The brain does not hold them |

### `brain-sync` (Edge Function, no model)

Runs every ten minutes and on demand.

1. Call `brain_steps` as bot `mentat`.
2. For each step: find the task with that `step_key` in `brain_links`. Create it if missing (space `company`, founders-only, `source: brain`, assignee from the step's owner through `members.brain_identity`, `due_on` from the step's date, `due_kind: soft`; promises are `hard`).
3. If the brain's title, date or owner differs from the mirror, update the mirror. The brain wins on its fields.
4. Mirrors whose step is gone or closed in the brain are set to `done` or `dropped` to match.
5. Write the result to `jobs` and a `brain_sync` change set when anything changed, so it shows in the activity feed and can be inspected.

Write-through, when a founder acts on a mirror in Mentat: mark done, drop, or move the date calls `brain_step` with the stored `docs` first; only on success does the mirror change. A failure shows as "the brain did not accept this" with the reason, and nothing changes. This is the `brain.step` operation, and only a founder's own action may perform it.

Promoting: a founder can turn a mirror into real work (add subtasks, an estimate, dependencies). It stays a mirror; closing it still closes the brain's step.

A full reconcile happens every run (the list is a few hundred rows at most), so the two cannot drift for longer than ten minutes.

### What members see

Nothing from the brain. Mirrors are founders-only. An item a founder wrote for the team that concerns a brain record keeps its link in `brain_links`, which members cannot read.

## Grok and Claude

Both already know how to POST to a Supabase function with a key. Mentat's bot API has the same shape ([DATA-MODEL.md](DATA-MODEL.md), "Bot API").

- Each bot gets its own key and name (`grok`, `grok_alex`, `claude`), tied to its founder through `bot_keys.acts_for`.
- `docs/BOTS.md` is the manual: under 80 lines, in the style of `GROK.md`. A short pointer to it is added to `GROK.md` section 4 so there is one place bots learn the routine: after a meeting or a chat that produces work, write facts to the brain as now, and send the action items to Mentat with `mentat_capture`. A founder's question about plans or workload is answered from `mentat_start` and `mentat_brief`.
- The division: relationship facts and promises go to the brain; work to be done goes to Mentat. Grok does not write the same step to both, because `brain-sync` carries brain steps across.
- Changes to `GROK.md` follow the control room's rules (code and docs in one commit, a founder pushes).

## Granola

Two routes, both ending in `captures`:

1. **Now, through Grok.** Grok already reads Granola after meetings. It adds one call: `mentat_capture` with the meeting title, date, and the action items.
2. **Later, direct.** Granola's public API (`public-api.granola.ai/v1`, bearer key) and webhooks (`note.generated`). A `hooks/granola` function verifies the signature, fetches the note, and inserts a capture. A cron poll every 30 minutes catches missed webhooks. Needs a Business plan and an API key; confirm both before building. Granola's MCP server needs a person to sign in, so it is not usable for unattended jobs.

Only the note's summary and action items are stored, never the transcript.

## GitHub (later)

- A `hooks/github` function receives issue, pull request and push events.
- A branch or pull request whose name or title contains an item key (`MNT-123`) is linked to that item. Opening the pull request moves the task to `doing`; merging proposes `done`.
- Tasks can be created from issues in chosen repositories, and the reverse.
- Further on: assign a task to a coding agent (a cloud Claude Code session started with the task as its brief), which opens a pull request linked back to the task. The task's owner stays a person.

## Google Drive (later)

- Attach Drive files to items as `links`; show title, type and last-edited.
- Watch chosen folders: a new or heavily edited document becomes a capture ("Technical deck v3 edited by Alex") that intake may attach to a task.
- Agents draft a document from a task (a brief, an agenda, a one-pager) and attach it. Drafts only; sharing stays a person's action.
- Access by a Google service account or a founder's OAuth grant, held as a function secret.

## Longer term: where steps should live

Once Mentat has proved itself, the cleaner design is for every step to live once, in Mentat, linked to the brain records it concerns, with the brain's `next` becoming a pointer. That would remove the fuzzy matching and the four copies. It changes `GROK.md`, `brain_todo`, `brain_step` and the control room's "Needs doing" panel together, so it is a project of its own, to be decided after a month of real use.
