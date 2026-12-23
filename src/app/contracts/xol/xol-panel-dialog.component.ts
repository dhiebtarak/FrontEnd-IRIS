import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { CounterpartyAutocompleteComponent } from '../../shared/components/counterparty-autocomplete/counterparty-autocomplete.component';
import { CounterpartyListItem } from '../../shared/models/counterparty.model';
import { XolContractResponse } from '../../shared/models/xol.model';
import { ContractsService } from '../../shared/services/contracts.service';
import { ContractStyleDirective } from '../shared/contract-style.directive';
import { serviceErrorMessages } from '../shared/service-error';
type Panel = XolContractResponse['panels'][number];
@Component({
  standalone: true,
  imports: [FormsModule, CounterpartyAutocompleteComponent, ContractStyleDirective],
  template: `<form class="space-y-4 p-6" (ngSubmit)="save()">
    <h2 contractStyle="heading2">{{ data.panel ? 'Edit reinsurer' : 'Add reinsurer' }}</h2>
    <app-counterparty-autocomplete
      label="Reinsurer"
      [activeOnly]="true"
      [selected]="selected"
      (selectionChange)="selected = $event"
    />
    <label class="block"
      >Written share (%)<input
        contractStyle="input"
        name="written"
        type="number"
        min="0"
        max="100"
        step="any"
        required
        [(ngModel)]="written"
    /></label>
    <label class="block"
      >Signed share (%)<input
        contractStyle="input"
        name="signed"
        type="number"
        min="0"
        max="100"
        step="any"
        required
        [(ngModel)]="signed"
    /></label>
    <label class="block"
      >Brokerage (%)<input
        contractStyle="input"
        name="brokerage"
        type="number"
        min="0"
        max="100"
        step="any"
        required
        [(ngModel)]="brokerage"
    /></label>
    <p contractStyle="hint">Brokerage applies to every layer. Select an active reinsurer.</p>
    @if (error()) {
      <p role="alert" contractStyle="error">{{ error() }}</p>
    }
    <div class="flex justify-end gap-2">
      <button type="button" contractStyle="button" [disabled]="busy()" (click)="ref.close()">
        Cancel
      </button>
      <button type="submit" contractStyle="primary" [disabled]="busy()">Save reinsurer</button>
    </div>
  </form>`,
})
export class XolPanelDialogComponent {
  readonly data = inject<{ contractId: number; panel?: Panel }>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<XolPanelDialogComponent>);
  private readonly api = inject(ContractsService);
  readonly busy = signal(false);
  readonly error = signal('');
  selected: CounterpartyListItem | null = this.data.panel
    ? {
        id: this.data.panel.idCounterparty!,
        name: this.data.panel.name,
        types: ['Reinsurer'],
        legacyClientId: null,
        legacyCompanyCode: null,
        email: null,
        status: 'Active',
        isActive: true,
      }
    : null;
  written =
    this.data.panel?.writtenSharePct == null ? null : Number(this.data.panel.writtenSharePct);
  signed = this.data.panel?.signedSharePct == null ? null : Number(this.data.panel.signedSharePct);
  brokerage = this.data.panel?.brokeragePct == null ? null : Number(this.data.panel.brokeragePct);
  save(): void {
    if (this.busy()) return;
    if (
      !this.selected ||
      this.written == null ||
      this.signed == null ||
      this.brokerage == null ||
      this.written <= 0 ||
      this.written > 100 ||
      this.signed < 0 ||
      this.signed > this.written ||
      this.brokerage < 0 ||
      this.brokerage > 100
    ) {
      this.error.set('Select a reinsurer and enter valid shares and brokerage.');
      return;
    }
    const request = {
      idCounterparty: Number(this.selected.id),
      writtenSharePct: this.written,
      signedSharePct: this.signed,
      brokeragePct: this.brokerage,
      tsi: null,
      deductible: null,
      premiumRatePct: null,
      grossPremium: null,
      premiumReference: this.data.panel?.premiumReference ?? null,
      netPremium: null,
      status: this.data.panel?.status ?? null,
    };
    this.busy.set(true);
    const call = this.data.panel
      ? this.api.updateContractPanel(this.data.contractId, this.data.panel.id, request)
      : this.api.createContractPanel(this.data.contractId, request);
    call.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => this.ref.close(true),
      error: (e) => this.error.set(serviceErrorMessages(e).join('\n')),
    });
  }
}
