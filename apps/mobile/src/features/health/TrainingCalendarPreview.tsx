import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import type { FitnessScheduledSession, FitnessTrainingPlan } from '@lsp/api-contracts';
import { theme } from '@/theme';
import { loadTrainingCalendarPreview } from './calendarApi';
import {
  dateKey,
  getDayState,
  getMonthlyMetrics,
  monthCells,
  monthStart,
  parseDateKey,
  shiftMonth,
  type DayState,
} from './trainingCompliance';

const weekDays = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const stateColors: Record<DayState, string> = {
  completed: '#21845D',
  in_progress: '#D69325',
  pending: '#D69325',
  skipped: '#D7635A',
  future: '#6E8BC5',
  rescheduled: '#8B70B6',
  rest: '#9AA69E',
  unplanned: '#DDE4DE',
};
const localToday = () => dateKey(new Date());

export function TrainingCalendarPreview() {
  const router = useRouter();
  const [visibleMonth, setVisibleMonth] = useState(() => monthStart(new Date()));
  const [selected, setSelected] = useState(localToday());
  const [plans, setPlans] = useState<FitnessTrainingPlan[]>([]);
  const [sessions, setSessions] = useState<FitnessScheduledSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const today = localToday();
  const start = dateKey(monthStart(visibleMonth));
  const end = dateKey(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 2, 0, 12));
  const monthEnd = dateKey(
    new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0, 12),
  );
  const cells = useMemo(() => monthCells(visibleMonth), [visibleMonth]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await loadTrainingCalendarPreview(start, end);
      setPlans(result.plans);
      setSessions(result.sessions);
    } catch {
      setError('No pudimos cargar el calendario. Vuelve a intentarlo.');
    } finally {
      setLoading(false);
    }
  }, [start, end]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const monthSessions = sessions.filter(
    (item) => item.scheduled_on >= start && item.scheduled_on <= monthEnd,
  );
  const metrics = getMonthlyMetrics(monthSessions, start, monthEnd, today);
  const selectedSessions = sessions.filter((item) => item.scheduled_on === selected);
  const selectedState = getDayState(selected, today, plans, sessions);
  const firstNextSession = sessions
    .filter((item) => item.status === 'scheduled' && item.scheduled_on >= today)
    .sort((a, b) => a.scheduled_on.localeCompare(b.scheduled_on))[0];

  const changeMonth = (amount: number) => {
    const next = shiftMonth(visibleMonth, amount);
    setVisibleMonth(next);
    setSelected(dateKey(monthStart(next)));
  };

  return (
    <View style={styles.card}>
      <View style={styles.headingRow}>
        <View style={styles.calendarIcon}>
          <MaterialCommunityIcons name="calendar-heart" size={22} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Tu calendario</Text>
          <Text style={styles.copy}>Cada paso suma. Mira tu ritmo, sin presiones.</Text>
        </View>
      </View>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statNumber}>{metrics.completed}</Text>
          <Text style={styles.statLabel}>hechos este mes</Text>
        </View>
        <View style={styles.separator} />
        <View style={styles.stat}>
          <Text style={styles.statNumber}>
            {metrics.percentage === null ? '—' : `${metrics.percentage}%`}
          </Text>
          <Text style={styles.statLabel}>de lo planeado</Text>
        </View>
        <View style={styles.separator} />
        <View style={styles.stat}>
          <Text style={styles.statNumber}>{metrics.pending}</Text>
          <Text style={styles.statLabel}>por venir</Text>
        </View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => void refresh()}>
            <Text style={styles.retry}>Reintentar</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.monthRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              hitSlop={8}
              onPress={() => changeMonth(-1)}
              style={styles.monthButton}
            >
              <MaterialCommunityIcons name="chevron-left" size={22} color={theme.colors.ink} />
            </Pressable>
            <Text style={styles.month}>
              {visibleMonth.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              hitSlop={8}
              onPress={() => changeMonth(1)}
              style={styles.monthButton}
            >
              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setVisibleMonth(monthStart(new Date()));
                setSelected(today);
              }}
              style={styles.todayButton}
            >
              <Text style={styles.todayText}>Hoy</Text>
            </Pressable>
          </View>
          <View style={styles.weekRow}>
            {weekDays.map((day, index) => (
              <Text key={`${day}-${index}`} style={styles.weekDay}>
                {day}
              </Text>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((day, index) => {
              if (!day) return <View key={`empty-${index}`} style={styles.dayCell} />;
              const state = getDayState(day, today, plans, sessions);
              const isSelected = selected === day;
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={`${parseDateKey(day)?.toLocaleDateString('es-PE')}: ${state}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelected(day)}
                  style={[styles.dayCell, isSelected && styles.selectedDay]}
                >
                  <Text style={[styles.dayNumber, day === today && styles.todayNumber]}>
                    {Number(day.slice(-2))}
                  </Text>
                  <View style={[styles.dot, { backgroundColor: stateColors[state] }]} />
                </Pressable>
              );
            })}
          </View>
          <View style={styles.legend}>
            <Legend color={stateColors.completed} label="Hecho" />
            <Legend color={stateColors.pending} label="Pendiente" />
            <Legend color={stateColors.skipped} label="Omitido" />
            <Legend color={stateColors.rest} label="Descanso" />
            <Legend color={stateColors.unplanned} label="Libre" />
          </View>
          {loading ? <Text style={styles.loading}>Actualizando tus días…</Text> : null}
          <View style={styles.selectedSummary}>
            <MaterialCommunityIcons
              name={selectedState === 'completed' ? 'check-circle' : 'calendar-check'}
              size={19}
              color={stateColors[selectedState]}
            />
            <Text style={styles.selectedText}>
              {selectedSessions.length
                ? `${selectedSessions.length} sesión${selectedSessions.length === 1 ? '' : 'es'} · ${selectedSessions[0].title}`
                : selectedState === 'rest'
                  ? 'Día de descanso. También es parte del plan.'
                  : 'Un día libre de plan. Puedes retomarlo cuando quieras.'}
            </Text>
          </View>
          {firstNextSession ? (
            <Text style={styles.nextSession}>
              Siguiente: {firstNextSession.title} ·{' '}
              {parseDateKey(firstNextSession.scheduled_on)?.toLocaleDateString('es-PE', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/training-calendar')}
            style={styles.openButton}
          >
            <Text style={styles.openButtonText}>Ver y organizar mis entrenamientos</Text>
            <MaterialCommunityIcons name="arrow-right" size={17} color="white" />
          </Pressable>
        </>
      )}
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 15,
    borderRadius: 21,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  calendarIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },
  title: { color: theme.colors.ink, fontSize: 16, fontWeight: '800' },
  copy: { marginTop: 3, color: theme.colors.muted, fontSize: 11, lineHeight: 16 },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 15,
    backgroundColor: '#F5F8F5',
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statNumber: { color: theme.colors.primary, fontSize: 17, fontWeight: '900' },
  statLabel: { color: theme.colors.muted, fontSize: 9, textAlign: 'center' },
  separator: { width: 1, height: 28, backgroundColor: theme.colors.line },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  month: {
    flex: 1,
    color: theme.colors.ink,
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  monthButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: '#F5F8F5',
  },
  todayButton: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.colors.primarySoft,
  },
  todayText: { color: theme.colors.primary, fontSize: 10, fontWeight: '800' },
  weekRow: { flexDirection: 'row' },
  weekDay: {
    width: '14.2857%',
    paddingVertical: 4,
    color: theme.colors.muted,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.2857%',
    minHeight: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 3,
  },
  selectedDay: { borderColor: theme.colors.primary, backgroundColor: '#F1F7F2' },
  dayNumber: { color: theme.colors.ink, fontSize: 11, fontWeight: '700' },
  todayNumber: { color: theme.colors.primary, fontWeight: '900' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { color: theme.colors.muted, fontSize: 9 },
  selectedSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 13,
    backgroundColor: '#F7F9F7',
  },
  selectedText: { flex: 1, color: theme.colors.ink, fontSize: 10, lineHeight: 15 },
  nextSession: { color: theme.colors.muted, fontSize: 10, lineHeight: 15 },
  openButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: theme.colors.primary,
  },
  openButtonText: { color: 'white', fontSize: 11, fontWeight: '800' },
  loading: { color: theme.colors.muted, fontSize: 10, textAlign: 'center' },
  errorBox: { gap: 7, padding: 12, borderRadius: 13, backgroundColor: '#FFF3F1' },
  errorText: { color: theme.colors.danger, fontSize: 11, lineHeight: 15 },
  retry: { color: theme.colors.primary, fontSize: 11, fontWeight: '800' },
});
