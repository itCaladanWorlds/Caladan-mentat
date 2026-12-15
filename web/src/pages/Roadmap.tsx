/* Roadmap: every objective and its work on a timeline. Dates come from the scheduler.
   Drag an objective's flag to move its target, or drag a task to start it later: while you drag, the schedule is
   recomputed and the old positions stay as faint ghosts, with a panel saying what moved and what went late.
   Nothing is saved until you confirm. */
import { useMemo, useState, type PointerEvent as RPointerEvent } from 'react';
import { buildInput, type ItemRow, type Output } from '@mentat/shared';
import { diff as diffOf, schedule } from '@mentat/engine';
import { todayISO, useSchedule, useWorkspace, type Workspace } from '../lib/data.ts';
import { useScoped } from '../lib/scope.ts';
import { useActions, useOpenItem } from '../lib/store.ts';
import { isClosed, objectiveOf, streamColour } from '../lib/tree.ts';
import { Chip } from '../components/controls.tsx';
import { KindMark, Person, shortDay } from '../components/bits.tsx';
import { AskButton } from '../components/AskMentat.tsx';

const MS = 86_400_000;
const num = (d: string) => Math.round(Date.parse(d + 'T00:00:00Z') / MS);
const day = (n: number) => new Date(n * MS).toISOString().slice(0, 10);
const ZOOM = { weeks: 22, months: 6 } as const;
const ROW = 36;

type Drag = { kind: 'target' | 'bar'; id: string; x0: number; from: number; delta: number };
type Pending = { kind: 'target' | 'bar'; id: string; to: string };

interface Row {
  item: ItemRow;
  depth: number;
  objective?: boolean;
}

function rowsOf(ws: Workspace, collapsed: Set<string>, showDone: boolean): Row[] {
  const hasKids = new Set(ws.items.map((i) => i.parent_id).filter(Boolean));
  const objectives = ws.items
    .filter((i) => i.kind === 'objective' && (showDone || !isClosed(i)))
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.rank.localeCompare(b.rank));
  const leaves = ws.items.filter(
    (i) => i.kind !== 'objective' && !hasKids.has(i.id) && (showDone || !isClosed(i)),
  );
  const out: Row[] = [];
  for (const o of objectives) {
    out.push({ item: o, depth: 0, objective: true });
    if (collapsed.has(o.id)) continue;
    for (const l of leaves.filter((l) => objectiveOf(ws, l)?.id === o.id)) out.push({ item: l, depth: 1 });
  }
  const loose = leaves.filter((l) => !objectiveOf(ws, l));
  if (loose.length) out.push(...loose.map((item) => ({ item, depth: 0 })));
  return out;
}

