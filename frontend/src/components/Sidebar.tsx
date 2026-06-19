import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Server, Globe, LogOut, ChevronRight, Cloud, Network, AlertCircle } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../contexts/AuthContext';
import { useEnvironment } from '../contexts/EnvironmentContext';

const nav = [
  { to: '/',             label: 'Visão Geral',         icon: LayoutDashboard, end: true },
  { to: '/vms',          label: 'Virtual Machines',    icon: Server },
  { to: '/environments', label: 'Ambientes',           icon: Globe },
];

export function Sidebar() {
  const { user, logout } = useAuth();
  const { activeEnvironment } = useEnvironment();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const initials = user?.name
    .split(' ')
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase() ?? 'A';

  const shortSub = activeEnvironment
    ? `${activeEnvironment.subscription_id.slice(0, 8)}…`
    : null;

  return (
    <aside className="w-60 flex-shrink-0 bg-az-950 border-r border-az-600 flex flex-col h-screen">

      {/* Logo */}
      <div className="px-4 py-5 border-b border-az-600">
        <div className="flex items-center gap-3">
          <div className="relative w-10 h-10 flex-shrink-0 flex items-center justify-center">
            <div className="absolute inset-0 rounded-xl"
              style={{
                background: 'linear-gradient(135deg, rgba(0,120,212,0.3) 0%, rgba(50,108,229,0.1) 100%)',
                border: '1px solid rgba(0,120,212,0.45)',
                transform: 'rotate(6deg)',
              }} />
            <div className="absolute inset-0 rounded-xl"
              style={{ border: '1px solid rgba(0,120,212,0.15)', transform: 'rotate(12deg)' }} />
            <div className="relative z-10 flex flex-col items-center">
              <Cloud className="w-5 h-5 text-[#0078D4]" strokeWidth={1.5} />
              <Network className="w-2.5 h-2.5 text-white/40 -mt-0.5" strokeWidth={2.5} />
            </div>
          </div>
          <div className="leading-none">
            <p className="text-white font-black text-sm tracking-tight">AZURE</p>
            <p className="text-[9px] font-bold tracking-[0.3em] uppercase mt-0.5" style={{ color: '#0078D4' }}>
              MANAGER
            </p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <p className="px-3 mb-3 text-[9px] font-bold text-az-300 uppercase tracking-widest">Navegação</p>
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 group border',
                isActive
                  ? 'text-white border-[#0078D4]/25 font-medium'
                  : 'text-slate-400 hover:text-white border-transparent hover:border-az-600',
              )
            }
            style={({ isActive }) => isActive ? { background: 'rgba(0,120,212,0.12)' } : undefined}
          >
            {({ isActive }) => (
              <>
                <Icon className={clsx(
                  'w-4 h-4 flex-shrink-0 transition-colors',
                  isActive ? 'text-[#0078D4]' : 'text-az-300 group-hover:text-slate-300',
                )} />
                <span className="flex-1 text-[13px]">{label}</span>
                {isActive && <ChevronRight className="w-3.5 h-3.5 text-[#0078D4]/60 flex-shrink-0" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-az-600">
        {/* Active environment */}
        <NavLink to="/environments"
          className="block px-4 py-3 border-b border-az-600/40 hover:bg-white/[0.02] transition-colors">
          {activeEnvironment ? (
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-white font-semibold truncate">{activeEnvironment.display_name}</p>
                <p className="text-[9px] text-az-300 font-mono">{shortSub}</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <AlertCircle className="w-3 h-3 text-amber-400 flex-shrink-0" />
              <span className="text-[10px] text-amber-300 font-mono">sem ambiente</span>
            </div>
          )}
        </NavLink>

        {/* User row */}
        <div className="px-3 py-3 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-[11px]"
            style={{ background: 'rgba(0,120,212,0.2)', border: '1px solid rgba(0,120,212,0.4)', color: '#0078D4' }}>
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-white truncate leading-tight">{user?.name ?? 'Usuário'}</p>
            <p className="text-[10px] text-az-200 truncate mt-0.5 font-mono">{user?.role ?? 'Admin'}</p>
          </div>
          <button onClick={handleLogout} className="btn-ghost p-1.5 flex-shrink-0" title="Sair">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
