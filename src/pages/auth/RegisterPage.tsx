import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';

export function RegisterPage() {
  useDocumentTitle('Student Registration');
  const navigate = useNavigate();
  const { registerStudent, settings } = useAppState();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await registerStudent({ name, email, rollNumber, department, password, pin });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      navigate('/student', { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <p className="text-xs font-medium text-brand">Track B · FR-H01, FR-H03, FR-H15</p>
      <h1 className="mt-1.5 font-display text-2xl font-bold text-ink sm:text-3xl">
        Student registration
      </h1>
      <p className="mt-1.5 text-sm text-ink-secondary">
        Creates your student profile, campus wallet
        {settings.demoMode ? ' (₹250 demo starter credit)' : ''}, and digital ID card record.
      </p>

      <ScopeNote track="track-b" className="mt-4">
        Your password and 4–6 digit card PIN are securely hashed on the server with salted scrypt
        before saving. Never reuse a real bank or campus PIN.
      </ScopeNote>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-5 space-y-4 rounded-xl border border-line bg-surface p-6 shadow-card"
      >
        <div>
          <label htmlFor="reg-name" className="block text-xs font-medium text-ink">
            Full name
          </label>
          <input
            id="reg-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Priya Subramanian"
            className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-medium text-ink">
            University email
          </label>
          <input
            id="reg-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="priya.s@campus.edu"
            className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-roll" className="block text-xs font-medium text-ink">
              Roll number
            </label>
            <input
              id="reg-roll"
              type="text"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="CS25B021"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="reg-dept" className="block text-xs font-medium text-ink">
              Department
            </label>
            <input
              id="reg-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Computer Science"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-ink">
              Password (min 6)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="reg-pin" className="block text-xs font-medium text-ink">
              Card PIN (4–6 digits)
            </label>
            <input
              id="reg-pin"
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="1234"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create student account'}
        </Button>

        <p className="text-center text-xs text-ink-secondary">
          Already registered?{' '}
          <Link to="/login" className="font-medium text-action underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
