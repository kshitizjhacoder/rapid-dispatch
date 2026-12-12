import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface AlertProps {
  tone: 'error' | 'success' | 'info' | 'warning';
  title?: ReactNode;
  children?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const TONES = {
  error: 'bg-red-soft text-red-ink',
  success: 'bg-ok-soft text-ok',
  info: 'bg-panel text-ink',
  warning: 'bg-amber-soft text-amber',
};

export function Alert({ tone, title, children, onDismiss, className }: AlertProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('my-2.5 flex items-start gap-2.5 rounded-[10px] px-3 py-2.5 text-xs', TONES[tone], className)}
    >
      <div className="min-w-0 flex-1">
        {title && <b className="block text-[13px]">{title}</b>}
        {children}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="-my-1 -mr-1 grid size-8 place-items-center rounded-md text-lg leading-none hover:bg-black/5"
        >
          ×
        </button>
      )}
    </div>
  );
}
