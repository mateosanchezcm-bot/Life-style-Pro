import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from '@lsp/api-contracts';
import {
  estimatedOneRepMax,
  lastEntryFor,
  personalRecords,
  weekStart,
  workoutStats,
} from './workoutStats';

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

describe('strength records', () => {
  it('estimates one-rep max with Epley and keeps single reps as-is', () => {
    expect(estimatedOneRepMax(100, 1)).toBe(100);
    expect(estimatedOneRepMax(60, 10)).toBe(80);
  });

  it('keeps the best estimated max per exercise and skips unloaded work', () => {
    const records = personalRecords([
      log('2026-10-20', {
        exercises: [{ exerciseId: 'squat', name: 'Sentadilla', sets: 3, reps: 10, weightKg: 60 }],
      }),
      log('2026-10-27', {
        exercises: [{ exerciseId: 'squat', name: 'Sentadilla', sets: 3, reps: 5, weightKg: 70 }],
      }),
      log('2026-10-28', { exercises: [{ name: 'Flexiones', sets: 3, reps: 20 }] }),
    ]);
    expect(records).toEqual([
      { name: 'Sentadilla', weightKg: 70, reps: 5, oneRepMax: 81.7, on: '2026-10-27' },
    ]);
  });

  it('finds the latest entry of an exercise by id or name', () => {
    const logs = [
      log('2026-10-20', {
        exercises: [{ exerciseId: 'squat', name: 'Sentadilla', sets: 3, reps: 8, weightKg: 50 }],
      }),
      log('2026-10-27', {
        exercises: [{ exerciseId: 'squat', name: 'Sentadilla', sets: 4, reps: 6, weightKg: 55 }],
      }),
    ];
    expect(lastEntryFor(logs, { exerciseId: 'squat', name: 'x' })).toMatchObject({
      sets: 4,
      weightKg: 55,
      on: '2026-10-27',
    });
    expect(lastEntryFor(logs, { name: 'Remo' })).toBeNull();
  });
});
