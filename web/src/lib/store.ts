/* Every change to work goes through here: views call these actions and never touch Supabase or the cache directly.
   Real mode: the cache updates at once (optimistic), the database write follows, and a failure rolls back with a message.
   Demo mode: changes apply to an in-browser copy of the invented data, kept across reloads until "Reset demo". */
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { ItemRow, MemberRow, Op } from '@mentat/shared';
import { create } from 'zustand';
import seed from '../demo/seed.json';
import { DEMO, supabase } from './supabase.ts';
import { useMe } from './session.tsx';
import type { Workspace } from './data.ts';

// ---------- messages (with an optional Undo) ----------

export interface Toast {
  id: number;
  text: string;
  tone?: 'info' | 'error';
  undo?: () => void;
}
export const useToasts = create<{
  list: Toast[];
  push: (t: Omit<Toast, 'id'>) => void;
  drop: (id: number) => void;
}>((set) => ({
  list: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ list: [...s.list.slice(-2), { ...t, id }] }));
    setTimeout(() => set((s) => ({ list: s.list.filter((x) => x.id !== id) })), t.undo ? 7000 : 4000);
  },
  drop: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
}));
const toast = (t: Omit<Toast, 'id'>) => useToasts.getState().push(t);

// ---------- which item is open in the drawer ----------

export const useOpenItem = create<{ id: string | null; open: (id: string | null) => void }>((set) => ({
  id: null,
  open: (id) => set({ id }),
}));

// ---------- demo database ----------

/** A proposal waiting in the brain (a decision or promise with no answer yet). Read-only in Mentat for now. */
export interface BrainProposal {
  id: string;
  title: string;
  who: string | null;
  date: string | null;
}
type DemoDb = Workspace & {
  meta?: { takenAt: string; source: 'brain' | 'seed' };
  proposals?: BrainProposal[];
};

// The founders' brain snapshot when the dev server has one (npm run brain:snapshot), else the invented seed.
// Edits are kept per snapshot, so taking a new snapshot starts fresh.
let base: DemoDb = { ...(seed as unknown as DemoDb), meta: { takenAt: '', source: 'seed' } };
let demoKey = 'mentat-demo-v2:seed';
let demoDb: DemoDb | null = null;

/** Called once before the app renders in demo mode. */
export async function initDemo(): Promise<void> {
  try {
    const r = await fetch('/__local/snapshot', { cache: 'no-store' });
    if (r.ok) {
      base = (await r.json()) as DemoDb;
      demoKey = `mentat-demo-v2:brain:${base.meta?.takenAt ?? ''}`;
    }
  } catch {
    /* no dev server endpoint: use the seed */
  }
  try {
    const raw = localStorage.getItem(demoKey);
    if (raw) demoDb = { ...base, ...(JSON.parse(raw) as Partial<DemoDb>) };
  } catch {
    /* fall back to the snapshot or seed */
  }
}
export const demoData = (): DemoDb => (demoDb ??= structuredClone(base));
function saveDemo(): void {
  try {
    const { items, deps } = demoData();
    localStorage.setItem(demoKey, JSON.stringify({ items, deps }));
  } catch {
    /* private window: changes last for this visit */
  }
}
export function resetDemo(qc: QueryClient): void {
  demoDb = structuredClone(base);
  try {
    localStorage.removeItem(demoKey);
  } catch {
    /* nothing stored */
  }
  void qc.invalidateQueries({ queryKey: ['workspace'] });
}

// ---------- actions ----------

export type ItemPatch = Partial<
  Pick<
    ItemRow,
    | 'title'
    | 'description'
    | 'status'
    | 'priority'
    | 'assignee_id'
    | 'estimate_days'
    | 'progress'
    | 'due_on'
    | 'due_kind'
    | 'not_before'
    | 'waiting_on'
    | 'parent_id'
    | 'workstream_id'
    | 'founders_only'
    | 'rank'
    | 'archived_at'
    | 'started_on'
    | 'finished_on'
  >
>;

export interface NewItem {
  title: string;
  kind?: ItemRow['kind'];
  parent_id?: string | null;
  status?: ItemRow['status'];
  assignee_id?: string | null;
  workstream_id?: string | null;
  space_id?: string;
  estimate_days?: number | null;
  description?: string | null;
  due_on?: string | null;
  due_kind?: ItemRow['due_kind'];
  waiting_on?: string | null;
  source?: ItemRow['source'];
}

const todayISO = () => new Date().toISOString().slice(0, 10);

