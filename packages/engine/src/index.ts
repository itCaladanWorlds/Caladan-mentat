/* Scheduling engine. FOUNDATION PLACEHOLDER: dependency order, one task at a time per person at their capacity,
   on Monday-to-Friday; no calendars, slack or backward pass. Brief 11 (docs/briefs/11-engine.md)
   replaces the body of this file; the exported signatures are the contract and stay. */
import type { Day, Diff, Input, ItemSchedule, ObjectiveHealth, Output } from '@mentat/shared';

const MS = 86_400_000;
const toNum = (d: Day): number => Math.round(Date.parse(d + 'T00:00:00Z') / MS);
const toDay = (n: number): Day => new Date(n * MS).toISOString().slice(0, 10);
const isWorkday = (n: number): boolean => {
  const wd = new Date(n * MS).getUTCDay();
  return wd !== 0 && wd !== 6;
};
const nextWorkday = (n: number): number => {
  while (!isWorkday(n)) n++;
  return n;
};
/** Last day of a span of `len` working days starting on workday `start` (len 0 = a milestone on `start`). */
const endOf = (start: number, len: number): number => {
  let n = start;
  for (let left = Math.max(0, Math.ceil(len)) - 1; left > 0; left--) n = nextWorkday(n + 1);
  return n;
};

export function schedule(input: Input): Output {
  const today = nextWorkday(toNum(input.today));
  const byId = new Map(input.items.map((i) => [i.id, i]));
  const preds = new Map<string, string[]>();
  for (const d of input.deps) {
    if (!byId.has(d.from) || !byId.has(d.to)) continue;
    preds.set(d.to, [...(preds.get(d.to) ?? []), d.from]);
  }
  const span = new Map<string, [number, number]>();
  const capacity = new Map(input.people.map((p) => [p.id, p.capacity > 0 ? p.capacity : 1]));
  const hasKids = new Set(input.items.map((i) => i.parentId).filter((x): x is string => !!x));

  const place = (id: string): [number, number] => span.get(id) ?? [today, today];

  // Leaf work in dependency order; among ready items, the most urgent first (due date, then priority, then rank).
  // A person does one thing at a time, at their capacity (a 3-day task at 0.6 takes 5 working days).
  // This is the simple stand-in; brief 11 adds slack, the backward pass and proper levelling.
  const leaves = input.items.filter((i) => !hasKids.has(i.id));
  const leafIds = new Set(leaves.map((i) => i.id));
  const indeg = new Map(leaves.map((i) => [i.id, 0]));
  const succ = new Map<string, string[]>();
  for (const [to, ps] of preds)
    for (const p of ps) {
      if (!leafIds.has(to) || !leafIds.has(p)) continue;
      indeg.set(to, (indeg.get(to) ?? 0) + 1);
      succ.set(p, [...(succ.get(p) ?? []), to]);
    }
  const urgency = (a: (typeof leaves)[number], b: (typeof leaves)[number]) =>
    (a.due ?? '9999').localeCompare(b.due ?? '9999') ||
    a.priority - b.priority ||
    a.rank.localeCompare(b.rank);
  const ready = leaves.filter((i) => indeg.get(i.id) === 0).sort(urgency);
  const free = new Map<string, { d: number; used: number }>();
  while (ready.length) {
    const it = ready.shift()!;
    let start = today;
    for (const p of preds.get(it.id) ?? [])
      if (span.has(p)) start = Math.max(start, nextWorkday(span.get(p)![1] + 1));
    if (it.notBefore) start = Math.max(start, nextWorkday(toNum(it.notBefore)));
    let s: [number, number];
    if (it.fixed) s = [toNum(it.fixed[0]), toNum(it.fixed[1])];
    else if (it.pinned) s = [toNum(it.pinned[0]), toNum(it.pinned[1])];
    else if (it.status === 'done' || it.status === 'dropped') {
      const f = it.finished ? toNum(it.finished) : today - 1;
      s = [it.started ? toNum(it.started) : f, f];
    } else if (it.kind === 'milestone') s = [start, start];
    else {
      const who = it.assigneeId;
      const effort = (it.estimateDays ?? 1) * (1 - (it.progress ?? 0) / 100);
      if (!who) s = [start, endOf(start, Math.max(1, Math.ceil(effort)))];
      else {
        // Fill each person's days in fractions, so several small tasks share a day.
        let { d, used } = free.get(who) ?? { d: today, used: 0 };
        if (d < start) [d, used] = [start, 0];
        if (used >= 1 - 1e-9) [d, used] = [nextWorkday(d + 1), 0];
        const first = d;
        let left = effort / (capacity.get(who) ?? 1);
        while (used + left > 1 + 1e-9) {
          left -= 1 - used;
          d = nextWorkday(d + 1);
          used = 0;
        }
        used += left;
        free.set(who, { d, used });
        s = [first, d];
      }
    }
    span.set(it.id, s);
    for (const n of succ.get(it.id) ?? []) {
      indeg.set(n, (indeg.get(n) ?? 0) - 1);
      if (indeg.get(n) === 0) {
        ready.push(byId.get(n)!);
        ready.sort(urgency);
      }
    }
  }
  // Anything left is in a dependency cycle: brief 11 reports these properly; here they sit at today.
  for (const it of leaves) if (!span.has(it.id)) span.set(it.id, [today, today]);

  // Parents and objectives span their children; childless ones sit at today.
  const children = new Map<string, string[]>();
  for (const it of input.items)
    if (it.parentId) children.set(it.parentId, [...(children.get(it.parentId) ?? []), it.id]);
  const roll = (id: string): [number, number] => {
    const kids = children.get(id) ?? [];
    if (!kids.length) return place(id);
    const spans = kids.map(roll);
    const s: [number, number] = [Math.min(...spans.map((x) => x[0])), Math.max(...spans.map((x) => x[1]))];
    span.set(id, s);
    return s;
  };
  for (const it of input.items) if (!it.parentId) roll(it.id);

  const items: Record<string, ItemSchedule> = {};
  const objectives: Record<string, ObjectiveHealth> = {};
  for (const it of input.items) {
    const [s, e] = span.get(it.id) ?? place(it.id);
    const late = it.due && it.status !== 'done' && it.status !== 'dropped' && e > toNum(it.due);
    items[it.id] = {
      start: toDay(s),
      end: toDay(e),
      lateStart: toDay(s),
      lateEnd: toDay(e),
      slackDays: 0,
      critical: false,
      state: late ? 'late' : 'ok',
      reasons: [],
    };
    if (it.kind === 'objective') {
      const margin = it.due ? toNum(it.due) - e : 0;
      const h: ObjectiveHealth = {
        projectedEnd: toDay(e),
        marginDays: margin,
        state: margin < 0 ? 'late' : 'ok',
        criticalPath: [],
      };
      if (it.due) h.target = it.due;
      objectives[it.id] = h;
    }
  }
  return { items, objectives, load: [], problems: [] };
}

