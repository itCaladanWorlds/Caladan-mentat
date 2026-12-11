/* Writes the invented demo workspace to supabase/seed.sql (local Supabase) and web/src/demo/seed.json (demo mode).
   One source, so the two never drift. Run: npm run seed. Every name, company and email here is invented. */
import { writeFileSync } from 'node:fs';

type Row = Record<string, unknown>;
let n = 0;
const uuid = (prefix: string): string => `${prefix}-0000-4000-8000-${String(++n).padStart(12, '0')}`;

// ---------- people, spaces, workstreams ----------

const people = [
  { key: 'mara', name: 'Mara Quinn', role: 'founder', capacity: 0.6, colour: 'var(--eug)' },
  { key: 'theo', name: 'Theo Vance', role: 'founder', capacity: 0.6, colour: 'var(--alex)' },
  { key: 'iris', name: 'Iris Okafor', role: 'member', capacity: 0.8, colour: 'var(--s3)' },
  { key: 'jonah', name: 'Jonah Reyes', role: 'member', capacity: 0.8, colour: 'var(--s4)' },
] as const;
type Who = (typeof people)[number]['key'];

const members = people.map((p) => ({
  id: uuid('a0000000'),
  user_id: uuid('b0000000'),
  email: `${p.key}@mentat.test`,
  name: p.name,
  role: p.role,
  brain_identity: null,
  capacity: p.capacity,
  workdays: [1, 2, 3, 4, 5],
  colour: p.colour,
  active: true,
}));
const M = Object.fromEntries(people.map((p, i) => [p.key, members[i]!.id])) as Record<Who, string>;

const spaces = [
  { id: uuid('c0000000'), key: 'company', name: 'Company', founders_only: true },
  { id: uuid('c0000000'), key: 'tech', name: 'Tech', founders_only: false },
];
const [COMPANY, TECH] = [spaces[0]!.id, spaces[1]!.id];
const space_members = [
  ...['mara', 'theo', 'iris', 'jonah'].map((w) => ({ space_id: TECH, member_id: M[w as Who] })),
  ...['mara', 'theo'].map((w) => ({ space_id: COMPANY, member_id: M[w as Who] })),
];

const workstreams = ['Customers', 'Raise', 'Product', 'Hiring', 'Operations'].map((name, i) => ({
  id: uuid('d0000000'),
  name,
  colour: `var(--s${i + 1})`,
}));
const W = Object.fromEntries(workstreams.map((w) => [w.name, w.id])) as Record<string, string>;

// ---------- work ----------

const items: Row[] = [];
const deps: Row[] = [];
const byTitle = new Map<string, string>();

interface Spec {
  t: string;
  kind?: 'objective' | 'milestone' | 'task';
  who?: Who;
  est?: number;
  status?: string;
  progress?: number;
  due?: string;
  hard?: boolean;
  after?: string[];
  waiting?: string;
  done?: [string, string];
  fo?: boolean;
  pri?: number;
  kids?: Spec[];
}

function add(s: Spec, parent: string | null, space: string, ws: string): void {
  const id = uuid('e0000000');
  const kind = s.kind ?? (s.est === undefined && !s.kids ? 'milestone' : 'task');
  items.push({
    id,
    key: `MNT-${items.length + 1}`,
    kind,
    parent_id: parent,
    space_id: space,
    workstream_id: W[ws],
    founders_only: s.fo ?? false,
    title: s.t,
    description: null,
    status: s.status ?? (s.done ? 'done' : 'todo'),
    priority: s.pri ?? 3,
    assignee_id: s.who ? M[s.who] : null,
    estimate_days: kind === 'task' && !s.kids ? (s.est ?? null) : null,
    progress: s.progress ?? null,
    due_on: s.due ?? null,
    due_kind: s.due ? (s.hard ? 'hard' : 'soft') : null,
    not_before: null,
    pinned_start: null,
    pinned_end: null,
    waiting_on: s.waiting ?? null,
    started_on: s.done?.[0] ?? (s.status === 'doing' ? '2026-11-23' : null),
    finished_on: s.done?.[1] ?? null,
    rank: String.fromCharCode(97 + (items.length % 26)) + String(items.length).padStart(3, '0'),
    source: 'manual',
    source_ref: null,
    fields:
      parent === null
        ? { stream: spaces.find((s) => s.id === space)?.key === 'tech' ? 'build' : 'company' }
        : {},
    created_by: M.mara,
    created_at: '2026-11-20T09:00:00Z',
    updated_at: '2026-11-24T09:00:00Z',
    archived_at: null,
  });
  byTitle.set(s.t, id);
  for (const k of s.kids ?? []) add(k, id, space, ws);
  for (const a of s.after ?? []) deps.push({ from_title: a, to_id: id });
}

