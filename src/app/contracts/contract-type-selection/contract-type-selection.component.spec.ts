import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter, Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ContractTypeSelectionComponent } from './contract-type-selection.component';
import { ContractsService } from '../../shared/services/contracts.service';
import { ContractTypeReference } from '../../shared/models/contract.model';

describe('ContractTypeSelectionComponent', () => {
  let fixture: ComponentFixture<ContractTypeSelectionComponent>;
  let component: ContractTypeSelectionComponent;
  let router: Router;
  let contractsService: Pick<ContractsService, 'getContractTypes'>;
  const snackBar = {
    open: vi.fn(),
  };

  const contractTypes: ContractTypeReference[] = [
    {
      code: 'FACULTATIVE',
      name: 'Facultative',
      description: 'Facultative contract.',
      categoryTags: ['Proportional'],
      isImplemented: true,
    },
    {
      code: 'QUOTA_SHARE',
      name: 'Quota Share',
      description: 'Quota share contract.',
      categoryTags: ['Proportional'],
      isImplemented: false,
    },
    {
      code: 'SURPLUS',
      name: 'Surplus',
      description: 'Surplus contract.',
      categoryTags: ['Proportional'],
      isImplemented: false,
    },
    {
      code: 'NON_PROP',
      name: 'Non-Proportional',
      description: 'Non-proportional contract.',
      categoryTags: ['Non-Proportional'],
      isImplemented: false,
    },
  ];

  beforeEach(async () => {
    contractsService = {
      getContractTypes: vi.fn(() => of(contractTypes)),
    };
    await TestBed.configureTestingModule({
      imports: [ContractTypeSelectionComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ContractsService, useValue: contractsService },
      ],
    })
      .overrideComponent(ContractTypeSelectionComponent, {
        add: {
          providers: [{ provide: MatSnackBar, useValue: snackBar }],
        },
      })
      .compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture = TestBed.createComponent(ContractTypeSelectionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows family-specific cards and respects reference availability', () => {
    const buttons = fixture.nativeElement.querySelectorAll('section button[type="button"]');
    expect(component.contractTypes().length).toBe(4);
    expect(buttons.length).toBe(2);
    component.selectedFamily.set('Treaty');
    expect(component.visibleTypes()).toHaveLength(3);
    expect(component.canContinue).toBe(false);

    component.selectType(contractTypes[0]);
    expect(component.canContinue).toBe(true);
  });

  it('shows the development message when an unavailable type is clicked', () => {
    snackBar.open.mockClear();
    component.selectFamily('Treaty');
    component.selectType(contractTypes[1]);

    expect(snackBar.open).toHaveBeenCalledWith(
      'This contract type is currently under development.',
      'Dismiss',
      expect.objectContaining({ duration: 3500 }),
    );
    expect(component.selectedTypeCode()).toBeNull();
  });

  it('navigates to the Facultative form after selecting Facultative', () => {
    component.selectType(contractTypes[0]);
    component.continue();

    expect(router.navigateByUrl).toHaveBeenCalledWith(
      '/workspace/reassurance/front-officer/contracts/new/facultative',
    );
  });

  it('shows two family cards and reveals the treaty choices when Treaty is selected', () => {
    expect(fixture.nativeElement.querySelectorAll('[data-contract-family]').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('[data-contract-type]').length).toBe(0);
    fixture.nativeElement.querySelector('[data-contract-family="Treaty"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[data-contract-type]').length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('Treaty type');
    expect(fixture.nativeElement.textContent).toContain('XOL');
    expect(
      fixture.nativeElement
        .querySelector('[data-contract-family="Treaty"]')
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(component.canContinue).toBe(false);
  });

  it.each([
    ['QUOTA_SHARE', 'QuotaShare'],
    ['SURPLUS', 'Surplus'],
  ])('keeps the implemented %s route and availability', (code, kind) => {
    component.contractTypes.set(
      contractTypes.map((type) => ({
        ...type,
        isImplemented: type.code === code || type.isImplemented,
      })),
    );
    component.selectFamily('Treaty');
    component.selectType(component.contractTypes().find((type) => type.code === code)!);
    fixture.detectChanges();
    const card = fixture.nativeElement.querySelector('[data-contract-type="' + code + '"]');
    expect(card.getAttribute('aria-pressed')).toBe('true');
    expect(card.textContent).toContain('Available now');
    component.continue();
    expect(router.navigateByUrl).toHaveBeenCalledWith(
      '/workspace/reassurance/front-officer/contracts/new/proportional/' + kind,
    );
    component.selectFamily('Facultative');
    expect(component.selectedTypeCode()).toBe('FACULTATIVE');
    component.selectFamily('Treaty');
    expect(component.selectedTypeCode()).toBeNull();
  });

  it.each(['XOL', 'NON_PROP', 'TreatyNonProportional', 'Treaty XOL'])(
    'opens the XOL form for supported API identifier %s', (code) => {
      const xol = { ...contractTypes[3], code, isImplemented: true };
      component.contractTypes.set([...contractTypes.slice(0, 3), xol]);
      fixture.nativeElement.querySelector('[data-contract-family="Treaty"]').click();
      fixture.detectChanges();
      const card = fixture.nativeElement.querySelector(`[data-contract-type="${code}"]`);
      expect(card.textContent).toContain('Available now');
      card.click();
      fixture.detectChanges();
      expect(card.getAttribute('aria-pressed')).toBe('true');
      const next = [...fixture.nativeElement.querySelectorAll('button')]
        .find((button: any) => button.textContent.includes('Continue to Information')) as HTMLButtonElement;
      expect(next.disabled).toBe(false);
      next.click();
      expect(router.navigateByUrl).toHaveBeenCalledWith('/workspace/reassurance/front-officer/contracts/new/xol');
    },
  );

  it.each(['XOL', 'QUOTA_SHARE', 'SURPLUS', 'UNKNOWN_TREATY'])(
    'keeps family badges, card availability and Continue consistent for unavailable %s', (code) => {
      const unavailable = { ...contractTypes[3], code, isImplemented: code === 'UNKNOWN_TREATY' };
      component.contractTypes.set([contractTypes[0], unavailable]);
      component.selectFamily('Treaty');
      fixture.detectChanges();
      expect(component.familyAvailable('Treaty')).toBe(false);
      const card = fixture.nativeElement.querySelector(`[data-contract-type="${code}"]`);
      expect(card.textContent).toContain('Coming soon');
      expect(card.getAttribute('aria-disabled')).toBe('true');
      card.click();
      expect(component.selectedTypeCode()).toBeNull();
      component.selectedTypeCode.set(code);
      expect(component.canContinue).toBe(false);
      component.continue();
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    },
  );

  it('does not navigate with stale reference data while reloading or after an error', () => {
    component.selectType(contractTypes[0]);
    component.isLoading.set(true);
    component.continue();
    expect(component.canContinue).toBe(false);
    component.isLoading.set(false);
    component.errorMessage.set('Reference API unavailable');
    component.continue();
    expect(component.canContinue).toBe(false);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
