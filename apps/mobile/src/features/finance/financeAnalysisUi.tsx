import { Pressable, Text, View } from 'react-native';
import { theme } from '@/theme';

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={ui.metricRow}>
      <Text style={ui.note}>{label}</Text>
      <Text style={ui.amount}>{value}</Text>
    </View>
  );
}
export function Pill({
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
      style={[ui.pill, selected && ui.pillSelected]}
    >
      <Text style={[ui.pillText, selected && ui.pillTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export const ui = {
  wrap: { gap: 12 },
  card: {
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 17,
    backgroundColor: theme.colors.surface,
  },
  heading: { color: theme.colors.ink, fontSize: 17, fontWeight: '800' as const },
  cardTitle: { color: theme.colors.ink, fontSize: 12, fontWeight: '800' as const },
  note: { color: theme.colors.muted, fontSize: 10, lineHeight: 15 },
  error: { color: theme.colors.danger, fontSize: 11 },
  pills: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: theme.colors.canvas,
  },
  pillSelected: { backgroundColor: theme.colors.primarySoft },
  pillText: { color: theme.colors.muted, fontSize: 10, fontWeight: '700' as const },
  pillTextSelected: { color: theme.colors.primary },
  chartRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7 },
  month: {
    width: 30,
    color: theme.colors.muted,
    fontSize: 9,
    textTransform: 'capitalize' as const,
  },
  bars: { flex: 1, gap: 3 },
  bar: { height: 6, borderRadius: 4 },
  income: { backgroundColor: '#39B998' },
  expense: { backgroundColor: '#F28A64' },
  net: { width: 75, textAlign: 'right' as const, fontSize: 9, fontWeight: '700' as const },
  positive: { color: '#188966' },
  negative: { color: theme.colors.danger },
  legend: { color: '#188966', fontSize: 9 },
  expenseDot: { color: '#F28A64' },
  category: { gap: 5 },
  categoryLine: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: 8 },
  categoryName: { flex: 1, color: theme.colors.ink, fontSize: 10 },
  amount: { color: theme.colors.ink, fontSize: 10, fontWeight: '700' as const },
  track: {
    height: 7,
    overflow: 'hidden' as const,
    borderRadius: 5,
    backgroundColor: theme.colors.canvas,
  },
  fill: { height: 7, borderRadius: 5, backgroundColor: '#6478E8' },
  over: { backgroundColor: theme.colors.danger },
  warning: { color: theme.colors.danger, fontSize: 9 },
  input: {
    minHeight: 42,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    color: theme.colors.ink,
    fontSize: 12,
  },
  metricRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, gap: 8 },
  metric: { color: theme.colors.primary, fontSize: 13, fontWeight: '800' as const },
  tableHead: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderColor: theme.colors.line,
  },
  tableRow: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderColor: theme.colors.line,
  },
  tableText: { flex: 1, color: theme.colors.ink, fontSize: 8, textAlign: 'right' as const },
} as const;
