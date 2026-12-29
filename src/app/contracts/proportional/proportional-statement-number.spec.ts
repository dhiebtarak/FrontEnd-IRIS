import { statementDisplayNumber, statementLetter } from './proportional-statement-number';
import { PropContract } from '../../shared/models/proportional.model';

describe('Surplus statement display labels', () => {
  const rows = [1, 5, 6, 7].map((number) => ({
    id: number,
    number,
    displayNumber: String(number),
    periodStart: '2026-01-01',
    periodEnd: '2026-03-31',
  }));
  const contract = { details: { kind: 'Surplus' }, statements: rows } as unknown as PropContract;

  it.each(['Surplus', 'QuotaShare'] as const)(
    'derives current %s labels independently of old or missing API display labels',
    (kind) => {
      const current = { ...contract, details: { ...contract.details, kind } };
      expect(current.statements.map((row) => statementDisplayNumber(current, row))).toEqual([
        '1',
        '1(a)',
        '1(b)',
        '1(c)',
      ]);
      expect(rows.map((row) => row.number)).toEqual([1, 5, 6, 7]);
    },
  );
  it.each([
    [1, 'a'],
    [3, 'c'],
    [26, 'z'],
    [27, 'aa'],
    [28, 'ab'],
  ] as const)('labels addition %s as %s', (ordinal, expected) =>
    expect(statementLetter(ordinal)).toBe(expected),
  );
});
