export function proportionalType(
  ...values: (string | null | undefined)[]
): 'QuotaShare' | 'Surplus' | null {
  for (const value of values) {
    const type = (value ?? '').toLowerCase().replace(/[^a-z]/g, '');
    if (['quotashare', 'treatyproportionalquotashare'].includes(type)) return 'QuotaShare';
    if (['surplus', 'treatyproportionalsurplus'].includes(type)) return 'Surplus';
  }
  return null;
}
