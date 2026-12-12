import { describe, expect, it } from 'vitest';
import { buildSteps } from '@/components/common/StatusTimeline';
import type { StatusHistoryEntry } from '@/types';

const h = (from: StatusHistoryEntry['fromStatus'], to: StatusHistoryEntry['toStatus'], at: string): StatusHistoryEntry => ({
  fromStatus: from,
  toStatus: to,
  changedAt: at,
  changedBy: null,
});

describe('buildSteps', () => {
  it('marks earlier steps done, the current one now, and the rest to do', () => {
    const steps = buildSteps('en_route', [h('requested', 'assigned', 't2'), h('assigned', 'en_route', 't3')], 't1');
    expect(steps.map((s) => [s.status, s.state, s.at])).toEqual([
      ['requested', 'done', 't1'],
      ['assigned', 'done', 't2'],
      ['en_route', 'now', 't3'],
      ['at_pickup', 'todo', undefined],
      ['to_hospital', 'todo', undefined],
      ['completed', 'todo', undefined],
    ]);
  });

  it('shows a completed trip as fully done', () => {
    const steps = buildSteps('completed', [], 't1');
    expect(steps.at(-1)).toMatchObject({ status: 'completed', state: 'done' });
  });

  it('ends a cancelled trip at Cancelled, keeping only the steps it reached', () => {
    const steps = buildSteps('cancelled', [h('requested', 'assigned', 't2'), h('assigned', 'cancelled', 't3')], 't1');
    expect(steps.map((s) => [s.status, s.state])).toEqual([
      ['requested', 'done'],
      ['assigned', 'done'],
      ['cancelled', 'now'],
    ]);
  });
});
