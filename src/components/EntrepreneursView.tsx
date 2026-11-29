import { useState } from 'react';
import { Calculator, CheckCircle2, Clock, ArrowRight } from 'lucide-react';
import type { MicrocreditDatabase, OperatorId, ProfitMode } from '../types/microcredit';
import { computeDashboardMetrics } from '../utils/calculations';
import {
  formatBDT,
  formatCountBn,
  formatPercentBn,
  toBanglaDigits,
} from '../utils/formatters';
import { EntrepreneurShareChart } from './Charts';

interface EntrepreneursViewProps {
  db: MicrocreditDatabase;
  onOpenOperatorLoans: (operatorId: OperatorId) => void;
}

export function EntrepreneursView({
  db,
  onOpenOperatorLoans,
}: EntrepreneursViewProps) {
  const [profitMode, setProfitMode] = useState<ProfitMode>('realized');
  const metrics = computeDashboardMetrics(db, profitMode);

  const modeDescription =
    profitMode === 'realized'
      ? `বাস্তবে আদায়কৃত মোট কিস্তি ${formatBDT(metrics.totalCollected)}-এর ১/৬ অংশ অর্থাৎ অর্জিত ঋণ মুনাফা ${formatBDT(metrics.realizedLoanProfit)} এবং অন্যান্য নিট (${formatBDT(metrics.netOther, true)}) যোগ করে মোট বণ্টনযোগ্য মুনাফা ${formatBDT(metrics.profitPool)}।`
      : profitMode === 'completed_only'
        ? `শুধুমাত্র সম্পূর্ণ পরিশোধিত ${formatCountBn(metrics.completedLoansCount)}টি ঋণের ১০০% নিশ্চিত মুনাফা ${formatBDT(metrics.completedLoansProfit)} এবং অন্যান্য নিট (${formatBDT(metrics.netOther, true)}) যোগ করে নিট মুনাফা ${formatBDT(metrics.profitPool)}।`
        : `সকল ${formatCountBn(metrics.totalLoansCount)}টি ঋণের সম্ভাব্য মোট মুনাফা ${formatBDT(metrics.totalExpectedLoanProfit)} এবং অন্যান্য নিট (${formatBDT(metrics.netOther, true)}) যোগ করে মোট প্রত্যাশিত মুনাফা ${formatBDT(metrics.profitPool)} (এটি চলমান বকেয়া ঋণ আদায় সাপেক্ষে প্রযোজ্য)।`;

  return (
    <div className="space-y-6">
      {/* Header & Profit Formula Transparency Box */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              উদ্যোক্তা মূলধন, সঞ্চয় ও আনুপাতিক মুনাফা
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              ৫ জন উদ্যোক্তার প্রাথমিক মূলধন {formatBDT(metrics.totalInitialCapital)} + মাসিক সঞ্চয়{' '}
              {formatBDT(metrics.totalSavings)} = মোট মূলধন {formatBDT(metrics.totalCapital)}
            </p>
          </div>

          {/* Profit Mode Toggle */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'realized', label: 'আদায়কৃত অর্জিত মুনাফা' },
                { id: 'completed_only', label: 'সম্পন্ন ঋণের মুনাফা' },
                { id: 'expected', label: 'প্রত্যাশিত মোট মুনাফা' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setProfitMode(mode.id)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  profitMode === mode.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Formula Explanation Card */}
        <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-2 text-xs text-slate-700">
          <div className="flex items-center gap-2 font-bold text-teal-900">
            <Calculator className="h-4 w-4 text-teal-700" />
            আনুপাতিক মুনাফা হিসাবের স্বচ্ছ সূত্র (Formula)
          </div>
          <p className="leading-relaxed">
            <strong>ধাপ ১ (মূলধন অংশীদারিত্ব %):</strong>{' '}
            (ব্যক্তিগত প্রাথমিক মূলধন + ব্যক্তিগত মোট সঞ্চয়) ÷ মোট তহবিল মূলধন (
            {formatBDT(metrics.totalCapital)}) × ১০০
          </p>
          <p className="leading-relaxed">
            <strong>ধাপ ২ (আনুপাতিক মুনাফা):</strong>{' '}
            {modeDescription} প্রতিটি উদ্যোক্তার অংশীদারিত্ব % অনুযায়ী এই তহবিল থেকে তাঁর প্রাপ্য
            মুনাফা হিসাব করা হয়েছে।
          </p>
        </div>
      </div>

      {/* Modern Entrepreneur Comparison Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <EntrepreneurShareChart stats={metrics.entrepreneurStats} />
      </div>

      {/* 5 Entrepreneur Profile Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {metrics.entrepreneurStats.map((ent) => (
          <div
            key={ent.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-xs text-slate-500">
                  ক্রম #{formatCountBn(ent.serial)} · পিতা: {ent.fatherName} · NID:{' '}
                  <span className="font-mono">{toBanglaDigits(ent.nid)}</span>
                </div>
                <h2 className="mt-1 text-lg font-bold text-slate-900">{ent.name}</h2>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">মূলধনে অংশীদারিত্ব</div>
                <div className="text-lg font-bold text-teal-800 tabular-nums">
                  {formatPercentBn(ent.capitalSharePct, 2)}
                </div>
              </div>
            </div>

            {/* Capital & Proportional Profit Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">প্রাথমিক মূলধন</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatBDT(ent.initialCapital)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">মোট সঞ্চয়</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatBDT(ent.totalSavings)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">মোট মূলধন</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatBDT(ent.totalCapital)}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
                <div className="text-emerald-700 font-medium">আনুপাতিক মুনাফা</div>
                <div className="mt-0.5 text-sm font-bold text-emerald-800 tabular-nums">
                  {formatBDT(ent.proportionalProfit)}
                </div>
              </div>
            </div>

            {/* Operated Installments & Loans Tracker */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  কিস্তি পরিচালনা প্রোফাইল (অপারেটর হিসাব)
                </span>
                <span className="font-bold text-slate-900 tabular-nums">
                  মোট {formatCountBn(ent.operatedTotalCount)}টি ঋণ
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  সম্পন্ন: {formatCountBn(ent.operatedCompletedCount)}টি
                </div>
                <div className="flex items-center gap-1.5 text-amber-700 font-medium">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  চলমান: {formatCountBn(ent.operatedActiveCount)}টি
                </div>
                <div className="text-right text-slate-600">
                  বকেয়া: {formatBDT(ent.operatedRemaining)}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200/80 pt-2 text-xs">
                <span className="text-slate-600 tabular-nums">
                  আদায় করেছেন: <strong>{formatBDT(ent.operatedCollected)}</strong> /{' '}
                  {formatBDT(ent.operatedTotalLoan)}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenOperatorLoans(ent.id)}
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline whitespace-nowrap"
                >
                  পরিচালিত ঋণ দেখুন
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Monthly Savings Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              মাসিক সঞ্চয় তালিকা (ফেব্রুয়ারি ২০২৫ – নভেম্বর ২০২৬)
            </h2>
            <p className="text-xs text-slate-500">
              মোট {formatCountBn(db.savingsMatrix.length)} মাসের জমা · সর্বমোট সঞ্চয়{' '}
              {formatBDT(metrics.totalSavings)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-3 py-2.5 font-semibold">মাস</th>
                <th className="px-3 py-2.5 text-right font-semibold">ফয়সাল</th>
                <th className="px-3 py-2.5 text-right font-semibold">নোমান</th>
                <th className="px-3 py-2.5 text-right font-semibold">তাজুল</th>
                <th className="px-3 py-2.5 text-right font-semibold">ইকবাল</th>
                <th className="px-3 py-2.5 text-right font-semibold">মিকাইল</th>
                <th className="px-3 py-2.5 text-right font-semibold">মাসিক মোট</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {db.savingsMatrix.map((row) => {
                const rowSum =
                  row.faysal + row.noman + row.tajul + row.ikbal + row.mikail;
                return (
                  <tr key={row.month} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 bg-white px-3 py-2 font-mono font-medium text-slate-800">
                      {row.month}
                    </td>
                    <td className="px-3 py-2 text-right">{formatBDT(row.faysal)}</td>
                    <td className="px-3 py-2 text-right">{formatBDT(row.noman)}</td>
                    <td className="px-3 py-2 text-right">{formatBDT(row.tajul)}</td>
                    <td className="px-3 py-2 text-right">{formatBDT(row.ikbal)}</td>
                    <td className="px-3 py-2 text-right">{formatBDT(row.mikail)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-teal-800">
                      {formatBDT(rowSum)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900 tabular-nums">
              <tr>
                <td className="sticky left-0 bg-slate-50 px-3 py-2.5">সর্বমোট</td>
                <td className="px-3 py-2.5 text-right">
                  {formatBDT(db.savingsMatrix.reduce((s, r) => s + r.faysal, 0))}
                </td>
                <td className="px-3 py-2.5 text-right">
                  {formatBDT(db.savingsMatrix.reduce((s, r) => s + r.noman, 0))}
                </td>
                <td className="px-3 py-2.5 text-right">
                  {formatBDT(db.savingsMatrix.reduce((s, r) => s + r.tajul, 0))}
                </td>
                <td className="px-3 py-2.5 text-right">
                  {formatBDT(db.savingsMatrix.reduce((s, r) => s + r.ikbal, 0))}
                </td>
                <td className="px-3 py-2.5 text-right">
                  {formatBDT(db.savingsMatrix.reduce((s, r) => s + r.mikail, 0))}
                </td>
                <td className="px-3 py-2.5 text-right text-teal-800">
                  {formatBDT(metrics.totalSavings)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
