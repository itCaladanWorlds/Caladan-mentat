# Brief 21: agents

**Status (25 Nov 2026):** the command agent exists in `packages/agent` (prompt, schema, conversion with tests) and runs in the dev server. Build on it rather than replacing it: move the runtime into the `agent` Edge Function, add the tool loop, and add the other four agents.

**Model:** Opus. **Runs:** Phase 2, own worktree. **Owns:** `supabase/functions/agent/`, `supabase/functions/_shared/`, and the agent-facing pieces of `web/` named below.

## Goal

The five agents in `docs/AI.md` (planner, command, intake, fix, pulse) on one small runtime, ending in change sets. This is what makes the tool fill itself in and re-plan on request.

## First

Load the `claude-api` skill before writing any model code, and follow it over anything remembered: model ids, tool use, structured outputs, prompt caching, token counting.

## Known

- `docs/AI.md` is the specification: the loop, the tools, each agent's job, the rules, autonomy, privacy, cost, evals.
- The Agent SDK is ruled out (it needs a subprocess; Edge Functions cannot spawn one). Plain Messages API tool loop.
- Functions have 400 s wall clock, 2 s CPU, 256 MB. Respond 202 and continue with `EdgeRuntime.waitUntil`; set `policy = "per_worker"` under `[edge_runtime]` in `supabase/config.toml` so background work survives locally.
- `propose`, the job queue and `agent_runs` exist (brief 10). The engine and `applyOps` exist. Brain tools are not yours: brief 22 provides `brainClient` in `_shared/`; code against its interface (`search`, `get`, `todo`) and register those tools only when the asker is a founder and the client is configured.
- The API key is read from the function's environment (`ANTHROPIC_API_KEY`). Never log it, never send it to the browser.

## Build

1. **`_shared/llm.ts`**: one `run()` wrapping the SDK, with caching of the system part, token and cost accounting, retries on overload, and a hard iteration and time cap.
2. **Runtime** (`agent/index.ts`): claim job, resolve asker and a user-scoped client, create the run, 202, loop, validate, simulate, propose, record. Progress lines to `agent_runs.steps`.
3. **Tools** as in AI.md, each returning compact text or JSON. `simulate` uses `applyOps` and the engine.
4. **The five agents**: a system prompt and tool set each, in separate files. Prompts explain the reasons behind their rules. Pulse's checks are SQL; the model only writes the digest and is skipped when the checks return nothing.
5. **Scheduling**: cron for pulse at the configured hour per person; a trigger turning a new `captures` row into an intake job; a trigger turning an objective newly `late` into a fix job (at most once a day per objective).
6. **Web**: the command bar sends free text to a command job and shows the run's progress and result; Re-plan and Find a way buttons queue planner and fix; Today's "Done automatically" section; a spend line in Settings; the daily ceiling.
7. **Evals**: the four fixtures in AI.md with invented content, and `npm run evals` printing pass or fail per property with tokens and cost.

## Done

- From the app, with a real key in `supabase/functions/.env`: typing an objective produces a plan as a proposal with an impact summary in under 60 s; "split this into steps" on a task works; pasted invented meeting notes produce a proposal that skips an existing task.
- Signed in as a member, a run has no brain tools and cannot read founders-only items (test with a seeded private item whose title must not appear in any model input; assert on the logged input).
- A run that used the brain marks its change set and created items founders-only.
- Invalid operations from the model are caught, retried once, then fail cleanly with a readable error.
- All four evals pass three runs in a row. Unit tests for the runtime with a fake model. Typecheck, lint, tests pass.

## Report

Eval results with cost, median latency per agent, the prompts (file paths), failure cases seen and how they are handled, anything unverified. State what was run against the real model and what only against the fake.

## Limits

Only the folders named and the listed web touch points (coordinate through the integrating session if they collide with brief 20). Invented data only in prompts' examples and fixtures. No commits. Do not raise any default autonomy level.
