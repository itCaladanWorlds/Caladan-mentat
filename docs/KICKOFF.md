# Mentat: kickoff

> **Superseded (25 Nov 2026).** The build order is now the change list in [REVIEW-2026-11-25.md](REVIEW-2026-11-25.md), section 6, starting with [WORK-ZONE.md](WORK-ZONE.md). The briefs in `briefs/` predate that decision; 11 (engine) still stands as written, the others need rewriting against the work zone before use.

How to go from these documents to a running tool with Opus agents. Read [PLAN.md](PLAN.md) "Decisions to confirm" first; the briefs assume the defaults.

## Human setup

Only the first item blocks the morning. The rest can happen while agents work.

| When | What | Why |
| --- | --- | --- |
| Before Phase 1 | Install Docker (OrbStack or Docker Desktop) and start it | Local Supabase needs it. Still missing on 25 Nov; the foundation was checked in demo mode and PGlite instead. The Supabase CLI is a dev dependency, so nothing else needs installing. |
| Before starting | Confirm or change the remaining defaults in PLAN.md (the name is settled) | They are expensive to reverse once code exists |
| Before the agents brief (Phase 2) | An Anthropic API key in `supabase/functions/.env` (git-ignored) | Agents and their evals call the model |
| Before the bridge brief finishes | Run the two brain patch files the bridge agent writes, in the brain's SQL editor; put the new key in the brain's `.env` as `BRAIN_KEY_MENTAT` | Agents never run patches against the brain |
| Before deploy (Phase 3) | Create the Mentat Supabase project (Pro), turn sign-ups off, create a private GitHub repository | Nothing hosted exists until you ask for it |
| When convenient | Check the Granola plan allows API keys and webhooks | Decides whether direct intake is possible |

## Order

```
Phase 0   00 foundation                      one session, alone
             |
Phase 1   10 database | 11 engine | 12 web core        three in parallel
             |
Phase 2   20 roadmap | 21 agents | 22 brain bridge     three in parallel
             |
Phase 3   30 hardening                       one session, then deploy on request
```

- `11 engine` touches only `packages/engine` and may start alongside Phase 0 if you want a head start.
- Each parallel agent works in **its own git worktree** and stays inside the folders its brief names. Two agents never edit the same files.
- `packages/shared` and `docs/DATA-MODEL.md` are the contract. A workstream agent that needs a change there stops and reports it; the integrating session makes it and tells the others.
- Git worktrees need a first commit. At the end of Phase 0, ask that session to commit.

## Running it

Use one **integrating session** (Fable, or Opus) that you keep open all day. It runs Phase 0 itself, starts the parallel agents, reads their diffs, merges, and runs the whole thing after each merge. The parallel workers are Opus. Searching and mechanical edits inside any session go to Sonnet or Haiku.

Paste these. Each is short on purpose; the brief holds the detail.

**Integrating session, start of day** (done on 25 Nov: the foundation is built; start at Phase 1 once Docker is in)

```
Work in /Users/odin/Git/caladan-mentat. Read CLAUDE.md, docs/ARCHITECTURE.md and docs/KICKOFF.md. You are the integrating session for the Mentat build. Do docs/briefs/00-foundation.md yourself now. When it is done and I have seen it running, I will ask you to commit and then to start Phase 1.
```

**Phase 1, said to the integrating session**

```
Commit the foundation. Then start three Opus sessions in parallel, each in its own worktree, one per brief: docs/briefs/10-database.md, 11-engine.md, 12-web-core.md. Each prompt is: "Work in the caladan-mentat repository. Read CLAUDE.md and docs/ARCHITECTURE.md, then carry out <brief path> exactly, including its limits and its report format." When each reports, read its diff, run its checks yourself, merge, and run the app. Tell me what is verified and what is not.
```

**Phase 2**

```
Start three Opus sessions in parallel, in worktrees, for docs/briefs/20-roadmap.md, 21-agents.md and 22-brain-bridge.md, with the same prompt shape. The bridge agent writes patch files for the brain and does not run them; bring those to me.
```

**Phase 3**

```
Do docs/briefs/30-hardening.md. Use a separate Opus reviewer for the access-rule attack tests and give it the schema and the requirement, not your view of whether it is safe.
```

If you would rather start workers by hand, open a session per brief in the repository and paste the quoted worker prompt with the brief's path.

## What done means for every brief

1. The checks named in the brief pass, and their output is in the report.
2. `npm run typecheck`, `npm run lint` and `npm test` pass at the root.
3. Anything visible was opened in the browser pane with seeded data, at phone and desktop width, light and dark, with a clean console.
4. No secret, real name or brain data in the diff.
5. Docs changed in the same piece of work as the behaviour they describe. `CLAUDE.md` "Run" is current.
6. The report separates what was verified from what was assumed, lists every file touched, and states anything unfinished.
7. No commits, pushes, deploys, hosted migrations or brain writes unless the brief or a founder says so.

## After Phase 2: first real use

1. Founders sign in locally (or on the hosted project once deployed).
2. Enter the two or three current objectives with dates. Let the planner draft each plan; correct it.
3. Run `brain-sync` and check the mirrored steps against the control room's "Needs doing".
4. Give Grok the Mentat prompt from `docs/BOTS.md`; hold one meeting; check the action items arrive as a proposal.
5. Use it for a week before inviting anyone. Note what is wrong in `docs/PLAN.md` under a "Lessons" heading.
