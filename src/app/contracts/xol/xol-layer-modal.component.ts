import { ContractStyleDirective } from '../shared/contract-style.directive';
import { CommonModule } from '@angular/common';
import { Component, Inject } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { XolDecimal, XolLayer, XOL_REINSTATEMENT_CONDITIONS } from '../../shared/models/xol.model';
import {
  xolDecimalLabel,
  xolPreview,
  xolLayerAmounts,
  xolLoading,
  xolInstallmentAmounts,
} from './xol-preview';
import { XolAmountDirective } from './xol-amount.directive';
import { xolPremiumField, XolPremiumField } from './xol-premium-calculation';
const amount = (value: XolDecimal | null) =>
  new FormControl<XolDecimal | null>(value, [
    Validators.min(0),
    Validators.pattern(/^\d+(\.\d{1,4})?$/),
  ]);
export const installmentForm = (row: {
  sequence: number;
  expectedSettlementDate: string | null;
  amount: XolDecimal | null;
  settlementDate: string | null;
}) =>
  new FormGroup({
    sequence: new FormControl(row.sequence, { nonNullable: true }),
    expectedSettlementDate: new FormControl(row.expectedSettlementDate),
    amount: amount(row.amount),
    settlementDate: new FormControl(row.settlementDate),
  });
