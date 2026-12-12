import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { HOME_BY_ROLE, ROUTES } from '@/constants/routes';
import { isSessionValid, useAuthStore } from '@/stores/auth.store';
import type { UserRole } from '@/types';

/** Signed-in only; with `role`, only that role (others go to their own home). */
export function RequireAuth({ role, children }: { role?: UserRole; children: ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const expiresAt = useAuthStore((s) => s.expiresAt);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (!isSessionValid({ token, expiresAt }) || !user) {
    return <Navigate to={ROUTES.login} replace state={{ from: location.pathname + location.search }} />;
  }
  if (role && user.role !== role) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
  return <>{children}</>;
}

/** Sign-in and sign-up pages: a signed-in user goes straight to their home. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const expiresAt = useAuthStore((s) => s.expiresAt);
  const user = useAuthStore((s) => s.user);
  if (isSessionValid({ token, expiresAt }) && user) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
  return <>{children}</>;
}

/** "/" → the role's home, or sign-in. */
export function HomeRedirect() {
  const user = useAuthStore((s) => s.user);
  return <Navigate to={user ? HOME_BY_ROLE[user.role] : ROUTES.login} replace />;
}
