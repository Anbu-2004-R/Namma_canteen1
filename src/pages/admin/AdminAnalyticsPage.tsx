import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button, PageHeader, ScopeNote, StatCard } from '../../components';
import { ChartTooltip } from '../../components/ChartTooltip';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { OrderStatus, PaymentMethod } from '../../types';
import { formatCurrency, formatPaymentMethod, formatShortDate } from '../../utils';

const PIE_COLORS = ['#c24e0c', '#1d4ed8', '#15803d', '#4338ca', '#66615a'] as const;
const PIE_SWATCH_CLASSES = [
  'bg-brand',
  'bg-action',
  'bg-success',
  'bg-indigo',
  'bg-ink-muted',
] as const;

function ChartEmpty({ message = 'No data matches the current filters.' }: { message?: string }) {
  return (
    <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-line bg-canvas text-xs text-ink-muted">
      {message}
    </div>
  );
}

export function AdminAnalyticsPage() {
  useDocumentTitle('Analytics & Insights');
  const { categories, complaints, feedback, menuItems, orders, settings, stalls, wastageRecords } =
    useAppState();

  const [period, setPeriod] = useState<'all' | '7d' | 'today'>('all');
  const [stallFilter, setStallFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');

  const menuById = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 86_400_000;

    return orders.filter((o) => {
      const ts = new Date(o.createdAt).getTime();
      if (period === 'today' && ts < startOfToday) return false;
      if (period === '7d' && ts < sevenDaysAgo) return false;
      if (stallFilter !== 'all' && o.stallId !== stallFilter) return false;
      if (methodFilter !== 'all' && o.paymentMethod !== methodFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (categoryFilter !== 'all') {
        const hasCat = o.items.some((i) => menuById.get(i.foodItemId)?.categoryId === categoryFilter);
        if (!hasCat) return false;
      }
      return true;
    });
  }, [categoryFilter, menuById, methodFilter, orders, period, stallFilter, statusFilter]);

  const kpis = useMemo(() => {
    const valid = filteredOrders.filter((o) => o.status !== 'cancelled' && o.status !== 'failed');
    const sales = valid.reduce((s, o) => s + o.total, 0);
    const aov = valid.length > 0 ? sales / valid.length : 0;
    const completed = filteredOrders.filter((o) => o.status === 'collected').length;
    const completionRate =
      filteredOrders.length > 0 ? Math.round((completed / filteredOrders.length) * 100) : 0;
    const cancellations = filteredOrders.filter(
      (o) => o.status === 'cancelled' || o.status === 'missed_pickup',
    ).length;
    const wastageCost = wastageRecords.reduce((s, w) => s + w.estimatedCost, 0);
    const scopedFeedback =
      stallFilter === 'all' ? feedback : feedback.filter((f) => f.stallId === stallFilter);
    const avgRating =
      scopedFeedback.length > 0
        ? scopedFeedback.reduce((s, f) => s + f.rating, 0) / scopedFeedback.length
        : 0;
    return {
      orderCount: filteredOrders.length,
      sales,
      aov,
      completionRate,
      cancellations,
      wastageCost,
      avgRating,
      feedbackCount: scopedFeedback.length,
    };
  }, [feedback, filteredOrders, stallFilter, wastageRecords]);

  const dailySeries = useMemo(() => {
    const map = new Map<string, { dateKey: string; label: string; revenue: number; orders: number }>();
    for (const o of filteredOrders) {
      const key = o.createdAt.slice(0, 10);
      const entry = map.get(key) ?? {
        dateKey: key,
        label: formatShortDate(o.createdAt),
        revenue: 0,
        orders: 0,
      };
      entry.orders += 1;
      if (o.status !== 'cancelled' && o.status !== 'failed') {
        entry.revenue = Math.round((entry.revenue + o.total) * 100) / 100;
      }
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [filteredOrders]);

  const stallSeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of filteredOrders) {
      if (o.status === 'cancelled' || o.status === 'failed') continue;
      map.set(o.stallId, (map.get(o.stallId) ?? 0) + o.total);
    }
    return stalls
      .map((s) => ({
        name: s.name.split(' ').slice(0, 2).join(' '),
        sales: Math.round((map.get(s.id) ?? 0) * 100) / 100,
      }))
      .filter((r) => stallFilter === 'all' || r.sales > 0)
      .sort((a, b) => b.sales - a.sales);
  }, [filteredOrders, stallFilter, stalls]);

  const topItems = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of filteredOrders) {
      if (o.status === 'cancelled' || o.status === 'failed') continue;
      for (const item of o.items) {
        if (categoryFilter !== 'all' && menuById.get(item.foodItemId)?.categoryId !== categoryFilter) {
          continue;
        }
        map.set(item.nameSnapshot, (map.get(item.nameSnapshot) ?? 0) + item.quantity);
      }
    }
    return Array.from(map.entries())
      .map(([name, portions]) => ({ name, portions }))
      .sort((a, b) => b.portions - a.portions)
      .slice(0, 6);
  }, [categoryFilter, filteredOrders, menuById]);

  const hourlySeries = useMemo(() => {
    const counts = new Map<number, number>();
    for (const o of filteredOrders) {
      const hour = new Date(o.createdAt).getHours();
      counts.set(hour, (counts.get(hour) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([h, count]) => ({
        hour: `${String(h).padStart(2, '0')}:00`,
        orders: count,
      }));
  }, [filteredOrders]);

  const paymentSeries = useMemo(() => {
    const map = new Map<PaymentMethod, number>();
    for (const o of filteredOrders) {
      if (o.status === 'cancelled' || o.status === 'failed') continue;
      map.set(o.paymentMethod, (map.get(o.paymentMethod) ?? 0) + o.total);
    }
    return Array.from(map.entries()).map(([method, amount]) => ({
      name: formatPaymentMethod(method),
      amount: Math.round(amount * 100) / 100,
    }));
  }, [filteredOrders]);

  const stockAlerts = useMemo(
    () =>
      menuItems
        .filter(
          (m) =>
            !m.isArchived &&
            (stallFilter === 'all' || m.stallId === stallFilter) &&
            (!m.manualAvailable || m.stockCount <= settings.lowStockThreshold),
        )
        .sort((a, b) => a.stockCount - b.stockCount),
    [menuItems, settings.lowStockThreshold, stallFilter],
  );

  const wastageByItem = useMemo(() => {
    const map = new Map<string, { portions: number; cost: number }>();
    for (const w of wastageRecords) {
      const cur = map.get(w.foodItemName) ?? { portions: 0, cost: 0 };
      cur.portions += w.portions;
      cur.cost += w.estimatedCost;
      map.set(w.foodItemName, cur);
    }
    return Array.from(map.entries())
      .map(([name, val]) => ({ name, ...val }))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 6);
  }, [wastageRecords]);

  const complaintByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of complaints) {
      if (stallFilter !== 'all' && c.stallId !== stallFilter) continue;
      map.set(c.category, (map.get(c.category) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([category, count]) => ({ category: category.replace('_', ' '), count }))
      .sort((a, b) => b.count - a.count);
  }, [complaints, stallFilter]);

  const hasFilters =
    period !== 'all' ||
    stallFilter !== 'all' ||
    categoryFilter !== 'all' ||
    methodFilter !== 'all' ||
    statusFilter !== 'all';

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R2) · Interactive frontend demo · FR-90 to FR-92"
        title="Analytics & insights"
        description="Explore sales trends, popular dishes, hourly demand, payment mix, wastage, and service quality."
        actions={
          <Link
            to="/admin/reports"
            className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink hover:bg-surface-subtle whitespace-nowrap"
          >
            Go to CSV reports
          </Link>
        }
      />

      <ScopeNote track="track-b">
        Every chart and KPI below updates dynamically from live PostgreSQL records for orders,
        stock, wastage, feedback, and complaints (including seeded sandbox data).
      </ScopeNote>

      <section
        aria-label="Analytics filters"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3.5 shadow-card"
      >
        <select
          aria-label="Time period"
          value={period}
          onChange={(e) => setPeriod(e.target.value as 'all' | '7d' | 'today')}
          className="min-h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
        >
          <option value="all">All dates</option>
          <option value="7d">Last 7 days</option>
          <option value="today">Today</option>
        </select>
        <select
          aria-label="Stall filter"
          value={stallFilter}
          onChange={(e) => setStallFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
        >
          <option value="all">All stalls</option>
          {stalls.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Category filter"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Payment method filter"
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
          className="min-h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
        >
          <option value="all">All payment methods</option>
          <option value="wallet">ID Card Wallet (Demo)</option>
          <option value="upi_demo">UPI / GPay (Demo)</option>
          <option value="cash_counter">Cash at Counter</option>
          <option value="card_counter">Card at Counter</option>
        </select>
        <select
          aria-label="Order status filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
          className="min-h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
        >
          <option value="all">All statuses</option>
          <option value="received">Received</option>
          <option value="accepted">Accepted</option>
          <option value="preparing">Preparing</option>
          <option value="ready">Ready</option>
          <option value="collected">Collected</option>
          <option value="cancelled">Cancelled</option>
          <option value="missed_pickup">Missed pickup</option>
        </select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPeriod('all');
              setStallFilter('all');
              setCategoryFilter('all');
              setMethodFilter('all');
              setStatusFilter('all');
            }}
          >
            Reset
          </Button>
        )}
      </section>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-7">
        <StatCard label="Orders" value={kpis.orderCount} />
        <StatCard label="Sales" value={formatCurrency(kpis.sales)} tone="success" />
        <StatCard label="Avg order" value={formatCurrency(kpis.aov)} />
        <StatCard label="Completion" value={`${kpis.completionRate}%`} />
        <StatCard
          label="Cancel / missed"
          value={kpis.cancellations}
          tone={kpis.cancellations > 0 ? 'warning' : 'default'}
        />
        <StatCard label="Wastage cost" value={formatCurrency(kpis.wastageCost)} tone="danger" />
        <StatCard
          label="Avg rating"
          value={kpis.feedbackCount > 0 ? `${kpis.avgRating.toFixed(1)}★` : '—'}
          tone="brand"
          hint={`${kpis.feedbackCount} review(s)`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-7">
          <h2 className="font-display text-base font-semibold text-ink">
            Revenue &amp; orders by date
          </h2>
          <p className="mb-4 text-xs text-ink-muted">Sample demonstration data</p>
          {dailySeries.length === 0 ? (
            <ChartEmpty />
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={dailySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4e4a44' }} axisLine={{ stroke: '#e5e2dc' }} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#66615a' }} axisLine={false} tickLine={false} width={52} />
                  <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 11, fill: '#66615a' }} axisLine={false} tickLine={false} width={28} />
                  <Tooltip
                    content={
                      <ChartTooltip
                        valueFormatter={(v, name) =>
                          name === 'Revenue' ? formatCurrency(v) : `${v} orders`
                        }
                      />
                    }
                  />
                  <Line yAxisId="left" type="monotone" dataKey="revenue" name="Revenue" stroke="#c24e0c" strokeWidth={2.2} dot={{ r: 3.5 }} />
                  <Line yAxisId="right" type="monotone" dataKey="orders" name="Orders" stroke="#1d4ed8" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-ink">
            Payment method breakdown
          </h2>
          <p className="mb-4 text-xs text-ink-muted">Non-cancelled order value</p>
          {paymentSeries.length === 0 ? (
            <ChartEmpty />
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="h-56 w-56 shrink-0 min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={paymentSeries}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {paymentSeries.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={<ChartTooltip valueFormatter={(v) => formatCurrency(v)} />}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="w-full space-y-2 text-xs">
                {paymentSeries.map((entry, idx) => (
                  <li key={entry.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-ink-secondary">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-xs ${PIE_SWATCH_CLASSES[idx % PIE_SWATCH_CLASSES.length]}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{entry.name}</span>
                    </span>
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {formatCurrency(entry.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-base font-semibold text-ink">Stall-wise sales</h2>
          <p className="mb-4 text-xs text-ink-muted">INR · Sample demo data</p>
          {stallSeries.every((s) => s.sales === 0) ? (
            <ChartEmpty />
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={stallSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#4e4a44' }} axisLine={{ stroke: '#e5e2dc' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#66615a' }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => formatCurrency(v)} />} />
                  <Bar dataKey="sales" name="Sales" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-base font-semibold text-ink">Top ordered items</h2>
          <p className="mb-4 text-xs text-ink-muted">Total portions ordered</p>
          {topItems.length === 0 ? (
            <ChartEmpty />
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={topItems}
                  layout="vertical"
                  margin={{ top: 4, right: 12, left: 8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#66615a' }} axisLine={{ stroke: '#e5e2dc' }} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#4e4a44' }} axisLine={false} tickLine={false} width={110} />
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} portion(s)`} />} />
                  <Bar dataKey="portions" name="Portions" fill="#15803d" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-base font-semibold text-ink">Orders by hour</h2>
          <p className="mb-4 text-xs text-ink-muted">Peak placement windows</p>
          {hourlySeries.length === 0 ? (
            <ChartEmpty />
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={hourlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#4e4a44' }} axisLine={{ stroke: '#e5e2dc' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#66615a' }} axisLine={false} tickLine={false} width={30} />
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} order(s)`} />} />
                  <Bar dataKey="orders" name="Orders" fill="#1a1816" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-sm font-semibold text-ink">
            Low-stock &amp; unavailable items
          </h2>
          {stockAlerts.length === 0 ? (
            <p className="mt-3 text-xs text-ink-muted">All active items are above threshold.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-xs">
              {stockAlerts.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-2">
                  <span className="font-medium text-ink">{item.name}</span>
                  <span className={!item.manualAvailable || item.stockCount === 0 ? 'font-mono text-danger' : 'font-mono text-warning'}>
                    {!item.manualAvailable ? 'Sold out' : `${item.stockCount} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-sm font-semibold text-ink">Wastage by item</h2>
          {wastageByItem.length === 0 ? (
            <p className="mt-3 text-xs text-ink-muted">No wastage records logged.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-xs">
              {wastageByItem.map((w) => (
                <li key={w.name} className="flex items-center justify-between py-2">
                  <span className="font-medium text-ink">{w.name}</span>
                  <span className="font-mono text-danger tabular-nums">
                    {w.portions}× · {formatCurrency(w.cost)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-sm font-semibold text-ink">Complaints by category</h2>
          {complaintByCat.length === 0 ? (
            <p className="mt-3 text-xs text-ink-muted">No complaints recorded for this filter.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-xs">
              {complaintByCat.map((c) => (
                <li key={c.category} className="flex items-center justify-between py-2">
                  <span className="capitalize font-medium text-ink">{c.category}</span>
                  <span className="font-mono text-ink-secondary tabular-nums">{c.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
