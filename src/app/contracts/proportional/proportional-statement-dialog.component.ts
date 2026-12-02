import { serviceErrorMessage } from '../shared/service-error';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import {
  PropContract,
  PropStatement,
  PropStatementInput,
  PropStatementItem,
  PropCalculation,
} from '../../shared/models/proportional.model';
import { ProportionalService } from '../../shared/services/proportional.service';
import { ContractStyleDirective } from '../shared/contract-style.directive';
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, ContractStyleDirective],
  template: ` <div contractStyle="modal">
    <div contractStyle="toolbar">
      <div>
        <p contractStyle="eyebrow">{{ contract.umr }} / {{ contract.cedentName }}</p>
        <h2 contractStyle="heading">Statement {{ statement.number }}</h2>
      </div>
      <button contractStyle="button" (click)="close()" [disabled]="busy()">Close</button>
    </div>
    <p contractStyle="hint">
      {{ statement.periodStart }} - {{ statement.periodEnd }} /
      {{ contract.frequency?.frequency }} / UY {{ contract.details.inceptionDate?.slice(0, 4) }} /
      {{ contract.currencyCode }} / {{ statement.status }}
    </p>
    <p contractStyle="hint">Expected settlement: {{ statement.expectedSettlementDate }}</p>
    @if (error()) {
      <p contractStyle="error" role="alert">{{ error() }}</p>
    }
    <form #editor="ngForm" (ngSubmit)="save(false)">
      <fieldset [disabled]="!editable || busy()">
        <div contractStyle="grid">
          <label contractStyle="field"
            >Receiving date<input
              contractStyle="input"
              type="date"
              [(ngModel)]="input.receivingDate"
              name="received" /></label
          ><label contractStyle="field"
            >Reserve event date (if known)<input
              contractStyle="input"
              type="date"
              [(ngModel)]="input.reserveEventDate"
              name="event"
          /></label>
        </div>
        <label class="my-5 flex items-center gap-2"
          ><input
            type="checkbox"
            [(ngModel)]="input.isAt100Percent"
            name="at100"
            (ngModelChange)="calculation.set(null)"
          />Amounts entered at 100% treaty level</label
        >
        <p contractStyle="hint">
          When checked, the backend applies the configured
          {{ contract.details.shareBasis.toLowerCase() }} share after calculating the balance.
          Otherwise amounts are already at IRIS share.
        </p>
        <div class="mt-5" contractStyle="scroll">
          <table contractStyle="table">
            <thead>
              <tr>
                <th contractStyle="th">Item</th>
                <th contractStyle="th">Amount</th>
                <th contractStyle="th">Manual override</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items(); track item.code) {
                <tr
                  [class.bg-sky-50]="side(item) === 'Debit'"
                  [class.bg-emerald-50]="side(item) === 'Credit'"
                >
                  <td contractStyle="td">
                    {{ item.label }} <span class="text-xs">({{ side(item) }})</span>
                  </td>
                  <td contractStyle="td">
                    <input
                      contractStyle="input"
                      inputmode="decimal"
                      [(ngModel)]="input.entries[item.code]"
                      (ngModelChange)="override(item.code, true)"
                      [name]="item.code"
                    />
                  </td>
                  <td contractStyle="td">
                    <input
                      type="checkbox"
                      [ngModel]="input.manualOverrides.includes(item.code)"
                      (ngModelChange)="override(item.code, $event)"
                      [name]="item.code + 'manual'"
                      [attr.aria-label]="item.label + ' manual override'"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <details class="mt-5">
          <summary class="cursor-pointer font-bold">Calculation bases</summary>
          <div contractStyle="grid">
            @for (field of bases; track field.key) {
              <label contractStyle="field"
                >{{ field.label
                }}<input
                  contractStyle="input"
                  inputmode="decimal"
                  [(ngModel)]="input[field.key]"
                  [name]="field.key"
              /></label>
            }
          </div>
        </details>
        <div class="mt-5 flex flex-wrap gap-3">
          <button type="button" contractStyle="button" (click)="calculate()">Calculate</button
          ><button type="button" contractStyle="button" (click)="save(true)">Save Draft</button
          ><button type="submit" contractStyle="primary">Submit statement</button>
        </div>
      </fieldset>
    </form>
    @if (calculation(); as result) {
      <section class="mt-6 rounded-2xl bg-iris-bg p-5">
        <dl contractStyle="info">
          <div>
            <dt contractStyle="label">Total credit</dt>
            <dd>{{ result.totalCredit }}</dd>
          </div>
          <div>
            <dt contractStyle="label">Total debit</dt>
            <dd>{{ result.totalDebit }}</dd>
          </div>
          <div>
            <dt contractStyle="label">Balance</dt>
            <dd>{{ result.balance }}</dd>
          </div>
          <div>
            <dt contractStyle="label">{{ result.appliedShareBasis }} share</dt>
            <dd>{{ result.appliedSharePct }}%</dd>
          </div>
          <div>
            <dt contractStyle="label">IRIS share amount</dt>
            <dd>{{ result.shareAmount }}</dd>
          </div>
        </dl>
        @for (rule of result.pendingRules; track rule) {
          <p class="mt-2 text-sm text-amber-800">{{ rule }}</p>
        }
        <details class="mt-4">
          <summary>Calculation breakdown</summary>
          @if (result.commission; as commission) {
            <h3 class="mt-4 font-semibold">Commission</h3>
            <dl class="mt-3" contractStyle="info">
              <div>
                <dt contractStyle="label">Premium base</dt>
                <dd>{{ commission.premiumBase }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Actual loss ratio</dt>
                <dd>{{ commission.actualLossRatioPct }}%</dd>
              </div>
              <div>
                <dt contractStyle="label">Applied rate</dt>
                <dd>{{ commission.appliedRatePct }}%</dd>
              </div>
              <div>
                <dt contractStyle="label">Calculated commission</dt>
                <dd>{{ commission.amount }}</dd>
              </div>
            </dl>
          }
          @if (result.profit; as profit) {
            <h3 class="mt-4 font-semibold">Profit commission</h3>
            <dl class="mt-3" contractStyle="info">
              <div>
                <dt contractStyle="label">Earned premium</dt>
                <dd>{{ profit.earnedPremium }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Incurred losses</dt>
                <dd>{{ profit.incurredLosses }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Ordinary commission</dt>
                <dd>{{ profit.ordinaryCommission }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Management expenses</dt>
                <dd>{{ profit.managementExpenses }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Other confirmed expenses</dt>
                <dd>{{ profit.otherConfirmedExpenses }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Technical result before deficit</dt>
                <dd>{{ profit.technicalResultBeforeDeficit }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Available carried-forward deficit</dt>
                <dd>{{ profit.availableCarriedForwardDeficit }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Deficit consumed</dt>
                <dd>{{ profit.deficitApplied }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Adjusted technical result</dt>
                <dd>{{ profit.adjustedTechnicalResult }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Commission rate</dt>
                <dd>{{ profit.ratePct }}%</dd>
              </div>
              <div>
                <dt contractStyle="label">Calculated profit commission</dt>
                <dd>{{ profit.amount }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Newly originated deficit</dt>
                <dd>{{ profit.newDeficit }}</dd>
              </div>
            </dl>
            @if (profit.rule === 'AboveMaximumLossRatio') {
              <p contractStyle="hint">
                Profit commission is zero because the period loss ratio exceeds the configured
                maximum.
              </p>
            }
          }
          @for (reserve of result.reserves; track reserve.kind) {
            <h3 class="mt-4 font-semibold">{{ reserve.kind }} reserve</h3>
            <dl class="mt-3" contractStyle="info">
              <div>
                <dt contractStyle="label">Base</dt>
                <dd>{{ reserve.baseAmount ?? 'Not provided' }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Rate</dt>
                <dd>{{ reserve.ratePct ?? 'Not configured' }}%</dd>
              </div>
              <div>
                <dt contractStyle="label">Calculated retention</dt>
                <dd>{{ reserve.calculatedAmount ?? 'Pending' }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Applied retention</dt>
                <dd>{{ reserve.amount }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Value source</dt>
                <dd>
                  {{ reserve.source === 'ManuallyOverridden' ? 'Manual override' : 'Calculated' }}
                </dd>
              </div>
            </dl>
          }
        </details>
      </section>
    }
    @if (contract.isBackOfficer && statement.status === 'Submitted') {
      <section class="mt-6">
        <h3 contractStyle="heading">Cedent closing</h3>
        <label contractStyle="field"
          >Premium reference<input
            contractStyle="input"
            [(ngModel)]="premiumReference"
            maxlength="100" /></label
        ><label contractStyle="field"
          >Issue date<input contractStyle="input" type="date" [(ngModel)]="issueDate"
        /></label>
        <div class="mt-4 flex gap-3">
          <button
            contractStyle="primary"
            [disabled]="busy() || !premiumReference || !issueDate"
            (click)="closing()"
          >
            Record closing and create reinsurer drafts</button
          ><button contractStyle="button" [disabled]="busy()" (click)="remind()">
            Send reminder
          </button>
        </div>
      </section>
    }
    @if (statement.closings.length) {
      <section class="mt-6">
        <h3 contractStyle="heading">Reinsurer closings</h3>
        <p contractStyle="hint">
          Source: Proportional statement {{ statement.number }} / Premium reference:
          {{ statement.premiumReference }} / Amount at 100%: {{ contract.currencyCode }}
          {{ statement.amountAt100Percent }} / Issue date: {{ statement.closingIssueDate }}
        </p>
        <p contractStyle="hint">
          Other deductions are stored for reference and are currently excluded from total
          deductions.
        </p>
        <div contractStyle="scroll">
          <table contractStyle="table">
            <thead>
              <tr>
                @for (
                  h of [
                    'Reinsurer',
                    'Signed line',
                    'Brokerage',
                    'Other deductions',
                    'Total deductions',
                    'Net payable',
                    'Status',
                    'Action',
                  ];
                  track h
                ) {
                  <th contractStyle="th">{{ h }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (c of statement.closings; track c.id) {
                <tr>
                  <td contractStyle="td">{{ c.reinsurer }}</td>
                  <td contractStyle="td">{{ c.premiumSignedLine }}</td>
                  <td contractStyle="td">{{ c.brokerageAmount }} ({{ c.brokeragePct }}%)</td>
                  <td contractStyle="td">{{ c.otherDeductions }}</td>
                  <td contractStyle="td">{{ c.totalDeductions }}</td>
                  <td contractStyle="td">{{ c.netPayable }}</td>
                  <td contractStyle="td">{{ c.status }}</td>
                  <td contractStyle="td">
                    @if (contract.isBackOfficer && !c.validated) {
                      <button contractStyle="button" (click)="validate(c.id)" [disabled]="busy()">
                        Validate
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  </div>`,
})
export class ProportionalStatementDialogComponent implements OnInit {
  readonly data = inject<{ contract: PropContract; statement: PropStatement }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ProportionalStatementDialogComponent>);
  private readonly api = inject(ProportionalService);
  contract = this.data.contract;
  statement = this.data.statement;
  updated = false;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly items = signal<PropStatementItem[]>([]);
  readonly calculation = signal<PropCalculation | null>(this.statement.calculation);
  readonly input: PropStatementInput = structuredClone(
    this.statement.input ?? {
      version: this.contract.details.version,
      saveDraft: true,
      isAt100Percent: true,
      receivingDate: null,
      reserveEventDate: null,
      entries: {},
      manualOverrides: [],
      earnedPremium: null,
      incurredLosses: null,
      outstandingClaims: null,
      actualLossRatioPct: null,
      otherConfirmedExpenses: null,
    },
  );
  premiumReference = this.statement.premiumReference ?? '';
  issueDate = this.statement.closingIssueDate ?? '';
  readonly bases = [
    { key: 'earnedPremium', label: 'Earned premium' },
    { key: 'incurredLosses', label: 'Incurred losses' },
    { key: 'outstandingClaims', label: 'Outstanding claims' },
    { key: 'actualLossRatioPct', label: 'Reported loss ratio %' },
    { key: 'otherConfirmedExpenses', label: 'Other confirmed treaty expenses' },
  ] as const;
  get editable() {
    return this.contract.isBackOfficer && ['Draft', 'NotReceived'].includes(this.statement.status);
  }
  ngOnInit() {
    this.api.items().subscribe({ next: (r) => this.items.set(r), error: (e) => this.fail(e) });
  }
  side(item: PropStatementItem) {
    const negative = String(this.input.entries[item.code] ?? '')
      .trim()
      .startsWith('-');
    return negative ? (item.side === 'Debit' ? 'Credit' : 'Debit') : item.side;
  }
  override(code: string, on: boolean) {
    this.input.manualOverrides = this.input.manualOverrides.filter((c) => c !== code);
    if (on) this.input.manualOverrides.push(code);
    this.calculation.set(null);
  }
  request(draft: boolean) {
    const value = structuredClone(this.input);
    value.version = this.contract.details.version;
    value.saveDraft = draft;
    for (const code of Object.keys(value.entries))
      if (value.entries[code] === '') value.entries[code] = null;
    for (const field of this.bases) if (value[field.key] === '') value[field.key] = null;
    return value;
  }
  fail(error: unknown) {
    this.error.set(
      serviceErrorMessage(error, 'The request failed. Your entered information is preserved.'),
    );
  }
  calculate() {
    this.busy.set(true);
    this.error.set('');
    this.api
      .calculate(this.contract.contractId, this.statement.id, this.request(true))
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (r) => {
          this.calculation.set(r);
          this.input.entries = { ...r.entries };
        },
        error: (e) => this.fail(e),
      });
  }
  accept(c: PropContract) {
    this.contract = c;
    this.statement = c.statements.find((s) => s.id === this.statement.id)!;
    this.calculation.set(this.statement.calculation);
    this.updated = true;
  }
  save(draft: boolean) {
    if (!this.editable || this.busy()) return;
    this.busy.set(true);
    this.api
      .statement(this.contract.contractId, this.statement.id, this.request(draft))
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (c) => {
          this.accept(c);
          this.close();
        },
        error: (e) => this.fail(e),
      });
  }
  closing() {
    this.busy.set(true);
    this.api
      .closing(
        this.contract.contractId,
        this.statement.id,
        this.contract.details.version,
        this.premiumReference,
        this.issueDate,
      )
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (c) => this.accept(c), error: (e) => this.fail(e) });
  }
  remind() {
    this.busy.set(true);
    this.api
      .reminder(this.contract.contractId, this.statement.id, this.contract.details.version)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (c) => this.accept(c), error: (e) => this.fail(e) });
  }
  validate(id: number) {
    this.busy.set(true);
    this.api
      .validateClosing(
        this.contract.contractId,
        this.statement.id,
        id,
        this.contract.details.version,
      )
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (c) => this.accept(c), error: (e) => this.fail(e) });
  }
  close() {
    this.ref.close(this.updated ? this.contract : undefined);
  }
}
