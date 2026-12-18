import { Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, ScopeNote, StatCard } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { cn, formatShortDateTime } from '../../utils';

export function AdminFeedbackPage() {
  useDocumentTitle('Feedback & Ratings');
  const { feedback, stalls } = useAppState();
  const [stallFilter, setStallFilter] = useState('all');
  const [minRating, setMinRating] = useState('all');

  const avgRating = useMemo(() => {
    if (feedback.length === 0) return 0;
    return feedback.reduce((s, f) => s + f.rating, 0) / feedback.length;
  }, [feedback]);

  const stallSummary = useMemo(
    () =>
      stalls.map((stall) => {
        const list = feedback.filter((f) => f.stallId === stall.id);
        const avg = list.length > 0 ? list.reduce((s, f) => s + f.rating, 0) / list.length : 0;
        return { id: stall.id, name: stall.name, count: list.length, avg };
      }),
    [feedback, stalls],
  );

  const visible = useMemo(
    () =>
      feedback
        .filter((f) => {
          if (stallFilter !== 'all' && f.stallId !== stallFilter) return false;
          if (minRating !== 'all' && f.rating !== Number(minRating)) return false;
          return true;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [feedback, minRating, stallFilter],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-83 to FR-86"
        title="Feedback & ratings"
        description="Aggregate student ratings by stall and read verified feedback from collected orders."
      />

      <ScopeNote track="track-b">
        Only collected orders can be rated once per order (BR-11, FR-84). Feedback is persisted in
        PostgreSQL and verified server-side against order ownership and collection status.
      </ScopeNote>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard
          label="Overall average rating"
          value={feedback.length > 0 ? `${avgRating.toFixed(1)} / 5` : '—'}
          tone="brand"
          hint={`${feedback.length} submitted review(s)`}
        />
        <StatCard
          label="5-star reviews"
          value={feedback.filter((f) => f.rating === 5).length}
          tone="success"
        />
        <StatCard
          label="Low ratings (1–2 stars)"
          value={feedback.filter((f) => f.rating <= 2).length}
          tone={feedback.some((f) => f.rating <= 2) ? 'warning' : 'default'}
        />
      </div>

      <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
        <h2 className="font-display text-base font-semibold text-ink">Ratings by stall</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {stallSummary.map((s) => (
            <div key={s.id} className="border-t border-line pt-3">
              <p className="truncate text-xs font-medium text-ink">{s.name}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                {s.count > 0 ? `${s.avg.toFixed(1)} ★` : '—'}
              </p>
              <p className="text-[11px] text-ink-muted">{s.count} review(s)</p>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Filter by stall"
          value={stallFilter}
          onChange={(e) => setStallFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All stalls</option>
          {stalls.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by star rating"
          value={minRating}
          onChange={(e) => setMinRating(e.target.value)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All ratings</option>
          {[5, 4, 3, 2, 1].map((r) => (
            <option key={r} value={String(r)}>
              {r} star{r === 1 ? '' : 's'}
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No feedback entries match"
          description="Submit feedback from a collected order in the Student workspace to see it listed here."
        />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
          {visible.map((entry) => {
            const stall = stalls.find((s) => s.id === entry.stallId);
            return (
              <li key={entry.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-0.5" aria-label={`${entry.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={cn(
                            'h-4 w-4',
                            star <= entry.rating
                              ? 'fill-brand-accent text-brand-accent'
                              : 'text-line-strong',
                          )}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                    <span className="font-mono text-xs font-semibold text-ink">
                      {entry.rating}/5
                    </span>
                    <span className="text-xs text-ink-muted">
                      · {stall?.name ?? 'Stall'} · Order {entry.tokenSnapshot}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {formatShortDateTime(entry.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-ink">
                  {entry.comment || <span className="text-ink-muted">No written comment.</span>}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">{entry.studentName}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
