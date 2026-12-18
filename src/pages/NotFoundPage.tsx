import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components';
import { useDocumentTitle } from '../hooks';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandMark to="/" />
        </div>
      </header>

      <main className="mx-auto flex max-w-lg flex-1 flex-col items-start justify-center px-4 py-16">
        <p className="font-mono text-xs text-ink-muted">404</p>
        <h1 className="mt-2 font-display text-2xl font-bold text-ink sm:text-3xl">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          The requested route does not match any Student, Staff, or Admin screen in Namma Canteen.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-action px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-action-hover"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to workspace overview</span>
          </Link>
          <Link
            to="/student"
            className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
          >
            Student home
          </Link>
        </div>
      </main>
    </div>
  );
}
