import { FormControl } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError, Subject } from 'rxjs';
import { ContractsService } from '../../shared/services/contracts.service';
import { DocumentsService } from '../../shared/services/documents.service';
import { ToastrService } from 'ngx-toastr';
import { XolContractComponent } from './xol-contract.component';
import { XolLayersComponent } from './xol-layers.component';
import { XolLayerModalComponent } from './xol-layer-modal.component';
import { XolContractResponse, emptyXolLayer } from '../../shared/models/xol.model';
describe('XOL contract form', () => {
  const api = {
    getCurrencies: vi.fn(() => of([])),
    searchCedents: vi.fn(() => of({ items: [] })),
    getXolContract: vi.fn(),
    getXolOptions: vi.fn(() => of({ xolTypes: [], lossBases: [] })),
    getMainCovers: vi.fn(() => of([])),
    getCoverageChildren: vi.fn(() => of([])),
    saveXolContract: vi.fn(),
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [XolContractComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ContractsService, useValue: api },
      ],
    }).compileComponents();
  });
  it('uses the requested section order and omits contract type from General Information', () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(
      [...fixture.nativeElement.querySelectorAll('form h2')].map((x: any) => x.textContent),
    ).toEqual([
      'General Information',
      'Treaty Terms',
      'Participation',
      'Contract Layers',
      'Internal Memo',
    ]);
    expect(text).not.toContain('Type of business');
    expect(text).not.toContain('XOL type');
    expect(fixture.nativeElement.querySelector('[formControlName="xolType"]')).toBeNull();
    expect(fixture.componentInstance.form.valid).toBe(true);
    fixture.componentInstance.form.patchValue({
      inceptionDate: '2026-12-01',
      expiryDate: '2026-01-01',
    });
    expect(fixture.componentInstance.form.invalid).toBe(true);
  });
  it('preserves draft data after an API failure and prevents overlapping submissions', () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.name.setValue('Unsaved treaty');
    api.saveXolContract.mockReturnValue(
      throwError(() => ({
        status: 400,
        error: { message: 'Invalid dates', errors: ['Expiry must follow inception'] },
      })),
    );
    c.save(true);
    expect(c.form.controls.name.value).toBe('Unsaved treaty');
    expect(c.error()).toContain('Invalid dates');
    expect(c.saving()).toBe(false);
    api.saveXolContract.mockClear();
    c.saving.set(true);
    c.save(true);
    expect(api.saveXolContract).not.toHaveBeenCalled();
  });
  it('shows field validation errors at the bottom without losing the entered draft', () => {
    const f = TestBed.createComponent(XolContractComponent);
    f.detectChanges();
    f.componentInstance.form.controls.name.setValue('Preserve draft');
    api.saveXolContract.mockReturnValue(
      throwError(() => ({
        status: 400,
        error: {
          title: 'Validation failed',
          errors: { 'Layers[0].Cover': ['Cover is required.'] },
        },
      })),
    );
    f.componentInstance.save(true);
    f.detectChanges();
    const alert = f.nativeElement.querySelector('aside[role="alert"]') as HTMLElement;
    expect(alert.classList.contains('bottom-4')).toBe(true);
    expect(alert.textContent).toContain('Cover is required.');
    expect(f.componentInstance.form.controls.name.value).toBe('Preserve draft');
    (alert.querySelector('[aria-label="Dismiss error"]') as HTMLButtonElement).click();
    f.detectChanges();
    expect(f.nativeElement.querySelector('aside[role="alert"]')).toBeNull();
  });
  it('clears the selected cedent immediately when search text changes', () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.counterpartyId.setValue(123);
    c.cedentSearch.setValue('Different cedent');
    expect(c.form.controls.counterpartyId.value).toBeNull();
  });
  it('renders a newly added layer immediately after the dialog closes', async () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const closed = new Subject<any>();
    vi.spyOn(fixture.debugElement.injector.get(MatDialog), 'open').mockReturnValue({
      afterClosed: () => closed,
    } as any);
    fixture.componentInstance.editLayer();
    closed.next({ ...emptyXolLayer(), cover: '1400000', retention: '200000' });
    await fixture.whenStable();
    fixture.checkNoChanges();
    expect(fixture.nativeElement.textContent).not.toContain('No layers yet.');
    expect(fixture.componentInstance.previewLayers()).toHaveLength(1);
  });
  it.each(['Cancel', 'Close', 'Escape', 'Backdrop'])(
    'discards layer edits on %s without changing the contract or saving',
    async (action) => {
      const fixture = TestBed.createComponent(XolContractComponent);
      fixture.detectChanges();
      const c = fixture.componentInstance;
      c.editing.set(false);
      const original = {
        ...emptyXolLayer(),
        id: 51,
        cover: '1000',
        retention: '100',
        numberOfInstallments: 1,
        installments: [
          { sequence: 1, amount: '500', expectedSettlementDate: null, settlementDate: null },
        ],
      };
      c.layers.push(new FormControl(original, { nonNullable: true }));
      c.form.markAsPristine();
      const save = vi.spyOn(c, 'save').mockImplementation(() => {});
      c.editLayer(original);
      await fixture.whenStable();
      const ref = fixture.debugElement.injector.get(MatDialog).openDialogs.at(-1)!;
      const modal = ref.componentInstance as XolLayerModalComponent;
      modal.form.controls.cover.setValue('2000');
      modal.installments.at(0).controls.amount.setValue('999');
      if (action === 'Cancel')
        (
          [...document.querySelectorAll('mat-dialog-container button')].find(
            (b) => b.textContent?.trim() === 'Cancel',
          ) as HTMLButtonElement
        ).click();
      if (action === 'Close')
        (
          document.querySelector('[aria-label="Close layer without saving"]') as HTMLButtonElement
        ).click();
      if (action === 'Escape')
        document
          .querySelector('mat-dialog-container')!
          .dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
          );
      if (action === 'Backdrop')
        (document.querySelector('.cdk-overlay-backdrop') as HTMLElement).click();
      await fixture.whenStable();
      expect(fixture.debugElement.injector.get(MatDialog).openDialogs).toHaveLength(0);
      expect(c.layers.getRawValue()).toEqual([original]);
      expect(original.installments[0].amount).toBe('500');
      expect(c.form.pristine).toBe(true);
      expect(save).not.toHaveBeenCalled();
    },
  );
  it('adds no unfinished layer on cancel and saves a completed layer only once', async () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.editing.set(false);
    const save = vi.spyOn(c, 'save').mockImplementation(() => {});
    const dialogs = fixture.debugElement.injector.get(MatDialog);
    c.editLayer();
    await fixture.whenStable();
    let ref = dialogs.openDialogs.at(-1)!;
    (ref.componentInstance as XolLayerModalComponent).form.controls.cover.setValue('1000');
    (
      document.querySelector('[aria-label="Close layer without saving"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();
    expect(c.layers.length).toBe(0);
    expect(save).not.toHaveBeenCalled();
    c.editLayer();
    await fixture.whenStable();
    ref = dialogs.openDialogs.at(-1)!;
    (ref.componentInstance as XolLayerModalComponent).form.patchValue({
      cover: '1000',
      retention: '100',
    });
    const button = [...document.querySelectorAll('mat-dialog-container button')].find(
      (b) => b.textContent?.trim() === 'Save layer',
    ) as HTMLButtonElement;
    button.click();
    button.click();
    await fixture.whenStable();
    expect(c.layers.length).toBe(1);
    expect(save).toHaveBeenCalledExactlyOnceWith(true);
    expect(c.layers.at(0).value).toEqual(
      expect.objectContaining({ cover: '1000', retention: '100' }),
    );
  });
  it('uses the Facultative coverage selector and maps its selected hierarchy to the XOL payload', async () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const cover = {
      id: 1,
      code: 'PD',
      name: 'Property',
      level: 'MAIN_COVER',
      parentId: null,
      relationType: null,
      isMandatory: false,
      hasSlip: false,
    } as const;
    c.references.coverageCatalog.set([cover]);
    c.references.openCoverageDropdown();
    c.references.toggleMainCover(cover);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-contract-coverage-selector')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#sectionSearch')).toBeNull();
    expect(fixture.nativeElement.querySelector('#extensionSearch')).toBeNull();
    expect(api.getCoverageChildren).not.toHaveBeenCalled();
    expect(c.form.controls.coverageSelection.getRawValue()).toEqual({
      primaryMainCoverId: 1,
      coverageIds: [1],
      mainCoverId: 1,
      sectionIds: [],
      extensionIds: [],
    });
    api.saveXolContract.mockReturnValue(throwError(() => ({ status: 400 })));
    c.save(true);
    expect(api.saveXolContract).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({
        coverageSelection: {
          primaryMainCoverId: 1,
          coverageIds: [1],
          mainCoverId: 1,
          sectionIds: [],
          extensionIds: [],
        },
      }),
    );
    c.references.removeMainCover(1);
    expect(c.references.selectedCoverageIds()).toEqual([]);
  });
  it('opens a searchable country checklist and saves the selected exclusions', async () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const picker = fixture.nativeElement.querySelector('.country-picker') as HTMLDetailsElement;
    expect(picker.open).toBe(false);
    (picker.querySelector('summary') as HTMLElement).click();
    expect(picker.open).toBe(true);
    c.countrySearch.set('Tunisia');
    await fixture.whenStable();
    const checkbox = picker.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(picker.querySelectorAll('input[type="checkbox"]')).toHaveLength(1);
    checkbox.click();
    await fixture.whenStable();
    expect(c.form.controls.territoriesExcluded.value).toBe('Tunisia');
    c.countrySearch.set('France');
    await fixture.whenStable();
    (picker.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
    await fixture.whenStable();
    expect(c.excludedCountries()).toEqual(['Tunisia', 'France']);
    expect(c.form.dirty).toBe(true);
    api.saveXolContract.mockReturnValue(throwError(() => ({ status: 400 })));
    c.save(true);
    expect(api.saveXolContract).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ territoriesExcluded: 'Tunisia; France' }),
    );
    c.toggleExcludedCountry('Tunisia');
    expect(c.form.controls.territoriesExcluded.value).toBe('France');
  });
  it('restores saved country selections and preserves historical free-text exclusions', () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.controls.territoriesExcluded.setValue('Tunisia; France');
    expect(c.excludedCountries()).toEqual(['Tunisia', 'France']);
    c.form.controls.territoriesExcluded.setValue('Tunisia, France');
    expect(c.excludedCountries()).toEqual(['Tunisia', 'France']);
    c.form.controls.territoriesExcluded.setValue('Legacy region, special wording');
    c.toggleExcludedCountry('Tunisia');
    expect(c.form.controls.territoriesExcluded.value).toBe(
      'Legacy region, special wording; Tunisia',
    );
    expect(c.visibleCountries()).toContain('Legacy region, special wording');
  });
  it('loads a saved overview by its real ID and cancels a stale route request', () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const first = new Subject<XolContractResponse>();
    const second = new Subject<XolContractResponse>();
    api.getXolContract.mockReturnValueOnce(first).mockReturnValueOnce(second);
    c.load(73);
    c.load(74);
    const raw = c.form.getRawValue();
    const response: XolContractResponse = {
      contractId: 74,
      umr: 'IT26-X-PD-0074',
      status: 'Draft',
      cedentName: 'Saved cedent',
      currencyCode: 'TND',
      currencyDecimalPlaces: 3,
      canEdit: true,
      coverages: [],
      layers: [],
      panels: [],
      details: {
        ...raw,
        counterpartyId: 9,
        name: 'Saved XOL',
        saveDraft: true,
        version: 1,
        xolType: null,
        participationShareBasis: null,
        coverageSelection: null,
      },
    };
    second.next(response);
    first.next({ ...response, contractId: 73 });
    expect(c.contract()?.contractId).toBe(74);
    expect(c.cedent).toBe('Saved cedent');
    expect(c.editing()).toBe(false);
    expect(c.form.pristine).toBe(true);
  });
  it('uses signed share rather than written share for layer and installment previews', () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.form.patchValue({ writtenSharePct: '15', signedSharePct: '10' });
    c.layers.push(
      new FormControl(
        {
          ...emptyXolLayer(),
          cover: '4000000',
          retention: '1000000',
          installments: [
            { sequence: 1, expectedSettlementDate: null, settlementDate: null, amount: '32000' },
          ],
        },
        { nonNullable: true },
      ),
    );
    expect(c.previewLayers()[0].ourShareAmount).toBe('500000.00000000');
    expect(c.previewLayers()[0].installments[0].dueToUsAmount).toBe('3200.00000000');
    c.form.controls.signedSharePct.setValue('0');
    expect(c.previewLayers()[0].ourShareAmount).toBe('0.00000000');
    c.form.controls.signedSharePct.setValue(null);
    expect(c.previewLayers()[0].ourShareAmount).toBeNull();
    api.saveXolContract.mockReturnValue(throwError(() => ({ status: 400 })));
    c.save(true);
    expect(api.saveXolContract).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ participationShareBasis: 'Signed' }),
    );
  });
  it('does not generate a UMR on the client', () => {
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.contract()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Not generated yet');
  });
  it('opens the adjustment for the selected layer beside its unchanged history table', async () => {
    TestBed.overrideProvider(DocumentsService, { useValue: { getDocuments: () => of([]) } });
    TestBed.overrideProvider(ToastrService, { useValue: { error: vi.fn(), success: vi.fn() } });
    const fixture = TestBed.createComponent(XolContractComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.layers.push(
      new FormControl(
        { ...emptyXolLayer(), id: 1, cover: '1000', retention: '100' },
        { nonNullable: true },
      ),
    );
    c.layers.push(
      new FormControl(
        { ...emptyXolLayer(), id: 2, cover: '1000', retention: '1100' },
        { nonNullable: true },
      ),
    );
    const layers = c.previewLayers();
    c.contract.set({
      contractId: 30,
      umr: 'XOL-30',
      status: 'Bound',
      cedentName: 'Cedent',
      currencyCode: 'TND',
      currencyDecimalPlaces: 3,
      canEdit: false,
      canApplyAdjustment: true,
      details: {
        ...c.form.getRawValue(),
        coverageSelection: null,
        saveDraft: false,
        version: 1,
        xolType: null,
        participationShareBasis: 'Signed',
      },
      coverages: [],
      layers,
      panels: [],
    });
    c.form.markAsPristine();
    c.editing.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    const open = vi
      .spyOn(fixture.debugElement.injector.get(MatDialog), 'open')
      .mockReturnValue({ afterClosed: () => of(undefined) } as any);
    const buttons = [...fixture.nativeElement.querySelectorAll('button')].filter(
      (b: any) => b.textContent.trim() === 'Add adjustment',
    ) as HTMLButtonElement[];
    expect(buttons).toHaveLength(2);
    buttons[1].click();
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ contractId: 30, initialLayerId: 2 }),
      }),
    );
    expect(
      fixture.nativeElement.querySelectorAll('[aria-label="Layer year-end adjustments"]'),
    ).toHaveLength(2);
  });
  it.each([
    ['10.00000000', '5.00000000', '10%', '5%'],
    ['10.12345678', '0.00000001', '10.12345678%', '0.00000001%'],
    ['0.00000000', null, '0%', 'Not provided'],
  ])(
    'formats reinsurer shares without unnecessary zeros while preserving precision (%s)',
    async (written, signed, expectedWritten, expectedSigned) => {
      TestBed.overrideProvider(DocumentsService, { useValue: { getDocuments: () => of([]) } });
      TestBed.overrideProvider(ToastrService, { useValue: { error: vi.fn(), success: vi.fn() } });
      const fixture = TestBed.createComponent(XolContractComponent);
      fixture.detectChanges();
      const c = fixture.componentInstance;
      c.contract.set({
        contractId: 30,
        umr: 'XOL-30',
        status: 'PlacementInProgress',
        cedentName: 'Cedent',
        currencyCode: 'JPY',
        currencyDecimalPlaces: 0,
        canEdit: false,
        details: {
          ...c.form.getRawValue(),
          coverageSelection: null,
          name: 'Sample XOL Treaty',
          inceptionDate: '2026-01-01',
          expiryDate: '2026-12-31',
          saveDraft: false,
          version: 1,
          xolType: null,
          participationShareBasis: 'Signed',
        },
        coverages: [],
        layers: [],
        panels: [
          {
            id: 6,
            name: 'AMI',
            status: 'Confirmed',
            writtenSharePct: written,
            signedSharePct: signed,
            brokeragePct: '2.50000000',
            layers: [
              {
                layerId: 1,
                number: 1,
                status: 'In progress',
                mdp: signed == null ? null : '5000',
                brokerageAmount: signed == null ? null : '125',
                netPremium: signed == null ? null : '4875',
                cover: signed == null ? null : '400000',
                retention: signed == null ? null : '100000',
                capacity: signed == null ? null : '500000',
                epi: signed == null ? null : '200000',
              },
            ],
          },
        ],
      });
      c.editing.set(false);
      c.selectedPanel.set(6);
      fixture.detectChanges();
      await fixture.whenStable();
      const shares = [
        ...fixture.nativeElement.querySelectorAll('[aria-label="Reinsurer participation"] dd'),
      ].map((dd: any) => dd.textContent.trim());
      expect(shares).toEqual([expectedWritten, expectedSigned]);
      expect(fixture.nativeElement.textContent).toContain('Brokerage: 2.5%');
      expect(c.contract()!.panels[0].writtenSharePct).toBe(written);
      expect(fixture.nativeElement.textContent).toContain('Contract information');
      expect(fixture.nativeElement.textContent).toContain('Sample XOL Treaty');
      expect(fixture.nativeElement.textContent).toContain('01/01/2026');
      const table = fixture.nativeElement.querySelector(
        '[aria-label="Reinsurer layer premiums"]',
      ) as HTMLTableElement;
      expect(table.querySelector('thead')!.textContent).not.toContain('(100%)');
      expect(table.textContent).toContain(signed == null ? 'Not provided' : 'JPY 5 000');
    },
  );
});
describe('XOL installment table', () => {
  it('expands saved installments and displays server statuses and missing settlement date', async () => {
    await TestBed.configureTestingModule({ imports: [XolLayersComponent] }).compileComponents();
    const fixture = TestBed.createComponent(XolLayersComponent);
    fixture.componentRef.setInput('layers', [
      {
        id: 1,
        number: 1,
        status: 'Awaiting activation',
        canActivate: true,
        details: { ...emptyXolLayer(), numberOfInstallments: 1 },
        capacity: 5000000,
        ourSharePct: null,
        ourShareAmount: null,
        dueToUsCover: null,
        dueToUsRetention: null,
        dueToUsEpi: null,
        dueToUsMdp: null,
        dueToUsCashLoss: null,
        rolPct: 2.63,
        installments: [
          {
            details: {
              sequence: 1,
              expectedSettlementDate: '2026-01-01',
              settlementDate: null,
              amount: 32000,
            },
            status: 'Overdue',
            dueToUsAmount: null,
          },
        ],
      },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Not paid');
    const activation = [...fixture.nativeElement.querySelectorAll('button')].find((b: any) =>
      b.textContent.includes('Activate layer'),
    ) as HTMLButtonElement;
    const activated = vi.fn();
    fixture.componentInstance.activate.subscribe(activated);
    activation.click();
    expect(activated).toHaveBeenCalledWith(1);
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    expect(activation.disabled).toBe(true);
    const arrow = fixture.nativeElement.querySelector(
      '[aria-label="Installments for layer 1"]',
    ) as HTMLButtonElement;
    expect(arrow.classList.contains('h-6')).toBe(true);
    expect(arrow.querySelector('svg')?.getAttribute('width')).toBe('12');
    expect(arrow.getAttribute('aria-expanded')).toBe('false');
    (fixture.nativeElement.querySelector('tbody tr') as HTMLTableRowElement).click();
    fixture.detectChanges();
    expect(arrow.getAttribute('aria-expanded')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('table[aria-label="Installments for layer 1"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('01/01/2026');
    expect(fixture.nativeElement.textContent).toContain('Not paid');
    expect(fixture.nativeElement.textContent).toContain('Overdue');
    expect(fixture.nativeElement.textContent).toContain('Signed share not provided');
  });
});
