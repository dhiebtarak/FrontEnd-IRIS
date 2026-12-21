import { quotaShareRetention } from './quota-share-retention';
describe('Quota Share retention complement', () => {
  it.each([
    ['80', '20'],
    ['0', '100'],
    ['100', '0'],
    ['33.33333333', '66.66666667'],
  ])('derives %s cession as %s retention', (cession, retention) => {
    expect(quotaShareRetention(cession)).toBe(retention);
  });
  it.each([null, '', '101', '-1', 'abc'])(
    'does not invent retention for invalid cession %s',
    (cession) => {
      expect(quotaShareRetention(cession)).toBeNull();
    },
  );
});
