import { ArrowLeft, CheckCircle2, Star } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Button,
  EmptyState,
  Modal,
  OrderStatusIndicator,
  OrderTimeline,
  PageHeader,
  TokenQrPass,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import {
  cn,
  estimateTrackBWaitMinutes,
  formatCurrency,
  formatPaymentMethod,
  formatShortDateTime,
  isActiveOrderStatus,
} from '../../utils';

export function StudentOrderDetailPage() {
  const { orderId } = useParams();
  const [searchParams] = useSearchParams();
  const justConfirmed = searchParams.get('confirmed') === '1';
  const {
    activeStudent,
    cancelOrder,
    canteen,
    feedback,
    orders,
    queuePositions,
    stalls,
    submitFeedback,
  } = useAppState();

  const order = useMemo(
    () => orders.find((o) => (o.id === orderId || o.token === orderId) && o.studentId === activeStudent?.id),
    [activeStudent?.id, orderId, orders],
  );

  useDocumentTitle(order ? `Order ${order.token}` : 'Order Tracking');

  const [cancelOpen, setCancelOpen] = useState(false);
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [comment, setComment] = useState('');

  if (!order) {
    return (
      <div className="space-y-6">
        <Link to="/student/orders" className="inline-flex items-center gap-1.5 text-xs font-medium text-action hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to My Orders</span>
        </Link>
        <EmptyState
          title="Order not found"
          description="This order either does not exist or belongs to a different student account (FR-H20 isolation)."
        />
      </div>
    );
  }

  const stall = stalls.find((s) => s.id === order.stallId);
  const serverQueue = queuePositions[order.id];
  const activeAhead =
    serverQueue?.ahead ??
    orders.filter(
      (o) =>
        o.id !== order.id &&
        (o.status === 'received' || o.status === 'accepted' || o.status === 'preparing') &&
        new Date(o.createdAt).getTime() < new Date(order.createdAt).getTime(),
    ).length;
  const estWait = serverQueue?.estimatedWaitMinutes ?? estimateTrackBWaitMinutes(activeAhead);
  const canCancel = order.status === 'received' || order.status === 'accepted';
  const existingFeedback = feedback.find((f) => f.orderId === order.id);

  const handleFeedback = async (event: FormEvent) => {
    event.preventDefault();
    const res = await submitFeedback({ orderId: order.id, rating, comment });
    if (res.ok) setComment('');
  };

  return (
    <div className="space-y-6">
      <Link to="/student/orders" className="inline-flex items-center gap-1.5 text-xs font-medium text-action hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to My Orders</span>
      </Link>

      {justConfirmed && (
        <div className="flex items-start gap-3 rounded-xl border border-success-border bg-success-soft px-4 py-3 text-sm text-success">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Order confirmed — token {order.token}</p>
            <p className="mt-0.5 text-xs opacity-90">
              Your order has been sent to the kitchen queue. Status updates appear live below.
            </p>
          </div>
        </div>
      )}

      <PageHeader
        kicker={`Track B · FR-H13 · ${formatShortDateTime(order.createdAt)}`}
        title={`Order ${order.token}`}
        description={`${stall?.name ?? canteen.name} · ${order.pickupLabel ?? 'Counter pickup'}`}
        actions={
          <div className="flex items-center gap-3">
            <OrderStatusIndicator status={order.status} />
            {canCancel && (
              <Button variant="outline" size="sm" onClick={() => setCancelOpen(true)}>
                Cancel order
              </Button>
            )}
          </div>
        }
      />

      {/* Wait estimate banner */}
      {isActiveOrderStatus(order.status) && (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-medium text-ink-muted">Live order tracking</p>
              <p className="mt-1 font-display text-xl font-bold text-ink">
                {order.status === 'ready'
                  ? 'Ready for pickup at the counter'
                  : `About ${estWait} minutes (estimate)`}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {order.status === 'ready'
                  ? 'Present your pickup pass or token within 15 minutes.'
                  : `Queue position: #${activeAhead + 1} · Calculated as 4 min × ${activeAhead} active order(s) ahead + 3 min (FR-H13 estimate).`}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-ink-muted">Payment</p>
              <p className="text-sm font-medium text-ink">{formatPaymentMethod(order.paymentMethod)}</p>
              <p className="text-xs capitalize text-ink-secondary">{order.paymentStatus}</p>
            </div>
          </div>

          <div className="mt-5">
            <OrderTimeline status={order.status} prepStarted={order.prepStarted} />
          </div>
        </section>
      )}

      {!isActiveOrderStatus(order.status) && (
        <OrderTimeline status={order.status} prepStarted={order.prepStarted} />
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Receipt */}
          <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="font-display text-base font-semibold text-ink">Order receipt</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Unit prices were locked when this order was placed (BR-13).
            </p>
            <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-ink">
                      {item.quantity}× {item.nameSnapshot}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {formatCurrency(item.unitPrice)} each
                      {item.isRestockEligible ? ' · Packaged snack' : ''}
                    </p>
                    {item.notes && <p className="mt-0.5 text-xs text-ink-secondary">Note: {item.notes}</p>}
                  </div>
                  <span className="font-mono text-sm font-medium text-ink tabular-nums">
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-2 border-t border-line pt-3 text-sm">
              <div className="flex justify-between text-ink-secondary">
                <dt>Subtotal</dt>
                <dd className="font-mono tabular-nums text-ink">{formatCurrency(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <dt>Tax</dt>
                <dd className="font-mono tabular-nums text-ink">{formatCurrency(order.taxAmount)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2.5 font-semibold text-ink">
                <dt>Total</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(order.total)}</dd>
              </div>
            </dl>
          </section>

          {/* Status event history */}
          <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="font-display text-base font-semibold text-ink">Status history</h2>
            <ol className="mt-3 divide-y divide-line text-xs">
              {order.timeline.map((evt, idx) => (
                <li key={`${evt.status}-${idx}`} className="flex items-start justify-between gap-3 py-2.5">
                  <div>
                    <OrderStatusIndicator status={evt.status} />
                    <p className="mt-0.5 text-ink-secondary">
                      By {evt.actorLabel}
                      {evt.note ? ` · ${evt.note}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-ink-muted tabular-nums whitespace-nowrap">
                    {formatShortDateTime(evt.at)}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {/* Feedback for collected order */}
          {order.status === 'collected' && (
            <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
              <h2 className="font-display text-base font-semibold text-ink">Rate this order</h2>
              {existingFeedback ? (
                <div className="mt-3 text-sm text-ink-secondary">
                  <p className="font-medium text-ink tabular-nums">
                    Your rating: {existingFeedback.rating} / 5
                  </p>
                  {existingFeedback.comment && <p className="mt-1">{existingFeedback.comment}</p>}
                  <p className="mt-1 text-xs text-ink-muted">Each collected order can be rated once (FR-84).</p>
                </div>
              ) : (
                <form onSubmit={(e) => void handleFeedback(e)} className="mt-3 space-y-3">
                  <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
                    {([1, 2, 3, 4, 5] as const).map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`${star} star${star === 1 ? '' : 's'}`}
                        aria-pressed={rating === star}
                        onClick={() => setRating(star)}
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className={cn(
                            'h-5 w-5',
                            star <= rating ? 'fill-brand-accent text-brand-accent' : 'text-line-strong',
                          )}
                        />
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share optional feedback on food quality or pickup speed..."
                    className="w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink"
                  />
                  <Button type="submit" size="sm">
                    Submit feedback
                  </Button>
                </form>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <TokenQrPass
            token={order.token}
            canteenName={canteen.name}
            pickupLabel={order.pickupLabel}
            studentName={order.studentName}
            signature={order.qrSignature}
          />
          <div className="rounded-xl border border-line bg-surface p-4 text-xs text-ink-secondary shadow-card">
            <p className="font-medium text-ink">Need help with this order?</p>
            <p className="mt-1">
              Submit a ticket referencing token <span className="font-mono text-ink">{order.token}</span>.
            </p>
            <Link
              to={`/student/support?orderId=${order.id}`}
              className="mt-2 inline-block font-medium text-action hover:underline"
            >
              Open Complaints &amp; Feedback
            </Link>
          </div>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Cancel order ${order.token}?`}
        description="Student cancellations are permitted before kitchen preparation begins (BR-04)."
        size="sm"
      >
        <p className="text-sm text-ink-secondary">
          {order.paymentMethod === 'wallet' && order.paymentStatus === 'paid'
            ? `${formatCurrency(order.total)} will be refunded to your demonstration wallet and reserved portions will return to stock.`
            : 'Portions will return to demo stock and no counter payment will be due.'}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCancelOpen(false)}>
            Keep order
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              await cancelOrder(order.id, 'STUDENT_CANCELLED', 'Cancelled before preparation');
              setCancelOpen(false);
            }}
          >
            Confirm cancel
          </Button>
        </div>
      </Modal>
    </div>
  );
}
