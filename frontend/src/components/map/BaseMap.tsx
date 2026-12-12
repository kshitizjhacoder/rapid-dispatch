import type { LatLngBoundsExpression, LatLngExpression } from 'leaflet';
import { useEffect, type ReactNode } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { MAP_CENTER, MAP_ZOOM } from '@/constants/config';
import { cn } from '@/utils/cn';

/** CARTO tiles show OpenStreetMap data and, unlike tile.openstreetmap.org, allow app use without a key. */
const TILE_URL = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

/** Fits the view to the given points whenever their key changes (not on every poll). */
function FitToPoints({ points, fitKey }: { points: LatLngExpression[]; fitKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0]!, 14);
    else map.fitBounds(points as LatLngBoundsExpression, { padding: [40, 40], maxZoom: 15 });
    // Only refit when the selection changes.
  }, [fitKey, map]);
  return null;
}

/** Leaflet sizes itself once; tell it when the container changes size (layout shifts, sidebar). */
function KeepSized() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

interface BaseMapProps {
  className?: string;
  fitPoints?: LatLngExpression[];
  fitKey?: string;
  label: string;
  children?: ReactNode;
}

export function BaseMap({ className, fitPoints = [], fitKey = '', label, children }: BaseMapProps) {
  return (
    // Outer box: sized and positioned by the caller. Inner box: always 'relative' so the map fills it.
    // (One element with both 'relative' and the caller's 'absolute' collapsed the board map to 0px.)
    <div className={cn('isolate overflow-hidden', className)} role="region" aria-label={label}>
      <div className="relative h-full w-full">
      <MapContainer center={MAP_CENTER} zoom={MAP_ZOOM} scrollWheelZoom className="absolute inset-0">
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} subdomains="abcd" maxZoom={19} />
        <KeepSized />
        <FitToPoints points={fitPoints} fitKey={fitKey} />
        {children}
      </MapContainer>
      </div>
    </div>
  );
}
