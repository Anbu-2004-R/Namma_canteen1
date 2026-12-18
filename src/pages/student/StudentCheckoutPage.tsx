import { AlertTriangle, CheckCircle2, CreditCard, Lock, Smartphone, Wallet } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, EmptyState, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { createIdempotencyKey } from '../../services';
import { useAppState } from '../../state';
import { cn, formatCurrency } from '../../utils';

export function StudentCheckoutPage() {
  useDocumentTitle('Checkout');
  const navigate = useNavigate();
  const {
    activeStudent,
    cart,
    isLunchCheckInValid,
    menuItems,
    pickupSlots,
    placeOrder,
    selectedSlotId,
    settings,
    tapInCard,
    wallets,
  } = useAppState();

  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'upi_demo' | 'cash_counter'>(
    activeStudent?.preferences.defaultPaymentMethod ?? 'wallet',
  );
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<string>(createIdempotencyKey('chk'));

  const resolved = useMemo(
    () =>
      cart.map((c) => ({
        entry: c,
        item: menuItems.find((m) => m.id === c.foodItemId && !m.isArchived),
      })),
    [cart, menuItems],
  );

  const subtotal = resolved.reduce((s, r) => s + (r.item?.price ?? 0) * r.entry.quantity, 0);
  const taxAmount = Math.round(subtotal * (settings.taxRatePercent / 100) * 100) / 100;
  const total = subtotal + taxAmount;
  const needsLunchTapIn = resolved.some((r) => r.item?.requiresLunchCheckIn);
  const checkedIn = isLunchCheckInValid(activeStudent);
  const walletBalance = activeStudent ? (wallets[activeStudent.id]?.balance ?? 0) : 0;
  const cardFrozen = Boolean(activeStudent?.idCard.isFrozen);
  const slot = pickupSlots.find((s) => s.id === selectedSlotId) ?? pickupSlots[0];

  if (cart.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Track B · FR-H05, FR-H06, FR-H16" title="Checkout" />
        <EmptyState
          title="Nothing to check out"
          description="Add dishes to your cart before proceeding to checkout."
          action={
            <Link
              to="/student/menu"
              className="inline-flex min-h-10 items-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action-hover"
            >
              Browse menu
            </Link>
          }
        />
      </div>
    );
  }

  const handleQuickTapIn = async (event: FormEvent) => {
    event.preventDefault();
    setPinError('');
    setPinBusy(true);
    try {
      const res = await tapInCard(pin);
      if (!res.ok) setPinError(res.message);
      else setPin('');
    } finally {
      setPinBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (submitting) return;
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await placeOrder({
        paymentMethod,
        pickupSlotId: slot?.id ?? '',
        idempotencyKey: idempotencyRef.current,
      });
      if (!res.ok || !res.data) {
        setSubmitError(res.message);
        return;
      }
      navigate(`/student/orders/${res.data.order.id}?confirmed=1`, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const paymentOptions = [
    {
      id: 'wallet' as const,
      title: 'ID Card Wallet (Demo)',
      desc: cardFrozen
        ? 'Card is frozen — unfreeze under Wallet to pay by wallet.'
        : `Available balance: ${formatCurrency(walletBalance)}`,
      icon: Wallet,
      disabled: cardFrozen || walletBalance < total,
    },
    {
      id: 'upi_demo' as const,
      title: 'UPI / GPay (Demo)',
      desc: 'Recorded as a demonstration payment only. No real money moves.',
      icon: Smartphone,
      disabled: false,
    },
    {
      id: 'cash_counter' as const,
      title: 'Cash at Counter',
      desc: 'Pay staff when collecting your order. Recorded under Counter Payments.',
      icon: CreditCard,
      disabled: false,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H05, FR-H06, FR-H10, FR-H16"
        title="Checkout"
        description="Confirm your items, pickup slot, and demonstration payment method."
      />

      <ScopeNote track="track-b">
        Orders, stock deduction, and daily tokens (NC-XXX) are committed atomically in PostgreSQL.
        Wallet and UPI/GPay operate as Track B demo payments — no real money is charged.
      </ScopeNote>

      {needsLunchTapIn && !checkedIn && (
        <section className="rounded-xl border border-warning-border bg-warning-soft p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            <div className="flex-1">
              <h2 className="font-display text-sm font-semibold text-ink">
                Lunch tap-in required (BR-22)
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Your cart includes lunch items. Tap in with your simulated card{' '}
                <span className="font-mono text-ink">{activeStudent?.idCard.cardUid}</span> (demo
                PIN: 1234) to confirm you are on campus within the last{' '}
                {settings.lunchCheckInWindowHours} hours.
              </p>
              <form onSubmit={(e) => void handleQuickTapIn(e)} className="mt-3 flex flex-wrap items-center gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 4–6 digit PIN"
                  aria-label="Card PIN for lunch tap-in"
                  className="min-h-9 w-44 rounded-lg border border-line bg-surface px-3 font-mono text-sm text-ink"
                />
                <Button type="submit" size="sm" variant="secondary" disabled={pinBusy}>
                  {pinBusy ? 'Verifying…' : 'Tap in now'}
                </Button>
              </form>
              {pinError && <p className="mt-2 text-xs text-danger">{pinError}</p>}
            </div>
          </div>
        </section>
      )}

      {needsLunchTapIn && checkedIn && (
        <p className="flex items-center gap-2 text-xs font-medium text-success">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Campus lunch tap-in verified for {activeStudent?.idCard.cardUid}.</span>
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-7">
          <h2 className="font-display text-base font-semibold text-ink">Select payment method</h2>
          <div className="space-y-2.5">
            {paymentOptions.map(({ id, title, desc, icon: Icon, disabled }) => (
              <label
                key={id}
                className={cn(
                  'flex items-start gap-3.5 rounded-xl border p-4 transition-colors',
                  paymentMethod === id
                    ? 'border-action bg-action-soft'
                    : 'border-line bg-canvas hover:border-line-strong',
                  disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                )}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value={id}
                  checked={paymentMethod === id}
                  disabled={disabled}
                  onChange={() => setPaymentMethod(id)}
                  className="mt-1 h-4 w-4 accent-action"
                />
                <Icon className="mt-0.5 h-4.5 w-4.5 shrink-0 text-ink-secondary" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-ink">{title}</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{desc}</p>
                </div>
              </label>
            ))}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Idempotency key attached — repeated clicks will not duplicate this order.</span>
          </p>
        </section>

        <aside className="rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-ink">Order summary</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Pickup: {slot?.label ?? 'Counter pickup'}
          </p>

          <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
            {resolved.map(({ entry, item }) => (
              <li key={entry.foodItemId} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {entry.quantity}× {item?.name ?? 'Item'}
                  </p>
                  {entry.notes && <p className="text-xs text-ink-muted">Note: {entry.notes}</p>}
                </div>
                <span className="font-mono text-xs font-medium text-ink tabular-nums">
                  {formatCurrency((item?.price ?? 0) * entry.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
            <div className="flex justify-between text-ink-secondary">
              <dt>Subtotal</dt>
              <dd className="font-mono tabular-nums text-ink">{formatCurrency(subtotal)}</dd>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <dt>Tax ({settings.taxRatePercent}%)</dt>
              <dd className="font-mono tabular-nums text-ink">{formatCurrency(taxAmount)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-base font-semibold text-ink">
              <dt>Total</dt>
              <dd className="font-mono tabular-nums">{formatCurrency(total)}</dd>
            </div>
          </dl>

          {submitError && (
            <p role="alert" className="mt-4 rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger">
              {submitError}
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2">
            <Button
              size="lg"
              className="w-full"
              disabled={(needsLunchTapIn && !checkedIn) || settings.isCanteenClosed || submitting}
              onClick={() => void handlePlaceOrder()}
            >
              {submitting ? 'Placing order…' : `Confirm order · ${formatCurrency(total)}`}
            </Button>
            <Link
              to="/student/cart"
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-line bg-surface text-xs font-medium text-ink hover:bg-surface-subtle"
            >
              Back to cart
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
