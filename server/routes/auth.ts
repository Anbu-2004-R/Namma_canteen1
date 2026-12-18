import crypto from 'node:crypto';
import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import {
  generateSessionToken,
  hashSecret,
  hashSessionToken,
  makeServerId,
  verifySecret,
} from '../../src/db/crypto.ts';
import { db } from '../../src/db/index.ts';
import { cardPins, idCards, profiles, sessions, walletLedger, wallets } from '../../src/db/schema.ts';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import {
  extractBearer,
  requireAuth,
  type AuthRequest,
} from '../../src/middleware/auth.ts';
import type { UserRole } from '../../src/types/domain.ts';
import { AppError, moneyStr } from '../errors.ts';
import { loadSettings, writeAudit } from '../serializers.ts';

const router = Router();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const OWNER_ADMIN_EMAIL = 'anbuselvanswarna@gmail.com';

async function issueSession(profileId: string): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({
    tokenHash,
    profileId,
    expiresAt,
  });
  return token;
}

async function generateUniqueCardUid(): Promise<string> {
  for (let i = 0; i < 10; i += 1) {
    const num = crypto.randomInt(2000, 99999);
    const candidate = `NC-CARD-${num}`;
    const existing = await db
      .select({ id: idCards.id })
      .from(idCards)
      .where(eq(idCards.cardUid, candidate))
      .limit(1);
    if (existing.length === 0) return candidate;
  }
  return `NC-CARD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/** POST /api/v1/auth/firebase — Exchange/sync verified Firebase ID token into profiles (atomic upsert) */
router.post('/firebase', async (req, res, next) => {
  try {
    const token = extractBearer(req);
    if (!token) {
      throw new AppError('UNAUTHENTICATED', 'Missing Firebase ID token.', 401);
    }
    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(token);
    } catch {
      throw new AppError('UNAUTHENTICATED', 'Invalid or expired Firebase ID token.', 401);
    }

    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) {
      throw new AppError('INVALID_INPUT', 'Google account must provide an email address.', 400);
    }
    const displayName = (decoded.name ?? email.split('@')[0] ?? 'Campus User').trim().slice(0, 80);
    const settings = await loadSettings();
    const isOwner = email === OWNER_ADMIN_EMAIL;

    const existingByUid = await db
      .select()
      .from(profiles)
      .where(eq(profiles.firebaseUid, decoded.uid))
      .limit(1);

    let profile = existingByUid[0];

    if (!profile) {
      const existingByEmail = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, email))
        .limit(1);

      if (existingByEmail[0]) {
        const updated = await db
          .update(profiles)
          .set({
            firebaseUid: decoded.uid,
            name: existingByEmail[0].name || displayName,
            role: isOwner ? 'admin' : existingByEmail[0].role,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, existingByEmail[0].id))
          .returning();
        profile = updated[0];
      } else {
        const newId = makeServerId(isOwner ? 'adm' : 'stu');
        const role: UserRole = isOwner ? 'admin' : 'student';
        const cardUid = role === 'student' ? await generateUniqueCardUid() : null;
        const starter = role === 'student' && settings.demoMode ? 250 : 0;

        profile = await db.transaction(async (tx) => {
          const inserted = await tx
            .insert(profiles)
            .values({
              id: newId,
              firebaseUid: decoded.uid,
              email,
              name: displayName,
              role,
              status: 'active',
              canteenId: 'canteen-1',
              rollNumber: role === 'student' ? `NC${crypto.randomInt(1000, 9999)}` : null,
              department: role === 'student' ? 'University Member' : null,
              isSandboxDemo: false,
            })
            .onConflictDoUpdate({
              target: profiles.firebaseUid,
              set: { email, updatedAt: new Date() },
            })
            .returning();

          const created = inserted[0];

          if (created.role === 'student' && cardUid) {
            await tx
              .insert(wallets)
              .values({
                studentId: created.id,
                balance: moneyStr(starter),
                maxBalance: moneyStr(settings.maxWalletBalance),
                version: 1,
              })
              .onConflictDoNothing();

            if (starter > 0) {
              await tx
                .insert(walletLedger)
                .values({
                  id: makeServerId('wt'),
                  studentId: created.id,
                  type: 'top_up',
                  amount: moneyStr(starter),
                  balanceAfter: moneyStr(starter),
                  reference: 'WELCOME-DEMO',
                  reason: 'Track B demo starter wallet credit',
                  idempotencyKey: `welcome-${created.id}`,
                })
                .onConflictDoNothing();
            }

            await tx
              .insert(idCards)
              .values({
                id: makeServerId('card'),
                studentId: created.id,
                cardUid,
                isFrozen: false,
                failedPinAttempts: 0,
              })
              .onConflictDoNothing();
          }

          await writeAudit(tx, {
            actorId: created.id,
            actorLabel: created.name,
            action: 'USER_REGISTERED',
            entity: 'profile',
            entityId: created.id,
            details: { provider: 'firebase_google', role: created.role },
          });

          return created;
        });
      }
    }

    if (profile.status !== 'active') {
      throw new AppError('UNAUTHORIZED', 'This account is suspended or inactive.', 403);
    }

    res.json({
      user: {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        role: profile.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/auth/register — Student registration with scrypt password & 4–6 digit card PIN (FR-H15) */
router.post('/register', async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = String(body.name ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const rollNumber = String(body.rollNumber ?? '').trim().slice(0, 32) || `NC${crypto.randomInt(1000, 9999)}`;
    const department = String(body.department ?? '').trim().slice(0, 64) || 'General';
    const password = String(body.password ?? '');
    const pin = String(body.pin ?? '').trim();

    if (name.length < 2 || name.length > 80) {
      throw new AppError('INVALID_INPUT', 'Enter your full name (2–80 characters).', 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError('INVALID_INPUT', 'Enter a valid university email address.', 400);
    }
    if (password.length < 6 || password.length > 128) {
      throw new AppError('INVALID_INPUT', 'Password must be at least 6 characters.', 400);
    }
    if (!/^\d{4,6}$/.test(pin)) {
      throw new AppError('INVALID_INPUT', 'Card PIN must be 4 to 6 numeric digits (FR-H03).', 400);
    }

    const existing = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);
    if (existing.length > 0) {
      throw new AppError('INVALID_INPUT', 'An account with this email already exists.', 409);
    }

    const [passwordHash, pinHash, cardUid, settings] = await Promise.all([
      hashSecret(password),
      hashSecret(pin),
      generateUniqueCardUid(),
      loadSettings(),
    ]);

    const starter = settings.demoMode ? 250 : 0;
    const studentId = makeServerId('stu');
    const cardId = makeServerId('card');

    await db.transaction(async (tx) => {
      await tx.insert(profiles).values({
        id: studentId,
        email,
        passwordHash,
        name,
        role: 'student', // Always enforced server-side
        status: 'active',
        rollNumber,
        department,
        canteenId: 'canteen-1',
        isSandboxDemo: false,
      });

      await tx.insert(wallets).values({
        studentId,
        balance: moneyStr(starter),
        maxBalance: moneyStr(settings.maxWalletBalance),
        version: 1,
      });

      if (starter > 0) {
        await tx.insert(walletLedger).values({
          id: makeServerId('wt'),
          studentId,
          type: 'top_up',
          amount: moneyStr(starter),
          balanceAfter: moneyStr(starter),
          reference: 'WELCOME-DEMO',
          reason: 'Track B demo starter wallet credit',
          idempotencyKey: `welcome-${studentId}`,
        });
      }

      await tx.insert(idCards).values({
        id: cardId,
        studentId,
        cardUid,
        isFrozen: false,
        failedPinAttempts: 0,
      });

      await tx.insert(cardPins).values({
        cardId,
        pinHash,
      });

      await writeAudit(tx, {
        actorId: studentId,
        actorLabel: name,
        action: 'USER_REGISTERED',
        entity: 'profile',
        entityId: studentId,
        details: { provider: 'email_password', cardUid },
      });
    });

    const token = await issueSession(studentId);
    res.status(201).json({
      token,
      user: { id: studentId, name, email, role: 'student' as UserRole },
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/auth/login — Email/password verification using scrypt + timingSafeEqual */
router.post('/login', async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');

    if (!email || !password) {
      throw new AppError('INVALID_INPUT', 'Email and password are required.', 400);
    }

    const rows = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    const profile = rows[0];
    if (!profile || !profile.passwordHash) {
      throw new AppError('UNAUTHENTICATED', 'Invalid email or password.', 401);
    }
    if (profile.status !== 'active') {
      throw new AppError('UNAUTHORIZED', 'This account is suspended or offboarded.', 403);
    }

    const valid = await verifySecret(password, profile.passwordHash);
    if (!valid) {
      throw new AppError('UNAUTHENTICATED', 'Invalid email or password.', 401);
    }

    const token = await issueSession(profile.id);
    await writeAudit(db, {
      actorId: profile.id,
      actorLabel: profile.name,
      action: 'USER_LOGIN',
      entity: 'profile',
      entityId: profile.id,
      details: { method: 'email_password', role: profile.role },
    });

    res.json({
      token,
      user: { id: profile.id, name: profile.name, email: profile.email, role: profile.role },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/auth/demo-session — Track B sandbox evaluation session.
 * Strictly gated by BOTH system_settings.demoMode === true AND ALLOW_DEMO_AUTH !== 'false',
 * and restricted to seeded non-owner sandbox demo accounts (is_sandbox_demo = true).
 */
router.post('/demo-session', async (req, res, next) => {
  try {
    const settings = await loadSettings();
    if (!settings.demoMode || process.env['ALLOW_DEMO_AUTH'] === 'false') {
      throw new AppError(
        'DEMO_MODE_REQUIRED',
        'Demo sandbox sign-in is disabled. Sign in with your registered email or Google account.',
        403,
      );
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const profileId = typeof body.profileId === 'string' ? body.profileId.trim() : '';
    const role = typeof body.role === 'string' ? body.role.trim() : '';

    let profile;
    if (profileId) {
      const rows = await db
        .select()
        .from(profiles)
        .where(
          and(
            eq(profiles.id, profileId),
            eq(profiles.isSandboxDemo, true),
            eq(profiles.status, 'active'),
          ),
        )
        .limit(1);
      profile = rows[0];
    } else if (role === 'student' || role === 'staff' || role === 'admin') {
      const rows = await db
        .select()
        .from(profiles)
        .where(
          and(
            eq(profiles.role, role),
            eq(profiles.isSandboxDemo, true),
            eq(profiles.status, 'active'),
          ),
        )
        .limit(1);
      profile = rows[0];
    }

    if (!profile) {
      throw new AppError('INVALID_INPUT', 'Selected demo sandbox account is unavailable.', 404);
    }

    const token = await issueSession(profile.id);
    await writeAudit(db, {
      actorId: profile.id,
      actorLabel: profile.name,
      action: 'DEMO_SESSION_STARTED',
      entity: 'profile',
      entityId: profile.id,
      details: { role: profile.role },
    });

    res.json({
      token,
      user: { id: profile.id, name: profile.name, email: profile.email, role: profile.role },
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/auth/logout — Revoke opaque server session */
router.post('/logout', async (req, res, next) => {
  try {
    const token = extractBearer(req);
    if (token && token.split('.').length !== 3) {
      await db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)));
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** GET /api/v1/auth/me */
router.get('/me', requireAuth, (req: AuthRequest, res) => {
  const actor = req.actor!;
  res.json({
    user: {
      id: actor.id,
      name: actor.name,
      email: actor.email,
      role: actor.role,
      permissions: actor.permissions,
    },
  });
});

export default router;
