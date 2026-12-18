import { ArrowRight, Minus, Plus, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, EmptyState, FoodImage, PageHeader } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { formatCurrency } from '../../utils';

export function StudentCartPage() {
  useDocumentTitle('Your Cart');
  const navigate = useNavigate();
  const {
    cart,
    clearCart,
    menuItems,
    pickupSlots,
    removeFromCart,
    selectedSlotId,
    setSelectedSlotId,
    settings,
    stalls,
    updateCartNote,
    updateCartQty,
  } = useAppState();

  const resolved = cart.map((entry) => ({
    entry,
    item: menuItems.find((m) => m.id === entry.foodItemId && !m.isArchived),
  }));

  const validationErrors = resolved.flatMap(({ entry, item }) => {
    if (!item || !item.manualAvailable) return [`${item?.name ?? 'An item'} is currently sold out.`];
    if (entry.quantity > item.stockCount) {
      return [`Only ${item.stockCount} portion(s) of ${item.name} remain.`];
    }
    return [];
  });

  const subtotal = resolved.reduce((sum, r) => sum + (r.item?.price ?? 0) * r.entry.quantity, 0);
  const taxAmount = Math.round(subtotal * (settings.taxRatePercent / 100) * 100) / 100;
  const total = subtotal + taxAmount;
  const totalPortions = cart.reduce((s, c) => s + c.quantity, 0);

  if (cart.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Track B · FR-H16" title="Your cart" />
        <EmptyState
          title="Your cart is empty"
          description="Browse the digital menu to add meals, tiffin, or packaged snacks before checking out."
          action={
            <Link
              to="/student/menu"
              className="inline-flex min-h-10 items-center rounded-lg bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action-hover"
            >
              Explore menu
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H16"
        title="Your cart"
        description="Adjust quantities, add preparation notes, and pick a collection slot."
        actions={
          <Button variant="outline" size="sm" onClick={clearCart}>
            Clear cart
          </Button>
        }
      />

      {validationErrors.length > 0 && (
        <div role="alert" className="rounded-xl border border-danger-border bg-danger-soft p-4 text-xs text-danger">
          <p className="font-semibold">Fix unavailable items before checkout:</p>
          <ul className="mt-1 list-disc pl-4">
            {validationErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card lg:col-span-8">
          {resolved.map(({ entry, item }) => {
            const stall = stalls.find((s) => s.id === item?.stallId);
            const unavailable = !item || !item.manualAvailable || item.stockCount <= 0;
            return (
              <li key={entry.foodItemId} className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
                <FoodImage
                  src={item?.imageUrl}
                  alt={item?.name ?? 'Menu item'}
                  className="h-24 w-full shrink-0 rounded-lg sm:w-28"
                />
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-ink-muted">{stall?.name ?? 'Canteen'}</p>
                      <h2 className="font-display text-base font-semibold text-ink">
                        {item?.name ?? 'Unavailable item'}
                      </h2>
                      <p className="font-mono text-xs text-ink-secondary tabular-nums">
                        {formatCurrency(item?.price ?? 0)} each
                        {item ? ` · ${item.stockCount} left` : ''}
                      </p>
                      {unavailable && (
                        <p className="mt-1 text-xs font-medium text-danger">Sold out — remove to continue</p>
                      )}
                    </div>
                    <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {formatCurrency((item?.price ?? 0) * entry.quantity)}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <input
                      type="text"
                      value={entry.notes}
                      onChange={(e) => updateCartNote(entry.foodItemId, e.target.value)}
                      placeholder="Add preparation note..."
                      aria-label={`Note for ${item?.name ?? 'item'}`}
                      className="min-h-9 flex-1 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
                    />
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded-lg border border-line bg-canvas">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => updateCartQty(entry.foodItemId, entry.quantity - 1)}
                          className="inline-flex h-9 w-9 items-center justify-center text-ink hover:bg-surface-subtle cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={unavailable || (item ? entry.quantity >= item.stockCount : true)}
                          onClick={() => updateCartQty(entry.foodItemId, entry.quantity + 1)}
                          className="inline-flex h-9 w-9 items-center justify-center text-ink hover:bg-surface-subtle disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item?.name ?? 'item'}`}
                        onClick={() => removeFromCart(entry.foodItemId)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-4">
          <h2 className="font-display text-base font-semibold text-ink">Order summary</h2>

          <div className="mt-4">
            <label htmlFor="cart-slot" className="block text-xs font-medium text-ink">
              Pickup slot (Track A demo)
            </label>
            <select
              id="cart-slot"
              value={selectedSlotId}
              onChange={(e) => setSelectedSlotId(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              {pickupSlots
                .filter((s) => s.isActive)
                .map((slot) => {
                  const left = slot.maxPortions - slot.portionsBooked;
                  return (
                    <option key={slot.id} value={slot.id} disabled={left < totalPortions}>
                      {slot.label} ({left} left)
                    </option>
                  );
                })}
            </select>
          </div>

          <dl className="mt-5 space-y-2.5 border-t border-line pt-4 text-sm">
            <div className="flex justify-between text-ink-secondary">
              <dt>Subtotal ({totalPortions} item{totalPortions === 1 ? '' : 's'})</dt>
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

          <Button
            size="lg"
            className="mt-5 w-full"
            disabled={validationErrors.length > 0 || settings.isCanteenClosed}
            onClick={() => navigate('/student/checkout')}
          >
            <span>Proceed to checkout</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <p className="mt-2.5 text-center text-[11px] text-ink-muted">
            Demo checkout only · No real money is charged.
          </p>
        </aside>
      </div>
    </div>
  );
}
