/* Dev-server-only endpoints: the local stand-in for Mentat's Edge Functions while there is no Supabase running.
   `apply: 'serve'` means none of this exists in a production build. Secrets (the Claude key) stay in this Node
   process and are never sent to the browser.

   GET  /__local/snapshot          the founders' brain snapshot from web/.local/ (git-ignored), or 404
   GET  /__local/snapshot-status   how old it is, whether a refresh is running, the last error
   POST /__local/snapshot-refresh  refresh it now (it also refreshes on start and every few minutes)
   POST /__local/brain-step        write a founder's change to a brain step (brain_step), then refresh
   POST /__local/agent     runs an agent (packages/agent) with ANTHROPIC_API_KEY from the environment */
import { existsSync, readFileSync } from 'node:fs';
import { SNAPSHOT_FILE, brainStep, snapshotAge, takeSnapshot } from './brain-snapshot.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const SNAPSHOT = SNAPSHOT_FILE;
/** How often the founders' brain preview is refreshed while the dev server runs (minutes). */
const REFRESH_MIN = Number(process.env.MENTAT_BRAIN_REFRESH_MIN ?? 2);
const BRAIN_AVAILABLE = existsSync(
  `${process.env.BRAIN_DIR ?? '/Users/odin/Git/Caladan Brain '}/supabase/brain.py`,
);
let lastError: string | null = null;
let refreshing = false;

async function refresh(why: string): Promise<void> {
  if (!BRAIN_AVAILABLE || refreshing) return;
  refreshing = true;
  try {
    const s = await takeSnapshot();
    lastError = null;
    console.log(
      `[mentat] brain preview refreshed (${why}): ${s.items} items in ${(s.ms / 1000).toFixed(1)}s`,
    );
  } catch (e) {
    // Keep showing the last good snapshot; say why the refresh failed.
    lastError = e instanceof Error ? e.message.split('\n')[0]!.slice(0, 300) : String(e);
    console.warn(`[mentat] brain preview refresh failed (${why}): ${lastError}`);
  } finally {
    refreshing = false;
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c: Buffer) => {
      s += c.toString('utf8');
      if (s.length > 2_000_000) reject(new Error('request too large'));
    });
    req.on('end', () => resolve(s));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function localApi(): Plugin {
  return {
    name: 'mentat-local-api',
    apply: 'serve',
    configureServer(server) {
      // Keep the founders' view of the brain current: on start if it is stale, then every few minutes.
      const age = snapshotAge();
      if (age === null || age > REFRESH_MIN * 60_000) void refresh('start');
      const timer = setInterval(() => void refresh('schedule'), REFRESH_MIN * 60_000);
      server.httpServer?.on('close', () => clearInterval(timer));

      server.middlewares.use('/__local/snapshot-status', (_req, res) => {
        const a = snapshotAge();
        let takenAt: string | null = null;
        try {
          takenAt =
            (JSON.parse(readFileSync(SNAPSHOT, 'utf8')) as { meta?: { takenAt?: string } }).meta?.takenAt ??
            null;
        } catch {
          /* no snapshot yet */
        }
        send(res, 200, {
          available: BRAIN_AVAILABLE,
          takenAt,
          ageMs: a,
          refreshing,
          lastError,
          everyMinutes: REFRESH_MIN,
        });
      });
      server.middlewares.use('/__local/snapshot-refresh', async (req, res) => {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
        if (!BRAIN_AVAILABLE) return send(res, 404, { error: 'The brain folder is not on this computer.' });
        await refresh('asked');
        send(res, lastError ? 502 : 200, { ok: !lastError, error: lastError, ageMs: snapshotAge() });
      });
      // Write-through: a founder closed, dropped, reopened, moved, renamed or reassigned a brain step in Mentat.
      // The brain changes first; the preview is then re-read so both show the same thing.
      server.middlewares.use('/__local/brain-step', async (req, res) => {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
        const origin = req.headers.origin ?? '';
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
          return send(res, 403, { error: 'forbidden' });
        if (!BRAIN_AVAILABLE) return send(res, 404, { error: 'The brain folder is not on this computer.' });
        // Off by default (docs/REVIEW-2026-11-25.md, section 8). Refused here even if a client asks.
        if (process.env.MENTAT_BRAIN_WRITE !== '1')
          return send(res, 403, { ok: false, error: 'Writing to the brain from Mentat is switched off.' });
        try {
          const results = await brainStep(JSON.parse(await readBody(req)));
          const ok = results.every((r) => r.ok);
          await refresh('write');
          send(res, ok ? 200 : 409, { ok, results });
        } catch (e) {
          send(res, 400, { ok: false, error: e instanceof Error ? e.message.split('\n')[0] : String(e) });
        }
      });
      server.middlewares.use('/__local/snapshot', (_req, res) => {
        if (!existsSync(SNAPSHOT))
          return send(res, 404, { error: 'no snapshot: run npm run brain:snapshot' });
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(readFileSync(SNAPSHOT));
      });

      server.middlewares.use('/__local/agent', async (req, res) => {
        if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
        // Only the browser on this machine, from this dev server, may call it.
        const origin = req.headers.origin ?? '';
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
          return send(res, 403, { error: 'forbidden' });
        if (!process.env.ANTHROPIC_API_KEY)
          return send(res, 503, { error: 'No ANTHROPIC_API_KEY in the environment of the dev server.' });
        try {
          const input = JSON.parse(await readBody(req));
          // Loaded through Vite so a change to the agent code applies without restarting the server.
          const mod = (await server.ssrLoadModule('/dev/run-agent.ts')) as typeof import('./run-agent.ts');
          send(res, 200, await mod.runAgent(input));
        } catch (e) {
          send(res, 500, { error: e instanceof Error ? e.message : String(e) });
        }
      });
    },
  };
}
