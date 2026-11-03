import { describe, expect, it } from 'vitest';
import { formatPEN, formatPENMinor, MODULE_KEYS, parsePENMinor } from './index';

describe('shared product primitives', () => {
  it('uses the Peru locale and PEN for display', () => {
    expect(formatPEN(12345)).toContain('123.45');
    expect(formatPEN(12345)).toContain('S/');
  });

  it('exposes the initial module catalog keys', () => {
    expect(MODULE_KEYS).toEqual(['finance', 'fitness', 'nutrition', 'habits']);
  });

  it('rejects unsafe money inputs', () => {
    expect(() => formatPEN(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it('formats large minor-unit values and negative amounts without floating arithmetic', () => {
    expect(formatPEN(123456789012345)).toContain('1,234,567,890,123.45');
    expect(formatPEN(-5)).toContain('-');
    expect(formatPEN(-5)).toContain('0.05');
  });

  it('parses decimal PEN strings exactly and rejects ambiguous or excessive input', () => {
    expect(parsePENMinor('12.3')).toBe('1230');
    expect(parsePENMinor('12,34')).toBe('1234');
    expect(parsePENMinor('0.01')).toBe('1');
    expect(parsePENMinor('1,234.50')).toBeNull();
    expect(parsePENMinor('-2.00')).toBeNull();
    expect(parsePENMinor('1.234')).toBeNull();
  });

  it('formats arbitrary precision minor units without converting through Number', () => {
    expect(formatPENMinor('12345678901234567890')).toContain('123,456,789,012,345,678.90');
    expect(formatPENMinor('-5')).toContain('-');
    expect(formatPENMinor('0')).toContain('0.00');
  });
});

describe('formatPENMinor without bigint Intl support', () => {
  it('does not pass bigint to Intl (Hermes)', () => {
    const original = Intl.NumberFormat.prototype.formatToParts;
    Intl.NumberFormat.prototype.formatToParts = function (value?: number | bigint) {
      if (typeof value === 'bigint') throw new TypeError('Cannot convert BigInt to number');
      return original.call(this, value);
    };
    try {
      expect(formatPENMinor(123456789n)).toContain('1,234,567.89');
      expect(formatPENMinor(-500n)).toContain('5.00');
    } finally {
      Intl.NumberFormat.prototype.formatToParts = original;
    }
  });
});
