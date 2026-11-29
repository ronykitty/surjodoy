import { ArrowRight, CheckCircle2, Clock, QrCode, Users, Wallet } from 'lucide-react';
import type { LoanRecord, MicrocreditDatabase, NavTab, OperatorId } from '../types/microcredit';
import { computeDashboardMetrics } from '../utils/calculations';
import {
  formatBDT,
  formatCountBn,
  formatPercentBn,
  OPERATOR_META,
  toBanglaDigits,
} from '../utils/formatters';
import { LoanStatusDonut, MonthlyCashflowChart } from './Charts';

interface DashboardViewProps {
  db: MicrocreditDatabase;
  onNavigate: (tab: NavTab) => void;
  onSelectLoan: (loan: LoanRecord) => void;
}

export function DashboardView({ db, onNavigate, onSelectLoan }: DashboardViewProps) {
  const metrics = computeDashboardMetrics(db, 'realized');

  const recentLoans = db.loans.slice(0, 6);
  const operatorsList: OperatorId[] = [
    'faysal',
    'noman',
    'tajul',
    'ikbal',
    'mikail',
    'saidul',
    'direct',
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <div className="text-xs font-medium text-teal-700">
            ঐক্যের পথে বন্ধুর সাথে বদলে যাব বদলে দিতে... · স্থাপিত: জানুয়ারি ২০২৫
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            আর্থিক সারসংক্ষেপ ও ড্যাশবোর্ড
          </h1>
          <p className="text-xs text-slate-500">
            সর্বশেষ হালনাগাদ: {toBanglaDigits(db.lastUpdated)} · মোট ঋণ অ্যাকাউন্ট{' '}
            {formatCountBn(metrics.totalLoansCount)}টি ({db.loans[db.loans.length - 1]?.id} –{' '}
            {db.loans[0]?.id === 'SMP-01' ? db.loans[db.loans.length - 1]?.id : db.loans[0]?.id})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('customer')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <QrCode className="h-4 w-4 text-teal-700" />
            গ্রাহক ট্র্যাকিং ও QR পেমেন্ট
          </button>
          <button
            type="button"
            onClick={() => onNavigate('loans')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            সব ঋণ দেখুন
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>মোট মূলধন (প্রাথমিক + সঞ্চয়)</span>
            <Wallet className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatBDT(metrics.totalCapital)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            মূলধন {formatBDT(metrics.totalInitialCapital)} · সঞ্চয় {formatBDT(metrics.totalSavings)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>মুনাফাসহ মোট লোন প্রদান</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatBDT(metrics.totalLoanWithProfit)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            আসল {formatBDT(metrics.totalDisbursedPrincipal)} · মুনাফা {formatBDT(metrics.totalExpectedLoanProfit)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>মোট কিস্তি আদায়</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatBDT(metrics.totalCollected)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            আদায়ের হার {formatPercentBn(metrics.recoveryRatePct, 2)} · সম্পন্ন{' '}
            {formatCountBn(metrics.completedLoansCount)}টি
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>চলমান বকেয়া ঋণ</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {formatBDT(metrics.totalRemaining)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            চলমান ঋণ {formatCountBn(metrics.activeLoansCount)}টি · সম্পন্ন টাকা{' '}
            {formatBDT(metrics.completedMonthlyCapacity)}
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <MonthlyCashflowChart data={metrics.monthlyTrend} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <LoanStatusDonut
            completedCount={metrics.completedLoansCount}
            activeCount={metrics.activeLoansCount}
            collectedAmount={metrics.totalCollected}
            totalLoanAmount={metrics.totalLoanWithProfit}
          />
        </div>
      </div>

      {/* Forecast & Income/Expense Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                আগামী মাসে প্রদানযোগ্য লোনের হিসাব
              </h3>
              <p className="text-xs text-slate-500">সম্ভাব্য আদায় ও পূর্বের ব্যালেন্স অনুযায়ী</p>
            </div>
            <span className="text-xs font-semibold text-teal-700 tabular-nums">
              প্রদানযোগ্য: {formatBDT(db.nextMonthForecast.lendableAmount)}
            </span>
          </div>
          <div className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">আগামী মাসে সম্ভাব্য আদায়</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatBDT(db.nextMonthForecast.expectedCollection)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">আনুমানিক আদায় না হতে পারে (১৫%)</span>
              <span className="font-semibold text-rose-700 tabular-nums">
                - {formatBDT(db.nextMonthForecast.estimatedUnpaid)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">পূর্বের মাসের অবশিষ্ট ব্যালেন্স</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                + {formatBDT(db.nextMonthForecast.previousBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 font-bold">
              <span className="text-slate-900">মোট প্রদানযোগ্য লোনের পরিমাণ</span>
              <span className="text-teal-800 tabular-nums">
                {formatBDT(db.nextMonthForecast.lendableAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Other Income / Expense Quick Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  অন্যান্য আয় ও ব্যয় হিসাব
                </h3>
                <p className="text-xs text-slate-500">
                  সদস্য ফর্ম, লোন চার্জ, জরিমানা ও অফিসিয়াল খরচ
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ledger')}
                className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
              >
                বিস্তারিত দেখুন
              </button>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">অন্যান্য আয়</div>
                <div className="mt-1 text-base font-bold text-emerald-700 tabular-nums">
                  {formatBDT(metrics.otherIncomeTotal)}
                </div>
                <div className="text-[11px] text-slate-400">
                  {formatCountBn(db.otherIncome.length)} এন্ট্রি
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">অন্যান্য ব্যয়</div>
                <div className="mt-1 text-base font-bold text-rose-700 tabular-nums">
                  {formatBDT(metrics.otherExpenseTotal)}
                </div>
                <div className="text-[11px] text-slate-400">
                  {formatCountBn(db.otherExpense.length)} এন্ট্রি
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">নিট ব্যালেন্স</div>
                <div
                  className={`mt-1 text-base font-bold tabular-nums ${
                    metrics.netOther >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatBDT(metrics.netOther, true)}
                </div>
                <div className="text-[11px] text-slate-400">আয় − ব্যয়</div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>প্রকৃত অর্জিত ঋণ মুনাফা (আদায়কৃত অংশ)</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatBDT(metrics.realizedLoanProfit)}
            </span>
          </div>
        </div>
      </div>

      {/* Operator Breakdown Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              অপারেটর ও উদ্যোক্তাভিত্তিক কিস্তি পরিচালনা
            </h3>
            <p className="text-xs text-slate-500">
              কে কতটি কিস্তি পরিচালনা করছেন, কয়টি সম্পন্ন ও কয়টি চলমান তার সংক্ষিপ্ত চিত্র
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('entrepreneurs')}
            className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
          >
            উদ্যোক্তা প্রোফাইল ও মুনাফা দেখুন →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 pr-3 font-medium">অপারেটর / মাধ্যম</th>
                <th className="py-2.5 px-3 text-right font-medium">মোট ঋণ</th>
                <th className="py-2.5 px-3 text-right font-medium">সম্পন্ন</th>
                <th className="py-2.5 px-3 text-right font-medium">চলমান</th>
                <th className="py-2.5 px-3 text-right font-medium">মোট প্রদান (মুনাফাসহ)</th>
                <th className="py-2.5 pl-3 text-right font-medium">বকেয়া</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {operatorsList.map((opId) => {
                const st = metrics.operatorSummary[opId];
                if (st.total === 0) return null;
                return (
                  <tr key={opId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      {OPERATOR_META[opId].label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                      {formatCountBn(st.total)}টি
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 font-medium">
                      {formatCountBn(st.completed)}টি
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-700 font-medium">
                      {formatCountBn(st.active)}টি
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {formatBDT(st.totalLoan)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-semibold text-slate-900">
                      {formatBDT(st.remaining)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Loans Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-slate-900">
            সাম্প্রতিক বা প্রথম সারির কয়েকটি ঋণ হিসাব
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('loans')}
            className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
          >
            ১৬২টি ঋণ দেখুন
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recentLoans.map((loan) => {
            const done = loan.remaining <= 0;
            return (
              <button
                key={loan.id}
                type="button"
                onClick={() => onSelectLoan(loan)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 text-left hover:border-teal-300 hover:bg-slate-50/60 transition-colors"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-800">{loan.id}</span>
                      {' · '}
                      {OPERATOR_META[loan.operatorId].shortLabel}
                    </div>
                    <div className="mt-0.5 font-semibold text-slate-900 truncate">
                      {loan.name}
                    </div>
                  </div>
                  {done ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      সম্পন্ন
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0">
                      <Clock className="h-3.5 w-3.5" />
                      চলমান
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs tabular-nums w-full">
                  <span className="text-slate-500">মোট: {formatBDT(loan.totalLoan)}</span>
                  <span className={done ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                    বকেয়া: {formatBDT(loan.remaining)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
