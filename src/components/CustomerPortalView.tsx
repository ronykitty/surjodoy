import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Search, UserCheck } from 'lucide-react';
import type { PaymentChannelConfig } from '../hooks/useMicrocreditStore';
import type { LoanRecord } from '../types/microcredit';
import {
  formatBDT,
  formatCountBn,
  formatPercentBn,
  OPERATOR_META,
  toBanglaDigits,
} from '../utils/formatters';
import { matchesLoanQuery } from '../utils/search';
import { QrPaymentCard } from './QrPaymentCard';

interface CustomerPortalViewProps {
  loans: LoanRecord[];
  paymentConfig: PaymentChannelConfig;
}

const SAMPLE_SEARCHES = ['SMP-01', 'SMP-58', 'রনি', 'মরিয়ম', 'সাইদুল', 'কামতাল'];

export function CustomerPortalView({
  loans,
  paymentConfig,
}: CustomerPortalViewProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>('SMP-58');

  const matches = useMemo(() => {
    if (!query.trim()) return [];
    return loans.filter((l) => matchesLoanQuery(l, query));
  }, [loans, query]);

  const activeLoan = useMemo(() => {
    if (matches.length === 1) return matches[0];
    const found = loans.find((l) => l.id === selectedId);
    return found ?? matches[0] ?? loans[0] ?? null;
  }, [loans, matches, selectedId]);

  const isDone = activeLoan ? activeLoan.remaining <= 0 : false;
  const pct =
    activeLoan && activeLoan.totalLoan > 0
      ? Math.min(100, (activeLoan.totalPaid / activeLoan.totalLoan) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Search Hero */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
        <div className="max-w-3xl space-y-2">
          <div className="text-xs font-medium text-teal-700">
            গ্রাহক কিস্তি ট্র্যাকিং ও অনলাইন পেমেন্ট পোর্টাল
          </div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            আপনার ঋণ ও কিস্তির হিসাব খুঁজুন
          </h1>
          <p className="text-sm text-slate-600">
            আইডি (যেমন <span className="font-mono font-semibold">SMP-103</span>), নিজের নাম,
            পিতার নাম, এনআইডি অথবা ঠিকানা লিখে সার্চ করুন। একই নামের একাধিক সদস্য থাকলে সবার
            তালিকা দেখাবে — পিতার নাম বা ঠিকানা মিলিয়ে আপনার অ্যাকাউন্ট নির্বাচন করুন।
          </p>
        </div>

        <div className="mt-5 max-w-3xl">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="আইডি, নাম, পিতার নাম বা ঠিকানা লিখুন (যেমন: রনি, কামতাল, SMP-58)..."
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-slate-50/50 pl-11 pr-24 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
              >
                মুছুন
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">দ্রুত পরীক্ষা করুন:</span>
            {SAMPLE_SEARCHES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setQuery(sample)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-400 hover:bg-teal-50/40 transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {/* Multi-Match Results List */}
        {query.trim() && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-600">
              <span>
                ফলাফল পাওয়া গেছে:{' '}
                <strong className="text-slate-900">{formatCountBn(matches.length)}টি</strong>
                {matches.length > 1 && ' · আপনার পিতার নাম, ঠিকানা বা অপারেটর দেখে ক্লিক করুন'}
              </span>
            </div>

            {matches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                "{query}" নামে কোনো ঋণ খুঁজে পাওয়া যায়নি। বানান বা আইডি (যেমন SMP-10) যাচাই করে আবার লিখুন।
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {matches.map((item) => {
                  const isSelected = activeLoan?.id === item.id;
                  const itemDone = item.remaining <= 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-teal-600 bg-teal-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono font-bold text-slate-900">{item.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.contact || 'ঠিকানা সংযুক্ত নেই'}</span>
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-900 truncate">
                          {item.name}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          অপারেটর: {OPERATOR_META[item.operatorId].label}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        {itemDone ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            সম্পন্ন
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                            <Clock className="h-3.5 w-3.5" />
                            চলমান
                          </span>
                        )}
                        <div className="mt-1 text-xs font-semibold text-slate-800">
                          বকেয়া: {formatBDT(item.remaining)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected Loan Digital Passbook + QR Payment */}
      {activeLoan && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Digital Passbook */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono text-sm font-bold text-teal-800">
                    {activeLoan.id}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLoan.contact || 'সদস্য'}</span>
                </div>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {activeLoan.name}
                </h2>
                <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <UserCheck className="h-3.5 w-3.5 text-teal-700" />
                  <span>কিস্তি অপারেটর: {OPERATOR_META[activeLoan.operatorId].label}</span>
                </div>
              </div>

              {isDone ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  সম্পন্ন · Successful
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
                  <Clock className="h-4 w-4 text-amber-600" />
                  চলমান কিস্তি
                </div>
              )}
            </div>

            {/* Passbook Metrics */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">মূল ঋণ</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatBDT(activeLoan.principal)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">মোট পরিশোধযোগ্য</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatBDT(activeLoan.totalLoan)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-emerald-50/70 p-3">
                <div className="text-[11px] text-emerald-700">মোট জমা</div>
                <div className="mt-0.5 text-sm font-bold text-emerald-800 tabular-nums">
                  {formatBDT(activeLoan.totalPaid)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">অবশিষ্ট বকেয়া</div>
                <div
                  className={`mt-0.5 text-sm font-bold tabular-nums ${
                    isDone ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {formatBDT(activeLoan.remaining)}
                </div>
              </div>
            </div>

            {/* Progress */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-slate-600">
                <span>পরিশোধের অগ্রগতি</span>
                <span className="font-semibold tabular-nums">{formatPercentBn(pct, 1)}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isDone ? 'bg-emerald-600' : 'bg-teal-600'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {activeLoan.notes.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                <div className="font-semibold text-slate-900">বিশেষ নোট:</div>
                {activeLoan.notes.map((n, idx) => (
                  <div key={idx}>• {n}</div>
                ))}
              </div>
            )}

            {/* Installment Ledger */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                জমাকৃত কিস্তির তালিকা ({formatCountBn(activeLoan.installments.length)}টি)
              </h3>
              {activeLoan.installments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                  এই ঋণের প্রথম কিস্তি এখনো জমা হয়নি।
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 font-medium">ক্রম</th>
                        <th className="px-3 py-2 font-medium">জমার তারিখ</th>
                        <th className="px-3 py-2 text-right font-medium">পরিমাণ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {activeLoan.installments.map((inst, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 text-slate-500">
                            {formatCountBn(i + 1)}ম
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-800">
                            {toBanglaDigits(inst.date)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                            {formatBDT(inst.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Bangla QR Payment Card */}
          <div className="lg:col-span-5">
            <QrPaymentCard selectedLoan={activeLoan} paymentConfig={paymentConfig} />
          </div>
        </div>
      )}
    </div>
  );
}
