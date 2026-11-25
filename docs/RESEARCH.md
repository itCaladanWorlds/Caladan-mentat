# Mentat: research notes

Gathered 24 to 25 November 2026. **[V]** = read on an official page or the npm registry that day. **[R]** = recollection or a third-party source, not checked. Most product claims come from search-result text, not full page reads; vendor comparison pages are biased. Verify anything marked [R] before relying on it.

## Our own Monday account

One workspace, one real board ("Caladan — Company Execution"), 37 items, last edited mid-October 2026.

- Groups: Completed, Ongoing, Backlog, Upcoming, and an untitled group holding seven workstream headings (design partner, LOIs, fundraising, MVP, hiring, partnerships, operations) with almost nothing beneath them.
- Columns: owner, status, priority, due date, workstream, dependency, and three long text columns. **No item has a due date, a priority or a dependency.**
- About ten items are Granola meeting notes pasted in whole, with two AI automations that copy the text between headings into other columns.
- The rest are admin chores (bank address, billing details).

Conclusion: nothing worth migrating. The seven workstream names are a reasonable starting list. The meeting-notes-as-items pattern shows the real wish: meetings should turn into work without anyone typing.

## Other tools

### Data models

- **Monday [R]**: workspace, board, group, item, subitem. Columns belong to the board. Cross-board work needs Connect Boards and Mirror columns.
- **Trello [R]**: board, list, card, checklist.
- **Linear [V, partly]**: issue, team, project with milestones, initiative; cycles per team. Opinionated, no custom object types. [milestones](https://linear.app/docs/project-milestones)
- **Notion [R]**: one database, many views, relations and rollups.
- **Asana, ClickUp [R]**: deep hierarchies; ClickUp is often called bloated.
- **Plane [V, vendor]**: initiatives, epics, modules, cycles, work items, each optional.
- **Height [V]**: the closest AI-native tracker; shut down September 2025. [source](https://alternativeto.net/news/2025/3/height-project-management-tool-to-shut-down-by-september-2025)

Why Monday feels rigid [V, community threads]: links between boards break on rename; hard limits on connected boards; subitems cannot be linked or used as dependencies properly; users want one item on several boards and have to "jury-rig" it; dependency automation is unreliable ([thread](https://community.monday.com/t/new-monday-com-dependency-column-issues-and-feedback/84324)). Root cause: the schema belongs to the board. **Hence one global item table and saved views.**

### Dates and dependencies

- **Monday [V]**: three dependency modes: flexible (dependents shift), strict (lag kept), no action. [API](https://developer.monday.com/api-reference/docs/dependency)
- **Asana [V]**: shifts dependent dates and **previews the changes before applying**. [help](https://help.asana.com/s/article/auto-shifting-dates-for-dependent-tasks)
- **ClickUp [V]**: reschedules the blocked task when the blocker moves. [help](https://help.clickup.com/hc/en-us/articles/6304547785367-Reschedule-Dependencies)
- **Linear [V]**: project dependencies turn red when violated; dates never cascade. [docs](https://linear.app/docs/project-dependencies)
- **Motion [V]**: schedules against deadlines, priority and capacity; at-risk work lands in a "Resolve Issues" box with suggested fixes. Reviews mention a learning curve and rigid auto-scheduling. [help](https://help.usemotion.com/product-and-feature-guides/calendar/tasks/understanding-the-resolve-issues-box-in-motion)
- **Jira Plans [V]**: scenarios are sandbox copies; nothing reaches issues until saved. [docs](https://support.atlassian.com/jira-software-cloud/docs/what-are-scenarios-in-advanced-roadmaps)
- **LiquidPlanner / Tempo [V, vendor]**: ranged estimates give expected and latest finish against a target. [page](https://tempo.io/products/portfolio-manager/ranged-estimation)
- No tool found plans backwards from a target date as its main mode.

### AI features

- **Linear [V]**: agents are assignees while a person stays owner; Triage Intelligence suggests properties with reasoning, and each property can be set to show, hide or auto-apply per team. [docs](https://linear.app/docs/triage-intelligence)
- **Asana [V]**: AI workflows pause at an approval task. [help](https://help.asana.com/s/article/ai-studio-human-in-the-loop)
- **Notion [V]**: agents have their own permissions and appear in the audit log. [help](https://www.notion.com/help/custom-agents-sharing-and-permissions)
- **Trello [V]**: an inbox that turns forwarded email, chat and voice into cards.
- **Monday, ClickUp, Motion [V]**: chat assistants, trigger agents, "AI employees"; AI metered by credits; at least one public complaint that ClickUp's is unreliable.

What works [mostly inference]: capture into structure, triage suggestions, duplicate detection, summaries, flagging risk. What reads as a gimmick: generic chat, and autonomous "employees" with no approval step. **Hence change sets, per-class autonomy, agents as named actors.**

### Permissions

- **Monday [V]**: private boards, guests on shareable boards only, per-column view or edit restriction. [help](https://support.monday.com/hc/en-us/articles/360019222479-Permissions-on-monday-com)
- **Linear [V]**: private teams are hard boundaries; integrations and the API can leak across them. [docs](https://linear.app/docs/private-teams)
- **Hence** row-level visibility by space, a founders-only flag, and agents bound by the asker's access.

### UX people praise

Linear's speed and keyboard; Trello's one-minute learning curve; Notion's many views of one database; Basecamp's hill chart (uphill is figuring out, downhill is doing; set by hand) [V](https://basecamp.com/hill-charts).

## Stack

### Supabase

- **Edge Functions [V]**: 150 s wall clock on Free, 400 s paid; 2 s CPU per request (async waiting excluded); 256 MB; `EdgeRuntime.waitUntil` keeps work alive after the response. [limits](https://supabase.com/docs/guides/functions/limits), [background tasks](https://supabase.com/docs/guides/functions/background-tasks). Local testing needs `policy = "per_worker"` under `[edge_runtime]` in `config.toml`.
- **Scheduling [V]**: `cron.schedule` calling `net.http_post` to the function, key from Vault, `verify_jwt` off and the key checked in code. [guide](https://supabase.com/docs/guides/functions/schedule-functions). pg_net is fire-and-forget, so sweep for unclaimed jobs.
- **Auth [V]**: email links are single use, valid an hour; unknown users are created unless `shouldCreateUser: false`. Custom Access Token Hook can add claims. [doc](https://supabase.com/docs/guides/auth/auth-email-passwordless). Project-wide sign-up toggle and `inviteUserByEmail` are [R].
- **Roles [R]**: a `members` table read by `security definer` helpers; JWT claims only as an optimisation.
- **Realtime [V]**: broadcast-from-database is the recommended method at scale; Postgres Changes is simpler and fine for a small team. [doc](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes)
- **Keys [V]**: `sb_publishable_…` in the browser, `sb_secret_…` on the server; legacy keys retire by end of 2026. In functions read `SUPABASE_SECRET_KEYS`; `@supabase/server` provides `withSupabase`. [doc](https://supabase.com/docs/guides/api/api-keys)
- **Plans [V]**: Free pauses after a week idle, 500k function calls, 200 realtime connections, 500 MB. Pro from $25 a month, never pauses. [pricing](https://supabase.com/pricing)
- **Local [R]**: `supabase start` needs Docker; PGlite is good for fast SQL and access-rule tests but has no cron, pg_net or Realtime.

### Hosting

- GitHub Pages from a private repository needs a paid GitHub plan [R], and the site is public to anyone with the address unless on Enterprise Cloud [V]. Keep nothing sensitive in the bundle.
- Vite: `base: '/<repo>/'`; hash routing is the robust choice on static hosting [R].
- Cloudflare Pages is free with private repositories [R].

### Timeline libraries

| Library | Licence | Ghost bars, critical path |
| --- | --- | --- |
| SVAR React Gantt 2.8 | MIT core; PRO $749 | PRO only [V](https://svar.dev/react/gantt/pricing) |
| DHTMLX Gantt 10 | MIT community; PRO from $799 | PRO only [V] |
| Bryntum Gantt 8 | Commercial | Included; price unverified |
| frappe-gantt 1.2 | MIT | No baselines [R] |
| gantt-task-react | MIT | Unmaintained since 2022 [V] |
| vis-timeline, react-calendar-timeline, Planby | Open | Not Gantt charts |

Decision: custom SVG with d3-scale, because the before-and-after comparison is the feature.

### Front-end libraries (npm, 25 Nov 2026 [V])

React 19.3, Vite 8.3, TypeScript 7.0, supabase-js 2.119, TanStack Query 5.108, TanStack Router 1.170, React Router 8.5, Zustand 5.1, Tailwind 4.3, shadcn CLI 4.23, @base-ui/react 1.9, pragmatic-drag-and-drop 4.0, @dnd-kit/react 0.5 (pre-1.0), cmdk 1.1, Motion 14, TanStack Virtual 3.14, Tiptap 3.35, date-fns 4.4, d3-scale 4.0, PGlite 0.6. Check TypeScript 7 against each tool at install.

### Models and integrations

- **Claude [V]**: `@anthropic-ai/sdk`; `claude-fable-5-2`, `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`; all with a 1M context. Prices and features: load the `claude-api` skill rather than trusting this line. The Agent SDK wraps a runtime that needs a subprocess [R], so Edge Functions use a plain tool loop.
- **xAI [V]**: Grok 4.x models with function calling and remote MCP tools in the API. [docs](https://docs.x.ai/docs/models). Consumer Grok supports custom connectors to a public MCP server [V](https://docs.x.ai/grok/connectors); whether its scheduled tasks can use them is unverified. Our Grok already calls the brain over plain HTTPS, so the bot API keeps that shape.
- **Granola [V]**: public REST API at `public-api.granola.ai/v1` with bearer keys (list notes, get note, get transcript, folders; 5 requests a second) and webhooks (`note.generated` and others). [docs](https://docs.granola.ai/introduction), [webhooks](https://docs.granola.ai/webhooks). Plan requirement for keys and webhooks is [R]: Business or above. The MCP server needs an interactive sign-in.
- **MCP on Edge Functions [V]**: documented, with OAuth through Supabase Auth for production. [guide](https://supabase.com/docs/guides/functions/examples/mcp-server-mcp-lite)
- **Scheduling libraries**: no small maintained TypeScript library was found worth adopting; the engine is a few hundred lines of our own.

## Not verified

Supabase: pg_cron limits by plan, Queues status, streaming from functions, Postgres Changes on a custom schema. GitHub Pages plan matrix. Grok scheduled tasks with custom connectors. Granola plan gating. Bundle sizes.
