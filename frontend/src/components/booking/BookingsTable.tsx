import { Link } from 'react-router';
import { Highlight } from '@/components/common/Highlight';
import { PriorityPill } from '@/components/common/PriorityPill';
import { StatusLabel } from '@/components/common/StatusLabel';
import { ROUTES } from '@/constants/routes';
import { bookingRef, clockTime, shortDate } from '@/helpers/format';
import type { Booking } from '@/types';

interface BookingsTableProps {
  bookings: Booking[];
  /** Highlights matches in vehicle number and driver name. */
  search?: string | undefined;
  /** Admin view adds the "Requested by" column. */
  showRequester?: boolean;
}

/** A table on wide screens, a stacked list on phones. Each row opens the booking. */
export function BookingsTable({ bookings, search, showRequester = false }: BookingsTableProps) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-line bg-card md:block">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-ink text-left text-[11px] text-muted">
              <th className="px-2.5 py-2 font-semibold">Booking</th>
              <th className="px-2.5 py-2 font-semibold">Patient</th>
              <th className="px-2.5 py-2 font-semibold">Priority</th>
              <th className="px-2.5 py-2 font-semibold">Status</th>
              <th className="px-2.5 py-2 font-semibold">Vehicle</th>
              <th className="px-2.5 py-2 font-semibold">Driver</th>
              <th className="px-2.5 py-2 font-semibold">Hospital</th>
              {showRequester && <th className="px-2.5 py-2 font-semibold">Requested by</th>}
              <th className="px-2.5 py-2 font-semibold">Created</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id} className="border-b border-line align-top last:border-b-0 hover:bg-panel/60">
                <td className="px-2.5 py-2">
                  <Link to={ROUTES.booking(b.id)} className="font-semibold text-fleet-available hover:underline">
                    {bookingRef(b.id)}
                  </Link>
                </td>
                <td className="px-2.5 py-2">
                  {b.patientName}
                  <div className="text-[11px] text-muted">{b.pickup.address}</div>
                </td>
                <td className="px-2.5 py-2">
                  <PriorityPill priority={b.priority} />
                </td>
                <td className="px-2.5 py-2">
                  <StatusLabel status={b.status} />
                </td>
                <td className="px-2.5 py-2">
                  {b.vehicle ? (
                    <>
                      <Highlight text={b.vehicle.registrationNumber} query={search} />
                      <div className="text-[11px] text-muted">{b.vehicle.type}</div>
                    </>
                  ) : (
                    <span className="text-[11px] text-muted">None</span>
                  )}
                </td>
                <td className="px-2.5 py-2">{b.driver ? <Highlight text={b.driver.name} query={search} /> : ''}</td>
                <td className="px-2.5 py-2">{b.hospital.name}</td>
                {showRequester && <td className="px-2.5 py-2">{b.requestedBy.name}</td>}
                <td className="whitespace-nowrap px-2.5 py-2">
                  {shortDate(b.createdAt)}
                  <div className="text-[11px] text-muted">{clockTime(b.createdAt)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {bookings.map((b) => (
          <li key={b.id}>
            <Link to={ROUTES.booking(b.id)} className="block rounded-xl border border-line bg-card p-3 hover:border-muted">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{b.patientName}</span>
                <PriorityPill priority={b.priority} />
              </div>
              <div className="mt-0.5 text-[11px] text-muted">
                {b.pickup.address} → {b.hospital.name}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <StatusLabel status={b.status} />
                <span className="text-muted">
                  {b.vehicle ? <Highlight text={b.vehicle.registrationNumber} query={search} /> : 'No vehicle'}
                  {b.driver && (
                    <>
                      {' · '}
                      <Highlight text={b.driver.name} query={search} />
                    </>
                  )}
                </span>
                <span className="text-muted">
                  {shortDate(b.createdAt)}, {clockTime(b.createdAt)}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
