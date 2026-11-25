/* Demo mode on the brain preview: notice when the dev server has refreshed the brain and load it, keeping this
   browser's edits. Checks every minute and whenever the window comes back into focus. */
import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { brainTakenAt, reloadBrain, useToasts } from './store.ts';

interface Status {
  available: boolean;
  takenAt: string | null;
  refreshing: boolean;
  lastError: string | null;
  everyMinutes: number;
}

export function useBrainSync() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);

  const check = useCallback(async () => {
    if (!brainTakenAt()) return;
    try {
      const s = (await (await fetch('/__local/snapshot-status', { cache: 'no-store' })).json()) as Status;
      setStatus(s);
      if (s.takenAt && s.takenAt !== brainTakenAt()) await reloadBrain(qc);
      tick((n) => n + 1);
    } catch {
      /* dev server restarting; try again next time */
    }
  }, [qc]);

  useEffect(() => {
    const first = setTimeout(() => void check(), 0);
    const t = setInterval(() => void check(), 60_000);
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener('focus', onFocus);
    };
  }, [check]);

  const refreshNow = useCallback(async () => {
    setBusy(true);
    try {
      const r = await fetch('/__local/snapshot-refresh', { method: 'POST' });
      const body = (await r.json()) as { ok: boolean; error?: string | null };
      if (!body.ok)
        useToasts
          .getState()
          .push({ text: `The brain could not be read: ${body.error ?? r.status}`, tone: 'error' });
      await reloadBrain(qc);
      await check();
    } finally {
      setBusy(false);
    }
  }, [qc, check]);

  return { status, takenAt: brainTakenAt(), busy, refreshNow };
}

/** "just now", "3 min ago", "2 h ago". */
export function ago(iso: string | null): string {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}
