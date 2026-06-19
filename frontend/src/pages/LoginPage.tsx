import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cloud, Network, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await login(email, password);
    if (result.ok) {
      navigate('/', { replace: true });
    } else {
      setError(result.error ?? 'Erro ao autenticar');
      setLoading(false);
    }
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
        <div
          className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full opacity-5"
          style={{ background: 'radial-gradient(circle, #326CE5 0%, transparent 70%)' }}
        />
      </div>

      <div className="relative w-full max-w-sm">
        {/* Logo block */}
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
              style={{
                border: '1px solid rgba(0,120,212,0.15)',
                transform: 'rotate(16deg)',
              }}
            />
            <div className="relative z-10 flex flex-col items-center justify-center">
              <Cloud className="w-8 h-8 text-[#0078D4]" strokeWidth={1.5} />
              <Network className="w-3.5 h-3.5 text-white/50 -mt-1" strokeWidth={2} />
            </div>
          </div>

          <div className="text-center">
            <h1
              className="text-3xl font-black text-white tracking-tight leading-none"
              style={{ letterSpacing: '-0.02em' }}
            >
              AZURE
            </h1>
            <p
              className="text-[11px] font-bold tracking-[0.35em] uppercase mt-1"
              style={{ color: '#0078D4' }}
            >
              MANAGER
            </p>
          </div>

          <div className="flex items-center gap-2 mt-4">
            <div className="h-px w-10 bg-az-600" />
            <p className="text-[11px] text-slate-600 font-mono whitespace-nowrap">Plataforma AKS · n8n</p>
            <div className="h-px w-10 bg-az-600" />
          </div>
        </div>

        {/* Card */}
        <div
          className="bg-az-800 rounded-2xl p-7 shadow-2xl"
          style={{ border: '1px solid #1A2D47' }}
        >
          <div className="mb-6">
            <h2 className="text-base font-bold text-white">Bem-vindo de volta</h2>
            <p className="text-xs text-slate-500 mt-1">Insira suas credenciais para acessar o painel</p>
          </div>

          {error && (
            <div
              className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 mb-5"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}
            >
              <AlertCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
              <p className="text-xs text-red-400">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">E-mail</label>
              <input
                type="email"
                className="input"
                placeholder="admin@empresa.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoComplete="email"
                autoFocus
              />
            </div>

            <div>
              <label className="label">Senha</label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  className="input pr-10"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-az-300 hover:text-slate-300 transition-colors"
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !email || !password}
              className="w-full btn-primary justify-center py-2.5 mt-1 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Autenticando…
                </>
              ) : (
                'Entrar no painel'
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-[10px] text-az-300 mt-5 font-mono">
          Azure Manager v1.0 &nbsp;·&nbsp; Aisten AI &nbsp;·&nbsp; {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}
