import { xolPremiumField } from './xol-premium-calculation';
describe('XOL premium input relationships', () => {
  it('derives any missing field using exact decimal text', () => {
    const values = {
      epi: '2000000',
      mdp: '96000',
      adjustablePremiumRatePct: '6',
      loading: '80/100',
    };
    expect(xolPremiumField({ ...values, mdp: null }, 'mdp')).toBe('96000');
    expect(xolPremiumField({ ...values, epi: null }, 'epi')).toBe('2000000');
    expect(
      xolPremiumField({ ...values, adjustablePremiumRatePct: null }, 'adjustablePremiumRatePct'),
    ).toBe('6');
    expect(xolPremiumField({ ...values, loading: null }, 'loading')).toBe('80/100');
    expect(xolPremiumField({ ...values, loading: '80%' }, 'mdp')).toBe('96000');
    expect(xolPremiumField({ ...values, loading: '0.8' }, 'mdp')).toBe('96000');
  });
  it('does not invent an answer for invalid loading or a zero divisor', () => {
    const values = { epi: '0', mdp: '0', adjustablePremiumRatePct: '0', loading: '80/100' };
    expect(xolPremiumField(values, 'epi')).toBeNull();
    expect(xolPremiumField(values, 'loading')).toBeNull();
    expect(xolPremiumField(values, 'mdp')).toBe('0');
    expect(xolPremiumField({ ...values, loading: 'as agreed' }, 'mdp')).toBeNull();
  });
});
