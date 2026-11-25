/* Work: every visible item as an indented tree. Foundation version: read-only list (brief 12 adds editing, board,
   filters and saved views). Dates shown are the engine's, greyed because they are computed; a due date is solid. */
import { useMemo, useState } from 'react';
import type { ItemRow, ItemSchedule, MemberRow } from '@mentat/shared';
import { useSchedule, useWorkspace, type Workspace } from '../lib/data.ts';
import { KindMark, Person, StatusLabel, shortDay } from '../components/bits.tsx';
import { useMe } from '../lib/session.tsx';

interface Node {
  item: ItemRow;
  depth: number;
  kids: number;
}

const byRank = (a: ItemRow, b: ItemRow) => a.rank.localeCompare(b.rank);
const kindOrder = { objective: 0, milestone: 1, task: 2 } as const;

function flatten(ws: Workspace, collapsed: Set<string>): Node[] {
  const visible = new Set(ws.items.map((i) => i.id));
  const children = new Map<string | null, ItemRow[]>();
  for (const i of ws.items) {
    // An item whose parent is hidden from this person is shown at the top level.
    const p = i.parent_id && visible.has(i.parent_id) ? i.parent_id : null;
    children.set(p, [...(children.get(p) ?? []), i]);
  }
  const out: Node[] = [];
  const walk = (parent: string | null, depth: number) => {
    const list = [...(children.get(parent) ?? [])].sort(
      parent === null
        ? (a, b) => kindOrder[a.kind] - kindOrder[b.kind] || (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || byRank(a, b)
        : byRank,
    );
    for (const item of list) {
      const kids = children.get(item.id)?.length ?? 0;
      out.push({ item, depth, kids });
      if (kids && !collapsed.has(item.id)) walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export function Work() {
  const me = useMe();
  const { data: ws, isPending, error } = useWorkspace();
  const sched = useSchedule(ws);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const rows = useMemo(() => (ws ? flatten(ws, collapsed) : []), [ws, collapsed]);
  const people = useMemo(() => new Map((ws?.members ?? []).map((m) => [m.id, m])), [ws]);
  const open = ws?.items.filter((i) => i.status !== 'done' && i.status !== 'dropped').length ?? 0;

  const toggle = (id: string) =>
    setCollapsed((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <section aria-labelledby="work-title" className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-baseline gap-3 border-b border-line px-4 py-3 md:px-6">
        <h1 id="work-title" className="text-lg font-semibold">
          Work
        </h1>
        {ws && (
          <p className="text-sm text-muted">
            {open} open · {me.role === 'founder' ? 'all spaces' : ws.spaces.map((s) => s.name).join(', ')}
          </p>
        )}
      </header>

      {error ? (
        <div className="p-6">
          <p className="font-medium">Could not load work.</p>
          <p className="mt-1 text-sm text-muted">{(error as Error).message}</p>
        </div>
      ) : isPending ? (
        <div className="flex flex-col gap-3 p-6" aria-label="Loading">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton h-4" style={{ width: `${60 + ((i * 13) % 35)}%` }} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="p-6">
          <p className="font-medium">Nothing here yet.</p>
          <p className="mt-1 text-sm text-muted">Work you can see will appear here once someone adds it.</p>
        </div>
      ) : (
        <div role="treegrid" aria-label="Work items" className="min-h-0 flex-1 overflow-auto">
          <div role="row" className="sticky top-0 z-10 hidden h-8 items-center gap-3 border-b border-line bg-bg px-6 text-xs text-muted md:flex">
            <span role="columnheader" className="w-16">Key</span>
            <span role="columnheader" className="flex-1">Title</span>
            <span role="columnheader" className="w-24">Status</span>
            <span role="columnheader" className="w-6">
              <span className="sr-only">Owner</span>
            </span>
            <span role="columnheader" className="w-48 text-right">Dates</span>
          </div>
          {rows.map((r) => (
            <Row
              key={r.item.id}
              node={r}
              s={sched?.items[r.item.id]}
              owner={r.item.assignee_id ? people.get(r.item.assignee_id) : undefined}
              collapsed={collapsed.has(r.item.id)}
              onToggle={() => toggle(r.item.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Row({
  node: { item, depth, kids },
  s,
  owner,
  collapsed,
  onToggle,
}: {
  node: Node;
  s: ItemSchedule | undefined;
  owner: MemberRow | undefined;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const closed = item.status === 'done' || item.status === 'dropped';
  const late = s?.state === 'late' && !closed;
  return (
    <div
      role="row"
      aria-level={depth + 1}
      aria-expanded={kids ? !collapsed : undefined}
      className={`flex h-8 items-center gap-3 border-b border-line px-4 hover:bg-raised md:px-6 ${item.kind === 'objective' ? 'bg-surface font-medium' : ''}`}
    >
      <span role="gridcell" className="hidden w-16 shrink-0 text-xs text-muted md:block">
        {item.key}
      </span>
      <span role="gridcell" className="flex min-w-0 flex-1 items-center gap-1.5" style={{ paddingLeft: depth * 16 }}>
        {kids ? (
          <button
            onClick={onToggle}
            aria-label={collapsed ? `Expand ${item.title}` : `Collapse ${item.title}`}
            className="-ml-1 inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-tint"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden className={`transition-transform duration-150 ${collapsed ? '' : 'rotate-90'}`}>
              <path d="m3.5 2 3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <KindMark kind={item.kind} />
        <span className={`truncate ${closed ? 'text-muted line-through decoration-line-strong' : ''}`} title={item.title}>
          {item.title}
        </span>
        {item.founders_only && (
          <span className="shrink-0 rounded-sm border border-line-strong px-1 text-xs text-muted">Founders</span>
        )}
      </span>
      <span role="gridcell" className="w-6 shrink-0 md:w-24">
        <span className="md:hidden">
          <StatusLabel status={item.status} compact />
        </span>
        <span className="hidden md:inline">
          <StatusLabel status={item.status} />
        </span>
      </span>
      <span role="gridcell" className="w-6 shrink-0">
        {item.kind !== 'objective' || owner ? <Person member={owner} /> : null}
      </span>
      <span role="gridcell" className="hidden w-48 shrink-0 truncate text-right text-xs whitespace-nowrap md:block">
        {late && <span className="mr-1 font-medium text-bad">Late</span>}
        {s && !closed && (
          <span className="text-muted" title="Computed by the scheduler">
            {s.start === s.end ? shortDay(s.end) : `${shortDay(s.start)} – ${shortDay(s.end)}`}
          </span>
        )}
        {closed && item.finished_on && <span className="text-muted">{shortDay(item.finished_on)}</span>}
        {item.due_on && !closed && (
          <span className="ml-1 text-ink" title={`${item.due_kind === 'hard' ? 'Promised' : 'Target'} by ${item.due_on}`}>
            · {shortDay(item.due_on)}
          </span>
        )}
      </span>
    </div>
  );
}
