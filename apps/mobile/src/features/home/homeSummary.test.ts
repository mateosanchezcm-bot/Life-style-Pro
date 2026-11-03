import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from '@lsp/api-contracts';
import { homeSummary } from './homeSummary';

const log = (performed_on: string): WorkoutLog => ({
  id: performed_on,
  title: 'Sesión',
  performed_on,
  duration_minutes: 30,
  exercises: [],
  notes: '',
  created_at: `${performed_on}T10:00:00Z`,
});

describe('home summary', () => {
  it('adds account balances and budget usage exactly', () => {
    const result = homeSummary({
      today: '2026-11-10',
      balances: ['1000050', '-20000'],
      budgets: [
        { spentMinor: '3000', limitMinor: '10000' },
        { spentMinor: '6000', limitMinor: '10000' },
      ],
      workouts: [],
    });
    expect(result.balanceMinor).toBe(980050n);
    expect(result.budgetUsedPercent).toBe(45);
  });

  it('has no budget usage when there are no limits', () => {
    const result = homeSummary({ today: '2026-11-10', balances: [], budgets: [], workouts: [] });
    expect(result.budgetUsedPercent).toBeNull();
    expect(result.lastWorkoutDaysAgo).toBeNull();
  });

  it('counts workouts of the last 7 days and days since the last one, ignoring future logs', () => {
    const result = homeSummary({
      today: '2026-11-10',
      balances: [],
      budgets: [],
      workouts: [log('2026-11-12'), log('2026-11-09'), log('2026-11-04'), log('2026-11-01')],
    });
    expect(result.workoutsLast7Days).toBe(2);
    expect(result.lastWorkoutDaysAgo).toBe(1);
  });
});
