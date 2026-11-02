import { describe, expect, it } from 'vitest';
import type { FinanceDebt, FinanceDebtEvent } from '@lsp/api-contracts';
import {
  amortizationRows,
  averageMinor,
  debtOutstandingBefore,
  financeRowsToCsv,
  historicalRows,
  minorToDecimal,
  monthLabel,
  projectionRows,
  projectMonthlyNet,
  scenarioFlows,
} from './financeAnalysis';

const months = [
  {
    month_start: '2026-01-01',
    income_minor: '10001',
    expense_minor: '4000',
    transaction_count: 2,
    categories: [],
  },
  {
    month_start: '2026-02-01',
    income_minor: '9999',
    expense_minor: '6000',
    transaction_count: 2,
    categories: [
      {
        category_id: 'c1',
        name: 'Hogar',
        kind: 'expense' as const,
        icon: 'home',
        amount_minor: '6000',
        transaction_count: 1,
        budget_minor: '7000',
      },
    ],
  },
];

const debt = (over: Partial<FinanceDebt>): FinanceDebt => ({
  id: 'd1',
  direction: 'i_owe',
  counterparty: 'Banco',
  original_minor: '10000',
  outstanding_minor: '6000',
  due_on: null,
  installment_minor: null,
  installment_frequency: null,
  interest_bps: null,
  notes: '',
  agreement_status: 'agreed',
  created_at: '2026-01-05T10:00:00Z',
  ...over,
});
const event = (over: Partial<FinanceDebtEvent>): FinanceDebtEvent => ({
  id: 'e',
  debt_id: 'd1',
  event_kind: 'payment',
  amount_minor: '1000',
  occurred_on: '2026-01-20',
  note: '',
  created_at: '2026-01-20T00:00:00Z',
  ...over,
});

describe('finance analysis exact minor-unit math', () => {
  it('averages with deterministic integer truncation', () => {
    expect(averageMinor(['10001', '9999'])).toBe(10000n);
    expect(averageMinor([])).toBe(0n);
  });

  it('keeps scenario and temporary savings arithmetic in minor units', () => {
    expect(projectMonthlyNet(months, 'base', '250')).toBe(5250n);
    expect(projectMonthlyNet(months, 'conservative', '0')).toBe(3500n);
    expect(projectMonthlyNet(months, 'optimistic', '0')).toBe(5500n);
  });

  it('applies simulator percentages and never yields negative expense', () => {
    expect(
      scenarioFlows(months, 'base', { incomePct: 10, expensePct: -20, savingMinor: '0' }),
    ).toEqual({ incomeMinor: 11000n, expenseMinor: 4000n });
    expect(
      scenarioFlows(months, 'base', { incomePct: 0, expensePct: 0, savingMinor: '99999' })
        .expenseMinor,
    ).toBe(0n);
  });

  it('formats month labels using local calendar date', () => {
    expect(monthLabel('2026-01-01')).toMatch(/ene/i);
  });

  it('rebuilds month-end balances backwards and splits debt flows by direction', () => {
    const debts = [debt({}), debt({ id: 'd2', direction: 'owed_to_me', original_minor: '500' })];
    const events = [
      event({}),
      event({ id: 'e2', debt_id: 'd2', amount_minor: '200', occurred_on: '2026-02-03' }),
    ];
    const rows = historicalRows({
      summaries: months,
      debts,
      events,
      currentBalanceMinor: '50000',
      endsInCurrentMonth: true,
    });
    expect(rows.map((row) => row.balanceMinor)).toEqual([46001n, 50000n]);
    expect(rows[0].debtPaidMinor).toBe(1000n);
    expect(rows[1].debtCollectedMinor).toBe(200n);
    expect(rows[0].debtOutstandingMinor).toBe(9000n);
    expect(rows[1].plannedExpenseMinor).toBe(7000n);
    expect(rows[0].plannedExpenseMinor).toBeNull();
    expect(
      historicalRows({
        summaries: months,
        debts,
        events,
        currentBalanceMinor: '1',
        endsInCurrentMonth: false,
      })[1].balanceMinor,
    ).toBeNull();
  });

  it('ignores debts created after the cut-off date', () => {
    expect(
      debtOutstandingBefore([debt({ created_at: '2026-03-01T00:00:00Z' })], [], '2026-02-01'),
    ).toBe(0n);
  });

  it('projects balance and amortises debt with installment plus simple monthly interest', () => {
    const rows = projectionRows({
      summaries: months,
      debts: [
        debt({ outstanding_minor: '120000', installment_minor: '50000', interest_bps: 1200 }),
      ],
      months: 3,
      scenario: 'base',
      simulation: { incomePct: 0, expensePct: 0, savingMinor: '0' },
      startMonth: '2026-02-01',
      startBalanceMinor: '1000',
    });
    expect(rows.map((row) => row.month)).toEqual(['2026-03-01', '2026-04-01', '2026-05-01']);
    expect(rows.map((row) => row.balanceMinor)).toEqual([6000n, 11000n, 16000n]);
    // 120000 +1% = 121200 -50000 = 71200; +712 = 71912 -50000 = 21912; +219 = 22131 paid in full
    expect(rows.map((row) => row.debtOutstandingMinor)).toEqual([71200n, 21912n, 0n]);
    expect(rows[2].debtPaidMinor).toBe(22131n);
    expect(rows.every((row) => row.kind === 'estimated' && row.plannedExpenseMinor === 7000n)).toBe(
      true,
    );
  });

  it('builds amortization history in chronological order', () => {
    const rows = amortizationRows('10000', [
      event({ id: 'b', occurred_on: '2026-02-01', amount_minor: '3000' }),
      event({ id: 'a', occurred_on: '2026-01-01', amount_minor: '2000' }),
      event({ id: 'c', event_kind: 'settlement', occurred_on: '2026-03-01', amount_minor: '5000' }),
    ]);
    expect(rows.map((row) => row.remainingMinor)).toEqual([8000n, 5000n, 0n]);
  });

  it('exports exact decimal CSV with historical and estimated rows', () => {
    expect(minorToDecimal(-5n)).toBe('-0.05');
    const csv = financeRowsToCsv(
      historicalRows({
        summaries: months.slice(0, 1),
        debts: [],
        events: [],
        currentBalanceMinor: '123456',
        endsInCurrentMonth: true,
      }),
    );
    expect(csv.split('\n')[1]).toBe('2026-01,historico,100.01,40.00,,60.01,0.00,0.00,1234.56,0.00');
  });
});
