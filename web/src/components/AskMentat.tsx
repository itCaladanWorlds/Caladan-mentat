/* "Ask Mentat": say what you want in plain words, or paste meeting notes. Mentat answers and proposes the changes,
   with owners, effort, links and dates already worked out; you tick what you want and accept. */
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { ask, useProposals, type StoredProposal } from '../lib/agent.ts';
import { useSchedule, useWorkspace } from '../lib/data.ts';
import { DEMO } from '../lib/supabase.ts';
import { useMe } from '../lib/session.tsx';
import { useOpenItem } from '../lib/store.ts';
import { ProposalReview } from './ProposalReview.tsx';

export const useAsk = create<{
  open: boolean;
  focusKey: string | null;
  text: string;
  show: (o?: { focusKey?: string | null; text?: string }) => void;
  hide: () => void;
}>((set) => ({
  open: false,
  focusKey: null,
  text: '',
  show: (o) => set({ open: true, focusKey: o?.focusKey ?? null, text: o?.text ?? '' }),
  hide: () => set({ open: false }),
}));

/** Ctrl/⌘ K anywhere opens it. */
export function useAskShortcut(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const s = useAsk.getState();
        if (s.open) s.hide();
        else s.show();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function AskButton({ compact = false }: { compact?: boolean }) {
  const show = useAsk((s) => s.show);
  // The agent still runs in the dev server only (docs/STATION.md); the hosted site has no server for it yet.
  if (!DEMO) return null;
  return (
    <button
      onClick={() => show()}
      className={`flex items-center gap-2 rounded-md bg-accent font-medium text-accent-ink shadow-1 transition-transform duration-150 active:scale-[.98] ${
        compact ? 'h-8 px-3 text-sm' : 'h-10 w-full px-3 text-sm'
      }`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
        <path
          d="m3 4.5 3.5 3.5L3 11.5M8.5 11.5H13"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Ask Mentat
      {!compact && (
        <kbd className="ml-auto rounded-sm bg-[color-mix(in_srgb,var(--accent-ink)_18%,transparent)] px-1.5 text-xs font-normal">
          ⌘K
        </kbd>
      )}
    </button>
  );
}

export function AskMentat() {
  const { open, hide } = useAsk();
  if (!open) return null;
  return (
    <div
      className="enter-fade fixed inset-0 z-50 flex items-start justify-center bg-[var(--scrim)] md:p-10"
      onClick={hide}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ask Mentat"
        onClick={(e) => e.stopPropagation()}
        className="enter-rise flex h-full w-full max-w-2xl flex-col overflow-hidden bg-surface shadow-pop md:h-auto md:max-h-[85vh] md:rounded-xl md:border md:border-line"
      >
        <Body />
      </div>
    </div>
  );
}

function Body() {
  const { focusKey, text: initial, hide } = useAsk();
  const me = useMe();
  const { data: ws } = useWorkspace();
  const sched = useSchedule(ws);
  const add = useProposals((s) => s.add);
  const mark = useProposals((s) => s.mark);
  const openItem = useOpenItem((s) => s.open);
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StoredProposal | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hide]);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const objectives = ws?.items.filter((i) => i.kind === 'objective' && i.status !== 'done') ?? [];
  const focus = focusKey ? ws?.items.find((i) => i.key === focusKey) : undefined;
  const examples = focus
    ? [
        `Break ${focus.key} into steps with owners and effort`,
        `What is blocking ${focus.key}?`,
        `Push ${focus.key} back a week and tell me what moves`,
      ]
    : [
        objectives[0]
          ? `Plan what it takes to finish “${objectives[0].title}” and estimate everything`
          : 'Plan getting two design partners signed by the end of February',
        'What should I do today, and what can wait?',
        'Give every open task under Promises an owner and an effort estimate',
      ];

  async function send() {
    if (!ws || !text.trim() || busy) return;
    setBusy(true);
    setElapsed(0);
    setError('');
    setResult(null);
    setDone(null);
    try {
      const reply = await ask(text, ws, { id: me.id, name: me.name }, sched, focusKey);
      const stored: StoredProposal = {
        id: crypto.randomUUID(),
        ask: text,
        askedBy: me.id,
        at: new Date().toISOString(),
        reply,
        status: reply.proposal ? 'proposed' : 'applied',
      };
      add(stored);
      setResult(stored);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className="text-accent">
          <path
            d="m3 4.5 3.5 3.5L3 11.5M8.5 11.5H13"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <h2 className="font-semibold">Ask Mentat</h2>
        {focus && (
          <span className="truncate text-sm text-muted">
            about {focus.key} {focus.title}
          </span>
        )}
        <button
          onClick={hide}
          aria-label="Close"
          className="ml-auto inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-tint"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="m3 3 8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="flex flex-col gap-2">
          <textarea
            ref={box}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && void send()}
            rows={4}
            placeholder="Say what you want in your own words, or paste notes from a meeting. Mentat fills in the owners, effort, order and dates."
            aria-label="What do you want Mentat to do?"
            className="field-sizing-content max-h-80 min-h-28 w-full rounded-lg border border-line-strong bg-surface p-3 text-md"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void send()}
              disabled={busy || !text.trim()}
              className="h-9 rounded-md bg-accent px-4 text-sm font-medium text-accent-ink disabled:opacity-50"
            >
              {busy ? 'Thinking…' : 'Send'}
            </button>
            <span className="text-xs text-muted">⌘ Enter sends. Nothing changes until you accept.</span>
          </div>
        </div>

        {!busy && !result && !error && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted">Try</p>
            {examples.map((x) => (
              <button
                key={x}
                onClick={() => {
                  setText(x);
                  box.current?.focus();
                }}
                className="rounded-lg border border-line px-3 py-2 text-left text-sm text-ink2 transition-colors duration-150 hover:border-line-strong hover:bg-tint"
              >
                {x}
              </button>
            ))}
          </div>
        )}

        {busy && (
          <div
            className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-3 text-sm text-muted"
            aria-live="polite"
          >
            <p>Reading {ws?.items.length ?? 0} items and your request…</p>
            {elapsed >= 4 && <p>Working out owners, effort and what depends on what…</p>}
            {elapsed >= 12 && <p>Checking it against the schedule… ({elapsed}s)</p>}
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-line bg-raised p-3 text-sm text-bad">
            {error}
          </p>
        )}

        {result && ws && (
          <div className="flex flex-col gap-4">
            <p className="text-md leading-relaxed">{result.reply.answer}</p>
            {result.reply.questions.length > 0 && (
              <ul className="flex flex-col gap-1 rounded-lg border border-line bg-raised p-3 text-sm">
                {result.reply.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            )}
            {result.reply.skipped.length > 0 && (
              <details className="text-xs text-muted">
                <summary className="cursor-pointer">
                  Left out {result.reply.skipped.length} thing{result.reply.skipped.length === 1 ? '' : 's'}{' '}
                  it could not place
                </summary>
                <ul className="mt-1 list-disc pl-5">
                  {result.reply.skipped.map((s, i) => (
                    <li key={i}>{s.reason}</li>
                  ))}
                </ul>
              </details>
            )}
            {done ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-raised p-3 text-sm">
                <span>{done}</span>
                <button onClick={hide} className="ml-auto h-8 rounded-md px-3 text-sm hover:bg-tint">
                  Close
                </button>
              </div>
            ) : (
              result.reply.proposal && (
                <ProposalReview
                  ws={ws}
                  ops={result.reply.proposal.ops}
                  rationale={result.reply.proposal.rationale}
                  onDone={(status, created) => {
                    mark(result.id, status);
                    if (status === 'rejected') return hide();
                    setDone(
                      status === 'applied'
                        ? 'Added. It is on your board and in Today.'
                        : 'Added the ones you ticked.',
                    );
                    if (created[0]) openItem(created[0]);
                  }}
                />
              )
            )}
            <p className="text-xs text-muted">
              {result.reply.model} · {(result.reply.ms / 1000).toFixed(0)}s · about $
              {result.reply.usage.costUsd.toFixed(2)}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
