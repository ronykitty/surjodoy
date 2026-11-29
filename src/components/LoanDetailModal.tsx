import { useState } from 'react';
import { CheckCircle2, Clock, Plus, UserCheck, X } from 'lucide-react';
import type { LoanRecord, OperatorId } from '../types/microcredit';
import {
  formatBDT,
  formatCountBn,
  formatPercentBn,
  OPERATOR_META,
  toBanglaDigits,
} from '../utils/formatters';

interface LoanDetailModalProps {
  loan: LoanRecord;
  isAdmin: boolean;
  onClose: () => void;
  onAddInstallment: (loanId: string, date: string, amount: number, note?: string) => void;
  onChangeOperator: (loanId: string, operatorId: OperatorId) => void;
}

export function LoanDetailModal({
  loan,
  isAdmin,
  onClose,
  onAddInstallment,
  onChangeOperator,
}: LoanDetailModalProps) {
  const [date, setDate] = useState(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${now.getFullYear()}`;
  });
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const isCompleted = loan.remaining <= 0;
  const pct = loan.totalLoan > 0 ? Math.min(100, (loan.totalPaid / loan.totalLoan) * 100) : 0;
  const opMeta = OPERATOR_META[loan.operatorId];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!date.trim() || !Number.isFinite(amt) || amt <= 0) return;
    onAddInstallment(loan.id, date.trim(), amt, note.trim() || undefined);
    setAmount('');
    setNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-900">{loan.id}</span>
              <span aria-hidden="true">·</span>
              <span>অপারেটর: {opMeta.label}</span>
              {loan.contact && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{loan.contact}</span>
                </>
              )}
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900 truncate">
              {loan.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
          {/* Status Banner */}
          {isCompleted ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <div className="text-sm font-bold">
                    সম্পন্ন · Successful (সম্পূর্ণ পরিশোধিত)
                  </div>
                  <div className="text-xs text-emerald-700">
                    এই ঋণের আসল ও মুনাফাসহ ১০০% কিস্তি সফলভাবে পরিশোধ হয়েছে।
                  </div>
                </div>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-emerald-800">
                ১০০%
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
              <div className="flex items-center gap-2.5">
                <Clock className="h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <div className="text-sm font-bold">চলমান ঋণ · Active</div>
                  <div className="text-xs text-amber-800">
                    পরিশোধের হার {formatPercentBn(pct, 1)} · বকেয়া রয়েছে {formatBDT(loan.remaining)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Key Financial Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">আসল ঋণ</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                {formatBDT(loan.principal)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">মুনাফা (২০%)</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                {formatBDT(loan.profit)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">মোট পরিশোধযোগ্য</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                {formatBDT(loan.totalLoan)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-emerald-50/60 p-3">
              <div className="text-[11px] text-emerald-700">মোট পরিশোধ</div>
              <div className="mt-0.5 text-sm font-bold text-emerald-800 tabular-nums">
                {formatBDT(loan.totalPaid)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 bg-white p-3">
              <div className="text-[11px] text-slate-500">অবশিষ্ট বকেয়া</div>
              <div
                className={`mt-0.5 text-sm font-bold tabular-nums ${
                  isCompleted ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {formatBDT(loan.remaining)}
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-slate-600">
              <span>পরিশোধ অগ্রগতি</span>
              <span className="font-semibold tabular-nums">{formatPercentBn(pct, 1)}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isCompleted ? 'bg-emerald-600' : 'bg-teal-600'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {/* Operator Assignment (Admin) */}
          {isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <UserCheck className="h-4 w-4 text-teal-700" />
                <span>কিস্তি পরিচালনাকারী / অপারেটর পরিবর্তন:</span>
              </div>
              <select
                value={loan.operatorId}
                onChange={(e) => onChangeOperator(loan.id, e.target.value as OperatorId)}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                {(Object.keys(OPERATOR_META) as OperatorId[]).map((opId) => (
                  <option key={opId} value={opId}>
                    {OPERATOR_META[opId].label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Disbursements */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              ঋণ গ্রহণের বিবরণ ({formatCountBn(loan.disbursements.length)} বার)
            </h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-medium">প্রদানের তারিখ</th>
                    <th className="px-3 py-2 text-right font-medium">ঋণের আসল</th>
                    <th className="px-3 py-2 text-right font-medium">মুনাফা</th>
                    <th className="px-3 py-2 text-right font-medium">মোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {loan.disbursements.map((d, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-mono text-slate-700">
                        {toBanglaDigits(d.date)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-slate-900">
                        {formatBDT(d.principal)}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600">
                        {formatBDT(d.profit)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatBDT(d.principal + d.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Notes */}
          {loan.notes.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1">
              <div className="font-semibold text-slate-900">খাতার নোট / মন্তব্য:</div>
              {loan.notes.map((n, i) => (
                <div key={i}>• {n}</div>
              ))}
            </div>
          )}

          {/* Installment History */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              কিস্তি পরিশোধের ইতিহাস ({formatCountBn(loan.installments.length)}টি জমা)
            </h3>
            {loan.installments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                এখনো কোনো কিস্তি জমা হয়নি।
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-medium">কিস্তি নং</th>
                      <th className="px-3 py-2 font-medium">আদায়ের তারিখ</th>
                      <th className="px-3 py-2 text-right font-medium">জমার পরিমাণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {loan.installments.map((inst, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 text-slate-500">
                          {formatCountBn(idx + 1)}ম কিস্তি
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

          {/* Admin Quick Add Installment */}
          {isAdmin && !isCompleted && (
            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3"
            >
              <div className="text-sm font-semibold text-slate-900">
                নতুন কিস্তি জমা করুন
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    তারিখ (দিন/মাস/বছর)
                  </label>
                  <input
                    type="text"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    পরিমাণ (৳)
                  </label>
                  <input
                    type="number"
                    required
                    min={100}
                    max={loan.remaining}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={`সর্বোচ্চ ${loan.remaining}`}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    নোট (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="যেমন: বিকাশ / নগদ জমা"
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  কিস্তি সংরক্ষণ করুন
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
