const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] || d);
}

export function formatBDT(amount: number | string | undefined | null): string {
  const num = Number(amount || 0);
  const formatted = Math.round(num).toLocaleString('en-IN');
  return `৳${toBanglaDigits(formatted)}`;
}

export function formatBanglaDate(dateInput: string | undefined | null): string {
  if (!dateInput) return '—';
  const raw = String(dateInput).trim();
  if (!raw) return '—';

  const months = [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
  ];

  // Parse YYYY-MM-DD without UTC timezone day-shift
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${toBanglaDigits(day)} ${months[monthIdx]} ${toBanglaDigits(year)}`;
    }
  }

  // Parse DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const monthIdx = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${toBanglaDigits(day)} ${months[monthIdx]} ${toBanglaDigits(year)}`;
    }
  }

  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return toBanglaDigits(raw);
  return `${toBanglaDigits(d.getDate())} ${months[d.getMonth()]} ${toBanglaDigits(d.getFullYear())}`;
}

function parseTimestampToDate(input: string | Date | undefined | null): Date | null {
  if (!input) return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  const raw = String(input).trim();
  if (!raw) return null;

  // Date-only strings have no exact time component
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(raw)) return null;

  // SQLite CURRENT_TIMESTAMP & Postgres TIMESTAMP WITHOUT TIME ZONE use UTC "YYYY-MM-DD HH:MM:SS"
  let normalized = raw;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(raw)) {
    normalized = raw.replace(' ', 'T') + 'Z';
  }
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getDhakaParts(d: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const hour24 = map.hour === 24 ? 0 : map.hour || 0;
  return {
    year: map.year || d.getFullYear(),
    month: map.month || d.getMonth() + 1,
    day: map.day || d.getDate(),
    hour24,
    minute: map.minute || 0,
    second: map.second || 0,
  };
}

function getBanglaPeriodAndHour12(hour24: number): { period: string; hour12: number } {
  let period = 'রাত';
  if (hour24 >= 4 && hour24 < 6) period = 'ভোর';
  else if (hour24 >= 6 && hour24 < 12) period = 'সকাল';
  else if (hour24 >= 12 && hour24 < 16) period = 'দুপুর';
  else if (hour24 >= 16 && hour24 < 18) period = 'বিকাল';
  else if (hour24 >= 18 && hour24 < 20) period = 'সন্ধ্যা';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return { period, hour12 };
}

export function formatBanglaTimeOnly(dateInput: string | Date | undefined | null): string {
  const d = parseTimestampToDate(dateInput);
  if (!d) return '—';
  const { hour24, minute, second } = getDhakaParts(d);
  const { period, hour12 } = getBanglaPeriodAndHour12(hour24);
  const hh = String(hour12).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');
  return `${period} ${toBanglaDigits(hh)}:${toBanglaDigits(mm)}:${toBanglaDigits(ss)}`;
}

export function formatBanglaDateTime(dateInput: string | Date | undefined | null): string {
  if (!dateInput) return '—';
  const raw = dateInput instanceof Date ? dateInput.toISOString() : String(dateInput).trim();
  if (!raw) return '—';
  const d = parseTimestampToDate(raw);
  if (!d) return formatBanglaDate(raw);

  const months = [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
  ];
  const { year, month, day, hour24, minute, second } = getDhakaParts(d);
  const { period, hour12 } = getBanglaPeriodAndHour12(hour24);
  const hh = String(hour12).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');
  return `${toBanglaDigits(day)} ${months[Math.max(0, month - 1)]} ${toBanglaDigits(year)} · ${period} ${toBanglaDigits(hh)}:${toBanglaDigits(mm)}:${toBanglaDigits(ss)}`;
}

