/* Search box, the same as Irulan's: a magnifier, "/" to jump to it, a shortlist of up to 8 as you type,
   arrows and Enter to pick, Escape to leave. Picking a result opens it in the item drawer. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ItemRow, Status } from '@mentat/shared';
import { useWorkspace } from '../lib/data.ts';
import { useOpenItem } from '../lib/store.ts';
import { streamName } from '../lib/tree.ts';
import { countMatches, searchItems } from '../lib/search.ts';

const STATUS_WORD: Record<Status, string> = {
  backlog: 'Backlog',
  todo: 'To do',
  doing: 'Doing',
  waiting: 'Waiting',
  blocked: 'Blocked',
  done: 'Done',
  dropped: 'Dropped',
};

/** Highlights each searched word, as Irulan does. */
function mark(text: string, q: string): ReactNode {
  const words = q
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return text;
  return text.split(new RegExp(`(${words.join('|')})`, 'ig')).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="rounded-[3px] bg-[rgb(227_155_0/.28)] px-px text-inherit">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function Search() {
  const { data: ws } = useWorkspace();
  const open = useOpenItem((s) => s.open);
  const [q, setQ] = useState('');
  const [show, setShow] = useState(false);
  const [sel, setSel] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLFormElement>(null);

  const query = q.trim();
  const hits = useMemo(() => (ws && query.length >= 2 ? searchItems(ws.items, query) : []), [ws, query]);
  const total = useMemo(() => (ws && query.length >= 2 ? countMatches(ws.items, query) : 0), [ws, query]);

  // "/" anywhere outside a text field jumps to the box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable);
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setShow(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, []);

  const pick = (item: ItemRow) => {
    open(item.id);
    setQ('');
    setShow(false);
    setSel(-1);
    input.current?.blur();
  };

  return (
    <form
      ref={box}
      role="search"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        const h = hits[sel >= 0 ? sel : 0];
        if (h) pick(h);
      }}
      className="group relative w-full md:w-auto md:flex-[0_1_480px]"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="pointer-events-none absolute top-1/2 left-3 size-[15px] -translate-y-1/2 text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        ref={input}
        type="search"
        value={q}
        placeholder="Search every task"
        aria-label="Search"
        onChange={(e) => {
          setQ(e.target.value);
          setSel(-1);
          setShow(true);
        }}
        onFocus={() => setShow(true)}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
            e.preventDefault();
            setSel((s) => (s + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
          } else if (e.key === 'Escape') {
            setShow(false);
            input.current?.blur();
          }
        }}
        className="h-10 w-full appearance-none rounded-md border border-line bg-surface pr-9 pl-8 text-base text-ink outline-none placeholder:text-muted focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)] md:h-9 md:text-[13px] [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd className="pointer-events-none absolute top-2 right-2 hidden rounded-sm border border-line-strong px-[5px] font-sans text-xs leading-[18px] font-medium text-muted group-focus-within:opacity-0 md:block">
        /
      </kbd>
      {show && hits.length > 0 && (
        <div className="absolute inset-x-0 top-11 z-20 overflow-hidden rounded-md border border-line-strong bg-surface shadow-2">
          {hits.map((h, i) => {
            const stream = ws ? streamName(ws, h) : undefined;
            return (
              <button
                key={h.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(h)}
                onMouseEnter={() => setSel(i)}
                className={`block w-full border-b border-line px-3.5 py-[9px] text-left text-ink last:border-0 ${
                  i === sel ? 'bg-accent-soft' : 'hover:bg-accent-soft'
                }`}
              >
                <b className="font-semibold">{mark(h.title, query)}</b>
                <br />
                <small className="text-xs text-muted">
                  {mark(h.key, query)} · {STATUS_WORD[h.status]}
                  {stream ? ` · ${stream}` : ''}
                </small>
              </button>
            );
          })}
          {total > hits.length && (
            <div className="border-t border-line px-3.5 py-2 text-xs text-muted">
              {total - hits.length} more. Keep typing to narrow it down.
            </div>
          )}
        </div>
      )}
    </form>
  );
}
