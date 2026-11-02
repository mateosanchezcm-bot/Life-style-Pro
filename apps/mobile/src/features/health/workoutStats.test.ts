import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from '@lsp/api-contracts';
import { weekStart, workoutStats } from './workoutStats';

const log = (performed_on: string, over: Partial<WorkoutLog> = {}): WorkoutLog => ({
  id: performed_on,
  title: 'Sesión',
  performed_on,
  duration_minutes: 30,
  exercises: [{ exerciseId: 'squat', name: 'Sentadilla', sets: 3, reps: 10 }],
  notes: '',
  created_at: `${performed_on}T10:00:00Z`,
  ...over,
});

describe('workout progress stats', () => {
  it('finds the monday of the week', () => {
    expect(weekStart('2026-11-02')).toBe('2026-11-02'); // Monday
    expect(weekStart('2026-11-08')).toBe('2026-11-02'); // Sunday
  });

  it('aggregates only real logs within windows and ignores future dates', () => {
    const stats = workoutStats(
      [
        log('2026-11-02'),
        log('2026-10-28', {
          duration_minutes: null,
          exercises: [{ name: 'Flexiones', sets: 2, reps: 15 }],
        }),
        log('2026-10-01'),
        log('2026-11-05'),
      ],
      '2026-11-02',
      2,
    );
    expect(stats.sessions7).toBe(2);
    expect(stats.sessions30).toBe(2);
    expect(stats.minutes30).toBe(30);
    expect(stats.volume30).toBe(60);
    expect(stats.weekly).toEqual([
      { weekStart: '2026-10-26', sessions: 1, volume: 30 },
      { weekStart: '2026-11-02', sessions: 1, volume: 30 },
    ]);
    expect(stats.topExercises.map((item) => item.name)).toEqual(['Sentadilla', 'Flexiones']);
  });
});
