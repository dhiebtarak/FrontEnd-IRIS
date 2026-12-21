/** Presentation only: decimal strings avoid binary floating-point changes to money. */
export function roundContractNumber(value: string, digits = 3): string {
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(value);
  if (!match) return value;
  const [, sign, whole, fraction = ''] = match;
  let scaled = BigInt(whole + fraction.padEnd(digits, '0').slice(0, digits));
  if (Number(fraction[digits] ?? '0') >= 5) scaled += 1n;
  const padded = scaled.toString().padStart(digits + 1, '0');
  return (
    (sign && scaled !== 0n ? '-' : '') +
    (digits ? padded.slice(0, -digits) + '.' + padded.slice(-digits) : padded)
  );
}
export function formatContractNumber(
  value: string | number | null | undefined,
  digits = 3,
  pad = true,
): string {
  if (value === null || value === undefined || value === '') return '';
  const raw = String(value);
  if (!/^-?\d+(?:\.\d*)?$/.test(raw)) return raw;
  const fraction = raw.split('.')[1] ?? '';
  if (digits === 0 && fraction.length > 0) return raw;
  const rounded = roundContractNumber(raw, digits);
  let [whole, tail = ''] = rounded.split('.');
  if (!pad) tail = tail.slice(0, Math.min(fraction.length, digits));
  whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return whole + (tail ? '.' + tail : !pad && raw.endsWith('.') ? '.' : '');
}
