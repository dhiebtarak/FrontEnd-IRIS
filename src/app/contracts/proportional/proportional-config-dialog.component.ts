import { serviceErrorMessage } from '../shared/service-error';
import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import {
  PropContract,
  PropFrequency,
  PropPeriod,
  PropProfit,
  PropReserve,
} from '../../shared/models/proportional.model';
import { ProportionalService } from '../../shared/services/proportional.service';
import { ContractStyleDirective } from '../shared/contract-style.directive';
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, ContractStyleDirective],
  template: ` <div contractStyle="modal">
    <div contractStyle="toolbar">
      <h2 contractStyle="heading">
        {{
          data.kind === 'frequency'
            ? 'Statement frequency'
            : data.kind === 'reserves'
              ? 'Reserves'
              : 'Profit commission'
        }}
      </h2>
      <button contractStyle="button" (click)="ref.close()" [disabled]="busy()">Close</button>
    </div>
    @if (error()) {
      <p contractStyle="error" role="alert">{{ error() }}</p>
    }
    <form #config="ngForm" (ngSubmit)="save()">
      @if (data.kind === 'frequency') {
        <div contractStyle="grid">
          <label contractStyle="field"
            >Frequency<select
              contractStyle="input"
              [(ngModel)]="frequency.frequency"
              name="frequency"
            >
              <option value="Quarterly">Quarterly</option>
              <option value="HalfYearly">Half yearly</option>
            </select></label
          >
          <label contractStyle="field"
            >Statement delay<input
              contractStyle="input"
              type="number"
              required
              min="0"
              max="1200"
              step="1"
              [(ngModel)]="frequency.statementDelay"
              name="statementDelay" /></label
          ><label contractStyle="field"
            >Statement delay unit<select
              contractStyle="input"
              [(ngModel)]="frequency.statementDelayUnit"
              name="statementDelayUnit"
            >
              @for (unit of units; track unit) {
                <option>{{ unit }}</option>
              }
            </select></label
          >
          <label contractStyle="field"
            >Settlement delay<input
              contractStyle="input"
              type="number"
              required
              min="0"
              max="1200"
              step="1"
              [(ngModel)]="frequency.settlementDelay"
              name="settlementDelay" /></label
          ><label contractStyle="field"
            >Settlement delay unit<select
              contractStyle="input"
              [(ngModel)]="frequency.settlementDelayUnit"
              name="settlementDelayUnit"
            >
              @for (unit of units; track unit) {
                <option>{{ unit }}</option>
              }
            </select></label
          >
        </div>
        <button
          type="button"
          class="mt-5"
          contractStyle="button"
          (click)="preview()"
          [disabled]="busy() || config.invalid"
        >
          Preview dates
        </button>
        @if (periods().length) {
          <div contractStyle="scroll" class="mt-5">
            <table contractStyle="table">
              <thead>
                <tr>
                  <th contractStyle="th">Period</th>
                  <th contractStyle="th">Expected statement</th>
                  <th contractStyle="th">Expected settlement</th>
                </tr>
              </thead>
              <tbody>
                @for (p of periods(); track p.number) {
                  <tr>
                    <td contractStyle="td">{{ p.periodStart }} - {{ p.periodEnd }}</td>
                    <td contractStyle="td">{{ p.expectedStatementDate }}</td>
                    <td contractStyle="td">{{ p.expectedSettlementDate }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      } @else if (data.kind === 'reserves') {
        @for (r of reserves; track r.kind) {
          <section class="mt-5">
            <h3 class="font-bold text-xl">{{ r.kind }} reserve</h3>
            <div contractStyle="grid">
              <label contractStyle="field"
                >Reserve rate %<input
                  contractStyle="input"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  [(ngModel)]="r.ratePct"
                  [name]="r.kind + 'rate'" /></label
              ><label contractStyle="field"
                >Release timing<select
                  contractStyle="input"
                  [(ngModel)]="r.releaseTiming"
                  [name]="r.kind + 'timing'"
                >
                  <option value="NextStatement">Next statement</option>
                  <option value="SamePeriodNextYear">Same period next year</option>
                </select></label
              ><label contractStyle="field"
                >Annual interest %<input
                  contractStyle="input"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  [(ngModel)]="r.interestPct"
                  [name]="r.kind + 'interest'" /></label
              ><label contractStyle="field"
                >Tax on interest %<input
                  contractStyle="input"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  [(ngModel)]="r.taxPct"
                  [name]="r.kind + 'tax'"
              /></label>
            </div>
            @if (r.kind === 'Claim') {
              <button type="button" contractStyle="button" (click)="r.ratePct = 100">100%</button>
            }
          </section>
        }
      } @else {
        <div contractStyle="grid">
          <label contractStyle="field"
            >Profit commission %<input
              contractStyle="input"
              type="number"
              required
              min="0"
              max="100"
              step="any"
              [(ngModel)]="profit.ratePct"
              name="pc" /></label
          ><label contractStyle="field"
            >Management expenses %<input
              contractStyle="input"
              type="number"
              required
              min="0"
              max="100"
              step="any"
              [(ngModel)]="profit.managementExpensePct"
              name="management" /></label
          ><label contractStyle="field"
            >Maximum loss ratio %<input
              contractStyle="input"
              type="number"
              required
              min="0"
              step="any"
              [(ngModel)]="profit.maximumLossRatioPct"
              name="lossRatio" /></label
          ><label contractStyle="field"
            >Calculation period (months)<input
              contractStyle="input"
              type="number"
              required
              min="1"
              max="1200"
              [(ngModel)]="profit.calculationPeriodMonths"
              name="months" /></label
          ><label contractStyle="field"
            >Deficit carry-forward years<input
              contractStyle="input"
              type="number"
              [required]="!profit.unlimited"
              [disabled]="profit.unlimited"
              min="1"
              max="100"
              [(ngModel)]="profit.deficitYears"
              (ngModelChange)="profit.unlimited = false"
              name="years" /></label
          ><label class="flex items-center gap-2"
            ><input
              type="checkbox"
              [(ngModel)]="profit.unlimited"
              (ngModelChange)="unlimited($event)"
              name="unlimited"
            />Unlimited carry-forward</label
          >
        </div>
      }
      <button
        type="submit"
        class="mt-6"
        contractStyle="primary"
        [disabled]="busy() || config.invalid"
      >
        {{ busy() ? 'Saving...' : 'Save configuration' }}
      </button>
    </form>
  </div>`,
})
export class ProportionalConfigDialogComponent {
  readonly data = inject<{ contract: PropContract; kind: 'frequency' | 'reserves' | 'profit' }>(
    MAT_DIALOG_DATA,
  );
  readonly ref = inject(MatDialogRef<ProportionalConfigDialogComponent>);
  private readonly api = inject(ProportionalService);
  readonly units = ['Months', 'Weeks', 'Days'];
  readonly busy = signal(false);
  readonly error = signal('');
  readonly periods = signal<PropPeriod[]>([]);
  readonly frequency: PropFrequency = {
    ...(this.data.contract.frequency ?? {
      frequency: 'Quarterly',
      statementDelayUnit: 'Months',
      statementDelay: 0,
      settlementDelayUnit: 'Months',
      settlementDelay: 0,
    }),
    version: this.data.contract.details.version,
  };
  readonly reserves: PropReserve[] = (['Premium', 'Claim'] as const).map((kind) => ({
    ...this.data.contract.reserves.find((r) => r.kind === kind),
    kind,
    ratePct: this.data.contract.reserves.find((r) => r.kind === kind)?.ratePct ?? null,
    releaseTiming:
      this.data.contract.reserves.find((r) => r.kind === kind)?.releaseTiming ?? 'NextStatement',
    interestPct: this.data.contract.reserves.find((r) => r.kind === kind)?.interestPct ?? null,
    taxPct: this.data.contract.reserves.find((r) => r.kind === kind)?.taxPct ?? null,
  }));
  readonly profit: PropProfit = {
    ...(this.data.contract.profitCommission ?? {
      ratePct: null,
      managementExpensePct: null,
      maximumLossRatioPct: null,
      calculationPeriodMonths: 12,
      deficitYears: null,
      unlimited: false,
    }),
    version: this.data.contract.details.version,
  };
  unlimited(value: boolean) {
    if (value) this.profit.deficitYears = null;
  }
  fail(error: unknown) {
    this.error.set(
      serviceErrorMessage(error, 'The request failed. Your entered information is preserved.'),
    );
  }
  preview() {
    this.busy.set(true);
    this.api
      .previewFrequency(this.data.contract.contractId, this.frequency)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (r) => this.periods.set(r), error: (e) => this.fail(e) });
  }
  save() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const id = this.data.contract.contractId;
    const request =
      this.data.kind === 'frequency'
        ? this.api.frequency(id, this.frequency)
        : this.data.kind === 'reserves'
          ? this.api.reserves(id, this.data.contract.details.version, this.reserves)
          : this.api.profit(id, this.profit);
    request
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (r) => this.ref.close(r), error: (e) => this.fail(e) });
  }
}
