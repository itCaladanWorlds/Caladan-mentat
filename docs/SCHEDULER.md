# Mentat: scheduling engine

`packages/engine`: pure TypeScript, no I/O, no clock, no Node-only APIs (it runs in the browser, in a web worker, and in Deno). Two exported functions. Everything the roadmap shows comes from them.

## Why an engine and not the LLM

Moving a goal must answer in milliseconds, give the same answer every time, and be right. Models are slow, vary, and miscount days. So the model proposes structure (what tasks, how long, who, what depends on what) and the engine does every date.

## Interface

```ts
type Day = string;                       // 'YYYY-MM-DD'

interface Input {
  today: Day;
  items: Item[];                         // objective | milestone | task, with parentId
  deps: { from: string; to: string; lagDays: number }[];
  people: { id: string; capacity: number; workdays: number[]; timeOff: [Day, Day][] }[];
  calendar: { holidays: Day[] };
  options?: { bufferShare?: number; minBufferDays?: number; level?: boolean };
}

interface Item {
  id: string; kind: 'objective' | 'milestone' | 'task'; parentId?: string;
  status: Status; priority: number; rank: string;
  assigneeId?: string; estimateDays?: number; progress?: number;
  due?: Day; dueKind?: 'hard' | 'soft'; notBefore?: Day;
  pinned?: [Day, Day]; started?: Day; finished?: Day;
  fixed?: [Day, Day];                    // a redacted stub: treat as immovable
}

interface Output {
  items: Record<string, {
    start: Day; end: Day; lateStart: Day; lateEnd: Day;
    slackDays: number; critical: boolean;
    state: 'ok' | 'at_risk' | 'late' | 'unschedulable';
    reasons: Reason[];
  }>;
  objectives: Record<string, {
    target?: Day; projectedEnd: Day; marginDays: number;
    state: 'ok' | 'at_risk' | 'late'; criticalPath: string[];
  }>;
  load: { personId: string; week: Day; plannedDays: number; capacityDays: number }[];
  problems: Problem[];                   // cycle, overload, missing_estimate, unassigned, hard_date_missed, dep_on_dropped
}

function schedule(input: Input): Output;
function diff(before: Output, after: Output): Diff;
```

`Diff` lists: items whose dates moved (with day deltas), items newly late, newly at risk, recovered; each objective's margin before and after; weeks where a person's load crossed capacity. It is what the "what changes" panel and the ghost bars draw, and what an agent is given as the impact of its own proposal.

## Rules

**Calendar.** Work happens on a person's workdays, minus holidays and time off. All arithmetic is in working days through one helper module. Unassigned work uses the default calendar.

**Durations.** A leaf task needs `estimateDays` of effort. A person with capacity 0.6 delivers 0.6 effort-days per working day, so a 3-day task takes them 5 working days if nothing else competes. `doing` tasks need `estimate × (1 − progress)`, starting today. A missing estimate counts as 1 day and raises `missing_estimate`. Milestones take no time. A parent spans its children and has no effort of its own.

**Fixed points.** `done` and `dropped` items sit at their actual dates and consume nothing. `pinned` and `fixed` items are placed exactly and still consume the owner's capacity. `waiting` and `blocked` tasks are scheduled no earlier than today plus one working day and are flagged; they hold their place in the plan rather than vanishing.

**Dependencies.** Finish-to-start with lag. A dependency on a parent means on all its children. A dependency on a dropped item is ignored and reported. Cycles make the items in the cycle `unschedulable` and are reported with the loop's members; the rest still schedules.

## Algorithm

1. **Build the graph.** Expand parent dependencies to leaves. Detect cycles (Tarjan). Topological order.
2. **Unlevelled forward pass.** Earliest start and end for every leaf from dependencies, `notBefore`, pins and today, ignoring capacity.
3. **Backward pass.** From each objective's target, each `hard` due date, and (where there is no target) the projected end: latest end and start for every leaf. An item under several limits takes the tightest.
4. **Levelled forward pass** (when `options.level`, the default). Serial schedule generation: repeatedly take the ready task with the earliest `lateStart` (ties: priority, then rank), and place it at the earliest day its dependencies allow where its owner has capacity left, filling per-person daily buckets. Tasks may split across days around pinned work.
5. **Roll up.** Parents span children. A milestone ends when its last predecessor or child ends. An objective's `projectedEnd` is the latest end of anything beneath it or required by it.
6. **Slack and state.** `slackDays` = working days between `end` and `lateEnd`. `late` if negative. `at_risk` if below the buffer: `max(minBufferDays, bufferShare × remaining path length)`, defaults 2 days and 10%. `critical` if on the longest chain to an objective's projected end.
7. **Load.** Sum placed effort per person per week against capacity.

Step 4 is a heuristic, not an optimum; that is fine. It must be deterministic: same input, same output, on any machine.

## The three questions it answers

| Question | How |
| --- | --- |
| "When will this be done?" | No target on the objective. Read `projectedEnd`. |
| "Can we hit this date, and what must start when?" | Set the target. Read `marginDays`, the critical path, and each task's `lateStart` (the last responsible moment). |
| "What happens if X moves?" | Run `schedule` on a copy with the change, then `diff`. The app does this on every frame of a drag. |

## Scenarios

A scenario is a change set that is not applied, plus the schedule computed from the current data with its operations overlaid. `applyOps(input, ops): Input` lives in `packages/shared` so the browser, the agents and the `resched` function overlay operations identically. Comparing two scenarios is `diff` of their outputs.

## Performance

2,000 items and 3,000 dependencies in under 50 ms on a laptop, under 16 ms for 300 items (one frame of a drag). Benchmarked in the test suite; a regression fails it.

## Tests that define done

- Calendar helper: weekends, holidays, time off, year boundaries, adding zero and negative days.
- Fixtures with hand-worked answers: a chain, a diamond, two people sharing work, a pinned item in the way, a hard date that cannot be met, a cycle, a redacted stub.
- Properties, over generated graphs: no task starts before its predecessors end plus lag; no person exceeds daily capacity; pins and fixed items never move; output is identical across runs and independent of input order; `diff(a, a)` is empty; finishing a task never makes an objective later.
- The benchmark above.

## Later, not now

Ranged estimates (`estimateHighDays`) with a sampled confidence date; start-to-start and finish-to-finish links; several owners on one task; hour-level calendars.
