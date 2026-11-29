import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Smartphone } from 'lucide-react';
import type { PaymentChannelConfig } from '../hooks/useMicrocreditStore';
import type { LoanRecord } from '../types/microcredit';
import { formatBDT, toBanglaDigits } from '../utils/formatters';
import { getSuggestedInstallment } from '../utils/calculations';

interface QrPaymentCardProps {
  selectedLoan: LoanRecord | null;
  paymentConfig: PaymentChannelConfig;
}

export function QrPaymentCard({
  selectedLoan,
  paymentConfig,
}: QrPaymentCardProps) {
  const [channel, setChannel] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [customAmount, setCustomAmount] = useState<string>('');
  const [manualRef, setManualRef] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const suggested = selectedLoan ? getSuggestedInstallment(selectedLoan) : 2000;
  const effectiveAmount =
    customAmount && Number(customAmount) > 0 ? Number(customAmount) : suggested;

  const activeNumber =
    channel === 'bkash'
      ? paymentConfig.bkashNumber
      : channel === 'nagad'
        ? paymentConfig.nagadNumber
        : paymentConfig.rocketNumber;

  const channelTitle =
    channel === 'bkash' ? 'বিকাশ (bKash)' : channel === 'nagad' ? 'নগদ (Nagad)' : 'রকেট (Rocket)';

  const refCode = selectedLoan
    ? selectedLoan.id
    : manualRef.trim() || 'SMP-ID';

  const qrPayload = [
    'SUNRISE MICROCREDIT PROGRAM (SMP)',
    `Account: ${paymentConfig.accountTitle}`,
    `Method: ${channel.toUpperCase()} (${activeNumber})`,
    `Reference: ${refCode}`,
    selectedLoan ? `Member: ${selectedLoan.name}` : 'Member: Customer Payment',
    `Amount: ${effectiveAmount} BDT`,
  ].join('\n');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(`${refCode} | ${activeNumber}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            অনলাইন কিস্তি পেমেন্ট (বাংলা QR কোড)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            বিকাশ, নগদ বা রকেট অ্যাপ দিয়ে QR স্ক্যান করুন অথবা রেফারেন্সসহ পাঠান
          </p>
        </div>
        <QrCode className="h-5 w-5 shrink-0 text-teal-700" />
      </div>

      {/* Payment Channel Tabs */}
      <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
        {(
          [
            { id: 'bkash', label: 'বিকাশ' },
            { id: 'nagad', label: 'নগদ' },
            { id: 'rocket', label: 'রকেট' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setChannel(item.id)}
            className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              channel === item.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Centered QR Preview */}
      <div className="mt-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`${refCode} কিস্তি পেমেন্ট QR কোড`}
            className="h-44 w-44 rounded-lg bg-white p-1.5 shadow-2xs"
          />
        ) : (
          <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-white text-xs text-slate-400">
            QR তৈরি হচ্ছে...
          </div>
        )}
        <div className="mt-2.5 text-xs font-medium text-slate-600 text-center">
          স্ক্যান করুন · রেফারেন্স:{' '}
          <span className="font-mono font-bold text-slate-900">{refCode}</span>
        </div>
      </div>

      {/* Payment Details Rows */}
      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 whitespace-nowrap">পেমেন্ট মাধ্যম</span>
          <span className="font-semibold text-slate-900 whitespace-nowrap">{channelTitle}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 whitespace-nowrap">প্রাপক নম্বর</span>
          <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-teal-800 whitespace-nowrap">
            <Smartphone className="h-3.5 w-3.5 shrink-0" />
            {toBanglaDigits(activeNumber)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 whitespace-nowrap">রেফারেন্স আইডি</span>
          <span className="font-mono font-bold text-slate-900 whitespace-nowrap">{refCode}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 whitespace-nowrap">কিস্তির পরিমাণ</span>
          <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
            {formatBDT(effectiveAmount)}
          </span>
        </div>
      </div>

      {/* Inputs */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {!selectedLoan && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              আপনার ঋণ আইডি (যেমন SMP-58)
            </label>
            <input
              type="text"
              value={manualRef}
              onChange={(e) => setManualRef(e.target.value.toUpperCase())}
              placeholder="SMP-..."
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
        )}
        <div className={selectedLoan ? 'sm:col-span-2' : ''}>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            কিস্তির পরিমাণ পরিবর্তন (ঐচ্ছিক, টাকা)
          </label>
          <input
            type="number"
            min={100}
            step={100}
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value)}
            placeholder={`যেমন: ${suggested}`}
            className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none tabular-nums"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopyRef}
        className="mt-3 inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
      >
        {copied ? (
          <>
            <Check className="h-4 w-4 text-emerald-600" />
            রেফারেন্স ও নম্বর কপি হয়েছে
          </>
        ) : (
          <>
            <Copy className="h-4 w-4" />
            রেফারেন্স ও নম্বর কপি করুন
          </>
        )}
      </button>

      <ol className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600 list-decimal list-inside">
        <li>বিকাশ / নগদ / রকেট অ্যাপ খুলে পেমেন্ট বা সেন্ড মানি নির্বাচন করুন।</li>
        <li>রেফারেন্সে অবশ্যই আপনার আইডি (<span className="font-mono font-semibold text-slate-800">{refCode}</span>) দিন।</li>
        <li>পেমেন্ট শেষে স্ক্রিনশট বা ট্রানজেকশন আইডি অপারেটরের কাছে পাঠান।</li>
      </ol>
    </div>
  );
}
