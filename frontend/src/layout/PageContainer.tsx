import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface PageContainerProps {
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Standard page body: heading, short lead, content. */
export function PageContainer({ title, lead, actions, className, children }: PageContainerProps) {
  return (
    <div className={cn('mx-auto w-full max-w-[1200px] px-[max(2vw,16px)] pb-12 pt-6', className)}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(21px,3vw,28px)]">{title}</h1>
          {lead && <p className="mt-1.5 max-w-[60ch] text-[13px] text-muted">{lead}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}
