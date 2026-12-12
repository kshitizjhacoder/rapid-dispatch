import { useLocation, useNavigate } from 'react-router';
import { HOME_BY_ROLE } from '@/constants/routes';
import type { AuthSession } from '@/types';

/** After sign-in: back to the page that asked for it, otherwise the role's home. */
export function usePostLoginRedirect() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return (session: AuthSession) => navigate(from ?? HOME_BY_ROLE[session.user.role], { replace: true });
}
