import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ProportionalService } from '../../shared/services/proportional.service';
import { PropFollowUp } from '../../shared/models/proportional.model';
import { ContractStyleDirective } from '../shared/contract-style.directive';
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ContractStyleDirective],
  template: `<main contractStyle="overview">
    <section contractStyle="card">
      <p contractStyle="eyebrow">Back Officer</p>
      <h1 contractStyle="heading">Proportional closing follow-up</h1>
      <form class="flex flex-wrap items-end gap-4" (ngSubmit)="page = 1; load()">
        <label contractStyle="field"
          >Contract, UMR or cedent<input
            contractStyle="input"
            [(ngModel)]="search"
            name="search" /></label
        ><label contractStyle="field"
          >Status<select contractStyle="input" [(ngModel)]="status" name="status">
            <option value="">All</option>
            <option value="Submitted">Pending closing</option>
            <option value="Closed">Closed</option>
          </select></label
        ><button contractStyle="primary" [disabled]="busy()">Search</button>
      </form>
      @if (error()) {
        <p contractStyle="error">{{ error() }}</p>
      }
      <div class="mt-6" contractStyle="scroll">
        <table contractStyle="table">
          <thead>
            <tr>
              @for (
                h of [
                  'Contract / UMR',
                  'Cedent',
                  'Currency',
                  'Statement',
                  'Expected amount',
                  'Status',
                  'Days outstanding',
                  'Last reminder',
                  'Actions',
                ];
                track h
              ) {
                <th contractStyle="th">{{ h }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.statementId) {
              <tr>
                <td contractStyle="td">{{ row.contract }} / {{ row.umr }}</td>
                <td contractStyle="td">{{ row.cedent }}</td>
                <td contractStyle="td">{{ row.currency }}</td>
                <td contractStyle="td">{{ row.number }}</td>
                <td contractStyle="td">{{ row.expectedAmount }}</td>
                <td contractStyle="td">
                  {{ row.status === 'Submitted' ? 'Pending closing' : 'Closed' }}
                </td>
                <td contractStyle="td">
                  {{ row.daysOutstanding ?? 'Pending agreed starting date' }}
                </td>
                <td contractStyle="td">
                  {{ row.lastReminder ? (row.lastReminder | date: 'dd/MM/yyyy') : 'Not sent' }}
                </td>
                <td contractStyle="td">
                  <a
                    contractStyle="button"
                    [routerLink]="[
                      '/workspace/reassurance/back-officer/contracts/proportional',
                      row.contractId,
                    ]"
                    >{{ row.status === 'Submitted' ? 'Send reminder / Record closing' : 'Open' }}</a
                  >
                </td>
              </tr>
            } @empty {
              <tr>
                <td contractStyle="td" colspan="9">
                  {{ busy() ? 'Loading...' : 'No closings found.' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="mt-5 flex items-center gap-3">
        <button
          contractStyle="button"
          [disabled]="busy() || page === 1"
          (click)="page = page - 1; load()"
        >
          Previous</button
        ><span>Page {{ page }}</span
        ><button
          contractStyle="button"
          [disabled]="busy() || rows().length < 50"
          (click)="page = page + 1; load()"
        >
          Next
        </button>
      </div>
      <p contractStyle="hint">
        Unreceived statements trigger alerts on their expected statement and settlement dates (UTC),
        with catch-up for missed dates. Closing reminders repeat every 15 days after the first
        explicit reminder.
      </p>
    </section>
  </main>`,
})
export class ProportionalFollowUpComponent implements OnInit {
  private readonly api = inject(ProportionalService);
  readonly rows = signal<PropFollowUp[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  search = '';
  status = '';
  page = 1;
  ngOnInit() {
    this.load();
  }
  load() {
    this.busy.set(true);
    this.error.set('');
    this.api
      .followUps(this.search, this.status, this.page)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (r) => this.rows.set(r),
        error: (e) => this.error.set(e.error?.message ?? 'Unable to load closing follow-up.'),
      });
  }
}
