import { VM_STATUS_CONFIG, type VMStatus } from '../types';
import clsx from 'clsx';

interface Props {
  status: VMStatus;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, size = 'md' }: Props) {
  const cfg = VM_STATUS_CONFIG[status] ?? VM_STATUS_CONFIG['error'];
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded font-mono font-semibold uppercase tracking-wide',
        cfg.textColor,
        cfg.bgColor,
        size === 'sm' ? 'text-[9px] px-2 py-0.5' : 'text-[10px] px-2.5 py-1',
      )}
    >
      <span className={clsx('rounded-full flex-shrink-0', cfg.dotColor, cfg.pulse && 'animate-pulse', 'w-1.5 h-1.5')} />
      {cfg.label}
    </span>
  );
}
