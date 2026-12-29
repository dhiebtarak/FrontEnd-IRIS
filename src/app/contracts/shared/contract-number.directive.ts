import { Directive, ElementRef, HostListener, Input, forwardRef, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { formatContractNumber, roundContractNumber } from './contract-number';
/** Grouped numeric display with ungrouped form and API values. */
@Directive({
  selector: 'input[irisNumber]',
  standalone: true,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ContractNumberDirective),
      multi: true,
    },
  ],
})
export class ContractNumberDirective implements ControlValueAccessor {
  @Input() irisNumberDigits = 3;
  private readonly input = inject(ElementRef<HTMLInputElement>).nativeElement;
  private canonical = '';
  private focused = false;
  private change: (value: string | number | null) => void = () => {};
  private touched: () => void = () => {};
  writeValue(value: string | number | null) {
    this.canonical = value === null || value === undefined ? '' : String(value);
    this.render();
  }
  registerOnChange(change: (value: string | number | null) => void) {
    this.change = change;
  }
  registerOnTouched(touched: () => void) {
    this.touched = touched;
  }
  setDisabledState(disabled: boolean) {
    this.input.disabled = disabled;
  }
  @HostListener('focus') focus() {
    this.focused = true;
    this.render();
  }
  @HostListener('blur') blur() {
    if (/^-?\d+\.$/.test(this.canonical)) {
      this.canonical = this.canonical.slice(0, -1);
      this.change(this.irisNumberDigits === 0 ? Number(this.canonical) : this.canonical);
    }
    this.focused = false;
    this.render();
    this.touched();
  }
  @HostListener('input') edit() {
    const caret = this.input.selectionStart ?? this.input.value.length;
    const logicalCaret = this.input.value.slice(0, caret).replace(/[,\s]/g, '').length;
    let value = this.input.value.replace(/[,\s]/g, '');
    if (
      this.irisNumberDigits > 0 &&
      /^-?\d+\.\d+$/.test(value) &&
      value.split('.')[1].length > this.irisNumberDigits
    )
      value = roundContractNumber(value, this.irisNumberDigits);
    this.canonical = value;
    this.change(
      value === ''
        ? null
        : this.irisNumberDigits === 0 && /^-?\d+$/.test(value)
          ? Number(value)
          : value,
    );
    this.render();
    let next = 0,
      logical = 0;
    while (next < this.input.value.length && logical < logicalCaret) {
      if (this.input.value[next] !== ',') logical++;
      next++;
    }
    this.input.setSelectionRange(next, next);
  }
  private render() {
    this.input.value = formatContractNumber(this.canonical, this.irisNumberDigits, !this.focused);
  }
}
