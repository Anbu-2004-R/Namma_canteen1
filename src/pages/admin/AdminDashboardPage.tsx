import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader, ScopeNote, StatCard } from '../../components';
import { ChartTooltip } from '../../components/ChartTooltip';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { formatCurrency, formatShortDateTime } from '../../utils';

export function AdminDashboardPage() {
  useDocumentTitle('Admin Dashboard');
  const { auditLogs, complaints, menuItems, orders, settings, staff, stalls, students } = useAppState();

  const metrics = useMemo(() => {
    const nonCancelled = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'failed');
    const revenue = nonCancelled.reduce((s, o) => s + o.total, 0);
    const activeStudents = students.filter((s) => s.status === 'active').length;
    const activeStaff = staff.filter((s) => s.status === 'active').length;
    const pending = orders.filter(
      (o) => o.status === 'pending_payment' || o.status === 'received' || o.status === 'accepted',
    ).length;
    const preparing = orders.filter((o) => o.status === 'preparing').length;
    const ready = orders.filter((o) => o.status === 'ready').length;
    const completed = orders.filter((o) => o.status === 'collected').length;
    const missed = orders.filter((o) => o.status === 'missed_pickup').length;

    const activeMenu = menuItems.filter((m) => !m.isArchived);
    const soldOut = activeMenu.filter((m) => !m.manualAvailable || m.stockCount <= 0).length;
    const lowStock = activeMenu.filter(
      (m) => m.manualAvailable && m.stockCount > 0 && m.stockCount <= settings.lowStockThreshold,
    ).length;
    const openComplaints = complaints.filter(
      (c) => c.status !== 'resolved' && c.status !== 'closed',
    ).length;

    return {
      totalOrders: orders.length,
      nonCancelledCount: nonCancelled.length,
      revenue,
      activeStudents,
      activeStaff,
      pending,
      preparing,
      ready,
      completed,
      missed,
      soldOut,
      lowStock,
      openComplaints,
    };
  }, [complaints, menuItems, orders, settings.lowStockThreshold, staff, students]);

  const methodData = useMemo(() => {
    const buckets: Record<string, { label: string; revenue: number; count: number }> = {
      wallet: { label: 'Wallet', revenue: 0, count: 0 },
      upi_demo: { label: 'Demo UPI', revenue: 0, count: 0 },
      cash_counter: { label: 'Cash', revenue: 0, count: 0 },
      card_counter: { label: 'Card', revenue: 0, count: 0 },
    };
    for (const o of orders) {
      if (o.status === 'cancelled' || o.status === 'failed') continue;
      if (buckets[o.paymentMethod]) {
        buckets[o.paymentMethod].revenue += o.total;
        buckets[o.paymentMethod].count += 1;
      }
    }
    return Object.values(buckets).map((b) => ({
      ...b,
      revenue: Math.round(b.revenue * 100) / 100,
    }));
  }, [orders]);

  const stallRows = useMemo(
    () =>
      stalls.map((stall) => {
        const stallOrders = orders.filter((o) => o.stallId === stall.id);
        const valid = stallOrders.filter((o) => o.status !== 'cancelled' && o.status !== 'failed');
        const revenue = valid.reduce((s, o) => s + o.total, 0);
        const activeItems = menuItems.filter((m) => !m.isArchived && m.stallId === stall.id).length;
        return {
          id: stall.id,
          name: stall.name,
          shortName: stall.name.split(' ').slice(0, 2).join(' '),
          isActive: stall.isActive,
          orders: stallOrders.length,
          completed: stallOrders.filter((o) => o.status === 'collected').length,
          revenue: Math.round(revenue * 100) / 100,
          activeItems,
        };
      }),
    [menuItems, orders, stalls],
  );

  const recentAudits = auditLogs.slice(0, 8);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H14"
        title="Admin dashboard"
        description="Operational snapshot across orders, demonstration revenue, stock health, and stall activity."
        actions={
          <>
            <Link
              to="/admin/analytics"
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink hover:bg-surface-subtle whitespace-nowrap"
            >
              Open analytics
            </Link>
            <Link
              to="/admin/reports"
              className="inline-flex min-h-10 items-center rounded-lg bg-action px-3.5 text-xs font-medium text-white hover:bg-action-hover whitespace-nowrap"
            >
              Export reports
            </Link>
          </>
        }
      />

      <ScopeNote track="track-b">
        Figures reflect live PostgreSQL records (including seeded sandbox data while Demo Mode is
        active). Revenue excludes cancelled and failed orders and covers Track B demo wallet, demo
        UPI, and recorded or pending counter orders.
      </ScopeNote>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total orders"
          value={metrics.totalOrders}
          hint={`${metrics.nonCancelledCount} excluding cancelled`}
          to="/admin/orders"
        />
        <StatCard
          label="Order revenue (excl. cancelled)"
          value={formatCurrency(metrics.revenue)}
          tone="success"
          hint="Includes demo wallet & UPI"
          to="/admin/payments"
        />
        <StatCard
          label="Active students"
          value={metrics.activeStudents}
          hint={`${students.length} total registered`}
          to="/admin/students"
        />
        <StatCard
          label="Active staff"
          value={metrics.activeStaff}
          hint={`${staff.length} total · ${metrics.openComplaints} open complaint(s)`}
          to="/admin/staff"
        />
      </div>

      <section
        aria-label="Queue and stock counters"
        className="grid grid-cols-2 divide-y divide-line rounded-xl border border-line bg-surface shadow-card sm:grid-cols-4 sm:divide-x sm:divide-y-0 lg:grid-cols-7"
      >
        {[
          { label: 'Pending', value: metrics.pending, cls: 'text-info', to: '/admin/orders' },
          { label: 'Preparing', value: metrics.preparing, cls: 'text-brand', to: '/admin/orders' },
          { label: 'Ready', value: metrics.ready, cls: 'text-success', to: '/admin/orders' },
          { label: 'Completed', value: metrics.completed, cls: 'text-ink', to: '/admin/orders' },
          {
            label: 'Missed pickups',
            value: metrics.missed,
            cls: metrics.missed > 0 ? 'text-danger' : 'text-ink',
            to: '/admin/orders',
          },
          {
            label: `Low stock (≤${settings.lowStockThreshold})`,
            value: metrics.lowStock,
            cls: metrics.lowStock > 0 ? 'text-warning' : 'text-ink',
            to: '/admin/inventory',
          },
          {
            label: 'Sold out',
            value: metrics.soldOut,
            cls: metrics.soldOut > 0 ? 'text-danger' : 'text-ink',
            to: '/admin/inventory',
          },
        ].map((item) => (
          <Link key={item.label} to={item.to} className="block px-4 py-3.5 hover:bg-canvas/70">
            <p className="text-[11px] font-medium text-ink-muted">{item.label}</p>
            <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${item.cls}`}>
              {item.value}
            </p>
          </Link>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">
                Revenue by payment method
              </h2>
              <p className="text-xs text-ink-muted">Non-cancelled orders · Sample demo data</p>
            </div>
            <Link to="/admin/reconciliation" className="text-xs font-medium text-action hover:underline">
              Reconciliation
            </Link>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={methodData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4e4a44' }} axisLine={{ stroke: '#e5e2dc' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#66615a' }} axisLine={false} tickLine={false} width={52} />
                <Tooltip
                  content={
                    <ChartTooltip valueFormatter={(v) => formatCurrency(v)} />
                  }
                />
                <Bar dataKey="revenue" name="Revenue" fill="#c24e0c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="min-w-0 rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Revenue by stall</h2>
              <p className="text-xs text-ink-muted">Non-cancelled orders · Sample demo data</p>
            </div>
            <Link to="/admin/canteens" className="text-xs font-medium text-action hover:underline">
              Manage stalls
            </Link>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={stallRows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e2dc" vertical={false} />
                <XAxis dataKey="shortName" tick={{ fontSize: 11, fill: '#4e4a44' }} axisLine={{ stroke: '#e5e2dc' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#66615a' }} axisLine={false} tickLine={false} width={52} />
                <Tooltip
                  content={
                    <ChartTooltip valueFormatter={(v) => formatCurrency(v)} />
                  }
                />
                <Bar dataKey="revenue" name="Revenue" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-line bg-surface shadow-card lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Stall performance</h2>
            <Link to="/admin/canteens" className="text-xs font-medium text-action hover:underline">
              View stalls
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-2.5">Stall</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Items</th>
                  <th className="px-4 py-2.5 text-right">Orders</th>
                  <th className="px-4 py-2.5 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stallRows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-medium text-ink">{row.name}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={row.isActive ? 'text-success font-medium' : 'text-ink-muted'}>
                        {row.isActive ? 'Open' : 'Closed'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-ink-secondary tabular-nums">
                      {row.activeItems}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-ink tabular-nums">
                      {row.orders}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-ink tabular-nums">
                      {formatCurrency(row.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface shadow-card lg:col-span-5">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Recent audit events</h2>
            <Link to="/admin/audit-logs" className="text-xs font-medium text-action hover:underline">
              Full log
            </Link>
          </div>
          <ul className="divide-y divide-line">
            {recentAudits.map((entry) => (
              <li key={entry.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-ink">{entry.action}</span>
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {formatShortDateTime(entry.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {entry.actorLabel} · {entry.entity} {entry.entityId}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
