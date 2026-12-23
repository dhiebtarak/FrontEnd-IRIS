import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { XolContractResponse, XolDecimal } from '../../shared/models/xol.model';
import { ContractsService } from '../../shared/services/contracts.service';
import { ContractStyleDirective } from '../shared/contract-style.directive';
import { serviceErrorMessages } from '../shared/service-error';
const share = (value: XolDecimal | null) =>
  new FormControl(value, [
    Validators.min(0),
    Validators.max(100),
    Validators.pattern(/^\d+(\.\d{1,8})?$/),
  ]);
@Component({
  standalone: true,
  imports: [ReactiveFormsModule, ContractStyleDirective],
  template: ` <form class="space-y-5 p-6" [formGroup]="form" (ngSubmit)="$event.preventDefault()">
    <h2 contractStyle="heading2">Edit participation</h2>
    <label contractStyle="field"
      >Written share (%)<input
        contractStyle="input"
        inputmode="decimal"
        formControlName="writtenSharePct"
    /></label>
    <label contractStyle="field"
      >Signed share (%)<input
        contractStyle="input"
        inputmode="decimal"
        formControlName="signedSharePct"
    /></label>
    <p contractStyle="hint">
      Participation can be updated before binding. A positive signed share is needed to add
      reinsurers; existing panel shares must remain within it.
    </p>
    @if (error()) {
      <p role="alert" contractStyle="error">{{ error() }}</p>
    }
    <div class="flex justify-end gap-3">
      <button type="button" contractStyle="button" [disabled]="busy()" (click)="ref.close()">
        Cancel
      </button>
      <button
        type="button"
        contractStyle="primary"
        [disabled]="busy() || form.invalid"
        (click)="save()"
      >
        Save participation
      </button>
    </div>
  </form>`,
})
export class XolParticipationDialogComponent {
  readonly contract = inject<XolContractResponse>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<XolParticipationDialogComponent>);
  private readonly api = inject(ContractsService);
  readonly form = new FormGroup({
    writtenSharePct: share(this.contract.details.writtenSharePct),
    signedSharePct: share(this.contract.details.signedSharePct),
  });
  readonly busy = signal(false);
  readonly error = signal('');
  save(): void {
    if (this.busy() || this.form.invalid || !this.contract.canEditParticipation) return;
    const value = this.form.getRawValue();
    this.busy.set(true);
    this.error.set('');
    this.ref.disableClose = true;
    this.api
      .updateXolParticipation(
        this.contract.contractId,
        this.contract.details.version,
        value.writtenSharePct === '' ? null : value.writtenSharePct,
        value.signedSharePct === '' ? null : value.signedSharePct,
      )
      .pipe(
        finalize(() => {
          this.busy.set(false);
          this.ref.disableClose = false;
        }),
      )
      .subscribe({
        next: (result) => this.ref.close(result),
        error: (e) => this.error.set(serviceErrorMessages(e).join('\n')),
      });
  }
}
