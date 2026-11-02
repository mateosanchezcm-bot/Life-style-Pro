import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { theme } from '@/theme';
import type { ExerciseCatalogItem } from './exerciseCatalog';
import {
  recommendFitnessExercises,
  type FitnessEquipment,
  type FitnessGoal,
  type FitnessLevel,
  type FitnessRecommendation,
} from './fitnessCoachService';

const goals: { value: FitnessGoal; label: string }[] = [
  { value: 'strength', label: 'Ganar fuerza' },
  { value: 'muscle', label: 'Ganar músculo' },
  { value: 'fat_loss', label: 'Perder grasa' },
  { value: 'general', label: 'Condición general' },
];
const levels: { value: FitnessLevel; label: string }[] = [
  { value: 'beginner', label: 'Inicial' },
  { value: 'intermediate', label: 'Intermedio' },
  { value: 'advanced', label: 'Avanzado' },
];
const equipmentOptions: { value: FitnessEquipment; label: string }[] = [
  { value: 'all', label: 'Cualquiera' },
  { value: 'bodyweight', label: 'Sin equipo' },
  { value: 'dumbbells', label: 'Mancuernas' },
  { value: 'barbell', label: 'Barra' },
  { value: 'bands', label: 'Bandas' },
  { value: 'machines', label: 'Máquinas' },
];
const durations = [15, 30, 45, 60];
const places: { value: 'home' | 'gym'; label: string }[] = [
  { value: 'home', label: 'Casa' },
  { value: 'gym', label: 'Gimnasio' },
];

export type SaveRoutineHandler = (
  name: string,
  location: 'home' | 'gym',
  exercises: { id: string; name: string; sets: number; reps: number }[],
) => void;

