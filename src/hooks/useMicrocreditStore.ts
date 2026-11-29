import { useCallback, useEffect, useState } from 'react';
import rawSeed from '../data/seedData.json';
import type {
  LedgerEntry,
  LoanRecord,
  MicrocreditDatabase,
  OperatorId,
} from '../types/microcredit';

const STORAGE_KEY = 'sunrise_microcredit_db_v2';
const PAYMENT_CONFIG_KEY = 'sunrise_microcredit_payment_v1';

export interface PaymentChannelConfig {
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  accountTitle: string;
}

const DEFAULT_PAYMENT_CONFIG: PaymentChannelConfig = {
  bkashNumber: '01700-000000',
  nagadNumber: '01700-000000',
  rocketNumber: '01700-000000',
  accountTitle: 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প (SMP)',
};

const SEED_DATA = rawSeed as MicrocreditDatabase;

function loadDatabase(): MicrocreditDatabase {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as MicrocreditDatabase;
      if (parsed && Array.isArray(parsed.loans) && parsed.loans.length >= 162) {
        return parsed;
      }
    }
  } catch {
    // Fallback to verified PDF seed
  }
  return SEED_DATA;
}

function loadPaymentConfig(): PaymentChannelConfig {
  try {
    const saved = localStorage.getItem(PAYMENT_CONFIG_KEY);
    if (saved) {
      return { ...DEFAULT_PAYMENT_CONFIG, ...JSON.parse(saved) };
    }
  } catch {
    // Ignore storage error
  }
  return DEFAULT_PAYMENT_CONFIG;
}

export function useMicrocreditStore() {
  const [db, setDb] = useState<MicrocreditDatabase>(() => loadDatabase());
  const [paymentConfig, setPaymentConfig] = useState<PaymentChannelConfig>(() =>
    loadPaymentConfig()
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore quota errors
    }
  }, [db]);

  useEffect(() => {
    try {
      localStorage.setItem(PAYMENT_CONFIG_KEY, JSON.stringify(paymentConfig));
    } catch {
      // Ignore quota errors
    }
  }, [paymentConfig]);

  const addInstallment = useCallback(
    (loanId: string, date: string, amount: number, note?: string) => {
      if (amount <= 0) return;
      setDb((prev) => ({
        ...prev,
        lastUpdated: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        loans: prev.loans.map((loan) => {
          if (loan.id !== loanId) return loan;
          const nextInstallments = [...loan.installments, { date, amount }];
          const nextPaid = nextInstallments.reduce((s, i) => s + i.amount, 0);
          const nextRemaining = Math.max(0, loan.totalLoan - nextPaid);
          const nextNotes =
            note && note.trim() ? [...loan.notes, note.trim()] : loan.notes;
          return {
            ...loan,
            installments: nextInstallments,
            totalPaid: nextPaid,
            remaining: nextRemaining,
            status: nextRemaining === 0 ? 'completed' : 'active',
            notes: nextNotes,
          };
        }),
      }));
    },
    []
  );

  const updateLoanOperator = useCallback(
    (loanId: string, operatorId: OperatorId) => {
      setDb((prev) => ({
        ...prev,
        loans: prev.loans.map((loan) =>
          loan.id === loanId ? { ...loan, operatorId } : loan
        ),
      }));
    },
    []
  );

  const addLoan = useCallback(
    (input: {
      name: string;
      contact: string;
      operatorId: OperatorId;
      date: string;
      principal: number;
      profit: number;
      note?: string;
    }) => {
      setDb((prev) => {
        const maxNum = prev.loans.reduce((max, l) => {
          const n = Number(l.id.replace('SMP-', ''));
          return Number.isFinite(n) && n > max ? n : max;
        }, 162);
        const nextId = `SMP-${String(maxNum + 1).padStart(2, '0')}`;
        const totalLoan = input.principal + input.profit;
        const newLoan: LoanRecord = {
          id: nextId,
          name: input.name.trim(),
          contact: input.contact.trim(),
          operatorId: input.operatorId,
          disbursements: [
            {
              date: input.date,
              principal: input.principal,
              profit: input.profit,
            },
          ],
          installments: [],
          notes: input.note?.trim() ? [input.note.trim()] : [],
          principal: input.principal,
          profit: input.profit,
          totalLoan,
          totalPaid: 0,
          remaining: totalLoan,
          status: 'active',
        };
        return {
          ...prev,
          loans: [newLoan, ...prev.loans],
        };
      });
    },
    []
  );

  const addLedgerEntry = useCallback(
    (type: 'income' | 'expense', date: string, desc: string, amount: number) => {
      if (amount <= 0 || !desc.trim()) return;
      setDb((prev) => {
        const list = type === 'income' ? prev.otherIncome : prev.otherExpense;
        const maxSerial = list.reduce((m, r) => (r.serial > m ? r.serial : m), 0);
        const entry: LedgerEntry = {
          serial: maxSerial + 1,
          date: date.trim(),
          desc: desc.trim(),
          amount,
        };
        return type === 'income'
          ? { ...prev, otherIncome: [entry, ...prev.otherIncome] }
          : { ...prev, otherExpense: [entry, ...prev.otherExpense] };
      });
    },
    []
  );

  const resetToVerifiedPdfData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setDb(SEED_DATA);
  }, []);

  const exportBackupJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(db, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sunrise-smp-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [db]);

  return {
    db,
    paymentConfig,
    setPaymentConfig,
    addInstallment,
    updateLoanOperator,
    addLoan,
    addLedgerEntry,
    resetToVerifiedPdfData,
    exportBackupJson,
  };
}
