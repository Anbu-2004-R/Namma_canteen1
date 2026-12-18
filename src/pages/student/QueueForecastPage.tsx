import { ArrowRight, ChevronDown, ChevronUp, Clock, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FoodImage, PageHeader, ScopeNote } from '../../components';
import { ProgressBar } from '../../components/ProgressBar';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { BreakPeriod, CampusContext, CampusEvent, WeatherCondition } from '../../types';
import { cn } from '../../utils';
import {
  BREAK_PERIOD_LABELS,
  EVENT_LABELS,
  WEATHER_LABELS,
  computeStallForecasts,
} from '../../utils/forecast';

const DAYS: CampusContext['day'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
type SortMode = 'shortest' | 'popularity' | 'category';

export function QueueForecastPage() {
  useDocumentTitle('Queue Waiting Time Forecast');
  const { campusContext, orders, setCampusContext, stalls } = useAppState();

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<SortMode>('shortest');
  const [expandedInputs, setExpandedInputs] = useState<Record<string, boolean>>({});

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(stalls.map((s) => s.category)))],
    [stalls],
  );

  const allForecasts = useMemo(
    () => computeStallForecasts(stalls, orders, campusContext),
    [campusContext, orders, stalls],
  );

  const sortedByWait = useMemo(
    () => [...allForecasts].sort((a, b) => a.predictedWaitMinutes - b.predictedWaitMinutes),
    [allForecasts],
  );
  const fastest = sortedByWait[0];
  const secondFastest = sortedByWait[1];

  const visibleForecasts = useMemo(() => {
    const filtered =
      categoryFilter === 'All'
        ? allForecasts
        : allForecasts.filter((f) => f.stall.category === categoryFilter);

    return [...filtered].sort((a, b) => {
      if (sortBy === 'shortest') return a.predictedWaitMinutes - b.predictedWaitMinutes;
      if (sortBy === 'popularity') return b.stall.popularityScore - a.stall.popularityScore;
      return a.stall.category.localeCompare(b.stall.category);
    });
  }, [allForecasts, categoryFilter, sortBy]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · Demo UI · Track A R2 (FR-90)"
        title="Queue Waiting Time Forecast"
        description="Approximate waiting time estimates based on queue volume, active pre-orders, preparation capacity, and historical demand."
      />

      <ScopeNote track="track-a">
        Demonstration estimates calculated from local sample queue orders and stall capacity. These
        are not live sensor readings or validated AI predictions.
      </ScopeNote>

      {/* Context selectors */}
      <section className="rounded-xl border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="qf-day" className="block text-xs font-medium text-ink-muted">
              Campus day
            </label>
            <select
              id="qf-day"
              value={campusContext.day}
              onChange={(e) => setCampusContext({ day: e.target.value as CampusContext['day'] })}
              className="mt-1 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="qf-break" className="block text-xs font-medium text-ink-muted">
              Break period
            </label>
            <select
              id="qf-break"
              value={campusContext.breakPeriod}
              onChange={(e) => setCampusContext({ breakPeriod: e.target.value as BreakPeriod })}
              className="mt-1 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              {(Object.keys(BREAK_PERIOD_LABELS) as BreakPeriod[]).map((k) => (
                <option key={k} value={k}>
                  {BREAK_PERIOD_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="qf-weather" className="block text-xs font-medium text-ink-muted">
              Weather
            </label>
            <select
              id="qf-weather"
              value={campusContext.weather}
              onChange={(e) => setCampusContext({ weather: e.target.value as WeatherCondition })}
              className="mt-1 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              {(Object.keys(WEATHER_LABELS) as WeatherCondition[]).map((k) => (
                <option key={k} value={k}>
                  {WEATHER_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="qf-event" className="block text-xs font-medium text-ink-muted">
              Campus event
            </label>
            <select
              id="qf-event"
              value={campusContext.event}
              onChange={(e) => setCampusContext({ event: e.target.value as CampusEvent })}
              className="mt-1 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              {(Object.keys(EVENT_LABELS) as CampusEvent[]).map((k) => (
                <option key={k} value={k}>
                  {EVENT_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Light-blue recommendation banner */}
      {fastest && (
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-action-border bg-action-soft px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-action" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-action">Shorter estimated wait (demo)</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {fastest.stall.name} (~{fastest.predictedWaitMinutes} min)
                {secondFastest
                  ? ` and ${secondFastest.stall.name} (~${secondFastest.predictedWaitMinutes} min)`
                  : ''}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Based on {fastest.activePreOrders} active pre-order(s) and capacity of{' '}
                {fastest.stall.prepCapacityPerPeriod} portions per 15 min.
              </p>
            </div>
          </div>
          <Link
            to={`/student/menu?stall=${fastest.stall.id}`}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-action px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-action-hover whitespace-nowrap shrink-0"
          >
            <span>Order from Fastest Stall</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Category filters & sorting */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                'min-h-9 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                categoryFilter === cat
                  ? 'border-charcoal bg-charcoal text-white'
                  : 'border-line bg-surface text-ink-secondary hover:text-ink',
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <label htmlFor="qf-sort" className="text-xs text-ink-muted whitespace-nowrap">
            Sort by
          </label>
          <select
            id="qf-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
          >
            <option value="shortest">Shortest Wait</option>
            <option value="popularity">Popularity</option>
            <option value="category">Category</option>
          </select>
        </div>
      </div>

      {/* Two-column stall forecast cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {visibleForecasts.map((entry) => {
          const isOpen = Boolean(expandedInputs[entry.stall.id]);
          const tone =
            entry.queueLevel === 'Short wait'
              ? 'success'
              : entry.queueLevel === 'Moderate'
                ? 'warning'
                : 'danger';

          return (
            <article
              key={entry.stall.id}
              className="overflow-hidden rounded-xl border border-line bg-surface shadow-card"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12">
                <FoodImage
                  src={entry.stall.imageUrl}
                  alt={entry.stall.name}
                  className="aspect-[16/10] w-full sm:col-span-5 sm:aspect-auto sm:h-full"
                />
                <div className="flex flex-col justify-between p-5 sm:col-span-7">
                  <div>
                    <p className="text-xs text-ink-muted">
                      {entry.stall.category} · Opens {entry.stall.openingTime}
                    </p>
                    <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                      {entry.stall.name}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {entry.stall.description}
                    </p>

                    <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3">
                      <div>
                        <dt className="text-[11px] text-ink-muted">Current est.</dt>
                        <dd className="font-mono text-sm font-semibold text-ink tabular-nums">
                          ~{entry.currentWaitMinutes} min
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-ink-muted">Break est.</dt>
                        <dd className="font-mono text-sm font-semibold text-ink tabular-nums">
                          ~{entry.predictedWaitMinutes} min
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-ink-muted">Pre-orders</dt>
                        <dd className="font-mono text-sm font-semibold text-ink tabular-nums">
                          {entry.activePreOrders}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3 flex items-center gap-3">
                      <ProgressBar
                        ratio={entry.loadRatio}
                        tone={tone}
                        label={`${entry.stall.name} wait load`}
                      />
                      <span
                        className={cn(
                          'text-xs font-medium whitespace-nowrap',
                          tone === 'success'
                            ? 'text-success'
                            : tone === 'warning'
                              ? 'text-warning'
                              : 'text-danger',
                        )}
                      >
                        {entry.queueLevel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedInputs((prev) => ({ ...prev, [entry.stall.id]: !isOpen }))
                      }
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                    >
                      <span>Forecast inputs</span>
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <Link
                      to={`/student/menu?stall=${entry.stall.id}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-action-hover whitespace-nowrap"
                    >
                      <span>View Menu &amp; Pre-Order</span>
                    </Link>
                  </div>
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-line bg-canvas px-5 py-3.5 text-xs text-ink-secondary">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <p className="text-ink-muted">Base prep speed</p>
                      <p className="mt-0.5 font-mono text-ink tabular-nums">
                        {entry.stall.prepCapacityPerPeriod} / 15 min
                      </p>
                    </div>
                    <div>
                      <p className="text-ink-muted">Active pre-orders</p>
                      <p className="mt-0.5 font-mono text-ink tabular-nums">
                        {entry.activePreOrders} ({entry.aheadPortions} portions)
                      </p>
                    </div>
                    <div>
                      <p className="text-ink-muted">Historical demand</p>
                      <p className="mt-0.5 font-mono text-ink tabular-nums">
                        {entry.historicalFactor.toFixed(2)}×
                      </p>
                    </div>
                    <div>
                      <p className="text-ink-muted">Peak adjustment</p>
                      <p className="mt-0.5 font-mono text-ink tabular-nums">
                        +{entry.peakAdjustmentMinutes} min
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-ink-muted">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Rule-of-thumb demo estimate only; no confidence score is implied.</span>
                  </p>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
