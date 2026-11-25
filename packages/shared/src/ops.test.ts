import { describe, expect, it } from 'vitest';
import { proposalSchema } from './ops.ts';
import { applyOps } from './apply-ops.ts';

const base = { title: 'Plan', origin: 'planner' as const };

describe('proposalSchema', () => {
  it('accepts a plan that creates a parent and then a child under it', () => {
    const r = proposalSchema.safeParse({
      ...base,
      ops: [
        { op: 'item.create', tmp: 'tmp_1', item: { kind: 'milestone', title: 'Pilot scoped' } },
        { op: 'item.create', tmp: 'tmp_2', item: { kind: 'task', title: 'Draft scope', parent: 'tmp_1' } },
        { op: 'dep.add', from: 'tmp_2', to: 'tmp_1' },
      ],
    });
    expect(r.success).toBe(true);
  });

  it('rejects a temporary id used before it is created', () => {
    const r = proposalSchema.safeParse({
      ...base,
      ops: [
        { op: 'dep.add', from: 'tmp_1', to: 'tmp_2' },
        { op: 'item.create', tmp: 'tmp_1', item: { kind: 'task', title: 'A' } },
      ],
    });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('used before it is created');
  });

  it('rejects a self-dependency, an empty change set and a bad date', () => {
    expect(proposalSchema.safeParse({ ...base, ops: [{ op: 'dep.add', from: 'x', to: 'x' }] }).success).toBe(
      false,
    );
    expect(proposalSchema.safeParse({ ...base, ops: [] }).success).toBe(false);
    expect(
      proposalSchema.safeParse({
        ...base,
        ops: [{ op: 'item.update', id: 'x', set: { due_on: '28/02/2027' } }],
      }).success,
    ).toBe(false);
  });

  it('defaults lag to zero and scenario to false', () => {
    const r = proposalSchema.parse({ ...base, ops: [{ op: 'dep.add', from: 'a', to: 'b' }] });
    expect(r.scenario).toBe(false);
    expect(r.ops[0]).toMatchObject({ lag_days: 0 });
  });
});

describe('applyOps', () => {
  const input = { today: '2026-11-25', items: [], deps: [], people: [], calendar: { holidays: [] } };
  it('returns the input untouched when there is nothing to overlay', () => {
    expect(applyOps(input, [])).toBe(input);
  });
  it.todo('creates, updates, archives and re-links items (brief 20)');
  it.todo('resolves temporary ids in order (brief 20)');
});
