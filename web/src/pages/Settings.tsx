/* Settings: people and how much of their day is plannable, spaces, workstreams, what Mentat may do without asking,
   and where the data comes from. In demo mode changes stay in this browser. */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useWorkspace } from '../lib/data.ts';
import { useMe } from '../lib/session.tsx';
import { DEMO } from '../lib/supabase.ts';
import { demoData, resetDemo } from '../lib/store.ts';
import { monthSpend, useProposals } from '../lib/agent.ts';
import { Person } from '../components/bits.tsx';
import { Chip } from '../components/controls.tsx';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The kinds of change from docs/DATA-MODEL.md "Operations", in plain words. */
const POLICY: { cls: string; label: string; detail: string; def: 'auto' | 'ask'; locked?: boolean }[] = [
  {
    cls: 'create_for_self',
    label: 'Add tasks for me',
    detail: 'From my own captures and requests, owned by me.',
    def: 'auto',
  },
  {
    cls: 'comment',
    label: 'Add notes and links',
    detail: 'Comments, meeting links, documents.',
    def: 'auto',
  },
  {
    cls: 'create',
    label: 'Add work for others',
    detail: 'New tasks, milestones and objectives owned by someone else.',
    def: 'ask',
  },
  { cls: 'edit', label: 'Edit details', detail: 'Effort, titles, order, what waits for what.', def: 'ask' },
  {
    cls: 'assign_other',
    label: 'Change who owns something',
    detail: 'Hand work to another person.',
    def: 'ask',
  },
  {
    cls: 'set_hard_date',
    label: 'Move promised dates or targets',
    detail: 'Hard due dates and objective targets.',
    def: 'ask',
  },
  { cls: 'close', label: 'Close work', detail: 'Mark done or dropped.', def: 'ask' },
  { cls: 'archive', label: 'Archive work', detail: 'Never deleted; Undo brings it back.', def: 'ask' },
  {
    cls: 'brain_write',
    label: 'Change the brain',
    detail: 'Close or move a next step or promise in the brain.',
    def: 'ask',
    locked: true,
  },
];

const POLICY_KEY = 'mentat-policy-v1';

