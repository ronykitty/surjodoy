import { formatBDT, formatBanglaDate, toBanglaDigits } from './bijoy';

export interface ReceiptShareData {
  receiptNo: string;
  paidAt: string;
  memberName: string;
  memberNo: string;
  memberPhone: string;
  loanCode: string;
  installmentNo: number;
  totalInstallments: number;
  amount: number;
  paymentMethod: string;
  trxId?: string;
  totalPaid: number;
  totalPayable: number;
  remainingDue: number;
  nextDueDate?: string;
  isClosed?: boolean;
  collectedBy?: string;
}

const METHOD_BN: Record<string, string> = {
  cash: 'নগদ (Cash)',
  bkash: 'বিকাশ (bKash)',
  nagad: 'নগদ অ্যাপ (Nagad)',
  rocket: 'রকেট (Rocket)',
  bank: 'ব্যাংক ট্রান্সফার',
  bangla_qr: 'বাংলা QR',
};

export function toBdWhatsAppDigits(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('88')) return digits;
  if (digits.startsWith('0')) return `88${digits}`;
  return `88${digits}`;
}

export function buildReceiptShareText(d: ReceiptShareData): string {
  const methodLabel = METHOD_BN[d.paymentMethod] || d.paymentMethod.toUpperCase();
  const lines = [
    'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — ডিজিটাল কিস্তি রশিদ',
    '────────────────────────',
    `রশিদ নং: ${d.receiptNo}`,
    `তারিখ: ${formatBanglaDate(d.paidAt)}`,
    `সদস্য: ${d.memberName} (${d.memberNo})`,
    `ঋণ কোড: ${d.loanCode}`,
    `কিস্তি নং: ${toBanglaDigits(d.installmentNo)} / ${toBanglaDigits(d.totalInstallments)}`,
    `জমার পরিমাণ: ${formatBDT(d.amount)} (${methodLabel})`,
    d.trxId ? `TrxID: ${d.trxId}` : '',
    `মোট পরিশোধ: ${formatBDT(d.totalPaid)}`,
    d.isClosed || d.remainingDue <= 0
      ? 'অবস্থা: সম্পূর্ণ পরিশোধিত (ধন্যবাদ!)'
      : `বর্তমান বকেয়া: ${formatBDT(d.remainingDue)}`,
    !d.isClosed && d.remainingDue > 0 && d.nextDueDate
      ? `পরবর্তী কিস্তির তারিখ: ${formatBanglaDate(d.nextDueDate)}`
      : '',
    '────────────────────────',
    'নিয়মিত কিস্তি পরিশোধের জন্য আন্তরিক ধন্যবাদ।',
    'বন্দর, নারায়ণগঞ্জ-১৪০০',
  ].filter(Boolean);
  return lines.join('\n');
}

