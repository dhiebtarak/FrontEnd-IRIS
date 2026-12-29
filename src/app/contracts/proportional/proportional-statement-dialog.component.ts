import { ContractNumberDirective } from '../shared/contract-number.directive';
import { statementDisplayNumber } from './proportional-statement-number';
import { formatContractNumber } from '../shared/contract-number';
import { serviceErrorMessage } from '../shared/service-error';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject, debounceTime, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  PropContract,
  PropStatement,
  PropStatementInput,
  PropStatementItem,
  PropCalculation,
  PropPanelStatementView,
} from '../../shared/models/proportional.model';
import { ProportionalService } from '../../shared/services/proportional.service';
import { ContractStyleDirective } from '../shared/contract-style.directive';
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, ContractStyleDirective, ContractNumberDirective],
  template: ` <div contractStyle="modal">
    <div contractStyle="toolbar">
      <div>
        <p contractStyle="eyebrow">{{ contract.umr }} / {{ contract.cedentName }}</p>
        <h2 contractStyle="heading">Statement {{ displayNumber }}</h2>
      </div>
      <div class="flex gap-3">
        <button
          type="button"
          contractStyle="button"
          (click)="exportExcel()"
          [disabled]="busy() || isNew"
        >
          Extract Excel
        </button>
        <button type="button" contractStyle="button" (click)="close()" [disabled]="busy()">
          {{ isNew ? 'Cancel' : 'Close' }}
        </button>
      </div>
    </div>
    <p contractStyle="hint">
      {{
        isNew
          ? 'This statement is not saved. Cancel discards it.'
          : 'Excel extracts the saved statement. Save any edits before extracting.'
      }}
    </p>
    <p contractStyle="hint" dir="ltr">
      {{ statement.periodStart | date: 'dd/MM/yyyy' }} -
      {{ statement.periodEnd | date: 'dd/MM/yyyy' }} / {{ contract.frequency?.frequency }} / UY
      {{ input.underwritingYear }} / Statement year {{ input.statementYear }} /
      {{ contract.currencyCode }} / {{ statement.status }}
    </p>
    <p contractStyle="hint" dir="ltr">
      Expected settlement: {{ statement.expectedSettlementDate | date: 'dd/MM/yyyy' }}
    </p>
    @if (statement.editBlockedReason && !editable) {
      <p contractStyle="hint">{{ statement.editBlockedReason }}</p>
    }
    @if (input.correctionOfStatementId) {
      <p contractStyle="hint">
        Correction of statement {{ input.correctionOfStatementId }}. Enter adjustment amounts only;
        the original closing stays unchanged.
      </p>
    }
    @if (success()) {
      <p class="my-4 rounded-xl bg-emerald-50 p-4 text-emerald-900" role="status">
        {{ success() }}
      </p>
    }
    <form #editor="ngForm" (ngSubmit)="save(false)">
      <fieldset [disabled]="busy()">
        <div contractStyle="grid">
          <label contractStyle="field"
            >Underwriting year<input
              contractStyle="input"
              type="text"
              inputmode="numeric"
              maxlength="4"
              pattern="[0-9]{4}"
              [(ngModel)]="input.underwritingYear"
              [readOnly]="!editable"
              name="underwritingYear"
          /></label>
          <label contractStyle="field"
            >Statement year<input
              contractStyle="input"
              type="text"
              inputmode="numeric"
              maxlength="4"
              pattern="[0-9]{4}"
              [(ngModel)]="input.statementYear"
              [readOnly]="!editable"
              name="statementYear"
          /></label>
          <label contractStyle="field"
            >Receiving date<input
              contractStyle="input"
              type="date"
              [(ngModel)]="input.receivingDate"
              [readOnly]="!editable"
              name="received"
          /></label>
        </div>
        @if (!panelView) {
          <label class="my-5 flex items-center gap-2"
            ><input
              type="checkbox"
              [ngModel]="!applyShareToEntries()"
              name="at100"
              [disabled]="!editable"
              (ngModelChange)="calculate(!$event)"
            />Show 100% treaty amounts</label
          >
          <p contractStyle="hint">
            Checked: full 100% treaty amounts. Unchecked: signed-share amounts (for example, 100,000
            at 4% becomes 4,000). Totals sum the displayed rows without another share deduction.
          </p>
        } @else {
          <p contractStyle="hint" class="my-4">
            {{ panelView.reinsurer }} / {{ panelView.sharePct }}%
            {{ statement.appliedShareBasis.toLowerCase() }} share. Brokerage:
            {{ format(panelView.brokeragePct) }}%. These calculated reinsurer amounts are read-only.
          </p>
        }
        <div class="mt-5" contractStyle="scroll">
          <table contractStyle="table">
            <thead>
              <tr>
                <th contractStyle="th">Item</th>
                <th contractStyle="th">Amount</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items(); track item.code) {
                <tr
                  [class.bg-sky-50]="side(item) === 'Debit'"
                  [class.bg-emerald-50]="side(item) === 'Credit'"
                >
                  <td contractStyle="td">
                    @if (hasBreakdown(item.code)) {
                      <button
                        type="button"
                        class="mr-2 inline-flex h-6 w-6 items-center justify-center rounded hover:bg-white/70"
                        [attr.aria-label]="item.label + ' details'"
                        [attr.aria-expanded]="expandedEntries()[item.code] || false"
                        [attr.aria-controls]="'breakdown-' + item.code"
                        [disabled]="busy()"
                        (click)="toggleBreakdown(item.code)"
                      >
                        <svg
                          viewBox="0 0 16 16"
                          class="h-3 w-3 transition-transform"
                          [class.rotate-90]="expandedEntries()[item.code]"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                          aria-hidden="true"
                        >
                          <path d="m6 3 5 5-5 5" />
                        </svg>
                      </button>
                    }
                    {{ item.label }} <span class="text-xs">({{ side(item) }})</span>
                    @if (item.code === 'InterestOnReserve') {
                      <button
                        type="button"
                        class="ml-2 text-xs font-semibold text-iris-teal underline"
                        (click)="useReserveRates()"
                        [disabled]="!editable"
                      >
                        Use reserve rates
                      </button>
                    }
                  </td>
                  <td contractStyle="td">
                    <input
                      contractStyle="input"
                      irisNumber
                      [irisNumberDigits]="currencyDigits"
                      inputmode="decimal"
                      [(ngModel)]="input.entries[item.code]"
                      [readOnly]="!editable || breakdownRows(item.code).length > 0"
                      (ngModelChange)="override(item.code, true)"
                      [name]="item.code"
                      [attr.aria-label]="item.label + ' amount'"
                    />
                  </td>
                </tr>
                @if (expandedEntries()[item.code]) {
                  <tr
                    [id]="'breakdown-' + item.code"
                    [class.bg-sky-50]="side(item) === 'Debit'"
                    [class.bg-emerald-50]="side(item) === 'Credit'"
                  >
                    <td colspan="2" contractStyle="td">
                      <div class="ml-8 space-y-2" [attr.aria-label]="item.label + ' breakdown'">
                        @for (row of breakdownRows(item.code); track row; let index = $index) {
                          <div class="flex flex-wrap items-center gap-2">
                            <input
                              contractStyle="input"
                              class="min-w-40 flex-1"
                              [(ngModel)]="row.description"
                              [name]="item.code + '-description-' + index"
                              [attr.aria-label]="item.label + ' description ' + (index + 1)"
                              maxlength="250"
                              placeholder="Description"
                              [readOnly]="!editable"
                            />
                            <input
                              contractStyle="input"
                              class="w-48"
                              irisNumber
                              [irisNumberDigits]="currencyDigits"
                              inputmode="decimal"
                              [(ngModel)]="row.amount"
                              (ngModelChange)="updateBreakdown(item.code)"
                              [name]="item.code + '-amount-' + index"
                              [attr.aria-label]="item.label + ' detail amount ' + (index + 1)"
                              placeholder="Amount"
                              [readOnly]="!editable"
                            />
                            @if (editable) {
                              <button
                                type="button"
                                class="px-2 text-xs underline"
                                (click)="removeBreakdownRow(item.code, index)"
                                [attr.aria-label]="
                                  'Remove ' + item.label + ' detail ' + (index + 1)
                                "
                              >
                                Remove
                              </button>
                            }
                          </div>
                        }
                        @if (editable) {
                          <button
                            type="button"
                            class="text-xs font-semibold underline"
                            (click)="addBreakdownRow(item.code)"
                          >
                            Add detail
                          </button>
                        }
                        <p contractStyle="hint">
                          The {{ item.label.toLowerCase() }} amount is the sum of these details.
                        </p>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>

        @if (error()) {
          <p contractStyle="error" role="alert">{{ error() }}</p>
        }
        @if (!panelView) {
          <div class="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              contractStyle="button"
              (click)="calculate()"
              [disabled]="!editable"
            >
              Calculate
            </button>
            @if (statement.status !== 'Submitted') {
              <button
                type="button"
                contractStyle="button"
                (click)="save(true)"
                [disabled]="!editable"
              >
                Save Draft
              </button>
            }
            <button type="submit" contractStyle="primary" [disabled]="!editable">
              {{
                statement.status === 'Submitted'
                  ? 'Save changes'
                  : isNew
                    ? 'Save statement'
                    : 'Submit statement'
              }}
            </button>
          </div>
        }
      </fieldset>
    </form>
    @if (calculation(); as result) {
      <section class="mt-6 rounded-2xl bg-iris-bg p-5">
        <dl contractStyle="info">
          <div>
            <dt contractStyle="label">Total credit</dt>
            <dd>{{ format(result.totalCredit) }}</dd>
          </div>
          <div>
            <dt contractStyle="label">Total debit</dt>
            <dd>{{ format(result.totalDebit) }}</dd>
          </div>
          <div>
            <dt contractStyle="label">Balance</dt>
            <dd>{{ format(result.balance) }}</dd>
          </div>
          <div>
            <dt contractStyle="label">{{ result.appliedShareBasis }} share</dt>
            <dd>{{ format(result.appliedSharePct, 2) }}%</dd>
          </div>
          <div>
            <dt contractStyle="label">Statement amount</dt>
            <dd>{{ format(result.shareAmount) }}</dd>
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
                <dd>{{ format(commission.premiumBase) }}</dd>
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
                <dd>{{ format(commission.amount) }}</dd>
              </div>
            </dl>
          }
          @if (result.profit; as profit) {
            <h3 class="mt-4 font-semibold">Profit commission</h3>
            <dl class="mt-3" contractStyle="info">
              <div>
                <dt contractStyle="label">Earned premium</dt>
                <dd>{{ format(profit.earnedPremium) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Incurred losses</dt>
                <dd>{{ format(profit.incurredLosses) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Ordinary commission</dt>
                <dd>{{ format(profit.ordinaryCommission) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Management expenses</dt>
                <dd>{{ format(profit.managementExpenses) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Other confirmed expenses</dt>
                <dd>{{ format(profit.otherConfirmedExpenses) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Technical result before deficit</dt>
                <dd>{{ format(profit.technicalResultBeforeDeficit) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Available carried-forward deficit</dt>
                <dd>{{ format(profit.availableCarriedForwardDeficit) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Deficit consumed</dt>
                <dd>{{ format(profit.deficitApplied) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Adjusted technical result</dt>
                <dd>{{ format(profit.adjustedTechnicalResult) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Commission rate</dt>
                <dd>{{ profit.ratePct }}%</dd>
              </div>
              <div>
                <dt contractStyle="label">Calculated profit commission</dt>
                <dd>{{ format(profit.amount) }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Newly originated deficit</dt>
                <dd>{{ format(profit.newDeficit) }}</dd>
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
                <dd>{{ format(reserve.baseAmount) || 'Not provided' }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Rate</dt>
                <dd>{{ reserve.ratePct ?? 'Not configured' }}%</dd>
              </div>
              <div>
                <dt contractStyle="label">Calculated retention</dt>
                <dd>{{ format(reserve.calculatedAmount) || 'Pending' }}</dd>
              </div>
              <div>
                <dt contractStyle="label">Applied retention</dt>
                <dd>{{ format(reserve.amount) }}</dd>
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
    @if (!panelView && contract.isBackOfficer && statement.status === 'Submitted') {
      <section class="mt-6">
        <h3 contractStyle="heading">Cedent closing</h3>
        <label contractStyle="field"
          >Issue date<input contractStyle="input" type="date" [(ngModel)]="issueDate"
        /></label>
        <div class="mt-4 flex gap-3">
          <button contractStyle="primary" [disabled]="busy() || !issueDate" (click)="closing()">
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
          Source: Proportional statement {{ displayNumber }} / Amount at 100%:
          {{ contract.currencyCode }} {{ format(statement.amountAt100Percent) }} / Issue date:
          {{ statement.closingIssueDate | date: 'dd/MM/yyyy' }}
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
                  <td contractStyle="td">{{ format(c.premiumSignedLine) }}</td>
                  <td contractStyle="td">
                    {{ format(c.brokerageAmount) }} ({{ c.brokeragePct }}%)
                  </td>
                  <td contractStyle="td">{{ format(c.otherDeductions) }}</td>
                  <td contractStyle="td">{{ format(c.totalDeductions) }}</td>
                  <td contractStyle="td">{{ format(c.netPayable) }}</td>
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
  readonly data = inject<{
    contract: PropContract;
    statement: PropStatement;
    additionalSourceId?: number;
    panelView?: PropPanelStatementView;
  }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ProportionalStatementDialogComponent>);
  private readonly api = inject(ProportionalService);
  contract = this.data.contract;
  readonly currencyDigits = this.contract.currencyDecimalPlaces ?? 3;
  readonly panelView = this.data.panelView;
  statement = this.data.statement;
  private additionalSourceId = this.data.additionalSourceId ?? null;
  updated = false;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly expandedEntries = signal<Record<string, boolean>>({});
  private readonly destroy = inject(DestroyRef);
  private readonly reserveChanges = new Subject<void>();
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
  readonly applyShareToEntries = signal(
    this.input.applyShareToEntries ?? (this.statement.input ? !this.input.isAt100Percent : false),
  );
  issueDate = this.statement.closingIssueDate ?? '';
  readonly bases = [
    { key: 'earnedPremium', label: 'Earned premium' },
    { key: 'incurredLosses', label: 'Incurred losses' },
    { key: 'outstandingClaims', label: 'Outstanding claims' },
    { key: 'actualLossRatioPct', label: 'Reported loss ratio %' },
    { key: 'otherConfirmedExpenses', label: 'Other confirmed treaty expenses' },
  ] as const;
  readonly format = formatContractNumber;
  hasBreakdown(code: string) {
    return code === 'Premium' || code === 'PaidLosses';
  }
  breakdownRows(code: string) {
    return this.input.entryBreakdowns?.[code] ?? [];
  }
  toggleBreakdown(code: string) {
    if (!this.hasBreakdown(code) || this.busy()) return;
    const expanded = !this.expandedEntries()[code];
    if (expanded && !this.breakdownRows(code).length && this.editable) {
      this.input.entryBreakdowns ??= {};
      this.input.entryBreakdowns[code] = [
        { description: '', amount: this.input.entries[code] ?? null },
      ];
    }
    this.expandedEntries.update((value) => ({ ...value, [code]: expanded }));
  }
  addBreakdownRow(code: string) {
    if (!this.editable || this.busy() || !this.hasBreakdown(code)) return;
    this.input.entryBreakdowns ??= {};
    this.input.entryBreakdowns[code] ??= [];
    this.input.entryBreakdowns[code].push({ description: '', amount: null });
    this.updateBreakdown(code);
  }
  removeBreakdownRow(code: string, index: number) {
    if (!this.editable || this.busy()) return;
    this.breakdownRows(code).splice(index, 1);
    this.updateBreakdown(code);
    if (!this.breakdownRows(code).length) delete this.input.entryBreakdowns?.[code];
  }
  updateBreakdown(code: string) {
    // Exact four-place decimal addition; money must not accumulate binary floating-point errors.
    let sum = 0n;
    for (const row of this.breakdownRows(code)) {
      if (row.amount === null || row.amount === '') continue;
      const match = /^(-?)(\d+)(?:\.(\d{0,4}))?$/.exec(String(row.amount));
      if (!match) {
        this.input.entries[code] = null;
        this.override(code, true);
        return;
      }
      sum += (match[1] ? -1n : 1n) * BigInt(match[2] + (match[3] ?? '').padEnd(4, '0'));
    }
    const digits = (sum < 0n ? -sum : sum).toString().padStart(5, '0');
    this.input.entries[code] = (sum < 0n ? '-' : '') + digits.slice(0, -4) + '.' + digits.slice(-4);
    this.override(code, true);
  }
  get isNew() {
    return this.additionalSourceId !== null;
  }
  get displayNumber() {
    if (this.isNew) return this.statement.displayNumber ?? String(this.statement.number);
    return statementDisplayNumber(this.contract, this.statement);
  }
  get editable() {
    return (
      !this.panelView &&
      this.contract.isBackOfficer &&
      (this.statement.canEdit ?? ['Draft', 'NotReceived'].includes(this.statement.status))
    );
  }
  ngOnInit() {
    this.reserveChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroy)).subscribe(() => {
      if (this.editable && !this.busy()) this.calculate();
    });
    this.input.underwritingYear ??=
      this.statement.underwritingYear ??
      Number(
        this.contract.details.inceptionDate?.slice(0, 4) ||
          this.statement.periodStart?.slice(0, 4) ||
          new Date().getFullYear(),
      );
    this.input.statementYear ??=
      this.statement.statementYear ??
      Number(this.statement.periodEnd?.slice(0, 4) || new Date().getFullYear());
    this.input.entriesAreAtShare ??= this.statement.input ? !this.input.isAt100Percent : false;
    this.api.items().subscribe({
      next: (r) =>
        this.items.set(
          [
            ...r,
            ...(this.panelView
              ? [
                  { code: 'Brokerage', label: 'Brokerage', side: 'Debit' as const },
                  ...(this.input.entries['RoundingAdjustment'] != null
                    ? [
                        {
                          code: 'RoundingAdjustment',
                          label: 'Rounding adjustment',
                          side: 'Debit' as const,
                        },
                      ]
                    : []),
                ]
              : []),
          ].sort((a, b) => (a.side === 'Credit' ? 0 : 1) - (b.side === 'Credit' ? 0 : 1)),
        ),
      error: (e) => this.fail(e),
    });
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
    if (code === 'PremiumReserveReleased') this.reserveChanges.next();
  }
  useReserveRates() {
    this.input.manualOverrides = this.input.manualOverrides.filter(
      (code) => !['InterestOnReserve', 'Tax'].includes(code),
    );
    this.calculate();
  }
  request(draft: boolean) {
    const value = structuredClone(this.input);
    value.version = this.contract.details.version;
    value.saveDraft = draft;
    value.applyShareToEntries = this.applyShareToEntries();
    for (const code of Object.keys(value.entries))
      if (value.entries[code] === '') value.entries[code] = null;
    for (const rows of Object.values(value.entryBreakdowns ?? {}))
      for (const row of rows) if (row.amount === '') row.amount = null;
    for (const field of this.bases) if (value[field.key] === '') value[field.key] = null;
    return value;
  }
  fail(error: unknown) {
    this.error.set(
      serviceErrorMessage(error, 'The request failed. Your entered information is preserved.'),
    );
  }
  calculate(nextShare?: boolean) {
    if (this.panelView) return;
    if (this.busy()) return;
    const previousShare = this.applyShareToEntries();
    if (typeof nextShare === 'boolean') this.applyShareToEntries.set(nextShare);
    this.busy.set(true);
    this.error.set('');
    const request = this.isNew
      ? this.api.calculateAdditionalStatement(
          this.contract.contractId,
          this.additionalSourceId!,
          this.request(true),
        )
      : this.api.calculate(this.contract.contractId, this.statement.id, this.request(true));
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (r) => {
        this.calculation.set(r);
        if (r.normalizedInput) {
          for (const field of this.bases) this.input[field.key] = r.normalizedInput[field.key];
          this.input.entryBreakdowns = structuredClone(r.normalizedInput.entryBreakdowns ?? {});
        }
        this.input.entries = { ...r.entries };
        this.input.isAt100Percent = r.isAt100Percent ?? this.input.isAt100Percent;
        this.input.entriesAreAtShare = r.entriesAreAtShare ?? this.input.entriesAreAtShare;
        this.input.applyShareToEntries = r.applyShareToEntries;
      },
      error: (e) => {
        this.applyShareToEntries.set(previousShare);
        this.fail(e);
      },
    });
  }
  accept(c: PropContract) {
    const accepted = this.isNew
      ? c.statements.find(
          (row) =>
            row.number === this.statement.number &&
            !this.contract.statements.some((old) => old.id === row.id),
        )
      : c.statements.find((row) => row.id === this.statement.id);
    if (!accepted) {
      this.fail({
        error: { message: 'The saved statement could not be found. Reload the contract.' },
      });
      return;
    }
    this.contract = c;
    this.statement = accepted;
    this.additionalSourceId = null;
    this.calculation.set(this.statement.calculation);
    if (this.statement.input) Object.assign(this.input, structuredClone(this.statement.input));
    this.applyShareToEntries.set(this.input.applyShareToEntries ?? !this.input.isAt100Percent);
    this.updated = true;
  }
  save(draft: boolean) {
    if (!this.editable || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const request = this.isNew
      ? this.api.saveAdditionalStatement(
          this.contract.contractId,
          this.additionalSourceId!,
          this.request(draft),
        )
      : this.api.statement(this.contract.contractId, this.statement.id, this.request(draft));
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (c) => {
        this.accept(c);
        this.success.set(
          draft
            ? 'Draft saved. You can continue editing.'
            : 'Statement saved. You can continue editing before closing.',
        );
      },
      error: (e) => this.fail(e),
    });
  }
  closing() {
    if (this.panelView) return;
    this.busy.set(true);
    this.api
      .closing(
        this.contract.contractId,
        this.statement.id,
        this.contract.details.version,
        this.issueDate,
      )
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (c) => this.accept(c), error: (e) => this.fail(e) });
  }
  exportExcel() {
    if (this.busy() || this.isNew) return;
    this.busy.set(true);
    this.error.set('');
    const request = this.panelView
      ? this.api.exportPanelStatement(
          this.contract.contractId,
          this.panelView.panelId,
          this.statement.id,
        )
      : this.api.exportStatement(this.contract.contractId, this.statement.id);
    request
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Statement-${this.contract.contractId}-${this.displayNumber}${this.panelView ? '-Panel-' + this.panelView.panelId : ''}.xlsx`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: (e) => this.fail(e),
      });
  }
  remind() {
    if (this.panelView) return;
    this.busy.set(true);
    this.api
      .reminder(this.contract.contractId, this.statement.id, this.contract.details.version)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (c) => this.accept(c), error: (e) => this.fail(e) });
  }
  validate(id: number) {
    if (this.panelView) return;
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
