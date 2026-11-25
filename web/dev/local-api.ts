/* Dev-server-only endpoints: the local stand-in for Mentat's Edge Functions while there is no Supabase running.
   `apply: 'serve'` means none of this exists in a production build. Secrets (the Claude key) stay in this Node
   process and are never sent to the browser.

   GET  /__local/snapshot  the founders' brain snapshot from web/.local/ (git-ignored), or 404
   POST /__local/agent     runs an agent (packages/agent) with ANTHROPIC_API_KEY from the environment */
import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const SNAPSHOT = new URL('../.local/brain-snapshot.json', import.meta.url);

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
