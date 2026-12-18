import { apiFetch } from './client';

export const cardService = {
  async tapIn(pin: string): Promise<{ ok: boolean; cardUid: string; message: string }> {
    return apiFetch('/card/tap-in', { method: 'POST', body: { pin } });
  },

  async freeze(): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/card/freeze', { method: 'POST' });
  },

  async unfreeze(pin: string): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/card/unfreeze', { method: 'POST', body: { pin } });
  },

  async setPin(newPin: string, currentPin?: string): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/card/pin', { method: 'POST', body: { newPin, currentPin } });
  },

  async listCheckIns(): Promise<{
    checkIns: Array<{ id: string; cardId: string; canteenId: string; checkedInAt: string }>;
  }> {
    return apiFetch('/card/check-ins');
  },
};
