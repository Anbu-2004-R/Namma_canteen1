import { Star } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, EmptyState, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { ComplaintCategory } from '../../types';
import { cn, formatShortDateTime } from '../../utils';

const CATEGORIES: Array<{ value: ComplaintCategory; label: string }> = [
  { value: 'food_quality', label: 'Food quality' },
  { value: 'hygiene', label: 'Hygiene' },
  { value: 'service', label: 'Counter service' },
  { value: 'wrong_item', label: 'Wrong item or note' },
  { value: 'payment', label: 'Payment or refund' },
  { value: 'other', label: 'Other' },
];

export function StudentSupportPage() {
  useDocumentTitle('Complaints & Feedback');
  const [searchParams] = useSearchParams();
  const { activeStudent, complaints, feedback, orders, stalls, submitComplaint, submitFeedback } = useAppState();

  const [tab, setTab] = useState<'complaints' | 'feedback'>('complaints');
  const [category, setCategory] = useState<ComplaintCategory>('food_quality');
  const [orderId, setOrderId] = useState(searchParams.get('orderId') ?? '');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const [fbOrderId, setFbOrderId] = useState('');
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [comment, setComment] = useState('');

  const ownOrders = useMemo(
    () => orders.filter((o) => o.studentId === activeStudent?.id),
    [activeStudent?.id, orders],
  );

  const ratableOrders = useMemo(
    () =>
      ownOrders.filter(
        (o) => o.status === 'collected' && !feedback.some((f) => f.orderId === o.id),
      ),
    [feedback, ownOrders],
  );

  const myComplaints = useMemo(
    () => complaints.filter((c) => c.studentId === activeStudent?.id),
    [activeStudent?.id, complaints],
  );

  const myFeedback = useMemo(
    () => feedback.filter((f) => f.studentId === activeStudent?.id),
    [activeStudent?.id, feedback],
  );

  const handleComplaintSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const res = await submitComplaint({ category, description, orderId: orderId || undefined });
    if (!res.ok) setError(res.message);
    else setDescription('');
  };

  const handleFeedbackSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const target = fbOrderId || ratableOrders[0]?.id;
    if (!target) return;
    const res = await submitFeedback({ orderId: target, rating, comment });
    if (res.ok) {
      setComment('');
      setFbOrderId('');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A · Interactive frontend demo · FR-83, FR-102"
        title="Complaints & feedback"
        description="Report an issue linked to an order or rate a collected meal."
      />

      <ScopeNote track="track-b">
        Complaints and ratings are saved directly to PostgreSQL and sync to the Admin console in
        real time.
      </ScopeNote>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('complaints')}
          className={cn(
            'min-h-9 rounded-lg border px-3.5 text-xs font-medium cursor-pointer',
            tab === 'complaints'
              ? 'border-charcoal bg-charcoal text-white'
              : 'border-line bg-surface text-ink-secondary hover:text-ink',
          )}
        >
          Complaints ({myComplaints.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('feedback')}
          className={cn(
            'min-h-9 rounded-lg border px-3.5 text-xs font-medium cursor-pointer',
            tab === 'feedback'
              ? 'border-charcoal bg-charcoal text-white'
              : 'border-line bg-surface text-ink-secondary hover:text-ink',
          )}
        >
          Feedback &amp; ratings ({myFeedback.length})
        </button>
      </div>

      {tab === 'complaints' ? (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleComplaintSubmit}
            className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-5"
          >
            <h2 className="font-display text-base font-semibold text-ink">Submit a complaint</h2>
            <div>
              <label htmlFor="cmp-cat" className="block text-xs font-medium text-ink">
                Category
              </label>
              <select
                id="cmp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cmp-order" className="block text-xs font-medium text-ink">
                Related order (optional)
              </label>
              <select
                id="cmp-order"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                <option value="">General canteen issue</option>
                {ownOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.token} · {o.items[0]?.nameSnapshot}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cmp-desc" className="block text-xs font-medium text-ink">
                Description
              </label>
              <textarea
                id="cmp-desc"
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened..."
                className="mt-1.5 w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink"
              />
            </div>
            {error && <p role="alert" className="text-xs text-danger">{error}</p>}
            <Button type="submit">Submit complaint</Button>
          </form>

          <section className="space-y-3 lg:col-span-7">
            <h2 className="font-display text-base font-semibold text-ink">Your submitted tickets</h2>
            {myComplaints.length === 0 ? (
              <EmptyState title="No complaints submitted" description="Any issues you raise will appear here with status updates." />
            ) : (
              myComplaints.map((c) => (
                <article key={c.id} className="rounded-xl border border-line bg-surface p-5 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p className="font-medium capitalize text-ink">
                      {c.category.replace('_', ' ')}
                      {c.tokenSnapshot ? ` · ${c.tokenSnapshot}` : ''}
                    </p>
                    <span className="capitalize font-medium text-action">
                      {c.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-ink-secondary">{c.description}</p>
                  {c.resolution && (
                    <div className="mt-3 border-t border-line pt-3 text-xs text-success">
                      <p className="font-semibold">Resolution</p>
                      <p className="mt-0.5 text-ink-secondary">{c.resolution}</p>
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-ink-muted">{formatShortDateTime(c.createdAt)}</p>
                </article>
              ))
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-5">
            <h2 className="font-display text-base font-semibold text-ink">Rate a collected order</h2>
            {ratableOrders.length === 0 ? (
              <p className="mt-2 text-sm text-ink-secondary">
                All your collected orders have already been rated, or none are collected yet (BR-11).
              </p>
            ) : (
              <form onSubmit={handleFeedbackSubmit} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="fb-order" className="block text-xs font-medium text-ink">
                    Order
                  </label>
                  <select
                    id="fb-order"
                    value={fbOrderId || ratableOrders[0].id}
                    onChange={(e) => setFbOrderId(e.target.value)}
                    className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
                  >
                    {ratableOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.token} · {o.items.map((i) => i.nameSnapshot).join(', ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`${star} stars`}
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
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Write a brief comment..."
                  className="w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink"
                />
                <Button type="submit">Submit rating</Button>
              </form>
            )}
          </section>

          <section className="space-y-3 lg:col-span-7">
            <h2 className="font-display text-base font-semibold text-ink">Your feedback history</h2>
            {myFeedback.length === 0 ? (
              <EmptyState title="No ratings yet" description="Collected orders can be rated once from here or from the order receipt." />
            ) : (
              myFeedback.map((fb) => (
                <article key={fb.id} className="rounded-xl border border-line bg-surface p-5 shadow-card">
                  <div className="flex items-center justify-between text-xs">
                    <p className="font-medium text-ink">
                      <span className="font-mono">{fb.tokenSnapshot}</span> ·{' '}
                      {stalls.find((s) => s.id === fb.stallId)?.name}
                    </p>
                    <span className="font-mono font-semibold text-brand tabular-nums">
                      {fb.rating} / 5
                    </span>
                  </div>
                  {fb.comment && <p className="mt-2 text-sm text-ink-secondary">{fb.comment}</p>}
                  <p className="mt-2 text-[11px] text-ink-muted">{formatShortDateTime(fb.createdAt)}</p>
                </article>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