// Objective 1: customers (founders only, company space).
add(
  {
    t: 'Two design partners signed',
    kind: 'objective',
    who: 'theo',
    due: '2027-02-26',
    pri: 1,
    kids: [
      {
        t: 'Shortlist ten training units to approach',
        who: 'theo',
        est: 2,
        done: ['2026-11-16', '2026-11-18'],
      },
      { t: 'Draft one-page pilot offer', who: 'mara', est: 2, status: 'doing', progress: 50 },
      {
        t: 'Book discovery calls with the shortlist',
        who: 'theo',
        est: 2,
        after: ['Shortlist ten training units to approach'],
      },
      {
        t: 'Run five discovery calls',
        who: 'theo',
        est: 5,
        after: ['Book discovery calls with the shortlist', 'Draft one-page pilot offer'],
      },
      {
        t: 'Write pilot scope for the strongest lead',
        who: 'mara',
        est: 3,
        after: ['Run five discovery calls'],
      },
      {
        t: 'Legal review of the letter of intent template',
        who: 'mara',
        est: 2,
        status: 'waiting',
        waiting: 'Outside counsel',
      },
      { t: 'Pilot scope agreed with first partner', after: ['Write pilot scope for the strongest lead'] },
      {
        t: 'Send letter of intent to first partner',
        who: 'theo',
        est: 1,
        hard: true,
        due: '2027-01-22',
        after: [
          'Pilot scope agreed with first partner',
          'Legal review of the letter of intent template',
          'v0.3 shipped',
        ],
      },
      { t: 'First letter of intent signed', after: ['Send letter of intent to first partner'] },
      { t: 'Tailored demo for second lead', who: 'theo', est: 3, after: ['Run five discovery calls'] },
      {
        t: 'Second-lead scenario brief for the tech team',
        who: 'mara',
        est: 1,
        after: ['Tailored demo for second lead'],
      },
      {
        t: 'Send letter of intent to second partner',
        who: 'theo',
        est: 1,
        after: ['Second-lead scenario brief for the tech team', 'First letter of intent signed'],
      },
      { t: 'Second letter of intent signed', after: ['Send letter of intent to second partner'] },
    ],
  },
  null,
  COMPANY,
  'Customers',
);

// Objective 2: raise (founders only, company space).
add(
  {
    t: 'Seed round closed',
    kind: 'objective',
    who: 'mara',
    due: '2027-04-30',
    pri: 1,
    kids: [
      { t: 'Build target list of forty funds', who: 'theo', est: 2, done: ['2026-11-10', '2026-11-12'] },
      { t: 'Refresh the investor deck', who: 'mara', est: 3, status: 'doing', progress: 30 },
      { t: 'Update the financial model', who: 'mara', est: 3 },
      {
        t: 'Ask for warm introductions to top twenty',
        who: 'theo',
        est: 3,
        after: ['Build target list of forty funds', 'Refresh the investor deck'],
      },
      { t: 'Data room ready', who: 'mara', est: 4, after: ['Update the financial model'] },
      {
        t: 'First-meeting round with fifteen funds',
        who: 'mara',
        est: 10,
        after: ['Ask for warm introductions to top twenty', 'First letter of intent signed'],
      },
      {
        t: 'Partner meetings with the most engaged five',
        who: 'mara',
        est: 6,
        after: ['First-meeting round with fifteen funds', 'Data room ready'],
      },
      { t: 'Term sheet signed', after: ['Partner meetings with the most engaged five'] },
      { t: 'Due diligence', who: 'mara', est: 10, after: ['Term sheet signed'] },
      { t: 'Close and receive funds', who: 'mara', est: 5, after: ['Due diligence'] },
      { t: 'Round closed', after: ['Close and receive funds'] },
    ],
  },
  null,
  COMPANY,
  'Raise',
);

