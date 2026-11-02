import { describe, expect, it } from 'vitest';
import {
  normalizeExerciseCatalog,
  searchExerciseCatalog,
  verifiedCatalogImage,
} from './exerciseCatalog';

describe('RepDB exercise catalog adapter', () => {
  it('maps Spanish exercise data and image references from the same official record', () => {
    const result = normalizeExerciseCatalog({
      exercises: [
        {
          id: 'sentadilla',
          name_es: 'Sentadilla',
          description_es: 'Flexiona las rodillas.',
          difficulty: 'beginner',
          equipment: 'barbell',
          body_part: 'upper_legs',
          primary_muscles: ['quadriceps'],
          instructions_es: ['Mantén la espalda neutra.'],
          tips_es: ['Controla el descenso.'],
          images: { flat: { start: 'images/flat/sentadilla-start.webp' } },
        },
      ],
    });
    expect(result[0]?.name).toBe('Sentadilla');
    expect(result[0]?.imageUri).toBe(
      'https://exercise-dataset.com/images/flat/sentadilla-start.webp',
    );
    expect(result[0]?.instructions).toEqual(['Mantén la espalda neutra.']);
  });

  it('shows no image for absent or unsafe media paths', () => {
    expect(verifiedCatalogImage(undefined)).toBeNull();
    expect(verifiedCatalogImage({ flat: { main: 'https://attacker.test/other.webp' } })).toBeNull();
    expect(verifiedCatalogImage({ flat: { main: 'images/flat/../../other.webp' } })).toBeNull();
  });

  it('rejects an incompatible dataset envelope and searches names and muscle groups', () => {
    expect(() => normalizeExerciseCatalog({ items: [] })).toThrow(/formato/);
    const catalog = normalizeExerciseCatalog({
      exercises: [
        {
          id: 'press-1',
          name_es: 'Press de pecho',
          primary_muscles: ['pectoral'],
          images: { flat: {} },
        },
        {
          id: 'row-1',
          name_es: 'Remo sentado',
          primary_muscles: ['espalda'],
          images: { flat: {} },
        },
      ],
    });
    expect(searchExerciseCatalog(catalog, 'pectoral').map((item) => item.id)).toEqual(['press-1']);
  });
});
