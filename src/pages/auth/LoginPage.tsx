import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { UserRole } from '../../types';

function safeReturnPath(raw: string | null, fallbackRole: UserRole): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  return `/${fallbackRole}`;
}

export function LoginPage() {
  useDocumentTitle('Sign In');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo');
  const requestedRole = searchParams.get('role') as UserRole | null;

  const { allowDemoAuth, loginAsRole, loginDemo, loginWithGoogle, sandboxAccounts } = useAppState();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [demoBusyId, setDemoBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await loginDemo(email, password);
      if (!result.ok || !result.data) {
        setError(result.message);
        return;
      }
      navigate(safeReturnPath(returnTo, result.data.role), { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      const result = await loginWithGoogle();
      if (!result.ok || !result.data) {
        setError(result.message);
        return;
      }
      navigate(safeReturnPath(returnTo, result.data.role), { replace: true });
    } finally {
      setGoogleBusy(false);
    }
  };

  const quickEnter = async (role: UserRole, userId: string) => {
    setError('');
    setDemoBusyId(userId);
    try {
      const result = await loginAsRole(role, userId);
      if (!result.ok || !result.data) {
        setError(result.message);
        return;
      }
      navigate(safeReturnPath(returnTo, result.data.role), { replace: true });
    } finally {
      setDemoBusyId(null);
    }
  };

  const highlightedAccounts = requestedRole
    ? [
        ...sandboxAccounts.filter((a) => a.role === requestedRole),
        ...sandboxAccounts.filter((a) => a.role !== requestedRole),
      ]
    : sandboxAccounts;

  return (
    <div className="mx-auto w-full max-w-md">
      <p className="text-xs font-medium text-brand">Namma Canteen · Account Access</p>
      <h1 className="mt-1.5 font-display text-2xl font-bold text-ink sm:text-3xl">
        Sign in to Namma Canteen
      </h1>
      <p className="mt-1.5 text-sm text-ink-secondary">
        Sign in with Google or your registered campus account to access your workspace.
      </p>

      <div className="mt-5 space-y-4 rounded-xl border border-line bg-surface p-6 shadow-card">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          disabled={googleBusy || submitting}
          onClick={() => void handleGoogle()}
        >
          {googleBusy ? 'Connecting to Google…' : 'Continue with Google'}
        </Button>

        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="h-px flex-1 bg-line" />
          <span>or sign in with email</span>
          <span className="h-px flex-1 bg-line" />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-ink">
              University email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@campus.edu"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-ink">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={submitting || googleBusy}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <p className="text-center text-xs text-ink-secondary">
          New student?{' '}
          <Link to="/register" className="font-medium text-action underline-offset-4 hover:underline">
            Create a student account
          </Link>
        </p>
      </div>

      {allowDemoAuth && highlightedAccounts.length > 0 && (
        <section aria-label="Track B sandbox accounts" className="mt-6">
          <ScopeNote track="track-b" className="mb-3">
            Track B sandbox mode is enabled. You can enter a seeded evaluation account below
            (default student ID card PIN: <span className="font-mono font-semibold">1234</span>).
            Administrators can disable demo mode in Settings.
          </ScopeNote>
          <p className="text-xs font-medium text-ink-muted">Sandbox evaluation accounts</p>
          <div className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
            {highlightedAccounts.map((acct) => (
              <button
                key={acct.id}
                type="button"
                disabled={demoBusyId !== null}
                onClick={() => void quickEnter(acct.role, acct.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-canvas disabled:opacity-60 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{acct.name}</p>
                  <p className="truncate text-xs text-ink-muted">
                    <span className="capitalize">{acct.role}</span> · {acct.email}
                  </p>
                </div>
                <span className="text-xs font-medium text-action whitespace-nowrap">
                  {demoBusyId === acct.id ? 'Entering…' : 'Enter'}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
