/* The scope: which stream and whose work the views show. It only changes what is displayed; the schedule is
   always computed from the whole workspace, so dates never move when the scope changes. */
import { useMemo } from 'react';
import { create } from 'zustand';
import { STREAMS, isAgentOwned, streamOf, type ItemRow, type Stream } from '@mentat/shared';
import { useMe } from './session.tsx';

export type StreamScope = 'all' | Stream;
/** 'all', 'me', 'agents', or a member id. */
export type PersonScope = string;
export interface Scope {
  stream: StreamScope;
  person: PersonScope;
}

const KEY = 'mentat-scope';
const initial = (): Scope => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Scope>;
    const stream =
      raw.stream === 'all' || STREAMS.includes(raw.stream as Stream) ? (raw.stream as StreamScope) : 'all';
    return { stream, person: typeof raw.person === 'string' ? raw.person : 'all' };
  } catch {
    return { stream: 'all', person: 'all' };
  }
};

export const useScope = create<Scope & { set: (p: Partial<Scope>) => void }>((set, get) => ({
  ...initial(),
  set: (p) => {
    set(p);
    try {
      localStorage.setItem(KEY, JSON.stringify({ stream: get().stream, person: get().person }));
    } catch {
      /* private window: the choice lasts for this visit only */
    }
  },
}));

interface Scopable {
  items: ItemRow[];
  deps: { from_id: string; to_id: string }[];
}

/** The part of a workspace inside the scope. Stream applies to every item; person applies to items without
    children. Ancestors of anything kept are kept too, so trees and roll-ups still make sense. */
export function applyScope<W extends Scopable>(ws: W, scope: Scope, meId: string): W {
  if (scope.stream === 'all' && scope.person === 'all') return ws;
  const byId = new Map(ws.items.map((i) => [i.id, i]));
  const hasKids = new Set(ws.items.map((i) => i.parent_id).filter(Boolean));
  const who = scope.person === 'me' ? meId : scope.person;
  const personOk = (i: ItemRow) =>
    scope.person === 'all' ||
    (scope.person === 'agents' ? isAgentOwned(i) : i.assignee_id === who && !isAgentOwned(i));
  const keep = new Set<string>();
  for (const i of ws.items) {
    if (scope.stream !== 'all' && streamOf(i, byId) !== scope.stream) continue;
    if (scope.person !== 'all' && (hasKids.has(i.id) || !personOk(i))) continue;
    for (let cur: ItemRow | undefined = i, hops = 0; cur && hops < 64 && !keep.has(cur.id); hops++) {
      keep.add(cur.id);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
  }
  return {
    ...ws,
    items: ws.items.filter((i) => keep.has(i.id)),
    deps: ws.deps.filter((d) => keep.has(d.from_id) && keep.has(d.to_id)),
  };
}

/** The workspace as the current scope shows it. Pass the result to what a view lists, never to the scheduler. */
export function useScoped<W extends Scopable>(ws: W | undefined): W | undefined {
  const me = useMe();
  const stream = useScope((s) => s.stream);
  const person = useScope((s) => s.person);
  return useMemo(
    () => (ws ? applyScope(ws, { stream, person }, me.id) : undefined),
    [ws, stream, person, me.id],
  );
}
