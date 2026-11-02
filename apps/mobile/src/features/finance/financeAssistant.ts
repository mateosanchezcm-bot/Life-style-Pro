import { supabase } from '@/lib/supabase';

export type AssistantProposal =
  | {
      type: 'transaction';
      kind: 'income' | 'expense';
      amountMinor: string;
      categoryId: string;
      categoryName: string;
      accountId: string;
      accountName: string;
      occurredOn: string;
      note: string;
    }
  | {
      type: 'debt_payment';
      debtId: string;
      counterparty: string;
      amountMinor: string;
      occurredOn: string;
    };
export type AssistantReply = {
  reply: string;
  intent: 'answer' | 'propose_transaction' | 'propose_debt_payment' | 'clarify';
  proposal: AssistantProposal | null;
  notice: string | null;
};
export type ChatTurn = { role: 'user' | 'assistant'; text: string };

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const str = (value: unknown) => typeof value === 'string';
const date = (value: unknown) => str(value) && /^\d{4}-\d{2}-\d{2}$/.test(value as string);
const minor = (value: unknown) => str(value) && /^[1-9]\d{0,19}$/.test(value as string);

/** Defensive re-check of the server contract; the database RPC validates again on confirm. */
export function parseAssistantReply(value: unknown): AssistantReply {
  const body = record(value);
  const intents = ['answer', 'propose_transaction', 'propose_debt_payment', 'clarify'];
  if (!body || !str(body.reply) || !intents.includes(body.intent as string))
    throw new Error('El asistente devolvió una respuesta no válida.');
  const raw = record(body.proposal);
  let proposal: AssistantProposal | null = null;
  if (
    raw?.type === 'transaction' &&
    (raw.kind === 'income' || raw.kind === 'expense') &&
    minor(raw.amountMinor) &&
    [raw.categoryId, raw.categoryName, raw.accountId, raw.accountName, raw.note].every(str) &&
    date(raw.occurredOn)
  )
    proposal = raw as AssistantProposal;
  else if (
    raw?.type === 'debt_payment' &&
    minor(raw.amountMinor) &&
    str(raw.debtId) &&
    str(raw.counterparty) &&
    date(raw.occurredOn)
  )
    proposal = raw as AssistantProposal;
  return {
    reply: body.reply as string,
    intent: body.intent as AssistantReply['intent'],
    proposal,
    notice: str(body.notice) ? (body.notice as string) : null,
  };
}

export async function askFinanceAssistant(message: string, history: ChatTurn[]) {
  const { data, error } = await supabase.functions.invoke('finance-assistant', {
    body: { message, history: history.slice(-6) },
  });
  if (error) throw new Error(error.message || 'No se pudo conectar con el asistente.');
  return parseAssistantReply(data);
}
