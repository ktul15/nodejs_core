import type { IUserRepository } from '../../src/modules/user/user.repository';
import {
  MAX_REFRESH_TOKENS_PER_USER,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from '../../src/modules/user/user.repository';
import type { CreateUserData } from '../../src/modules/user/user.entity';

interface ContractDeps {
  name: string;
  getRepo: () => IUserRepository;
  reset: () => Promise<void> | void;
}

const baseUser = (over: Partial<CreateUserData> = {}): CreateUserData => ({
  email: 'Alice@Example.com',
  password: 'Password123!',
  firstName: 'Alice',
  lastName: 'Smith',
  ...over,
});

/**
 * One behavioural spec, run against every IUserRepository implementation.
 * If an adapter drifts from the contract (e.g. forgets to normalize email or
 * cap refresh tokens), the same assertion fails for that adapter and no other.
 */
export function userRepositoryContract({ name, getRepo, reset }: ContractDeps): void {
  describe(`IUserRepository contract — ${name}`, () => {
    let repo: IUserRepository;

    beforeAll(() => {
      repo = getRepo();
    });

    afterEach(async () => {
      await reset();
    });

    it('creates a user, normalizes the email, and never exposes secrets', async () => {
      const u = await repo.create(baseUser());
      expect(u.id).toBeTruthy();
      expect(u.email).toBe('alice@example.com'); // trimmed + lowercased
      expect(u.role).toBe('user');
      expect(u.isActive).toBe(true);
      expect(u.isEmailVerified).toBe(false);
      const raw = u as unknown as Record<string, unknown>;
      expect(raw.password).toBeUndefined();
      expect(raw.refreshTokens).toBeUndefined();
    });

    it('finds by email case-insensitively and returns null for unknown', async () => {
      await repo.create(baseUser());
      expect(await repo.findByEmail('ALICE@example.com')).not.toBeNull();
      expect(await repo.findByEmail('  alice@example.com  ')).not.toBeNull();
      expect(await repo.findByEmail('nobody@example.com')).toBeNull();
    });

    it('verifies credentials, rejecting wrong passwords and inactive users', async () => {
      const u = await repo.create(baseUser());
      expect(await repo.verifyCredentials('alice@example.com', 'Password123!')).not.toBeNull();
      expect(await repo.verifyCredentials('alice@example.com', 'wrong')).toBeNull();
      await repo.updateById(u.id, { isActive: false });
      expect(await repo.verifyCredentials('alice@example.com', 'Password123!')).toBeNull();
    });

    it('caps refresh tokens at the limit, evicting the oldest', async () => {
      const u = await repo.create(baseUser());
      const tokens = Array.from({ length: MAX_REFRESH_TOKENS_PER_USER + 2 }, (_, i) => `tok-${i}`);
      for (const t of tokens) await repo.addRefreshToken(u.id, t);

      expect(await repo.hasRefreshToken(u.id, tokens[0])).toBe(false); // evicted
      expect(await repo.hasRefreshToken(u.id, tokens[1])).toBe(false); // evicted
      expect(await repo.hasRefreshToken(u.id, tokens[tokens.length - 1])).toBe(true);
    });

    it('removes and clears refresh tokens', async () => {
      const u = await repo.create(baseUser());
      await repo.addRefreshToken(u.id, 'a');
      await repo.addRefreshToken(u.id, 'b');
      await repo.removeRefreshToken(u.id, 'a');
      expect(await repo.hasRefreshToken(u.id, 'a')).toBe(false);
      expect(await repo.hasRefreshToken(u.id, 'b')).toBe(true);
      await repo.clearRefreshTokens(u.id);
      expect(await repo.hasRefreshToken(u.id, 'b')).toBe(false);
    });

    it('locks an account after the failed-login threshold and unlocks on clear', async () => {
      const u = await repo.create(baseUser());
      expect((await repo.getLockStatus('alice@example.com'))?.locked).toBe(false);

      for (let i = 0; i < MAX_FAILED_LOGIN_ATTEMPTS; i++) {
        await repo.recordFailedLogin('alice@example.com');
      }
      expect((await repo.getLockStatus('alice@example.com'))?.locked).toBe(true);

      await repo.clearFailedLogin(u.id);
      expect((await repo.getLockStatus('alice@example.com'))?.locked).toBe(false);
    });

    it('treats a failed login for an unknown email as a no-op', async () => {
      await repo.recordFailedLogin('ghost@example.com');
      expect(await repo.getLockStatus('ghost@example.com')).toBeNull();
    });

    it('finds by a valid verification token, then clears it on verify', async () => {
      const u = await repo.create(
        baseUser({
          emailVerificationToken: 'vtok',
          emailVerificationExpires: new Date(Date.now() + 60_000),
        })
      );
      expect((await repo.findByVerificationToken('vtok'))?.id).toBe(u.id);

      await repo.markEmailVerified(u.id);
      expect(await repo.findByVerificationToken('vtok')).toBeNull();
      expect((await repo.findById(u.id))?.isEmailVerified).toBe(true);
    });

    it('rejects an expired verification token', async () => {
      await repo.create(
        baseUser({
          emailVerificationToken: 'expired',
          emailVerificationExpires: new Date(Date.now() - 1000),
        })
      );
      expect(await repo.findByVerificationToken('expired')).toBeNull();
    });

    it('resets the password via a valid token, rejects expired, and clears sessions', async () => {
      const u = await repo.create(baseUser());
      await repo.addRefreshToken(u.id, 'sess');

      await repo.setPasswordResetToken(u.id, 'hash-exp', new Date(Date.now() - 1000));
      expect(await repo.findByValidResetToken('hash-exp')).toBeNull();

      await repo.setPasswordResetToken(u.id, 'hash-ok', new Date(Date.now() + 60_000));
      expect((await repo.findByValidResetToken('hash-ok'))?.id).toBe(u.id);

      await repo.resetPassword(u.id, 'NewPassw0rd!');
      expect(await repo.verifyCredentials('alice@example.com', 'NewPassw0rd!')).not.toBeNull();
      expect(await repo.verifyCredentials('alice@example.com', 'Password123!')).toBeNull();
      expect(await repo.hasRefreshToken(u.id, 'sess')).toBe(false); // sessions invalidated
      expect(await repo.findByValidResetToken('hash-ok')).toBeNull(); // token consumed
    });

    it('adds FCM tokens without duplicates, removes, and prunes invalid ones', async () => {
      const u = await repo.create(baseUser());
      await repo.addFcmToken(u.id, 'd1');
      await repo.addFcmToken(u.id, 'd1'); // duplicate ignored
      await repo.addFcmToken(u.id, 'd2');
      expect((await repo.getFcmTokens(u.id)).sort()).toEqual(['d1', 'd2']);

      await repo.removeFcmToken(u.id, 'd1');
      expect(await repo.getFcmTokens(u.id)).toEqual(['d2']);

      await repo.addFcmToken(u.id, 'd3');
      await repo.removeInvalidFcmTokens(u.id, ['d2']);
      expect((await repo.getFcmTokens(u.id)).sort()).toEqual(['d3']);
    });

    it('paginates, counts, searches, updates role and toggles active', async () => {
      for (let i = 0; i < 3; i++) await repo.create(baseUser({ email: `u${i}@example.com` }));
      const special = await repo.create(baseUser({ email: 'special@example.com' }));

      expect(await repo.countAll()).toBe(4);
      expect(await repo.countActive()).toBe(4);

      const page1 = await repo.findMany({ page: 1, limit: 2 });
      expect(page1.data).toHaveLength(2);
      expect(page1.total).toBe(4);
      expect(page1.pages).toBe(2);

      const search = await repo.findMany({ search: 'special' });
      expect(search.data).toHaveLength(1);
      expect(search.data[0].email).toBe('special@example.com');

      expect((await repo.updateRole(special.id, 'admin'))?.role).toBe('admin');
      expect((await repo.toggleActive(special.id))?.isActive).toBe(false);
      expect(await repo.countActive()).toBe(3);
    });
  });
}
