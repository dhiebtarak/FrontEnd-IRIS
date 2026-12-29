/** Exact complement of a valid cession percentage, retaining all eight supported decimal places. */
export function quotaShareRetention(cession: string | number | null): string | null {
  const match = /^(\d+)(?:\.(\d{0,8}))?$/.exec(String(cession ?? ''));
  if (!match) return null;
  const scaled = BigInt(match[1] + (match[2] ?? '').padEnd(8, '0'));
  if (scaled > 10000000000n) return null;
  const digits = (10000000000n - scaled).toString().padStart(9, '0');
  return (digits.slice(0, -8) + '.' + digits.slice(-8)).replace(/\.?0+$/, '');
}
