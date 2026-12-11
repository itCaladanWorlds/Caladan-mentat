/* Shared controls: the done check, a progress bar, chips. Big hit areas and plain words. */
import { useState, type FormEvent, type ReactNode } from 'react';
import type { ItemRow } from '@mentat/shared';
import { useActions } from '../lib/store.ts';
import { brainLocked } from '../lib/brainLink.ts';

/** One press to finish (or reopen) a task, with Undo in the message. */
export function DoneCheck({ item, size = 20 }: { item: ItemRow; size?: number }) {
  const { update } = useActions();
  const done = item.status === 'done';
  // Objectives, and brain records (deals, investors, roadmap themes), are finished in the brain, not here.
  if (item.kind === 'objective' || brainLocked(item)) return null;
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={done ? `Reopen “${item.title}”` : `Mark “${item.title}” done`}
      title={done ? 'Reopen' : 'Mark done'}
      onClick={(e) => {
        e.stopPropagation();
        void update(
          item.id,
          { status: done ? 'todo' : 'done' },
          { label: done ? 'Reopened' : 'Done. Nice.' },
        );
      }}
      className="group/check inline-flex shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
      style={{ width: size + 8, height: size + 8 }}
    >
      <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
        <circle
          cx="10"
          cy="10"
          r="8.5"
          fill={done ? 'var(--good)' : 'transparent'}
          stroke={done ? 'var(--good)' : 'var(--line-strong)'}
          strokeWidth="1.5"
          className={done ? '' : 'group-hover/check:stroke-[var(--good)]'}
        />
        <path
          d="m6.2 10.3 2.5 2.5 5-5.3"
          fill="none"
          stroke={done ? 'var(--surface)' : 'var(--good)'}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={done ? '' : 'opacity-0 transition-opacity duration-150 group-hover/check:opacity-60'}
        />
      </svg>
    </button>
  );
}

export function ProgressBar({ done, total, label }: { done: number; total: number; label?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-tint"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={label ?? 'Progress'}
      >
        <div
          className="h-full rounded-full transition-transform duration-[420ms] ease-out"
          style={{
            width: '100%',
            transformOrigin: 'left',
            transform: `scaleX(${pct / 100})`,
            background: done === total && total > 0 ? 'var(--good)' : 'var(--accent)',
          }}
        />
      </div>
      <span className="text-xs text-muted tabular-nums">
        {done}/{total}
      </span>
    </div>
  );
}

export function Chip({
  children,
  tone = 'plain',
  title,
}: {
  children: ReactNode;
  tone?: 'plain' | 'warn' | 'bad' | 'good';
  title?: string;
}) {
  const tones = {
    plain: 'bg-tint text-ink2',
    warn: 'bg-[color-mix(in_srgb,var(--warn)_18%,transparent)] text-ink',
    bad: 'bg-[color-mix(in_srgb,var(--bad)_16%,transparent)] text-bad',
    good: 'bg-[color-mix(in_srgb,var(--good)_16%,transparent)] text-good',
  } as const;
  return (
    <span
      title={title}
      className={`inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** "+ Add a card" that turns into a text box: Enter adds and keeps it open for the next one, Escape closes. */
export function QuickAdd({
  label,
  onAdd,
  autoOpen = false,
}: {
  label: string;
  onAdd: (title: string) => Promise<unknown>;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [text, setText] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const t = text;
    setText('');
    await onAdd(t);
  }
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-sm text-muted transition-colors duration-150 hover:bg-tint hover:text-ink"
      >
        <span aria-hidden className="text-lg leading-none">
          +
        </span>
        {label}
      </button>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && (setOpen(autoOpen), setText(''))}
        onBlur={() => !text && setOpen(autoOpen)}
        placeholder="What needs doing?"
        aria-label={label}
        className="h-10 rounded-md border border-line-strong bg-surface px-3 text-md shadow-1"
      />
      <div className="flex items-center gap-2">
        <button type="submit" className="h-8 rounded-md bg-accent px-3 text-sm font-medium text-accent-ink">
          Add
        </button>
        <span className="text-xs text-muted">Enter adds, Esc closes</span>
      </div>
    </form>
  );
}
