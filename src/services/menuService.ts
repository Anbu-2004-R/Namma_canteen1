import type { Allergen, DietaryTag, FoodItem, PickupSlot, Stall, SystemSettings } from '../types';
import { apiFetch } from './client';
import type { PublicOverviewResponse } from './contracts';

export const menuService = {
  async getPublicOverview(): Promise<PublicOverviewResponse> {
    return apiFetch<PublicOverviewResponse>('/public/overview', { skipAuth: true });
  },

  async getMenu(): Promise<{
    menuItems: FoodItem[];
    stalls: Stall[];
    pickupSlots: PickupSlot[];
    settings: SystemSettings;
  }> {
    return apiFetch('/menu', { skipAuth: true });
  },

  async saveMenuItem(input: {
    id?: string;
    name: string;
    tamilName: string;
    description: string;
    stallId: string;
    categoryId: string;
    imageUrl: string;
    prepMinutes: number;
    isRestockEligible: boolean;
    requiresLunchCheckIn: boolean;
    dietaryTags: DietaryTag[];
    allergens: Allergen[];
    price?: number;
    stockCount?: number;
  }): Promise<{ item: FoodItem; message: string }> {
    return apiFetch('/menu', { method: 'POST', body: input });
  },

  async toggleAvailability(itemId: string): Promise<{ item: FoodItem; message: string }> {
    return apiFetch(`/menu/${encodeURIComponent(itemId)}/availability`, { method: 'PATCH' });
  },

  async updatePrice(itemId: string, newPrice: number): Promise<{ item: FoodItem; message: string }> {
    return apiFetch(`/menu/${encodeURIComponent(itemId)}/price`, {
      method: 'PATCH',
      body: { newPrice },
    });
  },

  async updateStock(
    itemId: string,
    deltaOrAbsolute: number,
    mode: 'add' | 'set',
    reason: string,
  ): Promise<{ item: FoodItem; message: string }> {
    return apiFetch(`/menu/${encodeURIComponent(itemId)}/stock`, {
      method: 'PATCH',
      body: { deltaOrAbsolute, mode, reason },
    });
  },

  async archiveItem(itemId: string): Promise<{ ok: boolean; message: string }> {
    return apiFetch(`/menu/${encodeURIComponent(itemId)}/archive`, { method: 'PATCH' });
  },
};
