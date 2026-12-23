import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const SCRYPT_KEY_LENGTH = 64;
const SESSION_COOKIE_NAME = 'hrcnd_session';
const SESSION_TTL_DEFAULT_MS = 24 * 60 * 60 * 1000; // 1 day
const SESSION_TTL_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getSessionTtlMs(rememberMe = false): number {
  return rememberMe ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_DEFAULT_MS;
}

export function getSessionExpiryIso(rememberMe = false): string {
  return new Date(Date.now() + getSessionTtlMs(rememberMe)).toISOString();
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function extractTokenFromRequest(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      return { token, source: 'bearer' };
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

function shouldUseSecureCookie(req?: Request): boolean {
  if (process.env.VERCEL || process.env.FORCE_SECURE_COOKIE === 'true') {
    return true;
  }
  if (!req) {
    return process.env.NODE_ENV === 'production';
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    const firstProto = forwardedProto.split(',')[0].trim().toLowerCase();
    if (firstProto === 'https') return true;
    if (firstProto === 'http') return false;
  }
  return Boolean(req.secure);
}

export function setSessionCookie(res: Response, rawToken: string, rememberMe = false, req?: Request): void {
  const maxAgeSeconds = Math.floor(getSessionTtlMs(rememberMe) / 1000);
  const secureAttrs = shouldUseSecureCookie(req)
    ? 'Secure; SameSite=None; Partitioned'
    : 'SameSite=Lax';
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; ${secureAttrs}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res: Response, req?: Request): void {
  const secureAttrs = shouldUseSecureCookie(req)
    ? 'Secure; SameSite=None; Partitioned'
    : 'SameSite=Lax';
  const cookie = `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; ${secureAttrs}`;
  res.setHeader('Set-Cookie', cookie);
}

export function isSameOriginOrCustomHeader(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (typeof xRequestedWith === 'string' && xRequestedWith.toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') {
    return false;
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
      : '';
    const host = typeof req.headers.host === 'string' ? req.headers.host.toLowerCase() : '';
    return originHost === forwardedHost || originHost === host;
  } catch {
    return false;
  }
}

export function sanitizeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeTelegramUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/\s+/g, '');
}

export function generateTrackingCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CND-${year}-${suffix}`;
}

export function createRateLimiter(maxRequests: number, windowMs: number) {
  const store = new Map<string, { count: number; resetAt: number }>();

  return (key: string): boolean => {
    const now = Date.now();
    const entry = store.get(key);
    if (!entry || now > entry.resetAt) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      if (store.size > 5000) {
        for (const [k, v] of store.entries()) {
          if (now > v.resetAt) store.delete(k);
        }
      }
      return true;
    }
    if (entry.count >= maxRequests) {
      return false;
    }
    entry.count += 1;
    return true;
  };
}
