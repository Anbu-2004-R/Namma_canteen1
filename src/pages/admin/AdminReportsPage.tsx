import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { cn, downloadCsv, formatPaymentMethod, formatShortDateTime } from '../../utils';

type ReportCategory =
  | 'sales'
  | 'orders'
  | 'payments'
  | 'wallet'
  | 'cancellations'
  | 'inventory'
  | 'wastage'
  | 'missed_pickups'
  | 'stalls';

const REPORT_TABS: readonly { id: ReportCategory; label: string }[] = [
  { id: 'sales', label: 'Daily sales' },
  { id: 'orders', label: 'Orders' },
  { id: 'payments', label: 'Payments' },
  { id: 'wallet', label: 'Wallet ledger' },
  { id: 'cancellations', label: 'Cancellations' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'wastage', label: 'Wastage' },
  { id: 'missed_pickups', label: 'Missed pickups' },
  { id: 'stalls', label: 'Stall summary' },
];

type ReportCell = string | number;

export function AdminReportsPage() {
  useDocumentTitle('Reports');
  const { menuItems, orders, payments, stalls, students, walletTransactions, wastageRecords } =
    useAppState();

  const [category, setCategory] = useState<ReportCategory>('sales');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const inRange = (iso: string) => {
    const day = iso.slice(0, 10);
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    return true;
  };

  const report = useMemo((): {
    headers: string[];
    rows: ReportCell[][];
    filename: string;
    dated: boolean;
  } => {
    const stallName = (id: string) => stalls.find((s) => s.id === id)?.name ?? '—';
    const studentName = (id: string) => students.find((s) => s.id === id)?.name ?? id;
    const stamp = new Date().toISOString().slice(0, 10);

    switch (category) {
      case 'sales': {
        const grouped = new Map<string, { orders: number; subtotal: number; tax: number; total: number }>();
        for (const o of orders) {
          if (!inRange(o.createdAt) || o.status === 'cancelled' || o.status === 'failed') continue;
          const d = o.createdAt.slice(0, 10);
          const cur = grouped.get(d) ?? { orders: 0, subtotal: 0, tax: 0, total: 0 };
          cur.orders += 1;
          cur.subtotal += o.subtotal;
          cur.tax += o.taxAmount;
          cur.total += o.total;
          grouped.set(d, cur);
        }
        const rows = Array.from(grouped.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([date, v]) => [
            date,
            v.orders,
            v.subtotal.toFixed(2),
            v.tax.toFixed(2),
            v.total.toFixed(2),
          ]);
        return {
          headers: ['Date', 'Valid orders', 'Subtotal (INR)', 'Tax (INR)', 'Total (INR)'],
          rows,
          filename: `namma-canteen-sales-${stamp}.csv`,
          dated: true,
        };
      }
      case 'orders':
        return {
          headers: ['Token', 'Created', 'Customer', 'Stall', 'Items', 'Status', 'Payment', 'Pay status', 'Total (INR)'],
          rows: orders
            .filter((o) => inRange(o.createdAt))
            .map((o) => [
              o.token,
              formatShortDateTime(o.createdAt),
              o.studentName,
              stallName(o.stallId),
              o.items.map((i) => `${i.quantity}x ${i.nameSnapshot}`).join('; '),
              o.status,
              formatPaymentMethod(o.paymentMethod),
              o.paymentStatus,
              o.total.toFixed(2),
            ]),
          filename: `namma-canteen-orders-${stamp}.csv`,
          dated: true,
        };
      case 'payments':
        return {
          headers: ['Reference', 'Token', 'Student', 'Method', 'Amount (INR)', 'Status', 'Simulated', 'Recorded by', 'Created'],
          rows: payments
            .filter((p) => inRange(p.createdAt))
            .map((p) => [
              p.reference,
              p.tokenSnapshot,
              p.studentName,
              formatPaymentMethod(p.method),
              p.amount.toFixed(2),
              p.status,
              p.isSimulated ? 'Yes' : 'No',
              p.recordedBy ?? '',
              formatShortDateTime(p.createdAt),
            ]),
          filename: `namma-canteen-payments-${stamp}.csv`,
          dated: true,
        };
      case 'wallet':
        return {
          headers: ['Created', 'Student', 'Type', 'Reference', 'Amount (INR)', 'Balance after (INR)', 'Reason'],
          rows: walletTransactions
            .filter((t) => inRange(t.createdAt))
            .map((t) => [
              formatShortDateTime(t.createdAt),
              studentName(t.studentId),
              t.type,
              t.reference,
              t.amount.toFixed(2),
              t.balanceAfter.toFixed(2),
              t.reason ?? '',
            ]),
          filename: `namma-canteen-wallet-ledger-${stamp}.csv`,
          dated: true,
        };
      case 'cancellations':
        return {
          headers: ['Token', 'Created', 'Customer', 'Reason code', 'Note', 'prep_started', 'Total (INR)'],
          rows: orders
            .filter((o) => o.status === 'cancelled' && inRange(o.createdAt))
            .map((o) => [
              o.token,
              formatShortDateTime(o.createdAt),
              o.studentName,
              o.cancelReasonCode ?? '—',
              o.cancelNote ?? '',
              String(o.prepStarted),
              o.total.toFixed(2),
            ]),
          filename: `namma-canteen-cancellations-${stamp}.csv`,
          dated: true,
        };
      case 'inventory':
        return {
          headers: ['Item', 'Stall', 'Price (INR)', 'Stock count', 'Available', 'Packaged restockable'],
          rows: menuItems
            .filter((m) => !m.isArchived)
            .map((m) => [
              m.name,
              stallName(m.stallId),
              m.price.toFixed(2),
              m.stockCount,
              m.manualAvailable ? 'Yes' : 'No',
              m.isRestockEligible ? 'Yes' : 'No',
            ]),
          filename: `namma-canteen-inventory-${stamp}.csv`,
          dated: false,
        };
      case 'wastage':
        return {
          headers: ['Date', 'Item', 'Portions', 'Est. cost (INR)', 'Reason', 'Logged by'],
          rows: wastageRecords
            .filter((w) => inRange(w.createdAt))
            .map((w) => [
              w.date,
              w.foodItemName,
              w.portions,
              w.estimatedCost.toFixed(2),
              w.reason,
              w.actorLabel,
            ]),
          filename: `namma-canteen-wastage-${stamp}.csv`,
          dated: true,
        };
      case 'missed_pickups':
        return {
          headers: ['Token', 'Updated', 'Student', 'Payment', 'Total (INR)', 'Resolution', 'prep_started'],
          rows: orders
            .filter((o) => o.status === 'missed_pickup' && inRange(o.updatedAt))
            .map((o) => [
              o.token,
              formatShortDateTime(o.updatedAt),
              o.studentName,
              formatPaymentMethod(o.paymentMethod),
              o.total.toFixed(2),
              o.missedResolution ?? 'pending',
              String(o.prepStarted),
            ]),
          filename: `namma-canteen-missed-pickups-${stamp}.csv`,
          dated: true,
        };
      case 'stalls':
        return {
          headers: ['Stall', 'Status', 'Active items', 'Total orders', 'Collected', 'Revenue excl. cancelled (INR)'],
          rows: stalls.map((s) => {
            const list = orders.filter((o) => o.stallId === s.id);
            const rev = list
              .filter((o) => o.status !== 'cancelled' && o.status !== 'failed')
              .reduce((sum, o) => sum + o.total, 0);
            return [
              s.name,
              s.isActive ? 'Open' : 'Closed',
              menuItems.filter((m) => !m.isArchived && m.stallId === s.id).length,
              list.length,
              list.filter((o) => o.status === 'collected').length,
              rev.toFixed(2),
            ];
          }),
          filename: `namma-canteen-stalls-${stamp}.csv`,
          dated: false,
        };
    }
  }, [category, dateFrom, dateTo, menuItems, orders, payments, stalls, students, walletTransactions, wastageRecords]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-87, FR-88"
        title="Reports"
        description="Preview tabular operational extracts and download them directly as CSV files."
        actions={
          <>
            <Link
              to="/admin/analytics"
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink hover:bg-surface-subtle whitespace-nowrap"
            >
              Open analytics
            </Link>
            <Button
              disabled={report.rows.length === 0}
              onClick={() => downloadCsv(report.filename, report.headers, report.rows)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download CSV ({report.rows.length})</span>
            </Button>
          </>
        }
      />

      <ScopeNote track="track-b">
        CSV export generates an RFC-4180 file client-side from live PostgreSQL records loaded for
        this workspace. PDF report generation is intentionally omitted rather than simulated.
      </ScopeNote>

      <div role="tablist" aria-label="Report categories" className="flex flex-wrap gap-2">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={category === t.id}
            onClick={() => setCategory(t.id)}
            className={cn(
              'min-h-9 rounded-lg border px-3 text-xs font-medium cursor-pointer whitespace-nowrap',
              category === t.id
                ? 'border-charcoal bg-charcoal text-white'
                : 'border-line bg-surface text-ink-secondary hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {report.dated && (
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="rep-from" className="block text-xs font-medium text-ink">
              From date
            </label>
            <input
              id="rep-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
            />
          </div>
          <div>
            <label htmlFor="rep-to" className="block text-xs font-medium text-ink">
              To date
            </label>
            <input
              id="rep-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
            />
          </div>
          {(dateFrom || dateTo) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
            >
              Clear dates
            </Button>
          )}
        </div>
      )}

      {report.rows.length === 0 ? (
        <EmptyState
          title="No rows for this report"
          description="Try widening the date range or selecting another report category."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead className="border-b border-line bg-surface-subtle font-medium text-ink-secondary">
              <tr>
                {report.headers.map((h) => (
                  <th key={h} className="px-4 py-3 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {report.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-canvas/60">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-2.5 text-ink-secondary tabular-nums">
                      {String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
