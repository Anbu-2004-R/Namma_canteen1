import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnimatedNumber, BrandMark, FadeIn, FoodImage, SkipLink, StaggerItem, StaggerList } from '../components';
import { APP_DEMO_CONFIG, MEDIA_ASSETS } from '../data';
import { useDocumentTitle } from '../hooks';
import { useAppState } from '../state';
import type { UserRole } from '../types';

export function WorkspaceOverviewPage() {
  useDocumentTitle('University Canteen Pre-Ordering & Queue System');
  const { canteen, menuItems, publicStats, session, settings } = useAppState();

  const lowStockCount = menuItems.filter(
    (m) => !m.isArchived && m.stockCount > 0 && m.stockCount <= settings.lowStockThreshold,
  ).length;

  const targetForRole = (role: UserRole): string => {
    if (role === 'student') return '/student';
    if (session.isAuthenticated && session.role === role) return `/${role}`;
    return `/login?role=${role}&returnTo=${encodeURIComponent(`/${role}`)}`;
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SkipLink />

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
          <BrandMark to="/" />

          <nav aria-label="Role workspaces" className="hidden items-center gap-6 md:flex">
            <Link
              to="/student"
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-ink whitespace-nowrap shrink-0"
            >
              Student
            </Link>
            <Link
              to={targetForRole('staff')}
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-ink whitespace-nowrap shrink-0"
            >
              Staff
            </Link>
            <Link
              to={targetForRole('admin')}
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-ink whitespace-nowrap shrink-0"
            >
              Admin
            </Link>
            <Link
              to="/login"
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-ink whitespace-nowrap shrink-0"
            >
              {session.isAuthenticated ? 'Switch account' : 'Sign in'}
            </Link>
          </nav>

          <Link
            to="/student/menu"
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-action-hover active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            Browse Menu
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-10 sm:px-6 lg:px-10 lg:py-12"
      >
        <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <FadeIn className="relative flex min-h-[340px] flex-col justify-end overflow-hidden rounded-2xl border border-line bg-charcoal p-6 sm:p-9 lg:col-span-7 lg:min-h-[440px]">
            <FoodImage
              src={MEDIA_ASSETS.heroCanteen}
              alt="Namma Canteen sunlit dining counter with freshly plated South Indian meals, dosa, and filter coffee"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-charcoal/90 via-charcoal/50 to-charcoal/15" />
            <div className="relative z-10 max-w-xl">
              <p className="text-xs font-medium text-brand-border">
                {canteen.name} · {canteen.operatingStart} – {canteen.operatingEnd}
              </p>
              <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl text-balance">
                Pre-order campus meals and skip the recess queue.
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-white/85 sm:text-base">
                Live token queues, atomic stock and wallet tracking, ID card tap-in checks, and
                signed pickup passes across Student, Staff, and Admin workspaces.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/student"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-action px-5 py-2.5 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-action-hover active:scale-[0.98] whitespace-nowrap"
                >
                  <span>Enter Student Portal</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/student/queue-forecast"
                  className="inline-flex min-h-11 items-center rounded-lg border border-white/30 bg-charcoal/60 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/80 whitespace-nowrap"
                >
                  Check Queue Forecast
                </Link>
              </div>
            </div>
          </FadeIn>

          <FadeIn
            delay={0.08}
            className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-7 lg:col-span-5"
          >
            <div>
              <p className="text-xs font-medium text-ink-muted">Choose a workspace</p>
              <h2 className="mt-1 font-display text-xl font-bold text-ink">Three connected roles</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Orders, inventory, and token status sync in real time from PostgreSQL with
                role-based access control.
              </p>

              <div className="mt-5 divide-y divide-line border-t border-line">
                {[
                  {
                    role: 'student' as const,
                    title: 'Student portal',
                    meta: 'Menu, pre-orders, tokens, wallet & ID card',
                  },
                  {
                    role: 'staff' as const,
                    title: 'Staff operations',
                    meta: 'Live queue, prep board, walk-ins, stock & QR check',
                  },
                  {
                    role: 'admin' as const,
                    title: 'Admin console',
                    meta: 'Menu pricing, stalls, analytics, reports & audit logs',
                  },
                ].map((item) => (
                  <Link
                    key={item.role}
                    to={targetForRole(item.role)}
                    className="group flex items-center justify-between gap-4 py-4 transition-colors"
                  >
                    <div>
                      <p className="font-display text-base font-semibold text-ink transition-colors group-hover:text-action">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-secondary">{item.meta}</p>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:translate-x-1 group-hover:text-action"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs">
              <Link to="/login" className="font-medium text-action hover:underline">
                Sign in with Google or email
              </Link>
              <Link to="/register" className="text-ink-secondary hover:text-ink hover:underline">
                Register student account
              </Link>
            </div>
          </FadeIn>
        </section>

        <StaggerList className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StaggerItem className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <dt className="text-xs text-ink-muted">Active live orders</dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
              <AnimatedNumber value={publicStats.activeOrders} />
            </dd>
          </StaggerItem>
          <StaggerItem className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <dt className="text-xs text-ink-muted">Open stalls</dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
              <AnimatedNumber value={publicStats.openStalls} />
            </dd>
          </StaggerItem>
          <StaggerItem className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <dt className="text-xs text-ink-muted">Available menu items</dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold text-success tabular-nums">
              <AnimatedNumber value={publicStats.availableItems} />
            </dd>
          </StaggerItem>
          <StaggerItem className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <dt className="text-xs text-ink-muted">Low-stock alerts</dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold text-warning tabular-nums">
              <AnimatedNumber value={lowStockCount} />
            </dd>
          </StaggerItem>
        </StaggerList>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs text-ink-muted sm:px-6 lg:px-10">
          <p>{APP_DEMO_CONFIG.brandName} · University canteen pre-ordering &amp; live queue system</p>
          <p>Wallet &amp; UPI checkout run as Track B demo payments (no real money transferred)</p>
        </div>
      </footer>
    </div>
  );
}