export function normalizeBanglaSearchText(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .replace(/\u09AF\u09BC/g, 'য়')
    .replace(/\u09A1\u09BC/g, 'ড়')
    .replace(/\u09A2\u09BC/g, 'ঢ়')
    .replace(/:/g, 'ঃ')
    .replace(/[.\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeBanglaDigits(str: string): string {
  const map: Record<string, string> = {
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
  return str.replace(/[০-৯]/g, (c) => map[c] ?? c);
}

// Bijoy ANSI (SutonnyMJ) to Unicode Bangla Conversion Map
const BIJOY_CHAR_MAP: Array<[string, string]> = [
  ['Av', 'আ'],
  ['A', 'অ'],
  ['B', 'ই'],
  ['C', 'ঈ'],
  ['D', 'উ'],
  ['E', 'ঊ'],
  ['F', 'ঋ'],
  ['G', 'এ'],
  ['H', 'ঐ'],
  ['I', 'ও'],
  ['J', 'ঔ'],
  ['K', 'ক'],
  ['L', 'খ'],
  ['M', 'গ'],
  ['N', 'ঘ'],
  ['O', 'ঙ'],
  ['P', 'চ'],
  ['Q', 'ছ'],
  ['R', 'জ'],
  ['S', 'ঝ'],
  ['T', 'ঞ'],
  ['U', 'ট'],
  ['V', 'ঠ'],
  ['W', 'ড'],
  ['X', 'ঢ'],
  ['Y', 'ণ'],
  ['Z', 'ত'],
  ['_', 'থ'],
  ['`', 'দ'],
  ['a', 'ধ'],
  ['b', 'ন'],
  ['c', 'প'],
  ['d', 'ফ'],
  ['e', 'ব'],
  ['f', 'ভ'],
  ['g', 'ম'],
  ['h', 'য'],
  ['i', 'র'],
  ['j', 'ল'],
  ['k', 'শ'],
  ['l', 'ষ'],
  ['m', 'স'],
  ['n', 'হ'],
  ['o', 'ড়'],
  ['p', 'ঢ়'],
  ['q', 'য়'],
  ['r', 'ৎ'],
  ['s', 'ং'],
  ['t', 'ঃ'],
  ['u', 'ঁ'],
  ['v', 'া'],
  ['w', 'ি'],
  ['x', 'ী'],
  ['y', 'ু'],
  ['~', 'ূ'],
  ['„', 'ৃ'],
  ['†', 'ে'],
  ['‡', 'ে'],
  ['‰', 'ৈ'],
  ['Š', 'ৌ'],
  ['‹', '্ক'],
  ['Œ', '্ক'],
  ['•', '্ত'],
  ['–', '্ত'],
  ['—', '্ত'],
  ['™', '্ত'],
  ['š', 'ন্দ'],
  ['›', 'ন্ধ'],
  ['œ', 'ন্ন'],
  ['Ÿ', '্ব'],
  ['¡', '্ম'],
  ['¢', '্ম'],
  ['£', '্ল'],
  ['¤', '্ল'],
  ['¥', '্য'],
  ['¦', '্র'],
  ['§', '্র'],
  ['¨', '্ল'],
  ['©', 'র্'],
  ['ª', '্র'],
  ['«', '্র'],
  ['¬', '্ল'],
  ['®', '্র'],
  ['¯', '্র'],
  ['°', 'ক্ক'],
  ['±', 'ক্ট'],
  ['²', 'ক্ত'],
  ['³', 'ক্র'],
  ['´', 'ক্ষ'],
  ['µ', 'ক্ষ'],
  ['¶', 'ক্ষ'],
  ['·', 'ক্স'],
  ['¸', 'গ্ধ'],
  ['¹', 'ঙ্গ'],
  ['º', 'ঙ্ক'],
  ['»', 'চ্চ'],
  ['¼', 'চ্ছ'],
  ['½', 'জ্জ'],
  ['¾', 'জ্ঞ'],
  ['¿', 'ঞ্চ'],
  ['À', 'ঞ্জ'],
  ['Á', 'ট্ট'],
  ['Â', 'ড্ড'],
  ['Ã', 'ণ্ট'],
  ['Ä', 'ণ্ঠ'],
  ['Å', 'ণ্ড'],
  ['Æ', 'ত্ত'],
  ['Ç', 'ত্থ'],
  ['È', 'ত্র'],
  ['É', 'দ্দ'],
  ['Ê', 'দ্ধ'],
  ['Ë', 'দ্ব'],
  ['Ì', 'দ্ম'],
  ['Í', 'ন্ত'],
  ['Î', 'ন্থ'],
  ['Ï', 'ন্দ'],
  ['Ð', 'ন্ধ'],
  ['Ñ', 'ন্ন'],
  ['Ò', 'ন্ম'],
  ['Ó', 'প্প'],
  ['Ô', 'প্ত'],
  ['Õ', 'প্স'],
  ['Ö', 'ব্দ'],
  ['×', 'ব্ধ'],
  ['Ø', 'ব্ব'],
  ['Ù', 'ভ্র'],
  ['Ú', 'ম্প'],
  ['Û', 'ম্ব'],
  ['Ü', 'ম্ভ'],
  ['Ý', 'ম্ম'],
  ['Þ', 'ল্ক'],
  ['ß', 'ল্ট'],
  ['à', 'ল্ড'],
  ['á', 'ল্প'],
  ['â', 'ল্ম'],
  ['ã', 'শ্চ'],
  ['ä', 'ষ্ট'],
  ['å', 'ষ্ঠ'],
  ['æ', 'ষ্ণ'],
  ['ç', 'ষ্ফ'],
  ['è', 'স্ক'],
  ['é', 'স্ট'],
  ['ê', 'স্ত'],
  ['ë', 'স্থ'],
  ['ì', 'স্ন'],
  ['í', 'স্প'],
  ['î', 'স্ফ'],
  ['ï', 'স্ব'],
  ['ð', 'স্ম'],
  ['ñ', 'হ্ম'],
  ['ò', 'হ্ব'],
  ['ó', 'হ্ল'],
  ['ô', '্র'],
  ['õ', '্র'],
  ['ö', '্র'],
  ['÷', '্র'],
  ['ø', '্র'],
  ['ù', '্র'],
  ['ú', '্র'],
  ['û', '্র'],
  ['ü', '্র'],
  ['ý', '্র'],
  ['þ', '্র'],
  ['ÿ', '্র'],
  ['|', '।'],
  ['0', '০'],
  ['1', '১'],
  ['2', '২'],
  ['3', '৩'],
  ['4', '৪'],
  ['5', '৫'],
  ['6', '৬'],
  ['7', '৭'],
  ['8', '৮'],
  ['9', '৯'],
];

export function isLikelyBijoyText(input: string): boolean {
  if (!input) return false;
  // Contains SutonnyMJ signature characters or common Bijoy month/word tokens without Unicode Bangla
  if (/\b(Rvbyqvwi|Rvby\s*26|Ryb|RyjvB|AvjAvwgb|Avwgi|Avey|kwid|kvn|KvPcyi|KvPucyi|Avwg|evsjv|Kz`ª|wK¯—|KwgwU|myh©‡`q)\b/.test(input)) {
    return true;
  }
  const hasUnicodeBangla = /[\u0980-\u09FF]/.test(input);
  if (hasUnicodeBangla) return false;
  return /[†‡‰Š‹Œ•–—™š›œŸ¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ]/.test(
    input
  );
}

export function convertBijoyToUnicode(input: string): string {
  if (!input) return '';
  let text = input
    .replace(/Rvbyqvwi/g, 'জানুয়ারি')
    .replace(/Rvby\s*26/g, 'জানু ২৬')
    .replace(/\bRyb\b/g, 'জুন')
    .replace(/\bRyjvB\b/g, 'জুলাই')
    .replace(/Avey\s+mvC`/g, 'আবু সাঈদ')
    .replace(/\bAvey\b/g, 'আবু')
    .replace(/AvjAvwgb/g, 'আলআমিন')
    .replace(/Avwgi/g, 'আমির')
    .replace(/\bkwid\b/g, 'শরিফ')
    .replace(/kvn\s+Rvjvj/g, 'শাহ জালাল')
    .replace(/370\s+Kwc\s+eB/g, '৩৭০ কপি বই')
    .replace(/KvPucyi/g, 'কাঁচপুর')
    .replace(/KvPcyi/g, 'কাঁচপুর')
    .replace(/কক্স বাজার ষ্ঠমণ/g, 'কক্সবাজার ভ্রমণ')
    .replace(/সেল্ক্লে\^র/g, 'সেপ্টেম্বর')
    .replace(/নভ্লে\^র/g, 'নভেম্বর')
    .replace(/ডিস্লে\^র/g, 'ডিসেম্বর')
    .replace(/মণ্ঠুরষ্ণল/g, 'মঞ্জুরুল')
    .replace(/মাজহারষ্ণল/g, 'মাজহারুল')
    .replace(/নজরষ্ণল/g, 'নজরুল')
    .replace(/জু্ল্রান/g, 'জুম্মান');

  // If the entire string is already clean Unicode Bangla after known fixes, avoid altering numbers like "20K"
  if (/[\u0980-\u09FF]/.test(text) && !/[†‡‰Š‹Œ•–—™š›œŸ¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶¸¹º»¼½¾¿À-ÿ`]/.test(text)) {
    return text;
  }

  // Common Bijoy multi-character ligatures first
  const multiMap: Array<[string, string]> = [
    ['Av', 'আ'],
    ['†v', 'ো'],
    ['‡v', 'ো'],
    ['†Š', 'ৌ'],
    ['‡Š', 'ৌ'],
    ['&', '্'],
  ];

  for (const [b, u] of multiMap) {
    text = text.split(b).join(u);
  }

  for (const [b, u] of BIJOY_CHAR_MAP) {
    if (b.length > 1) {
      text = text.split(b).join(u);
    }
  }

  // Single-char replacements
  const singleLookup = new Map<string, string>(
    BIJOY_CHAR_MAP.filter(([k]) => k.length === 1)
  );

  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out += singleLookup.get(ch) ?? ch;
  }

  // Reorder pre-base vowel signs (ি, ে, ৈ) that appear before conjuncts or consonants in Bijoy
  out = out.replace(/([িেৈ])([ক-হড়ঢ়য়ৎ](?:্[ক-হড়ঢ়য়ৎ])*)/g, '$2$1');
  // Reorder ে + consonant(+conjunct) + া => consonant + ো
  out = out.replace(/ে([ক-হড়ঢ়য়](?:্[ক-হড়ঢ়য়])*)া/g, '$1ো');
  // Reorder ে + consonant(+conjunct) + ৗ => consonant + ৌ
  out = out.replace(/ে([ক-হড়ঢ়য়](?:্[ক-হড়ঢ়য়])*)ৗ/g, '$1ৌ');

  return out;
}
