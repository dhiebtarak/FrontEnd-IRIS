import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ToastrService } from 'ngx-toastr';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, Subject, throwError } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { ProportionalContractComponent } from './proportional-contract.component';
import { ProportionalService } from '../../shared/services/proportional.service';
import { ContractsService } from '../../shared/services/contracts.service';
import { PropContract, PropStatement } from '../../shared/models/proportional.model';
describe('Shared Proportional treaty forms', () => {
  const api = {
    preview: vi.fn(() =>
      of({
        numberOfSurplusLines: null as number | null,
        capacity: '5000000',
        retentionAmount: '1250000',
        cessionAmount: '3750000',
        percentagesTotalValid: true,
      }),
    ),
    save: vi.fn(),
    addStatement: vi.fn(),
    prepareAdditionalStatement: vi.fn(),
    panelStatement: vi.fn(),
    deleteStatement: vi.fn(),
  };
  const refs = {
    getCurrencies: () => of([]),
    getMainCovers: () => of([]),
    getCoverageChildren: vi.fn(() => of([])),
    searchCedents: () => of({ items: [] }),
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProportionalContractComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } },
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ProportionalService, useValue: api },
        { provide: ContractsService, useValue: refs },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {}, paramMap: convertToParamMap({ kind: 'QuotaShare' }) },
            paramMap: of(convertToParamMap({ kind: 'QuotaShare' })),
          },
        },
      ],
    }).compileComponents();
  });
  it('reuses the Facultative cedent/coverage components and section order', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    expect(f.nativeElement.querySelector('app-contract-cedent-selector')).not.toBeNull();
    expect(f.nativeElement.querySelector('app-contract-coverage-selector')).not.toBeNull();
    expect(
      Array.from(f.nativeElement.querySelectorAll('form h2')).map(
        (e) => (e as HTMLElement).textContent,
      ),
    ).toEqual([
      'General Information',
      'Coverage Information',
      'Commission',
      'Participation',
      'Internal Memo',
    ]);
  });
  it('uses one form shell for Surplus while hiding QS-only percentages', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    f.componentInstance.kind.set('Surplus');
    f.detectChanges();
    expect(f.nativeElement.querySelector('[formControlName="cedentRetention"]')).not.toBeNull();
    expect(f.nativeElement.querySelector('[formControlName="retentionPct"]')).toBeNull();
    const text = f.nativeElement.textContent;
    expect(text.indexOf('Cedent retention')).toBeLessThan(text.indexOf('Maximum cession'));
    expect(text.indexOf('Maximum cession')).toBeLessThan(text.indexOf('Co-insurance'));
  });
  it('shows sliding-scale controls conditionally and preserves data after API errors', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    expect(f.nativeElement.textContent).not.toContain('Minimum commission %');
    c.form.controls.commissionType.setValue('SlidingScale');
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Minimum commission %');
    c.form.controls.name.setValue('Unsaved treaty');
    api.save.mockReturnValue(
      throwError(() => ({
        error: { message: 'Validation failed', errors: ['Complete commission ranges'] },
      })),
    );
    c.save(true);
    expect(c.form.controls.name.value).toBe('Unsaved treaty');
    expect(c.error()).toContain('Complete commission ranges');
    expect(api.save).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ saveDraft: true, kind: 'QuotaShare', name: 'Unsaved treaty' }),
    );
  });
  it('leaves UMR generation to the backend and guards invalid dates', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    expect(c.request(true)).not.toHaveProperty('umr');
    c.form.patchValue({ inceptionDate: '2027-12-01', expiryDate: '2027-01-01' });
    expect(c.form.invalid).toBe(true);
  });

  it('removes Type of business and pairs retention/cession under full-width EPI', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    expect(f.nativeElement.textContent).not.toContain('Type of business');
    const epi = f.nativeElement.querySelector('[formControlName="epi"]') as HTMLInputElement;
    expect(epi.closest('label')!.classList.contains('md:col-span-2')).toBe(true);
    for (const name of ['retention', 'cession']) {
      const column = f.nativeElement.querySelector('[data-share-column="' + name + '"]');
      expect(column.querySelector('[formControlName="' + name + 'Pct"]')).not.toBeNull();
      expect(column.querySelector('input[readonly]')).not.toBeNull();
    }
    expect(f.componentInstance.money('1000000')).toBe(' 1,000,000.000');
  });
  it('automatically derives read-only Quota Share retention from cession and clears stale values', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    const retention = f.nativeElement.querySelector(
      '[formControlName="retentionPct"]',
    ) as HTMLInputElement;
    expect(retention.readOnly).toBe(true);
    const cession = f.nativeElement.querySelector(
      '[formControlName="cessionPct"]',
    ) as HTMLInputElement;
    cession.value = '80';
    cession.dispatchEvent(new Event('input'));
    expect(c.form.controls.retentionPct.value).toBe('20');
    expect(c.request(true).retentionPct).toBe('20');
    cession.value = '';
    cession.dispatchEvent(new Event('input'));
    expect(c.form.controls.retentionPct.value).toBeNull();
    cession.value = '101';
    cession.dispatchEvent(new Event('input'));
    expect(c.form.controls.retentionPct.value).toBeNull();
    expect(c.form.invalid).toBe(true);
  });
  it('opens a backend-projected reinsurer statement only when a reinsurer tab is selected', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    const statement = { id: 4, number: 1 } as PropStatement;
    const contract = {
      contractId: 2,
      panels: [{ idPanel: 7 }],
      statements: [statement],
    } as unknown as PropContract;
    c.saved.set(contract);
    c.selectedPanel.set(7);
    const view = { panelId: 7, reinsurer: 'AMI', statement: { ...statement, canEdit: false } };
    api.panelStatement.mockReturnValue(of(view));
    api.panelStatement.mockClear();
    const dialog = vi
      .spyOn(f.debugElement.injector.get(MatDialog), 'open')
      .mockReturnValue({ afterClosed: () => of(undefined) } as unknown as ReturnType<
        MatDialog['open']
      >);
    c.openStatement(statement);
    expect(api.panelStatement).toHaveBeenCalledWith(2, 7, 4);
    expect(dialog).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ panelView: view, statement: view.statement }),
      }),
    );
    c.selectedPanel.set(null);
    c.openStatement(statement);
    expect(api.panelStatement).toHaveBeenCalledTimes(1);
    expect(dialog).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ panelView: undefined, statement }),
      }),
    );
  });
  it('uses main covers only for treaties without loading section or sublimit choices', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    refs.getCoverageChildren.mockClear();
    c.form.controls.coverageSelection.controls.coverageIds.setValue([1]);
    f.detectChanges();
    expect(f.nativeElement.querySelector('#sectionSearch')).toBeNull();
    expect(f.nativeElement.querySelector('[aria-label="Select all sections"]')).toBeNull();
    expect(refs.getCoverageChildren).not.toHaveBeenCalled();
    expect(c.request(true).coverageSelection).toEqual(
      expect.objectContaining({ sectionIds: [], extensionIds: [] }),
    );
  });
  it('shows missing fields in a bottom popup and beside submit without requiring scrolling', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    api.save.mockClear();
    c.save(false);
    f.detectChanges();
    const popup = f.nativeElement.querySelector('aside[role="alert"]') as HTMLElement;
    expect(popup).not.toBeNull();
    expect(popup.classList.contains('bottom-4')).toBe(true);
    expect(popup.textContent).toContain('Contract name is required');
    expect(popup.textContent).toContain('Select at least one coverage');
    expect(f.nativeElement.querySelector('#contract-form-errors')).not.toBeNull();
    expect(api.save).not.toHaveBeenCalled();
    (popup.querySelector('button') as HTMLButtonElement).click();
    f.detectChanges();
    expect(f.nativeElement.querySelector('aside[role="alert"]')).toBeNull();
    expect(f.nativeElement.querySelector('#contract-form-errors')).not.toBeNull();
  });
  it('shows server field errors in the same popup while retaining entered values', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.form.controls.name.setValue('Keep my treaty');
    api.save.mockReturnValue(
      throwError(() => ({
        error: {
          title: 'Validation failed',
          errors: { RetentionPct: ['Retention and cession must total 100%.'] },
        },
      })),
    );
    c.save(true);
    f.detectChanges();
    expect(f.nativeElement.querySelector('aside[role="alert"]').textContent).toContain(
      'Retention and cession must total 100%.',
    );
    expect(c.form.controls.name.value).toBe('Keep my treaty');
  });
  it('submits canonical decimal strings rather than the grouped display', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const input = f.nativeElement.querySelector('[formControlName="epi"]') as HTMLInputElement;
    input.dispatchEvent(new Event('focus'));
    input.value = '2,000,000.125';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    api.save.mockReturnValue(throwError(() => ({ error: { message: 'Fixture response' } })));
    f.componentInstance.save(true);
    expect(input.value).toBe('2,000,000.125');
    expect(api.save).toHaveBeenLastCalledWith(
      null,
      expect.objectContaining({ epi: '2000000.125' }),
    );
  });
  it('reuses the overall overview cards for a reinsurer and shows backend share amounts', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    const details = {
      ...c.request(true),
      name: 'Treaty test',
      epi: '2000000',
      capacity: '5000000',
    };
    const contract = {
      contractId: 2,
      umr: 'QS-TEST',
      status: 'PlacementInProgress',
      currencyCode: 'TND',
      cedentName: 'Cedent',
      canEdit: true,
      isBackOfficer: false,
      details,
      financials: { capacity: '5000000', retentionAmount: '1250000', cessionAmount: '3750000' },
      coverages: [],
      panels: [
        {
          idPanel: 3,
          idCounterparty: 4,
          reinsurerName: 'AMI',
          role: 'Reinsurer',
          status: 'Draft',
          writtenSharePct: 25,
          signedSharePct: 20,
          brokeragePct: 5,
        },
      ],
      statements: [],
      reserves: [],
      frequency: null,
      panelOverviews: [
        {
          panelId: 3,
          shareBasis: 'Signed',
          sharePct: '20',
          epi: '400000',
          financials: {
            capacity: '1000000',
            retentionAmount: '250000',
            cessionAmount: '750000',
            startingCommissionAmount: '120000',
            brokerageAmount: '20000',
            netPremium: '252000',
          },
          statements: [],
        },
      ],
    };
    c.saved.set(
      contract as unknown as import('../../shared/models/proportional.model').PropContract,
    );
    c.editing.set(false);
    f.detectChanges();
    const headings = () =>
      Array.from(f.nativeElement.querySelectorAll('section > h2')).map((e) =>
        (e as HTMLElement).textContent?.trim(),
      );
    const original = headings();
    c.selectedPanel.set(3);
    f.detectChanges();
    expect(headings()).toEqual(original);
    expect(f.nativeElement.textContent).toContain('TND 400,000.000');
    expect(f.nativeElement.textContent).not.toContain('TND 252,000.000');
    expect(f.nativeElement.textContent).not.toContain('Net premium');
    const capacityLabel = Array.from(f.nativeElement.querySelectorAll('dt')).find((e) =>
      (e as HTMLElement).textContent?.includes('Treaty capacity'),
    ) as HTMLElement;
    expect(capacityLabel.textContent?.replace(/\s+/g, ' ').trim()).toBe('Treaty capacity (20%)');
    expect(f.nativeElement.textContent).not.toContain('TND 2,000,000.000');
    expect(contract.details.epi).toBe('2000000');
    expect(f.nativeElement.textContent).not.toContain('Commission amount');
    expect(f.nativeElement.textContent).not.toContain('Brokerage IRIS');
    expect(f.nativeElement.textContent).not.toContain('Reinsurance premium reference');
    c.selectedPanel.set(null);
    f.detectChanges();
    const overallCapacityLabel = Array.from(f.nativeElement.querySelectorAll('dt')).find((e) =>
      (e as HTMLElement).textContent?.includes('Treaty capacity'),
    ) as HTMLElement;
    expect(overallCapacityLabel.textContent?.trim()).toBe('Treaty capacity');
  });

  it('allows a manual maximum cession without exposing limit capacity or calculation bases', async () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.kind.set('Surplus');
    f.detectChanges();
    const input = f.nativeElement.querySelector(
      '[formControlName="maximumCession"]',
    ) as HTMLInputElement;
    expect(input.readOnly).toBe(false);
    input.value = '7000000';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    expect(c.request(true).maximumCession).toBe('7000000');
    expect(input.value).toBe('7,000,000.000');
    expect(f.nativeElement.querySelector('[formControlName="limitCapacity"]')).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('Calculation bases');
    c.useCalculatedCession();
    expect(c.request(true).maximumCession).toBeNull();
  });

  it.each([
    ['cedentRetention', '500000', 'numberOfSurplusLines', '9', 'maximumCession'],
    ['cedentRetention', '500000', 'maximumCession', '4500000', 'numberOfSurplusLines'],
    ['maximumCession', '4500000', 'numberOfSurplusLines', '9', 'cedentRetention'],
  ])(
    'uses %s and %s to request the missing Surplus value',
    async (first, a, second, b, missing) => {
      api.preview.mockReturnValue(
        of({
          capacity: '5000000',
          retentionAmount: '500000',
          cessionAmount: '4500000',
          numberOfSurplusLines: 9,
          percentagesTotalValid: true,
        }),
      );
      const f = TestBed.createComponent(ProportionalContractComponent);
      f.detectChanges();
      const c = f.componentInstance;
      c.kind.set('Surplus');
      f.detectChanges();
      for (const [name, value] of [
        [first, a],
        [second, b],
      ]) {
        const input = f.nativeElement.querySelector(
          `[formControlName="${name}"]`,
        ) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      expect((c.request(true) as unknown as Record<string, unknown>)[missing]).toBeNull();
      await new Promise((resolve) => setTimeout(resolve, 300));
      f.detectChanges();
      expect(c.form.controls.cedentRetention.value).toBe('500000');
      expect(c.form.controls.maximumCession.value).toBe('4500000');
      expect(c.form.controls.numberOfSurplusLines.value).toBe(9);
      expect(c.value().numberOfSurplusLines).toBe(9);
    },
  );

  it.each(['QuotaShare', 'Surplus'] as const)(
    'expands %s statements with their own actions',
    async (kind) => {
      const f = TestBed.createComponent(ProportionalContractComponent);
      f.detectChanges();
      const c = f.componentInstance;
      c.kind.set(kind);
      const rows = [
        {
          id: 1,
          number: 1,
          displayNumber: kind === 'Surplus' ? '1(a)' : '1',
          periodStart: '2026-01-01',
          periodEnd: '2026-03-31',
          underwritingYear: 2025,
          statementYear: 2026,
          status: 'Submitted',
        },
        {
          id: 5,
          number: 5,
          displayNumber: kind === 'Surplus' ? '1(b)' : '5',
          periodStart: '2026-01-01',
          periodEnd: '2026-03-31',
          underwritingYear: 2025,
          statementYear: 2027,
          status: 'Draft',
        },
      ];
      c.saved.set({
        contractId: 2,
        details: c.request(true),
        financials: {},
        panels: [],
        coverages: [],
        statements: rows,
        reserves: [],
        frequency: null,
        isBackOfficer: true,
      } as unknown as import('../../shared/models/proportional.model').PropContract);
      c.editing.set(false);
      f.detectChanges();
      expect(c.statementGroups().length).toBe(1);
      expect(f.nativeElement.querySelector('[aria-label="Statement for period"]')).toBeNull();
      const toggle = f.nativeElement.querySelector('button[aria-expanded]') as HTMLButtonElement;
      expect(toggle.querySelector('svg')).not.toBeNull();
      expect(toggle.textContent).not.toContain('Show all');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(f.nativeElement.querySelectorAll('[data-statement-id]').length).toBe(1);
      toggle.click();
      f.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      const statementRows = f.nativeElement.querySelectorAll('[data-statement-id]');
      expect(statementRows.length).toBe(2);
      const nested = f.nativeElement.querySelector('table[aria-label^="Additional statements"]');
      expect(nested).not.toBeNull();
      expect(statementRows[0].querySelector('td span').textContent).toBe('1');
      expect(nested.querySelector('tbody tr td span').textContent).toBe('a');
      expect(toggle.hasAttribute('contractStyle')).toBe(false);
      expect(toggle.classList.contains('h-6')).toBe(true);
      expect(toggle.querySelector('svg')?.getAttribute('width')).toBe('12');
      expect(toggle.previousElementSibling?.textContent).toBe('1');
      expect(toggle.getAttribute('aria-controls')).toBe(nested.closest('tr[id]').id);
      expect(statementRows[0].textContent).toContain('2026');
      expect(statementRows[1].textContent).toContain('2027');
      const open = vi.spyOn(c, 'openStatement').mockImplementation(() => {});
      statementRows[1].querySelector('td:last-child button').click();
      expect(open).toHaveBeenCalledWith(rows[1]);
      const add = vi.spyOn(c, 'addStatement').mockImplementation(() => {});
      if (kind === 'Surplus') {
        expect(statementRows[1].querySelector('td:last-child').textContent).not.toContain(
          'Add statement',
        );
        const menu = statementRows[1].querySelector('[aria-haspopup="menu"]') as HTMLButtonElement;
        menu.click();
        f.detectChanges();
        await f.whenStable();
        expect(document.querySelector('[role="menuitem"]')?.textContent?.trim()).toBe('Delete');
        menu.click();
      } else {
        statementRows[1].querySelectorAll('td:last-child button')[1].click();
        expect(add).toHaveBeenCalledWith(rows[1]);
      }
      expect(f.nativeElement.textContent).toContain('01/01/2026');
      expect(f.nativeElement.textContent).not.toContain('2026-01-01');
      expect(f.nativeElement.textContent).toContain('Underwriting year');
      expect(f.nativeElement.textContent).toContain('Add statement');
      toggle.click();
      f.detectChanges();
      expect(f.nativeElement.querySelectorAll('[data-statement-id]').length).toBe(1);
    },
  );
  it.each(['QuotaShare', 'Surplus'] as const)(
    'prepares a %s addition without adding a row when the editor is cancelled',
    (kind) => {
      const f = TestBed.createComponent(ProportionalContractComponent);
      f.detectChanges();
      const c = f.componentInstance;
      c.kind.set(kind);
      const original = {
        id: 1,
        number: 1,
        status: 'NotReceived',
        periodStart: '2026-01-01',
        periodEnd: '2026-03-31',
        input: null,
      } as PropStatement;
      const contract = {
        contractId: 2,
        details: c.request(true),
        financials: {},
        panels: [],
        coverages: [],
        statements: [original],
        reserves: [],
        frequency: null,
        isBackOfficer: true,
      } as unknown as PropContract;
      c.saved.set(contract);
      c.editing.set(false);
      const pending = {
        ...original,
        id: 0,
        number: 5,
        displayNumber: kind === 'Surplus' ? '1(a)' : '5',
        status: 'Draft',
      };
      api.prepareAdditionalStatement.mockReturnValue(of(pending));
      api.addStatement.mockClear();
      const dialog = vi
        .spyOn(f.debugElement.injector.get(MatDialog), 'open')
        .mockReturnValue({ afterClosed: () => of(undefined) } as unknown as ReturnType<
          MatDialog['open']
        >);
      const open = vi.spyOn(c, 'openStatement');
      c.addStatement(original);
      f.detectChanges();
      expect(api.prepareAdditionalStatement).toHaveBeenCalledWith(2, 1);
      expect(api.addStatement).not.toHaveBeenCalled();
      expect(open).toHaveBeenCalledWith(pending, 1);
      expect(dialog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({ contract, statement: pending, additionalSourceId: 1 }),
        }),
      );
      expect(c.saved()).toBe(contract);
      expect(c.saved()?.statements).toEqual([original]);
      expect(
        f.nativeElement.querySelector('table[aria-label^="Additional statements"]'),
      ).toBeNull();
    },
  );
  it('adds the saved addition to the table only after the editor returns a saved contract', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.kind.set('Surplus');
    const original = {
      id: 1,
      number: 1,
      status: 'NotReceived',
      periodStart: '2026-01-01',
      periodEnd: '2026-03-31',
    } as PropStatement;
    const contract = {
      contractId: 2,
      details: c.request(true),
      financials: {},
      panels: [],
      coverages: [],
      statements: [original],
      reserves: [],
      frequency: null,
      isBackOfficer: true,
    } as unknown as PropContract;
    c.saved.set(contract);
    c.editing.set(false);
    const pending = { ...original, id: 0, number: 5, status: 'Draft', displayNumber: '1(a)' };
    api.prepareAdditionalStatement.mockReturnValue(of(pending));
    const closed = new Subject<PropContract | undefined>();
    vi.spyOn(f.debugElement.injector.get(MatDialog), 'open').mockReturnValue({
      afterClosed: () => closed.asObservable(),
    } as unknown as ReturnType<MatDialog['open']>);
    c.addStatement(original);
    expect(c.saved()?.statements.length).toBe(1);
    const saved = { ...pending, id: 10 } as PropStatement;
    closed.next({
      ...contract,
      details: { ...contract.details, version: 4 },
      statements: [original, saved],
    });
    closed.complete();
    f.detectChanges();
    expect(c.saved()?.statements.length).toBe(2);
    expect(c.expandedStatementGroups()['2026-01-01/2026-03-31']).toBe(true);
    expect(f.nativeElement.querySelector('[data-statement-id="10"]')).not.toBeNull();
  });
  function draftDeletionTable(status = 'Draft', isBackOfficer = true) {
    api.deleteStatement.mockReset();
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.kind.set('Surplus');
    const original = {
      id: 1,
      number: 1,
      periodStart: '2026-01-01',
      periodEnd: '2026-03-31',
      status: 'NotReceived',
    } as PropStatement;
    const child = {
      ...original,
      id: 5,
      number: 5,
      status,
      canDelete: ['Draft', 'NotReceived', 'Submitted'].includes(status),
      receivingDate: status === 'Submitted' ? '2026-06-06' : null,
    } as PropStatement;
    const contract = {
      contractId: 2,
      details: { ...c.request(true), version: 7 },
      financials: {},
      panels: [],
      coverages: [],
      statements: [original, child],
      reserves: [],
      frequency: null,
      isBackOfficer,
    } as unknown as PropContract;
    c.saved.set(contract);
    c.editing.set(false);
    c.expandedStatementGroups.set({ '2026-01-01/2026-03-31': true });
    f.detectChanges();
    return { f, c, original, child, contract };
  }
  it('deletes the selected draft through its menu and removes the nested row', async () => {
    const { f, c, original, contract } = draftDeletionTable();
    api.deleteStatement.mockReturnValue(
      of({ ...contract, details: { ...contract.details, version: 8 }, statements: [original] }),
    );
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    f.nativeElement.querySelector('[aria-label="Actions for statement a"]').click();
    f.detectChanges();
    await f.whenStable();
    const remove = document.querySelector('[role="menuitem"]') as HTMLButtonElement;
    expect(remove.disabled).toBe(false);
    remove.click();
    f.detectChanges();
    await f.whenStable();
    expect(confirm).toHaveBeenCalledWith('Delete draft statement 1(a)?');
    expect(api.deleteStatement).toHaveBeenCalledWith(2, 5, 7);
    expect(c.saved()?.details.version).toBe(8);
    expect(f.nativeElement.querySelector('[data-statement-id="5"]')).toBeNull();
    expect(f.nativeElement.querySelector('[data-statement-id="1"]')).not.toBeNull();
    expect(f.nativeElement.querySelector('table[aria-label^="Additional statements"]')).toBeNull();
    confirm.mockRestore();
  });
  it.each(['Draft', 'NotReceived', 'Submitted'])(
    'relabels b and c after deleting the first %s subrow through its menu',
    async (status) => {
      const { f, c, original, child, contract } = draftDeletionTable(status);
      const second = {
        ...child,
        id: 6,
        number: 6,
        displayNumber: '1(b)',
        status: 'Draft',
        receivingDate: null,
      };
      const third = {
        ...child,
        id: 7,
        number: 7,
        displayNumber: '1(c)',
        status: 'Draft',
        receivingDate: null,
      };
      c.saved.set({ ...contract, statements: [original, child, second, third] });
      f.detectChanges();
      const labels = () =>
        Array.from(
          f.nativeElement.querySelectorAll('table[aria-label^="Additional statements"] tbody tr'),
        ).map((row) => ({
          id: (row as HTMLElement).getAttribute('data-statement-id'),
          label: (row as HTMLElement).querySelector('td span')?.textContent,
        }));
      expect(labels()).toEqual([
        { id: '5', label: 'a' },
        { id: '6', label: 'b' },
        { id: '7', label: 'c' },
      ]);
      api.deleteStatement.mockReturnValue(
        of({
          ...contract,
          details: { ...contract.details, version: 8 },
          statements: [original, second, third],
        }),
      );
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      f.nativeElement.querySelector('[aria-label="Actions for statement a"]').click();
      f.detectChanges();
      await f.whenStable();
      const remove = document.querySelector('[role="menuitem"]') as HTMLButtonElement;
      expect(remove.disabled).toBe(false);
      remove.click();
      f.detectChanges();
      await f.whenStable();
      expect(api.deleteStatement).toHaveBeenCalledWith(2, 5, 7);
      if (status === 'Submitted')
        expect(confirm).toHaveBeenCalledWith(
          'Delete submitted statement 1(a) and reverse its financial effects?',
        );
      expect(labels()).toEqual([
        { id: '6', label: 'a' },
        { id: '7', label: 'b' },
      ]);
      expect(c.saved()?.statements.map((row) => row.number)).toEqual([1, 6, 7]);
      confirm.mockRestore();
    },
  );
  it('preserves the draft when deletion is cancelled or rejected by the backend', () => {
    const { f, c, child } = draftDeletionTable();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    c.deleteStatement(child);
    expect(api.deleteStatement).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    api.deleteStatement.mockReturnValue(
      throwError(() => ({
        status: 409,
        error: { message: 'The contract changed. Reload before saving.' },
      })),
    );
    c.deleteStatement(child);
    f.detectChanges();
    expect(c.error()).toContain('The contract changed');
    expect(c.busy()).toBe(false);
    expect(f.nativeElement.querySelector('[data-statement-id="5"]')).not.toBeNull();
    confirm.mockRestore();
  });
  it('disables Delete for a closed subrow', async () => {
    const { f, c, child } = draftDeletionTable('Closed');
    f.nativeElement.querySelector('[aria-label="Actions for statement a"]').click();
    f.detectChanges();
    await f.whenStable();
    expect((document.querySelector('[role="menuitem"]') as HTMLButtonElement).disabled).toBe(true);
    c.deleteStatement(child);
    expect(api.deleteStatement).not.toHaveBeenCalled();
  });
  it('keeps deletion unavailable to Front Officers and protects original rows', () => {
    const { f, c, original, child } = draftDeletionTable('Draft', false);
    expect(f.nativeElement.querySelector('[aria-label="Actions for statement a"]')).toBeNull();
    c.deleteStatement(child);
    expect(api.deleteStatement).not.toHaveBeenCalled();
    c.saved.update((contract) => (contract ? { ...contract, isBackOfficer: true } : contract));
    Object.assign(original, { status: 'Draft', canDelete: true });
    c.deleteStatement(original);
    expect(api.deleteStatement).not.toHaveBeenCalled();
  });
  it('shows a, b, c for saved surplus additions even when the API omits display labels', () => {
    const f = TestBed.createComponent(ProportionalContractComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.kind.set('Surplus');
    const rows = [1, 5, 6, 7].map((number) => ({
      id: number,
      number,
      periodStart: '2026-01-01',
      periodEnd: '2026-03-31',
      status: 'NotReceived',
    }));
    c.saved.set({
      contractId: 2,
      details: c.request(true),
      financials: {},
      panels: [],
      coverages: [],
      statements: rows,
      reserves: [],
      frequency: null,
      isBackOfficer: true,
    } as unknown as import('../../shared/models/proportional.model').PropContract);
    c.editing.set(false);
    c.expandedStatementGroups.set({ '2026-01-01/2026-03-31': true });
    f.detectChanges();
    const labels = Array.from(f.nativeElement.querySelectorAll('[data-statement-id]')).map(
      (row) => (row as HTMLElement).querySelector('td span')?.textContent,
    );
    expect(labels).toEqual(['1', 'a', 'b', 'c']);
    expect(rows.map((row) => row.number)).toEqual([1, 5, 6, 7]);
  });
});
