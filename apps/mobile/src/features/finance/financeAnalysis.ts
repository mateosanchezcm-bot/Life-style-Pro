import type { FinanceDebt, FinanceDebtEvent, FinanceMonthSummary } from '@lsp/api-contracts';

export type Scenario = 'base' | 'conservative' | 'optimistic';
export type Simulation = { incomePct: number; expensePct: number; savingMinor: string };
export type DebtEventLite = Pick<
  FinanceDebtEvent,
  'debt_id' | 'event_kind' | 'amount_minor' | 'occurred_on'
>;
export type FinanceMonthRow = {
  month: string;
  kind: 'historical' | 'estimated';
  incomeMinor: bigint;
  expenseMinor: bigint;
  plannedExpenseMinor: bigint | null;
  netMinor: bigint;
  debtPaidMinor: bigint;
  debtCollectedMinor: bigint;
  balanceMinor: bigint | null;
  debtOutstandingMinor: bigint;
};

const noSimulation: Simulation = { incomePct: 0, expensePct: 0, savingMinor: '0' };

export function sumMinor(values: string[]): bigint {
  return values.reduce((sum, value) => sum + BigInt(value), 0n);
}

export function averageMinor(values: string[]): bigint {
  return values.length ? sumMinor(values) / BigInt(values.length) : 0n;
}

export function scenarioFlows(
  summaries: FinanceMonthSummary[],
  scenario: Scenario,
  simulation: Simulation = noSimulation,
): { incomeMinor: bigint; expenseMinor: bigint } {
  let income = averageMinor(summaries.map((month) => month.income_minor));
  let expense = averageMinor(summaries.map((month) => month.expense_minor));
  if (scenario === 'conservative') {
    income -= income / 10n;
    expense += expense / 10n;
  } else if (scenario === 'optimistic') expense -= expense / 10n;
  income = (income * BigInt(100 + simulation.incomePct)) / 100n;
  expense = (expense * BigInt(100 + simulation.expensePct)) / 100n;
  expense -= BigInt(simulation.savingMinor || '0');
  return { incomeMinor: income, expenseMinor: expense > 0n ? expense : 0n };
}

export function projectMonthlyNet(
  summaries: FinanceMonthSummary[],
  scenario: Scenario,
  simulatedMonthlySaving: string,
): bigint {
  const flows = scenarioFlows(summaries, scenario, {
    ...noSimulation,
    savingMinor: simulatedMonthlySaving,
  });
  return flows.incomeMinor - flows.expenseMinor;
}

export function nextMonthStart(monthStart: string, offset = 1): string {
  const [year, month] = monthStart.split('-').map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
}

function plannedExpense(summary: FinanceMonthSummary): bigint | null {
  const total = sumMinor(
    summary.categories.filter((item) => item.kind === 'expense').map((item) => item.budget_minor),
  );
  return total > 0n ? total : null;
}

/** Pending balance of debts in one direction just before `beforeDate` (exclusive), from original minus events. */
export function debtOutstandingBefore(
  debts: FinanceDebt[],
  events: DebtEventLite[],
  beforeDate: string,
  direction: FinanceDebt['direction'] = 'i_owe',
): bigint {
  let total = 0n;
  for (const debt of debts) {
    if (debt.direction !== direction || debt.created_at.slice(0, 10) >= beforeDate) continue;
    const reduced = sumMinor(
      events
        .filter((event) => event.debt_id === debt.id && event.occurred_on < beforeDate)
        .map((event) => event.amount_minor),
    );
    const pending = BigInt(debt.original_minor) - reduced;
    total += pending > 0n ? pending : 0n;
  }
  return total;
}

/**
 * Real monthly rows. Balance is rebuilt backwards from the current PEN balance using each month's
 * ledger net, so it is only available when the period ends in the current month.
 */
export function historicalRows(input: {
  summaries: FinanceMonthSummary[];
  debts: FinanceDebt[];
  events: DebtEventLite[];
  currentBalanceMinor: string;
  endsInCurrentMonth: boolean;
}): FinanceMonthRow[] {
  const direction = new Map(input.debts.map((debt) => [debt.id, debt.direction]));
  const rows = input.summaries.map((summary): FinanceMonthRow => {
    const end = nextMonthStart(summary.month_start);
    const inMonth = input.events.filter(
      (event) =>
        event.event_kind === 'payment' &&
        event.occurred_on >= summary.month_start &&
        event.occurred_on < end,
    );
    const income = BigInt(summary.income_minor);
    const expense = BigInt(summary.expense_minor);
    return {
      month: summary.month_start,
      kind: 'historical',
      incomeMinor: income,
      expenseMinor: expense,
      plannedExpenseMinor: plannedExpense(summary),
      netMinor: income - expense,
      debtPaidMinor: sumMinor(
        inMonth.filter((e) => direction.get(e.debt_id) === 'i_owe').map((e) => e.amount_minor),
      ),
      debtCollectedMinor: sumMinor(
        inMonth.filter((e) => direction.get(e.debt_id) === 'owed_to_me').map((e) => e.amount_minor),
      ),
      balanceMinor: null,
      debtOutstandingMinor: debtOutstandingBefore(input.debts, input.events, end),
    };
  });
  if (input.endsInCurrentMonth) {
    // shortcut: future-dated ledger entries after the current month are ignored; add an SQL series if they become common.
    let balance = BigInt(input.currentBalanceMinor);
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      rows[index].balanceMinor = balance;
      balance -= rows[index].netMinor;
    }
  }
  return rows;
}

