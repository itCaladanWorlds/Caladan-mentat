/* The open item: everything about one piece of work, edited in place. A side sheet on wide screens, full screen on phones. */
import { useEffect, useRef, useState } from 'react';
import { STATUSES, type ItemRow, type Status } from '@mentat/shared';
import { useSchedule, useWorkspace, type Workspace } from '../lib/data.ts';
import { useActions, useOpenItem } from '../lib/store.ts';
import {
  ancestors,
  childrenOf,
  isClosed,
  objectiveOf,
  progressOf,
  streamColour,
  streamName,
} from '../lib/tree.ts';
import { DoneCheck, ProgressBar, QuickAdd, Chip } from './controls.tsx';
import { useAsk } from './AskMentat.tsx';
import { brainLocked, brainRef } from '../lib/brainLink.ts';
import { KindMark, Person, StatusGlyph, shortDay } from './bits.tsx';

const STATUS_WORD: Record<Status, string> = {
  backlog: 'Backlog',
  todo: 'To do',
  doing: 'Doing',
  waiting: 'Waiting',
  blocked: 'Blocked',
  done: 'Done',
  dropped: 'Dropped',
};

export function ItemDrawer() {
  const { id, open } = useOpenItem();
  const { data: ws } = useWorkspace();
  const item = ws?.items.find((i) => i.id === id);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && open(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, open]);

  if (!id || !ws || !item) return null;
  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-[var(--scrim)] md:hidden"
        onClick={() => open(null)}
        aria-hidden
      />
      <aside
        aria-label={`${item.key}: ${item.title}`}
        className="enter-side fixed inset-0 z-40 flex flex-col overflow-hidden bg-surface shadow-pop md:inset-y-0 md:left-auto md:right-0 md:w-[440px] md:border-l md:border-line"
      >
        <Body key={item.id} item={item} ws={ws} />
      </aside>
    </>
  );
}

