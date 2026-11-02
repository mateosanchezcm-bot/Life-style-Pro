import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  modelInput,
  outputSchema,
  systemInstruction,
  validateAssistantOutput,
  validateAssistantRequest,
  type AssistantContext,
} from './logic.ts';

const allowedOrigins = new Set(
  (
    Deno.env.get('FINANCE_ASSISTANT_ALLOWED_ORIGINS') ??
    Deno.env.get('FITNESS_COACH_ALLOWED_ORIGINS') ??
    'http://localhost:8081,http://127.0.0.1:8081'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const cors = (origin: string | null) => ({
  ...(origin && allowedOrigins.has(origin)
    ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
    : {}),
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
});
const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  });
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

function limaToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
}
function monthStart(today: string, offset: number): string {
  const [year, month] = today.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return date.toISOString().slice(0, 10);
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin');
  if (origin && !allowedOrigins.has(origin))
    return new Response('Origen no permitido.', { status: 403 });
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405, origin);
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!token || !url || !anonKey)
    return json({ error: 'Inicia sesión para continuar.' }, 401, origin);

  // User-scoped client: every read below goes through RLS as the caller; no service role.
  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'La sesión no es válida.' }, 401, origin);
  const raw = await request.text();
  if (raw.length > 16_000) return json({ error: 'La solicitud es demasiado grande.' }, 413, origin);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json({ error: 'La solicitud no tiene un formato válido.' }, 400, origin);
  }
  const input = validateAssistantRequest(parsed);
  if (!input) return json({ error: 'Escribe un mensaje de hasta 500 caracteres.' }, 400, origin);
  const providerKey = Deno.env.get('GEMINI_API_KEY');
  if (!providerKey)
    return json({ error: 'El asistente no está configurado todavía.' }, 503, origin);
  const { data: allowed, error: quotaError } = await supabase.rpc('consume_finance_ai_request');
  if (quotaError || allowed !== true)
    return json(
      { error: 'El asistente no está habilitado para esta cuenta o alcanzó su límite horario.' },
      429,
      origin,
    );

  const today = limaToday();
  const [accounts, categories, debts, ...summaries] = await Promise.all([
    supabase
      .from('finance_account_balances')
      .select('id,name,balance_minor,currency_code,archived_at')
      .is('archived_at', null),
    supabase.from('finance_categories').select('id,name,kind').is('archived_at', null),
    supabase
      .from('finance_debts')
      .select('id,counterparty,direction,outstanding_minor,agreement_status')
      .neq('agreement_status', 'settled'),
    ...[-2, -1, 0].map((offset) =>
      supabase.rpc('finance_month_summary', { month_to_summarize: monthStart(today, offset) }),
    ),
  ]);
  if (accounts.error || categories.error || debts.error || summaries.some((s) => s.error))
    return json({ error: 'No se pudieron leer tus finanzas.' }, 500, origin);
  const ctx: AssistantContext = {
    today,
    accounts: (accounts.data ?? [])
      .filter((row) => row.currency_code === 'PEN')
      .map((row) => ({ id: row.id, name: row.name, balanceMinor: String(row.balance_minor) })),
    categories: (categories.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
    })),
    debts: (debts.data ?? []).map((row) => ({
      id: row.id,
      counterparty: row.counterparty,
      direction: row.direction,
      outstandingMinor: String(row.outstanding_minor),
    })),
    months: summaries
      .map((summary) => record(summary.data))
      .filter((row): row is Record<string, unknown> => row !== null)
      .map((row) => ({
        month: String(row.month_start),
        incomeMinor: String(row.income_minor ?? '0'),
        expenseMinor: String(row.expense_minor ?? '0'),
      })),
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);
  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': providerKey },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(modelInput(ctx, input)) }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: outputSchema,
            temperature: 0.1,
            maxOutputTokens: 800,
          },
        }),
      },
    );
    if (!response.ok)
      return json({ error: 'El asistente no respondió. Inténtalo más tarde.' }, 502, origin);
    const body = record(await response.json().catch(() => null));
    const candidates = Array.isArray(body?.candidates) ? body.candidates : [];
    const parts = record(record(candidates[0])?.content)?.parts;
    const text = Array.isArray(parts) ? record(parts[0])?.text : null;
    let output: unknown = null;
    try {
      output = typeof text === 'string' ? JSON.parse(text) : null;
    } catch {
      output = null;
    }
    const reply = validateAssistantOutput(output, ctx);
    if (!reply)
      return json({ error: 'La respuesta no pasó las validaciones de seguridad.' }, 502, origin);
    return json(reply, 200, origin);
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'AbortError'
        ? 'La solicitud tardó demasiado.'
        : 'No se pudo contactar el asistente.';
    return json({ error: message }, 502, origin);
  } finally {
    clearTimeout(timeout);
  }
});