export async function generateReceiptPngBlob(d: ReceiptShareData): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const width = 760;
  const height = 980;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const fontStack = '"Noto Sans Bengali", "Hind Siliguri", "SolaimanLipi", system-ui, sans-serif';

  // Background card
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(24, 24, width - 48, height - 48, 24);
  ctx.fill();
  ctx.stroke();

  // Header band
  ctx.fillStyle = '#0B5D38';
  ctx.beginPath();
  ctx.roundRect(24, 24, width - 48, 152, [24, 24, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = `700 34px ${fontStack}`;
  ctx.fillText('সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প', width / 2, 86);
  ctx.font = `500 20px ${fontStack}`;
  ctx.fillStyle = '#D1FAE5';
  ctx.fillText('ডিজিটাল কিস্তি আদায় রশিদ (অফিসিয়াল কপি)', width / 2, 122);
  ctx.font = `400 16px ${fontStack}`;
  ctx.fillStyle = '#A7F3D0';
  ctx.fillText('বন্দর, নারায়ণগঞ্জ-১৪০০', width / 2, 150);

  // Amount highlight pill
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#6EE7B7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 206, width - 112, 114, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#065F46';
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillText('আজকের আদায়কৃত কিস্তির পরিমাণ', width / 2, 244);
  ctx.fillStyle = '#0B5D38';
  ctx.font = `800 44px ${fontStack}`;
  ctx.fillText(formatBDT(d.amount), width / 2, 298);

  // Rows
  const methodLabel = METHOD_BN[d.paymentMethod] || d.paymentMethod.toUpperCase();
  const rows: Array<[string, string, string?]> = [
    ['রশিদ নম্বর', d.receiptNo],
    ['তারিখ', formatBanglaDate(d.paidAt)],
    ['সদস্যের নাম', d.memberName],
    ['সদস্য আইডি', d.memberNo],
    ['ঋণ কোড', d.loanCode],
    ['কিস্তি ক্রম', `${toBanglaDigits(d.installmentNo)} / ${toBanglaDigits(d.totalInstallments)}`],
    ['পেমেন্ট মাধ্যম', methodLabel],
    ['মোট পরিশোধিত', formatBDT(d.totalPaid), '#0B5D38'],
    [
      'অবশিষ্ট বকেয়া',
      d.isClosed || d.remainingDue <= 0 ? '৳০ (সম্পূর্ণ পরিশোধিত)' : formatBDT(d.remainingDue),
      d.isClosed || d.remainingDue <= 0 ? '#0B5D38' : '#B91C1C',
    ],
  ];
  if (d.trxId) rows.splice(7, 0, ['ট্রানজেকশন আইডি', d.trxId]);
  if (!d.isClosed && d.remainingDue > 0 && d.nextDueDate) {
    rows.push(['পরবর্তী কিস্তির তারিখ', formatBanglaDate(d.nextDueDate)]);
  }

  let y = 372;
  const rowGap = rows.length > 10 ? 44 : 49;
  for (let i = 0; i < rows.length; i++) {
    const [label, value, color] = rows[i];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = `500 20px ${fontStack}`;
    ctx.fillText(label, 64, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = color || '#0F172A';
    ctx.font = `700 21px ${fontStack}`;
    ctx.fillText(value, width - 64, y);

    if (i < rows.length - 1) {
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(64, y + 14);
      ctx.lineTo(width - 64, y + 14);
      ctx.stroke();
    }
    y += rowGap;
  }

  // Footer note
  ctx.strokeStyle = '#CBD5E1';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(56, height - 110);
  ctx.lineTo(width - 56, height - 110);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillText('নিয়মিত কিস্তি পরিশোধের জন্য আন্তরিক ধন্যবাদ।', width / 2, height - 74);
  ctx.fillStyle = '#64748B';
  ctx.font = `400 15px ${fontStack}`;
  ctx.fillText(
    `ডিজিটাল রশিদ · স্বাক্ষরবিহীন কম্পিউটার জেনারেটেড কপি${d.collectedBy ? ` · আদায়কারী: ${d.collectedBy}` : ''}`,
    width / 2,
    height - 46
  );

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}

export async function downloadReceiptPng(d: ReceiptShareData): Promise<boolean> {
  const blob = await generateReceiptPngBlob(d);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `surjodoy-receipt-${d.receiptNo.replace(/[^a-zA-Z0-9_-]/g, '')}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function shareReceiptViaWhatsApp(d: ReceiptShareData): Promise<'native' | 'fallback'> {
  const text = buildReceiptShareText(d);
  const blob = await generateReceiptPngBlob(d);

  // On mobile browsers supporting file sharing, send the actual PNG image straight to WhatsApp/share sheet
  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File(
        [blob],
        `surjodoy-receipt-${d.receiptNo.replace(/[^a-zA-Z0-9_-]/g, '')}.png`,
        { type: 'image/png' }
      );
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `কিস্তি রশিদ ${d.receiptNo}`,
          text,
          files: [file],
        });
        return 'native';
      }
    } catch {
      // User cancelled or native share unsupported; fall back cleanly to PNG download + wa.me
    }
  }

  // Fallback for desktop: download PNG receipt and open WhatsApp chat with pre-filled receipt text
  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `surjodoy-receipt-${d.receiptNo.replace(/[^a-zA-Z0-9_-]/g, '')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const bdPhone = toBdWhatsAppDigits(d.memberPhone);
  const waUrl = bdPhone
    ? `https://wa.me/${bdPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  return 'fallback';
}