export function Roadmap() {
  const { data: ws } = useWorkspace();
  const base = useSchedule(ws);
  const [zoom, setZoom] = useState<keyof typeof ZOOM>('weeks');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [showDone, setShowDone] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const { update } = useActions();
  const open = useOpenItem((s) => s.open);
  const px = ZOOM[zoom];
  const today = num(todayISO());

  // The change being previewed: during a drag, or after release until confirmed.
  const change: Pending | null = drag
    ? { kind: drag.kind, id: drag.id, to: day(drag.from + drag.delta) }
    : pending;
  const draft = useMemo<Output | undefined>(() => {
    if (!ws || !change) return undefined;
    const items = ws.items.map((i) =>
      i.id !== change.id
        ? i
        : change.kind === 'target'
          ? { ...i, due_on: change.to }
          : { ...i, not_before: change.to },
    );
    return schedule(buildInput({ ...ws, items }, todayISO()));
  }, [ws, change?.id, change?.to, change?.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = draft ?? base;
  const delta = useMemo(() => (base && draft ? diffOf(base, draft) : null), [base, draft]);

  const view = useScoped(ws);
  const rows = useMemo(() => (view ? rowsOf(view, collapsed, showDone) : []), [view, collapsed, showDone]);
  const range = useMemo(() => {
    if (!shown || !ws) return { start: today - 7, end: today + 90 };
    let s = today - 7;
    let e = today + 60;
    for (const r of rows) {
      const x = shown.items[r.item.id];
      if (x) {
        s = Math.min(s, num(x.start));
        e = Math.max(e, num(x.end));
      }
      if (r.item.due_on) e = Math.max(e, num(r.item.due_on));
    }
    return { start: Math.max(s, today - 60) - 3, end: Math.min(e, today + 400) + 21 };
  }, [shown, ws, rows, today]);
  const width = (range.end - range.start + 1) * px;
  const xOf = (d: string | number) => ((typeof d === 'string' ? num(d) : d) - range.start) * px;

  if (!ws || !base || !shown) return <div className="skeleton m-6 h-64" aria-label="Loading" />;

  const startDrag = (kind: Drag['kind'], item: ItemRow, from: number) => (e: RPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setPending(null);
    setDrag({ kind, id: item.id, x0: e.clientX, from, delta: 0 });
  };
  const moveDrag = (e: RPointerEvent) => {
    if (!drag) return;
    const d = Math.round((e.clientX - drag.x0) / px);
    if (d !== drag.delta) setDrag({ ...drag, delta: d });
  };
  const endDrag = (item: ItemRow) => () => {
    if (!drag) return;
    if (drag.delta === 0) {
      setDrag(null);
      open(item.id);
      return;
    }
    setPending({ kind: drag.kind, id: drag.id, to: day(drag.from + drag.delta) });
    setDrag(null);
  };
  async function confirm() {
    if (!pending) return;
    const p = pending;
    setPending(null);
    if (p.kind === 'target')
      await update(p.id, { due_on: p.to, due_kind: 'soft' }, { label: `Target moved to ${shortDay(p.to)}` });
    else await update(p.id, { not_before: p.to }, { label: `Starts no earlier than ${shortDay(p.to)}` });
  }

  // Month labels and week lines.
  const months: { x: number; label: string }[] = [];
  const weeks: number[] = [];
  for (let n = range.start; n <= range.end; n++) {
    const d = new Date(n * MS);
    if (d.getUTCDate() === 1 || n === range.start)
      months.push({
        x: xOf(n),
        label: d.toLocaleString('en-GB', {
          month: 'short',
          year: d.getUTCMonth() === 0 || n === range.start ? 'numeric' : undefined,
          timeZone: 'UTC',
        }),
      });
    if (d.getUTCDay() === 1) weeks.push(xOf(n));
  }
  const changedItem = change ? ws.items.find((i) => i.id === change.id) : undefined;

  return (
    <section aria-labelledby="roadmap-title" className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 md:px-6">
        <h1 id="roadmap-title" className="text-lg font-semibold">
          Roadmap
        </h1>
        <p className="hidden text-sm text-muted lg:block">
          Drag a flag to move a target, or a bar to start later. Nothing changes until you confirm.
        </p>
        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-sm text-muted">
            <input
              type="checkbox"
              checked={showDone}
              onChange={(e) => setShowDone(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            Done
          </label>
          <div
            role="radiogroup"
            aria-label="Zoom"
            className="flex rounded-md border border-line-strong p-0.5"
          >
            {(['weeks', 'months'] as const).map((z) => (
              <button
                key={z}
                role="radio"
                aria-checked={zoom === z}
                onClick={() => setZoom(z)}
                className={`h-7 rounded-sm px-3 text-sm ${zoom === z ? 'bg-accent-soft font-medium text-ink' : 'text-muted hover:text-ink'}`}
              >
                {z === 'weeks' ? 'Weeks' : 'Months'}
              </button>
            ))}
          </div>
          <span className="hidden md:block">
            <AskButton compact />
          </span>
        </div>
      </header>

      {/* What the change does, live while dragging and until confirmed. */}
      {change && delta && changedItem && (
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-raised px-4 py-2.5 text-sm md:px-6"
          aria-live="polite"
        >
          <span className="font-medium">
            {change.kind === 'target' ? 'Target' : 'Start'} of “{changedItem.title}” → {shortDay(change.to)}
          </span>
          {delta.objectives.map((o) => (
            <span key={o.id} className="flex items-center gap-1.5">
              <KindMark kind="objective" />
              {ws.items.find((i) => i.id === o.id)?.title}:
              <span className="text-muted">
                {o.marginBefore >= 0 ? `${o.marginBefore}d spare` : `${-o.marginBefore}d late`} →{' '}
                {o.marginAfter >= 0 ? `${o.marginAfter}d spare` : `${-o.marginAfter}d late`}
              </span>
              {o.stateAfter === 'late' && o.stateBefore !== 'late' && <Chip tone="bad">Becomes late</Chip>}
              {o.stateBefore === 'late' && o.stateAfter !== 'late' && <Chip tone="good">Back on track</Chip>}
            </span>
          ))}
          <span className="text-muted">
            {delta.moved.length} item{delta.moved.length === 1 ? '' : 's'} move
            {delta.newlyLate.length > 0 && `, ${delta.newlyLate.length} go late`}
          </span>
          {pending && (
            <span className="ml-auto flex gap-2">
              <button
                onClick={() => void confirm()}
                className="h-8 rounded-md bg-accent px-3 text-sm font-medium text-accent-ink"
              >
                Keep this
              </button>
              <button
                onClick={() => setPending(null)}
                className="h-8 rounded-md px-3 text-sm text-muted hover:bg-tint"
              >
                Put it back
              </button>
            </span>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto" onPointerMove={moveDrag}>
        <div className="relative flex" style={{ minWidth: width + 220 }}>
          {/* Row labels */}
          <div className="sticky left-0 z-20 w-[200px] shrink-0 border-r border-line bg-surface md:w-[280px]">
            <div className="sticky top-0 z-10 h-10 border-b border-line bg-surface" />
            {rows.map((r) => (
              <div
                key={r.item.id}
                className={`flex items-center gap-1.5 border-b border-line px-2 text-sm ${r.objective ? 'bg-raised font-semibold' : ''}`}
                style={{ height: ROW, paddingLeft: 8 + r.depth * 14 }}
              >
                {r.objective && (
                  <button
                    onClick={() =>
                      setCollapsed((c) => {
                        const n = new Set(c);
                        if (n.has(r.item.id)) n.delete(r.item.id);
                        else n.add(r.item.id);
                        return n;
                      })
                    }
                    aria-label={
                      collapsed.has(r.item.id) ? `Expand ${r.item.title}` : `Collapse ${r.item.title}`
                    }
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-tint"
                  >
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      aria-hidden
                      className={collapsed.has(r.item.id) ? '' : 'rotate-90'}
                    >
                      <path
                        d="m3.5 2 3 3-3 3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                )}
                {r.objective && (
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: streamColour(ws, r.item) }}
                  />
                )}
                <button
                  onClick={() => open(r.item.id)}
                  className={`min-w-0 flex-1 truncate text-left hover:underline ${isClosed(r.item) ? 'text-muted line-through' : ''}`}
                  title={r.item.title}
                >
                  {r.item.title}
                </button>
                {!r.objective && <Person member={ws.members.find((m) => m.id === r.item.assignee_id)} />}
              </div>
            ))}
          </div>

          {/* Timeline */}
          <div className="relative" style={{ width }}>
            <div className="sticky top-0 z-10 h-10 border-b border-line bg-surface">
              {months.map((m) => (
                <span
                  key={m.x}
                  className="absolute top-2 border-l border-line-strong pl-1.5 text-xs font-medium text-ink2"
                  style={{ left: m.x }}
                >
                  {m.label}
                </span>
              ))}
              {zoom === 'weeks' &&
                weeks.map((x) => (
                  <span
                    key={x}
                    className="absolute bottom-0.5 pl-1 text-[10px] text-muted"
                    style={{ left: x }}
                  >
                    {new Date((range.start + x / px) * MS).getUTCDate()}
                  </span>
                ))}
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-10 bottom-0">
              {weeks.map((x) => (
                <div key={x} className="absolute inset-y-0 border-l border-line" style={{ left: x }} />
              ))}
              <div
                className="absolute inset-y-0 w-0.5 bg-accent"
                style={{ left: xOf(today) }}
                title="Today"
              />
            </div>

            {rows.map((r) => {
              const s = shown.items[r.item.id];
              const b = base.items[r.item.id];
              if (!s) return <div key={r.item.id} className="border-b border-line" style={{ height: ROW }} />;
              const moved = change && b && (b.start !== s.start || b.end !== s.end);
              const closed = isClosed(r.item);
              const late = !closed && s.state === 'late';
              const colour = streamColour(ws, r.item);
              const h = r.objective ? shown.objectives[r.item.id] : undefined;
              const target = r.objective
                ? change?.kind === 'target' && change.id === r.item.id
                  ? change.to
                  : r.item.due_on
                : null;
              return (
                <div
                  key={r.item.id}
                  className={`relative border-b border-line ${r.objective ? 'bg-[color-mix(in_srgb,var(--raised)_60%,transparent)]' : ''}`}
                  style={{ height: ROW }}
                >
                  {/* ghost of the current plan while previewing */}
                  {moved && b && (
                    <div
                      className="absolute top-2.5 h-4 rounded-full border border-dashed border-line-strong"
                      style={{
                        left: xOf(b.start),
                        width: Math.max(px, (num(b.end) - num(b.start) + 1) * px),
                      }}
                      aria-hidden
                    />
                  )}
                  {r.objective ? (
                    <>
                      <div
                        className="absolute top-[15px] h-1.5 rounded-full"
                        style={{
                          left: xOf(s.start),
                          width: Math.max(px, (num(s.end) - num(s.start) + 1) * px),
                          background: late ? 'var(--bad)' : 'var(--line-strong)',
                        }}
                        title={`Work runs ${shortDay(s.start)} to ${shortDay(s.end)}`}
                      />
                      {h && target && (
                        <span
                          className={`absolute top-[9px] text-xs whitespace-nowrap ${late ? 'text-bad' : 'text-muted'}`}
                          style={{ left: Math.max(xOf(s.end), xOf(target)) + 14 }}
                        >
                          {h.marginDays < 0 ? `${-h.marginDays}d late` : `${h.marginDays}d spare`}
                        </span>
                      )}
                      {/* the target flag: drag it */}
                      {target && (
                        <>
                          {change?.kind === 'target' && change.id === r.item.id && r.item.due_on && (
                            <div
                              className="absolute inset-y-1 w-0.5 bg-line-strong opacity-60"
                              style={{ left: xOf(r.item.due_on) }}
                              aria-hidden
                            />
                          )}
                          <button
                            onPointerDown={startDrag('target', r.item, num(r.item.due_on ?? todayISO()))}
                            onPointerUp={endDrag(r.item)}
                            onKeyDown={(e) => {
                              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                              e.preventDefault();
                              const cur =
                                pending?.id === r.item.id
                                  ? num(pending.to)
                                  : num(r.item.due_on ?? todayISO());
                              setPending({
                                kind: 'target',
                                id: r.item.id,
                                to: day(cur + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 7 : 1)),
                              });
                            }}
                            aria-label={`Target for ${r.item.title}: ${shortDay(target)}. Drag, or use arrow keys, to move it.`}
                            className="absolute inset-y-0.5 z-10 flex w-4 -translate-x-1/2 cursor-ew-resize touch-none justify-center"
                            style={{ left: xOf(target) }}
                          >
                            <span
                              className="h-full w-0.5"
                              style={{ background: late ? 'var(--bad)' : 'var(--accent)' }}
                            />
                            <span
                              className="absolute top-0.5 left-1/2 h-2.5 w-3 rounded-r-sm"
                              style={{ background: late ? 'var(--bad)' : 'var(--accent)' }}
                            />
                          </button>
                        </>
                      )}
                    </>
                  ) : r.item.kind === 'milestone' ? (
                    <button
                      onClick={() => open(r.item.id)}
                      className="absolute top-2 size-4 -translate-x-1/2 rotate-45 rounded-[3px] border-2"
                      style={{
                        left: xOf(s.end) + px / 2,
                        borderColor: late ? 'var(--bad)' : 'var(--ink2)',
                        background: closed ? 'var(--ink2)' : 'var(--surface)',
                      }}
                      aria-label={`${r.item.title}, ${shortDay(s.end)}`}
                    />
                  ) : (
                    <>
                      <div
                        role="button"
                        tabIndex={0}
                        onPointerDown={closed ? undefined : startDrag('bar', r.item, num(s.start))}
                        onPointerUp={endDrag(r.item)}
                        onClick={closed ? () => open(r.item.id) : undefined}
                        onKeyDown={(e) => e.key === 'Enter' && open(r.item.id)}
                        title={`${r.item.title}: ${shortDay(s.start)} – ${shortDay(s.end)}${late ? ' (late)' : ''}`}
                        className={`absolute top-2 flex h-5 touch-none items-center overflow-hidden rounded-md px-2 text-[11px] font-medium whitespace-nowrap select-none ${closed ? 'cursor-pointer opacity-45' : 'cursor-grab active:cursor-grabbing'} ${late ? 'ring-2 ring-[var(--bad)]' : ''}`}
                        style={{
                          left: xOf(s.start),
                          width: Math.max(px * 0.9, (num(s.end) - num(s.start) + 1) * px - 2),
                          background: `color-mix(in srgb, ${colour} 42%, var(--surface))`,
                          color: 'var(--ink)',
                          boxShadow: `inset 3px 0 0 ${colour}`,
                        }}
                      >
                        {(num(s.end) - num(s.start) + 1) * px > 90 ? r.item.title : ''}
                      </div>
                      {(num(s.end) - num(s.start) + 1) * px <= 90 && (
                        <span
                          className={`pointer-events-none absolute top-2.5 max-w-64 truncate text-[11px] ${closed ? 'text-muted line-through' : 'text-ink2'}`}
                          style={{ left: xOf(s.end) + px + 4 }}
                        >
                          {r.item.title}
                        </span>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
