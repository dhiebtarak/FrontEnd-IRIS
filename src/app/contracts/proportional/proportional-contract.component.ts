import { ContractPanelDialogComponent } from '../shared/contract-panel-dialog.component';
import { ContractPanelItem } from '../../shared/models/contract.model';
import { ProportionalStatementDialogComponent } from './proportional-statement-dialog.component';
import { ProportionalConfigDialogComponent } from './proportional-config-dialog.component';
import { CommonModule } from '@angular/common';
import {
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Subscription, catchError, debounceTime, finalize, forkJoin, of, switchMap } from 'rxjs';
import {
  PropContract,
  PropContractRequest,
  PropDecimal,
  PropFinancials,
  PropKind,
  PropStatement,
} from '../../shared/models/proportional.model';
import { CurrencyReference } from '../../shared/models/contract.model';
import { ContractsService } from '../../shared/services/contracts.service';
import { ProportionalService } from '../../shared/services/proportional.service';
import { ContractReferenceState } from '../shared/contract-reference-state';
import {
  ContractCedentSelectorComponent,
  ContractCoverageSelectorComponent,
} from '../shared/contract-reference-selectors';
import { ContractStyleDirective } from '../shared/contract-style.directive';
import { ContractCreationStepperComponent } from '../contract-creation-stepper/contract-creation-stepper.component';
import { DocumentAttachmentsComponent } from '../../shared/components/document-attachments/document-attachments.component';
import {
  getContractStatusClasses,
  getContractStatusDisplay,
} from '../../shared/models/contract-status.util';
const text = () => new FormControl('', { nonNullable: true });
const money = () =>
  new FormControl<PropDecimal | null>(null, [
    Validators.min(0),
    Validators.pattern(/^\d+(\.\d{1,4})?$/),
  ]);
const ratio = () =>
  new FormControl<PropDecimal | null>(null, [
    Validators.min(0),
    Validators.pattern(/^\d+(\.\d{1,8})?$/),
  ]);
const pct = () =>
  new FormControl<PropDecimal | null>(null, [
    Validators.min(0),
    Validators.max(100),
    Validators.pattern(/^\d+(\.\d{1,8})?$/),
  ]);
