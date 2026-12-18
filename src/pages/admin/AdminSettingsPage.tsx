import { RotateCcw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Modal, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { SystemSettings } from '../../types';

export function AdminSettingsPage() {
  useDocumentTitle('System Settings');
  const { resetDemoData, settings, updateSettings } = useAppState();

  const [form, setForm] = useState<SystemSettings>(settings);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    updateSettings({
      ...form,
      taxRatePercent: Math.max(0, Math.min(28, Number(form.taxRatePercent) || 0)),
      maxWalletBalance: Math.max(100, Number(form.maxWalletBalance) || 2000),
      gracePeriodMinutes: Math.max(1, Math.min(60, Number(form.gracePeriodMinutes) || 15)),
      dailyTokenLimit: Math.max(10, Math.min(999, Number(form.dailyTokenLimit) || 999)),
      lowStockThreshold: Math.max(1, Math.min(50, Number(form.lowStockThreshold) || 5)),
      lunchCheckInWindowHours: Math.max(1, Math.min(12, Number(form.lunchCheckInWindowHours) || 3)),
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H08, D-6"
        title="System settings"
        description="Configure the Demo Mode gate, canteen closure banner, wallet cap, grace period, and operational thresholds."
      />

      <ScopeNote track="track-b">
        Changes persist in PostgreSQL and are recorded in the append-only Audit Log. Turning off Demo
        Mode immediately disables the forced Demo expiry button on Staff Missed Pickups (FR-H08).
      </ScopeNote>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">
                Demo Mode (FR-H08 / D-6)
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">
                When enabled, canteen staff can skip the {form.gracePeriodMinutes}-minute grace
                period using &ldquo;Demo expiry&rdquo; on the Missed Pickups page to demonstrate the
                80% wallet refund flow immediately.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-ink cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={form.demoMode}
                onChange={(e) => {
                  const next = e.target.checked;
                  setForm((prev) => ({ ...prev, demoMode: next }));
                  updateSettings({ demoMode: next });
                }}
                className="h-5 w-5 accent-brand"
              />
              <span>{form.demoMode ? 'Enabled' : 'Disabled'}</span>
            </label>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Canteen closure</h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Temporarily pause new student pre-orders with a custom notice.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={form.isCanteenClosed}
                onChange={(e) => setForm((prev) => ({ ...prev, isCanteenClosed: e.target.checked }))}
                className="h-4 w-4 accent-danger"
              />
              <span>Close canteen for pre-orders</span>
            </label>
          </div>
          <div>
            <label htmlFor="set-closure-msg" className="block text-xs font-medium text-ink">
              Closure notice message
            </label>
            <input
              id="set-closure-msg"
              type="text"
              value={form.closureNotice}
              onChange={(e) => setForm((prev) => ({ ...prev, closureNotice: e.target.value }))}
              placeholder="e.g. Closed for deep cleaning today. Reopening tomorrow at 7:30 AM."
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-display text-base font-semibold text-ink">Operational rules</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="set-tax" className="block text-xs font-medium text-ink">
                Tax rate (%)
              </label>
              <input
                id="set-tax"
                type="number"
                step="0.5"
                min={0}
                max={28}
                value={form.taxRatePercent}
                onChange={(e) => setForm((p) => ({ ...p, taxRatePercent: Number(e.target.value) }))}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="set-cap" className="block text-xs font-medium text-ink">
                Max wallet balance (₹)
              </label>
              <input
                id="set-cap"
                type="number"
                step="100"
                min={100}
                value={form.maxWalletBalance}
                onChange={(e) => setForm((p) => ({ ...p, maxWalletBalance: Number(e.target.value) }))}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="set-grace" className="block text-xs font-medium text-ink">
                Pickup grace period (min)
              </label>
              <input
                id="set-grace"
                type="number"
                min={1}
                max={60}
                value={form.gracePeriodMinutes}
                onChange={(e) => setForm((p) => ({ ...p, gracePeriodMinutes: Number(e.target.value) }))}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="set-tokens" className="block text-xs font-medium text-ink">
                Daily token limit (max 999)
              </label>
              <input
                id="set-tokens"
                type="number"
                min={10}
                max={999}
                value={form.dailyTokenLimit}
                onChange={(e) => setForm((p) => ({ ...p, dailyTokenLimit: Number(e.target.value) }))}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="set-low" className="block text-xs font-medium text-ink">
                Low-stock warning threshold
              </label>
              <input
                id="set-low"
                type="number"
                min={1}
                max={50}
                value={form.lowStockThreshold}
                onChange={(e) => setForm((p) => ({ ...p, lowStockThreshold: Number(e.target.value) }))}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="set-lunch" className="block text-xs font-medium text-ink">
                Lunch tap-in window (hours)
              </label>
              <input
                id="set-lunch"
                type="number"
                min={1}
                max={12}
                value={form.lunchCheckInWindowHours}
                onChange={(e) =>
                  setForm((p) => ({ ...p, lunchCheckInWindowHours: Number(e.target.value) }))
                }
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
              />
            </div>
          </div>

          <div className="max-w-xs">
            <label htmlFor="set-deduct" className="block text-xs font-medium text-ink">
              Stock deduction trigger (Track A config)
            </label>
            <select
              id="set-deduct"
              value={form.stockDeductionTrigger}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  stockDeductionTrigger: e.target.value as SystemSettings['stockDeductionTrigger'],
                }))
              }
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              <option value="placed">When order is placed (Track B active)</option>
              <option value="accepted">When accepted by staff (Track A)</option>
              <option value="completed">When collected (Track A)</option>
            </select>
          </div>

          <div className="flex justify-end border-t border-line pt-4">
            <Button type="submit">Save settings</Button>
          </div>
        </section>
      </form>

      <section className="flex flex-col gap-3 rounded-xl border border-danger-border bg-danger-soft/50 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-ink">Reset demonstration data</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Re-seeds the PostgreSQL sandbox records (orders, demo wallets, menu items, and settings)
            while keeping Firebase-linked user accounts and the append-only audit log intact.
          </p>
        </div>
        <Button variant="danger" onClick={() => setResetOpen(true)}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset demo data</span>
        </Button>
      </section>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset all demonstration data?"
        description="This resets seeded sandbox orders, wallet balances, menu items, and settings in PostgreSQL (available while Demo Mode is enabled). Linked Firebase accounts and audit logs are preserved."
        size="sm"
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setResetOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              await resetDemoData();
              setResetOpen(false);
            }}
          >
            Confirm reset
          </Button>
        </div>
      </Modal>
    </div>
  );
}
