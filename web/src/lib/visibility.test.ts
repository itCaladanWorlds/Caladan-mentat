import { describe, expect, it } from 'vitest';
import seed from '../demo/seed.json';
import { visibleTo, type Snapshot } from './visibility.ts';

const s = seed as unknown as Snapshot;
const byEmail = (e: string) => s.members.find((m) => m.email === e)!;

// The same expectations as supabase/tests/foundation.test.ts, so demo mode cannot drift from the database rules.
describe('demo visibility', () => {
  it('shows a founder everything', () => {
    const v = visibleTo(byEmail('mara@mentat.test'), s);
    expect(v.items).toHaveLength(56);
    expect(v.deps).toHaveLength(44);
  });

  it('shows a member only tech items that are not founders-only, and only dependencies between them', () => {
    const v = visibleTo(byEmail('iris@mentat.test'), s);
    const tech = s.spaces.find((sp) => sp.key === 'tech')!.id;
    expect(v.items.every((i) => i.space_id === tech && !i.founders_only)).toBe(true);
    expect(v.items.map((i) => i.title)).not.toContain('Salary bands for the first five hires');
    expect(v.spaces).toHaveLength(1);
    const ids = new Set(v.items.map((i) => i.id));
    expect(v.deps.every((d) => ids.has(d.from_id) && ids.has(d.to_id))).toBe(true);
  });
});