// Objective 3: product (tech space, visible to members).
add(
  {
    t: 'Demo build v0.3 shipped',
    kind: 'objective',
    who: 'iris',
    due: '2027-01-29',
    pri: 2,
    kids: [
      {
        t: 'World and flight',
        who: 'jonah',
        kids: [
          { t: 'Terrain streaming prototype', who: 'iris', est: 5, status: 'doing', progress: 40 },
          {
            t: 'Flight model tuning for small quadcopters',
            who: 'jonah',
            est: 6,
            status: 'doing',
            progress: 20,
          },
          {
            t: 'Wind and gust model',
            who: 'jonah',
            est: 3,
            after: ['Flight model tuning for small quadcopters'],
          },
          {
            t: 'Jamming effect on the video link',
            who: 'jonah',
            est: 5,
            after: ['Flight model tuning for small quadcopters'],
          },
          { t: 'Radio range map overlay', who: 'jonah', est: 4, after: ['Jamming effect on the video link'] },
        ],
      },
      {
        t: 'Scenario editor',
        who: 'iris',
        kids: [
          { t: 'Place waypoints and targets', who: 'iris', est: 4 },
          { t: 'Save and load scenarios', who: 'iris', est: 3, after: ['Place waypoints and targets'] },
          {
            t: 'Scenario templates for three mission types',
            who: 'iris',
            est: 3,
            after: ['Save and load scenarios'],
          },
          { t: 'Undo and redo in the editor', who: 'iris', est: 2, status: 'backlog', pri: 4 },
        ],
      },
      {
        t: 'Review and replay',
        who: 'iris',
        kids: [
          {
            t: 'Record flight telemetry',
            who: 'jonah',
            est: 3,
            after: ['Flight model tuning for small quadcopters'],
          },
          {
            t: 'After-action replay timeline',
            who: 'iris',
            est: 6,
            after: ['Record flight telemetry', 'Save and load scenarios'],
          },
          {
            t: 'Export a replay as video',
            who: 'iris',
            est: 3,
            status: 'backlog',
            pri: 4,
            after: ['After-action replay timeline'],
          },
        ],
      },
      {
        t: 'Performance pass to 60 frames a second',
        who: 'jonah',
        est: 4,
        after: ['Jamming effect on the video link', 'Terrain streaming prototype'],
      },
      {
        t: 'GPU driver crash on older laptops',
        who: 'jonah',
        est: 2,
        status: 'blocked',
        waiting: 'Vendor support ticket',
        pri: 1,
      },
      {
        t: 'Internal playtest',
        after: [
          'Performance pass to 60 frames a second',
          'After-action replay timeline',
          'Scenario templates for three mission types',
        ],
      },
      { t: 'Fix playtest findings', who: 'iris', est: 5, after: ['Internal playtest'] },
      {
        t: 'Package the build for partners',
        who: 'jonah',
        est: 2,
        after: ['Fix playtest findings', 'GPU driver crash on older laptops'],
      },
      { t: 'v0.3 shipped', after: ['Package the build for partners'] },
    ],
  },
  null,
  TECH,
  'Product',
);

