import { describe, expect, it } from 'vitest';
import type { ItemRow, MemberRow } from '@mentat/shared';
import seed from '../demo/seed.json';
import { BRAIN_WRITE_ENABLED, brainWrite } from './brainLink.ts';

const members = (seed as unknown as { members: MemberRow[] }).members;
const base = (seed as unknown as { items: ItemRow[] }).items[1]!;
const step = (over: Partial<ItemRow> = {}): ItemRow => ({
  ...base,
  source: 'brain',
  source_ref: {
    brain: 'nodes/n_a',
    kind: 'step',
    docs: ['nodes/n_a', 'opportunities/o_a'],
    expect: { 'nodes/n_a': '2026-11-25|call', 'opportunities/o_a': '2026-11-25|call' },
  },
  status: 'todo',
  due_on: '2026-11-25',
  ...over,
});

describe('brainWrite', () => {
  it('closes a step on every record it is written on', () => {
    expect(brainWrite(step(), { status: 'done' }, members, true)).toEqual({
      kind: 'write',
      docs: ['nodes/n_a', 'opportunities/o_a'],
      expect: { 'nodes/n_a': '2026-11-25|call', 'opportunities/o_a': '2026-11-25|call' },
      change: { status: 'done' },
      summary: 'marked done',
    });
  });

  it('maps a new date, title and owner to the brain’s words', () => {
    const other = members.find((m) => m.id !== base.assignee_id)!;
    const w = brainWrite(
      step(),
      { due_on: '2026-12-02', title: 'Call the lead', assignee_id: other.id },
      members,
      true,
    );
    expect(w).toMatchObject({
      kind: 'write',
      change: { date: '2026-12-02', action: 'Call the lead', who: other.name },
    });
  });

  it('treats doing, waiting and to do as the same open step', () => {
    expect(brainWrite(step(), { status: 'doing' }, members, true)).toEqual({ kind: 'none' });
    expect(brainWrite(step({ status: 'done' }), { status: 'todo' }, members, true)).toMatchObject({
      change: { status: 'open' },
    });
  });

  it('leaves Mentat-only fields alone', () => {
    expect(brainWrite(step(), { estimate_days: 2, description: 'x' }, members, true)).toEqual({
      kind: 'none',
    });
  });

  it('refuses what the brain cannot hold, and anything on a goal, deal or investor', () => {
    expect(brainWrite(step(), { due_on: null }, members, true).kind).toBe('refuse');
    expect(brainWrite(step(), { assignee_id: null }, members, true).kind).toBe('refuse');
    const goal = step({ source_ref: { brain: 'goals/g1', kind: 'record' } });
    expect(brainWrite(goal, { title: 'New name' }, members, true).kind).toBe('refuse');
    expect(brainWrite(goal, { estimate_days: 3 }, members, true).kind).toBe('none');
  });

  it('ignores items that are not from the brain', () => {
    expect(brainWrite(base, { status: 'done' }, members)).toEqual({ kind: 'none' });
  });

  it('is switched off by default: no change to a brain item is ever sent', () => {
    expect(BRAIN_WRITE_ENABLED).toBe(false);
    for (const patch of [{ status: 'done' as const }, { due_on: '2026-12-02' }, { title: 'x' }])
      expect(brainWrite(step(), patch, members).kind).toBe('refuse');
    expect(brainWrite(step(), { estimate_days: 2 }, members).kind).toBe('none');
  });

  it('refuses to write a step whose record has no expected step to check against', () => {
    const noExpect = step({ source_ref: { brain: 'nodes/n_a', kind: 'step', docs: ['nodes/n_a'] } });
    expect(brainWrite(noExpect, { status: 'done' }, members, true).kind).toBe('refuse');
  });
});
