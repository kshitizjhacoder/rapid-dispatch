import { PriorityPill } from '@/components/common/PriorityPill';
import { PRIORITY_RANK, STATUS_LABEL } from '@/constants/booking';
import { timeAgo } from '@/helpers/format';
import type { Booking, BookingStatus } from '@/types';
import { cn } from '@/utils/cn';

const GROUPS: BookingStatus[] = ['requested', 'assigned', 'en_route', 'at_pickup', 'to_hospital'];

interface BookingQueueProps {
  bookings: Booking[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  now: number;
}

/** Active bookings grouped by status; waiting ones first, critical first within each group. */
export function BookingQueue({ bookings, selectedId, onSelect, now }: BookingQueueProps) {
  return (
    <div className="space-y-3.5">
      {GROUPS.map((status) => {
        const items = bookings
          .filter((b) => b.status === status)
          .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.createdAt.localeCompare(b.createdAt));
        if (!items.length && status !== 'requested') return null;
        const waiting = status === 'requested';
        return (
          <section key={status} aria-label={STATUS_LABEL[status]}>
            <h3 className={cn('flex items-center justify-between px-1 py-1 text-xs', waiting ? 'text-brand' : 'text-muted')}>
              {STATUS_LABEL[status]}
              <em className="rounded-full bg-card px-2 text-[11px] not-italic text-ink">{items.length}</em>
            </h3>
            {items.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted">Nothing waiting.</p>
            ) : (
              items.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelect(b.id)}
                  aria-pressed={b.id === selectedId}
                  className={cn(
                    'mt-2 block w-full rounded-[10px] border-2 bg-card px-3 py-2.5 text-left shadow-[0_1px_0_var(--line)]',
                    b.id === selectedId ? 'border-ink' : 'border-transparent hover:border-line',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{b.patientName}</span>
                    <PriorityPill priority={b.priority} />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {b.pickup.address} → {b.hospital.name}
                  </span>
                  <span className="mt-1.5 flex justify-between gap-2 text-[11px] text-muted">
                    <span>{b.vehicle ? `${b.vehicle.registrationNumber} · ${b.vehicle.type}` : 'No ambulance yet'}</span>
                    <span>{timeAgo(b.createdAt, now)}</span>
                  </span>
                </button>
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
