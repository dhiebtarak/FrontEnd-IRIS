import { XolDecimal, XolLayer } from '../../shared/models/xol.model';
export type XolPremiumField = 'epi' | 'mdp' | 'adjustablePremiumRatePct' | 'loading';
const scale = 100000000n;
const number = (value: XolDecimal | null): bigint | null => {
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(String(value ?? ''));
  return match ? BigInt(match[1]) * scale + BigInt((match[2] ?? '').padEnd(8, '0')) : null;
};
function loading(value: string | null): { n: bigint; d: bigint } | null {
  const text = (value ?? '').trim();
  const parts = text.split('/');
  if (parts.length === 2) {
    const n = number(parts[0].trim()),
      d = number(parts[1].trim());
    return n !== null && d !== null && d > 0n ? { n, d } : null;
  }
  if (text.endsWith('%')) {
    const n = number(text.slice(0, -1).trim());
    return n === null ? null : { n, d: 100n * scale };
  }
  const n = number(text);
  return n !== null && n <= scale ? { n, d: scale } : null;
}
function rounded(n: bigint, d: bigint, places: number): string | null {
  if (d <= 0n) return null;
  const power = 10n ** BigInt(places),
    numerator = n * power;
  const value = numerator / d + ((numerator % d) * 2n >= d ? 1n : 0n);
  const fraction = (value % power).toString().padStart(places, '0').replace(/0+$/, '');
  return (value / power).toString() + (fraction ? '.' + fraction : '');
}
export function xolPremiumField(
  values: Pick<XolLayer, XolPremiumField>,
  field: XolPremiumField,
): string | null {
  const e = number(values.epi),
    r = number(values.adjustablePremiumRatePct),
    m = number(values.mdp),
    l = loading(values.loading);
  if (field === 'loading') {
    const percent =
      e !== null && r !== null && m !== null ? rounded(m * scale * 10000n, e * r, 8) : null;
    return percent === null ? null : percent + '/100';
  }
  if (!l) return null;
  if (field === 'mdp')
    return e !== null && r !== null ? rounded(e * r * l.n, scale * scale * 100n * l.d, 4) : null;
  if (field === 'epi') return m !== null && r !== null ? rounded(m * 100n * l.d, r * l.n, 4) : null;
  return m !== null && e !== null ? rounded(m * 100n * l.d, e * l.n, 8) : null;
}
