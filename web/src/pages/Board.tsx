/* Board: work as cards in columns, Trello style. Drag a card to another column to change it; "+ Add a card" at the
   bottom of each column. Columns are statuses, people or objectives. Group headings (tasks that only hold steps)
   are not cards: their steps are, labelled with the group's name. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { draggable, dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import type { ItemRow, ItemSchedule, Status } from '@mentat/shared';
import { useSchedule, type Workspace } from '../lib/data.ts';
import { useScoped } from '../lib/scope.ts';
import { useActions, useOpenItem, type ItemPatch, type NewItem } from '../lib/store.ts';
import {
  ancestors,
  childrenOf,
  isClosed,
  objectiveOf,
  progressOf,
  streamColour,
  streamName,
} from '../lib/tree.ts';
import { useMe } from '../lib/session.tsx';
import { Chip, DoneCheck, ProgressBar, QuickAdd } from '../components/controls.tsx';
import { KindMark, Person, STATUS_COLOUR, StatusGlyph, shortDay } from '../components/bits.tsx';

export type GroupBy = 'status' | 'person' | 'objective';

interface Column {
  id: string;
  title: string;
  status?: Status;
  colour?: string;
  cards: ItemRow[];
  /** What dropping or adding a card in this column sets. */
  patch: ItemPatch;
  add: Partial<NewItem>;
}

const STATUS_COLUMNS: { s: Status; title: string }[] = [
  { s: 'backlog', title: 'Backlog' },
  { s: 'todo', title: 'To do' },
  { s: 'doing', title: 'Doing' },
  { s: 'waiting', title: 'Waiting' },
  { s: 'blocked', title: 'Blocked' },
  { s: 'done', title: 'Done' },
  // Last, and only when columns are statuses: work that was decided against. Kept on record, never deleted.
  { s: 'dropped', title: 'Dropped' },
];

const RECENT_DONE_DAYS = 14;

