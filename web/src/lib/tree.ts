/* Small read helpers over the workspace, shared by the views. */
import type { ItemRow } from '@mentat/shared';
import type { Workspace } from './data.ts';

export const isClosed = (i: Pick<ItemRow, 'status'>): boolean =>
  i.status === 'done' || i.status === 'dropped';

export function childrenOf(ws: Workspace, id: string): ItemRow[] {
  return ws.items.filter((i) => i.parent_id === id).sort((a, b) => a.rank.localeCompare(b.rank));
}

/** The chain of visible parents, nearest last. */
export function ancestors(ws: Workspace, item: ItemRow): ItemRow[] {
  const byId = new Map(ws.items.map((i) => [i.id, i]));
  const out: ItemRow[] = [];
  let p = item.parent_id ? byId.get(item.parent_id) : undefined;
  while (p && out.length < 20) {
    out.unshift(p);
    p = p.parent_id ? byId.get(p.parent_id) : undefined;
  }
  return out;
}

export const objectiveOf = (ws: Workspace, item: ItemRow): ItemRow | undefined =>
  item.kind === 'objective' ? item : ancestors(ws, item).find((a) => a.kind === 'objective');

/** Leaf work under an item (or the item itself when it has none): what "progress" counts. */
export function leavesUnder(ws: Workspace, id: string): ItemRow[] {
  const kids = new Map<string, ItemRow[]>();
  for (const i of ws.items) if (i.parent_id) kids.set(i.parent_id, [...(kids.get(i.parent_id) ?? []), i]);
  const out: ItemRow[] = [];
  const walk = (x: string) => {
    for (const k of kids.get(x) ?? []) {
      if (kids.has(k.id)) walk(k.id);
      else if (k.kind === 'task') out.push(k);
    }
  };
  walk(id);
  return out;
}

export function progressOf(ws: Workspace, id: string): { done: number; total: number } {
  const leaves = leavesUnder(ws, id).filter((l) => l.status !== 'dropped');
  return { done: leaves.filter((l) => l.status === 'done').length, total: leaves.length };
}

/** The workstream colour token for an item, or a neutral one. */
export function streamColour(ws: Workspace, item: ItemRow): string {
  return ws.workstreams.find((w) => w.id === item.workstream_id)?.colour ?? 'var(--s0)';
}
export function streamName(ws: Workspace, item: ItemRow): string | undefined {
  return ws.workstreams.find((w) => w.id === item.workstream_id)?.name;
}
