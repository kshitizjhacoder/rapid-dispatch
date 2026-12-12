import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { ROUTES } from '@/constants/routes';
import { AppLayout } from '@/layout/AppLayout';
import NotFoundPage from '@/pages/NotFoundPage';
import { GuestOnly, HomeRedirect, RequireAuth } from './guards';

const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const SignupPage = lazy(() => import('@/pages/auth/SignupPage'));
const BookPage = lazy(() => import('@/pages/booking/BookPage'));
const BookingDetailPage = lazy(() => import('@/pages/booking/BookingDetailPage'));
const MyBookingsPage = lazy(() => import('@/pages/bookings/MyBookingsPage'));
const DispatchBoardPage = lazy(() => import('@/pages/dispatch/DispatchBoardPage'));
const AdminHistoryPage = lazy(() => import('@/pages/history/AdminHistoryPage'));

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomeRedirect />} />
        <Route path={ROUTES.login} element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path={ROUTES.signup} element={<GuestOnly><SignupPage /></GuestOnly>} />

        {/* User */}
        <Route path={ROUTES.book} element={<RequireAuth role="user"><BookPage /></RequireAuth>} />
        <Route path={ROUTES.myBookings} element={<RequireAuth role="user"><MyBookingsPage /></RequireAuth>} />

        {/* Both roles: users see only their own */}
        <Route path={ROUTES.bookingPattern} element={<RequireAuth><BookingDetailPage /></RequireAuth>} />

        {/* Admin */}
        <Route path={ROUTES.admin} element={<RequireAuth role="admin"><DispatchBoardPage /></RequireAuth>} />
        <Route path={ROUTES.adminHistory} element={<RequireAuth role="admin"><AdminHistoryPage /></RequireAuth>} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
