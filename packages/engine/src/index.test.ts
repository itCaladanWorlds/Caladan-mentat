import { describe, expect, it } from 'vitest';
import type { Input } from '@mentat/shared';
import { diff, schedule } from './index.ts';

// Wednesday 25 November 2026.
const base: Input = { today: '2026-11-25', items: [], deps: [], people: [], calendar: { holidays: [] } };

describe('placeholder schedule', () => {
  it('chains dependent tasks end to end over working days', () => {
    const out = schedule({
      ...base,
      items: [
        { id: 'a', kind: 'task', status: 'todo', priority: 3, rank: 'a', estimateDays: 3 },
        { id: 'b', kind: 'task', status: 'todo', priority: 3, rank: 'b', estimateDays: 2 },
      ],
      deps: [{ from: 'a', to: 'b', lagDays: 0 }],
    });
    expect(out.items.a).toMatchObject({ start: '2026-11-25', end: '2026-11-27' });
    // Skips the weekend of 28-29 November.
    expect(out.items.b).toMatchObject({ start: '2026-11-30', end: '2026-12-01' });
  });

  it('marks an objective late when its children end after its target, and diff reports it', () => {
    const items: Input['items'] = [
      { id: 'o', kind: 'objective', status: 'todo', priority: 3, rank: 'a', due: '2026-12-31' },
      { id: 't', kind: 'task', parentId: 'o', status: 'todo', priority: 3, rank: 'b', estimateDays: 5 },
    ];
    const before = schedule({ ...base, items });
    const after = schedule({
      ...base,
      items: items.map((i) => (i.id === 't' ? { ...i, estimateDays: 40 } : i)),
    });
    expect(before.objectives.o?.state).toBe('ok');
    expect(after.objectives.o?.state).toBe('late');
    expect(diff(before, after).newlyLate).toContain('o');
    expect(diff(before, before).moved).toEqual([]);
  });

  it('gives one person one task at a time, most urgent first, at their capacity', () => {
    const out = schedule({
      ...base,
      people: [{ id: 'p', capacity: 0.5, workdays: [1, 2, 3, 4, 5], timeOff: [] }],
      items: [
        {
          id: 'later',
          kind: 'task',
          status: 'todo',
          priority: 3,
          rank: 'a',
          estimateDays: 1,
          assigneeId: 'p',
        },
        {
          id: 'urgent',
          kind: 'task',
          status: 'todo',
          priority: 3,
          rank: 'b',
          estimateDays: 1,
          assigneeId: 'p',
          due: '2026-12-01',
        },
      ],
    });
    // 1 day of effort at half capacity takes 2 working days: Wed 25 and Thu 26 Nov.
    expect(out.items.urgent).toMatchObject({ start: '2026-11-25', end: '2026-11-26' });
    expect(out.items.later).toMatchObject({ start: '2026-11-27', end: '2026-11-30' });
  });

  it('fits several small tasks into one day', () => {
    const quick = (id: string, rank: string) =>
      ({ id, kind: 'task', status: 'todo', priority: 3, rank, estimateDays: 0.25, assigneeId: 'p' }) as const;
    const out = schedule({
      ...base,
      people: [{ id: 'p', capacity: 1, workdays: [1, 2, 3, 4, 5], timeOff: [] }],
      items: [quick('a', 'a'), quick('b', 'b'), quick('c', 'c'), quick('d', 'd'), quick('e', 'e')],
    });
    expect(['a', 'b', 'c', 'd'].map((id) => out.items[id]?.end)).toEqual(Array(4).fill('2026-11-25'));
    expect(out.items.e).toMatchObject({ start: '2026-11-26', end: '2026-11-26' });
  });
});
