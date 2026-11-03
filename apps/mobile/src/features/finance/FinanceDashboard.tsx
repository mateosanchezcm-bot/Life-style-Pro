import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import type {
  FinanceAccount,
  FinanceAccountType,
  FinanceCategory,
  FinanceTransactionKind,
} from '@lsp/api-contracts';
import { formatPENMinor, parsePENMinor } from '@lsp/shared';
import { useAuth } from '@/auth/AuthProvider';
import { theme } from '@/theme';
import {
  createFinanceAccount,
  createFinanceCategory,
  createFinanceTransaction,
  firstDayOfCurrentMonth,
  loadFinanceSnapshot,
  localToday,
  monthLabel,
  shiftMonth,
  voidFinanceTransaction,
  type FinanceSnapshot,
} from './api';
import { BudgetPlanningModal, type PlanningTab } from './BudgetPlanningModal';
import { FinanceAssistantModal } from './FinanceAssistantModal';
import {
  budgetStatus,
  dailyAllowanceMinor,
  monthElapsedPercent,
  unassignedMinor,
  type BudgetStatus,
} from './financePlanning';

type FormKind = FinanceTransactionKind;
type View_ = 'summary' | 'budget' | 'movements';

const VIEWS: { key: View_; label: string }[] = [
  { key: 'summary', label: 'Resumen' },
  { key: 'budget', label: 'Presupuesto' },
  { key: 'movements', label: 'Movimientos' },
];

const STATUS_LABELS: Record<BudgetStatus, string> = {
  ok: 'AL DÍA',
  watch: 'VIGILAR',
  over: 'EXCEDIDO',
};

const PLANNING_SHORTCUTS: {
  tab: PlanningTab;
  title: string;
  hint: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}[] = [
  {
    tab: 'debts',
    title: 'Deudas y préstamos',
    hint: 'Lo que debes y te deben',
    icon: 'credit-card-clock-outline',
  },
  {
    tab: 'analysis',
    title: 'Análisis y proyección',
    hint: 'Tendencias y saldo estimado',
    icon: 'chart-line',
  },
  {
    tab: 'negotiable',
    title: 'Gastos negociables',
    hint: 'Pagos que puedes reducir',
    icon: 'handshake-outline',
  },
];

const KIND_LABELS: Record<FormKind, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Transferencia',
};

const ACCOUNT_TYPES: { value: FinanceAccountType; label: string }[] = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'bank', label: 'Banco' },
  { value: 'savings', label: 'Ahorro' },
  { value: 'credit_card', label: 'Tarjeta' },
  { value: 'other', label: 'Otra' },
];

