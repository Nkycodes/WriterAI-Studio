import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { countWords, getSupabase, htmlToPlainText } from '../services/supabase.js';

const router = Router();

const ChapterCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  chapter_number: z.number().int().min(1).optional(),
  content: z.string().default(''),
  summary: z.string().default(''),
  status: z.string().default('draft'),
});

const ChapterUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  chapter_number: z.number().int().min(1).optional(),
  content: z.string().optional(),
  summary: z.string().optional(),
  status: z.string().optional(),
  create_version: z.boolean().default(false),
  change_note: z.string().default(''),
});

const ChapterVersionCreateSchema = z.object({
  change_note: z.string().default('Saved checkpoint'),
});

async function createVersionSnapshot(
  chapterId: string,
  projectId: string,
  userId: string,
  title: string,
  content: string,
  changeNote: string
) {
  const supabase = getSupabase();
  const { data: existing } = await supabase
    .from('chapter_versions')
    .select('version_number')
    .eq('chapter_id', chapterId)
    .eq('user_id', userId)
    .order('version_number', { ascending: false })
    .limit(1);

  const nextVer = existing && existing.length > 0 ? (existing[0].version_number || 0) + 1 : 1;
  const { data: version } = await supabase
    .from('chapter_versions')
    .insert({
      id: crypto.randomUUID(),
      chapter_id: chapterId,
      project_id: projectId,
      user_id: userId,
      version_number: nextVer,
      title,
      content,
      word_count: countWords(content),
      change_note: changeNote || 'Saved draft version',
      created_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  return version;
}

router.get('/projects/:projectId/chapters', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user!.id;
  const projectId = String(req.params.projectId);
  const supabase = getSupabase();

  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', projectId)
    .eq('user_id', uid)
    .maybeSingle();

  if (!project) {
    res.status(404).json({ detail: 'Project not found.' });
    return;
  }

  const { data: chapters } = await supabase
    .from('chapters')
    .select('*')
    .eq('project_id', projectId)
    .eq('user_id', uid)
    .order('chapter_number', { ascending: true });

  res.json({ chapters: chapters || [] });
});

router.post('/projects/:projectId/chapters', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = ChapterCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid chapter payload.' });
    return;
  }

  const uid = req.user!.id;
  const projectId = String(req.params.projectId);
  const supabase = getSupabase();

  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', projectId)
    .eq('user_id', uid)
    .maybeSingle();

  if (!project) {
    res.status(404).json({ detail: 'Project not found.' });
    return;
  }

  const { data: existing } = await supabase
    .from('chapters')
    .select('chapter_number')
    .eq('project_id', projectId)
    .eq('user_id', uid);

  const maxNum = (existing || []).reduce((max, c) => Math.max(max, c.chapter_number || 0), 0);
  const nextNum = parsed.data.chapter_number ?? maxNum + 1;
  const now = new Date().toISOString();

  const { data: chapter, error } = await supabase
    .from('chapters')
    .insert({
      id: crypto.randomUUID(),
      project_id: projectId,
      user_id: uid,
      chapter_number: nextNum,
      title: parsed.data.title,
      content: parsed.data.content,
      plain_text: htmlToPlainText(parsed.data.content),
      summary: parsed.data.summary,
      word_count: countWords(parsed.data.content),
      status: parsed.data.status,
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (error || !chapter) {
    res.status(500).json({ detail: 'Failed to create chapter.' });
    return;
  }

  await supabase
    .from('projects')
    .update({ last_opened_at: now, updated_at: now })
    .eq('id', projectId)
    .eq('user_id', uid);

  await createVersionSnapshot(
    chapter.id,
    projectId,
    uid,
    chapter.title,
    chapter.content,
    'Initial chapter snapshot'
  );

  res.status(201).json({ chapter });
});

router.get(
  '/projects/:projectId/chapters/:chapterId',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user!.id;
    const projectId = String(req.params.projectId);
    const chapterId = String(req.params.chapterId);
    const supabase = getSupabase();

    const { data: chapter } = await supabase
      .from('chapters')
      .select('*')
      .eq('id', chapterId)
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .maybeSingle();

    if (!chapter) {
      res.status(404).json({ detail: 'Chapter not found.' });
      return;
    }

    const { data: versions } = await supabase
      .from('chapter_versions')
      .select('*')
      .eq('chapter_id', chapterId)
      .eq('user_id', uid)
      .order('version_number', { ascending: false });

    res.json({ chapter, versions: versions || [] });
  }
);

