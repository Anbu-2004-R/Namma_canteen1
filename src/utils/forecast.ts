import type { CampusContext, Order, Stall } from '../types';

export interface StallForecast {
  stall: Stall;
  activePreOrders: number;
  aheadPortions: number;
  basePrepMinutes: number;
  historicalFactor: number;
  peakAdjustmentMinutes: number;
  currentWaitMinutes: number;
  predictedWaitMinutes: number;
  loadRatio: number;
  queueLevel: 'Short wait' | 'Moderate' | 'Busy';
}

export const BREAK_PERIOD_LABELS = {
  morning_recess: 'Morning Recess (10:15 AM)',
  upper_sec_recess: 'Upper Sec Recess (11:00 AM)',
  lunch_break: 'Lunch Break (12:30 PM)',
} as const;

export const WEATHER_LABELS = {
  sunny: 'Clear / Sunny',
  cloudy: 'Cloudy / Mild',
  rainy: 'Rainy (indoor surge)',
} as const;

export const EVENT_LABELS = {
  regular: 'Regular Academic Day',
  lab_day: 'Heavy Lab Schedule',
  cultural_fest: 'Campus Cultural Event',
  exam_week: 'Exam Week',
} as const;

/**
 * Deterministic frontend demonstration forecast calculator.
 * Uses stall prep capacity, active demo orders, and campus context multipliers.
 * Does NOT invent AI confidence scores or claim live sensor measurements.
 */
export function computeStallForecasts(
  stalls: readonly Stall[],
  orders: readonly Order[],
  context: CampusContext,
): StallForecast[] {
  const breakMultiplier =
    context.breakPeriod === 'lunch_break'
      ? 1.45
      : context.breakPeriod === 'upper_sec_recess'
        ? 1.15
        : 0.95;

  const weatherAdj = context.weather === 'rainy' ? 4 : context.weather === 'cloudy' ? 1 : 0;
  const eventAdj =
    context.event === 'cultural_fest'
      ? 6
      : context.event === 'lab_day'
        ? 2
        : context.event === 'exam_week'
          ? -2
          : 0;
  const dayAdj = context.day === 'Friday' ? 2 : context.day === 'Wednesday' ? 1 : 0;

  return stalls
    .filter((stall) => stall.isActive)
    .map((stall) => {
      const stallOrders = orders.filter(
        (order) =>
          order.stallId === stall.id &&
          (order.status === 'received' ||
            order.status === 'accepted' ||
            order.status === 'preparing'),
      );
      const activePreOrders = stallOrders.length;
      const aheadPortions = stallOrders.reduce(
        (sum, order) => sum + order.items.reduce((s, item) => s + item.quantity, 0),
        0,
      );

      const throughputPerMin = Math.max(0.4, stall.prepCapacityPerPeriod / 15);
      const basePrepMinutes = Math.max(2, Math.round(6 / Math.sqrt(throughputPerMin)));
      const queueMinutes = Math.ceil(aheadPortions / throughputPerMin);
      const currentWaitMinutes = Math.max(3, basePrepMinutes + queueMinutes);

      const peakAdjustmentMinutes = Math.max(
        0,
        Math.round((breakMultiplier - 0.85) * 10 * stall.historicalDemandIndex) +
          weatherAdj +
          eventAdj +
          dayAdj,
      );

      const predictedWaitMinutes = Math.max(
        currentWaitMinutes,
        Math.round(currentWaitMinutes * breakMultiplier + peakAdjustmentMinutes * 0.55),
      );

      const loadRatio = Math.min(1, predictedWaitMinutes / 30);
      const queueLevel: StallForecast['queueLevel'] =
        predictedWaitMinutes <= 10 ? 'Short wait' : predictedWaitMinutes <= 18 ? 'Moderate' : 'Busy';

      return {
        stall,
        activePreOrders,
        aheadPortions,
        basePrepMinutes,
        historicalFactor: stall.historicalDemandIndex,
        peakAdjustmentMinutes,
        currentWaitMinutes,
        predictedWaitMinutes,
        loadRatio,
        queueLevel,
      };
    });
}
