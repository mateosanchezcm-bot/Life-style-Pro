import { describe, expect, it } from 'vitest';
import {
  financeAmountInputSchema,
  financeCategorySchema,
  financeTransactionSchema,
  workoutLogSchema,
  bodyMeasurementSchema,
  mealEntrySchema,
  roleAssignmentSchema,
  signUpSchema,
} from './index';

describe('validation contracts', () => {
  it('normalizes email and validates a strong signup password', () => {
    expect(
      signUpSchema.parse({
        email: ' USER@example.com ',
        password: 'correct-horse-9',
        displayName: 'Luz',
      }).email,
    ).toBe('user@example.com');
  });

  it('rejects privileged role assignment through the shared user flow', () => {
    expect(
      roleAssignmentSchema.safeParse({ userId: crypto.randomUUID(), role: 'owner' }).success,
    ).toBe(false);
  });

  it('validates exact financial amount entry without accepting floating formats', () => {
    expect(financeAmountInputSchema.safeParse('1250,50').success).toBe(true);
    expect(financeAmountInputSchema.safeParse('1,250.50').success).toBe(false);
    expect(financeAmountInputSchema.safeParse('-10').success).toBe(false);
  });

  it('requires a coherent, idempotency-keyed transaction payload', () => {
    const payload = {
      idempotencyKey: crypto.randomUUID(),
      kind: 'expense',
      accountId: crypto.randomUUID(),
      destinationAccountId: null,
      categoryId: crypto.randomUUID(),
      amountMinor: '1000',
      occurredOn: '2026-10-25',
      note: 'Almuerzo',
    };
    expect(financeTransactionSchema.safeParse(payload).success).toBe(true);
    expect(financeTransactionSchema.safeParse({ ...payload, amountMinor: '10.5' }).success).toBe(
      false,
    );
  });

  it('validates user-created finance categories', () => {
    expect(financeCategorySchema.safeParse({ name: 'Mascotas', kind: 'expense' }).success).toBe(
      true,
    );
    expect(financeCategorySchema.safeParse({ name: 'A', kind: 'expense' }).success).toBe(false);
  });

  it('validates workout snapshots and rejects unsafe set counts', () => {
    const workout = {
      title: 'Fuerza',
      performedOn: '2026-10-25',
      durationMinutes: 45,
      exercises: [{ name: 'Sentadilla', sets: 3, reps: 10 }],
      notes: '',
    };
    expect(workoutLogSchema.safeParse(workout).success).toBe(true);
    expect(
      workoutLogSchema.safeParse({
        ...workout,
        exercises: [{ name: 'Sentadilla', sets: 31, reps: 10 }],
      }).success,
    ).toBe(false);
    const loaded = (weightKg: number) =>
      workoutLogSchema.safeParse({
        ...workout,
        exercises: [{ name: 'Sentadilla', sets: 3, reps: 10, weightKg }],
      });
    expect(loaded(42.5).data?.exercises[0]?.weightKg).toBe(42.5);
    expect(loaded(-5).success).toBe(false);
    expect(loaded(42.3).success).toBe(false);
  });

  it('requires at least one valid body measurement', () => {
    expect(
      bodyMeasurementSchema.safeParse({
        measuredOn: '2026-10-25',
        weightKg: 68.5,
        waistCm: null,
        source: 'self_reported',
        notes: '',
      }).success,
    ).toBe(true);
    expect(
      bodyMeasurementSchema.safeParse({
        measuredOn: '2026-10-25',
        weightKg: null,
        waistCm: null,
        source: 'self_reported',
        notes: '',
      }).success,
    ).toBe(false);
  });

  it('validates nutrition snapshots and rejects negative nutrients', () => {
    const meal = {
      mealName: 'Almuerzo',
      foodName: 'Lentejas',
      portionGrams: 250,
      caloriesKcal: 290,
      proteinG: 18,
      carbohydratesG: 48,
      fatG: 2,
      fiberG: null,
      source: 'estimated',
      notes: '',
    };
    expect(mealEntrySchema.safeParse(meal).success).toBe(true);
    expect(mealEntrySchema.safeParse({ ...meal, proteinG: -1 }).success).toBe(false);
  });
});
