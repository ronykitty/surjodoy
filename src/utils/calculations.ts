import type {
  LoanRecord,
  MicrocreditDatabase,
  OperatorId,
  ProfitMode,
} from '../types/microcredit';

export interface EntrepreneurAnalytics {
  id: 'noman' | 'ikbal' | 'mikail' | 'faysal' | 'tajul';
  serial: number;
  name: string;
  shortName: string;
  fatherName: string;
  nid: string;
  initialCapital: number;
  totalSavings: number;
  totalCapital: number;
  capitalSharePct: number;
  proportionalProfit: number;
  operatedTotalCount: number;
  operatedCompletedCount: number;
  operatedActiveCount: number;
  operatedPrincipal: number;
  operatedTotalLoan: number;
  operatedCollected: number;
  operatedRemaining: number;
}

export interface MonthlyTrendPoint {
  key: string; // YYYY-MM
  label: string;
  disbursed: number;
  collected: number;
  savings: number;
}

const BN_MONTHS: Record<string, string> = {
  '01': 'জানু',
  '02': 'ফেব্রু',
  '03': 'মার্চ',
  '04': 'এপ্রি',
  '05': 'মে',
  '06': 'জুন',
  '07': 'জুলাই',
  '08': 'আগস্ট',
  '09': 'সেপ্টে',
  '10': 'অক্টো',
  '11': 'নভে',
  '12': 'ডিসে',
};

const TEXT_MONTH_MAP: Record<string, string> = {
  জানুয়ারি: '01',
  জানু: '01',
  jan: '01',
  ফেব্রুয়ারি: '02',
  ফেব্রু: '02',
  feb: '02',
  মার্চ: '03',
  mar: '03',
  এপ্রিল: '04',
  apr: '04',
  মে: '05',
  may: '05',
  জুন: '06',
  jun: '06',
  জুলাই: '07',
  jul: '07',
  আগস্ট: '08',
  aug: '08',
  সেপ্টেম্বর: '09',
  sep: '09',
  অক্টোবর: '10',
  oct: '10',
  নভেম্বর: '11',
  nov: '11',
  ডিসেম্বর: '12',
  dec: '12',
};

export function parseDateToYearMonth(dateStr: string): string | null {
  const s = dateStr.trim();
  // DD/MM/YYYY
  const m1 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m1) {
    let year = m1[3];
    // Fix one known typo in SMP-76 PDF ("14/04/2006" -> "2026")
    if (year === '2006') year = '2026';
    const month = m1[2].padStart(2, '0');
    return `${year}-${month}`;
  }
  // e.g. "20 মে 2025"
  const m2 = s.match(/^\d{1,2}\s+([^\s]+)\s+(\d{4})$/);
  if (m2) {
    const mm = TEXT_MONTH_MAP[m2[1].toLowerCase()] ?? TEXT_MONTH_MAP[m2[1]];
    if (mm) return `${m2[2]}-${mm}`;
  }
  // e.g. "Feb-25"
  const m3 = s.match(/^([A-Za-z]{3})-(\d{2})$/);
  if (m3) {
    const mm = TEXT_MONTH_MAP[m3[1].toLowerCase()];
    if (mm) return `20${m3[2]}-${mm}`;
  }
  return null;
}

