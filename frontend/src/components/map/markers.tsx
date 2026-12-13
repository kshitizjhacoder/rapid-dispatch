import { divIcon } from 'leaflet';
import { CircleMarker, Marker, Tooltip } from 'react-leaflet';
import type { ReactNode } from 'react';
import type { MapStatus } from '@/types';

export const FLEET_COLOR: Record<MapStatus, string> = {
  available: '#1f6feb',
  busy: '#e8251a',
  breakdown: '#8a939b',
};

export const FLEET_LABEL: Record<MapStatus, string> = {
  available: 'Available',
  busy: 'On a trip',
  breakdown: 'Broken down',
};

const pickupIcon = divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;background:#0b0c0d;border:3px solid #fff;border-radius:4px;box-shadow:0 1px 4px #0006"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const hospitalIcon = divIcon({
  className: '',
  html: '<svg width="22" height="22" viewBox="0 0 28 28" style="filter:drop-shadow(0 1px 2px #0006)"><rect width="28" height="28" rx="6" fill="#e8251a"/><path d="M11 6h6v5h5v6h-5v5h-6v-5H6v-6h5z" fill="#fff"/></svg>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export function PickupMarker({ lat, lng, label, permanent = true }: { lat: number; lng: number; label: string; permanent?: boolean }) {
  return (
    <Marker position={[lat, lng]} icon={pickupIcon} zIndexOffset={1000} keyboard={false}>
      <Tooltip direction="top" offset={[0, -10]} permanent={permanent}>
        {label}
      </Tooltip>
    </Marker>
  );
}

export function HospitalMarker({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  return (
    <Marker position={[lat, lng]} icon={hospitalIcon} zIndexOffset={900} keyboard={false}>
      <Tooltip direction="top" offset={[0, -12]}>
        {label}
      </Tooltip>
    </Marker>
  );
}

/** An ambulance as a coloured dot; highlighted when it is the one in focus. */
export function VehicleDot({
  lat,
  lng,
  status,
  highlighted = false,
  children,
  onClick,
}: {
  lat: number;
  lng: number;
  status: MapStatus;
  highlighted?: boolean;
  children?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <CircleMarker
      center={[lat, lng]}
      radius={highlighted ? 11 : 7}
      pathOptions={{ color: '#fff', weight: highlighted ? 3 : 2, fillColor: FLEET_COLOR[status], fillOpacity: 1 }}
      eventHandlers={onClick ? { click: onClick } : undefined}
    >
      {children}
    </CircleMarker>
  );
}
