import { Link } from 'react-router';
import { BookingsTable } from '@/components/booking/BookingsTable';
import { HistoryFilters } from '@/components/booking/HistoryFilters';
import { EmptyState } from '@/components/common/EmptyState';
import { Pagination } from '@/components/common/Pagination';
import { Alert } from '@/components/ui';
import { HISTORY_PAGE_SIZE } from '@/constants/config';
import { ROUTES } from '@/constants/routes';
import { useBookingList } from '@/hooks/useBookings';
import { toListQuery, useHistoryFilters } from '@/hooks/useHistoryFilters';
import { PageContainer } from '@/layout/PageContainer';
import { PageLoader } from '@/loaders/PageLoader';
import { errorMessage } from '@/utils/errors';

export default function MyBookingsPage() {
  const { filters, update } = useHistoryFilters();
  const list = useBookingList(toListQuery(filters, '', HISTORY_PAGE_SIZE));
  const filtered = Boolean(filters.status || filters.priority);

  return (
    <PageContainer title="My bookings" lead="Your past and current ambulance requests, newest first.">
      <HistoryFilters filters={filters} onChange={update} />
      {list.error ? (
        <Alert tone="error">{errorMessage(list.error)}</Alert>
      ) : !list.data ? (
        <PageLoader />
      ) : list.data.total === 0 ? (
        <EmptyState title={filtered ? 'No bookings match these filters' : 'No bookings yet'}>
          {filtered ? (
            'Try a different status or priority.'
          ) : (
            <Link to={ROUTES.book} className="font-semibold text-fleet-available hover:underline">
              Book an ambulance
            </Link>
          )}
        </EmptyState>
      ) : (
        <>
          <BookingsTable bookings={list.data.data} />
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
