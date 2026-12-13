import type { Suggestion } from '@/types';

/** The ambulance the system recommends, for the admin to confirm. */
export function SuggestionCard({ suggestion, critical }: { suggestion: Suggestion; critical: boolean }) {
  const reason = critical
    ? suggestion.alsFallback
      ? 'Nearest BLS: no ALS is free right now'
      : 'Nearest ALS (critical needs ALS)'
    : 'Nearest ambulance';
  return (
    <div className="my-3.5 rounded-xl bg-panel p-3.5">
      <small className="block text-[11px] text-muted">{reason}</small>
      <div className="my-1 font-display text-[17px] font-bold">
        {suggestion.vehicle.registrationNumber} · {suggestion.vehicle.type}
      </div>
      <div className="flex flex-wrap gap-4 text-[11px] text-muted">
        <span>
          <b className="block font-display text-sm text-ink">{suggestion.distanceKm.toFixed(1)} km</b>by road
        </span>
        <span>
          <b className="block font-display text-sm text-ink">{suggestion.etaMinutes} min</b>ETA
        </span>
        <span>
          <b className="block font-display text-sm text-ink">{suggestion.driver.name}</b>driver
        </span>
      </div>
    </div>
  );
}
