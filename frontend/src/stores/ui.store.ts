import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark';

function systemTheme(): Theme {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

interface UiState {
  /** null: follow the system setting. */
  theme: Theme | null;
  toggleTheme: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      theme: null,
      toggleTheme: () => set({ theme: resolveTheme(get().theme) === 'dark' ? 'light' : 'dark' }),
    }),
    { name: 'rapid-dispatch.ui' },
  ),
);

export function resolveTheme(theme: Theme | null): Theme {
  return theme ?? systemTheme();
}

/** Keeps <html data-theme> in step with the store. */
export function applyTheme(theme: Theme | null): void {
  document.documentElement.dataset.theme = resolveTheme(theme);
}
