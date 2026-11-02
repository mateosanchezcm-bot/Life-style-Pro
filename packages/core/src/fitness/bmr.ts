/**
 * Metabolismo basal (kcal/día) con la ecuación de Mifflin-St Jeor.
 * Fuente: Mifflin MD, St Jeor ST, et al. "A new predictive equation for resting energy
 * expenditure in healthy individuals". Am J Clin Nutr. 1990;51(2):241-247.
 *   hombres: 10·kg + 6.25·cm − 5·años + 5
 *   mujeres: 10·kg + 6.25·cm − 5·años − 161
 * Validada para adultos; la app no la aplica a menores de edad.
 */

export type BmrInput = {
  sex: 'male' | 'female';
  weightKg: number;
  heightCm: number;
  ageYears: number;
};

function requireRange(name: string, value: number, min: number, max: number): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} fuera de rango [${min}, ${max}]: ${value}`);
  }
}

export function bmrMifflinStJeor({ sex, weightKg, heightCm, ageYears }: BmrInput): number {
  requireRange('weightKg', weightKg, 25, 350);
  requireRange('heightCm', heightCm, 100, 250);
  requireRange('ageYears', ageYears, 18, 120);
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  return sex === 'male' ? base + 5 : base - 161;
}
