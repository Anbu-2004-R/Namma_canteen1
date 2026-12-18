import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { formatShortDateTime } from '../../utils';

export function AdminAuditLogsPage() {
  useDocumentTitle('Audit Logs');
  const { auditLogs } = useAppState();
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const actionTypes = useMemo(
    () => Array.from(new Set(auditLogs.map((a) => a.action))).sort(),
    [auditLogs],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs
      .filter((entry) => {
        if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
        if (!q) return true;
        return (
          entry.action.toLowerCase().includes(q) ||
          entry.actorLabel.toLowerCase().includes(q) ||
          entry.entity.toLowerCase().includes(q) ||
          entry.entityId.toLowerCase().includes(q) ||
          JSON.stringify(entry.details).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [actionFilter, auditLogs, query]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H09, FR-107 · Read-only"
        title="Audit logs"
        description="Append-only trail of critical actions including orders, expiries, ID card PIN events, price changes, and permissions."
      />

      <ScopeNote track="track-b">
        Audit log entries cannot be edited or deleted from this interface. In production, these
        records are written server-side into an append-only database table.
      </ScopeNote>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, token, or details..."
            aria-label="Search audit logs"
            className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
          />
        </div>
        <select
          aria-label="Filter by action type"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All actions ({auditLogs.length})</option>
          {actionTypes.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <EmptyState title="No audit events match" description="Try clearing the search or action filter." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((entry) => {
                const detailPairs = Object.entries(entry.details)
                  .map(([k, v]) => `${k}: ${String(v)}`)
                  .join(' · ');
                return (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums whitespace-nowrap">
                      {formatShortDateTime(entry.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-ink whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">{entry.actorLabel}</td>
                    <td className="px-4 py-3 text-xs text-ink-secondary whitespace-nowrap">
                      {entry.entity} <span className="font-mono text-ink">{entry.entityId}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-muted">
                      {detailPairs || '—'}
                    </td>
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
