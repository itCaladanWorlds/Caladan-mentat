# Brief 20: roadmap

**Status (25 Nov 2026):** a first roadmap is built in the integrating session (`web/src/pages/Roadmap.tsx`): rows by objective, bars from the scheduler, target flags, drag a flag or a bar (or arrow keys on a flag) to preview, a panel with margin before and after and what goes late, Keep or Put back. Still to do: the `resched` function, scenarios as tabs, baselines, the capacity strip, the objective page, dependency arrows, virtualised rows, a phone layout, and moving it into `web/src/roadmap/`.

**Model:** Opus. **Runs:** Phase 2, own worktree. **Owns:** `web/src/roadmap/`, the Objective page, and `supabase/functions/resched/`.

## Goal

The view the product exists for: a timeline where a founder drags an objective's date and sees, before letting go, what goes late and who is overloaded. Plus the server function that keeps the stored schedule true.

## Known

- The engine (`packages/engine`) is complete: `schedule`, `diff`, `explain`, and a worker entry. `applyOps` in `packages/shared` overlays draft operations on an input.
- `docs/DESIGN.md` "Roadmap" and "Objective page" are the specification. `docs/SCHEDULER.md` "Scenarios" explains previews.
- The timeline is custom SVG with d3-scale. Bought libraries were ruled out because comparing two schedules (ghost bars) is paid-only in them.
- The app's data layer and item drawer exist (brief 12); use them.

## Build

1. **`resched` function.** Claims a `resched` job, loads the full graph with the secret key, runs the engine, upserts `schedule` and `objective_health` in one transaction with a `run_id`, skips the write when nothing changed. Debounced: several queued jobs collapse into one run. Imports the engine by relative path; confirm it bundles under Deno.
2. **Timeline.** Time scale with zoom (weeks to quarters) and pan; virtualised rows; grouping by objective, person or workstream; bars, milestone diamonds, target flags, slack tails, critical edges, today line; dependency arrows for the hovered and selected item.
3. **Live preview.** Dragging a flag or a bar builds draft operations, sends input plus operations to the worker each frame (dropping stale replies), draws the previous schedule as ghost bars and the new one live. A side panel renders the `diff`: newly late, newly at risk, recovered, margin before and after, load crossings.
4. **Commit.** Release shows Confirm, Find a way, Cancel. Confirm writes one applied change set (moving a hard date respects the policy and may become a proposal). Find a way queues the fix agent; until brief 21 lands, show the button disabled with a note.
5. **Scenarios.** Tabs for Current and each open scenario change set; switching animates bars; a scenario can be applied or discarded. "Preview on roadmap" from a proposal opens it here.
6. **Capacity strip.** Per person per week, planned against capacity, from the engine's `load`.
7. **Objective page.** Target against projected date, margin, the projected-date-over-time line from `objective_health`, critical path list, open problems, status update box, Re-plan button (queues the planner; disabled until brief 21).
8. **Baselines.** Take one when a plan change set is applied; a toggle draws the baseline as ghost bars to show slip.
9. **Keyboard.** A selected bar moves by a day with arrow keys, with the same preview and confirm.

## Done

- With seeded data, dragging an objective's flag earlier turns the right tasks late in the panel and on the bars, at 50 frames a second or better with 300 visible items (measure and report).
- Confirming writes one change set; undo restores every date; a second tab updates within two seconds through `resched`.
- `resched` test: change an estimate, the stored schedule and objective health change; change nothing, no write.
- Screenshots at 375 (a usable simplified timeline or an agenda-style fallback, your call, stated), 768 and 1440, light and dark. Console clean. Reduced motion respected.

## Report

Frame-rate measurement and how it was taken, screenshots, what waits on brief 21, deviations from DESIGN.md, anything unverified.

## Limits

Only the folders named. No scheduling logic in the app; if the engine is wrong, report it. No commits.
