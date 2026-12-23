import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { XolAmountDirective } from './xol-amount.directive';
@Component({
  standalone: true,
  imports: [ReactiveFormsModule, XolAmountDirective],
  template: '<input xolAmount [formControl]="amount" (amountInput)="seen=amount.value" />',
})
class AmountHost {
  readonly amount = new FormControl('99999999999999.1234', {
    nonNullable: true,
    validators: Validators.pattern(/^\d+(\.\d{1,4})?$/),
  });
  seen = '';
}
describe('XOL grouped amount inputs', () => {
  it('groups displayed values without converting exact decimal form values to floating point', () => {
    TestBed.configureTestingModule({ imports: [AmountHost] });
    const fixture = TestBed.createComponent(AmountHost);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('99,999,999,999,999.1234');
    expect(fixture.componentInstance.amount.value).toBe('99999999999999.1234');
    input.value = '1,234,567.8900';
    input.setSelectionRange(input.value.length, input.value.length);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(fixture.componentInstance.amount.value).toBe('1234567.8900');
    expect(fixture.componentInstance.seen).toBe('1234567.8900');
    expect(input.value).toBe('1,234,567.8900');
    expect(fixture.componentInstance.amount.valid).toBe(true);
    fixture.componentInstance.amount.setValue('5000000', { emitEvent: false });
    expect(input.value).toBe('5,000,000');
  });
  it('supports clearing, editing in the middle, invalid input validation and disabled state', () => {
    TestBed.configureTestingModule({ imports: [AmountHost] });
    const fixture = TestBed.createComponent(AmountHost);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '12,934,567';
    input.setSelectionRange(4, 4);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.selectionStart).toBe(4);
    expect(c.amount.value).toBe('12934567');
    input.value = 'invalid';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(c.amount.invalid).toBe(true);
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(c.amount.value).toBe('');
    expect(input.value).toBe('');
    input.dispatchEvent(new Event('blur'));
    expect(c.amount.touched).toBe(true);
    c.amount.disable();
    expect(input.disabled).toBe(true);
  });
});
