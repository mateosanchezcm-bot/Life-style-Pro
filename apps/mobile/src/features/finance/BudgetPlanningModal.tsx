import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { formatPENMinor, parsePENMinor } from '@lsp/shared';
import type {
  FinanceBudget,
  FinanceCategory,
  FinanceDebt,
  FinanceNegotiableExpense,
  FinanceTransaction,
} from '@lsp/api-contracts';
import { theme } from '@/theme';
import { localToday } from './api';
import {
  createFinanceDebt,
  loadFinanceDebtAgreementEvents,
  loadFinanceDebtEvents,
  loadFinancePlanning,
  recordFinanceDebtPayment,
  saveNegotiableExpense,
  loadFinanceAnalysis,
  settleFinanceDebt,
  updateFinanceDebt,
  upsertFinanceBudget,
  type FinanceNegotiableExpenseInput,
} from './api';
import { amortizationRows } from './financeAnalysis';
import { potentialSavingsMinor } from './financePlanning';
import { FinanceAnalysisPanel } from './FinanceAnalysisPanel';

export type PlanningTab = 'limits' | 'debts' | 'negotiable' | 'analysis';
type Tab = PlanningTab;
type Props = {
  visible: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  categories: FinanceCategory[];
  budgets: FinanceBudget[];
  transactions: FinanceTransaction[];
  monthStart: string;
  monthName: string;
  /** Tab shown each time the modal opens. */
  initialTab?: PlanningTab;
};
const frequencies = ['weekly', 'biweekly', 'monthly'] as const;
const debtStates = ['pending', 'agreed', 'renegotiated'] as const;
const negotiationTypes = ['reduce', 'discount', 'defer', 'installments', 'cancel'] as const;
const negotiationStates = [
  'review',
  'negotiating',
  'proposal_sent',
  'agreed',
  'rejected',
  'cancelled',
] as const;
const labels: Record<string, string> = {
  i_owe: 'Debo dinero',
  owed_to_me: 'Me deben dinero',
  pending: 'Pendiente',
  agreed: 'Acordado',
  renegotiated: 'Renegociado',
  settled: 'Liquidado',
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  reduce: 'Reducir importe',
  discount: 'Conseguir descuento',
  defer: 'Aplazar',
  installments: 'Fraccionar',
  cancel: 'Cancelar',
  review: 'Por revisar',
  negotiating: 'En negociación',
  proposal_sent: 'Propuesta enviada',
  rejected: 'Rechazado',
  cancelled: 'Cancelado',
};

function Field({
  label,
  value,
  onChange,
  placeholder,
  numeric = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  numeric?: boolean;
}) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        style={ui.input}
        maxLength={500}
      />
    </View>
  );
}

function minorToInput(value: string) {
  const digits = value.replace(/^0+/, '') || '0';
  return `${digits.length > 2 ? digits.slice(0, -2) : '0'}.${digits.slice(-2).padStart(2, '0')}`;
}

