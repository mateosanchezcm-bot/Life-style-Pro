import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import type {
  FitnessRoutine,
  FitnessScheduledSession,
  FitnessTrainingPlan,
  WorkoutLog,
} from '@lsp/api-contracts';
import { theme } from '@/theme';
import {
  completeScheduledSession,
  createTrainingPlan,
  editFutureSession,
  loadTrainingCalendar,
  rescheduleSession,
  skipScheduledSession,
  startScheduledSession,
  type TrainingCalendarData,
} from './calendarApi';
import {
  addDays,
  dateKey,
  getCompletedStreak,
  getDayState,
  getMonthlyMetrics,
  monthCells,
  monthKey,
  monthStart,
  parseDateKey,
  shiftMonth,
  type DayState,
} from './trainingCompliance';

const weekLabels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const weekOptions = [
  { id: 1, label: 'L' },
  { id: 2, label: 'M' },
  { id: 3, label: 'X' },
  { id: 4, label: 'J' },
  { id: 5, label: 'V' },
  { id: 6, label: 'S' },
  { id: 7, label: 'D' },
] as const;
const goals: { value: FitnessTrainingPlan['goal']; label: string }[] = [
  { value: 'strength', label: 'Fuerza' },
  { value: 'muscle', label: 'Músculo' },
  { value: 'fat_loss', label: 'Pérdida de grasa' },
  { value: 'general', label: 'Condición general' },
];
const levels: { value: FitnessTrainingPlan['level']; label: string }[] = [
  { value: 'beginner', label: 'Inicial' },
  { value: 'intermediate', label: 'Intermedio' },
  { value: 'advanced', label: 'Avanzado' },
];
const stateInfo: Record<
  DayState,
  {
    label: string;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    color: string;
    background: string;
  }
> = {
  completed: {
    label: 'Completado',
    icon: 'check-circle-outline',
    color: '#18794E',
    background: '#E6F4EC',
  },
  in_progress: {
    label: 'En curso',
    icon: 'progress-clock',
    color: '#98680B',
    background: '#FFF4D8',
  },
  pending: { label: 'Pendiente', icon: 'clock-outline', color: '#98680B', background: '#FFF4D8' },
  skipped: {
    label: 'Omitido',
    icon: 'close-circle-outline',
    color: '#A8443A',
    background: '#FCECE9',
  },
  future: {
    label: 'Programado',
    icon: 'calendar-clock-outline',
    color: '#496C9B',
    background: '#EAF1FA',
  },
  rescheduled: {
    label: 'Reprogramado',
    icon: 'calendar-arrow-right',
    color: '#7056A3',
    background: '#F0ECF8',
  },
  rest: { label: 'Descanso', icon: 'bed-outline', color: '#64756A', background: '#EEF1EE' },
  unplanned: {
    label: 'Sin planificación',
    icon: 'calendar-blank-outline',
    color: '#738078',
    background: '#F4F6F4',
  },
};

const todayKey = () => dateKey(new Date());
const monthLabel = (date: Date) =>
  date.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
const readableDate = (key: string) =>
  parseDateKey(key)?.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }) ?? key;

