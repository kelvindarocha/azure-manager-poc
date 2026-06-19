import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search, Loader2, Server, Eye, RotateCcw, Trash2, Play, Square, ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { StatusBadge } from '../components/StatusBadge';
import { CreateVMModal } from '../components/CreateVMModal';
import { api } from '../api/client';
import { useEnvironment } from '../contexts/EnvironmentContext';
import { locationLabel, type VMStatus } from '../types';

const FILTERS: { value: VMStatus | 'all'; label: string; color?: string }[] = [
  { value: 'all',         label: 'Todas' },
  { value: 'running',     label: 'Rodando',    color: '#10b981' },
  { value: 'stopped',     label: 'Paradas',    color: '#64748b' },
  { value: 'deallocated', label: 'Desalocadas',color: '#475569' },
  { value: 'error',       label: 'Erro',       color: '#ef4444' },
];

export function VMsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { activeEnvironment } = useEnvironment();
  const envId = activeEnvironment?.id ?? '';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<VMStatus | 'all'>('all');
  const [showCreate, setShowCreate] = useState(false);

  const { data: vms = [], isLoading } = useQuery({
    queryKey: ['vms', envId],
    queryFn: () => api.listVMs(envId),
    enabled: !!envId,
    refetchInterval: 10_000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['vms', envId] });
    qc.invalidateQueries({ queryKey: ['stats', envId] });
  };

  const startM   = useMutation({ mutationFn: (id: string) => api.startVM(id),   onSuccess: () => { toast.success('Iniciando…'); invalidate(); } });
  const stopM    = useMutation({ mutationFn: (id: string) => api.stopVM(id),    onSuccess: () => { toast.success('Parando…');  invalidate(); } });
  const restartM = useMutation({ mutationFn: (id: string) => api.restartVM(id), onSuccess: () => { toast.success('Reiniciando…'); invalidate(); } });
  const delM     = useMutation({ mutationFn: (id: string) => api.deleteVM(id),  onSuccess: () => { toast.success('Removendo…'); invalidate(); } });

  const filtered = vms.filter(vm => {
    const matchStatus = statusFilter === 'all' || vm.status === statusFilter;
    const term = search.toLowerCase();
    const matchSearch = !term || [vm.name, vm.resource_group, vm.location, vm.public_ip ?? ''].some(f => f.toLowerCase().includes(term));
    return matchStatus && matchSearch;
  });

  const counts = FILTERS.map(f => ({
    ...f,
    count: f.value === 'all' ? vms.length : vms.filter(v => v.status === f.value).length,
  }));

  return (
    <div className="max-w-screen-xl mx-auto">
      {/* Header */}
      <div className="px-6 pt-6 pb-0">
        <div className="flex items-center gap-2 mb-1">
          <Server className="w-4 h-4 text-[#0078D4]" />
          <h1 className="text-lg font-bold text-white">Virtual Machines</h1>
        </div>
        <p className="text-xs text-az-200">Gerencie as VMs da subscription <span className="font-mono">{activeEnvironment?.display_name}</span></p>
      </div>

      {/* Command bar */}
      <div
        className="flex flex-wrap items-center gap-3 px-6 py-3.5 mt-4"
        style={{ background: '#060B16', borderTop: '1px solid #1A2D47', borderBottom: '1px solid #1A2D47' }}
      >
        <div className="relative flex-1 min-w-52 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-az-300" />
          <input
            className="input pl-9 text-xs h-9"
            placeholder="Filtrar por nome, RG, região ou IP…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div
          className="flex items-center gap-px rounded-lg overflow-hidden"
          style={{ background: '#0A1120', border: '1px solid #1A2D47', padding: '2px' }}
        >
          {counts.map(f => (
            <button
              key={f.value}
              onClick={() => setStatusFilter(f.value)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-md transition-all"
              style={{
                background: statusFilter === f.value ? '#0078D4' : 'transparent',
                color: statusFilter === f.value ? '#fff' : '#6a8aaa',
              }}
            >
              {f.color && <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: f.color }} />}
              {f.label}
              <span className="font-mono opacity-60 text-[10px]">({f.count})</span>
            </button>
          ))}
        </div>

        <div className="ml-auto">
          <button onClick={() => setShowCreate(true)} className="btn-primary text-xs py-1.5 px-3.5">
            <Server className="w-3.5 h-3.5" />
            Nova VM
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="px-6 py-5">
        <div className="panel overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-az-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-xs font-mono">carregando VMs…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-20 text-center">
              <Server className="w-8 h-8 text-az-400 mx-auto mb-3" />
              <p className="text-slate-600 font-mono text-sm">// nenhuma VM encontrada</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid #1a2d47' }}>
                  {['Status', 'Nome / Resource Group', 'Região', 'Tamanho', 'SO', 'IPs', ''].map(h => (
                    <th key={h} className="text-left px-4 py-3"
                      style={{ fontSize: 10, fontWeight: 700, color: '#4a6080', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(vm => {
                  const isTransient = ['creating', 'deleting', 'starting', 'stopping'].includes(vm.status);
                  return (
                    <tr
                      key={vm.id}
                      onClick={() => navigate(`/vms/${vm.id}`)}
                      className="cursor-pointer transition-colors"
                      style={{ borderBottom: '1px solid #0f1e32' }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(0,120,212,0.04)')}
                      onMouseLeave={e => (e.currentTarget.style.background = '')}
                    >
                      <td className="px-4 py-3"><StatusBadge status={vm.status} size="sm" /></td>

                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{vm.name}</p>
                        <p className="text-[11px] font-mono mt-0.5" style={{ color: '#4a6080' }}>{vm.resource_group}</p>
                      </td>

                      <td className="px-4 py-3 text-[11px] font-mono text-az-200">
                        {locationLabel(vm.location)}
                      </td>

                      <td className="px-4 py-3 text-[11px] font-mono text-az-200">
                        {vm.vm_size.replace('Standard_', '')}
                      </td>

                      <td className="px-4 py-3 text-[11px] text-az-200">
                        {vm.os_type}
                      </td>

                      <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                        {vm.public_ip ? (
                          <span className="flex items-center gap-1 text-[11px] font-mono" style={{ color: '#2B88D8' }}>
                            {vm.public_ip}
                            <ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
                          </span>
                        ) : <span className="text-[11px] font-mono" style={{ color: '#2a3a52' }}>—</span>}
                        {vm.private_ip && (
                          <span className="block text-[10px] font-mono mt-0.5" style={{ color: '#4a6080' }}>
                            {vm.private_ip} <span style={{ color: '#2a3a52' }}>interno</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-0.5">
                          <button onClick={() => navigate(`/vms/${vm.id}`)} className="btn-ghost" title="Detalhes">
                            <Eye className="w-4 h-4" />
                          </button>
                          {vm.azure_vm_id && (vm.status === 'stopped' || vm.status === 'deallocated' || vm.status === 'error') && (
                            <button onClick={() => startM.mutate(vm.id)}
                              disabled={startM.isPending}
                              className="p-1.5 rounded transition-colors text-emerald-500 hover:text-emerald-300 disabled:opacity-40"
                              onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(16,185,129,0.1)')}
                              onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = '')}
                              title="Iniciar">
                              <Play className="w-4 h-4" />
                            </button>
                          )}
                          {vm.status === 'running' && (
                            <>
                              <button onClick={() => restartM.mutate(vm.id)} disabled={restartM.isPending}
                                className="btn-ghost disabled:opacity-40" title="Reiniciar">
                                <RotateCcw className="w-4 h-4" />
                              </button>
                              <button onClick={() => stopM.mutate(vm.id)} disabled={stopM.isPending}
                                className="btn-ghost disabled:opacity-40" title="Parar">
                                <Square className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => { if (confirm(`Deletar "${vm.name}"?`)) delM.mutate(vm.id); }}
                            disabled={delM.isPending || isTransient}
                            className="btn-danger disabled:opacity-40" title="Deletar">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showCreate && <CreateVMModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}
