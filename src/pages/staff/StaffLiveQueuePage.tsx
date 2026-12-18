import { Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  Button,
  EmptyState,
  Modal,
  OrderStatusIndicator,
  OrderTimeline,
  PageHeader,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { Order, OrderStatus } from '../../types';
import {
  cn,
  formatCurrency,
  formatPaymentMethod,
  formatShortDateTime,
  formatShortTime,
  isActiveOrderStatus,
} from '../../utils';

const CANCEL_REASONS = [
  'ITEM_OUT_OF_STOCK',
  'CUSTOMER_REQUEST',
  'KITCHEN_DELAY',
  'DUPLICATE_ORDER',
  'OTHER',
] as const;

export function StaffLiveQueuePage() {
  useDocumentTitle('Live Order Queue');
  const {
    advanceOrderStatus,
    cancelOrder,
    getNextAllowedStatuses,
    orders,
    recentOrderIds,
    stalls,
  } = useAppState();

  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | OrderStatus>('active');
  const [query, setQuery] = useState('');
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [reasonCode, setReasonCode] = useState<string>(CANCEL_REASONS[0]);
  const [cancelNote, setCancelNote] = useState('');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (statusFilter === 'active' && !isActiveOrderStatus(o.status)) return false;
        if (statusFilter !== 'active' && statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (!q) return true;
        return (
          o.token.toLowerCase().includes(q) ||
          o.studentName.toLowerCase().includes(q) ||
          o.items.some((i) => i.nameSnapshot.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [orders, query, statusFilter]);

  const handleCancel = async (event: FormEvent) => {
    event.preventDefault();
    if (!cancelTarget) return;
    await cancelOrder(cancelTarget.id, reasonCode, cancelNote);
    setCancelTarget(null);
    setCancelNote('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H11, FR-H18, FR-H19, BR-25"
        title="Live order management"
        description="Sorted oldest first. Restock-eligible packaged snacks may move directly from Accepted to Ready."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'active', label: 'Active queue' },
              { id: 'received', label: 'Received' },
              { id: 'accepted', label: 'Accepted' },
              { id: 'preparing', label: 'Preparing' },
              { id: 'ready', label: 'Ready' },
              { id: 'all', label: 'All orders' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={cn(
                'min-h-9 rounded-lg border px-3 text-xs font-medium cursor-pointer whitespace-nowrap',
                statusFilter === f.id
                  ? 'border-charcoal bg-charcoal text-white'
                  : 'border-line bg-surface text-ink-secondary hover:text-ink',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search token or student..."
            aria-label="Search live queue"
            className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No matching orders"
          description="Incoming student pre-orders and walk-in counter orders appear here oldest first."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {visible.map((order) => {
            const allowed = getNextAllowedStatuses(order);
            const stall = stalls.find((s) => s.id === order.stallId);
            const canCancel = isActiveOrderStatus(order.status);
            const isNew = recentOrderIds.includes(order.id);

            return (
              <article
                key={order.id}
                className={cn(
                  'flex flex-col justify-between rounded-xl border bg-surface p-5 shadow-card transition-colors duration-300',
                  isNew ? 'border-brand ring-2 ring-brand/20' : 'border-line',
                )}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xl font-bold text-ink tabular-nums">
                        {order.token}
                      </span>
                      <OrderStatusIndicator status={order.status} />
                    </div>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {formatShortTime(order.createdAt)}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-ink-secondary">
                    <span className="font-semibold text-ink">{order.studentName}</span>
                    {order.onBehalf ? ' (Walk-in)' : ''} · {stall?.name} ·{' '}
                    {order.pickupLabel ?? 'Immediate'}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {formatPaymentMethod(order.paymentMethod)} ·{' '}
                    <span className={cn('capitalize font-medium', order.paymentStatus === 'pending' ? 'text-warning' : 'text-ink-secondary')}>
                      {order.paymentStatus}
                    </span>{' '}
                    · <span className="font-mono tabular-nums">{formatCurrency(order.total)}</span>
                  </p>

                  <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                    {order.items.map((item) => (
                      <li key={item.id}>
                        <span className="font-medium text-ink">
                          {item.quantity}× {item.nameSnapshot}
                        </span>
                        {item.isRestockEligible && (
                          <span className="ml-1.5 text-xs text-ink-muted">(packaged)</span>
                        )}
                        {item.notes && (
                          <p className="text-xs font-medium text-warning">Note: {item.notes}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                  <div className="flex flex-wrap gap-2">
                    {allowed.includes('accepted') && (
                      <Button size="sm" onClick={() => advanceOrderStatus(order.id, 'accepted')}>
                        Accept
                      </Button>
                    )}
                    {allowed.includes('preparing') && (
                      <Button size="sm" variant="brand" onClick={() => advanceOrderStatus(order.id, 'preparing')}>
                        Start preparing
                      </Button>
                    )}
                    {allowed.includes('ready') && (
                      <Button size="sm" variant="success" onClick={() => advanceOrderStatus(order.id, 'ready')}>
                        {order.status === 'accepted' ? 'Direct to ready (snack)' : 'Mark ready'}
                      </Button>
                    )}
                    {allowed.includes('collected') && (
                      <Button size="sm" variant="secondary" onClick={() => advanceOrderStatus(order.id, 'collected')}>
                        Complete pickup
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => setDetailOrder(order)}>
                      Details
                    </Button>
                    {canCancel && (
                      <Button variant="outline" size="sm" onClick={() => setCancelTarget(order)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder ? `Order ${detailOrder.token}` : ''}
        description={detailOrder ? `${detailOrder.studentName} · ${formatShortDateTime(detailOrder.createdAt)}` : undefined}
        size="lg"
      >
        {detailOrder && (
          <div className="space-y-4">
            <OrderTimeline status={detailOrder.status} prepStarted={detailOrder.prepStarted} />
            <p className="text-xs text-ink-secondary">
              prep_started: <span className="font-mono text-ink">{String(detailOrder.prepStarted)}</span> ·
              Idempotency: <span className="font-mono text-ink">{detailOrder.idempotencyKey}</span>
            </p>
            <ul className="divide-y divide-line border-t border-line text-sm">
              {detailOrder.items.map((item) => (
                <li key={item.id} className="flex justify-between py-2.5">
                  <span>
                    {item.quantity}× {item.nameSnapshot}
                    {item.notes ? ` — "${item.notes}"` : ''}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `Cancel ${cancelTarget.token}` : 'Cancel order'}
        description="A reason code is mandatory for staff cancellations (FR-70, BR-05)."
        size="sm"
      >
        <form onSubmit={handleCancel} className="space-y-4">
          <div>
            <label htmlFor="cancel-reason" className="block text-xs font-medium text-ink">
              Reason code
            </label>
            <select
              id="cancel-reason"
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cancel-note" className="block text-xs font-medium text-ink">
              Optional note
            </label>
            <textarea
              id="cancel-note"
              rows={2}
              value={cancelNote}
              onChange={(e) => setCancelNote(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Back
            </Button>
            <Button type="submit" variant="danger">
              Confirm cancellation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
