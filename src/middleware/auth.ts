import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { AppError } from '../../server/errors.ts';
import { hashSessionToken } from '../db/crypto.ts';
import { db } from '../db/index.ts';
import { profiles, sessions } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { PermissionCode, UserRole } from '../types/domain.ts';

export type ProfileRow = typeof profiles.$inferSelect;

export interface AuthenticatedActor {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: string;
  canteenId: string | null;
  permissions: PermissionCode[];
  assignedStallIds: string[];
  profile: ProfileRow;
  authSource: 'firebase' | 'session';
}

export interface AuthRequest extends Request {
  actor?: AuthenticatedActor;
}

function toActor(profile: ProfileRow, authSource: 'firebase' | 'session'): AuthenticatedActor {
  return {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    role: (profile.role as UserRole) || 'student',
    status: profile.status,
    canteenId: profile.canteenId,
    permissions: (profile.permissions ?? []) as PermissionCode[],
    assignedStallIds: profile.assignedStallIds ?? [],
    profile,
    authSource,
  };
}

export async function resolveAuthToken(token: string): Promise<AuthenticatedActor | null> {
  if (!token) return null;

  // 1. Check Firebase ID token when token resembles a 3-part JWT
  if (token.split('.').length === 3) {
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const rows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.firebaseUid, decoded.uid))
        .limit(1);
      const profile = rows[0];
      if (!profile || profile.status !== 'active') return null;
      return toActor(profile, 'firebase');
    } catch {
      return null;
    }
  }

  // 2. Check opaque server-issued session token (SHA-256 hashed in DB)
  try {
    const tokenHash = hashSessionToken(token);
    const now = new Date();
    const rows = await db
      .select({ profile: profiles })
      .from(sessions)
      .innerJoin(profiles, eq(sessions.profileId, profiles.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);
    const profile = rows[0]?.profile;
    if (!profile || profile.status !== 'active') return null;
    return toActor(profile, 'session');
  } catch (err) {
    console.error('Session lookup failed:', err);
    return null;
  }
}

export function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (token) {
    req.actor = (await resolveAuthToken(token)) ?? undefined;
  }
  next();
}

export async function requireAuth(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    next(new AppError('UNAUTHENTICATED', 'Authentication required. Please sign in.', 401));
    return;
  }
  const actor = await resolveAuthToken(token);
  if (!actor) {
    next(new AppError('UNAUTHENTICATED', 'Your session has expired or is invalid. Please sign in again.', 401));
    return;
  }
  req.actor = actor;
  next();
}

export function requireRole(...allowed: UserRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.actor) {
      next(new AppError('UNAUTHENTICATED', 'Authentication required.', 401));
      return;
    }
    if (!allowed.includes(req.actor.role)) {
      next(new AppError('UNAUTHORIZED', 'You do not have permission to access this resource.', 403));
      return;
    }
    next();
  };
}

export function hasPermission(actor: AuthenticatedActor, code: PermissionCode): boolean {
  if (actor.role === 'admin') return true;
  if (actor.role !== 'staff') return false;
  return actor.permissions.includes(code);
}

export function requirePermission(code: PermissionCode) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.actor) {
      next(new AppError('UNAUTHENTICATED', 'Authentication required.', 401));
      return;
    }
    if (!hasPermission(req.actor, code)) {
      next(
        new AppError('UNAUTHORIZED', `Missing required permission: ${code}.`, 403, {
          permission: code,
        }),
      );
      return;
    }
    next();
  };
}
