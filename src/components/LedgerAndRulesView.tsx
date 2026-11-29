import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { MicrocreditDatabase } from '../types/microcredit';
import { formatBDT, formatCountBn } from '../utils/formatters';

interface LedgerAndRulesViewProps {
  db: MicrocreditDatabase;
  isAdmin: boolean;
  onAddLedgerEntry: (
    type: 'income' | 'expense',
    date: string,
    desc: string,
    amount: number
  ) => void;
}

export function LedgerAndRulesView({
  db,
  isAdmin,
  onAddLedgerEntry,
}: LedgerAndRulesViewProps) {
  const [subTab, setSubTab] = useState<'income' | 'expense' | 'completed' | 'rules'>('income');
  const [search, setSearch] = useState('');
  const [newDate, setNewDate] = useState('নভেম্বর');
  const [newDesc, setNewDesc] = useState('');
  const [newAmount, setNewAmount] = useState('');

  const incomeTotal = useMemo(
    () => db.otherIncome.reduce((s, r) => s + r.amount, 0),
    [db.otherIncome]
  );
  const expenseTotal = useMemo(
    () => db.otherExpense.reduce((s, r) => s + r.amount, 0),
    [db.otherExpense]
  );
  const completedTotal = useMemo(
    () => db.completedSummaryTable.reduce((s, r) => s + r.monthlyInstallment, 0),
    [db.completedSummaryTable]
  );

  const filteredIncome = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return db.otherIncome;
    return db.otherIncome.filter(
      (r) =>
        r.desc.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q) ||
        String(r.serial).includes(q)
    );
  }, [db.otherIncome, search]);

  const filteredExpense = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return db.otherExpense;
    return db.otherExpense.filter(
      (r) =>
        r.desc.toLowerCase().includes(q) ||
        r.date.toLowerCase().includes(q) ||
        String(r.serial).includes(q)
    );
  }, [db.otherExpense, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(newAmount);
    if (!newDesc.trim() || !Number.isFinite(amt) || amt <= 0) return;
    onAddLedgerEntry(subTab === 'expense' ? 'expense' : 'income', newDate, newDesc, amt);
    setNewDesc('');
    setNewAmount('');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              অন্যান্য আয়, ব্যয়, চার্জ ও জরিমানা খাতা
            </h1>
            <p className="text-xs text-slate-500">
              অন্যান্য আয় {formatBDT(incomeTotal)} · অন্যান্য ব্যয় {formatBDT(expenseTotal)} · নিট{' '}
              {formatBDT(incomeTotal - expenseTotal, true)}
            </p>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('income')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'income'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            অন্যান্য আয় ({formatCountBn(db.otherIncome.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expense')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'expense'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            অন্যান্য ব্যয় ({formatCountBn(db.otherExpense.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('completed')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'completed'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সম্পন্ন ঋণ তালিকা ({formatCountBn(db.completedSummaryTable.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'rules'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            লোন চার্জ ও বিলম্ব ফি চার্ট
          </button>
        </div>

        {(subTab === 'income' || subTab === 'expense') && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="বিবরণ বা মাস লিখে খুঁজুন..."
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        )}

        {isAdmin && (subTab === 'income' || subTab === 'expense') && (
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-12"
          >
            <input
              type="text"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              placeholder="মাস / তারিখ"
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs sm:col-span-3"
            />
            <input
              type="text"
              required
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder={subTab === 'income' ? 'আয়ের বিবরণ (যেমন: ফর্ম ফি)' : 'ব্যয়ের বিবরণ'}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs sm:col-span-5"
            />
            <input
              type="number"
              required
              min={1}
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="পরিমাণ (৳)"
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs tabular-nums sm:col-span-2"
            />
            <button
              type="submit"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 text-xs font-semibold text-white hover:bg-teal-800 sm:col-span-2"
            >
              <Plus className="h-4 w-4" />
              যোগ করুন
            </button>
          </form>
        )}
      </div>

      {/* Tables */}
      {(subTab === 'income' || subTab === 'expense') && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">সিরিয়াল</th>
                <th className="px-4 py-3 font-semibold">মাস / তারিখ</th>
                <th className="px-4 py-3 font-semibold">বিবরণ</th>
                <th className="px-4 py-3 text-right font-semibold">পরিমাণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {(subTab === 'income' ? filteredIncome : filteredExpense).map((row) => (
                <tr key={row.serial} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 text-xs text-slate-500">
                    #{formatCountBn(row.serial)}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{row.date}</td>
                  <td className="px-4 py-2.5 text-sm text-slate-900">{row.desc}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-semibold ${
                      subTab === 'income' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatBDT(row.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold tabular-nums">
              <tr>
                <td colSpan={3} className="px-4 py-3 text-right text-slate-800">
                  সর্বমোট {subTab === 'income' ? 'অন্যান্য আয়' : 'অন্যান্য ব্যয়'}
                </td>
                <td className="px-4 py-3 text-right text-slate-900">
                  {formatBDT(subTab === 'income' ? incomeTotal : expenseTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {subTab === 'completed' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-3 text-xs text-slate-600 flex items-center justify-between">
            <span>সম্পূর্ণ পরিশোধিত ৭২টি ঋণের মাসিক কিস্তি তালিকা</span>
            <span className="font-bold text-emerald-700 tabular-nums">
              মোট সম্পন্ন টাকা: {formatBDT(completedTotal)}
            </span>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">ক্রমিক</th>
                <th className="px-4 py-2.5 font-semibold">সদস্য / ঋণের বিবরণ</th>
                <th className="px-4 py-2.5 text-right font-semibold">সম্পন্ন কিস্তি (৳)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {db.completedSummaryTable.map((row) => (
                <tr key={row.serial} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2 text-xs text-slate-500">
                    {formatCountBn(row.serial)}
                  </td>
                  <td className="px-4 py-2 text-slate-900">{row.name}</td>
                  <td className="px-4 py-2 text-right font-semibold text-emerald-700">
                    {formatBDT(row.monthlyInstallment)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'rules' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900 mb-3">লোন চার্জ তালিকা</h2>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2 font-medium">ঋণের সীমা</th>
                  <th className="py-2 text-right font-medium">নির্ধারিত লোন চার্জ</th>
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

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900 mb-1">
              বিলম্ব ফি (বকেয়া কিস্তি জরিমানা)
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              প্রতি ১,০০০ টাকা বকেয়া কিস্তির জন্য ৯০ টাকা হারে বিলম্ব জরিমানা প্রযোজ্য
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 text-xs tabular-nums">
              {db.lateFeeExamples.map((ex) => (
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
        </div>
      )}
    </div>
  );
}
