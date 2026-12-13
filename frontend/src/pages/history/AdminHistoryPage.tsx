import { useEffect, useState } from 'react';
import { BookingsTable } from '@/components/booking/BookingsTable';
import { HistoryFilters } from '@/components/booking/HistoryFilters';
import { EmptyState } from '@/components/common/EmptyState';
import { Pagination } from '@/components/common/Pagination';
import { Alert, Spinner } from '@/components/ui';
import { HISTORY_PAGE_SIZE } from '@/constants/config';
import { useBookingList } from '@/hooks/useBookings';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { toListQuery, useHistoryFilters } from '@/hooks/useHistoryFilters';
import { PageContainer } from '@/layout/PageContainer';
import { PageLoader } from '@/loaders/PageLoader';
import { errorMessage } from '@/utils/errors';

export default function AdminHistoryPage() {
  const { filters, update } = useHistoryFilters();
  const [searchInput, setSearchInput] = useState(filters.q);
  const search = useDebouncedValue(searchInput, 300);

  // Typing settles into the URL after a short pause (and resets to page 1).
  useEffect(() => {
    if (search.trim() !== filters.q) update({ q: search.trim() });
  }, [search]);

  const list = useBookingList(toListQuery(filters, filters.q, HISTORY_PAGE_SIZE));
  const filtered = Boolean(filters.q || filters.status || filters.priority);

  return (
    <PageContainer
      title="Booking history"
      lead="Every booking, newest first. Search by vehicle number or driver name."
      actions={list.isFetching && list.data ? <Spinner className="size-4 text-muted" label="Updating" /> : undefined}
    >
      <HistoryFilters filters={filters} searchInput={searchInput} onSearchInput={setSearchInput} onChange={update} />
      {list.error ? (
        <Alert tone="error">{errorMessage(list.error)}</Alert>
      ) : !list.data ? (
        <PageLoader />
      ) : list.data.total === 0 ? (
        <EmptyState title={filters.q ? `No bookings match “${filters.q}”` : filtered ? 'No bookings match these filters' : 'No bookings yet'}>
          {filters.q && 'Try part of a vehicle number like 1004, or a driver’s first name.'}
        </EmptyState>
      ) : (
        <>
          <BookingsTable bookings={list.data.data} search={filters.q} showRequester />
          <Pagination
            page={list.data.page}
            totalPages={list.data.totalPages}
            total={list.data.total}
            limit={list.data.limit}
            onPage={(page) => update({ page })}
          />
        </>
      )}
    </PageContainer>
  );
}
