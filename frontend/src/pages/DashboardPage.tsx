import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  Clock,
  Edit3,
  FolderPlus,
  History,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { WorkspaceNavbar } from '../components/WorkspaceNavbar';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import { CATEGORY_META, CategoryType, DashboardData, Project } from '../types';

export function DashboardPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create project modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<CategoryType>('novel_writing');
  const [newGenre, setNewGenre] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newOutline, setNewOutline] = useState('');
  const [initialChapterTitle, setInitialChapterTitle] = useState('Chapter 1: Opening');
  const [creating, setCreating] = useState(false);

  // Profile edit modal
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileBio, setProfileBio] = useState(user?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardData>('/api/dashboard');
      setData(res);
      setProfileName(res.user.name);
      setProfileBio(res.user.bio || '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const res = await apiRequest<{ project: Project }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          genre: newGenre.trim(),
          description: newDescription.trim(),
          story_outline: newOutline.trim(),
          create_initial_chapter: newCategory === 'novel_writing',
          initial_chapter_title: initialChapterTitle.trim() || 'Chapter 1: Opening',
        }),
      });
      setShowCreateModal(false);
      setNewTitle('');
      setNewGenre('');
      setNewDescription('');
      setNewOutline('');
      if (res.project.category === 'novel_writing') {
        navigate(`/novel/${res.project.id}`);
      } else {
        navigate(`/workspace?category=${res.project.category}&projectId=${res.project.id}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create project.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProject = async (projectId: string, title: string) => {
    if (!window.confirm(`Delete "${title}" and all its saved chapters/history?`)) return;
    try {
      await apiRequest(`/api/projects/${projectId}`, { method: 'DELETE' });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete project.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: DashboardData['user'] }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: profileName.trim(), bio: profileBio.trim() }),
      });
      setUser(res.user);
      setShowProfileModal(false);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const openProject = (project: Project) => {
    if (project.category === 'novel_writing') {
      navigate(`/novel/${project.id}`);
    } else {
      navigate(`/workspace?category=${project.category}&projectId=${project.id}`);
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      <WorkspaceNavbar />

      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        {/* Welcome Banner */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="hero-gradient relative overflow-hidden rounded-3xl border border-white/10 p-6 sm:p-8"
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200">
                <Sparkles className="h-3.5 w-3.5" /> Personal Creative Studio
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                Welcome back, {data?.user.name || user?.name}
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-300">
                Jump into My Workspace to collaborate with Google ADK agents, or resume a continuous multi-chapter
                novel right where you left off.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/workspace"
                className="btn-cta-animated inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
              >
                <Sparkles className="h-4 w-4" /> My Workspace
              </Link>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/15 transition-colors"
              >
                <FolderPlus className="h-4 w-4 text-violet-300" /> Create New Project
              </button>
            </div>
          </div>

          {/* Stats Strip */}
          {data && (
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Projects', value: data.stats.total_projects },
                { label: 'Novel Projects', value: data.stats.novel_projects },
                { label: 'Chapters', value: data.stats.total_chapters },
                { label: 'Total Words', value: data.stats.total_words.toLocaleString() },
                { label: 'ADK Runs', value: data.stats.agent_runs },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl border border-white/10 bg-navy-950/60 px-4 py-3">
                  <div className="text-xs text-slate-400">{stat.label}</div>
                  <div className="mt-1 text-xl font-bold text-white">{stat.value}</div>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        {error && (
          <div className="mt-6 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-48 animate-pulse rounded-2xl border border-white/10 bg-navy-900/60" />
            ))}
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            {/* LEFT 8 COLS: Continue Writing + Recent Projects + Writing History */}
            <div className="space-y-8 lg:col-span-8">
              {/* Continue Writing + My Workspace Quick Launch */}
              <div className="grid gap-6 md:grid-cols-2">
                <div className="glass-card rounded-2xl p-6">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                      <BookOpen className="h-4 w-4" /> Continue Writing
                    </span>
                    {data?.continue_writing?.project && (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          CATEGORY_META[data.continue_writing.project.category].badgeClass
                        }`}
                      >
                        {CATEGORY_META[data.continue_writing.project.category].shortLabel}
                      </span>
                    )}
                  </div>

                  {data?.continue_writing?.project ? (
                    <>
                      <h2 className="mt-3 text-xl font-bold text-white">
                        {data.continue_writing.project.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">
                        {data.continue_writing.chapter
                          ? `Latest: ${data.continue_writing.chapter.title} (${data.continue_writing.chapter.word_count} words)`
                          : data.continue_writing.project.description || 'Ready to continue writing'}
                      </p>
                      <button
                        type="button"
                        onClick={() => openProject(data.continue_writing!.project)}
                        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
                      >
                        Resume Writing <ArrowRight className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <div className="mt-4">
                      <p className="text-sm text-slate-400">
                        You don’t have any active projects yet. Start a long-term novel or open My Workspace.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowCreateModal(true)}
                        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
                      >
                        <Plus className="h-4 w-4" /> Start First Project
                      </button>
                    </div>
                  )}
                </div>

                {/* My Workspace Launcher */}
                <div className="glass-card rounded-2xl p-6">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
                    <Sparkles className="h-4 w-4" /> My Workspace
                  </div>
                  <h2 className="mt-3 text-xl font-bold text-white">ChatGPT-Style Multi-Agent Studio</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Choose a category at the top and run specialized Google ADK workflows.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {(Object.keys(CATEGORY_META) as CategoryType[]).map((cat) => (
                      <Link
                        key={cat}
                        to={`/workspace?category=${cat}`}
                        className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:bg-violet-500/15 transition-colors"
                      >
                        {CATEGORY_META[cat].shortLabel}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent Projects */}
              <section>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                    <Layers className="h-5 w-5 text-violet-400" /> Recent Projects
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" /> New Project
                  </button>
                </div>

                {data && data.recent_projects.length > 0 ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {data.recent_projects.map((proj) => (
                      <div
                        key={proj.id}
                        className="glass-card flex flex-col justify-between rounded-2xl p-5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                                CATEGORY_META[proj.category].badgeClass
                              }`}
                            >
                              {CATEGORY_META[proj.category].label}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteProject(proj.id, proj.title)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                              title="Delete project"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <h3 className="mt-3 text-base font-bold text-white">{proj.title}</h3>
                          {proj.genre && <p className="text-xs text-violet-300 mt-0.5">{proj.genre}</p>}
                          <p className="mt-2 line-clamp-2 text-xs text-slate-400">
                            {proj.description || 'No description added yet.'}
                          </p>
                        </div>

                        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3">
                          <div className="flex items-center gap-3 text-xs text-slate-400">
                            {proj.category === 'novel_writing' ? (
                              <>
                                <span>{proj.chapter_count || 0} chapters</span>
                                <span>{(proj.total_words || 0).toLocaleString()} words</span>
                              </>
                            ) : (
                              <span>{(proj.saved_drafts || []).length} saved drafts</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openProject(proj)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 hover:text-white"
                          >
                            Open <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-navy-900/40 p-10 text-center">
                    <p className="text-sm text-slate-400">
                      No projects created yet. Create a Novel Project or start in My Workspace!
                    </p>
                  </div>
                )}
              </section>

              {/* Writing History */}
              <section className="glass-panel rounded-2xl p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                  <History className="h-5 w-5 text-sky-400" /> Writing History
                </h2>
                <div className="mt-4 space-y-3">
                  {data && data.writing_history.length > 0 ? (
                    data.writing_history.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-white/10 bg-navy-950/60 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                CATEGORY_META[item.category]?.badgeClass || 'bg-white/10 text-slate-300'
                              }`}
                            >
                              {CATEGORY_META[item.category]?.shortLabel || item.category}
                            </span>
                            <span className="text-xs font-medium text-slate-200">{item.action}</span>
                          </div>
                          <span className="flex items-center gap-1 text-[11px] text-slate-500">
                            <Clock className="h-3 w-3" />
                            {new Date(item.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-1 text-xs text-slate-300">Prompt: {item.prompt}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.output_text}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">
                      Your generated drafts and novel continuations will appear here.
                    </p>
                  )}
                </div>
              </section>
            </div>

            {/* RIGHT 4 COLS: User Profile + Agent Activity */}
            <div className="space-y-8 lg:col-span-4">
              {/* User Profile Card */}
              <section className="glass-panel rounded-2xl p-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-lg font-bold text-white">
                      {(data?.user.name || user?.name || 'A').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white">{data?.user.name || user?.name}</h2>
                      <p className="text-xs text-slate-400">{data?.user.email || user?.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowProfileModal(true)}
                    className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
                    title="Edit Profile"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-slate-300">
                  {data?.user.bio || 'Add a writer bio or stylistic preference in your profile.'}
                </p>
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-navy-950/60 px-3 py-2 text-xs text-slate-400">
                  <UserIcon className="h-3.5 w-3.5 text-violet-400" />
                  <span>Private workspace · Scoped to your account</span>
                </div>
              </section>

              {/* Agent Activity Feed */}
              <section className="glass-panel rounded-2xl p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                  <Activity className="h-5 w-5 text-emerald-400" /> Agent Activity
                </h2>
                <p className="mt-1 text-xs text-slate-400">Recent Google ADK agent executions</p>

                <div className="mt-4 space-y-3">
                  {data && data.agent_activity.length > 0 ? (
                    data.agent_activity.slice(0, 8).map((act) => (
                      <div
                        key={act.id}
                        className="rounded-xl border border-white/10 bg-navy-950/60 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-semibold text-violet-200">
                            <Bot className="h-3.5 w-3.5 text-violet-400" /> {act.agent_name}
                          </span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                            {act.duration_ms}ms
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">{act.workflow}</div>
                        {act.details && <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{act.details}</p>}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">
                      No ADK agent runs yet. Run a workflow in My Workspace or Novel Studio.
                    </p>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* CREATE NEW PROJECT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h2 className="text-lg font-bold text-white">Create New Project</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Project Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as CategoryType)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {(Object.keys(CATEGORY_META) as CategoryType[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">Project Title</label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. The Glass Meridian"
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Genre / Style</label>
                  <input
                    type="text"
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    placeholder="e.g. Sci-Fi Noir"
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Description</label>
                <textarea
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Short premise or project goals..."
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>

              {newCategory === 'novel_writing' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300">Initial Story Outline</label>
                    <textarea
                      rows={3}
                      value={newOutline}
                      onChange={(e) => setNewOutline(e.target.value)}
                      placeholder="Key story acts, world rules, or overarching conflict..."
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300">First Chapter Title</label>
                    <input
                      type="text"
                      value={initialChapterTitle}
                      onChange={(e) => setInitialChapterTitle(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-cta-animated rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {creating ? 'Creating...' : newCategory === 'novel_writing' ? 'Create & Open Novel Studio' : 'Create & Open Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* USER PROFILE MODAL */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h2 className="text-lg font-bold text-white">Edit Writer Profile</h2>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Display Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Bio &amp; Writing Style</label>
                <textarea
                  rows={3}
                  value={profileBio}
                  onChange={(e) => setProfileBio(e.target.value)}
                  placeholder="Tell your studio about your genres or preferred prose style..."
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-navy-950 px-3.5 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
