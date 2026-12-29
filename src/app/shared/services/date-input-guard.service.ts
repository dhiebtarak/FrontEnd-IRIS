import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';

/** Shared native-calendar guard: retain normal calendar behaviour, with four-digit years. */
@Injectable({ providedIn: 'root' })
export class DateInputGuardService {
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private started = false;

  start() {
    if (this.started || !this.document.defaultView) return;
    this.started = true;
    const handle = (event: Event) => {
      const target = event.target as HTMLInputElement | null;
      if (target?.tagName !== 'INPUT' || !['date', 'datetime-local', 'month'].includes(target.type))
        return;
      target.dir = 'ltr';
      const suffix =
        target.type === 'month' ? '-12' : target.type === 'date' ? '-12-31' : '-12-31T23:59:59';
      if (!target.max || Number(target.max.split('-')[0]) > 9999) target.max = '9999' + suffix;
      if (!target.min)
        target.min =
          target.type === 'month'
            ? '0001-01'
            : target.type === 'date'
              ? '0001-01-01'
              : '0001-01-01T00:00';
      const match = /^(\d{5,})(-\d{2}(?:-\d{2})?(?:T.*)?)$/.exec(target.value);
      if (match) target.value = match[1].slice(0, 4) + match[2];
    };
    const paste = (event: Event) => {
      const target = event.target as HTMLInputElement | null;
      if (target?.tagName !== 'INPUT' || !['date', 'datetime-local', 'month'].includes(target.type))
        return;
      const text = (event as ClipboardEvent).clipboardData?.getData('text')?.trim() ?? '';
      const match = /^(\d{5,})(-\d{2}(?:-\d{2})?(?:T.*)?)$/.exec(text);
      if (!match) return;
      event.preventDefault();
      target.value = match[1].slice(0, 4) + match[2];
      target.dispatchEvent(new Event('input', { bubbles: true }));
    };
    this.document.addEventListener('paste', paste, true);
    for (const name of ['focusin', 'input', 'change'] as const)
      this.document.addEventListener(name, handle, true);
    this.destroy.onDestroy(() => {
      this.document.removeEventListener('paste', paste, true);
      for (const name of ['focusin', 'input', 'change'] as const)
        this.document.removeEventListener(name, handle, true);
    });
  }
}
