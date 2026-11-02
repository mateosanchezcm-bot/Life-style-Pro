export function potentialSavingsMinor(currentMinor: string, targetMinor: string): string | null {
  if (!/^\d+$/.test(currentMinor) || !/^\d+$/.test(targetMinor)) return null;
  const current = BigInt(currentMinor);
  const target = BigInt(targetMinor);
  return current > target ? (current - target).toString() : null;
}
