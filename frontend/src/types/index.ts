export type CategoryType =
  | 'novel_writing'
  | 'script_writing'
  | 'video_prompt'
  | 'writing_improver';

export type NovelActionType =
  | 'continue_story'
  | 'improve_paragraph'
  | 'generate_dialogue'
  | 'rewrite_scene';

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
  bio: string;
  preferences: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface CharacterProfile {
  id: string;
  name: string;
  role: string;
  traits: string;
  backstory: string;
  arc: string;
  voice_notes: string;
}

export interface SavedDraft {
  id: string;
  title: string;
  category: CategoryType;
  content: string;
  created_at: string;
}

export interface Project {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: CategoryType;
  genre: string;
  story_outline: string;
  characters: CharacterProfile[];
  ai_context: Record<string, string>;
  saved_drafts: SavedDraft[];
  last_opened_at: string;
  created_at: string;
  updated_at: string;
  chapter_count?: number;
  total_words?: number;
  latest_chapter?: Chapter | null;
}

export interface Chapter {
  id: string;
  project_id: string;
  user_id: string;
  chapter_number: number;
  title: string;
  content: string;
  plain_text: string;
  summary: string;
  word_count: number;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ChapterVersion {
  id: string;
  chapter_id: string;
  project_id: string;
  version_number: number;
  title: string;
  content: string;
  word_count: number;
  change_note: string;
  created_at: string;
}

export interface AgentTraceItem {
  agent_name: string;
  role: string;
  status: string;
  duration_ms: number;
  summary: string;
  output_preview: string;
}

export interface WritingHistoryItem {
  id: string;
  user_id: string;
  project_id: string | null;
  chapter_id: string | null;
  category: CategoryType;
  action: string;
  prompt: string;
  input_params: Record<string, string>;
  output_text: string;
  agent_trace: AgentTraceItem[];
  saved_to_project: boolean;
  created_at: string;
}

export interface AgentActivityItem {
  id: string;
  project_id: string | null;
  agent_name: string;
  workflow: string;
  category: string;
  status: string;
  duration_ms: number;
  details: string;
  created_at: string;
}

export interface DashboardData {
  user: User;
  stats: {
    total_projects: number;
    novel_projects: number;
    total_chapters: number;
    total_words: number;
    agent_runs: number;
  };
  recent_projects: Project[];
  continue_writing: {
    project: Project;
    chapter: Chapter | null;
  } | null;
  writing_history: WritingHistoryItem[];
  agent_activity: AgentActivityItem[];
}

export const CATEGORY_META: Record<
  CategoryType,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  novel_writing: {
    label: 'Novel Writing',
    shortLabel: 'Novel',
    description: 'Long-form chapters, deep character continuity & literary prose',
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/30',
  },
  script_writing: {
    label: 'Script Writing',
    shortLabel: 'Script',
    description: 'Screenplays, dramatic beats, sluglines & subtext dialogue',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  },
  video_prompt: {
    label: 'AI Video Prompt Generator',
    shortLabel: 'Video Prompt',
    description: 'Cinematography, lens motion & Veo/Sora/Runway prompt engineering',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  },
  writing_improver: {
    label: 'Writing Improver',
    shortLabel: 'Improver',
    description: 'Editorial diagnostics, line editing & cadence elevation',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  },
};
