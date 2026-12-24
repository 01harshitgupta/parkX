import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { UserDTO, UserRole, VehicleType } from '@parkx/shared';
import type { User } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import {
  generateOpaqueToken,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/crypto.js';

export function toUserDTO(user: User): UserDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as UserRole,
    phone: user.phone,
    vehiclePlate: user.vehiclePlate,
    vehicleType: user.vehicleType as VehicleType,
    preferredMaxPrice: user.preferredMaxPrice ? Number(user.preferredMaxPrice) : null,
    preferredFacilities: user.preferredFacilities ?? [],
    notifyEmail: user.notifyEmail,
    notifyWaitlist: user.notifyWaitlist,
    createdAt: user.createdAt.toISOString(),
  };
}

interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

async function issueSessionTokens(user: User, familyId?: string, meta?: SessionMeta) {
  const fam = familyId ?? crypto.randomUUID();
  const accessToken = signAccessToken({ id: user.id, email: user.email, role: user.role as UserRole });
  const { token: refreshToken, expiresAt } = signRefreshToken(user.id, fam);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      familyId: fam,
      userAgent: meta?.userAgent?.slice(0, 255),
      ipAddress: meta?.ipAddress?.slice(0, 64),
      expiresAt,
    },
  });

  return { accessToken, refreshToken, refreshExpiresAt: expiresAt };
}

export async function registerUser(
  input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    vehiclePlate?: string;
    vehicleType?: VehicleType;
    accountType?: 'USER' | 'OWNER';
  },
  meta?: SessionMeta,
) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw AppError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const safeRole = input.accountType === 'OWNER' ? 'OWNER' : 'USER';
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: safeRole,
      phone: input.phone || null,
      vehiclePlate: input.vehiclePlate ? input.vehiclePlate.toUpperCase() : null,
      vehicleType: input.vehicleType ?? 'SEDAN',
    },
  });

  const tokens = await issueSessionTokens(user, undefined, meta);
  return { user: toUserDTO(user), ...tokens };
}

export async function loginUser(input: { email: string; password: string }, meta?: SessionMeta) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    throw AppError.unauthorized('Invalid email or password');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw AppError.unauthorized('Invalid email or password');
  }

  const tokens = await issueSessionTokens(user, undefined, meta);
  return { user: toUserDTO(user), ...tokens };
}

export async function rotateRefreshToken(rawToken: string, meta?: SessionMeta) {
  let payload;
  try {
    payload = verifyRefreshToken(rawToken);
  } catch {
    throw AppError.unauthorized('Invalid or expired refresh token');
  }

  const tokenHash = hashToken(rawToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!stored) {
    // Reuse detection: revoke entire token family
    await prisma.refreshToken.updateMany({
      where: { familyId: payload.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw AppError.unauthorized('Refresh token reuse detected. Please log in again.');
  }

  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw AppError.unauthorized('Refresh token has been revoked. Please log in again.');
  }

  if (stored.expiresAt < new Date()) {
    throw AppError.unauthorized('Refresh token has expired. Please log in again.');
  }

  // Revoke old token atomically and issue a new token in the same family
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const tokens = await issueSessionTokens(stored.user, stored.familyId, meta);
  return { user: toUserDTO(stored.user), ...tokens };
}

export async function logoutUser(rawRefreshToken?: string, userId?: string) {
  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (stored) {
      await prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  } else if (userId) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export async function getUserProfile(userId: string): Promise<UserDTO> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw AppError.notFound('User not found');
  return toUserDTO(user);
}

export async function updateUserProfile(
  userId: string,
  input: {
    name?: string;
    phone?: string | null;
    vehiclePlate?: string | null;
    vehicleType?: VehicleType;
    preferredMaxPrice?: number | null;
    preferredFacilities?: string[];
    notifyEmail?: boolean;
    notifyWaitlist?: boolean;
  },
): Promise<UserDTO> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.vehiclePlate !== undefined
        ? { vehiclePlate: input.vehiclePlate ? input.vehiclePlate.toUpperCase() : null }
        : {}),
      ...(input.vehicleType !== undefined ? { vehicleType: input.vehicleType } : {}),
      ...(input.preferredMaxPrice !== undefined ? { preferredMaxPrice: input.preferredMaxPrice } : {}),
      ...(input.preferredFacilities !== undefined ? { preferredFacilities: input.preferredFacilities } : {}),
      ...(input.notifyEmail !== undefined ? { notifyEmail: input.notifyEmail } : {}),
      ...(input.notifyWaitlist !== undefined ? { notifyWaitlist: input.notifyWaitlist } : {}),
    },
  });
  return toUserDTO(updated);
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Always return generic message to avoid user enumeration
  if (!user) {
    return { message: 'If that email exists, a password reset link has been generated.' };
  }

  const rawToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 mins

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt,
    },
  });

  // Zero-budget local dev mode: return token only when explicitly enabled & non-production
  const shouldExpose = env.EXPOSE_DEV_RESET_TOKEN && env.NODE_ENV !== 'production';
  return {
    message: 'If that email exists, a password reset link has been generated.',
    ...(shouldExpose ? { devResetToken: rawToken, expiresAt: expiresAt.toISOString() } : {}),
  };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw AppError.badRequest('Reset token is invalid or expired');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    // Revoke all active refresh sessions after password reset
    prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  return { message: 'Password updated successfully. Please sign in with your new password.' };
}
