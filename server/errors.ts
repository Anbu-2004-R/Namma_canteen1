export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'UNAUTHORIZED'
  | 'INVALID_INPUT'
  | 'ITEM_UNAVAILABLE'
  | 'INSUFFICIENT_STOCK'
  | 'INSUFFICIENT_WALLET_BALANCE'
  | 'CARD_FROZEN'
  | 'INVALID_PIN'
  | 'PIN_LOCKED'
  | 'CHECKIN_REQUIRED'
  | 'TOKEN_LIMIT_REACHED'
  | 'DUPLICATE_ORDER'
  | 'ORDER_NOT_FOUND'
  | 'INVALID_STATUS_TRANSITION'
  | 'PAYMENT_FAILED'
  | 'SLOT_UNAVAILABLE'
  | 'DEMO_MODE_REQUIRED'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ApiErrorCode,
    message: string,
    status = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function toMoney(value: string | number | null | undefined): number {
  const n = typeof value === 'string' ? Number.parseFloat(value) : Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function moneyStr(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

export function getOperatingDate(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}
