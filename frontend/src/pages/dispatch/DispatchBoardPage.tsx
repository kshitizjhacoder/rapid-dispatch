import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { BookingPanel } from '@/components/dispatch/BookingPanel';
import { BookingQueue } from '@/components/dispatch/BookingQueue';
import { FleetMap } from '@/components/dispatch/FleetMap';
import { FleetReadout } from '@/components/dispatch/FleetReadout';
import { Alert } from '@/components/ui';
import { ACTIVE_STATUSES } from '@/constants/booking';
import { useBooking, useBookingList } from '@/hooks/useBookings';
import { useDailySummary, useFleet, useSetVehicleCondition, useSuggestion } from '@/hooks/useDispatch';
import { useNow } from '@/hooks/useNow';
import { PageLoader } from '@/loaders/PageLoader';
import { errorMessage } from '@/utils/errors';

const ACTIVE_QUERY = { status: [...ACTIVE_STATUSES], sort: 'priority', limit: 100 } as const;

function LiveIndicator({ updatedAt, now }: { updatedAt: number; now: number }) {
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000));
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
      <i className="size-2 rounded-full bg-[#3ad07a] shadow-[0_0_0_3px_#3ad07a33]" aria-hidden="true" />
      {updatedAt === 0 ? 'Connecting…' : seconds < 2 ? 'Live · updated just now' : `Live · updated ${seconds} s ago`}
    </span>
  );
}

export default function DispatchBoardPage() {
  const now = useNow(1000);
  const [params, setParams] = useSearchParams();
  const active = useBookingList({ ...ACTIVE_QUERY, status: [...ACTIVE_QUERY.status] }, { poll: true });
  const fleet = useFleet();
  const today = useDailySummary();
  const setCondition = useSetVehicleCondition();

  const bookings = useMemo(() => active.data?.data ?? [], [active.data]);
  const waiting = bookings.filter((b) => b.status === 'requested');

  // Selection lives in the URL (?booking=id); default to the most urgent waiting booking.
  const selectedId = params.get('booking') ?? waiting[0]?.id ?? bookings[0]?.id;
  const select = (id: string) => setParams({ booking: id }, { replace: true });

  const detail = useBooking(selectedId);
  const booking = detail.data;
  const suggestion = useSuggestion(selectedId, booking?.status === 'requested');

  const focus = booking?.status === 'requested'
    ? suggestion.data?.suggestion?.vehicle
    : booking?.vehicle && !['completed', 'cancelled'].includes(booking.status)
      ? booking.vehicle
      : undefined;

  useEffect(() => {
    document.title = waiting.length ? `(${waiting.length}) Dispatch board · RapidDispatch` : 'Dispatch board · RapidDispatch';
    return () => {
      document.title = 'RapidDispatch';
    };
  }, [waiting.length]);

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="sr-only">Dispatch board</h1>
      <FleetReadout waiting={waiting.length} fleet={fleet.data?.summary} today={today.data} />

      <div className="grid flex-1 grid-cols-1 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)_minmax(0,340px)]">
        <aside aria-label="Active bookings" className="overflow-y-auto bg-panel p-3 md:max-h-[calc(100vh-150px)]">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-sm">Active bookings</h2>
            <LiveIndicator updatedAt={active.dataUpdatedAt} now={now} />
          </div>
          {active.error && <Alert tone="error">{errorMessage(active.error)}</Alert>}
          {active.isLoading ? (
            <PageLoader />
          ) : (
            <BookingQueue bookings={bookings} selectedId={selectedId} onSelect={select} now={now} />
          )}
          {active.data && active.data.total > active.data.data.length && (
            <p className="mt-3 px-1 text-[11px] text-muted">
              Showing the {active.data.data.length} most urgent of {active.data.total} active bookings.
            </p>
          )}
        </aside>

        <div className="relative min-h-[420px]">
          {fleet.error && (
            <Alert tone="error" className="absolute inset-x-3 top-1 z-[600]">
              {errorMessage(fleet.error)}
            </Alert>
          )}
          <FleetMap
            vehicles={fleet.data?.data ?? []}
            booking={booking}
            focus={focus}
            onSetCondition={(v, condition) => setCondition.mutate({ id: v.id, condition })}
            conditionPendingId={setCondition.isPending ? setCondition.variables?.id : undefined}
          />
          {setCondition.error && (
            <Alert tone="error" className="absolute inset-x-3 bottom-12 z-[600]" onDismiss={() => setCondition.reset()}>
              {errorMessage(setCondition.error)}
            </Alert>
          )}
        </div>

        <aside
          aria-label="Selected booking"
          aria-live="polite"
          className="overflow-y-auto border-t border-line bg-card p-4 md:col-span-2 xl:col-span-1 xl:max-h-[calc(100vh-150px)] xl:border-l xl:border-t-0"
        >
          {booking ? (
            <BookingPanel
              key={booking.id}
              booking={booking}
              suggestion={suggestion.data?.suggestion}
              suggestionLoading={suggestion.isLoading}
              now={now}
            />
          ) : detail.isLoading ? (
            <PageLoader />
          ) : detail.error ? (
            <Alert tone="error">{errorMessage(detail.error)}</Alert>
          ) : (
            <EmptyState title="No active bookings">New requests appear here as soon as they come in.</EmptyState>
          )}
        </aside>
      </div>
    </div>
  );
}
