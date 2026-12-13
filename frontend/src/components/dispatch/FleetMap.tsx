import { Polyline, Popup } from 'react-leaflet';
import { BaseMap } from '@/components/map/BaseMap';
import { FLEET_COLOR, FLEET_LABEL, HospitalMarker, PickupMarker, VehicleDot } from '@/components/map/markers';
import { formatPhone } from '@/helpers/format';
import { googleMapsUrl } from '@/helpers/maps';
import type { Booking, LatLng, Vehicle } from '@/types';

interface FleetMapProps {
  vehicles: Vehicle[];
  booking: Booking | undefined;
  /** The suggested or assigned ambulance for the selected booking. */
  focus: (LatLng & { id: string }) | undefined;
  onSetCondition: (vehicle: Vehicle, condition: Vehicle['condition']) => void;
  conditionPendingId: string | undefined;
}

function Legend() {
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex flex-wrap gap-3 rounded-[10px] bg-card px-2.5 py-1.5 text-[11px] shadow-[0_2px_10px_#0003]">
      {(['available', 'busy', 'breakdown'] as const).map((s) => (
        <span key={s} className="inline-flex items-center gap-1">
          <i className="inline-block size-2.5 rounded-full border-2 border-white shadow-[0_0_0_1px_#0004]" style={{ background: FLEET_COLOR[s] }} />
          {FLEET_LABEL[s]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <i className="inline-block size-2.5 rounded-[3px] border-2 border-white bg-[#0b0c0d] shadow-[0_0_0_1px_#0004]" />
        Pickup
      </span>
    </div>
  );
}

export function FleetMap({ vehicles, booking, focus, onSetCondition, conditionPendingId }: FleetMapProps) {
  const fitPoints: [number, number][] = booking
    ? [[booking.pickup.lat, booking.pickup.lng], ...(focus ? [[focus.lat, focus.lng] as [number, number]] : [])]
    : [];

  return (
    <div className="relative h-full min-h-[420px]">
      <BaseMap label="Fleet map" className="absolute inset-0" fitPoints={fitPoints} fitKey={`${booking?.id}:${focus?.id}`}>
        {vehicles.map((v) => (
          <VehicleDot key={v.id} lat={v.lat} lng={v.lng} status={v.mapStatus} highlighted={v.id === focus?.id}>
            <Popup>
              <div className="min-w-44 text-xs leading-relaxed">
                <b className="font-display text-sm">{v.registrationNumber}</b> · {v.type}
                <br />
                {FLEET_LABEL[v.mapStatus]} · {v.odometerKm.toLocaleString()} km
                <br />
                {v.driver ? `${v.driver.name}, ${formatPhone(v.driver.phone)}` : 'No driver assigned'}
                <br />
                <a href={googleMapsUrl(v.lat, v.lng)} target="_blank" rel="noreferrer" className="font-semibold">
                  Open in Google Maps ↗
                </a>
                {v.availability !== 'busy' && (
                  <button
                    type="button"
                    disabled={conditionPendingId === v.id}
                    onClick={() => onSetCondition(v, v.condition === 'active' ? 'breakdown' : 'active')}
                    className="mt-1.5 block w-full rounded-md border border-line px-2 py-1 font-semibold hover:bg-panel disabled:opacity-50"
                  >
                    {v.condition === 'active' ? 'Mark broken down' : 'Mark back in service'}
                  </button>
                )}
              </div>
            </Popup>
          </VehicleDot>
        ))}
        {booking && (
          <>
            <PickupMarker lat={booking.pickup.lat} lng={booking.pickup.lng} label={`Pickup: ${booking.pickup.address}`} />
            <HospitalMarker lat={booking.hospital.lat} lng={booking.hospital.lng} label={booking.hospital.name} />
            {focus && (
              <Polyline
                positions={[
                  [focus.lat, focus.lng],
                  [booking.pickup.lat, booking.pickup.lng],
                ]}
                pathOptions={{ color: '#0b0c0d', weight: 3, dashArray: '6 8' }}
              />
            )}
          </>
        )}
      </BaseMap>
      <Legend />
    </div>
  );
}
