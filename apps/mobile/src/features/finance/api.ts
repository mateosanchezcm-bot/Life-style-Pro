import type {
  FinanceAccount,
  FinanceAccountType,
  FinanceBudget,
  FinanceCategory,
  FinanceDebt,
  FinanceDebtAgreementEvent,
  FinanceDebtEvent,
  FinanceNegotiableExpense,
  FinanceMonthSummary,
  FinanceTransaction,
  FinanceTransactionKind,
} from '@lsp/api-contracts';
import {
  financeAccountSchema,
  financeBudgetSchema,
  financeCategorySchema,
  financeDebtPaymentSchema,
  financeDebtSchema,
  financeDebtUpdateSchema,
  financeNegotiableExpenseSchema,
  financeTransactionSchema,
} from '@lsp/validation';
import { supabase } from '@/lib/supabase';
import type { DebtEventLite } from './financeAnalysis';

export type FinanceSnapshot = {
  enabled: boolean;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  budgets: FinanceBudget[];
  transactions: FinanceTransaction[];
  summary: FinanceMonthSummary | null;
};

function assertNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function loadFinanceSnapshot(monthStart: string): Promise<FinanceSnapshot> {
  const access = await supabase.rpc('finance_access_enabled');
  assertNoError(access.error);
  if (!access.data) {
    return {
      enabled: false,
      accounts: [],
      categories: [],
      budgets: [],
      transactions: [],
      summary: null,
    };
  }

  const month = new Date(`${monthStart}T00:00:00`);
  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const monthEndString = `${monthEnd.getFullYear()}-${String(monthEnd.getMonth() + 1).padStart(2, '0')}-01`;
  const [accounts, categories, budgets, transactions, summary] = await Promise.all([
    supabase
      .from('finance_account_balances')
      .select(
        'id,name,account_type,currency_code,opening_balance_minor,balance_minor,archived_at,created_at',
      )
      .order('created_at', { ascending: true }),
    supabase
      .from('finance_categories')
      .select('id,name,slug,kind,icon,color,is_system')
      .is('archived_at', null)
      .order('sort_order', { ascending: true }),
    supabase
      .from('finance_budget_rows')
      .select('id,category_id,period_start,amount_minor')
      .eq('period_start', monthStart),
    supabase
      .from('finance_transaction_rows')
      .select(
        'id,kind,amount_minor,occurred_on,note,category_id,account_id,destination_account_id,voided_at',
      )
      .is('voided_at', null)
      .gte('occurred_on', monthStart)
      .lt('occurred_on', monthEndString)
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50),
    supabase.rpc('finance_month_summary', { month_to_summarize: monthStart }),
  ]);
  assertNoError(accounts.error);
  assertNoError(categories.error);
  assertNoError(budgets.error);
  assertNoError(transactions.error);
  assertNoError(summary.error);

  return {
    enabled: true,
    accounts: (accounts.data ?? []) as FinanceAccount[],
    categories: (categories.data ?? []) as FinanceCategory[],
    budgets: (budgets.data ?? []) as FinanceBudget[],
    transactions: (transactions.data ?? []) as FinanceTransaction[],
    summary: summary.data as FinanceMonthSummary,
  };
}

export async function createFinanceTransaction(input: {
  idempotencyKey: string;
  kind: FinanceTransactionKind;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  amountMinor: string;
  occurredOn: string;
  note: string;
}): Promise<void> {
  const value = financeTransactionSchema.parse(input);
  const { error } = await supabase.rpc('finance_create_transaction', {
    p_idempotency_key: value.idempotencyKey,
    p_kind: value.kind,
    p_account_id: value.accountId,
    p_destination_account_id: value.destinationAccountId,
    p_category_id: value.categoryId,
    p_amount_minor: value.amountMinor,
    p_occurred_on: value.occurredOn,
    p_note: value.note,
  });
  assertNoError(error);
}

export async function voidFinanceTransaction(transactionId: string): Promise<void> {
  const { error } = await supabase.rpc('finance_void_transaction', {
    transaction_to_void: transactionId,
  });
  assertNoError(error);
}

export async function createFinanceAccount(input: {
  ownerId: string;
  name: string;
  accountType: FinanceAccountType;
  openingBalanceMinor: string;
}): Promise<void> {
  const { ownerId, ...rawAccount } = input;
  const account = financeAccountSchema.parse(rawAccount);
  const { error } = await supabase.from('finance_accounts').insert({
    owner_id: ownerId,
    name: account.name,
    account_type: account.accountType,
    opening_balance_minor: account.openingBalanceMinor,
  });
  assertNoError(error);
}

