/* Founders' local preview: reads the Caladan brain (read-only calls through the brain's own client, supabase/brain.py)
   and writes a Mentat-shaped workspace to web/.local/brain-snapshot.json. That folder is git-ignored and is served only
   by the dev server (web/dev/local-api.ts), so brain data never enters this repository or a production build.

   Run: npm run brain:snapshot        (needs the brain folder and its .env; never writes to the brain)

   Mapping (docs/BRAIN.md, "The bridge", simplified until brain-sync exists):
   - goals          -> objectives (with their checklist as tasks)
   - customer deals -> a group per deal under its goal (or "Customer pipeline"); the deal's next step is the task
   - raise records  -> a group per investor under its goal (or "Raise pipeline"); the next step is the task
   - open promises  -> tasks under "Promises", with a hard due date
   - next steps on people and organisations -> tasks under "Relationships"
   - roadmap themes -> groups under "Product roadmap"
   - proposed decisions and promises with no answer -> proposals waiting for a yes or no
   Steps written on several records (a person, their organisation, a deal) appear once, matched like brain_todo does. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const BRAIN = process.env.BRAIN_DIR ?? '/Users/odin/Git/Caladan Brain ';
type Rec = Record<string, unknown> & { id: string };
type Next =
  { date?: string; action?: string; who?: string; kind?: string; status?: string } | null | undefined;

function call<T>(fn: string, args: Record<string, unknown> = {}): T {
  const out = execFileSync(
    'python3',
    [`${BRAIN}/supabase/brain.py`, 'call', fn, JSON.stringify(args), '--full'],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return JSON.parse(out) as T;
}
function list(collection: string, extra: Record<string, unknown> = {}): Rec[] {
  const all: Rec[] = [];
  for (let skip = 0; ; skip += 500) {
    const page = call<Rec[] | null>('brain_list', { collection, lim: 500, skip, ...extra }) ?? [];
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

// ---------- read ----------

console.log('Reading the brain (read-only)…');
const goals = list('goals');
const opps = list('opportunities');
const raise = list('raise');
const commitments = list('commitments');
const roadmap = list('roadmap');
const nodes = list('nodes', { fields: ['name', 'type', 'org', 'owner', 'next', 'tags'] });
const todo = call<{ waiting?: { doc: string; text: string; who?: string; date?: string }[] }>('brain_todo');
const nodeName = new Map(nodes.map((n) => [n.id, str(n.name)]));
const live = (r: Rec) => r.archived !== true;

// ---------- people, spaces, streams ----------

const id = (() => {
  let n = 0;
  return (p: string) => `${p}-0000-4000-8000-${String(++n).padStart(12, '0')}`;
})();
const now = new Date().toISOString();
const members = [
  { key: 'eugenio', name: 'Eugenio', colour: 'var(--eug)' },
  { key: 'alex', name: 'Alex', colour: 'var(--alex)' },
].map((p) => ({
  id: id('a1000000'),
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
  { id: id('c1000000'), key: 'company', name: 'Company', founders_only: true },
  { id: id('c1000000'), key: 'tech', name: 'Tech', founders_only: false },
];
const COMPANY = spaces[0]!.id;
const space_members = members.flatMap((m) => spaces.map((s) => ({ space_id: s.id, member_id: m.id })));
const streams = ['Customers', 'Raise', 'Product', 'Network', 'Operations', 'Hiring'].map((name, i) => ({
  id: id('d1000000'),
  name,
  colour: `var(--s${(i % 5) + 1})`,
}));
const S = Object.fromEntries(streams.map((s) => [s.name, s.id])) as Record<string, string>;

// ---------- items ----------

/** Brain next steps and promises are mostly an email, a call or a short document: a quarter of a day until someone estimates them. */
const QUICK = 0.25;

