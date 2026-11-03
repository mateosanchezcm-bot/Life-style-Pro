import type { ModuleKey, PlatformRole } from '@lsp/shared';

export type AdminUserRow = {
  id: string;
  email: string;
  displayName: string;
  role: PlatformRole;
  planName: string;
  createdAt: string;
};

export type EntitlementResult = {
  module: ModuleKey;
  allowed: boolean;
  reason: 'allowed' | 'module_disabled' | 'plan_not_entitled' | 'subscription_inactive';
};

export type FinanceTransactionKind = 'income' | 'expense' | 'transfer';
export type FinanceAccountType = 'cash' | 'bank' | 'savings' | 'credit_card' | 'other';

export type FinanceAccount = {
  id: string;
  name: string;
  account_type: FinanceAccountType;
  currency_code: 'PEN';
  opening_balance_minor: string;
  balance_minor: string;
  archived_at: string | null;
  created_at: string;
};

export type FinanceCategory = {
  id: string;
  name: string;
  slug: string;
  kind: 'income' | 'expense';
  icon: string;
  color: string;
  is_system: boolean;
};

export type FinanceTransaction = {
  id: string;
  kind: FinanceTransactionKind;
  amount_minor: string;
  occurred_on: string;
  note: string;
  category_id: string | null;
  account_id: string;
  destination_account_id: string | null;
  voided_at: string | null;
};

export type FinanceBudget = {
  id: string;
  category_id: string;
  period_start: string;
  amount_minor: string;
};

export type FinanceDebt = {
  id: string;
  direction: 'i_owe' | 'owed_to_me';
  counterparty: string;
  original_minor: string;
  outstanding_minor: string;
  due_on: string | null;
  installment_minor: string | null;
  installment_frequency: 'weekly' | 'biweekly' | 'monthly' | null;
  interest_bps: number | null;
  notes: string;
  agreement_status: 'pending' | 'agreed' | 'renegotiated' | 'settled';
  created_at: string;
};

export type FinanceNegotiableExpense = {
  id: string;
  name: string;
  provider: string;
  current_minor: string;
  target_minor: string | null;
  negotiation_type: 'reduce' | 'discount' | 'defer' | 'installments' | 'cancel';
  due_on: string | null;
  status: 'review' | 'negotiating' | 'proposal_sent' | 'agreed' | 'rejected' | 'cancelled';
  next_action: string;
  follow_up_on: string | null;
  notes: string;
  confirmed_savings_minor: string | null;
  source_transaction_id: string | null;
  created_at: string;
};

export type FinanceDebtEvent = {
  id: string;
  debt_id: string;
  event_kind: 'payment' | 'settlement';
  amount_minor: string;
  occurred_on: string;
  note: string;
  created_at: string;
};

export type FinanceDebtAgreementEvent = {
  id: string;
  debt_id: string;
  action: 'created' | 'updated';
  counterparty: string;
  due_on: string | null;
  installment_minor: string | null;
  installment_frequency: 'weekly' | 'biweekly' | 'monthly' | null;
  interest_bps: number | null;
  agreement_status: 'pending' | 'agreed' | 'renegotiated' | 'settled';
  notes: string;
  recorded_at: string;
};

export type FinanceMonthCategorySummary = {
  category_id: string;
  name: string;
  kind: 'expense' | 'income';
  icon: string;
  amount_minor: string;
  transaction_count: number;
  budget_minor: string;
};

export type FinanceMonthSummary = {
  month_start: string;
  income_minor: string;
  expense_minor: string;
  transaction_count: number;
  categories: FinanceMonthCategorySummary[];
};

