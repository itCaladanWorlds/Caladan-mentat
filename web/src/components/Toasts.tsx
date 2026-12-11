import { useToasts } from '../lib/store.ts';

export function Toasts() {
  const { list, drop } = useToasts();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"
    >
      {list.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className="enter-rise pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-[var(--ink)] px-4 py-2.5 text-sm text-[var(--bg)] shadow-pop"
        >
          <span>{t.text}</span>
          {t.undo && (
            <button
              className="font-semibold underline-offset-2 hover:underline"
              onClick={() => {
                t.undo?.();
                drop(t.id);
              }}
            >
              Undo
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
