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

export function isXolType(...values: (string | null | undefined)[]): boolean {
  return values.some(value => [
    'xol', 'treatyxol', 'nonprop', 'treatynonprop',
    'nonproportional', 'treatynonproportional', 'nonproportionaltreaty',
  ].includes((value ?? '').toLowerCase().replace(/[^a-z]/g, '')));
}
