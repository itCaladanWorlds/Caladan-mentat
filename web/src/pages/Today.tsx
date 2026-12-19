/* Today: what to do now, kept short on purpose. Three things in focus, the rest of the week below, what you are
   waiting on, and how each objective is doing. Each section hides when it has nothing to say. */
import { useMemo } from 'react';
import type { ItemRow, ItemSchedule, Output } from '@mentat/shared';
import { todayISO, useSchedule, useWorkspace, type Workspace } from '../lib/data.ts';
import { useScoped } from '../lib/scope.ts';
import { useMe } from '../lib/session.tsx';
import { useActions, useOpenItem } from '../lib/store.ts';
import { ancestors, isClosed, objectiveOf, progressOf, streamColour, streamName } from '../lib/tree.ts';
import { Chip, DoneCheck, ProgressBar, QuickAdd } from '../components/controls.tsx';
import { KindMark, Person, shortDay } from '../components/bits.tsx';

const FOCUS = 3;

const addDays = (d: string, n: number) => {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

export function Today() {
  const me = useMe();
  const { data: ws, isPending } = useWorkspace();
  const sched = useSchedule(ws);
  const view = useScoped(ws);
  const { createItem } = useActions();
  const today = todayISO();

  const plan = useMemo(
    () => (view && sched ? sections(view, sched, me.id, today) : null),
    [view, sched, me.id, today],
  );
  const dateLine = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <section aria-labelledby="today-title" className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-6 md:px-6 md:py-8">
        <header className="flex flex-col gap-1">
          <p className="text-sm text-muted">{dateLine}</p>
          <h1 id="today-title" className="text-2xl font-semibold tracking-tight">
            Today
          </h1>
          {plan && (
            <p className="text-md text-ink2">
              {plan.now.length === 0
                ? 'Nothing is waiting on you right now.'
                : `${plan.now.length === 1 ? 'One thing' : `${plan.now.length} things`} to focus on${plan.doneToday.length ? `, and ${plan.doneToday.length} already done today` : ''}.`}
            </p>
          )}
        </header>

        <div className="max-w-xl">
          <QuickAdd
            label="Add something for me"
            onAdd={(t) => createItem({ title: t, assignee_id: me.id, status: 'todo' })}
          />
        </div>

        {isPending || !plan || !ws || !sched ? (
          <div className="flex flex-col gap-3" aria-label="Loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-24" />
            ))}
          </div>
        ) : (
          <>
            {plan.now.length > 0 && (
              <Block title="Focus now" hint="Start with the first one.">
                <ol className="flex flex-col gap-3">
                  {plan.now.map((i, n) => (
                    <li key={i.id}>
                      <FocusCard item={i} ws={ws} s={sched.items[i.id]} first={n === 0} />
                    </li>
                  ))}
                </ol>
              </Block>
            )}

            {plan.week.length > 0 && (
              <Block title="Later this week" hint={`${plan.week.length} more`}>
                <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
                  {plan.week.map((i) => (
                    <Line key={i.id} item={i} ws={ws} s={sched.items[i.id]} />
                  ))}
                </ul>
              </Block>
            )}

            {plan.waiting.length > 0 && (
              <Block title="Waiting on others">
                <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
                  {plan.waiting.map((i) => (
                    <Line key={i.id} item={i} ws={ws} s={sched.items[i.id]} />
                  ))}
                </ul>
              </Block>
            )}

            {plan.objectives.length > 0 && (
              <Block title="Objectives">
                <ul className="grid gap-3 sm:grid-cols-2">
                  {plan.objectives.map((o) => (
                    <li key={o.id}>
                      <ObjectiveCard item={o} ws={ws} out={sched} />
                    </li>
                  ))}
                </ul>
              </Block>
            )}

            {plan.doneToday.length > 0 && (
              <Block title="Done today">
                <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
                  {plan.doneToday.map((i) => (
                    <Line key={i.id} item={i} ws={ws} s={sched.items[i.id]} />
                  ))}
                </ul>
              </Block>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function sections(ws: Workspace, out: Output, me: string, today: string) {
  const hasKids = new Set(ws.items.map((i) => i.parent_id).filter(Boolean));
  const mine = ws.items.filter((i) => i.assignee_id === me && i.kind !== 'objective' && !hasKids.has(i.id));
  const start = (i: ItemRow) => out.items[i.id]?.start ?? '9999';
  const open = mine
    .filter((i) => ['todo', 'doing'].includes(i.status))
    .sort(
      (a, b) =>
        Number(b.status === 'doing') - Number(a.status === 'doing') ||
        start(a).localeCompare(start(b)) ||
        a.priority - b.priority,
    );
  const weekEnd = addDays(today, 7);
  return {
    now: open.slice(0, FOCUS),
    week: open.slice(FOCUS).filter((i) => start(i) <= weekEnd),
    waiting: mine.filter((i) => i.status === 'waiting' || i.status === 'blocked'),
    doneToday: mine.filter((i) => i.status === 'done' && i.finished_on === today),
    objectives: ws.items
      .filter((i) => i.kind === 'objective' && !isClosed(i))
      .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999')),
  };
}

function Block({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function FocusCard({
  item,
  ws,
  s,
  first,
}: {
  item: ItemRow;
  ws: Workspace;
  s?: ItemSchedule;
  first: boolean;
}) {
  const open = useOpenItem((x) => x.open);
  const obj = objectiveOf(ws, item);
  const group = ancestors(ws, item)
    .filter((a) => a.kind !== 'objective')
    .at(-1);
  const late = s?.state === 'late';
  return (
    <div
      className={`relative flex items-start gap-3 rounded-xl border bg-surface p-4 shadow-1 transition-shadow duration-150 hover:shadow-2 ${
        first ? 'border-accent' : 'border-line'
      }`}
    >
      <span
        aria-hidden
        className="absolute inset-y-3 left-0 w-1 rounded-r-full"
        style={{ background: streamColour(ws, item) }}
      />
      <span className="relative z-10">
        <DoneCheck item={item} size={24} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <button
          onClick={() => open(item.id)}
          className="text-left text-lg leading-snug font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
        >
          {item.title}
        </button>
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          {item.status === 'doing' && <Chip tone="good">In progress</Chip>}
          {late && <Chip tone="bad">Late</Chip>}
          {streamName(ws, item) && <span>{streamName(ws, item)}</span>}
          {group && <span>· {group.title}</span>}
          {obj && <span className="truncate">· for {obj.title}</span>}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
        {item.estimate_days != null && (
          <span className="text-muted">{Number(item.estimate_days)}d of work</span>
        )}
        {s && <span className="text-muted">until {shortDay(s.end)}</span>}
      </div>
    </div>
  );
}

function Line({ item, ws, s }: { item: ItemRow; ws: Workspace; s?: ItemSchedule }) {
  const open = useOpenItem((x) => x.open);
  const closed = isClosed(item);
  return (
    <li className="relative flex min-h-12 items-center gap-2 px-2 hover:bg-raised">
      <span className="relative z-10">
        <DoneCheck item={item} size={18} />
      </span>
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full"
        style={{ background: streamColour(ws, item) }}
      />
      <button
        onClick={() => open(item.id)}
        className={`min-w-0 flex-1 truncate text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none ${closed ? 'text-muted line-through' : ''}`}
      >
        {item.title}
      </button>
      {item.waiting_on && !closed && (
        // One line, cut with an ellipsis; the full reason shows on hover and in the item.
        <span
          title={item.waiting_on}
          className="h-5 max-w-[45%] min-w-0 shrink truncate rounded-sm bg-[color-mix(in_srgb,var(--warn)_18%,transparent)] px-1.5 text-xs leading-5 font-medium text-ink"
        >
          {item.waiting_on}
        </span>
      )}
      {s && !closed && <span className="shrink-0 pr-2 text-sm text-muted">{shortDay(s.start)}</span>}
    </li>
  );
}

function ObjectiveCard({ item, ws, out }: { item: ItemRow; ws: Workspace; out: Output }) {
  const open = useOpenItem((x) => x.open);
  const h = out.objectives[item.id];
  const p = progressOf(ws, item.id);
  const owner = ws.members.find((m) => m.id === item.assignee_id);
  return (
    <div className="relative flex h-full flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-1 hover:shadow-2">
      <div className="flex items-start gap-2">
        <span className="mt-1">
          <KindMark kind="objective" />
        </span>
        <button
          onClick={() => open(item.id)}
          className="min-w-0 flex-1 text-left font-semibold leading-snug after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
        >
          {item.title}
        </button>
        <Person member={owner} />
      </div>
      <ProgressBar done={p.done} total={p.total} label={`${item.title}: tasks done`} />
      {h && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {h.state === 'late' ? (
            <Chip tone="bad">Late</Chip>
          ) : h.state === 'at_risk' ? (
            <Chip tone="warn">At risk</Chip>
          ) : (
            <Chip tone="good">On track</Chip>
          )}
          <span className="text-muted">
            Finishes {shortDay(h.projectedEnd)}
            {h.target && <> · target {shortDay(h.target)}</>}
          </span>
        </div>
      )}
    </div>
  );
}