// Loose work with no objective.
for (const s of [
  {
    t: 'Renew business insurance',
    who: 'mara',
    est: 1,
    due: '2026-12-15',
    hard: true,
    ws: 'Operations',
    sp: COMPANY,
  },
  { t: 'Choose a payroll provider', who: 'theo', est: 1, ws: 'Operations', sp: COMPANY },
  {
    t: 'Board update for November',
    who: 'mara',
    est: 1,
    due: '2026-12-05',
    ws: 'Raise',
    sp: COMPANY,
    fo: true,
  },
  { t: 'Write the graphics engineer job description', who: 'iris', est: 1, ws: 'Hiring', sp: TECH },
  {
    t: 'Interview loop for graphics engineer',
    who: 'iris',
    est: 4,
    ws: 'Hiring',
    sp: TECH,
    after: ['Write the graphics engineer job description'],
  },
  { t: 'Salary bands for the first five hires', who: 'mara', est: 2, ws: 'Hiring', sp: TECH, fo: true },
  {
    t: 'Set up continuous integration for the sim repo',
    who: 'jonah',
    est: 2,
    ws: 'Product',
    sp: TECH,
    done: ['2026-11-17', '2026-11-19'] as [string, string],
  },
  { t: 'Old prototype clean-up', who: 'jonah', est: 1, ws: 'Product', sp: TECH, status: 'dropped' },
]) {
  add(s as Spec, null, s.sp, s.ws);
}

const depRows = deps.map((d) => {
  const from = byTitle.get(d.from_title as string);
  if (!from) throw new Error(`unknown dependency: ${String(d.from_title)}`);
  return { from_id: from, to_id: d.to_id, lag_days: 0 };
});

// ---------- write ----------

const lit = (v: unknown): string => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return `'{${v.join(',')}}'`;
  if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
};
const insert = (table: string, rows: Row[]): string => {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]!);
  return `insert into ${table} (${cols.join(', ')}) values\n${rows
    .map((r) => `  (${cols.map((c) => lit(r[c])).join(', ')})`)
    .join(',\n')};\n\n`;
};

const authUsers = members.map((m) => ({
  instance_id: '00000000-0000-0000-0000-000000000000',
  id: m.user_id,
  aud: 'authenticated',
  role: 'authenticated',
  email: m.email,
  encrypted_password: '',
  email_confirmed_at: '2026-11-20T09:00:00Z',
  raw_app_meta_data: { provider: 'email', providers: ['email'] },
  raw_user_meta_data: { name: m.name },
  created_at: '2026-11-20T09:00:00Z',
  updated_at: '2026-11-20T09:00:00Z',
  confirmation_token: '',
  recovery_token: '',
  email_change_token_new: '',
  email_change: '',
}));
const identities = members.map((m) => ({
  id: m.user_id,
  user_id: m.user_id,
  provider_id: m.user_id,
  provider: 'email',
  identity_data: { sub: m.user_id, email: m.email, email_verified: true },
  last_sign_in_at: '2026-11-20T09:00:00Z',
  created_at: '2026-11-20T09:00:00Z',
  updated_at: '2026-11-20T09:00:00Z',
}));

const sql =
  `-- GENERATED by scripts/seed.ts (npm run seed). Do not edit by hand. Invented data only.\n` +
  `-- Sign in locally as mara@ or theo@ (founders), iris@ or jonah@ (members) at mentat.test;\n` +
  `-- the code arrives in the local mail catcher at http://127.0.0.1:54324.\n\n` +
  insert('auth.users', authUsers) +
  insert('auth.identities', identities) +
  insert('public.members', members) +
  insert('public.spaces', spaces) +
  insert('public.space_members', space_members) +
  insert('public.workstreams', workstreams) +
  insert('public.items', items) +
  insert('public.deps', depRows) +
  `select setval('public.item_key_seq', ${items.length});\n`;

writeFileSync(new URL('../supabase/seed.sql', import.meta.url), sql);
writeFileSync(
  new URL('../web/src/demo/seed.json', import.meta.url),
  JSON.stringify({ members, spaces, space_members, workstreams, items, deps: depRows }, null, 1) + '\n',
);
console.log(`seed: ${members.length} members, ${items.length} items, ${depRows.length} dependencies`);
