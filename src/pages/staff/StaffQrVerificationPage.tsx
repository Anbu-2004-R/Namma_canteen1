import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  XCircle,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button, EmptyState, OrderStatusIndicator, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { Order } from '../../types';
import { cn, formatCurrency, formatPaymentMethod } from '../../utils';

type VerifyOutcome = {
  state: 'collected' | 'invalid' | 'already_used' | 'not_ready' | 'inactive';
  message: string;
  order?: Order;
};

const OUTCOME_STYLE: Record<
  VerifyOutcome['state'],
  { box: string; icon: typeof CheckCircle2; heading: string }
> = {
  collected: {
    box: 'border-success-border bg-success-soft text-success',
    icon: CheckCircle2,
    heading: 'Pickup verified & completed',
  },
  not_ready: {
    box: 'border-warning-border bg-warning-soft text-warning',
    icon: AlertTriangle,
    heading: 'Order not ready for pickup',
  },
  already_used: {
    box: 'border-info-border bg-info-soft text-info',
    icon: AlertCircle,
    heading: 'Token already collected',
  },
  inactive: {
    box: 'border-danger-border bg-danger-soft text-danger',
    icon: XCircle,
    heading: 'Token is inactive',
  },
  invalid: {
    box: 'border-danger-border bg-danger-soft text-danger',
    icon: XCircle,
    heading: 'Token not found',
  },
};

export function StaffQrVerificationPage() {
  useDocumentTitle('QR Token Verification');
  const { orders, stalls, verifyAndCollectToken } = useAppState();

  const [scannerOpen, setScannerOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [recordCash, setRecordCash] = useState(true);
  const [outcome, setOutcome] = useState<VerifyOutcome | null>(null);

  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === 'ready'),
    [orders],
  );

  const sampleNonReady = useMemo(
    () => orders.find((o) => o.status === 'preparing' || o.status === 'accepted' || o.status === 'received'),
    [orders],
  );
  const sampleCollected = useMemo(
    () => orders.find((o) => o.status === 'collected'),
    [orders],
  );

  const runVerify = async (value: string) => {
    const res = await verifyAndCollectToken(value, recordCash);
    setOutcome({
      state: res.data?.state ?? 'invalid',
      message: res.message,
      order: res.data?.order,
    });
    if (res.ok) setTokenInput('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runVerify(tokenInput);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-57, FR-68"
        title="QR token verification"
        description="Verify a student token at the pickup counter and mark the order Collected."
        actions={
          <Button variant="outline" onClick={() => setScannerOpen((v) => !v)}>
            {scannerOpen ? (
              <>
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                <span>Hide scanner frame</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Open demo scanner frame</span>
              </>
            )}
          </Button>
        }
      />

      <ScopeNote track="track-b">
        Token verification runs against PostgreSQL and verifies optional HMAC-SHA256 pass
        signatures (paste <span className="font-mono">TOKEN|SIGNATURE</span> or enter the token
        number directly). Camera capture is optional; use a Ready token shortcut below to simulate a
        scan.
      </ScopeNote>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {scannerOpen && (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-line-strong bg-charcoal px-6 py-10 text-center text-white">
              <div className="flex h-36 w-36 items-center justify-center rounded-xl border-2 border-brand-accent/80 bg-white/5">
                <QrCode className="h-16 w-16 text-brand-accent" aria-hidden="true" />
              </div>
              <p className="mt-4 text-sm font-medium">Simulated scanner viewfinder</p>
              <p className="mt-1 max-w-sm text-xs text-white/70">
                Camera capture is not used in this frontend demo. Click any Ready token on the right
                to simulate scanning its pass.
              </p>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card"
          >
            <div>
              <label htmlFor="verify-token-input" className="block text-xs font-medium text-ink">
                Token number
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id="verify-token-input"
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="e.g. NC-001 or NC-001|<signature>"
                  autoComplete="off"
                  className="min-h-11 flex-1 rounded-lg border border-line bg-canvas px-3.5 font-mono text-base font-semibold tracking-wider text-ink"
                />
                <Button type="submit" size="lg">
                  Verify &amp; collect
                </Button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={recordCash}
                onChange={(e) => setRecordCash(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line accent-action"
              />
              <span>
                Automatically record counter cash payment if the order&apos;s payment status is
                still Pending.
              </span>
            </label>
          </form>

          {outcome && (() => {
            const style = OUTCOME_STYLE[outcome.state];
            const Icon = style.icon;
            const stall = outcome.order
              ? stalls.find((s) => s.id === outcome.order?.stallId)
              : undefined;
            return (
              <div
                role="status"
                aria-live="polite"
                className={cn('rounded-xl border p-5', style.box)}
              >
                <div className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-base font-semibold">{style.heading}</h2>
                    <p className="mt-1 text-sm">{outcome.message}</p>
                    {outcome.order && (
                      <div className="mt-3 border-t border-current/15 pt-3 text-xs">
                        <p className="font-medium">
                          {outcome.order.token} · {outcome.order.studentName} · {stall?.name}
                        </p>
                        <p className="mt-0.5 opacity-90">
                          {outcome.order.items
                            .map((i) => `${i.quantity}× ${i.nameSnapshot}`)
                            .join(', ')}{' '}
                          · {formatCurrency(outcome.order.total)} ·{' '}
                          {formatPaymentMethod(outcome.order.paymentMethod)} (
                          {outcome.state === 'collected' &&
                          recordCash &&
                          outcome.order.paymentStatus === 'pending'
                            ? 'paid'
                            : outcome.order.paymentStatus}
                          )
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="font-display text-sm font-semibold text-ink">
              Test verification states
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Use these shortcuts to preview how non-ready, reused, or invalid tokens respond.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {sampleNonReady && (
                <Button variant="outline" size="sm" onClick={() => { setTokenInput(sampleNonReady.token); runVerify(sampleNonReady.token); }}>
                  Not ready ({sampleNonReady.token})
                </Button>
              )}
              {sampleCollected && (
                <Button variant="outline" size="sm" onClick={() => { setTokenInput(sampleCollected.token); runVerify(sampleCollected.token); }}>
                  Already used ({sampleCollected.token})
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => { setTokenInput('NC-999'); runVerify('NC-999'); }}>
                Invalid (NC-999)
              </Button>
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-ink">
            Ready orders ({readyOrders.length})
          </h2>
          {readyOrders.length === 0 ? (
            <EmptyState
              title="No Ready tokens"
              description="Mark an order Ready in the live queue or preparation board to test pickup collection."
            />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
              {readyOrders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-base font-bold text-ink tabular-nums">
                        {order.token}
                      </span>
                      <OrderStatusIndicator status={order.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-secondary">
                      {order.studentName} · {formatCurrency(order.total)} ·{' '}
                      <span className={order.paymentStatus === 'pending' ? 'font-medium text-warning' : ''}>
                        {order.paymentStatus}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => setTokenInput(order.token)}>
                      Fill
                    </Button>
                    <Button
                      variant="success"
                      size="sm"
                      onClick={() =>
                        void runVerify(order.qrSignature ? `${order.token}|${order.qrSignature}` : order.token)
                      }
                    >
                      Verify scan
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
