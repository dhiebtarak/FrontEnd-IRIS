import { XolLayerModalComponent } from './xol-layer-modal.component';
import { emptyXolLayer } from '../../shared/models/xol.model';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TestBed } from '@angular/core/testing';
describe('XOL layer modal', () => {
  let c: XolLayerModalComponent;
  const close = vi.fn();
  beforeEach(() => {
    close.mockClear();
    c = new XolLayerModalComponent(
      { layer: emptyXolLayer(), inception: '2026-01-01', expiry: '2026-12-31' },
      { close } as unknown as MatDialogRef<XolLayerModalComponent>,
    );
  });
  it('generates and edits installment and reinstatement rows while retaining entered rows', () => {
    c.form.controls.numberOfInstallments.setValue(2);
    c.resize('installments');
    c.installments.at(0).controls.amount.setValue('123.4500');
    c.form.controls.numberOfInstallments.setValue(3);
    c.resize('installments');
    expect(c.installments.at(0).controls.amount.value).toBe('123.4500');
    c.form.controls.numberOfReinstatements.setValue(2);
    c.resize('reinstatements');
    expect(c.reinstatements.length).toBe(2);
  });
  it('derives a missing cover from capacity and retention and preserves a manual loading', () => {
    c.form.controls.retention.setValue('1000000');
    c.recalculate('retention');
    c.form.controls.capacity.setValue('5000000');
    c.recalculate('capacity');
    expect(c.form.controls.cover.value).toBe('4000000');
    c.form.patchValue({ epi: '2000000', adjustablePremiumRatePct: '6', mdp: '96000' });
    c.refreshLoading();
    expect(c.form.controls.loading.value).toBe('80/100');
    c.loadingManual = true;
    c.form.controls.loading.setValue('75/100');
    c.form.controls.mdp.setValue('100000');
    c.refreshLoading();
    expect(c.form.controls.loading.value).toBe('75/100');
  });
  it('supports add/edit, calculates live previews and rejects dates outside the period', () => {
    c.form.patchValue({
      cover: '4000000',
      retention: '1000000',
      epi: '2000000',
      adjustablePremiumRatePct: '5.26',
    });
    expect(c.preview.rolPct).toBe('2.63000000');
    c.form.controls.numberOfInstallments.setValue(1);
    c.resize('installments');
    c.installments.at(0).controls.expectedSettlementDate.setValue('2027-01-01');
    c.save();
    expect(close).not.toHaveBeenCalled();
    c.installments.at(0).controls.expectedSettlementDate.setValue('2026-03-01');
    c.save();
    expect(close).toHaveBeenCalledWith(
      expect.objectContaining({ cover: '4000000', retention: '1000000' }),
    );
  });
  it('rejects negative amounts, invalid percentage and a missing retention', () => {
    c.form.patchValue({ cover: '10', retention: null, adjustablePremiumRatePct: '101' });
    c.save();
    expect(close).not.toHaveBeenCalled();
    c.form.patchValue({ retention: '0', adjustablePremiumRatePct: '5', mdp: '-1' });
    expect(c.form.invalid).toBe(true);
  });
  it('fixes later-layer retention to the previous capacity while cover/capacity stay editable', () => {
    const close = vi.fn();
    const later = new XolLayerModalComponent(
      {
        layer: { ...emptyXolLayer(), cover: '3000000', retention: '0' },
        inception: null,
        expiry: null,
        requiredRetention: '5000000',
      },
      { close } as unknown as MatDialogRef<XolLayerModalComponent>,
    );
    expect(later.form.controls.retention.value).toBe('5000000');
    expect(later.form.controls.capacity.value).toBe('8000000');
    later.form.controls.capacity.setValue('9000000');
    later.recalculate('capacity');
    expect(later.form.controls.cover.value).toBe('4000000');
    later.form.controls.retention.setValue('0');
    later.save();
    expect(close).toHaveBeenCalledWith(
      expect.objectContaining({ cover: '4000000', retention: '5000000', capacity: '9000000' }),
    );
  });
  it('automatically fills installment amounts on count and MDP changes without changing settled rows', () => {
    c.form.controls.mdp.setValue('100');
    c.form.controls.numberOfInstallments.setValue(3);
    c.resize('installments');
    expect(c.installments.getRawValue().map((row) => row.amount)).toEqual([
      '33.33',
      '33.33',
      '33.34',
    ]);
    c.form.controls.mdp.setValue('200');
    c.recalculatePremium('mdp');
    expect(c.installments.getRawValue().map((row) => row.amount)).toEqual([
      '66.66',
      '66.67',
      '66.67',
    ]);
    c.installments.at(0).controls.settlementDate.setValue('2026-03-01');
    c.form.controls.mdp.setValue('300');
    c.allocateInstallments();
    expect(c.installments.at(0).controls.amount.value).toBe('66.66');
    expect(c.installmentCalculationMessage).toContain('retained');
  });
});

describe('XOL layer save boundary', () => {
  it('keeps implicit form submission local until Save layer is explicitly pressed', async () => {
    const original = { ...emptyXolLayer(), cover: '1000', retention: '100' };
    const close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [XolLayerModalComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { layer: original, inception: null, expiry: null } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(XolLayerModalComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.mdp.setValue('500');
    // Browsers implicitly submit a form when Enter is pressed in a text input.
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(close).not.toHaveBeenCalled();
    expect(original.mdp).toBeNull();
    const save = [...fixture.nativeElement.querySelectorAll('button')].find(
      (button: any) => button.textContent.trim() === 'Save layer',
    ) as HTMLButtonElement;
    save.click();
    expect(close).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ mdp: '500' }));
    expect(original.mdp).toBeNull();
  });
});

describe('XOL four-way premium entry', () => {
  it.each([
    [
      [
        ['epi', '2000000'],
        ['adjustablePremiumRatePct', '6'],
        ['loading', '80/100'],
      ],
      'mdp',
      '96000',
    ],
    [
      [
        ['mdp', '96000'],
        ['adjustablePremiumRatePct', '6'],
        ['loading', '80/100'],
      ],
      'epi',
      '2000000',
    ],
    [
      [
        ['epi', '2000000'],
        ['mdp', '96000'],
        ['loading', '80/100'],
      ],
      'adjustablePremiumRatePct',
      '6',
    ],
    [
      [
        ['epi', '2000000'],
        ['adjustablePremiumRatePct', '6'],
        ['mdp', '96000'],
      ],
      'loading',
      '80/100',
    ],
  ])(
    'calculates the fourth field after three real input events (%s)',
    async (entries, target, expected) => {
      await TestBed.configureTestingModule({
        imports: [XolLayerModalComponent],
        providers: [
          {
            provide: MAT_DIALOG_DATA,
            useValue: { layer: emptyXolLayer(), inception: null, expiry: null },
          },
          { provide: MatDialogRef, useValue: { close: vi.fn() } },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(XolLayerModalComponent);
      fixture.detectChanges();
      for (const [name, value] of entries as string[][]) {
        const input = fixture.nativeElement.querySelector(
          `[formControlName="${name}"]`,
        ) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        fixture.detectChanges();
      }
      expect(fixture.componentInstance.form.get(String(target))!.value).toBe(expected);
    },
  );
});
