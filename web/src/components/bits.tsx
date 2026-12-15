/* Small shared pieces: status, person, kind and date displays. Status is always a word and a shape, never colour alone. */
import { useId } from 'react';
import type { ItemRow, MemberRow, Status } from '@mentat/shared';

const STATUS_LABEL: Record<Status, string> = {
  backlog: 'Backlog',
  todo: 'To do',
  doing: 'Doing',
  waiting: 'Waiting',
  blocked: 'Blocked',
  done: 'Done',
  dropped: 'Dropped',
};

export function StatusGlyph({ status }: { status: Status }) {
  const c = 'var(--muted)';
  const common = {
    width: 14,
    height: 14,
    viewBox: '0 0 14 14',
    'aria-hidden': true,
    className: 'shrink-0',
  } as const;
  switch (status) {
    case 'backlog':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke={c} strokeWidth="1.5" strokeDasharray="2 2" />
        </svg>
      );
    case 'todo':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke={c} strokeWidth="1.5" />
        </svg>
      );
    case 'doing':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--accent)" strokeWidth="1.5" />
          <path d="M7 3.5a3.5 3.5 0 0 1 0 7z" fill="var(--accent)" />
        </svg>
      );
    case 'waiting':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--warn)" strokeWidth="1.5" />
          <path
            d="M7 4.2V7l1.8 1.2"
            fill="none"
            stroke="var(--warn)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'blocked':
      return (
        <svg {...common}>
          <rect
            x="1.75"
            y="1.75"
            width="10.5"
            height="10.5"
            rx="2.5"
            fill="none"
            stroke="var(--bad)"
            strokeWidth="1.5"
          />
          <path d="M4.5 7h5" stroke="var(--bad)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'done':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="6" fill="var(--good)" />
          <path
            d="m4.4 7.2 1.8 1.8 3.4-3.6"
            fill="none"
            stroke="var(--surface)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'dropped':
      return (
        <svg {...common}>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke={c} strokeWidth="1.5" />
          <path d="m4 10 6-6" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

/** The app's mark: the same tile as the browser icon (public/favicon.svg), so rail, sign-in and tab match. The Caladan
    apps share the construction: brand gradient tile, one dark glyph (docs/DESIGN.md, "Shared shell"). */
export function AppMark({ size = 28 }: { size?: number }) {
  // Each copy needs its own gradient id: one inside a hidden parent (the rail on a phone) paints nothing for the others.
  const g = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3c9a6" />
          <stop offset=".3" stopColor="#b9a4ec" />
          <stop offset=".62" stopColor="#2f7cf6" />
          <stop offset="1" stopColor="#3ccbd0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${g})`} />
      <path
        d="M19 33.5 28 42.5 45.5 22"
        fill="none"
        stroke="#07090c"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The colour a status carries wherever it heads a group (board columns). Always beside its glyph and word. */
export const STATUS_COLOUR: Record<Status, string> = {
  backlog: 'var(--s0)',
  todo: 'var(--s0)',
  doing: 'var(--accent)',
  waiting: 'var(--warn)',
  blocked: 'var(--bad)',
  done: 'var(--good)',
  dropped: 'var(--s0)',
};

export function StatusLabel({ status, compact = false }: { status: Status; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink2" title={STATUS_LABEL[status]}>
      <StatusGlyph status={status} />
      <span className={compact ? 'sr-only' : ''}>{STATUS_LABEL[status]}</span>
    </span>
  );
}

export function Person({ member, showName = false }: { member: MemberRow | undefined; showName?: boolean }) {
  if (!member)
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted" title="Unassigned">
        <span
          className="inline-block size-5 rounded-full border border-dashed border-line-strong"
          aria-hidden
        />
        {showName && 'Unassigned'}
        {!showName && <span className="sr-only">Unassigned</span>}
      </span>
    );
  const initials = member.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2);
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-ink2" title={member.name}>
      <span
        aria-hidden
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-[var(--surface)]"
        style={{ background: member.colour ?? 'var(--s0)' }}
      >
        {initials}
      </span>
      {showName ? (
        <span className="truncate">{member.name}</span>
      ) : (
        <span className="sr-only">{member.name}</span>
      )}
    </span>
  );
}

export function KindMark({ kind }: { kind: ItemRow['kind'] }) {
  if (kind === 'objective')
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-label="Objective" role="img" className="shrink-0">
        <circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--accent)" strokeWidth="1.5" />
        <circle cx="7" cy="7" r="2" fill="var(--accent)" />
      </svg>
    );
  if (kind === 'milestone')
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-label="Milestone" role="img" className="shrink-0">
        <path
          d="M7 1.8 12.2 7 7 12.2 1.8 7z"
          fill="none"
          stroke="var(--ink2)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  return null;
}

const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortDay = (d: string): string => fmt.format(new Date(d + 'T00:00:00Z'));
