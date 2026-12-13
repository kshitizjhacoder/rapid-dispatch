import { resolveTheme, useUiStore } from '@/stores/ui.store';

export function ThemeToggle() {
  const theme = useUiStore((s) => s.theme);
  const toggle = useUiStore((s) => s.toggleTheme);
  const dark = resolveTheme(theme) === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="min-h-8 rounded-lg border border-white/40 px-3 text-xs font-semibold text-white hover:bg-black/10"
    >
      {dark ? 'Light' : 'Dark'}
    </button>
  );
}