export type WorkoutExerciseSnapshot = {
  exerciseId?: string;
  name: string;
  sets: number;
  reps: number;
  /** Load per set in kg; absent on bodyweight work and on logs saved before it existed. */
  weightKg?: number;
};
export type FitnessRoutine = {
  id: string;
  name: string;
  exercises: WorkoutExerciseSnapshot[];
  location: 'home' | 'gym' | null;
  created_at: string;
};
export type FitnessTrainingPlan = {
  id: string;
  name: string;
  goal: 'strength' | 'muscle' | 'fat_loss' | 'general';
  level: 'beginner' | 'intermediate' | 'advanced';
  duration_minutes: number;
  weekdays: number[];
  starts_on: string;
  ends_on: string;
  exercises: WorkoutExerciseSnapshot[];
  created_at: string;
};
export type FitnessScheduledSession = {
  id: string;
  plan_id: string;
  scheduled_on: string;
  original_scheduled_on: string | null;
  title: string;
  duration_minutes: number;
  exercises: WorkoutExerciseSnapshot[];
  status: 'scheduled' | 'in_progress' | 'completed' | 'skipped';
  started_at: string | null;
  workout_log_id: string | null;
  created_at: string;
};
export type WorkoutLog = {
  id: string;
  title: string;
  performed_on: string;
  duration_minutes: number | null;
  exercises: WorkoutExerciseSnapshot[];
  notes: string;
  created_at: string;
};
export type BodyMeasurement = {
  id: string;
  measured_on: string;
  weight_kg: string | null;
  waist_cm: string | null;
  body_fat_pct: string | null;
  muscle_mass_kg: string | null;
  height_cm: string | null;
  /** Derived in PostgreSQL from weight_kg and height_cm; read-only. */
  bmi: string | null;
  source: 'self_reported' | 'device';
  notes: string;
};
export type BodyMetric = {
  id: string;
  measured_on: string;
  visceral_fat_level: string | null;
  bmr_kcal: number | null;
  body_water_pct: string | null;
  bone_mass_kg: string | null;
  metabolic_age: number | null;
  resting_heart_rate_bpm: number | null;
  source: 'self_reported' | 'device' | 'estimated';
  notes: string;
  created_at: string;
};
/** One performed set of a workout_logs session. */
export type ExerciseLog = {
  id: string;
  workout_log_id: string;
  exercise_order: number;
  exercise_name: string;
  exercise_id: string | null;
  set_number: number;
  reps: number;
  weight_kg: string | null;
  rpe: string | null;
  is_warmup: boolean;
  notes: string;
  created_at: string;
};
export type BodyPhotoPose = 'front' | 'side' | 'back' | 'other';
/** Metadata for a file in the private `body-photos` bucket at `<owner_id>/<file>`. */
export type BodyPhoto = {
  id: string;
  taken_on: string;
  pose: BodyPhotoPose;
  storage_path: string;
  body_measurement_id: string | null;
  notes: string;
  created_at: string;
};
export const BODY_PHOTOS_BUCKET = 'body-photos';
export type FitnessGoalType =
  | 'weight'
  | 'body_fat'
  | 'muscle_mass'
  | 'waist'
  | 'strength'
  | 'workout_frequency'
  | 'calories'
  | 'custom';
export type FitnessGoalUnit = 'kg' | 'pct' | 'cm' | 'sessions_per_week' | 'kcal' | 'reps' | 'other';
export type FitnessGoal = {
  id: string;
  goal_type: FitnessGoalType;
  title: string;
  unit: FitnessGoalUnit;
  start_value: string | null;
  target_value: string;
  exercise_name: string | null;
  starts_on: string;
  target_date: string;
  status: 'active' | 'achieved' | 'abandoned';
  achieved_on: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
};
export type NutritionEntry = {
  id: string;
  entry_type: 'meal' | 'water';
  consumed_at: string;
  meal_name: string | null;
  food_name: string | null;
  portion_grams: string | null;
  calories_kcal: string | null;
  protein_g: string | null;
  carbohydrates_g: string | null;
  fat_g: string | null;
  fiber_g: string | null;
  water_ml: number | null;
  source: 'label' | 'estimated' | 'measured';
  notes: string;
};

// JARVIS ---------------------------------------------------------------------

export type JarvisTaskPriority = 'low' | 'normal' | 'high';

export type JarvisBriefingEvent = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  location: string;
};

export type JarvisBriefingTask = {
  id: string;
  title: string;
  priority: JarvisTaskPriority;
  due_at: string | null;
  overdue: boolean;
};

export type JarvisBriefingHabit = {
  id: string;
  name: string;
  target_per_week: number;
  done_today: boolean;
  done_this_week: number;
};

/** Shape returned by the `jarvis_briefing(p_day)` RPC. */
export type JarvisBriefing = {
  day: string;
  timezone: string;
  events: JarvisBriefingEvent[];
  tasks: JarvisBriefingTask[];
  habits: JarvisBriefingHabit[];
};
