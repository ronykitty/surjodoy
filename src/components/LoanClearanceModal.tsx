import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, MessageCircle, Printer, ShieldCheck, X } from 'lucide-react';
import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { formatBDT, formatBanglaDate, toBanglaDigits } from '../lib/bijoy';
import { formatWhatsAppUrl, getCallableBdPhone } from '../lib/phone';
import { InstallmentRecord, LoanRecord, MemberRecord } from '../types';
import { AvatarImg } from './AvatarImg';
import { PaidDueSeal, SurjodoyAutoSeal } from './OfficialSeal';
import { QrCodeImg } from './QrCodeImg';

interface LoanClearanceModalProps {
  member: MemberRecord | null;
  loan: LoanRecord | null;
  installments?: InstallmentRecord[];
  totalClosedLoansCount?: number;
  onClose: () => void;
}

const FREQUENCY_LABEL_BN: Record<string, string> = {
  monthly: 'মাসিক কিস্তি',
  weekly: 'সাপ্তাহিক কিস্তি',
  daily: 'দৈনিক কিস্তি',
};

function CornerFlourish({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`w-11 h-11 sm:w-14 sm:h-14 pointer-events-none select-none ${className}`}
    >
      <path d="M2 2 L54 2" stroke="#A67C2E" strokeWidth="1.5" />
      <path d="M2 2 L2 54" stroke="#A67C2E" strokeWidth="1.5" />
      <path d="M8 8 L42 8" stroke="#0B5D38" strokeWidth="1" />
      <path d="M8 8 L8 42" stroke="#0B5D38" strokeWidth="1" />
      <path d="M8 22 C16 22, 22 16, 22 8" stroke="#A67C2E" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M14 2 C14 10, 10 14, 2 14" stroke="#0B5D38" strokeWidth="1" strokeLinecap="round" />
      <circle cx="15" cy="15" r="2.2" fill="#A67C2E" />
      <circle cx="2" cy="2" r="2.6" fill="#0B5D38" />
    </svg>
  );
}

function RisingSunDivider() {
  return (
    <div className="flex items-center justify-center gap-3 my-1.5" aria-hidden="true">
      <div className="h-px flex-1 max-w-[140px] bg-gradient-to-r from-transparent via-[#A67C2E]/70 to-[#A67C2E]" />
      <svg viewBox="0 0 64 24" className="w-12 h-5 shrink-0" fill="none">
        <path d="M18 19 A14 14 0 0 1 46 19" stroke="#A67C2E" strokeWidth="1.6" fill="#FEF3C7" fillOpacity="0.65" />
        <line x1="32" y1="2" x2="32" y2="6" stroke="#A67C2E" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="21" y1="6" x2="23.5" y2="9" stroke="#A67C2E" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="43" y1="6" x2="40.5" y2="9" stroke="#A67C2E" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="6" y1="19" x2="58" y2="19" stroke="#0B5D38" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="4" cy="19" r="1.5" fill="#A67C2E" />
        <circle cx="60" cy="19" r="1.5" fill="#A67C2E" />
      </svg>
      <div className="h-px flex-1 max-w-[140px] bg-gradient-to-l from-transparent via-[#A67C2E]/70 to-[#A67C2E]" />
    </div>
  );
}

