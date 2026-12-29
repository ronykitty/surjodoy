export function sanitizePaymentUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function isPlaceholderPayNumber(val?: string): boolean {
  const clean = (val || '').replace(/[^0-9]/g, '');
  if (!clean) return true;
  return /^0170000000\d?$/.test(clean);
}