function Body({ item, ws }: { item: ItemRow; ws: Workspace }) {
  const { open } = useOpenItem();
  const { update, createItem, archive } = useActions();
  const ask = useAsk((x) => x.show);
  const sched = useSchedule(ws)?.items[item.id];
  const kids = childrenOf(ws, item.id);
  const prog = progressOf(ws, item.id);
  const crumbs = ancestors(ws, item);
  const obj = objectiveOf(ws, item);
  const closed = isClosed(item);
  const fromBrain = brainRef(item);
  const locked = brainLocked(item);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(item.title);
  const [desc, setDesc] = useState(item.description ?? '');

  useEffect(() => titleRef.current?.focus({ preventScroll: true }), []);

  const saveTitle = () => {
    const t = title.trim();
    if (t && t !== item.title) void update(item.id, { title: t });
    else setTitle(item.title);
  };

  return (
    <>
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span aria-hidden className="h-4 w-1 rounded-full" style={{ background: streamColour(ws, item) }} />
        <span className="text-xs text-muted">{item.key}</span>
        {streamName(ws, item) && <span className="text-xs text-muted">· {streamName(ws, item)}</span>}
        <button
          onClick={() => open(null)}
          className="ml-auto inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-tint hover:text-ink"
          aria-label="Close"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="m3 3 8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
        {fromBrain && (
          <p className="flex items-start gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-xs text-ink2">
            <span aria-hidden className="mt-1 size-1.5 shrink-0 rounded-full bg-good" />
            <span>
              {locked
                ? 'From the brain, which Mentat only reads for now. Its title, status, owner and date change in the brain (ask Grok). Effort, steps and notes are yours to set here.'
                : 'From the brain. Changing its title, status, owner or date here changes it in the brain too, on every record it is written on.'}
            </span>
          </p>
        )}

        {crumbs.length > 0 && (
          <nav aria-label="Part of" className="flex flex-wrap items-center gap-1 text-xs text-muted">
            {crumbs.map((c, i) => (
              <span key={c.id} className="inline-flex items-center gap-1">
                {i > 0 && <span aria-hidden>›</span>}
                <button
                  className="inline-flex items-center gap-1 rounded-sm hover:text-ink hover:underline"
                  onClick={() => open(c.id)}
                >
                  <KindMark kind={c.kind} />
                  {c.title}
                </button>
              </span>
            ))}
          </nav>
        )}

        <div className="flex items-start gap-2">
          {item.kind === 'objective' ? (
            <span className="mt-2">
              <KindMark kind="objective" />
            </span>
          ) : (
            <DoneCheck item={item} size={22} />
          )}
          <textarea
            ref={titleRef}
            value={title}
            rows={1}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                (e.target as HTMLTextAreaElement).blur();
              }
            }}
            aria-label="Title"
            readOnly={locked}
            className={`field-sizing-content min-h-9 w-full resize-none rounded-md bg-transparent px-1 py-1 text-xl font-semibold leading-snug hover:bg-tint focus:bg-tint ${closed ? 'text-muted line-through' : ''}`}
          />
        </div>

        {/* When: always the engine's answer, with the target beside it. */}
        <section aria-label="When" className="rounded-lg border border-line bg-raised p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {closed ? (
              <span className="text-muted">
                {item.finished_on ? `Finished ${shortDay(item.finished_on)}` : 'Closed'}
              </span>
            ) : sched ? (
              <>
                <span className="text-muted">Planned</span>
                <span className="font-medium">
                  {sched.start === sched.end
                    ? shortDay(sched.end)
                    : `${shortDay(sched.start)} – ${shortDay(sched.end)}`}
                </span>
                {sched.state === 'late' && <Chip tone="bad">Late</Chip>}
                {sched.state === 'at_risk' && <Chip tone="warn">At risk</Chip>}
              </>
            ) : null}
          </div>
          {obj && obj.id !== item.id && (
            <p className="mt-1 text-xs text-muted">
              Serves{' '}
              <button className="underline-offset-2 hover:underline" onClick={() => open(obj.id)}>
                {obj.title}
              </button>
              {obj.due_on && <> · target {shortDay(obj.due_on)}</>}
            </p>
          )}
        </section>

        {/* Let Mentat do the filling in. */}
        <div className="flex flex-wrap gap-1.5">
          {(kids.length === 0 && item.kind !== 'milestone'
            ? [
                `Break ${item.key} into steps with owners and effort`,
                `Estimate the effort for ${item.key} and what it waits for`,
              ]
            : [
                `Plan what is missing to finish ${item.key}`,
                `Give every step in ${item.key} an owner and an estimate`,
              ]
          ).map((t, n) => (
            <button
              key={t}
              onClick={() => ask({ focusKey: item.key, text: t })}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-ink2 transition-colors duration-150 hover:border-accent hover:bg-accent-soft hover:text-ink"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden className="text-accent">
                <path
                  d="m3 4.5 3.5 3.5L3 11.5M8.5 11.5H13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {n === 0
                ? kids.length === 0 && item.kind !== 'milestone'
                  ? 'Break into steps'
                  : 'Plan the rest'
                : kids.length === 0
                  ? 'Estimate it'
                  : 'Fill in owners and effort'}
            </button>
          ))}
          <button
            onClick={() => ask({ focusKey: item.key })}
            className="inline-flex h-8 items-center rounded-md px-2.5 text-xs text-muted hover:bg-tint hover:text-ink"
          >
            Ask about this…
          </button>
        </div>

        <dl className="grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-3 text-sm">
          <dt className="text-muted">Status</dt>
          <dd>
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Status">
              {STATUSES.filter((s) => s !== 'dropped' || item.status === 'dropped').map((s) => (
                <button
                  key={s}
                  role="radio"
                  disabled={locked}
                  aria-checked={item.status === s}
                  onClick={() => void update(item.id, { status: s })}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                    item.status === s
                      ? 'border-accent bg-accent-soft font-medium text-ink'
                      : 'border-line text-ink2 hover:bg-tint'
                  }`}
                >
                  <StatusGlyph status={s} />
                  {STATUS_WORD[s]}
                </button>
              ))}
            </div>
          </dd>

          {(item.status === 'waiting' || item.status === 'blocked') && (
            <>
              <dt className="text-muted">Waiting on</dt>
              <dd>
                <input
                  defaultValue={item.waiting_on ?? ''}
                  placeholder="Who or what?"
                  onBlur={(e) =>
                    e.target.value !== (item.waiting_on ?? '') &&
                    void update(item.id, { waiting_on: e.target.value || null })
                  }
                  className="h-8 w-full rounded-md border border-line-strong bg-surface px-2"
                />
              </dd>
            </>
          )}

          <dt className="text-muted">Owner</dt>
          <dd className="flex items-center gap-2">
            <Person member={ws.members.find((m) => m.id === item.assignee_id)} />
            <select
              value={item.assignee_id ?? ''}
              onChange={(e) => void update(item.id, { assignee_id: e.target.value || null })}
              aria-label="Owner"
              disabled={locked}
              className="h-8 flex-1 rounded-md border border-line-strong bg-surface px-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Unassigned</option>
              {ws.members
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </dd>

          {item.kind === 'task' && kids.length === 0 && (
            <>
              <dt className="text-muted">Effort</dt>
              <dd className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  defaultValue={item.estimate_days ?? ''}
                  onBlur={(e) => {
                    const v = e.target.value === '' ? null : Number(e.target.value);
                    if (v !== item.estimate_days) void update(item.id, { estimate_days: v });
                  }}
                  aria-label="Effort in days"
                  className="h-8 w-20 rounded-md border border-line-strong bg-surface px-2"
                />
                <span className="text-muted">days of work</span>
              </dd>
            </>
          )}

          <dt className="text-muted">{item.kind === 'objective' ? 'Target' : 'Due'}</dt>
          <dd className="flex items-center gap-2">
            <input
              type="date"
              value={item.due_on ?? ''}
              onChange={(e) =>
                void update(item.id, {
                  due_on: e.target.value || null,
                  due_kind: e.target.value ? (item.due_kind ?? 'soft') : null,
                })
              }
              aria-label={item.kind === 'objective' ? 'Target date' : 'Due date'}
              disabled={locked}
              className="h-8 rounded-md border border-line-strong bg-surface px-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
            {item.due_on && (
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={item.due_kind === 'hard'}
                  onChange={(e) => void update(item.id, { due_kind: e.target.checked ? 'hard' : 'soft' })}
                />
                Promised
              </label>
            )}
          </dd>
        </dl>

        {/* Checklist: the item's steps, Trello style. */}
        <section aria-labelledby="steps-h" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <h3 id="steps-h" className="text-sm font-semibold">
              {item.kind === 'objective' ? 'Work under this' : 'Steps'}
            </h3>
          </div>
          {prog.total > 0 && <ProgressBar done={prog.done} total={prog.total} label="Steps done" />}
          <ul className="flex flex-col">
            {kids.map((k) => (
              <li key={k.id} className="group flex min-h-9 items-center gap-1 rounded-md hover:bg-tint">
                <DoneCheck item={k} size={18} />
                <button
                  onClick={() => open(k.id)}
                  className={`flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-sm ${isClosed(k) ? 'text-muted line-through' : ''}`}
                >
                  <KindMark kind={k.kind} />
                  <span className="truncate">{k.title}</span>
                  {childrenOf(ws, k.id).length > 0 && (
                    <span className="ml-auto pr-2 text-xs text-muted no-underline">
                      {progressOf(ws, k.id).done}/{progressOf(ws, k.id).total}
                    </span>
                  )}
                </button>
                <Person member={ws.members.find((m) => m.id === k.assignee_id)} />
                <span className="w-1" />
              </li>
            ))}
          </ul>
          {item.kind !== 'milestone' && (
            <QuickAdd
              label={kids.length ? 'Add a step' : 'Break it into steps'}
              onAdd={(t) => createItem({ title: t, parent_id: item.id, assignee_id: item.assignee_id })}
            />
          )}
        </section>

        <section aria-labelledby="notes-h" className="flex flex-col gap-2">
          <h3 id="notes-h" className="text-sm font-semibold">
            Notes
          </h3>
          <textarea
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            onBlur={() =>
              desc !== (item.description ?? '') && void update(item.id, { description: desc || null })
            }
            placeholder="Context, links, what done looks like…"
            rows={4}
            className="field-sizing-content min-h-24 rounded-md border border-line bg-surface p-2 text-sm"
          />
        </section>
      </div>

      <footer className="flex items-center gap-2 border-t border-line px-4 py-2.5 text-xs text-muted">
        <span>Added {shortDay(item.created_at.slice(0, 10))}</span>
        <button
          onClick={() => (void archive(item.id), open(null))}
          className="ml-auto rounded-md px-2 py-1 hover:bg-tint hover:text-ink"
        >
          Archive
        </button>
      </footer>
    </>
  );
}
