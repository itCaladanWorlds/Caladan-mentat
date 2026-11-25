/* A change set as something a person can read and decide on: new items as an indented list with owner, effort and
   the dates the scheduler gives them; edits as before and after; the effect on each objective at the top.
   Every line has a tick; Accept applies the ticked ones. */
import { useMemo, useState } from 'react';
import type { ItemRow, Op } from '@mentat/shared';
import type { Workspace } from '../lib/data.ts';
import { preview } from '../lib/agent.ts';
import { useActions, useToasts } from '../lib/store.ts';
import { KindMark, Person, shortDay } from './bits.tsx';
import { Chip } from './controls.tsx';

const FIELD_LABEL: Record<string, string> = {
  title: 'Title',
  status: 'Status',
  assignee_id: 'Owner',
  estimate_days: 'Effort',
  due_on: 'Due',
  due_kind: 'Due kind',
  workstream_id: 'Workstream',
  waiting_on: 'Waiting on',
  description: 'Notes',
};

export function ProposalReview({
  ws,
  ops,
  rationale,
  readOnly = false,
  onDone,
}: {
  ws: Workspace;
  ops: Op[];
  rationale?: string;
  readOnly?: boolean;
  onDone?: (result: 'applied' | 'partly_applied' | 'rejected', createdIds: string[]) => void;
}) {
  const [chosen, setChosen] = useState<Set<number>>(() => new Set(ops.map((_, i) => i)));
  const [busy, setBusy] = useState(false);
  const { applyOps } = useActions();
  const pv = useMemo(() => preview(ws, ops, chosen), [ws, ops, chosen]);
  const byId = useMemo(
    () => new Map<string, ItemRow>([...ws.items, ...pv.items].map((i) => [i.id, i])),
    [ws, pv],
  );
  const name = (id: string | null | undefined) =>
    id ? (byId.get(id)?.title ?? 'an item you cannot see') : 'top level';
  const member = (id: unknown) => ws.members.find((m) => m.id === id);
  const stream = (id: unknown) => ws.workstreams.find((w) => w.id === id)?.name;

  // Show creations as a tree under their parents; everything else as a flat list after.
  const creates = ops.map((o, i) => ({ o, i })).filter((x) => x.o.op === 'item.create') as {
    o: Extract<Op, { op: 'item.create' }>;
    i: number;
  }[];
  const tmpIds = new Set(creates.map((c) => c.o.tmp));
  const depth = (tmp: string, d = 0): number => {
    const c = creates.find((x) => x.o.tmp === tmp);
    return c?.o.item.parent && tmpIds.has(c.o.item.parent) && d < 8 ? depth(c.o.item.parent, d + 1) : d;
  };
  const waits = (to: string) =>
    ops
      .filter((o): o is Extract<Op, { op: 'dep.add' }> => o.op === 'dep.add' && o.to === to)
      .map((o) => byId.get(o.from)?.title)
      .filter(Boolean);
  const others = ops
    .map((o, i) => ({ o, i }))
    .filter((x) => x.o.op !== 'item.create' && x.o.op !== 'dep.add');

  // Links ("this waits for that") have no tick of their own: they drop out with either end.
  const toggle = (i: number) =>
    setChosen((c) => {
      const n = new Set(c);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  const decidable = ops.map((o, i) => ({ o, i })).filter((x) => x.o.op !== 'dep.add');
  const picked = decidable.filter((x) => chosen.has(x.i)).length;

  async function accept() {
    setBusy(true);
    const { applied, created } = await applyOps(ops, chosen);
    setBusy(false);
    const all = picked === decidable.length;
    useToasts.getState().push({ text: `Added to your work: ${applied} change${applied === 1 ? '' : 's'}.` });
    onDone?.(all ? 'applied' : 'partly_applied', created);
  }

  const objChanges = pv.diff.objectives;
  const newObjectives = creates.filter((c) => c.o.item.kind === 'objective' && chosen.has(c.i));

  return (
    <div className="flex flex-col gap-4">
      {(objChanges.length > 0 || newObjectives.length > 0 || pv.diff.newlyLate.length > 0) && (
        <section
          aria-label="Effect on the plan"
          className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-3 text-sm"
        >
          {newObjectives.map(({ o }) => {
            const h = pv.after.objectives[o.tmp];
            return (
              h && (
                <p key={o.tmp} className="flex flex-wrap items-center gap-2">
                  <KindMark kind="objective" />
                  <span className="font-medium">{o.item.title}</span>
                  <span className="text-muted">would finish {shortDay(h.projectedEnd)}</span>
                  {h.target &&
                    (h.marginDays < 0 ? (
                      <Chip tone="bad">{-h.marginDays} days after its target</Chip>
                    ) : (
                      <Chip tone="good">{h.marginDays} days to spare</Chip>
                    ))}
                </p>
              )
            );
          })}
          {objChanges.map((c) => (
            <p key={c.id} className="flex flex-wrap items-center gap-2">
              <KindMark kind="objective" />
              <span className="font-medium">{name(c.id)}</span>
              <span className="text-muted">
                finish {shortDay(c.projectedBefore)} → {shortDay(c.projectedAfter)}
              </span>
              {c.stateAfter === 'late' && c.stateBefore !== 'late' && <Chip tone="bad">Becomes late</Chip>}
              {c.stateBefore === 'late' && c.stateAfter !== 'late' && <Chip tone="good">Back on track</Chip>}
            </p>
          ))}
          {pv.diff.newlyLate.filter((id) => !objChanges.some((c) => c.id === id)).length > 0 && (
            <p className="text-muted">
              {pv.diff.newlyLate.length} existing item{pv.diff.newlyLate.length === 1 ? '' : 's'} would go
              late.
            </p>
          )}
        </section>
      )}

      {rationale && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer select-none">Assumptions Mentat made</summary>
          <p className="mt-1 whitespace-pre-line">{rationale}</p>
        </details>
      )}

      {creates.length > 0 && (
        <section aria-label="New items" className="flex flex-col">
          <h3 className="mb-1 text-sm font-semibold">New ({creates.length})</h3>
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
            {creates.map(({ o, i }) => {
              const s = pv.after.items[o.tmp];
              const w = waits(o.tmp);
              return (
                <li
                  key={o.tmp}
                  className="flex items-start gap-2 px-3 py-2"
                  style={{ paddingLeft: 12 + depth(o.tmp) * 20 }}
                >
                  {!readOnly && (
                    <input
                      type="checkbox"
                      checked={chosen.has(i)}
                      onChange={() => toggle(i)}
                      aria-label={`Include ${o.item.title}`}
                      className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
                    />
                  )}
                  <div
                    className={`flex min-w-0 flex-1 flex-col gap-0.5 ${chosen.has(i) ? '' : 'opacity-50'}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <KindMark kind={o.item.kind ?? 'task'} />
                      <span
                        className={`text-sm ${o.item.kind === 'objective' ? 'font-semibold' : 'font-medium'}`}
                      >
                        {o.item.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      {o.item.kind !== 'objective' && o.item.parent && !tmpIds.has(o.item.parent) && (
                        <span>in {name(o.item.parent)}</span>
                      )}
                      {o.item.estimate_days != null && <span>{o.item.estimate_days}d of work</span>}
                      {s && o.item.kind !== 'objective' && (
                        <span>
                          {s.start === s.end ? shortDay(s.end) : `${shortDay(s.start)} – ${shortDay(s.end)}`}
                        </span>
                      )}
                      {o.item.due_on && (
                        <Chip>
                          {o.item.due_kind === 'hard' ? 'Due' : 'By'} {shortDay(o.item.due_on)}
                        </Chip>
                      )}
                      {stream(o.item.workstream_id) && <span>{stream(o.item.workstream_id)}</span>}
                      {w.length > 0 && <span>after {w.join(', ')}</span>}
                    </div>
                    {o.why && <p className="text-xs text-muted italic">{o.why}</p>}
                  </div>
                  <Person member={member(o.item.assignee_id)} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section aria-label="Changes" className="flex flex-col">
          <h3 className="mb-1 text-sm font-semibold">Changes ({others.length})</h3>
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
            {others.map(({ o, i }) => (
              <li key={i} className="flex items-start gap-2 px-3 py-2 text-sm">
                {!readOnly && (
                  <input
                    type="checkbox"
                    checked={chosen.has(i)}
                    onChange={() => toggle(i)}
                    aria-label="Include this change"
                    className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
                  />
                )}
                <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${chosen.has(i) ? '' : 'opacity-50'}`}>
                  {o.op === 'item.update' && (
                    <>
                      <span className="font-medium">{name(o.id)}</span>
                      {Object.entries(o.set).map(([k, v]) => {
                        const before = ws.items.find((x) => x.id === o.id)?.[k as keyof ItemRow];
                        const show = (x: unknown) =>
                          k === 'assignee_id'
                            ? (member(x)?.name ?? 'nobody')
                            : k === 'workstream_id'
                              ? (stream(x) ?? '–')
                              : x == null || x === ''
                                ? '–'
                                : String(x);
                        return (
                          <span key={k} className="text-xs text-muted">
                            {FIELD_LABEL[k] ?? k}: <span className="line-through">{show(before)}</span> →{' '}
                            <span className="text-ink">{show(v)}</span>
                          </span>
                        );
                      })}
                    </>
                  )}
                  {o.op === 'item.move' && (
                    <span>
                      Move <span className="font-medium">{name(o.id)}</span> under {name(o.parent)}
                    </span>
                  )}
                  {o.op === 'item.archive' && (
                    <span>
                      Archive <span className="font-medium">{name(o.id)}</span>
                    </span>
                  )}
                  {'why' in o && o.why && <p className="text-xs text-muted italic">{o.why}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            disabled={busy || picked === 0}
            onClick={() => void accept()}
            className="h-9 rounded-md bg-accent px-4 text-sm font-medium text-accent-ink disabled:opacity-50"
          >
            {busy
              ? 'Adding…'
              : picked === decidable.length
                ? 'Accept all'
                : `Accept ${picked} of ${decidable.length}`}
          </button>
          <button
            onClick={() => onDone?.('rejected', [])}
            className="h-9 rounded-md px-3 text-sm text-muted hover:bg-tint hover:text-ink"
          >
            Not now
          </button>
          <span className="text-xs text-muted">Nothing changes until you accept.</span>
        </div>
      )}
    </div>
  );
}
