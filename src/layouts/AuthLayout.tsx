import { Link, Outlet } from 'react-router-dom';
import { BrandMark, PageTransition, SkipLink } from '../components';

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SkipLink />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
          <BrandMark to="/" />
          <nav aria-label="Account navigation" className="hidden items-center gap-6 text-sm sm:flex">
            <Link
              to="/login"
              className="text-ink-secondary transition-colors hover:text-ink whitespace-nowrap shrink-0"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="text-ink-secondary transition-colors hover:text-ink whitespace-nowrap shrink-0"
            >
              Register
            </Link>
          </nav>
          <Link
            to="/"
            className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle whitespace-nowrap shrink-0"
          >
            Overview
          </Link>
        </div>
      </header>

      <main id="main-content" className="flex flex-1 items-start px-4 py-10 sm:px-6 sm:py-16">
        <div className="mx-auto w-full max-w-[1440px]">
          <PageTransition>
            <Outlet />
          </PageTransition>
        </div>
      </main>
    </div>
  );
}
