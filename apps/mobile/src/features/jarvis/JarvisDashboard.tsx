import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import type { JarvisBriefing, JarvisTaskPriority } from '@lsp/api-contracts';
import { localToday } from '@/features/finance/api';
import { theme } from '@/theme';
import {
  cancelEvent,
  completeTask,
  createEvent,
  createHabit,
  createTask,
  loadBriefing,
  toggleHabit,
} from './api';
import {
  briefingLine,
  greeting,
  localDateTime,
  parseTimeInput,
  shiftDay,
  timeLabel,
} from './jarvisPlanner';
import { syncNotifications } from './notifications';
import { RemindersCard } from './RemindersCard';

type Mode = 'event' | 'task' | 'habit';
const MODES: { key: Mode; label: string }[] = [
  { key: 'event', label: 'Cita' },
  { key: 'task', label: 'Tarea' },
  { key: 'habit', label: 'Hábito' },
];
const PRIORITY_LABEL: Record<JarvisTaskPriority, string> = {
  high: 'Alta',
  normal: 'Normal',
  low: 'Baja',
};

export function JarvisDashboard() {
  const [briefing, setBriefing] = useState<JarvisBriefing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>('event');
  const [title, setTitle] = useState('');
  const [tomorrow, setTomorrow] = useState(false);
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState<JarvisTaskPriority>('normal');

  const refresh = useCallback(() => {
    loadBriefing()
      .then((value) => {
        setBriefing(value);
        setError(null);
      })
      .catch(() => setError('No pude leer tu agenda. Revisa tu conexión, señor.'));
  }, []);
  useFocusEffect(refresh);

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setNotice(null);
    try {
      setNotice(await action());
      refresh();
      void syncNotifications().catch(() => undefined);
    } catch {
      setError('No se pudo guardar. Inténtelo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    const name = title.trim();
    if (!name) return setNotice('Escriba un título primero.');
    const day = shiftDay(localToday(), tomorrow ? 1 : 0);
    const parsed = time.trim() ? parseTimeInput(time) : null;
    if (time.trim() && !parsed)
      return setNotice('Hora no válida. Use por ejemplo 17:30 o 5:30 pm.');
    void run(async () => {
      if (mode === 'event') {
        if (!parsed) return 'Indique la hora de la cita.';
        const startsAt = localDateTime(day, parsed);
        const result = await createEvent({
          title: name,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000),
          location: location.trim(),
        });
        setTitle('');
        setTime('');
        setLocation('');
        return result.conflicts.length
          ? `Cita agendada. Ojo: se cruza con «${result.conflicts.join('», «')}».`
          : `Cita agendada ${tomorrow ? 'mañana' : 'hoy'} a las ${timeLabel(startsAt.toISOString())}.`;
      }
      if (mode === 'task') {
        await createTask({
          title: name,
          priority,
          dueAt: parsed
            ? localDateTime(day, parsed)
            : tomorrow
              ? localDateTime(day, { hour: 23, minute: 59 })
              : null,
        });
        setTitle('');
        setTime('');
        return 'Tarea anotada.';
      }
      await createHabit(name, 7);
      setTitle('');
      return 'Hábito creado. Márquelo cada día que lo cumpla.';
    });
  }

  const hour = new Date().getHours();
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <View style={styles.orbRow}>
            <View style={styles.orb}>
              <MaterialCommunityIcons
                name="microphone-outline"
                size={22}
                color={theme.colors.dark}
              />
            </View>
            <View style={styles.statusPill}>
              <View style={styles.liveDot} />
              <Text style={styles.statusText}>JARVIS · EN LÍNEA</Text>
            </View>
          </View>
          <Text style={styles.heroTitle}>{greeting(hour)}</Text>
          <Text style={styles.heroLine}>
            {briefing ? briefingLine(briefing) : (error ?? 'Preparando su resumen…')}
          </Text>
          <Text style={styles.heroHint}>La voz llega en una próxima entrega.</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.segment}>
            {MODES.map((item) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === item.key }}
                onPress={() => setMode(item.key)}
                style={[styles.segmentItem, mode === item.key && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, mode === item.key && styles.segmentTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Título"
            placeholder={
              mode === 'event'
                ? 'Cita con Carlos'
                : mode === 'task'
                  ? 'Ir al gimnasio'
                  : 'Leer 20 minutos'
            }
            placeholderTextColor={theme.colors.hint}
            value={title}
            onChangeText={setTitle}
            style={styles.input}
          />
          {mode !== 'habit' ? (
            <View style={styles.row}>
              <Chip label="Hoy" active={!tomorrow} onPress={() => setTomorrow(false)} />
              <Chip label="Mañana" active={tomorrow} onPress={() => setTomorrow(true)} />
              <TextInput
                accessibilityLabel="Hora"
                placeholder={mode === 'event' ? '17:30' : 'Hora (opcional)'}
                placeholderTextColor={theme.colors.hint}
                value={time}
                onChangeText={setTime}
                style={[styles.input, styles.timeInput]}
              />
            </View>
          ) : null}
          {mode === 'event' ? (
            <TextInput
              accessibilityLabel="Lugar"
              placeholder="Lugar (opcional)"
              placeholderTextColor={theme.colors.hint}
              value={location}
              onChangeText={setLocation}
              style={styles.input}
            />
          ) : null}
          {mode === 'task' ? (
            <View style={styles.row}>
              {(['high', 'normal', 'low'] as const).map((value) => (
                <Chip
                  key={value}
                  label={PRIORITY_LABEL[value]}
                  active={priority === value}
                  onPress={() => setPriority(value)}
                />
              ))}
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={submit}
            style={[styles.primary, busy && styles.disabled]}
          >
            <Text style={styles.primaryText}>{busy ? 'Guardando…' : 'Guardar'}</Text>
          </Pressable>
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        </View>

        <RemindersCard />

        <Section title="Agenda de hoy" icon="calendar-clock-outline">
          {briefing?.events.length ? (
            briefing.events.map((event) => (
              <View key={event.id} style={styles.item}>
                <Text style={styles.itemTime}>
                  {event.all_day ? 'Día' : timeLabel(event.starts_at)}
                </Text>
                <View style={styles.itemBody}>
                  <Text style={styles.itemTitle}>{event.title}</Text>
                  {event.location ? <Text style={styles.itemMeta}>{event.location}</Text> : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Cancelar ${event.title}`}
                  onPress={() =>
                    void run(async () => (await cancelEvent(event.id), 'Cita cancelada.'))
                  }
                  hitSlop={10}
                >
                  <MaterialCommunityIcons name="close" size={18} color={theme.colors.muted} />
                </Pressable>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>Sin citas hoy.</Text>
          )}
        </Section>

        <Section title="Pendientes" icon="checkbox-marked-circle-outline">
          {briefing?.tasks.length ? (
            briefing.tasks.map((task) => (
              <Pressable
                key={task.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: false }}
                accessibilityLabel={`Completar ${task.title}`}
                onPress={() =>
                  void run(
                    async () => (
                      await completeTask(task.id),
                      'Tarea completada. Bien hecho, señor.'
                    ),
                  )
                }
                style={styles.item}
              >
                <MaterialCommunityIcons
                  name="checkbox-blank-circle-outline"
                  size={20}
                  color={theme.colors.primary}
                />
                <View style={styles.itemBody}>
                  <Text style={styles.itemTitle}>{task.title}</Text>
                  <Text style={[styles.itemMeta, task.overdue && styles.overdue]}>
                    {PRIORITY_LABEL[task.priority]}
                    {task.due_at ? ` · ${task.overdue ? 'vencida' : timeLabel(task.due_at)}` : ''}
                  </Text>
                </View>
              </Pressable>
            ))
          ) : (
            <Text style={styles.empty}>Nada pendiente para hoy.</Text>
          )}
        </Section>

        <Section title="Hábitos" icon="leaf">
          {briefing?.habits.length ? (
            briefing.habits.map((habit) => (
              <Pressable
                key={habit.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: habit.done_today }}
                onPress={() =>
                  void run(async () => (await toggleHabit(habit.id, !habit.done_today), null))
                }
                style={styles.item}
              >
                <MaterialCommunityIcons
                  name={habit.done_today ? 'check-circle' : 'checkbox-blank-circle-outline'}
                  size={20}
                  color={habit.done_today ? theme.colors.primary : theme.colors.hint}
                />
                <View style={styles.itemBody}>
                  <Text style={styles.itemTitle}>{habit.name}</Text>
                  <Text style={styles.itemMeta}>
                    {habit.done_this_week} de {habit.target_per_week} esta semana
                  </Text>
                </View>
              </Pressable>
            ))
          ) : (
            <Text style={styles.empty}>Cree su primer hábito arriba.</Text>
          )}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <MaterialCommunityIcons name={icon} size={18} color={theme.colors.primary} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

const { colors, radii, spacing, typography } = theme;
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  hero: {
    backgroundColor: colors.dark,
    borderRadius: radii.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  orbRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  orb: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: 'rgba(240,185,91,0.35)',
  },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mint },
  statusText: { color: colors.darkMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  heroTitle: {
    color: 'white',
    fontSize: typography.heading,
    fontWeight: '800',
    marginTop: spacing.sm,
  },
  heroLine: { color: colors.darkMuted, fontSize: typography.body, lineHeight: 21 },
  heroHint: { color: colors.accent, fontSize: typography.caption, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    gap: spacing.md,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.canvas,
    borderRadius: radii.pill,
    padding: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.muted, fontWeight: '700' },
  segmentTextActive: { color: 'white' },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    color: colors.ink,
    fontSize: typography.body,
  },
  timeInput: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  chip: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { color: colors.muted, fontWeight: '700' },
  chipTextActive: { color: colors.primary },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.6 },
  primaryText: { color: 'white', fontWeight: '800', fontSize: typography.body },
  notice: { color: colors.primary, fontWeight: '600' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionTitle: { color: colors.ink, fontWeight: '800', fontSize: typography.body },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  itemTime: { width: 44, color: colors.primary, fontWeight: '800' },
  itemBody: { flex: 1 },
  itemTitle: { color: colors.ink, fontWeight: '600', fontSize: typography.body },
  itemMeta: { color: colors.muted, fontSize: typography.caption },
  overdue: { color: colors.danger, fontWeight: '700' },
  empty: { color: colors.hint },
});
