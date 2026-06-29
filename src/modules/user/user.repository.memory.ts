import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { IUserRepository } from './user.repository';
import {
  MAX_REFRESH_TOKENS_PER_USER,
  MAX_FAILED_LOGIN_ATTEMPTS,
  LOGIN_LOCK_WINDOW_MS,
} from './user.repository';
import type { UserEntity, CreateUserData, UserUpdateData } from './user.entity';
import { ROLES } from '../rbac/roles.config';
import type { Role } from '../rbac/roles.config';
import type { PaginatedResult, FindManyOptions } from '../../shared/repositories/types';

// Full server-side record (includes secrets the public UserEntity never exposes).
interface StoredUser {
  id: string;
  email: string;
  password: string; // bcrypt hash
  firstName: string;
  lastName: string;
  role: Role;
  isEmailVerified: boolean;
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  refreshTokens: string[];
  fcmTokens: string[];
  avatarUrl?: string;
  isActive: boolean;
  failedLoginAttempts: number;
  lockUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const store = new Map<string, StoredUser>();

const normEmail = (email: string): string => email.trim().toLowerCase();

const toEntity = (u: StoredUser): UserEntity => ({
  id: u.id,
  email: u.email,
  firstName: u.firstName,
  lastName: u.lastName,
  role: u.role,
  isEmailVerified: u.isEmailVerified,
  fcmTokens: [...u.fcmTokens],
  avatarUrl: u.avatarUrl,
  isActive: u.isActive,
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
});

const findByEmailRaw = (email: string): StoredUser | undefined => {
  const key = normEmail(email);
  for (const u of store.values()) if (u.email === key) return u;
  return undefined;
};

/** Clears all in-memory users. Used by the test harness between cases. */
export const resetMemoryUsers = (): void => {
  store.clear();
};

export const memoryUserRepository: IUserRepository = {
  async findById(id) {
    const u = store.get(id);
    return u ? toEntity(u) : null;
  },

  async findByEmail(email) {
    const u = findByEmailRaw(email);
    return u ? toEntity(u) : null;
  },

  async create(data: CreateUserData) {
    const now = new Date();
    const user: StoredUser = {
      id: crypto.randomUUID(),
      email: normEmail(data.email),
      password: await bcrypt.hash(data.password, 12),
      firstName: data.firstName,
      lastName: data.lastName,
      role: ROLES.USER,
      isEmailVerified: false,
      emailVerificationToken: data.emailVerificationToken,
      emailVerificationExpires: data.emailVerificationExpires,
      refreshTokens: [],
      fcmTokens: [],
      isActive: true,
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    store.set(user.id, user);
    return toEntity(user);
  },

  async updateById(id, data: UserUpdateData) {
    const u = store.get(id);
    if (!u) return null;
    Object.assign(u, data, { updatedAt: new Date() });
    return toEntity(u);
  },

  async verifyCredentials(email, password) {
    const u = findByEmailRaw(email);
    if (!u || !u.isActive) return null;
    const isMatch = await bcrypt.compare(password, u.password);
    return isMatch ? toEntity(u) : null;
  },

  async addRefreshToken(userId, token) {
    const u = store.get(userId);
    if (!u) return;
    u.refreshTokens = [...u.refreshTokens, token].slice(-MAX_REFRESH_TOKENS_PER_USER);
  },

  async removeRefreshToken(userId, token) {
    const u = store.get(userId);
    if (!u) return;
    u.refreshTokens = u.refreshTokens.filter(t => t !== token);
  },

  async clearRefreshTokens(userId) {
    const u = store.get(userId);
    if (u) u.refreshTokens = [];
  },

  async hasRefreshToken(userId, token) {
    return store.get(userId)?.refreshTokens.includes(token) ?? false;
  },

  async getLockStatus(email) {
    const u = findByEmailRaw(email);
    if (!u) return null;
    const locked = !!u.lockUntil && u.lockUntil.getTime() > Date.now();
    return { locked, until: u.lockUntil };
  },

  async recordFailedLogin(email) {
    const u = findByEmailRaw(email);
    if (!u) return; // Unknown email — no-op, avoids signalling existence
    const attempts = u.failedLoginAttempts + 1;
    if (attempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      u.failedLoginAttempts = 0;
      u.lockUntil = new Date(Date.now() + LOGIN_LOCK_WINDOW_MS);
    } else {
      u.failedLoginAttempts = attempts;
    }
  },

  async clearFailedLogin(userId) {
    const u = store.get(userId);
    if (!u) return;
    u.failedLoginAttempts = 0;
    u.lockUntil = undefined;
  },

  async findByVerificationToken(token) {
    for (const u of store.values()) {
      if (
        u.emailVerificationToken === token &&
        u.emailVerificationExpires &&
        u.emailVerificationExpires.getTime() > Date.now()
      ) {
        return toEntity(u);
      }
    }
    return null;
  },

  async markEmailVerified(userId) {
    const u = store.get(userId);
    if (!u) return;
    u.isEmailVerified = true;
    u.emailVerificationToken = undefined;
    u.emailVerificationExpires = undefined;
  },

  async setPasswordResetToken(userId, hashedToken, expiresAt) {
    const u = store.get(userId);
    if (!u) return;
    u.passwordResetToken = hashedToken;
    u.passwordResetExpires = expiresAt;
  },

  async findByValidResetToken(hashedToken) {
    for (const u of store.values()) {
      if (
        u.passwordResetToken === hashedToken &&
        u.passwordResetExpires &&
        u.passwordResetExpires.getTime() > Date.now()
      ) {
        return toEntity(u);
      }
    }
    return null;
  },

  async resetPassword(userId, newPassword) {
    const u = store.get(userId);
    if (!u) return;
    u.password = await bcrypt.hash(newPassword, 12);
    u.passwordResetToken = undefined;
    u.passwordResetExpires = undefined;
    u.refreshTokens = [];
  },

  async addFcmToken(userId, token) {
    const u = store.get(userId);
    if (!u || u.fcmTokens.includes(token)) return;
    u.fcmTokens.push(token);
  },

  async removeFcmToken(userId, token) {
    const u = store.get(userId);
    if (!u) return;
    u.fcmTokens = u.fcmTokens.filter(t => t !== token);
  },

  async getFcmTokens(userId) {
    return store.get(userId)?.fcmTokens.slice() ?? [];
  },

  async removeInvalidFcmTokens(userId, tokens) {
    const u = store.get(userId);
    if (!u) return;
    u.fcmTokens = u.fcmTokens.filter(t => !tokens.includes(t));
  },

  async findMany({ page = 1, limit = 20, search }: FindManyOptions = {}) {
    let rows = [...store.values()];
    if (search) {
      const needle = search.toLowerCase();
      rows = rows.filter(
        u =>
          u.email.toLowerCase().includes(needle) ||
          u.firstName.toLowerCase().includes(needle)
      );
    }
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const total = rows.length;
    const skip = (page - 1) * limit;
    return {
      data: rows.slice(skip, skip + limit).map(toEntity),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    } satisfies PaginatedResult<UserEntity>;
  },

  async countAll() {
    return store.size;
  },

  async countActive() {
    let n = 0;
    for (const u of store.values()) if (u.isActive) n++;
    return n;
  },

  async updateRole(userId, role: Role) {
    const u = store.get(userId);
    if (!u) return null;
    u.role = role;
    u.updatedAt = new Date();
    return toEntity(u);
  },

  async toggleActive(userId) {
    const u = store.get(userId);
    if (!u) return null;
    u.isActive = !u.isActive;
    u.updatedAt = new Date();
    return toEntity(u);
  },
};
