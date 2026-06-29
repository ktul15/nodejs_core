import bcrypt from 'bcryptjs';
import type { User as PrismaUser } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { IUserRepository } from './user.repository';
import {
  MAX_REFRESH_TOKENS_PER_USER,
  MAX_FAILED_LOGIN_ATTEMPTS,
  LOGIN_LOCK_WINDOW_MS,
} from './user.repository';
import type { UserEntity, CreateUserData, UserUpdateData } from './user.entity';
import type { Role } from '../rbac/roles.config';
import type { PaginatedResult, FindManyOptions } from '../../shared/repositories/types';

// Emails are stored and looked up normalized, matching the in-memory adapter
// (and the schema's @unique), so lookups are case/whitespace-insensitive.
const normEmail = (email: string): string => email.trim().toLowerCase();

const toEntity = (doc: PrismaUser): UserEntity => ({
  id: doc.id,
  email: doc.email,
  firstName: doc.firstName,
  lastName: doc.lastName,
  role: doc.role as Role,
  isEmailVerified: doc.isEmailVerified,
  fcmTokens: doc.fcmTokens,
  avatarUrl: doc.avatarUrl ?? undefined,
  isActive: doc.isActive,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

export const prismaUserRepository: IUserRepository = {
  async findById(id) {
    const doc = await prisma.user.findUnique({ where: { id } });
    return doc ? toEntity(doc) : null;
  },

  async findByEmail(email) {
    const doc = await prisma.user.findUnique({ where: { email: normEmail(email) } });
    return doc ? toEntity(doc) : null;
  },

  async create(data: CreateUserData) {
    const hash = await bcrypt.hash(data.password, 12);
    const doc = await prisma.user.create({
      data: { ...data, email: normEmail(data.email), password: hash },
    });
    return toEntity(doc);
  },

  async updateById(id, data: UserUpdateData) {
    const doc = await prisma.user.update({ where: { id }, data });
    return toEntity(doc);
  },

  async verifyCredentials(email, password) {
    const doc = await prisma.user.findUnique({ where: { email: normEmail(email) } });
    if (!doc || !doc.isActive) return null;
    const isMatch = await bcrypt.compare(password, doc.password);
    return isMatch ? toEntity(doc) : null;
  },

  async addRefreshToken(userId, token) {
    // Keep only the most recent N tokens so the array can't grow unbounded.
    const doc = await prisma.user.findUnique({ where: { id: userId } });
    if (!doc) return;
    const next = [...doc.refreshTokens, token].slice(-MAX_REFRESH_TOKENS_PER_USER);
    await prisma.user.update({ where: { id: userId }, data: { refreshTokens: next } });
  },

  async removeRefreshToken(userId, token) {
    const doc = await prisma.user.findUnique({ where: { id: userId } });
    if (!doc) return;
    await prisma.user.update({
      where: { id: userId },
      data: { refreshTokens: doc.refreshTokens.filter(t => t !== token) },
    });
  },

  async clearRefreshTokens(userId) {
    await prisma.user.update({ where: { id: userId }, data: { refreshTokens: [] } });
  },

  async hasRefreshToken(userId, token) {
    const doc = await prisma.user.findUnique({ where: { id: userId } });
    return doc?.refreshTokens.includes(token) ?? false;
  },

  async getLockStatus(email) {
    const doc = await prisma.user.findUnique({ where: { email: normEmail(email) } });
    if (!doc) return null;
    const locked = !!doc.lockUntil && doc.lockUntil.getTime() > Date.now();
    return { locked, until: doc.lockUntil ?? undefined };
  },

  async recordFailedLogin(email) {
    const doc = await prisma.user.findUnique({ where: { email: normEmail(email) } });
    if (!doc) return; // Unknown email — no-op, avoids signalling existence
    const attempts = doc.failedLoginAttempts + 1;
    if (attempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      // Lock the account and reset the counter for the next window.
      await prisma.user.update({
        where: { id: doc.id },
        data: { failedLoginAttempts: 0, lockUntil: new Date(Date.now() + LOGIN_LOCK_WINDOW_MS) },
      });
    } else {
      await prisma.user.update({
        where: { id: doc.id },
        data: { failedLoginAttempts: attempts },
      });
    }
  },

  async clearFailedLogin(userId) {
    await prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: 0, lockUntil: null },
    });
  },

  async findByVerificationToken(token) {
    const doc = await prisma.user.findFirst({
      where: {
        emailVerificationToken: token,
        emailVerificationExpires: { gt: new Date() },
      },
    });
    return doc ? toEntity(doc) : null;
  },

  async markEmailVerified(userId) {
    await prisma.user.update({
      where: { id: userId },
      data: { isEmailVerified: true, emailVerificationToken: null, emailVerificationExpires: null },
    });
  },

  async setPasswordResetToken(userId, hashedToken, expiresAt) {
    await prisma.user.update({
      where: { id: userId },
      data: { passwordResetToken: hashedToken, passwordResetExpires: expiresAt },
    });
  },

  async findByValidResetToken(hashedToken) {
    const doc = await prisma.user.findFirst({
      where: {
        passwordResetToken: hashedToken,
        passwordResetExpires: { gt: new Date() },
      },
    });
    return doc ? toEntity(doc) : null;
  },

  async resetPassword(userId, newPassword) {
    const hash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: userId },
      data: {
        password: hash,
        passwordResetToken: null,
        passwordResetExpires: null,
        refreshTokens: [],
      },
    });
  },

  async addFcmToken(userId, token) {
    const doc = await prisma.user.findUnique({ where: { id: userId } });
    if (!doc || doc.fcmTokens.includes(token)) return;
    await prisma.user.update({
      where: { id: userId },
      data: { fcmTokens: { push: token } },
    });
  },

  async removeFcmToken(userId, token) {
    const doc = await prisma.user.findUnique({ where: { id: userId } });
    if (!doc) return;
    await prisma.user.update({
      where: { id: userId },
      data: { fcmTokens: doc.fcmTokens.filter(t => t !== token) },
    });
  },

  async getFcmTokens(userId) {
    const doc = await prisma.user.findUnique({ where: { id: userId }, select: { fcmTokens: true } });
    return doc?.fcmTokens ?? [];
  },

  async removeInvalidFcmTokens(userId, tokens) {
    const doc = await prisma.user.findUnique({ where: { id: userId } });
    if (!doc) return;
    await prisma.user.update({
      where: { id: userId },
      data: { fcmTokens: doc.fcmTokens.filter(t => !tokens.includes(t)) },
    });
  },

  async findMany({ page = 1, limit = 20, search }: FindManyOptions = {}) {
    const where = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' as const } },
            { firstName: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      prisma.user.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
      prisma.user.count({ where }),
    ]);
    return {
      data: docs.map(toEntity),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    } satisfies PaginatedResult<UserEntity>;
  },

  async countAll() {
    return prisma.user.count();
  },

  async countActive() {
    return prisma.user.count({ where: { isActive: true } });
  },

  async updateRole(userId, role: Role) {
    const doc = await prisma.user.update({ where: { id: userId }, data: { role } });
    return toEntity(doc);
  },

  async toggleActive(userId) {
    const doc = await prisma.user.findUnique({ where: { id: userId } });
    if (!doc) return null;
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isActive: !doc.isActive },
    });
    return toEntity(updated);
  },
};
