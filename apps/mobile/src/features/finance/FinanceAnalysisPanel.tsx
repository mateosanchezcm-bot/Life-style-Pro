import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type {
  FinanceDebt,
  FinanceMonthSummary,
  FinanceNegotiableExpense,
} from '@lsp/api-contracts';
import { formatPENMinor } from '@lsp/shared';
import { monthLabel, sumMinor, type DebtEventLite } from './financeAnalysis';
import { Metric, Pill, ui } from './financeAnalysisUi';
import { FinanceForecastPanel } from './FinanceForecastPanel';

type Props = {
  summaries: FinanceMonthSummary[];
  debts: FinanceDebt[];
  negotiables: FinanceNegotiableExpense[];
  payments: { amount_minor: string; occurred_on: string }[];
  debtEvents: DebtEventLite[];
  endsInCurrentMonth: boolean;
  currentBalanceMinor: string;
  loading: boolean;
  error: string | null;
};
const periods = [1, 3, 6, 12] as const;

export function FinanceAnalysisPanel(props: Props) {
  const [period, setPeriod] = useState<(typeof periods)[number]>(6);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const summaries = props.summaries.slice(-period);
  const debtOwed = sumMinor(
    props.debts.filter((item) => item.direction === 'i_owe').map((item) => item.outstanding_minor),
  );
  const receivable = sumMinor(
    props.debts
      .filter((item) => item.direction === 'owed_to_me')
      .map((item) => item.outstanding_minor),
  );
  const confirmed = sumMinor(
    props.negotiables
      .filter((item) => item.status === 'agreed' && item.confirmed_savings_minor)
      .map((item) => item.confirmed_savings_minor!),
  );
  const pendingPotential = sumMinor(
    props.negotiables
      .filter(
        (item) =>
          ['review', 'negotiating', 'proposal_sent'].includes(item.status) && item.target_minor,
      )
      .map((item) => {
        const difference = BigInt(item.current_minor) - BigInt(item.target_minor!);
        return (difference > 0n ? difference : 0n).toString();
      }),
  );
  const categories = useMemo(() => {
    const totals = new Map<string, { name: string; amount: bigint; budget: bigint }>();
    for (const summary of summaries)
      for (const category of summary.categories) {
        if (category.kind !== 'expense') continue;
        const old = totals.get(category.category_id) ?? {
          name: category.name,
          amount: 0n,
          budget: 0n,
        };
        old.amount += BigInt(category.amount_minor);
        old.budget += BigInt(category.budget_minor);
        totals.set(category.category_id, old);
      }
    return [...totals.values()].sort((a, b) =>
      a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0,
    );
  }, [summaries]);

  if (props.loading) return <Text style={ui.note}>Cargando análisis de tus movimientos…</Text>;
  if (props.error)
    return (
      <Text accessibilityRole="alert" style={ui.error}>
        {props.error}
      </Text>
    );
  if (!summaries.length) return <Text style={ui.note}>Aún no hay movimientos para analizar.</Text>;

  const maxFlow = summaries.reduce((max, month) => {
    const income = BigInt(month.income_minor);
    const expense = BigInt(month.expense_minor);
    return income > max ? income : expense > max ? expense : max;
  }, 1n);
  const maxCategory = categories.reduce((max, item) => (item.amount > max ? item.amount : max), 1n);
  const lastMonth = summaries[summaries.length - 1].month_start;
  const [lastYear, lastMonthNumber] = lastMonth.split('-').map(Number);
  const periodEndDate = new Date(lastYear, lastMonthNumber, 1);
  const periodEnd = `${periodEndDate.getFullYear()}-${String(periodEndDate.getMonth() + 1).padStart(2, '0')}-01`;
  const paymentTotal = sumMinor(
    props.payments
      .filter(
        (payment) =>
          payment.occurred_on >= summaries[0].month_start && payment.occurred_on < periodEnd,
      )
      .map((payment) => payment.amount_minor),
  );

  return (
    <View style={ui.wrap}>
      <Text style={ui.heading}>Análisis y proyecciones</Text>
      <Text style={ui.note}>
        Resumen real de los últimos 12 meses. La proyección es orientativa y usa importes promedio,
        sin asumir recurrencias no registradas.
      </Text>
      <View style={ui.pills}>
        {periods.map((value) => (
          <Pill
            key={value}
            label={value === 1 ? 'Este mes' : `${value} meses`}
            selected={period === value}
            onPress={() => setPeriod(value)}
          />
        ))}
      </View>
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Ingresos y gastos · PEN</Text>
        {summaries.map((month) => {
          const income = BigInt(month.income_minor);
          const expense = BigInt(month.expense_minor);
          return (
            <View key={month.month_start} style={ui.chartRow}>
              <Text style={ui.month}>{monthLabel(month.month_start)}</Text>
              <View style={ui.bars}>
                <View
                  accessibilityLabel={`Ingresos ${formatPENMinor(income)}`}
                  style={[
                    ui.bar,
                    ui.income,
                    { width: `${Math.max(2, Number((income * 100n) / maxFlow))}%` },
                  ]}
                />
                <View
                  accessibilityLabel={`Gastos ${formatPENMinor(expense)}`}
                  style={[
                    ui.bar,
                    ui.expense,
                    { width: `${Math.max(2, Number((expense * 100n) / maxFlow))}%` },
                  ]}
                />
              </View>
              <Text style={[ui.net, income >= expense ? ui.positive : ui.negative]}>
                {formatPENMinor(income - expense)}
              </Text>
            </View>
          );
        })}
        <Text style={ui.legend}>
          ● Ingresos <Text style={ui.expenseDot}>●</Text> Gastos · neto al final de cada fila
        </Text>
      </View>
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Presupuesto y gasto por categoría · período</Text>
        {categories.length ? (
          categories.map((item) => {
            const width = Number((item.amount * 100n) / maxCategory);
            const used = item.budget ? Number((item.amount * 100n) / item.budget) : null;
            return (
              <Pressable
                key={item.name}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedCategory === item.name }}
                onPress={() =>
                  setSelectedCategory(selectedCategory === item.name ? null : item.name)
                }
                style={ui.category}
              >
                <View style={ui.categoryLine}>
                  <Text style={ui.categoryName}>{item.name}</Text>
                  <Text style={ui.amount}>
                    {formatPENMinor(item.amount)}
                    {item.budget ? ` / ${formatPENMinor(item.budget)}` : ''}
                  </Text>
                </View>
                <View style={ui.track}>
                  <View
                    style={[
                      ui.fill,
                      { width: `${Math.min(100, Math.max(2, width))}%` },
                      used !== null && used >= 100 ? ui.over : null,
                    ]}
                  />
                </View>
                {selectedCategory === item.name && item.budget ? (
                  <Text style={ui.note}>
                    Disponible: {formatPENMinor(item.budget - item.amount)} · {used}% utilizado
                  </Text>
                ) : null}
                {used !== null && used >= 100 ? (
                  <Text style={ui.warning}>Límite alcanzado o superado ({used}%)</Text>
                ) : null}
              </Pressable>
            );
          })
        ) : (
          <Text style={ui.note}>Sin gastos por categoría en este período.</Text>
        )}
      </View>
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Flujo, deudas y negociaciones</Text>
        <Metric
          label="Pagos de deuda registrados en período"
          value={formatPENMinor(paymentTotal)}
        />
        <Text style={ui.note}>
          Los pagos se registran en un historial aparte y no están incluidos en el saldo de cuentas
          ni en gastos ordinarios; se muestran una sola vez aquí.
        </Text>
        <Metric label="Deudas pendientes" value={formatPENMinor(debtOwed)} />
        <Metric label="Por cobrar" value={formatPENMinor(receivable)} />
        <Metric label="Ahorro confirmado" value={formatPENMinor(confirmed)} />
        <Metric
          label="Ahorro potencial (cadencia no registrada)"
          value={formatPENMinor(pendingPotential)}
        />
        <Text style={ui.note}>
          El historial de amortización real de cada deuda está en su ficha. La proyección de deuda
          solo usa la cuota e interés anual que registraste.
        </Text>
      </View>
      <FinanceForecastPanel
        summaries={summaries}
        debts={props.debts}
        debtEvents={props.debtEvents}
        currentBalanceMinor={props.currentBalanceMinor}
        endsInCurrentMonth={props.endsInCurrentMonth}
      />
    </View>
  );
}
