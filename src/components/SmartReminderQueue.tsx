import { useMemo, useState } from 'react';
import { Bell, Check, CheckCircle2, MessageCircle, Phone } from 'lucide-react';
import { formatBDT, formatBanglaDate, toBanglaDigits } from '../lib/bijoy';
import { buildInstallmentReminderWhatsAppUrl, getNextDueCountdown } from '../lib/installmentReminder';
import { LoanRecord, MemberRecord } from '../types';

function todayIsoDhakaLocal(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

function getRemindedStorageKey(): string {
  return `surjodoy_reminded_v1:${todayIsoDhakaLocal()}`;
}

function loadRemindedMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(getRemindedStorageKey());
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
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

interface QueueRow {
  member: MemberRecord;
  loan: LoanRecord;
  due: number;
  diffDays: number;
}

interface SmartReminderQueueProps {
  members: MemberRecord[];
  onOpenMember: (member: MemberRecord) => void;
}

export function SmartReminderQueue({ members, onOpenMember }: SmartReminderQueueProps) {
  const [queueTab, setQueueTab] = useState<'tomorrow' | 'week' | 'overdue'>('tomorrow');
  const [remindedMap, setRemindedMap] = useState<Record<string, string>>(() => loadRemindedMap());
  const [expanded, setExpanded] = useState(true);

  const queues = useMemo(() => {
    const tomorrow: QueueRow[] = [];
    const week: QueueRow[] = [];
    const overdue: QueueRow[] = [];

    for (const member of members) {
      for (const loan of member.loans || []) {
        if (loan.status === 'closed') continue;
        const due = Math.max(0, Number(loan.total_payable || 0) - Number(loan.paid_amount || 0));
        if (due <= 0) continue;
        const diffDays = daysDiffFromTodayDhaka(loan.next_due_date);
        if (diffDays === null) continue;
        if (diffDays === 1 || diffDays === 0) {
          tomorrow.push({ member, loan, due, diffDays });
        } else if (diffDays >= 2 && diffDays <= 7) {
          week.push({ member, loan, due, diffDays });
        } else if (diffDays < 0) {
          overdue.push({ member, loan, due, diffDays });
        }
      }
    }

    tomorrow.sort((a, b) => a.diffDays - b.diffDays || b.due - a.due);
    week.sort((a, b) => a.diffDays - b.diffDays || b.due - a.due);
    overdue.sort((a, b) => a.diffDays - b.diffDays || b.due - a.due);

    return { tomorrow, week, overdue };
  }, [members]);

  const markReminded = (loanId: number, forceValue?: boolean) => {
    const key = String(loanId);
    setRemindedMap((prev) => {
      const next = { ...prev };
      const shouldSet = forceValue !== undefined ? forceValue : !next[key];
      if (shouldSet) next[key] = new Date().toISOString();
      else delete next[key];
      try {
        localStorage.setItem(getRemindedStorageKey(), JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const activeRows = queues[queueTab];
  const sentCount = activeRows.filter((r) => Boolean(remindedMap[String(r.loan.id)])).length;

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
              স্মার্ট রিমাইন্ডার কিউ ও প্রিয়োরিটি কল লিস্ট
            </div>
            <div className="text-[11px] text-slate-500">
              ১-ক্লিকে WhatsApp রিমাইন্ডার পাঠান — পাঠানো হলে আজকের জন্য স্বয়ংক্রিয়ভাবে টিক চিহ্ন পড়ে থাকবে
            </div>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'tomorrow', label: `আজ/আগামীকাল (${toBanglaDigits(queues.tomorrow.length)})`, tone: 'amber' },
              { id: 'week', label: `৭ দিন পর (${toBanglaDigits(queues.week.length)})`, tone: 'sky' },
              { id: 'overdue', label: `বকেয়া কল লিস্ট (${toBanglaDigits(queues.overdue.length)})`, tone: 'red' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setQueueTab(t.id);
                setExpanded(true);
              }}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                queueTab === t.id
                  ? t.tone === 'red'
                    ? 'bg-red-600 text-white border-red-600'
                    : t.tone === 'amber'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-[#0B5D38] text-white border-[#0B5D38]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {expanded && (
        <div className="p-3 sm:p-4 space-y-2.5">
          {activeRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-1">
              <span>
                আজ পাঠানো হয়েছে:{' '}
                <strong className="font-mono text-[#0B5D38]">
                  {toBanglaDigits(sentCount)} / {toBanglaDigits(activeRows.length)}
                </strong>{' '}
                জন
              </span>
              {sentCount === activeRows.length && (
                <span className="inline-flex items-center gap-1 text-[#0B5D38] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> এই তালিকার সবাইকে আজ বার্তা পাঠানো হয়েছে!
                </span>
              )}
            </div>
          )}

          {activeRows.length === 0 ? (
            <div className="p-5 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
              {queueTab === 'tomorrow'
                ? 'আজ বা আগামীকাল কোনো নির্ধারিত কিস্তির তারিখ নেই।'
                : queueTab === 'week'
                ? 'আগামী ২ থেকে ৭ দিনের মধ্যে কোনো নির্ধারিত কিস্তি নেই।'
                : 'চমৎকার! এই মুহূর্তে কোনো বকেয়া/বিলম্বিত কিস্তি নেই।'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-80 overflow-y-auto">
              {activeRows.map(({ member, loan, due, diffDays }) => {
                const isSent = Boolean(remindedMap[String(loan.id)]);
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
                      isSent ? 'bg-emerald-50/40' : 'hover:bg-slate-50'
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
                      <a
                        href={`tel:${member.phone}`}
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