function buildColumns(ws: Workspace, by: GroupBy, sched: Record<string, ItemSchedule> | undefined): Column[] {
  const hasKids = new Set(ws.items.map((i) => i.parent_id).filter(Boolean));
  const cutoff = new Date(Date.now() - RECENT_DONE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const cards = ws.items.filter(
    (i) =>
      i.kind !== 'objective' &&
      !hasKids.has(i.id) &&
      (by === 'status' || i.status !== 'dropped') &&
      (i.status !== 'done' || (i.finished_on ?? '') >= cutoff),
  );
  const when = (i: ItemRow) => sched?.[i.id]?.start ?? '9999';
  const order = (list: ItemRow[]) =>
    list.sort(
      (a, b) =>
        Number(isClosed(a)) - Number(isClosed(b)) ||
        when(a).localeCompare(when(b)) ||
        a.rank.localeCompare(b.rank),
    );

  if (by === 'status')
    return STATUS_COLUMNS.map(({ s, title }) => ({
      id: s,
      title,
      status: s,
      cards: order(cards.filter((c) => c.status === s)),
      patch: { status: s },
      add: { status: s },
    }));

  if (by === 'person') {
    const people = ws.members.filter((m) => m.active);
    return [
      ...people.map((m) => ({
        id: m.id,
        title: m.name,
        colour: m.colour ?? undefined,
        cards: order(cards.filter((c) => c.assignee_id === m.id)),
        patch: { assignee_id: m.id },
        add: { assignee_id: m.id },
      })),
      {
        id: 'none',
        title: 'Nobody yet',
        cards: order(cards.filter((c) => !c.assignee_id)),
        patch: { assignee_id: null },
        add: { assignee_id: null },
      },
    ];
  }

  const objectives = ws.items
    .filter((i) => i.kind === 'objective' && !isClosed(i))
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999'));
  return [
    ...objectives.map((o) => ({
      id: o.id,
      title: o.title,
      colour: streamColour(ws, o),
      cards: order(cards.filter((c) => objectiveOf(ws, c)?.id === o.id)),
      patch: { parent_id: o.id },
      add: { parent_id: o.id },
    })),
    {
      id: 'none',
      title: 'No objective',
      cards: order(cards.filter((c) => !objectiveOf(ws, c))),
      patch: { parent_id: null },
      add: { parent_id: null },
    },
  ];
}

export function Board({ ws, by }: { ws: Workspace; by: GroupBy }) {
  const sched = useSchedule(ws);
  const view = useScoped(ws);
  const columns = useMemo(() => buildColumns(view ?? ws, by, sched?.items), [view, ws, by, sched]);
  return (
    <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto overflow-y-hidden px-4 py-4 md:snap-none md:px-6">
      {columns.map((c) => (
        <BoardColumn key={c.id} col={c} ws={ws} sched={sched?.items} by={by} />
      ))}
      <div className="w-1 shrink-0" aria-hidden />
    </div>
  );
}

function BoardColumn({
  col,
  ws,
  sched,
  by,
}: {
  col: Column;
  ws: Workspace;
  sched?: Record<string, ItemSchedule>;
  by: GroupBy;
}) {
  const ref = useRef<HTMLElement>(null);
  const [over, setOver] = useState(false);
  const { update, createItem } = useActions();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return dropTargetForElements({
      element: el,
      getData: () => ({ column: col.id }),
      canDrop: ({ source }) => typeof source.data.id === 'string',
      onDragEnter: () => setOver(true),
      onDragLeave: () => setOver(false),
      onDrop: ({ source }) => {
        setOver(false);
        const id = source.data.id as string;
        const item = ws.items.find((i) => i.id === id);
        if (!item) return;
        // Dropping on its own column changes nothing.
        if (
          Object.entries(col.patch).every(([k, v]) =>
            k === 'parent_id' ? objectiveOf(ws, item)?.id === v : item[k as keyof ItemRow] === v,
          )
        )
          return;
        void update(id, col.patch, { label: `Moved to ${col.title}` });
      },
    });
  }, [col, ws, update]);

  return (
    <section
      ref={ref}
      aria-label={`${col.title}, ${col.cards.length} cards`}
      className={`flex max-h-full w-[84vw] shrink-0 snap-start flex-col rounded-xl border bg-raised transition-colors duration-150 sm:w-72 ${
        over ? 'border-accent bg-accent-soft' : 'border-line'
      }`}
      style={{
        // A colour strip heads each column: the status, person or workstream it stands for.
        boxShadow: `inset 0 3px 0 ${col.status ? STATUS_COLOUR[col.status] : (col.colour ?? 'var(--s0)')}`,
      }}
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        {col.status ? (
          <StatusGlyph status={col.status} />
        ) : col.colour ? (
          <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: col.colour }} />
        ) : null}
        <h2 className="truncate text-sm font-semibold" title={col.title}>
          {col.title}
        </h2>
        <span className="ml-auto rounded-full bg-tint px-2 text-xs text-muted tabular-nums">
          {col.cards.length}
        </span>
      </header>
      <ol className="flex min-h-12 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-1">
        {col.cards.map((c) => (
          <li key={c.id}>
            <Card item={c} ws={ws} s={sched?.[c.id]} by={by} />
          </li>
        ))}
        {col.cards.length === 0 && (
          <li className="rounded-lg border border-dashed border-line-strong px-3 py-4 text-center text-xs text-muted">
            {col.status === 'done'
              ? 'Finished work lands here'
              : col.status === 'dropped'
                ? 'Work you decided against lands here'
                : 'Drop a card here'}
          </li>
        )}
      </ol>
      {col.status !== 'done' && col.status !== 'dropped' && (
        <div className="p-2">
          <QuickAdd label="Add a card" onAdd={(t) => createItem({ title: t, ...col.add })} />
        </div>
      )}
    </section>
  );
}

