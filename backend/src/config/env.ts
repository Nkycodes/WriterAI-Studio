import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z
    .string({ required_error: 'FRONTEND_URL is required' })
    .trim()
    .min(1, 'FRONTEND_URL must not be empty'),
  JWT_SECRET: z
    .string({ required_error: 'JWT_SECRET is required' })
    .trim()
    .min(16, 'JWT_SECRET must be at least 16 characters'),
  SUPABASE_URL: z
    .string({ required_error: 'SUPABASE_URL is required' })
    .trim()
    .url('SUPABASE_URL must be a valid URL'),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string({ required_error: 'SUPABASE_SERVICE_ROLE_KEY is required' })
    .trim()
    .min(1, 'SUPABASE_SERVICE_ROLE_KEY must not be empty'),
  ADK_SERVICE_URL: z
    .string({ required_error: 'ADK_SERVICE_URL is required' })
    .trim()
    .url('ADK_SERVICE_URL must be a valid URL'),
  ADK_SERVICE_TOKEN: z
    .string({ required_error: 'ADK_SERVICE_TOKEN is required' })
    .trim()
    .min(16, 'ADK_SERVICE_TOKEN must be at least 16 characters'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

/**
 * Validate environment variables using Zod without ever logging or returning secret values.
 */
export function validateEnv(rawEnv: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = EnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const key = issue.path.join('.') || 'ENV';
        return `- ${key}: ${issue.message}`;
      })
      .join('\n');
    throw new Error(`Backend environment validation failed:\n${details}`);
  }
  return result.data;
}

export function getAllowedOrigins(frontendUrl: string): string[] {
  return frontendUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = validateEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
