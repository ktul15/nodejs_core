import request from 'supertest';
import app from '../src/app';

describe('GET /health', () => {
  it('reports ok and the datastore status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('up');
    expect(res.body.provider).toBe('memory');
  });
});
