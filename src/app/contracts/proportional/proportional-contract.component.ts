import { ContractNumberDirective } from '../shared/contract-number.directive';
import { quotaShareRetention } from './quota-share-retention';
import { PropPanelStatementView } from '../../shared/models/proportional.model';
import { formatContractNumber } from '../shared/contract-number';
import { serviceErrorMessages } from '../shared/service-error';
import { ContractPanelDialogComponent } from '../shared/contract-panel-dialog.component';
import { ContractPanelItem } from '../../shared/models/contract.model';
import { ProportionalStatementDialogComponent } from './proportional-statement-dialog.component';
import { ProportionalConfigDialogComponent } from './proportional-config-dialog.component';
import { statementDisplayNumber, statementLetter } from './proportional-statement-number';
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
import { MatMenuModule } from '@angular/material/menu';
import {
  Subscription,
  catchError,
  debounceTime,
  finalize,
  forkJoin,
  map,
  of,
  switchMap,
} from 'rxjs';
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
const text = () =>
  new FormControl('', { nonNullable: true, validators: [Validators.maxLength(255)] });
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
    MatMenuModule,
    ContractStyleDirective,
    ContractNumberDirective,
    ContractCreationStepperComponent,
    ContractCedentSelectorComponent,
    ContractCoverageSelectorComponent,
    DocumentAttachmentsComponent,
  ],
  templateUrl: './proportional-contract.component.html',
})
export class ProportionalContractComponent implements OnInit {
  private surplusEditedFields: ('cedentRetention' | 'maximumCession' | 'numberOfSurplusLines')[] =
    [];
  private surplusRevision = 0;
  readonly surplusPreviewError = signal('');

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
  readonly errorDetails = signal<string[]>([]);
  readonly showErrorToast = signal(false);
  readonly currencies = signal<CurrencyReference[]>([]);
  readonly maximumCessionEdited = signal(false);
  readonly financials = signal<PropFinancials | null>(null);
  readonly selectedPanel = signal<number | null>(null);
  readonly expandedStatementGroups = signal<Record<string, boolean>>({});
  readonly statementGroups = computed(() => {
    const groups = new Map<string, { key: string; statements: PropStatement[] }>();
    for (const statement of this.saved()?.statements ?? []) {
      const key = statement.periodStart + '/' + statement.periodEnd;
      if (!groups.has(key)) groups.set(key, { key, statements: [] });
      groups.get(key)!.statements.push(statement);
    }
    return [...groups.values()]
      .map((group) => ({
        ...group,
        statements: group.statements.sort((a, b) => a.number - b.number || a.id - b.id),
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
  });
  visibleStatements(group: { key: string; statements: PropStatement[] }) {
    return this.expandedStatementGroups()[group.key]
      ? group.statements
      : group.statements.slice(0, 1);
  }
  toggleStatementGroup(key: string) {
    this.expandedStatementGroups.update((values) => ({ ...values, [key]: !values[key] }));
  }
  statementTableLabel(statement: PropStatement, group: { statements: PropStatement[] }) {
    const index = group.statements.findIndex((row) => row.id === statement.id);
    return index > 0 ? statementLetter(index) : String(statement.number);
  }
  canDeleteStatement(statement: PropStatement) {
    return (
      ['Draft', 'NotReceived', 'Submitted'].includes(statement.status) &&
      (statement.status === 'Submitted' || !statement.receivingDate) &&
      !statement.settledDate &&
      (statement.canDelete ?? !statement.editBlockedReason)
    );
  }
  deleteStatement(statement: PropStatement) {
    const contract = this.saved();
    if (
      !contract?.isBackOfficer ||
      this.busy() ||
      this.kind() !== 'Surplus' ||
      !this.canDeleteStatement(statement)
    )
      return;
    const group = this.statementGroups().find((item) =>
      item.statements.some((row) => row.id === statement.id),
    );
    if (!group || group.statements[0].id === statement.id) return;
    const confirmation =
      statement.status === 'Submitted'
        ? `Delete submitted statement ${statementDisplayNumber(contract, statement)} and reverse its financial effects?`
        : `Delete draft statement ${statementDisplayNumber(contract, statement)}?`;
    if (!window.confirm(confirmation)) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .deleteStatement(contract.contractId, statement.id, contract.details.version)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (updated) => this.hydrate(updated),
        error: (error) => this.showError(error),
      });
  }
  addStatement(statement: PropStatement) {
    const contract = this.saved();
    if (!contract?.isBackOfficer || this.busy()) return;
    this.saving.set(true);
    this.api
      .prepareAdditionalStatement(contract.contractId, statement.id)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (pending) => this.openStatement(pending, statement.id),
        error: (error) => this.showError(error),
      });
  }

  readonly activePanel = computed(
    () => this.saved()?.panels.find((panel) => panel.idPanel === this.selectedPanel()) ?? null,
  );
  readonly panelOverview = computed(
    () =>
      this.saved()?.panelOverviews?.find((panel) => panel.panelId === this.selectedPanel()) ?? null,
  );
  readonly overviewFinancials = computed(() =>
    this.activePanel()
      ? (this.panelOverview()?.financials ?? null)
      : (this.saved()?.financials ?? null),
  );
  readonly overviewDetails = computed(() => {
    const c = this.saved();
    if (!c) return null;
    const p = this.activePanel();
    if (!p) return c.details;
    const view = this.panelOverview();
    return {
      ...c.details,
      epi: view?.epi ?? null,
      capacity: view?.financials.capacity ?? null,
      limitOfLiability: view?.limitOfLiability ?? null,
      cedentRetention: view?.cedentRetention ?? null,
      maximumCession: view?.maximumCession ?? null,
      limitCapacity: view?.limitCapacity ?? null,
      writtenSharePct: p.writtenSharePct,
      signedSharePct: p.signedSharePct,
    };
  });
  readonly mainCoverages = computed(
    () =>
      this.saved()?.coverages.filter((c) =>
        ['MAIN_COVER', 'MAIN', 'BRANCH'].includes(String(c.level).toUpperCase()),
      ) ?? [],
  );
  statementAmount(statement: PropStatement) {
    return this.activePanel()
      ? (this.panelOverview()?.statements.find((s) => s.statementId === statement.id)?.amount ??
          null)
      : statement.shareAmount;
  }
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
  readonly references = new ContractReferenceState(() => this.form, this.refs, this.destroy, true);
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  private readonly snapshotRevision = signal(0);
  readonly value = computed(() => {
    this.formValue();
    this.snapshotRevision();
    return this.form.getRawValue();
  });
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
    this.form.controls.cessionPct.valueChanges
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((value) => {
        if (this.kind() === 'QuotaShare')
          this.form.controls.retentionPct.setValue(quotaShareRetention(value), {
            emitEvent: false,
          });
      });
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
        switchMap(() => {
          const revision = this.surplusRevision;
          return this.editing()
            ? this.api.preview(this.request(true)).pipe(
                map((result) => ({ result, revision, error: null as unknown })),
                catchError((error: unknown) => of({ result: null, revision, error })),
              )
            : of({ result: null, revision, error: null });
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe(({ result, revision, error }) => {
        if (!this.editing() || revision !== this.surplusRevision) return;
        if (result || this.kind() === 'Surplus') this.financials.set(result);
        if (this.kind() === 'Surplus') {
          this.surplusPreviewError.set(
            error
              ? serviceErrorMessages(error, 'Unable to calculate Surplus values.').join(' ')
              : '',
          );
          const request = this.request(true);
          const values = {
            cedentRetention: result?.retentionAmount ?? null,
            maximumCession: result?.cessionAmount ?? null,
            numberOfSurplusLines: result?.numberOfSurplusLines ?? null,
          };
          for (const key of [
            'cedentRetention',
            'maximumCession',
            'numberOfSurplusLines',
          ] as const) {
            if (request[key] == null)
              this.form.controls[key].setValue(values[key] as never, { emitEvent: false });
          }
          this.snapshotRevision.update((value) => value + 1);
        }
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
    this.maximumCessionEdited.set(
      r.financials.maximumCessionIsManual ?? r.details.maximumCession != null,
    );
    this.surplusEditedFields = this.maximumCessionEdited()
      ? ['cedentRetention', 'maximumCession']
      : ['cedentRetention', 'numberOfSurplusLines'];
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
      maximumCession: this.maximumCessionEdited() ? r.maximumCession : null,
      inceptionDate: r.inceptionDate || null,
      expiryDate: r.expiryDate || null,
      receptionDate: r.receptionDate || null,
      coverageSelection: primary
        ? {
            ...r.coverageSelection,
            primaryMainCoverId: primary,
            mainCoverId: primary,
            sectionIds: [],
            extensionIds: [],
          }
        : null,
    };
    if (this.kind() === 'Surplus' && this.surplusEditedFields.length) {
      for (const key of ['cedentRetention', 'maximumCession', 'numberOfSurplusLines'] as const) {
        if (!this.surplusEditedFields.includes(key)) result[key] = null;
      }
    }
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
    this.errorDetails.set([]);
    this.showErrorToast.set(false);
    const errors = this.validationErrors(draft);
    if (errors.length) {
      this.notifyErrors(errors);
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
  format(value: PropDecimal | null | undefined, digits = 3) {
    return formatContractNumber(value, digits) || 'Not provided';
  }
  money(value: PropDecimal | null | undefined) {
    return value === null || value === undefined || value === ''
      ? 'Not provided'
      : this.currency() + ' ' + this.format(value);
  }
  private readonly fieldLabels: Record<string, string> = {
    name: 'Contract name',
    counterpartyId: 'Cedent',
    currencyId: 'Currency',
    inceptionDate: 'Inception date',
    expiryDate: 'Expiry date',
    receptionDate: 'Reception date',
    capacity: 'Treaty capacity',
    limitOfLiability: 'Limit of liability',
    epi: 'EPI',
    retentionPct: 'Retention percentage',
    cessionPct: 'Cession percentage',
    cedentRetention: 'Cedent retention',
    maximumCession: 'Maximum cession',
    limitCapacity: 'Limit capacity',
    coInsurancePct: 'Co-insurance percentage',
    numberOfSurplusLines: 'Number of surplus lines',
    startingCommissionPct: 'Starting commission',
    minimumCommissionPct: 'Minimum commission',
    maximumCommissionPct: 'Maximum commission',
    minimumLossRatioPct: 'Minimum loss ratio',
    maximumLossRatioPct: 'Maximum loss ratio',
    writtenSharePct: 'Written share',
    signedSharePct: 'Signed share',
    memo: 'Internal memo',
  };
  validationErrors(draft: boolean): string[] {
    const messages: string[] = [];
    for (const [key, control] of Object.entries(this.form.controls)) {
      if (!control.invalid || key === 'coverageSelection') continue;
      const label = this.fieldLabels[key] ?? key;
      const errors = control.errors ?? {};
      if (errors['min']) messages.push(label + ' must be at least ' + errors['min'].min + '.');
      if (errors['max']) messages.push(label + ' must be at most ' + errors['max'].max + '.');
      if (errors['maxlength'])
        messages.push(
          label + ' must contain at most ' + errors['maxlength'].requiredLength + ' characters.',
        );
      if (errors['pattern'])
        messages.push(
          label +
            (key === 'numberOfSurplusLines'
              ? ' must be a whole number.'
              : ' must be a valid number with at most three decimal places.'),
        );
    }
    if (this.form.hasError('periodOrder'))
      messages.push('Expiry date cannot be earlier than inception date.');
    if (!draft) {
      const required = [
        'name',
        'counterpartyId',
        'currencyId',
        'inceptionDate',
        'expiryDate',
        ...(this.kind() === 'QuotaShare' ? ['capacity', 'retentionPct', 'cessionPct'] : []),
        ...(this.form.controls.commissionType.value === 'SlidingScale'
          ? this.slidingFields.map((f) => f.key)
          : []),
      ];
      for (const key of required) {
        const value = this.form.get(key)?.value;
        if (value === null || value === undefined || (typeof value === 'string' && !value.trim()))
          messages.push((this.fieldLabels[key] ?? key) + ' is required.');
      }
      if (this.kind() === 'Surplus') {
        const request = this.request(false);
        if (
          [request.cedentRetention, request.maximumCession, request.numberOfSurplusLines].filter(
            (value) => value !== null && value !== '',
          ).length < 2
        )
          messages.push(
            'Enter any two of cedent retention, maximum cession and number of surplus lines.',
          );
      }
      if (!this.request(false).coverageSelection) messages.push('Select at least one coverage.');
    }
    if (this.form.controls.coverageSelection.invalid)
      messages.push('Check the selected coverage and its required sections and extensions.');
    return [...new Set(messages)];
  }
  private notifyErrors(messages: string[]) {
    this.errorDetails.set(messages);
    this.error.set(messages.join('\n'));
    this.showErrorToast.set(true);
  }
  showError(error: unknown) {
    this.notifyErrors(
      serviceErrorMessages(error, 'The request failed. Your entered information is preserved.'),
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
  surplusFieldEdited(key: 'cedentRetention' | 'maximumCession' | 'numberOfSurplusLines') {
    this.surplusEditedFields = this.surplusEditedFields.filter((field) => field !== key);
    const value = this.form.controls[key].value;
    if (value !== null && value !== '') this.surplusEditedFields.push(key);
    this.surplusEditedFields = this.surplusEditedFields.slice(-2);
    this.maximumCessionEdited.set(this.surplusEditedFields.includes('maximumCession'));
    this.surplusPreviewError.set('');
    this.surplusRevision++;
  }
  useCalculatedCession() {
    this.surplusEditedFields = ['cedentRetention', 'numberOfSurplusLines'];
    this.maximumCessionEdited.set(false);
    this.surplusRevision++;
    this.form.controls.maximumCession.setValue(null);
  }
  configurationFilled(kind: 'frequency' | 'reserves' | 'profit'): boolean {
    const contract = this.saved();
    if (!contract) return false;
    if (kind === 'frequency') return contract.frequency !== null;
    if (kind === 'reserves') return contract.reserves.some((reserve) => reserve.ratePct != null);
    return contract.profitCommission?.ratePct != null;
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
        data: { contractId: c.contractId, panel, currencyCode: c.currencyCode },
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
  openStatement(statement: PropStatement, additionalSourceId?: number) {
    const contract = this.saved();
    const panel = this.activePanel();
    if (!contract) return;
    if (panel && additionalSourceId === undefined) {
      if (this.busy()) return;
      this.saving.set(true);
      this.api
        .panelStatement(contract.contractId, panel.idPanel, statement.id)
        .pipe(
          finalize(() => this.saving.set(false)),
          takeUntilDestroyed(this.destroy),
        )
        .subscribe({
          next: (view) => this.showStatement(view.statement, undefined, view),
          error: (error) => this.showError(error),
        });
      return;
    }
    this.showStatement(statement, additionalSourceId);
  }
  private showStatement(
    statement: PropStatement,
    additionalSourceId?: number,
    panelView?: PropPanelStatementView,
  ) {
    const contract = this.saved();
    if (!contract) return;
    this.dialog
      .open(ProportionalStatementDialogComponent, {
        width: '1100px',
        maxWidth: '96vw',
        disableClose: true,
        data: { contract, statement, additionalSourceId, panelView },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((r: PropContract | undefined) => {
        if (r) {
          this.hydrate(r);
          if (additionalSourceId !== undefined) {
            this.expandedStatementGroups.update((values) => ({
              ...values,
              [statement.periodStart + '/' + statement.periodEnd]: true,
            }));
          }
        }
      });
  }
  canDeactivate() {
    return !this.form.dirty || confirm('Leave this page and discard unsaved treaty changes?');
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    if (this.form.dirty) event.preventDefault();
  }
}
