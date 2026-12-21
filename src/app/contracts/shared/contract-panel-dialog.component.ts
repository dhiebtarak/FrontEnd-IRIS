import { serviceErrorMessage } from './service-error';
import { DecimalPipe } from '@angular/common';
import { ProportionalService } from '../../shared/services/proportional.service';
import { PropPanelOverview } from '../../shared/models/proportional.model';
import { formatContractNumber } from './contract-number';
import { DestroyRef, OnInit } from '@angular/core';
import { Subject, debounceTime, switchMap, catchError, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ContractNumberDirective } from './contract-number.directive';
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
  imports: [
    DecimalPipe,
    FormsModule,
    CounterpartyAutocompleteComponent,
    ContractStyleDirective,
    ContractNumberDirective,
  ],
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
            irisNumber
            inputmode="decimal"
            min="0.00000001"
            max="100"
            step="any"
            [(ngModel)]="request.writtenSharePct"
            (ngModelChange)="previewChanges.next()"
            name="written" /></label
        ><label contractStyle="field"
          >Signed share %<input
            contractStyle="input"
            irisNumber
            inputmode="decimal"
            min="0"
            max="100"
            step="any"
            [(ngModel)]="request.signedSharePct"
            (ngModelChange)="previewChanges.next()"
            name="signed" /></label
        ><label contractStyle="field"
          >Other deductions %<input
            contractStyle="input"
            irisNumber
            inputmode="decimal"
            min="0"
            max="100"
            step="any"
            [(ngModel)]="request.otherDeductionsPercentage"
            (ngModelChange)="previewChanges.next()"
            name="deductions"
        /></label>
        <label contractStyle="field"
          >Brokerage IRIS %<input
            contractStyle="input"
            irisNumber
            inputmode="decimal"
            required
            min="0"
            max="100"
            step="any"
            [(ngModel)]="request.brokeragePct"
            (ngModelChange)="previewChanges.next()"
            name="brokerage"
            placeholder="Enter brokerage percentage"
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
      @if (previewError()) {
        <p contractStyle="error" role="alert">{{ previewError() }}</p>
      }
      @if (preview(); as values) {
        <section class="mt-5 rounded-2xl bg-iris-bg p-5" aria-label="Reinsurer share amounts">
          <p class="font-semibold">
            {{ values.shareBasis }} share of the full treaty: {{ format(values.sharePct) }}%
          </p>
          <dl contractStyle="info" class="mt-3">
            <div>
              <dt contractStyle="label">
                Treaty capacity ({{ values.sharePct | number: '1.0-8' }}%)
              </dt>
              <dd>{{ amount(values.financials.capacity) }}</dd>
            </div>
            <div>
              <dt contractStyle="label">EPI</dt>
              <dd>{{ amount(values.epi) }}</dd>
            </div>
            <div>
              <dt contractStyle="label">Retention amount</dt>
              <dd>{{ amount(values.financials.retentionAmount) }}</dd>
            </div>
            <div>
              <dt contractStyle="label">Cession amount</dt>
              <dd>{{ amount(values.financials.cessionAmount) }}</dd>
            </div>
            <div>
              <dt contractStyle="label">Other deductions</dt>
              <dd>{{ amount(values.otherDeductions) }}</dd>
            </div>
          </dl>
        </section>
      }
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
export class ContractPanelDialogComponent implements OnInit {
  private readonly proportional = inject(ProportionalService);
  private readonly destroy = inject(DestroyRef);
  readonly previewChanges = new Subject<void>();
  readonly preview = signal<PropPanelOverview | null>(null);
  readonly previewError = signal('');
  amount(value: string | number | null | undefined) {
    const formatted = formatContractNumber(value);
    return formatted
      ? [this.data.currencyCode, formatted].filter(Boolean).join(' ')
      : 'Not provided';
  }
  readonly format = formatContractNumber;
  ngOnInit() {
    this.previewChanges
      .pipe(
        debounceTime(250),
        switchMap(() =>
          this.proportional.previewPanel(this.data.contractId, this.request).pipe(
            catchError((error) => {
              this.previewError.set(
                serviceErrorMessage(error, 'Unable to calculate reinsurer share amounts.'),
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((value) => {
        this.preview.set(value);
        if (value) this.previewError.set('');
      });
    this.previewChanges.next();
  }
  readonly data = inject<{ contractId: number; panel?: ContractPanelItem; currencyCode?: string }>(
    MAT_DIALOG_DATA,
  );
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
    brokeragePct: this.data.panel?.brokeragePct ?? null,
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
