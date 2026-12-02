import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { ContractsService } from '../../shared/services/contracts.service';
import { ContractPanelItem, UpdateContractPanelRequest } from '../../shared/models/contract.model';
import { CounterpartyListItem } from '../../shared/models/counterparty.model';
import { CounterpartyAutocompleteComponent } from '../../shared/components/counterparty-autocomplete/counterparty-autocomplete.component';
import { ContractStyleDirective } from './contract-style.directive';
/** Editor for the existing contract panel API; treaty calculations remain backend-owned. */
@Component({
  standalone: true,
  imports: [FormsModule, CounterpartyAutocompleteComponent, ContractStyleDirective],
  template: ` <div contractStyle="modal">
    <div contractStyle="toolbar">
      <h2 contractStyle="heading">{{ data.panel ? 'Edit placement' : 'Add reinsurer' }}</h2>
      <button contractStyle="button" (click)="ref.close()" [disabled]="busy()">Close</button>
    </div>
    @if (error()) {
      <p contractStyle="error" role="alert">{{ error() }}</p>
    }
    <form #form="ngForm" (ngSubmit)="save()">
      <app-counterparty-autocomplete
        label="Reinsurer"
        type="Reinsurer"
        [activeOnly]="true"
        [selected]="selected"
        (selectionChange)="select($event)"
      />
      <div contractStyle="grid">
        <label contractStyle="field"
          >Written share %<input
            contractStyle="input"
            required
            type="number"
            min="0.00000001"
            max="100"
            step="any"
            [(ngModel)]="request.writtenSharePct"
            name="written" /></label
        ><label contractStyle="field"
          >Signed share %<input
            contractStyle="input"
            type="number"
            min="0"
            max="100"
            step="any"
            [(ngModel)]="request.signedSharePct"
            name="signed" /></label
        ><label contractStyle="field"
          >Other deductions %<input
            contractStyle="input"
            type="number"
            min="0"
            max="100"
            step="any"
            [(ngModel)]="request.otherDeductionsPercentage"
            name="deductions" /></label
        ><label contractStyle="field"
          >Reinsurance premium reference<input
            contractStyle="input"
            [(ngModel)]="request.premiumReference"
            name="reference"
            maxlength="100"
        /></label>
        @if (data.panel) {
          <label contractStyle="field"
            >Status<select contractStyle="input" [(ngModel)]="request.status" name="status">
              <option value="Draft">Draft</option>
              <option value="NotTakenUp">Not Taken Up</option>
              <option value="Confirmed" disabled>Confirmed (use Confirm action)</option>
            </select></label
          >
        }
      </div>
      <p contractStyle="hint">
        Brokerage IRIS is 2.5%. Amounts are calculated by the backend at 100% treaty level.
      </p>
      <button
        class="mt-5"
        contractStyle="primary"
        [disabled]="busy() || form.invalid || !request.idCounterparty"
      >
        {{ busy() ? 'Saving...' : 'Save placement' }}
      </button>
    </form>
  </div>`,
})
export class ContractPanelDialogComponent {
  readonly data = inject<{ contractId: number; panel?: ContractPanelItem }>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<ContractPanelDialogComponent>);
  private readonly api = inject(ContractsService);
  readonly busy = signal(false);
  readonly error = signal('');
  selected: CounterpartyListItem | null = this.data.panel
    ? ({
        id: this.data.panel.idCounterparty,
        name: this.data.panel.reinsurerName,
        types: ['Reinsurer'],
      } as CounterpartyListItem)
    : null;
  readonly request: UpdateContractPanelRequest = {
    idCounterparty: this.data.panel?.idCounterparty ?? 0,
    writtenSharePct: this.data.panel?.writtenSharePct ?? null,
    signedSharePct: this.data.panel?.signedSharePct ?? null,
    tsi: null,
    deductible: null,
    premiumRatePct: null,
    grossPremium: null,
    brokeragePct: 2.5,
    otherDeductionsPercentage: this.data.panel?.otherDeductionsPercentage ?? null,
    premiumReference: this.data.panel?.premiumReference ?? null,
    netPremium: null,
    status: this.data.panel?.status ?? 'Draft',
  };
  select(c: CounterpartyListItem | null) {
    this.selected = c;
    this.request.idCounterparty = Number(c?.id ?? 0);
  }
  save() {
    if (this.busy()) return;
    this.busy.set(true);
    const call = this.data.panel
      ? this.api.updateContractPanel(this.data.contractId, this.data.panel.idPanel, this.request)
      : this.api.createContractPanel(this.data.contractId, this.request);
    call.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => this.ref.close(true),
      error: (e) =>
        this.error.set(
          [e.error?.message ?? 'Unable to save placement.', ...(e.error?.errors ?? [])].join(' '),
        ),
    });
  }
}
