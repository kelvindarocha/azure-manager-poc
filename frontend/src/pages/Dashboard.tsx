import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Loader2, CheckCircle2, XCircle, AlertCircle, PowerOff,
  Server, MapPin, Cpu, RefreshCw, ArrowUpRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../api/client';
import { useEnvironment } from '../contexts/EnvironmentContext';
import { locationLabel } from '../types';
import toast from 'react-hot-toast';

export function Dashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { activeEnvironment } = useEnvironment();
  const envId = activeEnvironment?.id ?? '';

  const { data: stats } = useQuery({
    queryKey: ['stats', envId],
    queryFn: () => api.getStats(envId),
    enabled: !!envId,
    refetchInterval: 20_000,
  });

  const { data: vms = [], isLoading } = useQuery({
    queryKey: ['vms', envId],
    queryFn: () => api.listVMs(envId),
    enabled: !!envId,
    refetchInterval: 10_000,
  });

  const syncMutation = useMutation({
    mutationFn: () => api.syncVMs(envId),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['vms', envId] });
      qc.invalidateQueries({ queryKey: ['stats', envId] });
      toast.success(data.message);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Erro ao sincronizar com Azure');
    },
  });

  const recent = vms.slice(0, 8);
  const healthPct = stats && stats.total > 0 ? Math.round((stats.running / stats.total) * 100) : 0;

  return (
    <div className="p-6 max-w-screen-xl mx-auto space-y-5">

      {/* Page title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-white">Visão Geral</h1>
          <p className="text-xs text-az-200 mt-0.5 font-mono">
            {activeEnvironment?.display_name} · {activeEnvironment?.subscription_id.slice(0, 16)}…
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="btn-ghost flex items-center gap-1.5 text-xs"
            title="Sincronizar VMs da Azure"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncMutation.isPending ? 'animate-spin text-[#0078D4]' : ''}`} />
            Sincronizar
          </button>
          <div className="flex items-center gap-2 text-[10px] font-mono text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { icon: CheckCircle2, label: 'Em execução', value: stats?.running   ?? '—', color: '#10b981', bg: 'rgba(16,185,129,0.08)',  border: 'rgba(16,185,129,0.2)'  },
          { icon: PowerOff,     label: 'Paradas',     value: stats?.stopped   ?? '—', color: '#64748b', bg: 'rgba(100,116,139,0.08)', border: 'rgba(100,116,139,0.2)' },
          { icon: XCircle,      label: 'Desalocadas', value: stats?.deallocated ?? '—', color: '#475569', bg: 'rgba(71,85,105,0.08)',  border: 'rgba(71,85,105,0.2)'  },
          { icon: AlertCircle,  label: 'Com erro',    value: stats?.error     ?? '—', color: '#ef4444', bg: 'rgba(239,68,68,0.08)',   border: 'rgba(239,68,68,0.2)'  },
        ].map(({ icon: Icon, label, value, color, bg, border }) => (
          <div key={label} className="rounded-xl p-4 flex items-start gap-3"
            style={{ background: bg, border: `1px solid ${border}` }}>
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
              style={{ background: `${color}20` }}>
              <Icon className="w-4 h-4" style={{ color }} />
            </div>
            <div>
              <p className="text-2xl font-black font-mono leading-none" style={{ color }}>{value}</p>
              <p className="text-[11px] text-slate-500 mt-1">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Health strip */}
      <div className="panel px-5 py-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5 text-[#0078D4]" />
            <span className="text-[10px] font-bold text-az-200 uppercase tracking-widest">Saúde da Subscription</span>
          </div>
          <span className="text-sm font-bold font-mono"
            style={{ color: healthPct >= 80 ? '#10b981' : healthPct >= 50 ? '#f59e0b' : '#ef4444' }}>
            {healthPct}%
          </span>
        </div>
        <div className="h-2 rounded-full overflow-hidden flex gap-px" style={{ background: '#0A1120' }}>
          {stats && stats.total > 0 ? (
            <>
              <div className="h-full bg-emerald-500 rounded-full transition-all duration-700"
                style={{ width: `${(stats.running / stats.total) * 100}%` }} />
              <div className="h-full bg-slate-500 transition-all duration-700"
                style={{ width: `${(stats.stopped / stats.total) * 100}%` }} />
              <div className="h-full bg-red-500 transition-all duration-700"
                style={{ width: `${(stats.error / stats.total) * 100}%` }} />
            </>
          ) : (
            <div className="h-full w-full" style={{ background: '#1A2D47' }} />
          )}
        </div>
        <div className="flex items-center gap-4 mt-2 text-[10px] font-mono text-az-200">
          <span><span className="text-emerald-400">{stats?.running ?? 0}</span> rodando</span>
          <span><span className="text-slate-400">{stats?.stopped ?? 0}</span> paradas</span>
          <span><span className="text-red-400">{stats?.error ?? 0}</span> erro</span>
          <span className="ml-auto text-az-300">total: <span className="text-white">{stats?.total ?? 0}</span></span>
        </div>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* Recent VMs */}
        <div className="xl:col-span-2 panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5"
            style={{ borderBottom: '1px solid #1A2D47' }}>
            <span className="text-[10px] font-bold text-az-200 uppercase tracking-widest">VMs recentes</span>
            <button
              onClick={() => navigate('/vms')}
              className="flex items-center gap-1 text-[11px] font-medium transition-colors"
              style={{ color: '#0078D4' }}
              onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = '#2B88D8')}
              onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = '#0078D4')}
            >
              Ver todas <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-14 gap-2 text-az-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-xs font-mono">carregando…</span>
            </div>
          ) : recent.length === 0 ? (
            <div className="py-14 text-center">
              <Server className="w-8 h-8 text-az-400 mx-auto mb-3" />
              <p className="text-az-300 text-xs font-mono">// nenhuma VM encontrada</p>
              <p className="text-az-400 text-[11px] mt-1">Crie uma VM ou sincronize da Azure</p>
            </div>
          ) : (
            <div>
              {recent.map(vm => (
                <div
                  key={vm.id}
                  onClick={() => navigate(`/vms/${vm.id}`)}
                  className="flex items-center gap-4 px-5 py-3.5 cursor-pointer transition-all duration-100 group"
                  style={{ borderBottom: '1px solid rgba(26,45,71,0.4)' }}
                  onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(0,120,212,0.04)')}
                  onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = '')}
                >
                  <StatusBadge status={vm.status} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate group-hover:text-[#2B88D8] transition-colors">
                      {vm.name}
                    </p>
                    <p className="text-[11px] font-mono text-az-200 truncate mt-0.5">{vm.resource_group}</p>
                  </div>
                  <div className="hidden md:flex items-center gap-4 flex-shrink-0 text-[11px] font-mono text-az-300">
                    <span>{locationLabel(vm.location).split(' ')[0]}</span>
                    <span>{vm.vm_size.replace('Standard_', '')}</span>
                    {vm.public_ip && <span className="text-slate-400">{vm.public_ip}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {/* Distribution by OS */}
          <div className="panel px-5 py-4 space-y-3">
            <div className="flex items-center gap-2">
              <Server className="w-3.5 h-3.5 text-[#0078D4]" />
              <p className="text-[10px] font-bold text-az-200 uppercase tracking-widest">Distribuição</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Linux',   value: vms.filter(v => v.os_type === 'Linux').length,   color: '#f59e0b' },
                { label: 'Windows', value: vms.filter(v => v.os_type === 'Windows').length, color: '#0078D4' },
              ].map(({ label, value, color }) => (
                <div key={label} className="rounded-lg px-3 py-2.5" style={{ background: '#0A1120', border: '1px solid #1A2D47' }}>
                  <p className="text-[10px] text-az-200 uppercase tracking-widest">{label}</p>
                  <p className="text-xl font-black font-mono mt-1" style={{ color }}>{value}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Total VMs', value: stats?.total ?? vms.length, color: '#0078D4' },
                { label: 'Subscription', value: activeEnvironment?.subscription_id.slice(0, 8) + '…', color: '#326CE5' },
              ].map(({ label, value, color }) => (
                <div key={label} className="rounded-lg px-3 py-2.5" style={{ background: '#0A1120', border: '1px solid #1A2D47' }}>
                  <p className="text-[10px] text-az-200 uppercase tracking-widest">{label}</p>
                  <p className="text-sm font-black font-mono mt-1 truncate" style={{ color }}>{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* VMs by region */}
          <div className="panel px-5 py-4">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-3.5 h-3.5 text-[#0078D4]" />
              <p className="text-[10px] font-bold text-az-200 uppercase tracking-widest">Por região</p>
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {vms.length === 0 ? (
                <p className="text-az-300 text-xs font-mono">// nenhuma VM</p>
              ) : (
                Object.entries(
                  vms.reduce<Record<string, number>>((acc, vm) => {
                    acc[vm.location] = (acc[vm.location] ?? 0) + 1;
                    return acc;
                  }, {})
                ).map(([loc, count]) => (
                  <div key={loc} className="flex items-center justify-between text-xs px-2 py-1.5 rounded-lg"
                    onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)')}
                    onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = '')}>
                    <span className="font-mono text-slate-400">{locationLabel(loc)}</span>
                    <span className="text-white font-bold font-mono">{count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
