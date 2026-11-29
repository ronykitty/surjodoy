import type { OperatorId } from '../types/microcredit';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatBDT(amount: number, showSign = false): string {
  const isNeg = amount < 0;
  const abs = Math.round(Math.abs(amount));
  const formatted = abs.toLocaleString('en-IN');
  const prefix = isNeg ? '-' : showSign && abs > 0 ? '+' : '';
  return `${prefix}${toBanglaDigits(formatted)} ৳`;
}

export function formatCountBn(value: number): string {
  return toBanglaDigits(Math.round(value).toLocaleString('en-IN'));
}

export function formatPercentBn(pct: number, decimals = 2): string {
  return `${toBanglaDigits(pct.toFixed(decimals))}%`;
}

export const OPERATOR_META: Record<
  OperatorId,
  { label: string; shortLabel: string; roleNote: string; badgeClass: string }
> = {
  faysal: {
    label: 'মোঃ ফয়সাল',
    shortLabel: 'ফয়সাল',
    roleNote: 'উদ্যোক্তা ও কিস্তি অপারেটর',
    badgeClass: 'text-teal-800 bg-teal-50 border-teal-200',
  },
  noman: {
    label: 'মোঃ নোমান মিয়া',
    shortLabel: 'নোমান',
    roleNote: 'উদ্যোক্তা ও কিস্তি অপারেটর',
    badgeClass: 'text-sky-800 bg-sky-50 border-sky-200',
  },
  tajul: {
    label: 'মোঃ তাজুল ইসলাম',
    shortLabel: 'তাজুল',
    roleNote: 'উদ্যোক্তা ও কিস্তি অপারেটর',
    badgeClass: 'text-indigo-800 bg-indigo-50 border-indigo-200',
  },
  ikbal: {
    label: 'মোঃ ইকবাল',
    shortLabel: 'ইকবাল',
    roleNote: 'উদ্যোক্তা ও কিস্তি অপারেটর',
    badgeClass: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  mikail: {
    label: 'মোঃ মিকাইল হোসেন',
    shortLabel: 'মিকাইল',
    roleNote: 'উদ্যোক্তা ও কিস্তি অপারেটর',
    badgeClass: 'text-rose-800 bg-rose-50 border-rose-200',
  },
  saidul: {
    label: 'সাইদুল ইসলাম (মাধ্যম)',
    shortLabel: 'সাইদুল',
    roleNote: 'সহযোগী সংগ্রাহক / মাধ্যম',
    badgeClass: 'text-slate-700 bg-slate-100 border-slate-300',
  },
  direct: {
    label: 'প্রকল্প সরাসরি (যৌথ)',
    shortLabel: 'সরাসরি',
    roleNote: 'কেন্দ্রীয় তহবিল পরিচালনা',
    badgeClass: 'text-slate-700 bg-slate-50 border-slate-200',
  },
};
