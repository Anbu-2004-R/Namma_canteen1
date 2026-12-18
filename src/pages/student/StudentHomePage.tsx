import { ArrowRight, CheckCircle2, Clock, Megaphone, Plus, QrCode, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  FoodImage,
  Modal,
  OrderStatusIndicator,
  StockStatusIndicator,
  TokenQrPass,
} from '../../components';
import { ProgressBar } from '../../components/ProgressBar';
import { MEDIA_ASSETS } from '../../data';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { BreakPeriod, CampusContext, CampusEvent, Order, WeatherCondition } from '../../types';
import {
  cn,
  formatCurrency,
  formatShortTime,
  getStockStatus,
  isActiveOrderStatus,
} from '../../utils';
import {
  BREAK_PERIOD_LABELS,
  EVENT_LABELS,
  WEATHER_LABELS,
  computeStallForecasts,
} from '../../utils/forecast';

const DAYS: CampusContext['day'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export function StudentHomePage() {
  useDocumentTitle('Home');
  const {
    activeStudent,
    addToCart,
    announcements,
    campusContext,
    canteen,
    categories,
    feedback,
    isLunchCheckInValid,
    menuItems,
    notifications,
    orders,
    setCampusContext,
    settings,
    stalls,
    wallets,
  } = useAppState();

  const [passOrder, setPassOrder] = useState<Order | null>(null);

  const studentOrders = useMemo(
    () => orders.filter((o) => o.studentId === activeStudent?.id),
    [activeStudent?.id, orders],
  );

  const readyOrder = useMemo(
    () => studentOrders.find((o) => o.status === 'ready') ?? null,
    [studentOrders],
  );

  const upcomingOrders = useMemo(
    () => studentOrders.filter((o) => isActiveOrderStatus(o.status)).slice(0, 3),
    [studentOrders],
  );

  const recentOrders = useMemo(
    () => studentOrders.filter((o) => !isActiveOrderStatus(o.status)).slice(0, 3),
    [studentOrders],
  );

  const forecasts = useMemo(
    () =>
      computeStallForecasts(stalls, orders, campusContext).sort(
        (a, b) => a.predictedWaitMinutes - b.predictedWaitMinutes,
      ),
    [campusContext, orders, stalls],
  );

  const fastest = forecasts[0];

  const popularDishes = useMemo(
    () => menuItems.filter((m) => !m.isArchived && m.isFeatured).slice(0, 5),
    [menuItems],
  );

  const stallRatings = useMemo(() => {
    const map: Record<string, { sum: number; count: number }> = {};
    for (const fb of feedback) {
      const entry = map[fb.stallId] ?? { sum: 0, count: 0 };
      entry.sum += fb.rating;
      entry.count += 1;
      map[fb.stallId] = entry;
    }
    return map;
  }, [feedback]);

  const studentAnnouncements = useMemo(
    () => announcements.filter((a) => a.audience === 'all' || a.audience === 'students').slice(0, 2),
    [announcements],
  );

  const unreadNotices = useMemo(
    () =>
      notifications
        .filter(
          (n) =>
            (n.targetRole === 'all' || n.targetRole === 'student') &&
            (!n.userId || n.userId === activeStudent?.id),
        )
        .slice(0, 3),
    [activeStudent?.id, notifications],
  );

  const walletBalance = activeStudent ? (wallets[activeStudent.id]?.balance ?? 0) : 0;
  const checkedIn = isLunchCheckInValid(activeStudent);
  const firstName = activeStudent?.name.split(' ')[0] ?? 'Student';

  return (
    <div className="space-y-10">
      {/* Compact demo campus context selector bar */}
      <section
        aria-label="Demonstration campus context"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-card"
      >
        <p className="text-xs font-medium text-ink-muted whitespace-nowrap">
          Campus context <span className="font-normal">(demo)</span>
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Campus day"
            value={campusContext.day}
            onChange={(e) => setCampusContext({ day: e.target.value as CampusContext['day'] })}
            className="min-h-9 rounded-lg border border-line bg-canvas px-2.5 text-xs text-ink"
          >
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Break period"
            value={campusContext.breakPeriod}
            onChange={(e) => setCampusContext({ breakPeriod: e.target.value as BreakPeriod })}
            className="min-h-9 rounded-lg border border-line bg-canvas px-2.5 text-xs text-ink"
          >
            {(Object.keys(BREAK_PERIOD_LABELS) as BreakPeriod[]).map((k) => (
              <option key={k} value={k}>
                {BREAK_PERIOD_LABELS[k]}
              </option>
            ))}
          </select>
          <select
            aria-label="Weather"
            value={campusContext.weather}
            onChange={(e) => setCampusContext({ weather: e.target.value as WeatherCondition })}
            className="min-h-9 rounded-lg border border-line bg-canvas px-2.5 text-xs text-ink"
          >
            {(Object.keys(WEATHER_LABELS) as WeatherCondition[]).map((k) => (
              <option key={k} value={k}>
                {WEATHER_LABELS[k]}
              </option>
            ))}
          </select>
          <select
            aria-label="Campus event"
            value={campusContext.event}
            onChange={(e) => setCampusContext({ event: e.target.value as CampusEvent })}
            className="min-h-9 rounded-lg border border-line bg-canvas px-2.5 text-xs text-ink"
          >
            {(Object.keys(EVENT_LABELS) as CampusEvent[]).map((k) => (
              <option key={k} value={k}>
                {EVENT_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {settings.isCanteenClosed && (
        <div
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-soft px-5 py-4 text-sm text-danger"
        >
          <p className="font-semibold">Pre-ordering is currently paused</p>
          <p className="mt-0.5 text-xs">
            {settings.closureNotice || 'The canteen is marked closed in Admin Settings.'}
          </p>
        </div>
      )}

      {/* Conditional pale-green Ready-for-Pickup banner */}
      {readyOrder && (
        <section
          aria-label="Order ready for pickup"
          className="flex flex-col justify-between gap-4 rounded-xl border border-success-border bg-success-soft px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-success">
                Ready for pickup · Token{' '}
                <span className="font-mono font-semibold tabular-nums">{readyOrder.token}</span>
              </p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {readyOrder.items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {readyOrder.pickupLabel ?? 'Counter pickup'} · Collect within{' '}
                {settings.gracePeriodMinutes} minutes
              </p>
            </div>
          </div>
          <Button variant="success" size="sm" onClick={() => setPassOrder(readyOrder)}>
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span>View Pickup Pass</span>
          </Button>
        </section>
      )}

      {/* Two-column main hero */}
      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="relative flex min-h-[340px] flex-col justify-end overflow-hidden rounded-2xl border border-line bg-charcoal p-6 sm:p-8 lg:col-span-7">
          <FoodImage
            src={MEDIA_ASSETS.heroCanteen}
            alt="Freshly served meals at Namma Canteen dining counter"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal/90 via-charcoal/50 to-charcoal/15" />
          <div className="relative z-10 max-w-lg">
            <p className="text-xs font-medium text-brand-border">
              {canteen.name} · {campusContext.day} ·{' '}
              {BREAK_PERIOD_LABELS[campusContext.breakPeriod].split(' (')[0]}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-white sm:text-4xl text-balance">
              Good day, {firstName}. Order ahead before the bell.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-white/85">
              Reserve hot meals from {stalls.filter((s) => s.isActive).length} campus stalls, lock
              in your daily token, and pick up without standing in line.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/student/menu"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-action px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-action-hover whitespace-nowrap"
              >
                <span>Pre-Order Meal</span>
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
        </div>

        {/* Right: Next Recess Queue Snapshot */}
        <aside
          aria-labelledby="snapshot-heading"
          className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6 lg:col-span-5"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="snapshot-heading" className="font-display text-lg font-semibold text-ink">
                  Next recess queue snapshot
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Demo estimates · {BREAK_PERIOD_LABELS[campusContext.breakPeriod]}
                </p>
              </div>
              <Link
                to="/student/queue-forecast"
                className="text-xs font-medium text-action hover:underline whitespace-nowrap"
              >
                Full forecast
              </Link>
            </div>

            <ul className="mt-5 space-y-4">
              {forecasts.map((entry) => {
                const tone =
                  entry.queueLevel === 'Short wait'
                    ? 'success'
                    : entry.queueLevel === 'Moderate'
                      ? 'warning'
                      : 'danger';
                return (
                  <li key={entry.stall.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <Link
                        to={`/student/menu?stall=${entry.stall.id}`}
                        className="truncate font-medium text-ink hover:text-action"
                      >
                        {entry.stall.name}
                      </Link>
                      <span className="font-mono text-xs font-semibold text-ink tabular-nums whitespace-nowrap">
                        ~{entry.predictedWaitMinutes} min
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <ProgressBar
                        ratio={entry.loadRatio}
                        tone={tone}
                        label={`${entry.stall.name} estimated wait ${entry.predictedWaitMinutes} minutes`}
                      />
                      <span
                        className={cn(
                          'w-18 text-right text-[11px] font-medium whitespace-nowrap shrink-0',
                          tone === 'success'
                            ? 'text-success'
                            : tone === 'warning'
                              ? 'text-warning'
                              : 'text-danger',
                        )}
                      >
                        {entry.queueLevel}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {fastest && (
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4 text-xs">
              <p className="text-ink-secondary">
                Shortest estimate:{' '}
                <span className="font-semibold text-ink">{fastest.stall.name}</span> (~
                {fastest.predictedWaitMinutes} min)
              </p>
              <Link
                to={`/student/menu?stall=${fastest.stall.id}`}
                className="font-medium text-action hover:underline whitespace-nowrap shrink-0"
              >
                Order fastest
              </Link>
            </div>
          )}
        </aside>
      </section>

      {/* Food categories strip */}
      <section aria-labelledby="categories-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="categories-heading" className="font-display text-lg font-semibold text-ink">
            Browse by category
          </h2>
          <Link to="/student/menu" className="text-xs font-medium text-action hover:underline">
            View full menu
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-2.5">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/student/menu?category=${cat.id}`}
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-subtle whitespace-nowrap"
            >
              {cat.name}
            </Link>
          ))}
        </div>
      </section>

      {/* Upcoming Pre-Orders */}
      {upcomingOrders.length > 0 && (
        <section aria-labelledby="upcoming-heading">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="upcoming-heading" className="font-display text-lg font-semibold text-ink">
              Upcoming pre-orders
            </h2>
            <Link to="/student/orders" className="text-xs font-medium text-action hover:underline">
              All orders
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {upcomingOrders.map((order) => (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-xl border border-line bg-surface p-5 shadow-card"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-base font-bold text-ink tabular-nums">
                      {order.token}
                    </span>
                    <OrderStatusIndicator status={order.status} />
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{order.pickupLabel ?? formatShortTime(order.createdAt)}</span>
                  </p>
                  <p className="mt-3 text-sm text-ink">
                    {order.items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3.5">
                  <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                    {formatCurrency(order.total)}
                  </span>
                  <div className="flex items-center gap-2">
                    {order.status === 'ready' && (
                      <Button variant="outline" size="sm" onClick={() => setPassOrder(order)}>
                        Pickup Pass
                      </Button>
                    )}
                    <Link
                      to={`/student/orders/${order.id}`}
                      className="inline-flex min-h-9 items-center rounded-lg bg-surface-subtle px-3 text-xs font-medium text-ink transition-colors hover:bg-line"
                    >
                      Track
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Popular Dishes (5 unique generated photos) */}
      <section aria-labelledby="popular-heading">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 id="popular-heading" className="font-display text-lg font-semibold text-ink">
              Popular dishes
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Current demonstration prices and portion availability.
            </p>
          </div>
          <Link to="/student/menu" className="text-xs font-medium text-action hover:underline">
            Explore all items
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {popularDishes.map((item) => {
            const stall = stalls.find((s) => s.id === item.stallId);
            const rating = stallRatings[item.stallId];
            const available = item.manualAvailable && item.stockCount > 0;
            const stockStatus = getStockStatus(available ? item.stockCount : 0, settings.lowStockThreshold);

            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card transition-colors hover:border-line-strong"
              >
                <FoodImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="aspect-[4/3] w-full"
                />
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <p className="text-xs text-ink-muted">
                      {stall?.name ?? 'Canteen'}
                      {rating && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">
                            {(rating.sum / rating.count).toFixed(1)} / 5
                          </span>
                        </>
                      )}
                    </p>
                    <h3 className="mt-1 font-display text-base font-semibold text-ink">
                      {item.name}
                    </h3>
                    {item.tamilName && (
                      <p className="text-xs text-ink-muted">{item.tamilName}</p>
                    )}
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                        {formatCurrency(item.price)}
                      </p>
                      <StockStatusIndicator status={stockStatus} className="mt-0.5" />
                    </div>
                    <Button
                      size="sm"
                      variant={available ? 'primary' : 'outline'}
                      disabled={!available}
                      onClick={() => addToCart(item.id, 1)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{available ? 'Add' : 'Sold out'}</span>
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recommended Stalls */}
      <section aria-labelledby="stalls-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="stalls-heading" className="font-display text-lg font-semibold text-ink">
            Recommended stalls
          </h2>
          <Link to="/student/queue-forecast" className="text-xs font-medium text-action hover:underline">
            Compare wait times
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {forecasts.slice(0, 3).map(({ stall, predictedWaitMinutes }) => (
            <Link
              key={stall.id}
              to={`/student/menu?stall=${stall.id}`}
              className="group flex items-center gap-4 rounded-xl border border-line bg-surface p-3.5 shadow-card transition-colors hover:border-line-strong"
            >
              <FoodImage src={stall.imageUrl} alt={stall.name} className="h-18 w-18 shrink-0 rounded-lg" />
              <div className="min-w-0">
                <p className="text-xs text-ink-muted">{stall.category}</p>
                <p className="mt-0.5 truncate font-display text-sm font-semibold text-ink group-hover:text-action">
                  {stall.name}
                </p>
                <p className="mt-1 font-mono text-xs text-success tabular-nums">
                  ~{predictedWaitMinutes} min est.
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Wallet, Announcements & Recent Orders summary band */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-ink">Wallet &amp; ID card</h2>
            <Wallet className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono text-2xl font-bold text-ink tabular-nums">
            {formatCurrency(walletBalance)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Demo card{' '}
            <span className="font-mono text-ink">{activeStudent?.idCard.cardUid ?? '—'}</span> ·{' '}
            {checkedIn ? (
              <span className="font-medium text-success">Checked in for lunch</span>
            ) : (
              <span className="text-warning">Lunch tap-in needed</span>
            )}
          </p>
          <Link
            to="/student/wallet"
            className="mt-4 inline-block text-xs font-medium text-action hover:underline"
          >
            Top up or tap in
          </Link>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-ink">Notices &amp; alerts</h2>
            <Megaphone className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <ul className="mt-3 space-y-2.5 text-xs">
            {studentAnnouncements.slice(0, 1).map((a) => (
              <li key={a.id} className="border-b border-line pb-2.5">
                <p className="font-medium text-ink">{a.title}</p>
                <p className="mt-0.5 text-ink-secondary">{a.message}</p>
              </li>
            ))}
            {unreadNotices.slice(0, 2).map((n) => (
              <li key={n.id}>
                <p className="font-medium text-ink">{n.title}</p>
                <p className="text-ink-muted">{formatShortTime(n.createdAt)}</p>
              </li>
            ))}
          </ul>
          <Link
            to="/student/notifications"
            className="mt-3 inline-block text-xs font-medium text-action hover:underline"
          >
            All notifications
          </Link>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-base font-semibold text-ink">Recent orders</h2>
          {recentOrders.length === 0 ? (
            <p className="mt-3 text-xs text-ink-secondary">No completed orders yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-xs">
              {recentOrders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <Link
                      to={`/student/orders/${order.id}`}
                      className="font-mono font-semibold text-ink hover:text-action"
                    >
                      {order.token}
                    </Link>
                    <p className="truncate text-ink-secondary">
                      {order.items.map((i) => i.nameSnapshot).join(', ')}
                    </p>
                  </div>
                  <span className="font-mono font-medium text-ink tabular-nums">
                    {formatCurrency(order.total)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/student/orders"
            className="mt-2 inline-block text-xs font-medium text-action hover:underline"
          >
            View order history
          </Link>
        </div>
      </section>

      <Modal
        open={Boolean(passOrder)}
        onClose={() => setPassOrder(null)}
        title="Pickup pass"
        description="Show this demonstration token at the counter when collecting your order."
        size="sm"
      >
        {passOrder && (
          <TokenQrPass
            token={passOrder.token}
            canteenName={canteen.name}
            pickupLabel={passOrder.pickupLabel}
            studentName={passOrder.studentName}
          />
        )}
      </Modal>
    </div>
  );
}
