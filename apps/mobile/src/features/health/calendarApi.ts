import type {
  FitnessRoutine,
  FitnessScheduledSession,
  FitnessTrainingPlan,
  WorkoutLog,
} from '@lsp/api-contracts';
import { workoutLogSchema } from '@lsp/validation';
import { supabase } from '@/lib/supabase';
import { parseDateKey } from './trainingCompliance';

export type TrainingCalendarData = {
  plans: FitnessTrainingPlan[];
  sessions: FitnessScheduledSession[];
  routines: FitnessRoutine[];
  workouts: WorkoutLog[];
};

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function loadTrainingCalendar(
  rangeStart: string,
  rangeEnd: string,
  today: string,
): Promise<TrainingCalendarData> {
  const historyQueriesStart = '2000-01-01';
  const [plans, scheduled, moved, history, routines] = await Promise.all([
    supabase
      .from('fitness_training_plans')
      .select('id,name,goal,level,duration_minutes,weekdays,starts_on,ends_on,exercises,created_at')
      .lte('starts_on', rangeEnd)
      .gte('ends_on', rangeStart),
    supabase
      .from('fitness_scheduled_sessions')
      .select(
        'id,plan_id,scheduled_on,original_scheduled_on,title,duration_minutes,exercises,status,started_at,workout_log_id,created_at',
      )
      .gte('scheduled_on', rangeStart)
      .lte('scheduled_on', rangeEnd),
    supabase
      .from('fitness_scheduled_sessions')
      .select(
        'id,plan_id,scheduled_on,original_scheduled_on,title,duration_minutes,exercises,status,started_at,workout_log_id,created_at',
      )
      .gte('original_scheduled_on', rangeStart)
      .lte('original_scheduled_on', rangeEnd),
    supabase
      .from('fitness_scheduled_sessions')
      .select(
        'id,plan_id,scheduled_on,original_scheduled_on,title,duration_minutes,exercises,status,started_at,workout_log_id,created_at',
      )
      .gte('scheduled_on', historyQueriesStart)
      .lte('scheduled_on', today)
      .order('scheduled_on', { ascending: false })
      .limit(2000),
    supabase
      .from('fitness_routines')
      .select('id,name,exercises,location,created_at')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  fail(plans.error);
  fail(scheduled.error);
  fail(moved.error);
  fail(history.error);
  fail(routines.error);

  const sessionsById = new Map<string, FitnessScheduledSession>();
  for (const row of [...(scheduled.data ?? []), ...(moved.data ?? []), ...(history.data ?? [])])
    sessionsById.set(row.id, row as FitnessScheduledSession);
  const sessions = [...sessionsById.values()];
  const workoutIds = [
    ...new Set(
      [...(scheduled.data ?? []), ...(moved.data ?? [])]
        .map((row) => row.workout_log_id)
        .filter((id): id is string => typeof id === 'string'),
    ),
  ];
  let workouts: WorkoutLog[] = [];
  if (workoutIds.length) {
    const result = await supabase
      .from('workout_logs')
      .select('id,title,performed_on,duration_minutes,exercises,notes,created_at')
      .in('id', workoutIds);
    fail(result.error);
    workouts = (result.data ?? []) as WorkoutLog[];
  }
  return {
    plans: (plans.data ?? []) as FitnessTrainingPlan[],
    sessions,
    routines: (routines.data ?? []) as FitnessRoutine[],
    workouts,
  };
}

export async function loadTrainingCalendarPreview(
  rangeStart: string,
  rangeEnd: string,
): Promise<Pick<TrainingCalendarData, 'plans' | 'sessions'>> {
  const sessionColumns =
    'id,plan_id,scheduled_on,original_scheduled_on,title,duration_minutes,exercises,status,started_at,workout_log_id,created_at';
  const [plans, scheduled, moved] = await Promise.all([
    supabase
      .from('fitness_training_plans')
      .select('id,name,goal,level,duration_minutes,weekdays,starts_on,ends_on,exercises,created_at')
      .lte('starts_on', rangeEnd)
      .gte('ends_on', rangeStart),
    supabase
      .from('fitness_scheduled_sessions')
      .select(sessionColumns)
      .gte('scheduled_on', rangeStart)
      .lte('scheduled_on', rangeEnd),
    supabase
      .from('fitness_scheduled_sessions')
      .select(sessionColumns)
      .gte('original_scheduled_on', rangeStart)
      .lte('original_scheduled_on', rangeEnd),
  ]);
  fail(plans.error);
  fail(scheduled.error);
  fail(moved.error);
  const sessions = new Map<string, FitnessScheduledSession>();
  for (const row of [...(scheduled.data ?? []), ...(moved.data ?? [])])
    sessions.set(row.id, row as FitnessScheduledSession);
  return {
    plans: (plans.data ?? []) as FitnessTrainingPlan[],
    sessions: [...sessions.values()],
  };
}

export async function createTrainingPlan(input: {
  name: string;
  goal: FitnessTrainingPlan['goal'];
  level: FitnessTrainingPlan['level'];
  durationMinutes: number;
  weekdays: number[];
  startsOn: string;
  endsOn: string;
  exercises: FitnessTrainingPlan['exercises'];
}): Promise<void> {
  if (!input.name.trim() || input.name.trim().length > 80)
    throw new Error('El nombre debe tener entre 1 y 80 caracteres.');
  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 1 ||
    input.durationMinutes > 600 ||
    input.weekdays.length < 1 ||
    input.weekdays.length > 7 ||
    new Set(input.weekdays).size !== input.weekdays.length ||
    input.weekdays.some((day) => !Number.isInteger(day) || day < 1 || day > 7)
  )
    throw new Error('Revisa la duración y los días de entrenamiento.');
  const starts = parseDateKey(input.startsOn);
  const ends = parseDateKey(input.endsOn);
  if (!starts || !ends || ends < starts || (ends.getTime() - starts.getTime()) / 86_400_000 > 365)
    throw new Error('El rango debe ser válido y no superar 12 meses.');
  if (input.exercises.length < 1 || input.exercises.length > 40)
    throw new Error('La rutina debe incluir entre 1 y 40 ejercicios.');
  const { error } = await supabase.rpc('create_fitness_training_plan', {
    p_name: input.name.trim(),
    p_goal: input.goal,
    p_level: input.level,
    p_duration_minutes: input.durationMinutes,
    p_weekdays: input.weekdays,
    p_starts_on: input.startsOn,
    p_ends_on: input.endsOn,
    p_exercises: input.exercises,
  });
  fail(error);
}

export async function startScheduledSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('start_fitness_scheduled_session', {
    p_session_id: sessionId,
  });
  fail(error);
}

