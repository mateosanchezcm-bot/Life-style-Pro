import type { WorkoutLog } from '@lsp/api-contracts';

export type HomeSummary = {
  balanceMinor: bigint;
  /** Share of all monthly limits already spent, or null without limits. */
  budgetUsedPercent: number | null;
  workoutsLast7Days: number;
  lastWorkoutDaysAgo: number | null;
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Figures for the Home "your day" card, computed exactly from data already loaded. */
export function homeSummary(input: {
  today: string;
  balances: string[];
  budgets: { spentMinor: string; limitMinor: string }[];
  workouts: WorkoutLog[];
}): HomeSummary {
  const balanceMinor = input.balances.reduce((sum, value) => sum + BigInt(value), 0n);
  const limit = input.budgets.reduce((sum, budget) => sum + BigInt(budget.limitMinor), 0n);
  const spent = input.budgets.reduce((sum, budget) => sum + BigInt(budget.spentMinor), 0n);
  const done = input.workouts.filter((log) => log.performed_on <= input.today);
  const last = done.reduce<string | null>(
    (max, log) => (!max || log.performed_on > max ? log.performed_on : max),
    null,
  );
  return {
    balanceMinor,
    budgetUsedPercent: limit > 0n ? Number((spent * 100n) / limit) : null,
    workoutsLast7Days: done.filter((log) => daysBetween(log.performed_on, input.today) < 7).length,
    lastWorkoutDaysAgo: last ? daysBetween(last, input.today) : null,
  };
}
