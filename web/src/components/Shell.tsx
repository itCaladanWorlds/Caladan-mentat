/* The frame: a slim left rail on wide screens, bottom tabs on phones (DESIGN.md "Layout"). */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { DEMO } from '../lib/supabase.ts';
import { signOut, useDemoPersona, useMe } from '../lib/session.tsx';
import { Person } from './bits.tsx';
import { AskButton } from './AskMentat.tsx';
import { useQueryClient } from '@tanstack/react-query';
import { demoData, resetDemo } from '../lib/store.ts';
import { ago, useBrainSync } from '../lib/brainSync.ts';
import { ScopeBar } from './ScopeBar.tsx';

const NAV = [
  { to: '/', label: 'Today', phone: true, icon: 'M3 8.5 8 4l5 4.5V13H3z' },
  { to: '/roadmap', label: 'Roadmap', phone: true, icon: 'M2.5 4.5h6M5 8h7.5M3.5 11.5h5' },
  { to: '/work', label: 'Work', phone: true, icon: 'M3 4h10M3 8h10M3 12h10' },
  { to: '/proposals', label: 'Proposals', phone: false, icon: 'M4 3h8v10H4zM6 6h4M6 9h3' },
  {
    to: '/settings',
    label: 'Settings',
    phone: false,
    icon: 'M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6',
  },
] as const;

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className="shrink-0">
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const linkClass =
  'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm text-ink2 transition-colors duration-150 hover:bg-tint data-[status=active]:bg-accent-soft data-[status=active]:font-medium data-[status=active]:text-ink';

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <nav
        aria-label="Main"
        className="hidden w-52 shrink-0 flex-col gap-1 border-r border-line bg-surface p-3 md:flex"
      >
        <div className="mb-3 flex items-center gap-2 px-2.5 py-1">
          <span
            aria-hidden
            className="inline-block size-4 rounded-sm"
            style={{ background: 'var(--brand-grad)' }}
          />
          <span className="font-semibold tracking-tight">Mentat</span>
        </div>
        <div className="mb-2">
          <AskButton />
        </div>
        {NAV.map((n) => (
          <Link key={n.to} to={n.to} className={linkClass} activeOptions={{ exact: n.to === '/' }}>
            <Icon d={n.icon} />
            {n.label}
          </Link>
        ))}
        <div className="mt-auto flex flex-col gap-2 border-t border-line pt-3">
          <Who />
          <ThemeSwitch />
        </div>
      </nav>

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {DEMO && <DemoBar />}
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 md:hidden">
          <span className="flex items-center gap-2 font-semibold tracking-tight">
            <span
              aria-hidden
              className="inline-block size-4 rounded-sm"
              style={{ background: 'var(--brand-grad)' }}
            />
            Mentat
          </span>
          <AskButton compact />
        </div>
        <ScopeBar />
        {children}
      </main>

      <nav aria-label="Main" className="flex h-14 shrink-0 border-t border-line bg-surface md:hidden">
        {NAV.filter((n) => n.phone).map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === '/' }}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 text-xs text-muted data-[status=active]:text-accent"
          >
            <Icon d={n.icon} />
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Who() {
  const me = useMe();
  return (
    <div className="flex items-center justify-between gap-2 px-2.5">
      <Person member={me} showName />
      {!DEMO && (
        <button
          onClick={() => void signOut()}
          className="text-xs text-muted underline-offset-2 hover:underline"
        >
          Sign out
        </button>
      )}
    </div>
  );
}

type Theme = 'system' | 'light' | 'dark';
function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const t = localStorage.getItem('mentat-theme');
      return t === 'light' || t === 'dark' ? t : 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    try {
      if (theme === 'system') localStorage.removeItem('mentat-theme');
      else localStorage.setItem('mentat-theme', theme);
    } catch {
      /* private window: the choice lasts for this visit only */
    }
  }, [theme]);
  return (
    <label className="flex items-center justify-between gap-2 px-2.5 text-xs text-muted">
      Theme
      <select
        value={theme}
        onChange={(e) => setTheme(e.target.value as Theme)}
        className="h-7 rounded-sm border border-line-strong bg-surface px-1.5 text-xs text-ink"
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}

/** Demo mode only: a reminder that the data is invented, and a switch to see the app as a founder or a member. */
function DemoBar() {
  const set = useDemoPersona((s) => s.set);
  const me = useMe();
  const qc = useQueryClient();
  const { members, meta } = demoData();
  const fromBrain = meta?.source === 'brain';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-raised px-4 py-1.5 text-xs text-muted md:px-6">
      {fromBrain ? (
        <BrainFreshness />
      ) : (
        <>
          <span className="font-medium text-ink2">Demo data</span>
          <span className="hidden sm:inline">Invented workspace. Changes stay in this browser.</span>
          <button onClick={() => resetDemo(qc)} className="underline-offset-2 hover:text-ink hover:underline">
            Reset
          </button>
        </>
      )}
      <label className="ml-auto flex items-center gap-1.5">
        View as
        <select
          value={me.id}
          onChange={(e) => set(e.target.value)}
          className="h-6 rounded-sm border border-line-strong bg-surface px-1 text-xs text-ink"
        >
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.role})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** Brain preview: how fresh the brain data is, kept current by the dev server; a refresh on demand. */
function BrainFreshness() {
  const { status, takenAt, busy, refreshNow } = useBrainSync();
  const failing = status?.lastError;
  return (
    <>
      <span className="flex items-center gap-1.5 font-medium text-ink2">
        <span
          aria-hidden
          className="size-1.5 rounded-full"
          style={{
            background: failing ? 'var(--bad)' : busy || status?.refreshing ? 'var(--warn)' : 'var(--good)',
          }}
        />
        Brain
      </span>
      <span title={takenAt ? new Date(takenAt).toLocaleString('en-GB') : undefined}>
        {busy || status?.refreshing ? 'Updating…' : `updated ${ago(takenAt)}`}
        {failing && <span className="text-bad"> · last update failed</span>}
      </span>
      <span className="hidden lg:inline">
        Refreshes every {status?.everyMinutes ?? 2} min. Mentat only reads the brain for now; effort, steps
        and notes you add stay in this browser.
      </span>
      <button
        onClick={() => void refreshNow()}
        disabled={busy}
        className="underline-offset-2 hover:text-ink hover:underline disabled:opacity-50"
      >
        Refresh now
      </button>
    </>
  );
}