export function Settings() {
  const me = useMe();
  const qc = useQueryClient();
  const { data: ws } = useWorkspace();
  const spend = monthSpend(useProposals((s) => s.list));
  const [policy, setPolicy] = useState<Record<string, 'auto' | 'ask'>>(() => {
    try {
      return JSON.parse(localStorage.getItem(POLICY_KEY) ?? '{}') as Record<string, 'auto' | 'ask'>;
    } catch {
      return {};
    }
  });
  const setMode = (cls: string, mode: 'auto' | 'ask') => {
    const next = { ...policy, [cls]: mode };
    setPolicy(next);
    try {
      localStorage.setItem(POLICY_KEY, JSON.stringify(next));
    } catch {
      /* private window */
    }
  };
  const meta = DEMO ? demoData().meta : undefined;
  const founder = me.role === 'founder';

  if (!ws) return null;
  return (
    <section aria-labelledby="settings-title" className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-6 md:px-6">
        <header className="flex flex-col gap-1">
          <h1 id="settings-title" className="text-2xl font-semibold tracking-tight">
            Settings
          </h1>
          <p className="text-sm text-muted">
            {founder ? 'You can change everything here.' : 'Founders change these; you can see them.'}
          </p>
        </header>

        <Section
          title="People"
          hint="Planned work fills this share of each working day; the rest is meetings, email and the unexpected."
        >
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
            {ws.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className="min-w-40 flex-1">
                  <Person member={m} showName />
                </span>
                <Chip tone={m.role === 'founder' ? 'good' : 'plain'}>
                  {m.role === 'founder' ? 'Founder' : m.role === 'member' ? 'Member' : 'Guest'}
                </Chip>
                <span className="text-sm text-muted tabular-nums">
                  {Math.round(m.capacity * 100)}% of a day
                </span>
                <span className="flex gap-0.5" aria-label="Working days">
                  {DAYS.map((d, i) => (
                    <span
                      key={d}
                      className={`inline-flex h-6 w-8 items-center justify-center rounded-sm text-xs ${m.workdays.includes(i + 1) ? 'bg-accent-soft text-ink' : 'text-muted'}`}
                    >
                      {d}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {founder && (
            <p className="text-xs text-muted">
              Inviting people arrives with sign-in on the hosted database. Each person sees only the spaces
              they are in.
            </p>
          )}
        </Section>

        <Section title="Spaces" hint="Who can see which work. Founders-only spaces never show to the team.">
          <ul className="grid gap-3 sm:grid-cols-2">
            {ws.spaces.map((s) => {
              const people = ws.space_members
                .filter((sm) => sm.space_id === s.id)
                .map((sm) => ws.members.find((m) => m.id === sm.member_id));
              const count = ws.items.filter((i) => i.space_id === s.id).length;
              return (
                <li key={s.id} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{s.name}</span>
                    {s.founders_only && <Chip tone="warn">Founders only</Chip>}
                    <span className="ml-auto text-xs text-muted">{count} items</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {people.map((p) => p && <Person key={p.id} member={p} showName />)}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>

        <Section
          title="Workstreams"
          hint="Lines of effort. The colour on every card means the same thing everywhere."
        >
          <ul className="flex flex-wrap gap-2">
            {ws.workstreams.map((w) => (
              <li
                key={w.id}
                className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-sm"
              >
                <span
                  aria-hidden
                  className="h-1.5 w-6 rounded-full"
                  style={{ background: w.colour ?? 'var(--s0)' }}
                />
                {w.name}
                <span className="text-xs text-muted">
                  {ws.items.filter((i) => i.workstream_id === w.id).length}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section
          title="What Mentat may do without asking"
          hint="Anything set to Ask waits in Proposals for a yes. Changes made on their own still show in Today with Undo."
        >
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
            {POLICY.map((p) => {
              const mode = p.locked ? 'ask' : (policy[p.cls] ?? p.def);
              return (
                <li key={p.cls} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="flex min-w-48 flex-1 flex-col">
                    <span className="text-sm font-medium">{p.label}</span>
                    <span className="text-xs text-muted">{p.detail}</span>
                  </div>
                  {p.locked ? (
                    <span className="text-xs text-muted">Always asks</span>
                  ) : (
                    <div
                      role="radiogroup"
                      aria-label={p.label}
                      className="flex rounded-md border border-line-strong p-0.5"
                    >
                      {(['ask', 'auto'] as const).map((m) => (
                        <button
                          key={m}
                          role="radio"
                          aria-checked={mode === m}
                          disabled={!founder}
                          onClick={() => setMode(p.cls, m)}
                          className={`h-7 rounded-sm px-3 text-xs transition-colors duration-150 disabled:cursor-not-allowed ${mode === m ? 'bg-accent-soft font-medium text-ink' : 'text-muted hover:text-ink'}`}
                        >
                          {m === 'ask' ? 'Ask me' : 'Just do it'}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">
            For now every agent change waits for you; these settings take effect when agents run on the
            server.
          </p>
        </Section>

        <Section
          title="Agents"
          hint="Mentat's assistant reads your work and proposes changes. It never contacts anyone."
        >
          <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4 text-sm">
            <dt className="text-muted">Model</dt>
            <dd>Claude Opus 5.5</dd>
            <dt className="text-muted">Runs on</dt>
            <dd>{DEMO ? 'This computer (the dev server), with its own key' : 'Mentat’s server'}</dd>
            <dt className="text-muted">Spent this month</dt>
            <dd className="tabular-nums">${spend.toFixed(2)}</dd>
          </dl>
        </Section>

        {DEMO && (
          <Section title="Data" hint="Where what you see comes from.">
            <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
              {meta?.source === 'brain' ? (
                <p>
                  The Caladan brain, last read{' '}
                  {new Date(meta.takenAt).toLocaleString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  . It refreshes on its own every two minutes. Mentat only reads the brain for now: change
                  brain steps in the brain or through Grok. Effort, steps, notes and anything Mentat added
                  stay in this browser until Mentat has its own database.
                </p>
              ) : (
                <p>An invented workspace for trying things out.</p>
              )}
              <div>
                <button
                  onClick={() => resetDemo(qc)}
                  className="h-8 rounded-md border border-line-strong px-3 text-sm hover:bg-tint"
                >
                  Undo all my edits
                </button>
              </div>
            </div>
          </Section>
        )}
      </div>
    </section>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
