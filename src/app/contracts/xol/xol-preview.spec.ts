import {
  xolAdjustmentPreview,
  xolPreview,
  xolSharePreview,
  xolInstallmentAmounts,
} from './xol-preview';
describe('XOL decimal previews', () => {
  it('calculates capacity and percentage-point ROL exactly', () => {
    expect(xolPreview('4000000', '1000000', '5.26', '2000000')).toEqual({
      capacity: '5000000.00000000',
      rolPct: '2.63000000',
    });
  });
  it('keeps incomplete fields unset and avoids division by zero', () => {
    expect(xolPreview(null, '0', null, null)).toEqual({ capacity: null, rolPct: null });
    expect(xolPreview('0', '1', '5', '2').rolPct).toBeNull();
  });
  it('rounds percentage previews to eight places like the backend', () => {
    expect(xolPreview('3', '0', '1', '2').rolPct).toBe('0.66666667');
  });
});

describe('XOL year-end adjustment previews', () => {
  it.each([
    ['2150000', '5.26', '96000', 3, '113090.00000000', '17090.00000000'],
    ['1000000', '5.26', '96000', 3, '52600.00000000', '0.00000000'],
    ['1900000', '5.26', '96000', 3, '99940.00000000', '3940.00000000'],
    ['0', '5.26', '96000', 3, '0.00000000', '0.00000000'],
    ['100.005', '100', '0', 2, '100.01000000', '100.01000000'],
    ['99999999999999', '100', '0', 4, '99999999999999.00000000', '99999999999999.00000000'],
  ])(
    'matches the backend formula for achieved premium %s',
    (achieved, rate, mdp, precision, gross, additional) => {
      expect(xolAdjustmentPreview(achieved, rate, mdp, Number(precision))).toEqual({
        gross,
        additional,
      });
    },
  );
  it('does not calculate when achieved premium, rate or MDP is missing or invalid', () => {
    expect(xolAdjustmentPreview('', '5.26', '96000', 3).additional).toBeNull();
    expect(xolAdjustmentPreview('1', null, '96000', 3).additional).toBeNull();
    expect(xolAdjustmentPreview('1', '101', '96000', 3).additional).toBeNull();
    expect(xolAdjustmentPreview('-1', '5.26', '96000', 3).additional).toBeNull();
  });
});

describe('XOL signed-share previews', () => {
  it('uses percentage points and currency precision, including zero', () => {
    expect(xolSharePreview('5000000', '10', 3)).toBe('500000.00000000');
    expect(xolSharePreview('1.005', '100', 2)).toBe('1.01000000');
    expect(xolSharePreview('123.45', '0', 3)).toBe('0.00000000');
    expect(xolSharePreview('0', '10', 3)).toBe('0.00000000');
  });
  it('leaves missing or invalid signed shares unset', () => {
    expect(xolSharePreview('1000', null, 3)).toBeNull();
    expect(xolSharePreview('1000', '101', 3)).toBeNull();
    expect(xolSharePreview(null, '10', 3)).toBeNull();
  });
});

describe('XOL automatic installments', () => {
  it('splits MDP exactly at the currency precision with balanced rounding', () => {
    expect(xolInstallmentAmounts('100', 3, 2)).toEqual(['33.33', '33.33', '33.34']);
    expect(xolInstallmentAmounts('100', 3, 0)).toEqual(['33', '33', '34']);
    expect(xolInstallmentAmounts('99999999999999', 3, 3)).toEqual([
      '33333333333333',
      '33333333333333',
      '33333333333333',
    ]);
    const small = xolInstallmentAmounts('0.60', 100, 2)!;
    expect(small.filter((v) => v === '0.01')).toHaveLength(60);
    expect(small.filter((v) => v === '0')).toHaveLength(40);
    expect(xolInstallmentAmounts(null, 3, 2)).toBeNull();
    expect(xolInstallmentAmounts('0', 3, 2)).toEqual(['0', '0', '0']);
  });
});