router.patch(
  '/projects/:projectId/chapters/:chapterId',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = ChapterUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid chapter update.' });
      return;
    }

    const uid = req.user!.id;
    const projectId = String(req.params.projectId);
    const chapterId = String(req.params.chapterId);
    const supabase = getSupabase();

    const now = new Date().toISOString();
    const { create_version, change_note, ...fields } = parsed.data;
    const updatePayload: Record<string, unknown> = { ...fields, updated_at: now };

    if (typeof fields.content === 'string') {
      updatePayload.plain_text = htmlToPlainText(fields.content);
      updatePayload.word_count = countWords(fields.content);
    }

    const { data: updated, error } = await supabase
      .from('chapters')
      .update(updatePayload)
      .eq('id', chapterId)
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      res.status(404).json({ detail: 'Chapter not found.' });
      return;
    }

    await supabase
      .from('projects')
      .update({ last_opened_at: now, updated_at: now })
      .eq('id', projectId)
      .eq('user_id', uid);

    let version = null;
    if (create_version) {
      version = await createVersionSnapshot(
        chapterId,
        projectId,
        uid,
        updated.title,
        updated.content,
        change_note
      );
    }

    res.json({ chapter: updated, version });
  }
);

router.delete(
  '/projects/:projectId/chapters/:chapterId',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user!.id;
    const projectId = String(req.params.projectId);
    const chapterId = String(req.params.chapterId);

    const { data } = await getSupabase()
      .from('chapters')
      .delete()
      .eq('id', chapterId)
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .select('id');

    if (!data || data.length === 0) {
      res.status(404).json({ detail: 'Chapter not found.' });
      return;
    }
    res.json({ deleted: true, chapter_id: chapterId });
  }
);

router.get(
  '/projects/:projectId/chapters/:chapterId/versions',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user!.id;
    const projectId = String(req.params.projectId);
    const chapterId = String(req.params.chapterId);
    const supabase = getSupabase();

    const { data: ch } = await supabase
      .from('chapters')
      .select('id')
      .eq('id', chapterId)
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .maybeSingle();

    if (!ch) {
      res.status(404).json({ detail: 'Chapter not found.' });
      return;
    }

    const { data: versions } = await supabase
      .from('chapter_versions')
      .select('*')
      .eq('chapter_id', chapterId)
      .eq('user_id', uid)
      .order('version_number', { ascending: false });

    res.json({ versions: versions || [] });
  }
);

router.post(
  '/projects/:projectId/chapters/:chapterId/versions',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = ChapterVersionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ detail: 'Invalid version snapshot payload.' });
      return;
    }

    const uid = req.user!.id;
    const projectId = String(req.params.projectId);
    const chapterId = String(req.params.chapterId);

    const { data: chapter } = await getSupabase()
      .from('chapters')
      .select('*')
      .eq('id', chapterId)
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .maybeSingle();

    if (!chapter) {
      res.status(404).json({ detail: 'Chapter not found.' });
      return;
    }

    const version = await createVersionSnapshot(
      chapterId,
      projectId,
      uid,
      chapter.title,
      chapter.content,
      parsed.data.change_note
    );
    res.status(201).json({ version });
  }
);

router.post(
  '/projects/:projectId/chapters/:chapterId/restore/:versionId',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user!.id;
    const projectId = String(req.params.projectId);
    const chapterId = String(req.params.chapterId);
    const versionId = String(req.params.versionId);
    const supabase = getSupabase();

    const { data: existing } = await supabase
      .from('chapters')
      .select('*')
      .eq('id', chapterId)
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .maybeSingle();

    if (!existing) {
      res.status(404).json({ detail: 'Chapter not found.' });
      return;
    }

    const { data: target } = await supabase
      .from('chapter_versions')
      .select('*')
      .eq('id', versionId)
      .eq('chapter_id', chapterId)
      .eq('user_id', uid)
      .maybeSingle();

    if (!target) {
      res.status(404).json({ detail: 'Version snapshot not found.' });
      return;
    }

    // Auto-backup current content before restoring
    await createVersionSnapshot(
      chapterId,
      projectId,
      uid,
      existing.title,
      existing.content,
      `Auto-backup before restoring v${target.version_number}`
    );

    const now = new Date().toISOString();
    const { data: restored } = await supabase
      .from('chapters')
      .update({
        title: target.title,
        content: target.content,
        plain_text: htmlToPlainText(target.content),
        word_count: countWords(target.content),
        updated_at: now,
      })
      .eq('id', chapterId)
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .select('*')
      .single();

    const { data: versions } = await supabase
      .from('chapter_versions')
      .select('*')
      .eq('chapter_id', chapterId)
      .eq('user_id', uid)
      .order('version_number', { ascending: false });

    res.json({ chapter: restored, versions: versions || [] });
  }
);

export default router;
