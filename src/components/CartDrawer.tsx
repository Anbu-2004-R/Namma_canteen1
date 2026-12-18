import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppState } from '../state';
import { formatCurrency } from '../utils';
import { Button } from './Button';
import { FoodImage } from './FoodImage';
import { SlideDrawer } from './motion';

export function CartDrawer() {
  const navigate = useNavigate();
  const {
    cart,
    cartDrawerOpen,
    cartItemCount,
    menuItems,
    removeFromCart,
    session,
    setCartDrawerOpen,
    settings,
    stalls,
    updateCartQty,
  } = useAppState();

  const lines = cart
    .map((entry) => {
      const item = menuItems.find((m) => m.id === entry.foodItemId);
      if (!item) return null;
      const stall = stalls.find((s) => s.id === item.stallId);
      return { ...entry, item, stallName: stall?.name ?? '' };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = lines.reduce((sum, l) => sum + l.item.price * l.quantity, 0);
  const tax = Math.round(subtotal * (settings.taxRatePercent / 100) * 100) / 100;
  const total = subtotal + tax;

  const goToCheckout = () => {
    setCartDrawerOpen(false);
    if (!session.isAuthenticated) {
      navigate('/login?returnTo=/student/checkout&role=student');
      return;
    }
    navigate('/student/checkout');
  };

  return (
    <SlideDrawer
      open={cartDrawerOpen}
      onClose={() => setCartDrawerOpen(false)}
      side="right"
      label="Shopping cart"
      widthClass="w-full max-w-md"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ShoppingBag className="h-4.5 w-4.5 text-brand" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-ink">
            Your Cart ({cartItemCount})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setCartDrawerOpen(false)}
          aria-label="Close cart"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink cursor-pointer"
        >
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {lines.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <ShoppingBag className="h-9 w-9 text-line-strong" aria-hidden="true" />
            <p className="mt-3 font-display text-sm font-semibold text-ink">Your cart is empty</p>
            <p className="mt-1 max-w-xs text-xs text-ink-secondary">
              Browse the live canteen menu to add dishes for a quick counter pickup.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setCartDrawerOpen(false);
                navigate('/student/menu');
              }}
            >
              Browse menu
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map(({ item, quantity, stallName }) => (
              <li key={item.id} className="flex items-start gap-3 py-3.5 first:pt-0">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-surface-subtle">
                  <FoodImage src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-medium text-ink">{item.name}</p>
                    <span className="font-mono text-sm font-medium text-ink tabular-nums">
                      {formatCurrency(item.price * quantity)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {stallName} · {formatCurrency(item.price)} each
                  </p>
                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-line bg-canvas">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, quantity - 1)}
                        aria-label={`Decrease quantity of ${item.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-7 text-center font-mono text-xs font-semibold text-ink tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, quantity + 1)}
                        aria-label={`Increase quantity of ${item.name}`}
                        disabled={quantity >= Math.min(20, item.stockCount)}
                        className="inline-flex h-7 w-7 items-center justify-center text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="inline-flex items-center gap-1 text-xs text-ink-muted transition-colors hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {lines.length > 0 && (
        <div className="border-t border-line bg-canvas px-5 py-4 space-y-3">
          <div className="space-y-1 text-xs text-ink-secondary">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            {settings.taxRatePercent > 0 && (
              <div className="flex justify-between">
                <span>Tax ({settings.taxRatePercent}%)</span>
                <span className="font-mono tabular-nums">{formatCurrency(tax)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold text-ink">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(total)}</span>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" className="w-full" onClick={goToCheckout}>
              {session.isAuthenticated ? 'Proceed to Checkout' : 'Sign in to Checkout'}
            </Button>
            <Link
              to="/student/cart"
              onClick={() => setCartDrawerOpen(false)}
              className="text-center text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
            >
              Open full cart &amp; edit notes
            </Link>
          </div>
        </div>
      )}
    </SlideDrawer>
  );
}
