import { ArrowDownLeft, ArrowUpRight, CheckCircle2, CreditCard, Lock, Unlock } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { cn, formatCurrency, formatPaymentMethod, formatShortDateTime } from '../../utils';

const QUICK_AMOUNTS = [100, 200, 500];

export function StudentWalletPage() {
  useDocumentTitle('Wallet & Campus ID Card');
  const {
    activeStudent,
    freezeCard,
    isLunchCheckInValid,
    payments,
    setCardPin,
    settings,
    tapInCard,
    topUpWallet,
    unfreezeCard,
    wallets,
    walletTransactions,
  } = useAppState();

  const [topUpAmount, setTopUpAmount] = useState('200');
  const [topUpError, setTopUpError] = useState('');
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [cardError, setCardError] = useState('');
  const [cardBusy, setCardBusy] = useState(false);
  const [historyTab, setHistoryTab] = useState<'wallet' | 'payments'>('wallet');

  const wallet = activeStudent ? wallets[activeStudent.id] : undefined;
  const balance = wallet?.balance ?? 0;
  const card = activeStudent?.idCard;
  const checkedIn = isLunchCheckInValid(activeStudent);
  const isLocked = Boolean(card?.lockedUntil && new Date(card.lockedUntil).getTime() > Date.now());

  const myTx = useMemo(
    () => walletTransactions.filter((t) => t.studentId === activeStudent?.id),
    [activeStudent?.id, walletTransactions],
  );

  const myPayments = useMemo(
    () => payments.filter((p) => p.studentName === activeStudent?.name),
    [activeStudent?.name, payments],
  );

  const handleTopUp = async (event: FormEvent) => {
    event.preventDefault();
    setTopUpError('');
    setTopUpBusy(true);
    try {
      const res = await topUpWallet(Number(topUpAmount));
      if (!res.ok) setTopUpError(res.message);
    } finally {
      setTopUpBusy(false);
    }
  };

  const handleCardPinSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setCardError('');
    setCardBusy(true);
    try {
      const res = card?.isFrozen ? await unfreezeCard(pin) : await tapInCard(pin);
      if (!res.ok) setCardError(res.message);
      else setPin('');
    } finally {
      setCardBusy(false);
    }
  };

  const handleSetInitialPin = async (event: FormEvent) => {
    event.preventDefault();
    setCardError('');
    setCardBusy(true);
    try {
      const res = await setCardPin(newPin);
      if (!res.ok) setCardError(res.message);
      else setNewPin('');
    } finally {
      setCardBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H01 to FR-H06"
        title="Wallet & campus ID card"
        description="Manage your campus wallet ledger, ID card tap-in, and freeze controls."
      />

      <ScopeNote track="track-b">
        Wallet balances and ledger entries are persisted atomically in PostgreSQL as Track B demo
        credits (no real bank or UPI gateway connected). Card PINs are verified server-side with
        salted scrypt hashing and 5-attempt lockout.
      </ScopeNote>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Wallet balance & top-up */}
        <section className="rounded-xl border border-line bg-surface p-6 shadow-card lg:col-span-6">
          <p className="text-xs font-medium text-ink-muted">Demo wallet balance</p>
          <p className="mt-1.5 font-mono text-4xl font-bold text-ink tabular-nums">
            {formatCurrency(balance)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            Maximum balance cap: {formatCurrency(settings.maxWalletBalance)} (FR-51)
          </p>

          <form onSubmit={(e) => void handleTopUp(e)} className="mt-6 space-y-3 border-t border-line pt-5">
            <p className="text-xs font-semibold text-ink">Add Track B demo credit</p>
            <div className="flex flex-wrap gap-2">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTopUpAmount(String(amt))}
                  className={cn(
                    'min-h-9 rounded-lg border px-3 font-mono text-xs font-medium tabular-nums cursor-pointer',
                    topUpAmount === String(amt)
                      ? 'border-charcoal bg-charcoal text-white'
                      : 'border-line bg-canvas text-ink hover:bg-surface-subtle',
                  )}
                >
                  +₹{amt}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min={10}
                max={settings.maxWalletBalance}
                step={10}
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                aria-label="Top-up amount in rupees"
                className="min-h-10 w-36 rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink tabular-nums"
              />
              <Button type="submit" disabled={topUpBusy || !settings.demoMode}>
                {topUpBusy ? 'Adding…' : 'Add demo credit'}
              </Button>
            </div>
            {topUpError && <p role="alert" className="text-xs text-danger">{topUpError}</p>}
          </form>
        </section>

        {/* Simulated Campus ID Card */}
        <section className="rounded-xl border border-line bg-surface p-6 shadow-card lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">Simulated campus ID card (FR-H01)</p>
              <p className="mt-1 font-mono text-xl font-bold text-ink">{card?.cardUid ?? '—'}</p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Holder: {activeStudent?.name} · {activeStudent?.rollNumber}
              </p>
            </div>
            <CreditCard className="h-5 w-5 text-ink-muted" aria-hidden="true" />
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-line py-3.5 text-xs">
            <div>
              <dt className="text-ink-muted">Card status</dt>
              <dd className={cn('mt-0.5 font-medium', card?.isFrozen ? 'text-danger' : 'text-success')}>
                {card?.isFrozen ? 'Frozen (payments blocked)' : 'Active'}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Lunch tap-in (3h rule)</dt>
              <dd className={cn('mt-0.5 font-medium', checkedIn ? 'text-success' : 'text-warning')}>
                {checkedIn && card?.lastCheckInAt ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{formatShortDateTime(card.lastCheckInAt)}</span>
                  </span>
                ) : (
                  'Not checked in'
                )}
              </dd>
            </div>
          </dl>

          {card && card.hasPin === false ? (
            <form onSubmit={(e) => void handleSetInitialPin(e)} className="mt-4 space-y-3">
              <label htmlFor="new-card-pin" className="block text-xs font-semibold text-ink">
                Create your 4–6 digit card PIN (FR-H03)
              </label>
              <p className="text-xs text-ink-secondary">
                Set a PIN to enable lunch tap-in and card unfreeze verification.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  id="new-card-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter new 4–6 digit PIN"
                  className="min-h-10 w-52 rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
                />
                <Button type="submit" variant="secondary" disabled={cardBusy}>
                  {cardBusy ? 'Saving…' : 'Set card PIN'}
                </Button>
              </div>
              {cardError && <p role="alert" className="text-xs text-danger">{cardError}</p>}
            </form>
          ) : (
            <form onSubmit={(e) => void handleCardPinSubmit(e)} className="mt-4 space-y-3">
              <label htmlFor="card-pin" className="block text-xs font-semibold text-ink">
                {card?.isFrozen ? 'Enter PIN to unfreeze card (FR-H04)' : 'Tap in at canteen with PIN (FR-H02)'}
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="card-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  disabled={isLocked || cardBusy}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="4–6 digit PIN"
                  className="min-h-10 w-48 rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
                />
                <Button type="submit" variant={card?.isFrozen ? 'brand' : 'secondary'} disabled={isLocked || cardBusy}>
                  {card?.isFrozen ? (
                    <>
                      <Unlock className="h-4 w-4" aria-hidden="true" />
                      <span>{cardBusy ? 'Checking…' : 'Unfreeze card'}</span>
                    </>
                  ) : (
                    <span>{cardBusy ? 'Checking…' : 'Record tap-in'}</span>
                  )}
                </Button>
              </div>
              {cardError && <p role="alert" className="text-xs text-danger">{cardError}</p>}
            </form>
          )}

          {!card?.isFrozen && (
            <div className="mt-4 border-t border-line pt-4">
              <Button variant="outline" size="sm" onClick={() => { setCardError(''); void freezeCard(); }}>
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Freeze card immediately (no PIN required)</span>
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* Ledger & payment records */}
      <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setHistoryTab('wallet')}
              className={cn(
                'min-h-9 rounded-lg px-3 text-xs font-medium cursor-pointer',
                historyTab === 'wallet'
                  ? 'bg-charcoal text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:text-ink',
              )}
            >
              Wallet ledger ({myTx.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('payments')}
              className={cn(
                'min-h-9 rounded-lg px-3 text-xs font-medium cursor-pointer',
                historyTab === 'payments'
                  ? 'bg-charcoal text-white'
                  : 'bg-surface-subtle text-ink-secondary hover:text-ink',
              )}
            >
              Payment records ({myPayments.length})
            </button>
          </div>
          <p className="text-xs text-ink-muted">All amounts are demonstration entries</p>
        </div>

        {historyTab === 'wallet' ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[580px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-ink-muted">
                  <th className="py-2.5 pr-4 font-medium">Type</th>
                  <th className="py-2.5 pr-4 font-medium">Reference</th>
                  <th className="py-2.5 pr-4 font-medium">Details</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Amount</th>
                  <th className="py-2.5 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {myTx.map((tx) => {
                  const credit = tx.amount >= 0;
                  return (
                    <tr key={tx.id}>
                      <td className="py-3 pr-4">
                        <span className={cn('inline-flex items-center gap-1 text-xs font-medium capitalize', credit ? 'text-success' : 'text-ink')}>
                          {credit ? <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
                          {tx.type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink">{tx.reference}</td>
                      <td className="py-3 pr-4 text-xs text-ink-secondary">
                        <p>{tx.reason ?? '—'}</p>
                        <p className="text-[11px] text-ink-muted">{formatShortDateTime(tx.createdAt)}</p>
                      </td>
                      <td className={cn('py-3 pr-4 text-right font-mono text-xs font-semibold tabular-nums', credit ? 'text-success' : 'text-ink')}>
                        {credit ? '+' : ''}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3 text-right font-mono text-xs text-ink-secondary tabular-nums">
                        {formatCurrency(tx.balanceAfter)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[580px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-ink-muted">
                  <th className="py-2.5 pr-4 font-medium">Token</th>
                  <th className="py-2.5 pr-4 font-medium">Method</th>
                  <th className="py-2.5 pr-4 font-medium">Reference</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {myPayments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-ink">{pay.tokenSnapshot}</td>
                    <td className="py-3 pr-4 text-xs text-ink-secondary">{formatPaymentMethod(pay.method)}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-ink-muted">{pay.reference}</td>
                    <td className="py-3 pr-4 text-xs capitalize text-ink">
                      {pay.status}
                      {pay.note && <span className="block text-[11px] text-ink-muted">{pay.note}</span>}
                    </td>
                    <td className="py-3 text-right font-mono text-xs font-semibold text-ink tabular-nums">
                      {formatCurrency(pay.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
