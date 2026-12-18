export { IMAGE_PRESET_OPTIONS, MEDIA_ASSETS } from './images';
export { createInitialSeedData } from './seed';
export type { AppSeedData } from './seed';

export const APP_DEMO_CONFIG = {
  brandName: 'Namma Canteen',
  canteenName: 'Central Campus Canteen',
  canteenCode: 'NC',
  currencyCode: 'INR',
  dailyTokenCap: 999,
  lowStockThreshold: 5,
  gracePeriodMinutes: 15,
  lunchCheckInWindowHours: 3,
  missedPickupRefundRate: 0.8,
  defaultDemoPin: '1234',
  isDemoEnvironment: true,
} as const;
