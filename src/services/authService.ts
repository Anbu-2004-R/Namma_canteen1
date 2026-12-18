import type { UserRole } from '../types';
import { apiFetch, setSessionToken } from './client';
import type { WorkspaceSnapshotResponse } from './contracts';

export interface AuthUserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export const authService = {
  async syncFirebaseToken(idToken: string): Promise<{ user: AuthUserSummary }> {
    setSessionToken(null);
    return apiFetch('/auth/firebase', { method: 'POST', tokenOverride: idToken });
  },

  async login(email: string, password: string): Promise<{ token: string; user: AuthUserSummary }> {
    const res = await apiFetch<{ token: string; user: AuthUserSummary }>('/auth/login', {
      method: 'POST',
      body: { email, password },
      skipAuth: true,
    });
    setSessionToken(res.token);
    return res;
  },

  async registerStudent(input: {
    name: string;
    email: string;
    rollNumber: string;
    department: string;
    password: string;
    pin: string;
  }): Promise<{ token: string; user: AuthUserSummary }> {
    const res = await apiFetch<{ token: string; user: AuthUserSummary }>('/auth/register', {
      method: 'POST',
      body: input,
      skipAuth: true,
    });
    setSessionToken(res.token);
    return res;
  },

  async startDemoSession(input: {
    role?: UserRole;
    profileId?: string;
  }): Promise<{ token: string; user: AuthUserSummary }> {
    const res = await apiFetch<{ token: string; user: AuthUserSummary }>('/auth/demo-session', {
      method: 'POST',
      body: input,
      skipAuth: true,
    });
    setSessionToken(res.token);
    return res;
  },

  async logout(): Promise<void> {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setSessionToken(null);
    }
  },

  async getWorkspace(): Promise<WorkspaceSnapshotResponse> {
    return apiFetch<WorkspaceSnapshotResponse>('/workspace');
  },
};
