import { isXolType, proportionalType } from '../../shared/models/treaty-type.util';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ContractCreationStepperComponent } from '../contract-creation-stepper/contract-creation-stepper.component';
import { ContractTypeReference } from '../../shared/models/contract.model';
import { ContractsService } from '../../shared/services/contracts.service';

@Component({
  selector: 'app-contract-type-selection',
  standalone: true,
  imports: [CommonModule, RouterLink, MatSnackBarModule, ContractCreationStepperComponent],
  templateUrl: './contract-type-selection.component.html',
  styles: ``,
})
export class ContractTypeSelectionComponent implements OnInit {
  readonly dashboardRoute = '/workspace/reassurance/front-officer';
  readonly facultativeRoute = '/workspace/reassurance/front-officer/contracts/new/facultative';
  readonly contractTypes = signal<ContractTypeReference[]>([]);
  readonly selectedFamily = signal<'Facultative' | 'Treaty'>('Facultative');
  readonly selectedTypeCode = signal<string | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  constructor(
    private readonly contractsService: ContractsService,
    private readonly router: Router,
    private readonly snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.loadContractTypes();
  }

  get selectedType(): ContractTypeReference | undefined {
    return this.contractTypes().find((type) => type.code === this.selectedTypeCode());
  }

  get canContinue(): boolean {
    const selectedType = this.selectedType;
    return (
      !this.isLoading() &&
      !this.errorMessage() &&
      !!selectedType &&
      (this.selectedFamily() === 'Facultative') === this.isFacultative(selectedType) &&
      this.isTypeAvailable(selectedType)
    );
  }

  loadContractTypes(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.contractsService.getContractTypes().subscribe({
      next: (types) => {
        this.contractTypes.set(types);
        this.selectFamily(this.selectedFamily());
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(this.getLoadErrorMessage(error));
        this.isLoading.set(false);
      },
    });
  }

  selectType(type: ContractTypeReference): void {
    if (this.isLoading() || this.errorMessage()) return;
    if (!this.isTypeAvailable(type)) {
      this.snackBar.open('This contract type is currently under development.', 'Dismiss', {
        duration: 3500,
        horizontalPosition: 'end',
        verticalPosition: 'top',
      });
      return;
    }

    this.selectedFamily.set(this.isFacultative(type) ? 'Facultative' : 'Treaty');
    this.selectedTypeCode.set(type.code);
  }

  continue(): void {
    if (!this.canContinue) {
      return;
    }

    void this.router.navigateByUrl(this.formRoute(this.selectedType!)!);
  }

  isTypeAvailable(type: ContractTypeReference): boolean {
    return type.isImplemented && this.formRoute(type) !== null;
  }

  private formRoute(type: ContractTypeReference): string | null {
    if (this.isFacultative(type)) return this.facultativeRoute;
    const kind = proportionalType(type.code);
    if (kind) return '/workspace/reassurance/front-officer/contracts/new/proportional/' + kind;
    return isXolType(type.code)
      ? '/workspace/reassurance/front-officer/contracts/new/xol'
      : null;
  }

  selectFamily(family: 'Facultative' | 'Treaty'): void {
    this.selectedFamily.set(family);
    const facultative = this.contractTypes().find(
      (type) => this.isFacultative(type) && this.isTypeAvailable(type),
    );
    this.selectedTypeCode.set(family === 'Facultative' ? (facultative?.code ?? null) : null);
  }

  familyAvailable(family: 'Facultative' | 'Treaty'): boolean {
    return this.contractTypes().some(
      (type) => this.isTypeAvailable(type) && (family === 'Facultative') === this.isFacultative(type),
    );
  }

  typeName(type: ContractTypeReference): string {
    return isXolType(type.code)
      ? 'XOL'
      : type.name;
  }

  typeCategory(type: ContractTypeReference): string {
    return proportionalType(type.code)
      ? 'Proportional'
      : this.typeName(type) === 'XOL'
        ? 'Excess of loss'
        : type.categoryTags.join(' / ');
  }

  visibleTypes() {
    return this.contractTypes().filter((t) =>
      this.selectedFamily() === 'Facultative' ? this.isFacultative(t) : !this.isFacultative(t),
    );
  }
  private isFacultative(type: ContractTypeReference): boolean {
    const normalizedText = `${type.code} ${type.name}`.toLowerCase();
    return normalizedText.includes('facultative');
  }

  private getLoadErrorMessage(error: HttpErrorResponse): string {
    if (error.status === 0) {
      return 'Contract types could not be loaded right now. Check the connection and try again.';
    }

    return 'Contract types could not be loaded. Please retry.';
  }
}
