export const APP_LOCALE = 'es-PE' as const;
export const DEFAULT_CURRENCY = 'PEN' as const;

export const MODULE_KEYS = ['finance', 'fitness', 'nutrition', 'habits'] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export const PLATFORM_ROLES = ['user', 'admin', 'owner'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export type ModuleSummary = {
  key: ModuleKey;
  name: string;
  description: string;
  isEnabled: boolean;
};

export type SubscriptionProvider = 'free' | 'manual' | 'apple' | 'google' | 'stripe';

export function formatPEN(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError('El importe debe ser un entero seguro en céntimos.');
  }
  return formatPENMinor(BigInt(amountMinor));
}

export function formatPENMinor(amountMinor: bigint | string): string {
  const minor = typeof amountMinor === 'bigint' ? amountMinor : BigInt(amountMinor);
  const isNegative = minor < 0n;
  const absolute = isNegative ? -minor : minor;
  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  const currencyFormatter = new Intl.NumberFormat(APP_LOCALE, {
    style: 'currency',
    currency: DEFAULT_CURRENCY,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  const decimal =
    new Intl.NumberFormat(APP_LOCALE, { minimumFractionDigits: 2 })
      .formatToParts(1.1)
      .find((part) => part.type === 'decimal')?.value ?? '.';
  // Hermes (React Native) cannot pass bigint to Intl, so only plain numbers go to Intl and the
  // integer digits are grouped by hand to stay exact for any amount.
  const group =
    new Intl.NumberFormat(APP_LOCALE, { useGrouping: true })
      .formatToParts(1000000)
      .find((part) => part.type === 'group')?.value ?? ',';
  const parts = currencyFormatter.formatToParts(isNegative ? -1 : 1);
  const groupedWhole = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, group);
  let renderedInteger = false;
  const output: string[] = [];

  for (const part of parts) {
    if (part.type === 'integer' || part.type === 'group') {
      if (!renderedInteger) {
        output.push(groupedWhole);
        output.push(decimal, fraction);
        renderedInteger = true;
      }
      continue;
    }
    output.push(part.value);
  }

  return output.join('');
}

export function parsePENMinor(input: string): string | null {
  const normalized = input.trim().replace(/\s/g, '').replace(',', '.');
  const match = /^(\d{1,18})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return null;
  const whole = BigInt(match[1]!);
  const fraction = BigInt((match[2] ?? '').padEnd(2, '0') || '0');
  return (whole * 100n + fraction).toString();
}