export function TrainingComplianceCalendar() {
  const router = useRouter();
  const today = todayKey();
  const [visibleMonth, setVisibleMonth] = useState(() => monthStart(new Date()));
  const [selectedDate, setSelectedDate] = useState(today);
  const [data, setData] = useState<TrainingCalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [planName, setPlanName] = useState('Mi plan de entrenamiento');
  const [goal, setGoal] = useState<FitnessTrainingPlan['goal']>('general');
  const [level, setLevel] = useState<FitnessTrainingPlan['level']>('beginner');
  const [duration, setDuration] = useState('45');
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState(() => addDays(today, 83));
  const [routineId, setRoutineId] = useState('');
  const [rescheduleTo, setRescheduleTo] = useState('');

  const monthFirst = dateKey(monthStart(visibleMonth));
  const monthLast = dateKey(
    new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0, 12),
  );
  const queryStart = addDays(monthFirst, -7);
  const queryEnd = addDays(monthLast, 7);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await loadTrainingCalendar(queryStart, queryEnd, today));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cargar el calendario.');
    } finally {
      setLoading(false);
    }
  }, [queryStart, queryEnd, today]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const plans = data?.plans ?? [];
  const sessions = data?.sessions ?? [];
  const routines = data?.routines ?? [];
  const workouts = data?.workouts ?? [];
  const cells = useMemo(() => monthCells(visibleMonth), [visibleMonth]);
  const monthSessions = sessions.filter(
    (item) => item.scheduled_on >= monthFirst && item.scheduled_on <= monthLast,
  );
  const metrics = getMonthlyMetrics(monthSessions, monthFirst, monthLast, today);
  const streak = getCompletedStreak(sessions, today);
  const selectedSessions = sessions.filter((item) => item.scheduled_on === selectedDate);
  const movedSessions = sessions.filter(
    (item) => item.original_scheduled_on === selectedDate && item.scheduled_on !== selectedDate,
  );
  const selectedState = getDayState(selectedDate, today, plans, sessions);
  const workoutById = new Map(workouts.map((item) => [item.id, item]));
  const selectedWeekStart = (() => {
    const weekday = parseDateKey(selectedDate)?.getDay() ?? 1;
    const mondayOffset = (weekday + 6) % 7;
    return addDays(selectedDate, -mondayOffset);
  })();
  const weeklyMetrics = getMonthlyMetrics(
    sessions,
    selectedWeekStart,
    addDays(selectedWeekStart, 6),
    today,
  );
  const selectedRoutine = routines.find((item) => item.id === routineId);
  const currentMonth = monthKey(visibleMonth);

  const act = async (action: () => Promise<void>, message: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio.');
    } finally {
      setBusy(false);
    }
  };

  const moveMonth = (amount: number) => {
    const next = shiftMonth(visibleMonth, amount);
    setVisibleMonth(next);
    const nextKey = monthKey(next);
    setSelectedDate(nextKey === currentMonth ? today : dateKey(next));
  };

  const createPlan = () => {
    if (!selectedRoutine) {
      setError('Elige una rutina guardada para crear el plan.');
      return;
    }
    const minutes = Number(duration);
    void act(
      () =>
        createTrainingPlan({
          name: planName,
          goal,
          level,
          durationMinutes: minutes,
          weekdays,
          startsOn,
          endsOn,
          exercises: selectedRoutine.exercises,
        }),
      'Plan guardado y sesiones agregadas al calendario.',
    ).then(() => setShowPlanForm(false));
  };

  const toggleWeekday = (day: number) =>
    setWeekdays((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort(),
    );

  const confirmSkip = (item: FitnessScheduledSession) => {
    Alert.alert(
      'Omitir entrenamiento',
      'La sesión quedará registrada como omitida. ¿Quieres continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Marcar omitida',
          style: 'destructive',
          onPress: () =>
            void act(() => skipScheduledSession(item.id), 'Sesión marcada como omitida.'),
        },
      ],
    );
  };

  const complete = (item: FitnessScheduledSession, durationMinutes: number) =>
    void act(
      () =>
        completeScheduledSession({
          session: item,
          performedOn: today,
          durationMinutes,
          exercises: item.exercises,
          notes: '',
        }),
      'Entrenamiento completado y guardado en tu historial.',
    );

  const selectedDateState = stateInfo[selectedState];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver a Fitness"
            onPress={() => router.back()}
            style={styles.back}
          >
            <MaterialCommunityIcons name="arrow-left" size={21} color={theme.colors.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>FITNESS · CONSTANCIA</Text>
            <Text style={styles.title}>Calendario de cumplimiento</Text>
          </View>
        </View>

        <Text style={styles.subtitle}>
          Consulta tu plan, registra cada sesión y revisa tu progreso real.
        </Text>

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        ) : null}

        <View style={styles.metricsCard}>
          <View style={styles.metricHeadline}>
            <View>
              <Text style={styles.metricLabel}>Cumplimiento del mes</Text>
              <Text style={styles.metricValue}>
                {metrics.percentage === null ? 'Sin datos suficientes' : `${metrics.percentage}%`}
              </Text>
            </View>
            <View style={styles.streakPill}>
              <MaterialCommunityIcons name="fire" size={17} color="#B46B13" />
              <Text style={styles.streakText}>{streak} seguidas</Text>
            </View>
          </View>
          <View style={styles.metricGrid}>
            <Metric label="Vencidas" value={metrics.due} />
            <Metric label="Completadas" value={metrics.completed} />
            <Metric label="Pendientes" value={metrics.pending} />
            <Metric label="Omitidas" value={metrics.skipped} />
          </View>
          <View style={styles.weekSummary}>
            <MaterialCommunityIcons name="calendar-week" size={16} color={theme.colors.primary} />
            <Text style={styles.weekText}>
              Semana de {readableDate(selectedWeekStart).split(',')[0]} · {weeklyMetrics.completed}/
              {weeklyMetrics.due} sesiones vencidas completadas
            </Text>
          </View>
        </View>

        <View style={styles.calendarCard}>
          <View style={styles.monthNav}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              onPress={() => moveMonth(-1)}
              style={styles.navButton}
            >
              <MaterialCommunityIcons name="chevron-left" size={24} color={theme.colors.ink} />
            </Pressable>
            <Text accessibilityRole="header" style={styles.monthTitle}>
              {monthLabel(visibleMonth)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              onPress={() => moveMonth(1)}
              style={styles.navButton}
            >
              <MaterialCommunityIcons name="chevron-right" size={24} color={theme.colors.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const current = monthStart(new Date());
                setVisibleMonth(current);
                setSelectedDate(today);
              }}
              style={styles.todayButton}
            >
              <Text style={styles.todayText}>Hoy</Text>
            </Pressable>
          </View>
          <View style={styles.weekHeader}>
            {weekLabels.map((label, index) => (
              <Text key={`${label}-${index}`} style={styles.weekDay}>
                {label}
              </Text>
            ))}
          </View>
          <View style={styles.calendarGrid}>
            {cells.map((key, index) => {
              if (!key) return <View key={`blank-${index}`} style={styles.dayCell} />;
              const state = getDayState(key, today, plans, sessions);
              const info = stateInfo[state];
              const isSelected = selectedDate === key;
              const dayNumber = Number(key.slice(-2));
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={`${readableDate(key)} · ${info.label}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedDate(key)}
                  style={[styles.dayCell, isSelected && styles.daySelected]}
                >
                  <Text style={[styles.dayNumber, key === today && styles.todayNumber]}>
                    {dayNumber}
                  </Text>
                  <View style={[styles.dayStatus, { backgroundColor: info.background }]}>
                    <MaterialCommunityIcons name={info.icon} size={11} color={info.color} />
                    <Text numberOfLines={1} style={[styles.dayStatusText, { color: info.color }]}>
                      {shortLabel(state)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.legend}>
            {(['completed', 'pending', 'skipped', 'rest', 'future', 'unplanned'] as DayState[]).map(
              (state) => (
                <View key={state} style={styles.legendItem}>
                  <MaterialCommunityIcons
                    name={stateInfo[state].icon}
                    size={13}
                    color={stateInfo[state].color}
                  />
                  <Text style={styles.legendText}>{stateInfo[state].label}</Text>
                </View>
              ),
            )}
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Detalle del día</Text>
            <Text style={styles.detailDate}>{readableDate(selectedDate)}</Text>
          </View>
          <View style={[styles.statePill, { backgroundColor: selectedDateState.background }]}>
            <MaterialCommunityIcons
              name={selectedDateState.icon}
              size={14}
              color={selectedDateState.color}
            />
            <Text style={[styles.stateText, { color: selectedDateState.color }]}>
              {selectedDateState.label}
            </Text>
          </View>
        </View>

        {loading && !data ? (
          <View style={styles.emptyCard}>
            <Text style={styles.helper}>Cargando tu calendario…</Text>
          </View>
        ) : selectedSessions.length || movedSessions.length ? (
          <View style={styles.card}>
            {selectedSessions.map((item) => (
              <SessionDetail
                key={item.id}
                item={item}
                workout={item.workout_log_id ? workoutById.get(item.workout_log_id) : undefined}
                routines={routines}
                today={today}
                busy={busy}
                rescheduleTo={rescheduleTo || addDays(item.scheduled_on, 1)}
                setRescheduleTo={setRescheduleTo}
                onStart={() =>
                  void act(() => startScheduledSession(item.id), 'Entrenamiento iniciado.')
                }
                onComplete={(minutes) => complete(item, minutes)}
                onSkip={() => confirmSkip(item)}
                onReschedule={() =>
                  void act(
                    () => rescheduleSession(item.id, rescheduleTo || addDays(item.scheduled_on, 1)),
                    'Sesión reprogramada.',
                  )
                }
                onEdit={(routine) =>
                  void act(
                    () =>
                      editFutureSession({
                        sessionId: item.id,
                        today,
                        routine,
                        durationMinutes: item.duration_minutes,
                      }),
                    'Sesión futura actualizada.',
                  )
                }
              />
            ))}
            {movedSessions.map((item) => (
              <View key={`moved-${item.id}`} style={styles.movedBox}>
                <MaterialCommunityIcons
                  name="calendar-arrow-right"
                  size={17}
                  color={stateInfo.rescheduled.color}
                />
                <Text style={styles.movedText}>
                  Esta sesión se reprogramó para {readableDate(item.scheduled_on)}.
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <MaterialCommunityIcons
              name={selectedDateState.icon}
              size={23}
              color={selectedDateState.color}
            />
            <Text style={styles.emptyTitle}>
              {selectedState === 'rest' ? 'Día de descanso' : 'Sin sesión para este día'}
            </Text>
            <Text style={styles.helper}>
              {selectedState === 'rest'
                ? 'Tu plan no programa entrenamiento hoy.'
                : selectedState === 'unplanned'
                  ? 'Este día no cuenta como incumplimiento porque no tiene una sesión planificada.'
                  : 'Las fechas futuras y los días sin plan no se cuentan como sesiones pendientes.'}
            </Text>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showPlanForm }}
          onPress={() => setShowPlanForm((value) => !value)}
          style={styles.createPlanToggle}
        >
          <MaterialCommunityIcons
            name={showPlanForm ? 'minus-circle-outline' : 'plus-circle-outline'}
            size={19}
            color={theme.colors.primary}
          />
          <Text style={styles.createPlanText}>
            {showPlanForm ? 'Cerrar creación de plan' : 'Crear plan semanal'}
          </Text>
        </Pressable>

        {showPlanForm && (
          <View style={styles.card}>
            <Text style={styles.formTitle}>Plan manual desde una rutina guardada</Text>
            {routines.length === 0 ? (
              <Text style={styles.helper}>
                Guarda primero una rutina en Fitness. Las rutinas creadas desde una recomendación
                también se pueden programar aquí.
              </Text>
            ) : (
              <>
                <Label text="Nombre del plan" />
                <TextInput
                  accessibilityLabel="Nombre del plan"
                  value={planName}
                  onChangeText={setPlanName}
                  style={styles.input}
                  maxLength={80}
                />
                <Label text="Rutina" />
                <View style={styles.optionWrap}>
                  {routines.map((routine) => (
                    <Choice
                      key={routine.id}
                      label={routine.name}
                      selected={routine.id === routineId}
                      onPress={() => setRoutineId(routine.id)}
                    />
                  ))}
                </View>
                <Label text="Objetivo" />
                <View style={styles.optionWrap}>
                  {goals.map((item) => (
                    <Choice
                      key={item.value}
                      label={item.label}
                      selected={goal === item.value}
                      onPress={() => setGoal(item.value)}
                    />
                  ))}
                </View>
                <Label text="Nivel" />
                <View style={styles.optionWrap}>
                  {levels.map((item) => (
                    <Choice
                      key={item.value}
                      label={item.label}
                      selected={level === item.value}
                      onPress={() => setLevel(item.value)}
                    />
                  ))}
                </View>
                <Label text="Días de entrenamiento · lunes a domingo" />
                <View style={styles.optionWrap}>
                  {weekOptions.map((item) => (
                    <Choice
                      key={item.id}
                      label={item.label}
                      selected={weekdays.includes(item.id)}
                      onPress={() => toggleWeekday(item.id)}
                    />
                  ))}
                </View>
                <View style={styles.inputRow}>
                  <View style={{ flex: 1 }}>
                    <Label text="Desde · AAAA-MM-DD" />
                    <TextInput
                      accessibilityLabel="Fecha inicial del plan"
                      value={startsOn}
                      onChangeText={setStartsOn}
                      style={styles.input}
                      placeholder="2026-10-26"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Label text="Hasta · AAAA-MM-DD" />
                    <TextInput
                      accessibilityLabel="Fecha final del plan"
                      value={endsOn}
                      onChangeText={setEndsOn}
                      style={styles.input}
                      placeholder="2027-01-17"
                    />
                  </View>
                </View>
                <Label text="Duración estimada · minutos" />
                <TextInput
                  accessibilityLabel="Duración estimada"
                  value={duration}
                  onChangeText={setDuration}
                  keyboardType="number-pad"
                  style={[styles.input, { maxWidth: 130 }]}
                />
                <Text style={styles.helper}>
                  Se crearán sesiones solo en los días elegidos. El calendario no genera sesiones al
                  abrirse y no reemplaza planes existentes.
                </Text>
                <Button label="Guardar plan y sesiones" loading={busy} onPress={createPlan} />
              </>
            )}
          </View>
        )}

        {loading && data ? <Text style={styles.refreshing}>Actualizando…</Text> : null}
        <Text style={styles.privacy}>
          Tus fechas se guardan como días locales. El historial completado se conserva aunque
          cambies una sesión futura.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SessionDetail({
  item,
  workout,
  routines,
  today,
  busy,
  rescheduleTo,
  setRescheduleTo,
  onStart,
  onComplete,
  onSkip,
  onReschedule,
  onEdit,
}: {
  item: FitnessScheduledSession;
  workout?: WorkoutLog;
  routines: FitnessRoutine[];
  today: string;
  busy: boolean;
  rescheduleTo: string;
  setRescheduleTo: (date: string) => void;
  onStart: () => void;
  onComplete: (durationMinutes: number) => void;
  onSkip: () => void;
  onReschedule: () => void;
  onEdit: (routine: FitnessRoutine) => void;
}) {
  const [actualDuration, setActualDuration] = useState(String(item.duration_minutes));
  const state: DayState =
    item.status === 'completed'
      ? 'completed'
      : item.status === 'skipped'
        ? 'skipped'
        : item.status === 'in_progress'
          ? 'in_progress'
          : item.scheduled_on > today
            ? 'future'
            : 'pending';
  const info = stateInfo[state];
  return (
    <View style={styles.session}>
      <View style={styles.sessionHeading}>
        <View style={[styles.stateIcon, { backgroundColor: info.background }]}>
          <MaterialCommunityIcons name={info.icon} size={19} color={info.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sessionTitle}>{item.title}</Text>
          <Text style={styles.sessionMeta}>
            {info.label} · {item.duration_minutes} min
          </Text>
        </View>
      </View>
      <Text style={styles.exerciseTitle}>Ejercicios previstos</Text>
      {item.exercises.map((exercise, index) => (
        <Text key={`${item.id}-${index}`} style={styles.exerciseRow}>
          {index + 1}. {exercise.name} · {exercise.sets} series × {exercise.reps} repeticiones
        </Text>
      ))}
      {workout && (
        <View style={styles.resultBox}>
          <Text style={styles.exerciseTitle}>Resultado registrado</Text>
          <Text style={styles.sessionMeta}>
            {workout.performed_on} · {workout.duration_minutes ?? '—'} min ·{' '}
            {new Date(workout.created_at).toLocaleTimeString('es-PE', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
          {workout.exercises.map((exercise, index) => (
            <Text key={`${workout.id}-${index}`} style={styles.exerciseRow}>
              {exercise.name} · {exercise.sets} series × {exercise.reps} repeticiones
            </Text>
          ))}
          {workout.notes ? <Text style={styles.helper}>Nota: {workout.notes}</Text> : null}
        </View>
      )}
      {item.status === 'in_progress' ? (
        <Text style={styles.helper}>
          Sesión iniciada:{' '}
          {item.started_at ? new Date(item.started_at).toLocaleString('es-PE') : 'en curso'}. Al
          terminar, confirma que completaste la rutina prevista.
        </Text>
      ) : null}
      {item.status === 'skipped' ? (
        <Text style={styles.helper}>
          Se omitió de forma explícita; no se marcó automáticamente.
        </Text>
      ) : null}

      {item.status === 'scheduled' && item.scheduled_on <= today ? (
        <View style={styles.actionRow}>
          <Button label="Iniciar" loading={busy} secondary onPress={onStart} />
        </View>
      ) : null}
      {item.status === 'in_progress' ||
      (item.status === 'scheduled' && item.scheduled_on <= today) ? (
        <View style={styles.completeBox}>
          <Text style={styles.helper}>
            Al confirmar, se guardarán los ejercicios previstos como resultado de la sesión. Si no
            los completaste, déjala en curso.
          </Text>
          <TextInput
            accessibilityLabel="Duración real del entrenamiento en minutos"
            value={actualDuration}
            onChangeText={setActualDuration}
            keyboardType="number-pad"
            style={styles.input}
            placeholder="Minutos reales"
          />
          {Number.isInteger(Number(actualDuration)) &&
          Number(actualDuration) >= 1 &&
          Number(actualDuration) <= 600 ? null : (
            <Text accessibilityRole="alert" style={styles.error}>
              Indica la duración real entre 1 y 600 minutos.
            </Text>
          )}
          <Button
            label="Marcar completada"
            loading={busy}
            onPress={() => {
              const minutes = Number(actualDuration);
              if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 600) onComplete(minutes);
            }}
          />
          <Button label="Marcar omitida" loading={busy} secondary onPress={onSkip} />
        </View>
      ) : null}

      {item.status === 'scheduled' ? (
        <View style={styles.editBox}>
          <Text style={styles.exerciseTitle}>Reprogramar</Text>
          <View style={styles.inputRow}>
            <TextInput
              accessibilityLabel="Nueva fecha de la sesión"
              value={rescheduleTo}
              onChangeText={setRescheduleTo}
              style={[styles.input, { flex: 1 }]}
              placeholder="AAAA-MM-DD"
            />
            <Button label="Mover" loading={busy} secondary onPress={onReschedule} />
          </View>
          {item.scheduled_on >= today && routines.length > 0 ? (
            <>
              <Text style={[styles.exerciseTitle, { marginTop: 12 }]}>Editar rutina futura</Text>
              <View style={styles.optionWrap}>
                {routines.map((routine) => (
                  <Choice
                    key={routine.id}
                    label={routine.name}
                    selected={false}
                    onPress={() => onEdit(routine)}
                  />
                ))}
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function shortLabel(state: DayState): string {
  const labels: Record<DayState, string> = {
    completed: 'OK',
    in_progress: 'Curso',
    pending: 'Pend.',
    skipped: 'Omit.',
    future: 'Prog.',
    rescheduled: 'Mov.',
    rest: 'Desc.',
    unplanned: 'Sin plan',
  };
  return labels[state];
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricNumber}>{value}</Text>
      <Text style={styles.metricLabelSmall}>{label}</Text>
    </View>
  );
}

function Label({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
}

function Choice({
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
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function Button({
  label,
  loading,
  secondary,
  onPress,
}: {
  label: string;
  loading: boolean;
  secondary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={loading}
      onPress={onPress}
      style={[styles.button, secondary && styles.buttonSecondary, loading && styles.buttonDisabled]}
    >
      <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F7F3' },
  content: { padding: 18, paddingBottom: 36 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'white',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 5,
  },
  title: { color: theme.colors.ink, fontSize: 22, fontWeight: '900' },
  subtitle: {
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
    marginBottom: 14,
  },
  error: { color: theme.colors.danger, marginBottom: 10, fontSize: 12 },
  notice: { color: theme.colors.primary, marginBottom: 10, fontSize: 12, fontWeight: '700' },
  metricsCard: {
    backgroundColor: 'white',
    borderRadius: 19,
    padding: 15,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  metricHeadline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  metricLabel: { fontSize: 10, color: theme.colors.muted, fontWeight: '700' },
  metricValue: { fontSize: 20, color: theme.colors.ink, fontWeight: '900', marginTop: 2 },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#FFF3DD',
  },
  streakText: { color: '#8D5B12', fontSize: 10, fontWeight: '800' },
  metricGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: theme.colors.line,
  },
  metric: { alignItems: 'center', flex: 1 },
  metricNumber: { color: theme.colors.ink, fontSize: 16, fontWeight: '900' },
  metricLabelSmall: { color: theme.colors.muted, fontSize: 9, marginTop: 3, textAlign: 'center' },
  weekSummary: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  weekText: { color: theme.colors.muted, fontSize: 10, flex: 1 },
  calendarCard: {
    backgroundColor: 'white',
    borderRadius: 19,
    borderWidth: 1,
    borderColor: theme.colors.line,
    padding: 11,
    marginBottom: 18,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  navButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  monthTitle: {
    flex: 1,
    textAlign: 'center',
    color: theme.colors.ink,
    fontWeight: '800',
    fontSize: 13,
    textTransform: 'capitalize',
  },
  todayButton: {
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: 9,
    backgroundColor: theme.colors.primarySoft,
  },
  todayText: { color: theme.colors.primary, fontWeight: '800', fontSize: 10 },
  weekHeader: { flexDirection: 'row', marginTop: 8, marginBottom: 4 },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    color: theme.colors.muted,
    fontSize: 10,
    fontWeight: '800',
    paddingVertical: 5,
  },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.2857%',
    minHeight: 53,
    paddingVertical: 4,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  daySelected: { borderColor: theme.colors.primary, backgroundColor: '#F2F7F2' },
  dayNumber: { fontSize: 11, color: theme.colors.ink, fontWeight: '700' },
  todayNumber: { color: theme.colors.primary, fontWeight: '900' },
  dayStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    marginTop: 3,
    maxWidth: '100%',
    paddingHorizontal: 2,
    borderRadius: 5,
  },
  dayStatusText: { fontSize: 6.5, fontWeight: '800' },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.line,
    marginTop: 6,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  legendText: { color: theme.colors.muted, fontSize: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: { color: theme.colors.ink, fontSize: 16, fontWeight: '900' },
  detailDate: {
    color: theme.colors.muted,
    fontSize: 11,
    marginTop: 3,
    textTransform: 'capitalize',
  },
  statePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  stateText: { fontSize: 9, fontWeight: '800' },
  card: {
    backgroundColor: 'white',
    borderRadius: 17,
    padding: 14,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  emptyCard: {
    backgroundColor: 'white',
    borderRadius: 17,
    padding: 18,
    marginBottom: 13,
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  emptyTitle: { color: theme.colors.ink, fontSize: 13, fontWeight: '800' },
  helper: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  session: {
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.line,
  },
  sessionHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stateIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionTitle: { color: theme.colors.ink, fontWeight: '900', fontSize: 13 },
  sessionMeta: { color: theme.colors.muted, fontSize: 10, marginTop: 3 },
  exerciseTitle: {
    color: theme.colors.ink,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 5,
  },
  exerciseRow: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  resultBox: { padding: 10, marginTop: 10, borderRadius: 12, backgroundColor: '#F5F7F3' },
  completeBox: { gap: 7, marginTop: 10 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  editBox: { marginTop: 12, paddingTop: 11, borderTopWidth: 1, borderTopColor: theme.colors.line },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 11,
    paddingHorizontal: 10,
    color: theme.colors.ink,
    backgroundColor: 'white',
    fontSize: 11,
  },
  movedBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  movedText: { color: theme.colors.muted, fontSize: 10, flex: 1 },
  createPlanToggle: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 13 },
  createPlanText: { color: theme.colors.primary, fontSize: 12, fontWeight: '800' },
  formTitle: { color: theme.colors.ink, fontSize: 13, fontWeight: '900', marginBottom: 10 },
  label: {
    color: theme.colors.ink,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 9,
    marginBottom: 5,
  },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: {
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: 'white',
    minHeight: 34,
    justifyContent: 'center',
  },
  choiceSelected: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  choiceText: { color: theme.colors.muted, fontSize: 10, fontWeight: '700' },
  choiceTextSelected: { color: theme.colors.primary },
  button: {
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 7,
  },
  buttonSecondary: { backgroundColor: theme.colors.primarySoft },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: 'white', fontSize: 10, fontWeight: '800' },
  buttonTextSecondary: { color: theme.colors.primary },
  privacy: {
    color: theme.colors.muted,
    fontSize: 9,
    textAlign: 'center',
    lineHeight: 14,
    marginTop: 10,
  },
  refreshing: { textAlign: 'center', color: theme.colors.muted, fontSize: 9, marginBottom: 8 },
});
