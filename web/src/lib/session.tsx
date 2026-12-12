/* Who is signed in, as a member row. In demo mode, a persona picker stands in for sign-in. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { MemberRow } from '@mentat/shared';
import { create } from 'zustand';
import { demoData } from './store.ts';
import { DEMO, supabase } from './supabase.ts';

export type SessionState =
  | { status: 'loading' }
  | { status: 'unconfigured' }
  | { status: 'signed_out' }
  | { status: 'not_member'; email: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; me: MemberRow };

/** Demo mode: who the app is showing as. Empty means the first person in the demo data. */
export const useDemoPersona = create<{ id: string; set: (id: string) => void }>((set) => ({
  id: '',
  set: (id) => set({ id }),
}));

const Ctx = createContext<SessionState>({ status: 'loading' });
export const useSession = (): SessionState => useContext(Ctx);
export const useMe = (): MemberRow => {
  const s = useSession();
  if (s.status !== 'ready') throw new Error('useMe outside a signed-in view');
  return s.me;
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const demoId = useDemoPersona((s) => s.id);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // The member lookup for one auth user, remembered with that user's id so a stale answer is never shown.
  const [lookup, setLookup] = useState<{ userId: string; state: SessionState } | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';
  useEffect(() => {
    if (DEMO || !supabase || !userId) return;
    let live = true;
    (async (): Promise<SessionState> => {
      // Who you are is your row in work.people, matched by the email you signed in with. Someone who is not
      // in it can read no row at all (the database decides, not this page).
      const row = await supabase
        .from('people')
        .select('*')
        .eq('email', email.toLowerCase())
        .eq('active', true)
        .maybeSingle<Omit<MemberRow, 'user_id'>>();
      if (row.error) throw row.error;
      if (!row.data) return { status: 'not_member', email };
      return { status: 'ready', me: { ...row.data, user_id: userId } };
    })().then(
      (state) => live && setLookup({ userId, state }),
      (e: Error) => live && setLookup({ userId, state: { status: 'error', message: e.message } }),
    );
    return () => {
      live = false;
    };
  }, [userId, email]);

  const value: SessionState = DEMO
    ? { status: 'ready', me: demoData().members.find((m) => m.id === demoId) ?? demoData().members[0]! }
    : !supabase
      ? { status: 'unconfigured' }
      : session === undefined
        ? { status: 'loading' }
        : session === null
          ? { status: 'signed_out' }
          : lookup && lookup.userId === userId
            ? lookup.state
            : { status: 'loading' };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}
