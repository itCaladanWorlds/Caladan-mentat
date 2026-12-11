/* One source of truth with the brain. For an item that mirrors the brain, the facts the brain holds (title, status,
   date, owner) are either written to the brain first or not changeable here; nothing is ever changed only in Mentat.
   What the brain has no field for (effort, order, what waits for what, steps, notes) is Mentat's own.

   - step / promise: written through with brain_step (status done, dropped or open; date; action; who)
   - record (goal, customer deal, investor, roadmap theme): read-only here; change it in the brain or ask Grok */
import type { ItemRow, MemberRow, Status } from '@mentat/shared';
import type { ItemPatch } from './store.ts';

/** Write-back to the live brain is OFF (25 Nov 2026, founders' decision after docs/REVIEW-2026-11-25.md section 8):
    a write could land on a step replaced since the last read, and a partly failed write was reported as no change.
    While off, everything mirrored from the brain is read-only in Mentat. Turn on only with the guard in A0, and
    set MENTAT_BRAIN_WRITE=1 for the dev server as well. */
export const BRAIN_WRITE_ENABLED = false;

export type BrainKind = 'step' | 'promise' | 'record';

export interface BrainRef {
  brain: string;
  kind?: BrainKind;
  docs?: string[];
  /** Per record, the brain's key for the step as last read. Sent with every write so a replaced step is refused. */
  expect?: Record<string, string>;
}

/** The fields the brain holds for a mirrored item. Mentat never keeps its own version of these. */
export const BRAIN_FIELDS = ['title', 'status', 'due_on', 'assignee_id'] as const;

export const brainRef = (i: Pick<ItemRow, 'source' | 'source_ref'>): BrainRef | null =>
  i.source === 'brain' && i.source_ref && typeof (i.source_ref as { brain?: unknown }).brain === 'string'
    ? (i.source_ref as unknown as BrainRef)
    : null;

/** Brain fields are read-only for this item (a goal, deal, investor or roadmap theme). */
export const brainLocked = (
  i: Pick<ItemRow, 'source' | 'source_ref'>,
  writeEnabled: boolean = BRAIN_WRITE_ENABLED,
): boolean => {
  const r = brainRef(i);
  return !!r && (!writeEnabled || (r.kind !== 'step' && r.kind !== 'promise'));
};

/** Mentat's finer statuses all mean "open" to the brain. */
export const brainStatus = (s: Status): 'open' | 'done' | 'dropped' =>
  s === 'done' || s === 'dropped' ? s : 'open';

export type BrainWrite =
  | { kind: 'none' }
  | { kind: 'refuse'; reason: string }
  | {
      kind: 'write';
      docs: string[];
      expect: Record<string, string>;
      change: Record<string, string>;
      summary: string;
    };

/** What a change to this item means for the brain. */
export function brainWrite(
  item: ItemRow,
  patch: ItemPatch,
  members: MemberRow[],
  writeEnabled: boolean = BRAIN_WRITE_ENABLED,
): BrainWrite {
  const r = brainRef(item);
  const touched = BRAIN_FIELDS.filter(
    (f) => f in patch && JSON.stringify(patch[f]) !== JSON.stringify(item[f]),
  );
  if (!r || touched.length === 0) return { kind: 'none' };
  if (brainLocked(item, writeEnabled))
    return {
      kind: 'refuse',
      reason:
        'This comes from the brain, which Mentat only reads for now. Change it in the brain, or ask Grok.',
    };
  const docs = r.docs?.length ? r.docs : [r.brain];
  const change: Record<string, string> = {};
  const said: string[] = [];
  if (patch.status !== undefined && brainStatus(patch.status) !== brainStatus(item.status)) {
    change.status = brainStatus(patch.status);
    said.push(change.status === 'open' ? 'reopened' : `marked ${change.status}`);
  }
  if (patch.due_on !== undefined && patch.due_on !== item.due_on) {
    if (!patch.due_on)
      return {
        kind: 'refuse',
        reason: 'The brain keeps a date on every step; move it rather than clearing it.',
      };
    change.date = patch.due_on;
    said.push(`moved to ${patch.due_on}`);
  }
  if (patch.title !== undefined && patch.title !== item.title) {
    change.action = patch.title;
    said.push('renamed');
  }
  if (patch.assignee_id !== undefined && patch.assignee_id !== item.assignee_id) {
    const m = members.find((x) => x.id === patch.assignee_id);
    if (!m) return { kind: 'refuse', reason: 'Every step in the brain belongs to someone; pick a person.' };
    change.who = m.name;
    said.push(`given to ${m.name}`);
  }
  // A Mentat-only status refinement (to do, doing, waiting) touches nothing the brain holds.
  if (Object.keys(change).length === 0) return { kind: 'none' };
  const expect = r.expect ?? {};
  if (!docs.every((d) => typeof expect[d] === 'string'))
    return {
      kind: 'refuse',
      reason:
        'This step has not been read from the brain recently enough to change it safely. Refresh and try again.',
    };
  return { kind: 'write', docs, expect, change, summary: said.join(', ') };
}
