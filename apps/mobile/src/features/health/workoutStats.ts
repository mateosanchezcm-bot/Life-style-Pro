import type { WorkoutLog } from '@lsp/api-contracts';

export type WorkoutStats = {
  sessions7: number;
  sessions30: number;
  minutes30: number;
  volume30: number;
  weekly: { weekStart: string; sessions: number; volume: number }[];
  topExercises: { name: string; sessions: number; volume: number }[];
};

function shiftDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Monday of the ISO week that contains `isoDate`. */
export function weekStart(isoDate: string): string {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return shiftDays(isoDate, -((day + 6) % 7));
}

const volumeOf = (log: WorkoutLog) =>
  log.exercises.reduce((sum, exercise) => sum + exercise.sets * exercise.reps, 0);

/** Progress from real workout logs only; volume = series × repeticiones (no load is recorded). */
export function workoutStats(logs: WorkoutLog[], today: string, weeks = 8): WorkoutStats {
  const from7 = shiftDays(today, -6);
  const from30 = shiftDays(today, -29);
  const last30 = logs.filter((log) => log.performed_on >= from30 && log.performed_on <= today);
  const firstWeek = shiftDays(weekStart(today), -7 * (weeks - 1));
  const weekly = Array.from({ length: weeks }, (_, index) => ({
    weekStart: shiftDays(firstWeek, index * 7),
    sessions: 0,
    volume: 0,
  }));
  for (const log of logs) {
    if (log.performed_on > today) continue;
    const bucket = weekly.find((week) => week.weekStart === weekStart(log.performed_on));
    if (!bucket) continue;
    bucket.sessions += 1;
    bucket.volume += volumeOf(log);
  }
  const byExercise = new Map<string, { name: string; sessions: number; volume: number }>();
  for (const log of last30)
    for (const exercise of log.exercises) {
      const key = exercise.exerciseId ?? exercise.name.trim().toLowerCase();
      const entry = byExercise.get(key) ?? { name: exercise.name, sessions: 0, volume: 0 };
      entry.sessions += 1;
      entry.volume += exercise.sets * exercise.reps;
      byExercise.set(key, entry);
    }
  return {
    sessions7: last30.filter((log) => log.performed_on >= from7).length,
    sessions30: last30.length,
    minutes30: last30.reduce((sum, log) => sum + (log.duration_minutes ?? 0), 0),
    volume30: last30.reduce((sum, log) => sum + volumeOf(log), 0),
    weekly,
    topExercises: [...byExercise.values()]
      .sort((a, b) => b.sessions - a.sessions || b.volume - a.volume)
      .slice(0, 5),
  };
}
