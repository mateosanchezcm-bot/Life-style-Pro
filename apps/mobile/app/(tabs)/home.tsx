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
import { theme } from '@/theme';

const INSIGHT_ICONS = {
  alert: 'alert-circle-outline',
  info: 'information-outline',
  good: 'check-circle-outline',
} as const;

async function loadInsights(): Promise<Insight[]> {
  const month = firstDayOfCurrentMonth();
  const today = localToday();
  // A disabled module or failed request just means fewer insights, never a broken home screen.
  const [finance, fitness] = await Promise.allSettled([loadFinanceSnapshot(month), loadFitness()]);
  const snapshot = finance.status === 'fulfilled' ? finance.value : null;
  const names = new Map(snapshot?.categories.map((category) => [category.id, category.name]));
  const spent = new Map(
    snapshot?.summary?.categories.map((entry) => [entry.category_id, entry.amount_minor]),
  );
  return homeInsights({
    today,
    monthPacePercent: monthElapsedPercent(month, today),
    budgets: (snapshot?.budgets ?? []).map((budget) => ({
      name: names.get(budget.category_id) ?? 'Una categoría',
      spentMinor: spent.get(budget.category_id) ?? '0',
      limitMinor: budget.amount_minor,
    })),
    workouts: fitness.status === 'fulfilled' ? fitness.value.history : [],
  });
}

export default function HomePage() {
  const { session } = useAuth();
  const [insights, setInsights] = useState<Insight[]>([]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadInsights()
        .then((value) => {
          if (active) setInsights(value);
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
            <Text style={styles.overline}>LUNES · TU ESPACIO</Text>
            <Text style={styles.greeting}>
              Hola, {name} <Text style={styles.wave}>✦</Text>
            </Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text>
          </View>
        </View>
        <View style={styles.hero}>
          <View style={styles.heroCopy}>
            <View style={styles.heroPill}>
              <View style={styles.liveDot} />
              <Text style={styles.heroPillText}>UN DÍA A LA VEZ</Text>
            </View>
            <Text style={styles.heroTitle}>Tu bienestar,{'\n'}en equilibrio.</Text>
            <Text style={styles.heroSubtitle}>Pequeños pasos, una vida con intención.</Text>
          </View>
          <View style={styles.heroArt}>
            <View style={styles.artCircle}>
              <MaterialCommunityIcons name="leaf" size={34} color="#C8E6D0" />
            </View>
            <Text style={styles.artSpark}>✦</Text>
          </View>
        </View>
        {insights.length ? (
          <View style={styles.insights}>
            {insights.map((insight) => (
              <View key={insight.text} style={styles.insight} accessibilityRole="text">
                <MaterialCommunityIcons
                  name={INSIGHT_ICONS[insight.tone]}
                  size={18}
                  color={insight.tone === 'alert' ? theme.colors.danger : theme.colors.primary}
                />
                <Text style={styles.insightText}>{insight.text}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Tu vida, en un solo lugar</Text>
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
    minHeight: 184,
    flexDirection: 'row',
    overflow: 'hidden',
    borderRadius: 25,
    backgroundColor: theme.colors.dark,
  },
  heroCopy: { zIndex: 1, flex: 1, justifyContent: 'center', paddingLeft: 19 },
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
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#8AD7A5' },
  heroPillText: { color: '#B6DDC4', fontSize: 8, fontWeight: '800', letterSpacing: 0.9 },
  heroTitle: {
    marginTop: 13,
    color: 'white',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 29,
  },
  heroSubtitle: { maxWidth: 210, marginTop: 7, color: '#B9C9BF', fontSize: 11 },
  heroArt: { width: 111, alignItems: 'center', justifyContent: 'center' },
  artCircle: {
    width: 94,
    height: 94,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(180,218,190,.24)',
    borderRadius: 47,
    backgroundColor: 'rgba(127,190,147,.14)',
  },
  artSpark: { position: 'absolute', top: 32, right: 24, color: '#E3B963', fontSize: 17 },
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
  insights: { gap: 7, marginTop: 14 },
  insight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: 'white',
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
