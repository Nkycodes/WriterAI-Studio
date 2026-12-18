import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { getSupabase } from '../services/supabase.js';

const router = Router();

const CategoryEnum = z.enum(['novel_writing', 'script_writing', 'video_prompt', 'writing_improver']);

const ProjectCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(2000).default(''),
  category: CategoryEnum.default('novel_writing'),
  genre: z.string().max(80).default(''),
  story_outline: z.string().default(''),
  characters: z.array(z.record(z.unknown())).default([]),
  ai_context: z.record(z.unknown()).default({}),
  create_initial_chapter: z.boolean().default(true),
  initial_chapter_title: z.string().default('Chapter 1: Opening'),
});

const ProjectUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().optional(),
  category: CategoryEnum.optional(),
  genre: z.string().optional(),
  story_outline: z.string().optional(),
  characters: z.array(z.record(z.unknown())).optional(),
  ai_context: z.record(z.unknown()).optional(),
  saved_drafts: z.array(z.record(z.unknown())).optional(),
});

router.get('/dashboard', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user!.id;
  const supabase = getSupabase();

  const [projectsRes, historyRes, activityRes] = await Promise.all([
    supabase.from('projects').select('*').eq('user_id', uid).order('updated_at', { ascending: false }),
    supabase
      .from('writing_history')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(12),
    supabase
      .from('agent_activity')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(15),
  ]);

  const projects = projectsRes.data || [];
  const history = historyRes.data || [];
  const agentActivity = activityRes.data || [];

  let totalWords = 0;
  let totalChapters = 0;
  let continueTarget: { project: Record<string, unknown>; chapter: Record<string, unknown> | null } | null = null;
  const enrichedProjects = [];

  for (const proj of projects) {
    const { data: chapters } = await supabase
      .from('chapters')
      .select('*')
      .eq('project_id', proj.id)
      .eq('user_id', uid)
      .order('chapter_number', { ascending: true });

    const chapList = chapters || [];
    const projWords = chapList.reduce((acc, c) => acc + (c.word_count || 0), 0);
    totalWords += projWords;
    totalChapters += chapList.length;

    const latestChapter = chapList.length > 0 ? chapList[chapList.length - 1] : null;
    const enriched = {
      ...proj,
      chapter_count: chapList.length,
      total_words: projWords,
      latest_chapter: latestChapter,
    };
    enrichedProjects.push(enriched);

    if (!continueTarget && proj.category === 'novel_writing') {
      continueTarget = { project: enriched, chapter: latestChapter };
    }
  }

  if (!continueTarget && enrichedProjects.length > 0) {
    continueTarget = {
      project: enrichedProjects[0],
      chapter: enrichedProjects[0].latest_chapter,
    };
  }

  res.json({
    user: req.user,
    stats: {
      total_projects: projects.length,
      novel_projects: projects.filter((p) => p.category === 'novel_writing').length,
      total_chapters: totalChapters,
      total_words: totalWords,
      agent_runs: agentActivity.length,
    },
    recent_projects: enrichedProjects,
    continue_writing: continueTarget,
    writing_history: history,
    agent_activity: agentActivity,
  });
});

router.get('/projects', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user!.id;
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const supabase = getSupabase();

  let query = supabase
    .from('projects')
    .select('*')
    .eq('user_id', uid)
    .order('updated_at', { ascending: false });

  if (category) {
    query = query.eq('category', category);
  }

  const { data: projects, error } = await query;
  if (error) {
    res.status(500).json({ detail: 'Failed to list projects.' });
    return;
  }

  const enriched = [];
  for (const p of projects || []) {
    const { data: chapters } = await supabase
      .from('chapters')
      .select('word_count')
      .eq('project_id', p.id)
      .eq('user_id', uid);
    const list = chapters || [];
    enriched.push({
      ...p,
      chapter_count: list.length,
      total_words: list.reduce((sum, c) => sum + (c.word_count || 0), 0),
    });
  }

  res.json({ projects: enriched });
});

router.post('/projects', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = ProjectCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid project payload.' });
    return;
  }

  const uid = req.user!.id;
  const supabase = getSupabase();
  const now = new Date().toISOString();
  const projectId = crypto.randomUUID();

  const { data: project, error } = await supabase
    .from('projects')
    .insert({
      id: projectId,
      user_id: uid,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      genre: parsed.data.genre,
      story_outline: parsed.data.story_outline,
      characters: parsed.data.characters,
      ai_context: parsed.data.ai_context,
      saved_drafts: [],
      last_opened_at: now,
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (error || !project) {
    res.status(500).json({ detail: 'Failed to create project.' });
    return;
  }

  const chapters = [];
  if (parsed.data.category === 'novel_writing' && parsed.data.create_initial_chapter) {
    const chapterId = crypto.randomUUID();
    const chTitle = parsed.data.initial_chapter_title || 'Chapter 1: Opening';
    const { data: ch } = await supabase
      .from('chapters')
      .insert({
        id: chapterId,
        project_id: project.id,
        user_id: uid,
        chapter_number: 1,
        title: chTitle,
        content: '',
        plain_text: '',
        summary: '',
        word_count: 0,
        status: 'draft',
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (ch) {
      await supabase.from('chapter_versions').insert({
        id: crypto.randomUUID(),
        chapter_id: ch.id,
        project_id: project.id,
        user_id: uid,
        version_number: 1,
        title: ch.title,
        content: ch.content,
        word_count: 0,
        change_note: 'Initial chapter created',
        created_at: now,
      });
      chapters.push(ch);
    }
  }

  res.status(201).json({
    project: {
      ...project,
      chapter_count: chapters.length,
      total_words: 0,
    },
    chapters,
  });
});

router.get('/projects/:projectId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user!.id;
  const projectId = String(req.params.projectId);
  const supabase = getSupabase();

  const { data: project } = await supabase
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .eq('user_id', uid)
    .maybeSingle();

  if (!project) {
    res.status(404).json({ detail: 'Project not found.' });
    return;
  }

  const [chaptersRes, historyRes, activityRes] = await Promise.all([
    supabase
      .from('chapters')
      .select('*')
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .order('chapter_number', { ascending: true }),
    supabase
      .from('writing_history')
      .select('*')
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('agent_activity')
      .select('*')
      .eq('project_id', projectId)
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

  const chapters = chaptersRes.data || [];
  res.json({
    project: {
      ...project,
      chapter_count: chapters.length,
      total_words: chapters.reduce((acc, c) => acc + (c.word_count || 0), 0),
    },
    chapters,
    writing_history: historyRes.data || [],
    agent_activity: activityRes.data || [],
  });
});

router.patch('/projects/:projectId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = ProjectUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid project update.' });
    return;
  }

  const uid = req.user!.id;
  const projectId = String(req.params.projectId);
  const supabase = getSupabase();

  const { data: updated, error } = await supabase
    .from('projects')
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq('id', projectId)
    .eq('user_id', uid)
    .select('*')
    .maybeSingle();

  if (error || !updated) {
    res.status(404).json({ detail: 'Project not found.' });
    return;
  }

  res.json({ project: updated });
});

router.delete('/projects/:projectId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user!.id;
  const projectId = String(req.params.projectId);
  const { data } = await getSupabase()
    .from('projects')
    .delete()
    .eq('id', projectId)
    .eq('user_id', uid)
    .select('id');

  if (!data || data.length === 0) {
    res.status(404).json({ detail: 'Project not found.' });
    return;
  }
  res.json({ deleted: true, project_id: projectId });
});

export default router;
