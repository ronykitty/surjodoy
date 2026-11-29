import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Search,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import type { PaymentChannelConfig } from '../hooks/useMicrocreditStore';
import type { MicrocreditDatabase } from '../types/microcredit';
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
  db: MicrocreditDatabase;
  paymentConfig: PaymentChannelConfig;
}

const SAMPLE_SEARCHES = ['SMP-01', 'SMP-58', 'রনি', 'মরিয়ম', 'সাইদুল', 'কামতাল'];

export function CustomerPortalView({
  db,
  paymentConfig,
}: CustomerPortalViewProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loans = db.loans;
  const completedCount = useMemo(
    () => loans.filter((l) => l.remaining <= 0).length,
    [loans]
  );

  const matches = useMemo(() => {
    if (!query.trim()) return [];
    return loans.filter((l) => matchesLoanQuery(l, query));
  }, [loans, query]);

  const activeLoan = useMemo(() => {
    if (selectedId) {
      const explicit = loans.find((l) => l.id === selectedId);
      if (explicit) return explicit;
    }
    if (matches.length === 1) return matches[0];
    return null;
  }, [loans, matches, selectedId]);

  const isDone = activeLoan ? activeLoan.remaining <= 0 : false;
  const pct =
    activeLoan && activeLoan.totalLoan > 0
      ? Math.min(100, (activeLoan.totalPaid / activeLoan.totalLoan) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {/* Public Hero Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-800">
              <Sun className="h-4 w-4 text-amber-500" />
              <span>ঐক্যের পথে বন্ধুর সাথে বদলে যাব বদলে দিতে... · স্থাপিত: জানুয়ারি ২০২৫</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — ডিজিটাল কিস্তি ট্র্যাকিং ও পেমেন্ট
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              আপনার ঋণ অ্যাকাউন্ট আইডি (<span className="font-mono font-semibold text-slate-800">SMP</span>),
              নিজের নাম, পিতার নাম বা ঠিকানা দিয়ে মুহূর্তেই নিজের কিস্তির হিসাব, মোট জমা ও বকেয়া
              যাচাই করুন এবং অনলাইন QR কোডের মাধ্যমে সহজে কিস্তি পরিশোধ করুন।
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-xs text-slate-500">মোট ঋণ অ্যাকাউন্ট</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {formatCountBn(loans.length)}টি
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="text-xs text-emerald-700">সম্পন্ন (Successful)</div>
              <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">
                {formatCountBn(completedCount)}টি
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 flex items-center justify-between text-xs">
              <span className="text-slate-600">সর্বশেষ হালনাগাদ</span>
              <span className="font-semibold text-slate-900">{toBanglaDigits(db.lastUpdated)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Customer Tracker + Online Payment QR Grid */}
      <section id="track" className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left 7 Columns: Search + Digital Passbook */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-xl font-bold text-slate-900">
              আপনার কিস্তি ও ঋণের হিসাব খুঁজুন
            </h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              ফোন নম্বর ছাড়াও আইডি (যেমন <span className="font-mono font-semibold">SMP-103</span>),
              নাম, পিতার নাম বা ঠিকানা দিয়ে খুঁজতে পারবেন। একই নামের একাধিক সদস্য থাকলে সব ফলাফল
              দেখাবে।
            </p>

            <div className="mt-4 relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedId(null);
                }}
                placeholder="আইডি, নাম, পিতার নাম বা ঠিকানা লিখুন (যেমন: রনি, কামতাল, SMP-01)..."
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-slate-50/50 pl-11 pr-20 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedId(null);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
                >
                  মুছুন
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">দ্রুত খুঁজুন:</span>
              {SAMPLE_SEARCHES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setQuery(sample);
                    setSelectedId(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-teal-500 hover:bg-teal-50/40 transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>

            {/* Search Matches */}
            {query.trim() && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="mb-3 text-xs text-slate-600">
                  মিল পাওয়া গেছে:{' '}
                  <strong className="text-slate-900">{formatCountBn(matches.length)}টি</strong>
                  {matches.length > 1 && ' · আপনার পিতার নাম বা ঠিকানা দেখে ক্লিক করুন'}
                </div>

                {matches.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    "{query}" নামে কোনো ঋণ খুঁজে পাওয়া যায়নি। দয়া করে আইডি (যেমন SMP-01) অথবা
                    সঠিক নাম দিয়ে আবার চেষ্টা করুন।
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                              <span className="font-mono font-bold text-teal-800">{item.id}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{item.contact || 'ঠিকানা সংযুক্ত নেই'}</span>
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

          {/* Selected Loan Digital Passbook OR Helpful Placeholder Prompt */}
          {activeLoan ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono text-sm font-bold text-teal-800">
                      {activeLoan.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeLoan.contact || 'সদস্য'}</span>
                  </div>
                  <h3 className="mt-1 text-xl font-bold text-slate-900">
                    {activeLoan.name}
                  </h3>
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

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2">
                  জমাকৃত কিস্তির তালিকা ({formatCountBn(activeLoan.installments.length)}টি)
                </h4>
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
                            <td className="px-3 py-2 text-slate-500">{formatCountBn(i + 1)}ম</td>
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
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-7 text-center space-y-2">
              <ShieldCheck className="mx-auto h-8 w-8 text-teal-700" />
              <h3 className="text-base font-semibold text-slate-900">
                সার্চ করে আপনার ডিজিটাল পাসবুক দেখুন
              </h3>
              <p className="mx-auto max-w-md text-xs text-slate-500 leading-relaxed">
                উপরের সার্চ বক্সে আপনার <strong>SMP আইডি</strong>, <strong>নাম</strong> অথবা{' '}
                <strong>পিতার নাম/ঠিকানা</strong> লিখলেই আপনার সকল কিস্তির তারিখ, মোট জমা, বকেয়া
                এবং কিস্তি অপারেটরের তথ্য এখানে প্রদর্শিত হবে।
              </p>
            </div>
          )}
        </div>

        {/* Right 5 Columns: Always-Ready Bangla Online Payment QR */}
        <div id="payment" className="lg:col-span-5">
          <QrPaymentCard selectedLoan={activeLoan} paymentConfig={paymentConfig} />
        </div>
      </section>

      {/* Public Rules, Loan Charges & Late Fee Section */}
      <section id="rules" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">লোন চার্জ তালিকা</h2>
          <p className="mt-0.5 text-xs text-slate-500 mb-4">
            ঋণের পরিমাণ অনুযায়ী এককালীন নির্ধারিত সার্ভিস ও প্রসেসিং চার্জ
          </p>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-2.5 font-medium">ঋণের সীমা</th>
                <th className="py-2.5 text-right font-medium">নির্ধারিত চার্জ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {db.loanCharges.map((tier, idx) => (
                <tr key={idx}>
                  <td className="py-2.5 font-medium text-slate-800">{tier.range}</td>
                  <td className="py-2.5 text-right font-bold text-teal-800">
                    {formatBDT(tier.fee)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">
            বিলম্ব ফি (বকেয়া কিস্তি জরিমানা)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 mb-4">
            নির্ধারিত সময়ের মধ্যে কিস্তি জমা না দিলে প্রতি ১,০০০ টাকায় ৯০ টাকা জরিমানা প্রযোজ্য
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 text-xs tabular-nums">
            {db.lateFeeExamples.slice(0, 12).map((ex) => (
              <div
                key={ex.due}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <span className="text-slate-600">{formatBDT(ex.due)}</span>
                <span className="font-bold text-rose-700">{formatBDT(ex.fee)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Public Bengali Guide / README Section */}
      <section
        id="about"
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-teal-800">
          <BookOpen className="h-5 w-5" />
          <h2 className="text-lg font-bold text-slate-900">
            গ্রাহক নির্দেশিকা ও প্রকল্পের নিয়মাবলি
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs text-slate-600 leading-relaxed">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">কিস্তি যাচাই পদ্ধতি</h3>
            <p>
              উপরে আপনার SMP আইডি, নাম অথবা পিতার নাম লিখে খুঁজুন। একই নামের একাধিক সদস্য থাকলে
              ঠিকানা বা অপারেটরের নাম মিলিয়ে আপনার হিসাব নিশ্চিত করুন।
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">অনলাইন পেমেন্ট ও সম্পন্ন</h3>
            <p>
              বিকাশ, নগদ বা রকেটে পেমেন্ট করার সময় অবশ্যই আপনার SMP আইডি রেফারেন্স হিসেবে দিন।
              সম্পূর্ণ কিস্তি পরিশোধ হয়ে গেলে অ্যাকাউন্টে{' '}
              <strong className="text-emerald-700">সম্পন্ন · Successful</strong> দেখাবে।
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">স্বচ্ছ পরিচালনা</h3>
            <p>
              প্রতিটি ঋণ একজন নির্ধারিত উদ্যোক্তা/অপারেটরের মাধ্যমে পরিচালিত হয়। যেকোনো তথ্যের
              প্রয়োজনে আপনার নির্ধারিত কিস্তি অপারেটরের সাথে যোগাযোগ করুন।
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
