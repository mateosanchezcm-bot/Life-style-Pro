import type {
  BodyMeasurement,
  FitnessRoutine,
  NutritionEntry,
  WorkoutLog,
} from '@lsp/api-contracts';
import { bodyMeasurementSchema, mealEntrySchema, workoutLogSchema } from '@lsp/validation';
import { supabase } from '@/lib/supabase';

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function loadFitness(): Promise<{
  workouts: WorkoutLog[];
  measurements: BodyMeasurement[];
  routines: FitnessRoutine[];
  history: WorkoutLog[];
}> {
  const since = new Date();
  since.setDate(since.getDate() - 70);
  const [workouts, measurements, routines, history] = await Promise.all([
    supabase
      .from('workout_logs')
      .select('id,title,performed_on,duration_minutes,exercises,notes,created_at')
      .order('performed_on', { ascending: false })
      .limit(12),
    supabase
      .from('body_measurements')
      .select('id,measured_on,weight_kg,waist_cm,source,notes')
      .order('measured_on', { ascending: false })
      .limit(12),
    supabase
      .from('fitness_routines')
      .select('id,name,exercises,location,created_at')
      .order('created_at', { ascending: false })
      .limit(20),
    // 8 weeks of stats + margin; shortcut: capped at 500 rows, move aggregation to SQL if users log more.
    supabase
      .from('workout_logs')
      .select('id,title,performed_on,duration_minutes,exercises,notes,created_at')
      .gte('performed_on', since.toISOString().slice(0, 10))
      .order('performed_on', { ascending: false })
      .limit(500),
  ]);
  fail(workouts.error);
  fail(measurements.error);
  fail(routines.error);
  fail(history.error);
  return {
    workouts: (workouts.data ?? []) as WorkoutLog[],
    measurements: (measurements.data ?? []) as BodyMeasurement[],
    routines: (routines.data ?? []) as FitnessRoutine[],
    history: (history.data ?? []) as WorkoutLog[],
  };
}

export type RoutineLocation = 'home' | 'gym' | null;

export async function saveRoutine(
  ownerId: string,
  name: string,
  exercises: { id: string; name: string; sets: number; reps: number }[],
  location: RoutineLocation = null,
): Promise<void> {
  const safeName = name.trim();
  if (safeName.length < 1 || safeName.length > 80) {
    throw new Error('El nombre de la rutina debe tener entre 1 y 80 caracteres.');
  }
  if (
    exercises.length < 1 ||
    exercises.length > 40 ||
    exercises.some(
      (exercise) =>
        !/^[a-z0-9-]{1,100}$/.test(exercise.id) ||
        !exercise.name.trim() ||
        exercise.name.trim().length > 80 ||
        !Number.isInteger(exercise.sets) ||
        exercise.sets < 1 ||
        exercise.sets > 30 ||
        !Number.isInteger(exercise.reps) ||
        exercise.reps < 1 ||
        exercise.reps > 1000,
    )
  ) {
    throw new Error('Revisa el ejercicio, las series y las repeticiones.');
  }
  const result = await supabase.from('fitness_routines').insert({
    owner_id: ownerId,
    name: safeName,
    location,
    exercises: exercises.map((exercise) => ({
      exerciseId: exercise.id,
      name: exercise.name.trim(),
      sets: exercise.sets,
      reps: exercise.reps,
    })),
  });
  fail(result.error);
}

export async function saveWorkout(
  ownerId: string,
  input: {
    title: string;
    performedOn: string;
    durationMinutes: number | null;
    exercises: { exerciseId?: string; name: string; sets: number; reps: number }[];
    notes: string;
  },
): Promise<void> {
  const value = workoutLogSchema.parse(input);
  const result = await supabase.from('workout_logs').insert({
    owner_id: ownerId,
    title: value.title,
    performed_on: value.performedOn,
    duration_minutes: value.durationMinutes,
    exercises: value.exercises,
    notes: value.notes,
  });
  fail(result.error);
}

export async function saveMeasurement(
  ownerId: string,
  input: {
    measuredOn: string;
    weightKg: number | null;
    waistCm: number | null;
    source: 'self_reported' | 'device';
    notes: string;
  },
): Promise<void> {
  const value = bodyMeasurementSchema.parse(input);
  const result = await supabase.from('body_measurements').insert({
    owner_id: ownerId,
    measured_on: value.measuredOn,
    weight_kg: value.weightKg,
    waist_cm: value.waistCm,
    source: value.source,
    notes: value.notes,
  });
  fail(result.error);
}

export async function loadNutrition(): Promise<NutritionEntry[]> {
  const result = await supabase
    .from('nutrition_entries')
    .select(
      'id,entry_type,consumed_at,meal_name,food_name,portion_grams,calories_kcal,protein_g,carbohydrates_g,fat_g,fiber_g,water_ml,source,notes',
    )
    .order('consumed_at', { ascending: false })
    .limit(30);
  fail(result.error);
  return (result.data ?? []) as NutritionEntry[];
}

export async function saveMeal(
  ownerId: string,
  input: {
    mealName: string;
    foodName: string;
    portionGrams: number;
    caloriesKcal: number;
    proteinG: number;
    carbohydratesG: number;
    fatG: number;
    fiberG: number | null;
    source: 'label' | 'estimated' | 'measured';
    notes: string;
  },
): Promise<void> {
  const value = mealEntrySchema.parse(input);
  const result = await supabase.from('nutrition_entries').insert({
    owner_id: ownerId,
    entry_type: 'meal',
    meal_name: value.mealName,
    food_name: value.foodName,
    portion_grams: value.portionGrams,
    calories_kcal: value.caloriesKcal,
    protein_g: value.proteinG,
    carbohydrates_g: value.carbohydratesG,
    fat_g: value.fatG,
    fiber_g: value.fiberG,
    source: value.source,
    notes: value.notes,
  });
  fail(result.error);
}

export async function saveWater(ownerId: string, milliliters: number): Promise<void> {
  if (!Number.isInteger(milliliters) || milliliters < 1 || milliliters > 20_000) {
    throw new Error('Ingresa una cantidad de agua entre 1 y 20 000 ml.');
  }
  const result = await supabase.from('nutrition_entries').insert({
    owner_id: ownerId,
    entry_type: 'water',
    water_ml: milliliters,
  });
  fail(result.error);
}
