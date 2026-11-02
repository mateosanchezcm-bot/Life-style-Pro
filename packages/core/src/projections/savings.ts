/**
 * Proyección de ahorro determinista.
 * Fórmula: interés compuesto mensual (tasa anual / 12) con aporte al final de cada mes.
 * El interés de cada mes se redondea a la unidad menor (Math.round) antes de sumarse.
 */

export type SavingsInput = {
  startMinor: number;
  monthlyContributionMinor: number;
  /** Tasa anual en puntos básicos: 1200 = 12 %. */
  annualRateBps: number;
  months: number;
};

export type SavingsPoint = { month: number; balanceMinor: number; interestMinor: number };

export type SavingsProjection = {
  series: SavingsPoint[];
  finalBalanceMinor: number;
  totalContributedMinor: number;
  totalInterestMinor: number;
  assumptions: SavingsInput & { compounding: 'monthly'; contributionTiming: 'end-of-month' };
};

function requireNonNegativeInteger(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} debe ser un entero no negativo; recibido ${value}`);
  }
}

export function projectSavings(input: SavingsInput): SavingsProjection {
  const { startMinor, monthlyContributionMinor, annualRateBps, months } = input;
  requireNonNegativeInteger('startMinor', startMinor);
  requireNonNegativeInteger('monthlyContributionMinor', monthlyContributionMinor);
  requireNonNegativeInteger('annualRateBps', annualRateBps);
  requireNonNegativeInteger('months', months);
  if (months < 1) throw new RangeError('months debe ser al menos 1');

  const series: SavingsPoint[] = [];
  let balance = startMinor;
  let totalInterest = 0;
  for (let month = 1; month <= months; month++) {
    const interest = Math.round((balance * annualRateBps) / 120_000);
    balance += interest + monthlyContributionMinor;
    totalInterest += interest;
    series.push({ month, balanceMinor: balance, interestMinor: interest });
  }

  return {
    series,
    finalBalanceMinor: balance,
    totalContributedMinor: monthlyContributionMinor * months,
    totalInterestMinor: totalInterest,
    assumptions: { ...input, compounding: 'monthly', contributionTiming: 'end-of-month' },
  };
}
