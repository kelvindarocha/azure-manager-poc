import { useState, useEffect } from 'react';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { X, Loader2, Server, Info, Eye, EyeOff, DollarSign } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useEnvironment } from '../contexts/EnvironmentContext';
import { AZURE_REGIONS, VM_SIZES, OS_IMAGES } from '../types';
import type { CreateVMPayload } from '../types';

interface Props { onClose: () => void }

const DEFAULT_FORM: Omit<CreateVMPayload, 'environment_id'> = {
  name: '',
  location: 'eastus2',
  vm_size: 'Standard_B2ms',
  os_type: 'Linux',
  os_image: OS_IMAGES[0].value,
  admin_username: 'azureuser',
  admin_password: '',
};

const SHARED_RG = 'rg-azure-manager-poc';

export function CreateVMModal({ onClose }: Props) {
  const qc = useQueryClient();
  const { activeEnvironment } = useEnvironment();
  const [form, setForm] = useState(DEFAULT_FORM);
  const [showPwd, setShowPwd] = useState(false);

  useEffect(() => {
    const firstMatch = OS_IMAGES.find(img => img.os_type === form.os_type);
    if (firstMatch) setForm(f => ({ ...f, os_image: firstMatch.value }));
  }, [form.os_type]);

  const mutation = useMutation({
    mutationFn: (data: CreateVMPayload) => api.createVM(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vms'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
      toast.success('VM criada — provisionamento iniciado');
      onClose();
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg || 'Erro ao criar VM');
    },
  });

  const set = <K extends keyof typeof form>(key: K) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(f => ({ ...f, [key]: e.target.value }));

  const { data: pricing, isFetching: pricingLoading } = useQuery({
    queryKey: ['vm-pricing', form.location, form.vm_size, form.os_type],
    queryFn: () => api.getVMPricing(form.location, form.vm_size, form.os_type),
    staleTime: 60 * 60_000,
    retry: false,
  });

  const filteredImages = OS_IMAGES.filter(img => img.os_type === form.os_type);
  const isValid = !!form.name.trim() && !!form.admin_password.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || !activeEnvironment) return;
    mutation.mutate({ ...form, environment_id: activeEnvironment.id });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="w-full max-w-lg my-4 rounded-2xl overflow-hidden"
        style={{ background: '#0D1627', border: '1px solid #1A2D47' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid #1A2D47' }}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(0,120,212,0.15)', border: '1px solid rgba(0,120,212,0.4)' }}>
              <Server className="w-4 h-4 text-[#0078D4]" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Nova Virtual Machine</p>
              <p className="text-[10px] text-az-200 font-mono mt-0.5">{activeEnvironment?.display_name}</p>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost"><X className="w-4 h-4" /></button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-5 py-5 space-y-4">

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="label">Nome da VM *</label>
              <input className="input" placeholder="minha-vm-producao" value={form.name} onChange={set('name')} required />
            </div>

            {/* Resource Group — read-only, always the shared platform RG */}
            <div className="col-span-2">
              <label className="label">Resource Group</label>
              <input
                className="input opacity-60 cursor-not-allowed"
                value={SHARED_RG}
                readOnly
                tabIndex={-1}
              />
              <p className="text-[10px] text-az-300 mt-1">Todos os recursos da plataforma ficam em <span className="text-az-100 font-mono">{SHARED_RG}</span></p>
            </div>

            <div>
              <label className="label">Região</label>
              <select className="input" value={form.location} onChange={set('location')}>
                {AZURE_REGIONS.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Tamanho</label>
              <select className="input" value={form.vm_size} onChange={set('vm_size')}>
                {VM_SIZES.map(s => (
                  <option key={s.value} value={s.value}>{s.label} — {s.specs}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Sistema Operacional</label>
              <select className="input" value={form.os_type} onChange={set('os_type')}>
                <option value="Linux">Linux</option>
                <option value="Windows">Windows</option>
              </select>
            </div>

            <div>
              <label className="label">Imagem</label>
              <select className="input" value={form.os_image} onChange={set('os_image')}>
                {filteredImages.map(img => (
                  <option key={img.value} value={img.value}>{img.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Usuário admin *</label>
              <input className="input" placeholder="azureuser" value={form.admin_username} onChange={set('admin_username')} required />
            </div>

            <div>
              <label className="label">Senha *</label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  className="input pr-10"
                  placeholder="Senha forte"
                  value={form.admin_password}
                  onChange={set('admin_password')}
                  required
                />
                <button type="button" tabIndex={-1}
                  onClick={() => setShowPwd(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-az-300 hover:text-slate-300">
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Cost estimate */}
          <div
            className="rounded-lg px-4 py-3 flex items-center gap-3"
            style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.2)' }}
          >
            <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(16,185,129,0.15)' }}>
              {pricingLoading
                ? <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
                : <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              }
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest mb-0.5">
                Estimativa de custo
              </p>
              {pricingLoading ? (
                <p className="text-xs text-az-300 font-mono">consultando Azure…</p>
              ) : pricing?.pricePerHour != null && pricing.pricePerMonth != null ? (
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="text-sm font-black font-mono text-white">
                    ${pricing.pricePerHour.toFixed(4)}
                    <span className="text-[11px] text-az-300 font-normal">/hora</span>
                  </span>
                  <span className="text-[11px] text-az-200 font-mono">
                    ≈ <span className="text-white font-semibold">${pricing.pricePerMonth.toFixed(2)}</span>/mês
                    <span className="text-az-400"> (730h)</span>
                  </span>
                  <span className="text-[10px] text-az-400 font-mono">{pricing.currency} · pay-as-you-go</span>
                </div>
              ) : (
                <p className="text-xs text-az-300 font-mono">preço não disponível para esta combinação</p>
              )}
            </div>
          </div>

          <div
            className="flex gap-2.5 rounded-lg px-3 py-2.5 text-xs text-az-100"
            style={{ background: 'rgba(0,120,212,0.07)', border: '1px solid rgba(0,120,212,0.18)' }}
          >
            <Info className="w-3.5 h-3.5 text-[#0078D4] flex-shrink-0 mt-0.5" />
            <span>
              NSG (<span className="font-mono text-az-50">nsg-azure-manager-poc</span>), VNet, Subnet, IP público e NIC são criados/reutilizados automaticamente em <span className="font-mono text-az-50">{SHARED_RG}</span>.
            </span>
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 text-sm font-medium text-slate-400 hover:text-white py-2.5 rounded-lg transition-colors"
              style={{ border: '1px solid #1A2D47' }}
              onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.04)')}
              onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = '')}>
              Cancelar
            </button>
            <button type="submit" disabled={mutation.isPending || !isValid}
              className="flex-1 btn-primary justify-center disabled:opacity-40 disabled:cursor-not-allowed">
              {mutation.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Criando…</>
                : 'Criar VM'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
