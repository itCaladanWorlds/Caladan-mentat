/* Turn database rows into the engine's Input, the same way in the browser and in Edge Functions. */
import type { DepRow, ItemRow, MemberRow, TimeOffRow, Day } from './model.ts';
import type { EngineItem, Input } from './engine-types.ts';

export interface Workspace {
  items: ItemRow[];
  deps: DepRow[];
  members: MemberRow[];
  timeOff?: TimeOffRow[];
  holidays?: Day[];
}

export function toEngineItem(r: ItemRow): EngineItem {
  const it: EngineItem = { id: r.id, kind: r.kind, status: r.status, priority: r.priority, rank: r.rank };
  if (r.parent_id) it.parentId = r.parent_id;
  if (r.assignee_id) it.assigneeId = r.assignee_id;
  if (r.estimate_days != null) it.estimateDays = Number(r.estimate_days);
  if (r.progress != null) it.progress = r.progress;
  if (r.due_on) it.due = r.due_on;
  if (r.due_kind) it.dueKind = r.due_kind;
  if (r.not_before) it.notBefore = r.not_before;
  if (r.pinned_start && r.pinned_end) it.pinned = [r.pinned_start, r.pinned_end];
  if (r.started_on) it.started = r.started_on;
  if (r.finished_on) it.finished = r.finished_on;
  return it;
}

/** Archived items are left out; dependencies touching them are dropped. */
export function buildInput(ws: Workspace, today: Day, options?: Input['options']): Input {
  const live = ws.items.filter((i) => !i.archived_at);
  const ids = new Set(live.map((i) => i.id));
  const input: Input = {
    today,
    items: live.map(toEngineItem),
    deps: ws.deps
      .filter((d) => ids.has(d.from_id) && ids.has(d.to_id))
      .map((d) => ({ from: d.from_id, to: d.to_id, lagDays: d.lag_days })),
    people: ws.members
      .filter((m) => m.active)
      .map((m) => ({
        id: m.id,
        capacity: m.capacity,
        workdays: m.workdays,
        timeOff: (ws.timeOff ?? []).filter((t) => t.member_id === m.id).map((t) => [t.from_day, t.to_day]),
      })),
    calendar: { holidays: ws.holidays ?? [] },
  };
  if (options) input.options = options;
  return input;
}
