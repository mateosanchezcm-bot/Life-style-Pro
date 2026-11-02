import { describe, expect, it } from 'vitest';
import { monthElapsedPercent, potentialSavingsMinor, unassignedMinor } from './financePlanning';

describe('potential savings', () => {
  it('calculates exact minor units without floating point', () => {
    expect(potentialSavingsMinor('90071992547409930', '90071992547409830')).toBe('100');
  });
  it('does not report savings when target is at or above current cost', () => {
    expect(potentialSavingsMinor('1000', '1000')).toBeNull();
    expect(potentialSavingsMinor('1000', '1200')).toBeNull();
  });
  it('rejects invalid values', () => {
    expect(potentialSavingsMinor('1.5', '100')).toBeNull();
  });
});

describe('budget pace', () => {
  it('measures elapsed share of the current month', () => {
    expect(monthElapsedPercent('2026-02-01', '2026-02-14')).toBe(50);
    expect(monthElapsedPercent('2026-11-01', '2026-11-30')).toBe(100);
  });
  it('treats past months as complete and future months as not started', () => {
    expect(monthElapsedPercent('2026-10-01', '2026-11-02')).toBe(100);
    expect(monthElapsedPercent('2026-12-01', '2026-11-02')).toBe(0);
  });
});

describe('unassigned income', () => {
  it('subtracts budgets from income exactly', () => {
    expect(unassignedMinor('500000', ['120000', '80050'])).toBe(299950n);
    expect(unassignedMinor('100', ['150'])).toBe(-50n);
    expect(unassignedMinor('0', [])).toBe(0n);
  });
});
