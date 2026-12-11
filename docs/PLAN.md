# Mentat: plan

> **Superseded in part (25 Nov 2026).** The founders decided that work lives in the brain's own database as a "work zone", with Mentat as its window. Where this file says Mentat has a separate Supabase project, or describes a sync, mirror or `brain-sync`, read [WORK-ZONE.md](WORK-ZONE.md) instead. The rest (principles, views, engine, agents) stands.

## The problem

Monday was bought and barely used. The one board holds 37 items: admin chores, seven workstream headings with nothing under them, and Granola meeting notes pasted in as items with two AI automations that cut text between headings. No item has a due date, a priority or a dependency. Last touched mid-October.

Meanwhile the real list of what needs doing already exists, in the brain: about 57 due next steps, 28 promises, two pipelines, all maintained by Grok. Monday was a second, empty place to type things into. A tool that needs feeding by hand will not be fed.

So Mentat has three jobs:

1. **Show one list of work** that is already true, drawn from the brain and from Mentat's own tasks, with no retyping.
2. **Plan backwards from a goal and a date**, and show instantly what moves when anything changes.
3. **Give future hires a board** that has nothing to do with the brain: separate login, separate database.

## Principles

1. **Nothing is typed twice.** Work arrives from meetings (Granola), chat (Grok, Claude), the brain, and later GitHub and Drive. Typing a task by hand is the fallback.
2. **Structure is the tool's job.** People say what they want in plain words; agents add owner, estimate, dependencies and parent. Missing structure is flagged and proposed, never demanded by a form.
3. **Dates are computed.** You set a target and constraints. The engine tells you what is feasible. Nobody maintains a Gantt chart by dragging bars.
4. **Preview, then apply.** Every AI change and every what-if is a change set you can see as a diff, accept in part, and undo in one click.
5. **Fast enough to think with.** Moving a goal date re-plans in the browser in milliseconds. The LLM is called for judgement (what to cut, how to split), never for arithmetic.
6. **Quiet unless useful.** The brain's five rules apply (make it less dumb, delete, simplify, accelerate, automate last). A daily pulse that has nothing worth saying says nothing.
7. **The brain stays private.** Team members see work, never the relationships, investors or pipeline behind it.

## What we take from other tools

Detail and sources in [RESEARCH.md](RESEARCH.md).

| Tool | Take | Leave |
| --- | --- | --- |
| Monday | Status colours people read at a glance | Boards that own their columns, mirror and connect columns, second-class subitems, metered automations |
| Trello | A card and a list, learnable in a minute; inbox capture | No structure beyond the board |
| Linear | Speed, keyboard and command palette, triage with per-property auto-apply, agents as assignees, project health updates | Timeline that never cascades dates; fixed object types |
| Notion | One database, many saved views | Building every behaviour yourself |
| Asana | Preview of date shifts before applying | Portfolio and goal layers we do not need |
| Motion | Scheduling against capacity and deadlines; a "resolve issues" box with suggested fixes | Opaque auto-scheduling you cannot argue with |
| Jira Plans | Scenarios: a sandbox copy of the plan, commit or discard | Everything else |
| LiquidPlanner | Expected finish against target finish, from ranged estimates | (later phase) |
| Basecamp | Hill chart: "still figuring it out" versus "executing" | (later phase, cheap) |

Nobody found offers a true "work backwards from a target date" planner. That is the gap Mentat fills.

## What it does, by phase

**Phase 0: foundation.** Repository, toolchain, shared contracts, base schema, seeded demo data, sign-in, a list of items on screen.

**Phase 1: the working tool.** Run in parallel:
- Database: full schema, access rules, change sets with apply and undo, audit log, bot API.
- Engine: scheduling, critical path, slack, capacity, schedule diff.
- Web core: Today, List, Board, item drawer, command palette, saved views, quick capture.

**Phase 2: what makes it Mentat.** Run in parallel:
- Roadmap: timeline with dependencies, drag the target date, ghost bars for before and after, scenarios.
- Agents: planner (objective to plan), command (plain words to change set), intake (meeting or capture to tasks), fix (remedies when a plan is infeasible), pulse (daily, quiet).
- Brain bridge: the brain's next steps and promises appear for founders, with write-through; Grok and Claude get a Mentat API and manual.

**Phase 3: hardening.** Access-rule attack tests, end-to-end tests, visual QA at three widths in light and dark, deploy, team invites.

**Later, in rough order of value:**
- Granola webhook straight into intake (no dependence on Grok being awake).
- GitHub: link tasks to issues, branches and pull requests by key (`MNT-123`); a merged pull request closes its task; hand a task to a coding agent that opens a pull request.
- Google Drive: attach documents to items; a document changing or being created under a watched folder becomes a signal; agents draft documents from a task.
- Ranged estimates and a confidence figure ("70% by 14 March").
- A remote MCP server so Claude and Grok use Mentat as a connector rather than raw HTTP.
- Notifications (email digest, push), installable phone app, hill chart.
- Moving next steps out of the brain so they have one home (see [BRAIN.md](BRAIN.md), "Longer term").

## Not building

Time tracking, invoices, forms, a no-code automation builder, a plugin marketplace, guest portals, custom object types, sprints. If automation is needed it is a prompt or code.

## Decisions to confirm before kickoff

These are expensive to reverse. Each has a default the docs assume; say if you want a different one.

1. **Name.** Settled 25 Nov 2026: Mentat (key prefix `MNT`).
2. **Separate Supabase project on the Pro plan.** Free projects pause after a week idle, which is wrong for a tool the day depends on. Pro is about $25 a month for the organisation plus roughly $10 for an extra project. The alternative (a second schema inside the brain's project) is cheaper and keeps one login, but one wrong access rule would expose the brain to staff.
3. **Hosting.** Default: GitHub repository, private; static app on GitHub Pages if the plan allows Pages from a private repository, otherwise Cloudflare Pages. The built app contains no secrets either way; sign-in and access rules are the protection.
4. **LLM.** Default: Claude API from server functions (Sonnet 5.5 for agents, Haiku 5.5 for sorting and matching, Opus 5.5 for planning). Grok stays the founders' chat operator and reaches Mentat through its bot API. The model layer is one file, so a Grok API model can be swapped in.
5. **Autonomy at launch.** Default: suggest-only, except that tasks captured for yourself are created without asking. Raise it per kind of change once trust is earned.
6. **Design language.** Default: the control room's tokens and design rules (Manrope, the same colours, radii and motion), so the two feel like one product. The app itself is React, unlike the control room, because it has routing, state and heavy interaction.

## Success test

Three things a founder can do on the day Phase 2 lands:

1. Type "Sign two design partners by 28 February" and get a plan with milestones, tasks, owners and a projected date within a minute.
2. Drag that date two weeks earlier and see, before letting go, which tasks go late and who is overloaded; press one button for three ways to fix it.
3. Finish a call, and find its action items already proposed in Today, attached to the right objective.
