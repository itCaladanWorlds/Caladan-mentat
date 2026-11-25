import { describe, expect, it } from 'vitest';
import { toProposal } from './convert.ts';
import type { AgentInput } from './types.ts';
import type { AgentOutput, Step } from './schema.ts';

const input: AgentInput = {
  text: 'x',
  today: '2026-11-25',
  me: { id: 'm1', name: 'Mara Quinn' },
  workspace: {
    members: [
      { id: 'm1', name: 'Mara Quinn', role: 'founder' },
      { id: 'm2', name: 'Theo Vance', role: 'founder' },
    ],
    workstreams: [{ id: 'w1', name: 'Customers' }],
    items: [
      {
        id: 'o1',
        key: 'MNT-1',
        kind: 'objective',
        title: 'Two partners',
        status: 'todo',
        assignee_id: 'm2',
        parent_id: null,
        due_on: '2027-02-26',
        estimate_days: null,
        workstream_id: 'w1',
      },
      {
        id: 't1',
        key: 'MNT-2',
        kind: 'task',
        title: 'Shortlist',
        status: 'todo',
        assignee_id: 'm2',
        parent_id: 'o1',
        due_on: null,
        estimate_days: 2,
        workstream_id: 'w1',
      },
    ],
  },
};
const step = (s: Partial<Step>): Step => ({
  action: 'create',
  ref: 'new1',
  kind: null,
  parent: null,
  title: null,
  status: null,
  owner: null,
  estimate_days: null,
  due_on: null,
  due_kind: null,
  workstream: null,
  waiting_on: null,
  description: null,
  after: null,
  why: 'because',
  ...s,
});
const out = (steps: Step[]): AgentOutput => ({
  answer: 'ok',
  change_title: 'Plan',
  rationale: '',
  steps,
  questions: [],
});

describe('toProposal', () => {
  it('maps keys, names, workstreams and new labels, with parents placed before children', () => {
    const { proposal, skipped } = toProposal(
      out([
        step({
          ref: 'new2',
          title: 'Write scope',
          parent: 'new1',
          owner: 'Theo',
          estimate_days: 2,
          after: ['MNT-2'],
        }),
        step({
          ref: 'new1',
          kind: 'milestone',
          title: 'Scope agreed',
          parent: 'MNT-1',
          workstream: 'customers',
        }),
        step({ action: 'update', ref: 'mnt-2', estimate_days: 3, owner: 'Mara Quinn' }),
      ]),
      input,
    );
    expect(skipped).toEqual([]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test inspects the loosely typed op union
    const ops = proposal!.ops as any[];
    expect(ops.map((o) => o.op).sort()).toEqual(['dep.add', 'item.create', 'item.create', 'item.update']);
    const [milestone, task] = ops.filter((o) => o.op === 'item.create');
    const dep = ops.find((o) => o.op === 'dep.add');
    const upd = ops.find((o) => o.op === 'item.update');
    // A parent is created before its child, and a new item before anything that refers to it.
    expect(ops.indexOf(milestone)).toBeLessThan(ops.indexOf(task));
    expect(ops.indexOf(task)).toBeLessThan(ops.indexOf(dep));
    expect(milestone.item).toMatchObject({ kind: 'milestone', parent: 'o1', workstream_id: 'w1' });
    expect(task.item).toMatchObject({ parent: milestone.tmp, assignee_id: 'm2', estimate_days: 2 });
    expect(dep).toMatchObject({ from: 't1', to: task.tmp });
    expect(upd).toMatchObject({ id: 't1', set: { estimate_days: 3, assignee_id: 'm1' } });
  });

  it('skips what it cannot resolve instead of guessing', () => {
    const { proposal, skipped } = toProposal(
      out([
        step({ action: 'update', ref: 'MNT-99', title: 'x' }),
        step({ title: 'Call the lead', owner: 'Somebody Else', due_on: 'next Friday' }),
      ]),
      input,
    );
    expect(skipped.map((s) => s.reason)).toEqual([
      'MNT-99 not found',
      'nobody called “Somebody Else”; owner left as is',
      '“next Friday” is not a date; due date left out',
    ]);
    expect(proposal?.ops).toHaveLength(1);
    expect(proposal?.ops[0]).toMatchObject({ op: 'item.create', item: { title: 'Call the lead' } });
  });

  it('returns no proposal for an answer with no changes', () => {
    expect(toProposal(out([]), input).proposal).toBeNull();
  });
});