export function FitnessCoach({
  catalog,
  onChooseExercise,
  onSaveRoutine,
}: {
  catalog: ExerciseCatalogItem[];
  onChooseExercise: (
    item: ExerciseCatalogItem,
    prescription: { sets: number; reps: number },
  ) => void;
  onSaveRoutine: SaveRoutineHandler;
}) {
  const [connecting, setConnecting] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [goal, setGoal] = useState<FitnessGoal>('general');
  const [level, setLevel] = useState<FitnessLevel>('beginner');
  const [place, setPlace] = useState<'home' | 'gym'>('gym');
  const [equipment, setEquipment] = useState<FitnessEquipment>('all');
  const [minutes, setMinutes] = useState(30);
  const [recommendation, setRecommendation] = useState<FitnessRecommendation | null>(null);
  const [error, setError] = useState('');
  const lastRequestAt = useRef(0);

  const generate = async () => {
    if (connecting) return;
    if (catalog.length === 0) {
      setError('Espera a que cargue la biblioteca de ejercicios.');
      return;
    }
    const waitMs = 12_000 - (Date.now() - lastRequestAt.current);
    if (waitMs > 0) {
      setError(`Espera ${Math.ceil(waitMs / 1000)} segundos antes de pedir otra recomendación.`);
      return;
    }
    lastRequestAt.current = Date.now();
    setConnecting(true);
    setError('');
    setRecommendation(null);
    try {
      const result = await recommendFitnessExercises({
        goal,
        level,
        minutes,
        equipment,
        catalog,
      });
      setRecommendation(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo generar la recomendación.');
    } finally {
      setConnecting(false);
    }
  };

  const exercisesById = new Map(catalog.map((item) => [item.id, item]));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.icon}>
          <MaterialCommunityIcons name="robot-outline" size={20} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Coach de entrenamiento</Text>
          <Text style={styles.subtitle}>Recomendaciones personalizadas</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            customizing ? 'Cerrar ajustes de recomendación' : 'Ajustar recomendación'
          }
          accessibilityState={{ expanded: customizing }}
          onPress={() => setCustomizing((open) => !open)}
          style={styles.refresh}
        >
          <MaterialCommunityIcons
            name={customizing ? 'check' : 'tune-variant'}
            size={19}
            color={theme.colors.primary}
          />
        </Pressable>
      </View>

      <View style={styles.summary}>
        <Text style={styles.summaryText} numberOfLines={1}>
          {goals.find((option) => option.value === goal)?.label} ·{' '}
          {levels.find((option) => option.value === level)?.label} · {minutes} min ·{' '}
          {equipmentOptions.find((option) => option.value === equipment)?.label}
        </Text>
        <Text style={styles.summaryAction}>{customizing ? 'Ajustes' : 'Personalizar'}</Text>
      </View>

      {customizing && (
        <View style={styles.customization}>
          <Text style={styles.fieldLabel}>Objetivo</Text>
          <ChoiceRow options={goals} selected={goal} onSelect={setGoal} />
          <Text style={styles.fieldLabel}>Nivel</Text>
          <ChoiceRow options={levels} selected={level} onSelect={setLevel} />
          <Text style={styles.fieldLabel}>Lugar</Text>
          <ChoiceRow
            options={places}
            selected={place}
            onSelect={(value) => {
              setPlace(value);
              setEquipment(value === 'home' ? 'bodyweight' : 'all');
            }}
          />
          <Text style={styles.fieldLabel}>Equipo</Text>
          <ChoiceRow options={equipmentOptions} selected={equipment} onSelect={setEquipment} />
          <Text style={styles.fieldLabel}>Tiempo disponible</Text>
          <ChoiceRow
            options={durations.map((value) => ({ value, label: `${value} min` }))}
            selected={minutes}
            onSelect={setMinutes}
          />
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        disabled={connecting || catalog.length === 0}
        onPress={() => void generate()}
        style={[styles.button, (connecting || catalog.length === 0) && styles.disabled]}
      >
        {connecting ? (
          <ActivityIndicator color="white" size="small" />
        ) : (
          <MaterialCommunityIcons name="auto-fix" size={17} color="white" />
        )}
        <Text style={styles.buttonText}>
          {connecting ? 'Preparando recomendación…' : 'Recomendar ejercicios'}
        </Text>
      </Pressable>

      {!!error && (
        <View accessibilityRole="alert" style={styles.errorBox}>
          <Text style={styles.error}>{error}</Text>
          <Text style={styles.setupHint}>
            Si el problema continúa, revisa que la función de IA esté configurada en Supabase.
          </Text>
        </View>
      )}

      {recommendation && (
        <View style={styles.result}>
          <Text style={styles.resultSummary}>{recommendation.summary}</Text>
          {recommendation.exercises.map((suggestion) => {
            const exercise = exercisesById.get(suggestion.exerciseId);
            if (!exercise) return null;
            return (
              <View key={suggestion.exerciseId} style={styles.exercise}>
                <Text style={styles.exerciseName}>{exercise.name}</Text>
                <Text style={styles.prescription}>
                  {suggestion.sets} series · {suggestion.reps} repeticiones · descanso{' '}
                  {suggestion.restSeconds} s
                </Text>
                <Text style={styles.reason}>{suggestion.reason}</Text>
                {!!exercise.instructions.length && (
                  <View style={styles.instructions}>
                    <Text style={styles.instructionTitle}>Ejecución del catálogo</Text>
                    {exercise.instructions.slice(0, 3).map((step, index) => (
                      <Text key={`${exercise.id}-${index}`} style={styles.instruction}>
                        {index + 1}. {step}
                      </Text>
                    ))}
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Usar ${exercise.name} en el registro`}
                  onPress={() =>
                    onChooseExercise(exercise, { sets: suggestion.sets, reps: suggestion.reps })
                  }
                  style={styles.useButton}
                >
                  <Text style={styles.useButtonText}>Usar en mi registro</Text>
                  <MaterialCommunityIcons
                    name="arrow-right"
                    size={15}
                    color={theme.colors.primary}
                  />
                </Pressable>
              </View>
            );
          })}
          <Text style={styles.progressionTitle}>Progresión</Text>
          <Text style={styles.reason}>{recommendation.progression}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              onSaveRoutine(
                `IA · ${places.find((option) => option.value === place)?.label} · ${goals.find((option) => option.value === goal)?.label}`.slice(
                  0,
                  80,
                ),
                place,
                recommendation.exercises.flatMap((suggestion) => {
                  const exercise = exercisesById.get(suggestion.exerciseId);
                  return exercise
                    ? [
                        {
                          id: exercise.id,
                          name: exercise.name.slice(0, 80),
                          sets: suggestion.sets,
                          reps: suggestion.reps,
                        },
                      ]
                    : [];
                }),
              )
            }
            style={styles.useButton}
          >
            <MaterialCommunityIcons
              name="bookmark-plus-outline"
              size={15}
              color={theme.colors.primary}
            />
            <Text style={styles.useButtonText}>Guardar como rutina</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.privacy}>
        Al generar, se envían objetivo, nivel, tiempo, equipo y catálogo público a un servicio
        externo. No se comparten historial ni medidas. Guía general, no diagnóstico médico.
      </Text>
    </View>
  );
}

function ChoiceRow<T extends string | number>({
  options,
  selected,
  onSelect,
}: {
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={styles.choices}>
      {options.map((option) => {
        const active = option.value === selected;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(option.value)}
            style={[styles.choice, active && styles.choiceActive]}
          >
            <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 15,
    borderRadius: 20,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: theme.colors.line,
    marginTop: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: theme.colors.ink, fontSize: 14, fontWeight: '800' },
  subtitle: { color: theme.colors.muted, fontSize: 11, marginTop: 3 },
  refresh: { padding: 8 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 11,
    borderRadius: 12,
    backgroundColor: '#F5F7F3',
  },
  summaryText: { flex: 1, color: theme.colors.muted, fontSize: 10, fontWeight: '700' },
  summaryAction: { color: theme.colors.primary, fontSize: 10, fontWeight: '800' },
  customization: { paddingTop: 3, paddingBottom: 3 },
  fieldLabel: {
    color: theme.colors.ink,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 9,
    marginBottom: 6,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: {
    paddingHorizontal: 10,
    minHeight: 33,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: '#FCFDFC',
    justifyContent: 'center',
  },
  choiceActive: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
  choiceText: { color: theme.colors.muted, fontSize: 10, fontWeight: '700' },
  choiceTextActive: { color: theme.colors.primary },
  button: {
    minHeight: 46,
    marginTop: 15,
    borderRadius: 13,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabled: { opacity: 0.55 },
  buttonText: { color: 'white', fontSize: 12, fontWeight: '800' },
  errorBox: { marginTop: 10, padding: 11, borderRadius: 12, backgroundColor: '#FFF7ED' },
  error: { color: theme.colors.danger, fontSize: 11, lineHeight: 16 },
  setupHint: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  result: { marginTop: 14, padding: 12, borderRadius: 15, backgroundColor: '#F5F7F3' },
  resultSummary: {
    color: theme.colors.ink,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginBottom: 9,
  },
  exercise: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.colors.line },
  exerciseName: { color: theme.colors.ink, fontSize: 13, fontWeight: '800' },
  prescription: { color: theme.colors.primary, fontSize: 10, fontWeight: '800', marginTop: 4 },
  reason: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 5 },
  instructions: { marginTop: 8 },
  instructionTitle: { color: theme.colors.ink, fontSize: 10, fontWeight: '800' },
  instruction: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  useButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 8,
    padding: 4,
  },
  useButtonText: { color: theme.colors.primary, fontSize: 10, fontWeight: '800' },
  progressionTitle: { color: theme.colors.ink, fontSize: 10, fontWeight: '800', marginTop: 8 },
  privacy: { color: theme.colors.muted, fontSize: 9, lineHeight: 14, marginTop: 12 },
});
