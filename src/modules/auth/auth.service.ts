import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { userRepository } from '../user/user.repository.provider';
import { env } from '../../config/env';
import { AppError, UnauthorizedError } from '../../shared/errors/AppError';
import { emailService } from '../../shared/services/email.service';
import { AuthResult, AuthTokens } from './auth.types';

// A random jti makes every token unique even when two are signed in the same
// second (otherwise identical payloads collide, breaking rotation + reuse detection).
const generateTokens = (userId: string): AuthTokens => {
  const accessToken = jwt.sign({ userId, jti: crypto.randomUUID() }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRY as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign({ userId, jti: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRY as jwt.SignOptions['expiresIn'],
  });
  return { accessToken, refreshToken };
};

// Email-verification links are valid for 24h.
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export const authService = {
  /**
   * Registration is decoupled from login: it never returns tokens and always
   * responds the same way whether or not the email already exists, so the
   * endpoint cannot be used to enumerate accounts. The user logs in after
   * verifying their email.
   */
  async register(data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }): Promise<void> {
    const existing = await userRepository.findByEmail(data.email);
    if (existing) {
      // Don't reveal existence via the API response — tell the real owner by email.
      await emailService.sendAccountExistsEmail(existing.email);
      return;
    }

    // Store only a hash of the verification token; the raw token goes in the email.
    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const user = await userRepository.create({
      ...data,
      emailVerificationToken: hashedToken,
      emailVerificationExpires: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    });

    await emailService.sendVerificationEmail(user.email, rawToken);
  },

  async login(email: string, password: string): Promise<AuthResult> {
    const lock = await userRepository.getLockStatus(email);
    if (lock?.locked) {
      throw new UnauthorizedError('Account temporarily locked due to too many failed login attempts');
    }

    const user = await userRepository.verifyCredentials(email, password);
    if (!user) {
      await userRepository.recordFailedLogin(email);
      throw new UnauthorizedError('Invalid credentials');
    }

    await userRepository.clearFailedLogin(user.id);

    // Credentials are valid; require a verified email before issuing a session.
    if (!user.isEmailVerified) {
      throw new AppError('Please verify your email before logging in', 403, 'EMAIL_NOT_VERIFIED');
    }

    const { accessToken, refreshToken } = generateTokens(user.id);
    await userRepository.addRefreshToken(user.id, refreshToken);

    return { user, accessToken, refreshToken };
  },

  async refreshTokens(incomingRefreshToken: string): Promise<AuthTokens> {
    let decoded: { userId: string };
    try {
      decoded = jwt.verify(incomingRefreshToken, env.JWT_REFRESH_SECRET) as { userId: string };
    } catch {
      throw new UnauthorizedError('Invalid refresh token');
    }

    const hasToken = await userRepository.hasRefreshToken(decoded.userId, incomingRefreshToken);
    if (!hasToken) {
      // The token is validly signed but no longer active — it was already rotated
      // away (or revoked). A replay of a rotated token signals theft: revoke every
      // session for this user so both the attacker and victim must re-authenticate.
      await userRepository.clearRefreshTokens(decoded.userId);
      throw new UnauthorizedError('Refresh token reuse detected; all sessions have been revoked');
    }

    await userRepository.removeRefreshToken(decoded.userId, incomingRefreshToken);
    const { accessToken, refreshToken } = generateTokens(decoded.userId);
    await userRepository.addRefreshToken(decoded.userId, refreshToken);

    return { accessToken, refreshToken };
  },

  async logout(userId: string, refreshToken: string): Promise<void> {
    await userRepository.removeRefreshToken(userId, refreshToken);
  },

  async logoutAll(userId: string): Promise<void> {
    await userRepository.clearRefreshTokens(userId);
  },

  async verifyEmail(token: string): Promise<void> {
    // The raw token is emailed; only its hash is stored. Hash before lookup.
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const user = await userRepository.findByVerificationToken(hashedToken);
    if (!user) throw new AppError('Verification token is invalid or expired', 400, 'INVALID_TOKEN');
    await userRepository.markEmailVerified(user.id);
  },

  async forgotPassword(email: string): Promise<void> {
    const user = await userRepository.findByEmail(email);
    if (!user) return; // Prevent email enumeration

    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    await userRepository.setPasswordResetToken(
      user.id,
      hashedToken,
      new Date(Date.now() + 10 * 60 * 1000)
    );

    await emailService.sendPasswordResetEmail(user.email, resetToken);
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const user = await userRepository.findByValidResetToken(hashedToken);
    if (!user) throw new AppError('Token is invalid or expired', 400, 'INVALID_TOKEN');
    await userRepository.resetPassword(user.id, newPassword);
  },
};
