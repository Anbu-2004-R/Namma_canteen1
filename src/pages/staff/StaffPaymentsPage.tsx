import { Banknote, CreditCard } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Button,
  EmptyState,
  OrderStatusIndicator,
  PageHeader,
  ScopeNote,
  StatCard,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { PaymentMethod, PaymentStatus } from '../../types';
import { cn, formatCurrency, formatPaymentMethod, formatShortDateTime } from '../../utils';

export function StaffPaymentsPage() {
  useDocumentTitle('Counter Payments');
  const { orders, payments, recordCounterPayment } = useAppState();
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');

  const pendingPayments = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'pending')
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [payments],
  );

  const filtered = useMemo(
    () =>
      payments
        .filter((p) => {
          if (methodFilter !== 'all' && p.method !== methodFilter) return false;
          if (statusFilter !== 'all' && p.status !== statusFilter) return false;
          return true;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [methodFilter, payments, statusFilter],
  );

  const totals = useMemo(() => {
    const pendingSum = payments
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + p.amount, 0);
    const counterPaid = payments
      .filter((p) => p.status === 'paid' && (p.method === 'cash_counter' || p.method === 'card_counter'))
      .reduce((s, p) => s + p.amount, 0);
    const upiPaid = payments
      .filter((p) => p.status === 'paid' && p.method === 'upi_demo')
      .reduce((s, p) => s + p.amount, 0);
    const walletPaid = payments
      .filter((p) => p.status === 'paid' && p.method === 'wallet')
      .reduce((s, p) => s + p.amount, 0);
    return { pendingSum, counterPaid, upiPaid, walletPaid };
  }, [payments]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H06"
        title="Counter payments"
        description="Record cash or card payments received at the counter for unpaid orders and review payment records."
      />

      <ScopeNote track="track-b">
        All wallet and UPI/GPay entries are simulated demonstration records. Recording a counter
        payment updates local demo state only — no payment gateway or card terminal is connected.
      </ScopeNote>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Pending at counter"
          value={formatCurrency(totals.pendingSum)}
          tone={pendingPayments.length > 0 ? 'warning' : 'success'}
          hint={`${pendingPayments.length} unpaid order(s)`}
        />
        <StatCard label="Cash & card recorded" value={formatCurrency(totals.counterPaid)} />
        <StatCard label="Demo UPI / GPay" value={formatCurrency(totals.upiPaid)} hint="Simulated" />
        <StatCard label="Demo wallet paid" value={formatCurrency(totals.walletPaid)} hint="Simulated" />
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-ink">
          Pending counter collections
        </h2>
        {pendingPayments.length === 0 ? (
          <EmptyState
            title="All counter payments collected"
            description="Orders placed with Cash at Counter will appear here until marked paid."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Order status</th>
                  <th className="px-4 py-3">Placed</th>
                  <th className="px-4 py-3 text-right">Amount due</th>
                  <th className="px-4 py-3 text-right">Record payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pendingPayments.map((payment) => {
                  const order = orders.find((o) => o.id === payment.orderId);
                  return (
                    <tr key={payment.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-ink">
                        {payment.tokenSnapshot}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">{payment.studentName}</td>
                      <td className="px-4 py-3">
                        {order ? <OrderStatusIndicator status={order.status} /> : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                        {formatShortDateTime(payment.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-warning tabular-nums">
                        {formatCurrency(payment.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => recordCounterPayment(payment.id, 'cash_counter')}
                          >
                            <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Record cash</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => recordCounterPayment(payment.id, 'card_counter')}
                          >
                            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Record card</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-lg font-semibold text-ink">All payment records</h2>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by payment method"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
            >
              <option value="all">All methods</option>
              <option value="wallet">ID Card Wallet (Demo)</option>
              <option value="upi_demo">UPI / GPay (Demo)</option>
              <option value="cash_counter">Cash at Counter</option>
              <option value="card_counter">Card at Counter</option>
            </select>
            <select
              aria-label="Filter by payment status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
              className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
            >
              <option value="all">All statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="refunded">Refunded</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Token</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Recorded by / note</th>
                <th className="px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-xs text-ink-secondary">{p.reference}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-ink">{p.tokenSnapshot}</td>
                  <td className="px-4 py-3 text-ink-secondary">{p.studentName}</td>
                  <td className="px-4 py-3 text-xs text-ink-secondary">
                    {formatPaymentMethod(p.method)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatCurrency(p.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'text-xs font-medium capitalize',
                        p.status === 'paid' && 'text-success',
                        p.status === 'pending' && 'text-warning',
                        p.status === 'refunded' && 'text-info',
                        p.status === 'failed' && 'text-danger',
                      )}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-muted">
                    {[p.recordedBy, p.note].filter(Boolean).join(' · ') || 'Demo checkout'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                    {formatShortDateTime(p.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
