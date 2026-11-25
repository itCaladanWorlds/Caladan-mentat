import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Demo mode (`npm run dev:demo`) runs on the invented seed data in the browser, with no database or sign-in.
    It exists for design work and visual checks; it is never built for release. */
export const DEMO = import.meta.env.MODE === 'demo';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Null in demo mode, or when web/.env.local is missing (the app then says how to fix it). */
export const supabase: SupabaseClient | null =
  !DEMO && url && key
    ? createClient(url, key, {
        // Email codes, not links: nothing arrives in the URL, so hash routing and sign-in never collide.
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
      })
    : null;
