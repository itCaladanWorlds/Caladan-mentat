# Mentat: architecture

> **Superseded in part (25 Nov 2026).** The founders decided that work lives in the brain's own database as a "work zone", with Mentat as its window. Where this file says Mentat has a separate Supabase project, or describes a sync, mirror or `brain-sync`, read [WORK-ZONE.md](WORK-ZONE.md) instead. The rest (principles, views, engine, agents) stands.

## Shape

```
  Founders, team                     Bots: Grok, Grok (Alex), Claude
        |  sign-in (email link)            |  HTTPS, bot key
        v                                  v
  +-------------+   supabase-js    +------------------------------------+
  | Web app     | <--------------> | Mentat Supabase project            |
  | React SPA   |   Realtime       |  Postgres: items, deps, change     |
  | engine in a |                  |    sets, schedule, audit (RLS)     |
  | web worker  |                  |  RPC: apply/undo for people,       |
  +-------------+                  |    mentat_* for bots               |
                                   |  Edge Functions:                   |
                                   |    agent   (planner, command,      |
                                   |             intake, fix, pulse)    |
                                   |    resched (engine, authoritative) |
                                   |    brain-sync, hooks (granola,     |
                                   |             github, drive)         |
                                   |  pg_cron + jobs table              |
                                   +---------+--------------+-----------+
                                             |              |
                              bot key        |              |  API key
                              "mentat"       v              v
                                   +----------------+   Claude API
                                   | Caladan brain  |
                                   | (other project)|
                                   +----------------+
```

Two rules hold the design together:

- **The browser never talks to the brain or to an LLM.** Both go through Edge Functions, which check who is asking.
- **One engine, two places.** The same TypeScript package schedules in the browser (instant previews) and in the `resched` function (the stored schedule everyone reads).

## Components

| Part | Where | Job |
| --- | --- | --- |
| Web app | `web/` | Views, editing, previews. Holds the whole workspace in memory; edits are optimistic. |
| Engine | `packages/engine/` | Pure functions: `schedule()` and `diff()`. No I/O, no dates from the clock. See [SCHEDULER.md](SCHEDULER.md). |
| Shared | `packages/shared/` | Types and validators for items, operations, change sets. The contract between every part. |
| Database | `supabase/migrations/` | Tables, access rules, SQL functions for applying change sets, the bot API. See [DATA-MODEL.md](DATA-MODEL.md). |
| Functions | `supabase/functions/` | Agents, authoritative rescheduling, brain sync, inbound webhooks. See [AI.md](AI.md), [BRAIN.md](BRAIN.md). |

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| App | React 19, TypeScript, Vite | Routing, state and heavy interaction; workspace guide default for apps |
| Data in the app | TanStack Query + supabase-js, Zustand for view state | Standard, small |
| Routing | Hash routing (TanStack Router or React Router) | Static hosting with no server fallback; sign-in uses PKCE and a code, so it does not fight the hash |
| Styling | Tailwind 4 with the control room's tokens as CSS variables; shadcn on Base UI for primitives | Fast to build, accessible, restyled to our tokens |
| Drag and drop | pragmatic-drag-and-drop | Stable; dnd-kit's new package is pre-1.0 |
| Command palette | cmdk | Still the default |
| Timeline | Custom SVG with d3-scale | Ghost bars (two schedules compared) are paid-only in SVAR and DHTMLX; custom gives full control of the look |
| Rich text | Markdown in a plain editor first; Tiptap only if needed | Agents read and write markdown |
| Dates | `YYYY-MM-DD` strings, date-fns | Scheduling is in whole days; no time zones in the engine |
| Backend | Supabase: Postgres, Auth, RLS, Realtime, Edge Functions (Deno), pg_cron, pg_net | Same family as the brain; no servers to run |
| LLM | Claude API via `@anthropic-ai/sdk`, plain tool loop | The Agent SDK needs a subprocess; Edge Functions cannot spawn one |
| Tests | Vitest (engine, shared, web), pgTAP or PGlite (database), Playwright (end to end) | |

Versions are checked at install time, not copied from this table.

## Repository layout

```
CLAUDE.md, README.md, .env.example
docs/                 the plan; briefs/ has one file per workstream
packages/shared/      types, validators (owner: integrating session)
packages/engine/      scheduler (owner: engine brief)
supabase/migrations/  schema (owner: database brief)
supabase/functions/   agent/, resched/, brain-sync/, hooks/ (owners: AI and bridge briefs)
supabase/tests/       access-rule and function tests
web/                  the app (owner: web briefs)
scripts/              one-off tools (seed, import)
```

npm workspaces at the root. Deno functions import `packages/engine` and `packages/shared` by relative path, so both packages use only standard TypeScript with no Node-only APIs.

## How a change flows

**A person edits a task.** The app updates its copy at once, writes the row, the audit trigger logs it. A trigger queues a `resched` job. `resched` loads the graph, runs the engine, writes the `schedule` table. Realtime pushes the new schedule to every open app.

**A person drags an objective's date.** The app runs the engine in a web worker on every frame of the drag, shows ghost bars and a "what changes" panel. Nothing is saved until release and confirm, which writes one change set.

**An agent proposes.** A row in `jobs` (from the app, a bot, a webhook or cron) is picked up by the `agent` function. It answers 202 at once and continues in the background, writing progress to `agent_runs`. It ends by inserting a change set. The policy decides: apply now, or wait in Today for a person. The app follows progress through Realtime.

**A bot calls.** Grok or Claude POSTs to `rpc/mentat_*` with its key, exactly as it calls the brain. Writes become change sets under the bot's name.

## Security model

| Who | Signs in with | Can reach |
| --- | --- | --- |
| Founder | Email link, Mentat project | Everything in Mentat, including brain-mirrored items; the brain lane through the `brain-sync` function |
| Member | Email link, Mentat project, invited | Items in their spaces that are not marked founders-only; redacted stubs of private items they depend on |
| Guest (later) | Same | One space, read and comment |
| Bot | Key in the request body, hash stored | What its scopes allow; every write logged under its name |
| Agent (server) | Secret key inside Edge Functions | Acts as the person who asked, with that person's access, never more |

- Sign-ups are off. Founders invite by email. `signInWithOtp` is always called with `shouldCreateUser: false`.
- Roles live in a `members` table read by `security definer` helper functions in a private schema; access rules call the helpers. A role change takes effect at once.
- The brain's keys exist only as Edge Function secrets. Brain record ids and anything derived from brain content sit in founders-only tables and columns.
- Edge Functions called by cron or webhooks have `verify_jwt` off and check a secret or signature in code. Functions called by the app forward the user's token and use a user-scoped client so access rules apply.
- The built app is public static files. Nothing in it is secret.

## Hosting and environments

- **Local**: Supabase CLI with Docker, seeded with invented data. All building and testing happens here.
- **Hosted**: one Supabase project for Mentat (Pro). Migrations reach it with `supabase db push`, run by a person or on request, never by an agent on its own.
- **App**: static build deployed by GitHub Actions to Pages (or Cloudflare Pages). Not set up until Phase 3.

## Limits we designed around

- Edge Functions: 400 s wall clock on Pro, 2 s CPU per request (waiting on the LLM does not count), 256 MB. Agent loops fit; the engine must stay fast (target: 2,000 items in under 50 ms).
- pg_net is fire-and-forget, so every queued job is also swept by a one-minute cron that re-dispatches anything unclaimed. Jobs are claimed with `for update skip locked`.
- Realtime: Postgres Changes is enough at this size. Move to broadcast-from-database only if it becomes a problem.
