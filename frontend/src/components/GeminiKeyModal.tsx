import { useEffect, useState } from 'react';
import { Bot, Database, Server, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface HealthStatus {
  status: string;
  node_env?: string;
  supabase_configured: boolean;
  adk_service_reachable?: boolean;
  adk_service_configured?: boolean;
}

export function GeminiKeyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    apiRequest<HealthStatus>('/api/health')
      .then(setHealth)
      .catch(() => setHealth(null))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-violet-400" />
            <h2 className="text-lg font-semibold text-white">Service &amp; AI Engine Status</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-navy-950/60 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-300">
              <Server className="h-4 w-4 text-violet-400" /> Node.js API Backend
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-200">
              {loading ? 'Checking...' : health?.status === 'ok' ? `Online (${health.node_env || 'dev'})` : 'Unreachable'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-300">
              <Database className="h-4 w-4 text-sky-400" /> Supabase Persistence
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                health?.supabase_configured
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {health?.supabase_configured ? 'Configured' : 'Missing backend/.env config'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-300">
              <Bot className="h-4 w-4 text-emerald-400" /> Python Google ADK Service
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                health?.adk_service_reachable && health?.adk_service_configured
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {health?.adk_service_reachable
                ? health.adk_service_configured
                  ? 'Connected & Validated'
                  : 'Reached (Check adk-service/.env)'
                : 'Offline'}
            </span>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-400">
          For security, your Gemini API key (<code className="text-violet-300">GOOGLE_API_KEY</code>) and Supabase
          service-role credentials are isolated strictly on trusted backend services and never stored in or
          transmitted from the browser.
        </p>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
