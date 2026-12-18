import { Minus, Plus, Search, ShoppingBag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Button,
  EmptyState,
  FoodImage,
  Modal,
  PageHeader,
  StockStatusIndicator,
} from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { Allergen, DietaryTag, FoodItem } from '../../types';
import { cn, formatCurrency, getStockStatus } from '../../utils';

const DIETARY_OPTIONS: Array<{ value: DietaryTag; label: string }> = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'halal', label: 'Halal' },
  { value: 'jain-friendly', label: 'Jain-friendly' },
];

const ALLERGEN_OPTIONS: Array<{ value: Allergen; label: string }> = [
  { value: 'nuts', label: 'Nuts' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'gluten', label: 'Gluten' },
  { value: 'soy', label: 'Soy' },
  { value: 'egg', label: 'Egg' },
];

type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'prep_asc';

export function StudentMenuPage() {
  useDocumentTitle('Explore Menu');
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToCart, cartItemCount, categories, feedback, menuItems, settings, stalls } = useAppState();

  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState(searchParams.get('category') ?? 'all');
  const [stallId, setStallId] = useState(searchParams.get('stall') ?? 'all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [dietFilter, setDietFilter] = useState<DietaryTag[]>([]);
  const [excludeAllergens, setExcludeAllergens] = useState<Allergen[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const [selectedItem, setSelectedItem] = useState<FoodItem | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [modalNote, setModalNote] = useState('');

  const stallRatings = useMemo(() => {
    const map: Record<string, { sum: number; count: number }> = {};
    for (const fb of feedback) {
      const entry = map[fb.stallId] ?? { sum: 0, count: 0 };
      entry.sum += fb.rating;
      entry.count += 1;
      map[fb.stallId] = entry;
    }
    return map;
  }, [feedback]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = menuItems.filter((item) => {
      if (item.isArchived) return false;
      if (categoryId !== 'all' && item.categoryId !== categoryId) return false;
      if (stallId !== 'all' && item.stallId !== stallId) return false;
      const available = item.manualAvailable && item.stockCount > 0;
      if (onlyAvailable && !available) return false;
      if (dietFilter.length > 0 && !dietFilter.every((d) => item.dietaryTags.includes(d))) return false;
      if (excludeAllergens.length > 0 && excludeAllergens.some((a) => item.allergens.includes(a))) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.tamilName?.toLowerCase().includes(q) ?? false) ||
        item.description.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'prep_asc') return a.prepMinutes - b.prepMinutes;
      return Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
    });
  }, [categoryId, dietFilter, excludeAllergens, menuItems, onlyAvailable, query, sortBy, stallId]);

  const resetFilters = () => {
    setQuery('');
    setCategoryId('all');
    setStallId('all');
    setOnlyAvailable(false);
    setDietFilter([]);
    setExcludeAllergens([]);
    setSortBy('featured');
    setSearchParams({});
  };

  const openDetails = (item: FoodItem) => {
    setSelectedItem(item);
    setModalQty(1);
    setModalNote('');
  };

  const handleModalAdd = () => {
    if (!selectedItem) return;
    const res = addToCart(selectedItem.id, modalQty, modalNote);
    if (res.ok) setSelectedItem(null);
  };

  const toggleDiet = (tag: DietaryTag) => {
    setDietFilter((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const toggleAllergen = (allergen: Allergen) => {
    setExcludeAllergens((prev) =>
      prev.includes(allergen) ? prev.filter((a) => a !== allergen) : [...prev, allergen],
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H12, FR-H17"
        title="Digital menu"
        description="Browse approved canteen prices, English and Tamil names, dietary labels, and live portion availability."
        actions={
          <Link
            to="/student/cart"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle whitespace-nowrap"
          >
            <ShoppingBag className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <span className="tabular-nums">View Cart ({cartItemCount})</span>
          </Link>
        }
      />

      {/* Search and primary filter bar */}
      <section className="space-y-4 rounded-xl border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes in English or Tamil..."
              aria-label="Search menu items"
              className="min-h-10 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>

          <select
            aria-label="Filter by stall"
            value={stallId}
            onChange={(e) => setStallId(e.target.value)}
            className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-sm text-ink md:col-span-3"
          >
            <option value="all">All stalls</option>
            {stalls.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort dishes"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="min-h-10 rounded-lg border border-line bg-canvas px-3 text-sm text-ink md:col-span-2"
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="prep_asc">Fastest Prep</option>
          </select>

          <label className="flex min-h-10 items-center gap-2 text-xs font-medium text-ink md:col-span-2 md:justify-end cursor-pointer">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="h-4 w-4 accent-action"
            />
            <span>Available only</span>
          </label>
        </div>

        {/* Category tabs */}
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setCategoryId('all')}
            className={cn(
              'min-h-9 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              categoryId === 'all'
                ? 'border-charcoal bg-charcoal text-white'
                : 'border-line bg-surface text-ink-secondary hover:text-ink',
            )}
          >
            All categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryId(cat.id)}
              className={cn(
                'min-h-9 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                categoryId === cat.id
                  ? 'border-charcoal bg-charcoal text-white'
                  : 'border-line bg-surface text-ink-secondary hover:text-ink',
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Dietary & Allergen exclusion row */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink-muted">Diet:</span>
            {DIETARY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleDiet(opt.value)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer',
                  dietFilter.includes(opt.value)
                    ? 'border-success bg-success-soft font-medium text-success'
                    : 'border-line bg-canvas text-ink-secondary hover:text-ink',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink-muted">Exclude allergen:</span>
            {ALLERGEN_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleAllergen(opt.value)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer',
                  excludeAllergens.includes(opt.value)
                    ? 'border-danger bg-danger-soft font-medium text-danger'
                    : 'border-line bg-canvas text-ink-secondary hover:text-ink',
                )}
              >
                No {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <p className="text-xs text-ink-muted tabular-nums">
        Showing {filteredItems.length} item{filteredItems.length === 1 ? '' : 's'}
      </p>

      {filteredItems.length === 0 ? (
        <EmptyState
          title="No dishes match your filters"
          description="Try clearing your search query, allergen exclusions, or availability toggle."
          action={
            <Button variant="outline" onClick={resetFilters}>
              Reset all filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredItems.map((item) => {
            const stall = stalls.find((s) => s.id === item.stallId);
            const rating = stallRatings[item.stallId];
            const available = item.manualAvailable && item.stockCount > 0;
            const stockStatus = getStockStatus(available ? item.stockCount : 0, settings.lowStockThreshold);

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong"
              >
                <button
                  type="button"
                  onClick={() => openDetails(item)}
                  className="block w-full overflow-hidden text-left cursor-pointer"
                >
                  <FoodImage
                    src={item.imageUrl}
                    alt={item.name}
                    className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <p className="text-xs text-ink-muted">
                      {stall?.name}
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{item.prepMinutes} min prep</span>
                      {rating && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">{(rating.sum / rating.count).toFixed(1)}/5</span>
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => openDetails(item)}
                      className="mt-1 text-left font-display text-base font-semibold text-ink hover:text-action cursor-pointer"
                    >
                      {item.name}
                    </button>
                    {item.tamilName && <p className="text-xs text-ink-muted">{item.tamilName}</p>}
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                      {item.description}
                    </p>
                    <p className="mt-2 text-[11px] text-ink-muted">
                      {[
                        ...item.dietaryTags.map((t) => t.replace('-', ' ')),
                        item.requiresLunchCheckIn ? 'Lunch tap-in required' : null,
                        item.isRestockEligible ? 'Packaged snack' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                        {formatCurrency(item.price)}
                      </p>
                      <StockStatusIndicator status={stockStatus} className="mt-0.5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button variant="ghost" size="sm" onClick={() => openDetails(item)}>
                        Details
                      </Button>
                      <Button
                        size="sm"
                        variant={available ? 'primary' : 'outline'}
                        disabled={!available}
                        onClick={() => addToCart(item.id, 1)}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{available ? 'Add' : 'Sold out'}</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Item details dialog */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.name ?? ''}
        description={selectedItem?.tamilName}
        size="md"
      >
        {selectedItem && (
          <div className="space-y-4">
            <FoodImage
              src={selectedItem.imageUrl}
              alt={selectedItem.name}
              className="aspect-[16/10] w-full rounded-lg"
            />
            <p className="text-sm leading-relaxed text-ink-secondary">{selectedItem.description}</p>

            <dl className="grid grid-cols-2 gap-3 border-y border-line py-3 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-ink-muted">Price</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                  {formatCurrency(selectedItem.price)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Stock remaining</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                  {selectedItem.manualAvailable ? selectedItem.stockCount : 0}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Allergens</dt>
                <dd className="mt-0.5 text-ink">
                  {selectedItem.allergens.length > 0 ? selectedItem.allergens.join(', ') : 'None listed'}
                </dd>
              </div>
            </dl>

            {selectedItem.requiresLunchCheckIn && (
              <p className="text-xs text-warning">
                Lunch tap-in rule (BR-22): requires a campus ID card tap-in within the last{' '}
                {settings.lunchCheckInWindowHours} hours before checkout.
              </p>
            )}

            <div>
              <label htmlFor="item-note" className="block text-xs font-medium text-ink">
                Preparation note (optional)
              </label>
              <input
                id="item-note"
                type="text"
                maxLength={100}
                value={modalNote}
                onChange={(e) => setModalNote(e.target.value)}
                placeholder="e.g. Less spicy, extra crisp, no sugar"
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="inline-flex items-center rounded-lg border border-line bg-canvas">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                  className="inline-flex h-10 w-10 items-center justify-center text-ink hover:bg-surface-subtle cursor-pointer"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                  {modalQty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() =>
                    setModalQty((q) => Math.min(Math.max(1, selectedItem.stockCount), q + 1))
                  }
                  className="inline-flex h-10 w-10 items-center justify-center text-ink hover:bg-surface-subtle cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <Button
                size="lg"
                disabled={!selectedItem.manualAvailable || selectedItem.stockCount <= 0}
                onClick={handleModalAdd}
              >
                {selectedItem.manualAvailable && selectedItem.stockCount > 0
                  ? `Add to Cart · ${formatCurrency(selectedItem.price * modalQty)}`
                  : 'Currently Sold Out'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
