import { PRIORITY_LABEL } from '@/constants/booking';
import type { BookingPriority } from '@/types';
import { cn } from '@/utils/cn';

const STYLES: Record<BookingPriority, string> = {
  critical: 'bg-brand text-white',
  urgent: 'bg-amber-soft text-amber',
  normal: 'bg-panel text-muted',
};

export function PriorityPill({ priority, className }: { priority: BookingPriority; className?: string }) {
  return (
    <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold', STYLES[priority], className)}>
      {PRIORITY_LABEL[priority]}
    </span>
  );
}
