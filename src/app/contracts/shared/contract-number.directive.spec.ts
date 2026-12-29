import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ContractNumberDirective } from './contract-number.directive';
import { formatContractNumber } from './contract-number';
@Component({
  standalone: true,
  imports: [ReactiveFormsModule, ContractNumberDirective],
  template: `<input irisNumber [formControl]="amount" /><input
      irisNumber
      [irisNumberDigits]="0"
      [formControl]="count"
    />`,
})
class Host {
  amount = new FormControl<string | null>('2000000.125');
  count = new FormControl<number | null>(1000);
}
describe('Treaty numeric inputs', () => {
  it('groups the displayed value but keeps ungrouped exact form values', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('2,000,000.125');
    input.dispatchEvent(new Event('focus'));
    input.value = '3,000,000.25';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('3,000,000.250');
    expect(f.componentInstance.amount.value).toBe('3000000.25');
  });
  it('rounds newly entered fractions to three places without floating point drift', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '999,999.9995';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('1,000,000.000');
    expect(f.componentInstance.amount.value).toBe('1000000.000');
  });
  it('preserves existing finer precision and zero, clears to null and respects disabled state', () => {
    const f = TestBed.createComponent(Host);
    f.componentInstance.amount.setValue('1.12345678');
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('1.123');
    expect(f.componentInstance.amount.value).toBe('1.12345678');
    f.componentInstance.amount.setValue('0');
    expect(input.value).toBe('0.000');
    input.value = '';
    input.dispatchEvent(new Event('input'));
    expect(f.componentInstance.amount.value).toBeNull();
    f.componentInstance.amount.disable();
    expect(input.disabled).toBe(true);
  });
  it('keeps counts as grouped integers and supports large exact decimal displays', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const input = f.nativeElement.querySelectorAll('input')[1] as HTMLInputElement;
    expect(input.value).toBe('1,000');
    input.value = '2,000';
    input.dispatchEvent(new Event('input'));
    expect(f.componentInstance.count.value).toBe(2000);
    expect(formatContractNumber('99999999999999.9995')).toBe('100,000,000,000,000.000');
  });
  it('normalizes an unfinished decimal separator when leaving the field', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.dispatchEvent(new Event('focus'));
    input.value = '1,234.';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('1,234.000');
    expect(f.componentInstance.amount.value).toBe('1234');
  });
});
