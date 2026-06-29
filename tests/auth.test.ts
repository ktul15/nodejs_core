import request from 'supertest';
import app from '../src/app';
import { memoryUserRepository } from '../src/modules/user/user.repository.memory';

describe('Auth Module', () => {
  const validUser = {
    email: 'test@example.com',
    password: 'Password123!',
    firstName: 'Test',
    lastName: 'User',
  };

  // Login is gated on a verified email; flip the flag directly for tests that
  // exercise the post-verification flow.
  const markVerified = async (email: string): Promise<void> => {
    const u = await memoryUserRepository.findByEmail(email);
    if (u) await memoryUserRepository.updateById(u.id, { isEmailVerified: true });
  };

  describe('POST /api/auth/register', () => {
    it('should accept registration without returning tokens', async () => {
      const res = await request(app).post('/api/auth/register').send(validUser);
      expect(res.status).toBe(202);
      expect(res.body.success).toBe(true);
      // Signup is decoupled from login — no tokens are issued here.
      expect(res.body.data).toBeNull();
    });

    it('should not reveal whether an email is already registered', async () => {
      const first = await request(app).post('/api/auth/register').send(validUser);
      const second = await request(app).post('/api/auth/register').send(validUser);
      // Identical response for new vs. existing email — no account enumeration.
      expect(second.status).toBe(first.status);
      expect(second.status).toBe(202);
      expect(second.body.message).toBe(first.body.message);
    });

    it('should reject invalid email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...validUser, email: 'not-an-email' });
      expect(res.status).toBe(400);
    });

    it('should reject short password', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...validUser, password: 'short' });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send(validUser);
      await markVerified(validUser.email);
    });

    it('should reject login until the email is verified', async () => {
      const unverified = { ...validUser, email: 'unverified@example.com' };
      await request(app).post('/api/auth/register').send(unverified);
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: unverified.email, password: unverified.password });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
    });

    it('should login with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: validUser.email, password: validUser.password });
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
    });

    it('should reject invalid password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: validUser.email, password: 'wrongpassword' });
      expect(res.status).toBe(401);
    });

    it('should reject unknown email', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'unknown@example.com', password: validUser.password });
      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/auth/refresh', () => {
    const loginAndGetRefresh = async (): Promise<string> => {
      await request(app).post('/api/auth/register').send(validUser);
      await markVerified(validUser.email);
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: validUser.email, password: validUser.password });
      return loginRes.body.data.refreshToken;
    };

    it('should refresh tokens with valid refresh token', async () => {
      const refreshToken = await loginAndGetRefresh();
      const res = await request(app).post('/api/auth/refresh').send({ refreshToken });
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
    });

    it('should reject invalid refresh token', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'invalid-token' });
      expect(res.status).toBe(401);
    });

    it('should revoke all sessions when a rotated refresh token is reused', async () => {
      const rt0 = await loginAndGetRefresh();

      // First refresh rotates rt0 -> rt1.
      const rotated = await request(app).post('/api/auth/refresh').send({ refreshToken: rt0 });
      expect(rotated.status).toBe(200);
      const rt1 = rotated.body.data.refreshToken;
      expect(rt1).not.toBe(rt0);

      // Replaying the rotated rt0 is detected as reuse.
      const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: rt0 });
      expect(reuse.status).toBe(401);

      // Reuse revoked every session, so the current rt1 is dead too.
      const after = await request(app).post('/api/auth/refresh').send({ refreshToken: rt1 });
      expect(after.status).toBe(401);
    });
  });
});
