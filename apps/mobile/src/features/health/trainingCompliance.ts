import type { FitnessScheduledSession, FitnessTrainingPlan } from '@lsp/api-contracts';

export type DayState =
  | 'completed'
  | 'in_progress'
  | 'pending'
  | 'skipped'
  | 'future'
  | 'rescheduled'
  | 'rest'
  | 'unplanned';

export type MonthlyMetrics = {
  due: number;
  completed: number;
  pending: number;
  skipped: number;
  percentage: number | null;
};

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseDateKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

export function addDays(value: string, amount: number): string {
  const date = parseDateKey(value);
  if (!date || !Number.isInteger(amount)) throw new Error('Fecha inválida.');
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}

export function monthStart(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), 1, 12);
}

export function shiftMonth(value: Date, amount: number): Date {
  return new Date(value.getFullYear(), value.getMonth() + amount, 1, 12);
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function monthCells(value: Date): (string | null)[] {
  const year = value.getFullYear();
  const month = value.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = (new Date(year, month, 1).getDay() + 6) % 7;
  const total = Math.ceil((leading + daysInMonth) / 7) * 7;
  return Array.from({ length: total }, (_, index) => {
    const day = index - leading + 1;
    return day < 1 || day > daysInMonth
      ? null
      : `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  });
}

function isoWeekday(key: string): number {
  const date = parseDateKey(key);
  if (!date) return 0;
  return date.getDay() === 0 ? 7 : date.getDay();
}

export function getDayState(
  key: string,
  today: string,
  plans: FitnessTrainingPlan[],
  sessions: FitnessScheduledSession[],
): DayState {
  const onDate = sessions.filter((session) => session.scheduled_on === key);
  if (onDate.some((session) => session.status === 'completed')) return 'completed';
  if (onDate.some((session) => session.status === 'in_progress')) return 'in_progress';
  if (onDate.some((session) => session.status === 'skipped')) return 'skipped';
  if (onDate.some((session) => session.status === 'scheduled'))
    return key > today ? 'future' : 'pending';
  if (
    sessions.some(
      (session) => session.original_scheduled_on === key && session.scheduled_on !== key,
    )
  )
    return 'rescheduled';

  const coveringPlans = plans.filter((plan) => plan.starts_on <= key && plan.ends_on >= key);
  if (
    coveringPlans.length > 0 &&
    coveringPlans.every((plan) => !plan.weekdays.includes(isoWeekday(key)))
  )
    return 'rest';
  return 'unplanned';
}

export function getMonthlyMetrics(
  sessions: FitnessScheduledSession[],
  start: string,
  end: string,
  today: string,
): MonthlyMetrics {
  const due = sessions.filter(
    (session) =>
      session.scheduled_on >= start &&
      session.scheduled_on <= end &&
      session.scheduled_on <= today &&
      ['scheduled', 'in_progress', 'completed', 'skipped'].includes(session.status),
  );
  const completed = due.filter((session) => session.status === 'completed').length;
  const skipped = due.filter((session) => session.status === 'skipped').length;
  const pending = due.filter(
    (session) => session.status === 'scheduled' || session.status === 'in_progress',
  ).length;
  return {
    due: due.length,
    completed,
    pending,
    skipped,
    percentage: due.length === 0 ? null : Math.round((completed / due.length) * 100),
  };
}

export function getCompletedStreak(sessions: FitnessScheduledSession[], today: string): number {
  const due = sessions
    .filter((session) => session.scheduled_on <= today)
    .sort((a, b) => b.scheduled_on.localeCompare(a.scheduled_on));
  let streak = 0;
  for (const session of due) {
    if (
      session.scheduled_on === today &&
      session.status !== 'completed' &&
      session.status !== 'skipped'
    )
      continue;
    if (session.status !== 'completed') break;
    streak += 1;
  }
  return streak;
}
