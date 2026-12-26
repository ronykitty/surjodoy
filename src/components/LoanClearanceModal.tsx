import { Printer, ShieldCheck, X } from 'lucide-react';
import { formatBDT, formatBanglaDate, toBanglaDigits } from '../lib/bijoy';
import { LoanRecord, MemberRecord } from '../types';
import { SurjodoyAutoSeal } from './OfficialSeal';
import { QrCodeImg } from './QrCodeImg';

interface LoanClearanceModalProps {
  member: MemberRecord | null;
  loan: LoanRecord | null;
  onClose: () => void;
}

export function LoanClearanceModal({ member, loan, onClose }: LoanClearanceModalProps) {
  if (!member || !loan) return null;

  const verifyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?track=${encodeURIComponent(member.member_no)}`
      : `/?track=${encodeURIComponent(member.member_no)}`;
  const certNo = `NOC-${loan.loan_code}-${member.member_no}`.replace(/[^a-zA-Z0-9-]/g, '');
  const issueDate = new Date().toISOString().slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-4">
        <div className="no-print px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-[#0B5D38]" />
            ঋণ পরিশোধ সনদপত্র (NOC / Clearance)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              প্রিন্ট / PDF সেভ
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="print-surface" className="p-6 sm:p-8 print-a4 bg-white">
          <div className="border-4 double border-[#0B5D38] rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b-2 border-[#0B5D38]/30 pb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0B5D38]">সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প</h2>
                <p className="text-xs text-slate-600 mt-0.5">বন্দর, নারায়ণগঞ্জ-১৪০০ · প্রতিষ্ঠিত ২০২২</p>
                <div className="inline-block mt-2 px-3 py-1 bg-emerald-50 border border-emerald-300 text-[#0B5D38] text-xs font-bold rounded-full">
                  ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC)
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-600 space-y-0.5 shrink-0">
                <div>
                  সনদ নং: <strong className="font-mono text-slate-900">{certNo}</strong>
                </div>
                <div>
                  ইস্যুর তারিখ: <strong className="text-slate-900">{formatBanglaDate(issueDate)}</strong>
                </div>
                <div className="text-[#0B5D38] font-bold">অবস্থা: সম্পূর্ণ পরিশোধিত</div>
              </div>
            </div>

            <div className="text-xs sm:text-sm text-slate-800 leading-relaxed space-y-3">
              <p>
                এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, <strong>{member.name}</strong>
                {member.father_or_husband ? `, পিতা/স্বামী: ${member.father_or_husband}` : ''}, সদস্য আইডি:{' '}
                <strong className="font-mono">{member.member_no}</strong>, মোবাইল:{' '}
                <strong className="font-mono">{toBanglaDigits(member.phone)}</strong>
                {member.address ? `, ঠিকানা: ${member.address}` : ''} — সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প থেকে গৃহীত তার{' '}
                <strong className="font-mono">{loan.loan_code}</strong> নং ঋণের সমুদয় আসল ও মুনাফা যথাযথভাবে
                পরিশোধ করেছেন।
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] text-slate-500">মোট আসল</div>
                  <div className="font-mono font-bold text-slate-900">{formatBDT(loan.principal_amount)}</div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] text-slate-500">মোট প্রদেয়</div>
                  <div className="font-mono font-bold text-slate-900">{formatBDT(loan.total_payable)}</div>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <div className="text-[10px] text-[#0B5D38]">মোট পরিশোধিত</div>
                  <div className="font-mono font-bold text-[#0B5D38]">{formatBDT(loan.paid_amount)}</div>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <div className="text-[10px] text-[#0B5D38]">বর্তমান বকেয়া</div>
                  <div className="font-mono font-bold text-[#0B5D38]">৳০</div>
                </div>
              </div>

              <p>
                অদ্য হতে উক্ত <strong className="font-mono">{loan.loan_code}</strong> নং ঋণ হিসাবের বিপরীতে প্রকল্পে
                তার কোনো বকেয়া বা দায় নেই। আমরা তার উত্তরোত্তর সমৃদ্ধি কামনা করি।
              </p>
            </div>

            <div className="flex items-end justify-between gap-4 pt-4 border-t border-slate-200">
              <div className="flex items-center gap-3">
                <QrCodeImg value={verifyUrl} size={76} className="border border-slate-200 p-1" />
                <div className="text-[10px] text-slate-500 space-y-0.5">
                  <div className="font-semibold text-slate-700">অনলাইন যাচাই QR কোড</div>
                  <div>স্ক্যান করে হিসাবের সত্যতা</div>
                  <div>যাচাই করুন ({member.member_no})</div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <SurjodoyAutoSeal size="sm" refCode={loan.loan_code} />
                <div className="text-center text-[11px] text-slate-700">
                  <div className="w-28 border-t border-slate-400 pt-1 font-semibold">প্রকল্প কর্তৃপক্ষ</div>
                  <div className="text-[10px] text-slate-500">সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
