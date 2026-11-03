import { describe, expect, it } from 'vitest';
import { colors, fontWeights, radii } from './tokens';

describe('design tokens', () => {
  it('defines a complete base palette and rounded mobile surfaces', () => {
    expect(colors.primary).toMatch(/^#[0-9A-F]{6}$/i);
    expect(colors.canvas).toMatch(/^#[0-9A-F]{6}$/i);
    expect(radii.lg).toBeGreaterThan(radii.md);
  });

  it('pairs each status colour with a soft background for pills and notices', () => {
    for (const key of ['primarySoft', 'accentSoft', 'dangerSoft', 'hint'] as const)
      expect(colors[key]).toMatch(/^#[0-9A-F]{6}$/i);
    expect(colors.accentInk).not.toBe(colors.accent);
    expect(fontWeights.display).toBe('800');
  });
});
