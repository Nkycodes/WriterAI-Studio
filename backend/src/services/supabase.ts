import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env.js';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    const env = getEnv();
    client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return client;
}

export function htmlToPlainText(content: string): string {
  if (!content) return '';
  const withNewlines = content
    .replace(/<(br|BR)\s*\/?>/g, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
  return withNewlines
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

export function countWords(content: string): number {
  const plain = htmlToPlainText(content);
  if (!plain) return 0;
  const matches = plain.match(/\b\w+(?:['’-]\w+)*\b/g);
  return matches ? matches.length : 0;
}
