import { describe, expect, it } from 'vitest';

describe('API contract package', () => {
  it('loads as a TypeScript-only contract module', async () => {
    const module = await import('./index');
    expect(module).toBeDefined();
  });
});