function monthlyInstallment(debt: FinanceDebt): bigint {
  if (!debt.installment_minor) return 0n;
  const amount = BigInt(debt.installment_minor);
  if (debt.installment_frequency === 'weekly') return (amount * 52n) / 12n;
  if (debt.installment_frequency === 'biweekly') return (amount * 26n) / 12n;
  return amount;
}

/** Deterministic estimate: average flows with scenario/simulation, debts amortised by their own installment and simple monthly interest. */
export function projectionRows(input: {
  summaries: FinanceMonthSummary[];
  debts: FinanceDebt[];
  months: number;
  scenario: Scenario;
  simulation: Simulation;
  startMonth: string;
  startBalanceMinor: string;
}): FinanceMonthRow[] {
  const flows = scenarioFlows(input.summaries, input.scenario, input.simulation);
  const latest = input.summaries[input.summaries.length - 1];
  const planned = latest ? plannedExpense(latest) : null;
  const owed = input.debts
    .filter((debt) => debt.direction === 'i_owe' && debt.agreement_status !== 'settled')
    .map((debt) => ({
      pending: BigInt(debt.outstanding_minor),
      installment: monthlyInstallment(debt),
      bps: BigInt(debt.interest_bps ?? 0),
    }));
  let balance = BigInt(input.startBalanceMinor);
  return Array.from({ length: input.months }, (_, index): FinanceMonthRow => {
    let paid = 0n;
    for (const debt of owed) {
      if (debt.pending <= 0n) continue;
      const withInterest = debt.pending + (debt.pending * debt.bps) / 120000n;
      const payment = debt.installment < withInterest ? debt.installment : withInterest;
      debt.pending = withInterest - payment;
      paid += payment;
    }
    const net = flows.incomeMinor - flows.expenseMinor;
    balance += net;
    return {
      month: nextMonthStart(input.startMonth, index + 1),
      kind: 'estimated',
      incomeMinor: flows.incomeMinor,
      expenseMinor: flows.expenseMinor,
      plannedExpenseMinor: planned,
      netMinor: net,
      debtPaidMinor: paid,
      debtCollectedMinor: 0n,
      balanceMinor: balance,
      debtOutstandingMinor: owed.reduce((sum, debt) => sum + debt.pending, 0n),
    };
  });
}

export type AmortizationRow = {
  occurredOn: string;
  kind: FinanceDebtEvent['event_kind'];
  amountMinor: bigint;
  remainingMinor: bigint;
};

export function amortizationRows(
  originalMinor: string,
  events: FinanceDebtEvent[],
): AmortizationRow[] {
  let remaining = BigInt(originalMinor);
  return [...events]
    .sort((a, b) =>
      a.occurred_on === b.occurred_on
        ? a.created_at.localeCompare(b.created_at)
        : a.occurred_on.localeCompare(b.occurred_on),
    )
    .map((event) => {
      remaining -= BigInt(event.amount_minor);
      return {
        occurredOn: event.occurred_on,
        kind: event.event_kind,
        amountMinor: BigInt(event.amount_minor),
        remainingMinor: remaining,
      };
    });
}

export function minorToDecimal(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  return `${sign}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}

export function financeRowsToCsv(rows: FinanceMonthRow[]): string {
  const money = (value: bigint | null) => (value === null ? '' : minorToDecimal(value));
  const header =
    'mes,tipo,ingresos_pen,gastos_pen,presupuesto_planificado_pen,neto_pen,pagos_deuda_pen,cobros_prestamos_pen,saldo_pen,deuda_pendiente_pen';
  const lines = rows.map((row) =>
    [
      row.month.slice(0, 7),
      row.kind === 'historical' ? 'historico' : 'estimado',
      money(row.incomeMinor),
      money(row.expenseMinor),
      money(row.plannedExpenseMinor),
      money(row.netMinor),
      money(row.debtPaidMinor),
      money(row.debtCollectedMinor),
      money(row.balanceMinor),
      money(row.debtOutstandingMinor),
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

export function monthLabel(monthStart: string): string {
  const [year, month] = monthStart.split('-').map(Number);
  return new Intl.DateTimeFormat('es-PE', { month: 'short' }).format(new Date(year, month - 1, 1));
}
