import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, RotateCcw, Trash2, Play, Square,
  Server, MapPin, Cpu, Globe, Loader2, AlertTriangle, Info, Activity, HardDrive,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { StatusBadge } from '../components/StatusBadge';
import { LogViewer } from '../components/LogViewer';
import { api } from '../api/client';
import { useEnvironment } from '../contexts/EnvironmentContext';
import { locationLabel, vmSizeLabel } from '../types';

function fmtBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '—';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export function VMDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { activeEnvironment } = useEnvironment();
  const envId = activeEnvironment?.id ?? '';

  const { data: vm, isLoading, error } = useQuery({
    queryKey: ['vm', id],
    queryFn: () => api.getVM(id!),
    refetchInterval: 8_000,
    enabled: !!id,
  });

  const { data: metrics, isLoading: metricsLoading, refetch: refetchMetrics } = useQuery({
    queryKey: ['vm-metrics', id],
    queryFn: () => api.getVMMetrics(id!),
    enabled: !!id && vm?.status === 'running' && !!vm?.azure_vm_id,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const { data: metricsDebug, isFetching: debugFetching, refetch: runDebug } = useQuery({
    queryKey: ['vm-metrics-debug', id],
    queryFn: () => api.debugVMMetrics(id!),
    enabled: false,
    retry: false,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['vm', id] });
    qc.invalidateQueries({ queryKey: ['vms', envId] });
    qc.invalidateQueries({ queryKey: ['stats', envId] });
  };

  const amaM = useMutation({
    mutationFn: () => api.installAMA(id!),
    onSuccess: (data) => { toast.success(data.message); invalidate(); },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Erro ao instalar AMA');
    },
  });

  const fixDcrM = useMutation({
    mutationFn: () => api.fixDCR(id!),
    onSuccess: (data) => { toast.success(data.message); },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Erro ao corrigir DCR');
    },
  });

  const startM   = useMutation({ mutationFn: () => api.startVM(id!),   onSuccess: () => { toast.success('Iniciando…');    invalidate(); } });
  const stopM    = useMutation({ mutationFn: () => api.stopVM(id!),    onSuccess: () => { toast.success('Parando…');      invalidate(); } });
  const restartM = useMutation({ mutationFn: () => api.restartVM(id!), onSuccess: () => { toast.success('Reiniciando…'); invalidate(); } });
  const delM     = useMutation({
    mutationFn: () => api.deleteVM(id!),
    onSuccess: () => { toast.success('Removendo…'); navigate('/vms'); },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-72 gap-2 text-az-300">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span className="text-xs font-mono">carregando VM…</span>
      </div>
    );
  }

  if (error || !vm) {
    return (
      <div className="flex flex-col items-center justify-center h-72 gap-3">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)' }}>
          <AlertTriangle className="w-5 h-5 text-red-400" />
        </div>
        <p className="text-sm font-semibold text-white">VM não encontrada</p>
        <p className="text-xs text-az-200 font-mono">O recurso pode ter sido removido</p>
        <button onClick={() => navigate('/vms')} className="btn-primary text-xs py-1.5 mt-2">
          <ArrowLeft className="w-3.5 h-3.5" /> Voltar
        </button>
      </div>
    );
  }

  const isTransient  = ['creating', 'deleting', 'starting', 'stopping'].includes(vm.status);
  const existsInAzure = !!vm.azure_vm_id;
  const canStart     = existsInAzure && ['stopped', 'deallocated', 'error'].includes(vm.status);

  return (
    <div className="max-w-screen-xl mx-auto">
      {/* Resource header */}
      <div className="flex items-center gap-3 px-6 py-3.5"
        style={{ background: '#060B16', borderBottom: '1px solid #1A2D47' }}>
        <button onClick={() => navigate(-1)} className="btn-ghost flex-shrink-0" title="Voltar">
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-sm font-bold text-white">{vm.name}</h1>
              <StatusBadge status={vm.status} size="sm" />
            </div>
            <p className="text-[11px] font-mono text-az-200 mt-0.5">
              {vm.resource_group} · {locationLabel(vm.location)}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {canStart && (
            <button
              onClick={() => startM.mutate()}
              disabled={startM.isPending}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all disabled:opacity-50"
              style={{ color: '#10b981', border: '1px solid rgba(16,185,129,0.3)' }}
              onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(16,185,129,0.1)')}
              onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = '')}
            >
              <Play className="w-3.5 h-3.5" /> Iniciar
            </button>
          )}
          {vm.status === 'running' && (
            <>
              <button onClick={() => restartM.mutate()} disabled={restartM.isPending}
                className="btn-ghost disabled:opacity-50" title="Reiniciar">
                <RotateCcw className={`w-4 h-4 ${restartM.isPending ? 'animate-spin' : ''}`} />
              </button>
              <button onClick={() => stopM.mutate()} disabled={stopM.isPending}
                className="btn-ghost disabled:opacity-50" title="Desalocar">
                <Square className="w-4 h-4" />
              </button>
            </>
          )}
          <div className="w-px h-5 bg-az-600 mx-1" />
          <button
            onClick={() => { if (confirm(`Deletar "${vm.name}" permanentemente?`)) delM.mutate(); }}
            disabled={delM.isPending || isTransient}
            className="btn-danger disabled:opacity-50" title="Deletar VM">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-6 py-5 space-y-5">
        {/* Error + never provisioned warning */}
        {vm.status === 'error' && !existsInAzure && (
          <div className="flex items-start gap-3 rounded-xl px-4 py-3"
            style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }}>
            <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-400">VM não foi provisionada no Azure</p>
              <p className="text-xs text-az-200 mt-0.5">
                A criação falhou antes de chegar ao Azure. Delete este registro e crie a VM novamente.
              </p>
            </div>
          </div>
        )}

        {/* Info cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { icon: Server, label: 'Tamanho',    value: vm.vm_size.replace('Standard_', ''), accent: '#0078D4' },
            { icon: MapPin, label: 'Região',      value: locationLabel(vm.location),         accent: '#326CE5' },
            { icon: Cpu,    label: 'OS',           value: vm.os_type,                        accent: '#f59e0b' },
            { icon: Globe,  label: 'IP Público',   value: vm.public_ip ?? '—',               accent: '#10b981' },
          ].map(({ icon: Icon, label, value, accent }) => (
            <div key={label} className="rounded-xl px-4 py-4"
              style={{ background: '#0A1120', border: `1px solid rgba(26,45,71,0.8)`, borderLeft: `3px solid ${accent}` }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold text-az-200 uppercase tracking-widest">{label}</span>
                <Icon className="w-3.5 h-3.5 opacity-40" style={{ color: accent }} />
              </div>
              <p className="text-base font-bold font-mono text-white truncate">{value}</p>
            </div>
          ))}
        </div>

        {/* Metrics */}
        {vm.azure_vm_id && vm.status === 'running' && (
          <div className="panel px-5 py-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-[#0078D4]" />
                <p className="text-[10px] font-bold text-az-200 uppercase tracking-widest">Consumo de Hardware</p>
                {metrics?.dataFrom && (
                  <span className="text-[10px] font-mono text-az-400">
                    · {new Date(metrics.dataFrom).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
              <button onClick={() => refetchMetrics()} disabled={metricsLoading}
                className="btn-ghost text-[11px] flex items-center gap-1">
                <Activity className={`w-3 h-3 ${metricsLoading ? 'animate-pulse text-[#0078D4]' : ''}`} />
                {metricsLoading ? 'buscando…' : 'atualizar'}
              </button>
            </div>

            {metricsLoading && !metrics ? (
              <div className="flex items-center gap-2 text-az-300 py-4">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="text-xs font-mono">consultando Azure Monitor…</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* CPU */}
                <div className="rounded-xl px-4 py-3" style={{ background: '#060B16', border: '1px solid #1A2D47' }}>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Cpu className="w-3 h-3 text-[#0078D4]" />
                    <span className="text-[10px] font-bold text-az-200 uppercase tracking-widest">CPU</span>
                  </div>
                  {metrics?.cpu != null ? (
                    <>
                      <p className="text-2xl font-bold font-mono text-white mb-2">
                        {metrics.cpu}<span className="text-sm text-az-300">%</span>
                      </p>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#1A2D47' }}>
                        <div className="h-full rounded-full transition-all" style={{
                          width: `${Math.min(metrics.cpu, 100)}%`,
                          background: metrics.cpu > 80 ? '#ef4444' : metrics.cpu > 50 ? '#f59e0b' : '#10b981',
                        }} />
                      </div>
                    </>
                  ) : <p className="text-sm font-mono text-az-400">sem dados</p>}
                </div>

                {/* Memória */}
                <div className="rounded-xl px-4 py-3" style={{ background: '#060B16', border: '1px solid #1A2D47' }}>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Activity className="w-3 h-3 text-violet-400" />
                    <span className="text-[10px] font-bold text-az-200 uppercase tracking-widest">Memória disponível</span>
                  </div>
                  {metrics?.amaAvailable && metrics.memoryBytes != null ? (
                    <p className="text-2xl font-bold font-mono text-white">{fmtBytes(metrics.memoryBytes)}</p>
                  ) : (
                    <div className="space-y-2">
                      {!vm.ama_installed ? (
                        <>
                          <p className="text-sm font-mono text-az-400">— requer AMA</p>
                          <button onClick={() => { if (confirm('Instalar o Azure Monitor Agent nesta VM?')) amaM.mutate(); }}
                            disabled={amaM.isPending}
                            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-all disabled:opacity-50 flex items-center gap-1"
                            style={{ color: '#0078D4', border: '1px solid rgba(0,120,212,0.4)' }}
                            onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(0,120,212,0.1)')}
                            onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = '')}>
                            {amaM.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Activity className="w-3 h-3" />}
                            {amaM.isPending ? 'instalando…' : 'Instalar AMA'}
                          </button>
                        </>
                      ) : metrics?.guestMetricsError ? (
                        <>
                          <p className="text-[11px] text-red-400 font-mono break-all">{metrics.guestMetricsError}</p>
                          <button onClick={() => runDebug()} disabled={debugFetching}
                            className="text-[11px] px-2 py-0.5 rounded font-mono transition-all"
                            style={{ color: '#f59e0b', border: '1px solid rgba(245,158,11,0.3)' }}>
                            {debugFetching ? 'verificando…' : 'diagnosticar'}
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="text-[11px] text-az-400 font-mono">AMA instalado, aguardando dados…</p>
                          <button onClick={() => runDebug()} disabled={debugFetching}
                            className="text-[11px] px-2 py-0.5 rounded font-mono transition-all"
                            style={{ color: '#f59e0b', border: '1px solid rgba(245,158,11,0.3)' }}>
                            {debugFetching ? 'verificando…' : 'diagnosticar'}
                          </button>
                        </>
                      )}
                      {metricsDebug && (
                        <div className="mt-2 p-2 rounded text-[10px] font-mono space-y-1" style={{ background: '#0A1120', border: '1px solid #1A2D47' }}>
                          <p className="text-az-300 font-bold">Namespaces encontrados:</p>
                          {metricsDebug.namespaces.length === 0
                            ? <p className="text-red-400">nenhum — AMA ainda não enviou dados</p>
                            : metricsDebug.namespaces.map(n => (
                              <p key={n} style={{ color: n.toLowerCase().includes('guest') ? '#10b981' : '#4a6080' }}>{n}</p>
                            ))
                          }
                          {metricsDebug.guestMetrics.length > 0 && (
                            <>
                              <p className="text-az-300 font-bold mt-1">Métricas guest disponíveis:</p>
                              {metricsDebug.guestMetrics.map(m => <p key={m} className="text-emerald-400">{m}</p>)}
                            </>
                          )}
                          {metricsDebug.error && <p className="text-red-400">{metricsDebug.error}</p>}
                          {metricsDebug.namespaces.some(n => n.toLowerCase().includes('guest')) &&
                           !metricsDebug.guestMetrics.some(m => m.includes('mem')) && (
                            <button onClick={() => fixDcrM.mutate()} disabled={fixDcrM.isPending}
                              className="mt-1 px-2 py-0.5 rounded font-mono text-[10px] transition-all disabled:opacity-50"
                              style={{ color: '#0078D4', border: '1px solid rgba(0,120,212,0.4)' }}>
                              {fixDcrM.isPending ? 'atualizando DCR…' : 'Corrigir DCR (adicionar memória)'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Disco livre */}
                <div className="rounded-xl px-4 py-3" style={{ background: '#060B16', border: '1px solid #1A2D47' }}>
                  <div className="flex items-center gap-1.5 mb-2">
                    <HardDrive className="w-3 h-3 text-orange-400" />
                    <span className="text-[10px] font-bold text-az-200 uppercase tracking-widest">Disco livre</span>
                  </div>
                  {metrics?.amaAvailable && metrics.diskFreePercent != null ? (
                    <>
                      <p className="text-2xl font-bold font-mono text-white mb-2">
                        {metrics.diskFreePercent.toFixed(1)}<span className="text-sm text-az-300">%</span>
                      </p>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#1A2D47' }}>
                        <div className="h-full rounded-full transition-all" style={{
                          width: `${Math.min(metrics.diskFreePercent, 100)}%`,
                          background: metrics.diskFreePercent < 15 ? '#ef4444' : metrics.diskFreePercent < 30 ? '#f59e0b' : '#10b981',
                        }} />
                      </div>
                    </>
                  ) : (
                    <p className="text-sm font-mono text-az-400">— requer AMA</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Metadata */}
        <div className="panel px-5 py-4">
          <div className="flex items-center gap-2 mb-4">
            <Info className="w-3.5 h-3.5 text-[#0078D4]" />
            <p className="text-[10px] font-bold text-az-200 uppercase tracking-widest">Detalhes</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-4 text-xs">
            {[
              { label: 'Nome',           value: vm.name },
              { label: 'Resource Group', value: vm.resource_group,  mono: true },
              { label: 'Localização',    value: locationLabel(vm.location) },
              { label: 'Tamanho',        value: vmSizeLabel(vm.vm_size),   mono: true },
              { label: 'IP Privado',     value: vm.private_ip ?? '—',      mono: true },
              { label: 'IP Público',     value: vm.public_ip ?? '—',       mono: true },
              { label: 'Usuário admin',  value: vm.admin_username ?? '—' },
              { label: 'Criado em',      value: new Date(vm.created_at).toLocaleString('pt-BR') },
              { label: 'Atualizado',     value: new Date(vm.updated_at).toLocaleString('pt-BR') },
            ].map(({ label, value, mono }) => (
              <div key={label}>
                <p className="text-[10px] font-bold text-az-200 uppercase tracking-widest mb-1.5">{label}</p>
                <p className={`text-white text-sm truncate ${mono ? 'font-mono' : ''}`}>{value}</p>
              </div>
            ))}
          </div>

          {vm.azure_vm_id && (
            <div className="mt-4 pt-4" style={{ borderTop: '1px solid #1A2D47' }}>
              <p className="text-[10px] font-bold text-az-200 uppercase tracking-widest mb-1.5">Azure Resource ID</p>
              <p className="text-[11px] font-mono text-az-300 break-all">{vm.azure_vm_id}</p>
            </div>
          )}
        </div>

        {/* Logs */}
        <LogViewer vmId={vm.id} autoRefresh={isTransient} />
      </div>
    </div>
  );
}
