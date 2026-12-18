import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { z } from 'zod';
import { getEnv } from '../config/env.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { countWords, getSupabase, htmlToPlainText } from '../services/supabase.js';

const router = Router();

const CategoryEnum = z.enum(['novel_writing', 'script_writing', 'video_prompt', 'writing_improver']);
const NovelActionEnum = z.enum(['continue_story', 'improve_paragraph', 'generate_dialogue', 'rewrite_scene']);

const WorkspaceRunSchema = z.object({
  category: CategoryEnum,
  prompt: z.string().trim().min(1).max(20000),
  project_id: z.string().nullable().optional(),
  input_params: z.record(z.unknown()).default({}),
  attachment_name: z.string().nullable().optional(),
  attachment_text: z.string().nullable().optional(),
});

const SaveToProjectSchema = z.object({
  history_id: z.string().nullable().optional(),
  project_id: z.string().nullable().optional(),
  new_project_title: z.string().nullable().optional(),
  category: CategoryEnum,
  title: z.string().trim().min(1).max(200),
  content: z.string().min(1),
  save_as_chapter: z.boolean().default(false),
});

const NovelAssistSchema = z.object({
  action: NovelActionEnum,
  chapter_id: z.string().nullable().optional(),
  current_chapter_content: z.string().default(''),
  selected_text: z.string().default(''),
  instruction: z.string().default(''),
  tone_override: z.string().default(''),
});

interface ADKResponse {
  workflow: string;
  model: string;
  output_text: string;
  agent_trace: Array<{
    agent_name: string;
    role: string;
    status: string;
    duration_ms: number;
    summary: string;
    output_preview: string;
  }>;
  total_duration_ms: number;
}

async function callAdkService<T>(endpoint: string, body: unknown): Promise<T> {
  const env = getEnv();
  const baseUrl = env.ADK_SERVICE_URL.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-ADK-Service-Token': env.ADK_SERVICE_TOKEN,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    let detail = `ADK service returned ${response.status}`;
    try {
      const parsed = JSON.parse(text) as { detail?: string };
      if (parsed.detail) detail = parsed.detail;
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

async function recordAgentTrace(
  userId: string,
  projectId: string | null,
  workflow: string,
  category: string,
  trace: ADKResponse['agent_trace']
) {
  if (!trace || trace.length === 0) return;
  const now = new Date().toISOString();
  const rows = trace.map((item) => ({
    id: crypto.randomUUID(),
    user_id: userId,
    project_id: projectId,
    agent_name: item.agent_name || 'ADKAgent',
    workflow,
    category,
    status: item.status || 'completed',
    duration_ms: item.duration_ms || 0,
    details: item.summary || '',
    created_at: now,
  }));
  await getSupabase().from('agent_activity').insert(rows);
}

router.post('/workspace/run', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = WorkspaceRunSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid workspace request.' });
    return;
  }

  const uid = req.user!.id;
  const supabase = getSupabase();
  let project = null;

  if (parsed.data.project_id) {
    const { data } = await supabase
      .from('projects')
      .select('*')
      .eq('id', parsed.data.project_id)
      .eq('user_id', uid)
      .maybeSingle();

    if (!data) {
      res.status(404).json({ detail: 'Linked project not found.' });
      return;
    }
    project = data;
  }

  let adkResult: ADKResponse;
  try {
    adkResult = await callAdkService<ADKResponse>('/internal/adk/workspace/run', {
      category: parsed.data.category,
      prompt: parsed.data.prompt,
      input_params: parsed.data.input_params,
      project,
      attachment_name: parsed.data.attachment_name ?? null,
      attachment_text: parsed.data.attachment_text ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ADK execution failed.';
    res.status(502).json({ detail: { code: 'ADK_EXECUTION_ERROR', message: msg } });
    return;
  }

  const historyId = crypto.randomUUID();
  await supabase.from('writing_history').insert({
    id: historyId,
    user_id: uid,
    project_id: parsed.data.project_id ?? null,
    category: parsed.data.category,
    action: 'workspace_run',
    prompt: parsed.data.prompt,
    input_params: parsed.data.input_params,
    output_text: adkResult.output_text,
    agent_trace: adkResult.agent_trace,
    saved_to_project: false,
    created_at: new Date().toISOString(),
  });

  await recordAgentTrace(
    uid,
    parsed.data.project_id ?? null,
    adkResult.workflow,
    parsed.data.category,
    adkResult.agent_trace
  );

  res.json({
    history_id: historyId,
    workflow: adkResult.workflow,
    model: adkResult.model,
    output_text: adkResult.output_text,
    agent_trace: adkResult.agent_trace,
    total_duration_ms: adkResult.total_duration_ms,
  });
});

router.post('/workspace/save-to-project', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = SaveToProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid save request.' });
    return;
  }

  const uid = req.user!.id;
  const supabase = getSupabase();
  const now = new Date().toISOString();

  let project: Record<string, unknown> | null = null;
  if (parsed.data.project_id) {
    const { data } = await supabase
      .from('projects')
      .select('*')
      .eq('id', parsed.data.project_id)
      .eq('user_id', uid)
      .maybeSingle();
    if (!data) {
      res.status(404).json({ detail: 'Target project not found.' });
      return;
    }
    project = data;
  } else {
    const title = (parsed.data.new_project_title || parsed.data.title).trim() || 'Untitled Project';
    const { data, error } = await supabase
      .from('projects')
      .insert({
        id: crypto.randomUUID(),
        user_id: uid,
        title,
        description: `Created from ${parsed.data.category.replace('_', ' ')} workspace.`,
        category: parsed.data.category,
        genre: '',
        story_outline: '',
        characters: [],
        ai_context: {},
        saved_drafts: [],
        last_opened_at: now,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();
    if (error || !data) {
      res.status(500).json({ detail: 'Failed to create project.' });
      return;
    }
    project = data;
  }

  if (!project) {
    res.status(500).json({ detail: 'Project could not be resolved.' });
    return;
  }

  const projectId = String(project.id);
  let createdChapter = null;

  if (parsed.data.category === 'novel_writing' && parsed.data.save_as_chapter) {
    const { data: existingChapters } = await supabase
      .from('chapters')
      .select('chapter_number')
      .eq('project_id', projectId)
      .eq('user_id', uid);

    const nextNum =
      (existingChapters || []).reduce((max, c) => Math.max(max, c.chapter_number || 0), 0) + 1;
    const htmlContent =
      parsed.data.content
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => `<p>${line}</p>`)
        .join('') || `<p>${parsed.data.content}</p>`;

    const chapterId = crypto.randomUUID();
    const { data: ch } = await supabase
      .from('chapters')
      .insert({
        id: chapterId,
        project_id: projectId,
        user_id: uid,
        chapter_number: nextNum,
        title: parsed.data.title,
        content: htmlContent,
        plain_text: htmlToPlainText(htmlContent),
        summary: '',
        word_count: countWords(htmlContent),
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
        project_id: projectId,
        user_id: uid,
        version_number: 1,
        title: ch.title,
        content: ch.content,
        word_count: ch.word_count,
        change_note: 'Saved from My Workspace',
        created_at: now,
      });
      createdChapter = ch;
    }
  } else {
    const existingDrafts = Array.isArray(project.saved_drafts) ? [...project.saved_drafts] : [];
    existingDrafts.unshift({
      id: crypto.randomUUID(),
      title: parsed.data.title,
      category: parsed.data.category,
      content: parsed.data.content,
      created_at: now,
    });
    const { data: updatedProj } = await supabase
      .from('projects')
      .update({ saved_drafts: existingDrafts, updated_at: now })
      .eq('id', projectId)
      .eq('user_id', uid)
      .select('*')
      .single();
    if (updatedProj) project = updatedProj;
  }

  if (parsed.data.history_id) {
    await supabase
      .from('writing_history')
      .update({ saved_to_project: true, project_id: projectId })
      .eq('id', parsed.data.history_id)
      .eq('user_id', uid);
  }

  res.json({ saved: true, project, chapter: createdChapter });
});

