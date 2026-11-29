export type OperatorId =
  | 'faysal'
  | 'noman'
  | 'tajul'
  | 'ikbal'
  | 'mikail'
  | 'saidul'
  | 'direct';

export interface Entrepreneur {
  id: 'noman' | 'ikbal' | 'mikail' | 'faysal' | 'tajul';
  serial: number;
  name: string;
  shortName: string;
  fatherName: string;
  nid: string;
  initialCapital: number;
}

export interface SavingsMonthRow {
  month: string;
  faysal: number;
  noman: number;
  tajul: number;
  ikbal: number;
  mikail: number;
}

export interface LoanDisbursement {
  date: string;
  principal: number;
  profit: number;
}

export interface LoanInstallment {
  date: string;
  amount: number;
}

export interface LoanRecord {
  id: string;
  name: string;
  contact: string;
  operatorId: OperatorId;
  disbursements: LoanDisbursement[];
  installments: LoanInstallment[];
  notes: string[];
  principal: number;
  profit: number;
  totalLoan: number;
  totalPaid: number;
  remaining: number;
  status: 'completed' | 'active';
}

export interface CompletedSummaryRow {
  serial: number;
  name: string;
  monthlyInstallment: number;
}

export interface LedgerEntry {
  serial: number;
  date: string;
  desc: string;
  amount: number;
}

export interface LoanChargeTier {
  range: string;
  fee: number;
}

export interface LateFeeExample {
  due: number;
  fee: number;
}

export interface NextMonthForecast {
  expectedCollection: number;
  estimatedUnpaid: number;
  previousBalance: number;
  lendableAmount: number;
}

export interface MicrocreditDatabase {
  lastUpdated: string;
  entrepreneurs: Entrepreneur[];
  savingsMatrix: SavingsMonthRow[];
  loans: LoanRecord[];
  completedSummaryTable: CompletedSummaryRow[];
  otherIncome: LedgerEntry[];
  otherExpense: LedgerEntry[];
  loanCharges: LoanChargeTier[];
  lateFeeExamples: LateFeeExample[];
  nextMonthForecast: NextMonthForecast;
}

export type ProfitMode = 'realized' | 'completed_only' | 'expected';

export type NavTab =
  | 'dashboard'
  | 'customer'
  | 'loans'
  | 'entrepreneurs'
  | 'ledger'
  | 'guide';
