/* Talking to Mentat's agent, and keeping its proposals until a person decides.
   Today the agent runs in the dev server (web/dev/run-agent.ts); with Supabase it becomes an Edge Function and the
   proposals become change_sets rows (docs/DATA-MODEL.md). The browser never holds the model key either way. */
import { create } from 'zustand';
import {
  buildInput,
  type Day,
  type Diff,
  type ItemRow,
  type Op,
  type Output,
  type Proposal,
} from '@mentat/shared';
import { diff, schedule } from '@mentat/engine';
import type { Workspace } from './data.ts';
import { todayISO } from './data.ts';

export interface AgentReply {
  answer: string;
  questions: string[];
  proposal: Proposal | null;
  skipped: { step: number; reason: string }[];
  model: string;
  usage: { input: number; output: number; cacheRead: number; costUsd: number };
  ms: number;
}

export interface StoredProposal {
  id: string;
  ask: string;
  askedBy: string;
  at: string;
  reply: AgentReply;
  status: 'proposed' | 'applied' | 'partly_applied' | 'rejected';
}

const KEY = 'mentat-proposals-v1';
const load = (): StoredProposal[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as StoredProposal[];
  } catch {
    return [];
  }
};
const save = (list: StoredProposal[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    /* private window */
  }
};

export const useProposals = create<{
  list: StoredProposal[];
  add: (p: StoredProposal) => void;
  mark: (id: string, status: StoredProposal['status']) => void;
}>((set, get) => ({
  list: load(),
  add: (p) => {
    const list = [p, ...get().list];
    save(list);
    set({ list });
  },
  mark: (id, status) => {
    const list = get().list.map((p) => (p.id === id ? { ...p, status } : p));
    save(list);
    set({ list });
  },
}));

/** Spend so far this month, from the stored runs. */
export const monthSpend = (list: StoredProposal[]): number => {
  const month = new Date().toISOString().slice(0, 7);
  return list.filter((p) => p.at.startsWith(month)).reduce((s, p) => s + (p.reply.usage?.costUsd ?? 0), 0);
};

export async function ask(
  text: string,
  ws: Workspace,
  me: { id: string; name: string },
  sched: Output | undefined,
  focusKey?: string | null,
): Promise<AgentReply> {
  const body = {
    text,
    today: todayISO(),
    me,
    focusKey: focusKey ?? null,
    workspace: {
      members: ws.members
        .filter((m) => m.active)
        .map((m) => ({ id: m.id, name: m.name, role: m.role, capacity: m.capacity })),
      workstreams: ws.workstreams.map((w) => ({ id: w.id, name: w.name })),
      items: ws.items.map((i) => ({
        id: i.id,
        key: i.key,
        kind: i.kind,
        title: i.title,
        status: i.status,
        assignee_id: i.assignee_id,
        parent_id: i.parent_id,
        due_on: i.due_on,
        estimate_days: i.estimate_days == null ? null : Number(i.estimate_days),
        workstream_id: i.workstream_id,
        planned: sched?.items[i.id]
          ? ([sched.items[i.id]!.start, sched.items[i.id]!.end] as [Day, Day])
          : undefined,
        late: sched?.items[i.id]?.state === 'late' || undefined,
      })),
    },
  };
  let r: Response;
  try {
    r = await fetch('/__local/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Mentat could not be reached. Is the dev server running?');
  }
  const data = (await r.json().catch(() => ({}))) as AgentReply & { error?: string };
  if (!r.ok || data.error) {
    if (r.status === 404)
      throw new Error('The agent runs only on the local dev server for now (npm run dev:demo).');
    throw new Error(data.error ?? `Mentat failed (${r.status}).`);
  }
  return data;
}

// ---------- preview: what a change set would do to the schedule ----------

export interface Preview {
  /** Item rows with the change set applied; new items carry their temporary id. */
  items: ItemRow[];
  before: Output;
  after: Output;
  diff: Diff;
}

/** Apply operations to a copy of the workspace and schedule both versions. Pure; nothing is saved. */
export function preview(ws: Workspace, ops: Op[], chosen?: Set<number>): Preview {
  const items = ws.items.map((i) => ({ ...i }));
  const deps = [...ws.deps];
  const byId = new Map(items.map((i) => [i.id, i]));
  ops.forEach((o, n) => {
    if (chosen && !chosen.has(n)) return;
    if (o.op === 'item.create') {
      const parent = o.item.parent ? byId.get(o.item.parent) : undefined;
      if (o.item.parent && !parent) return; // its parent was left out
      const row: ItemRow = {
        id: o.tmp,
        key: 'New',
        kind: o.item.kind ?? 'task',
        parent_id: o.item.parent ?? null,
        space_id: parent?.space_id ?? ws.spaces[0]?.id ?? '',
        workstream_id: o.item.workstream_id ?? parent?.workstream_id ?? null,
        founders_only: parent?.founders_only ?? false,
        title: o.item.title ?? '',
        description: o.item.description ?? null,
        status: o.item.status ?? 'todo',
        priority: o.item.priority ?? 3,
        assignee_id: o.item.assignee_id ?? null,
        estimate_days: o.item.estimate_days ?? null,
        progress: null,
        due_on: o.item.due_on ?? null,
        due_kind: o.item.due_kind ?? null,
        not_before: null,
        pinned_start: null,
        pinned_end: null,
        waiting_on: o.item.waiting_on ?? null,
        started_on: null,
        finished_on: null,
        rank: `z${String(n).padStart(4, '0')}`,
        source: 'agent',
        source_ref: null,
        fields: {},
        created_by: null,
        created_at: '',
        updated_at: '',
        archived_at: null,
      };
      items.push(row);
      byId.set(row.id, row);
    } else if (o.op === 'item.update') Object.assign(byId.get(o.id) ?? {}, o.set);
    else if (o.op === 'item.move') {
      const it = byId.get(o.id);
      if (it) it.parent_id = o.parent;
    } else if (o.op === 'item.archive') {
      const it = byId.get(o.id);
      if (it) it.archived_at = 'preview';
    } else if (o.op === 'dep.add' && byId.has(o.from) && byId.has(o.to))
      deps.push({ from_id: o.from, to_id: o.to, lag_days: o.lag_days });
  });
  const today = todayISO();
  const before = schedule(buildInput(ws, today));
  const after = schedule(buildInput({ ...ws, items, deps }, today));
  return { items, before, after, diff: diff(before, after) };
}
