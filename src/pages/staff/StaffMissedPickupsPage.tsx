import { AlertTriangle, Clock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  EmptyState,
  OrderStatusIndicator,
  PageHeader,
  ProgressBar,
  ScopeNote,
  StatCard,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { formatCurrency, formatPaymentMethod, formatShortDateTime, formatShortTime } from '../../utils';

const RESOLUTION_LABELS: Record<string, string> = {
  refunded_80: '80% demo wallet refunded · 20% retained',
  restocked: 'Packaged snack returned to stock',
  wastage_logged: 'Logged as wastage',
  pending: 'Pending review',
};

export function StaffMissedPickupsPage() {
  useDocumentTitle('Missed Pickups');
  const { expireReadyOrder, orders, settings, stalls } = useAppState();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const readyOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'ready')
        .sort((a, b) => new Date(a.readyAt ?? a.updatedAt).getTime() - new Date(b.readyAt ?? b.updatedAt).getTime()),
    [orders],
  );

  const missedOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'missed_pickup')
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [orders],
  );

  const pastGraceCount = readyOrders.filter((o) => {
    const mins = (nowMs - new Date(o.readyAt ?? o.updatedAt).getTime()) / 60_000;
    return mins >= settings.gracePeriodMinutes;
  }).length;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H07, FR-H08, D-1, D-6"
        title="Missed-pickup management"
        description="Monitor orders waiting at the pickup counter and expire uncollected orders after the grace period."
        actions={
          <Link
            to="/admin/settings"
            className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink hover:bg-surface-subtle whitespace-nowrap"
          >
            Demo Mode: {settings.demoMode ? 'On' : 'Off'}
          </Link>
        }
      />

      <ScopeNote track="track-b">
        Expiring a Ready order runs once per order. Paid demo wallet orders receive an automatic
        80% refund with 20% retained. Unprepped, restock-eligible packaged snacks return to stock;
        prepared dishes are recorded as wastage.
      </ScopeNote>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Ready at counter" value={readyOrders.length} />
        <StatCard
          label="Past grace period"
          value={pastGraceCount}
          tone={pastGraceCount > 0 ? 'danger' : 'success'}
          hint={`Window: ${settings.gracePeriodMinutes} min`}
        />
        <StatCard label="Processed missed pickups" value={missedOrders.length} />
        <StatCard
          label="Demo expiry override"
          value={settings.demoMode ? 'Enabled' : 'Disabled'}
          tone={settings.demoMode ? 'warning' : 'default'}
          hint="Gated by Admin Settings (FR-H08)"
          to="/admin/settings"
        />
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-ink">
          Ready orders awaiting pickup
        </h2>
        {readyOrders.length === 0 ? (
          <EmptyState
            title="No Ready orders waiting"
            description="Orders marked Ready appear here with a live elapsed timer against the grace period."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {readyOrders.map((order) => {
              const readyAtIso = order.readyAt ?? order.updatedAt;
              const elapsedMins = Math.max(0, Math.floor((nowMs - new Date(readyAtIso).getTime()) / 60_000));
              const ratio = elapsedMins / Math.max(1, settings.gracePeriodMinutes);
              const isPastGrace = elapsedMins >= settings.gracePeriodMinutes;
              const stall = stalls.find((s) => s.id === order.stallId);
              const refundPreview = Math.round(order.total * 0.8 * 100) / 100;
              const retainedPreview = Math.round((order.total - refundPreview) * 100) / 100;
              const willRestock = !order.prepStarted && order.items.some((i) => i.isRestockEligible);

              return (
                <article
                  key={order.id}
                  className="rounded-xl border border-line bg-surface p-5 shadow-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xl font-bold text-ink tabular-nums">
                        {order.token}
                      </span>
                      <OrderStatusIndicator status={order.status} />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                        isPastGrace ? 'text-danger' : 'text-ink-secondary'
                      }`}
                    >
                      {isPastGrace ? (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {elapsedMins} / {settings.gracePeriodMinutes} min
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-ink-secondary">
                    <span className="font-medium text-ink">{order.studentName}</span> · {stall?.name} ·
                    Ready since {formatShortTime(readyAtIso)}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {order.items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')} ·{' '}
                    <span className="font-mono tabular-nums">{formatCurrency(order.total)}</span>
                  </p>

                  <ProgressBar
                    ratio={ratio}
                    tone={isPastGrace ? 'danger' : ratio >= 0.7 ? 'warning' : 'success'}
                    label={`Grace period progress for ${order.token}`}
                    className="mt-3"
                  />

                  <p className="mt-3 text-xs text-ink-secondary">
                    If expired:{' '}
                    {order.paymentMethod === 'wallet' && order.paymentStatus === 'paid'
                      ? `${formatCurrency(refundPreview)} (80%) refunded, ${formatCurrency(retainedPreview)} retained`
                      : `${formatPaymentMethod(order.paymentMethod)} — no automatic wallet refund`}
                    {' · '}
                    {willRestock ? 'packaged items restocked' : 'logged as wastage'}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={!isPastGrace}
                      onClick={() => expireReadyOrder(order.id, false)}
                    >
                      Expire order
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!settings.demoMode}
                      onClick={() => expireReadyOrder(order.id, true)}
                    >
                      Demo expiry (skip grace)
                    </Button>
                  </div>
                  {!settings.demoMode && (
                    <p className="mt-2 text-[11px] text-ink-muted">
                      Demo expiry is disabled while Demo Mode is off. Enable it in Admin Settings to
                      skip the {settings.gracePeriodMinutes}-minute grace period.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-ink">
          Processed missed pickups
        </h2>
        {missedOrders.length === 0 ? (
          <EmptyState
            title="No expired orders yet"
            description="Once a Ready order is expired, its refund and stock or wastage resolution are recorded here."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Order total</th>
                  <th className="px-4 py-3">Resolution</th>
                  <th className="px-4 py-3">prep_started</th>
                  <th className="px-4 py-3">Processed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {missedOrders.map((order) => {
                  const refund = Math.round(order.total * 0.8 * 100) / 100;
                  return (
                    <tr key={order.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-ink">{order.token}</td>
                      <td className="px-4 py-3 text-ink-secondary">{order.studentName}</td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">
                        {formatPaymentMethod(order.paymentMethod)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatCurrency(order.total)}
                        {order.paymentMethod === 'wallet' && (
                          <span className="block text-[11px] text-success">
                            Refund: {formatCurrency(refund)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">
                        {RESOLUTION_LABELS[order.missedResolution ?? 'pending']}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                        {String(order.prepStarted)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                        {formatShortDateTime(order.updatedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
