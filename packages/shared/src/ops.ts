/* Operations: the one way an agent, a bot or a multi-row action changes work (docs/DATA-MODEL.md, "Operations").
   Validated here; classed against the policy and applied in the database. */
import { z } from 'zod';
import { KINDS, SOURCES, STATUSES } from './model.ts';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
/** An existing item's uuid, or a temporary id ('tmp_1') created earlier in the same change set. */
const ref = z.string().min(1).max(64);
const why = z.string().max(300).optional();

/** Item columns an operation may set. Computed and audit columns are not settable. */
export const itemFields = z
  .object({
    kind: z.enum(KINDS),
    title: z.string().min(1).max(300),
    description: z.string().max(20000).nullable(),
    parent: ref.nullable(),
    space_id: z.string(),
    workstream_id: z.string().nullable(),
    founders_only: z.boolean(),
    status: z.enum(STATUSES),
    priority: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    assignee_id: z.string().nullable(),
    estimate_days: z.number().min(0).max(250).nullable(),
    progress: z.number().min(0).max(100).nullable(),
    due_on: day.nullable(),
    due_kind: z.enum(['hard', 'soft']).nullable(),
    not_before: day.nullable(),
    pinned_start: day.nullable(),
    pinned_end: day.nullable(),
    waiting_on: z.string().max(300).nullable(),
    source: z.enum(SOURCES),
    source_ref: z.record(z.string(), z.unknown()).nullable(),
    fields: z.record(z.string(), z.unknown()),
  })
  .partial();

export const opSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('item.create'),
    tmp: z.string().regex(/^tmp_[A-Za-z0-9_]+$/),
    item: itemFields.required({ kind: true, title: true }),
    why,
  }),
  z.object({ op: z.literal('item.update'), id: ref, set: itemFields.omit({ parent: true }), why }),
  z.object({ op: z.literal('item.move'), id: ref, parent: ref.nullable(), after: ref.nullable(), why }),
  z.object({ op: z.literal('item.archive'), id: ref, why }),
  z.object({
    op: z.literal('dep.add'),
    from: ref,
    to: ref,
    lag_days: z.number().int().min(0).max(250).default(0),
    why,
  }),
  z.object({ op: z.literal('dep.remove'), from: ref, to: ref, why }),
  z.object({ op: z.literal('comment.add'), item: ref, body: z.string().min(1).max(20000), why }),
  z.object({
    op: z.literal('link.add'),
    item: ref,
    type: z.enum(['url', 'github_issue', 'github_pr', 'github_branch', 'drive_file', 'granola_note']),
    ref: z.string().max(500),
    url: z.string().url().max(2000),
    title: z.string().max(300).optional(),
    why,
  }),
  z.object({
    op: z.literal('brain.step'),
    item: ref,
    change: z.union([z.object({ status: z.enum(['done', 'dropped']) }), z.object({ date: day })]),
    why,
  }),
]);
export type Op = z.infer<typeof opSchema>;

export const OP_CLASSES = [
  'create',
  'create_for_self',
  'edit',
  'set_hard_date',
  'assign_other',
  'close',
  'archive',
  'comment',
  'brain_write',
] as const;
export type OpClass = (typeof OP_CLASSES)[number];

export const CHANGE_SET_STATUSES = [
  'proposed',
  'applied',
  'partly_applied',
  'rejected',
  'undone',
  'expired',
] as const;
export type ChangeSetStatus = (typeof CHANGE_SET_STATUSES)[number];

export const ORIGINS = ['command', 'planner', 'intake', 'fix', 'pulse', 'bot', 'drag', 'brain_sync'] as const;
export type Origin = (typeof ORIGINS)[number];

/** What an agent or bot submits. The database adds id, status and decision fields. */
export const proposalSchema = z
  .object({
    title: z.string().min(1).max(200),
    rationale: z.string().max(5000).default(''),
    origin: z.enum(ORIGINS),
    scenario: z.boolean().default(false),
    ops: z.array(opSchema).min(1).max(200),
  })
  .superRefine((p, ctx) => {
    // A temporary id must be created before it is used, and only once.
    const made = new Set<string>();
    const refs = (o: Op): string[] => {
      switch (o.op) {
        case 'item.create':
          return o.item.parent ? [o.item.parent] : [];
        case 'item.update':
        case 'item.archive':
          return [o.id];
        case 'item.move':
          return [o.id, o.parent, o.after].filter((x): x is string => !!x);
        case 'dep.add':
        case 'dep.remove':
          return [o.from, o.to];
        case 'comment.add':
        case 'link.add':
        case 'brain.step':
          return [o.item];
      }
    };
    p.ops.forEach((o, i) => {
      for (const r of refs(o)) {
        if (r.startsWith('tmp_') && !made.has(r))
          ctx.addIssue({ code: 'custom', path: ['ops', i], message: `${r} is used before it is created` });
      }
      if (o.op === 'item.create') {
        if (made.has(o.tmp))
          ctx.addIssue({ code: 'custom', path: ['ops', i], message: `${o.tmp} is created twice` });
        made.add(o.tmp);
      }
      if (o.op === 'dep.add' && o.from === o.to)
        ctx.addIssue({ code: 'custom', path: ['ops', i], message: 'an item cannot depend on itself' });
    });
  });
export type Proposal = z.infer<typeof proposalSchema>;

export interface ChangeSet extends Proposal {
  id: string;
  author: string;
  on_behalf_of: string | null;
  origin_ref: Record<string, unknown> | null;
  status: ChangeSetStatus;
  used_brain: boolean;
  impact: Record<string, unknown> | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}
