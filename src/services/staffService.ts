import { apiFetch } from './client';

export const staffService = {
  async addIngredient(input: {
    name: string;
    unit: string;
    currentStock: number;
    minThreshold: number;
    supplier: string;
  }): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/ingredients', { method: 'POST', body: input });
  },

  async adjustIngredient(
    ingredientId: string,
    delta: number,
    reason: string,
    type: 'delivery' | 'adjustment',
  ): Promise<{ ok: boolean; message: string }> {
    return apiFetch(`/ingredients/${encodeURIComponent(ingredientId)}/adjust`, {
      method: 'PATCH',
      body: { delta, reason, type },
    });
  },

  async recordWastage(
    foodItemId: string,
    portions: number,
    reason: string,
  ): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/wastage', {
      method: 'POST',
      body: { foodItemId, portions, reason },
    });
  },
};
