import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

const qrCache = new Map<string, string>();

interface QrCodeImgProps {
  value: string;
  size?: number;
  className?: string;
  alt?: string;
}

export function QrCodeImg({ value, size = 128, className = '', alt = 'QR কোড' }: QrCodeImgProps) {
  const cacheKey = `${size}:${value}`;
  const [src, setSrc] = useState<string>(() => qrCache.get(cacheKey) || '');

  useEffect(() => {
    if (!value) {
      setSrc('');
      return;
    }
    const hit = qrCache.get(cacheKey);
    if (hit) {
      setSrc(hit);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0B5D38',
        light: '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        qrCache.set(cacheKey, dataUrl);
        if (!cancelled) setSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size, cacheKey]);

  if (!src) {
    return (
      <div
        className={`bg-slate-100 border border-slate-200 rounded animate-pulse ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={alt}
      className={`object-contain bg-white rounded ${className}`}
    />
  );
}

export async function downloadMemberQrPng(params: {
  memberNo: string;
  name: string;
  phone?: string;
  qrValue: string;
}): Promise<void> {
  const qrDataUrl = await QRCode.toDataURL(params.qrValue, {
    width: 480,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0B5D38', light: '#FFFFFF' },
  });
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('QR image failed'));
    img.src = qrDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#0B5D38';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  const fontStack = '"Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0B5D38';
  ctx.font = `700 28px ${fontStack}`;
  ctx.fillText('সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প', 280, 62);
  ctx.fillStyle = '#475569';
  ctx.font = `500 18px ${fontStack}`;
  ctx.fillText('সদস্য QR কার্ড — স্ক্যান করে দ্রুত কিস্তি আদায়', 280, 94);

  ctx.drawImage(img, 80, 118, 400, 400);

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 26px ${fontStack}`;
  ctx.fillText(params.name, 280, 560);
  ctx.fillStyle = '#0B5D38';
  ctx.font = `700 24px monospace`;
  ctx.fillText(params.memberNo, 280, 598);
  if (params.phone) {
    ctx.fillStyle = '#475569';
    ctx.font = `500 20px monospace`;
    ctx.fillText(params.phone, 280, 632);
  }

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `surjodoy-qr-${params.memberNo}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