export const reinstatementForm = (row: { sequence: number; condition: string }) =>
  new FormGroup({
    sequence: new FormControl(row.sequence, { nonNullable: true }),
    condition: new FormControl(row.condition, {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });
@Component({
  selector: 'app-xol-layer-modal',
  standalone: true,
  imports: [
    ContractStyleDirective,
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    XolAmountDirective,
  ],
  templateUrl: './xol-layer-modal.component.html',
})
export class XolLayerModalComponent {
  readonly conditions = XOL_REINSTATEMENT_CONDITIONS;
  readonly form: ReturnType<typeof this.build>;
  error = '';
  readonly numberLabel = xolDecimalLabel;
  private amountEdits: ('cover' | 'retention' | 'capacity')[] = ['cover', 'retention'];
  loadingManual = false;
  private saved = false;
  private premiumEdits: XolPremiumField[] = [];
  calculatedPremiumField: XolPremiumField | null = null;
  premiumCalculationMessage = '';
  installmentCalculationMessage = '';
  constructor(
    @Inject(MAT_DIALOG_DATA)
    readonly data: {
      layer: XolLayer;
      inception: string | null;
      expiry: string | null;
      currencyDecimalPlaces?: number;
      requiredRetention?: XolDecimal | null;
    },
    readonly dialog: MatDialogRef<XolLayerModalComponent, XolLayer>,
  ) {
    this.form = this.build(data.layer);
    if (data.requiredRetention != null) {
      this.form.controls.retention.setValue(data.requiredRetention);
      this.recalculate('cover');
    }
    this.loadingManual = !!data.layer.loading?.trim();
    const order: XolPremiumField[] = this.loadingManual
      ? ['mdp', 'epi', 'adjustablePremiumRatePct', 'loading']
      : ['loading', 'epi', 'adjustablePremiumRatePct', 'mdp'];
    this.premiumEdits = order
      .filter((key) => data.layer[key] !== null && String(data.layer[key]).trim() !== '')
      .slice(-3);
    this.refreshLoading();
  }
  private build(l: XolLayer) {
    return new FormGroup({
      capacity: amount(l.capacity ?? xolLayerAmounts(l.cover, l.retention, null).capacity),
      cover: new FormControl<XolDecimal | null>(l.cover, [
        Validators.required,
        Validators.min(0.0001),
        Validators.pattern(/^\d+(\.\d{1,4})?$/),
      ]),
      retention: amount(l.retention),
      annualTreatyCapacity: amount(l.annualTreatyCapacity),
      epi: amount(l.epi),
      mdp: amount(l.mdp),
      adjustablePremiumRatePct: new FormControl<XolDecimal | null>(l.adjustablePremiumRatePct, [
        Validators.min(0),
        Validators.max(100),
        Validators.pattern(/^\d+(\.\d{1,8})?$/),
      ]),
      loading: new FormControl(l.loading, [Validators.maxLength(100)]),
      cashLoss: amount(l.cashLoss),
      numberOfInstallments: new FormControl(l.numberOfInstallments, {
        nonNullable: true,
        validators: [Validators.min(0), Validators.max(120), Validators.pattern(/^\d+$/)],
      }),
      numberOfReinstatements: new FormControl(l.numberOfReinstatements, {
        nonNullable: true,
        validators: [Validators.min(0), Validators.max(100), Validators.pattern(/^\d+$/)],
      }),
      installments: new FormArray(l.installments.map(installmentForm)),
      reinstatements: new FormArray(l.reinstatements.map(reinstatementForm)),
    });
  }
  get installments() {
    return this.form.controls.installments;
  }
  get reinstatements() {
    return this.form.controls.reinstatements;
  }
  get preview() {
    const f = this.form.getRawValue();
    return xolPreview(f.cover, f.retention, f.adjustablePremiumRatePct, f.epi);
  }
  recalculate(field: 'cover' | 'retention' | 'capacity') {
    if (this.data.requiredRetention != null) {
      this.form.controls.retention.setValue(this.data.requiredRetention, { emitEvent: false });
      this.amountEdits = ['retention', field === 'capacity' ? 'capacity' : 'cover'];
    } else this.amountEdits = [...this.amountEdits.filter((key) => key !== field), field].slice(-2);
    const f = this.form.getRawValue();
    const values = xolLayerAmounts(
      this.amountEdits.includes('cover') ? f.cover : null,
      this.amountEdits.includes('retention') ? f.retention : null,
      this.amountEdits.includes('capacity') ? f.capacity : null,
    );
    for (const key of ['cover', 'retention', 'capacity'] as const)
      if (!this.amountEdits.includes(key))
        this.form.controls[key].setValue(values[key], { emitEvent: false });
  }
  get calculatedLoading() {
    const f = this.form.getRawValue();
    return xolLoading(f.epi, f.adjustablePremiumRatePct, f.mdp);
  }
  refreshLoading() {
    if (!this.loadingManual)
      this.form.controls.loading.setValue(this.calculatedLoading, { emitEvent: false });
  }
  useCalculatedLoading() {
    this.loadingManual = false;
    this.premiumEdits = ['epi', 'adjustablePremiumRatePct', 'mdp'];
    this.calculatedPremiumField = 'loading';
    this.refreshLoading();
  }
  recalculatePremium(field: XolPremiumField): void {
    this.premiumEdits = [...this.premiumEdits.filter((key) => key !== field), field].slice(-3);
    if (this.premiumEdits.length < 3) {
      if (field === 'mdp') this.allocateInstallments();
      return;
    }
    const target = (['epi', 'mdp', 'adjustablePremiumRatePct', 'loading'] as const).find(
      (key) => !this.premiumEdits.includes(key),
    )!;
    const value = xolPremiumField(this.form.getRawValue(), target);
    this.form.controls[target].setValue(value, { emitEvent: false });
    this.calculatedPremiumField = target;
    this.loadingManual = target !== 'loading';
    this.premiumCalculationMessage =
      value === null
        ? 'The fourth value cannot be determined. Enter three valid values; division requires nonzero inputs.'
        : '';
    if (field === 'mdp' || target === 'mdp') this.allocateInstallments();
  }
  allocateInstallments(): void {
    this.installmentCalculationMessage = '';
    if (this.installments.controls.some((row) => !!row.controls.settlementDate.value)) {
      this.installmentCalculationMessage = 'Existing settled installment amounts are retained.';
      return;
    }
    const amounts = xolInstallmentAmounts(
      this.form.controls.mdp.value,
      this.installments.length,
      this.data.currencyDecimalPlaces ?? 2,
    );
    if (amounts)
      amounts.forEach((value, index) =>
        this.installments.at(index).controls.amount.setValue(value, { emitEvent: false }),
      );
  }
  resize(kind: 'installments' | 'reinstatements'): void {
    const count =
      kind === 'installments'
        ? this.form.controls.numberOfInstallments
        : this.form.controls.numberOfReinstatements;
    if (count.invalid) return;
    if (kind === 'installments') {
      while (this.installments.length > count.value)
        this.installments.removeAt(this.installments.length - 1);
      while (this.installments.length < count.value)
        this.installments.push(
          installmentForm({
            sequence: this.installments.length + 1,
            expectedSettlementDate: null,
            amount: null,
            settlementDate: null,
          }),
        );
      this.allocateInstallments();
    } else {
      while (this.reinstatements.length > count.value)
        this.reinstatements.removeAt(this.reinstatements.length - 1);
      while (this.reinstatements.length < count.value)
        this.reinstatements.push(
          reinstatementForm({ sequence: this.reinstatements.length + 1, condition: '' }),
        );
    }
  }
  save(): void {
    if (this.saved) return;
    this.form.markAllAsTouched();
    this.error = '';
    if (this.data.requiredRetention != null)
      this.recalculate(this.amountEdits.includes('capacity') ? 'capacity' : 'cover');
    const f = this.form.getRawValue();
    if (f.capacity == null || f.capacity === '')
      f.capacity = xolLayerAmounts(f.cover, f.retention, null).capacity;
    const resolved = xolLayerAmounts(f.cover, f.retention, f.capacity);
    if (
      resolved.cover !== null &&
      resolved.retention !== null &&
      xolLayerAmounts(resolved.cover, resolved.retention, null).capacity !== resolved.capacity
    ) {
      this.error = 'Capacity must equal cover plus retention.';
      return;
    }
    if (this.form.invalid || f.retention === null || f.retention === '') {
      this.error =
        'Enter a positive cover, a nonnegative retention and valid amounts, percentages and counts.';
      return;
    }
    if (
      f.installments.length !== f.numberOfInstallments ||
      f.reinstatements.length !== f.numberOfReinstatements
    ) {
      this.error = 'Row counts must match their rows.';
      return;
    }
    if (
      f.installments.some((i) =>
        [i.expectedSettlementDate, i.settlementDate].some(
          (date) =>
            date &&
            ((this.data.inception && date < this.data.inception) ||
              (this.data.expiry && date > this.data.expiry)),
        ),
      )
    ) {
      this.error = 'Installment dates must be within the contract period.';
      return;
    }
    const blank = (value: XolDecimal | null) => (value === '' ? null : value);
    this.saved = true;
    this.dialog.close({
      ...this.data.layer,
      ...f,
      cover: blank(f.cover),
      retention: blank(f.retention),
      annualTreatyCapacity: blank(f.annualTreatyCapacity),
      epi: blank(f.epi),
      mdp: blank(f.mdp),
      cashLoss: blank(f.cashLoss),
      adjustablePremiumRatePct: blank(f.adjustablePremiumRatePct),
      installments: f.installments.map((i) => ({
        ...i,
        amount: blank(i.amount),
        expectedSettlementDate: i.expectedSettlementDate || null,
        settlementDate: i.settlementDate || null,
      })),
    });
  }
}
