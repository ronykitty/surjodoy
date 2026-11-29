import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Plus, Search, X } from 'lucide-react';
import type { LoanRecord, OperatorId } from '../types/microcredit';
import {
  formatBDT,
  formatCountBn,
  formatPercentBn,
  OPERATOR_META,
} from '../utils/formatters';
import { matchesLoanQuery } from '../utils/search';

interface LoansDirectoryViewProps {
  loans: LoanRecord[];
  isAdmin: boolean;
  initialOperatorFilter?: OperatorId | 'all';
  onSelectLoan: (loan: LoanRecord) => void;
  onAddLoan: (input: {
    name: string;
    contact: string;
    operatorId: OperatorId;
    date: string;
    principal: number;
    profit: number;
    note?: string;
  }) => void;
}

export function LoansDirectoryView({
  loans,
  isAdmin,
  initialOperatorFilter = 'all',
  onSelectLoan,
  onAddLoan,
}: LoansDirectoryViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [operatorFilter, setOperatorFilter] = useState<OperatorId | 'all'>(
    initialOperatorFilter
  );
  const [sortBy, setSortBy] = useState<'id' | 'remaining_desc' | 'total_desc'>('id');
  const [showNewModal, setShowNewModal] = useState(false);

  // New Loan Form State
  const [newName, setNewName] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newOperator, setNewOperator] = useState<OperatorId>('faysal');
  const [newDate, setNewDate] = useState(() => {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  });
  const [newPrincipal, setNewPrincipal] = useState('20000');
  const [newNote, setNewNote] = useState('');

  const filtered = useMemo(() => {
    const list = loans.filter((l) => {
      if (statusFilter === 'active' && l.remaining <= 0) return false;
      if (statusFilter === 'completed' && l.remaining > 0) return false;
      if (operatorFilter !== 'all' && l.operatorId !== operatorFilter) return false;
      return matchesLoanQuery(l, query);
    });

    if (sortBy === 'remaining_desc') {
      return [...list].sort((a, b) => b.remaining - a.remaining);
    }
    if (sortBy === 'total_desc') {
      return [...list].sort((a, b) => b.totalLoan - a.totalLoan);
    }
    return list;
  }, [loans, query, statusFilter, operatorFilter, sortBy]);

  const counts = useMemo(() => {
    const completed = loans.filter((l) => l.remaining <= 0).length;
    return {
      all: loans.length,
      completed,
      active: loans.length - completed,
    };
  }, [loans]);

  const handleCreateLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const principal = Number(newPrincipal);
    if (!newName.trim() || !Number.isFinite(principal) || principal <= 0) return;
    const profit = Math.round(principal * 0.2);
    onAddLoan({
      name: newName,
      contact: newContact,
      operatorId: newOperator,
      date: newDate,
      principal,
      profit,
      note: newNote,
    });
    setNewName('');
    setNewContact('');
    setNewPrincipal('20000');
    setNewNote('');
    setShowNewModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              ঋণ ও কিস্তি তালিকা (SMP ক্রম)
            </h1>
            <p className="text-xs text-slate-500">
              মোট {formatCountBn(counts.all)}টি ঋণ · সম্পন্ন {formatCountBn(counts.completed)}টি ·
              চলমান {formatCountBn(counts.active)}টি
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              নতুন ঋণ যোগ করুন
            </button>
          )}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="SMP আইডি, নাম, পিতার নাম বা ঠিকানা..."
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 md:col-span-3">
            {(
              [
                { id: 'all', label: `সব (${formatCountBn(counts.all)})` },
                { id: 'active', label: `চলমান (${formatCountBn(counts.active)})` },
                { id: 'completed', label: `সম্পন্ন (${formatCountBn(counts.completed)})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`flex-1 min-h-[34px] rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={operatorFilter}
            onChange={(e) => setOperatorFilter(e.target.value as OperatorId | 'all')}
            aria-label="অপারেটর ফিল্টার"
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none md:col-span-2"
          >
            <option value="all">সকল অপারেটর</option>
            {(Object.keys(OPERATOR_META) as OperatorId[]).map((opId) => (
              <option key={opId} value={opId}>
                {OPERATOR_META[opId].label}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="ক্রম নির্বাচন"
            className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none md:col-span-2"
          >
            <option value="id">SMP ক্রম অনুযায়ী</option>
            <option value="remaining_desc">বকেয়া বেশি থেকে কম</option>
            <option value="total_desc">ঋণের অঙ্ক বেশি থেকে কম</option>
          </select>
        </div>
      </div>

      {/* Results Count */}
      <div className="text-xs text-slate-500 px-1">
        প্রদর্শিত হচ্ছে <strong className="text-slate-900">{formatCountBn(filtered.length)}টি</strong> ঋণ ·
        যেকোনো সারিতে ক্লিক করে বিস্তারিত পাসবুক ও কিস্তি দেখুন
      </div>

      {/* Desktop High-Density Data Table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">আইডি</th>
              <th className="px-4 py-3 font-semibold">সদস্য ও ঠিকানা/পিতার নাম</th>
              <th className="px-4 py-3 font-semibold">অপারেটর</th>
              <th className="px-4 py-3 text-right font-semibold">মোট ঋণ</th>
              <th className="px-4 py-3 text-right font-semibold">পরিশোধ</th>
              <th className="px-4 py-3 text-right font-semibold">অবশিষ্ট</th>
              <th className="px-4 py-3 text-right font-semibold">অবস্থা</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {filtered.map((loan) => {
              const done = loan.remaining <= 0;
              const pct =
                loan.totalLoan > 0
                  ? Math.min(100, (loan.totalPaid / loan.totalLoan) * 100)
                  : 0;
              return (
                <tr
                  key={loan.id}
                  onClick={() => onSelectLoan(loan)}
                  className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-xs font-bold text-teal-800 whitespace-nowrap">
                    {loan.id}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{loan.name}</div>
                    <div className="text-xs text-slate-500">
                      {loan.contact || '—'} · কিস্তি {formatCountBn(loan.installments.length)}টি
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                    {OPERATOR_META[loan.operatorId].label}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900 whitespace-nowrap">
                    {formatBDT(loan.totalLoan)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-emerald-700 whitespace-nowrap">
                    <div>{formatBDT(loan.totalPaid)}</div>
                    <div className="text-[11px] text-slate-400">
                      {formatPercentBn(pct, 0)}
                    </div>
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${
                      done ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {formatBDT(loan.remaining)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {done ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        সম্পন্ন
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                        <Clock className="h-4 w-4" />
                        চলমান
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">
            কোনো ঋণ পাওয়া যায়নি। সার্চ বা ফিল্টার পরিবর্তন করে চেষ্টা করুন।
          </div>
        )}
      </div>

      {/* Mobile Touch-Friendly Card List */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filtered.map((loan) => {
          const done = loan.remaining <= 0;
          const pct =
            loan.totalLoan > 0
              ? Math.min(100, (loan.totalPaid / loan.totalLoan) * 100)
              : 0;
          return (
            <button
              key={loan.id}
              type="button"
              onClick={() => onSelectLoan(loan)}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-400 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">
                    <span className="font-mono font-bold text-teal-800">{loan.id}</span>
                    {' · '}
                    {OPERATOR_META[loan.operatorId].shortLabel}
                  </div>
                  <div className="mt-0.5 text-base font-bold text-slate-900 truncate">
                    {loan.name}
                  </div>
                  {loan.contact && (
                    <div className="text-xs text-slate-500 truncate">{loan.contact}</div>
                  )}
                </div>
                {done ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                    সম্পন্ন
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 shrink-0">
                    <Clock className="h-4 w-4" />
                    চলমান
                  </span>
                )}
              </div>

              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${done ? 'bg-emerald-600' : 'bg-teal-600'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-600">মোট {formatBDT(loan.totalLoan)}</span>
                <span className="text-emerald-700 font-medium">
                  জমা {formatBDT(loan.totalPaid)}
                </span>
                <span className={done ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  বকেয়া {formatBDT(loan.remaining)}
                </span>
              </div>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            কোনো ঋণ পাওয়া যায়নি।
          </div>
        )}
      </div>

      {/* Add Loan Modal */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowNewModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">নতুন ঋণ অ্যাকাউন্ট যোগ করুন</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLoan} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  সদস্যের নাম *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="যেমন: মোঃ আরিফ হোসেন"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  পিতার নাম / ঠিকানা / এনআইডি
                </label>
                <input
                  type="text"
                  value={newContact}
                  onChange={(e) => setNewContact(e.target.value)}
                  placeholder="যেমন: কামতাল"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    কিস্তি অপারেটর
                  </label>
                  <select
                    value={newOperator}
                    onChange={(e) => setNewOperator(e.target.value as OperatorId)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium focus:border-teal-600 focus:outline-none"
                  >
                    {(Object.keys(OPERATOR_META) as OperatorId[]).map((opId) => (
                      <option key={opId} value={opId}>
                        {OPERATOR_META[opId].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    প্রদানের তারিখ
                  </label>
                  <input
                    type="text"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ঋণের আসল পরিমাণ (৳) · ২০% মুনাফা স্বয়ংক্রিয়ভাবে যুক্ত হবে
                </label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={500}
                  value={newPrincipal}
                  onChange={(e) => setNewPrincipal(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-600 focus:outline-none tabular-nums"
                />
                <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  মোট পরিশোধযোগ্য হবে: {formatBDT(Math.round(Number(newPrincipal || 0) * 1.2))}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  নোট (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="min-h-[42px] rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  ঋণ সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
