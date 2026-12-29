import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { ContractPanelDialogComponent } from './contract-panel-dialog.component';
import { ProportionalService } from '../../shared/services/proportional.service';
import { ContractsService } from '../../shared/services/contracts.service';

describe('Treaty reinsurer share preview', () => {
  const api = { previewPanel: vi.fn() };
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [ContractPanelDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { contractId: 9, currencyCode: 'TND' } },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: ProportionalService, useValue: api },
        { provide: ContractsService, useValue: {} },
      ],
    }),
  );
  it('shows backend share amounts rather than the full treaty amounts', async () => {
    api.previewPanel.mockReturnValue(
      of({
        shareBasis: 'Signed',
        sharePct: '5',
        epi: '100000',
        financials: {
          capacity: '250000',
          retentionAmount: '25000',
          cessionAmount: '225000',
          netPremium: '63000',
        },
        otherDeductions: '2000',
      }),
    );
    const f = TestBed.createComponent(ContractPanelDialogComponent);
    f.componentInstance.request.signedSharePct = 5;
    f.componentInstance.request.writtenSharePct = 20;
    f.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 300));
    f.detectChanges();
    expect(api.previewPanel).toHaveBeenLastCalledWith(
      9,
      expect.objectContaining({ signedSharePct: 5, writtenSharePct: 20 }),
    );
    const card = f.nativeElement.querySelector('[aria-label="Reinsurer share amounts"]');
    expect(card.textContent).toContain('TND 100,000.000');
    expect(card.textContent).toContain('TND 250,000.000');
    expect(card.textContent).toContain('Treaty capacity (5%)');
    expect(card.textContent).not.toContain('Net premium');
    expect(card.textContent).not.toContain('TND 63,000.000');
    expect(card.textContent).not.toContain('Commission amount');
    expect(card.textContent).not.toContain('Brokerage IRIS');
  });
  it('hides premium reference while preserving an existing value when editing placement', () => {
    const update = vi.fn(() => of({}));
    TestBed.overrideProvider(ContractsService, { useValue: { updateContractPanel: update } });
    TestBed.overrideProvider(MAT_DIALOG_DATA, {
      useValue: {
        contractId: 9,
        panel: {
          idPanel: 7,
          idCounterparty: 2,
          reinsurerName: 'AMI',
          premiumReference: 'HISTORICAL-REF',
          brokeragePct: 5,
        },
      },
    });
    api.previewPanel.mockReturnValue(of(null));
    const f = TestBed.createComponent(ContractPanelDialogComponent);
    f.detectChanges();
    expect(f.nativeElement.textContent).not.toContain('premium reference');
    expect(f.nativeElement.querySelector('[name="reference"]')).toBeNull();
    f.componentInstance.save();
    expect(update).toHaveBeenCalledWith(
      9,
      7,
      expect.objectContaining({ premiumReference: 'HISTORICAL-REF' }),
    );
  });
  it('shows a failed preview instead of silently hiding the amounts', async () => {
    api.previewPanel.mockReturnValue(
      throwError(() => ({ error: { message: 'Select a valid signed share' } })),
    );
    const f = TestBed.createComponent(ContractPanelDialogComponent);
    f.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 300));
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Select a valid signed share',
    );
  });
});
