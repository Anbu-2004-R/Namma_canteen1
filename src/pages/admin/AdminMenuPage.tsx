import { Plus, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  EmptyState,
  FoodImage,
  Modal,
  PageHeader,
  ScopeNote,
  StockStatusIndicator,
} from '../../components';
import { IMAGE_PRESET_OPTIONS, MEDIA_ASSETS } from '../../data';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { Allergen, DietaryTag, FoodItem } from '../../types';
import { cn, formatCurrency, getStockStatus } from '../../utils';

const DIETARY_OPTIONS: readonly DietaryTag[] = ['vegetarian', 'vegan', 'halal', 'jain-friendly'];
const ALLERGEN_OPTIONS: readonly Allergen[] = ['nuts', 'dairy', 'egg', 'gluten', 'seafood', 'soy'];

export function AdminMenuPage() {
  useDocumentTitle('Menu & Pricing Management');
  const {
    archiveMenuItem,
    categories,
    menuItems,
    saveMenuItem,
    settings,
    stalls,
    toggleItemAvailability,
    updateMenuItemPrice,
    updateMenuItemStock,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [stallFilter, setStallFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Add / Edit details modal (price & stock only on create)
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [tamilName, setTamilName] = useState('');
  const [description, setDescription] = useState('');
  const [stallId, setStallId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [imageUrl, setImageUrl] = useState<string>(MEDIA_ASSETS.masalaDosa);
  const [prepMinutes, setPrepMinutes] = useState('8');
  const [initialPrice, setInitialPrice] = useState('45');
  const [initialStock, setInitialStock] = useState('20');
  const [isRestockEligible, setIsRestockEligible] = useState(false);
  const [requiresLunchCheckIn, setRequiresLunchCheckIn] = useState(false);
  const [dietaryTags, setDietaryTags] = useState<DietaryTag[]>(['vegetarian']);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [formError, setFormError] = useState('');

  // Separate price modal
  const [priceTarget, setPriceTarget] = useState<FoodItem | null>(null);
  const [newPrice, setNewPrice] = useState('');
  const [priceError, setPriceError] = useState('');

  // Separate stock modal
  const [stockTarget, setStockTarget] = useState<FoodItem | null>(null);
  const [stockMode, setStockMode] = useState<'set' | 'add'>('set');
  const [stockValue, setStockValue] = useState('0');
  const [stockReason, setStockReason] = useState('');

  // Archive confirm modal
  const [archiveTarget, setArchiveTarget] = useState<FoodItem | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (item.isArchived) return false;
      if (stallFilter !== 'all' && item.stallId !== stallFilter) return false;
      if (categoryFilter !== 'all' && item.categoryId !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.tamilName?.toLowerCase().includes(q) ?? false) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, menuItems, query, stallFilter]);

  const archivedCount = menuItems.filter((m) => m.isArchived).length;

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setTamilName('');
    setDescription('');
    setStallId(stalls[0]?.id ?? '');
    setCategoryId(categories[0]?.id ?? '');
    setImageUrl(MEDIA_ASSETS.masalaDosa);
    setPrepMinutes('8');
    setInitialPrice('45');
    setInitialStock('20');
    setIsRestockEligible(false);
    setRequiresLunchCheckIn(false);
    setDietaryTags(['vegetarian']);
    setAllergens([]);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (item: FoodItem) => {
    setEditingId(item.id);
    setName(item.name);
    setTamilName(item.tamilName ?? '');
    setDescription(item.description);
    setStallId(item.stallId);
    setCategoryId(item.categoryId);
    setImageUrl(item.imageUrl ?? MEDIA_ASSETS.masalaDosa);
    setPrepMinutes(String(item.prepMinutes));
    setIsRestockEligible(item.isRestockEligible);
    setRequiresLunchCheckIn(item.requiresLunchCheckIn);
    setDietaryTags([...item.dietaryTags]);
    setAllergens([...item.allergens]);
    setFormError('');
    setFormOpen(true);
  };

  const toggleDietary = (tag: DietaryTag) => {
    setDietaryTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const toggleAllergen = (tag: Allergen) => {
    setAllergens((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSaveDetails = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    const res = await saveMenuItem({
      id: editingId ?? undefined,
      name,
      tamilName,
      description,
      stallId: stallId || stalls[0]?.id || '',
      categoryId: categoryId || categories[0]?.id || '',
      imageUrl,
      prepMinutes: Number(prepMinutes) || 5,
      isRestockEligible,
      requiresLunchCheckIn,
      dietaryTags,
      allergens,
      ...(editingId
        ? {}
        : {
            price: Number(initialPrice) || 30,
            stockCount: Math.max(0, Math.trunc(Number(initialStock) || 0)),
          }),
    });
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setFormOpen(false);
  };

  const handleSavePrice = async (event: FormEvent) => {
    event.preventDefault();
    if (!priceTarget) return;
    setPriceError('');
    const res = await updateMenuItemPrice(priceTarget.id, Number(newPrice));
    if (!res.ok) {
      setPriceError(res.message);
      return;
    }
    setPriceTarget(null);
  };

  const handleSaveStock = async (event: FormEvent) => {
    event.preventDefault();
    if (!stockTarget) return;
    const res = await updateMenuItemStock(
      stockTarget.id,
      Math.trunc(Number(stockValue) || 0),
      stockMode,
      stockReason || 'Admin stock update',
    );
    if (res.ok) setStockTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H11, FR-H12, FR-H17"
        title="Menu & pricing management"
        description="Maintain menu item details, availability, stock, and separate versioned price updates."
        actions={
          <>
            <Link
              to="/admin/price-history"
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink hover:bg-surface-subtle whitespace-nowrap"
            >
              Price history
            </Link>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add item</span>
            </Button>
          </>
        }
      />

      <ScopeNote track="track-b">
        Per Blueprint separation of duties (BR-08, FR-21), editing item details does not overwrite
        prices or stock. Use the dedicated Change price and Adjust stock actions so every change is
        recorded in Price History and Stock History. Existing orders keep their locked unit prices.
      </ScopeNote>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search English or Tamil name..."
            aria-label="Search menu items"
            className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {archivedCount > 0 && (
            <span className="text-xs text-ink-muted">{archivedCount} archived</span>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No menu items match"
          description="Adjust your filters or add a new menu item."
          action={<Button onClick={openCreate}>Add item</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Stall &amp; category</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((item) => {
                const stall = stalls.find((s) => s.id === item.stallId);
                const category = categories.find((c) => c.id === item.categoryId);
                const stockStatus = item.manualAvailable
                  ? getStockStatus(item.stockCount, settings.lowStockThreshold)
                  : 'out_of_stock';
                const flags = [
                  item.isRestockEligible ? 'Packaged' : null,
                  item.requiresLunchCheckIn ? 'Lunch tap-in' : null,
                  `${item.prepMinutes} min`,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <tr key={item.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <FoodImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-11 w-14 shrink-0 rounded-lg border border-line"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{item.name}</p>
                          <p className="truncate text-xs text-ink-muted">
                            {item.tamilName ? `${item.tamilName} · ` : ''}
                            {flags}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">
                      <p className="text-ink">{stall?.name ?? '—'}</p>
                      <p className="text-ink-muted">{category?.name ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                      {formatCurrency(item.price)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-ink tabular-nums">
                      {item.stockCount}
                    </td>
                    <td className="px-4 py-3">
                      <StockStatusIndicator status={stockStatus} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => openEdit(item)}>
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setPriceTarget(item);
                            setNewPrice(String(item.price));
                            setPriceError('');
                          }}
                        >
                          Price
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setStockTarget(item);
                            setStockMode('set');
                            setStockValue(String(item.stockCount));
                            setStockReason('');
                          }}
                        >
                          Stock
                        </Button>
                        <Button
                          variant={item.manualAvailable ? 'ghost' : 'success'}
                          size="sm"
                          onClick={() => toggleItemAvailability(item.id)}
                        >
                          {item.manualAvailable ? 'Hide' : 'Show'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setArchiveTarget(item)}
                        >
                          Archive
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit menu item details' : 'Add menu item'}
        description={
          editingId
            ? 'Price and stock are edited via their dedicated actions to preserve history.'
            : 'Set initial price and stock when creating a new item.'
        }
        size="lg"
      >
        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="mi-name" className="block text-xs font-medium text-ink">
                Item name (English)
              </label>
              <input
                id="mi-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="mi-tamil" className="block text-xs font-medium text-ink">
                Tamil name (optional)
              </label>
              <input
                id="mi-tamil"
                type="text"
                value={tamilName}
                onChange={(e) => setTamilName(e.target.value)}
                placeholder="e.g. மசாலா தோசை"
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mi-desc" className="block text-xs font-medium text-ink">
              Description
            </label>
            <textarea
              id="mi-desc"
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="mi-stall" className="block text-xs font-medium text-ink">
                Stall
              </label>
              <select
                id="mi-stall"
                value={stallId}
                onChange={(e) => setStallId(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                {stalls.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mi-category" className="block text-xs font-medium text-ink">
                Category
              </label>
              <select
                id="mi-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mi-prep" className="block text-xs font-medium text-ink">
                Prep time (min)
              </label>
              <input
                id="mi-prep"
                type="number"
                min={1}
                max={60}
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
          </div>

          {!editingId && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="mi-price" className="block text-xs font-medium text-ink">
                  Initial price (₹)
                </label>
                <input
                  id="mi-price"
                  type="number"
                  min={1}
                  step="1"
                  required
                  value={initialPrice}
                  onChange={(e) => setInitialPrice(e.target.value)}
                  className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="mi-stock" className="block text-xs font-medium text-ink">
                  Initial stock (portions)
                </label>
                <input
                  id="mi-stock"
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
                />
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-ink">Dish photo preset</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {IMAGE_PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setImageUrl(opt.value)}
                  className={cn(
                    'overflow-hidden rounded-lg border text-left cursor-pointer',
                    imageUrl === opt.value ? 'border-action ring-2 ring-action/25' : 'border-line',
                  )}
                >
                  <FoodImage src={opt.value} alt={opt.label} className="h-14 w-full" />
                  <span className="block truncate px-1.5 py-1 text-[10px] font-medium text-ink-secondary">
                    {opt.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={isRestockEligible}
                onChange={(e) => setIsRestockEligible(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-action"
              />
              <span>Packaged &amp; restock-eligible (may move Accepted → Ready directly)</span>
            </label>
            <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={requiresLunchCheckIn}
                onChange={(e) => setRequiresLunchCheckIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-action"
              />
              <span>Requires recent ID card tap-in (lunch meal guard)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-ink">Dietary tags</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {DIETARY_OPTIONS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleDietary(tag)}
                    className={cn(
                      'min-h-8 rounded-lg border px-2.5 text-xs capitalize cursor-pointer',
                      dietaryTags.includes(tag)
                        ? 'border-charcoal bg-charcoal text-white'
                        : 'border-line bg-surface text-ink-secondary',
                    )}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-ink">Allergens</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ALLERGEN_OPTIONS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleAllergen(tag)}
                    className={cn(
                      'min-h-8 rounded-lg border px-2.5 text-xs capitalize cursor-pointer',
                      allergens.includes(tag)
                        ? 'border-warning bg-warning-soft text-warning font-medium'
                        : 'border-line bg-surface text-ink-secondary',
                    )}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {formError && <p className="text-xs font-medium text-danger">{formError}</p>}
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingId ? 'Save details' : 'Create item'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(priceTarget)}
        onClose={() => setPriceTarget(null)}
        title={priceTarget ? `Change price · ${priceTarget.name}` : 'Change price'}
        description={
          priceTarget
            ? `Current price: ${formatCurrency(priceTarget.price)}. Applies to new orders only.`
            : undefined
        }
        size="sm"
      >
        <form onSubmit={handleSavePrice} className="space-y-4">
          <div>
            <label htmlFor="new-price-input" className="block text-xs font-medium text-ink">
              New unit price (₹)
            </label>
            <input
              id="new-price-input"
              type="number"
              min={1}
              step="1"
              required
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
            />
          </div>
          {priceError && <p className="text-xs font-medium text-danger">{priceError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPriceTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Update price</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(stockTarget)}
        onClose={() => setStockTarget(null)}
        title={stockTarget ? `Adjust stock · ${stockTarget.name}` : 'Adjust stock'}
        description={stockTarget ? `Current stock: ${stockTarget.stockCount} portions` : undefined}
        size="sm"
      >
        <form onSubmit={handleSaveStock} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['set', 'add'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setStockMode(m);
                  setStockValue(m === 'add' ? '10' : String(stockTarget?.stockCount ?? 0));
                }}
                className={cn(
                  'min-h-9 rounded-lg border text-xs font-medium cursor-pointer',
                  stockMode === m
                    ? 'border-charcoal bg-charcoal text-white'
                    : 'border-line bg-surface text-ink-secondary',
                )}
              >
                {m === 'set' ? 'Set exact' : 'Add / subtract'}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="admin-stock-val" className="block text-xs font-medium text-ink">
              {stockMode === 'set' ? 'New portion count' : 'Delta'}
            </label>
            <input
              id="admin-stock-val"
              type="number"
              required
              min={stockMode === 'set' ? 0 : -500}
              value={stockValue}
              onChange={(e) => setStockValue(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="admin-stock-reason" className="block text-xs font-medium text-ink">
              Reason
            </label>
            <input
              id="admin-stock-reason"
              type="text"
              value={stockReason}
              onChange={(e) => setStockReason(e.target.value)}
              placeholder="e.g. Morning prep tally"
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
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title={archiveTarget ? `Archive ${archiveTarget.name}?` : 'Archive item'}
        description="Archived items are hidden from students and the active menu list while preserving historical order records."
        size="sm"
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setArchiveTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (archiveTarget) {
                const res = await archiveMenuItem(archiveTarget.id);
                if (!res.ok) return;
              }
              setArchiveTarget(null);
            }}
          >
            Archive item
          </Button>
        </div>
      </Modal>
    </div>
  );
}
