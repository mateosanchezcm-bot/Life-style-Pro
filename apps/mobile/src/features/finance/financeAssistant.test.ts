import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
const { parseAssistantReply } = await import('./financeAssistant');

describe('finance assistant client contract', () => {
  it('keeps a valid transaction proposal', () => {
    const proposal = {
      type: 'transaction',
      kind: 'expense',
      amountMinor: '2550',
      categoryId: 'c',
      categoryName: 'Comida',
      accountId: 'a',
      accountName: 'Cuenta',
      occurredOn: '2026-11-02',
      note: '',
    };
    expect(
      parseAssistantReply({ reply: 'ok', intent: 'propose_transaction', proposal }).proposal,
    ).toEqual(proposal);
  });

  it('drops malformed proposals and rejects unknown intents', () => {
    expect(
      parseAssistantReply({
        reply: 'ok',
        intent: 'propose_transaction',
        proposal: { type: 'transaction', kind: 'expense', amountMinor: '-1' },
      }).proposal,
    ).toBeNull();
    expect(() => parseAssistantReply({ reply: 'ok', intent: 'execute_sql' })).toThrow();
  });
});