export function computeDashboardMetrics(
  db: MicrocreditDatabase,
  profitMode: ProfitMode = 'realized'
) {
  const totalInitialCapital = db.entrepreneurs.reduce(
    (sum, e) => sum + e.initialCapital,
    0
  );

  const personalSavingsMap: Record<
    'faysal' | 'noman' | 'tajul' | 'ikbal' | 'mikail',
    number
  > = {
    faysal: 0,
    noman: 0,
    tajul: 0,
    ikbal: 0,
    mikail: 0,
  };

  for (const row of db.savingsMatrix) {
    personalSavingsMap.faysal += row.faysal;
    personalSavingsMap.noman += row.noman;
    personalSavingsMap.tajul += row.tajul;
    personalSavingsMap.ikbal += row.ikbal;
    personalSavingsMap.mikail += row.mikail;
  }

  const totalSavings = Object.values(personalSavingsMap).reduce((a, b) => a + b, 0);
  const totalCapital = totalInitialCapital + totalSavings;

  let totalDisbursedPrincipal = 0;
  let totalExpectedLoanProfit = 0;
  let totalLoanWithProfit = 0;
  let totalCollected = 0;
  let totalRemaining = 0;
  let completedLoansCount = 0;
  let activeLoansCount = 0;
  let realizedLoanProfit = 0;
  let completedLoansProfit = 0;

  for (const loan of db.loans) {
    totalDisbursedPrincipal += loan.principal;
    totalExpectedLoanProfit += loan.profit;
    totalLoanWithProfit += loan.totalLoan;
    totalCollected += loan.totalPaid;
    totalRemaining += loan.remaining;

    if (loan.remaining <= 0) {
      completedLoansCount += 1;
      completedLoansProfit += loan.profit;
    } else {
      activeLoansCount += 1;
    }

    if (loan.totalLoan > 0) {
      // Exact profit ratio in every paid installment (profit / totalLoan = 1/6)
      realizedLoanProfit += (loan.totalPaid * loan.profit) / loan.totalLoan;
    }
  }

  const otherIncomeTotal = db.otherIncome.reduce((s, r) => s + r.amount, 0);
  const otherExpenseTotal = db.otherExpense.reduce((s, r) => s + r.amount, 0);
  const netOther = otherIncomeTotal - otherExpenseTotal;

  const completedMonthlyCapacity = db.completedSummaryTable.reduce(
    (s, r) => s + r.monthlyInstallment,
    0
  );

  // Choose profit pool according to transparent user-selectable mode
  const profitPool =
    profitMode === 'expected'
      ? totalExpectedLoanProfit + netOther
      : profitMode === 'completed_only'
        ? completedLoansProfit + netOther
        : Math.round(realizedLoanProfit) + netOther;

  const entrepreneurStats: EntrepreneurAnalytics[] = db.entrepreneurs.map((ent) => {
    const sav = personalSavingsMap[ent.id] ?? 0;
    const totCap = ent.initialCapital + sav;
    const sharePct = totalCapital > 0 ? (totCap / totalCapital) * 100 : 0;
    const propProfit = totalCapital > 0 ? (totCap / totalCapital) * profitPool : 0;

    const operated = db.loans.filter((l) => l.operatorId === ent.id);
    const comp = operated.filter((l) => l.remaining <= 0);
    const act = operated.filter((l) => l.remaining > 0);

    return {
      ...ent,
      totalSavings: sav,
      totalCapital: totCap,
      capitalSharePct: sharePct,
      proportionalProfit: Math.round(propProfit),
      operatedTotalCount: operated.length,
      operatedCompletedCount: comp.length,
      operatedActiveCount: act.length,
      operatedPrincipal: operated.reduce((s, l) => s + l.principal, 0),
      operatedTotalLoan: operated.reduce((s, l) => s + l.totalLoan, 0),
      operatedCollected: operated.reduce((s, l) => s + l.totalPaid, 0),
      operatedRemaining: operated.reduce((s, l) => s + l.remaining, 0),
    };
  });

  // Operator summary including Saidul & Direct
  const operatorSummary: Record<
    OperatorId,
    { total: number; completed: number; active: number; totalLoan: number; collected: number; remaining: number }
  > = {
    faysal: { total: 0, completed: 0, active: 0, totalLoan: 0, collected: 0, remaining: 0 },
    noman: { total: 0, completed: 0, active: 0, totalLoan: 0, collected: 0, remaining: 0 },
    tajul: { total: 0, completed: 0, active: 0, totalLoan: 0, collected: 0, remaining: 0 },
    ikbal: { total: 0, completed: 0, active: 0, totalLoan: 0, collected: 0, remaining: 0 },
    mikail: { total: 0, completed: 0, active: 0, totalLoan: 0, collected: 0, remaining: 0 },
    saidul: { total: 0, completed: 0, active: 0, totalLoan: 0, collected: 0, remaining: 0 },
    direct: { total: 0, completed: 0, active: 0, totalLoan: 0, collected: 0, remaining: 0 },
  };

  for (const loan of db.loans) {
    const bucket = operatorSummary[loan.operatorId];
    bucket.total += 1;
    if (loan.remaining <= 0) bucket.completed += 1;
    else bucket.active += 1;
    bucket.totalLoan += loan.totalLoan;
    bucket.collected += loan.totalPaid;
    bucket.remaining += loan.remaining;
  }

  // Monthly time-series from real disbursement & installment dates
  const monthMap = new Map<string, MonthlyTrendPoint>();
  const ensureMonth = (ym: string) => {
    if (!monthMap.has(ym)) {
      const [y, m] = ym.split('-');
      const shortY = y.slice(2);
      monthMap.set(ym, {
        key: ym,
        label: `${BN_MONTHS[m] ?? m} '${shortY}`,
        disbursed: 0,
        collected: 0,
        savings: 0,
      });
    }
    return monthMap.get(ym)!;
  };

  for (const loan of db.loans) {
    for (const d of loan.disbursements) {
      const ym = parseDateToYearMonth(d.date);
      if (ym) ensureMonth(ym).disbursed += d.principal;
    }
    for (const inst of loan.installments) {
      const ym = parseDateToYearMonth(inst.date);
      if (ym) ensureMonth(ym).collected += inst.amount;
    }
  }

  for (const srow of db.savingsMatrix) {
    const ym = parseDateToYearMonth(srow.month);
    if (ym) {
      ensureMonth(ym).savings +=
        srow.faysal + srow.noman + srow.tajul + srow.ikbal + srow.mikail;
    }
  }

  const monthlyTrend = Array.from(monthMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key)
  );

  return {
    totalInitialCapital,
    totalSavings,
    totalCapital,
    totalDisbursedPrincipal,
    totalExpectedLoanProfit,
    totalLoanWithProfit,
    totalCollected,
    totalRemaining,
    completedLoansCount,
    activeLoansCount,
    totalLoansCount: db.loans.length,
    otherIncomeTotal,
    otherExpenseTotal,
    netOther,
    realizedLoanProfit: Math.round(realizedLoanProfit),
    completedLoansProfit,
    profitPool,
    completedMonthlyCapacity,
    entrepreneurStats,
    operatorSummary,
    monthlyTrend,
    recoveryRatePct:
      totalLoanWithProfit > 0 ? (totalCollected / totalLoanWithProfit) * 100 : 0,
  };
}

export function getSuggestedInstallment(loan: LoanRecord): number {
  if (loan.remaining <= 0) return 0;
  // Standard 10-month installment is totalLoan / 12 (i.e. principal / 10)
  const standard = Math.round(loan.principal / 10);
  return Math.min(loan.remaining, standard > 0 ? standard : loan.remaining);
}
