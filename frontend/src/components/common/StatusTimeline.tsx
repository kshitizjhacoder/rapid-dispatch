import { STATUS_FLOW, STATUS_LABEL } from '@/constants/booking';
import { clockTime } from '@/helpers/format';
import type { BookingStatus, StatusHistoryEntry } from '@/types';
import { cn } from '@/utils/cn';

interface StatusTimelineProps {
  status: BookingStatus;
  history: StatusHistoryEntry[];
  createdAt: string;
}

interface Step {
  status: BookingStatus;
  at: string | undefined;
  state: 'done' | 'now' | 'todo';
}

/** The trip's steps in order, with the time each was reached. A cancelled trip ends at "Cancelled". */
export function buildSteps(status: BookingStatus, history: StatusHistoryEntry[], createdAt: string): Step[] {
  const reachedAt = (s: BookingStatus) =>
    s === 'requested' ? createdAt : history.find((h) => h.toStatus === s)?.changedAt;

  if (status === 'cancelled') {
    const reached = STATUS_FLOW.filter((s) => reachedAt(s));
    return [
      ...reached.map((s): Step => ({ status: s, at: reachedAt(s), state: 'done' })),
      { status: 'cancelled', at: reachedAt('cancelled'), state: 'now' },
    ];
  }

  const current = STATUS_FLOW.indexOf(status);
  return STATUS_FLOW.map((s, i) => ({
    status: s,
    at: i <= current ? reachedAt(s) : undefined,
    state: i < current ? 'done' : i === current ? (s === 'completed' ? 'done' : 'now') : 'todo',
  }));
}

export function StatusTimeline({ status, history, createdAt }: StatusTimelineProps) {
  const steps = buildSteps(status, history, createdAt);
  return (
    <ol className="mt-4 space-y-0" aria-label="Trip progress">
      {steps.map((step) => (
        <li
          key={step.status}
          aria-current={step.state === 'now' ? 'step' : undefined}
          className={cn(
            'grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2.5 py-1.5 text-xs',
            step.state === 'todo' ? 'text-muted' : 'text-ink',
            step.state === 'now' && 'font-semibold',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'size-3 justify-self-center rounded-full border-2',
              step.state === 'done' && 'border-ink bg-ink',
              step.state === 'now' && 'border-brand bg-brand shadow-[0_0_0_4px_var(--red-soft)]',
              step.state === 'todo' && 'border-line bg-bg',
            )}
          />
          <span>{STATUS_LABEL[step.status]}</span>
          <time className="whitespace-nowrap text-right text-[11px] font-normal text-muted" dateTime={step.at}>
            {step.at ? clockTime(step.at) : ''}
          </time>
        </li>
      ))}
    </ol>
  );
}