export async function skipScheduledSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('skip_fitness_scheduled_session', {
    p_session_id: sessionId,
  });
  fail(error);
}

export async function rescheduleSession(sessionId: string, newDate: string): Promise<void> {
  if (!parseDateKey(newDate)) throw new Error('Usa una fecha válida en formato AAAA-MM-DD.');
  const { error } = await supabase.rpc('reschedule_fitness_scheduled_session', {
    p_session_id: sessionId,
    p_new_date: newDate,
  });
  fail(error);
}

export async function editFutureSession(input: {
  sessionId: string;
  today: string;
  routine: FitnessRoutine;
  durationMinutes: number;
}): Promise<void> {
  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 1 ||
    input.durationMinutes > 600
  )
    throw new Error('La duración debe estar entre 1 y 600 minutos.');
  const { error } = await supabase.rpc('update_future_fitness_scheduled_session', {
    p_session_id: input.sessionId,
    p_today: input.today,
    p_title: input.routine.name,
    p_duration_minutes: input.durationMinutes,
    p_exercises: input.routine.exercises,
  });
  fail(error);
}

export async function completeScheduledSession(input: {
  session: FitnessScheduledSession;
  performedOn: string;
  durationMinutes: number;
  exercises: FitnessScheduledSession['exercises'];
  notes: string;
}): Promise<void> {
  const workout = workoutLogSchema.parse({
    title: input.session.title,
    performedOn: input.performedOn,
    durationMinutes: input.durationMinutes,
    exercises: input.exercises,
    notes: input.notes,
  });
  const { error } = await supabase.rpc('complete_fitness_scheduled_session', {
    p_session_id: input.session.id,
    p_performed_on: workout.performedOn,
    p_duration_minutes: workout.durationMinutes,
    p_exercises: workout.exercises,
    p_notes: workout.notes,
  });
  fail(error);
}
