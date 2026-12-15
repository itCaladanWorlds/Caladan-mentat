import { describe, expect, it } from 'vitest';
import type { ItemRow } from '@mentat/shared';
import { searchItems } from './search.ts';

const item = (key: string, title: string, extra: Partial<ItemRow> = {}) =>
  ({ id: key, key, title, description: null, status: 'todo', archived_at: null, ...extra }) as ItemRow;

const items = [
  item('MNT-1', 'T-H29 Order the depot SSD'),
  item('MNT-12', 'Write the pitch one-pager'),
  item('MNT-120', 'Book the trip', { description: 'Hotel near the summit venue' }),
  item('MNT-7', 'Old idea', { status: 'dropped' }),
  item('MNT-8', 'Archived thing', { archived_at: '2026-12-01' }),
];

describe('searchItems', () => {
  it('finds a task id written without its dash', () => {
    expect(searchItems(items, 'TH29').map((i) => i.key)).toEqual(['MNT-1']);
  });
  it('puts an exact key before a key that only starts the same', () => {
    expect(searchItems(items, 'mnt-12').map((i) => i.key)).toEqual(['MNT-12', 'MNT-120']);
  });
  it('needs every word, and searches descriptions', () => {
    expect(searchItems(items, 'summit hotel').map((i) => i.key)).toEqual(['MNT-120']);
    expect(searchItems(items, 'summit pitch')).toEqual([]);
  });
  it('keeps dropped work findable but leaves archived work out', () => {
    expect(searchItems(items, 'idea').map((i) => i.key)).toEqual(['MNT-7']);
    expect(searchItems(items, 'archived')).toEqual([]);
  });
  it('returns nothing for an empty query', () => {
    expect(searchItems(items, '   ')).toEqual([]);
  });
});
