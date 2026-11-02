import type { WorkoutLog } from '@lsp/api-contracts';

export type BudgetUsage = { name: string; spentMinor: string; limitMinor: string };
export type Insight = { tone: 'alert' | 'info' | 'good'; text: string };

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Local, rule-based nudges from data already on the device; nothing is sent to a model. */
export function homeInsights(input: {
  today: string;
  monthPacePercent: number;
  budgets: BudgetUsage[];
  workouts: WorkoutLog[];
}): Insight[] {
  const insights: Insight[] = [];
  const worst = input.budgets
    .filter((budget) => BigInt(budget.limitMinor) > 0n)
    .map((budget) => ({
      ...budget,
      percent: Number((BigInt(budget.spentMinor) * 100n) / BigInt(budget.limitMinor)),
    }))
    .sort((a, b) => b.percent - a.percent)[0];
  if (worst && worst.percent >= 100)
    insights.push({
      tone: 'alert',
      text: `${worst.name} ya superó su límite del mes (${worst.percent}%).`,
    });
  else if (worst && worst.percent > input.monthPacePercent + 10)
    insights.push({
      tone: 'alert',
      text: `${worst.name} va en ${worst.percent}% de su límite con ${input.monthPacePercent}% del mes transcurrido.`,
    });

  const done = input.workouts.filter((log) => log.performed_on <= input.today);
  const last = done.reduce<string | null>(
    (max, log) => (!max || log.performed_on > max ? log.performed_on : max),
    null,
  );
  const week = done.filter((log) => daysBetween(log.performed_on, input.today) < 7).length;
  if (last && daysBetween(last, input.today) >= 4)
    insights.push({
      tone: 'info',
      text: `Han pasado ${daysBetween(last, input.today)} días desde tu último entrenamiento.`,
    });
  else if (week >= 3)
    insights.push({ tone: 'good', text: `Llevas ${week} entrenamientos en los últimos 7 días.` });
  return insights;
}
