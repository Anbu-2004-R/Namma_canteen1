import { Minus, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { formatCurrency } from '../../utils';

export function StaffWalkInPage() {
  useDocumentTitle('Walk-in Orders');
  const { menuItems, placeWalkInOrder, students, wallets } = useAppState();

  const [query, setQuery] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash_counter' | 'card_counter' | 'wallet'>('cash_counter');
  const [lines, setLines] = useState<Array<{ foodItemId: string; quantity: number }>>([]);
  const [lastToken, setLastToken] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const availableItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menuItems.filter(
      (m) =>
        !m.isArchived &&
        m.manualAvailable &&
        m.stockCount > 0 &&
        (!q || m.name.toLowerCase().includes(q)),
    );
  }, [menuItems, query]);

  const addItem = (id: string) => {
    setLines((prev) => {
      const hit = prev.find((l) => l.foodItemId === id);
      const item = menuItems.find((m) => m.id === id);
      if (!item) return prev;
      if (hit) {
        if (hit.quantity >= item.stockCount) return prev;
        return prev.map((l) => (l.foodItemId === id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { foodItemId: id, quantity: 1 }];
    });
  };

  const setQty = (id: string, qty: number) => {
    setLines((prev) =>
      qty <= 0 ? prev.filter((l) => l.foodItemId !== id) : prev.map((l) => (l.foodItemId === id ? { ...l, quantity: qty } : l)),
    );
  };

  const total = lines.reduce((sum, l) => {
    const item = menuItems.find((m) => m.id === l.foodItemId);
    return sum + (item?.price ?? 0) * l.quantity;
  }, 0);

  const selectedStudent = students.find((s) => s.id === studentId);

  const handleSubmit = async () => {
    if (submitting) return;
    setError('');
    setLastToken(null);
    setSubmitting(true);
    try {
      const res = await placeWalkInOrder({
        customerName: selectedStudent?.name ?? (customerName.trim() || 'Walk-in Guest'),
        studentId: selectedStudent?.id ?? null,
        items: lines,
        paymentMethod,
      });
      if (!res.ok || !res.data) {
        setError(res.message);
        return;
      }
      setLastToken(res.data.order.token);
      setLines([]);
      setCustomerName('');
      setStudentId('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Staff Operations · ORDER_ON_BEHALF · FR-69"
        title="Walk-in orders"
        description="Place counter or help-desk orders directly into the live queue and generate a token."
      />

      <ScopeNote track="track-b">
        Walk-in orders are validated on the server with ORDER_ON_BEHALF permission, deduct stock
        atomically, and broadcast straight into the live kitchen queue.
      </ScopeNote>

      {lastToken && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success-border bg-success-soft px-5 py-4 text-sm">
          <p className="font-medium text-success">
            Walk-in order created — Token <span className="font-mono font-bold">{lastToken}</span>{' '}
            added to the live queue.
          </p>
          <Link to="/staff/queue" className="text-xs font-medium text-action hover:underline">
            View in queue
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-7">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search available menu items..."
              aria-label="Search walk-in items"
              className="min-h-10 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-sm text-ink"
            />
          </div>

          <ul className="mt-4 divide-y divide-line">
            {availableItems.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{item.name}</p>
                  <p className="font-mono text-xs text-ink-muted tabular-nums">
                    {formatCurrency(item.price)} · {item.stockCount} left
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => addItem(item.id)}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-ink">Counter ticket</h2>

          <div>
            <label htmlFor="wi-student" className="block text-xs font-medium text-ink">
              Link student account (optional)
            </label>
            <select
              id="wi-student"
              value={studentId}
              onChange={(e) => {
                setStudentId(e.target.value);
                if (!e.target.value && paymentMethod === 'wallet') setPaymentMethod('cash_counter');
              }}
              className="mt-1 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              <option value="">Guest walk-in (no account)</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.rollNumber}) · {formatCurrency(wallets[s.id]?.balance ?? 0)}
                </option>
              ))}
            </select>
          </div>

          {!studentId && (
            <div>
              <label htmlFor="wi-name" className="block text-xs font-medium text-ink">
                Customer name
              </label>
              <input
                id="wi-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Guest"
                className="mt-1 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
          )}

          <div>
            <label htmlFor="wi-pay" className="block text-xs font-medium text-ink">
              Payment method
            </label>
            <select
              id="wi-pay"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as 'cash_counter' | 'card_counter' | 'wallet')}
              className="mt-1 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              <option value="cash_counter">Cash at Counter (Paid)</option>
              <option value="card_counter">Card at Counter (Paid)</option>
              <option value="wallet" disabled={!studentId}>
                Student Demo Wallet {studentId ? '' : '(select student first)'}
              </option>
            </select>
          </div>

          <div className="border-t border-line pt-3">
            {lines.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-muted">No items selected yet.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {lines.map((line) => {
                  const item = menuItems.find((m) => m.id === line.foodItemId);
                  if (!item) return null;
                  return (
                    <li key={line.foodItemId} className="flex items-center justify-between gap-2 py-2">
                      <span className="truncate text-ink">{item.name}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="Decrease"
                          onClick={() => setQty(line.foodItemId, line.quantity - 1)}
                          className="rounded border border-line p-1 cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-mono text-xs tabular-nums">{line.quantity}</span>
                        <button
                          type="button"
                          aria-label="Increase"
                          onClick={() => addItem(line.foodItemId)}
                          className="rounded border border-line p-1 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-line pt-3 font-semibold text-ink">
            <span>Total</span>
            <span className="font-mono tabular-nums">{formatCurrency(total)}</span>
          </div>

          {error && <p role="alert" className="text-xs text-danger">{error}</p>}

          <Button
            size="lg"
            className="w-full"
            disabled={lines.length === 0 || submitting}
            onClick={() => void handleSubmit()}
          >
            {submitting ? 'Generating token…' : 'Generate token & submit'}
          </Button>
        </aside>
      </div>
    </div>
  );
}
