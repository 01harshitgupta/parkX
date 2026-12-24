import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@parkx/shared';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  familyId: string;
  type: 'refresh';
}

export function signAccessToken(user: { id: string; email: string; role: UserRole }): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'access' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (payload.type !== 'access') {
    throw new Error('Invalid token type');
  }
  return payload;
}

export function signRefreshToken(userId: string, familyId: string): { token: string; jti: string; expiresAt: Date } {
  const jti = crypto.randomUUID();
  const expiresInSeconds = env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60;
  const token = jwt.sign(
    { sub: userId, jti, familyId, type: 'refresh' },
    env.JWT_REFRESH_SECRET,
    { expiresIn: expiresInSeconds },
  );
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
  return { token, jti, expiresAt };
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  if (payload.type !== 'refresh') {
    throw new Error('Invalid token type');
  }
  return payload;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateBookingCode(): string {
  const part = crypto.randomBytes(3).toString('hex').toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `PKX-${ts}-${part}`;
}

export function generateQrToken(): string {
  return `QR-${crypto.randomBytes(20).toString('hex')}`;
}
