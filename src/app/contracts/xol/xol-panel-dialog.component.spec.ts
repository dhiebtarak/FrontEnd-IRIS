import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { XolPanelDialogComponent } from './xol-panel-dialog.component';
import { ContractsService } from '../../shared/services/contracts.service';
describe('XOL placement editor', () => {
  const api = { createContractPanel: vi.fn(), updateContractPanel: vi.fn() };
  const ref = { close: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [XolPanelDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { contractId: 41 } },
        { provide: MatDialogRef, useValue: ref },
        { provide: ContractsService, useValue: api },
      ],
    });
  });
  it('requires explicit brokerage, retains inputs on failure and closes after a successful retry', () => {
    const c = TestBed.createComponent(XolPanelDialogComponent).componentInstance;
    c.selected = {
      id: 5,
      name: 'Reinsurer',
      types: ['Reinsurer'],
      isActive: true,
      status: 'Active',
      email: null,
      legacyClientId: null,
      legacyCompanyCode: null,
    };
    c.written = 2;
    c.signed = 1;
    c.save();
    expect(api.createContractPanel).not.toHaveBeenCalled();
    c.brokerage = 10;
    api.createContractPanel.mockReturnValue(
      throwError(() => ({ status: 400, error: { message: 'Inactive reinsurer' } })),
    );
    c.save();
    expect(c.error()).toContain('Inactive');
    expect(c.signed).toBe(1);
    expect(ref.close).not.toHaveBeenCalled();
    api.createContractPanel.mockReturnValue(of({}));
    c.save();
    expect(api.createContractPanel).toHaveBeenLastCalledWith(
      41,
      expect.objectContaining({ brokeragePct: 10, signedSharePct: 1 }),
    );
    expect(ref.close).toHaveBeenCalledWith(true);
  });
});