/** Status changes also record when work started and finished, so people never type those dates. */
function withActuals(item: ItemRow, patch: ItemPatch): ItemPatch {
  if (!patch.status || patch.status === item.status) return patch;
  const p: ItemPatch = { ...patch };
  if (patch.status === 'doing' && !item.started_on) p.started_on = todayISO();
  if (patch.status === 'done' || patch.status === 'dropped') p.finished_on = todayISO();
  else if (item.finished_on) p.finished_on = null;
  return p;
}

/** A rank that sorts after every rank in the list. */
export function rankAfter(ranks: string[]): string {
  const last = [...ranks].sort().at(-1) ?? 'm';
  return last + 'm';
}

export function useActions() {
  const qc = useQueryClient();
  const me = useMe();
  const key = ['workspace', me.id];

  const current = (): Workspace | undefined => qc.getQueryData<Workspace>(key);
  const setItems = (fn: (items: ItemRow[]) => ItemRow[]) =>
    qc.setQueryData<Workspace>(key, (ws) => (ws ? { ...ws, items: fn(ws.items) } : ws));

  async function update(
    id: string,
    patch: ItemPatch,
    opts: { quiet?: boolean; label?: string } = {},
  ): Promise<void> {
    const ws = current();
    const before = ws?.items.find((i) => i.id === id);
    if (!before) return;
    const full = withActuals(before, patch);
    const undoPatch = Object.fromEntries(
      Object.keys(full).map((k) => [k, before[k as keyof ItemRow]]),
    ) as ItemPatch;

    if (DEMO) {
      const db = demoData();
      db.items = db.items.map((i) =>
        i.id === id ? { ...i, ...full, updated_at: new Date().toISOString() } : i,
      );
      saveDemo();
      await qc.invalidateQueries({ queryKey: ['workspace'] });
    } else {
      setItems((items) => items.map((i) => (i.id === id ? { ...i, ...full } : i)));
      const { error } = await supabase!.from('items').update(full).eq('id', id);
      if (error) {
        setItems((items) => items.map((i) => (i.id === id ? before : i)));
        toast({ text: `Not saved: ${error.message}`, tone: 'error' });
        return;
      }
    }
    if (!opts.quiet && opts.label)
      toast({ text: opts.label, undo: () => void update(id, undoPatch, { quiet: true }) });
  }

  async function createItem(n: NewItem): Promise<ItemRow | undefined> {
    const ws = current();
    if (!ws) return;
    const parent = n.parent_id ? ws.items.find((i) => i.id === n.parent_id) : undefined;
    const space =
      n.space_id ??
      parent?.space_id ??
      (me.role === 'founder'
        ? (ws.spaces.find((s) => s.key === 'company') ?? ws.spaces[0])?.id
        : ws.spaces.find((s) => !s.founders_only)?.id);
    if (!space) {
      toast({ text: 'You are not in any space yet. Ask a founder to add you to one.', tone: 'error' });
      return;
    }
    const siblings = ws.items
      .filter((i) => (i.parent_id ?? null) === (n.parent_id ?? null))
      .map((i) => i.rank);
    const fields = {
      kind: n.kind ?? 'task',
      title: n.title.trim(),
      parent_id: n.parent_id ?? null,
      space_id: space,
      workstream_id: n.workstream_id ?? parent?.workstream_id ?? null,
      founders_only: parent?.founders_only ?? false,
      status: n.status ?? 'todo',
      assignee_id: n.assignee_id === undefined ? me.id : n.assignee_id,
      estimate_days: n.estimate_days ?? null,
      description: n.description ?? null,
      due_on: n.due_on ?? null,
      due_kind: n.due_on ? (n.due_kind ?? 'soft') : null,
      waiting_on: n.waiting_on ?? null,
      source: n.source ?? 'manual',
      rank: rankAfter(siblings),
    };

    if (DEMO) {
      const db = demoData();
      const max = Math.max(0, ...db.items.map((i) => Number(i.key.replace('MNT-', '')) || 0));
      const now = new Date().toISOString();
      const row: ItemRow = {
        id: crypto.randomUUID(),
        key: `MNT-${max + 1}`,
        priority: 3,
        progress: null,
        not_before: null,
        pinned_start: null,
        pinned_end: null,
        started_on: null,
        finished_on: null,
        source_ref: null,
        fields: {},
        created_by: me.id,
        created_at: now,
        updated_at: now,
        archived_at: null,
        ...fields,
      };
      db.items = [...db.items, row];
      saveDemo();
      await qc.invalidateQueries({ queryKey: ['workspace'] });
      return row;
    }
    const { data, error } = await supabase!.from('items').insert(fields).select('*').single<ItemRow>();
    if (error) {
      toast({ text: `Not added: ${error.message}`, tone: 'error' });
      return;
    }
    setItems((items) => [...items, data]);
    return data;
  }

  /** Archive, never delete. Undo brings it back. */
  async function archive(id: string): Promise<void> {
    const title = current()?.items.find((i) => i.id === id)?.title ?? 'Item';
    await update(id, { archived_at: new Date().toISOString() }, { quiet: true });
    if (!DEMO) setItems((items) => items.filter((i) => i.id !== id));
    toast({ text: `Archived “${title}”`, undo: () => void unarchive(id) });
  }
  async function unarchive(id: string): Promise<void> {
    if (DEMO) {
      const db = demoData();
      db.items = db.items.map((i) => (i.id === id ? { ...i, archived_at: null } : i));
      saveDemo();
      await qc.invalidateQueries({ queryKey: ['workspace'] });
      return;
    }
    const { error } = await supabase!.from('items').update({ archived_at: null }).eq('id', id);
    if (error) toast({ text: `Not restored: ${error.message}`, tone: 'error' });
    await qc.invalidateQueries({ queryKey: key });
  }

  /** "This waits for that." Duplicates and links to oneself are ignored. */
  async function addDep(from: string, to: string): Promise<void> {
    if (from === to) return;
    if (DEMO) {
      const db = demoData();
      if (!db.deps.some((d) => d.from_id === from && d.to_id === to))
        db.deps = [...db.deps, { from_id: from, to_id: to, lag_days: 0 }];
      saveDemo();
      await qc.invalidateQueries({ queryKey: ['workspace'] });
      return;
    }
    const { error } = await supabase!.from('deps').insert({ from_id: from, to_id: to, lag_days: 0 });
    if (error && error.code !== '23505') toast({ text: `Link not saved: ${error.message}`, tone: 'error' });
    await qc.invalidateQueries({ queryKey: key });
  }

  /** Apply the chosen operations of a change set, in order. Returns how many were applied. Operations that
      depend on an item the person left out are left out too. */
  async function applyOps(ops: Op[], chosen: Set<number>): Promise<{ applied: number; created: string[] }> {
    const dropped = new Set<string>();
    ops.forEach((o, i) => o.op === 'item.create' && !chosen.has(i) && dropped.add(o.tmp));
    const refs = (o: Op): string[] =>
      o.op === 'item.create'
        ? [o.item.parent ?? '']
        : o.op === 'dep.add' || o.op === 'dep.remove'
          ? [o.from, o.to]
          : 'id' in o
            ? [o.id]
            : [];
    const ids = new Map<string, string>();
    const real = (r: string | null | undefined) => (r ? (ids.get(r) ?? r) : null);
    const created: string[] = [];
    let applied = 0;
    for (const [i, o] of ops.entries()) {
      if (!chosen.has(i) || refs(o).some((r) => dropped.has(r))) {
        if (o.op === 'item.create') dropped.add(o.tmp);
        continue;
      }
      if (o.op === 'item.create') {
        const { kind, title, parent, ...rest } = o.item;
        const row = await createItem({
          title: title!,
          kind: kind!,
          parent_id: real(parent),
          status: rest.status,
          assignee_id: rest.assignee_id ?? null,
          workstream_id: rest.workstream_id ?? null,
          estimate_days: rest.estimate_days ?? null,
          description: rest.description ?? null,
          due_on: rest.due_on ?? null,
          due_kind: rest.due_kind ?? null,
          waiting_on: rest.waiting_on ?? null,
          source: 'agent',
        });
        if (row) {
          ids.set(o.tmp, row.id);
          created.push(row.id);
          applied++;
        }
      } else if (o.op === 'item.update') {
        await update(real(o.id)!, o.set as ItemPatch, { quiet: true });
        applied++;
      } else if (o.op === 'item.move') {
        await update(real(o.id)!, { parent_id: real(o.parent) }, { quiet: true });
        applied++;
      } else if (o.op === 'item.archive') {
        await update(real(o.id)!, { archived_at: new Date().toISOString() }, { quiet: true });
        applied++;
      } else if (o.op === 'dep.add') {
        await addDep(real(o.from)!, real(o.to)!);
        applied++;
      }
    }
    return { applied, created };
  }

  return { update, createItem, archive, addDep, applyOps };
}

export const memberName = (members: MemberRow[], id: string | null): string =>
  members.find((m) => m.id === id)?.name ?? 'Unassigned';
