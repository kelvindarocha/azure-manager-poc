import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, CheckCircle2, AlertCircle, HelpCircle, Link2, Loader2, KeyRound, X, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useEnvironment } from '../contexts/EnvironmentContext';
import { locationLabel } from '../types';
import type { Environment } from '../types';

interface EditCredentialsModalProps {
  env: Environment;
  onClose: () => void;
}

function EditCredentialsModal({ env, onClose }: EditCredentialsModalProps) {
  const qc = useQueryClient();
  const { activeEnvironment, setActiveEnvironment } = useEnvironment();
  const [tenantId, setTenantId]         = useState(env.tenant_id     ?? '');
  const [clientId, setClientId]         = useState(env.client_id     ?? '');
  const [clientSecret, setClientSecret] = useState('');
  const [showSecret, setShowSecret]     = useState(false);

  const mutation = useMutation({
    mutationFn: (data: { tenant_id: string; client_id: string; client_secret: string }) =>
      api.updateEnvironment(env.id, data),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['environments'] });
      if (activeEnvironment?.id === env.id) setActiveEnvironment(updated);
      toast.success('Credenciais atualizadas');
      onClose();
    },
    onError: () => toast.error('Erro ao salvar credenciais'),
  });

  const isValid = tenantId.trim() && clientId.trim() && clientSecret.trim();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
    >
      <div className="w-full max-w-md rounded-2xl overflow-hidden" style={{ background: '#0D1627', border: '1px solid #1A2D47' }}>
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid #1A2D47' }}>
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(0,120,212,0.15)', border: '1px solid rgba(0,120,212,0.4)' }}>
              <KeyRound className="w-3.5 h-3.5 text-[#0078D4]" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Editar Credenciais</p>
              <p className="text-[10px] text-az-200 font-mono mt-0.5">{env.display_name}</p>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-5 py-5 space-y-4">
          <div
            className="rounded-lg px-3 py-2.5 text-xs text-az-100"
            style={{ background: 'rgba(234,179,8,0.07)', border: '1px solid rgba(234,179,8,0.2)' }}
          >
            Preencha as credenciais do Service Principal para autenticar operações na Azure.
            Crie um em: <span className="font-mono text-yellow-300">Portal Azure → Microsoft Entra ID → App registrations</span>
          </div>

          <div>
            <label className="label">Tenant ID</label>
            <input type="text" className="input font-mono text-sm"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={tenantId} onChange={e => setTenantId(e.target.value)} spellCheck={false} />
          </div>
          <div>
            <label className="label">Client ID (App ID)</label>
            <input type="text" className="input font-mono text-sm"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={clientId} onChange={e => setClientId(e.target.value)} spellCheck={false} />
          </div>
          <div>
            <label className="label">Client Secret</label>
            <div className="relative">
              <input type={showSecret ? 'text' : 'password'} className="input pr-10"
                placeholder="••••••••••••••••"
                value={clientSecret} onChange={e => setClientSecret(e.target.value)} />
              <button type="button" tabIndex={-1}
                onClick={() => setShowSecret(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-az-300 hover:text-slate-300">
                {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[10px] text-az-300 mt-1">O secret atual não é exibido por segurança. Deixe em branco para manter o existente.</p>
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 text-sm font-medium text-slate-400 hover:text-white py-2.5 rounded-lg transition-colors"
              style={{ border: '1px solid #1A2D47' }}>
              Cancelar
            </button>
            <button
              disabled={!isValid || mutation.isPending}
              onClick={() => mutation.mutate({ tenant_id: tenantId.trim(), client_id: clientId.trim(), client_secret: clientSecret.trim() })}
              className="flex-1 btn-primary justify-center disabled:opacity-40 disabled:cursor-not-allowed">
              {mutation.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Salvando…</> : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function statusIcon(status: Environment['status']) {
  if (status === 'connected') return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />;
  if (status === 'error')     return <AlertCircle  className="w-3.5 h-3.5 text-red-400" />;
  return                              <HelpCircle   className="w-3.5 h-3.5 text-slate-400" />;
}

function statusLabel(status: Environment['status']) {
  if (status === 'connected') return <span className="text-emerald-400">Conectado</span>;
  if (status === 'error')     return <span className="text-red-400">Erro</span>;
  return                              <span className="text-slate-400">Desconhecido</span>;
}

export function EnvironmentsPage() {
  const qc = useQueryClient();
  const { activeEnvironment, setActiveEnvironment, clearEnvironment } = useEnvironment();
  const [deletingId, setDeletingId]     = useState<string | null>(null);
  const [editingEnv, setEditingEnv]     = useState<Environment | null>(null);

  const { data: environments = [], isLoading } = useQuery({
    queryKey: ['environments'],
    queryFn: api.listEnvironments,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteEnvironment(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['environments'] });
      if (activeEnvironment?.id === id) clearEnvironment();
      toast.success('Ambiente removido');
      setDeletingId(null);
    },
    onError: () => {
      toast.error('Erro ao remover o ambiente');
      setDeletingId(null);
    },
  });

  const handleSelect = (env: Environment) => {
    setActiveEnvironment(env);
    toast.success(`Ambiente "${env.display_name}" ativado`);
  };

  const handleDelete = (env: Environment) => {
    setDeletingId(env.id);
    deleteMutation.mutate(env.id);
  };

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-white">Ambientes Azure</h1>
          <p className="text-xs text-az-200 mt-0.5">Subscriptions conectadas ao Azure Manager</p>
        </div>
        <Link
          to="/connect"
          className="btn-primary text-xs py-1.5 px-3.5 inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Conectar Ambiente
        </Link>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 gap-2 text-az-300">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-xs font-mono">carregando…</span>
        </div>
      ) : environments.length === 0 ? (
        <div
          className="rounded-2xl p-12 text-center"
          style={{ border: '1px dashed #1A2D47', background: 'rgba(0,120,212,0.02)' }}
        >
          <Link2 className="w-8 h-8 text-az-400 mx-auto mb-3" />
          <p className="text-white font-semibold text-sm">Nenhum ambiente conectado</p>
          <p className="text-xs text-az-200 mt-1 mb-5">
            Conecte uma Subscription Azure para começar a gerenciar recursos.
          </p>
          <Link to="/connect" className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            Conectar agora
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {environments.map(env => {
            const isActive = activeEnvironment?.id === env.id;
            return (
              <div
                key={env.id}
                className="panel px-5 py-4 flex items-center gap-4"
                style={isActive ? { borderColor: 'rgba(0,120,212,0.4)', background: 'rgba(0,120,212,0.04)' } : {}}
              >
                <div className="flex-shrink-0">{statusIcon(env.status)}</div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-sm font-semibold text-white truncate">{env.display_name}</p>
                    {isActive && (
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-widest"
                        style={{ background: 'rgba(0,120,212,0.15)', color: '#0078D4', border: '1px solid rgba(0,120,212,0.3)' }}
                      >
                        Ativo
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-az-200 truncate">{env.subscription_id}</p>
                  <div className="flex items-center gap-3 mt-1 text-[10px] text-az-300 font-mono">
                    {statusLabel(env.status)}
                    <span>· {locationLabel(env.location)}</span>
                    {env.tenant_id && <span>· SP configurado</span>}
                    <span>· {new Date(env.created_at).toLocaleDateString('pt-BR')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => setEditingEnv(env)}
                    className="text-[11px] font-medium px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5"
                    title="Editar credenciais de Service Principal"
                    style={{
                      background: env.tenant_id ? 'rgba(255,255,255,0.03)' : 'rgba(234,179,8,0.1)',
                      border: env.tenant_id ? '1px solid #1A2D47' : '1px solid rgba(234,179,8,0.3)',
                      color: env.tenant_id ? '#64748b' : '#ca8a04',
                    }}
                  >
                    <KeyRound className="w-3 h-3" />
                    {env.tenant_id ? 'Editar SP' : 'Configurar SP'}
                  </button>
                  {!isActive && (
                    <button
                      onClick={() => handleSelect(env)}
                      className="text-[11px] font-medium px-3 py-1.5 rounded-lg transition-all"
                      style={{
                        background: 'rgba(0,120,212,0.1)',
                        border: '1px solid rgba(0,120,212,0.25)',
                        color: '#0078D4',
                      }}
                    >
                      Ativar
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(env)}
                    disabled={deletingId === env.id}
                    className="btn-ghost p-1.5 hover:text-red-400 disabled:opacity-40"
                    title="Remover ambiente"
                  >
                    {deletingId === env.id
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <Trash2 className="w-3.5 h-3.5" />
                    }
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div
        className="rounded-xl px-4 py-3"
        style={{ background: 'rgba(0,120,212,0.05)', border: '1px solid rgba(0,120,212,0.15)' }}
      >
        <p className="text-[11px] text-az-200 leading-relaxed font-mono">
          Ao conectar um ambiente, o Resource Group <span className="text-az-50">rg-azure-manager-poc</span>,
          a VNet, Subnet e NSG são criados automaticamente na região escolhida.
          VMs só podem ser criadas por aqui.
        </p>
      </div>

      {editingEnv && (
        <EditCredentialsModal env={editingEnv} onClose={() => setEditingEnv(null)} />
      )}
    </div>
  );
}
