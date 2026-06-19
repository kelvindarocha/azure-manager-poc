import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, RefreshCw, Bell } from 'lucide-react';
import { CreateVMModal } from './CreateVMModal';
import { api } from '../api/client';
import { useEnvironment } from '../contexts/EnvironmentContext';

export function TopNav() {
  const { activeEnvironment } = useEnvironment();
  const envId = activeEnvironment?.id ?? '';
  const [showCreate, setShowCreate] = useState(false);

  const { data: stats, refetch, isFetching } = useQuery({
    queryKey: ['stats', envId],
    queryFn: () => api.getStats(envId),
    enabled: !!envId,
    refetchInterval: 20_000,
  });

  const chips = stats
    ? [
        { label: 'running',     value: stats.running,     color: '#10b981' },
        { label: 'stopped',     value: stats.stopped,     color: '#64748b' },
        { label: 'deallocated', value: stats.deallocated, color: '#475569' },
        { label: 'error',       value: stats.error,       color: '#ef4444' },
      ]
    : [];

  return (
    <>
      <header
        className="h-14 flex items-center px-5 gap-4 flex-shrink-0 sticky top-0 z-40"
        style={{
          background: 'rgba(8,14,28,0.85)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid #1A2D47',
        }}
      >
        <div className="flex-1 flex items-center gap-3">
          {chips.length > 0 && (
            <div
              className="hidden md:flex items-center gap-0 rounded-lg overflow-hidden"
              style={{ background: '#0D1627', border: '1px solid #1A2D47' }}
            >
              {chips.map((c, i) => (
                <span
                  key={c.label}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-mono"
                  style={{ borderRight: i < chips.length - 1 ? '1px solid #1A2D47' : 'none' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: c.color }} />
                  <span className="font-bold text-white">{c.value}</span>
                  <span className="text-az-200">{c.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button onClick={() => refetch()} className="btn-ghost" title="Atualizar dados">
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#0078D4]' : ''}`} />
          </button>
          <button className="btn-ghost relative" title="Notificações">
            <Bell className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-5 bg-az-600 mx-1" />
          <button
            onClick={() => setShowCreate(true)}
            className="btn-primary text-xs py-1.5 px-3.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova VM
          </button>
        </div>
      </header>

      {showCreate && <CreateVMModal onClose={() => setShowCreate(false)} />}
    </>
  );
}
