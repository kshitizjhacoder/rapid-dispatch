import { useSearchParams } from 'react-router';
import { ACTIVE_STATUSES } from '@/constants/booking';
import { BOOKING_PRIORITIES, type BookingListQuery, type BookingPriority, type BookingStatus } from '@/types';

export type StatusFilter = '' | 'active' | 'completed' | 'cancelled';

export interface HistoryFilters {
  q: string;
  status: StatusFilter;
  priority: BookingPriority | '';
  page: number;
}

const STATUS_FILTERS: StatusFilter[] = ['', 'active', 'completed', 'cancelled'];

function statusesFor(filter: StatusFilter): BookingStatus[] | undefined {
  if (filter === 'active') return [...ACTIVE_STATUSES];
  return filter ? [filter] : undefined;
}

/** History filters kept in the URL (?q=&status=&priority=&page=), so back/forward and links keep them. */
export function useHistoryFilters() {
  const [params, setParams] = useSearchParams();

  const rawStatus = params.get('status') ?? '';
  const rawPriority = params.get('priority') ?? '';
  const filters: HistoryFilters = {
    q: params.get('q') ?? '',
    status: (STATUS_FILTERS as string[]).includes(rawStatus) ? (rawStatus as StatusFilter) : '',
    priority: (BOOKING_PRIORITIES as readonly string[]).includes(rawPriority) ? (rawPriority as BookingPriority) : '',
    page: Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1),
  };

  /** Any change other than the page itself goes back to page 1. */
  const update = (patch: Partial<HistoryFilters>) => {
    const next = { ...filters, ...patch };
    if (!('page' in patch)) next.page = 1;
    const out = new URLSearchParams();
    if (next.q) out.set('q', next.q);
    if (next.status) out.set('status', next.status);
    if (next.priority) out.set('priority', next.priority);
    if (next.page > 1) out.set('page', String(next.page));
    setParams(out, { replace: !('page' in patch) });
  };

  return { filters, update };
}

export function toListQuery(filters: HistoryFilters, search: string, limit: number): BookingListQuery {
  return {
    q: search.trim() || undefined,
    status: statusesFor(filters.status),
    priority: filters.priority ? [filters.priority] : undefined,
    page: filters.page,
    limit,
    sort: 'recent',
  };
}
