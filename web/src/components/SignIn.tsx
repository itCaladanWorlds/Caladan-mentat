import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase.ts';
import { signOut, type SessionState } from '../lib/session.tsx';
import { AppMark } from './bits.tsx';

/** Invite-only sign-in by emailed code. Unknown emails get the same "check your inbox" answer: we never say who is on the list. */
export function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote('');
    const { error } = await supabase!.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      // The link in the email returns here; a code typed below works too where the email shows one.
      options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
    });
    setBusy(false);
    // Sign-ups are off, so an address that was never invited also errors here; answer the same way either way.
    if (error && !/signups not allowed|not found/i.test(error.message))
      setNote(`Could not send a code: ${error.message}`);
    else setStep('code');
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote('');
    const { error } = await supabase!.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    setBusy(false);
    if (error) setNote('That code did not work. Check it, or send a new one.');
  }

  return (
    <Centered>
      <h1 className="text-xl font-semibold tracking-[-0.02em]">Sign in to Mentat</h1>
      {step === 'email' ? (
        <form onSubmit={sendCode} className="mt-1.5 flex flex-col gap-3.5">
          <p className="text-sm text-muted">
            Mentat is invite only. Enter the email you were invited with and we will email you a sign-in link.
          </p>
          <label className="flex flex-col gap-1 text-sm">
            Email
            <input
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 rounded-md border border-line-strong bg-bg px-3 text-base outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]"
            />
          </label>
          <Primary busy={busy}>Send code</Primary>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-1.5 flex flex-col gap-3.5">
          <p className="text-sm text-muted">
            If {email} is invited, a six-digit code is on its way. It expires in an hour.
          </p>
          <label className="flex flex-col gap-1 text-sm">
            Code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              autoFocus
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="h-10 rounded-md border border-line-strong bg-bg px-3 text-base tracking-[0.3em] outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]"
            />
          </label>
          <Primary busy={busy}>Sign in</Primary>
          <button type="button" className="text-sm text-muted underline" onClick={() => setStep('email')}>
            Use a different email
          </button>
        </form>
      )}
      <p className="mt-3 min-h-5 text-sm text-bad" aria-live="polite">
        {note}
      </p>
    </Centered>
  );
}

export function SessionNotice({
  state,
}: {
  state: Exclude<SessionState, { status: 'ready' } | { status: 'signed_out' }>;
}) {
  if (state.status === 'loading')
    return (
      <Centered>
        <div className="skeleton h-5 w-40" aria-label="Loading" />
      </Centered>
    );
  if (state.status === 'unconfigured')
    return (
      <Centered>
        <h1 className="text-xl font-semibold">Not connected</h1>
        <p className="mt-2 text-sm text-muted">
          Copy <code>web/.env.example</code> to <code>web/.env.local</code> and fill in the values printed by{' '}
          <code>npx supabase start</code>. Or run <code>npm run dev:demo</code> to use invented data with no
          database.
        </p>
      </Centered>
    );
  if (state.status === 'not_member')
    return (
      <Centered>
        <h1 className="text-xl font-semibold">Not on the list</h1>
        <p className="mt-2 text-sm text-muted">
          {state.email} has no invitation to Mentat. Ask a founder to invite you.
        </p>
        <button className="mt-4 text-sm underline" onClick={() => void signOut()}>
          Sign out
        </button>
      </Centered>
    );
  return (
    <Centered>
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">{state.message}</p>
      <button className="mt-4 text-sm underline" onClick={() => location.reload()}>
        Try again
      </button>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-[380px] rounded-lg border border-line bg-surface p-7 shadow-2">
        <div className="mb-4">
          <AppMark size={32} />
        </div>
        {children}
      </div>
    </main>
  );
}

function Primary({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="h-10 rounded-md bg-accent px-4 text-sm font-semibold text-accent-ink transition-opacity duration-150 disabled:opacity-60"
    >
      {busy ? 'One moment…' : children}
    </button>
  );
}
