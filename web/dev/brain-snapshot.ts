/* Founders' live preview of the brain. Reads the Caladan brain with read-only calls through the brain's own client
   (supabase/brain.py) and writes a Mentat-shaped workspace to web/.local/brain-snapshot.json. That folder is
   git-ignored and served only by the dev server (local-api.ts), which refreshes it every few minutes, so founders
   always see the current brain. Brain data never enters this repository or a production build.

   Ids and keys are stable: an item's id comes from the brain record it mirrors, and its MNT key is remembered in
   web/.local/brain-keys.json, so a refresh never renumbers anything and edits made in Mentat stay attached.

   Mapping (docs/BRAIN.md, "The bridge", simplified until brain-sync exists):
   - goals          -> objectives; a goal's checklist adopts the promises it lists
   - customer deals -> a group per deal under its open goal (or "Customer pipeline"); its next step is the task
   - raise records  -> a group per investor under its open goal (or "Raise pipeline"); its next step is the task
   - open promises  -> tasks under "Promises", with a hard due date
   - next steps on people and organisations -> tasks under "Relationships"
   - roadmap themes -> groups under "Product roadmap"
   - proposed decisions and promises with no answer -> proposals waiting for a yes or no
   Steps written on several records (a person, their organisation, a deal) appear once, matched like brain_todo does. */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
const BRAIN = process.env.BRAIN_DIR ?? '/Users/odin/Git/Caladan Brain ';
const LOCAL = new URL('../.local/', import.meta.url);
export const SNAPSHOT_FILE = new URL('brain-snapshot.json', LOCAL);
const KEYS_FILE = new URL('brain-keys.json', LOCAL);

type Rec = Record<string, unknown> & { id: string };
type Next =
  { date?: string; action?: string; who?: string; kind?: string; status?: string } | null | undefined;

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { stdout } = await run(
    'python3',
    [`${BRAIN}/supabase/brain.py`, 'call', fn, JSON.stringify(args), '--full'],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 120_000,
    },
  );
  return JSON.parse(stdout) as T;
}
async function list(collection: string, extra: Record<string, unknown> = {}): Promise<Rec[]> {
  const all: Rec[] = [];
  for (let skip = 0; ; skip += 500) {
    const page = (await call<Rec[] | null>('brain_list', { collection, lim: 500, skip, ...extra })) ?? [];
    all.push(...page);
    if (page.length < 500) return all;
  }
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);
const day = (v: unknown): string | null => (isDay(v) ? v.slice(0, 10) : null);
const stepKey = (due: string, task: string) =>
  `${due}|${task
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)}`;
const openStep = (n: Next): n is NonNullable<Next> & { action: string } =>
  !!n && !!str(n.action) && !/^(done|dropped)$/.test(str(n.status));

