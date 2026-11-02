import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minorDigits, parseToMinor, sumMinor } from '../src/finance/money.ts';

test('minorDigits usa los decimales ISO 4217 de cada moneda', () => {
  assert.equal(minorDigits('PEN'), 2);
  assert.equal(minorDigits('USD'), 2);
  assert.equal(minorDigits('JPY'), 0);
  assert.equal(minorDigits('KWD'), 3);
});

test('parseToMinor convierte texto decimal a enteros sin usar float', () => {
  assert.equal(parseToMinor('12.34', 'PEN'), 1234);
  assert.equal(parseToMinor('0.1', 'USD'), 10);
  assert.equal(parseToMinor('1500', 'JPY'), 1500);
  assert.equal(parseToMinor('-7.05', 'PEN'), -705);
  assert.equal(parseToMinor('1.005', 'KWD'), 1005);
});

test('parseToMinor rechaza más decimales que la moneda permite', () => {
  assert.throws(() => parseToMinor('1.234', 'PEN'), RangeError);
  assert.throws(() => parseToMinor('10.5', 'JPY'), RangeError);
});

test('parseToMinor rechaza texto que no es un importe', () => {
  assert.throws(() => parseToMinor('abc', 'PEN'), TypeError);
  assert.throws(() => parseToMinor('1,50', 'PEN'), TypeError);
  assert.throws(() => parseToMinor('', 'PEN'), TypeError);
});

test('minorDigits rechaza códigos de moneda inválidos', () => {
  assert.throws(() => minorDigits('soles'), RangeError);
});

test('sumMinor suma importes de la misma moneda', () => {
  const total = sumMinor([
    { amountMinor: 1000, currency: 'PEN' },
    { amountMinor: -250, currency: 'PEN' },
  ]);
  assert.deepEqual(total, { amountMinor: 750, currency: 'PEN' });
});

test('sumMinor nunca mezcla monedas distintas', () => {
  assert.throws(
    () =>
      sumMinor([
        { amountMinor: 100, currency: 'PEN' },
        { amountMinor: 100, currency: 'USD' },
      ]),
    /moneda/,
  );
});

test('sumMinor de una lista vacía exige la moneda explícita', () => {
  assert.deepEqual(sumMinor([], 'PEN'), { amountMinor: 0, currency: 'PEN' });
  assert.throws(() => sumMinor([]), TypeError);
});
