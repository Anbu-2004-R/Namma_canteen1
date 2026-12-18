import type { ComplaintCategory, ComplaintPriority, ComplaintStatus } from '../types';
import { apiFetch } from './client';

export const notificationService = {
  async markRead(notificationId: string): Promise<{ ok: boolean }> {
    return apiFetch(`/notifications/${encodeURIComponent(notificationId)}/read`, { method: 'PATCH' });
  },

  async markAllRead(): Promise<{ ok: boolean }> {
    return apiFetch('/notifications/read-all', { method: 'POST' });
  },

  async publishAnnouncement(input: {
    title: string;
    message: string;
    audience: 'all' | 'students' | 'staff';
  }): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/announcements', { method: 'POST', body: input });
  },

  async submitComplaint(input: {
    category: ComplaintCategory;
    description: string;
    orderId?: string;
    stallId?: string;
  }): Promise<{ ok: boolean; id: string; message: string }> {
    return apiFetch('/complaints', { method: 'POST', body: input });
  },

  async updateComplaint(
    complaintId: string,
    patch: {
      status: ComplaintStatus;
      priority: ComplaintPriority;
      resolution?: string;
      internalNote?: string;
      assigneeName?: string;
    },
  ): Promise<{ ok: boolean; message: string }> {
    return apiFetch(`/complaints/${encodeURIComponent(complaintId)}`, { method: 'PATCH', body: patch });
  },

  async submitFeedback(input: {
    orderId: string;
    rating: 1 | 2 | 3 | 4 | 5;
    comment: string;
  }): Promise<{ ok: boolean; message: string }> {
    return apiFetch('/feedback', { method: 'POST', body: input });
  },
};