@Component({
  selector: 'app-proportional-contract',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    MatDialogModule,
    ContractStyleDirective,
    ContractCreationStepperComponent,
    ContractCedentSelectorComponent,
    ContractCoverageSelectorComponent,
    DocumentAttachmentsComponent,
  ],
  templateUrl: './proportional-contract.component.html',
})
export class ProportionalContractComponent implements OnInit {
  private readonly destroy = inject(DestroyRef);
  private readonly api = inject(ProportionalService);
  private readonly refs = inject(ContractsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private read?: Subscription;
  readonly saved = signal<PropContract | null>(null);
  readonly kind = signal<PropKind>('QuotaShare');
  readonly editing = signal(true);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly currencies = signal<CurrencyReference[]>([]);
  readonly financials = signal<PropFinancials | null>(null);
  readonly selectedPanel = signal<number | null>(null);
  readonly statusClasses = getContractStatusClasses;
  readonly statusDisplay = getContractStatusDisplay;
  readonly form = new FormGroup(
    {
      name: text(),
      counterpartyId: new FormControl<number | null>(null),
      currencyId: new FormControl<number | null>(null),
      inceptionDate: new FormControl<string | null>(null),
      expiryDate: new FormControl<string | null>(null),
      receptionDate: new FormControl<string | null>(null),
      coverageSelection: new FormGroup({
        primaryMainCoverId: new FormControl<number | null>(null),
        coverageIds: new FormControl<number[]>([], { nonNullable: true }),
        mainCoverId: new FormControl<number | null>(null),
        sectionIds: new FormControl<number[]>([], { nonNullable: true }),
        extensionIds: new FormControl<number[]>([], { nonNullable: true }),
      }),
      capacity: money(),
      limitOfLiability: money(),
      epi: money(),
      retentionPct: pct(),
      cessionPct: pct(),
      cedentRetention: money(),
      maximumCession: money(),
      limitCapacity: money(),
      coInsurancePct: pct(),
      numberOfSurplusLines: new FormControl<number | null>(null, [
        Validators.min(0),
        Validators.pattern(/^\d+$/),
      ]),
      startingCommissionPct: pct(),
      commissionType: new FormControl<'Fixed' | 'SlidingScale'>('Fixed', { nonNullable: true }),
      minimumCommissionPct: pct(),
      maximumCommissionPct: pct(),
      minimumLossRatioPct: ratio(),
      maximumLossRatioPct: ratio(),
      writtenSharePct: pct(),
      signedSharePct: pct(),
      memo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
      shareBasis: new FormControl<'Written' | 'Signed'>('Signed', { nonNullable: true }),
      premiumBase: new FormControl<'Premium' | 'EarnedPremium'>('Premium', { nonNullable: true }),
      claimReserveBase: new FormControl<
        'PaidLosses' | 'OutstandingClaims' | 'IncurredLosses' | null
      >(null),
      lossRatioBase: new FormControl<'PaidLosses' | 'OutstandingClaims' | 'IncurredLosses' | null>(
        null,
      ),
    },
    {
      validators: (g) =>
        g.get('inceptionDate')?.value &&
        g.get('expiryDate')?.value &&
        g.get('expiryDate')!.value < g.get('inceptionDate')!.value
          ? { periodOrder: true }
          : null,
    },
  );
  readonly references = new ContractReferenceState(() => this.form, this.refs, this.destroy);
  readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly title = computed(() => (this.kind() === 'QuotaShare' ? 'Quota Share' : 'Surplus'));
  readonly backRoute = computed(() =>
    this.route.snapshot.data['workspace'] === 'back-office'
      ? '/workspace/reassurance/back-officer/contracts'
      : '/workspace/reassurance/front-officer/contracts',
  );
  readonly busy = computed(
    () =>
      this.loading() ||
      this.saving() ||
      this.references.isMainCoverLoading() ||
      this.references.isSectionsLoading() ||
      this.references.isExtensionsLoading(),
  );
  readonly cedent = computed(() => {
    this.value();
    return (
      this.references.cedentResults().find((c) => c.id === this.form.controls.counterpartyId.value)
        ?.name ??
      (this.form.controls.counterpartyId.value === this.saved()?.details.counterpartyId
        ? this.saved()?.cedentName
        : null) ??
      'Not selected'
    );
  });
  readonly currency = computed(() => {
    this.value();
    return (
      this.currencies().find((c) => c.id === this.form.controls.currencyId.value)?.code ??
      this.saved()?.currencyCode ??
      ''
    );
  });
  readonly qsFields = [
    { key: 'capacity', label: 'Treaty capacity' },
    { key: 'limitOfLiability', label: 'Limit of liability' },
    { key: 'epi', label: 'EPI' },
    { key: 'retentionPct', label: 'Retention %' },
    { key: 'cessionPct', label: 'Cession %' },
  ] as const;
  readonly slidingFields = [
    { key: 'minimumCommissionPct', label: 'Minimum commission %' },
    { key: 'maximumCommissionPct', label: 'Maximum commission %' },
    { key: 'minimumLossRatioPct', label: 'Minimum loss ratio %' },
    { key: 'maximumLossRatioPct', label: 'Maximum loss ratio %' },
  ] as const;
  readonly basisChoices = [
    { value: 'PaidLosses', label: 'Paid losses' },
    { value: 'OutstandingClaims', label: 'Outstanding claims' },
    { value: 'IncurredLosses', label: 'Incurred losses' },
  ] as const;
  ngOnInit() {
    this.references.bindCedentSearch();
    this.references.bindMainCoverSearch();
    this.references.bindCoverageSelection();
    this.references.cedentSearchControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.form.markAsDirty());
    this.loadReferences();
    this.form.valueChanges
      .pipe(
        debounceTime(250),
        switchMap(() =>
          this.editing()
            ? this.api.preview(this.request(true)).pipe(catchError(() => of(null)))
            : of(null),
        ),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((r) => {
        if (r) this.financials.set(r);
      });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((p) => {
      const id = Number(p.get('contractId'));
      this.selectedPanel.set(null);
      if (id > 0) {
        this.editing.set(false);
        this.load(id);
      } else {
        const kind = p.get('kind');
        if (kind === 'QuotaShare' || kind === 'Surplus') {
          this.kind.set(kind);
          this.editing.set(true);
        } else this.error.set('Unsupported treaty type. Select Quota Share or Surplus.');
      }
    });
  }
  loadReferences() {
    this.references.isMainCoverLoading.set(true);
    forkJoin({ currencies: this.refs.getCurrencies(), covers: this.refs.getMainCovers() })
      .pipe(
        finalize(() => this.references.isMainCoverLoading.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (r) => {
          this.currencies.set(r.currencies);
          this.references.coverageCatalog.set(r.covers);
        },
        error: () => this.error.set('Contract reference data could not be loaded. Please retry.'),
      });
  }
  load(id: number) {
    this.read?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.read = this.api
      .get(id)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({ next: (r) => this.hydrate(r), error: (e) => this.showError(e) });
  }
  hydrate(r: PropContract) {
    this.saved.set(r);
    this.kind.set(r.details.kind);
    this.financials.set(r.financials);
    const { coverageSelection, ...details } = r.details;
    this.references.isHydratingCoverage = true;
    this.form.enable({ emitEvent: false });
    this.form.patchValue({ ...details, name: details.name ?? '', memo: details.memo ?? '' });
    this.form.controls.coverageSelection.setValue(
      {
        primaryMainCoverId: coverageSelection?.primaryMainCoverId ?? null,
        mainCoverId: coverageSelection?.mainCoverId ?? null,
        coverageIds: coverageSelection?.coverageIds ?? [],
        sectionIds: coverageSelection?.sectionIds ?? [],
        extensionIds: coverageSelection?.extensionIds ?? [],
      },
      { emitEvent: false },
    );
    this.references.refreshSnapshot();
    this.references.selectedCedentName = r.cedentName ?? '';
    this.references.cedentSearchControl.setValue(r.cedentName ?? '', { emitEvent: false });
    if (r.details.counterpartyId && r.cedentName)
      this.references.cedentResults.set([
        { id: r.details.counterpartyId, name: r.cedentName, city: null, country: null },
      ]);
    this.references
      .loadCoverageChildren(
        coverageSelection?.coverageIds ?? [],
        coverageSelection?.sectionIds ?? [],
        coverageSelection?.extensionIds ?? [],
      )
      .pipe(
        finalize(() => (this.references.isHydratingCoverage = false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe();
    this.form.markAsPristine();
    this.editing.set(false);
    if (!r.canEdit) this.form.disable({ emitEvent: false });
  }
  request(draft: boolean): PropContractRequest {
    const r = this.form.getRawValue();
    const primary = r.coverageSelection.primaryMainCoverId ?? r.coverageSelection.coverageIds[0];
    const result: PropContractRequest = {
      ...r,
      kind: this.kind(),
      version: this.saved()?.details.version ?? 0,
      saveDraft: draft,
      inceptionDate: r.inceptionDate || null,
      expiryDate: r.expiryDate || null,
      receptionDate: r.receptionDate || null,
      coverageSelection: primary
        ? { ...r.coverageSelection, primaryMainCoverId: primary, mainCoverId: primary }
        : null,
    };
    for (const key of Object.keys(result) as (keyof PropContractRequest)[]) {
      if (result[key] === '' && key !== 'name' && key !== 'memo')
        Object.assign(result, { [key]: null });
    }
    return result;
  }
  save(draft: boolean) {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    this.error.set('');
    if (this.form.invalid) {
      this.error.set('Correct invalid dates, amounts, percentages or memo length.');
      return;
    }
    this.saving.set(true);
    this.api
      .save(this.saved()?.contractId ?? null, this.request(draft))
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (r) => {
          this.hydrate(r);
          if (!this.route.snapshot.paramMap.get('contractId'))
            void this.router.navigate([
              '/workspace/reassurance/front-officer/contracts/proportional',
              r.contractId,
            ]);
        },
        error: (e) => this.showError(e),
      });
  }
  format(value: PropDecimal | null | undefined) {
    if (value === null || value === undefined || value === '') return 'Not provided';
    const [whole, fraction = ''] = String(value).split('.');
    const tail = fraction.replace(/0+$/, '');
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (tail ? '.' + tail : '');
  }
  money(value: PropDecimal | null | undefined) {
    return value === null || value === undefined
      ? 'Not provided'
      : this.currency() + ' ' + this.format(value);
  }
  showError(e: { error?: { message?: string; errors?: unknown }; status?: number }) {
    const errors = e.error?.errors;
    this.error.set(
      [
        e.error?.message ?? 'The request failed. Your entered information is preserved.',
        ...(Array.isArray(errors) ? errors.filter((x): x is string => typeof x === 'string') : []),
      ].join('\n'),
    );
  }
  ready() {
    const c = this.saved();
    if (!c || this.busy()) return;
    this.saving.set(true);
    this.api
      .ready(c.contractId, c.details.version)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({ next: (r) => this.hydrate(r), error: (e) => this.showError(e) });
  }
  configure(kind: 'frequency' | 'reserves' | 'profit') {
    const contract = this.saved();
    if (!contract || contract.isBackOfficer) return;
    this.dialog
      .open(ProportionalConfigDialogComponent, {
        width: '900px',
        maxWidth: '95vw',
        disableClose: true,
        data: { contract, kind },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((r: PropContract | undefined) => {
        if (r) this.hydrate(r);
      });
  }
  panel(panel?: ContractPanelItem) {
    const c = this.saved();
    if (!c || c.isBackOfficer) return;
    this.dialog
      .open(ContractPanelDialogComponent, {
        width: '850px',
        maxWidth: '95vw',
        disableClose: true,
        data: { contractId: c.contractId, panel },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (ok) this.load(c.contractId);
      });
  }
  confirmPanel(panelId: number) {
    const c = this.saved();
    if (!c || this.busy()) return;
    this.saving.set(true);
    this.refs
      .confirmContractPanel(c.contractId, panelId)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({ next: () => this.load(c.contractId), error: (e) => this.showError(e) });
  }
  bind() {
    const c = this.saved();
    if (!c || this.busy()) return;
    this.saving.set(true);
    this.refs
      .startBindingPhase(c.contractId)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({ next: () => this.load(c.contractId), error: (e) => this.showError(e) });
  }
  openStatement(statement: PropStatement) {
    const contract = this.saved();
    if (!contract) return;
    this.dialog
      .open(ProportionalStatementDialogComponent, {
        width: '1100px',
        maxWidth: '96vw',
        disableClose: true,
        data: { contract, statement },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((r: PropContract | undefined) => {
        if (r) this.hydrate(r);
      });
  }
  canDeactivate() {
    return !this.form.dirty || confirm('Leave this page and discard unsaved treaty changes?');
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    if (this.form.dirty) event.preventDefault();
  }
}
