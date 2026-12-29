import { useMemo, useState } from 'react';
import { Bell, Check, CheckCircle2, Copy, MessageCircle, Phone, Receipt, Send } from 'lucide-react';
import { formatBDT, formatBanglaDate, toBanglaDigits } from '../lib/bijoy';
import { buildInstallmentReminderWhatsAppUrl, getNextDueCountdown } from '../lib/installmentReminder';
import { getCallableBdPhone } from '../lib/phone';
import { ReceiptShareData, shareReceiptViaWhatsApp } from '../lib/receiptShare';
import { InstallmentRecord, LoanRecord, MemberRecord } from '../types';

function todayIsoDhakaLocal(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

function getRemindedStorageKey(): string {
  return `surjodoy_reminded_v1:${todayIsoDhakaLocal()}`;
}

function getReceiptSentStorageKey(): string {
  return `surjodoy_receipt_sent_v1:${todayIsoDhakaLocal()}`;
}

function loadJsonMap(key: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveJsonMap(key: string, map: Record<string, string>) {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function daysDiffFromTodayDhaka(dueIso: string): number | null {
  if (!dueIso || !/^\d{4}-\d{2}-\d{2}/.test(dueIso)) return null;
  const cleanDue = dueIso.slice(0, 10);
  const todayMs = Date.parse(`${todayIsoDhakaLocal()}T00:00:00Z`);
  const dueMs = Date.parse(`${cleanDue}T00:00:00Z`);
  if (!Number.isFinite(todayMs) || !Number.isFinite(dueMs)) return null;
  return Math.round((dueMs - todayMs) / 86400000);
}

const METHOD_SHORT_BN: Record<string, string> = {
  cash: 'নগদ',
  bkash: 'বিকাশ',
  nagad: 'নগদ অ্যাপ',
  rocket: 'রকেট',
  bank: 'ব্যাংক',
  bangla_qr: 'বাংলা QR',
};

interface QueueRow {
  member: MemberRecord;
  loan: LoanRecord;
  due: number;
  diffDays: number;
}

interface TodayReceiptRow {
  member: MemberRecord;
  loan: LoanRecord | undefined;
  installment: InstallmentRecord;
  shareData: ReceiptShareData;
}

interface SmartReminderQueueProps {
  members: MemberRecord[];
  onOpenMember: (member: MemberRecord) => void;
}

export function SmartReminderQueue({ members, onOpenMember }: SmartReminderQueueProps) {
  const [queueTab, setQueueTab] = useState<'receipts' | 'tomorrow' | 'week' | 'overdue'>('tomorrow');
  const [remindedMap, setRemindedMap] = useState<Record<string, string>>(() =>
    loadJsonMap(getRemindedStorageKey())
  );
  const [receiptSentMap, setReceiptSentMap] = useState<Record<string, string>>(() =>
    loadJsonMap(getReceiptSentStorageKey())
  );
  const [expanded, setExpanded] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedDailyBrief, setCopiedDailyBrief] = useState(false);
  const [sendingReceiptId, setSendingReceiptId] = useState<number | null>(null);
  const [queueFeedback, setQueueFeedback] = useState('');

  const { tomorrow, week, overdue, todayReceipts } = useMemo(() => {
    const todayIso = todayIsoDhakaLocal();
    const tomorrowRows: QueueRow[] = [];
    const weekRows: QueueRow[] = [];
    const overdueRows: QueueRow[] = [];
    const receiptRows: TodayReceiptRow[] = [];
    const seenInstIds = new Set<number>();

    for (const member of members) {
      const loanById = new Map<number, LoanRecord>();
      for (const loan of member.loans || []) {
        loanById.set(loan.id, loan);
        if (loan.status === 'closed') continue;
        const due = Math.max(0, Number(loan.total_payable || 0) - Number(loan.paid_amount || 0));
        if (due <= 0) continue;
        const diffDays = daysDiffFromTodayDhaka(loan.next_due_date);
        if (diffDays === null) continue;
        if (diffDays === 1 || diffDays === 0) {
          tomorrowRows.push({ member, loan, due, diffDays });
        } else if (diffDays >= 2 && diffDays <= 7) {
          weekRows.push({ member, loan, due, diffDays });
        } else if (diffDays < 0) {
          overdueRows.push({ member, loan, due, diffDays });
        }
      }

      for (const inst of member.recentInstallments || []) {
        if (seenInstIds.has(inst.id)) continue;
        const paidIso = String(inst.paid_at || '').slice(0, 10);
        if (paidIso !== todayIso) continue;
        seenInstIds.add(inst.id);
        const loan = loanById.get(inst.loan_id);
        const totalPayable = Number(loan?.total_payable || 0);
        const totalPaid = Number(loan?.paid_amount || 0);
        const remainingDue = Math.max(0, totalPayable - totalPaid);
        receiptRows.push({
          member,
          loan,
          installment: inst,
          shareData: {
            receiptNo: inst.receipt_no || `RCPT-${inst.id}`,
            paidAt: inst.paid_at,
            memberName: member.name,
            memberNo: member.member_no,
            memberPhone: member.phone,
            loanCode: inst.loan_code || loan?.loan_code || '',
            installmentNo: Number(inst.installment_no || 1),
            totalInstallments: Number(loan?.total_installments || 0),
            amount: Number(inst.amount || 0),
            paymentMethod: inst.payment_method || 'cash',
            trxId: inst.trx_id || undefined,
            totalPaid,
            totalPayable,
            remainingDue,
            nextDueDate: loan?.next_due_date || undefined,
            isClosed: loan?.status === 'closed' || (totalPayable > 0 && remainingDue <= 0),
            collectedBy: inst.collected_by || undefined,
          },
        });
      }
    }

    tomorrowRows.sort((a, b) => a.diffDays - b.diffDays || b.due - a.due);
    weekRows.sort((a, b) => a.diffDays - b.diffDays || b.due - a.due);
    overdueRows.sort((a, b) => a.diffDays - b.diffDays || b.due - a.due);
    receiptRows.sort((a, b) => b.installment.id - a.installment.id);

    return {
      tomorrow: tomorrowRows,
      week: weekRows,
      overdue: overdueRows,
      todayReceipts: receiptRows,
    };
  }, [members]);

  const markReminded = (loanId: number, forceValue?: boolean) => {
    const key = String(loanId);
    setRemindedMap((prev) => {
      const next = { ...prev };
      const shouldSet = forceValue !== undefined ? forceValue : !next[key];
      if (shouldSet) next[key] = new Date().toISOString();
      else delete next[key];
      saveJsonMap(getRemindedStorageKey(), next);
      return next;
    });
  };

  const markReceiptSent = (instId: number, forceValue?: boolean) => {
    const key = String(instId);
    setReceiptSentMap((prev) => {
      const next = { ...prev };
      const shouldSet = forceValue !== undefined ? forceValue : !next[key];
      if (shouldSet) next[key] = new Date().toISOString();
      else delete next[key];
      saveJsonMap(getReceiptSentStorageKey(), next);
      return next;
    });
  };

  const handleSendReceiptRow = async (row: TodayReceiptRow) => {
    const callablePhone = getCallableBdPhone(row.member.phone);
    if (!callablePhone) {
      setQueueFeedback(`${row.member.name} এর মোবাইল নম্বর যুক্ত নেই — প্রোফাইল থেকে ১১ ডিজিটের নম্বর যোগ করুন।`);
      return;
    }
    setSendingReceiptId(row.installment.id);
    setQueueFeedback('');
    try {
      const mode = await shareReceiptViaWhatsApp(row.shareData);
      markReceiptSent(row.installment.id, true);
      setQueueFeedback(
        mode === 'native'
          ? `${row.member.name} এর ডিজিটাল রিসিপ্ট ছবি WhatsApp/শেয়ার মেনুতে খোলা হয়েছে।`
          : `${row.member.name} এর রিসিপ্ট ছবি ডাউনলোড হয়েছে ও WhatsApp চ্যাট খোলা হয়েছে — ছবিটি যুক্ত করে Send চাপুন।`
      );
    } finally {
      setSendingReceiptId(null);
    }
  };

  const reminderRows = queueTab === 'receipts' ? [] : queueTab === 'tomorrow' ? tomorrow : queueTab === 'week' ? week : overdue;
  const activeCount = queueTab === 'receipts' ? todayReceipts.length : reminderRows.length;
  const sentCount =
    queueTab === 'receipts'
      ? todayReceipts.filter((r) => Boolean(receiptSentMap[String(r.installment.id)])).length
      : reminderRows.filter((r) => Boolean(remindedMap[String(r.loan.id)])).length;

  const nextUnsentReminder = reminderRows.find(
    (r) => !remindedMap[String(r.loan.id)] && Boolean(getCallableBdPhone(r.member.phone))
  );
  const nextUnsentReceipt = todayReceipts.find(
    (r) => !receiptSentMap[String(r.installment.id)] && Boolean(getCallableBdPhone(r.member.phone))
  );

  const handleSendNext = async () => {
    if (queueTab === 'receipts') {
      if (!nextUnsentReceipt) return;
      await handleSendReceiptRow(nextUnsentReceipt);
      return;
    }
    if (!nextUnsentReminder) return;
    const waUrl = buildInstallmentReminderWhatsAppUrl({
      phone: nextUnsentReminder.member.phone,
      memberName: nextUnsentReminder.member.name,
      memberNo: nextUnsentReminder.member.member_no,
      loanCode: nextUnsentReminder.loan.loan_code,
      installmentAmount: Number(nextUnsentReminder.loan.installment_amount || 0),
      nextDueDate: nextUnsentReminder.loan.next_due_date,
      remainingAmount: nextUnsentReminder.due,
      status: nextUnsentReminder.loan.status,
    });
    if (!waUrl) return;
    markReminded(nextUnsentReminder.loan.id, true);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    setQueueFeedback(
      `${nextUnsentReminder.member.name} এর WhatsApp চ্যাট খোলা হয়েছে — Send চাপার পর আবার পরের জনকে ক্লিক করুন।`
    );
  };

  const handleCopyListSummary = () => {
    const todayLabel = formatBanglaDate(todayIsoDhakaLocal());
    let text = '';
    if (queueTab === 'receipts') {
      const total = todayReceipts.reduce((s, r) => s + Number(r.installment.amount || 0), 0);
      const lines = todayReceipts.map(
        (r, i) =>
          `${toBanglaDigits(i + 1)}. ${r.member.name} (${r.member.member_no}) — ${formatBDT(r.installment.amount)} [${r.shareData.receiptNo}]`
      );
      text = `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — আজকের কিস্তি আদায় (${todayLabel})\nমোট: ${toBanglaDigits(todayReceipts.length)}টি · ${formatBDT(total)}\n\n${lines.join('\n')}`;
    } else {
      const title =
        queueTab === 'tomorrow'
          ? 'আজ/আগামীকালের কিস্তির তালিকা'
          : queueTab === 'week'
          ? 'আগামী ৭ দিনের কিস্তির তালিকা'
          : 'বকেয়া কিস্তির কল লিস্ট';
      const lines = reminderRows.map(
        (r, i) =>
          `${toBanglaDigits(i + 1)}. ${r.member.name} (${r.member.member_no}) — কিস্তি ${formatBDT(r.loan.installment_amount)}, তারিখ ${formatBanglaDate(r.loan.next_due_date)}, ফোন: ${r.member.phone || 'নেই'}`
      );
      text = `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — ${title} (${todayLabel})\nমোট: ${toBanglaDigits(reminderRows.length)} জন\n\n${lines.join('\n')}`;
    }
    try {
      navigator.clipboard?.writeText(text);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const totalTodayReceiptAmount = todayReceipts.reduce(
    (s, r) => s + Number(r.installment.amount || 0),
    0
  );

  const dailySummaryText = useMemo(() => {
    const todayLabel = formatBanglaDate(todayIsoDhakaLocal());
    const uniqueMemberIds = new Set<number>();
    const methodTotals = new Map<string, number>();
    const collectorTotals = new Map<string, { count: number; amount: number }>();

    for (const r of todayReceipts) {
      uniqueMemberIds.add(r.member.id);
      const amt = Number(r.installment.amount || 0);
      const mLabel = METHOD_SHORT_BN[r.installment.payment_method] || r.installment.payment_method || 'নগদ';
      methodTotals.set(mLabel, (methodTotals.get(mLabel) || 0) + amt);
      const collector = (r.installment.collected_by || r.loan?.operator_name || 'অফিস').trim();
      const prev = collectorTotals.get(collector) || { count: 0, amount: 0 };
      collectorTotals.set(collector, { count: prev.count + 1, amount: prev.amount + amt });
    }

    const methodLines = Array.from(methodTotals.entries())
      .map(([k, v]) => `• ${k}: ${formatBDT(v)}`)
      .join('\n');
    const collectorLines = Array.from(collectorTotals.entries())
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([k, v]) => `• ${k}: ${toBanglaDigits(v.count)}টি (${formatBDT(v.amount)})`)
      .join('\n');

    return [
      `📊 সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — দিনের শেষের আদায় সারসংক্ষেপ`,
      `তারিখ: ${todayLabel}`,
      `মোট কিস্তি: ${toBanglaDigits(todayReceipts.length)}টি (${toBanglaDigits(uniqueMemberIds.size)} জন সদস্য)`,
      `মোট আদায়: ${formatBDT(totalTodayReceiptAmount)}`,
      methodLines ? `\nমাধ্যম অনুযায়ী:\n${methodLines}` : '',
      collectorLines ? `\nসংগ্রহকারী অনুযায়ী:\n${collectorLines}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [todayReceipts, totalTodayReceiptAmount]);

  const handleCopyDailyBrief = () => {
    if (todayReceipts.length === 0) return;
    try {
      navigator.clipboard?.writeText(dailySummaryText);
      setCopiedDailyBrief(true);
      window.setTimeout(() => setCopiedDailyBrief(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const dailySummaryWaUrl = `https://wa.me/?text=${encodeURIComponent(dailySummaryText)}`;

  return (
    <div className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-left"
        >
          <Bell className="w-4 h-4 text-[#0B5D38]" />
          <div>
            <div className="text-xs sm:text-sm font-bold text-slate-900">
              স্মার্ট WhatsApp রিমাইন্ডার ও আজকের রিসিপ্ট কিউ
            </div>
            <div className="text-[11px] text-slate-500">
              ফ্রি WhatsApp নিরাপত্তার কারণে প্রতিটি চ্যাট আলাদা খোলে — &quot;পরের জনকে পাঠান&quot; দিয়ে সহজেই একের পর এক পাঠান
            </div>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'receipts', label: `আজকের রিসিপ্ট (${toBanglaDigits(todayReceipts.length)})`, tone: 'green' },
              { id: 'tomorrow', label: `আজ/আগামীকাল (${toBanglaDigits(tomorrow.length)})`, tone: 'amber' },
              { id: 'week', label: `৭ দিন পর (${toBanglaDigits(week.length)})`, tone: 'sky' },
              { id: 'overdue', label: `বকেয়া কল লিস্ট (${toBanglaDigits(overdue.length)})`, tone: 'red' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setQueueTab(t.id);
                setQueueFeedback('');
                setExpanded(true);
              }}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                queueTab === t.id
                  ? t.tone === 'red'
                    ? 'bg-red-600 text-white border-red-600'
                    : t.tone === 'amber'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : t.tone === 'sky'
                    ? 'bg-sky-700 text-white border-sky-700'
                    : 'bg-[#0B5D38] text-white border-[#0B5D38]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {todayReceipts.length > 0 && (
        <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-emerald-950">
            <strong className="text-[#0B5D38]">দিনের শেষে আদায় সারসংক্ষেপ:</strong>{' '}
            আজ <strong className="font-mono">{toBanglaDigits(todayReceipts.length)}টি</strong> কিস্তিতে মোট{' '}
            <strong className="font-mono text-[#0B5D38]">{formatBDT(totalTodayReceiptAmount)}</strong> আদায় হয়েছে
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyDailyBrief}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-800 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
            >
              {copiedDailyBrief ? <Check className="w-3 h-3 text-[#0B5D38]" /> : <Copy className="w-3 h-3 text-[#0B5D38]" />}
              {copiedDailyBrief ? 'সারসংক্ষেপ কপি হয়েছে' : 'সারসংক্ষেপ কপি'}
            </button>
            <a
              href={dailySummaryWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
            >
              <MessageCircle className="w-3 h-3" />
              WhatsApp গ্রুপে পাঠান
            </a>
          </div>
        </div>
      )}

      {expanded && (
        <div className="p-3 sm:p-4 space-y-2.5">
          {activeCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-1">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  আজ পাঠানো হয়েছে:{' '}
                  <strong className="font-mono text-[#0B5D38]">
                    {toBanglaDigits(sentCount)} / {toBanglaDigits(activeCount)}
                  </strong>{' '}
                  {queueTab === 'receipts' ? 'টি' : 'জন'}
                </span>
                {queueTab === 'receipts' && (
                  <span className="text-slate-700">
                    আজকের মোট আদায়:{' '}
                    <strong className="font-mono text-[#0B5D38]">{formatBDT(totalTodayReceiptAmount)}</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyListSummary}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  {copiedSummary ? <Check className="w-3 h-3 text-[#0B5D38]" /> : <Copy className="w-3 h-3" />}
                  {copiedSummary ? 'তালিকা কপি হয়েছে' : 'তালিকা কপি'}
                </button>
                {(queueTab === 'receipts' ? nextUnsentReceipt : nextUnsentReminder) ? (
                  <button
                    type="button"
                    disabled={sendingReceiptId !== null}
                    onClick={handleSendNext}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                  >
                    <Send className="w-3 h-3" />
                    {queueTab === 'receipts'
                      ? `পরের জনকে রিসিপ্ট পাঠান (${nextUnsentReceipt?.member.name})`
                      : `পরের জনকে পাঠান (${nextUnsentReminder?.member.name})`}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#0B5D38] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> এই তালিকার সবাইকে আজ পাঠানো হয়েছে!
                  </span>
                )}
              </div>
            </div>
          )}

          {queueFeedback && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-[#0B5D38] font-medium">
              {queueFeedback}
            </div>
          )}

          {queueTab === 'receipts' ? (
            todayReceipts.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                আজ এখনো কোনো কিস্তি আদায় হয়নি। কিস্তি জমা হলেই এখানে WhatsApp রিসিপ্ট পাঠানোর তালিকা চলে আসবে।
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-80 overflow-y-auto">
                {todayReceipts.map((row) => {
                  const isSent = Boolean(receiptSentMap[String(row.installment.id)]);
                  const isSending = sendingReceiptId === row.installment.id;
                  const isNext = nextUnsentReceipt?.installment.id === row.installment.id;
                  return (
                    <div
                      key={row.installment.id}
                      className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs transition-colors ${
                        isSent
                          ? 'bg-emerald-50/40'
                          : isNext
                          ? 'bg-amber-50/60'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => markReceiptSent(row.installment.id)}
                          className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            isSent
                              ? 'bg-[#0B5D38] border-[#0B5D38] text-white'
                              : 'bg-white border-slate-300 text-transparent hover:border-[#0B5D38]'
                          }`}
                          title={isSent ? 'পাঠানো চিহ্ন সরান' : 'পাঠানো হয়েছে হিসেবে চিহ্নিত করুন'}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenMember(row.member)}
                              className="font-bold text-slate-900 hover:text-[#0B5D38] hover:underline"
                            >
                              {row.member.name}
                            </button>
                            <span className="font-mono text-[10px] text-slate-500">
                              {row.member.member_no} · {row.shareData.receiptNo}
                            </span>
                            {isSent && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-100 text-[#0B5D38] rounded">
                                রিসিপ্ট পাঠানো হয়েছে
                              </span>
                            )}
                            {!isSent && isNext && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 rounded">
                                পরবর্তী
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              আদায়: <strong className="font-mono text-[#0B5D38]">{formatBDT(row.installment.amount)}</strong>
                            </span>
                            <span>মাধ্যম: {METHOD_SHORT_BN[row.installment.payment_method] || row.installment.payment_method}</span>
                            {row.shareData.loanCode && <span className="font-mono">{row.shareData.loanCode}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {getCallableBdPhone(row.member.phone) ? (
                          <>
                            <a
                              href={`tel:${getCallableBdPhone(row.member.phone)}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                            >
                              <Phone className="w-3 h-3 text-[#0B5D38]" />
                              কল
                            </a>
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() => handleSendReceiptRow(row)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors disabled:opacity-60 ${
                                isSent
                                  ? 'bg-emerald-100 text-[#0B5D38] border border-emerald-300 hover:bg-emerald-200'
                                  : 'bg-[#0B5D38] text-white hover:bg-[#074227]'
                              }`}
                            >
                              <Receipt className="w-3 h-3" />
                              {isSending
                                ? 'তৈরি হচ্ছে...'
                                : isSent
                                ? 'পুনরায় পাঠান'
                                : 'রিসিপ্ট ছবি + WhatsApp'}
                            </button>
                          </>
                        ) : (
                          <>
                            <span
                              title="মোবাইল নম্বর যুক্ত নেই"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                            >
                              <Phone className="w-3 h-3" />
                              নম্বর নেই
                            </span>
                            <button
                              type="button"
                              disabled
                              title="রিসিপ্ট পাঠাতে প্রোফাইল থেকে ১১ ডিজিটের মোবাইল নম্বর যোগ করুন"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                            >
                              <Receipt className="w-3 h-3" />
                              WhatsApp (নম্বর নেই)
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : reminderRows.length === 0 ? (
            <div className="p-5 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
              {queueTab === 'tomorrow'
                ? 'আজ বা আগামীকাল কোনো নির্ধারিত কিস্তির তারিখ নেই।'
                : queueTab === 'week'
                ? 'আগামী ২ থেকে ৭ দিনের মধ্যে কোনো নির্ধারিত কিস্তি নেই।'
                : 'চমৎকার! এই মুহূর্তে কোনো বকেয়া/বিলম্বিত কিস্তি নেই।'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-80 overflow-y-auto">
              {reminderRows.map(({ member, loan, due, diffDays }) => {
                const isSent = Boolean(remindedMap[String(loan.id)]);
                const isNext = nextUnsentReminder?.loan.id === loan.id;
                const countdown = getNextDueCountdown(loan.next_due_date, loan.status);
                const waUrl = buildInstallmentReminderWhatsAppUrl({
                  phone: member.phone,
                  memberName: member.name,
                  memberNo: member.member_no,
                  loanCode: loan.loan_code,
                  installmentAmount: Number(loan.installment_amount || 0),
                  nextDueDate: loan.next_due_date,
                  remainingAmount: due,
                  status: loan.status,
                });

                return (
                  <div
                    key={loan.id}
                    className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs transition-colors ${
                      isSent
                        ? 'bg-emerald-50/40'
                        : isNext
                        ? 'bg-amber-50/60'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => markReminded(loan.id)}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isSent
                            ? 'bg-[#0B5D38] border-[#0B5D38] text-white'
                            : 'bg-white border-slate-300 text-transparent hover:border-[#0B5D38]'
                        }`}
                        title={isSent ? 'পাঠানো চিহ্ন সরান' : 'পাঠানো হয়েছে হিসেবে চিহ্নিত করুন'}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenMember(member)}
                            className="font-bold text-slate-900 hover:text-[#0B5D38] hover:underline"
                          >
                            {member.name}
                          </button>
                          <span className="font-mono text-[10px] text-slate-500">
                            {member.member_no} · {loan.loan_code}
                          </span>
                          {isSent && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-100 text-[#0B5D38] rounded">
                              আজ পাঠানো হয়েছে
                            </span>
                          )}
                          {!isSent && isNext && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 rounded">
                              পরবর্তী
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>কিস্তি: <strong className="font-mono">{formatBDT(loan.installment_amount)}</strong></span>
                          <span>বকেয়া: <strong className="font-mono text-red-700">{formatBDT(due)}</strong></span>
                          <span
                            className={`font-semibold ${
                              diffDays < 0
                                ? 'text-red-600'
                                : diffDays <= 1
                                ? 'text-amber-700'
                                : 'text-sky-700'
                            }`}
                          >
                            {formatBanglaDate(loan.next_due_date)} ({countdown.label || (diffDays === 0 ? 'আজ' : diffDays === 1 ? 'আগামীকাল' : `${toBanglaDigits(diffDays)} দিন পর`)})
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {getCallableBdPhone(member.phone) && waUrl ? (
                        <>
                          <a
                            href={`tel:${getCallableBdPhone(member.phone)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                          >
                            <Phone className="w-3 h-3 text-[#0B5D38]" />
                            কল
                          </a>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markReminded(loan.id, true)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors ${
                              isSent
                                ? 'bg-emerald-100 text-[#0B5D38] border border-emerald-300 hover:bg-emerald-200'
                                : 'bg-[#0B5D38] text-white hover:bg-[#074227]'
                            }`}
                          >
                            <MessageCircle className="w-3 h-3" />
                            {isSent ? 'পুনরায় পাঠান' : 'WhatsApp পাঠান'}
                          </a>
                        </>
                      ) : (
                        <>
                          <span
                            title="মোবাইল নম্বর যুক্ত নেই"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                          >
                            <Phone className="w-3 h-3" />
                            নম্বর নেই
                          </span>
                          <button
                            type="button"
                            disabled
                            title="WhatsApp পাঠাতে প্রোফাইল থেকে ১১ ডিজিটের মোবাইল নম্বর যোগ করুন"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                          >
                            <MessageCircle className="w-3 h-3" />
                            WhatsApp (নম্বর নেই)
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
