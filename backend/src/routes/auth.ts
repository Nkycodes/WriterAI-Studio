import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  SAFE_USER_COLUMNS,
  generateResetToken,
  hashPassword,
  hashResetToken,
  requireAuth,
  signJwt,
  verifyPassword,
} from '../middleware/auth.js';
import { getSupabase } from '../services/supabase.js';

const router = Router();

const RegisterSchema = z.object({
  email: z.string().email(),
  name: z.string().trim().min(2).max(80),
  password: z.string().min(6).max(128),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

const ForgotPasswordSchema = z.object({
  email: z.string().email(),
});

const ResetPasswordSchema = z.object({
  token: z.string().min(10),
  new_password: z.string().min(6).max(128),
});

const ProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().max(500).optional(),
  preferences: z.record(z.unknown()).optional(),
});

router.post('/register', async (req, res: Response) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid registration payload.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const supabase = getSupabase();

  const { data: existing, error: lookupError } = await supabase
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (lookupError) {
    console.error('[Auth] Supabase lookup error during register:', lookupError.code, lookupError.message);
    res.status(500).json({ detail: 'Database error while checking existing account.' });
    return;
  }

  if (existing) {
    res.status(409).json({ detail: 'An account with this email already exists.' });
    return;
  }

  const password_hash = await hashPassword(parsed.data.password);
  const now = new Date().toISOString();
  const { data: created, error } = await supabase
    .from('users')
    .insert({
      id: crypto.randomUUID(),
      email,
      name: parsed.data.name,
      password_hash,
      bio: '',
      preferences: {},
      created_at: now,
      updated_at: now,
    })
    .select(SAFE_USER_COLUMNS)
    .single();

  if (error || !created) {
    console.error('[Auth] Supabase insert error during register:', error?.code, error?.message);
    if (error?.code === '23505') {
      res.status(409).json({ detail: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ detail: error?.message || 'Failed to create user account.' });
    return;
  }

  const access_token = signJwt(created.id, created.email);
  res.status(201).json({ access_token, token_type: 'bearer', user: created });
});

router.post('/login', async (req, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: 'Invalid email or password format.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const { data: user, error: lookupError } = await getSupabase()
    .from('users')
    .select('id, email, name, avatar_url, bio, preferences, password_hash, created_at, updated_at')
    .eq('email', email)
    .maybeSingle();

  if (lookupError) {
    console.error('[Auth] Supabase lookup error during login:', lookupError.code, lookupError.message);
    res.status(500).json({ detail: 'Database error while verifying credentials.' });
    return;
  }

  if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
    res.status(401).json({ detail: 'Invalid email or password.' });
    return;
  }

  const access_token = signJwt(user.id, user.email);
  const { password_hash: _omitted, ...safeUser } = user;
  res.json({ access_token, token_type: 'bearer', user: safeUser });
});

router.post('/forgot-password', async (req, res: Response) => {
  const parsed = ForgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: 'Please provide a valid email address.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const supabase = getSupabase();
  const { data: user } = await supabase.from('users').select('id').eq('email', email).maybeSingle();

  if (!user) {
    res.json({
      message: 'If an account exists for that email, password reset instructions have been prepared.',
    });
    return;
  }

  const { raw, hash } = generateResetToken();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await supabase.from('password_resets').insert({
    id: crypto.randomUUID(),
    user_id: user.id,
    token_hash: hash,
    expires_at: expiresAt,
    used: false,
    created_at: new Date().toISOString(),
  });

  // Only include raw token in non-production local dev when no email provider is configured
  const includeDevToken = process.env.NODE_ENV === 'development';
  res.json({
    message: 'Password reset token generated. Enter your reset token and new password below.',
    reset_token: includeDevToken ? raw : undefined,
    expires_in_minutes: 30,
  });
});

router.post('/reset-password', async (req, res: Response) => {
  const parsed = ResetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid reset request.' });
    return;
  }

  const supabase = getSupabase();
  const tokenHash = hashResetToken(parsed.data.token.trim());
  const nowIso = new Date().toISOString();

  const { data: record } = await supabase
    .from('password_resets')
    .select('id, user_id')
    .eq('token_hash', tokenHash)
    .eq('used', false)
    .gt('expires_at', nowIso)
    .maybeSingle();

  if (!record) {
    res.status(400).json({ detail: 'Invalid or expired password reset token.' });
    return;
  }

  const password_hash = await hashPassword(parsed.data.new_password);
  await supabase
    .from('users')
    .update({ password_hash, updated_at: nowIso })
    .eq('id', record.user_id);

  await supabase.from('password_resets').update({ used: true }).eq('id', record.id);

  res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

router.patch('/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = ProfileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid profile update.' });
    return;
  }

  const updates = { ...parsed.data, updated_at: new Date().toISOString() };
  const { data: updated, error } = await getSupabase()
    .from('users')
    .update(updates)
    .eq('id', req.user!.id)
    .select(SAFE_USER_COLUMNS)
    .single();

  if (error || !updated) {
    res.status(404).json({ detail: 'User not found.' });
    return;
  }

  res.json({ user: updated });
});

export default router;
