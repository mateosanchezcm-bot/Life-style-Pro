import { useMemo, useState } from 'react';
import { ScrollView, Share, Text, TextInput, View } from 'react-native';
import type { FinanceDebt, FinanceMonthSummary } from '@lsp/api-contracts';
import { formatPENMinor, parsePENMinor } from '@lsp/shared';
import { theme } from '@/theme';
import { firstDayOfCurrentMonth } from './api';
import {
  financeRowsToCsv,
  historicalRows,
  monthLabel,
  projectionRows,
  type DebtEventLite,
  type FinanceMonthRow,
  type Scenario,
} from './financeAnalysis';
import { Metric, Pill, ui } from './financeAnalysisUi';

type Props = {
  summaries: FinanceMonthSummary[];
  debts: FinanceDebt[];
  debtEvents: DebtEventLite[];
  currentBalanceMinor: string;
  endsInCurrentMonth: boolean;
};
const scenarios: [Scenario, string][] = [
  ['base', 'Base'],
  ['conservative', 'Conservador'],
  ['optimistic', 'Optimista'],
];
const horizons = [3, 6, 12] as const;

function parsePct(input: string): number {
  const value = Number.parseInt(input, 10);
  return Number.isFinite(value) ? Math.max(-90, Math.min(200, value)) : 0;
}

