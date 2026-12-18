import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import type { Order, OrderStatus, PaymentMethod } from '../../types';
import { formatCurrency, formatPaymentMethod, formatShortDateTime } from '../../utils';

export function AdminOrdersPage() {
  useDocumentTitle('Order Management');
  const { orders, payments, stalls } = useAppState();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [stallFilter, setStallFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [selected, setSelected] = useState<Order | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (stallFilter !== 'all' && o.stallId !== stallFilter) return false;
        if (methodFilter !== 'all' && o.paymentMethod !== methodFilter) return false;
        if (!q) return true;
        return (
          o.token.toLowerCase().includes(q) ||
          o.studentName.toLowerCase().includes(q) ||
          o.items.some((i) => i.nameSnapshot.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [methodFilter, orders, query, stallFilter, statusFilter]);

  const selectedPayment = selected ? payments.find((p) => p.orderId === selected.id) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H14, FR-H18"
        title="Order management"
        description="Search and inspect all cross-stall pre-orders, walk-in counter orders, locked prices, and status histories."
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search token, student, or dish..."
            aria-label="Search orders"
            className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
          >
            <option value="all">All statuses ({orders.length})</option>
            <option value="received">Received</option>
            <option value="accepted">Accepted</option>
            <option value="preparing">Preparing</option>
            <option value="ready">Ready</option>
            <option value="collected">Collected</option>
            <option value="cancelled">Cancelled</option>
            <option value="missed_pickup">Missed pickup</option>
          </select>
          <select
            aria-label="Filter by stall"
            value={stallFilter}
            onChange={(e) => setStallFilter(e.target.value)}
            className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
          >
            <option value="all">All stalls</option>
            {stalls.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by payment method"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
            className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
          >
            <option value="all">All payment methods</option>
            <option value="wallet">ID Card Wallet (Demo)</option>
            <option value="upi_demo">UPI / GPay (Demo)</option>
            <option value="cash_counter">Cash at Counter</option>
            <option value="card_counter">Card at Counter</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No orders match these filters"
          description="Try resetting one of the filters or clearing your search query."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
                setStallFilter('all');
                setMethodFilter('all');
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[840px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Token</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Stall</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Placed</th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((order) => {
                const stall = stalls.find((s) => s.id === order.stallId);
                return (
                  <tr key={order.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono font-semibold text-ink">{order.token}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-ink">{order.studentName}</span>
                      {order.onBehalf && (
                        <span className="ml-1.5 text-xs text-ink-muted">(walk-in)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">{stall?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">
                      {order.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">
                      {formatPaymentMethod(order.paymentMethod)}
                      <span className="block capitalize text-ink-muted">{order.paymentStatus}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                      {formatCurrency(order.total)}
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusIndicator status={order.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                      {formatShortDateTime(order.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" onClick={() => setSelected(order)}>
                        Details
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Order ${selected.token}` : ''}
        description={
          selected
            ? `${selected.studentName} · ${selected.pickupLabel ?? 'Counter pickup'} · ${formatShortDateTime(selected.createdAt)}`
            : undefined
        }
        size="lg"
      >
        {selected && (
          <div className="space-y-5">
            <OrderTimeline status={selected.status} prepStarted={selected.prepStarted} />

            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line bg-canvas p-3.5 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-ink-muted">Payment</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {formatPaymentMethod(selected.paymentMethod)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Payment status</dt>
                <dd className="mt-0.5 font-medium capitalize text-ink">{selected.paymentStatus}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">prep_started</dt>
                <dd className="mt-0.5 font-mono text-ink">{String(selected.prepStarted)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Reference</dt>
                <dd className="mt-0.5 truncate font-mono text-ink">
                  {selectedPayment?.reference ?? '—'}
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="text-xs font-semibold text-ink">Line items (locked unit prices)</h3>
              <ul className="mt-2 divide-y divide-line border-y border-line text-sm">
                {selected.items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-medium text-ink">
                        {item.quantity}× {item.nameSnapshot}
                      </p>
                      <p className="text-xs text-ink-muted">
                        Locked @ {formatCurrency(item.unitPrice)} each
                        {item.notes ? ` · Note: ${item.notes}` : ''}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(item.unitPrice * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex justify-between text-xs text-ink-secondary">
                <span>Subtotal {formatCurrency(selected.subtotal)} · Tax {formatCurrency(selected.taxAmount)}</span>
                <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                  Total {formatCurrency(selected.total)}
                </span>
              </div>
            </div>

            {selected.cancelReasonCode && (
              <p className="text-xs text-danger">
                Cancelled: <span className="font-mono">{selected.cancelReasonCode}</span>
                {selected.cancelNote ? ` — ${selected.cancelNote}` : ''}
              </p>
            )}

            <div>
              <h3 className="text-xs font-semibold text-ink">Status history</h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {selected.timeline.map((ev, idx) => (
                  <li key={`${ev.status}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 text-ink-secondary">
                    <span>
                      <span className="font-medium capitalize text-ink">
                        {ev.status.replace('_', ' ')}
                      </span>{' '}
                      by {ev.actorLabel}
                      {ev.note ? ` · ${ev.note}` : ''}
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {formatShortDateTime(ev.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
