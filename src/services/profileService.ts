import type { DietaryTag, StudentPreferences } from '../types';
import { apiFetch } from './client';

export const profileService = {
  async updateProfile(input: {
    name: string;
    department: string;
    dietaryPreferences: DietaryTag[];
    preferences: StudentPreferences;
  }): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/profile', { method: 'PATCH', body: input });
  },
};
