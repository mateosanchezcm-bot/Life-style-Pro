import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectSavings } from '../src/projections/savings.ts';

test('sin aporte ni interés el saldo se mantiene constante', () => {
  const r = projectSavings({
    startMinor: 50_000,
    monthlyContributionMinor: 0,
    annualRateBps: 0,
    months: 6,
  });
  assert.equal(r.series.length, 6);
  assert.ok(r.series.every((p) => p.balanceMinor === 50_000));
});

test('sin interés el saldo crece linealmente con el aporte', () => {
  const r = projectSavings({
    startMinor: 0,
    monthlyContributionMinor: 10_000,
    annualRateBps: 0,
    months: 3,
  });
  assert.deepEqual(
    r.series.map((p) => p.balanceMinor),
    [10_000, 20_000, 30_000],
  );
});

test('interés compuesto mensual con aporte al final de cada mes (calculado a mano)', () => {
  // 12 % anual = 1 % mensual. Mes 1: 100000 + 1000 + 10000 = 111000.
  // Mes 2: 111000 + 1110 + 10000 = 122110.
  const r = projectSavings({
    startMinor: 100_000,
    monthlyContributionMinor: 10_000,
    annualRateBps: 1200,
    months: 2,
  });
  assert.deepEqual(
    r.series.map((p) => [p.month, p.balanceMinor, p.interestMinor]),
    [
      [1, 111_000, 1_000],
      [2, 122_110, 1_110],
    ],
  );
  assert.equal(r.totalContributedMinor, 20_000);
  assert.equal(r.totalInterestMinor, 2_110);
});

test('el interés mensual se redondea a la unidad menor', () => {
  // 5 % anual sobre 1000: 1000 * 500 / 120000 = 4.1666… → 4
  const r = projectSavings({
    startMinor: 1_000,
    monthlyContributionMinor: 0,
    annualRateBps: 500,
    months: 1,
  });
  assert.equal(r.series[0].interestMinor, 4);
  assert.ok(Number.isInteger(r.series[0].balanceMinor));
});

test('más aporte nunca reduce el resultado', () => {
  const base = { startMinor: 20_000, annualRateBps: 700, months: 24 };
  const a = projectSavings({ ...base, monthlyContributionMinor: 5_000 });
  const b = projectSavings({ ...base, monthlyContributionMinor: 6_000 });
  assert.ok(b.finalBalanceMinor >= a.finalBalanceMinor);
});

test('devuelve los supuestos usados para mostrarlos en la UI', () => {
  const input = { startMinor: 1, monthlyContributionMinor: 2, annualRateBps: 300, months: 1 };
  const r = projectSavings(input);
  assert.deepEqual(r.assumptions, {
    ...input,
    compounding: 'monthly',
    contributionTiming: 'end-of-month',
  });
});

test('rechaza entradas inválidas', () => {
  const ok = { startMinor: 0, monthlyContributionMinor: 0, annualRateBps: 0, months: 1 };
  assert.throws(() => projectSavings({ ...ok, months: 0 }), RangeError);
  assert.throws(() => projectSavings({ ...ok, months: 1.5 }), RangeError);
  assert.throws(() => projectSavings({ ...ok, startMinor: -1 }), RangeError);
  assert.throws(() => projectSavings({ ...ok, annualRateBps: -10 }), RangeError);
  assert.throws(() => projectSavings({ ...ok, monthlyContributionMinor: 0.5 }), RangeError);
});
