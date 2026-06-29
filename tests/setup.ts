import { resetMemoryDb } from '../src/shared/repositories/memory';

// Tests run against the in-memory repositories (DATABASE_PROVIDER=memory),
// so no external database connection is needed. Wipe the store between cases.
afterEach(() => {
  resetMemoryDb();
});
