import { describe, expect, it } from 'vitest';
import { potentialSavingsMinor } from './financePlanning';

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
