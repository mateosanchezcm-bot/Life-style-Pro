export function potentialSavingsMinor(currentMinor: string, targetMinor: string): string | null {
  if (!/^\d+$/.test(currentMinor) || !/^\d+$/.test(targetMinor)) return null;
  const current = BigInt(currentMinor);
  const target = BigInt(targetMinor);
  return current > target ? (current - target).toString() : null;
}

/** Share of the month already elapsed (0–100) for `monthStart` (YYYY-MM-01) as of `today` (YYYY-MM-DD). */
export function monthElapsedPercent(monthStart: string, today: string): number {
  const month = monthStart.slice(0, 7);
  if (today.slice(0, 7) < month) return 0;
  if (today.slice(0, 7) > month) return 100;
  const [year, monthNumber] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year!, monthNumber!, 0)).getUTCDate();
  return Math.round((Number(today.slice(8, 10)) * 100) / days);
}

/** Income of the month not yet given a budget; negative when budgets exceed income. */
export function unassignedMinor(incomeMinor: string, budgetMinors: string[]): bigint {
  return budgetMinors.reduce((rest, value) => rest - BigInt(value), BigInt(incomeMinor));
}

export type BudgetStatus = 'ok' | 'watch' | 'over';

/** Over at or past the limit; watch when spending runs 10+ points ahead of the month's pace. */
export function budgetStatus(spentPercent: number, monthPacePercent: number): BudgetStatus {
  if (spentPercent >= 100) return 'over';
  if (spentPercent > monthPacePercent + 10) return 'watch';
  return 'ok';
}

/** What can still be spent per day, today included; null when `monthStart` is not today's month. */
export function dailyAllowanceMinor(
  remainingMinor: bigint,
  monthStart: string,
  today: string,
): bigint | null {
  if (monthStart.slice(0, 7) !== today.slice(0, 7)) return null;
  if (remainingMinor <= 0n) return 0n;
  const [year, monthNumber] = monthStart.slice(0, 7).split('-').map(Number);
  const days = new Date(Date.UTC(year!, monthNumber!, 0)).getUTCDate();
  const daysLeft = BigInt(days - Number(today.slice(8, 10)) + 1);
  return remainingMinor / daysLeft;
}