router.post('/novels/:projectId/assist', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = NovelAssistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues[0]?.message || 'Invalid assist payload.' });
    return;
  }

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
    res.status(404).json({ detail: 'Novel project not found.' });
    return;
  }

  const { data: chapters } = await supabase
    .from('chapters')
    .select('*')
    .eq('project_id', projectId)
    .eq('user_id', uid)
    .order('chapter_number', { ascending: true });

  const chapterList = chapters || [];
  let currentChapter = parsed.data.chapter_id
    ? chapterList.find((c) => c.id === parsed.data.chapter_id) || null
    : null;
  if (!currentChapter && chapterList.length > 0) {
    currentChapter = chapterList[chapterList.length - 1];
  }

  let adkResult: ADKResponse;
  try {
    adkResult = await callAdkService<ADKResponse>('/internal/adk/novels/assist', {
      action: parsed.data.action,
      project,
      chapters: chapterList,
      current_chapter: currentChapter,
      current_chapter_content: parsed.data.current_chapter_content,
      selected_text: parsed.data.selected_text,
      instruction: parsed.data.instruction,
      tone_override: parsed.data.tone_override,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ADK execution failed.';
    res.status(502).json({ detail: { code: 'ADK_EXECUTION_ERROR', message: msg } });
    return;
  }

  const historyId = crypto.randomUUID();
  await supabase.from('writing_history').insert({
    id: historyId,
    user_id: uid,
    project_id: projectId,
    chapter_id: currentChapter ? currentChapter.id : null,
    category: 'novel_writing',
    action: parsed.data.action,
    prompt: parsed.data.instruction || `Novel Assistant: ${parsed.data.action}`,
    input_params: { tone_override: parsed.data.tone_override },
    output_text: adkResult.output_text,
    agent_trace: adkResult.agent_trace,
    saved_to_project: false,
    created_at: new Date().toISOString(),
  });

  await recordAgentTrace(uid, projectId, adkResult.workflow, 'novel_writing', adkResult.agent_trace);

  res.json({
    history_id: historyId,
    action: parsed.data.action,
    workflow: adkResult.workflow,
    model: adkResult.model,
    output_text: adkResult.output_text,
    agent_trace: adkResult.agent_trace,
    total_duration_ms: adkResult.total_duration_ms,
  });
});

router.get('/history', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user!.id;
  const projectId = typeof req.query.project_id === 'string' ? req.query.project_id : undefined;
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));

  let query = getSupabase()
    .from('writing_history')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (projectId) query = query.eq('project_id', projectId);

  const { data } = await query;
  res.json({ history: data || [] });
});

router.get('/agents/activity', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user!.id;
  const projectId = typeof req.query.project_id === 'string' ? req.query.project_id : undefined;
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));

  let query = getSupabase()
    .from('agent_activity')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (projectId) query = query.eq('project_id', projectId);

  const { data } = await query;
  res.json({ activity: data || [] });
});

export default router;
