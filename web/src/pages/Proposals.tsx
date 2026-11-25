/* Proposals: everything waiting for a person's yes or no. Mentat's own change sets first (review and accept here),
   then the brain's open questions (decisions and promises nobody has answered yet; answered in the brain for now). */
import { useState } from 'react';
import { useProposals, type StoredProposal } from '../lib/agent.ts';
import { useWorkspace } from '../lib/data.ts';
import { demoData } from '../lib/store.ts';
import { DEMO } from '../lib/supabase.ts';
import { ProposalReview } from '../components/ProposalReview.tsx';
import { AskButton } from '../components/AskMentat.tsx';
import { Chip } from '../components/controls.tsx';

const STATUS: Record<StoredProposal['status'], { word: string; tone: 'plain' | 'good' | 'warn' | 'bad' }> = {
  proposed: { word: 'Waiting for you', tone: 'warn' },
  applied: { word: 'Accepted', tone: 'good' },
  partly_applied: { word: 'Partly accepted', tone: 'good' },
  rejected: { word: 'Not taken', tone: 'plain' },
};

export function Proposals() {
  const { data: ws } = useWorkspace();
  const { list, mark } = useProposals();
  const [openId, setOpenId] = useState<string | null>(
    () => list.find((p) => p.status === 'proposed')?.id ?? null,
  );
  const waiting = list.filter((p) => p.status === 'proposed' && p.reply.proposal);
  const past = list.filter((p) => !(p.status === 'proposed' && p.reply.proposal));
  const brain = DEMO ? (demoData().proposals ?? []) : [];

  return (
    <section aria-labelledby="proposals-title" className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-6 md:px-6">
        <header className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <h1 id="proposals-title" className="text-2xl font-semibold tracking-tight">
              Proposals
            </h1>
            <p className="text-sm text-muted">
              Changes Mentat suggested, and questions waiting for a yes or no. Nothing here changes your work
              until you accept it.
            </p>
          </div>
          <div className="ml-auto">
            <AskButton compact />
          </div>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">
            From Mentat {waiting.length > 0 && <span className="text-muted">· {waiting.length} waiting</span>}
          </h2>
          {list.length === 0 && (
            <p className="rounded-lg border border-dashed border-line-strong p-4 text-sm text-muted">
              Nothing yet. Ask Mentat to plan an objective, tidy a list, or turn meeting notes into tasks, and
              its suggestions land here.
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {[...waiting, ...past].map((p) => {
              const isOpen = openId === p.id;
              const s = STATUS[p.reply.proposal ? p.status : 'applied'];
              return (
                <li key={p.id} className="rounded-xl border border-line bg-surface shadow-1">
                  <button
                    onClick={() => setOpenId(isOpen ? null : p.id)}
                    aria-expanded={isOpen}
                    className="flex w-full flex-col gap-1 p-4 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{p.reply.proposal?.title ?? 'Answer'}</span>
                      {p.reply.proposal && <Chip tone={s.tone}>{s.word}</Chip>}
                      <span className="ml-auto text-xs text-muted">
                        {new Date(p.at).toLocaleString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm text-muted">“{p.ask}”</p>
                  </button>
                  {isOpen && ws && (
                    <div className="flex flex-col gap-3 border-t border-line p-4">
                      <p className="text-md">{p.reply.answer}</p>
                      {p.reply.proposal && (
                        <ProposalReview
                          ws={ws}
                          ops={p.reply.proposal.ops}
                          rationale={p.reply.proposal.rationale}
                          readOnly={p.status !== 'proposed'}
                          onDone={(status) => {
                            mark(p.id, status);
                            setOpenId(null);
                          }}
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {brain.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold">Waiting in the brain · {brain.length}</h2>
              <p className="text-sm text-muted">
                Decisions and promises Grok picked up that nobody has confirmed. Answer them in the control
                room for now; answering here comes with the brain bridge.
              </p>
            </div>
            <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
              {brain.map((b) => (
                <li key={b.id} className="flex flex-col gap-1 px-4 py-3">
                  <span className="text-sm">{b.title}</span>
                  <span className="text-xs text-muted">
                    {b.id.startsWith('decisions/') ? 'Decision' : 'Promise'}
                    {b.who && ` · ${b.who}`}
                    {b.date && ` · ${b.date}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </section>
  );
}
