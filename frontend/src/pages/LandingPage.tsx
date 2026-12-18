import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Clapperboard,
  Film,
  GitBranch,
  History,
  Layers,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

const FEATURE_CARDS = [
  {
    title: 'Novel Writing',
    badge: 'Long-Term Projects',
    icon: <BookOpen className="h-6 w-6 text-violet-300" />,
    accent: 'from-violet-500/20 to-fuchsia-500/10',
    description:
      'Build multi-chapter novels with persistent character profiles, story outlines, version history, and continuous AI context that never loses the plot.',
  },
  {
    title: 'Script Writing',
    badge: 'Screenplay Format',
    icon: <Clapperboard className="h-6 w-6 text-sky-300" />,
    accent: 'from-sky-500/20 to-indigo-500/10',
    description:
      'Structure dramatic beats, sluglines, and subtext-rich dialogue across feature films, series episodes, and stage plays.',
  },
  {
    title: 'AI Video Prompt Generator',
    badge: 'Veo · Sora · Runway',
    icon: <Film className="h-6 w-6 text-amber-300" />,
    accent: 'from-amber-500/20 to-orange-500/10',
    description:
      'Translate raw story ideas into production-ready camera directions, lighting specs, timeline beats, and negative prompts.',
  },
  {
    title: 'Writing Improver',
    badge: 'Editorial Polish',
    icon: <Wand2 className="h-6 w-6 text-emerald-300" />,
    accent: 'from-emerald-500/20 to-teal-500/10',
    description:
      'Diagnose pacing bottlenecks, tighten prose cadence, and elevate voice while preserving your authentic authorial tone.',
  },
];

const AGENT_PIPELINE = [
  {
    step: '01',
    name: 'StoryArchitectAgent',
    role: 'Context & Continuity Planner',
    detail:
      'Reads your story outline, character arcs, previous chapters, and attached notes to map scene goals and canon constraints.',
  },
  {
    step: '02',
    name: 'ProseStylistAgent',
    role: 'Specialized Drafter',
    detail:
      'Generates vivid prose, screenplay beats, or cinematography prompts tailored to the category you selected in My Workspace.',
  },
  {
    step: '03',
    name: 'ContinuityEditorAgent',
    role: 'Editorial & Canon Verifier',
    detail:
      'Audits voice consistency, pacing, and transitions before presenting editable output you control—never overwriting saved work.',
  },
];

