import type { Order, OrderStatus } from '../types';
import { apiFetch } from './client';

export interface VerifyTokenResult {
  state: 'collected' | 'invalid' | 'already_used' | 'not_ready' | 'inactive';
  message: string;
  order?: Order;
}

export const orderService = {
  async listOrders(): Promise<{ orders: Order[] }> {
    return apiFetch('/orders');
  },

  async getOrder(orderId: string): Promise<{ order: Order }> {
    return apiFetch(`/orders/${encodeURIComponent(orderId)}`);
  },

  async placeOrder(input: {
    paymentMethod: 'wallet' | 'upi_demo' | 'cash_counter';
    pickupSlotId: string;
    items: Array<{ foodItemId: string; quantity: number; notes?: string }>;
    idempotencyKey: string;
  }): Promise<{ order: Order; idempotent?: boolean }> {
    return apiFetch('/orders', {
      method: 'POST',
      body: {
        paymentMethod: input.paymentMethod,
        pickupSlotId: input.pickupSlotId,
        items: input.items,
        idempotencyKey: input.idempotencyKey,
      },
      idempotencyKey: input.idempotencyKey,
    });
  },

  async placeWalkInOrder(input: {
    customerName: string;
    studentId?: string | null;
    items: Array<{ foodItemId: string; quantity: number; notes?: string }>;
    paymentMethod: 'cash_counter' | 'card_counter' | 'wallet';
    pickupSlotId?: string;
    idempotencyKey?: string;
  }): Promise<{ order: Order }> {
    return apiFetch('/orders/walk-in', {
      method: 'POST',
      body: input,
      idempotencyKey: input.idempotencyKey,
    });
  },

  async advanceStatus(orderId: string, status: OrderStatus): Promise<{ order: Order }> {
    return apiFetch(`/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },

  async cancelOrder(
    orderId: string,
    reasonCode: string,
    note?: string,
  ): Promise<{ order: Order; message: string }> {
    return apiFetch(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: { reasonCode, note },
    });
  },

  async expireOrder(
    orderId: string,
    forceDemo: boolean,
  ): Promise<{
    order: Order;
    refundAmount: number;
    retainedAmount: number;
    restocked: boolean;
    wastageLogged: boolean;
    message: string;
  }> {
    return apiFetch(`/orders/${encodeURIComponent(orderId)}/expire`, {
      method: 'POST',
      body: { forceDemo },
    });
  },

  async verifyToken(tokenInput: string, recordCashIfPending = false): Promise<VerifyTokenResult> {
    return apiFetch('/tokens/verify', {
      method: 'POST',
      body: { tokenInput, recordCashIfPending },
    });
  },
};
