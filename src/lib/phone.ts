/**
 * Bangladeshi 11-digit mobile number normalization & validation.
 * Allowed authentic prefixes: 013, 014, 015, 016, 017, 018, 019.
 * Rejects auto-generated placeholder numbers (01700000000 - 01700000999).
 */

export const BD_PHONE_ERROR_BN =
  'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (013, 014, 015, 016, 017, 018 বা 019 দিয়ে শুরু)।';

const BN_DIGIT_MAP: Record<string, string> = {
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

export function normalizeBdPhone(raw: string | null | undefined): string {
  const ascii = String(raw || '').replace(/[০-৯]/g, (d) => BN_DIGIT_MAP[d] ?? d);
  let digits = ascii.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    digits = digits.slice(2);
  } else if (digits.startsWith('88') && digits.length === 13) {
    digits = digits.slice(2);
  }
  return digits;
}

export function isPlaceholderPhone(raw: string | null | undefined): boolean {
  const digits = normalizeBdPhone(raw);
  return /^01700000\d{3}$/.test(digits);
}

export function isValidBdPhone(raw: string | null | undefined): boolean {
  const digits = normalizeBdPhone(raw);
  if (!/^01[3-9]\d{8}$/.test(digits)) return false;
  if (isPlaceholderPhone(digits)) return false;
  return true;
}

/** Returns clean 11-digit BD phone or empty string when missing/placeholder/invalid. */
export function getCallableBdPhone(raw: string | null | undefined): string {
  return isValidBdPhone(raw) ? normalizeBdPhone(raw) : '';
}

export function formatWhatsAppUrl(rawPhone: string | null | undefined, text: string): string {
  const clean = getCallableBdPhone(rawPhone);
  if (!clean) return '';
  return `https://wa.me/88${clean}?text=${encodeURIComponent(text)}`;
}

export function formatSmsUrl(rawPhone: string | null | undefined, text: string): string {
  const clean = getCallableBdPhone(rawPhone);
  if (!clean) return '';
  return `sms:${clean}?body=${encodeURIComponent(text)}`;
}
