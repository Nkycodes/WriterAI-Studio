import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getAllowedOrigins, resetEnvCache, validateEnv } from '../src/config/env.js';
import { hashPassword, signJwt, verifyPassword } from '../src/middleware/auth.js';

const VALID_TEST_ENV: NodeJS.ProcessEnv = {
  PORT: '5000',
  NODE_ENV: 'test',
  FRONTEND_URL: 'http://localhost:5173',
  JWT_SECRET: 'test-only-jwt-secret-key-min-16-chars',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-only-service-role-key',
  ADK_SERVICE_URL: 'http://localhost:8000',
  ADK_SERVICE_TOKEN: 'test-only-adk-token-12345',
};

describe('Backend Environment Validation (Zod)', () => {
  afterEach(() => {
    resetEnvCache();
  });

  it('rejects missing required environment variables cleanly without printing secrets', () => {
    expect(() =>
      validateEnv({
        PORT: '5000',
        NODE_ENV: 'development',
        FRONTEND_URL: 'http://localhost:5173',
        JWT_SECRET: '',
        SUPABASE_URL: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
        ADK_SERVICE_URL: 'http://localhost:8000',
        ADK_SERVICE_TOKEN: '',
      })
    ).toThrow(/JWT_SECRET[\s\S]*SUPABASE_URL[\s\S]*SUPABASE_SERVICE_ROLE_KEY[\s\S]*ADK_SERVICE_TOKEN/);
  });

  it('accepts valid environment configuration and parses origins', () => {
    const env = validateEnv(VALID_TEST_ENV);
    expect(env.PORT).toBe(5000);
    expect(getAllowedOrigins('http://localhost:5173, https://writerai.vercel.app')).toEqual([
      'http://localhost:5173',
      'https://writerai.vercel.app',
    ]);
  });

  it('hashes passwords with bcrypt and signs JWT tokens', async () => {
    Object.assign(process.env, VALID_TEST_ENV);
    resetEnvCache();

    const hash = await hashPassword('MyPass123!');
    expect(hash.startsWith('$2')).toBe(true);
    expect(await verifyPassword('MyPass123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);

    const token = signJwt('user-123', 'author@example.com');
    expect(token.split('.')).toHaveLength(3);
  });

  it('enforces strict CORS origin and never exposes secrets in /api/health', async () => {
    Object.assign(process.env, VALID_TEST_ENV);
    resetEnvCache();

    const app = createApp();
    const okRes = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(okRes.status).toBe(200);
    expect(okRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const serialized = JSON.stringify(okRes.body);
    expect(serialized).not.toContain('test-only-jwt-secret');
    expect(serialized).not.toContain('test-only-service-role-key');
    expect(serialized).not.toContain('test-only-adk-token');

    const blockedRes = await request(app).get('/api/health').set('Origin', 'https://evil-site.example');
    expect(blockedRes.status).toBe(403);
  });
});