function Card({ item, ws, s, by }: { item: ItemRow; ws: Workspace; s?: ItemSchedule; by: GroupBy }) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const open = useOpenItem((x) => x.open);
  const me = useMe();
  const closed = isClosed(item);
  const group = ancestors(ws, item)
    .filter((a) => a.kind !== 'objective')
    .at(-1);
  const stream = streamName(ws, item);
  const owner = ws.members.find((m) => m.id === item.assignee_id);
  const late = !closed && s?.state === 'late';
  const kids = childrenOf(ws, item.id);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return draggable({
      element: el,
      getInitialData: () => ({ id: item.id }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    });
  }, [item.id]);

  return (
    <div
      ref={ref}
      className={`group relative flex cursor-grab flex-col gap-2 rounded-lg border border-line bg-surface p-3 shadow-1 transition-[transform,opacity,box-shadow] duration-150 hover:shadow-2 active:cursor-grabbing ${
        dragging ? 'opacity-40' : ''
      } ${item.assignee_id === me.id && !closed ? 'ring-1 ring-[color-mix(in_srgb,var(--accent)_35%,transparent)]' : ''}`}
    >
      {/* Label row: workstream as colour and word, never colour alone. */}
      {stream && (
        <div className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-1.5 w-8 rounded-full"
            style={{ background: streamColour(ws, item) }}
          />
          <span className="text-xs text-muted">{stream}</span>
        </div>
      )}
      <div className="flex items-start gap-1">
        <span className="relative z-10 -mt-0.5 -ml-1">
          <DoneCheck item={item} size={18} />
        </span>
        <button
          onClick={() => open(item.id)}
          className={`min-w-0 flex-1 text-left text-md leading-snug font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none ${
            closed ? 'text-muted line-through' : ''
          }`}
        >
          <span className="line-clamp-3">
            {item.kind === 'milestone' && (
              <span className="mr-1 inline-block align-[-2px]">
                <KindMark kind="milestone" />
              </span>
            )}
            {item.title}
          </span>
        </button>
      </div>
      {group && <p className="truncate text-xs text-muted">in {group.title}</p>}
      {kids.length > 0 && <ProgressBar {...progressOf(ws, item.id)} label="Steps done" />}
      <div className="flex flex-wrap items-center gap-1.5">
        {late && <Chip tone="bad">Late</Chip>}
        {by !== 'status' && item.status !== 'todo' && (
          <Chip>
            <StatusGlyph status={item.status} />
            {item.status === 'doing'
              ? 'Doing'
              : item.status === 'waiting'
                ? 'Waiting'
                : item.status === 'blocked'
                  ? 'Blocked'
                  : item.status === 'done'
                    ? 'Done'
                    : 'Backlog'}
          </Chip>
        )}
        {item.waiting_on && (item.status === 'waiting' || item.status === 'blocked') && (
          // A long reason wraps on its own line (two lines at most) instead of spilling out of a one-line chip.
          <p
            title={item.waiting_on}
            className="line-clamp-2 basis-full rounded-sm bg-[color-mix(in_srgb,var(--warn)_18%,transparent)] px-1.5 py-0.5 text-xs leading-snug font-medium text-ink break-words"
          >
            {item.waiting_on}
          </p>
        )}
        {item.due_on && !closed && (
          <Chip
            tone={late ? 'bad' : 'plain'}
            title={item.due_kind === 'hard' ? 'Promised date' : 'Target date'}
          >
            {item.due_kind === 'hard' ? 'Due' : 'By'} {shortDay(item.due_on)}
          </Chip>
        )}
        {!item.due_on && s && !closed && <span className="text-xs text-muted">{shortDay(s.end)}</span>}
        {item.estimate_days != null && !closed && (
          <span className="text-xs text-muted">· {Number(item.estimate_days)}d</span>
        )}
        <span className="ml-auto">
          <Person member={owner} />
        </span>
      </div>
    </div>
  );
}