export function FinanceForecastPanel(props: Props) {
  const [horizon, setHorizon] = useState<(typeof horizons)[number]>(6);
  const [scenario, setScenario] = useState<Scenario>('base');
  const [incomePct, setIncomePct] = useState('0');
  const [expensePct, setExpensePct] = useState('0');
  const [saving, setSaving] = useState('0');
  const [shareError, setShareError] = useState<string | null>(null);

  const history = useMemo(
    () =>
      historicalRows({
        summaries: props.summaries,
        debts: props.debts,
        events: props.debtEvents,
        currentBalanceMinor: props.currentBalanceMinor,
        endsInCurrentMonth: props.endsInCurrentMonth,
      }),
    [props],
  );
  const projection = useMemo(
    () =>
      projectionRows({
        summaries: props.summaries,
        debts: props.debts,
        months: horizon,
        scenario,
        simulation: {
          incomePct: parsePct(incomePct),
          expensePct: parsePct(expensePct),
          savingMinor: parsePENMinor(saving) ?? '0',
        },
        startMonth: firstDayOfCurrentMonth(),
        startBalanceMinor: props.currentBalanceMinor,
      }),
    [props, horizon, scenario, incomePct, expensePct, saving],
  );
  const rows = [...history, ...projection];
  const last = projection[projection.length - 1];
  const budgetMax = maxOf(history.flatMap((r) => [r.expenseMinor, r.plannedExpenseMinor ?? 0n]));

  const exportCsv = async () => {
    setShareError(null);
    try {
      await Share.share({ title: 'Finanzas LIFE STYLE PRO', message: financeRowsToCsv(rows) });
    } catch {
      setShareError('No se pudo abrir el menú para compartir el CSV.');
    }
  };

  return (
    <>
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Simulador y proyección</Text>
        <View style={ui.pills}>
          {horizons.map((value) => (
            <Pill
              key={value}
              label={`${value} meses`}
              selected={horizon === value}
              onPress={() => setHorizon(value)}
            />
          ))}
        </View>
        <View style={ui.pills}>
          {scenarios.map(([key, title]) => (
            <Pill
              key={key}
              label={title}
              selected={scenario === key}
              onPress={() => setScenario(key)}
            />
          ))}
        </View>
        <View style={local.inputs}>
          <SimInput label="Ingresos %" value={incomePct} onChange={setIncomePct} />
          <SimInput label="Gastos %" value={expensePct} onChange={setExpensePct} />
          <SimInput label="Ahorro/mes PEN" value={saving} onChange={setSaving} decimal />
        </View>
        {last ? (
          <>
            <Metric label="Neto mensual estimado" value={formatPENMinor(last.netMinor)} />
            <Metric
              label={`Saldo estimado en ${horizon} meses`}
              value={formatPENMinor(last.balanceMinor ?? 0n)}
            />
            <Metric
              label="Deuda estimada pendiente"
              value={formatPENMinor(last.debtOutstandingMinor)}
            />
          </>
        ) : null}
        <Text style={ui.note}>
          Cálculo determinista sobre el promedio real del período: conservador reduce ingresos y
          aumenta gastos 10%; optimista reduce gastos 10%. La deuda usa tu cuota e interés anual
          simple. Nada de esto se guarda ni modifica tus registros.
        </Text>
      </View>
      <SeriesCard
        title="Evolución del saldo · PEN"
        rows={rows}
        pick={(row) => row.balanceMinor}
        empty={
          props.endsInCurrentMonth
            ? null
            : 'El saldo histórico se reconstruye solo al analizar el mes actual.'
        }
      />
      <SeriesCard
        title="Evolución de deudas · PEN"
        rows={rows}
        pick={(row) => row.debtOutstandingMinor}
      />
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Presupuesto vs. gasto real · PEN</Text>
        {history.map((row) => (
          <View key={row.month} style={ui.chartRow}>
            <Text style={ui.month}>{monthLabel(row.month)}</Text>
            <View style={ui.bars}>
              <Bar value={row.expenseMinor} max={budgetMax} style={ui.expense} />
              <Bar value={row.plannedExpenseMinor ?? 0n} max={budgetMax} style={local.planned} />
            </View>
            <Text style={ui.net}>
              {row.plannedExpenseMinor
                ? formatPENMinor(row.plannedExpenseMinor - row.expenseMinor)
                : 'Sin límite'}
            </Text>
          </View>
        ))}
        <Text style={ui.legend}>
          <Text style={ui.expenseDot}>●</Text> Gasto real <Text style={local.plannedDot}>●</Text>{' '}
          Planificado · disponible al final
        </Text>
      </View>
      <View style={ui.card}>
        <Text style={ui.cardTitle}>Flujo de caja y detalle tipo Excel · PEN</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>
            <View style={ui.tableHead}>
              {[
                'Mes',
                'Tipo',
                'Ingreso',
                'Gasto',
                'Plan',
                'Neto',
                'Pago deuda',
                'Cobros',
                'Saldo',
                'Deuda',
              ].map((title) => (
                <Text key={title} style={local.cell}>
                  {title}
                </Text>
              ))}
            </View>
            {rows.map((row) => (
              <View
                key={`${row.kind}-${row.month}`}
                style={[ui.tableRow, row.kind === 'estimated' && local.estimatedRow]}
              >
                <Text style={local.cell}>{row.month.slice(0, 7)}</Text>
                <Text style={local.cell}>{row.kind === 'historical' ? 'Real' : 'Estimado'}</Text>
                {[
                  row.incomeMinor,
                  row.expenseMinor,
                  row.plannedExpenseMinor,
                  row.netMinor,
                  row.debtPaidMinor,
                  row.debtCollectedMinor,
                  row.balanceMinor,
                  row.debtOutstandingMinor,
                ].map((value, index) => (
                  <Text key={index} style={local.cell}>
                    {value === null ? '—' : formatPENMinor(value)}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
        <Text style={ui.note}>
          Real: libro de movimientos. Plan: límites mensuales. Estimado: proyección del escenario.
          Pagos y cobros de deudas van en historial aparte y no alteran el saldo de cuentas.
        </Text>
        <Pill label="Exportar CSV" selected onPress={() => void exportCsv()} />
        {shareError ? <Text style={ui.warning}>{shareError}</Text> : null}
      </View>
    </>
  );
}

function maxOf(values: bigint[]): bigint {
  return values.reduce((max, value) => {
    const abs = value < 0n ? -value : value;
    return abs > max ? abs : max;
  }, 1n);
}

function Bar({ value, max, style }: { value: bigint; max: bigint; style: object }) {
  const abs = value < 0n ? -value : value;
  return (
    <View
      accessibilityLabel={formatPENMinor(value)}
      style={[ui.bar, style, { width: `${Math.max(2, Number((abs * 100n) / max))}%` }]}
    />
  );
}

function SeriesCard({
  title,
  rows,
  pick,
  empty = null,
}: {
  title: string;
  rows: FinanceMonthRow[];
  pick: (row: FinanceMonthRow) => bigint | null;
  empty?: string | null;
}) {
  const max = maxOf(rows.map((row) => pick(row) ?? 0n));
  return (
    <View style={ui.card}>
      <Text style={ui.cardTitle}>{title}</Text>
      {rows.map((row) => {
        const value = pick(row);
        if (value === null) return null;
        return (
          <View key={`${row.kind}-${row.month}`} style={ui.chartRow}>
            <Text style={ui.month}>{monthLabel(row.month)}</Text>
            <View style={ui.bars}>
              <Bar
                value={value}
                max={max}
                style={
                  value < 0n
                    ? local.negative
                    : row.kind === 'estimated'
                      ? local.estimated
                      : local.real
                }
              />
            </View>
            <Text style={[ui.net, value < 0n ? ui.negative : null]}>{formatPENMinor(value)}</Text>
          </View>
        );
      })}
      {empty ? <Text style={ui.note}>{empty}</Text> : null}
      <Text style={ui.legend}>
        <Text style={local.realDot}>●</Text> Real <Text style={local.estimatedDot}>●</Text> Estimado
      </Text>
    </View>
  );
}

function SimInput({
  label,
  value,
  onChange,
  decimal = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  decimal?: boolean;
}) {
  return (
    <View style={local.inputBox}>
      <Text style={ui.note}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType={decimal ? 'decimal-pad' : 'numbers-and-punctuation'}
        value={value}
        onChangeText={onChange}
        style={ui.input}
      />
    </View>
  );
}

const local = {
  inputs: { flexDirection: 'row' as const, gap: 8 },
  inputBox: { flex: 1, gap: 4 },
  real: { backgroundColor: '#6478E8' },
  estimated: { backgroundColor: '#B9C3F5' },
  negative: { backgroundColor: theme.colors.danger },
  planned: { backgroundColor: '#B9C3F5' },
  realDot: { color: '#6478E8' },
  estimatedDot: { color: '#B9C3F5' },
  plannedDot: { color: '#B9C3F5' },
  estimatedRow: { backgroundColor: theme.colors.canvas },
  cell: { width: 72, color: theme.colors.ink, fontSize: 8, textAlign: 'right' as const },
} as const;