const BENEFITS = [
  {
    icon: <Layers className="h-5 w-5 text-violet-300" />,
    title: 'Persistent Projects, Not Ephemeral Chats',
    text: 'Every novel, chapter, character sheet, and draft lives permanently in Supabase—ready whenever you return.',
  },
  {
    icon: <History className="h-5 w-5 text-sky-300" />,
    title: 'Debounced Autosave & Version History',
    text: 'Write worry-free with automatic background saves, named checkpoints, and one-click version restore with automatic backups.',
  },
  {
    icon: <ShieldCheck className="h-5 w-5 text-emerald-300" />,
    title: 'Human-in-the-Loop Protection',
    text: 'AI suggestions appear in your side assistant panel so existing chapter prose is never overwritten without your approval.',
  },
  {
    icon: <GitBranch className="h-5 w-5 text-amber-300" />,
    title: 'Genuine Google ADK Orchestration',
    text: 'Inspect real agent execution traces, durations, and handoffs across every creative run.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [previewTab, setPreviewTab] = useState<'novel' | 'workspace'>('novel');

  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>('.scroll-reveal');
    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14 }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      {/* HERO SECTION with Absolute-Positioned Transparent Header */}
      <section className="hero-gradient relative flex min-h-screen flex-col justify-center overflow-hidden pt-24 pb-20">
        {/* Floating gradient orbs */}
        <div
          className="floating-orb-primary pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-violet-600/25 blur-[110px]"
          aria-hidden="true"
        />
        <div
          className="floating-orb-secondary pointer-events-none absolute top-1/3 -right-24 h-[28rem] w-[28rem] rounded-full bg-indigo-500/20 blur-[120px]"
          aria-hidden="true"
        />
        <div
          className="floating-orb-primary pointer-events-none absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-fuchsia-600/15 blur-[100px]"
          aria-hidden="true"
        />

        {/* Absolute-positioned transparent navigation header */}
        <header className="absolute top-0 left-0 right-0 z-30">
          <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-8">
            <BrandLogo to="/" />

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
              <a href="#preview" className="hover:text-white transition-colors">
                Product Preview
              </a>
              <a href="#features" className="hover:text-white transition-colors">
                Features
              </a>
              <a href="#workflow" className="hover:text-white transition-colors">
                Multi-Agent ADK
              </a>
              <a href="#benefits" className="hover:text-white transition-colors">
                Benefits
              </a>
            </nav>

            <div className="flex items-center gap-3">
              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white hover:bg-white/10 transition-colors"
                  >
                    Dashboard
                  </Link>
                  <Link
                    to="/workspace"
                    className="btn-cta-animated inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white"
                  >
                    Open Workspace <ArrowRight className="h-4 w-4" />
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/auth?mode=login"
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:border-white/30 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/auth?mode=register"
                    className="btn-cta-animated inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-700/30"
                  >
                    Get Started <ArrowRight className="h-4 w-4" />
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Hero Centerpiece */}
        <div className="relative z-10 mx-auto max-w-5xl px-4 text-center sm:px-8">
          <div className="reveal-up inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-violet-200 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-violet-300" />
            Powered by Google ADK &amp; Supabase Persistence
          </div>

          <h1 className="reveal-up reveal-delay-1 mt-7 text-4xl font-extrabold tracking-tight text-white sm:text-6xl lg:text-7xl lg:leading-[1.08]">
            Write Beyond Prompts with{' '}
            <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-sky-300 bg-clip-text text-transparent">
              WriterAI Studio
            </span>
          </h1>

          <p className="reveal-up reveal-delay-2 mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            A multi-agent creative writing platform built for authors, screenwriters, and visual directors.
            Craft continuous multi-chapter novels, format scripts, engineer AI video prompts, and polish every
            line—with persistent story memory.
          </p>

          <div className="reveal-up reveal-delay-3 mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={user ? '/workspace' : '/auth?mode=register'}
              className="btn-cta-animated inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base font-semibold text-white shadow-xl shadow-violet-700/35"
            >
              Get Started Free
              <ArrowRight className="h-5 w-5" />
            </Link>
            <a
              href="#preview"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-7 py-3.5 text-base font-medium text-slate-100 backdrop-blur-md hover:border-violet-400/40 hover:bg-white/10 transition-colors"
            >
              See Studio Preview
            </a>
          </div>

          <div className="reveal-up reveal-delay-3 mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-medium text-slate-400">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-violet-400" /> 3-Panel Continuous Novel Space
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-violet-400" /> 4 Dynamic AI Workflows
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-violet-400" /> Version History &amp; Autosave
            </span>
          </div>
        </div>
      </section>

      {/* PRODUCT PREVIEW SECTION */}
      <section id="preview" className="scroll-reveal relative mx-auto max-w-6xl px-4 py-24 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Product Preview</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Two Focused Environments. One Continuous Story.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
            Switch effortlessly between a distraction-free ChatGPT-style category workspace and a full three-panel
            novel manuscript studio.
          </p>

          <div className="mt-7 inline-flex rounded-xl border border-white/10 bg-navy-900/90 p-1">
            <button
              type="button"
              onClick={() => setPreviewTab('novel')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                previewTab === 'novel' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Continuous Novel Project Space
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('workspace')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                previewTab === 'workspace' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              My Workspace (4 Categories)
            </button>
          </div>
        </div>

        <motion.div
          key={previewTab}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="glass-panel mt-10 overflow-hidden rounded-3xl p-4 sm:p-6 shadow-2xl shadow-violet-950/50"
        >
          {/* Mock Window Chrome */}
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-rose-500/80" />
              <span className="h-3 w-3 rounded-full bg-amber-400/80" />
              <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
              <span className="ml-3 text-xs font-mono text-slate-400">
                {previewTab === 'novel'
                  ? 'writerai.studio/novel/the-glass-meridian'
                  : 'writerai.studio/workspace — Category: Novel Writing'}
              </span>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              Autosaved · Supabase Synced
            </span>
          </div>

          {previewTab === 'novel' ? (
            <div className="grid gap-4 lg:grid-cols-12">
              {/* Left Panel Preview */}
              <div className="rounded-2xl border border-white/10 bg-navy-950/70 p-4 lg:col-span-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                  The Glass Meridian
                </div>
                <p className="mt-1 text-xs text-slate-400">Steampunk Mystery · 3 Chapters</p>
                <div className="mt-4 space-y-2 text-xs">
                  <div className="rounded-lg bg-white/5 px-3 py-2 text-slate-300">Ch 1: Harbor of Brass</div>
                  <div className="rounded-lg bg-violet-600/25 border border-violet-500/40 px-3 py-2 text-white font-medium">
                    Ch 2: The Silent Compass
                  </div>
                  <div className="rounded-lg bg-white/5 px-3 py-2 text-slate-300">Ch 3: Beneath the Pier</div>
                </div>
                <div className="mt-5 border-t border-white/10 pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Loaded Characters
                  </div>
                  <div className="mt-2 space-y-1.5 text-xs text-slate-300">
                    <div>• Mara Vance (Navigator)</div>
                    <div>• Julian Rook (Horologist)</div>
                  </div>
                </div>
              </div>

              {/* Center Panel Preview */}
              <div className="rounded-2xl border border-white/10 bg-navy-950/90 p-5 lg:col-span-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="font-semibold text-white">Chapter 2: The Silent Compass</span>
                  <span className="text-xs text-slate-400">1,428 words · v4</span>
                </div>
                <div className="mt-4 space-y-3 font-serif text-base leading-relaxed text-slate-200">
                  <p>
                    Salt crusted the brass bezel of Mara’s chronometer as the fog rolled off the drydock. For the
                    first time in twelve winters, the needle refused north—trembling toward the sunken bell tower.
                  </p>
                  <p className="text-slate-300">
                    “Don’t tap the glass,” Julian warned from the stairwell, holding a lantern hooded in oiled silk.
                    “If the meridian has shifted again, every ship in the estuary is already off course.”
                  </p>
                </div>
              </div>

              {/* Right Panel Preview */}
              <div className="rounded-2xl border border-white/10 bg-navy-950/70 p-4 lg:col-span-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <Bot className="h-4 w-4" /> AI Assistant (ADK)
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 text-xs">
                  <div className="rounded-lg bg-violet-600/30 border border-violet-500/40 px-3 py-2 text-white font-medium">
                    Continue Story
                  </div>
                  <div className="rounded-lg bg-white/5 px-3 py-2 text-slate-300">Improve Paragraph</div>
                  <div className="rounded-lg bg-white/5 px-3 py-2 text-slate-300">Generate Dialogue</div>
                  <div className="rounded-lg bg-white/5 px-3 py-2 text-slate-300">Rewrite Scene</div>
                </div>
                <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
                  ✓ Context synced: Ch 1 summary, 2 characters, outline loaded.
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-navy-950/80 px-4 py-2.5 text-xs">
                <span className="rounded-lg bg-violet-600/25 px-3 py-1 font-semibold text-violet-200">
                  Category: AI Video Prompt Generator ▾
                </span>
                <span className="text-slate-400">Project: Nocturne Trailer</span>
              </div>
              <div className="rounded-2xl border border-white/10 bg-navy-950/80 p-4 text-sm text-slate-200">
                <div className="text-xs font-semibold text-violet-300 mb-2">
                  ADK Execution Trace (3 Agents · 1.4s)
                </div>
                <div className="space-y-1.5 text-xs text-slate-400">
                  <div>1. VisualConceptDirectorAgent → Rain-slicked obsidian rooftops, sodium vapor highlights</div>
                  <div>2. CameraMotionEngineerAgent → 35mm anamorphic dolly-in, 24fps, subtle handheld tremor</div>
                  <div>3. PromptSynthesizerAgent → Master generation prompt + beat timeline ready</div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </section>

      {/* FOUR FEATURE SHOWCASE CARDS */}
      <section id="features" className="scroll-reveal mx-auto max-w-6xl px-4 py-20 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Core Capabilities</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Four Specialized Writing Workflows
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
            Select a category in My Workspace and watch input parameters and Google ADK agent teams adapt
            instantly.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_CARDS.map((card) => (
            <div key={card.title} className="glass-card flex flex-col rounded-2xl p-6">
              <div
                className={`inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${card.accent} border border-white/10`}
              >
                {card.icon}
              </div>
              <span className="mt-4 inline-block w-fit rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                {card.badge}
              </span>
              <h3 className="mt-3 text-lg font-semibold text-white">{card.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{card.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* MULTI-AGENT WORKFLOW EXPLANATION */}
      <section id="workflow" className="scroll-reveal mx-auto max-w-6xl px-4 py-20 sm:px-8">
        <div className="glass-panel rounded-3xl p-8 sm:p-12">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
              Google ADK Architecture
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Multi-Agent Collaboration, Transparent at Every Step
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Instead of a single generic completion, WriterAI Studio orchestrates specialized Google ADK agents
              in sequence—sharing structured context from your projects and chapters.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {AGENT_PIPELINE.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-white/10 bg-navy-950/75 p-6 transition-colors hover:border-violet-500/40"
              >
                <span className="font-mono text-xs font-bold text-violet-400">STAGE {item.step}</span>
                <h3 className="mt-2 text-lg font-semibold text-white">{item.name}</h3>
                <p className="text-xs font-medium text-violet-300">{item.role}</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BENEFITS SECTION */}
      <section id="benefits" className="scroll-reveal mx-auto max-w-6xl px-4 py-20 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Built for Serious Craft</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Designed for Long-Term Creation
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
              From your first outline to Chapter 40, your manuscript stays organized, backed up, and uniquely yours.
            </p>
            <div className="mt-7">
              <Link
                to={user ? '/dashboard' : '/auth?mode=register'}
                className="btn-cta-animated inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white"
              >
                Launch Your Studio <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {BENEFITS.map((b) => (
              <div key={b.title} className="glass-card rounded-2xl p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                  {b.icon}
                </div>
                <h3 className="mt-3 text-base font-semibold text-white">{b.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{b.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 bg-navy-950/90 py-12">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-8">
          <BrandLogo to="/" size="sm" />
          <p className="text-xs text-slate-500">
            WriterAI Studio · Multi-Agent Writing Platform with Google ADK &amp; Supabase
          </p>
          <div className="flex items-center gap-5 text-xs text-slate-400">
            <Link to="/auth?mode=login" className="hover:text-white transition-colors">
              Sign In
            </Link>
            <Link to="/auth?mode=register" className="hover:text-white transition-colors">
              Get Started
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
