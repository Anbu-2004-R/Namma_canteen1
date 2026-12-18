import type { OrderStatus, PaymentMethod, StockStatus } from '../types';

const DEFAULT_CURRENCY = 'INR';
const DEFAULT_LOCALE = 'en-IN';

export function formatCurrency(amount: number, currency = DEFAULT_CURRENCY): string {
  return new Intl.NumberFormat(DEFAULT_LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Formats a Track B daily canteen token (e.g. NC-001) per Blueprint FR-H10 / D-7. */
export function formatToken(canteenCode: string, sequenceNumber: number): string {
  const safeSeq = Math.max(1, Math.min(999, Math.floor(sequenceNumber)));
  return `${canteenCode.toUpperCase()}-${String(safeSeq).padStart(3, '0')}`;
}

/** Track B estimated wait rule of thumb (FR-H13): 4 min per active order ahead + 3 min. */
export function estimateTrackBWaitMinutes(activeOrdersAhead: number): number {
  return Math.max(0, activeOrdersAhead) * 4 + 3;
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function getStockStatus(count: number, lowThreshold = 5): StockStatus {
  if (count <= 0) return 'out_of_stock';
  if (count <= lowThreshold) return 'low_stock';
  if (count <= lowThreshold * 2) return 'running_low';
  return 'sufficient';
}

export function formatPaymentMethod(method: PaymentMethod): string {
  switch (method) {
    case 'wallet':
      return 'ID Card Wallet (Demo)';
    case 'upi_demo':
      return 'UPI / GPay (Demo)';
    case 'cash_counter':
      return 'Cash at Counter';
    case 'card_counter':
      return 'Card at Counter';
    case 'gateway':
      return 'Gateway (Track A)';
  }
}

export function isActiveOrderStatus(status: OrderStatus): boolean {
  return (
    status === 'pending_payment' ||
    status === 'received' ||
    status === 'accepted' ||
    status === 'preparing' ||
    status === 'ready'
  );
}

/** Deterministic non-cryptographic demo digest for browser-only PIN checks (FR-H03 demo). */
export function demoPinDigest(pin: string): string {
  let hash = 5381;
  const salted = `nc_demo_${pin}`;
  for (let i = 0; i < salted.length; i += 1) {
    hash = (hash * 33) ^ salted.charCodeAt(i);
  }
  return `demo_${(hash >>> 0).toString(16)}`;
}
