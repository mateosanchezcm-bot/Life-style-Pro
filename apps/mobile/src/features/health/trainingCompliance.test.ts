import { describe, expect, it } from 'vitest';
import type { FitnessScheduledSession, FitnessTrainingPlan } from '@lsp/api-contracts';
import {
  addDays,
  dateKey,
  getCompletedStreak,
  getDayState,
  getMonthlyMetrics,
  monthCells,
  parseDateKey,
  shiftMonth,
} from './trainingCompliance';

const plan: FitnessTrainingPlan = {
  id: 'plan-a',
  name: 'Fuerza',
  goal: 'strength',
  level: 'beginner',
  duration_minutes: 30,
  weekdays: [1, 3, 5],
  starts_on: '2024-02-01',
  ends_on: '2024-03-31',
  exercises: [{ name: 'Sentadilla', sets: 3, reps: 10 }],
  created_at: '2024-02-01T12:00:00Z',
};
const session = (
  scheduled_on: string,
  status: FitnessScheduledSession['status'],
  extra: Partial<FitnessScheduledSession> = {},
): FitnessScheduledSession => ({
  id: `${scheduled_on}-${status}`,
  plan_id: plan.id,
  scheduled_on,
  original_scheduled_on: null,
  title: plan.name,
  duration_minutes: plan.duration_minutes,
  exercises: plan.exercises,
  status,
  started_at: null,
  workout_log_id: status === 'completed' ? `log-${scheduled_on}` : null,
  created_at: `${scheduled_on}T12:00:00Z`,
  ...extra,
});

describe('training compliance calendar rules', () => {
  it('keeps date-only values local and rejects impossible dates', () => {
    expect(dateKey(new Date(2024, 1, 29, 0))).toBe('2024-02-29');
    expect(parseDateKey('2024-02-29')).not.toBeNull();
    expect(parseDateKey('2023-02-29')).toBeNull();
    expect(addDays('2024-03-31', 1)).toBe('2024-04-01');
  });

  it('builds Monday-first month grids across leap years and year boundaries', () => {
    const february = monthCells(new Date(2024, 1, 15, 12));
    expect(february).toHaveLength(35);
    expect(february[3]).toBe('2024-02-01');
    expect(february[31]).toBe('2024-02-29');
    expect(monthCells(new Date(2021, 1, 15, 12))).toHaveLength(28);
    expect(shiftMonth(new Date(2025, 11, 1, 12), 1)).toEqual(new Date(2026, 0, 1, 12));
    expect(monthCells(shiftMonth(new Date(2025, 11, 1, 12), 1))).toContain('2026-01-31');
  });

  it('classifies completed, pending, skipped, future, and rescheduled occurrences', () => {
    const rows = [
      session('2024-02-05', 'completed'),
      session('2024-02-07', 'scheduled'),
      session('2024-02-09', 'skipped'),
      session('2024-02-12', 'scheduled', { original_scheduled_on: '2024-02-09' }),
    ];
    expect(getDayState('2024-02-05', '2024-02-10', [plan], rows)).toBe('completed');
    expect(getDayState('2024-02-07', '2024-02-10', [plan], rows)).toBe('pending');
    expect(getDayState('2024-02-09', '2024-02-10', [plan], rows)).toBe('skipped');
    expect(getDayState('2024-02-12', '2024-02-10', [plan], rows)).toBe('future');
    expect(getDayState('2024-02-09', '2024-02-10', [plan], [rows[3]!])).toBe('rescheduled');
  });

  it('distinguishes explicit rest days from dates outside any plan', () => {
    expect(getDayState('2024-02-06', '2024-02-10', [plan], [])).toBe('rest');
    expect(getDayState('2024-04-01', '2024-04-01', [plan], [])).toBe('unplanned');
  });

  it('calculates monthly compliance without future or unplanned dates', () => {
    const rows = [
      session('2024-02-05', 'completed'),
      session('2024-02-07', 'in_progress'),
      session('2024-02-09', 'skipped'),
      session('2024-02-12', 'scheduled'),
      session('2024-02-14', 'scheduled'),
    ];
    expect(getMonthlyMetrics(rows, '2024-02-01', '2024-02-29', '2024-02-13')).toEqual({
      due: 4,
      completed: 1,
      pending: 2,
      skipped: 1,
      percentage: 25,
    });
  });

  it('returns no percentage when there are no due sessions', () => {
    expect(
      getMonthlyMetrics(
        [session('2024-02-12', 'scheduled')],
        '2024-02-01',
        '2024-02-29',
        '2024-02-10',
      ).percentage,
    ).toBeNull();
    expect(getMonthlyMetrics([], '2024-02-01', '2024-02-29', '2024-02-29').percentage).toBeNull();
  });

  it('computes consecutive completed planned sessions and stops at missed work', () => {
    const rows = [
      session('2024-02-05', 'completed'),
      session('2024-02-07', 'completed'),
      session('2024-02-09', 'completed'),
      session('2024-02-12', 'scheduled'),
    ];
    expect(getCompletedStreak(rows, '2024-02-12')).toBe(3);
    rows[2] = session('2024-02-09', 'skipped');
    expect(getCompletedStreak(rows, '2024-02-12')).toBe(0);
  });
});
