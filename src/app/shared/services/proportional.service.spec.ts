import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProportionalService } from './proportional.service';
import { PropStatementInput } from '../models/proportional.model';

describe('Proportional statement export and closing requests', () => {
  let api: ProportionalService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProportionalService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses read-only panel-scoped statement and export routes', () => {
    api.panelStatement(2, 7, 4).subscribe();
    const view = http.expectOne('/api/contracts/proportional/2/panels/7/statements/4');
    expect(view.request.method).toBe('GET');
    view.flush({});
    api.exportPanelStatement(2, 7, 4).subscribe();
    const exportRequest = http.expectOne(
      '/api/contracts/proportional/2/panels/7/statements/4/excel',
    );
    expect(exportRequest.request.responseType).toBe('blob');
    exportRequest.flush(new Blob());
  });
  it('prepares an additional statement through a read-only preview request', () => {
    api.prepareAdditionalStatement(2, 4).subscribe();
    const request = http.expectOne('/api/contracts/proportional/2/statements/4/additional/preview');
    expect(request.request.method).toBe('GET');
    request.flush({ id: 0, number: 5 });
  });
  it('calculates unsaved additional inputs without calling a save endpoint', () => {
    const input = {
      version: 3,
      saveDraft: true,
      entries: { Premium: '100' },
    } as unknown as PropStatementInput;
    api.calculateAdditionalStatement(2, 4, input).subscribe();
    const request = http.expectOne(
      '/api/contracts/proportional/2/statements/4/additional/calculate',
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBe(input);
    request.flush({});
  });
  it('creates and saves an addition in one request containing the entered values and version', () => {
    const input = {
      version: 3,
      saveDraft: true,
      entries: { Premium: '100' },
    } as unknown as PropStatementInput;
    api.saveAdditionalStatement(2, 4, input).subscribe();
    const request = http.expectOne('/api/contracts/proportional/2/statements/4/additional/save');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBe(input);
    request.flush({});
  });

  it('downloads the statement Excel endpoint as a blob', () => {
    const result = vi.fn();
    api.exportStatement(2, 4).subscribe(result);
    const request = http.expectOne('/api/contracts/proportional/2/statements/4/excel');
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    const blob = new Blob(['xlsx']);
    request.flush(blob);
    expect(result).toHaveBeenCalledWith(blob);
  });

  it('leaves reference generation to the backend when recording a closing', () => {
    api.closing(2, 4, 3, '2026-12-14').subscribe();
    const request = http.expectOne('/api/contracts/proportional/2/statements/4/closing');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ version: 3, issueDate: '2026-12-14' });
    request.flush({});
  });
  it('deletes the exact statement using the current contract version', () => {
    api.deleteStatement(2, 5, 4).subscribe();
    const request = http.expectOne('/api/contracts/proportional/2/statements/5');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.body).toEqual({ version: 4 });
    request.flush({});
  });
});
