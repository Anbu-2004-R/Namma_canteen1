import { Plus, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  Button,
  EmptyState,
  Modal,
  PageHeader,
  ScopeNote,
  StatCard,
  StockStatusIndicator,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { FoodItem, InventoryItem, StockMovement } from '../../types';
import { cn, formatCurrency, formatShortDateTime, getStockStatus } from '../../utils';

type InventoryTab = 'menu' | 'ingredients' | 'wastage' | 'history';

const MOVEMENT_LABELS: Record<StockMovement['type'], string> = {
  delivery: 'Delivery',
  adjustment: 'Adjustment',
  order_deduction: 'Order deduction',
  restock: 'Restock',
  wastage: 'Wastage',
};

export function StaffInventoryPage({ isAdmin = false }: { isAdmin?: boolean }) {
  useDocumentTitle(isAdmin ? 'Inventory & Wastage' : 'Stock & Wastage');
  const {
    addIngredient,
    adjustIngredientStock,
    ingredients,
    menuItems,
    recordWastage,
    settings,
    stalls,
    stockMovements,
    toggleItemAvailability,
    updateMenuItemStock,
    wastageRecords,
  } = useAppState();

  const [tab, setTab] = useState<InventoryTab>('menu');
  const [query, setQuery] = useState('');
  const [stallFilter, setStallFilter] = useState('all');
  const [movementFilter, setMovementFilter] = useState<'all' | StockMovement['type']>('all');

  // Menu stock modal
  const [stockTarget, setStockTarget] = useState<FoodItem | null>(null);
  const [stockMode, setStockMode] = useState<'set' | 'add'>('set');
  const [stockQty, setStockQty] = useState('15');
  const [stockReason, setStockReason] = useState('');

  // Add ingredient modal
  const [addIngOpen, setAddIngOpen] = useState(false);
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('kg');
  const [ingCurrent, setIngCurrent] = useState('10');
  const [ingMin, setIngMin] = useState('4');
  const [ingSupplier, setIngSupplier] = useState('');
  const [ingError, setIngError] = useState('');

  // Adjust ingredient modal
  const [adjTarget, setAdjTarget] = useState<InventoryItem | null>(null);
  const [adjType, setAdjType] = useState<'delivery' | 'adjustment'>('delivery');
  const [adjDelta, setAdjDelta] = useState('5');
  const [adjReason, setAdjReason] = useState('');
  const [adjError, setAdjError] = useState('');

  // Wastage form
  const activeMenu = useMemo(() => menuItems.filter((m) => !m.isArchived), [menuItems]);
  const [wasteItemId, setWasteItemId] = useState(() => activeMenu[0]?.id ?? '');
  const [wastePortions, setWastePortions] = useState('1');
  const [wasteReason, setWasteReason] = useState('');
  const [wasteError, setWasteError] = useState('');

  const filteredMenu = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeMenu.filter((item) => {
      if (stallFilter !== 'all' && item.stallId !== stallFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.tamilName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeMenu, query, stallFilter]);

  const filteredMovements = useMemo(
    () =>
      stockMovements.filter((m) => movementFilter === 'all' || m.type === movementFilter),
    [movementFilter, stockMovements],
  );

  const summary = useMemo(() => {
    let low = 0;
    let out = 0;
    let available = 0;
    for (const item of activeMenu) {
      if (!item.manualAvailable || item.stockCount <= 0) {
        out += 1;
      } else if (item.stockCount <= settings.lowStockThreshold) {
        low += 1;
        available += 1;
      } else {
        available += 1;
      }
    }
    const wasteCost = wastageRecords.reduce((s, w) => s + w.estimatedCost, 0);
    return { total: activeMenu.length, available, low, out, wasteCost };
  }, [activeMenu, settings.lowStockThreshold, wastageRecords]);

  const openStockModal = (item: FoodItem) => {
    setStockTarget(item);
    setStockMode('set');
    setStockQty(String(item.stockCount));
    setStockReason('');
  };

  const handleSaveMenuStock = async (event: FormEvent) => {
    event.preventDefault();
    if (!stockTarget) return;
    const numeric = Number(stockQty);
    if (!Number.isFinite(numeric)) return;
    await updateMenuItemStock(
      stockTarget.id,
      Math.trunc(numeric),
      stockMode,
      stockReason || (stockMode === 'add' ? 'Kitchen restock' : 'Stock count corrected'),
    );
    setStockTarget(null);
  };

  const handleAddIngredient = async (event: FormEvent) => {
    event.preventDefault();
    setIngError('');
    const res = await addIngredient({
      name: ingName,
      unit: ingUnit,
      currentStock: Number(ingCurrent),
      minThreshold: Number(ingMin),
      supplier: ingSupplier,
    });
    if (!res.ok) {
      setIngError(res.message);
      return;
    }
    setAddIngOpen(false);
    setIngName('');
    setIngSupplier('');
    setIngCurrent('10');
    setIngMin('4');
  };

  const handleAdjustIngredient = async (event: FormEvent) => {
    event.preventDefault();
    if (!adjTarget) return;
    setAdjError('');
    const raw = Number(adjDelta);
    if (!Number.isFinite(raw) || raw === 0) {
      setAdjError('Enter a non-zero quantity.');
      return;
    }
    const signed = adjType === 'delivery' ? Math.abs(raw) : raw;
    const res = await adjustIngredientStock(adjTarget.id, signed, adjReason, adjType);
    if (!res.ok) {
      setAdjError(res.message);
      return;
    }
    setAdjTarget(null);
    setAdjReason('');
  };

  const handleLogWastage = async (event: FormEvent) => {
    event.preventDefault();
    setWasteError('');
    const targetId = wasteItemId || activeMenu[0]?.id || '';
    const portions = Math.trunc(Number(wastePortions));
    const res = await recordWastage(targetId, portions, wasteReason);
    if (!res.ok) {
      setWasteError(res.message);
      return;
    }
    setWastePortions('1');
    setWasteReason('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={
          isAdmin
            ? 'Track B menu stock · Track A (R1) ingredients & wastage demo'
            : 'Track B · FR-H12, FR-H17'
        }
        title={isAdmin ? 'Inventory & wastage' : 'Stock & wastage management'}
        description="Toggle menu availability instantly, track direct portion counts, and review ingredient reservations and wastage logs."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active menu items" value={summary.total} hint={`${summary.available} currently orderable`} />
        <StatCard
          label="Low stock"
          value={summary.low}
          tone={summary.low > 0 ? 'warning' : 'default'}
          hint={`Threshold: ${settings.lowStockThreshold} portions or fewer`}
        />
        <StatCard
          label="Sold out / unavailable"
          value={summary.out}
          tone={summary.out > 0 ? 'danger' : 'success'}
          hint="Blocked from new student orders"
        />
        <StatCard
          label="Logged wastage cost"
          value={formatCurrency(summary.wasteCost)}
          hint={`${wastageRecords.length} record(s)`}
        />
      </div>

      <div role="tablist" aria-label="Inventory views" className="flex flex-wrap gap-2 border-b border-line pb-3">
        {(
          [
            { id: 'menu', label: `Menu item stock (${activeMenu.length})` },
            { id: 'ingredients', label: `Ingredients & reservations (${ingredients.length})` },
            { id: 'wastage', label: `Wastage (${wastageRecords.length})` },
            { id: 'history', label: `Stock history (${stockMovements.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'min-h-9 rounded-lg border px-3.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
              tab === t.id
                ? 'border-charcoal bg-charcoal text-white'
                : 'border-line bg-surface text-ink-secondary hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'menu' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search menu items..."
                aria-label="Search menu item stock"
                className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
              />
            </div>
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
          </div>

          {filteredMenu.length === 0 ? (
            <EmptyState
              title="No matching menu items"
              description="Try clearing your search or selecting a different stall."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Stall</th>
                    <th className="px-4 py-3 text-right">Portions</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Orderable</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredMenu.map((item) => {
                    const stall = stalls.find((s) => s.id === item.stallId);
                    const effectiveStatus = item.manualAvailable
                      ? getStockStatus(item.stockCount, settings.lowStockThreshold)
                      : 'out_of_stock';
                    return (
                      <tr key={item.id} className="hover:bg-canvas/60">
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">{item.name}</p>
                          <p className="text-xs text-ink-muted">
                            {item.tamilName ? `${item.tamilName} · ` : ''}
                            {item.isRestockEligible ? 'Packaged (restockable)' : 'Freshly prepared'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">{stall?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                          {item.stockCount}
                        </td>
                        <td className="px-4 py-3">
                          <StockStatusIndicator status={effectiveStatus} />
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-ink-secondary">
                          {item.manualAvailable ? 'Available' : 'Marked sold out'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => updateMenuItemStock(item.id, 10, 'add', 'Quick +10 restock')}
                            >
                              +10
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => openStockModal(item)}>
                              Set stock
                            </Button>
                            <Button
                              variant={item.manualAvailable ? 'ghost' : 'success'}
                              size="sm"
                              onClick={() => toggleItemAvailability(item.id)}
                            >
                              {item.manualAvailable ? 'Mark sold out' : 'Restore'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'ingredients' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <ScopeNote track="track-a" className="flex-1">
              Track A (R1) interactive frontend demo. Ingredient-level stock and active order
              reservations are demonstrated with local records; automated recipe-based deduction is
              not connected in Track B.
            </ScopeNote>
            <Button onClick={() => { setIngError(''); setAddIngOpen(true); }}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add ingredient</span>
            </Button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Current</th>
                  <th className="px-4 py-3 text-right">Reserved</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Min threshold</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ingredients.map((ing) => {
                  const available = Math.max(0, Math.round((ing.currentStock - ing.reservedStock) * 10) / 10);
                  const status = getStockStatus(available, ing.minThreshold);
                  return (
                    <tr key={ing.id} className="hover:bg-canvas/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{ing.name}</p>
                        <p className="text-xs text-ink-muted">
                          Updated {formatShortDateTime(ing.updatedAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">{ing.supplier}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {ing.currentStock} {ing.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-ink-secondary tabular-nums">
                        {ing.reservedStock} {ing.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                        {available} {ing.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-ink-muted tabular-nums">
                        {ing.minThreshold} {ing.unit}
                      </td>
                      <td className="px-4 py-3">
                        <StockStatusIndicator status={status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setAdjTarget(ing);
                            setAdjType('delivery');
                            setAdjDelta('5');
                            setAdjReason('');
                            setAdjError('');
                          }}
                        >
                          Delivery / adjust
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'wastage' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleLogWastage}
            className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-4 lg:self-start"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Record wastage</h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Deducts portions from menu stock and logs the estimated loss.
              </p>
            </div>
            <div>
              <label htmlFor="waste-item" className="block text-xs font-medium text-ink">
                Menu item
              </label>
              <select
                id="waste-item"
                value={wasteItemId || activeMenu[0]?.id || ''}
                onChange={(e) => setWasteItemId(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                {activeMenu.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.stockCount} left)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="waste-portions" className="block text-xs font-medium text-ink">
                Portions discarded
              </label>
              <input
                id="waste-portions"
                type="number"
                min={1}
                max={200}
                value={wastePortions}
                onChange={(e) => setWastePortions(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="waste-reason" className="block text-xs font-medium text-ink">
                Reason
              </label>
              <input
                id="waste-reason"
                type="text"
                required
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value)}
                placeholder="e.g. Spoiled, dropped tray, unsold end of day"
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
            {wasteError && <p className="text-xs font-medium text-danger">{wasteError}</p>}
            <Button type="submit" variant="brand" className="w-full">
              Log wastage record
            </Button>
          </form>

          <div className="lg:col-span-8">
            {wastageRecords.length === 0 ? (
              <EmptyState
                title="No wastage recorded"
                description="Manual wastage entries and expired freshly prepared missed pickups appear here."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
                <table className="w-full min-w-[580px] border-collapse text-left text-sm">
                  <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                    <tr>
                      <th className="px-4 py-3">Date &amp; time</th>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3 text-right">Portions</th>
                      <th className="px-4 py-3 text-right">Est. cost</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3">Logged by</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {wastageRecords.map((w) => (
                      <tr key={w.id}>
                        <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                          {formatShortDateTime(w.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-medium text-ink">{w.foodItemName}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{w.portions}</td>
                        <td className="px-4 py-3 text-right font-mono text-danger tabular-nums">
                          {formatCurrency(w.estimatedCost)}
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">{w.reason}</td>
                        <td className="px-4 py-3 text-xs text-ink-muted">{w.actorLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {tab === 'history' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['all', 'delivery', 'adjustment', 'order_deduction', 'restock', 'wastage'] as const).map(
              (type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setMovementFilter(type)}
                  className={cn(
                    'min-h-8 rounded-lg border px-3 text-xs font-medium cursor-pointer whitespace-nowrap',
                    movementFilter === type
                      ? 'border-charcoal bg-charcoal text-white'
                      : 'border-line bg-surface text-ink-secondary hover:text-ink',
                  )}
                >
                  {type === 'all' ? 'All movements' : MOVEMENT_LABELS[type]}
                </button>
              ),
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[660px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Item / ingredient</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                      {formatShortDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-ink">{m.targetName}</span>
                      <span className="ml-1.5 text-xs text-ink-muted">
                        ({m.targetType === 'menu_item' ? 'menu' : 'ingredient'})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">
                      {MOVEMENT_LABELS[m.type]}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right font-mono font-semibold tabular-nums',
                        m.delta >= 0 ? 'text-success' : 'text-danger',
                      )}
                    >
                      {m.delta >= 0 ? `+${m.delta}` : m.delta} {m.unit}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">{m.reason}</td>
                    <td className="px-4 py-3 text-xs text-ink-muted">{m.actorLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal
        open={Boolean(stockTarget)}
        onClose={() => setStockTarget(null)}
        title={stockTarget ? `Update stock · ${stockTarget.name}` : 'Update stock'}
        description={stockTarget ? `Current portion count: ${stockTarget.stockCount}` : undefined}
        size="sm"
      >
        <form onSubmit={handleSaveMenuStock} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['set', 'add'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setStockMode(m);
                  setStockQty(m === 'add' ? '10' : String(stockTarget?.stockCount ?? 0));
                }}
                className={cn(
                  'min-h-9 rounded-lg border text-xs font-medium cursor-pointer',
                  stockMode === m
                    ? 'border-charcoal bg-charcoal text-white'
                    : 'border-line bg-surface text-ink-secondary',
                )}
              >
                {m === 'set' ? 'Set exact count' : 'Add / subtract'}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="stock-qty-input" className="block text-xs font-medium text-ink">
              {stockMode === 'set' ? 'New portion count' : 'Portions delta (negative to deduct)'}
            </label>
            <input
              id="stock-qty-input"
              type="number"
              required
              min={stockMode === 'set' ? 0 : -500}
              max={1000}
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="stock-reason-input" className="block text-xs font-medium text-ink">
              Reason
            </label>
            <input
              id="stock-reason-input"
              type="text"
              value={stockReason}
              onChange={(e) => setStockReason(e.target.value)}
              placeholder="e.g. Fresh batch cooked"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setStockTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Save stock</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={addIngOpen}
        onClose={() => setAddIngOpen(false)}
        title="Add ingredient"
        description="Ingredient record saved in PostgreSQL with logged stock adjustments."
        size="sm"
      >
        <form onSubmit={handleAddIngredient} className="space-y-4">
          <div>
            <label htmlFor="ing-name" className="block text-xs font-medium text-ink">
              Ingredient name
            </label>
            <input
              id="ing-name"
              type="text"
              required
              value={ingName}
              onChange={(e) => setIngName(e.target.value)}
              placeholder="e.g. Coconut chutney mix"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ing-unit" className="block text-xs font-medium text-ink">
                Unit
              </label>
              <input
                id="ing-unit"
                type="text"
                required
                value={ingUnit}
                onChange={(e) => setIngUnit(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="ing-current" className="block text-xs font-medium text-ink">
                Opening
              </label>
              <input
                id="ing-current"
                type="number"
                step="0.5"
                min={0}
                value={ingCurrent}
                onChange={(e) => setIngCurrent(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="ing-min" className="block text-xs font-medium text-ink">
                Min alert
              </label>
              <input
                id="ing-min"
                type="number"
                step="0.5"
                min={1}
                value={ingMin}
                onChange={(e) => setIngMin(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <label htmlFor="ing-supplier" className="block text-xs font-medium text-ink">
              Supplier
            </label>
            <input
              id="ing-supplier"
              type="text"
              value={ingSupplier}
              onChange={(e) => setIngSupplier(e.target.value)}
              placeholder="e.g. Cauvery Fresh Stores"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          {ingError && <p className="text-xs font-medium text-danger">{ingError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAddIngOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add ingredient</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(adjTarget)}
        onClose={() => setAdjTarget(null)}
        title={adjTarget ? `Adjust · ${adjTarget.name}` : 'Adjust ingredient'}
        description={
          adjTarget
            ? `Current: ${adjTarget.currentStock} ${adjTarget.unit} · Reserved: ${adjTarget.reservedStock} ${adjTarget.unit}`
            : undefined
        }
        size="sm"
      >
        <form onSubmit={handleAdjustIngredient} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['delivery', 'adjustment'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAdjType(t)}
                className={cn(
                  'min-h-9 rounded-lg border text-xs font-medium cursor-pointer capitalize',
                  adjType === t
                    ? 'border-charcoal bg-charcoal text-white'
                    : 'border-line bg-surface text-ink-secondary',
                )}
              >
                {t}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="adj-delta" className="block text-xs font-medium text-ink">
              {adjType === 'delivery'
                ? `Delivered quantity (${adjTarget?.unit ?? ''})`
                : `Adjustment delta (use minus to reduce, ${adjTarget?.unit ?? ''})`}
            </label>
            <input
              id="adj-delta"
              type="number"
              step="0.5"
              required
              value={adjDelta}
              onChange={(e) => setAdjDelta(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="adj-reason" className="block text-xs font-medium text-ink">
              Reason (required)
            </label>
            <input
              id="adj-reason"
              type="text"
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="e.g. Morning delivery invoice #412"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          {adjError && <p className="text-xs font-medium text-danger">{adjError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAdjTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Record movement</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
