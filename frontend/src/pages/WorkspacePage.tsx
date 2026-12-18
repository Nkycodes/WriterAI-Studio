import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  FolderOpen,
  Paperclip,
  Save,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { GeminiKeyModal } from '../components/GeminiKeyModal';
import { WorkspaceNavbar } from '../components/WorkspaceNavbar';
import { apiRequest, ApiError } from '../lib/api';
import { AgentTraceItem, CATEGORY_META, CategoryType, Project } from '../types';

const VALID_CATEGORIES: CategoryType[] = [
  'novel_writing',
  'script_writing',
  'video_prompt',
  'writing_improver',
];

export function WorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const paramCat = searchParams.get('category') as CategoryType | null;
  const initialCategory: CategoryType =
    paramCat && VALID_CATEGORIES.includes(paramCat) ? paramCat : 'novel_writing';

  const [category, setCategory] = useState<CategoryType>(initialCategory);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(searchParams.get('projectId') || '');

  // Dynamic category parameters
  const [genre, setGenre] = useState('Literary Fiction');
  const [tone, setTone] = useState('Atmospheric & Immersive');
  const [pov, setPov] = useState('Third-person limited');
  const [wordTarget, setWordTarget] = useState('600-900 words');
  const [scriptFormat, setScriptFormat] = useState('Feature Film Screenplay');
  const [sceneLength, setSceneLength] = useState('2-3 minutes');
  const [videoPlatform, setVideoPlatform] = useState('Google Veo / Sora');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [visualStyle, setVisualStyle] = useState('Photorealistic Cinema');
  const [videoDuration, setVideoDuration] = useState('8 seconds');
  const [improvementGoal, setImprovementGoal] = useState('Clarity, Flow & Impact');
  const [audience, setAudience] = useState('General intelligent reader');

  // Prompt & Attachment
  const [prompt, setPrompt] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentText, setAttachmentText] = useState<string | null>(null);

  // Run output & trace
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [showKeyPrompt, setShowKeyPrompt] = useState(false);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [workflowName, setWorkflowName] = useState('');
  const [outputText, setOutputText] = useState('');
  const [agentTrace, setAgentTrace] = useState<AgentTraceItem[]>([]);
  const [traceExpanded, setTraceExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  // Save to project modal
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');
  const [saveTargetProjectId, setSaveTargetProjectId] = useState('');
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [saveAsChapter, setSaveAsChapter] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    apiRequest<{ projects: Project[] }>('/api/projects')
      .then((res) => setProjects(res.projects))
      .catch(() => {});
  }, []);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const handleCategoryChange = (nextCat: CategoryType) => {
    setCategory(nextCat);
    setCategoryMenuOpen(false);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('category', nextCat);
      return next;
    });
  };

  const handleProjectChange = (pid: string) => {
    setSelectedProjectId(pid);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (pid) next.set('projectId', pid);
      else next.delete('projectId');
      return next;
    });
  };

  const supportsAttachment = category !== 'video_prompt';

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setAttachmentName(file.name);
      setAttachmentText(text.slice(0, 12000));
    } catch {
      setError('Could not read attached file. Please attach a plain text or markdown file.');
    } finally {
      e.target.value = '';
    }
  };

  const buildInputParams = (): Record<string, string> => {
    if (category === 'novel_writing') {
      return { genre, tone, pov, word_target: wordTarget };
    }
    if (category === 'script_writing') {
      return { format: scriptFormat, scene_length: sceneLength, tone };
    }
    if (category === 'video_prompt') {
      return { platform: videoPlatform, aspect_ratio: aspectRatio, visual_style: visualStyle, duration: videoDuration };
    }
    return { improvement_goal: improvementGoal, audience, tone };
  };

  const handleRun = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim() || running) return;
    setRunning(true);
    setError('');
    setSavedNotice('');

    try {
      const res = await apiRequest<{
        history_id: string;
        workflow: string;
        output_text: string;
        agent_trace: AgentTraceItem[];
      }>('/api/workspace/run', {
        method: 'POST',
        body: JSON.stringify({
          category,
          prompt: prompt.trim(),
          project_id: selectedProjectId || null,
          input_params: buildInputParams(),
          attachment_name: attachmentName,
          attachment_text: attachmentText,
        }),
      });
      setHistoryId(res.history_id);
      setWorkflowName(res.workflow);
      setOutputText(res.output_text);
      setAgentTrace(res.agent_trace);
      setTraceExpanded(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.code === 'GEMINI_KEY_MISSING') {
          setShowKeyPrompt(true);
        }
      } else {
        setError('Failed to execute Google ADK workflow.');
      }
    } finally {
      setRunning(false);
    }
  };

  const openSaveModal = () => {
    setSaveTargetProjectId(selectedProjectId || '');
    setSaveTitle(prompt.trim().slice(0, 48) || `${CATEGORY_META[category].shortLabel} Draft`);
    setNewProjectTitle('');
    setSaveAsChapter(category === 'novel_writing');
    setShowSaveModal(true);
  };

  const handleSaveToProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outputText.trim()) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ project: Project; chapter?: { id: string } | null }>('/api/workspace/save-to-project', {
        method: 'POST',
        body: JSON.stringify({
          history_id: historyId,
          project_id: saveTargetProjectId || null,
          new_project_title: saveTargetProjectId ? null : newProjectTitle.trim() || saveTitle.trim(),
          category,
          title: saveTitle.trim(),
          content: outputText,
          save_as_chapter: category === 'novel_writing' && saveAsChapter,
        }),
      });
      setShowSaveModal(false);
      setSavedNotice(`Saved to "${res.project.title}"`);
      setSelectedProjectId(res.project.id);
      // Refresh projects dropdown
      const list = await apiRequest<{ projects: Project[] }>('/api/projects');
      setProjects(list.projects);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save to project.');
    } finally {
      setSaving(false);
    }
  };

  const copyOutput = () => {
    if (!outputText) return;
    void navigator.clipboard.writeText(outputText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex min-h-screen flex-col bg-navy-950 text-slate-100">
      <WorkspaceNavbar />

      {/* Top ChatGPT-style Selector Bar */}
      <div className="border-b border-white/10 bg-navy-900/50 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          {/* Category Selector (Model-selector style) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setCategoryMenuOpen((o) => !o)}
              className="inline-flex items-center gap-2.5 rounded-xl border border-white/15 bg-navy-950/90 px-4 py-2 text-sm font-semibold text-white hover:border-violet-500/50 transition-colors"
            >
              <Sparkles className="h-4 w-4 text-violet-400" />
              <span>{CATEGORY_META[category].label}</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>

            {categoryMenuOpen && (
              <div className="absolute left-0 mt-2 w-80 rounded-2xl border border-white/15 bg-navy-900 p-2 shadow-2xl z-30">
                {VALID_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`flex w-full flex-col rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                      cat === category ? 'bg-violet-600/25 border border-violet-500/40' : 'hover:bg-white/5'
                    }`}
                  >
                    <span className="text-sm font-semibold text-white">{CATEGORY_META[cat].label}</span>
                    <span className="mt-0.5 text-xs text-slate-400">{CATEGORY_META[cat].description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Project Dropdown + Open Novel Studio Shortcut */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-navy-950/90 px-3 py-1.5">
              <FolderOpen className="h-4 w-4 text-slate-400" />
              <select
                value={selectedProjectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                aria-label="Select Project"
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none max-w-[200px]"
              >
                <option value="" className="bg-navy-950">
                  Scratchpad (No Project)
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-navy-950">
                    {p.title} ({CATEGORY_META[p.category].shortLabel})
                  </option>
                ))}
              </select>
            </div>

            {selectedProject?.category === 'novel_writing' && (
              <button
                type="button"
                onClick={() => navigate(`/novel/${selectedProject.id}`)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-600/20 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-600/35"
              >
                <BookOpen className="h-3.5 w-3.5" /> Open 3-Panel Novel Studio
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Distraction-Free Centered Column */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-6 sm:px-6">
        {/* Dynamic Category Input Parameters */}
        <section className="rounded-2xl border border-white/10 bg-navy-900/55 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">
              {CATEGORY_META[category].label} Parameters
            </span>
            <span className="text-[11px] text-slate-400">{CATEGORY_META[category].description}</span>
          </div>

          {category === 'novel_writing' && (
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Genre"
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
              <input
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder="Tone"
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
              <select
                value={pov}
                onChange={(e) => setPov(e.target.value)}
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="Third-person limited">Third-person limited</option>
                <option value="First-person">First-person</option>
                <option value="Third-person omniscient">Third-person omniscient</option>
              </select>
              <select
                value={wordTarget}
                onChange={(e) => setWordTarget(e.target.value)}
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="400-600 words">400-600 words</option>
                <option value="600-900 words">600-900 words</option>
                <option value="900-1300 words">900-1300 words</option>
              </select>
            </div>
          )}

          {category === 'script_writing' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={scriptFormat}
                onChange={(e) => setScriptFormat(e.target.value)}
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="Feature Film Screenplay">Feature Film Screenplay</option>
                <option value="TV Drama Episode">TV Drama Episode</option>
                <option value="Short Film">Short Film</option>
                <option value="Stage Play">Stage Play</option>
              </select>
              <select
                value={sceneLength}
                onChange={(e) => setSceneLength(e.target.value)}
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="1-2 minutes">1-2 minutes</option>
                <option value="2-3 minutes">2-3 minutes</option>
                <option value="4-6 minutes">4-6 minutes</option>
              </select>
              <input
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder="Tone (e.g. Tense thriller)"
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
          )}

          {category === 'video_prompt' && (
            <div className="grid gap-3 sm:grid-cols-4">
              <select
                value={videoPlatform}
                onChange={(e) => setVideoPlatform(e.target.value)}
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="Google Veo / Sora">Google Veo / Sora</option>
                <option value="Runway Gen-3">Runway Gen-3</option>
                <option value="Kling AI">Kling AI</option>
              </select>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="16:9">16:9 Widescreen</option>
                <option value="21:9">21:9 Anamorphic</option>
                <option value="9:16">9:16 Vertical</option>
                <option value="1:1">1:1 Square</option>
              </select>
              <input
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                placeholder="Visual style"
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
              <input
                value={videoDuration}
                onChange={(e) => setVideoDuration(e.target.value)}
                placeholder="Duration (e.g. 8 seconds)"
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
          )}

          {category === 'writing_improver' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={improvementGoal}
                onChange={(e) => setImprovementGoal(e.target.value)}
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="Clarity, Flow & Impact">Clarity, Flow &amp; Impact</option>
                <option value="Literary Prose Polish">Literary Prose Polish</option>
                <option value="Conciseness & Tight Pacing">Conciseness &amp; Tight Pacing</option>
                <option value="Executive & Persuasive Tone">Executive &amp; Persuasive Tone</option>
              </select>
              <input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="Target Audience"
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
              <input
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder="Voice / Tone"
                className="rounded-xl border border-white/10 bg-navy-950 px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
          )}
        </section>

        {/* Output & Agent Execution Trace Area */}
        <section className="my-6 flex-1 space-y-4">
          {error && (
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowKeyPrompt(true)}
                className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                Configure Key
              </button>
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>{savedNotice}</span>
            </div>
          )}

          {running && (
            <div className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-6 text-center">
              <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
              <p className="mt-3 text-sm font-medium text-violet-200">
                Google ADK multi-agent pipeline collaborating...
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Planning beats → Drafting output → Verifying continuity &amp; polish
              </p>
            </div>
          )}

          {!running && !outputText && (
            <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-navy-900/30 p-8 text-center">
              <Bot className="h-9 w-9 text-violet-400/80" />
              <h2 className="mt-3 text-base font-semibold text-white">
                Ready for {CATEGORY_META[category].label}
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Enter your prompt below to invoke the Google ADK multi-agent team. Your final output is fully
                editable and can be saved directly into any project.
              </p>
            </div>
          )}

          {/* Agent Execution Trace */}
          {agentTrace.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-navy-900/70 p-4">
              <button
                type="button"
                onClick={() => setTraceExpanded((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <Bot className="h-4 w-4" /> Agent Execution Trace — {workflowName} ({agentTrace.length} Agents)
                </span>
                {traceExpanded ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {traceExpanded && (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {agentTrace.map((t, idx) => (
                    <div
                      key={`${t.agent_name}-${idx}`}
                      className="rounded-xl border border-white/10 bg-navy-950/75 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{t.agent_name}</span>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                          {t.duration_ms}ms
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-violet-300">{t.role}</div>
                      <p className="mt-2 line-clamp-3 text-[11px] text-slate-400">{t.output_preview || t.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Editable AI-Generated Response */}
          {outputText && (
            <div className="rounded-2xl border border-white/15 bg-navy-900/80 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Editable Final Output
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copyOutput}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                  >
                    <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={openSaveModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    <Save className="h-3.5 w-3.5" /> Save to Project
                  </button>
                </div>
              </div>
              <textarea
                rows={13}
                value={outputText}
                onChange={(e) => setOutputText(e.target.value)}
                className="w-full resize-y rounded-xl border border-white/10 bg-navy-950/90 p-4 font-serif text-base leading-relaxed text-slate-100 focus:border-violet-500 focus:outline-none"
              />
            </div>
          )}
        </section>

        {/* Bottom Chat-Style Prompt Input */}
        <form
          onSubmit={handleRun}
          className="sticky bottom-4 rounded-2xl border border-white/15 bg-navy-900/95 p-3 shadow-2xl backdrop-blur-xl"
        >
          {attachmentName && (
            <div className="mb-2 flex items-center justify-between rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs text-violet-200">
              <span className="flex items-center gap-1.5 truncate">
                <FileText className="h-3.5 w-3.5" /> Attached: {attachmentName}
              </span>
              <button
                type="button"
                onClick={() => {
                  setAttachmentName(null);
                  setAttachmentText(null);
                }}
                className="text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            {supportsAttachment && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={handleFileAttach}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach reference notes or draft (.txt, .md)"
                  className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-slate-300 hover:border-violet-400/50 hover:text-white transition-colors"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
              </>
            )}

            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleRun();
                }
              }}
              placeholder={
                category === 'novel_writing'
                  ? 'Describe the scene, chapter beat, or conflict to draft...'
                  : category === 'script_writing'
                    ? 'Describe the scene location, characters, and dramatic turn...'
                    : category === 'video_prompt'
                      ? 'Describe the shot concept, subject, environment, and mood...'
                      : 'Paste or describe the writing passage you want improved...'
              }
              className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-white placeholder-slate-500 focus:outline-none"
            />

            <button
              type="submit"
              disabled={running || !prompt.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 transition-colors"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </main>

      {/* SAVE TO PROJECT MODAL */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h2 className="text-lg font-bold text-white">Save Output to Project</h2>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveToProject} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Target Project</label>
                <select
                  value={saveTargetProjectId}
                  onChange={(e) => setSaveTargetProjectId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="">+ Create New Project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({CATEGORY_META[p.category].shortLabel})
                    </option>
                  ))}
                </select>
              </div>

              {!saveTargetProjectId && (
                <div>
                  <label className="block text-xs font-medium text-slate-300">New Project Name</label>
                  <input
                    type="text"
                    required
                    value={newProjectTitle}
                    onChange={(e) => setNewProjectTitle(e.target.value)}
                    placeholder="My New Project"
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  {category === 'novel_writing' && saveAsChapter ? 'Chapter Title' : 'Draft Title'}
                </label>
                <input
                  type="text"
                  required
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              {category === 'novel_writing' && (
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={saveAsChapter}
                    onChange={(e) => setSaveAsChapter(e.target.checked)}
                    className="rounded border-white/20 bg-navy-950 text-violet-600"
                  />
                  Save directly as a separate chapter in Supabase
                </label>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSaveModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  {saving ? 'Saving...' : 'Save to Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GeminiKeyModal open={showKeyPrompt} onClose={() => setShowKeyPrompt(false)} />
    </div>
  );
}
