import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
export const passwordSchema = z.string().min(10).max(128);
export const displayNameSchema = z.string().trim().min(1).max(80);

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});

export const roleAssignmentSchema = z.object({
  userId: z.uuid(),
  role: z.enum(['user', 'admin']),
});

export const moduleUpdateSchema = z.object({
  key: z.enum(['finance', 'fitness', 'nutrition', 'habits']),
  isEnabled: z.boolean(),
});

export const planUpdateSchema = z.object({
  planId: z.uuid(),
  name: z.string().trim().min(2).max(80),
  isActive: z.boolean(),
  entitlements: z.record(z.string(), z.boolean()),
});

export const financeAmountInputSchema = z
  .string()
  .trim()
  .regex(/^\d{1,18}(?:[.,]\d{1,2})?$/, 'Ingresa un importe positivo con hasta dos decimales.');

export const financeTransactionSchema = z.object({
  idempotencyKey: z.uuid(),
  kind: z.enum(['income', 'expense', 'transfer']),
  accountId: z.uuid(),
  destinationAccountId: z.uuid().nullable(),
  categoryId: z.uuid().nullable(),
  amountMinor: z.string().regex(/^\d{1,20}$/),
  occurredOn: z.iso.date(),
  note: z.string().trim().max(160),
});

export const financeAccountSchema = z.object({
  name: z.string().trim().min(1).max(50),
  accountType: z.enum(['cash', 'bank', 'savings', 'credit_card', 'other']),
  openingBalanceMinor: z.string().regex(/^-?\d{1,20}$/),
});

export const financeCategorySchema = z.object({
  name: z.string().trim().min(2).max(40),
  kind: z.enum(['income', 'expense']),
});

export const financeBudgetSchema = z.object({
  categoryId: z.uuid(),
  periodStart: z.iso
    .date()
    .refine((value) => value.endsWith('-01'), 'El periodo debe iniciar el día 1.'),
  amountMinor: z.string().regex(/^\d{1,20}$/),
});

export const financeDebtSchema = z.object({
  direction: z.enum(['i_owe', 'owed_to_me']),
  counterparty: z.string().trim().min(1).max(100),
  originalMinor: z.string().regex(/^\d{1,20}$/),
  dueOn: z.iso.date().nullable(),
  installmentMinor: z
    .string()
    .regex(/^\d{1,20}$/)
    .nullable(),
  installmentFrequency: z.enum(['weekly', 'biweekly', 'monthly']).nullable(),
  interestBps: z.number().int().min(0).max(100_000).nullable(),
  notes: z.string().trim().max(500),
  agreementStatus: z.enum(['pending', 'agreed', 'renegotiated']),
});

export const financeDebtUpdateSchema = financeDebtSchema.omit({
  direction: true,
  originalMinor: true,
});
export const financeDebtPaymentSchema = z.object({
  idempotencyKey: z.uuid(),
  debtId: z.uuid(),
  amountMinor: z.string().regex(/^\d{1,20}$/),
  occurredOn: z.iso.date(),
  note: z.string().trim().max(300),
});

export const financeNegotiableExpenseSchema = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().min(1).max(100),
  provider: z.string().trim().max(100),
  currentMinor: z.string().regex(/^\d{1,20}$/),
  targetMinor: z
    .string()
    .regex(/^\d{1,20}$/)
    .nullable(),
  negotiationType: z.enum(['reduce', 'discount', 'defer', 'installments', 'cancel']),
  dueOn: z.iso.date().nullable(),
  status: z.enum(['review', 'negotiating', 'proposal_sent', 'agreed', 'rejected', 'cancelled']),
  nextAction: z.string().trim().max(200),
  followUpOn: z.iso.date().nullable(),
  notes: z.string().trim().max(500),
  confirmedSavingsMinor: z
    .string()
    .regex(/^\d{1,20}$/)
    .nullable(),
  sourceTransactionId: z.uuid().nullable(),
});

export const workoutLogSchema = z.object({
  title: z.string().trim().min(1).max(80),
  performedOn: z.iso.date(),
  durationMinutes: z.number().int().min(1).max(600).nullable(),
  exercises: z
    .array(
      z.object({
        exerciseId: z.string().trim().min(1).max(100).optional(),
        name: z.string().trim().min(1).max(80),
        sets: z.number().int().min(1).max(30),
        reps: z.number().int().min(1).max(1000),
        weightKg: z.number().min(0).max(1000).multipleOf(0.25).optional(),
      }),
    )
    .max(40),
  notes: z.string().trim().max(500),
});

export const bodyMeasurementSchema = z
  .object({
    measuredOn: z.iso.date(),
    weightKg: z.number().min(20).max(500).nullable(),
    waistCm: z.number().min(20).max(300).nullable(),
    source: z.enum(['self_reported', 'device']),
    notes: z.string().trim().max(300),
  })
  .refine((value) => value.weightKg !== null || value.waistCm !== null);

export const mealEntrySchema = z.object({
  mealName: z.string().trim().min(1).max(100),
  foodName: z.string().trim().min(1).max(100),
  portionGrams: z.number().positive().max(20_000),
  caloriesKcal: z.number().min(0).max(100_000),
  proteinG: z.number().min(0).max(10_000),
  carbohydratesG: z.number().min(0).max(10_000),
  fatG: z.number().min(0).max(10_000),
  fiberG: z.number().min(0).max(10_000).nullable(),
  source: z.enum(['label', 'estimated', 'measured']),
  notes: z.string().trim().max(300),
});
