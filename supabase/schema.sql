-- WriterAI Studio - Supabase PostgreSQL Schema & Row-Level Security (RLS)
-- Run this in your Supabase SQL Editor to provision all tables, indexes, and RLS policies.

create extension if not exists "pgcrypto";

-- 1. Users table (backed by backend JWT + bcrypt auth; never expose password_hash)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  password_hash text not null,
  avatar_url text,
  bio text not null default '',
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Password reset tokens (backend-only access)
create table if not exists public.password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  used boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_password_resets_user_id on public.password_resets(user_id);

-- 3. Projects (persistent across all 4 categories, including long-term novels)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null check (category in ('novel_writing', 'script_writing', 'video_prompt', 'writing_improver')),
  genre text not null default '',
  story_outline text not null default '',
  characters jsonb not null default '[]'::jsonb,
  ai_context jsonb not null default '{}'::jsonb,
  saved_drafts jsonb not null default '[]'::jsonb,
  last_opened_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_user_id on public.projects(user_id);
create index if not exists idx_projects_updated_at on public.projects(updated_at desc);

-- 4. Chapters (stored separately for Continuous Novel Project Space)
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  chapter_number integer not null default 1,
  title text not null,
  content text not null default '',
  plain_text text not null default '',
  summary text not null default '',
  word_count integer not null default 0,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_chapters_project_id on public.chapters(project_id, chapter_number);
create index if not exists idx_chapters_user_id on public.chapters(user_id);

-- 5. Chapter Versions (immutable version history snapshots)
create table if not exists public.chapter_versions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  version_number integer not null default 1,
  title text not null,
  content text not null,
  word_count integer not null default 0,
  change_note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_chapter_versions_chapter_id on public.chapter_versions(chapter_id, version_number desc);

-- 6. Writing History / Workspace Runs
create table if not exists public.writing_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  category text not null,
  action text not null default 'generate',
  prompt text not null,
  input_params jsonb not null default '{}'::jsonb,
  output_text text not null,
  agent_trace jsonb not null default '[]'::jsonb,
  saved_to_project boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_writing_history_user_id on public.writing_history(user_id, created_at desc);

-- 7. Agent Activity Log
create table if not exists public.agent_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  agent_name text not null,
  workflow text not null,
  category text not null,
  status text not null default 'completed',
  duration_ms integer not null default 0,
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_activity_user_id on public.agent_activity(user_id, created_at desc);

-- Enable Row-Level Security (RLS) on all tables
alter table public.users enable row level security;
alter table public.password_resets enable row level security;
alter table public.projects enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_versions enable row level security;
alter table public.writing_history enable row level security;
alter table public.agent_activity enable row level security;

-- Explicit per-user RLS policies (service_role backend bypasses RLS while enforcing user_id in API queries;
-- anon/authenticated direct client roles are strictly isolated to their own rows and blocked from password_resets)
drop policy if exists "users_self_select" on public.users;
create policy "users_self_select" on public.users
  for select to authenticated
  using (auth.uid() = id);

drop policy if exists "projects_owner_all" on public.projects;
create policy "projects_owner_all" on public.projects
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "chapters_owner_all" on public.chapters;
create policy "chapters_owner_all" on public.chapters
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "chapter_versions_owner_all" on public.chapter_versions;
create policy "chapter_versions_owner_all" on public.chapter_versions
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "writing_history_owner_all" on public.writing_history;
create policy "writing_history_owner_all" on public.writing_history
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "agent_activity_owner_all" on public.agent_activity;
create policy "agent_activity_owner_all" on public.agent_activity
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