export function LoanClearanceModal({
  member,
  loan,
  installments,
  totalClosedLoansCount,
  onClose,
}: LoanClearanceModalProps) {
  const [copied, setCopied] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);
  const [statusNote, setStatusNote] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const certRef = useRef<HTMLDivElement | null>(null);

  const isOpen = Boolean(member && loan);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('noc-print-active');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('noc-print-active');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const loanInstallments = useMemo(() => {
    if (!loan) return [];
    const src = installments || member?.recentInstallments || [];
    return src
      .filter((i) => i.loan_id === loan.id || (loan.loan_code && i.loan_code === loan.loan_code))
      .slice()
      .sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at)));
  }, [installments, member, loan]);

  if (!member || !loan || typeof document === 'undefined') return null;

  const verifyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?track=${encodeURIComponent(member.member_no)}`
      : `/?track=${encodeURIComponent(member.member_no)}`;
  const certNo = (
    loan.loan_code && loan.loan_code !== member.member_no
      ? `NOC-${loan.loan_code}-${member.member_no}`
      : `NOC-${member.member_no}`
  ).replace(/[^a-zA-Z0-9-]/g, '');
  const issueDate = new Date().toISOString().slice(0, 10);
  const callablePhone = getCallableBdPhone(member.phone);
  const rebate = Number(loan.rebate_amount || 0);
  const lastPaidAt =
    loanInstallments.length > 0 ? loanInstallments[loanInstallments.length - 1].paid_at : '';
  const closedCount =
    typeof totalClosedLoansCount === 'number'
      ? totalClosedLoansCount
      : (member.loans || []).filter((l) => l.status === 'closed').length;
  const isRepeatStar = closedCount >= 2;
  const operatorLabel = loan.operator_name || loan.guarantor_name || '';

  const shareText = [
    `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC)`,
    `"নতুন দিনের স্বপ্ন, আপনার পাশে আমরা"`,
    `────────────────────`,
    `প্রিয় ${member.name} (${member.member_no}),`,
    `অভিনন্দন! আপনার ${loan.loan_code} নং ঋণ হিসাবটি সম্পূর্ণরূপে পরিশোধিত হয়েছে।`,
    `মোট পরিশোধ: ${formatBDT(loan.paid_amount)} · বর্তমান বকেয়া: ৳০`,
    `সনদ নং: ${certNo}`,
    `ইস্যুর তারিখ: ${formatBanglaDate(issueDate)}`,
    `অনলাইন যাচাই লিংক: ${verifyUrl}`,
    `আপনার সততা ও নিয়মানুবর্তিতার জন্য আন্তরিক ধন্যবাদ। আপনার উত্তরোত্তর সমৃদ্ধি কামনা করি।`,
  ].join('\n');

  const waUrl = formatWhatsAppUrl(callablePhone, shareText);

  const handleCopyShareText = () => {
    try {
      navigator.clipboard?.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSavePdf = async () => {
    const node = certRef.current;
    if (!node) return;
    setSavingPdf(true);
    setStatusNote(null);

    const A4_W_PX = 794;
    const A4_H_PX = 1123;
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.position = 'fixed';
    host.style.top = '0';
    host.style.left = '0';
    host.style.width = `${A4_W_PX}px`;
    host.style.minHeight = `${A4_H_PX}px`;
    host.style.zIndex = '-9999';
    host.style.pointerEvents = 'none';
    host.style.background = '#FCFBF6';
    host.style.overflow = 'visible';

    try {
      const clone = node.cloneNode(true) as HTMLDivElement;
      clone.removeAttribute('id');
      clone.style.width = `${A4_W_PX}px`;
      clone.style.maxWidth = `${A4_W_PX}px`;
      clone.style.minHeight = `${A4_H_PX}px`;
      clone.style.height = 'auto';
      clone.style.margin = '0';
      clone.style.padding = '18px';
      clone.style.boxSizing = 'border-box';
      clone.style.boxShadow = 'none';
      clone.style.transform = 'none';
      clone.style.backgroundColor = '#FCFBF6';

      host.appendChild(clone);
      document.body.appendChild(host);

      // Ensure fonts & cloned images are ready without triggering network cache-busting delays
      const imgs = Array.from(clone.querySelectorAll('img'));
      await Promise.race([
        Promise.all(
          imgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : typeof img.decode === 'function'
                ? img.decode().catch(() => {})
                : new Promise<void>((res) => {
                    img.addEventListener('load', () => res(), { once: true });
                    img.addEventListener('error', () => res(), { once: true });
                  })
          )
        ),
        new Promise<void>((res) => window.setTimeout(res, 350)),
      ]);
      await new Promise<void>((res) =>
        requestAnimationFrame(() => requestAnimationFrame(() => res()))
      );

      const measuredH = Math.ceil(clone.scrollHeight || clone.getBoundingClientRect().height || A4_H_PX);
      const captureH = Math.max(A4_H_PX, measuredH);
      clone.style.height = `${captureH}px`;

      const dataUrl = await toJpeg(clone, {
        cacheBust: false,
        quality: 0.92,
        pixelRatio: 1.65,
        backgroundColor: '#FCFBF6',
        width: A4_W_PX,
        height: captureH,
        skipAutoScale: true,
        style: {
          margin: '0',
          transform: 'none',
          top: '0',
          left: '0',
        },
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const pageW = pdf.internal.pageSize.getWidth(); // 210mm
      const pageH = pdf.internal.pageSize.getHeight(); // 297mm

      const ratio = A4_W_PX / captureH;
      let drawW = pageW;
      let drawH = drawW / ratio;
      if (drawH > pageH) {
        drawH = pageH;
        drawW = drawH * ratio;
      }
      const offsetX = (pageW - drawW) / 2;
      const offsetY = (pageH - drawH) / 2;

      pdf.addImage(dataUrl, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
      pdf.save(`${certNo}.pdf`);
      setStatusNote({ type: 'ok', text: `১ পৃষ্ঠার পূর্ণাঙ্গ A4 PDF (${certNo}.pdf) ডাউনলোড হয়েছে।` });
      window.setTimeout(() => setStatusNote(null), 4000);
    } catch {
      setStatusNote({
        type: 'err',
        text: 'সরাসরি PDF তৈরিতে সমস্যা হয়েছে — অনুগ্রহ করে "প্রিন্ট করুন" থেকে Save as PDF নির্বাচন করুন।',
      });
    } finally {
      if (host.parentNode) {
        host.parentNode.removeChild(host);
      }
      setSavingPdf(false);
    }
  };

  const handlePrint = () => {
    setStatusNote(null);
    window.print();
  };

  return createPortal(
    <div
      id="noc-print-portal"
      className="fixed inset-0 z-[70] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="noc-modal-shell bg-white rounded-2xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[95dvh] flex flex-col">
        {/* Toolbar (hidden on print) */}
        <div className="no-print px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#0B5D38] shrink-0" />
            <span className="truncate">ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareText}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0B5D38]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'কপি হয়েছে' : 'বার্তা কপি'}
            </button>
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-950 bg-emerald-100 border border-emerald-300 hover:bg-emerald-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            ) : (
              <span
                title="সদস্যের বৈধ মোবাইল নম্বর যুক্ত নেই"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap cursor-not-allowed"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                নম্বর নেই
              </span>
            )}
            <button
              type="button"
              onClick={handleSavePdf}
              disabled={savingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B5D38] bg-white border border-[#0B5D38] hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {savingPdf ? 'PDF তৈরি হচ্ছে...' : 'PDF সেভ'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              প্রিন্ট করুন
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 border border-slate-300 bg-white rounded-lg"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {statusNote && (
          <div
            className={`no-print px-4 py-2 border-b text-[11.5px] font-semibold text-center ${
              statusNote.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-[#0B5D38]'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {statusNote.text}
          </div>
        )}

        {/* Certificate Canvas (A4 Portrait — global standard for formal NOC documents) */}
        <div className="noc-canvas-wrap p-3 sm:p-6 bg-stone-100/90 flex-1 min-h-0 overflow-auto flex justify-center">
          <div
            ref={certRef}
            id="noc-cert-sheet"
            className="print-certificate w-full max-w-[794px] bg-[#FCFBF6] text-[#1C1917] shadow-lg p-3 sm:p-5 flex flex-col"
          >
            {/* Outer Emerald Frame */}
            <div className="noc-outer-frame relative border-[3px] border-[#0B5D38] p-2 sm:p-2.5 bg-[#FCFBF6] flex-1 flex flex-col">
              {/* Inner Antique Gold Frame */}
              <div className="noc-inner-frame relative border border-[#A67C2E] px-5 py-6 sm:px-9 sm:py-8 bg-gradient-to-b from-[#FFFFFF] via-[#FCFBF6] to-[#F7F4EA] flex-1 flex flex-col justify-between gap-4">
                {/* Ornate Corner Flourishes */}
                <CornerFlourish className="absolute top-1 left-1" />
                <CornerFlourish className="absolute top-1 right-1 scale-x-[-1]" />
                <CornerFlourish className="absolute bottom-1 left-1 scale-y-[-1]" />
                <CornerFlourish className="absolute bottom-1 right-1 scale-[-1]" />

                <div>
                  {/* 1. Institutional Masthead */}
                  <header className="text-center space-y-1.5 pb-3">
                    <img
                      src="/assets/aistudio/logo-stacked-color_0528feb4.svg"
                      alt="সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প"
                      className="h-16 sm:h-20 mx-auto object-contain"
                    />
                    <p className="font-cert-serif text-xs sm:text-[13.5px] font-medium text-[#7C5A1E] tracking-wide">
                      « নতুন দিনের স্বপ্ন, আপনার পাশে আমরা »
                    </p>
                    <p className="text-[11px] sm:text-xs text-stone-600">
                      বন্দর, নারায়ণগঞ্জ-১৪০০ · প্রতিষ্ঠিত ২০২২ · ক্ষুদ্রঋণ ও সঞ্চয় কার্যক্রম
                    </p>

                    {/* Clean Unboxed Reference Strip */}
                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-2.5 text-[11px] sm:text-[11.5px] text-stone-600 border-t border-stone-200/90 mt-2.5">
                      <span>
                        সনদ নং: <strong className="font-mono text-stone-900">{certNo}</strong>
                      </span>
                      <span aria-hidden="true" className="text-[#A67C2E]">•</span>
                      <span>
                        ইস্যুর তারিখ: <strong className="font-cert-serif text-stone-900">{formatBanglaDate(issueDate)}</strong>
                      </span>
                      <span aria-hidden="true" className="text-[#A67C2E]">•</span>
                      <span>
                        সদস্য আইডি: <strong className="font-mono text-[#0B5D38]">{member.member_no}</strong>
                      </span>
                    </div>
                  </header>

                  {/* 2. Certificate Title & Rising Sun Ornament */}
                  <div className="text-center py-2">
                    <RisingSunDivider />
                    <h2 className="font-cert-serif text-2xl sm:text-[30px] font-bold text-[#0B5D38] leading-snug mt-1">
                      ঋণ পরিশোধ ও অনাপত্তি সনদপত্র
                    </h2>
                    <p className="text-[11px] sm:text-xs font-medium tracking-[0.14em] uppercase text-[#7C5A1E] mt-1">
                      Loan Clearance &amp; No Objection Certificate (NOC)
                    </p>
                  </div>

                  {/* 3. Recipient Identity Sheet */}
                  <section className="mt-4 border-y border-[#A67C2E]/45 bg-[#FFFFFF]/85 py-3.5 px-3 sm:px-5">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                      {member.photo_url && (
                        <div className="shrink-0 p-0.5 border border-[#A67C2E]/60 rounded-lg bg-white">
                          <AvatarImg
                            src={member.photo_url}
                            name={member.name}
                            sizeClass="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-md"
                          />
                        </div>
                      )}
                      <dl className="flex-1 w-full grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-[11.5px]">
                        <div>
                          <dt className="text-stone-500 text-[10.5px]">গ্রাহকের নাম</dt>
                          <dd className="font-cert-serif font-bold text-[13.5px] sm:text-[14px] text-stone-900">{member.name}</dd>
                        </div>
                        <div>
                          <dt className="text-stone-500 text-[10.5px]">পিতা / স্বামী</dt>
                          <dd className="font-medium text-stone-800">{member.father_or_husband || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-stone-500 text-[10.5px]">মোবাইল নম্বর</dt>
                          <dd className="font-mono tabular-nums font-semibold text-stone-900">
                            {callablePhone ? toBanglaDigits(callablePhone) : 'সংরক্ষিত নেই'}
                          </dd>
                        </div>
                        {member.nid && (
                          <div>
                            <dt className="text-stone-500 text-[10.5px]">জাতীয় পরিচয়পত্র (NID)</dt>
                            <dd className="font-mono tabular-nums text-stone-800">{toBanglaDigits(member.nid)}</dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-stone-500 text-[10.5px]">পেশা</dt>
                          <dd className="font-medium text-stone-800">{member.occupation || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-stone-500 text-[10.5px]">ঠিকানা</dt>
                          <dd className="font-medium text-stone-800">{member.address || '—'}</dd>
                        </div>
                        {member.joined_at && (
                          <div>
                            <dt className="text-stone-500 text-[10.5px]">সদস্যপদ যোগদান</dt>
                            <dd className="font-medium text-stone-800">{formatBanglaDate(member.joined_at)}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  </section>

                  {/* 4. Formal Certification Statement & Warm Commendation */}
                  <section className="font-cert-serif text-[13px] sm:text-[14px] text-stone-800 leading-[1.88] text-justify mt-5 space-y-3 max-w-prose mx-auto">
                    <p>
                      এই মর্মে আনুষ্ঠানিকভাবে প্রত্যয়ন করা যাচ্ছে যে, সম্মানিত সদস্য{' '}
                      <strong className="text-[#0B5D38]">{member.name}</strong> (সদস্য আইডি:{' '}
                      <strong className="font-mono text-stone-900">{member.member_no}</strong>),{' '}
                      <strong>সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প</strong> থেকে গৃহীত তার{' '}
                      <strong className="font-mono text-stone-900">{loan.loan_code}</strong> নং ঋণের সমুদয় আসল এবং
                      নির্ধারিত সার্ভিস চার্জ/মুনাফা যথাযথভাবে পরিশোধ করে হিসাবটি সফলতার সাথে নিষ্পত্তি করেছেন।
                    </p>
                    <p>
                      {isRepeatStar ? (
                        <>
                          বিশেষভাবে উল্লেখ্য যে, তিনি আমাদের প্রকল্পের একজন অত্যন্ত বিশ্বস্ত ও নিয়মিত সদস্য — এ পর্যন্ত
                          মোট <strong>{toBanglaDigits(closedCount)}টি</strong> ঋণ সফলভাবে পরিশোধ করে অনন্য সততা ও
                          আর্থিক শৃঙ্খলার দৃষ্টান্ত স্থাপন করেছেন।{' '}
                        </>
                      ) : rebate > 0 ? (
                        <>
                          উল্লেখ্য যে, বিশেষ নিষ্পত্তি প্রক্রিয়ায় প্রকল্প কর্তৃপক্ষের অনুমোদনে{' '}
                          <strong className="font-num tabular-nums">{formatBDT(rebate)}</strong> ছাড় (রিবেট) সমন্বয়পূর্বক
                          ঋণ হিসাবটি চূড়ান্তভাবে বন্ধ করা হয়েছে।{' '}
                        </>
                      ) : (
                        <>
                          লেনদেনের পুরো সময়জুড়ে তার সততা, আন্তরিকতা ও দায়িত্বশীল আচরণ প্রকল্প কর্তৃপক্ষ গভীর শ্রদ্ধার
                          সাথে স্মরণ করছে।{' '}
                        </>
                      )}
                      অদ্য তারিখ হতে উক্ত <strong className="font-mono text-stone-900">{loan.loan_code}</strong> নং ঋণ
                      হিসাবের বিপরীতে প্রকল্পে তার কোনো প্রকার বকেয়া, দাবি বা আর্থিক দায় অবশিষ্ট নেই।
                    </p>
                  </section>

                  {/* 5. Archival Financial Settlement Table */}
                  <section className="mt-5">
                    <div className="text-[11.5px] font-bold text-[#0B5D38] tracking-wide mb-1.5 flex items-center justify-between border-b border-[#0B5D38]/25 pb-1">
                      <span>পরিশোধিত ঋণের পূর্ণাঙ্গ হিসাব বিবরণী</span>
                      <span className="font-mono text-stone-600 font-semibold">{loan.loan_code}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 border border-stone-300/90 bg-white text-[11.5px]">
                      <div className="px-3 py-2.5 border-b sm:border-r border-stone-200">
                        <div className="text-[10px] text-stone-500">ঋণ গ্রহণের তারিখ</div>
                        <div className="font-semibold text-stone-900 mt-0.5">
                          {loan.start_date ? formatBanglaDate(loan.start_date) : '—'}
                        </div>
                      </div>
                      <div className="px-3 py-2.5 border-b sm:border-r border-stone-200">
                        <div className="text-[10px] text-stone-500">কিস্তির ধরন ও সংখ্যা</div>
                        <div className="font-semibold text-stone-900 mt-0.5 tabular-nums">
                          {FREQUENCY_LABEL_BN[loan.frequency] || 'কিস্তি'} ·{' '}
                          {toBanglaDigits(loan.paid_installments)}/{toBanglaDigits(loan.total_installments)}
                        </div>
                      </div>
                      <div className="px-3 py-2.5 border-b sm:border-r border-stone-200">
                        <div className="text-[10px] text-stone-500">গৃহীত আসল টাকা</div>
                        <div className="font-num tabular-nums font-bold text-stone-900 mt-0.5">
                          {formatBDT(loan.principal_amount)}
                        </div>
                      </div>
                      <div className="px-3 py-2.5 border-b border-stone-200">
                        <div className="text-[10px] text-stone-500">মোট প্রদেয় (আসল + মুনাফা)</div>
                        <div className="font-num tabular-nums font-bold text-stone-900 mt-0.5">
                          {formatBDT(loan.total_payable)}
                        </div>
                      </div>

                      <div className="px-3 py-2.5 sm:border-r border-stone-200 bg-emerald-50/55">
                        <div className="text-[10px] text-[#0B5D38]">মোট পরিশোধিত অর্থ</div>
                        <div className="font-num tabular-nums font-bold text-[15px] text-[#0B5D38] mt-0.5">
                          {formatBDT(loan.paid_amount)}
                        </div>
                      </div>
                      <div className="px-3 py-2.5 sm:border-r border-stone-200 bg-emerald-50/55">
                        <div className="text-[10px] text-[#0B5D38]">বর্তমান বকেয়া / দায়</div>
                        <div className="font-num tabular-nums font-bold text-[15px] text-[#0B5D38] mt-0.5">
                          ৳০ (শূন্য)
                        </div>
                      </div>
                      <div className="px-3 py-2.5 sm:border-r border-stone-200">
                        <div className="text-[10px] text-stone-500">
                          {rebate > 0 ? 'বিশেষ ছাড় / রিবেট' : 'শেষ কিস্তির তারিখ'}
                        </div>
                        <div className="font-semibold text-stone-800 mt-0.5 tabular-nums">
                          {rebate > 0
                            ? formatBDT(rebate)
                            : lastPaidAt
                            ? formatBanglaDate(lastPaidAt)
                            : formatBanglaDate(issueDate)}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="text-[10px] text-stone-500">ঋণের উদ্দেশ্য / অপারেটর</div>
                        <div className="font-medium text-stone-800 mt-0.5 truncate" title={loan.purpose || operatorLabel || ''}>
                          {loan.purpose || operatorLabel || 'সাধারণ কার্যক্রম'}
                        </div>
                      </div>
                    </div>
                    {(operatorLabel || lastPaidAt) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-stone-500 mt-1.5 px-0.5">
                        <span>{operatorLabel ? `দায়িত্বপ্রাপ্ত অপারেটর / জামিনদার: ${operatorLabel}` : ''}</span>
                        <span>
                          {lastPaidAt ? `চূড়ান্ত নিষ্পত্তির তারিখ: ${formatBanglaDate(lastPaidAt)}` : ''}
                        </span>
                      </div>
                    )}
                  </section>
                </div>

                {/* Bottom anchored quote + verification + seals + signature */}
                <div className="space-y-4 pt-2">
                  {/* 6. Motto & Good Wishes Reflection */}
                  <div className="py-2.5 px-4 border-y border-[#A67C2E]/40 text-center bg-[#FBF8F0]/70">
                    <p className="font-cert-serif text-[12px] sm:text-[13px] text-[#5C4415] leading-relaxed">
                      “নতুন দিনের স্বপ্ন, আপনার পাশে আমরা — আপনার সততা, কর্মস্পৃহা ও সমৃদ্ধ ভবিষ্যতের জন্য সূর্যোদয়
                      পরিবার সর্বদা শুভকামনা জানায়।”
                    </p>
                  </div>

                  {/* 7. Official Verification, Seals & Signature Footer */}
                  <footer className="pt-1 flex flex-col sm:flex-row items-center sm:items-end justify-between gap-5">
                    <div className="flex items-center gap-3">
                      <div className="p-1 bg-white border border-[#A67C2E]/60 rounded-md">
                        <QrCodeImg value={verifyUrl} size={76} />
                      </div>
                      <div className="text-[10.5px] text-stone-600 leading-snug space-y-0.5">
                        <div className="font-bold text-[#0B5D38]">ডিজিটাল সত্যতা যাচাই</div>
                        <div>QR কোড স্ক্যান করে</div>
                        <div>অনলাইনে হিসাব যাচাই করুন</div>
                        <div className="font-mono text-[9.5px] text-stone-500">{member.member_no}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <PaidDueSeal status="paid" label="PAID · পরিশোধিত" angled={false} className="shrink-0" />
                      <SurjodoyAutoSeal size="sm" refCode={loan.loan_code} dateText={formatBanglaDate(issueDate)} />
                    </div>

                    <div className="text-center text-[11px] text-stone-700 shrink-0">
                      <div className="h-9" aria-hidden="true" />
                      <div className="w-40 border-t border-stone-600 pt-1.5 font-cert-serif font-bold text-stone-900">
                        প্রকল্প কর্তৃপক্ষ / ব্যবস্থাপক
                      </div>
                      <div className="text-[10px] text-stone-600 mt-0.5">সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প</div>
                      <div className="text-[9.5px] text-stone-500">বন্দর, নারায়ণগঞ্জ-১৪০০</div>
                    </div>
                  </footer>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
