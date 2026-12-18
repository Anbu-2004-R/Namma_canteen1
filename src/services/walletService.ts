import { apiFetch, createIdempotencyKey } from './client';

export const walletService = {
  async topUp(amount: number): Promise<{ balance: number; message: string }> {
    const idempotencyKey = createIdempotencyKey('topup');
    return apiFetch('/wallet/top-up', {
      method: 'POST',
      body: { amount, idempotencyKey },
      idempotencyKey,
    });
  },

  async adjust(studentId: string, delta: number, reason: string): Promise<{ balance: number; message: string }> {
    return apiFetch('/wallet/adjust', {
      method: 'POST',
      body: { studentId, delta, reason },
    });
  },

  async recordCounterPayment(
    paymentId: string,
    method?: 'cash_counter' | 'card_counter',
  ): Promise<{ ok: boolean; message: string }> {
    return apiFetch(`/payments/${encodeURIComponent(paymentId)}/record`, {
      method: 'POST',
      body: { method },
    });
  },
};
