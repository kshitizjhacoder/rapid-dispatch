import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AuthSession, User } from '@/types';

interface AuthState {
  token: string | null;
  user: User | null;
  /** Epoch ms when the token stops working. */
  expiresAt: number | null;
  setSession: (session: AuthSession) => void;
  setUser: (user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      expiresAt: null,
      setSession: ({ token, user, expiresInSeconds }) =>
        set({ token, user, expiresAt: Date.now() + expiresInSeconds * 1000 }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null, expiresAt: null }),
    }),
    {
      name: 'rapid-dispatch.auth',
      storage: createJSONStorage(() => localStorage),
      partialize: ({ token, user, expiresAt }) => ({ token, user, expiresAt }),
      // Drop a stored session that has already expired.
      onRehydrateStorage: () => (state) => {
        if (state?.expiresAt && state.expiresAt <= Date.now()) state.logout();
      },
    },
  ),
);

/** True while a token exists and has not expired. */
export function isSessionValid(state: Pick<AuthState, 'token' | 'expiresAt'>): boolean {
  return Boolean(state.token) && (state.expiresAt === null || state.expiresAt > Date.now());
}
