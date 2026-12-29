import { XolDecimal } from '../../shared/models/xol.model';
const units = 100000000n;
export function xolInstallmentAmounts(
  mdp: XolDecimal | null,
  count: number,
  precision: number,
): string[] | null {
  if (!Number.isInteger(count) || count < 0 || count > 120) return null;
  if (count === 0) return [];
  const value = decimal(mdp);
  if (value === null) return null;
  const quantum = 10n ** BigInt(8 - Math.max(0, Math.min(4, Math.trunc(precision))));
  const total = value / quantum + ((value % quantum) * 2n >= quantum ? 1n : 0n);
  const divisor = BigInt(count),
    base = total / divisor,
    remainder = total % divisor;
  return Array.from({ length: count }, (_, i) =>
    display((base + (BigInt(i) >= divisor - remainder ? 1n : 0n)) * quantum)
      .replace(/(\.\d*?)0+$/, '$1')
      .replace(/\.$/, ''),
  );
}
export function xolAdjustmentPreview(
  achieved: XolDecimal | null,
  rate: XolDecimal | null,
  mdp: XolDecimal | null,
  precision: number,
): { gross: string | null; additional: string | null } {
  const a = decimal(achieved),
    r = decimal(rate),
    m = decimal(mdp);
  if (a === null || r === null || m === null || r > 100n * units)
    return { gross: null, additional: null };
  const quantum = 10n ** BigInt(Math.max(0, 8 - Math.max(0, Math.min(4, Math.trunc(precision)))));
  const denominator = units * 100n * quantum;
  const rounded = (numerator: bigint) =>
    display(
      (numerator / denominator + ((numerator % denominator) * 2n >= denominator ? 1n : 0n)) *
        quantum,
    );
  const gross = a * r,
    net = gross - m * units * 100n;
  return { gross: rounded(gross), additional: rounded(net > 0n ? net : 0n) };
}
function decimal(value: XolDecimal | null): bigint | null {
  if (value === null || value === '') return null;
  const m = /^(\d+)(?:\.(\d{1,8}))?$/.exec(String(value));
  return m ? BigInt(m[1]) * units + BigInt((m[2] ?? '').padEnd(8, '0')) : null;
}
function display(value: bigint): string {
  const negative = value < 0n;
  const n = negative ? -value : value;
  return (
    (negative ? '-' : '') + (n / units).toString() + '.' + (n % units).toString().padStart(8, '0')
  );
}
export function xolLayerAmounts(
  cover: XolDecimal | null,
  retention: XolDecimal | null,
  capacity: XolDecimal | null,
) {
  let c = decimal(cover),
    r = decimal(retention),
    t = decimal(capacity);
  if (c !== null && r !== null && t === null) t = c + r;
  else if (c !== null && t !== null && r === null && t >= c) r = t - c;
  else if (r !== null && t !== null && c === null && t > r) c = t - r;
  const value = (n: bigint | null) => (n === null ? null : display(n).replace(/\.?0+$/, ''));
  return { cover: value(c), retention: value(r), capacity: value(t) };
}
export function xolLoading(
  epi: XolDecimal | null,
  rate: XolDecimal | null,
  mdp: XolDecimal | null,
): string | null {
  const e = decimal(epi),
    p = decimal(rate),
    m = decimal(mdp);
  if (e === null || p === null || m === null || e <= 0n || p <= 0n) return null;
  const denominator = e * p,
    numerator = m * 10000n * units * units;
  const rounded =
    numerator / denominator + ((numerator % denominator) * 2n >= denominator ? 1n : 0n);
  return display(rounded).replace(/\.?0+$/, '') + '/100';
}
export function xolPreview(
  cover: XolDecimal | null,
  retention: XolDecimal | null,
  rate: XolDecimal | null,
  epi: XolDecimal | null,
): { capacity: string | null; rolPct: string | null } {
  const c = decimal(cover),
    r = decimal(retention),
    p = decimal(rate),
    e = decimal(epi);
  return {
    capacity: c !== null && r !== null ? display(c + r) : null,
    rolPct:
      c !== null && c > 0n && p !== null && e !== null
        ? display((p * e) / c + (((p * e) % c) * 2n >= c ? 1n : 0n))
        : null,
  };
}

export function xolDecimalLabel(value: XolDecimal | null): string {
  if (value === null) return 'Not provided';
  const [whole, fraction = ''] = String(value).split('.');
  const trimmed = fraction.replace(/0+$/, '');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (trimmed ? '.' + trimmed : '');
}

// Temporary decimal-text preview. Saved financial values remain backend-authoritative.
export function xolSharePreview(
  amount: XolDecimal | null,
  signedShare: XolDecimal | null,
  precision: number,
): string | null {
  const a = decimal(amount),
    share = decimal(signedShare);
  if (a === null || share === null || share > 100n * units) return null;
  const places = Math.max(0, Math.min(4, Math.trunc(precision)));
  const quantum = 10n ** BigInt(8 - places);
  const denominator = units * 100n * quantum;
  const numerator = a * share;
  const rounded =
    numerator / denominator + ((numerator % denominator) * 2n >= denominator ? 1n : 0n);
  return display(rounded * quantum);
}
