/* Search across the work the signed-in person can see: keys, titles and descriptions.
   Every word must match. Dashes and spaces are ignored inside a word, so "TH29" finds "T-H29" and "mnt12" finds "MNT-12". */
import type { ItemRow } from '@mentat/shared';

const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function searchItems(items: ItemRow[], query: string, limit = 8): ItemRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { item: ItemRow; score: number }[] = [];
  for (const item of items) {
    if (item.archived_at) continue;
    const key = item.key.toLowerCase();
    const title = item.title.toLowerCase();
    const desc = (item.description ?? '').toLowerCase();
    const cKey = compact(key);
    const cTitle = compact(title);
    let score = 0;
    let all = true;
    for (const w of words) {
      const cw = compact(w);
      if (cw && cKey === cw) score += 100;
      else if (cw && cKey.startsWith(cw)) score += 60;
      else if (title.includes(w) || (cw.length > 1 && cTitle.includes(cw))) score += title.startsWith(w) ? 30 : 20;
      else if (desc.includes(w)) score += 5;
      else {
        all = false;
        break;
      }
    }
    if (!all) continue;
    if (item.status !== 'done' && item.status !== 'dropped') score += 3; // open work first when otherwise equal
    scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return scored.slice(0, limit).map((s) => s.item);
}

/** Count of all matches, for the "more" line under the shortlist. */
export function countMatches(items: ItemRow[], query: string): number {
  return searchItems(items, query, Infinity).length;
}
