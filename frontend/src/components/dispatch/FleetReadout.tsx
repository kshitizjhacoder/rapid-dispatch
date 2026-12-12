import type { DailySummary } from '@/services/summary.service';
import type { FleetSummary } from '@/types';

interface FleetReadoutProps {
  waiting: number;
  fleet: FleetSummary | undefined;
  today: DailySummary | undefined;
}

const ROWS = [
  { key: 'available', label: 'Available', color: 'bg-fleet-available' },
  { key: 'busy', label: 'On a trip', color: 'bg-fleet-busy' },
  { key: 'breakdown', label: 'Broken down', color: 'bg-fleet-breakdown' },
] as const;

/** Big waiting count beside the fleet split. */
export function FleetReadout({ waiting, fleet, today }: FleetReadoutProps) {
  return (
    <section aria-label="Fleet status" className="grid border-b border-line md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 bg-console px-[max(2vw,16px)] py-3.5 text-white">
        <b className="font-display text-[35px] font-bold leading-none text-[#ff4a3d]" aria-live="polite">
          {waiting}
        </b>
        <span className="max-w-[16ch] text-[13px] leading-tight">
          {waiting === 1 ? 'booking waiting' : 'bookings waiting'} for an ambulance
        </span>
        {today && (
          <span className="w-full text-[11px] text-white/60">
            Today: {today.totalBookings} bookings
            {today.averageMinutesRequestedToPickup != null &&
              ` · ${Math.round(today.averageMinutesRequestedToPickup)} min average to pickup`}
          </span>
        )}
      </div>
      <div className="grid grid-rows-3 bg-panel">
        {ROWS.map((row) => {
          const n = fleet?.[row.key] ?? 0;
          const pct = fleet && fleet.total ? (n / fleet.total) * 100 : 0;
          return (
            <div
              key={row.key}
              className="grid grid-cols-[8em_minmax(0,1fr)_3em] items-center gap-3 border-b border-line px-[max(2vw,16px)] py-1 text-xs last:border-b-0"
            >
              <span>{row.label}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-bg" aria-hidden="true">
                <i className={`block h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
              </span>
              <b className="text-right font-display text-sm">{fleet ? n : '–'}</b>
            </div>
          );
        })}
      </div>
    </section>
  );
}