export function FinanceDashboard() {
  const { session } = useAuth();
  const [monthStart, setMonthStart] = useState(firstDayOfCurrentMonth());
  const [snapshot, setSnapshot] = useState<FinanceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [transactionOpen, setTransactionOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [planningTab, setPlanningTab] = useState<PlanningTab>('limits');
  const [view, setView] = useState<View_>('summary');
  const [assistantOpen, setAssistantOpen] = useState(false);

  const [kind, setKind] = useState<FormKind>('expense');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [occurredOn, setOccurredOn] = useState(localToday());
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showNewCategory, setShowNewCategory] = useState(false);

  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState<FinanceAccountType>('bank');
  const [openingBalance, setOpeningBalance] = useState('');
  const transactionAttempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const refresh = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoading(true);
      setError(null);
      try {
        const data = await loadFinanceSnapshot(monthStart);
        setSnapshot(data);
        const activeAccounts = data.accounts.filter((account) => !account.archived_at);
        if (!activeAccounts.some((account) => account.id === accountId)) {
          setAccountId(activeAccounts[0]?.id ?? '');
        }
        if (!activeAccounts.some((account) => account.id === destinationAccountId)) {
          setDestinationAccountId(activeAccounts[1]?.id ?? '');
        }
        const currentKinds = data.categories.filter((category) => category.kind === kind);
        if (kind !== 'transfer' && !currentKinds.some((category) => category.id === categoryId)) {
          setCategoryId(currentKinds[0]?.id ?? '');
        }
      } catch {
        setError('No pudimos cargar tus finanzas. Comprueba tu conexión e inténtalo de nuevo.');
      } finally {
        setLoading(false);
      }
    },
    [accountId, categoryId, destinationAccountId, kind, monthStart],
  );

  useFocusEffect(
    useCallback(() => {
      void refresh(true);
    }, [refresh]),
  );

  const accounts = snapshot?.accounts.filter((account) => !account.archived_at) ?? [];
  const categories = snapshot?.categories ?? [];
  const selectedKindCategories = categories.filter((category) => category.kind === kind);
  const summary = snapshot?.summary;
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );
  const currentBalance = accounts.reduce((sum, account) => sum + BigInt(account.balance_minor), 0n);
  const spentByCategory = useMemo(
    () =>
      new Map((summary?.categories ?? []).map((entry) => [entry.category_id, entry.amount_minor])),
    [summary],
  );
  const currentMonth = firstDayOfCurrentMonth();

  const openPlanning = (tab: PlanningTab) => {
    setNotice(null);
    setPlanningTab(tab);
    setBudgetOpen(true);
  };

  const openTransaction = () => {
    setKind('expense');
    setAmountText('');
    setNote('');
    setOccurredOn(localToday());
    setShowNewCategory(false);
    setNewCategoryName('');
    transactionAttempt.current = null;
    setNotice(null);
    setTransactionOpen(true);
  };

  const submitTransaction = async () => {
    if (!session?.user.id) return;
    const amountMinor = parsePENMinor(amountText);
    if (!amountMinor || BigInt(amountMinor) <= 0n) {
      setNotice('Escribe un importe mayor que cero con hasta dos decimales.');
      return;
    }
    if (
      !accountId ||
      (kind === 'transfer' && (!destinationAccountId || accountId === destinationAccountId))
    ) {
      setNotice('Elige una cuenta de origen y destino diferentes.');
      return;
    }
    if (kind !== 'transfer' && !categoryId) {
      setNotice('Elige una categoría para este movimiento.');
      return;
    }

    const payload = {
      kind,
      accountId,
      destinationAccountId: kind === 'transfer' ? destinationAccountId : null,
      categoryId: kind === 'transfer' ? null : categoryId,
      amountMinor,
      occurredOn,
      note: note.trim(),
    };
    const fingerprint = JSON.stringify(payload);
    if (transactionAttempt.current?.fingerprint !== fingerprint) {
      transactionAttempt.current = { fingerprint, key: Crypto.randomUUID() };
    }

    setSaving(true);
    setNotice(null);
    try {
      await createFinanceTransaction({
        ...payload,
        idempotencyKey: transactionAttempt.current.key,
      });
      transactionAttempt.current = null;
      setTransactionOpen(false);
      setNotice('Movimiento guardado.');
      setAmountText('');
      setNote('');
      await refresh();
    } catch {
      setNotice('No se guardó el movimiento. Puedes reintentar sin cambiar sus datos.');
    } finally {
      setSaving(false);
    }
  };

  const submitAccount = async () => {
    if (!session?.user.id) return;
    const parsed = parsePENMinor(openingBalance || '0');
    if (parsed === null || !accountName.trim()) {
      setNotice('Revisa el nombre y el saldo inicial de la cuenta.');
      return;
    }
    const openingBalanceMinor = accountType === 'credit_card' ? `-${parsed}` : parsed;
    setSaving(true);
    setNotice(null);
    try {
      await createFinanceAccount({
        ownerId: session.user.id,
        name: accountName.trim(),
        accountType,
        openingBalanceMinor,
      });
      setAccountOpen(false);
      setAccountName('');
      setOpeningBalance('');
      setNotice('Cuenta creada.');
      await refresh();
    } catch {
      setNotice('No pudimos crear la cuenta. Prueba con otro nombre.');
    } finally {
      setSaving(false);
    }
  };

  const submitCategory = async () => {
    if (!session?.user.id || newCategoryName.trim().length < 2) {
      setNotice('Escribe un nombre de al menos dos caracteres.');
      return;
    }
    setSaving(true);
    try {
      const createdCategoryId = await createFinanceCategory({
        ownerId: session.user.id,
        name: newCategoryName.trim(),
        kind: kind === 'income' ? 'income' : 'expense',
      });
      await refresh();
      setCategoryId(createdCategoryId);
      setNewCategoryName('');
      setShowNewCategory(false);
      setNotice('Categoría creada.');
    } catch {
      setNotice('No pudimos crearla. Prueba con otro nombre.');
    } finally {
      setSaving(false);
    }
  };

  const confirmVoid = (transactionId: string) => {
    Alert.alert(
      'Anular movimiento',
      'El saldo se recalculará y el registro quedará como anulado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Anular',
          style: 'destructive',
          onPress: () => {
            void voidFinanceTransaction(transactionId)
              .then(() => refresh())
              .catch(() => setNotice('No pudimos anular el movimiento. Inténtalo de nuevo.'));
          },
        },
      ],
    );
  };

  const renderAccounts = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Tus cuentas</Text>
          <Text style={styles.sectionHint}>Saldos actualizados con tus movimientos</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Añadir cuenta"
          onPress={() => {
            setNotice(null);
            setAccountOpen(true);
          }}
          style={styles.addIconButton}
        >
          <MaterialCommunityIcons name="plus" size={22} color={theme.colors.primary} />
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.accountRow}
      >
        {accounts.map((account) => (
          <View key={account.id} style={styles.accountCard}>
            <View style={styles.accountGlyph}>
              <MaterialCommunityIcons
                name={accountIcon(account.account_type)}
                size={19}
                color={theme.colors.primary}
              />
            </View>
            <Text numberOfLines={1} style={styles.accountName}>
              {account.name}
            </Text>
            <Text style={styles.accountBalance}>{formatPENMinor(account.balance_minor)}</Text>
            <Text style={styles.accountType}>{accountTypeLabel(account.account_type)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );

  const renderBudgets = () => {
    const pace = monthElapsedPercent(monthStart, localToday());
    const unassigned = unassignedMinor(
      summary?.income_minor ?? '0',
      (snapshot?.budgets ?? []).map((budget) => budget.amount_minor),
    );
    const budgetRows = (snapshot?.budgets ?? []).map((budget) => ({
      budget,
      spent: BigInt(spentByCategory.get(budget.category_id) ?? '0'),
      limit: BigInt(budget.amount_minor),
    }));
    const totalLimit = budgetRows.reduce((sum, row) => sum + row.limit, 0n);
    const totalSpent = budgetRows.reduce((sum, row) => sum + row.spent, 0n);
    const totalPercent = totalLimit > 0n ? Number((totalSpent * 100n) / totalLimit) : 0;
    const totalStatus = budgetStatus(totalPercent, pace);
    const perDay = dailyAllowanceMinor(totalLimit - totalSpent, monthStart, localToday());
    return (
      <View style={styles.section}>
        {totalLimit > 0n ? (
          <View style={styles.budgetTotalCard}>
            <View style={styles.budgetTextRow}>
              <Text style={styles.cardOverline}>GASTADO DEL TOTAL</Text>
              <StatusPill status={totalStatus} />
            </View>
            <Text style={styles.budgetTotalValue}>
              {formatPENMinor(totalSpent)}{' '}
              <Text style={styles.budgetMuted}>de {formatPENMinor(totalLimit)}</Text>
            </Text>
            <View style={[styles.progressTrack, styles.progressTrackLarge]}>
              <View
                style={[
                  styles.progressFill,
                  styles.progressTrackLarge,
                  totalStatus === 'watch' && styles.progressWatch,
                  totalStatus === 'over' && styles.progressOver,
                  { width: `${Math.max(0, Math.min(100, totalPercent))}%` },
                ]}
              />
              {pace > 0 && pace < 100 ? (
                <View style={[styles.paceMarker, { left: `${pace}%` }]} />
              ) : null}
            </View>
            <Text style={styles.budgetFootnote}>
              {perDay === null
                ? `${pace}% del mes transcurrido`
                : perDay > 0n
                  ? `Puedes gastar ${formatPENMinor(perDay)} al día hasta fin de mes.`
                  : 'Ya usaste todo el presupuesto del mes.'}
            </Text>
          </View>
        ) : null}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Presupuestos</Text>
            <Text style={styles.sectionHint}>Límites mensuales por categoría</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Abrir asistente financiero"
              onPress={() => setAssistantOpen(true)}
              style={styles.smallAction}
            >
              <MaterialCommunityIcons name="robot-outline" size={16} color={theme.colors.primary} />
              <Text style={styles.smallActionText}>Asistente</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => openPlanning('limits')}
              style={styles.smallAction}
            >
              <MaterialCommunityIcons name="plus" size={16} color={theme.colors.primary} />
              <Text style={styles.smallActionText}>Definir</Text>
            </Pressable>
          </View>
        </View>
        {snapshot?.budgets.length ? (
          <Text style={[styles.budgetFootnote, unassigned < 0n && styles.budgetWarning]}>
            {unassigned < 0n
              ? `Tus límites superan los ingresos del mes en ${formatPENMinor(-unassigned)}`
              : `Ingresos sin asignar a un límite: ${formatPENMinor(unassigned)}`}
          </Text>
        ) : null}
        {snapshot?.budgets.length ? (
          <View style={styles.budgetList}>
            {snapshot.budgets.map((budget) => {
              const category = categoryById.get(budget.category_id);
              if (!category) return null;
              const spent = BigInt(spentByCategory.get(category.id) ?? '0');
              const limit = BigInt(budget.amount_minor);
              const percent = Number((spent * 100n) / limit);
              const width = `${Math.max(0, Math.min(100, percent))}%` as `${number}%`;
              const status = budgetStatus(percent, pace);
              return (
                <View key={budget.id} style={styles.budgetItem}>
                  <View style={styles.budgetTextRow}>
                    <View style={styles.budgetNameRow}>
                      <Text style={styles.budgetName}>{category.name}</Text>
                      {status !== 'ok' ? <StatusPill status={status} /> : null}
                    </View>
                    <Text style={styles.budgetNumbers}>
                      {formatPENMinor(spent)}{' '}
                      <Text style={styles.budgetMuted}>/ {formatPENMinor(limit)}</Text>
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        status === 'watch' && styles.progressWatch,
                        status === 'over' && styles.progressOver,
                        { width },
                      ]}
                    />
                    {pace > 0 && pace < 100 ? (
                      <View style={[styles.paceMarker, { left: `${pace}%` }]} />
                    ) : null}
                  </View>
                  <Text
                    style={[styles.budgetFootnote, status === 'watch' && styles.budgetWatchText]}
                  >
                    {percent >= 100
                      ? 'Has alcanzado este límite'
                      : percent > pace + 10
                        ? `Vas más rápido que el mes (${percent}% gastado, ${pace}% del mes) · Disponible ${formatPENMinor(limit - spent)}`
                        : `Disponible ${formatPENMinor(limit - spent)}`}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.budgetEmpty}>
            <Text style={styles.emptyCopy}>Aún no hay límites para este mes.</Text>
            <Pressable onPress={() => openPlanning('limits')} accessibilityRole="button">
              <Text style={styles.inlineLink}>Crear un presupuesto</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  const renderTransactions = () => (
    <View style={[styles.section, styles.lastSection]}>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Movimientos</Text>
          <Text style={styles.sectionHint}>Hasta 50 movimientos del periodo</Text>
        </View>
        <Text style={styles.countBadge}>{summary?.transaction_count ?? 0}</Text>
      </View>
      {snapshot?.transactions.length ? (
        <View style={styles.transactionList}>
          {snapshot.transactions.map((transaction) => {
            const category = transaction.category_id
              ? categoryById.get(transaction.category_id)
              : null;
            const source = accountById.get(transaction.account_id);
            const destination = transaction.destination_account_id
              ? accountById.get(transaction.destination_account_id)
              : null;
            const title =
              transaction.kind === 'transfer'
                ? `${source?.name ?? 'Cuenta'} → ${destination?.name ?? 'Cuenta'}`
                : (category?.name ?? (transaction.kind === 'income' ? 'Ingreso' : 'Gasto'));
            const signed =
              transaction.kind === 'expense'
                ? `− ${formatPENMinor(transaction.amount_minor)}`
                : transaction.kind === 'income'
                  ? `+ ${formatPENMinor(transaction.amount_minor)}`
                  : formatPENMinor(transaction.amount_minor);
            const amountColor =
              transaction.kind === 'income' ? theme.colors.primary : theme.colors.ink;
            return (
              <View key={transaction.id} style={styles.transactionRow}>
                <View
                  style={[
                    styles.transactionGlyph,
                    { backgroundColor: category?.color ?? theme.colors.primarySoft },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={
                      transaction.kind === 'transfer'
                        ? 'swap-horizontal'
                        : categoryIcon(category?.icon ?? 'cash')
                    }
                    size={19}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={styles.transactionCopy}>
                  <Text numberOfLines={1} style={styles.transactionTitle}>
                    {title}
                  </Text>
                  <Text numberOfLines={1} style={styles.transactionMeta}>
                    {transaction.note ? `${transaction.note} · ` : ''}
                    {transaction.occurred_on} · {source?.name ?? 'Cuenta'}
                  </Text>
                </View>
                <View style={styles.transactionAmountWrap}>
                  <Text style={[styles.transactionAmount, { color: amountColor }]}>{signed}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Anular movimiento ${title} del ${transaction.occurred_on}`}
                    onPress={() => confirmVoid(transaction.id)}
                    hitSlop={8}
                  >
                    <Text style={styles.voidLink}>Anular</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons
            name="receipt-text-outline"
            size={25}
            color={theme.colors.primary}
          />
          <Text style={styles.emptyTitle}>Todavía no hay movimientos</Text>
          <Text style={styles.emptyCopy}>
            Registra un gasto o ingreso y verás aquí el detalle del mes.
          </Text>
          <Pressable
            style={styles.emptyButton}
            onPress={openTransaction}
            accessibilityRole="button"
          >
            <Text style={styles.emptyButtonText}>Registrar el primero</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  if (loading && !snapshot) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loadingWrap}>
          <MaterialCommunityIcons name="wallet-outline" size={29} color={theme.colors.primary} />
          <Text style={styles.loadingText}>Preparando tus finanzas…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error && !snapshot) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorCard}>
          <Text style={styles.sectionTitle}>No se pudo abrir Finanzas</Text>
          <Text style={styles.emptyCopy}>{error}</Text>
          <Pressable
            onPress={() => void refresh(true)}
            style={styles.primaryButton}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>Reintentar</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (snapshot && !snapshot.enabled) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorCard}>
          <Text style={styles.eyebrow}>TU DINERO, CON CLARIDAD</Text>
          <Text style={styles.title}>Finanzas</Text>
          <Text style={styles.emptyTitle}>Este módulo no está disponible ahora</Text>
          <Text style={styles.emptyCopy}>
            Tu acceso depende del plan y de la configuración de la plataforma.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.topLine}>
          <View>
            <Text style={styles.eyebrow}>TU DINERO, CON CLARIDAD</Text>
            <Text style={styles.title}>Finanzas</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir asistente financiero"
            onPress={() => setAssistantOpen(true)}
            style={styles.assistantButton}
          >
            <MaterialCommunityIcons name="star-four-points" size={17} color={theme.colors.mint} />
          </Pressable>
        </View>

        <View style={styles.viewTabs} accessibilityRole="tablist">
          {VIEWS.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === item.key }}
              onPress={() => setView(item.key)}
              style={[styles.viewTab, view === item.key && styles.viewTabActive]}
            >
              <Text style={[styles.viewTabText, view === item.key && styles.viewTabTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.monthSelector}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mes anterior"
            onPress={() => setMonthStart((month) => shiftMonth(month, -1))}
            style={styles.monthArrow}
          >
            <MaterialCommunityIcons name="chevron-left" size={23} color={theme.colors.ink} />
          </Pressable>
          <Text style={styles.monthText}>{monthLabel(monthStart)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mes siguiente"
            disabled={monthStart >= currentMonth}
            onPress={() => setMonthStart((month) => shiftMonth(month, 1))}
            style={[styles.monthArrow, monthStart >= currentMonth && styles.disabledControl]}
          >
            <MaterialCommunityIcons name="chevron-right" size={23} color={theme.colors.ink} />
          </Pressable>
        </View>

        {view === 'summary' ? (
          <>
            <View style={styles.balanceCard}>
              <View style={styles.balanceTop}>
                <Text style={styles.balanceLabel}>SALDO EN TUS CUENTAS</Text>
                <MaterialCommunityIcons name="eye-outline" size={17} color="#B9CEC0" />
              </View>
              <Text style={styles.balanceValue}>{formatPENMinor(currentBalance)}</Text>
              <Text style={styles.balanceCaption}>
                Saldo inicial + ingresos − gastos y transferencias
              </Text>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryRow}>
                <SummaryAmount
                  label="Ingresos del mes"
                  value={summary?.income_minor ?? '0'}
                  positive
                />
                <View style={styles.summarySeparator} />
                <SummaryAmount label="Gastos del mes" value={summary?.expense_minor ?? '0'} />
              </View>
            </View>

            <View style={styles.quickActions}>
              <QuickAction
                icon="arrow-down-left"
                label="Ingreso"
                onPress={() => {
                  openTransaction();
                  setKind('income');
                }}
              />
              <QuickAction icon="arrow-up-right" label="Gasto" onPress={openTransaction} />
              <QuickAction
                icon="swap-horizontal"
                label="Transferir"
                onPress={() => {
                  openTransaction();
                  setKind('transfer');
                }}
              />
            </View>

            {renderAccounts()}

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Por categoría</Text>
                  <Text style={styles.sectionHint}>
                    Gastos e ingresos de {monthLabel(monthStart)}
                  </Text>
                </View>
              </View>
              {summary?.categories.length ? (
                <View style={styles.breakdownCard}>
                  {summary.categories.map((entry, index) => {
                    const amount = BigInt(entry.amount_minor);
                    const total = BigInt(
                      entry.kind === 'expense' ? summary.expense_minor : summary.income_minor,
                    );
                    const ratio = total > 0n ? Number((amount * 100n) / total) : 0;
                    const width = `${Math.min(100, ratio)}%` as `${number}%`;
                    return (
                      <View
                        key={entry.category_id}
                        style={[styles.breakdownItem, index > 0 && styles.breakdownBorder]}
                      >
                        <View
                          style={[
                            styles.breakdownGlyph,
                            {
                              backgroundColor:
                                categoryById.get(entry.category_id)?.color ??
                                theme.colors.primarySoft,
                            },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={categoryIcon(entry.icon)}
                            size={17}
                            color={theme.colors.primary}
                          />
                        </View>
                        <View style={styles.breakdownCopy}>
                          <View style={styles.budgetTextRow}>
                            <Text style={styles.breakdownName}>{entry.name}</Text>
                            <Text style={styles.breakdownAmount}>
                              {formatPENMinor(entry.amount_minor)}
                            </Text>
                          </View>
                          <View style={styles.progressTrack}>
                            <View
                              style={[
                                styles.progressFill,
                                entry.kind === 'income' && styles.incomeFill,
                                { width },
                              ]}
                            />
                          </View>
                          <Text style={styles.transactionMeta}>
                            {entry.kind === 'income' ? 'Ingreso' : 'Gasto'} ·{' '}
                            {entry.transaction_count}{' '}
                            {entry.transaction_count === 1 ? 'movimiento' : 'movimientos'}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.emptyInline}>
                  El resumen aparecerá al registrar movimientos.
                </Text>
              )}
            </View>
          </>
        ) : null}

        {view === 'budget' ? (
          <>
            {renderBudgets()}
            <View style={[styles.section, styles.lastSection]}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Planifica</Text>
                  <Text style={styles.sectionHint}>Deudas, proyección y pagos a negociar</Text>
                </View>
              </View>
              <View style={styles.shortcutList}>
                {PLANNING_SHORTCUTS.map((item) => (
                  <Pressable
                    key={item.tab}
                    accessibilityRole="button"
                    onPress={() => openPlanning(item.tab)}
                    style={styles.shortcut}
                  >
                    <View style={styles.shortcutGlyph}>
                      <MaterialCommunityIcons
                        name={item.icon}
                        size={19}
                        color={theme.colors.primary}
                      />
                    </View>
                    <View style={styles.transactionCopy}>
                      <Text style={styles.transactionTitle}>{item.title}</Text>
                      <Text style={styles.transactionMeta}>{item.hint}</Text>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={21}
                      color={theme.colors.primary}
                    />
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        ) : null}

        {view === 'movements' ? renderTransactions() : null}

        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.errorNotice}>
            {error}
          </Text>
        ) : null}
        <Text style={styles.privacyNote}>
          Tus movimientos son privados y no se conectan a tu banco.
        </Text>
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Añadir movimiento"
        onPress={openTransaction}
        style={styles.fab}
      >
        <MaterialCommunityIcons name="plus" size={24} color="white" />
      </Pressable>

      <TransactionModal
        visible={transactionOpen}
        onClose={() => setTransactionOpen(false)}
        saving={saving}
        kind={kind}
        setKind={setKind}
        amountText={amountText}
        setAmountText={setAmountText}
        note={note}
        setNote={setNote}
        occurredOn={occurredOn}
        setOccurredOn={setOccurredOn}
        accounts={accounts}
        accountId={accountId}
        setAccountId={setAccountId}
        destinationAccountId={destinationAccountId}
        setDestinationAccountId={setDestinationAccountId}
        categories={selectedKindCategories}
        categoryId={categoryId}
        setCategoryId={setCategoryId}
        showNewCategory={showNewCategory}
        setShowNewCategory={setShowNewCategory}
        newCategoryName={newCategoryName}
        setNewCategoryName={setNewCategoryName}
        notice={notice}
        onAddCategory={submitCategory}
        onSubmit={submitTransaction}
      />

      <AccountModal
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
        saving={saving}
        name={accountName}
        setName={setAccountName}
        accountType={accountType}
        setAccountType={setAccountType}
        openingBalance={openingBalance}
        setOpeningBalance={setOpeningBalance}
        notice={notice}
        onSubmit={submitAccount}
      />

      <BudgetPlanningModal
        visible={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        onSaved={async () => {
          setNotice('Cambios guardados.');
          await refresh();
        }}
        categories={categories.filter((category) => category.kind === 'expense')}
        budgets={snapshot?.budgets ?? []}
        transactions={snapshot?.transactions ?? []}
        monthStart={monthStart}
        monthName={monthLabel(monthStart)}
        initialTab={planningTab}
      />

      <FinanceAssistantModal
        visible={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        onSaved={() => refresh()}
      />
    </SafeAreaView>
  );
}

function StatusPill({ status }: { status: BudgetStatus }) {
  return (
    <View
      style={[
        styles.pill,
        status === 'watch' && styles.pillWatch,
        status === 'over' && styles.pillOver,
      ]}
    >
      <Text
        style={[
          styles.pillText,
          status === 'watch' && styles.pillTextWatch,
          status === 'over' && styles.pillTextOver,
        ]}
      >
        {STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

function SummaryAmount({
  label,
  value,
  positive = false,
}: {
  label: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <View style={styles.summaryAmount}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={[styles.summaryValue, positive && styles.summaryPositive]}>
        {formatPENMinor(value)}
      </Text>
    </View>
  );
}

function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.quickAction}>
      <View style={styles.quickIcon}>
        <MaterialCommunityIcons name={icon} size={18} color={theme.colors.primary} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
    </Pressable>
  );
}

function TransactionModal(props: {
  visible: boolean;
  onClose: () => void;
  saving: boolean;
  kind: FormKind;
  setKind: (kind: FormKind) => void;
  amountText: string;
  setAmountText: (value: string) => void;
  note: string;
  setNote: (value: string) => void;
  occurredOn: string;
  setOccurredOn: (value: string) => void;
  accounts: FinanceAccount[];
  accountId: string;
  setAccountId: (value: string) => void;
  destinationAccountId: string;
  setDestinationAccountId: (value: string) => void;
  categories: FinanceCategory[];
  categoryId: string;
  setCategoryId: (value: string) => void;
  showNewCategory: boolean;
  setShowNewCategory: (value: boolean) => void;
  newCategoryName: string;
  setNewCategoryName: (value: string) => void;
  notice: string | null;
  onAddCategory: () => void;
  onSubmit: () => void;
}) {
  return (
    <FormModal visible={props.visible} title="Nuevo movimiento" onClose={props.onClose}>
      <View style={styles.segmented}>
        {(['expense', 'income', 'transfer'] as const).map((item) => (
          <Pressable
            key={item}
            onPress={() => props.setKind(item)}
            style={[styles.segment, props.kind === item && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, props.kind === item && styles.segmentTextSelected]}>
              {KIND_LABELS[item]}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.formLabel}>Importe · PEN</Text>
      <TextInput
        accessibilityLabel="Importe en soles"
        style={styles.amountInput}
        value={props.amountText}
        onChangeText={props.setAmountText}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor="#A6B0AA"
        maxLength={21}
        autoFocus
      />
      {props.kind === 'transfer' ? (
        <>
          <ChoiceGroup
            title="Desde"
            options={props.accounts.map((account) => ({ id: account.id, label: account.name }))}
            selected={props.accountId}
            onSelect={props.setAccountId}
          />
          <ChoiceGroup
            title="Hacia"
            options={props.accounts
              .filter((account) => account.id !== props.accountId)
              .map((account) => ({ id: account.id, label: account.name }))}
            selected={props.destinationAccountId}
            onSelect={props.setDestinationAccountId}
          />
        </>
      ) : (
        <>
          <ChoiceGroup
            title="Cuenta"
            options={props.accounts.map((account) => ({ id: account.id, label: account.name }))}
            selected={props.accountId}
            onSelect={props.setAccountId}
          />
          <View style={styles.formSectionHeading}>
            <Text style={styles.formLabel}>Categoría</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => props.setShowNewCategory(!props.showNewCategory)}
            >
              <Text style={styles.inlineLink}>
                {props.showNewCategory ? 'Cancelar' : '+ Nueva'}
              </Text>
            </Pressable>
          </View>
          <View style={styles.choiceWrap}>
            {props.categories.map((category) => (
              <ChoicePill
                key={category.id}
                label={category.name}
                selected={category.id === props.categoryId}
                onPress={() => props.setCategoryId(category.id)}
              />
            ))}
          </View>
          {props.showNewCategory ? (
            <View style={styles.inlineCategory}>
              <TextInput
                value={props.newCategoryName}
                onChangeText={props.setNewCategoryName}
                placeholder="Nombre de la categoría"
                style={styles.textInput}
                maxLength={40}
              />
              <Pressable
                disabled={props.saving}
                onPress={props.onAddCategory}
                style={styles.inlineAdd}
                accessibilityRole="button"
              >
                <Text style={styles.inlineAddText}>Crear</Text>
              </Pressable>
            </View>
          ) : null}
        </>
      )}
      <Text style={styles.formLabel}>Fecha</Text>
      <TextInput
        accessibilityLabel="Fecha del movimiento"
        style={styles.textInput}
        value={props.occurredOn}
        onChangeText={props.setOccurredOn}
        placeholder="AAAA-MM-DD"
        maxLength={10}
      />
      <Text style={styles.formLabel}>
        Nota <Text style={styles.optional}>(opcional)</Text>
      </Text>
      <TextInput
        accessibilityLabel="Nota del movimiento"
        style={styles.textInput}
        value={props.note}
        onChangeText={props.setNote}
        placeholder="¿En qué lo usaste?"
        maxLength={160}
      />
      {props.notice ? (
        <Text accessibilityRole="alert" style={styles.modalNotice}>
          {props.notice}
        </Text>
      ) : null}
      <Pressable
        disabled={props.saving}
        onPress={props.onSubmit}
        style={[styles.primaryButton, props.saving && styles.buttonDisabled]}
        accessibilityRole="button"
      >
        <Text style={styles.primaryButtonText}>
          {props.saving ? 'Guardando…' : 'Guardar movimiento'}
        </Text>
      </Pressable>
      <Text style={styles.modalFootnote}>Podrás anularlo si necesitas corregir un error.</Text>
    </FormModal>
  );
}

function AccountModal(props: {
  visible: boolean;
  onClose: () => void;
  saving: boolean;
  name: string;
  setName: (value: string) => void;
  accountType: FinanceAccountType;
  setAccountType: (value: FinanceAccountType) => void;
  openingBalance: string;
  setOpeningBalance: (value: string) => void;
  notice: string | null;
  onSubmit: () => void;
}) {
  return (
    <FormModal visible={props.visible} title="Añadir cuenta" onClose={props.onClose}>
      <Text style={styles.formLabel}>Nombre</Text>
      <TextInput
        accessibilityLabel="Nombre de la cuenta"
        style={styles.textInput}
        value={props.name}
        onChangeText={props.setName}
        placeholder="Ej. Cuenta sueldo"
        maxLength={50}
      />
      <ChoiceGroup
        title="Tipo"
        options={ACCOUNT_TYPES.map((account) => ({ id: account.value, label: account.label }))}
        selected={props.accountType}
        onSelect={(value) => props.setAccountType(value as FinanceAccountType)}
      />
      <Text style={styles.formLabel}>
        {props.accountType === 'credit_card' ? 'Deuda actual · PEN' : 'Saldo inicial · PEN'}
      </Text>
      <TextInput
        accessibilityLabel="Saldo inicial en soles"
        style={styles.textInput}
        value={props.openingBalance}
        onChangeText={props.setOpeningBalance}
        keyboardType="decimal-pad"
        placeholder="0.00"
        maxLength={21}
      />
      {props.accountType === 'credit_card' ? (
        <Text style={styles.modalFootnote}>La deuda se registra como saldo negativo.</Text>
      ) : null}
      {props.notice ? (
        <Text accessibilityRole="alert" style={styles.modalNotice}>
          {props.notice}
        </Text>
      ) : null}
      <Pressable
        disabled={props.saving}
        onPress={props.onSubmit}
        style={[styles.primaryButton, props.saving && styles.buttonDisabled]}
        accessibilityRole="button"
      >
        <Text style={styles.primaryButtonText}>{props.saving ? 'Guardando…' : 'Crear cuenta'}</Text>
      </Pressable>
    </FormModal>
  );
}

function FormModal({
  visible,
  title,
  onClose,
  children,
}: React.PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.modalFlex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={onClose}
              style={styles.closeButton}
            >
              <MaterialCommunityIcons name="close" size={20} color={theme.colors.ink} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

function ChoiceGroup({
  title,
  options,
  selected,
  onSelect,
}: {
  title: string;
  options: { id: string; label: string }[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <View style={styles.choiceGroup}>
      <Text style={styles.formLabel}>{title}</Text>
      <View style={styles.choiceWrap}>
        {options.length ? (
          options.map((option) => (
            <ChoicePill
              key={option.id}
              label={option.label}
              selected={option.id === selected}
              onPress={() => onSelect(option.id)}
            />
          ))
        ) : (
          <Text style={styles.emptyCopy}>Añade otra cuenta para hacer una transferencia.</Text>
        )}
      </View>
    </View>
  );
}

function ChoicePill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choicePill, selected && styles.choiceSelected]}
    >
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const CATEGORY_ICON_NAMES = new Set([
  'food-apple-outline',
  'home-outline',
  'car-outline',
  'heart-pulse',
  'shopping-outline',
  'lightning-bolt-outline',
  'movie-open-outline',
  'dots-horizontal-circle-outline',
  'briefcase-outline',
  'store-outline',
  'cash-plus',
  'circle-outline',
]);

function categoryIcon(name: string): React.ComponentProps<typeof MaterialCommunityIcons>['name'] {
  return (CATEGORY_ICON_NAMES.has(name) ? name : 'cash') as React.ComponentProps<
    typeof MaterialCommunityIcons
  >['name'];
}

function accountIcon(
  type: FinanceAccountType,
): React.ComponentProps<typeof MaterialCommunityIcons>['name'] {
  switch (type) {
    case 'cash':
      return 'cash';
    case 'bank':
      return 'bank-outline';
    case 'savings':
      return 'piggy-bank-outline';
    case 'credit_card':
      return 'credit-card-outline';
    default:
      return 'wallet-outline';
  }
}

function accountTypeLabel(type: FinanceAccountType): string {
  return ACCOUNT_TYPES.find((account) => account.value === type)?.label ?? 'Cuenta';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.canvas },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 100 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: theme.colors.primary, fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  title: {
    marginTop: 4,
    color: theme.colors.ink,
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  assistantButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: theme.colors.dark,
  },
  viewTabs: {
    flexDirection: 'row',
    gap: 3,
    marginTop: 15,
    padding: 3,
    borderRadius: 13,
    backgroundColor: '#E9EEE9',
  },
  viewTab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
  viewTabActive: {
    backgroundColor: theme.colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  viewTabText: { color: theme.colors.muted, fontSize: 11, fontWeight: '700' },
  viewTabTextActive: { color: theme.colors.ink },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
    shadowColor: theme.colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.primarySoft,
  },
  pillWatch: { backgroundColor: theme.colors.accentSoft },
  pillOver: { backgroundColor: theme.colors.dangerSoft },
  pillText: { color: theme.colors.primary, fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
  pillTextWatch: { color: theme.colors.accentInk },
  pillTextOver: { color: theme.colors.danger },
  budgetTotalCard: {
    gap: 6,
    marginBottom: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.surface,
  },
  cardOverline: { color: theme.colors.hint, fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  budgetTotalValue: {
    color: theme.colors.ink,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  progressTrackLarge: { height: 9, borderRadius: 5 },
  progressWatch: { backgroundColor: theme.colors.accent },
  budgetNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  shortcutList: {
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12 },
  shortcutGlyph: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.primarySoft,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 15,
    marginBottom: 12,
  },
  monthArrow: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
  },
  disabledControl: { opacity: 0.35 },
  monthText: {
    color: theme.colors.ink,
    fontSize: 15,
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  balanceCard: { padding: 19, borderRadius: 23, backgroundColor: theme.colors.dark },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { color: '#B9CEC0', fontSize: 9, fontWeight: '800', letterSpacing: 1.05 },
  balanceValue: {
    marginTop: 8,
    color: 'white',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  balanceCaption: { marginTop: 4, color: '#B9C9BF', fontSize: 10 },
  summaryDivider: { height: 1, marginVertical: 15, backgroundColor: 'rgba(255,255,255,.13)' },
  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  summaryAmount: { flex: 1 },
  summaryLabel: { color: '#B9CEC0', fontSize: 9 },
  summaryValue: { marginTop: 4, color: 'white', fontSize: 14, fontWeight: '700' },
  summaryPositive: { color: '#9DE0B2' },
  summarySeparator: {
    width: 1,
    height: 30,
    marginHorizontal: 15,
    backgroundColor: 'rgba(255,255,255,.16)',
  },
  quickActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 12 },
  quickAction: {
    flex: 1,
    minHeight: 67,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 16,
    backgroundColor: theme.colors.surface,
  },
  quickIcon: {
    width: 27,
    height: 27,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: theme.colors.primarySoft,
  },
  quickLabel: { color: theme.colors.ink, fontSize: 10, fontWeight: '700' },
  section: { marginTop: 23 },
  lastSection: { marginBottom: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  sectionTitle: { color: theme.colors.ink, fontSize: 16, fontWeight: '800', letterSpacing: -0.25 },
  sectionHint: { marginTop: 3, color: theme.colors.muted, fontSize: 10 },
  addIconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
  },
  accountRow: { gap: 9, paddingRight: 18 },
  accountCard: {
    width: 142,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 17,
    backgroundColor: theme.colors.surface,
  },
  accountGlyph: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.primarySoft,
  },
  accountName: { marginTop: 9, color: theme.colors.ink, fontSize: 11, fontWeight: '700' },
  accountBalance: { marginTop: 5, color: theme.colors.ink, fontSize: 14, fontWeight: '800' },
  accountType: { marginTop: 3, color: theme.colors.muted, fontSize: 9 },
  smallAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: theme.colors.primarySoft,
  },
  smallActionText: { color: theme.colors.primary, fontSize: 10, fontWeight: '800' },
  breakdownCard: {
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  breakdownItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  breakdownBorder: { borderTopWidth: 1, borderTopColor: theme.colors.line },
  breakdownGlyph: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  breakdownCopy: { flex: 1 },
  breakdownName: { color: theme.colors.ink, fontSize: 11, fontWeight: '700' },
  breakdownAmount: { color: theme.colors.ink, fontSize: 11, fontWeight: '800' },
  progressTrack: {
    height: 6,
    overflow: 'hidden',
    marginTop: 7,
    borderRadius: 4,
    backgroundColor: '#EDF0EC',
  },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: theme.colors.primary },
  incomeFill: { backgroundColor: '#68A77C' },
  progressOver: { backgroundColor: theme.colors.danger },
  paceMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: theme.colors.ink,
  },
  budgetWarning: { color: theme.colors.danger },
  budgetWatchText: { color: theme.colors.accentInk },
  transactionMeta: { marginTop: 5, color: theme.colors.muted, fontSize: 9 },
  budgetList: {
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  budgetItem: { paddingVertical: 12 },
  budgetTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  budgetName: { color: theme.colors.ink, fontSize: 11, fontWeight: '700' },
  budgetNumbers: { color: theme.colors.ink, fontSize: 10, fontWeight: '700' },
  budgetMuted: { color: theme.colors.muted, fontWeight: '500' },
  budgetFootnote: { marginTop: 5, color: theme.colors.muted, fontSize: 9 },
  budgetEmpty: {
    padding: 13,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  emptyInline: { color: theme.colors.muted, fontSize: 11, lineHeight: 17 },
  inlineLink: { color: theme.colors.primary, fontSize: 10, fontWeight: '800' },
  countBadge: {
    minWidth: 27,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: theme.colors.primarySoft,
    color: theme.colors.primary,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '800',
  },
  transactionList: {
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EFF2EE',
  },
  transactionGlyph: {
    width: 35,
    height: 35,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  transactionCopy: { flex: 1 },
  transactionTitle: { color: theme.colors.ink, fontSize: 11, fontWeight: '700' },
  transactionAmountWrap: { alignItems: 'flex-end', gap: 2 },
  transactionAmount: { fontSize: 11, fontWeight: '800' },
  voidLink: { color: theme.colors.muted, fontSize: 9, textDecorationLine: 'underline' },
  emptyCard: {
    alignItems: 'center',
    padding: 19,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
  },
  emptyTitle: { marginTop: 9, color: theme.colors.ink, fontSize: 13, fontWeight: '800' },
  emptyCopy: {
    marginTop: 5,
    color: theme.colors.muted,
    fontSize: 10,
    lineHeight: 16,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 13,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 11,
    backgroundColor: theme.colors.primarySoft,
  },
  emptyButtonText: { color: theme.colors.primary, fontSize: 10, fontWeight: '800' },
  privacyNote: {
    marginTop: 18,
    color: '#85928A',
    fontSize: 9,
    lineHeight: 14,
    textAlign: 'center',
  },
  notice: { marginTop: 13, color: theme.colors.primary, fontSize: 11, textAlign: 'center' },
  errorNotice: { marginTop: 13, color: theme.colors.danger, fontSize: 11, textAlign: 'center' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: theme.colors.muted, fontSize: 12 },
  errorCard: {
    margin: 22,
    marginTop: 50,
    alignItems: 'center',
    gap: 12,
    padding: 22,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 22,
    backgroundColor: theme.colors.surface,
  },
  primaryButton: {
    minHeight: 47,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 17,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
  },
  primaryButtonText: { color: 'white', fontSize: 12, fontWeight: '800' },
  buttonDisabled: { opacity: 0.6 },
  modalSafe: { flex: 1, backgroundColor: theme.colors.canvas },
  modalFlex: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
  },
  modalTitle: { color: theme.colors.ink, fontSize: 19, fontWeight: '800' },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
  },
  modalBody: { gap: 10, paddingHorizontal: 20, paddingTop: 17, paddingBottom: 30 },
  segmented: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: '#E9EEE9' },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 38,
    borderRadius: 11,
  },
  segmentSelected: { backgroundColor: theme.colors.surface },
  segmentText: { color: theme.colors.muted, fontSize: 10, fontWeight: '700' },
  segmentTextSelected: { color: theme.colors.primary },
  formLabel: { marginTop: 6, color: theme.colors.ink, fontSize: 10, fontWeight: '800' },
  amountInput: {
    height: 64,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 16,
    backgroundColor: theme.colors.surface,
    color: theme.colors.ink,
    fontSize: 27,
    fontWeight: '800',
  },
  textInput: {
    minHeight: 46,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 13,
    backgroundColor: theme.colors.surface,
    color: theme.colors.ink,
    fontSize: 12,
  },
  optional: { color: theme.colors.muted, fontWeight: '500' },
  choiceGroup: { gap: 3 },
  choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 4 },
  choicePill: {
    minHeight: 35,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
  },
  choiceSelected: { borderColor: '#9AC4A7', backgroundColor: theme.colors.primarySoft },
  choiceText: { color: theme.colors.muted, fontSize: 10, fontWeight: '700' },
  choiceTextSelected: { color: theme.colors.primary },
  formSectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inlineCategory: { flexDirection: 'row', gap: 8, marginTop: 7 },
  inlineAdd: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
  },
  inlineAddText: { color: 'white', fontSize: 10, fontWeight: '800' },
  modalNotice: { marginTop: 3, color: theme.colors.danger, fontSize: 10, lineHeight: 15 },
  modalFootnote: { color: theme.colors.muted, fontSize: 10, lineHeight: 15 },
});