export function diff(before: Output, after: Output): Diff {
  const moved: Diff['moved'] = [];
  const newlyLate: string[] = [];
  const newlyAtRisk: string[] = [];
  const recovered: string[] = [];
  for (const [id, a] of Object.entries(after.items)) {
    const b = before.items[id];
    if (!b) continue;
    if (a.start !== b.start || a.end !== b.end)
      moved.push({
        id,
        before: [b.start, b.end],
        after: [a.start, a.end],
        startDelta: toNum(a.start) - toNum(b.start),
        endDelta: toNum(a.end) - toNum(b.end),
      });
    if (a.state === 'late' && b.state !== 'late') newlyLate.push(id);
    else if (a.state === 'at_risk' && b.state === 'ok') newlyAtRisk.push(id);
    else if (a.state === 'ok' && b.state !== 'ok') recovered.push(id);
  }
  const objectives: Diff['objectives'] = [];
  for (const [id, a] of Object.entries(after.objectives)) {
    const b = before.objectives[id];
    if (b && (a.projectedEnd !== b.projectedEnd || a.marginDays !== b.marginDays || a.state !== b.state))
      objectives.push({
        id,
        projectedBefore: b.projectedEnd,
        projectedAfter: a.projectedEnd,
        marginBefore: b.marginDays,
        marginAfter: a.marginDays,
        stateBefore: b.state,
        stateAfter: a.state,
      });
  }
  return { moved, newlyLate, newlyAtRisk, recovered, objectives, overloads: [] };
}
