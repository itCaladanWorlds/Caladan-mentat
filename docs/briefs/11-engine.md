# Brief 11: scheduling engine

**Model:** Opus. **Runs:** Phase 1, own worktree (may start during Phase 0). **Owns:** `packages/engine/`.

## Goal

Implement `schedule()` and `diff()` exactly as specified in `docs/SCHEDULER.md`. This is the core of the product: it answers "can we hit this date" and "what moves if this changes", in the browser on every frame of a drag and on the server as the stored truth. It must be correct, deterministic and fast.

## Known

- The interface in SCHEDULER.md and the types in `packages/shared` are fixed. If an interface change is truly needed, stop and report it.
- No library was found worth adopting; write it. A few hundred lines plus a calendar helper.
- No I/O, no `Date.now()`, no Node-only APIs. Dates are `YYYY-MM-DD` strings; convert to integer day numbers internally for speed. date-fns is allowed but not required.
- Resource levelling is a deterministic greedy heuristic, not an optimiser.

## Build

1. Calendar module: working-day arithmetic per person with holidays and time off; day-number conversion; a cached working-day index so adding N working days is O(1) after setup.
2. Graph build: parent expansion, cycle detection that isolates the cycle and lets the rest schedule, topological order.
3. The seven steps of the algorithm, in separate functions with their own tests.
4. `diff()`.
5. `applyOps()` in `packages/shared` is not yours; write the engine so its input is a plain value that an overlay can produce.
6. A `worker.ts` entry that wraps `schedule` and `diff` for a web worker, with cancellation of stale requests.
7. A `explain(itemId, input, output)` function returning the reasons an item starts when it does (which predecessor, which capacity limit, which constraint), as data the app turns into a sentence.

## Done

- Every test group in SCHEDULER.md "Tests that define done" exists and passes: calendar cases, hand-worked fixtures, the listed properties over generated graphs (use a seeded generator or fast-check), and the benchmark (2,000 items under 50 ms, 300 under 16 ms, measured and printed).
- Coverage of the engine's branches above 90%.
- A short `packages/engine/README.md`: how to call it, the guarantees, the known simplifications.

## Report

Test output including the benchmark numbers and the machine they ran on, any rule in SCHEDULER.md that was ambiguous and how you resolved it, known cases where the heuristic gives a poor schedule.

## Limits

Only `packages/engine/`. No commits. No new runtime dependencies beyond date-fns without saying why.
