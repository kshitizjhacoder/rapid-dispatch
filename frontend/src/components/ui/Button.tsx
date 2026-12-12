import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'dark' | 'ghost' | 'danger-ghost';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  block?: boolean;
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-strong',
  dark: 'bg-ink text-bg hover:opacity-90',
  ghost: 'border-[1.5px] border-line bg-transparent hover:bg-panel',
  'danger-ghost': 'border-[1.5px] border-line bg-transparent text-red-ink hover:bg-red-soft',
};

const SIZES: Record<Size, string> = {
  sm: 'min-h-8 px-3 text-xs',
  md: 'min-h-10 px-3.5 text-[13px]',
  lg: 'min-h-11 px-4 text-sm',
};

export function Button({
  variant = 'ghost',
  size = 'md',
  loading = false,
  block = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[9px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[variant],
        SIZES[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}
