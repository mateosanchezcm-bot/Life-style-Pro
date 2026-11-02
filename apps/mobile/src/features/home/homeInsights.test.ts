import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from '@lsp/api-contracts';
import { homeInsights } from './homeInsights';

const log = (performed_on: string): WorkoutLog => ({
  id: performed_on,
  title: 'Sesión',
  performed_on,
  duration_minutes: 30,
  exercises: [],
  notes: '',
  created_at: `${performed_on}T10:00:00Z`,
});
const base = { today: '2026-11-10', monthPacePercent: 33, budgets: [], workouts: [] };

describe('home insights', () => {
  it('flags the budget most ahead of the month pace', () => {
    const result = homeInsights({
      ...base,
      budgets: [
        { name: 'Transporte', spentMinor: '3000', limitMinor: '10000' },
        { name: 'Comida', spentMinor: '6000', limitMinor: '10000' },
      ],
    });
    expect(result).toEqual([
      { tone: 'alert', text: 'Comida va en 60% de su límite con 33% del mes transcurrido.' },
    ]);
  });

  it('reports exceeded budgets and stays quiet when on pace', () => {
    expect(
      homeInsights({
        ...base,
        budgets: [{ name: 'Ocio', spentMinor: '120', limitMinor: '100' }],
      })[0]?.text,
    ).toMatch(/superó/);
    expect(
      homeInsights({ ...base, budgets: [{ name: 'Ocio', spentMinor: '30', limitMinor: '100' }] }),
    ).toEqual([]);
  });

  it('nudges after four idle days and praises a steady week', () => {
    expect(homeInsights({ ...base, workouts: [log('2026-11-05')] })[0]?.text).toBe(
      'Han pasado 5 días desde tu último entrenamiento.',
    );
    const steady = homeInsights({
      ...base,
      workouts: [log('2026-11-10'), log('2026-11-08'), log('2026-11-06')],
    });
    expect(steady).toEqual([
      { tone: 'good', text: 'Llevas 3 entrenamientos en los últimos 7 días.' },
    ]);
  });
});
