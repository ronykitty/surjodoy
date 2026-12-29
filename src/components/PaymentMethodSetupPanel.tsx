import { Building2, ExternalLink, Image as ImageIcon, QrCode, Radio, Save, Smartphone, Trash2 } from 'lucide-react';
import { SiteContent } from '../types';
import { BanglaQrCard } from './BanglaQrCard';

interface PaymentMethodSetupPanelProps {
  cmsContent: SiteContent;
  setCmsContent: (next: SiteContent) => void;
  saving: boolean;
  saveMsg: string;
  onSave: () => Promise<void>;
  onSaveAndBroadcast: () => Promise<void>;
  onUploadQrImage: (file: File, onLoaded: (dataUrl: string) => void) => void;
}

const MFS_TYPE_OPTIONS = [
  'মার্চেন্ট / সেন্ড মানি',
  'মার্চেন্ট (পেমেন্ট)',
  'পার্সোনাল (সেন্ড মানি)',
  'এজেন্ট (ক্যাশ আউট)',
];

export function PaymentMethodSetupPanel({
  cmsContent,
  setCmsContent,
  saving,
  saveMsg,
  onSave,
  onSaveAndBroadcast,
  onUploadQrImage,
}: PaymentMethodSetupPanelProps) {
  const c = cmsContent.contact;
  const patchContact = (patch: Partial<SiteContent['contact']>) => {
    setCmsContent({
      ...cmsContent,
      contact: {
        ...cmsContent.contact,
        ...patch,
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-emerald-50/75 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-950 leading-relaxed">
        <strong>সব অনলাইন পেমেন্ট মাধ্যম এক জায়গায়:</strong> নিচে আপনার আসল বিকাশ, নগদ, রকেট, ব্যাংক অ্যাকাউন্ট, ডিরেক্ট পেমেন্ট লিংক ও বাংলা QR ছবি সেটআপ করে সংরক্ষণ করুন। সংরক্ষণ করলে সাথে সাথেই গ্রাহকদের প্রোফাইল ও অনলাইন পেমেন্ট পপআপে সব তথ্য দেখাবে (কোনো মাসিক চার্জ বা SSLCommerz ছাড়াই)।
      </div>

      {saveMsg && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-semibold ${
            saveMsg.includes('সফল') || saveMsg.includes('পাঠানো')
              ? 'bg-emerald-50 border-emerald-300 text-[#0B5D38]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {saveMsg}
        </div>
      )}

      {/* 1. MFS Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* bKash */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <span className="w-7 h-7 rounded-lg bg-pink-50 border border-pink-200 text-pink-700 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">বিকাশ (bKash)</h3>
              <p className="text-[11px] text-slate-500">নম্বর, ধরন ও ফ্রি পেমেন্ট লিংক</p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">বিকাশ নম্বর</label>
            <input
              type="text"
              value={c.bkashMerchant || ''}
              onChange={(e) => patchContact({ bkashMerchant: e.target.value })}
              placeholder="01XXXXXXXXX"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">অ্যাকাউন্টের ধরন</label>
            <select
              value={c.bkashType || MFS_TYPE_OPTIONS[0]}
              onChange={(e) => patchContact({ bkashType: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
            >
              {MFS_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1">
              <ExternalLink className="w-3 h-3 text-pink-600" />
              ডিরেক্ট বিকাশ পেমেন্ট লিংক (ঐচ্ছিক)
            </label>
            <input
              type="url"
              value={c.bkashPaymentLink || ''}
              onChange={(e) => patchContact({ bkashPaymentLink: e.target.value })}
              placeholder="https://shop.bkash.com/..."
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
        </section>

        {/* Nagad */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <span className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">নগদ (Nagad)</h3>
              <p className="text-[11px] text-slate-500">নম্বর, ধরন ও ডিরেক্ট লিংক</p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">নগদ নম্বর</label>
            <input
              type="text"
              value={c.nagadMerchant || ''}
              onChange={(e) => patchContact({ nagadMerchant: e.target.value })}
              placeholder="01XXXXXXXXX"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">অ্যাকাউন্টের ধরন</label>
            <select
              value={c.nagadType || MFS_TYPE_OPTIONS[0]}
              onChange={(e) => patchContact({ nagadType: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
            >
              {MFS_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1">
              <ExternalLink className="w-3 h-3 text-orange-600" />
              ডিরেক্ট নগদ পেমেন্ট লিংক (ঐচ্ছিক)
            </label>
            <input
              type="url"
              value={c.nagadPaymentLink || ''}
              onChange={(e) => patchContact({ nagadPaymentLink: e.target.value })}
              placeholder="https://..."
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
        </section>

        {/* Rocket */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <span className="w-7 h-7 rounded-lg bg-purple-50 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">রকেট (Rocket / DBBL)</h3>
              <p className="text-[11px] text-slate-500">নম্বর ও সাধারণ পেমেন্ট লিংক</p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">রকেট নম্বর (চেক ডিজিটসহ)</label>
            <input
              type="text"
              value={c.rocketMerchant || ''}
              onChange={(e) => patchContact({ rocketMerchant: e.target.value })}
              placeholder="01XXXXXXXXX-X"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">অ্যাকাউন্টের ধরন</label>
            <select
              value={c.rocketType || 'পার্সোনাল / মার্চেন্ট'}
              onChange={(e) => patchContact({ rocketType: e.target.value })}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
            >
              <option value="পার্সোনাল / মার্চেন্ট">পার্সোনাল / মার্চেন্ট</option>
              {MFS_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1">
              <ExternalLink className="w-3 h-3 text-[#0B5D38]" />
              সাধারণ সরাসরি পেমেন্ট লিংক (ঐচ্ছিক)
            </label>
            <input
              type="url"
              value={c.directPaymentLink || ''}
              onChange={(e) => patchContact({ directPaymentLink: e.target.value })}
              placeholder="https://..."
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
        </section>
      </div>

      {/* 2. Bank Transfer Details */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">ব্যাংক অ্যাকাউন্ট তথ্য (NPSB / BEFTN / iBanking)</h3>
            <p className="text-[11px] text-slate-500">সদস্যদের প্রোফাইলে কপি-সহ পুরো ব্যাংকের তথ্য দেখাবে</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">ব্যাংকের নাম</label>
            <input
              type="text"
              value={c.bankName || ''}
              onChange={(e) => patchContact({ bankName: e.target.value })}
              placeholder="যেমন: সোনালী ব্যাংক / সিটি ব্যাংক / ইসলামী ব্যাংক"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">শাখার নাম</label>
            <input
              type="text"
              value={c.bankBranch || ''}
              onChange={(e) => patchContact({ bankBranch: e.target.value })}
              placeholder="যেমন: বন্দর শাখা, নারায়ণগঞ্জ"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">অ্যাকাউন্ট হোল্ডারের নাম</label>
            <input
              type="text"
              value={c.bankAccountName || ''}
              onChange={(e) => patchContact({ bankAccountName: e.target.value })}
              placeholder="সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">হিসাব / অ্যাকাউন্ট নম্বর</label>
            <input
              type="text"
              value={c.bankAccountNumber || ''}
              onChange={(e) => patchContact({ bankAccountNumber: e.target.value })}
              placeholder="4401201029384"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">রাউটিং নম্বর (ঐচ্ছিক)</label>
            <input
              type="text"
              value={c.bankRoutingNumber || ''}
              onChange={(e) => patchContact({ bankRoutingNumber: e.target.value })}
              placeholder="যেমন: 200670435"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1">
              <ExternalLink className="w-3 h-3 text-sky-700" />
              ব্যাংক পেমেন্ট / iBanking লিংক (ঐচ্ছিক)
            </label>
            <input
              type="url"
              value={c.bankPaymentLink || ''}
              onChange={(e) => patchContact({ bankPaymentLink: e.target.value })}
              placeholder="https://..."
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </section>

      {/* 3. Bangla QR + Live Preview */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B5D38] flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">বাংলা কিউআর (Bangla QR) ও সদস্য নির্দেশনা</h3>
            <p className="text-[11px] text-slate-500">আপনার ব্যাংক/বিকাশ/নগদ থেকে পাওয়া আসল Bangla QR ছবি আপলোড করুন</p>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">বাংলা QR মার্চেন্ট আইডি</label>
              <input
                type="text"
                value={c.banglaQrMerchant || ''}
                onChange={(e) => patchContact({ banglaQrMerchant: e.target.value })}
                placeholder="SURJODOY-BD-1400"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">অফিসিয়াল বাংলা QR ছবি আপলোড</label>
              <div className="flex gap-2">
                <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" />
                  {c.banglaQrImageUrl ? 'QR ছবি পরিবর্তন করুন' : 'QR ছবি আপলোড করুন'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      onUploadQrImage(f, (dataUrl) => patchContact({ banglaQrImageUrl: dataUrl }));
                    }}
                  />
                </label>
                {c.banglaQrImageUrl && (
                  <button
                    type="button"
                    onClick={() => patchContact({ banglaQrImageUrl: '' })}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    সরান
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">বাংলা QR নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                value={c.banglaQrNote || ''}
                onChange={(e) => patchContact({ banglaQrNote: e.target.value })}
                placeholder="যেমন: সিটি ব্যাংক / বিকাশ মার্চেন্ট বাংলা QR"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                গ্রাহকের জন্য সাধারণ পেমেন্ট নির্দেশনা (ঐচ্ছিক)
              </label>
              <textarea
                rows={2}
                value={c.paymentInstruction || ''}
                onChange={(e) => patchContact({ paymentInstruction: e.target.value })}
                placeholder="যেমন: কিস্তি পাঠানোর সময় রেফারেন্সে অবশ্যই আপনার সদস্য আইডি (SMP-XX) লিখবেন।"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg resize-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500">গ্রাহক প্রোফাইলে যেমন দেখাবে (প্রিভিউ)</div>
            <BanglaQrCard
              merchantId={c.banglaQrMerchant || 'SURJODOY-BD-1400'}
              customQrImageUrl={c.banglaQrImageUrl}
              note={c.banglaQrNote}
            />
          </div>
        </div>
      </section>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSave()}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? 'সংরক্ষণ হচ্ছে...' : 'পেমেন্ট সেটআপ সেভ করুন'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSaveAndBroadcast()}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-red-800 bg-red-50 hover:bg-red-100 border border-red-300 rounded-lg disabled:opacity-60"
        >
          <Radio className="w-4 h-4" />
          সেভ করে সব ডিভাইসে আপডেট নোটিশ পাঠান
        </button>
      </div>
    </div>
  );
}
