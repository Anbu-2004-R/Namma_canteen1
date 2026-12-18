import { Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, FoodImage, Modal, PageHeader, ProgressBar, ScopeNote } from '../../components';
import { IMAGE_PRESET_OPTIONS, MEDIA_ASSETS } from '../../data';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { PickupSlot, Stall } from '../../types';
import { cn } from '../../utils';

export function AdminStallsSlotsPage({ initialTab = 'stalls' }: { initialTab?: 'stalls' | 'slots' }) {
  useDocumentTitle(initialTab === 'slots' ? 'Pickup Slots' : 'Canteen, Stalls & Pickup Slots');
  const {
    canteen,
    menuItems,
    pickupSlots,
    savePickupSlot,
    saveStall,
    staff,
    stalls,
    toggleSlotActive,
    toggleStallActive,
  } = useAppState();

  const [tab, setTab] = useState<'stalls' | 'slots'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Stall modal
  const [stallOpen, setStallOpen] = useState(false);
  const [editingStallId, setEditingStallId] = useState<string | null>(null);
  const [stallName, setStallName] = useState('');
  const [stallCategory, setStallCategory] = useState('');
  const [stallDesc, setStallDesc] = useState('');
  const [stallImage, setStallImage] = useState<string>(MEDIA_ASSETS.masalaDosa);
  const [openTime, setOpenTime] = useState('07:30');
  const [closeTime, setCloseTime] = useState('17:00');
  const [prepCap, setPrepCap] = useState('35');
  const [stallActive, setStallActive] = useState(true);

  // Slot modal
  const [slotOpen, setSlotOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotTime, setSlotTime] = useState('13:30');
  const [slotLabel, setSlotLabel] = useState('1:30 PM – 2:00 PM');
  const [maxPortions, setMaxPortions] = useState('45');
  const [slotActive, setSlotActive] = useState(true);

  const openNewStall = () => {
    setEditingStallId(null);
    setStallName('');
    setStallCategory('Snacks & Beverages');
    setStallDesc('');
    setStallImage(MEDIA_ASSETS.snacksCoffee);
    setOpenTime('08:00');
    setCloseTime('17:00');
    setPrepCap('30');
    setStallActive(true);
    setStallOpen(true);
  };

  const openEditStall = (stall: Stall) => {
    setEditingStallId(stall.id);
    setStallName(stall.name);
    setStallCategory(stall.category);
    setStallDesc(stall.description);
    setStallImage(stall.imageUrl);
    setOpenTime(stall.openingTime);
    setCloseTime(stall.closingTime);
    setPrepCap(String(stall.prepCapacityPerPeriod));
    setStallActive(stall.isActive);
    setStallOpen(true);
  };

  const handleSaveStall = async (event: FormEvent) => {
    event.preventDefault();
    const res = await saveStall({
      id: editingStallId ?? undefined,
      name: stallName,
      category: stallCategory.trim() || 'General',
      description: stallDesc.trim(),
      imageUrl: stallImage,
      openingTime: openTime,
      closingTime: closeTime,
      prepCapacityPerPeriod: Math.max(5, Number(prepCap) || 25),
      isActive: stallActive,
    });
    if (res.ok) setStallOpen(false);
  };

  const openNewSlot = () => {
    setEditingSlotId(null);
    setSlotTime('16:00');
    setSlotLabel('4:00 PM – 4:30 PM');
    setMaxPortions('40');
    setSlotActive(true);
    setSlotOpen(true);
  };

  const openEditSlot = (slot: PickupSlot) => {
    setEditingSlotId(slot.id);
    setSlotTime(slot.slotTime);
    setSlotLabel(slot.label);
    setMaxPortions(String(slot.maxPortions));
    setSlotActive(slot.isActive);
    setSlotOpen(true);
  };

  const handleSaveSlot = async (event: FormEvent) => {
    event.preventDefault();
    const res = await savePickupSlot({
      id: editingSlotId ?? undefined,
      slotTime,
      label: slotLabel,
      maxPortions: Math.max(5, Number(maxPortions) || 30),
      isActive: slotActive,
    });
    if (res.ok) setSlotOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-13 to FR-16, BR-02"
        title={tab === 'slots' ? 'Pickup slots' : 'Canteen, stalls & pickup slots'}
        description="Configure campus stalls, preparation capacities, and timed pickup slot limits."
        actions={
          tab === 'stalls' ? (
            <Button onClick={openNewStall}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add stall</span>
            </Button>
          ) : (
            <Button onClick={openNewSlot}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add pickup slot</span>
            </Button>
          )
        }
      />

      <ScopeNote track="track-b">
        Changes to stalls and timed pickup slots for canteen {canteen.code} persist directly in the
        PostgreSQL database and sync to active student and staff views.
      </ScopeNote>

      <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-ink-muted">
              Active canteen · Token prefix <span className="font-mono text-ink">{canteen.code}</span>
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">{canteen.name}</h2>
            <p className="text-xs text-ink-secondary">{canteen.location}</p>
          </div>
          <dl className="flex flex-wrap gap-6 text-xs">
            <div>
              <dt className="text-ink-muted">Operating hours</dt>
              <dd className="mt-0.5 font-mono font-semibold text-ink tabular-nums">
                {canteen.operatingStart} – {canteen.operatingEnd}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Daily token limit</dt>
              <dd className="mt-0.5 font-mono font-semibold text-ink tabular-nums">
                {canteen.dailyTokenLimit}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Status</dt>
              <dd className="mt-0.5 font-semibold text-success">
                {canteen.isActive ? 'Active' : 'Closed'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <div role="tablist" className="flex gap-2 border-b border-line pb-3">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'stalls'}
          onClick={() => setTab('stalls')}
          className={cn(
            'min-h-9 rounded-lg border px-3.5 text-xs font-medium cursor-pointer',
            tab === 'stalls'
              ? 'border-charcoal bg-charcoal text-white'
              : 'border-line bg-surface text-ink-secondary',
          )}
        >
          Stalls ({stalls.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'slots'}
          onClick={() => setTab('slots')}
          className={cn(
            'min-h-9 rounded-lg border px-3.5 text-xs font-medium cursor-pointer',
            tab === 'slots'
              ? 'border-charcoal bg-charcoal text-white'
              : 'border-line bg-surface text-ink-secondary',
          )}
        >
          Pickup slots ({pickupSlots.length})
        </button>
      </div>

      {tab === 'stalls' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {stalls.map((stall) => {
            const assignedStaff = staff.filter((s) => s.assignedStallIds.includes(stall.id)).length;
            const itemCount = menuItems.filter((m) => !m.isArchived && m.stallId === stall.id).length;
            return (
              <article
                key={stall.id}
                className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card"
              >
                <FoodImage src={stall.imageUrl} alt={stall.name} className="h-36 w-full" />
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-ink">{stall.name}</h3>
                      <span
                        className={cn(
                          'text-xs font-medium shrink-0',
                          stall.isActive ? 'text-success' : 'text-ink-muted',
                        )}
                      >
                        {stall.isActive ? 'Open' : 'Closed'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">{stall.category}</p>
                    <p className="mt-2 line-clamp-2 text-xs text-ink-secondary">
                      {stall.description || 'Campus food stall.'}
                    </p>
                    <p className="mt-3 text-xs text-ink-muted tabular-nums">
                      {stall.openingTime}–{stall.closingTime} · Cap {stall.prepCapacityPerPeriod}/period ·{' '}
                      {assignedStaff} staff · {itemCount} item(s)
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-end gap-2 border-t border-line pt-3">
                    <Button variant="outline" size="sm" onClick={() => openEditStall(stall)}>
                      Edit
                    </Button>
                    <Button
                      variant={stall.isActive ? 'ghost' : 'success'}
                      size="sm"
                      onClick={() => toggleStallActive(stall.id)}
                    >
                      {stall.isActive ? 'Close stall' : 'Open stall'}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[660px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Pickup window</th>
                <th className="px-4 py-3">Utilization</th>
                <th className="px-4 py-3 text-right">Booked / Max</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pickupSlots.map((slot) => {
                const ratio = slot.portionsBooked / Math.max(1, slot.maxPortions);
                return (
                  <tr key={slot.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-ink tabular-nums">
                      {slot.slotTime}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{slot.label}</td>
                    <td className="w-48 px-4 py-3">
                      <ProgressBar
                        ratio={ratio}
                        tone={ratio >= 0.9 ? 'danger' : ratio >= 0.7 ? 'warning' : 'success'}
                        label={`Capacity for ${slot.label}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {slot.portionsBooked} / {slot.maxPortions}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={slot.isActive ? 'text-success font-medium' : 'text-ink-muted'}>
                        {slot.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => openEditSlot(slot)}>
                          Edit
                        </Button>
                        <Button
                          variant={slot.isActive ? 'ghost' : 'success'}
                          size="sm"
                          onClick={() => toggleSlotActive(slot.id)}
                        >
                          {slot.isActive ? 'Disable' : 'Enable'}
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
        open={stallOpen}
        onClose={() => setStallOpen(false)}
        title={editingStallId ? 'Edit stall' : 'Add stall'}
        size="md"
      >
        <form onSubmit={handleSaveStall} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="st-name" className="block text-xs font-medium text-ink">
                Stall name
              </label>
              <input
                id="st-name"
                type="text"
                required
                value={stallName}
                onChange={(e) => setStallName(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="st-cat" className="block text-xs font-medium text-ink">
                Cuisine / category
              </label>
              <input
                id="st-cat"
                type="text"
                value={stallCategory}
                onChange={(e) => setStallCategory(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <label htmlFor="st-desc" className="block text-xs font-medium text-ink">
              Description
            </label>
            <textarea
              id="st-desc"
              rows={2}
              value={stallDesc}
              onChange={(e) => setStallDesc(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="st-open" className="block text-xs font-medium text-ink">
                Opens
              </label>
              <input
                id="st-open"
                type="time"
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-2.5 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="st-close" className="block text-xs font-medium text-ink">
                Closes
              </label>
              <input
                id="st-close"
                type="time"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-2.5 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="st-cap" className="block text-xs font-medium text-ink">
                Prep cap
              </label>
              <input
                id="st-cap"
                type="number"
                min={5}
                max={200}
                value={prepCap}
                onChange={(e) => setPrepCap(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-ink">Cover image preset</p>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {IMAGE_PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStallImage(opt.value)}
                  className={cn(
                    'overflow-hidden rounded-lg border cursor-pointer',
                    stallImage === opt.value ? 'border-action ring-2 ring-action/25' : 'border-line',
                  )}
                >
                  <FoodImage src={opt.value} alt={opt.label} className="h-12 w-full" />
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={stallActive}
              onChange={(e) => setStallActive(e.target.checked)}
              className="h-4 w-4 accent-action"
            />
            <span>Stall is open for orders</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setStallOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingStallId ? 'Save stall' : 'Create stall'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={slotOpen}
        onClose={() => setSlotOpen(false)}
        title={editingSlotId ? 'Edit pickup slot' : 'Add pickup slot'}
        size="sm"
      >
        <form onSubmit={handleSaveSlot} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sl-time" className="block text-xs font-medium text-ink">
                Start time (24h)
              </label>
              <input
                id="sl-time"
                type="time"
                required
                value={slotTime}
                onChange={(e) => setSlotTime(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="sl-max" className="block text-xs font-medium text-ink">
                Max portions
              </label>
              <input
                id="sl-max"
                type="number"
                min={5}
                max={300}
                required
                value={maxPortions}
                onChange={(e) => setMaxPortions(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sl-label" className="block text-xs font-medium text-ink">
              Display label
            </label>
            <input
              id="sl-label"
              type="text"
              required
              value={slotLabel}
              onChange={(e) => setSlotLabel(e.target.value)}
              placeholder="e.g. 1:30 PM – 2:00 PM"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={slotActive}
              onChange={(e) => setSlotActive(e.target.checked)}
              className="h-4 w-4 accent-action"
            />
            <span>Available for student selection</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSlotOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingSlotId ? 'Save slot' : 'Create slot'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
