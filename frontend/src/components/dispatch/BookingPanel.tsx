import { useState } from 'react';
import { PriorityPill } from '@/components/common/PriorityPill';
import { StatusTimeline } from '@/components/common/StatusTimeline';
import { Alert, Button } from '@/components/ui';
import { ADMIN_CANCELLABLE, NEXT_ACTION_LABEL, NEXT_STATUS, STATUS_LABEL } from '@/constants/booking';
import { clockTime, formatKm, formatPhone, timeAgo } from '@/helpers/format';
import { googleMapsUrl } from '@/helpers/maps';
import { useChangeStatus } from '@/hooks/useBookings';
import { suggestionFromConflict, useAssign } from '@/hooks/useDispatch';
import type { BookingDetail, Suggestion } from '@/types';
import { errorCode, errorMessage } from '@/utils/errors';
import { SuggestionCard } from './SuggestionCard';

interface Notice {
  tone: 'error' | 'success';
  title: string;
  text: string;
}

interface BookingPanelProps {
  booking: BookingDetail;
  suggestion: Suggestion | null | undefined;
  suggestionLoading: boolean;
  now: number;
}

/** Details of the selected booking with the admin's actions. */
export function BookingPanel({ booking, suggestion, suggestionLoading, now }: BookingPanelProps) {
  const assign = useAssign();
  const changeStatus = useChangeStatus();
  const [notice, setNotice] = useState<Notice | null>(null);
  const waiting = booking.status === 'requested';
  const next = NEXT_STATUS[booking.status];

  const confirmAssign = (s: Suggestion) => {
    setNotice(null);
    assign.mutate(
      { bookingId: booking.id, vehicleId: s.vehicle.id },
      {
        onSuccess: () =>
          setNotice({ tone: 'success', title: 'Ambulance assigned', text: `${s.vehicle.registrationNumber} is on the way. ${booking.patientName} gets an SMS with the driver's number.` }),
        onError: (err) => {
          const fresh = suggestionFromConflict(err);
          if (fresh !== undefined) {
            setNotice({
              tone: 'error',
              title: 'That ambulance was just taken',
              text: fresh
                ? `${s.vehicle.registrationNumber} is no longer available. Next nearest: ${fresh.vehicle.registrationNumber}, ${fresh.etaMinutes} min.`
                : `${s.vehicle.registrationNumber} is no longer available, and no other ambulance is free.`,
            });
          } else if (errorCode(err) === 'BOOKING_NOT_ASSIGNABLE') {
            setNotice({ tone: 'error', title: 'Already handled', text: errorMessage(err) });
          } else {
            setNotice({ tone: 'error', title: 'Could not assign', text: errorMessage(err) });
          }
        },
      },
    );
  };

  const move = (to: BookingDetail['status']) => {
    if (to === 'cancelled' && !window.confirm(`Cancel the booking for ${booking.patientName}?`)) return;
    setNotice(null);
    changeStatus.mutate(
      { id: booking.id, status: to },
      {
        onSuccess: () =>
          setNotice(
            to === 'completed'
              ? { tone: 'success', title: 'Trip completed', text: `${booking.vehicle?.registrationNumber ?? 'The ambulance'} is free again. Patient notified by SMS.` }
              : to === 'cancelled'
                ? { tone: 'success', title: 'Booking cancelled', text: booking.vehicle ? `${booking.vehicle.registrationNumber} is available again.` : 'No ambulance was involved.' }
                : { tone: 'success', title: STATUS_LABEL[to], text: `${booking.patientName}'s trip moved to "${STATUS_LABEL[to]}".` },
          ),
        onError: (err) => setNotice({ tone: 'error', title: 'Could not update', text: errorMessage(err) }),
      },
    );
  };

  return (
    <div>
      {notice && (
        <Alert tone={notice.tone} title={notice.title} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      <PriorityPill priority={booking.priority} />
      <h2 className="mt-1.5 text-[20px]">{booking.patientName}</h2>
      <p className="text-xs text-muted">
        {booking.pickup.address} → {booking.hospital.name}, {booking.hospital.address}
      </p>

      <dl className="my-3 grid grid-cols-[7.5em_minmax(0,1fr)] gap-x-2.5 gap-y-1 text-xs">
        <dt className="text-muted">Phone</dt>
        <dd>
          <a href={`tel:${booking.patientPhone}`} className="hover:underline">
            {formatPhone(booking.patientPhone)}
          </a>
        </dd>
        <dt className="text-muted">Requested</dt>
        <dd>
          {clockTime(booking.createdAt)} ({timeAgo(booking.createdAt, now)}) by {booking.requestedBy.name}
        </dd>
        <dt className="text-muted">Status</dt>
        <dd className="font-semibold">{STATUS_LABEL[booking.status]}</dd>
        {booking.vehicle && booking.driver && (
          <>
            <dt className="text-muted">Ambulance</dt>
            <dd>
              {booking.vehicle.registrationNumber} · {booking.vehicle.type}
            </dd>
            <dt className="text-muted">Driver</dt>
            <dd>
              {booking.driver.name}
              <br />
              <span className="text-muted">{formatPhone(booking.driver.phone)}</span>
            </dd>
            <dt className="text-muted">Distance</dt>
            <dd>
              {formatKm(booking.toPickupKm)} to pickup{booking.etaMinutes != null && ` · ETA ${booking.etaMinutes} min`}
            </dd>
          </>
        )}
      </dl>

      {waiting &&
        (suggestion ? (
          <>
            <SuggestionCard suggestion={suggestion} critical={booking.priority === 'critical'} />
            <Button variant="primary" size="lg" block loading={assign.isPending} onClick={() => confirmAssign(suggestion)}>
              Confirm {suggestion.vehicle.registrationNumber}
            </Button>
          </>
        ) : suggestionLoading ? (
          <p className="my-3.5 text-xs text-muted">Finding the nearest ambulance…</p>
        ) : (
          <Alert tone="error" title="No ambulance available">
            Every ambulance is on a trip or broken down. This updates automatically.
          </Alert>
        ))}

      <div className="mt-2.5 flex flex-wrap gap-2">
        {next && (
          <Button variant="dark" className="flex-[1_1_140px]" loading={changeStatus.isPending && changeStatus.variables?.status === next} onClick={() => move(next)}>
            {NEXT_ACTION_LABEL[booking.status]}
          </Button>
        )}
        {ADMIN_CANCELLABLE.includes(booking.status) && (
          <Button
            variant="danger-ghost"
            className="flex-[1_1_140px]"
            loading={changeStatus.isPending && changeStatus.variables?.status === 'cancelled'}
            onClick={() => move('cancelled')}
          >
            Cancel booking
          </Button>
        )}
      </div>

      <a
        href={googleMapsUrl(booking.pickup.lat, booking.pickup.lng)}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-block text-xs font-semibold text-fleet-available hover:underline"
      >
        Pickup in Google Maps ↗
      </a>

      <StatusTimeline status={booking.status} history={booking.history} createdAt={booking.createdAt} />
    </div>
  );
}
