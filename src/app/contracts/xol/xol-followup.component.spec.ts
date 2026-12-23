import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { XolFollowupComponent, XolFollowupRow } from './xol-followup.component';
import { ContractsService } from '../../shared/services/contracts.service';
describe('XOL installment follow-up', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [XolFollowupComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ContractsService, useValue: { getCurrencies: () => of([{ code: 'TND' }]) } },
      ],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('filters by UMR/status/currency and sends the selected interval to the real installment ID', () => {
    const fixture = TestBed.createComponent(XolFollowupComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const row: XolFollowupRow = {
      id: 7,
      contractId: 41,
      umr: 'XOL-41',
      cedent: 'Cedent',
      layer: 1,
      sequence: 2,
      installments: 3,
      currency: 'TND',
      amount: '32000',
      status: 'Overdue',
      overdueDays: 29,
      lastReminderAt: null,
      reminderIntervalDays: 15,
    };
    http
      .expectOne((r) => r.url === '/api/xol-installments')
      .flush({ items: [row], totalCount: 1, totalPages: 1, pageNumber: 1 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('2 of 3');
    expect(fixture.nativeElement.textContent).toContain(c.amount('32000'));
    c.search = 'XOL-41';
    c.status = 'Overdue';
    c.currency = 'TND';
    c.load(1);
    const query = http.expectOne(
      (r) => r.url === '/api/xol-installments' && r.params.get('currency') === 'TND',
    );
    expect(query.request.params.get('search')).toBe('XOL-41');
    expect(query.request.params.get('status')).toBe('Overdue');
    query.flush({ items: [row], totalCount: 1, totalPages: 1, pageNumber: 1 });
    c.remind(row);
    http.expectOne('/api/xol-installments/7/remind').flush(1);
    http
      .expectOne((r) => r.url === '/api/xol-installments')
      .flush({
        items: [{ ...row, lastReminderAt: new Date().toISOString() }],
        totalCount: 1,
        totalPages: 1,
        pageNumber: 1,
      });
    expect(c.canRemind(c.result().items[0])).toBe(false);
    expect(c.message()).toContain('Back Officers');
  });
  it('retains the page on failed sends, prevents duplicate sends and requires a valid interval', () => {
    const fixture = TestBed.createComponent(XolFollowupComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url === '/api/xol-installments')
      .flush({ items: [], totalCount: 0, totalPages: 0, pageNumber: 1 });
    const row = { id: 8, lastReminderAt: null, reminderIntervalDays: 15 } as XolFollowupRow;
    c.intervalDays = 0;
    c.remind(row);
    http.expectNone('/api/xol-installments/8/remind');
    c.intervalDays = 15;
    c.remind(row);
    c.remind(row);
    const send = http.expectOne('/api/xol-installments/8/remind');
    expect(send.request.body).toEqual({ intervalDays: 15 });
    send.flush({ message: 'Already reminded' }, { status: 409, statusText: 'Conflict' });
    expect(c.error()).toContain('Already reminded');
    expect(c.sending()).toBeNull();
  });
});
