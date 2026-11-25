/* Model steps -> shared operations. Every reference must resolve to something the person can see, or the step is
   skipped with a reason; dates must be real days; owners must be listed people. Pure, so it is unit-tested. */
import { proposalSchema, type Op, type Proposal, type Status } from '@mentat/shared';
import type { AgentInput } from './types.ts';
import type { AgentOutput, Step } from './schema.ts';

export interface Converted {
  proposal: Proposal | null;
  skipped: { step: number; reason: string }[];
}

const isDay = (s: string | null): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function toProposal(
  out: AgentOutput,
  input: AgentInput,
  origin: Proposal['origin'] = 'command',
): Converted {
  const ws = input.workspace;
  const byKey = new Map(ws.items.map((i) => [i.key.toUpperCase(), i]));
  const tmpFor = new Map<string, string>();
  const skipped: Converted['skipped'] = [];
  const ops: Op[] = [];

  const person = (name: string | null): string | null | undefined => {
    if (name == null) return undefined;
    const n = name.trim().toLowerCase();
    if (n === 'nobody' || n === '') return null;
    if (n === 'me' || n === 'myself') return input.me.id;
    const m =
      ws.members.find((x) => x.name.toLowerCase() === n) ??
      ws.members.find((x) => x.name.toLowerCase().split(' ')[0] === n.split(' ')[0]);
    return m ? m.id : undefined;
  };
  const stream = (name: string | null) =>
    name ? ws.workstreams.find((w) => w.name.toLowerCase() === name.trim().toLowerCase())?.id : undefined;
  /** An existing visible item's id, or the temporary id of an item created earlier in this set. */
  const resolve = (ref: string | null): string | undefined => {
    if (!ref) return undefined;
    const r = ref.trim();
    return byKey.get(r.toUpperCase())?.id ?? tmpFor.get(r);
  };

  const fields = (s: Step, i: number) => {
    const f: Record<string, unknown> = {};
    if (s.title) f.title = s.title.trim().slice(0, 300);
    if (s.status) f.status = s.status as Status;
    const owner = person(s.owner);
    if (s.owner != null && owner === undefined)
      skipped.push({ step: i, reason: `nobody called “${s.owner}”; owner left as is` });
    else if (owner !== undefined) f.assignee_id = owner;
    if (s.estimate_days != null && s.estimate_days >= 0 && s.estimate_days <= 250)
      f.estimate_days = s.estimate_days;
    if (s.due_on != null) {
      if (isDay(s.due_on)) {
        f.due_on = s.due_on;
        f.due_kind = s.due_kind ?? 'soft';
      } else skipped.push({ step: i, reason: `“${s.due_on}” is not a date; due date left out` });
    }
    const w = stream(s.workstream);
    if (w) f.workstream_id = w;
    if (s.waiting_on) f.waiting_on = s.waiting_on.slice(0, 300);
    if (s.description) f.description = s.description.slice(0, 20000);
    return f;
  };

  // Creations may name a parent created later in the list: take them in an order where parents come first.
  const pending = out.steps.map((s, i) => ({ s, i }));
  let progress = true;
  while (pending.length && progress) {
    progress = false;
    for (let k = 0; k < pending.length; k++) {
      const { s, i } = pending[k]!;
      const parentNew = s.parent && !byKey.has(s.parent.trim().toUpperCase()) && !tmpFor.has(s.parent.trim());
      const parentLater =
        parentNew && pending.some((p) => p.s.action === 'create' && p.s.ref.trim() === s.parent!.trim());
      if (parentLater) continue;
      pending.splice(k--, 1);
      progress = true;
      emit(s, i);
    }
  }
  for (const { i } of pending) skipped.push({ step: i, reason: 'its parent could not be placed' });

  function emit(s: Step, i: number): void {
    const why = s.why?.slice(0, 300);
    if (s.action === 'create') {
      if (!s.title?.trim()) return void skipped.push({ step: i, reason: 'a new item needs a title' });
      const label = s.ref.trim();
      const tmp = `tmp_${(tmpFor.size + 1).toString()}`;
      const parent = s.parent ? resolve(s.parent) : null;
      if (s.parent && !parent) return void skipped.push({ step: i, reason: `parent ${s.parent} not found` });
      tmpFor.set(label, tmp);
      ops.push({
        op: 'item.create',
        tmp,
        item: {
          kind: s.kind ?? 'task',
          title: s.title.trim(),
          parent: parent ?? null,
          status: 'todo',
          ...fields(s, i),
          source: 'agent',
        } as Extract<Op, { op: 'item.create' }>['item'],
        why,
      });
      afterDeps(s, tmp, i);
      return;
    }
    const id = resolve(s.ref);
    if (!id) return void skipped.push({ step: i, reason: `${s.ref} not found` });
    if (s.action === 'archive') return void ops.push({ op: 'item.archive', id, why });
    const set = fields(s, i);
    if (Object.keys(set).length) ops.push({ op: 'item.update', id, set, why });
    if (s.parent) {
      const p = resolve(s.parent);
      if (p && p !== id) ops.push({ op: 'item.move', id, parent: p, after: null, why });
      else skipped.push({ step: i, reason: `parent ${s.parent} not found` });
    }
    afterDeps(s, id, i);
  }
  function afterDeps(s: Step, to: string, i: number): void {
    for (const a of s.after ?? []) {
      const from = resolve(a);
      if (!from) skipped.push({ step: i, reason: `${a} (to wait for) not found` });
      else if (from !== to) ops.push({ op: 'dep.add', from, to, lag_days: 0 });
    }
  }

  if (!ops.length) return { proposal: null, skipped };
  const parsed = proposalSchema.safeParse({
    title: out.change_title || 'Changes from Mentat',
    rationale: out.rationale,
    origin,
    ops,
  });
  if (!parsed.success) {
    skipped.push({ step: -1, reason: parsed.error.issues.map((x) => x.message).join('; ') });
    return { proposal: null, skipped };
  }
  return { proposal: parsed.data, skipped };
}
