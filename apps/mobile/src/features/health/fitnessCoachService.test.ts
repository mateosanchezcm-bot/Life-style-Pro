import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExerciseCatalogItem } from './exerciseCatalog';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke } } }));

import {
  recommendFitnessExercises,
  selectExerciseCandidates,
  validateFitnessRecommendation,
} from './fitnessCoachService';

const catalog: ExerciseCatalogItem[] = [
  {
    id: 'goblet-squat',
    name: 'Sentadilla goblet',
    description: '',
    difficulty: 'beginner',
    equipment: 'dumbbell',
    bodyPart: 'legs',
    primaryMuscles: ['quadriceps'],
    instructions: ['Mantén el torso estable.'],
    tips: [],
    imageUri: null,
  },
  {
    id: 'snatch',
    name: 'Arranque',
    description: '',
    difficulty: 'advanced',
    equipment: 'barbell',
    bodyPart: 'full body',
    primaryMuscles: ['shoulders'],
    instructions: [],
    tips: [],
    imageUri: null,
  },
];
const valid = {
  summary: 'Sesión equilibrada para comenzar.',
  progression: 'Aumenta poco a poco cuando sea cómodo.',
  exercises: [
    {
      exerciseId: 'goblet-squat',
      sets: 3,
      reps: 10,
      restSeconds: 90,
      reason: 'Trabaja fuerza de piernas.',
    },
  ],
};

afterEach(() => vi.clearAllMocks());

describe('fitness coach', () => {
  it('filters exercises by equipment and experience', () => {
    expect(
      selectExerciseCandidates(catalog, 'dumbbells', 'beginner').map((item) => item.id),
    ).toEqual(['goblet-squat']);
    expect(selectExerciseCandidates(catalog, 'barbell', 'beginner')).toEqual([]);
  });

  it('accepts only catalog IDs and bounded training values', () => {
    expect(validateFitnessRecommendation(valid, catalog).exercises[0]?.exerciseId).toBe(
      'goblet-squat',
    );
    expect(() =>
      validateFitnessRecommendation(
        { ...valid, exercises: [{ ...valid.exercises[0], exerciseId: 'inventado' }] },
        catalog,
      ),
    ).toThrow(/no se pudieron validar/);
    expect(() =>
      validateFitnessRecommendation(
        { ...valid, exercises: [{ ...valid.exercises[0], sets: 20 }] },
        catalog,
      ),
    ).toThrow(/no se pudieron validar/);
  });

  it('sends only the selected session preferences and public catalog fields to the authenticated function', async () => {
    invoke.mockResolvedValue({ data: valid, error: null });
    const result = await recommendFitnessExercises({
      goal: 'strength',
      level: 'beginner',
      minutes: 30,
      equipment: 'dumbbells',
      catalog,
    });
    expect(result.exercises[0]?.exerciseId).toBe('goblet-squat');
    const [functionName, request] = invoke.mock.calls[0] as [
      string,
      { body: Record<string, unknown> },
    ];
    expect(functionName).toBe('fitness-coach');
    expect(request.body).toMatchObject({
      goal: 'strength',
      level: 'beginner',
      minutes: 30,
      equipment: 'dumbbells',
    });
    expect(JSON.stringify(request.body)).not.toMatch(/weight_kg|nutrition_entries|owner_id|token/i);
  });

  it('rejects invalid duration before sending a request', async () => {
    await expect(
      recommendFitnessExercises({
        goal: 'strength',
        level: 'beginner',
        minutes: 2,
        equipment: 'all',
        catalog,
      }),
    ).rejects.toThrow(/entre 10 y 120/);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('surfaces function errors without accepting unvalidated output', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new Error('No autorizado.') });
    await expect(
      recommendFitnessExercises({
        goal: 'general',
        level: 'beginner',
        minutes: 30,
        equipment: 'all',
        catalog,
      }),
    ).rejects.toThrow('No autorizado.');
    invoke.mockResolvedValueOnce({
      data: { ...valid, exercises: [{ ...valid.exercises[0], exerciseId: 'unknown' }] },
      error: null,
    });
    await expect(
      recommendFitnessExercises({
        goal: 'general',
        level: 'beginner',
        minutes: 30,
        equipment: 'all',
        catalog,
      }),
    ).rejects.toThrow(/no se pudieron validar/);
  });
});
