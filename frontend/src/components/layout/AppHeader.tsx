import { useQueryClient } from '@tanstack/react-query';
import { NavLink, useNavigate } from 'react-router';
import { LogoMark } from '@/components/common/Logo';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { ROUTES } from '@/constants/routes';
import { useAuthStore } from '@/stores/auth.store';
import type { UserRole } from '@/types';
import { cn } from '@/utils/cn';

const NAV: Record<UserRole, { to: string; label: string; end?: boolean }[]> = {
  user: [
    { to: ROUTES.book, label: 'Book ambulance' },
    { to: ROUTES.myBookings, label: 'My bookings' },
  ],
  admin: [
    { to: ROUTES.admin, label: 'Dispatch board', end: true },
    { to: ROUTES.adminHistory, label: 'History' },
  ],
};

export function AppHeader() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const signOut = () => {
    logout();
    queryClient.clear();
    navigate(ROUTES.login, { replace: true });
  };

  return (
    <header className="sticky top-0 z-[1100] flex flex-wrap items-center gap-x-5 gap-y-1.5 bg-brand-strong px-[max(2vw,16px)] py-1.5 text-white shadow-[0_1px_6px_#0003]">
      <div className="flex items-center gap-2 font-display text-[15px] font-bold tracking-tight">
        <LogoMark size={24} />
        RapidDispatch
      </div>

      {user && (
        <nav aria-label="Main" className="flex flex-wrap gap-1">
          {NAV[user.role].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end ?? false}
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-9 items-center rounded-lg px-3 text-[13px] font-medium',
                  isActive ? 'bg-white font-semibold text-brand-deep' : 'text-[#ffe1de] hover:bg-black/10 hover:text-white',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      )}

      <div className="ml-auto flex flex-wrap items-center gap-3 text-xs text-[#ffe1de]">
        {user && (
          <span>
            <span className="font-semibold text-white">{user.name}</span>
            {user.role === 'admin' && <span className="ml-1.5 rounded bg-black/20 px-1.5 py-0.5 text-[11px]">Admin</span>}
          </span>
        )}
        <ThemeToggle />
        {user && (
          <button
            type="button"
            onClick={signOut}
            className="min-h-8 rounded-lg px-2.5 text-xs font-semibold text-white hover:bg-black/10"
          >
            Sign out
          </button>
        )}
      </div>
    </header>
  );
}
