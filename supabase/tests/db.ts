/* Builds an in-process Postgres (PGlite) from the Supabase shim, every migration in order, and the seed.
   Fast access-rule tests without Docker. Not a replacement for local Supabase: no cron, pg_net, Realtime or GoTrue. */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');

export async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(read('tests/supabase-shim.sql'));
  for (const f of readdirSync(new URL('migrations/', root))
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await db.exec(read(`migrations/${f}`));
  await db.exec(read('seed.sql'));
  return db;
}

export interface Who {
  email: string;
  sub?: string;
}

/** Run one statement as a signed-in user (role authenticated), or as an anonymous caller when `who` is null. */
export async function as<T = Record<string, unknown>>(
  db: PGlite,
  who: Who | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
    if (who)
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: who.sub ?? '', email: who.email, role: 'authenticated' }),
      ]);
    const r = await tx.query<T>(sql, params);
    return r.rows;
  });
}
