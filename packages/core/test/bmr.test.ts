import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bmrMifflinStJeor } from '../src/fitness/bmr.ts';

test('Mifflin-St Jeor, referencia masculina (calculado a mano)', () => {
  // 10*70 + 6.25*175 - 5*30 + 5 = 1648.75
  assert.equal(
    bmrMifflinStJeor({ sex: 'male', weightKg: 70, heightCm: 175, ageYears: 30 }),
    1648.75,
  );
});

test('Mifflin-St Jeor, referencia femenina (calculado a mano)', () => {
  // 10*60 + 6.25*165 - 5*25 - 161 = 1345.25
  assert.equal(
    bmrMifflinStJeor({ sex: 'female', weightKg: 60, heightCm: 165, ageYears: 25 }),
    1345.25,
  );
});

test('rechaza medidas fuera de rango plausible', () => {
  const ok = { sex: 'male' as const, weightKg: 70, heightCm: 175, ageYears: 30 };
  assert.throws(() => bmrMifflinStJeor({ ...ok, weightKg: 0 }), RangeError);
  assert.throws(() => bmrMifflinStJeor({ ...ok, heightCm: 20 }), RangeError);
  assert.throws(() => bmrMifflinStJeor({ ...ok, ageYears: 12 }), RangeError);
  assert.throws(() => bmrMifflinStJeor({ ...ok, weightKg: Number.NaN }), RangeError);
});
