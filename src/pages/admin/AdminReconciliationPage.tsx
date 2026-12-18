import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, OrderStatusIndicator, PageHeader, ScopeNote, StatCard } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { PaymentMethod } from '../../types';
import { cn, formatCurrency, formatPaymentMethod, formatShortDateTime } from '../../utils';

const METHODS: readonly PaymentMethod[] = ['wallet', 'upi_demo', 'cash_counter', 'card_counter'];

export function AdminReconciliationPage() {
  useDocumentTitle('Daily Reconciliation');
  const { orders, payments } = useAppState();

  const paymentByOrderId = useMemo(
    () => new Map(payments.map((p) => [p.orderId, p])),
    [payments],
  );

  const nonCancelled = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled' && o.status !== 'failed'),
    [orders],
  );

  const summary = useMemo(() => {
    const orderTotal = nonCancelled.reduce((s, o) => s + o.total, 0);
    const paidTotal = payments
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + p.amount, 0);
    const pendingTotal = payments
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + p.amount, 0);
    const refundedTotal = payments
      .filter((p) => p.status === 'refunded')
      .reduce((s, p) => s + p.amount, 0);
    return { orderTotal, paidTotal, pendingTotal, refundedTotal };
  }, [nonCancelled, payments]);

  const methodRows = useMemo(
    () =>
      METHODS.map((method) => {
        const ordList = nonCancelled.filter((o) => o.paymentMethod === method);
        const ordSum = ordList.reduce((s, o) => s + o.total, 0);
        const payList = payments.filter((p) => p.method === method);
        const paidSum = payList
          .filter((p) => p.status === 'paid')
          .reduce((s, p) => s + p.amount, 0);
        const pendingSum = payList
          .filter((p) => p.status === 'pending')
          .reduce((s, p) => s + p.amount, 0);
        const refundedSum = payList
          .filter((p) => p.status === 'refunded')
          .reduce((s, p) => s + p.amount, 0);
        const accounted = paidSum + refundedSum;
        const variance = Math.round((ordSum - accounted) * 100) / 100;
        return {
          method,
          label: formatPaymentMethod(method),
          orderCount: ordList.length,
          ordSum,
          paidSum,
          pendingSum,
          refundedSum,
          variance,
        };
      }),
    [nonCancelled, payments],
  );

  const discrepancies = useMemo(() => {
    const issues: Array<{
      id: string;
      token: string;
      studentName: string;
      orderStatus: (typeof orders)[number]['status'];
      orderTotal: number;
      paymentAmount: number | null;
      paymentStatus: string;
      reason: string;
      createdAt: string;
    }> = [];

    for (const order of nonCancelled) {
      const payment = paymentByOrderId.get(order.id);
      if (!payment) {
        issues.push({
          id: order.id,
          token: order.token,
          studentName: order.studentName,
          orderStatus: order.status,
          orderTotal: order.total,
          paymentAmount: null,
          paymentStatus: 'missing',
          reason: 'No matching payment record found',
          createdAt: order.createdAt,
        });
        continue;
      }
      if (payment.status === 'pending') {
        issues.push({
          id: order.id,
          token: order.token,
          studentName: order.studentName,
          orderStatus: order.status,
          orderTotal: order.total,
          paymentAmount: payment.amount,
          paymentStatus: payment.status,
          reason: 'Counter payment still pending collection',
          createdAt: order.createdAt,
        });
      } else if (Math.abs(payment.amount - order.total) > 0.01) {
        issues.push({
          id: order.id,
          token: order.token,
          studentName: order.studentName,
          orderStatus: order.status,
          orderTotal: order.total,
          paymentAmount: payment.amount,
          paymentStatus: payment.status,
          reason: 'Payment record amount differs from order total',
          createdAt: order.createdAt,
        });
      } else if (payment.status !== order.paymentStatus) {
        issues.push({
          id: order.id,
          token: order.token,
          studentName: order.studentName,
          orderStatus: order.status,
          orderTotal: order.total,
          paymentAmount: payment.amount,
          paymentStatus: payment.status,
          reason: `Status mismatch (order: ${order.paymentStatus}, payment: ${payment.status})`,
          createdAt: order.createdAt,
        });
      }
    }
    return issues;
  }, [nonCancelled, paymentByOrderId]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-89"
        title="Daily reconciliation"
        description="Cross-check order totals against recorded payment entries to spot pending collections or mismatches."
        actions={
          <Link
            to="/admin/payments"
            className="inline-flex min-h-10 items-center rounded-lg bg-action px-3.5 text-xs font-medium text-white hover:bg-action-hover whitespace-nowrap"
          >
            Resolve in Payments
          </Link>
        }
      />

      <ScopeNote track="track-a">
        Order creation is never treated as proof of payment. Each non-cancelled order is verified
        against its linked payment record (demo wallet, demo UPI, or counter cash/card).
      </ScopeNote>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          label="Non-cancelled orders"
          value={formatCurrency(summary.orderTotal)}
          hint={`${nonCancelled.length} order(s)`}
        />
        <StatCard label="Verified paid" value={formatCurrency(summary.paidTotal)} tone="success" />
        <StatCard
          label="Pending / unpaid"
          value={formatCurrency(summary.pendingTotal)}
          tone={summary.pendingTotal > 0 ? 'warning' : 'default'}
        />
        <StatCard label="Refunded" value={formatCurrency(summary.refundedTotal)} tone="action" />
        <StatCard
          label="Discrepancies"
          value={discrepancies.length}
          tone={discrepancies.length > 0 ? 'danger' : 'success'}
        />
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-ink">Breakdown by payment method</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Order total</th>
                <th className="px-4 py-3 text-right">Paid records</th>
                <th className="px-4 py-3 text-right">Pending</th>
                <th className="px-4 py-3 text-right">Refunded</th>
                <th className="px-4 py-3 text-right">Unaccounted diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {methodRows.map((row) => (
                <tr key={row.method}>
                  <td className="px-4 py-3 font-medium text-ink">{row.label}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{row.orderCount}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatCurrency(row.ordSum)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-success tabular-nums">
                    {formatCurrency(row.paidSum)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-warning tabular-nums">
                    {formatCurrency(row.pendingSum)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-info tabular-nums">
                    {formatCurrency(row.refundedSum)}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-3 text-right font-mono font-semibold tabular-nums',
                      row.variance !== 0 ? 'text-danger' : 'text-ink-muted',
                    )}
                  >
                    {formatCurrency(row.variance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-ink">
          Unpaid orders &amp; discrepancies ({discrepancies.length})
        </h2>
        {discrepancies.length === 0 ? (
          <EmptyState
            title="All records reconciled"
            description="Every non-cancelled order matches a paid or refunded payment record with no amount variance."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Order status</th>
                  <th className="px-4 py-3 text-right">Order total</th>
                  <th className="px-4 py-3 text-right">Payment record</th>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Placed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {discrepancies.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-ink">{d.token}</td>
                    <td className="px-4 py-3 text-ink-secondary">{d.studentName}</td>
                    <td className="px-4 py-3">
                      <OrderStatusIndicator status={d.orderStatus} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {formatCurrency(d.orderTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {d.paymentAmount === null
                        ? 'Missing'
                        : `${formatCurrency(d.paymentAmount)} (${d.paymentStatus})`}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-warning">{d.reason}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                      {formatShortDateTime(d.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
