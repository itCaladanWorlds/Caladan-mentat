import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Demo mode (`npm run dev:demo`) runs on the invented seed data in the browser, with no database or sign-in.
    It exists for design work and visual checks; it is never built for release. */
export const DEMO = import.meta.env.MODE === 'demo';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Null in demo mode, or when web/.env.local is missing (the app then says how to fix it). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- no generated database types yet
export const supabase: SupabaseClient<any, 'work'> | null =
  !DEMO && url && key
    ? createClient(url, key, {
        // Mentat's rows live in the brain's database, in the `work` schema (docs/WORK-ZONE.md).
        db: { schema: 'work' },
        // The emailed link comes back with `?code=` in the query (PKCE), never in the hash, so it cannot collide
        // with hash routing. A typed code works too where the email shows one.
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
      })
    : null;
