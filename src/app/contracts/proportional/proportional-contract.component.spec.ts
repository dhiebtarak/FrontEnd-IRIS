import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ProportionalContractComponent } from './proportional-contract.component';
import { ProportionalService } from '../../shared/services/proportional.service';
import { ContractsService } from '../../shared/services/contracts.service';
describe('Shared Proportional treaty forms', () => {
  const api = {
    preview: vi.fn(() =>
      of({
        capacity: '5000000',
        retentionAmount: '1250000',
        cessionAmount: '3750000',
        percentagesTotalValid: true,
      }),
    ),
    save: vi.fn(),
  };
  const refs = {
    getCurrencies: () => of([]),
    getMainCovers: () => of([]),
    getCoverageChildren: () => of([]),
    searchCedents: () => of({ items: [] }),
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProportionalContractComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ProportionalService, useValue: api },
        { provide: ContractsService, useValue: refs },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {}, paramMap: convertToParamMap({ kind: 'QuotaShare' }) },
            paramMap: of(convertToParamMap({ kind: 'QuotaShare' })),
          },
        },
      ],
    }).compileComponents();
  });
  it('reuses the Facultative cedent/coverage components and section order', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    expect(f.nativeElement.querySelector('app-contract-cedent-selector')).not.toBeNull();
    expect(f.nativeElement.querySelector('app-contract-coverage-selector')).not.toBeNull();
    expect(
      Array.from(f.nativeElement.querySelectorAll('form h2')).map(
        (e) => (e as HTMLElement).textContent,
      ),
    ).toEqual([
      'General Information',
      'Coverage Information',
      'Commission',
      'Participation',
      'Internal Memo',
    ]);
  });
  it('uses one form shell for Surplus while hiding QS-only percentages', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    f.componentInstance.kind.set('Surplus');
    f.detectChanges();
    expect(f.nativeElement.querySelector('[formControlName="cedentRetention"]')).not.toBeNull();
    expect(f.nativeElement.querySelector('[formControlName="retentionPct"]')).toBeNull();
    const text = f.nativeElement.textContent;
    expect(text.indexOf('Cedent retention')).toBeLessThan(text.indexOf('Maximum cession'));
    expect(text.indexOf('Maximum cession')).toBeLessThan(text.indexOf('Co-insurance'));
  });
  it('shows sliding-scale controls conditionally and preserves data after API errors', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    expect(f.nativeElement.textContent).not.toContain('Minimum commission %');
    c.form.controls.commissionType.setValue('SlidingScale');
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Minimum commission %');
    c.form.controls.name.setValue('Unsaved treaty');
    api.save.mockReturnValue(
      throwError(() => ({
        error: { message: 'Validation failed', errors: ['Complete commission ranges'] },
      })),
    );
    c.save(true);
    expect(c.form.controls.name.value).toBe('Unsaved treaty');
    expect(c.error()).toContain('Complete commission ranges');
    expect(api.save).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ saveDraft: true, kind: 'QuotaShare', name: 'Unsaved treaty' }),
    );
  });
  it('leaves UMR generation to the backend and guards invalid dates', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    expect(c.request(true)).not.toHaveProperty('umr');
    c.form.patchValue({ inceptionDate: '2027-12-01', expiryDate: '2027-01-01' });
    expect(c.form.invalid).toBe(true);
  });
});
