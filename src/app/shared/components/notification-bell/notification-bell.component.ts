import { CommonModule, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { NotificationItem } from '../../models/financial-workflow.model';
import { FinancialWorkflowService } from '../../services/financial-workflow.service';

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [CommonModule, DatePipe],
  templateUrl: './notification-bell.component.html',
  styles: `
    :host {
      display: block;
      position: relative;
    }
  `,
})
export class NotificationBellComponent implements OnInit {
  private readonly service = inject(FinancialWorkflowService);
  private readonly router = inject(Router);

  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly destroy = inject(DestroyRef);

  readonly notifications = signal<NotificationItem[]>([]);
  readonly isOpen = signal(false);
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly unreadCount = computed(() => this.notifications().filter((item) => !item.isRead).length);

  ngOnInit(): void {
    this.loadNotifications();
    this.router.events
      ?.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe(() => this.isOpen.set(false));
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.isOpen.set(false);
  }

  @HostListener('document:pointerdown', ['$event'])
  @HostListener('document:click', ['$event'])
  closeOutside(event: Event): void {
    if (event.target instanceof Node && !this.element.nativeElement.contains(event.target))
      this.isOpen.set(false);
  }

  @HostListener('window:iris-notifications-refresh')
  onNotificationsRefresh(): void {
    this.loadNotifications();
  }

  toggle(): void {
    this.isOpen.update((value) => !value);

    if (this.isOpen()) {
      this.loadNotifications();
    }
  }

  loadNotifications(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.service.getNotifications(false).subscribe({
      next: (notifications) => {
        this.notifications.set(notifications);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(this.getErrorMessage(error));
        this.isLoading.set(false);
      },
    });
  }

  markRead(notification: NotificationItem, event?: Event): void {
    event?.stopPropagation();

    this.navigateToNotification(notification);
    if (this.isReceiptPairingNotification(notification) || notification.isRead) return;

    this.service.markNotificationRead(notification.idNotification).subscribe({
      next: (updated) => {
        this.notifications.update((items) =>
          items.map((item) =>
            item.idNotification === notification.idNotification
              ? { ...item, ...updated, isRead: true }
              : item,
          ),
        );
      },
      error: (error: HttpErrorResponse) => this.errorMessage.set(this.getErrorMessage(error)),
    });
  }

  markAllRead(): void {
    this.service.markAllNotificationsRead().subscribe({
      next: () =>
        this.notifications.update((items) => items.map((item) => ({ ...item, isRead: true }))),
      error: (error: HttpErrorResponse) => this.errorMessage.set(this.getErrorMessage(error)),
    });
  }

  navigateToNotification(notification: NotificationItem): void {
    const route = this.getNotificationRoute(notification);

    if (route) {
      this.isOpen.set(false);
      void this.router.navigate(route.commands, { queryParams: route.queryParams });
    }
  }

  getNotificationTitle(notification: NotificationItem): string {
    return this.isReceiptPairingNotification(notification)
      ? 'New encaissement to pair'
      : notification.title;
  }

  getNotificationMessage(notification: NotificationItem): string {
    if (
      this.isContractReadyForInvoiceNotification(notification) ||
      this.isContractReadyForDebitNoteNotification(notification)
    ) {
      const record = notification as NotificationItem & {
        umr?: string;
        contractUmr?: string;
        contractName?: string;
        name?: string;
      };
      const umr = record.umr || record.contractUmr;
      const contractName = record.contractName || record.name;

      if (umr && contractName) {
        return this.isContractReadyForDebitNoteNotification(notification)
          ? `Contract ${umr} - ${contractName} is bound and ready for debit note.`
          : `Contract ${umr} - ${contractName} is bound and ready to invoice.`;
      }
    }

    return notification.message;
  }

  getNotificationAction(notification: NotificationItem): string | null {
    const type = `${notification.notificationType} ${notification.entityType}`.toLowerCase();
    if (notification.entityType.trim().toUpperCase() === 'CLAIM') return 'Open Claim';
    if (notification.closingId != null || type.includes('outgoing_closing')) return 'Open Closing';
    if (type.includes('contractreadyforinvoice') || type.includes('contractreadyfordebitnote')) {
      return 'Open Contract';
    }

    if (this.isReceiptPairingNotification(notification)) {
      return 'Open';
    }

    if (
      notification.entityType.toUpperCase() === 'CONTRACT' ||
      notification.entityType.toUpperCase() === 'PROP_STATEMENT'
    )
      return 'Open Contract';
    if (type.includes('invoice')) return 'Open Invoice';
    return type.includes('remittance')
      ? 'Make Disbursement'
      : notification.targetRoute
        ? 'Open'
        : null;
  }

  isReceiptPairingNotification(notification: NotificationItem): boolean {
    const type = `${notification.notificationType} ${notification.entityType}`.toLowerCase();
    return (
      type.includes('receiptrequirespairing') ||
      type.includes('bank_receipt') ||
      type.includes('receipt')
    );
  }

