import {
  Directive,
  ElementRef,
  EventEmitter,
  forwardRef,
  HostListener,
  Output,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

// Group only the displayed integer part; decimal text remains exact in the form/API.
@Directive({
  selector: 'input[xolAmount]',
  standalone: true,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => XolAmountDirective), multi: true },
  ],
})
export class XolAmountDirective implements ControlValueAccessor {
  @Output() readonly amountInput = new EventEmitter<void>();
  private change: (value: string) => void = () => {};
  private touched: () => void = () => {};
  constructor(private readonly element: ElementRef<HTMLInputElement>) {}
  private format(value: string): string {
    const parts = /^(-?)(\d*)(\.\d*)?$/.exec(value);
    return parts
      ? parts[1] + parts[2].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (parts[3] ?? '')
      : value;
  }
  writeValue(value: string | number | null): void {
    this.element.nativeElement.value = this.format(value == null ? '' : String(value));
  }
  registerOnChange(change: (value: string) => void): void {
    this.change = change;
  }
  registerOnTouched(touched: () => void): void {
    this.touched = touched;
  }
  setDisabledState(disabled: boolean): void {
    this.element.nativeElement.disabled = disabled;
  }
  @HostListener('blur') blur(): void {
    this.touched();
  }
  @HostListener('input') input(): void {
    const input = this.element.nativeElement;
    const before = input.value
      .slice(0, input.selectionStart ?? input.value.length)
      .replace(/,/g, '').length;
    const value = input.value.replace(/,/g, '');
    input.value = this.format(value);
    let cursor = 0,
      characters = 0;
    while (cursor < input.value.length && characters < before) {
      if (input.value[cursor] !== ',') characters++;
      cursor++;
    }
    input.setSelectionRange(cursor, cursor);
    this.change(value);
    this.amountInput.emit();
  }
}
