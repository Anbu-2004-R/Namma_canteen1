import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, PageHeader, ScopeNote, StatCard } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { PaymentMethod, PaymentStatus, WalletTransactionType } from '../../types';
import { cn, formatCurrency, formatPaymentMethod, formatShortDateTime } from '../../utils';

const WALLET_TYPE_LABELS: Record<WalletTransactionType, string> = {
  top_up: 'Top-up (Demo)',
  payment: 'Order payment',
  refund: 'Refund',
  adjustment: 'Admin adjustment',
};

export function AdminPaymentsPage() {
  useDocumentTitle('Payments & Wallet Ledger');
  const { payments, recordCounterPayment, students, walletTransactions } = useAppState();

  const [tab, setTab] = useState<'payments' | 'wallet'>('payments');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [walletTypeFilter, setWalletTypeFilter] = useState<'all' | WalletTransactionType>('all');

  const kpis = useMemo(() => {
    const wallet = payments
      .filter((p) => p.status === 'paid' && p.method === 'wallet')
      .reduce((s, p) => s + p.amount, 0);
    const upi = payments
      .filter((p) => p.status === 'paid' && p.method === 'upi_demo')
      .reduce((s, p) => s + p.amount, 0);
    const counter = payments
      .filter((p) => p.status === 'paid' && (p.method === 'cash_counter' || p.method === 'card_counter'))
      .reduce((s, p) => s + p.amount, 0);
    const refunded = payments
      .filter((p) => p.status === 'refunded')
      .reduce((s, p) => s + p.amount, 0);
    const pendingCount = payments.filter((p) => p.status === 'pending').length;
    return { wallet, upi, counter, refunded, pendingCount };
  }, [payments]);

  const filteredPayments = useMemo(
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

  const filteredWallet = useMemo(
    () =>
      walletTransactions
        .filter((tx) => walletTypeFilter === 'all' || tx.type === walletTypeFilter)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [walletTransactions, walletTypeFilter],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H05, FR-H06"
        title="Payments & wallet ledger"
        description="Inspect simulated payment records, record pending counter collections, and audit wallet ledger movements."
        actions={
          <Link
            to="/admin/reconciliation"
            className="inline-flex min-h-10 items-center rounded-lg bg-action px-3.5 text-xs font-medium text-white hover:bg-action-hover whitespace-nowrap"
          >
            Daily reconciliation
          </Link>
        }
      />

      <ScopeNote track="track-b">
        All online UPI/GPay and wallet transactions are simulated demonstration entries. No real
        money is processed and no external payment gateway is integrated.
      </ScopeNote>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Demo wallet (paid)" value={formatCurrency(kpis.wallet)} hint="Simulated" />
        <StatCard label="Demo UPI / GPay (paid)" value={formatCurrency(kpis.upi)} hint="Simulated" />
        <StatCard
          label="Cash & card (paid)"
          value={formatCurrency(kpis.counter)}
          hint={`${kpis.pendingCount} pending counter payment(s)`}
        />
        <StatCard label="Refunded records" value={formatCurrency(kpis.refunded)} tone="action" />
      </div>

      <div role="tablist" className="flex gap-2 border-b border-line pb-3">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'payments'}
          onClick={() => setTab('payments')}
          className={cn(
            'min-h-9 rounded-lg border px-3.5 text-xs font-medium cursor-pointer',
            tab === 'payments'
              ? 'border-charcoal bg-charcoal text-white'
              : 'border-line bg-surface text-ink-secondary',
          )}
        >
          Payment records ({payments.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'wallet'}
          onClick={() => setTab('wallet')}
          className={cn(
            'min-h-9 rounded-lg border px-3.5 text-xs font-medium cursor-pointer',
            tab === 'wallet'
              ? 'border-charcoal bg-charcoal text-white'
              : 'border-line bg-surface text-ink-secondary',
          )}
        >
          Wallet transactions ({walletTransactions.length})
        </button>
      </div>

      {tab === 'payments' ? (
        <section className="space-y-4">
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
              aria-label="Filter by status"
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

          {filteredPayments.length === 0 ? (
            <EmptyState title="No payment records match" description="Try clearing the selected filters." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Token</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Note</th>
                    <th className="px-4 py-3 text-right">Action / Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredPayments.map((p) => (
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
                      <td className="px-4 py-3 text-xs font-medium capitalize">
                        <span
                          className={cn(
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
                        {[p.recordedBy ? `By ${p.recordedBy}` : null, p.note].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status === 'pending' ? (
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => recordCounterPayment(p.id, 'cash_counter')}
                          >
                            Record cash
                          </Button>
                        ) : (
                          <span className="font-mono text-xs text-ink-muted tabular-nums">
                            {formatShortDateTime(p.createdAt)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['all', 'top_up', 'payment', 'refund', 'adjustment'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setWalletTypeFilter(t)}
                className={cn(
                  'min-h-8 rounded-lg border px-3 text-xs font-medium cursor-pointer',
                  walletTypeFilter === t
                    ? 'border-charcoal bg-charcoal text-white'
                    : 'border-line bg-surface text-ink-secondary',
                )}
              >
                {t === 'all' ? 'All types' : WALLET_TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3 text-right">Delta</th>
                  <th className="px-4 py-3 text-right">Balance after</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredWallet.map((tx) => {
                  const stu = students.find((s) => s.id === tx.studentId);
                  return (
                    <tr key={tx.id}>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                        {formatShortDateTime(tx.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">{stu?.name ?? tx.studentId}</td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">
                        {WALLET_TYPE_LABELS[tx.type]}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-secondary">{tx.reference}</td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono font-semibold tabular-nums',
                          tx.amount >= 0 ? 'text-success' : 'text-danger',
                        )}
                      >
                        {tx.amount >= 0 ? `+${formatCurrency(tx.amount)}` : formatCurrency(tx.amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-ink tabular-nums">
                        {formatCurrency(tx.balanceAfter)}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-muted">{tx.reason ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
