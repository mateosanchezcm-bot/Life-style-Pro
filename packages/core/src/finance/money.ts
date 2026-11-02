/**
 * Dinero en LIFE STYLE PRO: siempre enteros en la unidad menor de la moneda (ISO 4217).
 * Nunca se suman ni se guardan importes como float.
 */

export type Money = { amountMinor: number; currency: string };

const CURRENCY_CODE = /^[A-Z]{3}$/;
const DECIMAL_TEXT = /^(-)?(\d+)(?:\.(\d+))?$/;

/** Número de decimales de la unidad menor (PEN 2, JPY 0, KWD 3), según los datos ISO de Intl. */
export function minorDigits(currency: string): number {
  if (!CURRENCY_CODE.test(currency)) {
    throw new RangeError(`Código de moneda ISO 4217 inválido: ${currency}`);
  }
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits!;
}

/** Convierte un importe en texto con punto decimal ("12.34") a unidad menor (1234), sin float. */
export function parseToMinor(text: string, currency: string): number {
  const match = DECIMAL_TEXT.exec(text);
  if (!match) throw new TypeError(`Importe no válido: "${text}" (usa dígitos y punto decimal)`);
  const [, sign, whole, fraction = ''] = match;
  const digits = minorDigits(currency);
  if (fraction.length > digits) {
    throw new RangeError(`${currency} admite ${digits} decimales; recibido "${text}"`);
  }
  const minor = Number(whole + fraction.padEnd(digits, '0'));
  if (!Number.isSafeInteger(minor)) throw new RangeError(`Importe fuera de rango: "${text}"`);
  return sign ? -minor : minor;
}

/** Suma importes de una sola moneda. Una lista vacía necesita la moneda explícita. */
export function sumMinor(items: readonly Money[], currency?: string): Money {
  const target = currency ?? items[0]?.currency;
  if (!target) throw new TypeError('sumMinor necesita la moneda cuando la lista está vacía');
  let total = 0;
  for (const item of items) {
    if (item.currency !== target) {
      throw new TypeError(
        `No se puede sumar ${item.currency} con ${target}: convierte la moneda primero`,
      );
    }
    total += item.amountMinor;
  }
  if (!Number.isSafeInteger(total)) throw new RangeError('La suma excede el rango entero seguro');
  return { amountMinor: total, currency: target };
}
