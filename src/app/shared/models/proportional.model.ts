import { CoverageSelectionPayload, CoverageOption, ContractPanelItem } from './contract.model';
export type PropDecimal = number | string;
export type PropKind = 'QuotaShare' | 'Surplus';
export interface PropContractRequest {
  version: number;
  saveDraft: boolean;
  kind: PropKind;
  name: string | null;
  counterpartyId: number | null;
  currencyId: number | null;
  inceptionDate: string | null;
  expiryDate: string | null;
  receptionDate: string | null;
  coverageSelection: CoverageSelectionPayload | null;
  commissionType: 'Fixed' | 'SlidingScale';
  numberOfSurplusLines: number | null;
  memo: string | null;
  shareBasis: 'Written' | 'Signed';
  premiumBase: 'Premium' | 'EarnedPremium';
  claimReserveBase: 'PaidLosses' | 'OutstandingClaims' | 'IncurredLosses' | null;
  lossRatioBase: 'PaidLosses' | 'OutstandingClaims' | 'IncurredLosses' | null;
  capacity: PropDecimal | null;
  limitOfLiability: PropDecimal | null;
  epi: PropDecimal | null;
  retentionPct: PropDecimal | null;
  cessionPct: PropDecimal | null;
  cedentRetention: PropDecimal | null;
  maximumCession: PropDecimal | null;
  limitCapacity: PropDecimal | null;
  coInsurancePct: PropDecimal | null;
  startingCommissionPct: PropDecimal | null;
  minimumCommissionPct: PropDecimal | null;
  maximumCommissionPct: PropDecimal | null;
  minimumLossRatioPct: PropDecimal | null;
  maximumLossRatioPct: PropDecimal | null;
  writtenSharePct: PropDecimal | null;
  signedSharePct: PropDecimal | null;
}
export interface PropFinancials {
  numberOfSurplusLines?: number | null;
  maximumCessionIsManual?: boolean | null;
  percentagesTotalValid: boolean | null;
  capacity: PropDecimal | null;
  retentionAmount: PropDecimal | null;
  cessionAmount: PropDecimal | null;
  startingCommissionAmount: PropDecimal | null;
  brokerageAmount: PropDecimal | null;
  netPremium: PropDecimal | null;
}
export interface PropFrequency {
  version: number;
  frequency: 'Quarterly' | 'HalfYearly';
  statementDelayUnit: 'Months' | 'Weeks' | 'Days';
  statementDelay: number;
  settlementDelayUnit: 'Months' | 'Weeks' | 'Days';
  settlementDelay: number;
}
export interface PropPeriod {
  number: number;
  periodStart: string;
  periodEnd: string;
  expectedStatementDate: string;
  expectedSettlementDate: string;
}
export interface PropReserve {
  kind: 'Premium' | 'Claim';
  ratePct: PropDecimal | null;
  releaseTiming: 'NextStatement' | 'SamePeriodNextYear';
  interestPct: PropDecimal | null;
  taxPct: PropDecimal | null;
}
export interface PropProfit {
  version: number;
  ratePct: PropDecimal | null;
  managementExpensePct: PropDecimal | null;
  maximumLossRatioPct: PropDecimal | null;
  calculationPeriodMonths: number | null;
  deficitYears: number | null;
  unlimited: boolean;
}
export interface PropStatementInput {
  entryBreakdowns?: Record<string, PropStatementSubrow[]>;
  underwritingYear?: number | null;
  statementYear?: number | null;
  correctionOfStatementId?: number | null;
  additionalToStatementId?: number | null;
  revisions?: { revisedAt: string; revisedBy: string; previousStatus: string }[];
  version: number;
  saveDraft: boolean;
  isAt100Percent: boolean;
  applyShareToEntries?: boolean | null;
  entriesAreAtShare?: boolean;
  receivingDate: string | null;
  reserveEventDate: string | null;
  entries: Record<string, PropDecimal | null>;
  manualOverrides: string[];
  earnedPremium: PropDecimal | null;
  incurredLosses: PropDecimal | null;
  outstandingClaims: PropDecimal | null;
  actualLossRatioPct: PropDecimal | null;
  otherConfirmedExpenses: PropDecimal | null;
}
export interface PropStatementSubrow {
  description: string;
  amount: PropDecimal | null;
}
export interface PropCommissionBreakdown {
  premiumBase: PropDecimal;
  actualLossRatioPct: PropDecimal;
  appliedRatePct: PropDecimal;
  amount: PropDecimal;
  rule: string;
}
export interface PropProfitBreakdown {
  earnedPremium: PropDecimal;
  incurredLosses: PropDecimal;
  ordinaryCommission: PropDecimal;
  managementExpenses: PropDecimal;
  otherConfirmedExpenses: PropDecimal;
  deficitApplied: PropDecimal;
  adjustedTechnicalResult: PropDecimal;
  ratePct: PropDecimal;
  amount: PropDecimal;
  newDeficit: PropDecimal;
  rule: string;
  availableCarriedForwardDeficit: PropDecimal;
  technicalResultBeforeDeficit: PropDecimal;
}
export interface PropReserveBreakdown {
  kind: string;
  baseAmount: PropDecimal | null;
  ratePct: PropDecimal | null;
  calculatedAmount: PropDecimal | null;
  amount: PropDecimal;
  source: string;
}
export interface PropCalculation {
  normalizedInput?: PropStatementInput | null;
  entries: Record<string, PropDecimal>;
  totalCredit: PropDecimal;
  totalDebit: PropDecimal;
  balance: PropDecimal;
  shareAmount: PropDecimal | null;
  appliedShareBasis: string;
  appliedSharePct: PropDecimal | null;
  isAt100Percent: boolean;
  applyShareToEntries?: boolean | null;
  entriesAreAtShare?: boolean;
  commission: PropCommissionBreakdown | null;
  profit: PropProfitBreakdown | null;
  reserves: PropReserveBreakdown[];
  interestAmount: PropDecimal | null;
  taxOnInterest: PropDecimal | null;
  pendingRules: string[];
}
export interface PropClosing {
  id: number;
  panelId: number;
  reinsurer: string;
  sharePct: PropDecimal | null;
  premiumSignedLine: PropDecimal | null;
  brokeragePct: PropDecimal | null;
  brokerageAmount: PropDecimal | null;
  otherDeductions: PropDecimal | null;
  totalDeductions: PropDecimal | null;
  netPayable: PropDecimal | null;
  status: string;
  validated: boolean;
}
export interface PropStatement extends PropPeriod {
  canDelete?: boolean;
  deleteBlockedReason?: string | null;
  displayNumber?: string | null;
  underwritingYear?: number;
  statementYear?: number;
  canEdit?: boolean;
  editBlockedReason?: string | null;
  correctionOfStatementId?: number | null;
  amountAt100Percent: PropDecimal | null;
  id: number;
  receivingDate: string | null;
  draftReceivingDate: string | null;
  settledDate: string | null;
  status: string;
  isAt100Percent: boolean;
  appliedShareBasis: string;
  appliedSharePct: PropDecimal | null;
  balance: PropDecimal;
  shareAmount: PropDecimal | null;
  lastReminderAt: string | null;
  reminderIntervalDays: number;
  premiumReference: string | null;
  closingIssueDate: string | null;
  input: PropStatementInput | null;
  calculation: PropCalculation | null;
  closings: PropClosing[];
}
export interface PropContract {
  panelOverviews?: PropPanelOverview[];
  contractId: number;
  umr: string | null;
  status: string;
  cedentName: string | null;
  currencyCode: string | null;
  currencyDecimalPlaces: number;
  canEdit: boolean;
  isBackOfficer: boolean;
  details: PropContractRequest;
  financials: PropFinancials;
  coverages: Pick<CoverageOption, 'id' | 'code' | 'name' | 'level'>[];
  panels: ContractPanelItem[];
  frequency: PropFrequency | null;
  statements: PropStatement[];
  reserves: PropReserve[];
  profitCommission: PropProfit | null;
}
export interface PropStatementItem {
  code: string;
  label: string;
  side: 'Credit' | 'Debit';
}
export interface PropPanelStatementView {
  panelId: number;
  reinsurer: string;
  sharePct: PropDecimal;
  brokeragePct: PropDecimal | null;
  statement: PropStatement;
}

export interface PropFollowUp {
  contractId: number;
  contract: string | null;
  umr: string | null;
  cedent: string | null;
  currency: string | null;
  statementId: number;
  number: number;
  expectedAmount: PropDecimal | null;
  status: string;
  daysOutstanding: number | null;
  lastReminder: string | null;
}

export interface PropPanelOverview {
  panelId: number;
  shareBasis: string;
  sharePct: PropDecimal | null;
  financials: PropFinancials;
  epi: PropDecimal | null;
  limitOfLiability: PropDecimal | null;
  cedentRetention: PropDecimal | null;
  maximumCession: PropDecimal | null;
  limitCapacity: PropDecimal | null;
  brokeragePct: PropDecimal | null;
  otherDeductions: PropDecimal | null;
  statements: { statementId: number; amount: PropDecimal | null }[];
}
