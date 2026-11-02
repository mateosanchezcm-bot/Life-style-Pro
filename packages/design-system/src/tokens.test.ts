import { describe, expect, it } from 'vitest';
import { colors, radii } from './tokens';

describe('design tokens', () => {
  it('defines a complete base palette and rounded mobile surfaces', () => {
    expect(colors.primary).toMatch(/^#[0-9A-F]{6}$/i);
    expect(colors.canvas).toMatch(/^#[0-9A-F]{6}$/i);
    expect(radii.lg).toBeGreaterThan(radii.md);
  });
});
