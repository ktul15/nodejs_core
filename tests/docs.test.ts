import request from 'supertest';
import app from '../src/app';
import { buildOpenApiDocument } from '../src/docs/openapi';

describe('api docs', () => {
  it('builds a valid OpenAPI document from the Zod validators', () => {
    const spec = buildOpenApiDocument();
    expect(spec.openapi).toBe('3.1.0');
    // Request schema is derived from the real registerSchema validator.
    const reg = spec.components.schemas.RegisterRequest as Record<string, unknown>;
    expect((reg.required as string[]).sort()).toEqual(['email', 'firstName', 'lastName', 'password']);
    expect(reg.$schema).toBeUndefined(); // stripped for OpenAPI components
    expect(spec.paths['/api/auth/login'].post.tags).toContain('Auth');
  });

  it('serves the raw spec at /docs.json', async () => {
    const res = await request(app).get('/docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.paths['/api/auth/register']).toBeDefined();
  });

  it('serves Swagger UI at /docs', async () => {
    const res = await request(app).get('/docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });
});