export async function createFinanceCategory(input: {
  ownerId: string;
  name: string;
  kind: 'income' | 'expense';
}): Promise<string> {
  const category = financeCategorySchema.parse({ name: input.name, kind: input.kind });
  const { data, error } = await supabase
    .from('finance_categories')
    .insert({
      owner_id: input.ownerId,
      name: category.name,
      kind: category.kind,
      icon: input.kind === 'income' ? 'cash-plus' : 'circle-outline',
      color: '#E3F1E9',
    })
    .select('id')
    .single();
  assertNoError(error);
  if (!data) throw new Error('Category creation returned no identifier.');
  return data.id;
}

export async function upsertFinanceBudget(input: {
  categoryId: string;
  periodStart: string;
  amountMinor: string;
}): Promise<void> {
  const value = financeBudgetSchema.parse(input);
  const { error } = await supabase.rpc('finance_upsert_budget', {
    p_category_id: value.categoryId,
    p_period_start: value.periodStart,
    p_amount_minor: value.amountMinor,
  });
  assertNoError(error);
}

export async function loadFinancePlanning() {
  const [debts, expenses] = await Promise.all([
    supabase
      .from('finance_debts')
      .select(
        'id,direction,counterparty,original_minor,outstanding_minor,due_on,installment_minor,installment_frequency,interest_bps,notes,agreement_status,created_at',
      )
      .order('due_on', { ascending: true, nullsFirst: false }),
    supabase
      .from('finance_negotiable_expenses')
      .select(
        'id,name,provider,current_minor,target_minor,negotiation_type,due_on,status,next_action,follow_up_on,notes,confirmed_savings_minor,source_transaction_id,created_at',
      )
      .order('follow_up_on', { ascending: true, nullsFirst: false }),
  ]);
  assertNoError(debts.error);
  assertNoError(expenses.error);
  return {
    debts: (debts.data ?? []) as FinanceDebt[],
    negotiableExpenses: (expenses.data ?? []) as FinanceNegotiableExpense[],
  };
}

