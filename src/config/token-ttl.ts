export function parseTokenTtlMs(value: string): number {
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(value);
  if (!match) throw new Error('Invalid token TTL configuration');

  const unitsInMs: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  const unitMultiplier = unitsInMs[match[2]!];
  if (unitMultiplier === undefined) throw new Error('Invalid token TTL configuration');
  const durationMs = Number(match[1]) * unitMultiplier;
  if (!Number.isSafeInteger(durationMs)) {
    throw new Error('Invalid token TTL configuration');
  }
  return durationMs;
}