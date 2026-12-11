import { describe, expect, it } from 'vitest';
import { isAgentOwned, streamOf } from './stream.ts';

const n = (id: string, parent_id: string | null, fields: Record<string, unknown> = {}) => ({
  id,
  parent_id,
  fields,
});

describe('streamOf', () => {
  const items = [
    n('o', null, { stream: 'build' }),
    n('m', 'o'),
    n('t', 'm'),
    n('x', null),
    n('y', 'x', { stream: 'build' }),
    n('z', 'o', { stream: 'company' }),
  ];
  const byId = new Map(items.map((i) => [i.id, i]));
  it("uses the item's own stream", () => expect(streamOf(byId.get('y')!, byId)).toBe('build'));
  it('inherits from the nearest ancestor', () => expect(streamOf(byId.get('t')!, byId)).toBe('build'));
  it('lets a child override its parent', () => expect(streamOf(byId.get('z')!, byId)).toBe('company'));
  it('defaults to company', () => expect(streamOf(byId.get('x')!, byId)).toBe('company'));
  it('ignores unknown values', () =>
    expect(streamOf(n('q', null, { stream: 'other' }), byId)).toBe('company'));
  it('survives a parent cycle', () => {
    const a = n('a', 'b');
    const b = n('b', 'a');
    expect(
      streamOf(
        a,
        new Map([
          ['a', a],
          ['b', b],
        ]),
      ),
    ).toBe('company');
  });
});

describe('isAgentOwned', () => {
  it('reads the owner key', () => {
    expect(isAgentOwned({ fields: { owner_key: 'agent' } })).toBe(true);
    expect(isAgentOwned({ fields: { owner_key: 'eugenio' } })).toBe(false);
    expect(isAgentOwned({ fields: {} })).toBe(false);
  });
});
