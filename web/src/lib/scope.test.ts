import { describe, expect, it } from 'vitest';
import type { ItemRow } from '@mentat/shared';
import { applyScope } from './scope.ts';

const item = (
  id: string,
  parent_id: string | null,
  assignee_id: string | null,
  fields: Record<string, unknown> = {},
) => ({ id, parent_id, assignee_id, fields }) as unknown as ItemRow;

const ws = {
  items: [
    item('build', null, null, { stream: 'build' }),
    item('b-mine', 'build', 'me'),
    item('b-agent', 'build', null, { owner_key: 'agent' }),
    item('co', null, null),
    item('c-mine', 'co', 'me'),
    item('c-theirs', 'co', 'other'),
  ],
  deps: [
    { from_id: 'b-agent', to_id: 'b-mine' },
    { from_id: 'c-mine', to_id: 'b-mine' },
  ],
};
const ids = (w: typeof ws) => w.items.map((i) => i.id).sort();

describe('applyScope', () => {
  it('returns the same workspace when nothing is scoped', () => {
    expect(applyScope(ws, { stream: 'all', person: 'all' }, 'me')).toBe(ws);
  });
  it('keeps one stream and drops dependencies that leave it', () => {
    const w = applyScope(ws, { stream: 'build', person: 'all' }, 'me');
    expect(ids(w)).toEqual(['b-agent', 'b-mine', 'build']);
    expect(w.deps).toEqual([{ from_id: 'b-agent', to_id: 'b-mine' }]);
  });
  it('treats items with no stream as company', () => {
    expect(ids(applyScope(ws, { stream: 'company', person: 'all' }, 'me'))).toEqual([
      'c-mine',
      'c-theirs',
      'co',
    ]);
  });
  it('shows my work with its ancestors', () => {
    expect(ids(applyScope(ws, { stream: 'all', person: 'me' }, 'me'))).toEqual([
      'b-mine',
      'build',
      'c-mine',
      'co',
    ]);
  });
  it('shows agent work only under agents', () => {
    expect(ids(applyScope(ws, { stream: 'all', person: 'agents' }, 'me'))).toEqual(['b-agent', 'build']);
  });
  it('combines stream and person', () => {
    expect(ids(applyScope(ws, { stream: 'company', person: 'me' }, 'me'))).toEqual(['c-mine', 'co']);
    expect(ids(applyScope(ws, { stream: 'build', person: 'other' }, 'me'))).toEqual([]);
  });
});
