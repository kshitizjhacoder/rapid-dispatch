import { Link, useParams } from 'react-router';
import { BookingTracker } from '@/components/booking/BookingTracker';
import { Alert, Card } from '@/components/ui';
import { HOME_BY_ROLE, ROUTES } from '@/constants/routes';
import { bookingRef } from '@/helpers/format';
import { useBooking } from '@/hooks/useBookings';
import { PageContainer } from '@/layout/PageContainer';
import { PageLoader } from '@/loaders/PageLoader';
import { useAuthStore } from '@/stores/auth.store';
import { errorMessage } from '@/utils/errors';

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const role = useAuthStore((s) => s.user?.role ?? 'user');
  const booking = useBooking(id);
  const back = role === 'admin' ? ROUTES.adminHistory : ROUTES.myBookings;

  return (
    <PageContainer
      title={booking.data ? `Booking ${bookingRef(booking.data.id)}` : 'Booking'}
      actions={
        <Link to={back} className="text-xs font-semibold text-fleet-available hover:underline">
          ← Back to {role === 'admin' ? 'history' : 'my bookings'}
        </Link>
      }
    >
      <Card className="mx-auto max-w-[640px]">
        {booking.data ? (
          <BookingTracker booking={booking.data} />
        ) : booking.isLoading ? (
          <PageLoader />
        ) : (
          <>
            <Alert tone="error">{errorMessage(booking.error)}</Alert>
            <Link to={HOME_BY_ROLE[role]} className="text-xs font-semibold text-fleet-available hover:underline">
              Go home
            </Link>
          </>
        )}
      </Card>
    </PageContainer>
  );
}
