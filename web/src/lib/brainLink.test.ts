import { describe, expect, it } from 'vitest';
import type { ItemRow, MemberRow } from '@mentat/shared';
import seed from '../demo/seed.json';
import { brainWrite } from './brainLink.ts';

const members = (seed as unknown as { members: MemberRow[] }).members;
const base = (seed as unknown as { items: ItemRow[] }).items[1]!;
const step = (over: Partial<ItemRow> = {}): ItemRow => ({
  ...base,
  source: 'brain',
  source_ref: { brain: 'nodes/n_a', kind: 'step', docs: ['nodes/n_a', 'opportunities/o_a'] },
  status: 'todo',
  due_on: '2026-11-25',
  ...over,
});

describe('brainWrite', () => {
  it('closes a step on every record it is written on', () => {
    expect(brainWrite(step(), { status: 'done' }, members)).toEqual({
      kind: 'write',
      docs: ['nodes/n_a', 'opportunities/o_a'],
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
    );
    expect(w).toMatchObject({
      kind: 'write',
      change: { date: '2026-12-02', action: 'Call the lead', who: other.name },
    });
  });

  it('treats doing, waiting and to do as the same open step', () => {
    expect(brainWrite(step(), { status: 'doing' }, members)).toEqual({ kind: 'none' });
    expect(brainWrite(step({ status: 'done' }), { status: 'todo' }, members)).toMatchObject({
      change: { status: 'open' },
    });
  });

  it('leaves Mentat-only fields alone', () => {
    expect(brainWrite(step(), { estimate_days: 2, description: 'x' }, members)).toEqual({ kind: 'none' });
  });

  it('refuses what the brain cannot hold, and anything on a goal, deal or investor', () => {
    expect(brainWrite(step(), { due_on: null }, members).kind).toBe('refuse');
    expect(brainWrite(step(), { assignee_id: null }, members).kind).toBe('refuse');
    const goal = step({ source_ref: { brain: 'goals/g1', kind: 'record' } });
    expect(brainWrite(goal, { title: 'New name' }, members).kind).toBe('refuse');
    expect(brainWrite(goal, { estimate_days: 3 }, members).kind).toBe('none');
  });

  it('ignores items that are not from the brain', () => {
    expect(brainWrite(base, { status: 'done' }, members)).toEqual({ kind: 'none' });
  });
});
