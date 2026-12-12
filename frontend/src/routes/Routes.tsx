import { Navigate, Route, Routes } from 'react-router';
import { ROUTES } from '@/constants/routes';
import { AppLayout } from '@/layout/AppLayout';
import ComingSoonPage from '@/pages/ComingSoonPage';
import NotFoundPage from '@/pages/NotFoundPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to={ROUTES.login} replace />} />
        <Route path={ROUTES.login} element={<ComingSoonPage title="Sign in" />} />
        <Route path={ROUTES.signup} element={<ComingSoonPage title="Create account" />} />
        <Route path={ROUTES.book} element={<ComingSoonPage title="Book an ambulance" />} />
        <Route path={ROUTES.myBookings} element={<ComingSoonPage title="My bookings" />} />
        <Route path={ROUTES.admin} element={<ComingSoonPage title="Dispatch board" />} />
        <Route path={ROUTES.adminHistory} element={<ComingSoonPage title="Booking history" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
