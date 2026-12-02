import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ProportionalConfigDialogComponent } from './proportional-config-dialog.component';
import { ProportionalStatementDialogComponent } from './proportional-statement-dialog.component';
import { ProportionalService } from '../../shared/services/proportional.service';
import { PropContract, PropStatement } from '../../shared/models/proportional.model';
const contract = {
  contractId: 2,
  details: { version: 3, shareBasis: 'Signed' },
  umr: 'QS-TEST',
  reserves: [],
  frequency: null,
  profitCommission: null,
  isBackOfficer: true,
} as unknown as PropContract;
const statement = {
  id: 4,
  number: 1,
  status: 'Draft',
  closings: [],
  calculation: null,
  input: null,
} as unknown as PropStatement;
describe('Proportional configuration and statements', () => {
  const api = {
    previewFrequency: vi.fn(() =>
      of([
        {
          number: 1,
          periodStart: '2026-01-01',
          periodEnd: '2026-03-31',
          expectedStatementDate: '2026-04-30',
          expectedSettlementDate: '2026-05-31',
        },
      ]),
    ),
    items: () =>
      of([
        { code: 'Premium', label: 'Premium', side: 'Credit' },
        { code: 'Tax', label: 'Tax', side: 'Debit' },
      ]),
    calculate: vi.fn(),
    statement: vi.fn(),
  };
  const ref = { close: vi.fn() };
  function setup(
    component:
      | typeof ProportionalConfigDialogComponent
      | typeof ProportionalStatementDialogComponent,
    data: unknown,
  ) {
    TestBed.configureTestingModule({
      imports: [component],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: ref },
        { provide: ProportionalService, useValue: api },
      ],
    });
  }
  it('uses backend period preview results', () => {
    setup(ProportionalConfigDialogComponent, { contract, kind: 'frequency' });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    f.detectChanges();
    f.componentInstance.preview();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('2026-04-30');
    expect(api.previewFrequency).toHaveBeenCalledWith(2, expect.objectContaining({ version: 3 }));
  });
  it('clears years when unlimited is selected', () => {
    setup(ProportionalConfigDialogComponent, { contract, kind: 'profit' });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    f.componentInstance.profit.deficitYears = 5;
    f.componentInstance.unlimited(true);
    expect(f.componentInstance.profit.deficitYears).toBeNull();
  });
  it('preserves manual overrides when accepting backend calculated totals', () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.input.entries['Tax'] = '-3';
    c.override('Tax', true);
    expect(c.side({ code: 'Tax', label: 'Tax', side: 'Debit' })).toBe('Credit');
    api.calculate.mockReturnValue(
      of({
        entries: { Premium: '100', Tax: '-3' },
        totalCredit: '103',
        totalDebit: '0',
        balance: '103',
        shareAmount: '20.6',
        pendingRules: [],
      }),
    );
    c.calculate();
    expect(c.input.manualOverrides).toContain('Tax');
    expect(c.calculation()?.shareAmount).toBe('20.6');
    expect(c.request(false)).toEqual(
      expect.objectContaining({ version: 3, saveDraft: false, manualOverrides: ['Tax'] }),
    );
  });
  it('keeps submitted statements read-only', () => {
    setup(ProportionalStatementDialogComponent, {
      contract,
      statement: { ...statement, status: 'Submitted' },
    });
    const c = TestBed.createComponent(ProportionalStatementDialogComponent).componentInstance;
    expect(c.editable).toBe(false);
  });
});
