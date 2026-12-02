import { serviceErrorMessage } from './service-error';
describe('IRIS service error messages', () => {
  it('shows ASP.NET field errors without throwing on the errors dictionary', () => {
    expect(
      serviceErrorMessage(
        {
          error: {
            title: 'Validation failed',
            errors: { Amount: ['Enter a decimal amount'], Date: ['Enter a valid date'] },
          },
        },
        'Unable to save',
      ),
    ).toBe('Validation failed Enter a decimal amount Enter a valid date');
  });
  it('preserves ordinary IRIS messages and safely handles a missing body', () => {
    expect(
      serviceErrorMessage(
        { error: { message: 'Conflict', errors: ['Reload the statement'] } },
        'Unable to save',
      ),
    ).toBe('Conflict Reload the statement');
    expect(serviceErrorMessage(null, 'Unable to save')).toBe('Unable to save');
  });
});
