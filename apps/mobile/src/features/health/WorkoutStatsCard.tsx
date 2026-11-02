import { StyleSheet, Text, View } from 'react-native';
import type { WorkoutLog } from '@lsp/api-contracts';
import { theme } from '@/theme';
import { personalRecords, workoutStats } from './workoutStats';

export function WorkoutStatsCard({ history, today }: { history: WorkoutLog[]; today: string }) {
  const stats = workoutStats(history, today);
  const records = personalRecords(history);
  const maxSessions = Math.max(1, ...stats.weekly.map((week) => week.sessions));
  if (!history.length)
    return (
      <View style={styles.card}>
        <Text style={styles.muted}>Registra tu primera sesión para ver estadísticas.</Text>
      </View>
    );
  return (
    <View style={styles.card}>
      <View style={styles.metrics}>
        <Metric label="Sesiones 7 días" value={String(stats.sessions7)} />
        <Metric label="Sesiones 30 días" value={String(stats.sessions30)} />
        <Metric label="Minutos 30 días" value={String(stats.minutes30)} />
        <Metric label="Volumen 30 días" value={String(stats.volume30)} />
      </View>
      <Text style={styles.title}>Sesiones por semana</Text>
      <View style={styles.chart}>
        {stats.weekly.map((week) => (
          <View
            key={week.weekStart}
            style={styles.column}
            accessibilityLabel={`Semana del ${week.weekStart}: ${week.sessions} sesiones`}
          >
            <Text style={styles.count}>{week.sessions || ''}</Text>
            <View style={[styles.bar, { height: 4 + (week.sessions / maxSessions) * 56 }]} />
            <Text style={styles.week}>
              {week.weekStart.slice(8, 10)}/{week.weekStart.slice(5, 7)}
            </Text>
          </View>
        ))}
      </View>
      {stats.topExercises.length ? (
        <>
          <Text style={styles.title}>Ejercicios más frecuentes · 30 días</Text>
          {stats.topExercises.map((item) => (
            <View key={item.name} style={styles.row}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.muted}>
                {item.sessions} sesiones · {item.volume} reps
              </Text>
            </View>
          ))}
        </>
      ) : null}
      {records.length ? (
        <>
          <Text style={styles.title}>Mejores marcas · 1RM estimado</Text>
          {records.map((item) => (
            <View key={item.name} style={styles.row}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.muted}>
                {item.oneRepMax} kg ({item.weightKg} kg × {item.reps})
              </Text>
            </View>
          ))}
        </>
      ) : null}
      <Text style={styles.muted}>
        Calculado con tus registros reales. Volumen = series × repeticiones. El 1RM es una
        estimación a partir del peso que registres, no una prueba máxima.
      </Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 15,
    borderRadius: 20,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F5F7F3',
  },
  value: { color: theme.colors.primary, fontSize: 18, fontWeight: '800' },
  title: { color: theme.colors.ink, fontSize: 11, fontWeight: '800' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 92 },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  bar: { width: '70%', borderRadius: 5, backgroundColor: theme.colors.primary },
  count: { color: theme.colors.muted, fontSize: 9 },
  week: { color: theme.colors.muted, fontSize: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, color: theme.colors.ink, fontSize: 11 },
  muted: { color: theme.colors.muted, fontSize: 10, lineHeight: 15 },
});
