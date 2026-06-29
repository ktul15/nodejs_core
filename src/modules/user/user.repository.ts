import type { UserEntity, CreateUserData, UserUpdateData } from './user.entity';
import type { Role } from '../rbac/roles.config';
import type { PaginatedResult, FindManyOptions } from '../../shared/repositories/types';

/**
 * Most recent refresh tokens kept per user; older ones (oldest devices) are evicted.
 * Kept generous so normal multi-device use never hits the cap — a legitimately
 * evicted token presented later would otherwise look like reuse (see
 * authService.refreshTokens) and trigger a session revocation.
 */
export const MAX_REFRESH_TOKENS_PER_USER = 10;

/** Failed logins before an account is temporarily locked. */
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;

/** How long an account stays locked after hitting the failed-login threshold. */
export const LOGIN_LOCK_WINDOW_MS = 15 * 60 * 1000;

export interface LockStatus {
  locked: boolean;
  until?: Date;
}

export interface IUserRepository {
  findById(id: string): Promise<UserEntity | null>;
  findByEmail(email: string): Promise<UserEntity | null>;
  create(data: CreateUserData): Promise<UserEntity>;
  updateById(id: string, data: UserUpdateData): Promise<UserEntity | null>;

  // Auth
  verifyCredentials(email: string, password: string): Promise<UserEntity | null>;
  addRefreshToken(userId: string, token: string): Promise<void>;
  removeRefreshToken(userId: string, token: string): Promise<void>;
  clearRefreshTokens(userId: string): Promise<void>;
  hasRefreshToken(userId: string, token: string): Promise<boolean>;

  // Brute-force lockout
  getLockStatus(email: string): Promise<LockStatus | null>;
  recordFailedLogin(email: string): Promise<void>;
  clearFailedLogin(userId: string): Promise<void>;

  // Email verification
  findByVerificationToken(token: string): Promise<UserEntity | null>;
  markEmailVerified(userId: string): Promise<void>;

  // Password reset
  setPasswordResetToken(userId: string, hashedToken: string, expiresAt: Date): Promise<void>;
  findByValidResetToken(hashedToken: string): Promise<UserEntity | null>;
  resetPassword(userId: string, newPassword: string): Promise<void>;

  // FCM
  addFcmToken(userId: string, token: string): Promise<void>;
  removeFcmToken(userId: string, token: string): Promise<void>;
  getFcmTokens(userId: string): Promise<string[]>;
  removeInvalidFcmTokens(userId: string, tokens: string[]): Promise<void>;

  // Listing / admin
  findMany(options?: FindManyOptions): Promise<PaginatedResult<UserEntity>>;
  countAll(): Promise<number>;
  countActive(): Promise<number>;
  updateRole(userId: string, role: Role): Promise<UserEntity | null>;
  toggleActive(userId: string): Promise<UserEntity | null>;
}
