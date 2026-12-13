import { useState } from 'react';
import { BookingForm } from '@/components/booking/BookingForm';
import { BookingTracker } from '@/components/booking/BookingTracker';
import { EmptyState } from '@/components/common/EmptyState';
import { Alert, Card } from '@/components/ui';
import { ACTIVE_STATUSES } from '@/constants/booking';
import { useBooking, useBookingList } from '@/hooks/useBookings';
import { PageContainer } from '@/layout/PageContainer';
import { PageLoader } from '@/loaders/PageLoader';
import { errorMessage } from '@/utils/errors';

export default function BookPage() {
  const [createdId, setCreatedId] = useState<string | null>(null);
  // The latest trip still in progress, so returning to the page shows it.
  const active = useBookingList({ status: [...ACTIVE_STATUSES], limit: 1, sort: 'recent' }, { poll: true });
  const trackedId = createdId ?? active.data?.data[0]?.id;
  const tracked = useBooking(trackedId);

  return (
    <PageContainer
      title="Book an ambulance"
      lead="Tell us who needs help and where. A dispatcher assigns the nearest ambulance and you get an SMS."
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card>
          <BookingForm onCreated={(b) => setCreatedId(b.id)} />
        </Card>
        <Card aria-label="Current trip">
          {tracked.data ? (
            <BookingTracker booking={tracked.data} showDetailsLink />
          ) : tracked.isLoading || active.isLoading ? (
            <PageLoader label="Loading your trip…" />
          ) : tracked.error ? (
            <Alert tone="error">{errorMessage(tracked.error)}</Alert>
          ) : (
            <EmptyState title="No trip in progress">Your booking will appear here with live updates.</EmptyState>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}
