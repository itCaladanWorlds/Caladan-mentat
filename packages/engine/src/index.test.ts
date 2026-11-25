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
});
