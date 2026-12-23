import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import {
  XolContractResponse,
  XolAdjustmentCompletion,
  XolDecimal,
} from '../../shared/models/xol.model';
import { ContractsService } from '../../shared/services/contracts.service';
import { ContractStyleDirective } from '../shared/contract-style.directive';
import { serviceErrorMessages } from '../shared/service-error';
import { xolAdjustmentPreview, xolDecimalLabel } from './xol-preview';
import { xolPremiumField } from './xol-premium-calculation';
import { XolAmountDirective } from './xol-amount.directive';
const adjustmentMoney = (required = false) =>
  new FormControl<XolDecimal | null>(null, [
    ...(required ? [Validators.required] : []),
    Validators.min(0),
    Validators.max(99999999999999),
    Validators.pattern(/^\d+(\.\d{1,4})?$/),
  ]);

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, ContractStyleDirective, XolAmountDirective],
  template: `<form class="space-y-5 p-6" [formGroup]="form" (ngSubmit)="$event.preventDefault()">
    <h2 contractStyle="heading2">Apply year-end adjustment</h2>
    <label contractStyle="field"
      >Layer<select contractStyle="input" formControlName="layerId">
        @for (layer of contract.layers; track layer.id) {
          <option [ngValue]="layer.id">Layer {{ layer.number }}</option>
        }
      </select></label
    >
    @if (layer(); as selected) {
      <p contractStyle="hint">{{ contract.currencyCode }} · Amounts at 100% of the layer.</p>
      <label contractStyle="field"
        >EPI<input
          xolAmount
          contractStyle="input"
          formControlName="epi"
          [readOnly]="selected.details.epi != null"
          (amountInput)="calculateMissing()"
      /></label>
      <label contractStyle="field"
        >Adjustable rate (%)<input
          contractStyle="input"
          inputmode="decimal"
          formControlName="adjustableRatePct"
          [readOnly]="selected.details.adjustablePremiumRatePct != null"
          (input)="calculateMissing()"
      /></label>
      <label contractStyle="field"
        >MDP<input
          xolAmount
          contractStyle="input"
          formControlName="mdp"
          [readOnly]="selected.details.mdp != null"
          (amountInput)="calculateMissing()"
      /></label>
      <p contractStyle="hint">
        Existing values are prefilled and read-only. Missing values will also be saved to this layer
        when you apply.
      </p>
      <label contractStyle="field"
        >Achieved premium<input
          contractStyle="input"
          inputmode="decimal"
          xolAmount
          formControlName="achievedPremium"
      /></label>
      <p contractStyle="hint">
        Additional premium = max(0, achieved premium × adjustable rate − MDP). The rate already
        includes loading.
      </p>
      @if (preview().additional !== null) {
        <p role="status">
          Additional premium:
          <strong>{{ contract.currencyCode }} {{ amount(preview().additional) }}</strong>
        </p>
      } @else {
        <p contractStyle="hint">
          The layer needs an adjustable rate and MDP to calculate an adjustment.
        </p>
      }
    }
    @if (error()) {
      <p role="alert" contractStyle="error">{{ error() }}</p>
    }
    <p contractStyle="hint">
      Applying records this result in the layer's history, including zero adjustments.
    </p>
    <div class="flex justify-end gap-3">
      <button contractStyle="button" type="button" [disabled]="busy()" (click)="ref.close()">
        Cancel
      </button>
      <button
        contractStyle="primary"
        type="button"
        [disabled]="busy() || form.invalid || preview().additional === null"
        (click)="save()"
      >
        Apply adjustment
      </button>
    </div>
  </form>`,
})
export class XolAdjustmentDialogComponent {
  readonly contract = inject<XolContractResponse & { initialLayerId?: number }>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<XolAdjustmentDialogComponent>);
  private readonly api = inject(ContractsService);
  readonly form = new FormGroup({
    layerId: new FormControl<number | null>(
      this.contract.initialLayerId ?? this.contract.layers[0]?.id ?? null,
      Validators.required,
    ),
    epi: adjustmentMoney(),
    mdp: adjustmentMoney(true),
    adjustableRatePct: new FormControl<XolDecimal | null>(null, [
      Validators.required,
      Validators.min(0),
      Validators.max(100),
      Validators.pattern(/^\d+(\.\d{1,8})?$/),
    ]),
    achievedPremium: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(0),
        Validators.max(99999999999999),
        Validators.pattern(/^\d+(\.\d{1,4})?$/),
      ],
    }),
  });
  readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly layer = computed(() => this.contract.layers.find((l) => l.id === this.value().layerId));
  readonly preview = computed(() =>
    xolAdjustmentPreview(
      this.value().achievedPremium ?? null,
      this.value().adjustableRatePct ?? null,
      this.value().mdp ?? null,
      this.contract.currencyDecimalPlaces,
    ),
  );
  readonly busy = signal(false);
  readonly error = signal('');
  readonly amount = xolDecimalLabel;
  constructor() {
    this.loadLayer(this.form.controls.layerId.value);
    this.form.controls.layerId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.loadLayer(id));
  }
  private loadLayer(id: number | null): void {
    const details = this.contract.layers.find((layer) => layer.id === id)?.details;
    this.form.patchValue({
      epi: details?.epi ?? null,
      mdp: details?.mdp ?? null,
      adjustableRatePct: details?.adjustablePremiumRatePct ?? null,
      achievedPremium: '',
    });
    this.error.set('');
    this.calculateMissing();
  }
  calculateMissing(): void {
    const value = this.form.getRawValue();
    const details = this.contract.layers.find((layer) => layer.id === value.layerId)?.details;
    if (!details) return;
    const inputs = {
      epi: value.epi,
      mdp: value.mdp,
      adjustablePremiumRatePct: value.adjustableRatePct,
      loading: details.loading,
    };
    const update: Partial<{
      epi: XolDecimal | null;
      mdp: XolDecimal | null;
      adjustableRatePct: XolDecimal | null;
    }> = {};
    for (const [control, source] of [
      ['epi', 'epi'],
      ['mdp', 'mdp'],
      ['adjustableRatePct', 'adjustablePremiumRatePct'],
    ] as const) {
      if (details[source] == null && (value[control] == null || value[control] === '')) {
        const derived = xolPremiumField(inputs, source);
        if (derived !== null) update[control] = derived;
      }
    }
    if (Object.keys(update).length) this.form.patchValue(update);
  }
  save(): void {
    if (this.busy() || !this.contract.canApplyAdjustment) return;
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    if (this.form.invalid || value.layerId === null || this.preview().additional === null) {
      this.error.set('Select a layer with rate and MDP, and enter a valid achieved premium.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.ref.disableClose = true;
    const missing: XolAdjustmentCompletion = {};
    const details = this.layer()!.details;
    if (details.epi == null && value.epi !== null && value.epi !== '') missing.epi = value.epi;
    if (details.mdp == null) missing.mdp = value.mdp;
    if (details.adjustablePremiumRatePct == null)
      missing.adjustableRatePct = value.adjustableRatePct;
    const call = Object.keys(missing).length
      ? this.api.applyXolAdjustment(
          this.contract.contractId,
          value.layerId,
          this.contract.details.version,
          value.achievedPremium,
          missing,
        )
      : this.api.applyXolAdjustment(
          this.contract.contractId,
          value.layerId,
          this.contract.details.version,
          value.achievedPremium,
        );
    call
      .pipe(
        finalize(() => {
          this.busy.set(false);
          this.ref.disableClose = false;
        }),
      )
      .subscribe({
        next: (response) => this.ref.close(response),
        error: (e) => this.error.set(serviceErrorMessages(e).join('\n')),
      });
  }
}
