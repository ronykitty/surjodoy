import { useState } from 'react';
import { BookOpen, Download, KeyRound, RotateCcw, Save } from 'lucide-react';
import type { PaymentChannelConfig } from '../hooks/useMicrocreditStore';

interface GuideReadmeViewProps {
  isAdmin: boolean;
  adminPin: string;
  onUpdateAdminPin: (nextPin: string) => void;
  paymentConfig: PaymentChannelConfig;
  onUpdatePaymentConfig: (next: PaymentChannelConfig) => void;
  onExportBackup: () => void;
  onResetToSeed: () => void;
}

export function GuideReadmeView({
  isAdmin,
  adminPin,
  onUpdateAdminPin,
  paymentConfig,
  onUpdatePaymentConfig,
  onExportBackup,
  onResetToSeed,
}: GuideReadmeViewProps) {
  const [form, setForm] = useState(paymentConfig);
  const [savedMsg, setSavedMsg] = useState(false);
  const [pinInput, setPinInput] = useState(adminPin);
  const [pinSavedMsg, setPinSavedMsg] = useState(false);

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdatePaymentConfig(form);
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 2000);
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) return;
    onUpdateAdminPin(pinInput.trim());
    setPinSavedMsg(true);
    setTimeout(() => setPinSavedMsg(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2.5 text-teal-800">
          <BookOpen className="h-5 w-5" />
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — ব্যবহার নির্দেশিকা ও তথ্যসূত্র (README)
          </h1>
        </div>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          এই অ্যাপ্লিকেশনটি এক্সেল শিটের চূড়ান্ত পিডিএফ রেকর্ড (<span className="font-mono">SMP-01</span> থেকে{' '}
          <span className="font-mono">SMP-162</span> পর্যন্ত ১৬২টি ঋণ, ৫ জন উদ্যোক্তার মূলধন ও ২২ মাসের
          সঞ্চয়, ১৩৮টি অন্যান্য আয় এবং ১৪৫টি অন্যান্য ব্যয়) হুবহু যাচাই করে তৈরি করা হয়েছে।
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">
              ১. গ্রাহক ওয়েবসাইট বনাম অ্যাডমিন প্যানেল
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              ওয়েবসাইটে প্রবেশ করলে শুরুতে সবার জন্য উন্মুক্ত <strong>গ্রাহক পোর্টাল (ফ্রন্ট পেজ)</strong>{' '}
              খুলবে। সেখানে গ্রাহকেরা কিস্তি ট্র্যাকিং, বাংলা QR পেমেন্ট ও নিয়মাবলি দেখতে পারবেন।
              উপরের <strong>অ্যাডমিন লগইন</strong> বাটন দিয়ে পিন কোড দিয়ে ড্যাশবোর্ড ও হিসাব ব্যবস্থাপনায়
              প্রবেশ করা যাবে।
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">
              ২. উদ্যোক্তা ও অপারেটর মার্কিং
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              প্রতিটি ঋণে কে কিস্তি অপারেট বা সংগ্রহ করছেন তা স্পষ্টভাবে চিহ্নিত রয়েছে (ফয়সাল,
              নোমান, তাজুল, ইকবাল, মিকাইল, সাইদুল বা প্রকল্প সরাসরি)। উদ্যোক্তা প্রোফাইলে কার অধীনে
              কতটি ঋণ <strong>সম্পন্ন</strong> এবং কতটি <strong>চলমান</strong> তা দেখা যায়।
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">
              ৩. আনুপাতিক মুনাফা হিসাবের ব্যাখ্যা
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              প্রত্যেক উদ্যোক্তার মোট মূলধন = <strong>প্রাথমিক মূলধন + মোট মাসিক সঞ্চয়</strong>।
              মোট তহবিল মূলধন ১৩,৬১,০০০ টাকায় তাঁর শতকরা অংশীদারিত্ব অনুযায়ী মুনাফা বণ্টিত হয়।
              বাস্তবতা বজায় রাখতে "আদায়কৃত অর্জিত মুনাফা", "সম্পন্ন ঋণের মুনাফা" ও "প্রত্যাশিত মোট
              মুনাফা"—এই তিনটি স্পষ্ট ভিউ দেওয়া হয়েছে।
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">
              ৪. অনলাইন পেমেন্ট ও সম্পন্ন স্ট্যাটাস
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              যেকোনো ঋণের অবশিষ্ট টাকা ০ (শূন্য) হলে তা স্বয়ংক্রিয়ভাবে{' '}
              <strong className="text-emerald-700">সম্পন্ন · Successful</strong> হিসেবে চিহ্নিত
              হয়। গ্রাহক পোর্টালে থাকা ডাইনামিক বাংলা QR কোড স্ক্যান করে বিকাশ, নগদ বা রকেটে
              রেফারেন্সসহ কিস্তি পাঠানো যাবে।
            </p>
          </div>
        </div>
      </div>

      {/* Admin Payment Numbers, PIN & Backup Settings */}
      {isAdmin && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <form
            onSubmit={handleSavePayment}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">
                অনলাইন পেমেন্ট (QR) নম্বর সেটিংস
              </h2>
              <p className="text-xs text-slate-500">
                গ্রাহক পোর্টালের QR কোডে যে বিকাশ, নগদ ও রকেট নম্বর প্রদর্শিত হবে
              </p>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">হিসাবের নাম</label>
                <input
                  type="text"
                  value={form.accountTitle}
                  onChange={(e) => setForm({ ...form, accountTitle: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">বিকাশ নম্বর</label>
                  <input
                    type="text"
                    value={form.bkashNumber}
                    onChange={(e) => setForm({ ...form, bkashNumber: e.target.value })}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">নগদ নম্বর</label>
                  <input
                    type="text"
                    value={form.nagadNumber}
                    onChange={(e) => setForm({ ...form, nagadNumber: e.target.value })}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">রকেট নম্বর</label>
                  <input
                    type="text"
                    value={form.rocketNumber}
                    onChange={(e) => setForm({ ...form, rocketNumber: e.target.value })}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 px-3 font-mono text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-700">
                {savedMsg ? 'পেমেন্ট নম্বর সংরক্ষিত হয়েছে।' : ''}
              </span>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Save className="h-4 w-4" />
                নম্বর সংরক্ষণ করুন
              </button>
            </div>
          </form>

          <div className="space-y-4">
            <form
              onSubmit={handleSavePin}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-teal-700" />
                <h2 className="text-base font-bold text-slate-900">অ্যাডমিন পিন কোড পরিবর্তন</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  minLength={4}
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="min-h-[40px] w-40 rounded-lg border border-slate-200 px-3 font-mono text-sm"
                  placeholder="কমপক্ষে ৪ সংখ্যা"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  পিন আপডেট করুন
                </button>
                {pinSavedMsg && (
                  <span className="text-xs font-medium text-emerald-700">পিন পরিবর্তন হয়েছে।</span>
                )}
              </div>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  ডেটা ব্যাকআপ ও রিসেট ব্যবস্থাপনা
                </h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  চাইলে সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড করতে পারেন অথবা মূল পিডিএফের যাচাইকৃত তথ্যে
                  ফিরে যেতে পারেন।
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-teal-700" />
                  ব্যাকআপ ডাউনলোড (JSON)
                </button>
                <button
                  type="button"
                  onClick={onResetToSeed}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  মূল পিডিএফ ডেটায় রিসেট
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
