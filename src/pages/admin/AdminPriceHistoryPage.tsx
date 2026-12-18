import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { cn, formatCurrency, formatShortDateTime } from '../../utils';

export function AdminPriceHistoryPage() {
  useDocumentTitle('Price History');
  const { priceHistory } = useAppState();
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return priceHistory
      .filter(
        (p) =>
          !q ||
          p.foodItemName.toLowerCase().includes(q) ||
          p.changedBy.toLowerCase().includes(q),
      )
      .sort((a, b) => new Date(b.effectiveAt).getTime() - new Date(a.effectiveAt).getTime());
  }, [priceHistory, query]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-21, BR-08"
        title="Price history"
        description="Chronological record of previous and updated menu prices. Existing orders retain their locked unit prices."
      />

      <ScopeNote track="track-a">
        Update any item price from Menu Management to append a new immutable entry here and in the
        Audit Log.
      </ScopeNote>

      <div className="relative max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by dish or admin..."
          aria-label="Filter price history"
          className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No price changes recorded"
          description="Price updates applied via Menu Management will appear here with previous and new values."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Effective at</th>
                <th className="px-4 py-3">Menu item</th>
                <th className="px-4 py-3 text-right">Previous</th>
                <th className="px-4 py-3 text-right">Updated</th>
                <th className="px-4 py-3 text-right">Change</th>
                <th className="px-4 py-3">Changed by</th>
                <th className="px-4 py-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((entry) => {
                const diff = entry.newPrice - entry.oldPrice;
                const pct = entry.oldPrice > 0 ? Math.round((diff / entry.oldPrice) * 100) : 0;
                return (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                      {formatShortDateTime(entry.effectiveAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{entry.foodItemName}</td>
                    <td className="px-4 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {formatCurrency(entry.oldPrice)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                      {formatCurrency(entry.newPrice)}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums',
                        diff > 0 ? 'text-brand' : 'text-success',
                      )}
                    >
                      {diff > 0 ? `+${formatCurrency(diff)}` : formatCurrency(diff)} ({pct > 0 ? `+${pct}%` : `${pct}%`})
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">{entry.changedBy}</td>
                    <td className="px-4 py-3 text-xs capitalize text-ink-muted">{entry.source}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
