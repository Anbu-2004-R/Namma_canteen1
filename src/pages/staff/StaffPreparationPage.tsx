import { Button, PageHeader } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { OrderStatus } from '../../types';
import { formatShortTime } from '../../utils';

const COLUMNS: Array<{ status: OrderStatus; title: string; next?: OrderStatus; actionLabel?: string }> = [
  { status: 'received', title: 'Pending', next: 'accepted', actionLabel: 'Confirm' },
  { status: 'accepted', title: 'Confirmed', next: 'preparing', actionLabel: 'Start prep' },
  { status: 'preparing', title: 'Preparing', next: 'ready', actionLabel: 'Mark ready' },
  { status: 'ready', title: 'Ready', next: 'collected', actionLabel: 'Complete' },
  { status: 'collected', title: 'Completed' },
];

export function StaffPreparationPage() {
  useDocumentTitle('Order Preparation Board');
  const { advanceOrderStatus, getNextAllowedStatuses, orders } = useAppState();

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H19"
        title="Order preparation board"
        description="Track kitchen orders stage by stage from Pending to Completed."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {COLUMNS.map((col) => {
          const items = orders
            .filter((o) => o.status === col.status)
            .sort((a, b) =>
              col.status === 'collected'
                ? new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
                : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
            )
            .slice(0, col.status === 'collected' ? 5 : 20);

          return (
            <section
              key={col.status}
              aria-label={col.title}
              className="flex flex-col rounded-xl border border-line bg-surface-subtle p-3"
            >
              <div className="flex items-center justify-between px-1 pb-2.5">
                <h2 className="font-display text-sm font-semibold text-ink">{col.title}</h2>
                <span className="font-mono text-xs text-ink-muted tabular-nums">{items.length}</span>
              </div>

              <div className="space-y-2.5">
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-line bg-surface px-3 py-6 text-center text-xs text-ink-muted">
                    Empty
                  </p>
                ) : (
                  items.map((order) => {
                    const allowed = getNextAllowedStatuses(order);
                    const canDirectReady = col.status === 'accepted' && allowed.includes('ready');
                    return (
                      <article key={order.id} className="rounded-lg border border-line bg-surface p-3 shadow-card">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-ink tabular-nums">
                            {order.token}
                          </span>
                          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                            {formatShortTime(order.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-ink-secondary">{order.studentName}</p>
                        <ul className="mt-2 space-y-0.5 text-xs text-ink">
                          {order.items.map((i) => (
                            <li key={i.id}>
                              {i.quantity}× {i.nameSnapshot}
                              {i.notes && <span className="block text-[11px] text-warning">{i.notes}</span>}
                            </li>
                          ))}
                        </ul>
                        {col.next && col.actionLabel && (
                          <div className="mt-3 flex flex-col gap-1.5">
                            <Button
                              size="sm"
                              variant={col.status === 'preparing' ? 'success' : col.status === 'ready' ? 'secondary' : 'primary'}
                              className="w-full"
                              onClick={() => advanceOrderStatus(order.id, col.next!)}
                            >
                              {col.actionLabel}
                            </Button>
                            {canDirectReady && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="w-full"
                                onClick={() => advanceOrderStatus(order.id, 'ready')}
                              >
                                Snack direct ready
                              </Button>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
