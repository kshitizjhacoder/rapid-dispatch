import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Card } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/utils/cn';

interface AuthLayoutProps {
  title: string;
  mode: 'login' | 'signup';
  children: ReactNode;
}

/** Centred card with Sign in / Create account tabs. */
export function AuthLayout({ title, mode, children }: AuthLayoutProps) {
  const tab = (to: string, label: string, active: boolean) => (
    <Link
      to={to}
      replace
      aria-current={active ? 'page' : undefined}
      className={cn(
        'grid min-h-10 place-items-center rounded-lg text-[13px] font-semibold',
        active ? 'bg-ink text-bg' : 'text-muted hover:text-ink',
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="mx-auto w-full max-w-[460px] px-4 py-9">
      <Card className="p-6">
        <h1 className="text-[23px]">{title}</h1>
        <nav aria-label="Account" className="my-4 grid grid-cols-2 rounded-[10px] bg-panel p-1">
          {tab(ROUTES.login, 'Sign in', mode === 'login')}
          {tab(ROUTES.signup, 'Create account', mode === 'signup')}
        </nav>
        {children}
      </Card>
    </div>
  );
}
