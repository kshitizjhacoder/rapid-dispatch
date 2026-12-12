import { Link } from 'react-router';
import { PriorityPill } from '@/components/common/PriorityPill';
import { StatusTimeline } from '@/components/common/StatusTimeline';
import { BaseMap } from '@/components/map/BaseMap';
import { HospitalMarker, PickupMarker, VehicleDot } from '@/components/map/markers';
import { Alert, Button } from '@/components/ui';
import { USER_CANCELLABLE } from '@/constants/booking';
import { ROUTES } from '@/constants/routes';
import { bookingRef, formatKm, formatPhone } from '@/helpers/format';
import { googleMapsUrl } from '@/helpers/maps';
import { useChangeStatus } from '@/hooks/useBookings';
import { useNow } from '@/hooks/useNow';
import type { BookingDetail } from '@/types';
import { errorMessage } from '@/utils/errors';

const HEADLINE: Record<BookingDetail['status'], string> = {
  requested: 'Finding the nearest ambulance',
  assigned: 'Ambulance assigned',
  en_route: 'Ambulance on the way',
  at_pickup: 'Ambulance has arrived',
  to_hospital: 'On the way to hospital',
  completed: 'Trip completed',
  cancelled: 'Booking cancelled',
};

/** Minutes left on the ETA given at assignment, counting down from when it was assigned. */
function minutesLeft(booking: BookingDetail, now: number): number | null {
  if (booking.etaMinutes == null || !['assigned', 'en_route'].includes(booking.status)) return null;
  const assignedAt = booking.history.find((h) => h.toStatus === 'assigned')?.changedAt;
  if (!assignedAt) return booking.etaMinutes;
  return Math.max(0, booking.etaMinutes - Math.floor((now - Date.parse(assignedAt)) / 60_000));
}

export function BookingTracker({ booking, showDetailsLink = false }: { booking: BookingDetail; showDetailsLink?: boolean }) {
  const now = useNow(15_000);
  const cancel = useChangeStatus();
  const left = minutesLeft(booking, now);
  const { vehicle, driver, pickup, hospital } = booking;
  const canCancel = USER_CANCELLABLE.includes(booking.status);

  const mapPoints: [number, number][] = [
    [pickup.lat, pickup.lng],
    [hospital.lat, hospital.lng],
    ...(vehicle && booking.status !== 'completed' ? [[vehicle.lat, vehicle.lng] as [number, number]] : []),
  ];

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <PriorityPill priority={booking.priority} />
        <span className="text-[11px] text-muted">{bookingRef(booking.id)}</span>
      </div>
      <h2 className="mt-2.5 text-[19px]" aria-live="polite">
        {HEADLINE[booking.status]}
      </h2>
      <p className="text-xs text-muted">
        {booking.patientName} · {pickup.address} → {hospital.name}
      </p>

      {left !== null && (
        <div className="mt-3">
          <div className="font-display text-[35px] font-bold leading-none text-brand">{left > 0 ? `${left} min` : 'Any moment'}</div>
          <div className="text-xs text-muted">estimated arrival</div>
        </div>
      )}

      {booking.status === 'requested' && (
        <p className="mt-3 text-[13px]">
          A dispatcher is confirming the nearest ambulance. You will get an SMS as soon as it is assigned.
        </p>
      )}

      {vehicle && driver && (
        <dl className="my-3 grid grid-cols-[7em_minmax(0,1fr)] gap-x-2.5 gap-y-1 text-xs">
          <dt className="text-muted">Ambulance</dt>
          <dd>
            {vehicle.registrationNumber} · {vehicle.type}
          </dd>
          <dt className="text-muted">Driver</dt>
          <dd>
            {driver.name},{' '}
            <a href={`tel:${driver.phone}`} className="font-semibold text-fleet-available hover:underline">
              {formatPhone(driver.phone)}
            </a>
          </dd>
          <dt className="text-muted">Distance</dt>
          <dd>{formatKm(booking.toPickupKm)} to pickup</dd>
        </dl>
      )}

      <BaseMap
        label="Trip map"
        className="mt-3 h-56 rounded-[10px] border border-line"
        fitPoints={mapPoints}
        fitKey={`${booking.id}:${booking.status}`}
      >
        <PickupMarker lat={pickup.lat} lng={pickup.lng} label="Pickup" permanent={false} />
        <HospitalMarker lat={hospital.lat} lng={hospital.lng} label={hospital.name} />
        {vehicle && booking.status !== 'completed' && booking.status !== 'cancelled' && (
          <VehicleDot lat={vehicle.lat} lng={vehicle.lng} status="busy" highlighted />
        )}
      </BaseMap>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
        {vehicle && !['completed', 'cancelled'].includes(booking.status) && (
          <a className="text-fleet-available hover:underline" target="_blank" rel="noreferrer" href={googleMapsUrl(vehicle.lat, vehicle.lng)}>
            Ambulance in Google Maps ↗
          </a>
        )}
        <a className="text-fleet-available hover:underline" target="_blank" rel="noreferrer" href={googleMapsUrl(pickup.lat, pickup.lng)}>
          Pickup in Google Maps ↗
        </a>
      </div>

      <StatusTimeline status={booking.status} history={booking.history} createdAt={booking.createdAt} />

      {cancel.error && <Alert tone="error">{errorMessage(cancel.error)}</Alert>}
      <div className="mt-3 flex flex-wrap gap-2">
        {canCancel && (
          <Button
            variant="danger-ghost"
            loading={cancel.isPending}
            onClick={() => {
              if (window.confirm('Cancel this ambulance request?')) cancel.mutate({ id: booking.id, status: 'cancelled' });
            }}
          >
            Cancel request
          </Button>
        )}
        {showDetailsLink && (
          <Link to={ROUTES.booking(booking.id)} className="inline-flex min-h-10 items-center px-1 text-xs font-semibold text-fleet-available hover:underline">
            Open full details
          </Link>
        )}
      </div>
    </div>
  );
}
