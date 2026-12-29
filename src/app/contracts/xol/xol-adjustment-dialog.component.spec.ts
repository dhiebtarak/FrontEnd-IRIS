import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { XolAdjustmentDialogComponent } from './xol-adjustment-dialog.component';
import { XolAdjustmentTableComponent } from './xol-adjustment-table.component';
import { ContractsService } from '../../shared/services/contracts.service';
import { emptyXolLayer, XolContractResponse } from '../../shared/models/xol.model';
describe('XOL year-end adjustment entry', () => {
  let data: XolContractResponse;
  let api: { applyXolAdjustment: ReturnType<typeof vi.fn> };
  let ref: { close: ReturnType<typeof vi.fn>; disableClose: boolean };
  beforeEach(() => {
    data = {
      contractId: 30,
      status: 'Bound',
      canApplyAdjustment: true,
      currencyCode: 'TND',
      currencyDecimalPlaces: 3,
      details: { version: 4 },
      layers: [
        {
          id: 10,
          number: 1,
          details: {
            ...emptyXolLayer(),
            id: 10,
            epi: '2000000',
            mdp: '96000',
            adjustablePremiumRatePct: '5.26',
            loading: '80/100',
          },
        },
      ],
    } as XolContractResponse;
    api = { applyXolAdjustment: vi.fn() };
    ref = { close: vi.fn(), disableClose: false };
    TestBed.configureTestingModule({
      imports: [XolAdjustmentDialogComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: ref },
        { provide: ContractsService, useValue: api },
      ],
    });
  });
  it('previews the confirmed amount without double-loading and applies once using the contract version', () => {
    const fixture = TestBed.createComponent(XolAdjustmentDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.achievedPremium.setValue('2150000');
    fixture.detectChanges();
    expect(c.preview().additional).toBe('17090.00000000');
    expect(fixture.nativeElement.textContent).toContain('17 090');
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(api.applyXolAdjustment).not.toHaveBeenCalled();
    const pending = new Subject<XolContractResponse>();
    api.applyXolAdjustment.mockReturnValue(pending);
    c.save();
    c.save();
    expect(api.applyXolAdjustment).toHaveBeenCalledExactlyOnceWith(30, 10, 4, '2150000');
    expect(ref.disableClose).toBe(true);
    const result = { ...data, details: { ...data.details, version: 5 } };
    pending.next(result);
    pending.complete();
    expect(ref.close).toHaveBeenCalledExactlyOnceWith(result);
  });
  it('records zero results and preserves entered values on a stale-version error', () => {
    const fixture = TestBed.createComponent(XolAdjustmentDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.achievedPremium.setValue('1000000');
    expect(c.preview().additional).toBe('0.00000000');
    api.applyXolAdjustment.mockReturnValue(
      throwError(() => ({
        status: 409,
        error: { message: 'Contract changed. Reload before retrying.' },
      })),
    );
    c.save();
    expect(c.error()).toContain('Contract changed');
    expect(c.form.controls.achievedPremium.value).toBe('1000000');
    expect(ref.close).not.toHaveBeenCalled();
    expect(c.busy()).toBe(false);
    expect(ref.disableClose).toBe(false);
    api.applyXolAdjustment.mockReturnValue(of(data));
    c.save();
    expect(ref.close).toHaveBeenCalledWith(data);
  });
  it('does not submit invalid inputs or a view without adjustment permission', () => {
    const fixture = TestBed.createComponent(XolAdjustmentDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.achievedPremium.setValue('-1');
    c.save();
    expect(api.applyXolAdjustment).not.toHaveBeenCalled();
    c.form.controls.achievedPremium.setValue('1.00001');
    c.save();
    expect(api.applyXolAdjustment).not.toHaveBeenCalled();
    c.form.controls.achievedPremium.setValue('2150000');
    data.canApplyAdjustment = false;
    c.save();
    expect(api.applyXolAdjustment).not.toHaveBeenCalled();
  });
  it('cancels without a request or mutating contract inputs', () => {
    const fixture = TestBed.createComponent(XolAdjustmentDialogComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.achievedPremium.setValue('2150000');
    (
      [...fixture.nativeElement.querySelectorAll('button')].find(
        (b: any) => b.textContent.trim() === 'Cancel',
      ) as HTMLButtonElement
    ).click();
    expect(api.applyXolAdjustment).not.toHaveBeenCalled();
    expect(data.layers[0].details.mdp).toBe('96000');
    expect(ref.close).toHaveBeenCalledWith();
  });
  it('allows only missing terms to be entered and sends them with the adjustment', () => {
    data.layers[0].details.epi = null;
    data.layers[0].details.mdp = null;
    data.layers[0].details.adjustablePremiumRatePct = null;
    data.layers[0].details.loading = null;
    const fixture = TestBed.createComponent(XolAdjustmentDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(
      (fixture.nativeElement.querySelector('[formControlName="mdp"]') as HTMLInputElement).readOnly,
    ).toBe(false);
    c.form.patchValue({
      epi: '2000000',
      mdp: '96000',
      adjustableRatePct: '5.26',
      achievedPremium: '2150000',
    });
    expect(c.preview().additional).toBe('17090.00000000');
    api.applyXolAdjustment.mockReturnValue(of(data));
    c.save();
    expect(api.applyXolAdjustment).toHaveBeenCalledExactlyOnceWith(30, 10, 4, '2150000', {
      epi: '2000000',
      mdp: '96000',
      adjustableRatePct: '5.26',
    });
    expect(data.layers[0].details.mdp).toBeNull();
  });
  it('prefills the selected layer and derives missing information without editing populated terms', () => {
    const second = {
      ...data.layers[0],
      id: 20,
      number: 2,
      details: {
        ...data.layers[0].details,
        id: 20,
        epi: '2000000',
        mdp: null,
        adjustablePremiumRatePct: '6',
        loading: '80/100',
      },
    };
    data.layers.push(second);
    (data as XolContractResponse & { initialLayerId?: number }).initialLayerId = 20;
    const fixture = TestBed.createComponent(XolAdjustmentDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(c.form.controls.layerId.value).toBe(20);
    expect(c.form.controls.mdp.value).toBe('96000');
    expect(
      (fixture.nativeElement.querySelector('[formControlName="epi"]') as HTMLInputElement).readOnly,
    ).toBe(true);
    c.form.controls.achievedPremium.setValue('2150000');
    c.form.controls.layerId.setValue(10);
    fixture.detectChanges();
    expect(c.form.controls.achievedPremium.value).toBe('');
    expect(c.form.controls.adjustableRatePct.value).toBe('5.26');
    expect(c.form.controls.mdp.value).toBe('96000');
  });
});
describe('XOL year-end history', () => {
  it('shows zero adjustments and persisted snapshot amounts', () => {
    TestBed.configureTestingModule({ imports: [XolAdjustmentTableComponent] });
    const fixture = TestBed.createComponent(XolAdjustmentTableComponent);
    fixture.componentRef.setInput('adjustments', [
      {
        id: 1,
        createdAt: '2026-12-22T12:00:00Z',
        currencyCode: 'TND',
        epi: '2000000',
        achievedPremium: '1000000',
        adjustableRatePct: '5.26',
        mdp: '96000',
        grossAdjustedPremium: '52600',
        additionalPremium: '0',
      },
    ]);
    fixture.detectChanges();
    const cells = [...fixture.nativeElement.querySelectorAll('tbody td')].map((cell: any) =>
      cell.textContent.trim(),
    );
    expect(cells).toEqual([
      '22/12/2026 12:00',
      'TND',
      '2 000 000',
      '1 000 000',
      '5.26%',
      '96 000',
      '52 600',
      '0',
    ]);
  });
});
