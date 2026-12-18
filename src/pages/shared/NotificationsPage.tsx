import { CheckCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, EmptyState, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { NotificationType, UserRole } from '../../types';
import { cn, formatShortDateTime } from '../../utils';

const TYPE_LABELS: Record<NotificationType, string> = {
  order: 'Order',
  pickup: 'Pickup',
  payment: 'Payment',
  stock: 'Stock',
  complaint: 'Complaint',
  system: 'Announcement',
};

export function NotificationsPage({ role, embedded = false }: { role: UserRole; embedded?: boolean }) {
  useDocumentTitle(embedded ? 'Announcements & Notices' : 'Notifications');
  const { activeStudent, markAllNotificationsRead, markNotificationRead, notifications } = useAppState();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');

  const scoped = useMemo(
    () =>
      notifications.filter(
        (n) =>
          (n.targetRole === 'all' || n.targetRole === role) &&
          (!n.userId || (role === 'student' && n.userId === activeStudent?.id)),
      ),
    [activeStudent?.id, notifications, role],
  );

  const visible = useMemo(
    () =>
      scoped.filter((n) => {
        if (filter === 'unread' && n.isRead) return false;
        if (typeFilter !== 'all' && n.type !== typeFilter) return false;
        return true;
      }),
    [filter, scoped, typeFilter],
  );

  const unreadCount = scoped.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-5">
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-ink">Admin alerts feed</h2>
          {unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={() => markAllNotificationsRead(role)}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span>Mark all read ({unreadCount})</span>
            </Button>
          )}
        </div>
      ) : (
        <>
          <PageHeader
            kicker="Track A (R1) · Interactive frontend demo · FR-80"
            title="Notifications"
            description="Order status updates, pickup alerts, stock warnings, and administrative announcements."
            actions={
              unreadCount > 0 ? (
                <Button variant="outline" onClick={() => markAllNotificationsRead(role)}>
                  <CheckCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Mark all read ({unreadCount})</span>
                </Button>
              ) : undefined
            }
          />

          <ScopeNote track="track-a">
            Demonstration in-app notifications generated from local workspace actions. No push, SMS, or
            WebSocket delivery service is connected.
          </ScopeNote>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'unread'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setFilter(mode)}
            className={cn(
              'min-h-9 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
              filter === mode
                ? 'border-charcoal bg-charcoal text-white'
                : 'border-line bg-surface text-ink-secondary hover:text-ink',
            )}
          >
            {mode === 'all' ? `All (${scoped.length})` : `Unread (${unreadCount})`}
          </button>
        ))}
        <select
          aria-label="Filter notifications by category"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | NotificationType)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All categories</option>
          {(Object.keys(TYPE_LABELS) as NotificationType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No notifications to show"
          description={filter === 'unread' ? 'You have caught up on all alerts.' : 'Events triggered across orders and stock will appear here.'}
          action={
            filter === 'unread' || typeFilter !== 'all' ? (
              <Button variant="outline" onClick={() => { setFilter('all'); setTypeFilter('all'); }}>
                Show all
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
          {visible.map((item) => (
            <li
              key={item.id}
              className={cn(
                'flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-start',
                !item.isRead && 'bg-action-soft/40',
              )}
            >
              <div className="min-w-0">
                <p className="text-xs text-ink-muted">
                  <span className={cn('font-medium', !item.isRead ? 'text-action' : 'text-ink-secondary')}>
                    {TYPE_LABELS[item.type]}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{formatShortDateTime(item.createdAt)}</span>
                  {!item.isRead && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-medium text-brand">Unread</span>
                    </>
                  )}
                </p>
                <p className="mt-1 text-sm font-semibold text-ink">{item.title}</p>
                <p className="mt-0.5 text-sm text-ink-secondary">{item.message}</p>
              </div>
              {!item.isRead && (
                <Button variant="outline" size="sm" onClick={() => markNotificationRead(item.id)}>
                  Mark read
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
