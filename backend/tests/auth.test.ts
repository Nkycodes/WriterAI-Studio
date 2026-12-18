import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { resetEnvCache } from '../src/config/env.js';
import * as supabaseService from '../src/services/supabase.js';

const TEST_ENV: NodeJS.ProcessEnv = {
  PORT: '5000',
  NODE_ENV: 'test',
  FRONTEND_URL: 'http://localhost:5173, https://writer-ai-studio.vercel.app/',
  JWT_SECRET: 'test-only-jwt-secret-key-min-16-chars',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-only-service-role-key',
  ADK_SERVICE_URL: 'https://writerai-studio.onrender.com',
  ADK_SERVICE_TOKEN: 'test-only-adk-token-12345',
};

function createMockSupabase(options: {
  existingUser?: { id: string } | null;
  lookupError?: { code: string; message: string } | null;
  insertError?: { code: string; message: string } | null;
} = {}) {
  const insertedUsers: Record<string, unknown>[] = [];

  const mockClient = {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({
            data: options.existingUser ?? null,
            error: options.lookupError ?? null,
          })),
        })),
      })),
      insert: vi.fn((payload: Record<string, unknown>) => {
        insertedUsers.push(payload);
        return {
          select: vi.fn(() => ({
            single: vi.fn(async () => {
              if (options.insertError) {
                return { data: null, error: options.insertError };
              }
              return {
                data: {
                  id: payload.id,
                  email: payload.email,
                  name: payload.name,
                  avatar_url: null,
                  bio: payload.bio,
                  preferences: payload.preferences,
                  created_at: payload.created_at,
                  updated_at: payload.updated_at,
                },
                error: null,
              };
            }),
          })),
        };
      }),
    })),
  };

  return { mockClient, insertedUsers };
}

describe('Auth Connection, CORS Preflight & Signup Route', () => {
  beforeEach(() => {
    Object.assign(process.env, TEST_ENV);
    resetEnvCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetEnvCache();
  });

  it('handles OPTIONS preflight from deployed Vercel origin https://writer-ai-studio.vercel.app', async () => {
    const app = createApp();
    const res = await request(app)
      .options('/api/auth/register')
      .set('Origin', 'https://writer-ai-studio.vercel.app')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://writer-ai-studio.vercel.app');
    expect(res.headers['access-control-allow-methods']).toContain('POST');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('registers a new user via POST /api/auth/register and returns JWT without exposing password_hash', async () => {
    const { mockClient, insertedUsers } = createMockSupabase();
    vi.spyOn(supabaseService, 'getSupabase').mockReturnValue(mockClient as never);

    const app = createApp();
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://writer-ai-studio.vercel.app')
      .send({
        name: 'Elena Vance',
        email: 'Elena.Vance@Example.com',
        password: 'Password123!',
      });

    expect(res.status).toBe(201);
    expect(res.headers['access-control-allow-origin']).toBe('https://writer-ai-studio.vercel.app');
    expect(res.body.access_token.split('.')).toHaveLength(3);
    expect(res.body.token_type).toBe('bearer');
    expect(res.body.user.email).toBe('elena.vance@example.com');
    expect(res.body.user.name).toBe('Elena Vance');
    expect(res.body.user.password_hash).toBeUndefined();
    expect(insertedUsers).toHaveLength(1);
    expect(String(insertedUsers[0].password_hash).startsWith('$2')).toBe(true);
  });

  it('returns 409 when signing up with an already registered email', async () => {
    const { mockClient } = createMockSupabase({ existingUser: { id: 'existing-user-id' } });
    vi.spyOn(supabaseService, 'getSupabase').mockReturnValue(mockClient as never);

    const app = createApp();
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://writer-ai-studio.vercel.app')
      .send({
        name: 'Elena Vance',
        email: 'elena@example.com',
        password: 'Password123!',
      });

    expect(res.status).toBe(409);
    expect(res.body.detail).toBe('An account with this email already exists.');
  });

  it('returns 422 with clear error message for invalid signup payload', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://writer-ai-studio.vercel.app')
      .send({
        name: 'A',
        email: 'not-an-email',
        password: '123',
      });

    expect(res.status).toBe(422);
    expect(typeof res.body.detail).toBe('string');
    expect(res.body.detail.length).toBeGreaterThan(0);
  });

  it('returns 500 with safe diagnostic message if Supabase query fails', async () => {
    const { mockClient } = createMockSupabase({
      lookupError: { code: '42P01', message: 'relation "public.users" does not exist' },
    });
    vi.spyOn(supabaseService, 'getSupabase').mockReturnValue(mockClient as never);

    const app = createApp();
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://writer-ai-studio.vercel.app')
      .send({
        name: 'Elena Vance',
        email: 'elena@example.com',
        password: 'Password123!',
      });

    expect(res.status).toBe(500);
    expect(res.body.detail).toBe('Database error while checking existing account.');
  });
});
