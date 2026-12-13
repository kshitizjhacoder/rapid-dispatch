import { SelectField, TextField } from '@/components/ui';
import { PRIORITY_LABEL } from '@/constants/booking';
import type { HistoryFilters as Filters, StatusFilter } from '@/hooks/useHistoryFilters';
import { BOOKING_PRIORITIES, type BookingPriority } from '@/types';

interface HistoryFiltersProps {
  filters: Filters;
  searchInput?: string;
  onSearchInput?: (value: string) => void;
  onChange: (patch: Partial<Filters>) => void;
}

/** Status and priority filters, plus the vehicle/driver search when `onSearchInput` is given (admin). */
export function HistoryFilters({ filters, searchInput, onSearchInput, onChange }: HistoryFiltersProps) {
  return (
    <div className="mb-4 flex flex-wrap items-end gap-x-2.5">
      {onSearchInput && (
        <TextField
          wrapperClassName="flex-[1_1_260px] mb-0"
          label="Search"
          type="search"
          placeholder="Vehicle number or driver name, e.g. TS09EA1004 or Ravi"
          autoComplete="off"
          value={searchInput ?? ''}
          onChange={(e) => onSearchInput(e.target.value)}
        />
      )}
      <SelectField
        wrapperClassName="mb-0 min-w-[150px]"
        label="Status"
        value={filters.status}
        onChange={(e) => onChange({ status: e.target.value as StatusFilter })}
      >
        <option value="">All statuses</option>
        <option value="active">In progress</option>
        <option value="completed">Completed</option>
        <option value="cancelled">Cancelled</option>
      </SelectField>
      <SelectField
        wrapperClassName="mb-0 min-w-[150px]"
        label="Priority"
        value={filters.priority}
        onChange={(e) => onChange({ priority: e.target.value as BookingPriority | '' })}
      >
        <option value="">All priorities</option>
        {BOOKING_PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABEL[p]}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