function Chips<T extends string>({
  values,
  value,
  onChange,
}: {
  values: readonly T[];
  value: T;
  onChange: (item: T) => void;
}) {
  return (
    <View style={ui.chips}>
      {values.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityState={{ selected: value === item }}
          onPress={() => onChange(item)}
          style={[ui.chip, value === item && ui.chipActive]}
        >
          <Text style={[ui.chipText, value === item && ui.chipTextActive]}>
            {labels[item] ?? item}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function BudgetPlanningModal({
  visible,
  onClose,
  onSaved,
  categories,
  budgets,
  transactions,
  monthStart,
  monthName,
  initialTab = 'limits',
}: Props) {
  const [tab, setTab] = useState<Tab>('limits');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const paymentAttempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const [debts, setDebts] = useState<FinanceDebt[]>([]);
  const [negotiables, setNegotiables] = useState<FinanceNegotiableExpense[]>([]);
  const [budgetCategory, setBudgetCategory] = useState('');
  const [budgetValue, setBudgetValue] = useState('');
  const [debtId, setDebtId] = useState<string | null>(null);
  const [debtFormOpen, setDebtFormOpen] = useState(false);
  const [debtDirection, setDebtDirection] = useState<FinanceDebt['direction']>('i_owe');
  const [party, setParty] = useState('');
  const [original, setOriginal] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [installment, setInstallment] = useState('');
  const [frequency, setFrequency] = useState<FinanceDebt['installment_frequency']>('monthly');
  const [interest, setInterest] = useState('');
  const [debtStatus, setDebtStatus] =
    useState<Exclude<FinanceDebt['agreement_status'], 'settled'>>('pending');
  const [debtNotes, setDebtNotes] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [eventHistory, setEventHistory] = useState<string[]>([]);
  const [agreementHistory, setAgreementHistory] = useState<string[]>([]);
  const [expenseId, setExpenseId] = useState<string | null>(null);
  const [negotiableFormOpen, setNegotiableFormOpen] = useState(false);
  const [expenseName, setExpenseName] = useState('');
  const [provider, setProvider] = useState('');
  const [current, setCurrent] = useState('');
  const [target, setTarget] = useState('');
  const [negotiationType, setNegotiationType] =
    useState<(typeof negotiationTypes)[number]>('reduce');
  const [negotiationStatus, setNegotiationStatus] =
    useState<(typeof negotiationStates)[number]>('review');
  const [expenseDue, setExpenseDue] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [expenseNotes, setExpenseNotes] = useState('');
  const [confirmedSaving, setConfirmedSaving] = useState('');
  const [sourceTransactionId, setSourceTransactionId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Awaited<ReturnType<typeof loadFinanceAnalysis>> | null>(
    null,
  );
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const refresh = async () => {
    const data = await loadFinancePlanning();
    setDebts(data.debts);
    setNegotiables(data.negotiableExpenses);
  };
  useEffect(() => {
    if (visible) setTab(initialTab);
  }, [visible, initialTab]);
  useEffect(() => {
    if (visible)
      void refresh().catch(() => setError('No se pudieron cargar deudas y gastos negociables.'));
  }, [visible]);
  useEffect(() => {
    if (!visible || tab !== 'analysis') return;
    let active = true;
    setAnalysisLoading(true);
    setAnalysisError(null);
    void loadFinanceAnalysis(monthStart, 12)
      .then((data) => {
        if (active) setAnalysis(data);
      })
      .catch(() => {
        if (active)
          setAnalysisError('No se pudo cargar el análisis financiero. Inténtalo de nuevo.');
      })
      .finally(() => {
        if (active) setAnalysisLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, tab, monthStart]);
  useEffect(() => {
    if (!visible) return;
    if (!categories.some((item) => item.id === budgetCategory))
      setBudgetCategory(categories.find((item) => item.kind === 'expense')?.id ?? '');
  }, [categories, visible]);
  useEffect(() => {
    const existing = budgets.find((item) => item.category_id === budgetCategory);
    setBudgetValue(existing ? minorToInput(existing.amount_minor) : '');
  }, [budgetCategory, budgets, visible]);
  const run = async (operation: () => Promise<void>, message: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await operation();
      await refresh();
      await onSaved();
      if (tab === 'analysis') setAnalysis(await loadFinanceAnalysis(monthStart, 12));
      setNotice(message);
    } catch {
      setError('No se pudo guardar. Revisa los datos e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };
  const dateOrNull = (value: string) => value.trim() || null;
  const validDate = (value: string) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
  const clearDebt = () => {
    setDebtId(null);
    setParty('');
    setOriginal('');
    setDueOn('');
    setInstallment('');
    setInterest('');
    setDebtNotes('');
    setPaymentAmount('');
    setDebtDirection('i_owe');
    setFrequency('monthly');
    setDebtStatus('pending');
    setEventHistory([]);
    setAgreementHistory([]);
  };
  const editDebt = (item: FinanceDebt) => {
    setDebtFormOpen(true);
    setDebtId(item.id);
    setDebtDirection(item.direction);
    setParty(item.counterparty);
    setOriginal(minorToInput(item.original_minor));
    setDueOn(item.due_on ?? '');
    setInstallment(item.installment_minor ? minorToInput(item.installment_minor) : '');
    setFrequency(item.installment_frequency ?? 'monthly');
    setInterest(item.interest_bps === null ? '' : String(item.interest_bps / 100));
    setDebtNotes(item.notes);
    setDebtStatus(item.agreement_status === 'settled' ? 'agreed' : item.agreement_status);
    setPaymentAmount('');
    setEventHistory([]);
    setAgreementHistory([]);
  };
  const submitDebt = async () => {
    const originalMinor = parsePENMinor(original);
    const installmentMinor = installment ? parsePENMinor(installment) : null;
    if (
      !party.trim() ||
      !originalMinor ||
      BigInt(originalMinor) <= 0n ||
      (installment && (!installmentMinor || BigInt(installmentMinor) <= 0n)) ||
      !validDate(dueOn)
    ) {
      setError('Revisa la contraparte, el importe y las fechas (AAAA-MM-DD).');
      return;
    }
    const payload = {
      counterparty: party.trim(),
      dueOn: dateOrNull(dueOn),
      installmentMinor,
      installmentFrequency: installmentMinor ? frequency : null,
      interestBps: interest ? Math.round(Number(interest.replace(',', '.')) * 100) : null,
      notes: debtNotes.trim(),
      agreementStatus: debtStatus,
    };
    await run(
      async () => {
        if (debtId) await updateFinanceDebt({ id: debtId, ...payload });
        else await createFinanceDebt({ ...payload, direction: debtDirection, originalMinor });
        clearDebt();
        setDebtFormOpen(false);
      },
      debtId ? 'Deuda actualizada.' : 'Deuda registrada.',
    );
  };
  const submitPayment = () => {
    if (!debtId) return;
    const amountMinor = parsePENMinor(paymentAmount);
    if (!amountMinor || BigInt(amountMinor) <= 0n) {
      setError('Indica un pago mayor que cero.');
      return;
    }
    const fingerprint = JSON.stringify({ debtId, amountMinor, occurredOn: localToday() });
    if (paymentAttempt.current?.fingerprint !== fingerprint)
      paymentAttempt.current = { fingerprint, key: Crypto.randomUUID() };
    Alert.alert(
      'Registrar pago',
      'El saldo pendiente se actualizará y el pago quedará en el historial.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar pago',
          onPress: () =>
            void run(async () => {
              await recordFinanceDebtPayment({
                idempotencyKey: paymentAttempt.current!.key,
                debtId,
                amountMinor,
                occurredOn: localToday(),
                note: '',
              });
              paymentAttempt.current = null;
              setPaymentAmount('');
            }, 'Pago registrado.'),
        },
      ],
    );
  };
  const showHistory = async () => {
    if (!debtId) return;
    try {
      const [events, agreements] = await Promise.all([
        loadFinanceDebtEvents(debtId),
        loadFinanceDebtAgreementEvents(debtId),
      ]);
      const original = debts.find((item) => item.id === debtId)?.original_minor ?? '0';
      setEventHistory(
        amortizationRows(original, events).map(
          (row) =>
            `${row.occurredOn} · ${row.kind === 'payment' ? 'Pago' : 'Liquidación'} · ${formatPENMinor(row.amountMinor)} · Saldo ${formatPENMinor(row.remainingMinor)}`,
        ),
      );
      setAgreementHistory(
        agreements.map(
          (event) =>
            `${event.recorded_at.slice(0, 10)} · ${event.action === 'created' ? 'Acuerdo creado' : 'Acuerdo actualizado'} · ${labels[event.agreement_status]} · ${event.counterparty}`,
        ),
      );
    } catch {
      setError('No se pudo cargar el historial.');
    }
  };
  const confirmSettle = (item: FinanceDebt) =>
    Alert.alert(
      'Liquidar deuda',
      'Se registrará una liquidación del saldo pendiente. Esto no crea un gasto ordinario.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Liquidar',
          style: 'destructive',
          onPress: () =>
            void run(() => settleFinanceDebt(item.id, localToday()), 'Deuda liquidada.'),
        },
      ],
    );
  const clearNegotiable = () => {
    setExpenseId(null);
    setExpenseName('');
    setProvider('');
    setCurrent('');
    setTarget('');
    setNegotiationType('reduce');
    setNegotiationStatus('review');
    setExpenseDue('');
    setNextAction('');
    setFollowUp('');
    setExpenseNotes('');
    setConfirmedSaving('');
    setSourceTransactionId(null);
  };
  const editNegotiable = (item: FinanceNegotiableExpense) => {
    setNegotiableFormOpen(true);
    setExpenseId(item.id);
    setExpenseName(item.name);
    setProvider(item.provider);
    setCurrent(minorToInput(item.current_minor));
    setTarget(item.target_minor ? minorToInput(item.target_minor) : '');
    setNegotiationType(item.negotiation_type);
    setNegotiationStatus(item.status);
    setExpenseDue(item.due_on ?? '');
    setNextAction(item.next_action);
    setFollowUp(item.follow_up_on ?? '');
    setExpenseNotes(item.notes);
    setConfirmedSaving(
      item.confirmed_savings_minor === null ? '' : minorToInput(item.confirmed_savings_minor),
    );
    setSourceTransactionId(item.source_transaction_id);
  };
  const submitNegotiable = () => {
    const currentMinor = parsePENMinor(current);
    const targetMinor = target ? parsePENMinor(target) : null;
    const confirmedMinor = confirmedSaving ? parsePENMinor(confirmedSaving) : null;
    if (
      !expenseName.trim() ||
      !currentMinor ||
      BigInt(currentMinor) <= 0n ||
      (target && targetMinor === null) ||
      (confirmedSaving && confirmedMinor === null) ||
      (confirmedMinor !== null && negotiationStatus !== 'agreed') ||
      !validDate(expenseDue) ||
      !validDate(followUp)
    ) {
      setError(
        'Revisa los importes y fechas; el ahorro confirmado requiere estado “Acuerdo alcanzado”.',
      );
      return;
    }
    const payload: FinanceNegotiableExpenseInput = {
      id: expenseId,
      name: expenseName.trim(),
      provider: provider.trim(),
      currentMinor,
      targetMinor,
      negotiationType,
      dueOn: dateOrNull(expenseDue),
      status: negotiationStatus,
      nextAction: nextAction.trim(),
      followUpOn: dateOrNull(followUp),
      notes: expenseNotes.trim(),
      confirmedSavingsMinor: confirmedMinor,
      sourceTransactionId,
    };
    const save = () =>
      run(
        async () => {
          await saveNegotiableExpense(payload);
          clearNegotiable();
          setNegotiableFormOpen(false);
        },
        expenseId ? 'Gasto negociable actualizado.' : 'Gasto negociable registrado.',
      );
    if (confirmedMinor !== null || negotiationStatus === 'agreed')
      Alert.alert(
        'Confirmar acuerdo',
        'El ahorro confirmado queda registrado como dato real, pero no cambia el presupuesto automáticamente.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Confirmar', onPress: save },
        ],
      );
    else void save();
  };
  const sourceExpenses = transactions.filter(
    (item) => item.kind === 'expense' && item.voided_at === null,
  );
  const potentialSaving =
    target && current
      ? (() => {
          const a = parsePENMinor(current);
          const b = parsePENMinor(target);
          return a && b ? potentialSavingsMinor(a, b) : null;
        })()
      : null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView edges={['top', 'bottom']} style={ui.safe}>
        <View style={ui.header}>
          <Text style={ui.title}>Presupuesto mensual</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            style={ui.close}
          >
            <Text style={ui.closeText}>×</Text>
          </Pressable>
        </View>
        <Text style={ui.subtitle}>{monthName}</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={ui.tabs}
        >
          {(
            [
              ['limits', 'Límites'],
              ['debts', 'Deudas y préstamos'],
              ['negotiable', 'Gastos negociables'],
              ['analysis', 'Análisis'],
            ] as const
          ).map(([key, title]) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              onPress={() => {
                setTab(key);
                setError(null);
                setNotice(null);
              }}
              style={[ui.tab, tab === key && ui.tabActive]}
            >
              <Text style={[ui.tabText, tab === key && ui.tabTextActive]}>{title}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView contentContainerStyle={ui.body} keyboardShouldPersistTaps="handled">
          {tab === 'limits' ? (
            <>
              <Text style={ui.muted}>Límite para {monthName}</Text>
              <Text style={ui.label}>Categoría de gasto</Text>
              <View style={ui.chips}>
                {categories
                  .filter((item) => item.kind === 'expense')
                  .map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => setBudgetCategory(item.id)}
                      style={[ui.chip, budgetCategory === item.id && ui.chipActive]}
                    >
                      <Text style={[ui.chipText, budgetCategory === item.id && ui.chipTextActive]}>
                        {item.name}
                      </Text>
                    </Pressable>
                  ))}
              </View>
              <Field
                label="Límite · PEN"
                value={budgetValue}
                onChange={setBudgetValue}
                placeholder="0.00"
                numeric
              />
              <Button
                disabled={busy}
                title={busy ? 'Guardando…' : 'Guardar límite'}
                onPress={() => {
                  const amountMinor = parsePENMinor(budgetValue);
                  if (!budgetCategory || !amountMinor || BigInt(amountMinor) <= 0n) {
                    setError('Elige categoría e indica un límite mayor que cero.');
                    return;
                  }
                  void run(
                    () =>
                      upsertFinanceBudget({
                        categoryId: budgetCategory,
                        periodStart: monthStart,
                        amountMinor,
                      }),
                    'Límite guardado.',
                  );
                }}
              />
            </>
          ) : null}
          {tab === 'analysis' ? (
            <FinanceAnalysisPanel
              summaries={analysis?.summaries ?? []}
              debts={analysis?.debts ?? []}
              negotiables={analysis?.negotiableExpenses ?? []}
              payments={analysis?.payments ?? []}
              debtEvents={analysis?.debtEvents ?? []}
              endsInCurrentMonth={analysis?.endsInCurrentMonth ?? false}
              currentBalanceMinor={analysis?.currentBalanceMinor ?? '0'}
              loading={analysisLoading}
              error={analysisError}
            />
          ) : null}
          {tab === 'debts' ? (
            <>
              <Text style={ui.section}>Registros existentes</Text>
              {debts.length ? (
                debts.map((item) => (
                  <Pressable key={item.id} onPress={() => editDebt(item)} style={ui.card}>
                    <View style={ui.row}>
                      <Text style={ui.cardTitle}>{item.counterparty}</Text>
                      <Text style={ui.cardAmount}>{formatPENMinor(item.outstanding_minor)}</Text>
                    </View>
                    <Text style={ui.muted}>
                      {labels[item.direction]} · {labels[item.agreement_status]}
                      {item.due_on ? ` · Vence ${item.due_on}` : ''}
                    </Text>
                    <View style={ui.actions}>
                      <Text style={ui.link}>Editar y ver acciones</Text>
                      {item.agreement_status !== 'settled' ? (
                        <Pressable
                          onPress={(event) => {
                            event.stopPropagation();
                            confirmSettle(item);
                          }}
                        >
                          <Text style={ui.link}>Liquidar</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </Pressable>
                ))
              ) : (
                <Text style={ui.muted}>Aún no tienes deudas ni préstamos.</Text>
              )}
              <Button
                title={debtFormOpen ? 'Cancelar' : '+ Añadir deuda o préstamo'}
                onPress={() => {
                  if (debtFormOpen) {
                    clearDebt();
                    setDebtFormOpen(false);
                  } else {
                    clearDebt();
                    setDebtFormOpen(true);
                  }
                }}
              />
              {debtFormOpen ? (
                <View style={ui.formGroup}>
                  <Text style={ui.section}>
                    {debtId ? 'Editar acuerdo' : 'Nueva deuda o préstamo'}
                  </Text>
                  {!debtId ? (
                    <>
                      <Text style={ui.label}>Tipo</Text>
                      <Chips
                        values={['i_owe', 'owed_to_me'] as const}
                        value={debtDirection}
                        onChange={setDebtDirection}
                      />
                    </>
                  ) : null}
                  <Field
                    label="Persona o entidad"
                    value={party}
                    onChange={setParty}
                    placeholder="Nombre"
                  />
                  {!debtId ? (
                    <Field
                      label="Importe original · PEN"
                      value={original}
                      onChange={setOriginal}
                      numeric
                      placeholder="0.00"
                    />
                  ) : (
                    <Text style={ui.muted}>
                      Original:{' '}
                      {formatPENMinor(
                        debts.find((item) => item.id === debtId)?.original_minor ?? '0',
                      )}{' '}
                      · Pendiente:{' '}
                      {formatPENMinor(
                        debts.find((item) => item.id === debtId)?.outstanding_minor ?? '0',
                      )}
                    </Text>
                  )}
                  <Field
                    label="Vencimiento · AAAA-MM-DD (opcional)"
                    value={dueOn}
                    onChange={setDueOn}
                    placeholder="2026-12-31"
                  />
                  <Field
                    label="Cuota · PEN (opcional)"
                    value={installment}
                    onChange={setInstallment}
                    numeric
                    placeholder="0.00"
                  />
                  {installment ? (
                    <Chips
                      values={frequencies}
                      value={frequency ?? 'monthly'}
                      onChange={setFrequency}
                    />
                  ) : null}
                  <Field
                    label="Interés anual · % (opcional)"
                    value={interest}
                    onChange={setInterest}
                    numeric
                    placeholder="0"
                  />
                  <Text style={ui.label}>Estado del acuerdo</Text>
                  <Chips values={debtStates} value={debtStatus} onChange={setDebtStatus} />
                  <Field label="Notas (opcional)" value={debtNotes} onChange={setDebtNotes} />
                  <Button
                    disabled={busy}
                    title={busy ? 'Guardando…' : debtId ? 'Guardar cambios' : 'Guardar deuda'}
                    onPress={() => void submitDebt()}
                  />
                  {debtId ? (
                    <>
                      <Field
                        label="Registrar pago parcial · PEN"
                        value={paymentAmount}
                        onChange={setPaymentAmount}
                        numeric
                        placeholder="0.00"
                      />
                      <Button disabled={busy} title="Registrar pago" onPress={submitPayment} />
                      <View style={ui.actions}>
                        <Pressable onPress={() => void showHistory()}>
                          <Text style={ui.link}>Ver historial de pagos</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            clearDebt();
                            setDebtFormOpen(false);
                          }}
                        >
                          <Text style={ui.link}>Cancelar edición</Text>
                        </Pressable>
                      </View>
                      {eventHistory.map((event) => (
                        <Text key={event} style={ui.muted}>
                          {event}
                        </Text>
                      ))}
                      {agreementHistory.map((event) => (
                        <Text key={event} style={ui.muted}>
                          {event}
                        </Text>
                      ))}
                    </>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}
          {tab === 'negotiable' ? (
            <>
              <Text style={ui.section}>Gastos por revisar</Text>
              {negotiables.length ? (
                negotiables.map((item) => (
                  <Pressable key={item.id} onPress={() => editNegotiable(item)} style={ui.card}>
                    <View style={ui.row}>
                      <Text style={ui.cardTitle}>{item.name}</Text>
                      <Text style={ui.cardAmount}>{formatPENMinor(item.current_minor)}</Text>
                    </View>
                    <Text style={ui.muted}>
                      {item.provider || 'Sin proveedor'} · {labels[item.status]}
                      {item.due_on ? ` · Vence ${item.due_on}` : ''}
                      {item.follow_up_on ? ` · Seguimiento ${item.follow_up_on}` : ''}
                    </Text>
                    {item.next_action ? (
                      <Text style={ui.muted}>Próxima acción: {item.next_action}</Text>
                    ) : null}
                    {item.target_minor && BigInt(item.current_minor) > BigInt(item.target_minor) ? (
                      <Text style={ui.muted}>
                        Ahorro potencial:{' '}
                        {formatPENMinor(
                          (BigInt(item.current_minor) - BigInt(item.target_minor)).toString(),
                        )}
                      </Text>
                    ) : null}
                    {item.confirmed_savings_minor !== null ? (
                      <Text style={ui.confirmed}>
                        Ahorro confirmado: {formatPENMinor(item.confirmed_savings_minor)}
                      </Text>
                    ) : null}
                  </Pressable>
                ))
              ) : (
                <Text style={ui.muted}>Aún no tienes gastos negociables.</Text>
              )}
              <Button
                title={negotiableFormOpen ? 'Cancelar' : '+ Añadir gasto negociable'}
                onPress={() => {
                  if (negotiableFormOpen) {
                    clearNegotiable();
                    setNegotiableFormOpen(false);
                  } else {
                    clearNegotiable();
                    setNegotiableFormOpen(true);
                  }
                }}
              />
              {negotiableFormOpen ? (
                <View style={ui.formGroup}>
                  <Text style={ui.section}>
                    {expenseId ? 'Editar gasto' : 'Nuevo gasto negociable'}
                  </Text>
                  <Field
                    label="Nombre del gasto"
                    value={expenseName}
                    onChange={setExpenseName}
                    placeholder="Internet"
                  />
                  <Field
                    label="Proveedor o persona"
                    value={provider}
                    onChange={setProvider}
                    placeholder="Proveedor"
                  />
                  <Field
                    label="Importe actual · PEN"
                    value={current}
                    onChange={setCurrent}
                    numeric
                    placeholder="0.00"
                  />
                  <Field
                    label="Importe objetivo · PEN (opcional)"
                    value={target}
                    onChange={setTarget}
                    numeric
                    placeholder="0.00"
                  />
                  {potentialSaving ? (
                    <Text style={ui.muted}>
                      Ahorro potencial estimado: {formatPENMinor(potentialSaving)}
                    </Text>
                  ) : null}
                  <Text style={ui.label}>Tipo de negociación</Text>
                  <Chips
                    values={negotiationTypes}
                    value={negotiationType}
                    onChange={setNegotiationType}
                  />
                  <Text style={ui.label}>Estado</Text>
                  <Chips
                    values={negotiationStates}
                    value={negotiationStatus}
                    onChange={setNegotiationStatus}
                  />
                  <Field
                    label="Vencimiento · AAAA-MM-DD (opcional)"
                    value={expenseDue}
                    onChange={setExpenseDue}
                    placeholder="2026-12-31"
                  />
                  <Field
                    label="Próxima acción"
                    value={nextAction}
                    onChange={setNextAction}
                    placeholder="Llamar al proveedor"
                  />
                  <Field
                    label="Fecha de seguimiento · AAAA-MM-DD"
                    value={followUp}
                    onChange={setFollowUp}
                    placeholder="2026-12-31"
                  />
                  <Field label="Notas" value={expenseNotes} onChange={setExpenseNotes} />
                  <Text style={ui.label}>Vincular gasto existente (opcional)</Text>
                  <View style={ui.chips}>
                    {sourceExpenses.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() =>
                          setSourceTransactionId(sourceTransactionId === item.id ? null : item.id)
                        }
                        style={[ui.chip, sourceTransactionId === item.id && ui.chipActive]}
                      >
                        <Text
                          style={[
                            ui.chipText,
                            sourceTransactionId === item.id && ui.chipTextActive,
                          ]}
                        >
                          {item.note || 'Gasto'} · {formatPENMinor(item.amount_minor)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Field
                    label="Ahorro confirmado · PEN (solo con acuerdo)"
                    value={confirmedSaving}
                    onChange={setConfirmedSaving}
                    numeric
                    placeholder="Déjalo vacío si es estimado"
                  />
                  <Button
                    disabled={busy}
                    title={
                      busy
                        ? 'Guardando…'
                        : expenseId
                          ? 'Guardar cambios'
                          : 'Guardar gasto negociable'
                    }
                    onPress={submitNegotiable}
                  />
                  {expenseId ? (
                    <Pressable
                      onPress={() => {
                        clearNegotiable();
                        setNegotiableFormOpen(false);
                      }}
                      style={ui.secondary}
                    >
                      <Text style={ui.link}>Cancelar edición</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}
          {notice ? (
            <Text accessibilityRole="alert" style={ui.muted}>
              {notice}
            </Text>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={ui.error}>
              {error}
            </Text>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function Button({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[ui.button, disabled && { opacity: 0.55 }]}
    >
      <Text style={ui.buttonText}>{title}</Text>
    </Pressable>
  );
}

const ui = {
  safe: { flex: 1, backgroundColor: theme.colors.canvas } as const,
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  title: { color: theme.colors.ink, fontSize: 19, fontWeight: '800' as const },
  close: {
    width: 36,
    height: 36,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  closeText: { color: theme.colors.ink, fontSize: 24, lineHeight: 26 },
  subtitle: {
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 12,
    color: theme.colors.muted,
    fontSize: 12,
    textTransform: 'capitalize' as const,
  },
  tabs: {
    flexDirection: 'row' as const,
    gap: 6,
    paddingHorizontal: 14,
    paddingTop: 1,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
  },
  tab: {
    minWidth: 74,
    minHeight: 39,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: 5,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
  },
  tabActive: { backgroundColor: theme.colors.primarySoft },
  tabText: {
    color: theme.colors.muted,
    fontSize: 10,
    fontWeight: '700' as const,
    textAlign: 'center' as const,
  },
  tabTextActive: { color: theme.colors.primary },
  body: { gap: 12, padding: 18, paddingBottom: 38 },
  formGroup: { gap: 12 },
  label: { color: theme.colors.ink, fontSize: 11, fontWeight: '700' as const },
  muted: { color: theme.colors.muted, fontSize: 11, lineHeight: 17 },
  section: { marginTop: 6, color: theme.colors.ink, fontSize: 13, fontWeight: '800' as const },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 13,
    backgroundColor: theme.colors.surface,
    color: theme.colors.ink,
    fontSize: 13,
  },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 20,
    backgroundColor: theme.colors.surface,
  },
  chipActive: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  chipText: { color: theme.colors.muted, fontSize: 10, fontWeight: '700' as const },
  chipTextActive: { color: theme.colors.primary },
  button: {
    minHeight: 46,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginTop: 5,
    borderRadius: 14,
    backgroundColor: '#2E8555',
  },
  buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' as const },
  card: {
    gap: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 15,
    backgroundColor: theme.colors.surface,
  },
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 8,
  },
  cardTitle: { flex: 1, color: theme.colors.ink, fontSize: 12, fontWeight: '800' as const },
  cardAmount: { color: theme.colors.ink, fontSize: 12, fontWeight: '800' as const },
  actions: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: 12 },
  link: { color: theme.colors.primary, fontSize: 11, fontWeight: '700' as const },
  confirmed: { color: '#23744A', fontSize: 11, fontWeight: '700' as const },
  secondary: { alignItems: 'center' as const, padding: 10 },
  error: { color: theme.colors.danger, fontSize: 11, lineHeight: 16 },
};
