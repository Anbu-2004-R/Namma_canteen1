export interface ColorTokenSpec {
  readonly name: string;
  readonly token: string;
  readonly hex: string;
  readonly role: string;
  readonly swatchClass: string;
  readonly group: 'brand' | 'neutral' | 'semantic';
}

export const COLOR_TOKENS: readonly ColorTokenSpec[] = [
  {
    name: 'Brand Amber',
    token: '--color-brand',
    hex: '#C24E0C',
    role: 'Brand identity, active highlights, student accents',
    swatchClass: 'bg-brand',
    group: 'brand',
  },
  {
    name: 'Action Blue',
    token: '--color-action',
    hex: '#1D4ED8',
    role: 'Primary interactive buttons and focus rings',
    swatchClass: 'bg-action',
    group: 'brand',
  },
  {
    name: 'Deep Charcoal',
    token: '--color-charcoal',
    hex: '#1A1816',
    role: 'Primary typography, secondary buttons, high-contrast tokens',
    swatchClass: 'bg-charcoal',
    group: 'brand',
  },
  {
    name: 'Amber Tint',
    token: '--color-brand-soft',
    hex: '#FFF4ED',
    role: 'Soft warm brand highlight background',
    swatchClass: 'bg-brand-soft border border-brand-border',
    group: 'brand',
  },
  {
    name: 'Warm Canvas',
    token: '--color-canvas',
    hex: '#FAF9F6',
    role: 'Primary application page background (60% field)',
    swatchClass: 'bg-canvas border border-line',
    group: 'neutral',
  },
  {
    name: 'Surface White',
    token: '--color-surface',
    hex: '#FFFFFF',
    role: 'Cards, tables, navigation rails, drawers',
    swatchClass: 'bg-surface border border-line',
    group: 'neutral',
  },
  {
    name: 'Subtle Surface',
    token: '--color-surface-subtle',
    hex: '#F3F2EE',
    role: 'Segmented control tracks, hover states, table headers',
    swatchClass: 'bg-surface-subtle border border-line',
    group: 'neutral',
  },
  {
    name: 'Hairline Border',
    token: '--color-line',
    hex: '#E5E2DC',
    role: 'Dividers, input borders, single-elevation card edges',
    swatchClass: 'bg-line',
    group: 'neutral',
  },
  {
    name: 'Success Green',
    token: '--color-success',
    hex: '#15803D',
    role: 'Ready for pickup, sufficient stock, completed actions',
    swatchClass: 'bg-success',
    group: 'semantic',
  },
  {
    name: 'Warning Amber',
    token: '--color-warning',
    hex: '#9A4D08',
    role: 'Preparing state, running-low stock, demo notices',
    swatchClass: 'bg-warning',
    group: 'semantic',
  },
  {
    name: 'Low Stock Orange',
    token: '--color-low-stock',
    hex: '#B44309',
    role: 'Low-stock inventory threshold (5 or fewer portions)',
    swatchClass: 'bg-low-stock',
    group: 'semantic',
  },
  {
    name: 'Error Red',
    token: '--color-danger',
    hex: '#B91C1C',
    role: 'Cancelled, missed pickup, failed payment, out of stock',
    swatchClass: 'bg-danger',
    group: 'semantic',
  },
];

export const ORDER_STATUS_META = {
  pending_payment: {
    label: 'Pending Payment',
    textClass: 'text-ink-secondary',
    surfaceClass: 'bg-surface-subtle border-line',
  },
  received: {
    label: 'Received',
    textClass: 'text-info',
    surfaceClass: 'bg-info-soft border-info-border',
  },
  accepted: {
    label: 'Accepted',
    textClass: 'text-indigo',
    surfaceClass: 'bg-indigo-soft border-indigo-border',
  },
  preparing: {
    label: 'Preparing',
    textClass: 'text-warning',
    surfaceClass: 'bg-warning-soft border-warning-border',
  },
  ready: {
    label: 'Ready for Pickup',
    textClass: 'text-success',
    surfaceClass: 'bg-success-soft border-success-border',
  },
  collected: {
    label: 'Collected',
    textClass: 'text-ink-secondary',
    surfaceClass: 'bg-surface-subtle border-line',
  },
  cancelled: {
    label: 'Cancelled',
    textClass: 'text-danger',
    surfaceClass: 'bg-danger-soft border-danger-border',
  },
  missed_pickup: {
    label: 'Missed Pickup',
    textClass: 'text-danger',
    surfaceClass: 'bg-danger-soft border-danger-border',
  },
  failed: {
    label: 'Failed',
    textClass: 'text-danger',
    surfaceClass: 'bg-danger-soft border-danger-border',
  },
} as const;

export const STOCK_STATUS_META = {
  sufficient: {
    label: 'Sufficient',
    textClass: 'text-success',
    surfaceClass: 'bg-success-soft border-success-border',
  },
  running_low: {
    label: 'Running Low',
    textClass: 'text-warning',
    surfaceClass: 'bg-warning-soft border-warning-border',
  },
  low_stock: {
    label: 'Low Stock',
    textClass: 'text-low-stock',
    surfaceClass: 'bg-low-stock-soft border-low-stock-border',
  },
  out_of_stock: {
    label: 'Out of Stock',
    textClass: 'text-danger',
    surfaceClass: 'bg-danger-soft border-danger-border',
  },
} as const;