  private getNotificationRoute(
    notification: NotificationItem,
  ): { commands: string[]; queryParams?: Record<string, number | string> } | null {
    const type = `${notification.notificationType} ${notification.entityType}`.trim().toLowerCase();
    const id = this.positiveId(notification.entityId);
    const workspace = this.router.url.includes('/finance-officer')
      ? '/workspace/reassurance/finance-officer'
      : '/workspace/reassurance/back-officer';

    if (notification.entityType.trim().toUpperCase() === 'CLAIM') {
      const claimId = notification.entityId;
      return typeof claimId === 'number' && claimId > 0
        ? {
            commands: ['/workspace/reassurance/back-officer/claims'],
            queryParams: { claimId, notificationId: notification.idNotification },
          }
        : null;
    }

    const isClosingEntity = notification.entityType.trim().toUpperCase() === 'OUTGOING_CLOSING';
    if (notification.closingId != null || isClosingEntity) {
      const closingId = notification.closingId ?? (isClosingEntity ? notification.entityId : null);
      return closingId && closingId > 0
        ? {
            commands: ['/workspace/reassurance/finance-officer/disbursement-queue'],
            queryParams: { closingId, notificationId: notification.idNotification },
          }
        : null;
    }

    const supplied = this.targetRoute(notification);
    if (supplied) return supplied;
    const contractId = this.getNotificationContractId(notification);
    if (notification.entityType.trim().toUpperCase() === 'CONTRACT' && contractId) {
      return {
        commands: [workspace + '/contracts', String(contractId), 'overview'],
        queryParams: { notificationId: notification.idNotification },
      };
    }

    if (type.includes('contractreadyforinvoice') || type.includes('contractreadyfordebitnote')) {
      return contractId
        ? {
            commands: [
              '/workspace/reassurance/back-officer/contracts',
              String(contractId),
              'overview',
            ],
            queryParams: { notificationId: notification.idNotification },
          }
        : { commands: ['/workspace/reassurance/back-officer/contracts'] };
    }

    if (type.includes('receipt') || type.includes('bank_receipt')) {
      const queryParams = id
        ? { receiptId: id, notificationId: notification.idNotification }
        : undefined;
      return workspace.includes('finance')
        ? { commands: [`${workspace}/incoming-remittances`], queryParams }
        : { commands: [`${workspace}/receipt-pairing`], queryParams };
    }

    if (type.includes('invoice')) {
      return {
        commands: [`${workspace}/invoices`],
        queryParams:
          (this.positiveId(notification.invoiceId) ?? id)
            ? { invoiceId: this.positiveId(notification.invoiceId) ?? id! }
            : undefined,
      };
    }

    if (type.includes('remittance')) {
      const remittanceReference = this.getNotificationRemittanceReference(notification);
      const queryParams =
        remittanceReference != null
          ? { remittanceReference, notificationId: notification.idNotification }
          : undefined;
      return workspace.includes('finance')
        ? { commands: [`${workspace}/disbursement-queue`], queryParams }
        : { commands: [`${workspace}/outgoing-remittances`], queryParams };
    }

    return null;
  }

  private isContractReadyForInvoiceNotification(notification: NotificationItem): boolean {
    return `${notification.notificationType} ${notification.entityType}`
      .toLowerCase()
      .includes('contractreadyforinvoice');
  }

  private isContractReadyForDebitNoteNotification(notification: NotificationItem): boolean {
    return `${notification.notificationType} ${notification.entityType}`
      .toLowerCase()
      .includes('contractreadyfordebitnote');
  }

  private getNotificationContractId(notification: NotificationItem): number | null {
    return (
      this.positiveId(notification.contractId) ??
      (notification.entityType.trim().toUpperCase() === 'CONTRACT'
        ? this.positiveId(notification.entityId)
        : null)
    );
  }

  private positiveId(value: unknown): number | null {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
  private targetRoute(
    notification: NotificationItem,
  ): { commands: string[]; queryParams: Record<string, number | string> } | null {
    if (!notification.targetRoute) return null;
    const path = notification.targetRoute.replace(
      /^\/back-office\//,
      '/workspace/reassurance/back-officer/',
    );
    if (!path.startsWith('/workspace/reassurance/')) return null;
    const url = new URL(path, 'http://iris.local');
    if (
      url.origin !== 'http://iris.local' ||
      !/^\/workspace\/reassurance\/(?:front-officer|back-officer|finance-officer)\/(?:contracts\/(?:(?:proportional|xol)\/\d+|\d+\/overview|new\/overview)|claims|invoices|receipt-pairing|incoming-remittances|outgoing-remittances|disbursement-queue)$/.test(
        url.pathname,
      )
    )
      return null;
    const queryParams: Record<string, number | string> = {
      notificationId: notification.idNotification,
    };
    for (const key of [
      'contractId',
      'invoiceId',
      'claimId',
      'closingId',
      'receiptId',
      'remittanceReference',
      'statementId',
    ]) {
      const id = this.positiveId(url.searchParams.get(key));
      if (id) queryParams[key] = id;
    }
    const entityId = this.positiveId(notification.entityId);
    const entityType = notification.entityType.trim().toUpperCase();
    if (
      entityId &&
      entityType === 'BANK_RECEIPT' &&
      /\/(receipt-pairing|incoming-remittances)$/.test(url.pathname)
    ) {
      queryParams['receiptId'] ??= entityId;
    }
    if (entityId && entityType === 'INVOICE') {
      queryParams['invoiceId'] ??= this.positiveId(notification.invoiceId) ?? entityId;
    }
    if (
      entityId &&
      entityType === 'REMITTANCE_REF' &&
      /\/(outgoing-remittances|disbursement-queue)$/.test(url.pathname)
    ) {
      queryParams['remittanceReference'] ??= entityId;
    }
    return { commands: [url.pathname], queryParams };
  }

  private getNotificationRemittanceReference(notification: NotificationItem): number | null {
    const type = notification.entityType.trim().toUpperCase();
    if (type !== 'REMITTANCE_REF') {
      return null;
    }

    const reference = Number(notification.entityId);
    return Number.isSafeInteger(reference) && reference > 0 ? reference : null;
  }

  private getErrorMessage(error: HttpErrorResponse): string {
    if (error.status === 401) {
      return 'Session expired. Sign in again to view notifications.';
    }

    if (error.status === 403) {
      return 'You do not have permission to view these notifications.';
    }

    return 'Notifications could not be loaded.';
  }
}
