import { describe, expect, it } from 'vitest';
import type { ItemRow } from '@mentat/shared';
import seed from '../demo/seed.json';
import { layerOf, withLayer } from './store.ts';
import type { Workspace } from './data.ts';

const base = structuredClone(seed) as unknown as Workspace;
const item = (title: string): ItemRow => ({ ...base.items[0]!, id: `local-${title}`, key: 'MNT-L1', title });

describe('edits survive a refresh of the underlying data', () => {
  it('keeps field changes, added items and added links, and drops what the source no longer has', () => {
    const edited = structuredClone(base);
    const [a, b, gone] = [edited.items[0]!, edited.items[1]!, edited.items[2]!];
    a.status = 'done';
    a.estimate_days = 4;
    const extra = item('Call the lead');
    edited.items.push(extra);
    edited.deps.push(
      { from_id: a.id, to_id: extra.id, lag_days: 0 },
      { from_id: gone.id, to_id: b.id, lag_days: 0 },
    );

    const layer = layerOf(edited, base);
    expect(Object.keys(layer.changed)).toEqual([a.id]);
    expect(layer.changed[a.id]).toEqual({ status: 'done', estimate_days: 4 });

    // The source refreshes: one item's title changed there, and one item is gone.
    const fresh = structuredClone(base);
    fresh.items[0]!.title = 'Renamed in the brain';
    fresh.items = fresh.items.filter((i) => i.id !== gone.id);
    const merged = withLayer(fresh, layer);

    const a2 = merged.items.find((i) => i.id === a.id)!;
    expect(a2).toMatchObject({ title: 'Renamed in the brain', status: 'done', estimate_days: 4 });
    expect(merged.items.find((i) => i.id === extra.id)?.title).toBe('Call the lead');
    expect(merged.items.some((i) => i.id === gone.id)).toBe(false);
    expect(merged.deps.some((d) => d.from_id === a.id && d.to_id === extra.id)).toBe(true);
    expect(merged.deps.some((d) => d.from_id === gone.id)).toBe(false);
  });

  it('is empty when nothing was edited', () => {
    expect(layerOf(structuredClone(base), base)).toEqual({ changed: {}, added: [], links: [] });
  });
});