/** A stable uuid-shaped id from what the item mirrors in the brain. */
const sid = (seed: string): string => {
  const h = createHash('sha256').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/** Brain next steps and promises are mostly an email, a call or a short document: a quarter of a day until estimated. */
const QUICK = 0.25;

export interface SnapshotSummary {
  takenAt: string;
  objectives: number;
  items: number;
  proposals: number;
  ms: number;
}

let running: Promise<SnapshotSummary> | null = null;

/** Take a snapshot now. Concurrent callers share the one run. */
export function takeSnapshot(): Promise<SnapshotSummary> {
  running ??= build().finally(() => {
    running = null;
  });
  return running;
}

/** When the current snapshot was taken, or null if there is none. */
export function snapshotAge(): number | null {
  return existsSync(SNAPSHOT_FILE) ? Date.now() - statSync(SNAPSHOT_FILE).mtimeMs : null;
}

async function build(): Promise<SnapshotSummary> {
  const t0 = Date.now();
  const [goals, opps, raise, commitments, roadmap, nodes, todo] = await Promise.all([
    list('goals'),
    list('opportunities'),
    list('raise'),
    list('commitments'),
    list('roadmap'),
    list('nodes', { fields: ['name', 'type', 'org', 'owner', 'next', 'tags'] }),
    call<{ waiting?: { doc: string; text: string; who?: string; date?: string }[] }>('brain_todo'),
  ]);
  const nodeName = new Map(nodes.map((n) => [n.id, str(n.name)]));
  const live = (r: Rec) => r.archived !== true;
  const now = new Date().toISOString();

  // ---------- people, spaces, streams ----------

  const members = [
    { key: 'eugenio', name: 'Eugenio', colour: 'var(--eug)' },
    { key: 'alex', name: 'Alex', colour: 'var(--alex)' },
  ].map((p) => ({
    id: sid(`member:${p.key}`),
    user_id: null,
    email: `${p.key}@local.preview`,
    name: p.name,
    role: 'founder',
    brain_identity: p.key,
    capacity: 0.6,
    workdays: [1, 2, 3, 4, 5],
    colour: p.colour,
    active: true,
  }));
  const EUG = members[0]!.id;
  const ALEX = members[1]!.id;
  const ownerOf = (w: unknown, fallback: unknown = ''): string | null => {
    const s = `${str(w)} ${str(fallback)}`.toLowerCase();
    const e = s.includes('eugenio');
    const a = /\bal(ex)?\b/.test(s);
    if (e && !a) return EUG;
    if (a && !e) return ALEX;
    if (s.includes('both') || (e && a)) return str(w).toLowerCase().startsWith('al') ? ALEX : EUG;
    return null;
  };

  const spaces = [
    { id: sid('space:company'), key: 'company', name: 'Company', founders_only: true },
    { id: sid('space:tech'), key: 'tech', name: 'Tech', founders_only: false },
  ];
  const COMPANY = spaces[0]!.id;
  const space_members = members.flatMap((m) => spaces.map((s) => ({ space_id: s.id, member_id: m.id })));
  const streams = ['Customers', 'Raise', 'Product', 'Network', 'Operations', 'Hiring'].map((name, i) => ({
    id: sid(`stream:${name}`),
    name,
    colour: `var(--s${(i % 5) + 1})`,
  }));
  const S = Object.fromEntries(streams.map((s) => [s.name, s.id])) as Record<string, string>;

  // ---------- items ----------

  type Item = Record<string, unknown> & { id: string; title: string };
  const items: Item[] = [];
  const seen = new Set<string>();
  let rank = 0;
  function add(f: {
    seed: string;
    title: string;
    kind?: 'objective' | 'milestone' | 'task';
    parent?: string | null;
    status?: string;
    assignee?: string | null;
    due?: string | null;
    hard?: boolean;
    stream?: string;
    description?: string | null;
    ref?: Record<string, unknown>;
    estimate?: number | null;
  }): string {
    const iid = sid(`item:${f.seed}`);
    items.push({
      id: iid,
      kind: f.kind ?? 'task',
      parent_id: f.parent ?? null,
      space_id: COMPANY,
      workstream_id: f.stream ? S[f.stream] : null,
      founders_only: true,
      title: f.title.slice(0, 300),
      description: f.description ?? null,
      status: f.status ?? 'todo',
      priority: 3,
      assignee_id: f.assignee ?? null,
      estimate_days: f.estimate ?? null,
      progress: null,
      due_on: f.due ?? null,
      due_kind: f.due ? (f.hard ? 'hard' : 'soft') : null,
      not_before: null,
      pinned_start: null,
      pinned_end: null,
      waiting_on: null,
      started_on: null,
      finished_on: f.status === 'done' ? day(now) : null,
      rank: `r${String(++rank).padStart(5, '0')}`,
      source: 'brain',
      source_ref: f.ref ?? null,
      fields: {},
      created_by: EUG,
      created_at: now,
      updated_at: now,
      archived_at: null,
    });
    return iid;
  }
  /** A next step as a task, once. Its identity is the record plus the step, so a new step is a new task. */
  /** A next step as a task, once, remembering every record it is written on (a person, their organisation, a
      deal), because closing or moving it in the brain must change all of them, as brain_todo and brain_step do. */
  const stepItem = new Map<string, Item>();
  function step(
    n: NonNullable<Next> & { action: string },
    doc: string,
    parent: string,
    stream: string,
    fallbackOwner?: unknown,
    /** The action exactly as the brain holds it, when the title shown here has a name put in front. */
    rawAction: string = n.action,
  ) {
    const due = day(n.date);
    const k = stepKey(due ?? '', n.action);
    // What brain_step compares against (patch 7): the brain's own step key for this record.
    const brainKey = stepKey(due ?? '', rawAction);
    const existing = stepItem.get(k);
    if (existing) {
      const ref = existing.source_ref as { docs: string[]; expect: Record<string, string> };
      ref.docs.push(doc);
      ref.expect[doc] = brainKey;
      return;
    }
    seen.add(k);
    const closed = /^(done|dropped)$/.test(str(n.status));
    const iid = add({
      seed: `step:${doc}:${k}`,
      title: n.action,
      parent,
      due,
      stream,
      status: closed ? str(n.status) : 'todo',
      assignee: ownerOf(n.who, fallbackOwner),
      ref: { brain: doc, docs: [doc], kind: 'step', step: k, expect: { [doc]: brainKey } },
      estimate: QUICK,
    });
    stepItem.set(
      k,
      items.find((i) => i.id === iid)!,
    );
  }
  /** Open steps, and steps closed in the last two weeks (so finished work still shows as done). */
  const recentlyClosed = (n: Next): boolean => {
    if (!n || !/^(done|dropped)$/.test(str(n.status))) return false;
    const at = str((n as Record<string, unknown>).doneAt) || str((n as Record<string, unknown>).droppedAt);
    return !!at && Date.now() - Date.parse(at) < 14 * 86_400_000;
  };
  const shownStep = (n: Next): n is NonNullable<Next> & { action: string } =>
    !!n && !!str(n.action) && (openStep(n) || recentlyClosed(n));

  const goalObj = new Map<string, string>();
  const checklistGoal = new Map<string, string>();
  for (const g of goals.filter(live).sort((a, b) => Number(a.n ?? 0) - Number(b.n ?? 0))) {
    const title = str(g.short) || str(g.text);
    const done = str(g.status) === 'done';
    const oid = add({
      seed: `goals/${g.id}`,
      kind: 'objective',
      title,
      due: day(g.by),
      status: done ? 'done' : 'todo',
      assignee: ownerOf(g.owner),
      stream: /raise|invest|fund/i.test(title)
        ? 'Raise'
        : /loi|partner|customer/i.test(title)
          ? 'Customers'
          : 'Product',
      description: [
        str(g.text),
        g.target != null ? `Target: ${String(g.target)} ${str(g.unit)}` : '',
        g.current != null ? `Now: ${String(g.current)}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      ref: { brain: `goals/${g.id}`, kind: 'record' },
    });
    // Live pipeline work stays under a goal only while the goal is open.
    if (!done) goalObj.set(g.id, oid);
    for (const c of Array.isArray(g.checklist) ? g.checklist : []) {
      // A checklist entry is usually the id of a promise: that promise is filed under this goal below.
      if (typeof c === 'string' && commitments.some((x) => x.id === c)) {
        checklistGoal.set(c, oid);
        continue;
      }
      const cc = c as Record<string, unknown>;
      const t = str(cc.text) || str(cc.title) || str(cc.item) || (typeof c === 'string' ? c : '');
      if (!t) continue;
      add({
        seed: `goals/${g.id}:check:${t}`,
        title: t,
        parent: oid,
        status: cc.done === true || cc.status === 'done' ? 'done' : 'todo',
        assignee: ownerOf(cc.who, g.owner),
        stream: 'Product',
      });
    }
  }

  const bucket = (title: string, stream: string, description: string) =>
    add({ seed: `bucket:${title}`, kind: 'objective', title, stream, description, ref: { synthetic: true } });

  const custBucket = bucket(
    'Customer pipeline',
    'Customers',
    'Customer deals in the brain that are not tied to an open goal.',
  );
  for (const o of opps.filter(live).filter((o) => !/^(lost|contract)$/.test(str(o.stage)))) {
    const doc = `opportunities/${o.id}`;
    const name = str(o.name) || nodeName.get(str(o.orgId)) || o.id;
    const deal = add({
      seed: doc,
      title: `${name} · ${str(o.stage) || 'lead'}`,
      parent: goalObj.get(str(o.goalId)) ?? custBucket,
      stream: 'Customers',
      due: day(o.deadline),
      description: str(o.notes) || null,
      ref: { brain: doc, kind: 'record' },
    });
    if (openStep(o.next as Next))
      step(o.next as NonNullable<Next> & { action: string }, doc, deal, 'Customers');
  }

  const raiseBucket = bucket(
    'Raise pipeline',
    'Raise',
    'Investors in the brain that are not tied to an open goal.',
  );
  for (const r of raise.filter(live).filter((r) => !/^(passed|committed)$/.test(str(r.stage)))) {
    const doc = `raise/${r.id}`;
    const name = nodeName.get(str(r.investorId)) || str(r.name) || r.id;
    const inv = add({
      seed: doc,
      title: `${name} · ${str(r.stage) || 'target'}`,
      parent: goalObj.get(str(r.goalId)) ?? raiseBucket,
      stream: 'Raise',
      assignee: ownerOf(r.owner),
      description:
        [str(r.objection) && `Objection: ${str(r.objection)}`, str(r.notes)].filter(Boolean).join('\n') ||
        null,
      ref: { brain: doc, kind: 'record' },
    });
    if (openStep(r.next as Next))
      step(r.next as NonNullable<Next> & { action: string }, doc, inv, 'Raise', r.owner);
  }

  const promises = bucket(
    'Promises',
    'Network',
    'Promises made by or to the founders, from the brain. Their dates are hard.',
  );
  for (const c of commitments
    .filter(live)
    .filter((c) => str(c.status) === 'open' || (checklistGoal.has(c.id) && str(c.status) !== 'dropped'))) {
    const due = day(c.due);
    const k = stepKey(due ?? '', str(c.what));
    if (seen.has(k)) {
      const ref = stepItem.get(k)?.source_ref as
        { docs: string[]; expect: Record<string, string> } | undefined;
      if (ref) {
        ref.docs.push(`commitments/${c.id}`);
        ref.expect[`commitments/${c.id}`] = k;
      }
      continue;
    }
    seen.add(k);
    const to = nodeName.get(str(c.to)) || str(c.to);
    add({
      seed: `commitments/${c.id}`,
      title: str(c.what),
      parent: checklistGoal.get(c.id) ?? promises,
      status: str(c.status) === 'done' ? 'done' : 'todo',
      estimate: QUICK,
      due,
      hard: true,
      stream: 'Network',
      assignee: ownerOf(c.who),
      description: to ? `To: ${to}` : null,
      ref: {
        brain: `commitments/${c.id}`,
        docs: [`commitments/${c.id}`],
        kind: 'promise',
        expect: { [`commitments/${c.id}`]: k },
      },
    });
    stepItem.set(k, items.at(-1)!);
  }

  const rel = bucket(
    'Relationships',
    'Network',
    'The next step with each person or organisation, from the brain.',
  );
  for (const n of nodes) {
    if (/^(r_|fd_|ndf_)/.test(n.id) || ['n_eugenio', 'n_alex', 'n_caladan'].includes(n.id)) continue;
    const nx = n.next as Next;
    if (!shownStep(nx)) continue;
    const name = str(n.name);
    const action = nx.action.toLowerCase().includes(name.toLowerCase().split(' ')[0] ?? '')
      ? nx.action
      : `${name}: ${nx.action}`;
    const tags = Array.isArray(n.tags) ? (n.tags as string[]) : [];
    step(
      { ...nx, action },
      `nodes/${n.id}`,
      rel,
      tags.includes('investor') ? 'Raise' : tags.includes('customer') ? 'Customers' : 'Network',
      n.owner,
      nx.action,
    );
  }

  const prod = bucket(
    'Product roadmap',
    'Product',
    'Roadmap themes from the brain, each with the user needs behind it.',
  );
  const roadmapStatus: Record<string, string> = {
    idea: 'backlog',
    planned: 'todo',
    building: 'doing',
    shipped: 'done',
  };
  for (const r of roadmap.filter(live).sort((a, b) => Number(a.n ?? 0) - Number(b.n ?? 0))) {
    add({
      seed: `roadmap/${r.id}`,
      title: str(r.title),
      parent: prod,
      stream: 'Product',
      status: roadmapStatus[str(r.status)] ?? 'backlog',
      assignee: ownerOf(r.owner),
      description:
        [str(r.why), Array.isArray(r.needIds) ? `${r.needIds.length} user needs` : '']
          .filter(Boolean)
          .join('\n\n') || null,
      ref: { brain: `roadmap/${r.id}`, kind: 'record' },
    });
  }

  // Empty buckets are dropped.
  const parents = new Set(items.map((i) => i.parent_id));
  const kept = items.filter(
    (i) => !(i.source_ref as Record<string, unknown> | null)?.synthetic || parents.has(i.id),
  );

  // Stable keys: remembered per id; new items get the next number.
  mkdirSync(LOCAL, { recursive: true });
  let keys: Record<string, number> = {};
  try {
    keys = JSON.parse(readFileSync(KEYS_FILE, 'utf8')) as Record<string, number>;
  } catch {
    /* first run */
  }
  let next = Math.max(0, ...Object.values(keys)) + 1;
  for (const i of kept) {
    keys[i.id] ??= next++;
    i.key = `MNT-${keys[i.id]}`;
  }
  writeFileSync(KEYS_FILE, JSON.stringify(keys));

  const proposals = (todo.waiting ?? []).map((w) => ({
    id: w.doc,
    source: 'brain',
    title: w.text,
    who: w.who ?? null,
    date: w.date ?? null,
  }));

  // Write to a temporary file first, so a reader never sees half a snapshot.
  const tmp = new URL('brain-snapshot.json.tmp', LOCAL);
  writeFileSync(
    tmp,
    JSON.stringify({
      meta: { takenAt: now, source: 'brain' },
      members,
      spaces,
      space_members,
      workstreams: streams,
      items: kept,
      deps: [],
      proposals,
    }),
  );
  renameSync(tmp, SNAPSHOT_FILE);
  return {
    takenAt: now,
    objectives: kept.filter((i) => i.kind === 'objective').length,
    items: kept.length,
    proposals: proposals.length,
    ms: Date.now() - t0,
  };
}

// ---------- write-through ----------

export interface StepWrite {
  docs: string[];
  /** The step each record held when Mentat last read it; the brain refuses if any has changed (patch 7). */
  expect: Record<string, string>;
  change: { status?: 'open' | 'done' | 'dropped'; date?: string; action?: string; who?: string };
  note: string;
}

/** Close, drop, reopen, move, rename or reassign one step on every brain record holding it, with the brain's own
    brain_step. Checked strictly here first; the brain checks again and logs every record it changes. */
export async function brainStep(w: StepWrite): Promise<{ doc: string; ok: boolean; error?: string }[]> {
  const docOk = /^(nodes|opportunities|raise|commitments)\/[A-Za-z0-9_.:@+-]{1,200}$/;
  if (
    !Array.isArray(w.docs) ||
    w.docs.length < 1 ||
    w.docs.length > 20 ||
    !w.docs.every((d) => docOk.test(d))
  )
    throw new Error('docs must be 1 to 20 brain step records');
  const c = w.change ?? {};
  const keys = Object.keys(c);
  if (!keys.length || keys.some((k) => !['status', 'date', 'action', 'who'].includes(k)))
    throw new Error('change may only set status, date, action or who');
  if (c.status !== undefined && !['open', 'done', 'dropped'].includes(c.status))
    throw new Error('bad status');
  if (c.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) throw new Error('date must be YYYY-MM-DD');
  if (c.action !== undefined && (typeof c.action !== 'string' || !c.action.trim() || c.action.length > 300))
    throw new Error('bad title');
  if (c.who !== undefined && !['Eugenio', 'Alex'].includes(c.who))
    throw new Error('who must be Eugenio or Alex');
  if (!w.expect || typeof w.expect !== 'object' || !w.docs.every((d) => typeof w.expect[d] === 'string'))
    throw new Error('expect must give the step read on every record');
  const note = `Mentat: ${String(w.note ?? '').slice(0, 200)}`;
  // Every record or none, and only if each still holds the step Mentat showed.
  return call<{ doc: string; ok: boolean; error?: string }[]>('brain_step', {
    docs: w.docs,
    change: c,
    note,
    expect: Object.fromEntries(w.docs.map((d) => [d, w.expect[d]])),
    all_or_none: true,
  });
}
