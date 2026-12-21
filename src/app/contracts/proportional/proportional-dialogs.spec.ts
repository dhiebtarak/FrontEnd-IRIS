import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { ProportionalConfigDialogComponent } from './proportional-config-dialog.component';
import { ProportionalStatementDialogComponent } from './proportional-statement-dialog.component';
import { ProportionalService } from '../../shared/services/proportional.service';
import { PropContract, PropStatement } from '../../shared/models/proportional.model';
const contract = {
  contractId: 2,
  details: { version: 3, shareBasis: 'Signed' },
  umr: 'QS-TEST',
  reserves: [],
  frequency: null,
  profitCommission: null,
  isBackOfficer: true,
} as unknown as PropContract;
const statement = {
  id: 4,
  number: 1,
  status: 'Draft',
  closings: [],
  calculation: null,
  input: null,
} as unknown as PropStatement;
describe('Proportional configuration and statements', () => {
  const api = {
    previewFrequency: vi.fn(() =>
      of([
        {
          number: 1,
          periodStart: '2026-01-01',
          periodEnd: '2026-03-31',
          expectedStatementDate: '2026-04-30',
          expectedSettlementDate: '2026-05-31',
        },
      ]),
    ),
    items: () =>
      of([
        { code: 'Premium', label: 'Premium', side: 'Credit' },
        { code: 'PaidLosses', label: 'Paid losses', side: 'Debit' },
        { code: 'Tax', label: 'Tax', side: 'Debit' },
      ]),
    calculate: vi.fn(),
    calculateAdditionalStatement: vi.fn(),
    saveAdditionalStatement: vi.fn(),
    statement: vi.fn(),
    frequency: vi.fn(() => of(contract)),
    reserves: vi.fn(() => of(contract)),
    exportStatement: vi.fn(),
    exportPanelStatement: vi.fn(),
    closing: vi.fn(),
  };
  const ref = { close: vi.fn() };
  function pendingStatement() {
    const pendingContract = { ...contract, statements: [statement] };
    const pending = { ...statement, id: 0, number: 5, displayNumber: '1(a)', canEdit: true };
    setup(ProportionalStatementDialogComponent, {
      contract: pendingContract,
      statement: pending,
      additionalSourceId: statement.id,
    });
    const fixture = TestBed.createComponent(ProportionalStatementDialogComponent);
    fixture.detectChanges();
    vi.clearAllMocks();
    return { fixture, c: fixture.componentInstance, pendingContract, pending };
  }
  it('cancels an edited and calculated preview without saving a statement', () => {
    const { c, fixture, pendingContract } = pendingStatement();
    c.input.entries['Premium'] = '100';
    api.calculateAdditionalStatement.mockReturnValue(
      of({ entries: { Premium: '100' }, balance: '100' }),
    );
    c.calculate();
    c.exportExcel();
    c.close();
    expect(api.calculateAdditionalStatement).toHaveBeenCalledWith(
      2,
      4,
      expect.objectContaining({ entries: { Premium: '100' } }),
    );
    expect(api.calculate).not.toHaveBeenCalled();
    expect(api.saveAdditionalStatement).not.toHaveBeenCalled();
    expect(api.statement).not.toHaveBeenCalled();
    expect(api.exportStatement).not.toHaveBeenCalled();
    expect(ref.close).toHaveBeenCalledWith(undefined);
    expect(pendingContract.statements).toEqual([statement]);
    expect(fixture.nativeElement.textContent).toContain('Cancel');
  });
  it.each([true, false])('creates once on save (draft=%s), then updates the saved row', (draft) => {
    const { c, pendingContract, pending } = pendingStatement();
    c.input.entries['Premium'] = '100';
    const saved = { ...pending, id: 10, input: c.request(draft) };
    const response = {
      ...pendingContract,
      details: { ...contract.details, version: 4 },
      statements: [statement, saved],
    };
    api.saveAdditionalStatement.mockReturnValue(of(response));
    c.save(draft);
    expect(api.saveAdditionalStatement).toHaveBeenCalledWith(
      2,
      4,
      expect.objectContaining({ version: 3, saveDraft: draft, entries: { Premium: '100' } }),
    );
    expect(c.isNew).toBe(false);
    expect(c.statement.id).toBe(10);
    api.statement.mockReturnValue(of(response));
    c.save(draft);
    expect(api.saveAdditionalStatement).toHaveBeenCalledTimes(1);
    expect(api.statement).toHaveBeenCalledWith(2, 10, expect.objectContaining({ version: 4 }));
    c.close();
    expect(ref.close).toHaveBeenCalledWith(response);
  });
  it('preserves a failed additional save as an unsaved preview that can be cancelled', () => {
    const { c, pendingContract } = pendingStatement();
    c.input.entries['Premium'] = '100';
    api.saveAdditionalStatement.mockReturnValue(
      throwError(() => ({ error: { message: 'Receiving date required' } })),
    );
    c.save(false);
    expect(c.error()).toContain('Receiving date required');
    expect(c.isNew).toBe(true);
    expect(c.statement.id).toBe(0);
    expect(c.input.entries['Premium']).toBe('100');
    expect(pendingContract.statements).toHaveLength(1);
    c.close();
    expect(ref.close).toHaveBeenCalledWith(undefined);
  });
  function setup(
    component:
      | typeof ProportionalConfigDialogComponent
      | typeof ProportionalStatementDialogComponent,
    data: unknown,
  ) {
    TestBed.configureTestingModule({
      imports: [component],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: ref },
        { provide: ProportionalService, useValue: api },
      ],
    });
  }
  it('uses backend period preview results', () => {
    setup(ProportionalConfigDialogComponent, { contract, kind: 'frequency' });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    f.detectChanges();
    f.componentInstance.preview();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('30/04/2026');
    expect(api.previewFrequency).toHaveBeenCalledWith(2, expect.objectContaining({ version: 3 }));
  });
  it('shows blue read-only brokerage only for a reinsurer statement and exports its scoped view', () => {
    const scoped = {
      ...statement,
      appliedShareBasis: 'Signed',
      canEdit: true,
      input: { version: 3, entries: { Premium: '100', Brokerage: '3.5' }, manualOverrides: [] },
    };
    const panelView = {
      panelId: 7,
      reinsurer: 'AMI',
      sharePct: '10',
      brokeragePct: '5',
      statement: scoped,
    };
    setup(ProportionalStatementDialogComponent, { contract, statement: scoped, panelView });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    const c = f.componentInstance;
    const input = f.nativeElement.querySelector(
      '[aria-label="Brokerage amount"]',
    ) as HTMLInputElement;
    expect(input.readOnly).toBe(true);
    expect(input.closest('tr')!.classList.contains('bg-sky-50')).toBe(true);
    expect(c.editable).toBe(false);
    expect(f.nativeElement.textContent).toContain('AMI');
    expect(f.nativeElement.querySelector('[name="at100"]')).toBeNull();
    api.statement.mockClear();
    api.calculate.mockClear();
    c.save(true);
    c.calculate();
    expect(api.statement).not.toHaveBeenCalled();
    expect(api.calculate).not.toHaveBeenCalled();
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:panel');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    api.exportPanelStatement.mockReturnValue(of(new Blob(['xlsx'])));
    c.exportExcel();
    expect(api.exportPanelStatement).toHaveBeenCalledWith(2, 7, 4);
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toContain('-Panel-7.xlsx');
    create.mockRestore();
    click.mockRestore();
  });
  it('does not add brokerage to the contract overview statement editor', () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    expect(f.nativeElement.querySelector('[aria-label="Brokerage amount"]')).toBeNull();
  });
  it('omits the premium reference from closing displays and retains stored metadata', () => {
    const closed = {
      ...statement,
      status: 'Closed',
      premiumReference: 'HISTORICAL-REF',
      closings: [{ id: 1, reinsurer: 'AMI', validated: true }],
    };
    setup(ProportionalStatementDialogComponent, { contract, statement: closed });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Reinsurer closings');
    expect(f.nativeElement.textContent.toLowerCase()).not.toContain('premium reference');
    expect(f.nativeElement.textContent).not.toContain('HISTORICAL-REF');
    expect(closed.premiumReference).toBe('HISTORICAL-REF');
  });
  it.each(['Premium', 'PaidLosses'])(
    'expands %s details, sums exact decimals, and removes rows',
    async (code) => {
      setup(ProportionalStatementDialogComponent, { contract, statement });
      const f = TestBed.createComponent(ProportionalStatementDialogComponent);
      f.detectChanges();
      await f.whenStable();
      const c = f.componentInstance;
      const label = code === 'Premium' ? 'Premium' : 'Paid losses';
      const arrow = f.nativeElement.querySelector(
        `[aria-label="${label} details"]`,
      ) as HTMLButtonElement;
      expect(arrow.getAttribute('aria-expanded')).toBe('false');
      expect(f.nativeElement.querySelector('[aria-label="Tax details"]')).toBeNull();
      arrow.click();
      f.detectChanges();
      await f.whenStable();
      const description = f.nativeElement.querySelector(
        `[aria-label="${label} description 1"]`,
      ) as HTMLInputElement;
      const amount = f.nativeElement.querySelector(
        `[aria-label="${label} detail amount 1"]`,
      ) as HTMLInputElement;
      description.value = 'Theft';
      description.dispatchEvent(new Event('input'));
      amount.value = '0.1';
      amount.dispatchEvent(new Event('input'));
      await f.whenStable();
      c.addBreakdownRow(code);
      c.breakdownRows(code)[1] = { description: 'Water leakage', amount: '0.2' };
      c.updateBreakdown(code);
      f.changeDetectorRef.markForCheck();
      f.detectChanges();
      expect(c.input.entries[code]).toBe('0.3000');
      expect(c.request(true).entryBreakdowns?.[code][0]).toEqual({
        description: 'Theft',
        amount: '0.1',
      });
      expect(
        (f.nativeElement.querySelector(`[aria-label="${label} amount"]`) as HTMLInputElement)
          .readOnly,
      ).toBe(true);
      arrow.click();
      f.detectChanges();
      expect(f.nativeElement.querySelector(`[aria-label="${label} description 1"]`)).toBeNull();
      expect(c.breakdownRows(code)).toHaveLength(2);
      arrow.click();
      c.removeBreakdownRow(code, 0);
      expect(c.input.entries[code]).toBe('0.2000');
      c.removeBreakdownRow(code, 0);
      expect(c.input.entries[code]).toBe('0.0000');
      expect(c.input.entryBreakdowns?.[code]).toBeUndefined();
    },
  );
  it('preserves details on save and adopts normalized detail amounts after share calculation', () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const c = TestBed.createComponent(ProportionalStatementDialogComponent).componentInstance;
    c.input.entryBreakdowns = { Premium: [{ description: 'Theft', amount: '100' }] };
    c.updateBreakdown('Premium');
    api.calculate.mockReturnValue(
      of({
        entries: { Premium: '40' },
        applyShareToEntries: true,
        entriesAreAtShare: true,
        isAt100Percent: false,
        normalizedInput: {
          ...c.request(true),
          entryBreakdowns: { Premium: [{ description: 'Theft', amount: '40' }] },
        },
      }),
    );
    c.calculate(true);
    expect(c.breakdownRows('Premium')[0].amount).toBe('40');
    expect(c.input.entries['Premium']).toBe('40');
    const saved = { ...statement, input: c.request(true) };
    api.statement.mockReturnValue(of({ ...contract, statements: [saved] }));
    c.save(true);
    expect(api.statement).toHaveBeenCalledWith(
      2,
      4,
      expect.objectContaining({
        entryBreakdowns: { Premium: [{ description: 'Theft', amount: '40' }] },
      }),
    );
    expect(c.statement.input?.entryBreakdowns?.['Premium'][0].description).toBe('Theft');
  });
  it('lets a read-only user expand saved details without changing them', () => {
    const input = {
      version: 3,
      entries: { Premium: '10' },
      manualOverrides: [],
      entryBreakdowns: { Premium: [{ description: 'Theft', amount: '10' }] },
    };
    setup(ProportionalStatementDialogComponent, {
      contract,
      statement: { ...statement, input, canEdit: false },
    });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    const arrow = f.nativeElement.querySelector(
      '[aria-label="Premium details"]',
    ) as HTMLButtonElement;
    expect(arrow.disabled).toBe(false);
    arrow.click();
    f.detectChanges();
    const description = f.nativeElement.querySelector(
      '[aria-label="Premium description 1"]',
    ) as HTMLInputElement;
    expect(description.readOnly).toBe(true);
    expect(f.nativeElement.querySelector('[aria-label="Remove Premium detail 1"]')).toBeNull();
    expect(input.entryBreakdowns.Premium).toEqual([{ description: 'Theft', amount: '10' }]);
  });
  it('previews and saves week delays through the backend with the treaty month convention', async () => {
    setup(ProportionalConfigDialogComponent, { contract, kind: 'frequency' });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    f.detectChanges();
    await f.whenStable();
    for (const [name, value] of [
      ['statementDelayUnit', 'Weeks'],
      ['settlementDelayUnit', 'Weeks'],
      ['statementDelay', '16'],
      ['settlementDelay', '4'],
    ]) {
      const input = f.nativeElement.querySelector(`[name="${name}"]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    }
    f.detectChanges();
    await f.whenStable();
    f.componentInstance.preview();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Every four weeks count as one calendar month');
    expect(f.nativeElement.textContent).toContain('31/05/2026');
    const request = expect.objectContaining({
      version: 3,
      statementDelayUnit: 'Weeks',
      statementDelay: 16,
      settlementDelayUnit: 'Weeks',
      settlementDelay: 4,
    });
    expect(api.previewFrequency).toHaveBeenCalledWith(2, request);
    f.componentInstance.save();
    expect(api.frequency).toHaveBeenCalledWith(2, request);
    expect(ref.close).toHaveBeenCalledWith(contract);
  });
  it('clears years when unlimited is selected', () => {
    setup(ProportionalConfigDialogComponent, { contract, kind: 'profit' });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    f.componentInstance.profit.deficitYears = 5;
    f.componentInstance.unlimited(true);
    expect(f.componentInstance.profit.deficitYears).toBeNull();
  });
  it('preserves manual overrides when accepting backend calculated totals', () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.input.entries['Tax'] = '-3';
    c.override('Tax', true);
    expect(c.side({ code: 'Tax', label: 'Tax', side: 'Debit' })).toBe('Credit');
    api.calculate.mockReturnValue(
      of({
        entries: { Premium: '100', Tax: '-3' },
        totalCredit: '103',
        totalDebit: '0',
        balance: '103',
        shareAmount: '20.6',
        pendingRules: [],
      }),
    );
    c.calculate();
    expect(c.input.manualOverrides).toContain('Tax');
    expect(c.calculation()?.shareAmount).toBe('20.6');
    expect(c.request(false)).toEqual(
      expect.objectContaining({ version: 3, saveDraft: false, manualOverrides: ['Tax'] }),
    );
  });
  it('keeps statements read-only when the backend has not allowed editing', () => {
    setup(ProportionalStatementDialogComponent, {
      contract,
      statement: { ...statement, status: 'Submitted' },
    });
    const c = TestBed.createComponent(ProportionalStatementDialogComponent).componentInstance;
    expect(c.editable).toBe(false);
  });
  it('uses a full-width frequency and mirrors delay values and units', () => {
    setup(ProportionalConfigDialogComponent, { contract, kind: 'frequency' });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    f.detectChanges();
    expect(
      f.nativeElement
        .querySelector('[name="frequency"]')
        .closest('label')
        .classList.contains('md:col-span-2'),
    ).toBe(true);
    const names = Array.from(f.nativeElement.querySelectorAll('select,input')).map(
      (e) => (e as HTMLInputElement).name,
    );
    expect(names).toEqual([
      'frequency',
      'statementDelay',
      'settlementDelay',
      'statementDelayUnit',
      'settlementDelayUnit',
    ]);
  });
  it('provides one 100% rate checkbox for each reserve and restores its previous rate', () => {
    setup(ProportionalConfigDialogComponent, { contract, kind: 'reserves' });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    const c = f.componentInstance;
    c.reserves[0].ratePct = 10;
    c.reserves[1].ratePct = 20;
    f.detectChanges();
    const boxes = f.nativeElement.querySelectorAll('input[type="checkbox"]');
    expect(boxes.length).toBe(2);
    boxes[0].click();
    boxes[1].click();
    f.detectChanges();
    expect(c.reserves.map((r) => r.ratePct)).toEqual([100, 100]);
    boxes[0].click();
    f.detectChanges();
    expect(c.reserves[0].ratePct).toBe(10);
  });
  it('trims stored reserve percentage zeros while preserving precision, zero and empty values', async () => {
    setup(ProportionalConfigDialogComponent, {
      contract: {
        ...contract,
        reserves: [
          {
            kind: 'Premium',
            ratePct: '36.00000000',
            interestPct: '2.50000000',
            taxPct: '1.80000000',
          },
          { kind: 'Claim', ratePct: '0.00000000', interestPct: '0.12345678', taxPct: null },
        ],
      },
      kind: 'reserves',
    });
    const f = TestBed.createComponent(ProportionalConfigDialogComponent);
    f.detectChanges();
    await f.whenStable();
    const values = Array.from(f.nativeElement.querySelectorAll('input[type="number"]')).map(
      (input) => (input as HTMLInputElement).value,
    );
    expect(values).toEqual(['36', '2.5', '1.8', '0', '0.12345678', '']);
    f.componentInstance.save();
    expect(api.reserves).toHaveBeenCalledWith(2, 3, [
      expect.objectContaining({
        kind: 'Premium',
        ratePct: '36',
        interestPct: '2.5',
        taxPct: '1.8',
      }),
      expect.objectContaining({
        kind: 'Claim',
        ratePct: '0',
        interestPct: '0.12345678',
        taxPct: null,
      }),
    ]);
  });
  it('hides reserve dates and manual-override checkboxes while edits retain override tracking', async () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    await f.whenStable();
    expect(f.nativeElement.textContent).not.toContain('Reserve event date');
    expect(f.nativeElement.textContent).not.toContain('Manual override');
    expect(f.nativeElement.querySelectorAll('input[type="checkbox"]').length).toBe(1);
    const input = f.nativeElement.querySelector('[aria-label="Tax amount"]') as HTMLInputElement;
    input.value = '-3';
    input.dispatchEvent(new Event('input'));
    expect(f.componentInstance.input.manualOverrides).toContain('Tax');
  });

  it('converts rows through the backend and retains the returned share state for repeat calculations', async () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.input.entries['Premium'] = '10000';
    api.calculate.mockReturnValue(
      of({
        entries: { Premium: '2000' },
        totalCredit: '2000',
        totalDebit: '0',
        balance: '2000',
        shareAmount: '2000',
        pendingRules: [],
        applyShareToEntries: true,
        entriesAreAtShare: true,
        isAt100Percent: false,
      }),
    );
    c.calculate(true);
    expect(api.calculate).toHaveBeenLastCalledWith(
      2,
      4,
      expect.objectContaining({
        applyShareToEntries: true,
        entriesAreAtShare: false,
        entries: { Premium: '10000' },
      }),
    );
    expect(c.input.entries['Premium']).toBe('2000');
    c.calculate();
    expect(api.calculate).toHaveBeenLastCalledWith(
      2,
      4,
      expect.objectContaining({ entriesAreAtShare: true, entries: { Premium: '2000' } }),
    );
    f.detectChanges();
    await f.whenStable();
    expect(f.nativeElement.querySelector('[aria-label="Premium amount"]').value).toBe('2,000.000');
    expect(f.nativeElement.textContent).not.toContain('Calculation bases');
  });
  it('shows statement errors beside the action buttons and preserves rows on a failed conversion', () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    const c = f.componentInstance;
    c.input.entries['Premium'] = '10000';
    api.calculate.mockReturnValue(
      throwError(() => ({ error: { message: 'Enter a signed share' } })),
    );
    c.calculate(true);
    f.detectChanges();
    expect(c.applyShareToEntries()).toBe(false);
    expect(c.input.entries['Premium']).toBe('10000');
    const alert = f.nativeElement.querySelector('[role="alert"]');
    expect(alert.nextElementSibling.textContent).toContain('Submit statement');
  });

  it('checks 100% for full amounts and sends a signed-share conversion when unchecked', async () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    await f.whenStable();
    const c = f.componentInstance;
    c.input.entries['Premium'] = '100000';
    api.calculate.mockReturnValue(
      of({
        entries: { Premium: '4000' },
        totalCredit: '4000',
        totalDebit: '0',
        balance: '4000',
        shareAmount: '4000',
        pendingRules: [],
        applyShareToEntries: true,
        entriesAreAtShare: true,
        isAt100Percent: false,
      }),
    );
    const box = f.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(box.checked).toBe(true);
    box.click();
    f.detectChanges();
    await f.whenStable();
    expect(api.calculate).toHaveBeenLastCalledWith(
      2,
      4,
      expect.objectContaining({ applyShareToEntries: true, entries: { Premium: '100000' } }),
    );
    expect(c.input.entries['Premium']).toBe('4000');
    expect(box.checked).toBe(false);
  });
  it('keeps a submitted statement open and editable when backend rules allow it', () => {
    const edited = {
      ...statement,
      status: 'Submitted',
      canEdit: true,
      input: {
        version: 4,
        saveDraft: false,
        isAt100Percent: true,
        receivingDate: '2026-06-06',
        reserveEventDate: null,
        entries: { Premium: '100' },
        manualOverrides: [],
      },
      underwritingYear: 2025,
      statementYear: 2026,
    };
    setup(ProportionalStatementDialogComponent, { contract, statement: edited });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    api.statement.mockReturnValue(
      of({ ...contract, details: { ...contract.details, version: 4 }, statements: [edited] }),
    );
    const c = f.componentInstance;
    expect(c.editable).toBe(true);
    c.save(false);
    f.detectChanges();
    expect(c.updated).toBe(true);
    expect(f.nativeElement.textContent).toContain('Save changes');
    expect(f.nativeElement.querySelector('[role="status"]').textContent).toContain(
      'continue editing',
    );
    expect(f.nativeElement.querySelector('[name="statementYear"]')).not.toBeNull();
  });

  it.each(['1', '1(b)'])(
    'uses statement label %s in the read-only dialog and Excel download',
    (displayNumber) => {
      const blob = new Blob(['xlsx'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      api.exportStatement.mockReturnValue(of(blob));
      setup(ProportionalStatementDialogComponent, {
        contract,
        statement: { ...statement, displayNumber, canEdit: false },
      });
      const f = TestBed.createComponent(ProportionalStatementDialogComponent);
      f.detectChanges();
      expect(f.nativeElement.querySelector('h2').textContent).toBe(`Statement ${displayNumber}`);
      const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:statement');
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const button = Array.from(f.nativeElement.querySelectorAll('button')).find((element) =>
        (element as HTMLButtonElement).textContent?.includes('Extract Excel'),
      ) as HTMLButtonElement;
      expect(button.disabled).toBe(false);
      button.click();
      expect(api.exportStatement).toHaveBeenCalledWith(2, 4);
      expect(create).toHaveBeenCalledWith(blob);
      expect(click).toHaveBeenCalledOnce();
      expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe(
        `Statement-2-${displayNumber}.xlsx`,
      );
      create.mockRestore();
      click.mockRestore();
    },
  );
  it('shows an Excel export failure and allows retrying', () => {
    api.exportStatement.mockReturnValue(
      throwError(() => ({ error: { message: 'Export unavailable' } })),
    );
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    f.componentInstance.exportExcel();
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Export unavailable',
    );
    expect(f.componentInstance.busy()).toBe(false);
  });
  it('records a closing with an issue date without asking for a premium reference', async () => {
    const submitted = { ...statement, status: 'Submitted' };
    api.closing.mockReturnValue(of({ ...contract, statements: [submitted] }));
    setup(ProportionalStatementDialogComponent, { contract, statement: submitted });
    const f = TestBed.createComponent(ProportionalStatementDialogComponent);
    f.detectChanges();
    await f.whenStable();
    expect(f.nativeElement.textContent).not.toContain('Premium reference');
    const issueLabel = Array.from(f.nativeElement.querySelectorAll('label')).find((element) =>
      (element as HTMLLabelElement).textContent?.includes('Issue date'),
    ) as HTMLLabelElement;
    const date = issueLabel.querySelector('input')!;
    date.value = '2026-12-14';
    date.dispatchEvent(new Event('input'));
    await f.whenStable();
    f.detectChanges();
    const record = Array.from(f.nativeElement.querySelectorAll('button')).find((element) =>
      (element as HTMLButtonElement).textContent?.includes('Record closing'),
    ) as HTMLButtonElement;
    expect(record.disabled).toBe(false);
    record.click();
    expect(api.closing).toHaveBeenCalledWith(2, 4, 3, '2026-12-14');
  });
  it('can restore automatic reserve interest and tax without clearing other manual amounts', () => {
    setup(ProportionalStatementDialogComponent, { contract, statement });
    const c = TestBed.createComponent(ProportionalStatementDialogComponent).componentInstance;
    c.input.manualOverrides = ['InterestOnReserve', 'Tax', 'Commission'];
    api.calculate.mockReturnValue(
      of({ entries: { InterestOnReserve: '500', Tax: '100' }, pendingRules: [] }),
    );
    c.useReserveRates();
    expect(c.input.manualOverrides).toEqual(['Commission']);
    expect(c.input.entries['InterestOnReserve']).toBe('500');
    expect(c.input.entries['Tax']).toBe('100');
  });
});
