/* Small shared pieces: status, person, kind and date displays. Status is always a word and a shape, never colour alone. */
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
