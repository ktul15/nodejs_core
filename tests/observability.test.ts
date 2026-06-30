import request from 'supertest';
import app from '../src/app';
import { setErrorReporter, reportError } from '../src/shared/errors/errorReporter';

describe('observability', () => {
  it('returns a generated request id header', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('leaves trust proxy off by default (TRUST_PROXY unset)', () => {
    // Safe default: don't trust X-Forwarded-For unless explicitly configured.
    expect(app.get('trust proxy')).toBe(false);
  });

  it('echoes an inbound request id', async () => {
    const res = await request(app).get('/health').set('X-Request-Id', 'test-123');
    expect(res.headers['x-request-id']).toBe('test-123');
  });

  it('includes the request id in error responses', async () => {
    const res = await request(app).get('/api/does-not-exist').set('X-Request-Id', 'err-42');
    expect(res.status).toBe(404);
    expect(res.body.requestId).toBe('err-42');
  });

  it('forwards unexpected errors to a pluggable reporter', () => {
    const seen: Array<{ message: string; ctx?: Record<string, unknown> }> = [];
    setErrorReporter((err, ctx) => seen.push({ message: err.message, ctx }));

    reportError(new Error('boom'), { requestId: 'x' });

    expect(seen).toHaveLength(1);
    expect(seen[0].message).toBe('boom');
    expect(seen[0].ctx).toEqual({ requestId: 'x' });

    setErrorReporter(null); // reset so other suites stay on the no-op default
  });
});
