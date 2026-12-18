import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { hashSecret, makeServerId, verifySecret } from '../../src/db/crypto.ts';
import { db } from '../../src/db/index.ts';
import {
  cardCheckIns,
  cardPins,
  idCards,
  orders,
  payments,
  profiles,
  walletLedger,
  wallets,
} from '../../src/db/schema.ts';
import {
  requireAuth,
  requirePermission,
  requireRole,
  type AuthRequest,
  type AuthenticatedActor,
} from '../../src/middleware/auth.ts';
import { AppError, moneyStr, toMoney } from '../errors.ts';
import { broadcastEvent } from '../realtime.ts';
import { createNotification, loadSettings, writeAudit } from '../serializers.ts';

const router = Router();
const PIN_WINDOW_MS = 10 * 60_000;
const PIN_LOCK_MS = 10 * 60_000;
const MAX_PIN_ATTEMPTS = 5;

/**
 * Verifies a student's card PIN inside a locked transaction, committing failed-attempt
 * increments and lockouts even when verification returns false (never rolled back).
 */
async function verifyCardPinWithLockout(
  actor: AuthenticatedActor,
  pin: string,
  actionContext: 'tap_in' | 'unfreeze',
): Promise<{ ok: true; cardId: string; cardUid: string } | { ok: false; error: AppError }> {
  return db.transaction(async (tx) => {
    const cardRows = await tx
      .select()
      .from(idCards)
      .where(eq(idCards.studentId, actor.id))
      .for('update');
    const card = cardRows[0];
    if (!card) {
      return {
        ok: false,
        error: new AppError('INVALID_INPUT', 'No campus ID card is assigned to this account.', 404),
      };
    }

    if (actionContext === 'tap_in' && card.isFrozen) {
      return {
        ok: false,
        error: new AppError('CARD_FROZEN', 'Your ID card is frozen. Unfreeze it before tapping in.', 403),
      };
    }

    const now = new Date();
    if (card.lockedUntil && card.lockedUntil.getTime() > now.getTime()) {
      return {
        ok: false,
        error: new AppError(
          'PIN_LOCKED',
          'ID card PIN is locked for 10 minutes after repeated incorrect attempts.',
          423,
          { lockedUntil: card.lockedUntil.toISOString() },
        ),
      };
    }

    const pinRows = await tx
      .select()
      .from(cardPins)
      .where(eq(cardPins.cardId, card.id))
      .limit(1);
    const pinRecord = pinRows[0];
    if (!pinRecord) {
      return {
        ok: false,
        error: new AppError(
          'INVALID_PIN',
          'No card PIN is configured yet. Set a 4–6 digit PIN below first.',
          400,
        ),
      };
    }

    const valid = await verifySecret(pin, pinRecord.pinHash);
    if (!valid) {
      const withinWindow =
        card.firstFailedAt && now.getTime() - card.firstFailedAt.getTime() <= PIN_WINDOW_MS;
      const nextAttempts = withinWindow ? card.failedPinAttempts + 1 : 1;
      const nextFirstFailed = withinWindow ? card.firstFailedAt : now;
      const locked = nextAttempts >= MAX_PIN_ATTEMPTS;
      const lockedUntil = locked ? new Date(now.getTime() + PIN_LOCK_MS) : null;

      await tx
        .update(idCards)
        .set({
          failedPinAttempts: nextAttempts,
          firstFailedAt: nextFirstFailed,
          lockedUntil,
        })
        .where(eq(idCards.id, card.id));

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: locked ? 'CARD_LOCKED' : 'PIN_FAILED',
        entity: 'id_card',
        entityId: card.id,
        details: { attempts: nextAttempts, context: actionContext },
      });

      if (locked) {
        return {
          ok: false,
          error: new AppError(
            'PIN_LOCKED',
            'Too many incorrect PIN attempts. Card locked for 10 minutes.',
            423,
            { lockedUntil: lockedUntil!.toISOString() },
          ),
        };
      }
      return {
        ok: false,
        error: new AppError(
          'INVALID_PIN',
          `Incorrect PIN. ${MAX_PIN_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
          401,
          { attemptsRemaining: MAX_PIN_ATTEMPTS - nextAttempts },
        ),
      };
    }

    // Success: reset failure counters and perform requested card update
    if (actionContext === 'tap_in') {
      await tx
        .update(idCards)
        .set({
          failedPinAttempts: 0,
          firstFailedAt: null,
          lockedUntil: null,
          lastCheckInAt: now,
        })
        .where(eq(idCards.id, card.id));

      await tx.insert(cardCheckIns).values({
        id: makeServerId('chk'),
        cardId: card.id,
        studentId: actor.id,
        canteenId: actor.canteenId || 'canteen-1',
        checkedInAt: now,
      });

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'CARD_CHECK_IN',
        entity: 'id_card',
        entityId: card.id,
        details: { cardUid: card.cardUid },
      });
    } else {
      await tx
        .update(idCards)
        .set({
          isFrozen: false,
          failedPinAttempts: 0,
          firstFailedAt: null,
          lockedUntil: null,
        })
        .where(eq(idCards.id, card.id));

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'CARD_UNFROZEN',
        entity: 'id_card',
        entityId: card.id,
        details: { cardUid: card.cardUid },
      });
    }

    return { ok: true, cardId: card.id, cardUid: card.cardUid };
  });
}

/** POST /api/v1/wallet/top-up — Track B demo wallet top-up (student only, gated by demoMode) */
router.post('/wallet/top-up', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const amount = toMoney(Number(body.amount));
    const idempotencyKey = (
      req.header('Idempotency-Key')?.trim() ||
      (typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '') ||
      makeServerId('topup')
    ).slice(0, 120);

    if (!Number.isFinite(amount) || amount <= 0 || amount > 2000) {
      throw new AppError('INVALID_INPUT', 'Top-up amount must be between ₹1 and ₹2,000.', 400);
    }

    const result = await db.transaction(async (tx) => {
      const settings = await loadSettings(tx);
      if (!settings.demoMode) {
        throw new AppError(
          'DEMO_MODE_REQUIRED',
          'Self-service wallet top-up is only available in Track B demo mode.',
          403,
        );
      }

      const existingLedger = await tx
        .select()
        .from(walletLedger)
        .where(eq(walletLedger.idempotencyKey, idempotencyKey))
        .limit(1);
      if (existingLedger[0]) {
        return { balance: toMoney(existingLedger[0].balanceAfter), idempotent: true };
      }

      const walletRows = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.studentId, actor.id))
        .for('update');
      const wallet = walletRows[0];
      if (!wallet) {
        throw new AppError('INVALID_INPUT', 'Wallet not found for this student.', 404);
      }

      const currentBalance = toMoney(wallet.balance);
      const maxBalance = toMoney(wallet.maxBalance) || settings.maxWalletBalance || 2000;
      const nextBalance = toMoney(currentBalance + amount);
      if (nextBalance > maxBalance) {
        throw new AppError(
          'INVALID_INPUT',
          `Wallet balance cannot exceed ₹${maxBalance.toFixed(2)} (BR-15).`,
          409,
        );
      }

      await tx
        .update(wallets)
        .set({ balance: moneyStr(nextBalance), version: wallet.version + 1, updatedAt: new Date() })
        .where(eq(wallets.studentId, actor.id));

      await tx.insert(walletLedger).values({
        id: makeServerId('wt'),
        studentId: actor.id,
        type: 'top_up',
        amount: moneyStr(amount),
        balanceAfter: moneyStr(nextBalance),
        reference: `TOPUP-${Date.now().toString(36).toUpperCase()}`,
        reason: 'Track B demo wallet top-up',
        idempotencyKey,
        actorId: actor.id,
      });

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'WALLET_TOP_UP',
        entity: 'wallet',
        entityId: actor.id,
        details: { amount, balanceAfter: nextBalance },
      });

      return { balance: nextBalance, idempotent: false };
    });

    broadcastEvent('wallet:updated', { userIds: [actor.id] });
    res.json({
      balance: result.balance,
      message: `Added ₹${amount.toFixed(2)} (Track B demo credit). New balance ₹${result.balance.toFixed(2)}.`,
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/wallet/adjust — Admin-only manual wallet adjustment */
router.post('/wallet/adjust', requireAuth, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const studentId = String(body.studentId ?? '').trim();
    const delta = toMoney(Number(body.delta));
    const reason = String(body.reason ?? '').trim().slice(0, 200);

    if (!studentId || !Number.isFinite(delta) || delta === 0 || !reason) {
      throw new AppError('INVALID_INPUT', 'Student ID, non-zero amount, and reason are required.', 400);
    }

    const nextBalance = await db.transaction(async (tx) => {
      const studentRows = await tx.select().from(profiles).where(eq(profiles.id, studentId)).limit(1);
      if (!studentRows[0] || studentRows[0].role !== 'student') {
        throw new AppError('INVALID_INPUT', 'Student account not found.', 404);
      }

      const walletRows = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.studentId, studentId))
        .for('update');
      const wallet = walletRows[0];
      if (!wallet) {
        throw new AppError('INVALID_INPUT', 'Student wallet not found.', 404);
      }

      const next = toMoney(toMoney(wallet.balance) + delta);
      if (next < 0) {
        throw new AppError('INSUFFICIENT_WALLET_BALANCE', 'Wallet balance cannot go below ₹0.00.', 409);
      }

      await tx
        .update(wallets)
        .set({ balance: moneyStr(next), version: wallet.version + 1, updatedAt: new Date() })
        .where(eq(wallets.studentId, studentId));

      await tx.insert(walletLedger).values({
        id: makeServerId('wt'),
        studentId,
        type: 'adjustment',
        amount: moneyStr(delta),
        balanceAfter: moneyStr(next),
        reference: `ADJ-${Date.now().toString(36).toUpperCase()}`,
        reason,
        actorId: actor.id,
      });

      await createNotification(tx, {
        targetRole: 'student',
        userId: studentId,
        type: 'payment',
        title: delta > 0 ? 'Wallet credited by admin' : 'Wallet adjusted by admin',
        message: `${delta > 0 ? '+' : ''}₹${delta.toFixed(2)} — ${reason}`,
      });

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'WALLET_ADJUSTED',
        entity: 'wallet',
        entityId: studentId,
        details: { delta, balanceAfter: next, reason },
      });

      return next;
    });

    broadcastEvent('wallet:updated', { userIds: [studentId], roles: ['admin'] });
    res.json({ balance: nextBalance, message: `Wallet adjusted. New balance ₹${nextBalance.toFixed(2)}.` });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/payments/:id/record — Record pending cash/card payment at counter */
router.post(
  '/payments/:id/record',
  requireAuth,
  requirePermission('CASH_RECORD'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const paymentId = String(req.params.id);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const method =
        body.method === 'card_counter' || body.method === 'cash_counter' ? body.method : undefined;

      const meta = await db.transaction(async (tx) => {
        const rows = await tx.select().from(payments).where(eq(payments.id, paymentId)).for('update');
        const pay = rows[0];
        if (!pay) {
          throw new AppError('INVALID_INPUT', 'Payment record not found.', 404);
        }
        if (pay.status === 'paid') {
          return { orderId: pay.orderId, alreadyPaid: true };
        }

        await tx
          .update(payments)
          .set({
            status: 'paid',
            method: method ?? pay.method,
            recordedBy: actor.name,
            note: `Recorded by ${actor.name} at counter`,
          })
          .where(eq(payments.id, paymentId));

        await tx
          .update(orders)
          .set({ paymentStatus: 'paid', updatedAt: new Date() })
          .where(eq(orders.id, pay.orderId));

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'PAYMENT_RECORDED',
          entity: 'payment',
          entityId: paymentId,
          details: { orderId: pay.orderId, token: pay.tokenSnapshot, method: method ?? pay.method },
        });

        return { orderId: pay.orderId, alreadyPaid: false };
      });

      broadcastEvent('order:updated', { roles: ['staff', 'admin'] }, { orderId: meta.orderId });
      res.json({
        ok: true,
        message: meta.alreadyPaid ? 'Payment was already recorded.' : 'Counter payment marked as paid.',
      });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/card/tap-in — Student ID card tap-in with 5-attempt lockout */
router.post('/card/tap-in', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const pin = String((req.body as Record<string, unknown>)?.pin ?? '').trim();
    if (!/^\d{4,6}$/.test(pin)) {
      throw new AppError('INVALID_PIN', 'Enter your 4 to 6 digit numeric card PIN.', 400);
    }

    const result = await verifyCardPinWithLockout(actor, pin, 'tap_in');
    if (result.ok === false) {
      broadcastEvent('card:updated', { userIds: [actor.id] });
      throw result.error;
    }

    broadcastEvent('card:updated', { userIds: [actor.id] });
    res.json({
      ok: true,
      cardUid: result.cardUid,
      message: 'ID card tap-in recorded. Lunch items are now unlocked.',
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/card/freeze — Immediate freeze without PIN (FR-H04) */
router.post('/card/freeze', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    await db.transaction(async (tx) => {
      const cardRows = await tx
        .select()
        .from(idCards)
        .where(eq(idCards.studentId, actor.id))
        .for('update');
      const card = cardRows[0];
      if (!card) {
        throw new AppError('INVALID_INPUT', 'No campus ID card found.', 404);
      }
      await tx.update(idCards).set({ isFrozen: true }).where(eq(idCards.id, card.id));
      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'CARD_FROZEN',
        entity: 'id_card',
        entityId: card.id,
        details: { cardUid: card.cardUid },
      });
    });

    broadcastEvent('card:updated', { userIds: [actor.id] });
    res.json({ ok: true, message: 'ID card frozen. Wallet payments are temporarily blocked.' });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/card/unfreeze — Unfreeze requires valid PIN */
router.post('/card/unfreeze', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const pin = String((req.body as Record<string, unknown>)?.pin ?? '').trim();
    if (!/^\d{4,6}$/.test(pin)) {
      throw new AppError('INVALID_PIN', 'Enter your 4 to 6 digit numeric card PIN to unfreeze.', 400);
    }

    const result = await verifyCardPinWithLockout(actor, pin, 'unfreeze');
    if (result.ok === false) {
      broadcastEvent('card:updated', { userIds: [actor.id] });
      throw result.error;
    }

    broadcastEvent('card:updated', { userIds: [actor.id] });
    res.json({ ok: true, message: 'ID card unfrozen. Wallet payments are active again.' });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/card/pin — Set or change 4–6 digit card PIN (scrypt hashed) */
router.post('/card/pin', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const newPin = String(body.newPin ?? body.pin ?? '').trim();
    const currentPin = String(body.currentPin ?? '').trim();

    if (!/^\d{4,6}$/.test(newPin)) {
      throw new AppError('INVALID_INPUT', 'PIN must be 4 to 6 numeric digits.', 400);
    }

    const cardRows = await db.select().from(idCards).where(eq(idCards.studentId, actor.id)).limit(1);
    const card = cardRows[0];
    if (!card) {
      throw new AppError('INVALID_INPUT', 'No campus ID card found.', 404);
    }

    const existingPin = await db.select().from(cardPins).where(eq(cardPins.cardId, card.id)).limit(1);
    if (existingPin[0]) {
      if (!currentPin) {
        throw new AppError('INVALID_PIN', 'Enter your current PIN to change it.', 400);
      }
      const ok = await verifySecret(currentPin, existingPin[0].pinHash);
      if (!ok) {
        throw new AppError('INVALID_PIN', 'Current PIN is incorrect.', 401);
      }
    }

    const pinHash = await hashSecret(newPin);
    await db
      .insert(cardPins)
      .values({ cardId: card.id, pinHash, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: cardPins.cardId,
        set: { pinHash, updatedAt: new Date() },
      });

    await writeAudit(db, {
      actorId: actor.id,
      actorLabel: actor.name,
      action: existingPin[0] ? 'CARD_PIN_CHANGED' : 'CARD_PIN_SET',
      entity: 'id_card',
      entityId: card.id,
    });

    broadcastEvent('card:updated', { userIds: [actor.id] });
    res.json({ ok: true, message: existingPin[0] ? 'Card PIN updated.' : 'Card PIN created.' });
  } catch (err) {
    next(err);
  }
});

/** GET /api/v1/card/check-ins — Student's own check-in history */
router.get('/card/check-ins', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const rows = await db
      .select()
      .from(cardCheckIns)
      .where(eq(cardCheckIns.studentId, req.actor!.id))
      .orderBy(desc(cardCheckIns.checkedInAt))
      .limit(30);
    res.json({
      checkIns: rows.map((r) => ({
        id: r.id,
        cardId: r.cardId,
        canteenId: r.canteenId,
        checkedInAt: r.checkedInAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
