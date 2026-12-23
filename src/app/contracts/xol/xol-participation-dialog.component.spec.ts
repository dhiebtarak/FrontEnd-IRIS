import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { ContractsService } from '../../shared/services/contracts.service';
import { XolContractResponse } from '../../shared/models/xol.model';
import { XolParticipationDialogComponent } from './xol-participation-dialog.component';
describe('XOL pre-binding participation', () => {
  let data: XolContractResponse;
  let api: { updateXolParticipation: ReturnType<typeof vi.fn> };
  let ref: { close: ReturnType<typeof vi.fn>; disableClose: boolean };
  beforeEach(() => {
    data = {
      contractId: 30,
      canEditParticipation: true,
      details: { version: 2, writtenSharePct: '3', signedSharePct: null },
    } as XolContractResponse;
    api = { updateXolParticipation: vi.fn() };
    ref = { close: vi.fn(), disableClose: false };
    TestBed.configureTestingModule({
      imports: [XolParticipationDialogComponent],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: ref },
        { provide: ContractsService, useValue: api },
      ],
    });
  });
  it('saves a later signed share once using the current version and preserves input after errors', () => {
    const fixture = TestBed.createComponent(XolParticipationDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.signedSharePct.setValue('2');
    api.updateXolParticipation.mockReturnValue(
      throwError(() => ({ status: 409, error: { message: 'Contract changed' } })),
    );
    c.save();
    expect(c.form.controls.signedSharePct.value).toBe('2');
    expect(c.error()).toContain('Contract changed');
    expect(ref.close).not.toHaveBeenCalled();
    const pending = new Subject<XolContractResponse>();
    api.updateXolParticipation.mockClear();
    api.updateXolParticipation.mockReturnValue(pending);
    c.save();
    c.save();
    expect(api.updateXolParticipation).toHaveBeenCalledExactlyOnceWith(30, 2, '3', '2');
    pending.next(data);
    pending.complete();
    expect(ref.close).toHaveBeenCalledWith(data);
  });
  it('does not submit invalid shares or after binding', () => {
    const fixture = TestBed.createComponent(XolParticipationDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.signedSharePct.setValue('101');
    c.save();
    expect(api.updateXolParticipation).not.toHaveBeenCalled();
    c.form.controls.signedSharePct.setValue('2');
    data.canEditParticipation = false;
    c.save();
    expect(api.updateXolParticipation).not.toHaveBeenCalled();
  });
});
