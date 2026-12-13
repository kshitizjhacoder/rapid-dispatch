export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="flex-none">
      <rect width="28" height="28" rx="7" fill="#fff" />
      <path d="M11 6h6v5h5v6h-5v5h-6v-5H6v-6h5z" fill="#e8251a" />
    </svg>
  );
}
