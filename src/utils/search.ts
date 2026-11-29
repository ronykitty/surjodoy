import type { LoanRecord } from '../types/microcredit';
import { OPERATOR_META } from './formatters';

const BN_TO_EN_DIGIT: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const ALIAS_GROUPS: string[][] = [
  ['faysal', 'ফয়সাল', 'ফয়সাল'],
  ['noman', 'নোমান'],
  ['tajul', 'তাজুল'],
  ['ikbal', 'iqbal', 'ইকবাল'],
  ['mikail', 'মিকাইল'],
  ['saidul', 'সাইদুল'],
  ['saiful', 'shaiful', 'safiqul', 'shafiqul', 'সাইফুল', 'শফিকুল'],
  ['rony', 'রনি'],
  ['rayhan', 'রায়হান', 'রায়হান'],
  ['mariyam', 'মরিয়ম', 'মরিয়ম'],
  ['khadiza', 'খাদিজা'],
  ['shamim', 'শামীম'],
  ['sohag', 'সোহাগ'],
  ['sohel', 'সোহেল'],
  ['sharif', 'শরীফ', 'শরিফ'],
  ['masud', 'মাসুদ'],
  ['mamun', 'মামুন'],
  ['salim', 'সেলিম'],
  ['sirina', 'shirina', 'শিরিনা'],
  ['sifat', 'সিফাত'],
  ['selina', 'সেলিনা'],
  ['hossain', 'হোসেন', 'হোসাইন'],
  ['hridoy', 'হৃদয়', 'হৃদয়'],
  ['kamtal', 'কামতাল'],
  ['malivita', 'মালিভিটা'],
  ['rayerbag', 'রায়েরবাগ', 'রায়েরবাগ'],
  ['olympic', 'অলিম্পিক'],
  ['kachpur', 'কাঁচপুর', 'কাচপুর'],
  ['arif', 'আরিফ'],
  ['aslam', 'আসলাম'],
  ['afzal', 'আফজাল'],
  ['ajay', 'অজয়', 'অজয়'],
  ['alamin', 'আল আমিন', 'আলামিন'],
  ['abul', 'আবুল'],
  ['abu', 'আবু'],
  ['kalam', 'কালাম'],
  ['bakar', 'বকর'],
  ['sattar', 'সাত্তার'],
  ['sabuj', 'সবুজ'],
  ['siddik', 'সিদ্দিক'],
  ['sahera', 'সাহেরা'],
  ['monir', 'মনির'],
  ['miraj', 'মিরাজ'],
  ['mizan', 'মিজান'],
  ['nobin', 'নবীন'],
  ['rakib', 'রাকিব'],
  ['rasel', 'রাসেল'],
  ['ruhul', 'রুহুল'],
  ['mostakim', 'মোস্তাকিম'],
  ['taslima', 'তাসলিমা', 'তাছলিমা'],
  ['kulsum', 'কুলসুম'],
  ['mahbub', 'মাহবুব'],
  ['kamal', 'কামাল'],
  ['ripon', 'রিপন'],
  ['jumman', 'জুম্মান'],
  ['shahjalal', 'sahajalal', 'sha jalal', 'শাহজালাল'],
  ['vagina', 'ভাগিনা'],
  ['auto', 'অটো'],
  ['sadek', 'সাদেক'],
  ['hazrat', 'হজরত'],
  ['majharul', 'মাজহারুল'],
  ['monjurul', 'মঞ্জুরুল'],
  ['rehena', 'রেহেনা'],
  ['rohmot', 'রহমত'],
  ['kadir', 'কাদির'],
  ['ismail', 'ইসমাইল'],
  ['sujon', 'সুজন'],
  ['asad', 'আসাদ'],
];

function normalizeText(input: string): string {
  return input
    .replace(/[০-৯]/g, (d) => BN_TO_EN_DIGIT[d] ?? d)
    .toLowerCase()
    .replace(/[.।,()\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandAliases(token: string): string[] {
  const variants = new Set<string>([token]);
  for (const group of ALIAS_GROUPS) {
    if (group.some((alias) => alias.includes(token) || token.includes(alias))) {
      for (const alias of group) {
        variants.add(alias);
      }
    }
  }
  return Array.from(variants);
}

export function matchesLoanQuery(loan: LoanRecord, rawQuery: string): boolean {
  const q = normalizeText(rawQuery);
  if (!q) return true;

  const opLabel = OPERATOR_META[loan.operatorId]?.label ?? '';
  const haystack = normalizeText(
    [
      loan.id,
      loan.id.replace('SMP-', ''),
      loan.name,
      loan.contact,
      opLabel,
      loan.operatorId,
      loan.notes.join(' '),
    ].join(' ')
  );

  // Direct full-phrase match
  if (haystack.includes(q)) return true;

  // Numeric SMP shorthand: e.g. "05" or "5" or "103"
  if (/^\d{1,3}$/.test(q)) {
    const num = Number(q);
    const smpNum = Number(loan.id.replace('SMP-', ''));
    if (num === smpNum) return true;
  }

  // Token-based match with phonetic Bangla/English aliases
  const tokens = q.split(' ').filter(Boolean);
  return tokens.every((tok) => {
    const variants = expandAliases(tok);
    return variants.some((v) => haystack.includes(v));
  });
}
