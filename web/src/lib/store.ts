/* Every change to work goes through here: views call these actions and never touch Supabase or the cache directly.
   Real mode: the cache updates at once (optimistic), the database write follows, and a failure rolls back with a message.
   Demo mode: changes apply to an in-browser copy of the invented data, kept across reloads until "Reset demo". */
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { DepRow, ItemRow, MemberRow, Op } from '@mentat/shared';
import { create } from 'zustand';
import seed from '../demo/seed.json';
import { DEMO, supabase } from './supabase.ts';
import { useMe } from './session.tsx';
import { brainLocked, brainRef, brainStatus, brainWrite } from './brainLink.ts';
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

// The founders' live brain preview when the dev server has one (it refreshes it every few minutes), else the
// invented seed. Edits made in Mentat are kept as a layer over the data: fields changed on existing items, items
// added here, and links added here. When the brain refreshes, the layer is put back on top of the new data, so
// nothing you did is lost; an item the brain no longer has (a step closed or replaced there) simply drops out.
let base: DemoDb = { ...(seed as unknown as DemoDb), meta: { takenAt: '', source: 'seed' } };
let demoKey = 'mentat-demo-v3:seed';
let demoDb: DemoDb | null = null;

interface Layer {
  changed: Record<string, Partial<ItemRow>>;
  added: ItemRow[];
  links: DepRow[];
}

/** One source of truth: on an item mirrored from the brain, what the brain says about title, date, owner and
    whether it is open or closed always wins. Mentat keeps only its own details (effort, order, notes) and its finer
    words for "open" (to do, doing, waiting) while the brain still says open. */
function brainWins(i: ItemRow, patch: Partial<ItemRow>): Partial<ItemRow> {
  if (i.source !== 'brain') return patch;
  const p = { ...patch };
  for (const f of ['title', 'due_on', 'due_kind', 'assignee_id', 'archived_at'] as const) delete p[f];
  if (p.status !== undefined && brainStatus(p.status) !== brainStatus(i.status)) {
    delete p.status;
    delete p.finished_on;
  }
  return p;
}

/** What differs between the data as edited and the data as loaded. */
export function layerOf(db: DemoDb, from: DemoDb): Layer {
  const was = new Map(from.items.map((i) => [i.id, i]));
  const changed: Layer['changed'] = {};
  const added: ItemRow[] = [];
  for (const i of db.items) {
    const b = was.get(i.id);
    if (!b) {
      added.push(i);
      continue;
    }
    const patch: Partial<ItemRow> = {};
    for (const k of Object.keys(i) as (keyof ItemRow)[])
      if (k !== 'updated_at' && JSON.stringify(i[k]) !== JSON.stringify(b[k]))
        (patch as Record<string, unknown>)[k] = i[k];
    if (Object.keys(patch).length) changed[i.id] = patch;
  }
  const had = new Set(from.deps.map((d) => `${d.from_id}>${d.to_id}`));
  return { changed, added, links: db.deps.filter((d) => !had.has(`${d.from_id}>${d.to_id}`)) };
}

export function withLayer(b: DemoDb, l: Layer): DemoDb {
  const db = structuredClone(b);
  db.items = [
    ...db.items.map((i) => (l.changed[i.id] ? { ...i, ...brainWins(i, l.changed[i.id]!) } : i)),
    ...l.added,
  ];
  const ids = new Set(db.items.map((i) => i.id));
  db.deps = db.deps.filter((d) => ids.has(d.from_id) && ids.has(d.to_id));
  const have = new Set(db.deps.map((d) => `${d.from_id}>${d.to_id}`));
  db.deps = [
    ...db.deps,
    ...l.links.filter((d) => ids.has(d.from_id) && ids.has(d.to_id) && !have.has(`${d.from_id}>${d.to_id}`)),
  ];
  return db;
}

function readLayer(): Layer | null {
  try {
    const raw = localStorage.getItem(demoKey);
    return raw ? (JSON.parse(raw) as Layer) : null;
  } catch {
    return null;
  }
}

