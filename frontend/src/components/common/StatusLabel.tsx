import { STATUS_LABEL } from '@/constants/booking';
import type { BookingStatus } from '@/types';
import { cn } from '@/utils/cn';

const SHORT: Partial<Record<BookingStatus, string>> = { requested: 'Waiting' };

export function StatusLabel({ status }: { status: BookingStatus }) {
  return (
    <span
      className={cn(
        'text-[11px] font-semibold',
        status === 'completed' && 'text-ok',
        status === 'cancelled' && 'text-muted line-through',
        status === 'requested' && 'text-brand',
      )}
    >
      {SHORT[status] ?? STATUS_LABEL[status]}
    </span>
  );
}
