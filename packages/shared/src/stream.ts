/* Streams keep two kinds of work apart: `build` (the product build plan: agent tasks and the founder's
   approvals for it) and `company` (everything else a person does: mail, partners, raise, hiring, legal).
   The stream is the custom field `fields.stream`; an item without one takes its nearest ancestor's, and
   an item with none anywhere is `company`. See docs/DATA-MODEL.md, "Streams". */
import type { ItemRow } from './model.ts';

export const STREAMS = ['build', 'company'] as const;
export type Stream = (typeof STREAMS)[number];

type Node = Pick<ItemRow, 'id' | 'parent_id' | 'fields'>;

const own = (i: Node): Stream | undefined => {
  const s = i.fields?.stream;
  return s === 'build' || s === 'company' ? s : undefined;
};

export function streamOf(item: Node, byId: ReadonlyMap<string, Node>): Stream {
  let cur: Node | undefined = item;
  for (let hops = 0; cur && hops < 64; hops++) {
    const s = own(cur);
    if (s) return s;
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return 'company';
}

/** Work an agent carries out, as opposed to a person (`fields.owner_key`, set by the plan seed). */
export const isAgentOwned = (item: Pick<ItemRow, 'fields'>): boolean => item.fields?.owner_key === 'agent';
