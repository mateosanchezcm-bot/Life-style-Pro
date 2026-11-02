export const REPDB_DATASET_URL = 'https://exercise-dataset.com/exercises.json';
export const REPDB_ATTRIBUTION_URL = 'https://repdb.co';
const REPDB_ASSET_ROOT = 'https://exercise-dataset.com/';

export type ExerciseCatalogItem = {
  id: string;
  name: string;
  description: string;
  difficulty: string;
  equipment: string;
  bodyPart: string;
  primaryMuscles: string[];
  instructions: string[];
  tips: string[];
  imageUri: string | null;
};

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(text).filter(Boolean).slice(0, 30) : [];
}

export function verifiedCatalogImage(imagesValue: unknown): string | null {
  const images = record(imagesValue);
  const flat = record(images?.flat);
  if (!flat) return null;
  const path = [flat.main, flat.start, flat.peak].map(text).find(Boolean);
  if (!path || path.startsWith('/') || path.includes('..') || path.includes('://')) return null;
  if (!/^images\/flat\/[a-z0-9-]+\.(webp|png|jpg)$/i.test(path)) return null;
  return new URL(path, REPDB_ASSET_ROOT).toString();
}

export function normalizeExerciseCatalog(payload: unknown): ExerciseCatalogItem[] {
  const root = record(payload);
  if (!root || !Array.isArray(root.exercises))
    throw new Error('El catálogo de ejercicios tiene un formato no compatible.');
  return root.exercises.flatMap((value): ExerciseCatalogItem[] => {
    const item = record(value);
    if (!item) return [];
    const id = text(item.id);
    const name = text(item.name_es);
    if (!/^[a-z0-9-]{1,100}$/.test(id) || !name || name.length > 120) return [];
    return [
      {
        id,
        name,
        description: text(item.description_es).slice(0, 1000),
        difficulty: text(item.difficulty).slice(0, 40),
        equipment:
          text(item.equipment) ||
          (item.is_bodyweight === true ? 'Sin equipamiento' : 'No especificado'),
        bodyPart: text(item.body_part).slice(0, 60),
        primaryMuscles: textList(item.primary_muscles),
        instructions: textList(item.instructions_es),
        tips: textList(item.tips_es),
        imageUri: verifiedCatalogImage(item.images),
      },
    ];
  });
}

export async function fetchExerciseCatalog(): Promise<ExerciseCatalogItem[]> {
  const response = await fetch(REPDB_DATASET_URL, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('La biblioteca no está disponible ahora. Inténtalo de nuevo.');
  return normalizeExerciseCatalog(await response.json());
}

export function searchExerciseCatalog(
  items: ExerciseCatalogItem[],
  query: string,
): ExerciseCatalogItem[] {
  const normalized = query.trim().toLocaleLowerCase('es-PE');
  if (!normalized) return items;
  return items.filter((item) =>
    [item.name, item.description, item.equipment, item.bodyPart, ...item.primaryMuscles].some(
      (field) => field.toLocaleLowerCase('es-PE').includes(normalized),
    ),
  );
}

export type CatalogFilters = { bodyPart?: string; equipment?: string };

/** Most common values of a facet, so filter chips stay short and useful. */
export function catalogFacet(
  items: ExerciseCatalogItem[],
  field: keyof CatalogFilters,
  limit = 8,
): string[] {
  const counts = new Map<string, number>();
  for (const item of items)
    if (item[field]) counts.set(item[field], (counts.get(item[field]) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([value]) => value);
}

export function filterExerciseCatalog(
  items: ExerciseCatalogItem[],
  filters: CatalogFilters,
): ExerciseCatalogItem[] {
  return items.filter(
    (item) =>
      (!filters.bodyPart || item.bodyPart === filters.bodyPart) &&
      (!filters.equipment || item.equipment === filters.equipment),
  );
}
