import { AlertTriangle, ArrowRight, Megaphone } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  OrderStatusIndicator,
  PageHeader,
  StatCard,
  StockStatusIndicator,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { formatShortTime, getStockStatus, isActiveOrderStatus } from '../../utils';

const NEXT_LABEL = {
  accepted: 'Accept',
  preparing: 'Start prep',
  ready: 'Mark ready',
  collected: 'Mark collected',
} as const;

export function StaffDashboardPage() {
  useDocumentTitle('Staff Dashboard');
  const {
    advanceOrderStatus,
    announcements,
    getNextAllowedStatuses,
    menuItems,
    orders,
    settings,
    stalls,
  } = useAppState();

  const stats = useMemo(
    () => ({
      total: orders.length,
      pending: orders.filter((o) => o.status === 'received' || o.status === 'accepted').length,
      preparing: orders.filter((o) => o.status === 'preparing').length,
      ready: orders.filter((o) => o.status === 'ready').length,
      completed: orders.filter((o) => o.status === 'collected').length,
      missed: orders.filter((o) => o.status === 'missed_pickup').length,
      lowStock: menuItems.filter((m) => !m.isArchived && m.stockCount <= settings.lowStockThreshold).length,
    }),
    [menuItems, orders, settings.lowStockThreshold],
  );

  const liveQueue = useMemo(
    () =>
      orders
        .filter((o) => isActiveOrderStatus(o.status))
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        .slice(0, 6),
    [orders],
  );

  const stockAlerts = useMemo(
    () =>
      menuItems
        .filter((m) => !m.isArchived && (!m.manualAvailable || m.stockCount <= settings.lowStockThreshold))
        .sort((a, b) => a.stockCount - b.stockCount),
    [menuItems, settings.lowStockThreshold],
  );

  const staffNotices = announcements.filter((a) => a.audience === 'all' || a.audience === 'staff');

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · Counter operations · FR-H18"
        title="Staff dashboard"
        description="Live demonstration queue overview, preparation counts, and stock warnings."
        actions={
          <>
            <Link
              to="/staff/walk-in"
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle whitespace-nowrap"
            >
              Walk-in order
            </Link>
            <Link
              to="/staff/queue"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-action px-4 text-sm font-medium text-white hover:bg-action-hover whitespace-nowrap"
            >
              <span>Open live queue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Total orders" value={stats.total} to="/staff/queue" />
        <StatCard label="Pending" value={stats.pending} tone="action" to="/staff/queue" />
        <StatCard label="Preparing" value={stats.preparing} tone="warning" to="/staff/preparation" />
        <StatCard label="Ready" value={stats.ready} tone="success" to="/staff/qr-verification" />
        <StatCard label="Completed" value={stats.completed} />
        <StatCard label="Missed pickups" value={stats.missed} tone={stats.missed > 0 ? 'danger' : 'default'} to="/staff/missed-pickups" />
        <StatCard label="Low / sold out" value={stats.lowStock} tone={stats.lowStock > 0 ? 'danger' : 'default'} to="/staff/inventory" />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-8">
          <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Current queue (oldest first)</h2>
              <p className="text-xs text-ink-muted">Single-tap progression updates the student tracker immediately.</p>
            </div>
            <Link to="/staff/queue" className="text-xs font-medium text-action hover:underline whitespace-nowrap">
              View all ({orders.filter((o) => isActiveOrderStatus(o.status)).length})
            </Link>
          </div>

          {liveQueue.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-secondary">No active orders in the queue.</p>
          ) : (
            <ul className="divide-y divide-line">
              {liveQueue.map((order) => {
                const nextStatuses = getNextAllowedStatuses(order);
                const primaryNext = nextStatuses[0];
                const stall = stalls.find((s) => s.id === order.stallId);
                return (
                  <li key={order.id} className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-mono text-base font-bold text-ink tabular-nums">{order.token}</span>
                        <OrderStatusIndicator status={order.status} />
                        <span className="text-xs text-ink-muted">{formatShortTime(order.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-sm text-ink">
                        {order.items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {order.studentName} · {stall?.name}
                        {order.paymentStatus === 'pending' ? ' · Cash due at counter' : ''}
                      </p>
                    </div>
                    {primaryNext && primaryNext in NEXT_LABEL && (
                      <Button
                        size="sm"
                        variant={primaryNext === 'ready' || primaryNext === 'collected' ? 'success' : 'primary'}
                        onClick={() => advanceOrderStatus(order.id, primaryNext)}
                      >
                        {NEXT_LABEL[primaryNext as keyof typeof NEXT_LABEL]}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="space-y-5 lg:col-span-4">
          <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-ink">Stock warnings</h2>
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
            </div>
            {stockAlerts.length === 0 ? (
              <p className="mt-3 text-xs text-ink-secondary">All menu items are sufficiently stocked.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-xs">
                {stockAlerts.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{item.name}</p>
                      <p className="font-mono text-ink-muted tabular-nums">{item.stockCount} portions</p>
                    </div>
                    <StockStatusIndicator
                      status={getStockStatus(item.manualAvailable ? item.stockCount : 0, settings.lowStockThreshold)}
                    />
                  </li>
                ))}
              </ul>
            )}
            <Link to="/staff/inventory" className="mt-3 inline-block text-xs font-medium text-action hover:underline">
              Manage stock
            </Link>
          </section>

          <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-ink">Announcements</h2>
              <Megaphone className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            </div>
            <ul className="mt-3 space-y-3 text-xs">
              {staffNotices.slice(0, 3).map((a) => (
                <li key={a.id} className="border-b border-line pb-2.5 last:border-b-0 last:pb-0">
                  <p className="font-semibold text-ink">{a.title}</p>
                  <p className="mt-0.5 text-ink-secondary">{a.message}</p>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
