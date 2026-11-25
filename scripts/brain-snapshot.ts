/* Take a brain snapshot by hand: npm run brain:snapshot. The dev server also refreshes it on its own every few
   minutes (web/dev/local-api.ts); this is for a refresh without the app open. Read-only; see web/dev/brain-snapshot.ts. */
import { takeSnapshot } from '../web/dev/brain-snapshot.ts';

console.log('Reading the brain (read-only)…');
const s = await takeSnapshot();
console.log(
  `Snapshot: ${s.objectives} objectives, ${s.items} items, ${s.proposals} proposals waiting, in ${(s.ms / 1000).toFixed(1)}s. ` +
    'Written to web/.local/brain-snapshot.json (git-ignored, dev server only).',
);
