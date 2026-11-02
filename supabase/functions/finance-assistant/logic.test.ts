import { describe, expect, it } from 'vitest';
import {
  buildFacts,
  decimalToMinor,
  modelInput,
  validateAssistantOutput,
  validateAssistantRequest,
  type AssistantContext,
} from './logic';

const ctx: AssistantContext = {
  today: '2026-11-02',
  accounts: [{ id: 'acc', name: 'Cuenta sueldo', balanceMinor: '100000' }],
  categories: [
    { id: 'food', name: 'Comida', kind: 'expense' },
    { id: 'salary', name: 'Sueldo', kind: 'income' },
  ],
  debts: [{ id: 'debt', counterparty: 'Juan', direction: 'i_owe', outstandingMinor: '5000' }],
  months: [
    { month: '2026-09-01', incomeMinor: '300000', expenseMinor: '200000' },
    { month: '2026-10-01', incomeMinor: '300000', expenseMinor: '250000' },
    { month: '2026-11-01', incomeMinor: '0', expenseMinor: '10000' },
  ],
};
const expense = (proposal: Record<string, unknown>) => ({
  reply: 'Preparé el gasto para que lo confirmes.',
  intent: 'propose_transaction',
  proposal: { kind: 'expense', amount: '25.50', categoryId: 'food', ...proposal },
});

describe('finance assistant request validation', () => {
  it('accepts a bounded message and short history', () => {
    expect(validateAssistantRequest({ message: '  gasté 20 en menú ', history: [] })).toEqual({
      message: 'gasté 20 en menú',
      history: [],
    });
    expect(validateAssistantRequest({ message: '' })).toBeNull();
    expect(validateAssistantRequest({ message: 'x'.repeat(501) })).toBeNull();
    expect(
      validateAssistantRequest({ message: 'hola', history: [{ role: 'system', text: 'x' }] }),
    ).toBeNull();
  });
});

describe('finance assistant deterministic facts', () => {
  it('computes balances and projections in exact minor units', () => {
    const facts = buildFacts(ctx);
    expect(facts.currentBalance).toBe('1000.00');
    expect(facts.averageMonthlyNet).toBe('466.66');
    expect(facts.projectedBalance.months3).toBe('2399.98');
    expect(facts.debtsOwed).toBe('50.00');
  });

  it('does not send account balances or debt minor strings beyond what is needed', () => {
    const input = modelInput(ctx, { message: 'hola', history: [] });
    expect(input.accounts).toEqual([{ id: 'acc', name: 'Cuenta sueldo' }]);
    expect(input.debts[0].outstanding).toBe('50.00');
  });

  it('parses decimal amounts strictly', () => {
    expect(decimalToMinor('25.5')).toBe(2550n);
    expect(decimalToMinor('25,50')).toBe(2550n);
    expect(decimalToMinor('-3')).toBeNull();
    expect(decimalToMinor('1e5')).toBeNull();
    expect(decimalToMinor(25)).toBeNull();
  });
});

describe('finance assistant output validation', () => {
  it('accepts a proposal that matches the user rows and defaults to today and the only account', () => {
    const result = validateAssistantOutput(expense({}), ctx);
    expect(result?.proposal).toEqual({
      type: 'transaction',
      kind: 'expense',
      amountMinor: '2550',
      categoryId: 'food',
      categoryName: 'Comida',
      accountId: 'acc',
      accountName: 'Cuenta sueldo',
      occurredOn: '2026-11-02',
      note: '',
    });
  });

  it('downgrades to clarify when the model invents ids, mismatches kinds or dates', () => {
    for (const bad of [
      { categoryId: 'salary' },
      { categoryId: 'unknown' },
      { accountId: 'someone-else' },
      { occurredOn: '2026-12-01' },
      { occurredOn: '2026-02-30' },
      { amount: '0' },
    ]) {
      const result = validateAssistantOutput(expense(bad), ctx);
      expect(result?.intent).toBe('clarify');
      expect(result?.proposal).toBeNull();
      expect(result?.notice).toBeTruthy();
    }
  });

  it('rejects debt payments above the outstanding balance', () => {
    const payment = (amount: string) =>
      validateAssistantOutput(
        {
          reply: 'Listo para confirmar.',
          intent: 'propose_debt_payment',
          proposal: { kind: 'debt_payment', amount, debtId: 'debt' },
        },
        ctx,
      );
    expect(payment('50.00')?.proposal).toMatchObject({ type: 'debt_payment', amountMinor: '5000' });
    expect(payment('50.01')?.proposal).toBeNull();
  });

  it('drops proposals on plain answers and rejects malformed output', () => {
    expect(
      validateAssistantOutput(
        { reply: 'Tu saldo es 1000.00 PEN.', intent: 'answer', proposal: expense({}).proposal },
        ctx,
      )?.proposal,
    ).toBeNull();
    expect(validateAssistantOutput({ reply: '', intent: 'answer' }, ctx)).toBeNull();
    expect(validateAssistantOutput({ reply: 'ok', intent: 'run_sql' }, ctx)).toBeNull();
  });
});
