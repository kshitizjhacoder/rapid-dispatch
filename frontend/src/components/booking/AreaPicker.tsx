import type { Location } from '@/types';
import { cn } from '@/utils/cn';

interface AreaPickerProps {
  locations: Location[];
  value: number | null;
  onChange: (id: number) => void;
  error?: string | undefined;
}

/** The preset pickup areas as toggle chips. */
export function AreaPicker({ locations, value, onChange, error }: AreaPickerProps) {
  return (
    <fieldset className="mb-3.5">
      <legend className="mb-1 text-xs font-semibold">Pickup area</legend>
      <div className="flex flex-wrap gap-2">
        {locations.map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={value === l.id}
            onClick={() => onChange(l.id)}
            title={l.address}
            className={cn(
              'min-h-9 rounded-full border-[1.5px] px-3 text-xs',
              value === l.id ? 'border-ink bg-ink text-bg' : 'border-line bg-bg hover:border-muted',
            )}
          >
            {l.name}
          </button>
        ))}
      </div>
      {error && <p className="mt-1 text-xs text-red-ink">{error}</p>}
    </fieldset>
  );
}
