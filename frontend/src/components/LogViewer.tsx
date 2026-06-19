import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Terminal, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import type { VMLog } from '../types';

const LEVEL_COLOR: Record<VMLog['level'], string> = {
  info:  'text-slate-400',
  warn:  'text-amber-400',
  error: 'text-red-400',
};

const LEVEL_PREFIX: Record<VMLog['level'], string> = {
  info:  'INFO ',
  warn:  'WARN ',
  error: 'ERR  ',
};

function fmtTs(ts: string) {
  const d = new Date(ts);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

interface Props {
  vmId: string;
  autoRefresh?: boolean;
}

export function LogViewer({ vmId, autoRefresh = false }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: logs = [], isLoading, refetch } = useQuery({
    queryKey: ['vm-logs', vmId],
    queryFn: () => api.getVMLogs(vmId),
    refetchInterval: autoRefresh ? 5000 : false,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  return (
    <div
      className="rounded-xl flex flex-col h-80 overflow-hidden"
      style={{ background: '#060B16', border: '1px solid #1A2D47' }}
    >
      <div
        className="flex items-center justify-between px-4 py-2.5 flex-shrink-0"
        style={{ borderBottom: '1px solid #1A2D47', background: 'rgba(10,17,32,0.5)' }}
      >
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-[#0078D4]" />
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Log de operações</span>
          <span className="text-[10px] text-slate-600 font-mono">({logs.length} linhas)</span>
        </div>
        <button onClick={() => refetch()} className="btn-ghost" title="Atualizar">
          <RefreshCw className="w-3 h-3" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3" style={{ background: 'rgba(6,11,22,0.7)' }}>
        {isLoading ? (
          <p className="text-slate-600 text-xs font-mono py-8 text-center">carregando logs…</p>
        ) : logs.length === 0 ? (
          <p className="text-slate-600 text-xs font-mono py-8 text-center">nenhum log disponível</p>
        ) : (
          <div className="space-y-0.5 font-mono text-xs">
            {logs.map(log => (
              <div key={log.id} className="flex gap-3 leading-5">
                <span className="text-slate-600 flex-shrink-0 select-none">{fmtTs(log.created_at)}</span>
                <span className={`flex-shrink-0 ${LEVEL_COLOR[log.level]} select-none`}>
                  {LEVEL_PREFIX[log.level]}
                </span>
                <span className={`break-all ${LEVEL_COLOR[log.level]}`}>{log.message}</span>
              </div>
            ))}
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
