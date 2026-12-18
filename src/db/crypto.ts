import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

const EPHEMERAL_QR_SECRET = crypto.randomBytes(32).toString('hex');

function getQrSigningSecret(): string {
  return process.env['QR_SIGNING_SECRET'] || EPHEMERAL_QR_SECRET;
}

export async function hashSecret(value: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(value, salt, KEY_LENGTH)) as Buffer;
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifySecret(value: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const expected = Buffer.from(hashHex, 'hex');
    const derived = (await scryptAsync(value, salt, expected.length)) as Buffer;
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signTokenQr(canteenId: string, tokenDate: string, token: string): string {
  const payload = `${canteenId}|${tokenDate}|${token.toUpperCase()}`;
  return crypto.createHmac('sha256', getQrSigningSecret()).update(payload).digest('base64url').slice(0, 24);
}

export function verifyTokenQr(
  canteenId: string,
  tokenDate: string,
  token: string,
  signature: string,
): boolean {
  const expected = signTokenQr(canteenId, tokenDate, token);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function makeServerId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}
