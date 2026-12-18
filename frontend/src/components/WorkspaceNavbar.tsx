import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, KeyRound, LayoutDashboard, LogOut, Sparkles, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';
import { GeminiKeyModal } from './GeminiKeyModal';

export function WorkspaceNavbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [showKeyModal, setShowKeyModal] = useState(false);

  const navItem = (to: string, label: string, icon: React.ReactNode) => {
    const active = location.pathname.startsWith(to);
    return (
      <Link
        to={to}
        className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
          active
            ? 'bg-violet-600/25 text-violet-200 border border-violet-500/40'
            : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
        }`}
      >
        {icon}
        <span className="hidden sm:inline">{label}</span>
      </Link>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-950/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <BrandLogo to="/dashboard" size="sm" />
            <nav className="flex items-center gap-1.5" aria-label="Workspace Navigation">
              {navItem('/dashboard', 'Dashboard', <LayoutDashboard className="h-4 w-4" />)}
              {navItem('/workspace', 'My Workspace', <Sparkles className="h-4 w-4" />)}
              {location.pathname.startsWith('/novel/') &&
                navItem(location.pathname, 'Novel Studio', <BookOpen className="h-4 w-4" />)}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowKeyModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-violet-500/40 hover:text-white transition-colors"
              title="ADK & Database Status / Gemini API Key"
            >
              <KeyRound className="h-3.5 w-3.5 text-violet-400" />
              <span className="hidden md:inline">AI Engine</span>
            </button>

            {user && (
              <div className="hidden md:flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">
                <UserIcon className="h-3.5 w-3.5 text-violet-400" />
                <span className="max-w-[140px] truncate font-medium text-slate-200">{user.name}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <GeminiKeyModal open={showKeyModal} onClose={() => setShowKeyModal(false)} />
    </>
  );
}
