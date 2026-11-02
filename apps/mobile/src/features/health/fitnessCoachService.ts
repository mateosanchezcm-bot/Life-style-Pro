import type { ExerciseCatalogItem } from './exerciseCatalog';
import { supabase } from '@/lib/supabase';

export type FitnessGoal = 'strength' | 'muscle' | 'fat_loss' | 'general';
export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';
export type FitnessEquipment =
  'all' | 'bodyweight' | 'dumbbells' | 'barbell' | 'bands' | 'machines';
export type RecommendedExercise = {
  exerciseId: string;
  sets: number;
  reps: number;
  restSeconds: number;
  reason: string;
};
export type FitnessRecommendation = {
  summary: string;
  exercises: RecommendedExercise[];
  progression: string;
};

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

const normalize = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function selectExerciseCandidates(
  catalog: ExerciseCatalogItem[],
  equipment: FitnessEquipment,
  level: FitnessLevel,
): ExerciseCatalogItem[] {
  const equipmentTerms: Record<Exclude<FitnessEquipment, 'all'>, string[]> = {
    bodyweight: ['bodyweight', 'sin equipo', 'no equipment'],
    dumbbells: ['dumbbell', 'mancuerna'],
    barbell: ['barbell', 'barra'],
    bands: ['band', 'banda'],
    machines: ['machine', 'máquina', 'maquina', 'cable'],
  };
  return catalog
    .filter((item) => {
      const normalizedEquipment = normalize(item.equipment);
      const matchesEquipment =
        equipment === 'all' ||
        equipmentTerms[equipment].some((term) => normalizedEquipment.includes(normalize(term)));
      const difficulty = normalize(item.difficulty);
      const tooDifficult = level === 'beginner' && /advanced|expert|avanzado/.test(difficulty);
      return matchesEquipment && !tooDifficult;
    })
    .slice(0, 50);
}

export function validateFitnessRecommendation(
  value: unknown,
  catalog: ExerciseCatalogItem[],
): FitnessRecommendation {
  const result = record(value);
  const summary = result?.summary;
  const progression = result?.progression;
  if (
    typeof summary !== 'string' ||
    summary.trim().length < 8 ||
    summary.length > 400 ||
    typeof progression !== 'string' ||
    progression.trim().length < 8 ||
    progression.length > 400 ||
    !Array.isArray(result?.exercises) ||
    result.exercises.length < 1 ||
    result.exercises.length > 6
  ) {
    throw new Error('El servicio devolvió una recomendación incompleta. Inténtalo otra vez.');
  }
  const allowedIds = new Set(catalog.map((exercise) => exercise.id));
  const seen = new Set<string>();
  const exercises = result.exercises.map((value): RecommendedExercise => {
    const exercise = record(value);
    const { exerciseId, sets, reps, restSeconds, reason } = exercise ?? {};
    if (
      typeof exerciseId !== 'string' ||
      !allowedIds.has(exerciseId) ||
      seen.has(exerciseId) ||
      !Number.isInteger(sets) ||
      (sets as number) < 1 ||
      (sets as number) > 6 ||
      !Number.isInteger(reps) ||
      (reps as number) < 1 ||
      (reps as number) > 30 ||
      !Number.isInteger(restSeconds) ||
      (restSeconds as number) < 0 ||
      (restSeconds as number) > 300 ||
      typeof reason !== 'string' ||
      reason.trim().length < 5 ||
      reason.length > 240
    ) {
      throw new Error(
        'La recomendación incluyó un ejercicio o valores que no se pudieron validar. Inténtalo otra vez.',
      );
    }
    seen.add(exerciseId);
    return {
      exerciseId,
      sets: sets as number,
      reps: reps as number,
      restSeconds: restSeconds as number,
      reason: reason.trim(),
    };
  });
  return { summary: summary.trim(), exercises, progression: progression.trim() };
}

export async function recommendFitnessExercises(input: {
  goal: FitnessGoal;
  level: FitnessLevel;
  minutes: number;
  equipment: FitnessEquipment;
  catalog: ExerciseCatalogItem[];
}): Promise<FitnessRecommendation> {
  if (!Number.isInteger(input.minutes) || input.minutes < 10 || input.minutes > 120) {
    throw new Error('El tiempo debe estar entre 10 y 120 minutos.');
  }
  const candidates = selectExerciseCandidates(input.catalog, input.equipment, input.level);
  if (candidates.length === 0)
    throw new Error('No hay ejercicios del catálogo para ese equipo y nivel.');
  const { data, error } = await supabase.functions.invoke('fitness-coach', {
    body: {
      goal: input.goal,
      level: input.level,
      minutes: input.minutes,
      equipment: input.equipment,
      exercises: candidates.map(({ id, name, difficulty, equipment, primaryMuscles }) => ({
        id,
        name: name.slice(0, 100),
        difficulty: difficulty.slice(0, 30),
        equipment: equipment.slice(0, 40),
        primaryMuscles: primaryMuscles.slice(0, 4).map((muscle) => muscle.slice(0, 40)),
      })),
    },
  });
  if (error)
    throw new Error(error.message || 'No se pudo conectar con el servicio de recomendaciones.');
  return validateFitnessRecommendation(data, candidates);
}
