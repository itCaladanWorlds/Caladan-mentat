/* The scope bar: choose the stream (build or company work) and whose work to see. Applies to Today, Work,
   Board and Roadmap, and is remembered in this browser. */
import { useWorkspace } from '../lib/data.ts';
import { useScope, type StreamScope } from '../lib/scope.ts';
import { useMe } from '../lib/session.tsx';
import { Search } from './Search.tsx';

const selectClass = 'h-9 rounded-md border border-line bg-surface px-2.5 text-sm text-ink';
const STREAMS: { id: StreamScope; label: string }[] = [
  { id: 'all', label: 'All work' },
  { id: 'build', label: 'Build' },
  { id: 'company', label: 'Company' },
];

export function ScopeBar() {
  const { data: ws } = useWorkspace();
  const { stream, person, set } = useScope();
  const me = useMe();
  const scoped = stream !== 'all' || person !== 'all';
  return (
    <div className="flex min-h-[53px] shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-[color-mix(in_srgb,var(--bg)_84%,transparent)] px-4 py-2 text-sm text-muted md:px-6">
      {/* Search first, where Irulan has it. */}
      <Search />
      {/* The same segmented control as the control room's "Viewing as". */}
      <div
        role="group"
        aria-label="Stream"
        className="inline-flex gap-0.5 rounded-md border border-line bg-tint p-0.5"
      >
        {STREAMS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={stream === s.id}
            onClick={() => set({ stream: s.id })}
            className={`h-[30px] rounded-[8px] px-3 text-sm whitespace-nowrap transition-colors duration-150 ${
              stream === s.id
                ? 'bg-surface font-semibold text-ink shadow-[0_1px_2px_rgb(0_0_0/.12),0_0_0_1px_var(--line)]'
                : 'font-medium text-ink2 hover:text-ink'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2">
        Whose
        {/* "Mine" is the signed-in person, so their own name is left out of the list below. */}
        <select value={person === me.id ? 'me' : person} onChange={(e) => set({ person: e.target.value })} className={selectClass}>
          <option value="all">Everyone</option>
          <option value="me">Mine</option>
          <option value="agents">Agents</option>
          {(ws?.members ?? [])
            .filter((m) => m.active && m.id !== me.id)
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
