import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateInputGuardService } from './date-input-guard.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule],
  template: '<input type="date" [formControl]="date">',
})
class DateFixture {
  date = new FormControl('');
}

describe('Date input year guard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DateFixture] });
    TestBed.inject(DateInputGuardService).start();
  });
  it('limits keyboard year input before Angular receives it', () => {
    const f = TestBed.createComponent(DateFixture);
    f.detectChanges();
    document.body.appendChild(f.nativeElement);
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(input.max).toBe('9999-12-31');
    expect(input.dir).toBe('ltr');
    input.value = '20245-12-10';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.value).toBe('2024-12-10');
    expect(f.componentInstance.date.value).toBe('2024-12-10');
    f.destroy();
    f.nativeElement.remove();
  });
  it('truncates a pasted long year and keeps the month and day', () => {
    const f = TestBed.createComponent(DateFixture);
    f.detectChanges();
    document.body.appendChild(f.nativeElement);
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { getData: () => '202454858-12-10' } });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(f.componentInstance.date.value).toBe('2024-12-10');
    f.destroy();
    f.nativeElement.remove();
  });
  it('preserves existing tighter date limits and ignores ordinary numeric fields', () => {
    const input = document.createElement('input');
    input.type = 'date';
    input.max = '2030-12-31';
    input.min = '2000-01-01';
    document.body.append(input);
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(input.max).toBe('2030-12-31');
    expect(input.min).toBe('2000-01-01');
    input.remove();
    const amount = document.createElement('input');
    amount.type = 'number';
    amount.value = '202454858';
    document.body.append(amount);
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    expect(amount.value).toBe('202454858');
    amount.remove();
  });
});
