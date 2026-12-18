import { QrCode, RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button,
  EmptyState,
  Modal,
  OrderStatusIndicator,
  PageHeader,
  TokenQrPass,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { Order } from '../../types';
import {
  cn,
  formatCurrency,
  formatPaymentMethod,
  formatShortDateTime,
  isActiveOrderStatus,
} from '../../utils';

type OrderTab = 'active' | 'completed' | 'cancelled' | 'all';

export function StudentOrdersPage() {
  useDocumentTitle('My Orders');
  const navigate = useNavigate();
  const { activeStudent, canteen, orders, reorderFromOrder } = useAppState();

  const [tab, setTab] = useState<OrderTab>('all');
  const [query, setQuery] = useState('');
  const [passOrder, setPassOrder] = useState<Order | null>(null);

  const ownOrders = useMemo(
    () =>
      orders
        .filter((o) => o.studentId === activeStudent?.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [activeStudent?.id, orders],
  );

  const counts = useMemo(
    () => ({
      active: ownOrders.filter((o) => isActiveOrderStatus(o.status)).length,
      completed: ownOrders.filter((o) => o.status === 'collected').length,
      cancelled: ownOrders.filter(
        (o) => o.status === 'cancelled' || o.status === 'missed_pickup' || o.status === 'failed',
      ).length,
      all: ownOrders.length,
    }),
    [ownOrders],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ownOrders.filter((o) => {
      if (tab === 'active' && !isActiveOrderStatus(o.status)) return false;
      if (tab === 'completed' && o.status !== 'collected') return false;
      if (
        tab === 'cancelled' &&
        o.status !== 'cancelled' &&
        o.status !== 'missed_pickup' &&
        o.status !== 'failed'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.token.toLowerCase().includes(q) ||
        o.items.some((i) => i.nameSnapshot.toLowerCase().includes(q))
      );
    });
  }, [ownOrders, query, tab]);

  const handleReorder = (orderId: string) => {
    const res = reorderFromOrder(orderId);
    if (res.ok) navigate('/student/cart');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H13, FR-H20"
        title="My orders"
        description={`Showing orders for ${activeStudent?.name ?? 'your account'} only, newest first.`}
        actions={
          <Link
            to="/student/menu"
            className="inline-flex min-h-10 items-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action-hover whitespace-nowrap"
          >
            New order
          </Link>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'active', label: `Current (${counts.active})` },
              { id: 'completed', label: `Completed (${counts.completed})` },
              { id: 'cancelled', label: `Cancelled & Missed (${counts.cancelled})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'min-h-9 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                tab === item.id
                  ? 'border-charcoal bg-charcoal text-white'
                  : 'border-line bg-surface text-ink-secondary hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search token or dish..."
            aria-label="Search my orders"
            className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No orders found"
          description={
            ownOrders.length === 0
              ? 'You have not placed any demonstration orders yet.'
              : 'No orders match the selected tab or search query.'
          }
          action={
            ownOrders.length === 0 ? (
              <Link
                to="/student/menu"
                className="inline-flex min-h-10 items-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action-hover"
              >
                Explore menu
              </Link>
            ) : (
              <Button variant="outline" onClick={() => { setTab('all'); setQuery(''); }}>
                Reset filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {visible.map((order) => (
            <article
              key={order.id}
              className="rounded-xl border border-line bg-surface p-5 shadow-card"
            >
              <div className="flex flex-col justify-between gap-3 border-b border-line pb-3.5 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    to={`/student/orders/${order.id}`}
                    className="font-mono text-lg font-bold text-ink hover:text-action tabular-nums"
                  >
                    {order.token}
                  </Link>
                  <OrderStatusIndicator status={order.status} />
                  <span className="text-xs text-ink-muted tabular-nums">
                    {formatShortDateTime(order.createdAt)}
                  </span>
                </div>
                <p className="font-mono text-base font-semibold text-ink tabular-nums">
                  {formatCurrency(order.total)}
                </p>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
                <div className="md:col-span-7">
                  <p className="text-sm text-ink">
                    {order.items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {order.pickupLabel ?? 'Counter pickup'} · {formatPaymentMethod(order.paymentMethod)} · Payment:{' '}
                    <span className="capitalize text-ink-secondary">{order.paymentStatus}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 md:col-span-5 md:justify-end">
                  {(order.status === 'ready' || isActiveOrderStatus(order.status)) && (
                    <Button variant="outline" size="sm" onClick={() => setPassOrder(order)}>
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pickup Pass</span>
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => handleReorder(order.id)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reorder</span>
                  </Button>
                  <Link
                    to={`/student/orders/${order.id}`}
                    className="inline-flex min-h-9 items-center rounded-lg bg-action px-3.5 text-xs font-medium text-white hover:bg-action-hover"
                  >
                    {isActiveOrderStatus(order.status) ? 'Track order' : 'View details'}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(passOrder)}
        onClose={() => setPassOrder(null)}
        title="Pickup pass"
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
