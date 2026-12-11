/* The scope bar: choose the stream (build or company work) and whose work to see. Applies to Today, Work,
   Board and Roadmap, and is remembered in this browser. */
import { useWorkspace } from '../lib/data.ts';
import { useScope, type StreamScope } from '../lib/scope.ts';

const selectClass = 'h-7 rounded-sm border border-line-strong bg-surface px-1.5 text-xs text-ink';

export function ScopeBar() {
  const { data: ws } = useWorkspace();
  const { stream, person, set } = useScope();
  const scoped = stream !== 'all' || person !== 'all';
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-surface px-4 py-1.5 text-xs text-muted md:px-6">
      <label className="flex items-center gap-1.5">
        Stream
        <select
          value={stream}
          onChange={(e) => set({ stream: e.target.value as StreamScope })}
          className={selectClass}
        >
          <option value="all">All work</option>
          <option value="build">Build</option>
          <option value="company">Company</option>
        </select>
      </label>
      <label className="flex items-center gap-1.5">
        Whose
        <select value={person} onChange={(e) => set({ person: e.target.value })} className={selectClass}>
          <option value="all">Everyone</option>
          <option value="me">Mine</option>
          <option value="agents">Agents</option>
          {(ws?.members ?? [])
            .filter((m) => m.active)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </select>
      </label>
      {scoped && (
        <button
          onClick={() => set({ stream: 'all', person: 'all' })}
          className="underline-offset-2 hover:text-ink hover:underline"
        >
          Show everything
        </button>
      )}
    </div>
  );
}
