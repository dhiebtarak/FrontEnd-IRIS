import { UpdateContractPanelRequest } from '../models/contract.model';
import { PropPanelOverview } from '../models/proportional.model';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  PropContractRequest,
  PropContract,
  PropFinancials,
  PropPeriod,
  PropFrequency,
  PropProfit,
  PropReserve,
  PropStatementInput,
  PropCalculation,
  PropStatementItem,
  PropStatement,
  PropFollowUp,
  PropPanelStatementView,
} from '../models/proportional.model';
@Injectable({ providedIn: 'root' })
export class ProportionalService {
  private readonly url = '/api/contracts/proportional';
  constructor(private readonly http: HttpClient) {}
  get(id: number) {
    return this.http.get<PropContract>(`${this.url}/${id}`);
  }
  save(id: number | null, r: PropContractRequest) {
    return id === null
      ? this.http.post<PropContract>(this.url, r)
      : this.http.put<PropContract>(`${this.url}/${id}`, r);
  }
  preview(r: PropContractRequest) {
    return this.http.post<PropFinancials>(`${this.url}/preview`, r);
  }
  previewFrequency(id: number, r: PropFrequency) {
    return this.http.post<PropPeriod[]>(`${this.url}/${id}/frequency/preview`, r);
  }
  frequency(id: number, r: PropFrequency) {
    return this.http.put<PropContract>(`${this.url}/${id}/frequency`, r);
  }
  reserves(id: number, version: number, reserves: PropReserve[]) {
    return this.http.put<PropContract>(`${this.url}/${id}/reserves`, { version, reserves });
  }
  profit(id: number, r: PropProfit) {
    return this.http.put<PropContract>(`${this.url}/${id}/profit-commission`, r);
  }
  ready(id: number, version: number) {
    return this.http.post<PropContract>(`${this.url}/${id}/ready`, { version });
  }
  followUps(search: string, status: string, page: number) {
    return this.http.get<PropFollowUp[]>(`${this.url}/closings/follow-up`, {
      params: { search, status, page },
    });
  }
  previewPanel(
    id: number,
    request: Pick<
      UpdateContractPanelRequest,
      'writtenSharePct' | 'signedSharePct' | 'brokeragePct' | 'otherDeductionsPercentage'
    >,
  ) {
    return this.http.post<PropPanelOverview>(`${this.url}/${id}/panels/preview`, request);
  }
  items() {
    return this.http.get<PropStatementItem[]>(`${this.url}/statement-items`);
  }
  panelStatement(id: number, panelId: number, statementId: number) {
    return this.http.get<PropPanelStatementView>(
      `${this.url}/${id}/panels/${panelId}/statements/${statementId}`,
    );
  }
  exportPanelStatement(id: number, panelId: number, statementId: number) {
    return this.http.get(`${this.url}/${id}/panels/${panelId}/statements/${statementId}/excel`, {
      responseType: 'blob',
    });
  }
  calculate(id: number, statementId: number, r: PropStatementInput) {
    return this.http.post<PropCalculation>(
      `${this.url}/${id}/statements/${statementId}/calculate`,
      r,
    );
  }
  addStatement(id: number, statementId: number, version: number) {
    return this.http.post<PropContract>(`${this.url}/${id}/statements/${statementId}/additional`, {
      version,
    });
  }
  prepareAdditionalStatement(id: number, sourceStatementId: number) {
    return this.http.get<PropStatement>(
      `${this.url}/${id}/statements/${sourceStatementId}/additional/preview`,
    );
  }
  calculateAdditionalStatement(id: number, sourceStatementId: number, request: PropStatementInput) {
    return this.http.post<PropCalculation>(
      `${this.url}/${id}/statements/${sourceStatementId}/additional/calculate`,
      request,
    );
  }
  saveAdditionalStatement(id: number, sourceStatementId: number, request: PropStatementInput) {
    return this.http.post<PropContract>(
      `${this.url}/${id}/statements/${sourceStatementId}/additional/save`,
      request,
    );
  }
  statement(id: number, statementId: number, r: PropStatementInput) {
    return this.http.put<PropContract>(`${this.url}/${id}/statements/${statementId}`, r);
  }
  deleteStatement(id: number, statementId: number, version: number) {
    return this.http.delete<PropContract>(`${this.url}/${id}/statements/${statementId}`, {
      body: { version },
    });
  }
  exportStatement(id: number, statementId: number) {
    return this.http.get(`${this.url}/${id}/statements/${statementId}/excel`, {
      responseType: 'blob',
    });
  }
  closing(id: number, statementId: number, version: number, issueDate: string) {
    return this.http.post<PropContract>(`${this.url}/${id}/statements/${statementId}/closing`, {
      version,
      issueDate,
    });
  }
  reminder(id: number, statementId: number, version: number) {
    return this.http.post<PropContract>(`${this.url}/${id}/statements/${statementId}/reminder`, {
      version,
    });
  }
  validateClosing(id: number, statementId: number, closingId: number, version: number) {
    return this.http.post<PropContract>(
      `${this.url}/${id}/statements/${statementId}/closings/${closingId}/validate`,
      { version },
    );
  }
}
