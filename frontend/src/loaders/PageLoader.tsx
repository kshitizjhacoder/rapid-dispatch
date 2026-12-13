import { Spinner } from '@/components/ui';

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="grid flex-1 place-items-center p-10 text-muted">
      <Spinner label={label} />
    </div>
  );
}
