import { Bell, Home, LogIn, ReceiptText, ShoppingBag, User, UtensilsCrossed, Wallet } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { BrandMark, CartDrawer, PageSkeleton, PageTransition, SkipLink } from '../components';
import { STUDENT_ROUTES } from '../navigation';
import { useAppState } from '../state';
import { cn, formatCurrency } from '../utils';

const PRIMARY_LINKS = STUDENT_ROUTES.filter((route) => route.showInPrimaryNav);

const PUBLIC_STUDENT_PATHS = new Set([
  '/student',
  '/student/menu',
  '/student/queue-forecast',
  '/student/cart',
]);

const MOBILE_NAV_ITEMS = [
  { to: '/student', label: 'Home', icon: Home, end: true },
  { to: '/student/menu', label: 'Menu', icon: UtensilsCrossed, end: false },
  { to: '/student/cart', label: 'Cart', icon: ShoppingBag, end: false },
  { to: '/student/orders', label: 'Orders', icon: ReceiptText, end: false },
  { to: '/student/profile', label: 'Profile', icon: User, end: false },
] as const;

export function StudentLayout() {
  const { pathname, search } = useLocation();
  const {
    activeStudent,
    authReady,
    cartItemCount,
    getUnreadNotificationCount,
    isLoading,
    session,
    setCartDrawerOpen,
    wallets,
  } = useAppState();

  const isPublicPath = PUBLIC_STUDENT_PATHS.has(pathname);
  const balance = activeStudent ? (wallets[activeStudent.id]?.balance ?? 0) : 0;
  const unread = session.isAuthenticated ? getUnreadNotificationCount('student') : 0;

  if (authReady && !isPublicPath && (!session.isAuthenticated || session.role !== 'student')) {
    const returnTo = encodeURIComponent(`${pathname}${search}`);
    return <Navigate to={`/login?returnTo=${returnTo}&role=student`} replace />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SkipLink />

      {/* Strict 3-zone top navigation bar */}
      <header className="relative z-30 border-b border-line bg-surface md:sticky md:top-0">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
          <BrandMark to="/student" />

          <nav aria-label="Student primary navigation" className="hidden items-center gap-6 md:flex">
            {PRIMARY_LINKS.map((route) => (
              <NavLink
                key={route.id}
                to={route.path}
                end={route.path === '/student'}
                className={({ isActive }) =>
                  cn(
                    'relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0',
                    isActive
                      ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand'
                      : 'text-ink-secondary hover:text-ink',
                  )
                }
              >
                {route.label}
              </NavLink>
            ))}
          </nav>

          <Link
            to="/student/menu"
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-action-hover active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            Pre-Order Food
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-10 md:pb-12"
      >
        {/* Compact secondary utility bar inside main workspace */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line pb-3 text-xs text-ink-secondary">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 font-medium text-ink transition-colors hover:text-action whitespace-nowrap cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span className="tabular-nums">Cart ({cartItemCount})</span>
            </button>
            {session.isAuthenticated && session.role === 'student' && (
              <>
                <Link to="/student/wallet" className="inline-flex items-center gap-1.5 hover:text-ink whitespace-nowrap">
                  <Wallet className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span className="tabular-nums">Wallet · {formatCurrency(balance)}</span>
                </Link>
                <Link to="/student/notifications" className="inline-flex items-center gap-1.5 hover:text-ink whitespace-nowrap">
                  <Bell className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span className={cn('tabular-nums', unread > 0 && 'font-medium text-brand')}>
                    Notifications{unread > 0 ? ` (${unread})` : ''}
                  </span>
                </Link>
                <Link to="/student/support" className="hover:text-ink whitespace-nowrap">
                  Complaints &amp; Feedback
                </Link>
              </>
            )}
          </div>
          <div className="flex items-center gap-x-4 text-ink-muted">
            {session.isAuthenticated && session.role === 'student' ? (
              <span className="hidden sm:inline text-ink-secondary">{activeStudent?.name ?? 'Student'}</span>
            ) : (
              <Link
                to="/login?role=student"
                className="inline-flex items-center gap-1 font-medium text-action hover:text-action-hover whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign in
              </Link>
            )}
            <Link to="/" className="hover:text-ink whitespace-nowrap">
              Overview
            </Link>
          </div>
        </div>

        {isLoading && !authReady ? (
          <PageSkeleton />
        ) : (
          <PageTransition>
            <Outlet />
          </PageTransition>
        )}
      </main>

      <footer className="hidden border-t border-line bg-surface md:block">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-ink-muted lg:px-10">
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/student/queue-forecast" className="hover:text-ink whitespace-nowrap">
              Queue Forecast
            </Link>
            <Link to="/student/wallet" className="hover:text-ink whitespace-nowrap">
              Wallet &amp; ID Card
            </Link>
            <Link to="/student/support" className="hover:text-ink whitespace-nowrap">
              Support
            </Link>
            <Link to="/login" className="hover:text-ink whitespace-nowrap">
              Sign in
            </Link>
            <Link to="/" className="hover:text-ink whitespace-nowrap">
              Workspace overview
            </Link>
          </div>
          <p>Namma Canteen · Live queue &amp; pre-ordering · Track B demo payments (no real money charged)</p>
        </div>
      </footer>

      <CartDrawer />

      {/* Mobile-first bottom navigation bar (56px fixed) */}
      <nav
        aria-label="Student mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-5 border-t border-line bg-surface md:hidden"
      >
        {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                isActive ? 'text-brand' : 'text-ink-muted hover:text-ink',
              )
            }
          >
            <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            <span className="truncate tabular-nums">
              {label === 'Cart' && cartItemCount > 0 ? `Cart (${cartItemCount})` : label}
            </span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
