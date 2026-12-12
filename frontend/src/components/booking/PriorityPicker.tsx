import { PRIORITY_HINT, PRIORITY_LABEL } from '@/constants/booking';
import { BOOKING_PRIORITIES, type BookingPriority } from '@/types';
import { cn } from '@/utils/cn';

const SELECTED: Record<BookingPriority, string> = {
  critical: 'border-brand bg-brand text-white [&_small]:text-[#ffe0dd]',
  urgent: 'border-amber bg-amber-soft text-amber',
  normal: 'border-ink bg-ink text-bg [&_small]:text-inherit',
};

export function PriorityPicker({ value, onChange }: { value: BookingPriority; onChange: (p: BookingPriority) => void }) {
  return (
    <fieldset className="mb-3.5">
      <legend className="mb-1 text-xs font-semibold">How serious is it?</legend>
      <div className="grid grid-cols-3 gap-2">
        {BOOKING_PRIORITIES.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={value === p}
            onClick={() => onChange(p)}
            className={cn(
              'min-h-12.5 rounded-[9px] border-[1.5px] text-[13px] font-semibold leading-tight',
              value === p ? SELECTED[p] : 'border-line bg-bg hover:border-muted',
            )}
          >
            {PRIORITY_LABEL[p]}
            <small className="block text-[11px] font-normal text-muted">{PRIORITY_HINT[p]}</small>
          </button>
        ))}
      </div>
      {value === 'critical' && (
        <p className="mt-1.5 text-xs text-muted">Critical bookings get an Advanced Life Support (ALS) ambulance when one is free.</p>
      )}
    </fieldset>
  );
}
