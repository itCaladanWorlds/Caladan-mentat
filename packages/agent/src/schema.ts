/* What the model returns. Deliberately flat and readable: the model refers to work by its key (MNT-12), to people by
   name and to workstreams by name, and new items by a label ("new1"). convert.ts turns this into the shared operations
   (packages/shared/src/ops.ts), checking every reference; nothing the model says is trusted until it maps. */
import { z } from 'zod';
import { STATUSES } from '@mentat/shared';

export const stepSchema = z.object({
  action: z.enum(['create', 'update', 'archive']),
  ref: z
    .string()
    .describe(
      'For create: a new label such as "new1". For update or archive: the existing key, such as "MNT-12".',
    ),
  kind: z.enum(['objective', 'milestone', 'task']).nullable().describe('Only for create.'),
  parent: z.string().nullable().describe('Key or new label of the item this belongs under, or null.'),
  title: z.string().nullable(),
  status: z.enum(STATUSES).nullable(),
  owner: z
    .string()
    .nullable()
    .describe('A person\'s name exactly as listed, "nobody" to unassign, or null to leave as is.'),
  estimate_days: z
    .number()
    .nullable()
    .describe('Working days of effort for a task, e.g. 0.5, 1, 3. Null for objectives and milestones.'),
  due_on: z
    .string()
    .nullable()
    .describe('YYYY-MM-DD, only when the person stated or clearly implied a date.'),
  due_kind: z
    .enum(['hard', 'soft'])
    .nullable()
    .describe('hard = promised to someone outside; soft = a target.'),
  workstream: z.string().nullable().describe('One of the listed workstream names.'),
  waiting_on: z.string().nullable(),
  description: z.string().nullable(),
  after: z.array(z.string()).nullable().describe('Keys or new labels this item cannot start before.'),
  why: z.string().describe('One short line: why this step, quoting the source line when there is one.'),
});
export type Step = z.infer<typeof stepSchema>;

export const agentOutputSchema = z.object({
  answer: z
    .string()
    .describe('What you did or found, in one to three plain sentences, addressed to the person.'),
  change_title: z
    .string()
    .describe('A short name for the set of changes, e.g. "Plan for two design partners".'),
  rationale: z.string().describe('Assumptions you made, in a few short lines. Empty if none.'),
  steps: z.array(stepSchema).describe('The changes, in order. Empty when the answer is words only.'),
  questions: z.array(z.string()).describe('At most three questions, only if something essential is missing.'),
});
export type AgentOutput = z.infer<typeof agentOutputSchema>;