/** Called once before the app renders in demo mode. */
export async function initDemo(): Promise<void> {
  try {
    const r = await fetch('/__local/snapshot', { cache: 'no-store' });
    if (r.ok) {
      base = (await r.json()) as DemoDb;
      demoKey = 'mentat-demo-v3:brain';
    }
  } catch {
    /* no dev server endpoint: use the seed */
  }
  const layer = readLayer();
  demoDb = layer ? withLayer(base, layer) : structuredClone(base);
}
export const demoData = (): DemoDb => (demoDb ??= structuredClone(base));
function saveDemo(): void {
  try {
    localStorage.setItem(demoKey, JSON.stringify(layerOf(demoData(), base)));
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

/** Load the latest brain snapshot from the dev server and put this browser's edits back on top. */
export async function reloadBrain(qc: QueryClient): Promise<boolean> {
  if (base.meta?.source !== 'brain') return false;
  const r = await fetch('/__local/snapshot', { cache: 'no-store' });
  if (!r.ok) return false;
  const next = (await r.json()) as DemoDb;
  if (next.meta?.takenAt === base.meta?.takenAt) return false;
  const layer = layerOf(demoData(), base);
  base = next;
  demoDb = withLayer(base, layer);
  saveDemo();
  await qc.invalidateQueries({ queryKey: ['workspace'] });
  return true;
}
export const brainTakenAt = (): string | null =>
  base.meta?.source === 'brain' ? (base.meta.takenAt ?? null) : null;

// ---------- writing to the brain ----------

/** Send one step change to the brain through the dev server. Says why in a message if the brain refuses. */
async function writeBrain(
  docs: string[],
  expect: Record<string, string>,
  change: Record<string, string>,
  note: string,
): Promise<boolean> {
  try {
    const r = await fetch('/__local/brain-step', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docs, expect, change, note }),
    });
    const body = (await r.json()) as {
      ok: boolean;
      error?: string;
      results?: { doc: string; ok: boolean; error?: string }[];
    };
    if (body.ok) return true;
    const why =
      body.error ??
      body.results
        ?.filter((x) => !x.ok)
        .map((x) => `${x.doc}: ${x.error}`)
        .join('; ') ??
      `error ${r.status}`;
    toast({ text: `The brain did not accept this, so nothing changed: ${why}`, tone: 'error' });
    return false;
  } catch {
    toast({ text: 'The brain could not be reached, so nothing changed.', tone: 'error' });
    return false;
  }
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
    // Archiving something the brain holds would hide it here while the brain still has it: a step or promise is
    // dropped in the brain instead; a goal, deal or investor is changed in the brain only.
    if (patch.archived_at && brainRef(before)) {
      if (brainLocked(before)) {
        toast({
          text: 'This comes from the brain, which Mentat only reads for now. Change it in the brain, or ask Grok.',
          tone: 'error',
        });
        return;
      }
      const { archived_at: _ignored, ...rest } = patch;
      patch = { ...rest, status: 'dropped' };
    }
    const full = withActuals(before, patch);
    const undoPatch = Object.fromEntries(
      Object.keys(full).map((k) => [k, before[k as keyof ItemRow]]),
    ) as ItemPatch;

    // Mirrored from the brain: the brain changes first, or nothing changes.
    const bw = brainWrite(before, full, ws?.members ?? []);
    if (bw.kind === 'refuse') {
      toast({ text: bw.reason, tone: 'error' });
      return;
    }
    if (bw.kind === 'write') {
      const ok = await writeBrain(
        bw.docs,
        bw.expect,
        bw.change,
        `${me.name} ${bw.summary} “${before.title.slice(0, 80)}”`,
      );
      if (!ok) {
        // The brain refused (often: the step changed there). Show what the brain holds now.
        void reloadBrain(qc);
        return;
      }
    }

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
    if (bw.kind === 'write') void reloadBrain(qc);
    if (!opts.quiet && (opts.label || bw.kind === 'write'))
      toast({
        text: bw.kind === 'write' ? `${opts.label ?? 'Saved'}. The brain is updated too.` : opts.label!,
        undo: () => void update(id, undoPatch, { quiet: true }),
      });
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
      // On the brain preview, items added here get their own key series (MNT-L1, MNT-L2, ...) so they never
      // collide with numbers the brain's items take later.
      const local = base.meta?.source === 'brain';
      const max = Math.max(
        0,
        ...db.items.map((i) => Number(i.key.replace(local ? 'MNT-L' : 'MNT-', '')) || 0),
      );
      const now = new Date().toISOString();
      const row: ItemRow = {
        id: crypto.randomUUID(),
        key: local ? `MNT-L${max + 1}` : `MNT-${max + 1}`,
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
    const item = current()?.items.find((i) => i.id === id);
    // A brain item is dropped in the brain (or refused), never just hidden here; update() decides and says so.
    if (item && brainRef(item))
      return update(id, { archived_at: new Date().toISOString() }, { label: 'Dropped' });
    const title = item?.title ?? 'Item';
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