export async function loadFinanceAnalysis(monthStart: string, count: number) {
  const start = new Date(`${monthStart}T00:00:00`);
  const nextMonth = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  const monthEnd = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`;
  const months = Array.from({ length: count }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth() - count + index + 1, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [summaries, planning, debtEvents, accounts] = await Promise.all([
    Promise.all(
      months.map((month) => supabase.rpc('finance_month_summary', { month_to_summarize: month })),
    ),
    loadFinancePlanning(),
    // All events up to the period end: debt evolution needs payments before the period too.
    supabase
      .from('finance_debt_events')
      .select('debt_id,event_kind,amount_minor,occurred_on')
      .lt('occurred_on', monthEnd)
      .order('occurred_on', { ascending: true }),
    supabase.from('finance_account_balances').select('balance_minor,currency_code'),
  ]);
  for (const summary of summaries) assertNoError(summary.error);
  assertNoError(debtEvents.error);
  assertNoError(accounts.error);
  const events = (debtEvents.data ?? []) as DebtEventLite[];
  return {
    summaries: summaries.map((summary) => summary.data as FinanceMonthSummary),
    ...planning,
    debtEvents: events,
    endsInCurrentMonth: monthStart === firstDayOfCurrentMonth(),
    payments: events.filter(
      (event) => event.event_kind === 'payment' && event.occurred_on >= months[0],
    ),
    currentBalanceMinor: (accounts.data ?? [])
      .filter((account) => account.currency_code === 'PEN')
      .reduce((sum, account) => sum + BigInt(account.balance_minor), 0n)
      .toString(),
  };
}

export async function loadFinanceDebtEvents(debtId: string): Promise<FinanceDebtEvent[]> {
  const { data, error } = await supabase.rpc('finance_list_debt_events', { p_debt_id: debtId });
  assertNoError(error);
  return (data ?? []) as FinanceDebtEvent[];
}

export async function loadFinanceDebtAgreementEvents(
  debtId: string,
): Promise<FinanceDebtAgreementEvent[]> {
  const { data, error } = await supabase
    .from('finance_debt_agreement_events')
    .select(
      'id,debt_id,action,counterparty,due_on,installment_minor,installment_frequency,interest_bps,agreement_status,notes,recorded_at',
    )
    .eq('debt_id', debtId)
    .order('recorded_at', { ascending: false });
  assertNoError(error);
  return (data ?? []) as FinanceDebtAgreementEvent[];
}

export async function createFinanceDebt(input: {
  direction: FinanceDebt['direction'];
  counterparty: string;
  originalMinor: string;
  dueOn: string | null;
  installmentMinor: string | null;
  installmentFrequency: FinanceDebt['installment_frequency'];
  interestBps: number | null;
  notes: string;
  agreementStatus: Exclude<FinanceDebt['agreement_status'], 'settled'>;
}) {
  const value = financeDebtSchema.parse(input);
  const { error } = await supabase.rpc('finance_create_debt', {
    p_direction: value.direction,
    p_counterparty: value.counterparty,
    p_original_minor: value.originalMinor,
    p_due_on: value.dueOn,
    p_installment_minor: value.installmentMinor,
    p_installment_frequency: value.installmentFrequency,
    p_interest_bps: value.interestBps,
    p_notes: value.notes,
    p_agreement_status: value.agreementStatus,
  });
  assertNoError(error);
}

export async function updateFinanceDebt(input: {
  id: string;
  counterparty: string;
  dueOn: string | null;
  installmentMinor: string | null;
  installmentFrequency: FinanceDebt['installment_frequency'];
  interestBps: number | null;
  notes: string;
  agreementStatus: Exclude<FinanceDebt['agreement_status'], 'settled'>;
}) {
  const { id, ...raw } = input;
  const value = financeDebtUpdateSchema.parse(raw);
  const { error } = await supabase.rpc('finance_update_debt', {
    p_debt_id: id,
    p_counterparty: value.counterparty,
    p_due_on: value.dueOn,
    p_installment_minor: value.installmentMinor,
    p_installment_frequency: value.installmentFrequency,
    p_interest_bps: value.interestBps,
    p_notes: value.notes,
    p_agreement_status: value.agreementStatus,
  });
  assertNoError(error);
}

export async function recordFinanceDebtPayment(input: {
  idempotencyKey: string;
  debtId: string;
  amountMinor: string;
  occurredOn: string;
  note: string;
}) {
  const value = financeDebtPaymentSchema.parse(input);
  const { error } = await supabase.rpc('finance_record_debt_payment', {
    p_idempotency_key: value.idempotencyKey,
    p_debt_id: value.debtId,
    p_amount_minor: value.amountMinor,
    p_occurred_on: value.occurredOn,
    p_note: value.note,
  });
  assertNoError(error);
}

export async function settleFinanceDebt(debtId: string, occurredOn: string) {
  const { error } = await supabase.rpc('finance_settle_debt', {
    p_debt_id: debtId,
    p_occurred_on: occurredOn,
    p_note: 'Liquidación confirmada por el usuario',
  });
  assertNoError(error);
}

export async function saveNegotiableExpense(input: FinanceNegotiableExpenseInput) {
  const value = financeNegotiableExpenseSchema.parse(input);
  const { error } = await supabase.rpc('finance_upsert_negotiable_expense', {
    p_id: value.id,
    p_name: value.name,
    p_provider: value.provider,
    p_current_minor: value.currentMinor,
    p_target_minor: value.targetMinor,
    p_negotiation_type: value.negotiationType,
    p_due_on: value.dueOn,
    p_status: value.status,
    p_next_action: value.nextAction,
    p_follow_up_on: value.followUpOn,
    p_notes: value.notes,
    p_confirmed_savings_minor: value.confirmedSavingsMinor,
    p_source_transaction_id: value.sourceTransactionId,
  });
  assertNoError(error);
}

export type FinanceNegotiableExpenseInput = {
  id: string | null;
  name: string;
  provider: string;
  currentMinor: string;
  targetMinor: string | null;
  negotiationType: FinanceNegotiableExpense['negotiation_type'];
  dueOn: string | null;
  status: FinanceNegotiableExpense['status'];
  nextAction: string;
  followUpOn: string | null;
  notes: string;
  confirmedSavingsMinor: string | null;
  sourceTransactionId: string | null;
};

export function firstDayOfCurrentMonth(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
}

export function shiftMonth(monthStart: string, offset: number): string {
  const [yearText, monthText] = monthStart.split('-');
  const shifted = new Date(Number(yearText), Number(monthText) - 1 + offset, 1);
  return firstDayOfCurrentMonth(shifted);
}

export function localToday(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function monthLabel(monthStart: string): string {
  return new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(
    new Date(`${monthStart}T12:00:00`),
  );
}
