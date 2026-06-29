import { z } from 'zod';
import { env } from '../config/env';
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../modules/auth/auth.schema';
import { updateProfileSchema, registerFcmTokenSchema } from '../modules/user/user.schema';

type JsonSchema = Record<string, unknown>;

// Reuse the real request validators as the documented request shapes, so the spec
// can never drift from what `validate(...)` actually enforces. zod v4 emits JSON
// Schema natively; we drop the per-schema `$schema` key (not wanted inside an
// OpenAPI components object).
const toSchema = (schema: z.ZodTypeAny): JsonSchema => {
  const json = z.toJSONSchema(schema) as JsonSchema;
  delete json.$schema;
  return json;
};

// Standard response envelopes — mirror src/shared/utils/response.ts and the error handler.
const successEnvelope: JsonSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: true },
    message: { type: 'string' },
    data: {},
    meta: { type: 'object', additionalProperties: true },
  },
  required: ['success', 'message'],
};

const errorEnvelope: JsonSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: false },
    message: { type: 'string' },
    code: { type: 'string', example: 'VALIDATION_ERROR' },
    requestId: { type: 'string' },
  },
  required: ['success', 'message'],
};

const userPublic: JsonSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    email: { type: 'string', format: 'email' },
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    role: { type: 'string', enum: ['user', 'admin', 'super_admin'] },
    isEmailVerified: { type: 'boolean' },
    fcmTokens: { type: 'array', items: { type: 'string' } },
    avatarUrl: { type: 'string', nullable: true },
    isActive: { type: 'boolean' },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
};

const jsonBody = (ref: string) => ({
  required: true,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } },
});

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

const okResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } },
});

export const buildOpenApiDocument = () => ({
  openapi: '3.1.0',
  info: {
    title: `${env.APP_NAME} API`,
    version: '1.0.0',
    description:
      'Express 5 + TypeScript backend. Request bodies below are generated from the same Zod ' +
      'schemas the server validates against, so they cannot drift from the real contract.',
  },
  servers: [{ url: '/', description: env.NODE_ENV }],
  tags: [
    { name: 'Auth', description: 'Registration, login, token lifecycle, password reset' },
    { name: 'Users', description: 'Authenticated user profile' },
    { name: 'System', description: 'Operational endpoints' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Success: successEnvelope,
      Error: errorEnvelope,
      User: userPublic,
      RegisterRequest: toSchema(registerSchema),
      LoginRequest: toSchema(loginSchema),
      RefreshRequest: toSchema(refreshTokenSchema),
      ForgotPasswordRequest: toSchema(forgotPasswordSchema),
      ResetPasswordRequest: toSchema(resetPasswordSchema),
      UpdateProfileRequest: toSchema(updateProfileSchema),
      RegisterFcmTokenRequest: toSchema(registerFcmTokenSchema),
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Liveness/readiness probe (pings the active datastore)',
        responses: {
          200: okResponse('Healthy'),
          503: errorResponse('Datastore unreachable'),
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new account (decoupled from login)',
        description:
          'Always returns 202 with an identical message whether or not the email exists ' +
          '(no account enumeration). Issues no tokens; the user logs in after verifying their email.',
        requestBody: jsonBody('RegisterRequest'),
        responses: {
          202: okResponse('Accepted — verification email sent if the address is new'),
          400: errorResponse('Validation error'),
          429: errorResponse('Rate limited'),
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in (requires a verified email)',
        requestBody: jsonBody('LoginRequest'),
        responses: {
          200: okResponse('Access + refresh tokens'),
          401: errorResponse('Invalid credentials'),
          403: errorResponse('EMAIL_NOT_VERIFIED'),
          423: errorResponse('Account locked (too many failed attempts)'),
          429: errorResponse('Rate limited'),
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token for a new token pair',
        description:
          'Presenting a validly-signed refresh token that is no longer active is treated as ' +
          'theft and revokes all of the user’s sessions.',
        requestBody: jsonBody('RefreshRequest'),
        responses: {
          200: okResponse('New access + refresh tokens'),
          401: errorResponse('Invalid, expired, or reused refresh token'),
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke the current refresh session',
        security: [{ bearerAuth: [] }],
        responses: { 200: okResponse('Logged out'), 401: errorResponse('Unauthorized') },
      },
    },
    '/api/auth/logout-all': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke all refresh sessions for the user',
        security: [{ bearerAuth: [] }],
        responses: { 200: okResponse('All sessions revoked'), 401: errorResponse('Unauthorized') },
      },
    },
    '/api/auth/verify-email/{token}': {
      get: {
        tags: ['Auth'],
        summary: 'Verify email via the token from the verification email',
        parameters: [
          { name: 'token', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: okResponse('Email verified'),
          400: errorResponse('Invalid or expired token'),
        },
      },
    },
    '/api/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request a password-reset email',
        description: 'Always returns 200 regardless of whether the email exists (no enumeration).',
        requestBody: jsonBody('ForgotPasswordRequest'),
        responses: { 200: okResponse('Reset email sent if the address exists') },
      },
    },
    '/api/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password with a reset token (clears all sessions)',
        requestBody: jsonBody('ResetPasswordRequest'),
        responses: {
          200: okResponse('Password reset'),
          400: errorResponse('Invalid or expired token / weak password'),
        },
      },
    },
    '/api/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Get the authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Current user',
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    { $ref: '#/components/schemas/Success' },
                    { type: 'object', properties: { data: { $ref: '#/components/schemas/User' } } },
                  ],
                },
              },
            },
          },
          401: errorResponse('Unauthorized'),
        },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update the authenticated user’s profile',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody('UpdateProfileRequest'),
        responses: { 200: okResponse('Updated user'), 401: errorResponse('Unauthorized') },
      },
    },
    '/api/users/me/avatar': {
      post: {
        tags: ['Users'],
        summary: 'Upload an avatar image (multipart/form-data, field: avatar, max 5MB)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { avatar: { type: 'string', format: 'binary' } },
                required: ['avatar'],
              },
            },
          },
        },
        responses: { 200: okResponse('Updated user'), 401: errorResponse('Unauthorized') },
      },
    },
    '/api/users/me/fcm-token': {
      post: {
        tags: ['Users'],
        summary: 'Register a device FCM token for push notifications',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody('RegisterFcmTokenRequest'),
        responses: { 200: okResponse('Token registered'), 401: errorResponse('Unauthorized') },
      },
    },
  },
});
