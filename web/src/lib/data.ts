/* The workspace: everything the signed-in person may see, loaded once and kept live. Views read from here and
   never call Supabase directly (docs/briefs/12-web-core.md extends this with edits and optimistic updates). */
import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { buildInput, type ItemRow, type MemberRow, type Output, type WorkstreamRow } from '@mentat/shared';
import { schedule } from '@mentat/engine';
import { DEMO, supabase } from './supabase.ts';
import { useMe } from './session.tsx';
import { visibleTo, type Snapshot } from './visibility.ts';
import { demoData } from './store.ts';

export interface Workspace extends Snapshot {
  workstreams: WorkstreamRow[];
}

/** Reads a whole table page by page (the API returns at most 1000 rows per request). */
async function fetchAll<T>(table: string, orderBy = 'id', liveOnly = false): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; ; start += 1000) {
    let q = supabase!.from(table).select('*');
    if (liveOnly) q = q.is('archived_at', null);
    const { data, error } = await q.order(orderBy).range(start, start + 999);
    if (error) throw error;
    out.push(...(data as T[]));
    if (data.length < 1000) return out;
  }
}

async function load(me: MemberRow): Promise<Workspace> {
  if (DEMO) {
    const s = demoData();
    const v = visibleTo(me, { ...s, items: s.items.filter((i) => !i.archived_at) });
    return { ...v, workstreams: s.workstreams };
  }
  const [people, spaces, space_people, workstreams, items, deps] = await Promise.all([
    fetchAll<Omit<MemberRow, 'user_id'>>('people'),
    fetchAll<Workspace['spaces'][number]>('spaces'),
    fetchAll<{ space_id: string; person_id: string }>('space_people', 'space_id'),
    fetchAll<WorkstreamRow>('workstreams'),
    fetchAll<ItemRow>('items', 'id', true),
    fetchAll<Workspace['deps'][number]>('deps', 'from_id'),
  ]);
  // The work zone calls them people; the app's types still say members.
  const members = people.map((p) => ({ ...p, user_id: null }));
  const space_members = space_people.map((sp) => ({ space_id: sp.space_id, member_id: sp.person_id }));
  return { members, spaces, space_members, workstreams, items, deps };
}

export function useWorkspace() {
  const me = useMe();
  const qc = useQueryClient();
  // Other writers (Grok, agents, the other founder) change the same rows. Live updates need the work tables in the
  // realtime publication, which is not set up yet, so the workspace is also re-read every 30 seconds and on focus.
  const query = useQuery({
    queryKey: ['workspace', me.id],
    queryFn: () => load(me),
    staleTime: DEMO ? 60_000 : 15_000,
    refetchInterval: DEMO ? false : 30_000,
    refetchOnWindowFocus: !DEMO,
  });

  // Any change to items or dependencies by anyone reloads the workspace (debounced). Brief 12 patches the cache instead.
  useEffect(() => {
    if (!supabase) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const reload = () => {
      clearTimeout(t);
      t = setTimeout(() => qc.invalidateQueries({ queryKey: ['workspace', me.id] }), 300);
    };
    const ch = supabase
      .channel(`workspace-${me.id}`)
      .on('postgres_changes', { event: '*', schema: 'work', table: 'items' }, reload)
      .on('postgres_changes', { event: '*', schema: 'work', table: 'deps' }, reload)
      .subscribe();
    return () => {
      clearTimeout(t);
      void supabase!.removeChannel(ch);
    };
  }, [qc, me.id]);

  return query;
}

export const todayISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Computed dates for the visible workspace. Runs on the main thread for now; brief 12 moves it to a web worker. */
export function useSchedule(ws: Workspace | undefined): Output | undefined {
  return useMemo(() => (ws ? schedule(buildInput(ws, todayISO())) : undefined), [ws]);
}
