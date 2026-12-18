import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { getSupabase } from '../services/supabase.js';

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  bio: string;
  preferences: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AuthenticatedRequest extends Request {
  user?: SafeUser;
}

export const SAFE_USER_COLUMNS = 'id, email, name, avatar_url, bio, preferences, created_at, updated_at';

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signJwt(userId: string, email: string): string {
  const env = getEnv();
  return jwt.sign({ sub: userId, email }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '7d',
  });
}

export function generateResetToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(24).toString('base64url');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

export function hashResetToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ detail: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const env = getEnv();

  let decoded: jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  } catch {
    res.status(401).json({ detail: 'Invalid or expired authentication token.' });
    return;
  }

  const userId = decoded.sub;
  if (!userId) {
    res.status(401).json({ detail: 'Invalid token subject.' });
    return;
  }

  const { data: user, error } = await getSupabase()
    .from('users')
    .select(SAFE_USER_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (error || !user) {
    res.status(401).json({ detail: 'Account not found.' });
    return;
  }

  req.user = user as SafeUser;
  next();
}
