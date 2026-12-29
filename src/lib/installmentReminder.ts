import { formatBDT, formatBanglaDate, toBanglaDigits } from './bijoy';
import { getCallableBdPhone } from './phone';

export interface DueCountdownInfo {
  diffDays: number | null;
  level: 'overdue' | 'today' | 'soon' | 'upcoming' | 'none';
  label: string;
}

export function getDhakaTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

export function getNextDueCountdown(nextDueDate?: string | null, status?: string): DueCountdownInfo {
  if (status === 'closed') {
    return { diffDays: null, level: 'none', label: 'ঋণ সম্পন্ন' };
  }
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(nextDueDate || '').trim());
  if (!match) {
    return { diffDays: null, level: 'none', label: 'তারিখ নির্ধারিত নয়' };
  }
  const dueUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const todayIso = getDhakaTodayIso();
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const todayUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const diffDays = Math.round((dueUtc - todayUtc) / 86400000);

  if (diffDays < 0) {
    return {
      diffDays,
      level: 'overdue',
      label: `মেয়াদ ${toBanglaDigits(Math.abs(diffDays))} দিন পার হয়েছে`,
    };
  }
  if (diffDays === 0) {
    return {
      diffDays: 0,
      level: 'today',
      label: 'আজকে কিস্তি জমার দিন',
    };
  }
  if (diffDays <= 5) {
    return {
      diffDays,
      level: 'soon',
      label: `কিস্তি জমার আর ${toBanglaDigits(diffDays)} দিন বাকি`,
    };
  }
  return {
    diffDays,
    level: 'upcoming',
    label: `পরবর্তী কিস্তি ${toBanglaDigits(diffDays)} দিন পর`,
  };
}

export function buildInstallmentReminderWhatsAppUrl(params: {
  memberName: string;
  memberNo: string;
  phone: string;
  loanCode: string;
  installmentAmount: number;
  nextDueDate?: string | null;
  remainingAmount: number;
  status?: string;
}): string {
  const cleanPhone = getCallableBdPhone(params.phone);
  if (!cleanPhone) return '';
  const bdPhone = `88${cleanPhone}`;
  const countdown = getNextDueCountdown(params.nextDueDate, params.status);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const trackUrl = origin ? `${origin}/?track=${encodeURIComponent(params.memberNo)}` : '';

  const headerLine =
    countdown.level === 'overdue'
      ? `আসসালামু আলাইকুম ${params.memberName}, আপনার *সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প*-এর ঋণ (${params.loanCode}) এর কিস্তি পরিশোধের তারিখ অতিক্রম করেছে।`
      : countdown.level === 'today'
      ? `আসসালামু আলাইকুম ${params.memberName}, আজকে আপনার *সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প*-এর ঋণ (${params.loanCode}) এর কিস্তি জমার নির্ধারিত দিন।`
      : `আসসালামু আলাইকুম ${params.memberName}, আপনার *সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প*-এর ঋণ (${params.loanCode}) এর কিস্তি পরিশোধের আগাম স্মরণবার্তা।`;

  const lines = [
    headerLine,
    `--------------------`,
    `সদস্য আইডি: ${params.memberNo}`,
    `কিস্তির পরিমাণ: ${formatBDT(params.installmentAmount)}`,
    params.nextDueDate ? `নির্ধারিত তারিখ: ${formatBanglaDate(params.nextDueDate)} (${countdown.label})` : '',
    `মোট অবশিষ্ট বকেয়া: ${formatBDT(Math.max(0, params.remainingAmount))}`,
    `মাঠে অথবা ঘরে বসে বিকাশ/নগদ/রকেটে কিস্তি জমা দিতে পারবেন। কোনো অসুবিধা হলে অনুগ্রহ করে অফিস বা অপারেটরের সাথে যোগাযোগ করুন।`,
    trackUrl ? `হিসাব দেখুন: ${trackUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/${bdPhone}?text=${encodeURIComponent(lines)}`;
}
