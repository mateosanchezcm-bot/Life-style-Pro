import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { ModuleCard } from '@/components/ModuleCard';
import { firstDayOfCurrentMonth, loadFinanceSnapshot, localToday } from '@/features/finance/api';
import { monthElapsedPercent } from '@/features/finance/financePlanning';
import { loadFitness } from '@/features/health/api';
import { homeInsights, type Insight } from '@/features/home/homeInsights';
import { homeSummary, type HomeSummary } from '@/features/home/homeSummary';
import { formatPENMinor } from '@lsp/shared';
import { theme } from '@/theme';

const INSIGHT_ICONS = {
  alert: 'alert-circle-outline',
  info: 'information-outline',
  good: 'check-circle-outline',
} as const;

const WEEKDAYS = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

function todayLabel(date = new Date()): string {
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

type HomeData = {
  insights: Insight[];
  summary: HomeSummary;
  financeReady: boolean;
  fitnessReady: boolean;
  monthPace: number;
};

async function loadHome(): Promise<HomeData> {
  const month = firstDayOfCurrentMonth();
  const today = localToday();
  // A disabled module or failed request just means fewer insights, never a broken home screen.
  const [finance, fitness] = await Promise.allSettled([loadFinanceSnapshot(month), loadFitness()]);
  const snapshot = finance.status === 'fulfilled' ? finance.value : null;
  const names = new Map(snapshot?.categories.map((category) => [category.id, category.name]));
  const spent = new Map(
    snapshot?.summary?.categories.map((entry) => [entry.category_id, entry.amount_minor]),
  );
  const budgets = (snapshot?.budgets ?? []).map((budget) => ({
    name: names.get(budget.category_id) ?? 'Una categoría',
    spentMinor: spent.get(budget.category_id) ?? '0',
    limitMinor: budget.amount_minor,
  }));
  const workouts = fitness.status === 'fulfilled' ? fitness.value.history : [];
  const monthPace = monthElapsedPercent(month, today);
  return {
    insights: homeInsights({ today, monthPacePercent: monthPace, budgets, workouts }),
    summary: homeSummary({
      today,
      balances: (snapshot?.accounts ?? [])
        .filter((account) => !account.archived_at)
        .map((account) => account.balance_minor),
      budgets,
      workouts,
    }),
    financeReady: Boolean(snapshot?.enabled),
    fitnessReady: fitness.status === 'fulfilled',
    monthPace,
  };
}

function lastWorkoutText(summary: HomeSummary): string {
  if (summary.lastWorkoutDaysAgo === null) return 'Registra tu primera sesión';
  if (summary.lastWorkoutDaysAgo === 0) return 'Entrenaste hoy';
  if (summary.lastWorkoutDaysAgo === 1) return 'Último: ayer';
  return `Último: hace ${summary.lastWorkoutDaysAgo} días`;
}

export default function HomePage() {
  const { session } = useAuth();
  const [data, setData] = useState<HomeData | null>(null);
  const insights = data?.insights ?? [];
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadHome()
        .then((value) => {
          if (active) setData(value);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );
  const name =
    session?.user.user_metadata?.display_name ?? session?.user.email?.split('@')[0] ?? 'hola';
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.overline}>{todayLabel()} · TU ESPACIO</Text>
            <Text style={styles.greeting}>
              Hola, {name} <Text style={styles.wave}>✦</Text>
            </Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text>
          </View>
        </View>
        {insights.length ? (
          <View style={styles.insights}>
            {insights.map((insight) => (
              <View
                key={insight.text}
                style={[styles.insight, insight.tone === 'alert' && styles.insightAlert]}
                accessibilityRole="text"
              >
                <View style={styles.insightGlyph}>
                  <MaterialCommunityIcons
                    name={INSIGHT_ICONS[insight.tone]}
                    size={17}
                    color={insight.tone === 'alert' ? theme.colors.accentInk : theme.colors.primary}
                  />
                </View>
                <Text style={styles.insightText}>{insight.text}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.hero}>
          <View style={styles.heroPill}>
            <View style={styles.liveDot} />
            <Text style={styles.heroPillText}>TU DÍA, UN PASO A LA VEZ</Text>
          </View>
          <Text style={styles.heroLabel}>SALDO EN TUS CUENTAS</Text>
          <Text style={styles.heroValue}>
            {data?.financeReady ? formatPENMinor(data.summary.balanceMinor) : '—'}
          </Text>
          <View style={styles.heroDivider} />
          <View style={styles.heroStats}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>
                {data?.summary.budgetUsedPercent != null
                  ? `${data.summary.budgetUsedPercent}%`
                  : '—'}
              </Text>
              <Text style={styles.heroStatLabel}>
                {data?.summary.budgetUsedPercent != null
                  ? `del presupuesto · ${data.monthPace}% del mes`
                  : 'Sin presupuesto este mes'}
              </Text>
            </View>
            <View style={styles.heroSeparator} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>
                {data?.fitnessReady ? data.summary.workoutsLast7Days : '—'}
              </Text>
              <Text style={styles.heroStatLabel}>
                {data?.fitnessReady
                  ? `entrenos en 7 días · ${lastWorkoutText(data.summary)}`
                  : 'Entrenos de la semana'}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Tus áreas</Text>
            <Text style={styles.sectionHint}>Cada área crece a tu ritmo.</Text>
          </View>
          <Text style={styles.sectionCount}>04 ÁREAS</Text>
        </View>
        <View style={styles.modules}>
          <ModuleCard
            title="Finanzas"
            subtitle="Cuentas y control de gastos"
            glyph="↗"
            color="#E4F2E8"
            href="/finance"
            tag="DISPONIBLE"
          />
          <ModuleCard
            title="Fitness"
            subtitle="Rutinas y progreso personal"
            glyph="⌁"
            color="#E8EDF7"
            href="/fitness"
            tag="DISPONIBLE"
          />
          <ModuleCard
            title="Nutrición"
            subtitle="Alimenta tus objetivos"
            glyph="◌"
            color="#FBF0D9"
            href="/nutrition"
            tag="DISPONIBLE"
          />
          <ModuleCard
            title="Hábitos"
            subtitle="Lo que repites, te transforma"
            glyph="✳"
            color="#F1E9F7"
            href="/habits"
          />
        </View>
        <View style={styles.note}>
          <MaterialCommunityIcons
            name="shield-check-outline"
            size={18}
            color={theme.colors.primary}
          />
          <Text style={styles.noteText}>
            Tu espacio es privado. Solo tú puedes ver tus datos personales.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.canvas },
  content: { paddingHorizontal: 20, paddingBottom: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 9,
    paddingBottom: 21,
  },
  overline: { color: '#87948B', fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  greeting: {
    marginTop: 5,
    color: theme.colors.ink,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  wave: { color: '#D99C3B', fontSize: 19 },
  avatar: {
    width: 41,
    height: 41,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DDE8DD',
    borderRadius: 15,
    backgroundColor: 'white',
  },
  avatarText: { color: theme.colors.primary, fontSize: 16, fontWeight: '800' },
  hero: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 17,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.dark,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,.1)',
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.mint },
  heroPillText: { color: '#B6DDC4', fontSize: 8, fontWeight: '800', letterSpacing: 0.9 },
  heroLabel: {
    marginTop: 15,
    color: '#9AC4A7',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  heroValue: {
    marginTop: 4,
    color: 'white',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  heroDivider: { height: 1, marginVertical: 14, backgroundColor: 'rgba(255,255,255,.1)' },
  heroStats: { flexDirection: 'row', alignItems: 'stretch', gap: 14 },
  heroStat: { flex: 1, gap: 3 },
  heroSeparator: { width: 1, backgroundColor: 'rgba(255,255,255,.1)' },
  heroStatValue: {
    color: theme.colors.mint,
    fontSize: 19,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  heroStatLabel: { color: theme.colors.darkMuted, fontSize: 10, lineHeight: 14 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 26,
    marginBottom: 13,
  },
  sectionTitle: { color: theme.colors.ink, fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  sectionHint: { marginTop: 3, color: theme.colors.muted, fontSize: 10 },
  sectionCount: { color: '#8B988F', fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  modules: { gap: 9 },
  insights: { gap: 7 },
  insight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 14,
    backgroundColor: theme.colors.primarySoft,
  },
  insightAlert: { backgroundColor: theme.colors.accentSoft },
  insightGlyph: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: theme.colors.surface,
  },
  insightText: { flex: 1, color: theme.colors.ink, fontSize: 11, lineHeight: 16 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 17,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: '#EBF3EA',
  },
  noteText: { flex: 1, color: '#5A7161', fontSize: 10, lineHeight: 14 },
});