type Item = Record<string, unknown> & { id: string; key: string; title: string };
const items: Item[] = [];
const seen = new Set<string>();
let rank = 0;
function add(f: {
  title: string;
  kind?: 'objective' | 'milestone' | 'task';
  parent?: string | null;
  status?: string;
  assignee?: string | null;
  due?: string | null;
  hard?: boolean;
  stream?: string;
  description?: string | null;
  waiting?: string | null;
  ref?: Record<string, unknown>;
  estimate?: number | null;
}): string {
  const iid = id('e1000000');
  items.push({
    id: iid,
    key: `MNT-${items.length + 1}`,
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
    waiting_on: f.waiting ?? null,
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
/** A next step as a task, once: the same step on a person, their organisation and a deal counts once. */
function step(
  n: NonNullable<Next> & { action: string },
  parent: string,
  stream: string,
  ref: Record<string, unknown>,
  fallbackOwner?: unknown,
) {
  const due = day(n.date);
  const k = stepKey(due ?? '', n.action);
  if (seen.has(k)) return;
  seen.add(k);
  add({
    title: n.action,
    parent,
    due,
    stream,
    assignee: ownerOf(n.who, fallbackOwner),
    ref,
    estimate: QUICK,
  });
}

// Goals become objectives; their checklists become tasks (or adopt the promises they list).
const goalObj = new Map<string, string>();
const checklistGoal = new Map<string, string>();
for (const g of goals.filter(live).sort((a, b) => Number(a.n ?? 0) - Number(b.n ?? 0))) {
  const title = str(g.short) || str(g.text);
  const done = str(g.status) === 'done';
  const oid = add({
    kind: 'objective',
    title,
    due: day(g.by),
    hard: false,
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
    ref: { brain: `goals/${g.id}` },
  });
  // Live pipeline work stays under a goal only while the goal is open; a finished goal keeps only its own checklist.
  if (!done) goalObj.set(g.id, oid);
  for (const c of Array.isArray(g.checklist) ? g.checklist : []) {
    // A checklist entry is usually the id of a promise (commitments/<id>): that promise is filed under this goal below.
    if (typeof c === 'string' && commitments.some((x) => x.id === c)) {
      checklistGoal.set(c, oid);
      continue;
    }
    const cc = c as Record<string, unknown>;
    const t = str(cc.text) || str(cc.title) || str(cc.item) || (typeof c === 'string' ? c : '');
    if (!t) continue;
    add({
      title: t,
      parent: oid,
      status: cc.done === true || cc.status === 'done' ? 'done' : 'todo',
      assignee: ownerOf(cc.who, g.owner),
      stream: 'Product',
    });
  }
}

const bucket = (title: string, stream: string, description: string) =>
  add({ kind: 'objective', title, stream, description, ref: { synthetic: true } });

// Customer deals.
const custBucket = bucket(
  'Customer pipeline',
  'Customers',
  'Customer deals in the brain that are not tied to a goal.',
);
for (const o of opps.filter(live).filter((o) => !/^(lost|contract)$/.test(str(o.stage)))) {
  const name = str(o.name) || nodeName.get(str(o.orgId)) || o.id;
  const parent = goalObj.get(str(o.goalId)) ?? custBucket;
  const deal = add({
    title: `${name} · ${str(o.stage) || 'lead'}`,
    parent,
    stream: 'Customers',
    status: 'todo',
    due: day(o.deadline),
    description: str(o.notes) || null,
    ref: { brain: `opportunities/${o.id}` },
  });
  if (openStep(o.next as Next))
    step(o.next as NonNullable<Next> & { action: string }, deal, 'Customers', {
      brain: `opportunities/${o.id}`,
    });
}

// Raise.
const raiseBucket = bucket('Raise pipeline', 'Raise', 'Investors in the brain that are not tied to a goal.');
for (const r of raise.filter(live).filter((r) => !/^(passed|committed)$/.test(str(r.stage)))) {
  const name = nodeName.get(str(r.investorId)) || str(r.name) || r.id;
  const parent = goalObj.get(str(r.goalId)) ?? raiseBucket;
  const inv = add({
    title: `${name} · ${str(r.stage) || 'target'}`,
    parent,
    stream: 'Raise',
    status: 'todo',
    assignee: ownerOf(r.owner),
    description:
      [str(r.objection) && `Objection: ${str(r.objection)}`, str(r.notes)].filter(Boolean).join('\n') || null,
    ref: { brain: `raise/${r.id}` },
  });
  if (openStep(r.next as Next))
    step(r.next as NonNullable<Next> & { action: string }, inv, 'Raise', { brain: `raise/${r.id}` }, r.owner);
}

// Promises that are live.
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
  if (seen.has(k)) continue;
  seen.add(k);
  const to = nodeName.get(str(c.to)) || str(c.to);
  add({
    title: str(c.what),
    parent: checklistGoal.get(c.id) ?? promises,
    status: str(c.status) === 'done' ? 'done' : 'todo',
    estimate: QUICK,
    due,
    hard: true,
    stream: 'Network',
    assignee: ownerOf(c.who),
    description: to ? `To: ${to}` : null,
    ref: { brain: `commitments/${c.id}` },
  });
}

// Next steps on people and organisations not already covered.
const rel = bucket(
  'Relationships',
  'Network',
  'The next step with each person or organisation, from the brain.',
);
for (const n of nodes) {
  if (/^(r_|fd_|ndf_)/.test(n.id) || ['n_eugenio', 'n_alex', 'n_caladan'].includes(n.id)) continue;
  const nx = n.next as Next;
  if (!openStep(nx)) continue;
  const name = str(n.name);
  const action = nx.action.toLowerCase().includes(name.toLowerCase().split(' ')[0] ?? '')
    ? nx.action
    : `${name}: ${nx.action}`;
  const tags = Array.isArray(n.tags) ? (n.tags as string[]) : [];
  step(
    { ...nx, action },
    rel,
    tags.includes('investor') ? 'Raise' : tags.includes('customer') ? 'Customers' : 'Network',
    { brain: `nodes/${n.id}` },
    n.owner,
  );
}

// Product roadmap themes.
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
    title: str(r.title),
    parent: prod,
    stream: 'Product',
    status: roadmapStatus[str(r.status)] ?? 'backlog',
    assignee: ownerOf(r.owner),
    description:
      [str(r.why), Array.isArray(r.needIds) ? `${r.needIds.length} user needs` : '']
        .filter(Boolean)
        .join('\n\n') || null,
    ref: { brain: `roadmap/${r.id}` },
  });
}

// Empty buckets are dropped.
const parents = new Set(items.map((i) => i.parent_id));
const kept = items.filter(
  (i) => !(i.source_ref as Record<string, unknown> | null)?.synthetic || parents.has(i.id),
);

const proposals = (todo.waiting ?? []).map((w) => ({
  id: w.doc,
  source: 'brain',
  title: w.text,
  who: w.who ?? null,
  date: w.date ?? null,
}));

mkdirSync(new URL('../web/.local/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../web/.local/brain-snapshot.json', import.meta.url),
  JSON.stringify(
    {
      meta: { takenAt: now, source: 'brain' },
      members,
      spaces,
      space_members,
      workstreams: streams,
      items: kept,
      deps: [],
      proposals,
    },
    null,
    1,
  ),
);
console.log(
  `Snapshot: ${kept.filter((i) => i.kind === 'objective').length} objectives, ${kept.length} items, ${proposals.length} proposals waiting. ` +
    `Written to web/.local/brain-snapshot.json (git-ignored, dev server only).`,
);
