import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Subscription, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ContractStyleDirective } from '../shared/contract-style.directive';
import { serviceErrorMessages } from '../shared/service-error';
import { xolDecimalLabel } from './xol-preview';
import { ContractsService } from '../../shared/services/contracts.service';
export interface XolFollowupRow {
  id: number;
  contractId: number;
  umr: string;
  cedent: string;
  layer: number;
  sequence: number;
  installments: number;
  currency: string;
  amount: string | null;
  status: string;
  overdueDays: number;
  lastReminderAt: string | null;
  reminderIntervalDays: number;
}
interface Page {
  items: XolFollowupRow[];
  pageNumber: number;
  totalPages: number;
  totalCount: number;
}
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ContractStyleDirective],
  template: `<main contractStyle="overviewContainer">
    <p contractStyle="eyebrow">Back Office · Billing</p>
    <h1 contractStyle="heading1">Installment Follow-up</h1>
    <p class="my-4" contractStyle="hint">
      Unpaid installments on the layer in progress. Amounts are at 100%. Reminders notify enabled
      Back Officers in the app.
    </p>
    <section contractStyle="card">
      <form class="mb-5 flex flex-wrap items-end gap-4" (ngSubmit)="load(1)">
        <label contractStyle="field"
          >Search<input
            contractStyle="input"
            name="search"
            placeholder="UMR or cedent"
            [(ngModel)]="search"
        /></label>
        <label contractStyle="field"
          >Status<select contractStyle="input" name="status" [(ngModel)]="status">
            <option value="">All statuses</option>
            <option>Overdue</option>
            <option>Pending</option>
          </select></label
        >
        <label contractStyle="field"
          >Currency<select contractStyle="input" name="currency" [(ngModel)]="currency">
            <option value="">All currencies</option>
            @for (code of currencies(); track code) {
              <option>{{ code }}</option>
            }
          </select></label
        >
        <button type="submit" contractStyle="button" [disabled]="loading() || sending() !== null">
          Search
        </button>
      </form>
      <label class="mb-4 block text-sm"
        >Repeat interval (days)<input
          class="ml-3 w-24 rounded border p-2"
          type="number"
          min="1"
          max="365"
          [(ngModel)]="intervalDays"
        />
        <span contractStyle="hint">Default 15. Set when sending the first reminder.</span></label
      >
      @if (error()) {
        <p role="alert" contractStyle="error">{{ error() }}</p>
      }
      @if (message()) {
        <p role="status" class="my-3 text-emerald-800">{{ message() }}</p>
      }
      @if (loading()) {
        <p role="status">Loading installments…</p>
      }
      <div contractStyle="scroll">
        <table contractStyle="table" aria-label="XOL installment follow-up">
          <thead>
            <tr>
              @for (h of headers; track h) {
                <th contractStyle="column">{{ h }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of result().items; track row.id) {
              <tr>
                <td contractStyle="cell">
                  <a
                    class="underline"
                    [routerLink]="[
                      '/workspace/reassurance/back-officer/contracts/xol',
                      row.contractId,
                    ]"
                    >{{ row.umr }}</a
                  >
                </td>
                <td contractStyle="cell">{{ row.cedent }}</td>
                <td contractStyle="cell">{{ row.layer }}</td>
                <td contractStyle="cell">{{ row.sequence }} of {{ row.installments }}</td>
                <td contractStyle="cell">{{ row.currency }}</td>
                <td contractStyle="cell">{{ amount(row.amount) }}</td>
                <td contractStyle="cell">{{ row.status }}</td>
                <td contractStyle="cell">{{ row.overdueDays || '—' }}</td>
                <td contractStyle="cell">
                  {{
                    row.lastReminderAt
                      ? (row.lastReminderAt | date: 'dd/MM/yyyy HH:mm' : 'UTC')
                      : '—'
                  }}
                </td>
                <td contractStyle="cell">
                  <button
                    contractStyle="button"
                    type="button"
                    [disabled]="sending() !== null || loading() || !canRemind(row)"
                    (click)="remind(row)"
                  >
                    Send reminder
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="10" contractStyle="cell">
                  No unpaid installments match these filters.
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="mt-4 flex items-center justify-end gap-4">
        <span
          >{{ result().totalCount }} installments · Page {{ page }} of
          {{ result().totalPages || 1 }}</span
        >
        <button
          contractStyle="button"
          [disabled]="page <= 1 || loading() || sending() !== null"
          (click)="load(page - 1)"
        >
          Previous
        </button>
        <button
          contractStyle="button"
          [disabled]="page >= result().totalPages || loading() || sending() !== null"
          (click)="load(page + 1)"
        >
          Next
        </button>
      </div>
      <p class="mt-3" contractStyle="hint">
        Only the layer in progress is followed. Earlier unpaid installments remain visible in the
        contract. Times use UTC. Recurring reminders begin after a manual reminder.
      </p>
    </section>
  </main>`,
})
export class XolFollowupComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly contracts = inject(ContractsService);
  private readonly destroy = inject(DestroyRef);
  private pending?: Subscription;
  search = '';
  status = '';
  currency = '';
  page = 1;
  intervalDays = 15;
  readonly headers = [
    'Contract',
    'Cedent',
    'Layer',
    'Installment',
    'Currency',
    'Amount expected',
    'Status',
    'Overdue days',
    'Last reminder (UTC)',
    'Action',
  ];
  readonly result = signal<Page>({ items: [], pageNumber: 1, totalCount: 0, totalPages: 0 });
  readonly loading = signal(false);
  readonly sending = signal<number | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly currencies = signal<string[]>([]);
  readonly amount = xolDecimalLabel;
  ngOnInit(): void {
    this.contracts
      .getCurrencies()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => this.currencies.set(items.map((c) => c.code)),
        error: () => this.error.set('Currency filters could not be loaded. Retry the page.'),
      });
    this.load(1);
  }
  load(page: number): void {
    this.pending?.unsubscribe();
    this.page = page;
    this.loading.set(true);
    this.error.set('');
    const params = new HttpParams()
      .set('search', this.search)
      .set('status', this.status)
      .set('currency', this.currency)
      .set('page', page)
      .set('pageSize', 25);
    this.pending = this.http
      .get<Page>('/api/xol-installments', { params })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (r) => this.result.set(r),
        error: (e) => this.error.set(serviceErrorMessages(e).join('\n')),
      });
  }
  canRemind(row: XolFollowupRow): boolean {
    if (!row.lastReminderAt) return true;
    const utc = /([zZ]|[+-]\d\d:\d\d)$/.test(row.lastReminderAt)
      ? row.lastReminderAt
      : row.lastReminderAt + 'Z';
    return Date.parse(utc) + row.reminderIntervalDays * 86400000 <= Date.now();
  }
  remind(row: XolFollowupRow): void {
    if (this.sending() !== null || !this.canRemind(row)) return;
    if (!Number.isInteger(this.intervalDays) || this.intervalDays < 1 || this.intervalDays > 365) {
      this.error.set('Reminder interval must be 1 to 365 days.');
      return;
    }
    this.sending.set(row.id);
    this.message.set('');
    this.error.set('');
    this.http
      .post<number>(`/api/xol-installments/${row.id}/remind`, { intervalDays: this.intervalDays })
      .pipe(
        finalize(() => this.sending.set(null)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: () => {
          this.message.set('Reminder sent to enabled Back Officers.');
          this.load(this.page);
        },
        error: (e) => this.error.set(serviceErrorMessages(e).join('\n')),
      });
  }
}
