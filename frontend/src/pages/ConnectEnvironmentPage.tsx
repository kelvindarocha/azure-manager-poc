import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cloud, Network, Loader2, AlertCircle, ChevronDown, ChevronUp, Link2, LogOut } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { useEnvironment } from '../contexts/EnvironmentContext';
import { AZURE_REGIONS } from '../types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Normalize UUIDs copied from Azure Portal — strip braces, internal spaces, zero-width chars
function normalizeUUID(raw: string): string {
  return raw
    .trim()
    .replace(/^\{|\}$/g, '')   // remove curly braces
    .replace(/\s/g, '')         // remove any whitespace
    .replace(/[^\x20-\x7E]/g, '') // strip non-printable / invisible Unicode
    .toLowerCase();
}

export function ConnectEnvironmentPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { setActiveEnvironment } = useEnvironment();

  const [displayName, setDisplayName] = useState('');
  const [subscriptionId, setSubscriptionId] = useState('');
  const [location, setLocation] = useState('eastus2');
  const [tenantId, setTenantId] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!displayName.trim()) {
      setError('Informe um nome para identificar o ambiente');
      return;
    }
    const normalizedSub = normalizeUUID(subscriptionId);
    if (!normalizedSub) {
      setError('Informe o ID da Subscription');
      return;
    }
    if (!UUID_RE.test(normalizedSub)) {
      setError('Subscription ID inválido — use o formato UUID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)');
      return;
    }

    setLoading(true);
    try {
      const env = await api.createEnvironment({
        display_name: displayName.trim(),
        subscription_id: normalizedSub,
        location,
        tenant_id: tenantId.trim() || undefined,
        client_id: clientId.trim() || undefined,
        client_secret: clientSecret.trim() || undefined,
      });
      setActiveEnvironment(env);
      navigate('/', { replace: true });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Erro ao conectar o ambiente. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-az-900 flex flex-col items-center justify-center p-4 relative overflow-hidden">

      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(0,120,212,0.07) 0%, transparent 65%)' }}
        />
        <div
          className="absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, #ffffff 0, #ffffff 1px, transparent 1px, transparent 64px), repeating-linear-gradient(90deg, #ffffff 0, #ffffff 1px, transparent 1px, transparent 64px)',
          }}
        />
        <div
          className="absolute -top-40 -right-40 w-96 h-96 rounded-full opacity-10"
          style={{ background: 'radial-gradient(circle, #0078D4 0%, transparent 70%)' }}
        />
      </div>

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="relative w-[72px] h-[72px] flex items-center justify-center mb-5">
            <div
              className="absolute inset-0 rounded-2xl"
              style={{
                background: 'linear-gradient(135deg, rgba(0,120,212,0.25) 0%, rgba(50,108,229,0.1) 100%)',
                border: '1px solid rgba(0,120,212,0.4)',
                transform: 'rotate(8deg)',
              }}
            />
            <div
              className="absolute inset-0 rounded-2xl"
              style={{ border: '1px solid rgba(0,120,212,0.15)', transform: 'rotate(16deg)' }}
            />
            <div className="relative z-10 flex flex-col items-center justify-center">
              <Cloud className="w-8 h-8 text-[#0078D4]" strokeWidth={1.5} />
              <Network className="w-3.5 h-3.5 text-white/50 -mt-1" strokeWidth={2} />
            </div>
          </div>

          <div className="text-center">
            <h1 className="text-3xl font-black text-white tracking-tight leading-none" style={{ letterSpacing: '-0.02em' }}>
              AZURE
            </h1>
            <p className="text-[11px] font-bold tracking-[0.35em] uppercase mt-1" style={{ color: '#0078D4' }}>
              MANAGER
            </p>
          </div>

          <div className="flex items-center gap-2 mt-4">
            <div className="h-px w-10 bg-az-600" />
            <p className="text-[11px] text-slate-600 font-mono whitespace-nowrap">Conectar Ambiente Azure</p>
            <div className="h-px w-10 bg-az-600" />
          </div>
        </div>

        {/* Card */}
        <div className="bg-az-800 rounded-2xl p-7 shadow-2xl" style={{ border: '1px solid #1A2D47' }}>
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-1">
              <Link2 className="w-4 h-4 text-[#0078D4]" />
              <h2 className="text-base font-bold text-white">Conectar Subscription</h2>
            </div>
            <p className="text-xs text-slate-500">
              Informe a sua Subscription Azure para gerenciar recursos nela.
            </p>
          </div>

          {error && (
            <div
              className="flex items-start gap-2.5 rounded-lg px-3 py-2.5 mb-5"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}
            >
              <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-red-400">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Nome do Ambiente</label>
              <input
                type="text"
                className="input"
                placeholder="Ex: Produção, Dev, Staging"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div>
              <label className="label">
                Subscription ID
                <span className="text-az-300 font-normal ml-1">(UUID)</span>
              </label>
              <input
                type="text"
                className="input font-mono text-sm"
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={subscriptionId}
                onChange={e => setSubscriptionId(normalizeUUID(e.target.value))}
                required
                spellCheck={false}
              />
              <p className="text-[10px] text-az-300 mt-1 font-mono">
                Encontre em: Portal Azure → Subscriptions
              </p>
            </div>

            <div>
              <label className="label">Região principal</label>
              <select className="input" value={location} onChange={e => setLocation(e.target.value)}>
                {AZURE_REGIONS.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
              <p className="text-[10px] text-az-300 mt-1">
                Onde o Resource Group e a rede compartilhada serão criados automaticamente.
              </p>
            </div>

            {/* Advanced: Service Principal */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced(v => !v)}
                className="flex items-center gap-2 text-[11px] font-medium text-az-200 hover:text-slate-300 transition-colors"
              >
                {showAdvanced ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                Autenticação via Service Principal
                <span className="text-[10px] text-az-300 font-normal">(opcional)</span>
              </button>

              {showAdvanced && (
                <div
                  className="mt-3 space-y-3 rounded-xl p-4"
                  style={{ background: '#0A1120', border: '1px solid #1A2D47' }}
                >
                  <p className="text-[10px] text-az-300 font-mono leading-relaxed">
                    Preencha para autenticar via Service Principal. Sem isso, o servidor usará a identidade padrão (Managed Identity ou az login).
                  </p>
                  <div>
                    <label className="label">Tenant ID</label>
                    <input
                      type="text"
                      className="input font-mono text-sm"
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      value={tenantId}
                      onChange={e => setTenantId(e.target.value)}
                      spellCheck={false}
                    />
                  </div>
                  <div>
                    <label className="label">Client ID (App ID)</label>
                    <input
                      type="text"
                      className="input font-mono text-sm"
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      value={clientId}
                      onChange={e => setClientId(e.target.value)}
                      spellCheck={false}
                    />
                  </div>
                  <div>
                    <label className="label">Client Secret</label>
                    <input
                      type="password"
                      className="input"
                      placeholder="••••••••••••••••"
                      value={clientSecret}
                      onChange={e => setClientSecret(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !displayName || !subscriptionId}
              className="w-full btn-primary justify-center py-2.5 mt-1 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Conectando…
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" />
                  Conectar Ambiente
                </>
              )}
            </button>
          </form>
        </div>

        <div className="flex items-center justify-center mt-5">
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-[10px] text-az-300 hover:text-slate-400 transition-colors font-mono"
          >
            <LogOut className="w-3 h-3" />
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
}
