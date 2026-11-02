import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import type {
  BodyMeasurement,
  FitnessRoutine,
  NutritionEntry,
  WorkoutLog,
} from '@lsp/api-contracts';
import { useAuth } from '@/auth/AuthProvider';
import { theme } from '@/theme';
import {
  loadFitness,
  loadNutrition,
  saveMeal,
  saveMeasurement,
  saveRoutine,
  saveWater,
  saveWorkout,
  type RoutineLocation,
} from './api';
import { ExerciseLibrary } from './ExerciseLibrary';
import { TrainingCalendarPreview } from './TrainingCalendarPreview';
import { WorkoutStatsCard } from './WorkoutStatsCard';
import { lastEntryFor } from './workoutStats';
import type { ExerciseCatalogItem } from './exerciseCatalog';

type Mode = 'fitness' | 'nutrition';
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const localDateKey = (value: string) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const numberOrNull = (value: string) =>
  value.trim() === '' ? null : Number(value.replace(',', '.'));

export function HealthDashboard({ mode }: { mode: Mode }) {
  const { session } = useAuth();
  const [workouts, setWorkouts] = useState<WorkoutLog[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [routines, setRoutines] = useState<FitnessRoutine[]>([]);
  const [history, setHistory] = useState<WorkoutLog[]>([]);
  const [routineLocation, setRoutineLocation] = useState<RoutineLocation>(null);
  const [entries, setEntries] = useState<NutritionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [workoutTitle, setWorkoutTitle] = useState('Entrenamiento');
  const [routineName, setRoutineName] = useState('Mi rutina');
  const [exerciseName, setExerciseName] = useState('');
  const [exerciseReferenceId, setExerciseReferenceId] = useState<string | null>(null);
  const [selectedExercise, setSelectedExercise] = useState<ExerciseCatalogItem | null>(null);
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('10');
  const [duration, setDuration] = useState('');
  const [load, setLoad] = useState('');
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');

  const [mealName, setMealName] = useState('Almuerzo');
  const [foodName, setFoodName] = useState('');
  const [portion, setPortion] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [water, setWater] = useState('250');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (mode === 'fitness') {
        const data = await loadFitness();
        setWorkouts(data.workouts);
        setMeasurements(data.measurements);
        setRoutines(data.routines);
        setHistory(data.history);
      } else {
        setEntries(await loadNutrition());
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar tus registros.');
    } finally {
      setLoading(false);
    }
  }, [mode]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const perform = async (action: () => Promise<void>, success: string) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };
  const ownerId = session?.user.id;
  const lastEntry = exerciseName.trim()
    ? lastEntryFor(history, {
        exerciseId: selectedExercise?.id ?? exerciseReferenceId ?? undefined,
        name: exerciseName,
      })
    : null;
  const pageTitle = mode === 'fitness' ? 'Fitness' : 'Nutrición';
  const mealsToday = entries.filter(
    (entry) => entry.entry_type === 'meal' && localDateKey(entry.consumed_at) === today(),
  );
  const waterToday = entries
    .filter((entry) => entry.entry_type === 'water' && localDateKey(entry.consumed_at) === today())
    .reduce((sum, entry) => sum + (entry.water_ml ?? 0), 0);
  const kcalToday = mealsToday.reduce((sum, entry) => sum + Number(entry.calories_kcal ?? 0), 0);
  const waterGoal = 2000;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>
          {mode === 'fitness' ? 'MOVIMIENTO Y PROGRESO' : 'ALIMENTACIÓN CONSCIENTE'}
        </Text>
        <Text style={styles.title}>{pageTitle}</Text>
        <Text style={styles.subtitle}>
          {mode === 'fitness'
            ? 'Registra lo que haces y observa tu progreso con calma.'
            : 'Un diario sencillo para entender tus comidas, sin juicios.'}
        </Text>

        {mode === 'fitness' ? (
          <>
            <View style={styles.hero}>
              <View style={styles.heroIcon}>
                <MaterialCommunityIcons name="dumbbell" size={24} color={theme.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroTitle}>Cada movimiento suma</Text>
                <Text style={styles.heroCopy}>
                  {workouts.length
                    ? `${workouts.length} sesiones registradas. ¡Vas a tu ritmo!`
                    : 'Empieza con algo pequeño, hoy cuenta.'}
                </Text>
              </View>
            </View>
            <TrainingCalendarPreview />
            <CollapsibleSection
              icon="chart-bar"
              title="Estadísticas de progreso"
              subtitle="Frecuencia, minutos y volumen reales"
            >
              <WorkoutStatsCard history={history} today={today()} />
            </CollapsibleSection>
            <CollapsibleSection
              icon="plus-circle-outline"
              title="Registrar entrenamiento"
              subtitle="Anota una sesión que ya hiciste"
            >
              <View style={styles.card}>
                <Field
                  label="Nombre de la sesión"
                  value={workoutTitle}
                  onChangeText={setWorkoutTitle}
                  placeholder="Ej. Fuerza · tren superior"
                />
                <View style={styles.row}>
                  <Field
                    label="Series"
                    value={sets}
                    onChangeText={setSets}
                    keyboardType="number-pad"
                    placeholder="3"
                    compact
                  />
                  <Field
                    label="Repeticiones"
                    value={reps}
                    onChangeText={setReps}
                    keyboardType="number-pad"
                    placeholder="10"
                    compact
                  />
                  <Field
                    label="Peso (kg)"
                    value={load}
                    onChangeText={setLoad}
                    keyboardType="decimal-pad"
                    placeholder="Opcional"
                    compact
                  />
                  <Field
                    label="Minutos"
                    value={duration}
                    onChangeText={setDuration}
                    keyboardType="number-pad"
                    placeholder="30"
                    compact
                  />
                </View>
                <Field
                  label="Nombre del ejercicio"
                  value={exerciseName}
                  onChangeText={(value) => {
                    setExerciseName(value);
                    setSelectedExercise(null);
                    setExerciseReferenceId(null);
                  }}
                  placeholder="Selecciona de la biblioteca o escribe uno"
                />
                {selectedExercise && (
                  <Text style={styles.helper}>
                    Elegido: {selectedExercise.name} · {selectedExercise.difficulty} ·{' '}
                    {selectedExercise.equipment.replaceAll('_', ' ')}
                  </Text>
                )}
                {lastEntry && (
                  <Text style={styles.helper}>
                    Última vez ({lastEntry.on}): {lastEntry.sets} × {lastEntry.reps}
                    {lastEntry.weightKg ? ` · ${lastEntry.weightKg} kg` : ''}
                  </Text>
                )}
                <ActionButton
                  label="Guardar sesión"
                  loading={saving}
                  onPress={() => {
                    if (!ownerId) return;
                    void perform(
                      () =>
                        saveWorkout(ownerId, {
                          title: workoutTitle,
                          performedOn: today(),
                          durationMinutes: numberOrNull(duration),
                          exercises: exerciseName.trim()
                            ? [
                                {
                                  ...((selectedExercise?.id ?? exerciseReferenceId)
                                    ? { exerciseId: selectedExercise?.id ?? exerciseReferenceId! }
                                    : {}),
                                  name: exerciseName,
                                  sets: Number(sets),
                                  reps: Number(reps),
                                  ...(load.trim()
                                    ? { weightKg: Number(load.replace(',', '.')) }
                                    : {}),
                                },
                              ]
                            : [],
                          notes: '',
                        }),
                      'Entrenamiento guardado.',
                    );
                  }}
                />
              </View>
            </CollapsibleSection>
            <ExerciseLibrary
              selectedId={selectedExercise?.id ?? exerciseReferenceId ?? undefined}
              onChoose={(item, prescription) => {
                setSelectedExercise(item);
                setExerciseReferenceId(item.id);
                setExerciseName(item.name);
                if (prescription) {
                  setSets(String(prescription.sets));
                  setReps(String(prescription.reps));
                }
              }}
              onSaveRoutine={(name, location, exercises) => {
                if (!ownerId) return;
                void perform(
                  () => saveRoutine(ownerId, name, exercises, location),
                  'Rutina generada guardada en Mis rutinas.',
                );
              }}
            />
            <CollapsibleSection
              icon="bookmark-outline"
              title="Mis rutinas"
              subtitle="Guarda y reutiliza tus ejercicios favoritos"
            >
              <View style={styles.card}>
                <Text style={styles.helper}>
                  Guarda el ejercicio seleccionado con las series y repeticiones que prefieras.
                </Text>
                <Field
                  label="Nombre de rutina"
                  value={routineName}
                  onChangeText={setRoutineName}
                  placeholder="Ej. Fuerza A"
                />
                <View style={styles.row}>
                  {(
                    [
                      [null, 'Sin lugar'],
                      ['home', 'Casa'],
                      ['gym', 'Gimnasio'],
                    ] as const
                  ).map(([value, label]) => (
                    <Pressable
                      key={label}
                      accessibilityRole="button"
                      accessibilityState={{ selected: routineLocation === value }}
                      onPress={() => setRoutineLocation(value)}
                    >
                      <Text style={routineLocation === value ? styles.useText : styles.itemMeta}>
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <ActionButton
                  label="Guardar como rutina"
                  loading={saving}
                  secondary
                  onPress={() => {
                    if (!ownerId || !selectedExercise) {
                      setError(
                        'Elige primero un ejercicio de la biblioteca para guardar una rutina.',
                      );
                      return;
                    }
                    void perform(
                      () =>
                        saveRoutine(
                          ownerId,
                          routineName,
                          [
                            {
                              id: selectedExercise.id,
                              name: selectedExercise.name,
                              sets: Number(sets),
                              reps: Number(reps),
                            },
                          ],
                          routineLocation,
                        ),
                      'Rutina guardada.',
                    );
                  }}
                />
                {routines.length === 0 && !loading ? (
                  <Empty copy="Tus rutinas guardadas aparecerán aquí." />
                ) : (
                  routines.map((routine) => {
                    const exercise = routine.exercises[0];
                    return (
                      <Pressable
                        key={routine.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Usar rutina ${routine.name}`}
                        onPress={() => {
                          setRoutineName(routine.name);
                          setWorkoutTitle(routine.name);
                          if (exercise) {
                            setExerciseName(exercise.name);
                            setExerciseReferenceId(exercise.exerciseId ?? null);
                            setSets(String(exercise.sets));
                            setReps(String(exercise.reps));
                            setSelectedExercise(null);
                          }
                        }}
                        style={styles.routineRow}
                      >
                        <View style={styles.listIcon}>
                          <MaterialCommunityIcons
                            name="bookmark-check-outline"
                            size={18}
                            color={theme.colors.primary}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle}>{routine.name}</Text>
                          <Text style={styles.itemMeta}>
                            {routine.location === 'home'
                              ? 'Casa · '
                              : routine.location === 'gym'
                                ? 'Gimnasio · '
                                : ''}
                            {routine.exercises.length > 1
                              ? `${routine.exercises.length} ejercicios · empieza con ${exercise.name}`
                              : exercise
                                ? `${exercise.name} · ${exercise.sets} series · ${exercise.reps} repeticiones`
                                : 'Rutina'}
                          </Text>
                        </View>
                        <Text style={styles.useText}>Usar</Text>
                      </Pressable>
                    );
                  })
                )}
              </View>
            </CollapsibleSection>
            <CollapsibleSection
              icon="chart-line"
              title="Medidas de progreso"
              subtitle="Registra peso o cintura, solo si quieres"
            >
              <View style={styles.card}>
                <Text style={styles.helper}>
                  Solo registra lo que quieras seguir. El peso se guarda en kg.
                </Text>
                <View style={styles.row}>
                  <Field
                    label="Peso · kg"
                    value={weight}
                    onChangeText={setWeight}
                    keyboardType="decimal-pad"
                    placeholder="Ej. 68,5"
                    compact
                  />
                  <Field
                    label="Cintura · cm"
                    value={waist}
                    onChangeText={setWaist}
                    keyboardType="decimal-pad"
                    placeholder="Opcional"
                    compact
                  />
                </View>
                <ActionButton
                  label="Guardar medida"
                  loading={saving}
                  secondary
                  onPress={() => {
                    if (!ownerId) return;
                    void perform(
                      () =>
                        saveMeasurement(ownerId, {
                          measuredOn: today(),
                          weightKg: numberOrNull(weight),
                          waistCm: numberOrNull(waist),
                          source: 'self_reported',
                          notes: '',
                        }),
                      'Medida guardada.',
                    );
                  }}
                />
              </View>
            </CollapsibleSection>
            <CollapsibleSection
              icon="history"
              title="Actividad reciente"
              subtitle={`${workouts.length} sesiones registradas`}
            >
              {workouts.length === 0 && !loading ? (
                <Empty copy="Tus sesiones aparecerán aquí cuando registres la primera." />
              ) : (
                workouts.slice(0, 6).map((item) => (
                  <View key={item.id} style={styles.listCard}>
                    <View style={styles.listIcon}>
                      <MaterialCommunityIcons
                        name="dumbbell"
                        size={18}
                        color={theme.colors.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>{item.title}</Text>
                      <Text style={styles.itemMeta}>
                        {item.performed_on} ·{' '}
                        {item.duration_minutes
                          ? `${item.duration_minutes} min`
                          : 'Sesión registrada'}
                      </Text>
                    </View>
                  </View>
                ))
              )}
              {measurements[0] && (
                <Text style={styles.lastMeasure}>
                  Última medida:{' '}
                  {measurements[0].weight_kg
                    ? `${measurements[0].weight_kg} kg`
                    : `${measurements[0].waist_cm} cm`}{' '}
                  · {measurements[0].measured_on}
                </Text>
              )}
            </CollapsibleSection>
          </>
        ) : (
          <>
            <View style={styles.statsRow}>
              <StatCard icon="fire" value={`${Math.round(kcalToday)}`} label="kcal hoy" />
              <StatCard icon="cup-water" value={`${waterToday} ml`} label="agua hoy" />
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.min(100, (waterToday / waterGoal) * 100)}%` },
                ]}
              />
            </View>
            <Text style={styles.helper}>
              Agua registrada: {waterToday} de {waterGoal} ml · referencia ajustable, no es una
              prescripción
            </Text>
            <SectionTitle icon="food-apple-outline" title="Añadir comida" />
            <View style={styles.card}>
              <Field
                label="Momento"
                value={mealName}
                onChangeText={setMealName}
                placeholder="Desayuno, almuerzo..."
              />
              <Field
                label="Alimento o plato"
                value={foodName}
                onChangeText={setFoodName}
                placeholder="Ej. Avena con plátano"
              />
              <View style={styles.row}>
                <Field
                  label="Porción · g"
                  value={portion}
                  onChangeText={setPortion}
                  keyboardType="decimal-pad"
                  placeholder="180"
                  compact
                />
                <Field
                  label="Energía · kcal"
                  value={calories}
                  onChangeText={setCalories}
                  keyboardType="decimal-pad"
                  placeholder="320"
                  compact
                />
              </View>
              <Text style={styles.formCaption}>
                Macronutrientes · valores de etiqueta o estimados
              </Text>
              <View style={styles.row}>
                <Field
                  label="Proteína · g"
                  value={protein}
                  onChangeText={setProtein}
                  keyboardType="decimal-pad"
                  placeholder="12"
                  compact
                />
                <Field
                  label="Carbohidratos · g"
                  value={carbs}
                  onChangeText={setCarbs}
                  keyboardType="decimal-pad"
                  placeholder="40"
                  compact
                />
                <Field
                  label="Grasa · g"
                  value={fat}
                  onChangeText={setFat}
                  keyboardType="decimal-pad"
                  placeholder="8"
                  compact
                />
              </View>
              <Field
                label="Fibra · g (opcional)"
                value={fiber}
                onChangeText={setFiber}
                keyboardType="decimal-pad"
                placeholder="5"
              />
              <ActionButton
                label="Guardar comida"
                loading={saving}
                onPress={() => {
                  if (!ownerId) return;
                  void perform(
                    () =>
                      saveMeal(ownerId, {
                        mealName,
                        foodName,
                        portionGrams: Number(portion.replace(',', '.')),
                        caloriesKcal: Number(calories.replace(',', '.')),
                        proteinG: Number(protein.replace(',', '.')),
                        carbohydratesG: Number(carbs.replace(',', '.')),
                        fatG: Number(fat.replace(',', '.')),
                        fiberG: fiber.trim() ? Number(fiber.replace(',', '.')) : null,
                        source: 'estimated',
                        notes: '',
                      }),
                    'Comida guardada con sus valores actuales.',
                  );
                }}
              />
            </View>
            <SectionTitle icon="cup-water" title="Registrar agua" />
            <View style={styles.card}>
              <View style={styles.row}>
                <Field
                  label="Cantidad · ml"
                  value={water}
                  onChangeText={setWater}
                  keyboardType="number-pad"
                  placeholder="250"
                  compact
                />
                <ActionButton
                  label="Añadir"
                  loading={saving}
                  secondary
                  onPress={() => {
                    if (ownerId)
                      void perform(() => saveWater(ownerId, Number(water)), 'Agua registrada.');
                  }}
                />
              </View>
            </View>
            <SectionTitle icon="history" title="Comidas recientes" />
            {mealsToday.length === 0 && !loading ? (
              <Empty copy="Tus comidas registradas aparecerán aquí." />
            ) : (
              mealsToday.slice(0, 8).map((item) => (
                <View key={item.id} style={styles.listCard}>
                  <View style={styles.listIcon}>
                    <MaterialCommunityIcons
                      name="food-outline"
                      size={18}
                      color={theme.colors.primary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.food_name}</Text>
                    <Text style={styles.itemMeta}>
                      {item.meal_name} · {item.portion_grams} g · {item.calories_kcal} kcal ·{' '}
                      {item.source === 'estimated' ? 'Estimado' : 'Etiqueta'}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </>
        )}
        {loading && <ActivityIndicator color={theme.colors.primary} style={{ margin: 18 }} />}
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        {!!notice && (
          <Text accessibilityRole="text" style={styles.notice}>
            {notice}
          </Text>
        )}
        <Text style={styles.privacy}>
          Tus registros de salud son privados y solo tú puedes consultarlos.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad';
  compact?: boolean;
}) {
  return (
    <View style={[styles.field, props.compact && styles.fieldCompact]}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        accessibilityLabel={props.label}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor="#A0AAA3"
        keyboardType={props.keyboardType ?? 'default'}
        style={styles.input}
      />
    </View>
  );
}
function SectionTitle({
  icon,
  title,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
}) {
  return (
    <View style={styles.sectionTitle}>
      <MaterialCommunityIcons name={icon} size={19} color={theme.colors.primary} />
      <Text style={styles.sectionText}>{title}</Text>
    </View>
  );
}

function CollapsibleSection({
  icon,
  title,
  subtitle,
  children,
}: React.PropsWithChildren<{
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  subtitle: string;
}>) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.collapsibleSection}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={styles.collapsibleHeader}
      >
        <View style={styles.collapsibleIcon}>
          <MaterialCommunityIcons name={icon} size={19} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.collapsibleTitle}>{title}</Text>
          <Text style={styles.collapsibleSubtitle}>{subtitle}</Text>
        </View>
        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={21}
          color={theme.colors.primary}
        />
      </Pressable>
      {expanded ? <View style={styles.collapsibleContent}>{children}</View> : null}
    </View>
  );
}

function ActionButton({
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
      style={[styles.button, secondary && styles.buttonSecondary, loading && { opacity: 0.6 }]}
    >
      <Text style={[styles.buttonText, secondary && styles.buttonSecondaryText]}>
        {loading ? 'Guardando…' : label}
      </Text>
    </Pressable>
  );
}
function Empty({ copy }: { copy: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{copy}</Text>
    </View>
  );
}
function StatCard({
  icon,
  value,
  label,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  value: string;
  label: string;
}) {
  return (
    <View style={styles.statCard}>
      <MaterialCommunityIcons name={icon} size={20} color={theme.colors.primary} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.canvas },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40 },
  eyebrow: { color: theme.colors.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
  title: {
    marginTop: 5,
    color: theme.colors.ink,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1,
  },
  subtitle: {
    marginTop: 7,
    marginBottom: 20,
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 20,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 20,
    padding: 17,
    marginBottom: 12,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'white',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { color: theme.colors.ink, fontSize: 15, fontWeight: '800' },
  heroCopy: { color: theme.colors.muted, fontSize: 12, marginTop: 4 },
  collapsibleSection: { marginTop: 8 },
  collapsibleHeader: {
    minHeight: 67,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: 'white',
  },
  collapsibleIcon: {
    width: 37,
    height: 37,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },
  collapsibleTitle: { color: theme.colors.ink, fontSize: 12, fontWeight: '800' },
  collapsibleSubtitle: { color: theme.colors.muted, fontSize: 10, marginTop: 3 },
  collapsibleContent: { paddingTop: 5 },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 19,
    marginBottom: 10,
  },
  sectionText: { fontSize: 16, fontWeight: '800', color: theme.colors.ink },
  card: {
    padding: 15,
    borderRadius: 20,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  row: { flexDirection: 'row', gap: 9, alignItems: 'flex-end' },
  field: { marginBottom: 12, flex: 1 },
  fieldCompact: { minWidth: 0 },
  fieldLabel: { color: theme.colors.muted, fontSize: 11, fontWeight: '700', marginBottom: 6 },
  input: {
    height: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    color: theme.colors.ink,
    backgroundColor: '#FCFDFC',
    fontSize: 14,
  },
  helper: { color: theme.colors.muted, fontSize: 11, lineHeight: 17, marginBottom: 12 },
  formCaption: { color: theme.colors.muted, fontSize: 11, fontWeight: '700', marginBottom: 10 },
  button: {
    minHeight: 46,
    marginTop: 3,
    paddingHorizontal: 16,
    borderRadius: 13,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: 'white', fontSize: 13, fontWeight: '800' },
  buttonSecondary: { backgroundColor: theme.colors.primarySoft, minWidth: 100 },
  buttonSecondaryText: { color: theme.colors.primary },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard: {
    flex: 1,
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  statValue: { marginTop: 9, fontSize: 21, fontWeight: '800', color: theme.colors.ink },
  statLabel: { marginTop: 3, color: theme.colors.muted, fontSize: 11 },
  progressTrack: {
    height: 7,
    backgroundColor: '#E3EAE4',
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: 3,
  },
  progressFill: { height: '100%', backgroundColor: theme.colors.primary, borderRadius: 6 },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 16,
    backgroundColor: 'white',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.colors.line,
  },
  listIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },
  itemTitle: { color: theme.colors.ink, fontWeight: '700', fontSize: 13 },
  itemMeta: { color: theme.colors.muted, fontSize: 10, marginTop: 4, lineHeight: 15 },
  lastMeasure: { color: theme.colors.muted, fontSize: 11, marginTop: 2 },
  routineRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.line,
  },
  useText: { color: theme.colors.primary, fontSize: 11, fontWeight: '800' },
  empty: {
    padding: 16,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: 'white',
  },
  emptyText: { color: theme.colors.muted, fontSize: 12 },
  error: { marginTop: 12, color: theme.colors.danger, fontSize: 12 },
  notice: { marginTop: 12, color: theme.colors.primary, fontSize: 12, fontWeight: '700' },
  privacy: { textAlign: 'center', marginTop: 24, color: '#859189', fontSize: 10, lineHeight: 16 },
});
