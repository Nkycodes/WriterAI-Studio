import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import {
  AlertCircle,
  ArrowLeft,
  Bold,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  FilePlus2,
  Heading2,
  Heading3,
  History,
  Italic,
  List,
  MessageSquarePlus,
  Plus,
  Quote,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  UserPlus,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { GeminiKeyModal } from '../components/GeminiKeyModal';
import { WorkspaceNavbar } from '../components/WorkspaceNavbar';
import { apiRequest, ApiError } from '../lib/api';
import {
  AgentActivityItem,
  AgentTraceItem,
  Chapter,
  ChapterVersion,
  CharacterProfile,
  NovelActionType,
  Project,
} from '../types';

type LeftTab = 'chapters' | 'characters' | 'outline';
type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

function textToHtmlParagraphs(text: string): string {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) return `<p>${text}</p>`;
  return blocks
    .map((b) => {
      const escaped = b
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br/>');
      return `<p>${escaped}</p>`;
    })
    .join('');
}

export function NovelProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();

  const [project, setProject] = useState<Project | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [versions, setVersions] = useState<ChapterVersion[]>([]);
  const [projectAgentActivity, setProjectAgentActivity] = useState<AgentActivityItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  // Left Panel State
  const [leftTab, setLeftTab] = useState<LeftTab>('chapters');
  const [outlineDraft, setOutlineDraft] = useState('');
  const [povDraft, setPovDraft] = useState('');
  const [toneDraft, setToneDraft] = useState('');
  const [settingDraft, setSettingDraft] = useState('');
  const [savingContext, setSavingContext] = useState(false);
  const [contextSavedMsg, setContextSavedMsg] = useState('');

  // Character modal/form
  const [showCharModal, setShowCharModal] = useState(false);
  const [charForm, setCharForm] = useState<CharacterProfile>({
    id: '',
    name: '',
    role: '',
    traits: '',
    backstory: '',
    arc: '',
    voice_notes: '',
  });

  // Add chapter modal
  const [showAddChapterModal, setShowAddChapterModal] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');

  // Center Panel State (Chapter Editor & Debounced Autosave)
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterContent, setChapterContent] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveErrorDetail, setSaveErrorDetail] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [showVersionsDrawer, setShowVersionsDrawer] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<ChapterVersion | null>(null);

  // Refs for debounced autosave without stale closures
  const autosaveTimerRef = useRef<number | null>(null);
  const suppressDirtyRef = useRef<boolean>(false);
  const activeChapterIdRef = useRef<string | null>(null);
  const latestTitleRef = useRef<string>('');
  const latestContentRef = useRef<string>('');

  // Right Panel State (AI Writing Assistant)
  const [assistInstruction, setAssistInstruction] = useState('');
  const [assistTone, setAssistTone] = useState('');
  const [selectedEditorText, setSelectedEditorText] = useState('');
  const [assisting, setAssisting] = useState(false);
  const [assistError, setAssistError] = useState('');
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [aiProposal, setAiProposal] = useState<{
    action: NovelActionType;
    workflow: string;
    text: string;
    trace: AgentTraceItem[];
  } | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Begin writing your chapter here, or click "Continue Story" on the right to collaborate with Google ADK...',
      }),
      CharacterCount,
    ],
    content: '',
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      setChapterContent(html);
      latestContentRef.current = html;
      if (!suppressDirtyRef.current) {
        setSaveStatus('unsaved');
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to } = ed.state.selection;
      if (to > from) {
        setSelectedEditorText(ed.state.doc.textBetween(from, to, '\n'));
      }
    },
  });

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === activeChapterId) || null,
    [chapters, activeChapterId]
  );

  // Load project + chapters + agent activity
  const loadProjectData = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setPageError('');
    try {
      const res = await apiRequest<{
        project: Project;
        chapters: Chapter[];
        agent_activity: AgentActivityItem[];
      }>(`/api/projects/${projectId}`);
      setProject(res.project);
      setChapters(res.chapters);
      setProjectAgentActivity(res.agent_activity || []);
      setOutlineDraft(res.project.story_outline || '');
      setPovDraft(res.project.ai_context?.pov || '');
      setToneDraft(res.project.ai_context?.tone || '');
      setSettingDraft(res.project.ai_context?.setting || '');

      if (res.chapters.length > 0) {
        const initial = res.chapters[0];
        setActiveChapterId(initial.id);
        activeChapterIdRef.current = initial.id;
      }
    } catch (err) {
      setPageError(err instanceof ApiError ? err.message : 'Failed to load novel project.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadProjectData();
  }, [loadProjectData]);

  // Sync active chapter into Tiptap editor & load its version history
  useEffect(() => {
    if (!activeChapter || !projectId || !editor) return;
    activeChapterIdRef.current = activeChapter.id;
    suppressDirtyRef.current = true;
    setChapterTitle(activeChapter.title);
    latestTitleRef.current = activeChapter.title;
    setChapterContent(activeChapter.content || '');
    latestContentRef.current = activeChapter.content || '';
    editor.commands.setContent(activeChapter.content || '', false);
    setSaveStatus('saved');
    setSaveErrorDetail('');
    setLastSavedAt(activeChapter.updated_at);
    window.setTimeout(() => {
      suppressDirtyRef.current = false;
    }, 50);

    apiRequest<{ versions: ChapterVersion[] }>(
      `/api/projects/${projectId}/chapters/${activeChapter.id}/versions`
    )
      .then((res) => setVersions(res.versions))
      .catch(() => setVersions([]));
  }, [activeChapter?.id, projectId, editor]);

  // Save chapter helper (supports autosave or explicit checkpoint save)
  const persistChapter = useCallback(
    async (createVersion: boolean, changeNote = '') => {
      const cid = activeChapterIdRef.current;
      if (!projectId || !cid) return;
      setSaveStatus('saving');
      setSaveErrorDetail('');
      try {
        const res = await apiRequest<{ chapter: Chapter; version?: ChapterVersion | null }>(
          `/api/projects/${projectId}/chapters/${cid}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title: latestTitleRef.current.trim() || 'Untitled Chapter',
              content: latestContentRef.current,
              create_version: createVersion,
              change_note: changeNote,
            }),
          }
        );
        setChapters((prev) => prev.map((c) => (c.id === cid ? res.chapter : c)));
        setSaveStatus('saved');
        setLastSavedAt(res.chapter.updated_at);
        if (res.version) {
          setVersions((prev) => [res.version!, ...prev]);
        }
      } catch (err) {
        setSaveStatus('error');
        setSaveErrorDetail(err instanceof ApiError ? err.message : 'Network error during save.');
      }
    },
    [projectId]
  );

  // Debounced autosave (1.5s) whenever status becomes 'unsaved'
  useEffect(() => {
    if (saveStatus !== 'unsaved') return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      void persistChapter(false);
    }, 1500);
    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [saveStatus, chapterTitle, chapterContent, persistChapter]);

  const handleSelectChapter = async (nextId: string) => {
    if (nextId === activeChapterId) return;
    if (saveStatus === 'unsaved') {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      await persistChapter(false);
    }
    setActiveChapterId(nextId);
  };

  const handleCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    const title = newChapterTitle.trim() || `Chapter ${chapters.length + 1}`;
    try {
      const res = await apiRequest<{ chapter: Chapter }>(`/api/projects/${projectId}/chapters`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
      setChapters((prev) => [...prev, res.chapter]);
      setActiveChapterId(res.chapter.id);
      setNewChapterTitle('');
      setShowAddChapterModal(false);
    } catch (err) {
      setPageError(err instanceof ApiError ? err.message : 'Failed to create chapter.');
    }
  };

  const handleDeleteChapter = async (chapterId: string, title: string) => {
    if (!projectId || chapters.length <= 1) return;
    if (!window.confirm(`Delete "${title}"?`)) return;
    try {
      await apiRequest(`/api/projects/${projectId}/chapters/${chapterId}`, { method: 'DELETE' });
      const remaining = chapters.filter((c) => c.id !== chapterId);
      setChapters(remaining);
      if (activeChapterId === chapterId && remaining.length > 0) {
        setActiveChapterId(remaining[0].id);
      }
    } catch (err) {
      setPageError(err instanceof ApiError ? err.message : 'Failed to delete chapter.');
    }
  };

  const handleSaveOutlineAndContext = async () => {
    if (!projectId || !project) return;
    setSavingContext(true);
    setContextSavedMsg('');
    try {
      const res = await apiRequest<{ project: Project }>(`/api/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          story_outline: outlineDraft,
          ai_context: {
            ...(project.ai_context || {}),
            pov: povDraft,
            tone: toneDraft,
            setting: settingDraft,
          },
        }),
      });
      setProject(res.project);
      setContextSavedMsg('Outline & AI context saved');
      setTimeout(() => setContextSavedMsg(''), 2000);
    } catch (err) {
      setPageError(err instanceof ApiError ? err.message : 'Failed to save outline.');
    } finally {
      setSavingContext(false);
    }
  };

  const openCharacterModal = (existing?: CharacterProfile) => {
    if (existing) {
      setCharForm(existing);
    } else {
      setCharForm({
        id: crypto.randomUUID ? crypto.randomUUID() : `char_${Date.now()}`,
        name: '',
        role: '',
        traits: '',
        backstory: '',
        arc: '',
        voice_notes: '',
      });
    }
    setShowCharModal(true);
  };

  const handleSaveCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !project || !charForm.name.trim()) return;
    const current = project.characters || [];
    const exists = current.some((c) => c.id === charForm.id);
    const updatedChars = exists
      ? current.map((c) => (c.id === charForm.id ? charForm : c))
      : [...current, charForm];
    try {
      const res = await apiRequest<{ project: Project }>(`/api/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({ characters: updatedChars }),
      });
      setProject(res.project);
      setShowCharModal(false);
    } catch (err) {
      setPageError(err instanceof ApiError ? err.message : 'Failed to save character.');
    }
  };

  const handleDeleteCharacter = async (charId: string) => {
    if (!projectId || !project) return;
    const updatedChars = (project.characters || []).filter((c) => c.id !== charId);
    const res = await apiRequest<{ project: Project }>(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ characters: updatedChars }),
    });
    setProject(res.project);
  };

  const handleRestoreVersion = async (version: ChapterVersion) => {
    if (!projectId || !activeChapterId) return;
    if (
      !window.confirm(
        `Restore v${version.version_number}? Your current chapter draft will be backed up in Version History first.`
      )
    ) {
      return;
    }
    try {
      const res = await apiRequest<{ chapter: Chapter; versions: ChapterVersion[] }>(
        `/api/projects/${projectId}/chapters/${activeChapterId}/restore/${version.id}`,
        { method: 'POST' }
      );
      setChapters((prev) => prev.map((c) => (c.id === activeChapterId ? res.chapter : c)));
      setVersions(res.versions);
      if (editor) {
        suppressDirtyRef.current = true;
        setChapterTitle(res.chapter.title);
        latestTitleRef.current = res.chapter.title;
        setChapterContent(res.chapter.content);
        latestContentRef.current = res.chapter.content;
        editor.commands.setContent(res.chapter.content, false);
        setSaveStatus('saved');
        window.setTimeout(() => {
          suppressDirtyRef.current = false;
        }, 50);
      }
      setShowVersionsDrawer(false);
      setPreviewVersion(null);
    } catch (err) {
      setPageError(err instanceof ApiError ? err.message : 'Failed to restore version.');
    }
  };

  // Run Google ADK Continuous Novel Assistant (NEVER overwrites chapter automatically!)
  const handleRunNovelAssist = async (action: NovelActionType) => {
    if (!projectId || assisting) return;
    setAssisting(true);
    setAssistError('');
    try {
      const res = await apiRequest<{
        action: NovelActionType;
        workflow: string;
        output_text: string;
        agent_trace: AgentTraceItem[];
      }>(`/api/novels/${projectId}/assist`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          chapter_id: activeChapterId,
          current_chapter_content: latestContentRef.current,
          selected_text: selectedEditorText,
          instruction: assistInstruction.trim(),
          tone_override: assistTone.trim(),
        }),
      });
      setAiProposal({
        action: res.action,
        workflow: res.workflow,
        text: res.output_text,
        trace: res.agent_trace,
      });
      // Refresh project agent activity
      apiRequest<{ activity: AgentActivityItem[] }>(`/api/agents/activity?project_id=${projectId}&limit=15`)
        .then((a) => setProjectAgentActivity(a.activity))
        .catch(() => {});
    } catch (err) {
      if (err instanceof ApiError) {
        setAssistError(err.message);
        if (err.code === 'GEMINI_KEY_MISSING') setShowKeyModal(true);
      } else {
        setAssistError('Failed to run Google ADK Novel Assistant.');
      }
    } finally {
      setAssisting(false);
    }
  };

  // Explicit user-approved insertion into chapter editor
  const handleApproveAppend = () => {
    if (!editor || !aiProposal?.text.trim()) return;
    const htmlChunk = textToHtmlParagraphs(aiProposal.text.trim());
    const endPos = editor.state.doc.content.size;
    editor.chain().focus().insertContentAt(endPos, htmlChunk).run();
    setAiProposal(null);
  };

  const handleApproveReplaceSelection = () => {
    if (!editor || !aiProposal?.text.trim()) return;
    const htmlChunk = textToHtmlParagraphs(aiProposal.text.trim());
    editor.chain().focus().insertContent(htmlChunk).run();
    setAiProposal(null);
  };

  const liveWordCount = useMemo(() => {
    if (editor) {
      return editor.storage.characterCount?.words?.() ?? 0;
    }
    return activeChapter?.word_count ?? 0;
  }, [editor, chapterContent, activeChapter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-950 text-slate-200">
        <WorkspaceNavbar />
        <div className="flex h-[70vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        </div>
      </div>
    );
  }

  if (pageError || !project) {
    return (
      <div className="min-h-screen bg-navy-950 text-slate-200">
        <WorkspaceNavbar />
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <p className="text-rose-300">{pageError || 'Novel project not found.'}</p>
          <Link
            to="/dashboard"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-navy-950 text-slate-100">
      <WorkspaceNavbar />

      {/* Top Novel Studio Action Bar */}
      <div className="border-b border-white/10 bg-navy-900/70 px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              title="Back to Dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-white sm:text-base">{project.title}</h1>
                {project.genre && (
                  <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-medium text-violet-200">
                    {project.genre}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {chapters.length} chapters · Persistent Continuous Novel Space
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Autosave Status Indicator */}
            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-navy-950/70 px-3 py-1.5 text-xs">
              {saveStatus === 'saving' && (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-violet-400" />
                  <span className="text-violet-200">Autosaving...</span>
                </>
              )}
              {saveStatus === 'saved' && (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">
                    Saved{lastSavedAt ? ` · ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                  </span>
                </>
              )}
              {saveStatus === 'unsaved' && (
                <>
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-amber-200">Unsaved changes</span>
                </>
              )}
              {saveStatus === 'error' && (
                <button
                  type="button"
                  onClick={() => void persistChapter(false)}
                  className="flex items-center gap-1 text-rose-300 hover:text-rose-200"
                  title={saveErrorDetail}
                >
                  <AlertCircle className="h-3.5 w-3.5" /> Save failed · Retry
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowVersionsDrawer(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <History className="h-3.5 w-3.5 text-sky-400" /> Version History ({versions.length})
            </button>

            <button
              type="button"
              onClick={() => void persistChapter(true, `Manual checkpoint (${liveWordCount} words)`)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <Save className="h-3.5 w-3.5" /> Save Checkpoint
            </button>
          </div>
        </div>
      </div>

      {/* THREE-PANEL WRITING INTERFACE */}
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANEL: Project Name, Chapter List, Character Profiles, Story Outline, Add Chapter */}
        <aside className="border-b border-white/10 bg-navy-900/35 p-4 lg:col-span-3 lg:border-r lg:border-b-0">
          <div className="mb-3 grid grid-cols-3 rounded-xl border border-white/10 bg-navy-950/70 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setLeftTab('chapters')}
              className={`rounded-lg py-1.5 transition-colors ${
                leftTab === 'chapters' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Chapters
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('characters')}
              className={`rounded-lg py-1.5 transition-colors ${
                leftTab === 'characters' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Characters
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('outline')}
              className={`rounded-lg py-1.5 transition-colors ${
                leftTab === 'outline' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Outline
            </button>
          </div>

          {leftTab === 'chapters' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Chapters ({chapters.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNewChapterTitle(`Chapter ${chapters.length + 1}: `);
                    setShowAddChapterModal(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600/20 border border-violet-500/40 px-2.5 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-600/35"
                >
                  <FilePlus2 className="h-3.5 w-3.5" /> Add Chapter
                </button>
              </div>

              <div className="space-y-1.5">
                {chapters.map((ch) => {
                  const isActive = ch.id === activeChapterId;
                  return (
                    <div
                      key={ch.id}
                      className={`group flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        isActive
                          ? 'border-violet-500/50 bg-violet-600/20 text-white'
                          : 'border-white/5 bg-navy-950/50 text-slate-300 hover:border-white/15 hover:bg-white/5'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSelectChapter(ch.id)}
                        className="flex-1 text-left"
                      >
                        <div className="line-clamp-1 text-xs font-semibold">{ch.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          Ch {ch.chapter_number} · {ch.word_count} words
                        </div>
                      </button>
                      {chapters.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteChapter(ch.id, ch.title)}
                          className="ml-2 rounded p-1 text-slate-500 opacity-0 group-hover:opacity-100 hover:text-rose-300"
                          title="Delete Chapter"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {leftTab === 'characters' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Users className="h-3.5 w-3.5" /> Character Profiles
                </span>
                <button
                  type="button"
                  onClick={() => openCharacterModal()}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600/20 border border-violet-500/40 px-2.5 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-600/35"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Add
                </button>
              </div>

              {(project.characters || []).length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-4 text-xs text-slate-400">
                  Add characters so Google ADK preserves their voices, traits, and arcs across every chapter.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(project.characters || []).map((c) => (
                    <div key={c.id} className="rounded-xl border border-white/10 bg-navy-950/60 p-3 text-xs">
                      <div className="flex items-start justify-between">
                        <button
                          type="button"
                          onClick={() => openCharacterModal(c)}
                          className="text-left font-semibold text-white hover:text-violet-300"
                        >
                          {c.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCharacter(c.id)}
                          className="text-slate-500 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {c.role && <div className="text-[11px] text-violet-300">{c.role}</div>}
                      {c.traits && <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{c.traits}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {leftTab === 'outline' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
                  <BookOpen className="h-3.5 w-3.5" /> Story Outline &amp; AI Context
                </span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">Story Outline</label>
                <textarea
                  rows={7}
                  value={outlineDraft}
                  onChange={(e) => setOutlineDraft(e.target.value)}
                  placeholder="Act I, Act II, key turning points, climax..."
                  className="mt-1 w-full rounded-xl border border-white/10 bg-navy-950 p-2.5 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400">POV</label>
                  <input
                    value={povDraft}
                    onChange={(e) => setPovDraft(e.target.value)}
                    placeholder="3rd limited"
                    className="mt-1 w-full rounded-lg border border-white/10 bg-navy-950 px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400">Tone</label>
                  <input
                    value={toneDraft}
                    onChange={(e) => setToneDraft(e.target.value)}
                    placeholder="Atmospheric"
                    className="mt-1 w-full rounded-lg border border-white/10 bg-navy-950 px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">World / Setting Rules</label>
                <input
                  value={settingDraft}
                  onChange={(e) => setSettingDraft(e.target.value)}
                  placeholder="Time period, rules, key locations..."
                  className="mt-1 w-full rounded-lg border border-white/10 bg-navy-950 px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleSaveOutlineAndContext()}
                disabled={savingContext}
                className="w-full rounded-xl bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                {savingContext ? 'Saving Context...' : 'Save Outline & Context'}
              </button>
              {contextSavedMsg && <p className="text-center text-[11px] text-emerald-300">{contextSavedMsg}</p>}
            </div>
          )}
        </aside>

        {/* CENTER PANEL: Chapter Title, Rich Text Editor, Word Count, Autosave, Save, Version History */}
        <section className="flex flex-col border-b border-white/10 bg-navy-950 lg:col-span-6 lg:border-r lg:border-b-0">
          {/* Calm Rich Text Formatting Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-navy-900/40 px-4 py-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleBold().run()}
                className={`rounded-lg p-1.5 text-slate-300 hover:bg-white/10 ${
                  editor?.isActive('bold') ? 'bg-violet-600/30 text-white' : ''
                }`}
                title="Bold"
              >
                <Bold className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleItalic().run()}
                className={`rounded-lg p-1.5 text-slate-300 hover:bg-white/10 ${
                  editor?.isActive('italic') ? 'bg-violet-600/30 text-white' : ''
                }`}
                title="Italic"
              >
                <Italic className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                className={`rounded-lg p-1.5 text-slate-300 hover:bg-white/10 ${
                  editor?.isActive('heading', { level: 2 }) ? 'bg-violet-600/30 text-white' : ''
                }`}
                title="Section Heading"
              >
                <Heading2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
                className={`rounded-lg p-1.5 text-slate-300 hover:bg-white/10 ${
                  editor?.isActive('heading', { level: 3 }) ? 'bg-violet-600/30 text-white' : ''
                }`}
                title="Subheading"
              >
                <Heading3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleBlockquote().run()}
                className={`rounded-lg p-1.5 text-slate-300 hover:bg-white/10 ${
                  editor?.isActive('blockquote') ? 'bg-violet-600/30 text-white' : ''
                }`}
                title="Blockquote"
              >
                <Quote className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
                className={`rounded-lg p-1.5 text-slate-300 hover:bg-white/10 ${
                  editor?.isActive('bulletList') ? 'bg-violet-600/30 text-white' : ''
                }`}
                title="Bullet List"
              >
                <List className="h-4 w-4" />
              </button>
              <span className="mx-1 h-4 w-px bg-white/10" />
              <button
                type="button"
                onClick={() => editor?.chain().focus().undo().run()}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
                title="Undo"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().redo().run()}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
                title="Redo"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>

            <div className="text-xs font-mono text-slate-400">{liveWordCount.toLocaleString()} words</div>
          </div>

          {/* Chapter Title & Tiptap Manuscript Surface */}
          <div className="mx-auto w-full max-w-3xl flex-1 px-6 py-7 sm:px-10">
            <input
              type="text"
              value={chapterTitle}
              onChange={(e) => {
                setChapterTitle(e.target.value);
                latestTitleRef.current = e.target.value;
                if (!suppressDirtyRef.current) setSaveStatus('unsaved');
              }}
              placeholder="Chapter Title"
              className="mb-6 w-full border-b border-white/10 bg-transparent pb-3 text-2xl font-bold tracking-tight text-white placeholder-slate-600 focus:border-violet-500 focus:outline-none sm:text-3xl"
            />

            <div className="novel-editor">
              <EditorContent editor={editor} />
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: AI Writing Assistant & Agent Activity */}
        <aside className="bg-navy-900/35 p-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
              <Bot className="h-4 w-4" /> AI Writing Assistant
            </h2>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              Google ADK
            </span>
          </div>

          {/* Continuous Writing Context Summary */}
          <div className="mt-3 rounded-xl border border-white/10 bg-navy-950/70 p-3 text-[11px] text-slate-300">
            <div className="font-semibold text-white">Continuous Context Loaded</div>
            <div className="mt-1 text-slate-400">
              • {Math.max(0, (activeChapter?.chapter_number || 1) - 1)} prior chapter(s)
              <br />• {(project.characters || []).length} character profile(s)
              <br />• {project.story_outline ? 'Story outline active' : 'No outline yet'}
            </div>
          </div>

          {/* Optional Direction / Selection */}
          <div className="mt-3 space-y-2.5">
            {selectedEditorText && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-[11px] text-sky-200">
                <div className="flex items-center justify-between font-semibold">
                  <span>Selected Passage ({selectedEditorText.length} chars)</span>
                  <button
                    type="button"
                    onClick={() => setSelectedEditorText('')}
                    className="text-sky-300 hover:text-white"
                  >
                    Clear
                  </button>
                </div>
                <p className="mt-1 line-clamp-2 text-sky-100/80">“{selectedEditorText}”</p>
              </div>
            )}

            <textarea
              rows={2}
              value={assistInstruction}
              onChange={(e) => setAssistInstruction(e.target.value)}
              placeholder="Optional direction (e.g. Reveal Mara's hidden key, deepen tension)..."
              className="w-full rounded-xl border border-white/10 bg-navy-950 p-2.5 text-xs text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
            <input
              type="text"
              value={assistTone}
              onChange={(e) => setAssistTone(e.target.value)}
              placeholder="Optional tone shift (e.g. Suspenseful)"
              className="w-full rounded-xl border border-white/10 bg-navy-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {/* 4 Required Assistant Action Buttons */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={assisting}
              onClick={() => void handleRunNovelAssist('continue_story')}
              className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" /> Continue Story
            </button>
            <button
              type="button"
              disabled={assisting}
              onClick={() => void handleRunNovelAssist('improve_paragraph')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:bg-white/10 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5 text-emerald-300" /> Improve Paragraph
            </button>
            <button
              type="button"
              disabled={assisting}
              onClick={() => void handleRunNovelAssist('generate_dialogue')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:bg-white/10 disabled:opacity-50"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-sky-300" /> Generate Dialogue
            </button>
            <button
              type="button"
              disabled={assisting}
              onClick={() => void handleRunNovelAssist('rewrite_scene')}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5 text-amber-300" /> Rewrite Scene
            </button>
          </div>

          {assisting && (
            <div className="mt-4 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 text-center text-xs text-violet-200">
              Google ADK agents reading chapter continuity &amp; drafting...
            </div>
          )}

          {assistError && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <p>{assistError}</p>
              <button
                type="button"
                onClick={() => setShowKeyModal(true)}
                className="mt-2 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                Configure Gemini Key
              </button>
            </div>
          )}

          {/* Approval-Required Proposal Preview (NEVER overwrites chapter automatically) */}
          {aiProposal && (
            <div className="mt-4 rounded-2xl border border-violet-500/40 bg-navy-950/90 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                  Proposed Output (Review First)
                </span>
                <button
                  type="button"
                  onClick={() => setAiProposal(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <textarea
                rows={8}
                value={aiProposal.text}
                onChange={(e) => setAiProposal({ ...aiProposal, text: e.target.value })}
                className="mt-2 w-full rounded-xl border border-white/10 bg-navy-900 p-2.5 font-serif text-sm leading-relaxed text-slate-100 focus:border-violet-500 focus:outline-none"
              />

              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleApproveAppend}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                >
                  <Check className="h-3.5 w-3.5" /> Append to Chapter
                </button>
                <button
                  type="button"
                  onClick={handleApproveReplaceSelection}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                >
                  Insert / Replace Selection
                </button>
              </div>

              {/* Trace for this proposal */}
              <div className="mt-3 border-t border-white/10 pt-2.5 space-y-1.5">
                {aiProposal.trace.map((t) => (
                  <div key={t.agent_name} className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="text-violet-200">{t.agent_name}</span>
                    <span>{t.duration_ms}ms</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Project Agent Activity */}
          <div className="mt-5 border-t border-white/10 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Agent Activity</h3>
            <div className="mt-2.5 space-y-2 max-h-56 overflow-y-auto pr-1">
              {projectAgentActivity.length === 0 ? (
                <p className="text-[11px] text-slate-500">No agent runs recorded for this novel yet.</p>
              ) : (
                projectAgentActivity.slice(0, 8).map((act) => (
                  <div key={act.id} className="rounded-lg border border-white/10 bg-navy-950/60 p-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-violet-200">{act.agent_name}</span>
                      <span className="text-emerald-300">{act.duration_ms}ms</span>
                    </div>
                    <div className="text-slate-400">{act.workflow}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* ADD CHAPTER MODAL */}
      {showAddChapterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">Add New Chapter</h2>
              <button type="button" onClick={() => setShowAddChapterModal(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateChapter} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Chapter Title</label>
                <input
                  type="text"
                  required
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  placeholder={`Chapter ${chapters.length + 1}: ...`}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddChapterModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Plus className="h-3.5 w-3.5" /> Create Chapter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CHARACTER PROFILE MODAL */}
      {showCharModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">Character Profile</h2>
              <button type="button" onClick={() => setShowCharModal(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCharacter} className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-slate-300">Name</label>
                  <input
                    required
                    value={charForm.name}
                    onChange={(e) => setCharForm({ ...charForm, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-navy-950 px-3 py-2 text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300">Role</label>
                  <input
                    value={charForm.role}
                    onChange={(e) => setCharForm({ ...charForm, role: e.target.value })}
                    placeholder="Protagonist, Antagonist..."
                    className="mt-1 w-full rounded-xl border border-white/15 bg-navy-950 px-3 py-2 text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-300">Traits</label>
                <input
                  value={charForm.traits}
                  onChange={(e) => setCharForm({ ...charForm, traits: e.target.value })}
                  placeholder="Observant, stubborn, dry humor..."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-navy-950 px-3 py-2 text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-300">Backstory</label>
                <textarea
                  rows={2}
                  value={charForm.backstory}
                  onChange={(e) => setCharForm({ ...charForm, backstory: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-navy-950 px-3 py-2 text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-300">Character Arc</label>
                <input
                  value={charForm.arc}
                  onChange={(e) => setCharForm({ ...charForm, arc: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-navy-950 px-3 py-2 text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-300">Voice &amp; Dialogue Notes</label>
                <input
                  value={charForm.voice_notes}
                  onChange={(e) => setCharForm({ ...charForm, voice_notes: e.target.value })}
                  placeholder="Short clipped sentences, nautical idioms..."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-navy-950 px-3 py-2 text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCharModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-500"
                >
                  Save Character
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VERSION HISTORY DRAWER */}
      {showVersionsDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-lg flex-col border-l border-white/15 bg-navy-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white">Chapter Version History</h2>
                <p className="text-xs text-slate-400">{activeChapter?.title}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowVersionsDrawer(false);
                  setPreviewVersion(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
              {versions.length === 0 ? (
                <p className="text-xs text-slate-400">No saved checkpoints yet. Click "Save Checkpoint" to create one.</p>
              ) : (
                versions.map((ver) => (
                  <div key={ver.id} className="rounded-2xl border border-white/10 bg-navy-950/75 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-violet-300">Version {ver.version_number}</span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(ver.created_at).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1 font-medium text-white">{ver.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {ver.word_count} words · {ver.change_note || 'Checkpoint'}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewVersion(previewVersion?.id === ver.id ? null : ver)}
                        className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10"
                      >
                        {previewVersion?.id === ver.id ? 'Hide Preview' : 'Preview'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRestoreVersion(ver)}
                        className="inline-flex items-center gap-1 rounded-lg bg-violet-600/25 border border-violet-500/40 px-2.5 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-600/40"
                      >
                        <RotateCcw className="h-3 w-3" /> Restore
                      </button>
                    </div>
                    {previewVersion?.id === ver.id && (
                      <div
                        className="mt-3 max-h-44 overflow-y-auto rounded-xl border border-white/10 bg-navy-900 p-3 font-serif text-xs leading-relaxed text-slate-300"
                        dangerouslySetInnerHTML={{ __html: ver.content || '<p><em>Empty draft</em></p>' }}
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <GeminiKeyModal open={showKeyModal} onClose={() => setShowKeyModal(false)} />
    </div>
  );
}
