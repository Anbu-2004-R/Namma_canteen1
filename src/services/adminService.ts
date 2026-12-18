import type { AuditLogEntry, PermissionCode, PickupSlot, Stall, SystemSettings } from '../types';
import { apiFetch } from './client';
import type { AdminDashboardMetrics } from './contracts';

export const adminService = {
  async getDashboard(): Promise<AdminDashboardMetrics> {
    return apiFetch('/admin/dashboard');
  },

  async saveStall(
    stall: Omit<Stall, 'id' | 'canteenId' | 'popularityScore' | 'historicalDemandIndex'> & { id?: string },
  ): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/stalls', { method: 'POST', body: stall });
  },

  async toggleStall(stallId: string): Promise<{ ok: boolean }> {
    return apiFetch(`/stalls/${encodeURIComponent(stallId)}/toggle`, { method: 'PATCH' });
  },

  async savePickupSlot(
    slot: Omit<PickupSlot, 'id' | 'canteenId' | 'portionsBooked'> & { id?: string },
  ): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/slots', { method: 'POST', body: slot });
  },

  async toggleSlot(slotId: string): Promise<{ ok: boolean }> {
    return apiFetch(`/slots/${encodeURIComponent(slotId)}/toggle`, { method: 'PATCH' });
  },

  async toggleUserStatus(userId: string): Promise<{ ok: boolean; status: string; message: string }> {
    return apiFetch('/admin/users/status', { method: 'PATCH', body: { userId } });
  },

  async addStaffMember(input: {
    name: string;
    email: string;
    assignedStallIds: string[];
    password?: string;
  }): Promise<{ ok: boolean; id: string; message: string }> {
    return apiFetch('/admin/staff', { method: 'POST', body: input });
  },

  async assignStaffStall(staffId: string, stallId: string): Promise<{ ok: boolean }> {
    return apiFetch(`/admin/staff/${encodeURIComponent(staffId)}/stall`, {
      method: 'POST',
      body: { stallId },
    });
  },

  async toggleStaffPermission(
    staffId: string,
    code: PermissionCode,
  ): Promise<{ ok: boolean; granted: boolean; message: string }> {
    return apiFetch(`/admin/staff/${encodeURIComponent(staffId)}/permission`, {
      method: 'POST',
      body: { code },
    });
  },

  async updateSettings(patch: Partial<SystemSettings>): Promise<{ settings: SystemSettings; message: string }> {
    return apiFetch('/admin/settings', { method: 'PATCH', body: patch });
  },

  async resetDemoData(): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/admin/reset-demo', { method: 'POST' });
  },

  async getAuditLogs(): Promise<{ auditLogs: AuditLogEntry[] }> {
    return apiFetch('/admin/audit-logs');
  },
};
