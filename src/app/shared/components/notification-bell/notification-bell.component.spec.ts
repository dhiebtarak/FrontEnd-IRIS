import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FinancialWorkflowService } from '../../services/financial-workflow.service';
import { NotificationBellComponent } from './notification-bell.component';

describe('NotificationBellComponent', () => {
  let fixture: ComponentFixture<NotificationBellComponent>;
  let service: {
    getNotifications: ReturnType<typeof vi.fn>;
    markNotificationRead: ReturnType<typeof vi.fn>;
    markAllNotificationsRead: ReturnType<typeof vi.fn>;
  };
  let router: {
    url: string;
    navigate: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    service = {
      getNotifications: vi.fn().mockReturnValue(
        of([
          {
            idNotification: 5,
            notificationType: 'ReceiptRequiresPairing',
            title: 'Backend title',
            message: 'Ami - TND 1250.1234 - 2026-09-15',
            entityType: 'BANK_RECEIPT',
            entityId: 42,
            isRead: false,
            createdAt: '2026-09-15T08:00:00Z',
          },
        ]),
      ),
      markNotificationRead: vi.fn().mockReturnValue(
        of({
          idNotification: 5,
          notificationType: 'ReceiptRequiresPairing',
          title: 'Backend title',
          message: 'Ami - TND 1250.1234 - 2026-09-15',
          entityType: 'BANK_RECEIPT',
          entityId: 42,
          isRead: true,
          createdAt: '2026-09-15T08:00:00Z',
        }),
      ),
      markAllNotificationsRead: vi.fn().mockReturnValue(of(null)),
    };
    router = {
      url: '/workspace/reassurance/back-officer',
      navigate: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [NotificationBellComponent],
      providers: [
        { provide: FinancialWorkflowService, useValue: service },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationBellComponent);
    vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:debit-note');
    vi.spyOn(window.URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows receipt-pairing notifications and navigates Back Officer to receipt pairing', () => {
    fixture.componentInstance.toggle();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('New encaissement to pair');
    expect(fixture.nativeElement.textContent).toContain('Ami - TND 1250.1234 - 2026-09-15');

    fixture.componentInstance.markRead(fixture.componentInstance.notifications()[0]);

    expect(service.markNotificationRead).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspace/reassurance/back-officer/receipt-pairing'],
      { queryParams: { receiptId: 42, notificationId: 5 } },
    );
  });

  it('shows the Finance remittance action and navigates to the referenced disbursement', () => {
    router.url = '/workspace/reassurance/finance-officer';
    const notification = {
      idNotification: 9,
      notificationType: 'RemittanceReadyForDisbursement',
      title: 'Remittance ready for disbursement',
      message: 'Reinsurer AMI - Contract IT26-F-PD-0001 - TND 1620.000',
      entityType: 'REMITTANCE_REF',
      entityId: 8,
      isRead: false,
      createdAt: '2026-09-23T10:30:00Z',
    };
    service.getNotifications.mockReturnValue(of([notification]));
    service.markNotificationRead.mockReturnValue(
      of({
        ...notification,
        isRead: true,
      }),
    );
    fixture.componentInstance.notifications.set([
      {
        idNotification: 9,
        notificationType: 'RemittanceReadyForDisbursement',
        title: 'Remittance ready for disbursement',
        message: 'Reinsurer AMI - Contract IT26-F-PD-0001 - TND 1620.000',
        entityType: 'REMITTANCE_REF',
        entityId: 8,
        isRead: false,
        createdAt: '2026-09-23T10:30:00Z',
      },
    ]);
    fixture.componentInstance.toggle();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Remittance ready for disbursement');
    expect(fixture.nativeElement.textContent).toContain('Make Disbursement');

    fixture.componentInstance.markRead(fixture.componentInstance.notifications()[0]);

    expect(service.markNotificationRead).toHaveBeenCalledWith(9);
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspace/reassurance/finance-officer/disbursement-queue'],
      { queryParams: { remittanceReference: 8, notificationId: 9 } },
    );
  });

  it('uses explicit closingId instead of notification or remittance IDs', () => {
    router.url = '/workspace/reassurance/finance-officer';
    const notification = {
      idNotification: 23,
      notificationType: 'CLOSING_DISBURSEMENT_REQUIRED',
      title: 'Closing issued',
      message: 'Closing CL-1',
      entityType: 'OUTGOING_CLOSING',
      entityId: 6,
      closingId: 1,
      isRead: false,
      createdAt: '2026-10-12T08:00:00Z',
    };
    service.markNotificationRead.mockReturnValue(of({ ...notification, isRead: true }));
    expect(fixture.componentInstance.getNotificationAction(notification)).toBe('Open Closing');
    fixture.componentInstance.markRead(notification);
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspace/reassurance/finance-officer/disbursement-queue'],
      { queryParams: { closingId: 1, notificationId: 23 } },
    );
  });

  it('routes ContractReadyForDebitNote to the contract overview for invoice selection', () => {
    const notification = {
      idNotification: 12,
      notificationType: 'ContractReadyForDebitNote',
      title: 'Contract ready for debit note',
      message: 'Backend message',
      entityType: 'CONTRACT',
      entityId: 123,
      contractId: 123,
      umr: 'IT26-F-PD-0003',
      contractName: 'Facultative contract Star',
      isRead: false,
      createdAt: '2026-10-05T10:30:00Z',
    };
    service.getNotifications.mockReturnValue(of([notification]));
    fixture.componentInstance.notifications.set([notification]);
    fixture.componentInstance.toggle();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Contract IT26-F-PD-0003 - Facultative contract Star is bound and ready for debit note.',
    );
    expect(fixture.nativeElement.textContent).toContain('Open Contract');
    expect(fixture.nativeElement.textContent).not.toContain('Download Debit Note');
    fixture.componentInstance.markRead(notification);
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspace/reassurance/back-officer/contracts', '123', 'overview'],
      { queryParams: { notificationId: 12 } },
    );
  });
  it('opens the precise claim overview for a Paid Claim notification', () => {
    const notification = {
      idNotification: 21,
      notificationType: 'ClaimReady',
      title: 'Claim ready for invoicing',
      message: 'Claim CL-7 is paid and ready for invoicing.',
      entityType: 'CLAIM',
      entityId: 7,
      isRead: true,
      createdAt: '2026-11-19T10:00:00Z',
    };
    expect(fixture.componentInstance.getNotificationAction(notification)).toBe('Open Claim');
    fixture.componentInstance.navigateToNotification(notification);
    expect(router.navigate).toHaveBeenCalledWith(['/workspace/reassurance/back-officer/claims'], {
      queryParams: { claimId: 7, notificationId: 21 },
    });
  });
  it('opens the contract target on any notification row click and closes immediately', () => {
    const n = {
      idNotification: 100,
      notificationType: 'ProportionalClosingReminder',
      title: 'Treaty reminder',
      message: 'Statement 1',
      entityType: 'PROP_STATEMENT',
      entityId: 1,
      contractId: 55,
      targetRoute: '/workspace/reassurance/back-officer/contracts/proportional/55',
      isRead: false,
      createdAt: '2026-12-08T09:00:00Z',
    };
    service.getNotifications.mockReturnValue(of([n]));
    service.markNotificationRead.mockReturnValue(throwError(() => ({ status: 500 })));
    fixture.componentInstance.toggle();
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('[aria-label="Notifications panel"] .max-h-96 > button')
      .click();
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspace/reassurance/back-officer/contracts/proportional/55'],
      { queryParams: { notificationId: 100 } },
    );
    expect(fixture.componentInstance.isOpen()).toBe(false);
  });
  it.each(['front-officer', 'back-officer'])(
    'opens the supplied %s XOL contract link instead of the facultative overview', (workspace) => {
      const target = `/workspace/reassurance/${workspace}/contracts/xol/55`;
      fixture.componentInstance.navigateToNotification({
        idNotification: 201, notificationType: 'XolContractBound', title: 'XOL bound',
        message: 'XOL contract', entityType: 'CONTRACT', entityId: 55,
        contractId: 55, targetRoute: target, isRead: true, createdAt: '2026-12-29T09:00:00Z',
      });
      expect(router.navigate).toHaveBeenCalledWith([target], { queryParams: { notificationId: 201 } });
    },
  );
  it.each(['ProportionalExpectedStatementDue', 'ProportionalExpectedSettlementDue'])(
    'displays %s as an informational alert without navigating to a restricted workspace',
    (notificationType) => {
      const notification = {
        idNotification: 175,
        notificationType,
        title: 'Expected date reached',
        message: 'QS-2027: statement 1 has not been received. Due: 2027-04-01 (UTC).',
        entityType: 'PROP_STATEMENT_DUE',
        entityId: 17,
        targetRoute: null,
        isRead: false,
        createdAt: '2027-04-02T00:01:00Z',
      };
      service.getNotifications.mockReturnValue(of([notification]));
      service.markNotificationRead.mockReturnValue(of({ ...notification, isRead: true }));
      fixture.componentInstance.toggle();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('statement 1 has not been received');
      expect(fixture.nativeElement.textContent).toContain('2027-04-01 (UTC)');
      expect(fixture.componentInstance.getNotificationAction(notification)).toBeNull();
      fixture.nativeElement
        .querySelector('[aria-label="Notifications panel"] .max-h-96 > button')
        .click();
      expect(service.markNotificationRead).toHaveBeenCalledWith(175);
      expect(router.navigate).not.toHaveBeenCalled();
    },
  );
  it('dismisses the dropdown when clicking outside but not inside', () => {
    fixture.componentInstance.toggle();
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('[aria-label="Notifications panel"]')
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance.isOpen()).toBe(true);
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance.isOpen()).toBe(false);
  });
  it('uses invoice identity separately from its contract identity', () => {
    const n = {
      idNotification: 200,
      notificationType: 'InvoiceReady',
      title: 'Invoice',
      message: 'Ready',
      entityType: 'INVOICE',
      entityId: 9,
      contractId: 55,
      invoiceId: 9,
      targetRoute: '/workspace/reassurance/back-officer/contracts/55/overview?invoiceId=9',
      isRead: true,
      createdAt: '2026-12-08T09:00:00Z',
    };
    fixture.componentInstance.markRead(n);
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspace/reassurance/back-officer/contracts/55/overview'],
      { queryParams: { invoiceId: 9, notificationId: 200 } },
    );
  });
  it('preserves the receipt identity when a supplied target omits query parameters', () => {
    fixture.componentInstance.navigateToNotification({
      idNotification: 201,
      notificationType: 'ReceiptReady',
      title: 'Receipt',
      message: 'Ready',
      entityType: 'BANK_RECEIPT',
      entityId: 17,
      contractId: 55,
      targetRoute: '/workspace/reassurance/back-officer/receipt-pairing',
      isRead: true,
      createdAt: '2026-12-08T09:00:00Z',
    });
    expect(router.navigate).toHaveBeenCalledWith(
      ['/workspace/reassurance/back-officer/receipt-pairing'],
      { queryParams: { receiptId: 17, notificationId: 201 } },
    );
  });
});
