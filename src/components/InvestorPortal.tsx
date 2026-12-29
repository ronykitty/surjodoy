import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Camera,
  CheckCircle2,
  LayoutDashboard,
  LogOut,
  Mail,
  Phone,
  Printer,
  Save,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatBDT, formatBanglaDate, toBanglaDigits } from '../lib/bijoy';
import { compressImageToDataUrl } from '../lib/imageUpload';
import { BD_PHONE_ERROR_BN, isValidBdPhone, normalizeBdPhone } from '../lib/phone';
import { AuthUser, InvestorRecord, InvestorTransaction } from '../types';
import { AvatarImg } from './AvatarImg';
import { DATA_CHANGED_EVENT } from './LiveUpdateManager';
import { SurjodoyAutoSeal } from './OfficialSeal';

interface InvestorFundSummary {
  totalPoolCapital: number;
  totalDisbursed: number;
  totalCollected: number;
  totalLoanProfit?: number;
  closedLoansProfit?: number;
  activeLoansProfit?: number;
  otherIncomeTotal?: number;
  otherExpenseTotal?: number;
  totalShareSum?: number;
  investorCount?: number;
  projectedFullPool?: number;
  projectedShareProfit?: number;
  activeLoansCount?: number;
  closedLoansCount?: number;
  totalMembers?: number;
}

interface InvestorPortalProps {
  authToken: string;
  authUser: AuthUser;
  onLogout: () => void;
  onBackHome: () => void;
  onOpenDashboardView?: () => void;
  onUserUpdated?: (patch: Partial<AuthUser>) => void;
}

export function InvestorPortal({
  authToken,
  authUser,
  onLogout,
  onBackHome,
  onOpenDashboardView,
  onUserUpdated,
}: InvestorPortalProps) {
  const [investor, setInvestor] = useState<InvestorRecord | null>(null);
  const [transactions, setTransactions] = useState<InvestorTransaction[]>([]);
  const [fundSummary, setFundSummary] = useState<InvestorFundSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Editable personal profile fields (never capital/share/profit)
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/investor/dashboard', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        if (!silent) setError(data.error || 'তথ্য লোড করা যায়নি।');
      } else {
        setInvestor(data.investor);
        setTransactions(data.transactions || []);
        setFundSummary(data.fundSummary || null);
        if (!silent) {
          setEmail(data.investor.email || '');
          setPhone(data.investor.phone || '');
          setPhotoUrl(data.investor.photo_url || '');
        }
      }
    } catch {
      if (!silent) setError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [authToken]);

  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;
  useEffect(() => {
    const onDataChanged = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadDataRef.current(true);
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setSavedMsg('');
    const trimmedPhone = phone.trim();
    if (trimmedPhone && !isValidBdPhone(trimmedPhone)) {
      setProfileError(BD_PHONE_ERROR_BN);
      return;
    }
    const normalizedPhone = trimmedPhone ? normalizeBdPhone(trimmedPhone) : '';
    setSaving(true);
    try {
      const res = await fetch('/api/member/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ email: email.trim(), phone: normalizedPhone, photoUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProfileError(data.error || 'প্রোফাইল তথ্য সংরক্ষণ করা যায়নি।');
      } else {
        setPhone(normalizedPhone);
        setSavedMsg('আপনার ব্যক্তিগত তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।');
        onUserUpdated?.({ email: email.trim(), phone: normalizedPhone, photoUrl });
        loadData(true);
        setTimeout(() => setSavedMsg(''), 3500);
      }
    } catch {
      setProfileError('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setProfileError('');
    setSavedMsg('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoUrl(compressed);
      const res = await fetch('/api/member/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ photoUrl: compressed }),
      });
      if (res.ok) {
        setSavedMsg('প্রোফাইল ছবি আপলোড ও সংরক্ষণ হয়েছে।');
        onUserUpdated?.({ photoUrl: compressed });
        loadData(true);
        setTimeout(() => setSavedMsg(''), 3500);
      } else {
        setProfileError('ছবি সংরক্ষণ করা যায়নি।');
      }
    } catch {
      setProfileError('ছবি আপলোড করা যায়নি।');
    }
  };

  const canSwitchDashboard = Boolean(
    onOpenDashboardView && ['investor', 'admin', 'superadmin'].includes(authUser.role)
  );

  const txTotals = transactions.reduce(
    (acc, tx) => {
      const amt = Number(tx.amount || 0);
      if (tx.tx_type === 'savings') acc.savings += amt;
      else if (tx.tx_type === 'deposit') acc.deposit += amt;
      else if (tx.tx_type === 'profit') acc.profit += amt;
      else if (tx.tx_type === 'withdrawal') acc.withdrawal += amt;
      return acc;
    },
    { savings: 0, deposit: 0, profit: 0, withdrawal: 0 }
  );

  const currentCombinedTotal = investor
    ? Number(investor.invested_amount || 0) + Number(investor.total_profit_earned || 0)
    : 0;
  const projectedShareProfit =
    fundSummary?.projectedShareProfit !== undefined ? Number(fundSummary.projectedShareProfit) : null;
  const projectedCombinedTotal =
    investor && projectedShareProfit !== null
      ? Number(investor.invested_amount || 0) + projectedShareProfit
      : null;
  const netReceivableProfit = investor
    ? Math.max(0, Number(investor.total_profit_earned || 0) - Number(investor.profit_withdrawn || 0))
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 min-h-16 py-2.5 sm:py-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/app-icon-favicon_77865b28.svg"
            alt="সূর্যোদয়"
            className="w-8 h-8 rounded-lg object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-base text-slate-900 truncate">
              বিনিয়োগকারী প্রোফাইল — {authUser.fullName}
            </div>
            <div className="text-[11px] text-slate-500 hidden sm:block">
              সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প · ব্যক্তিগত পোর্টাল
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canSwitchDashboard && (
            <button
              type="button"
              onClick={onOpenDashboardView}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap shadow-xs"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              ড্যাশবোর্ড ভিউ
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0B5D38] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">A4 প্রিন্ট</span>
            <span className="sm:hidden">প্রিন্ট</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            মূল পাতা
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">লগআউট</span>
          </button>
        </div>
      </header>

      <main id="print-surface" className="print-a4 max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">তথ্য লোড হচ্ছে...</div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>
        ) : investor ? (
          <>
            {/* Executive Hero Profile Card */}
            <section className="relative overflow-hidden bg-gradient-to-br from-[#064B32] via-[#0B5D38] to-[#0E7446] text-white rounded-2xl p-6 sm:p-8 shadow-sm">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-white/5"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 left-12 w-72 h-72 rounded-full bg-amber-300/10"
              />
              <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <div className="relative shrink-0 self-start">
                    <div className="rounded-2xl p-1 bg-white/20 backdrop-blur-xs">
                      <AvatarImg
                        src={photoUrl || investor.photo_url}
                        name={investor.full_name}
                        sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                      />
                    </div>
                    <label
                      className="no-print absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-900 flex items-center justify-center shadow-md cursor-pointer border-2 border-white"
                      title="ছবি আপলোড বা পরিবর্তন করুন"
                    >
                      <Camera className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileChange(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100 font-mono">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white/15 font-sans font-semibold text-white">
                        <BadgeCheck className="w-3.5 h-3.5 text-amber-300" />
                        উদ্যোক্তা · {investor.investor_code}
                      </span>
                      <span>@{investor.username}</span>
                      <span className="font-sans">· যোগদান: {formatBanglaDate(investor.joined_at)}</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      {investor.full_name}
                    </h1>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-50">
                      <span className="font-semibold">
                        অংশীদারিত্ব:{' '}
                        <strong className="font-num tabular-nums text-amber-300 text-sm">
                          {toBanglaDigits(investor.share_percent)}%
                        </strong>
                      </span>
                      {investor.father_name && <span>পিতা: {investor.father_name}</span>}
                      {investor.nid && (
                        <span className="font-mono">NID: {toBanglaDigits(investor.nid)}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100/90 pt-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" />
                        {investor.phone ? toBanglaDigits(investor.phone) : 'মোবাইল যুক্ত হয়নি'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5" />
                        {investor.email || 'ইমেইল যুক্ত হয়নি'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-start md:items-end gap-3 shrink-0">
                  <div className="bg-white/95 rounded-xl px-3 py-2 flex items-center gap-3 shadow-sm">
                    <SurjodoyAutoSeal refCode={investor.investor_code} size="sm" />
                    <img
                      src="/assets/aistudio/logo-horizontal-color_0a22b5ab.svg"
                      alt="সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প"
                      className="h-9 object-contain"
                    />
                  </div>
                  {!(photoUrl || investor.photo_url) && (
                    <label className="no-print inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-900 bg-amber-300 hover:bg-amber-200 rounded-lg px-3 py-1.5 cursor-pointer shadow-xs">
                      <Camera className="w-3.5 h-3.5" />
                      ছবি যুক্ত করুন
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileChange(e.target.files?.[0])}
                      />
                    </label>
                  )}
                </div>
              </div>
            </section>

            {/* Primary 4-KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs">
                <div className="text-xs font-medium text-slate-500">মোট পুঁজি ও সঞ্চয়</div>
                <div className="text-xl sm:text-2xl font-extrabold font-num tabular-nums text-slate-900 mt-1.5">
                  {formatBDT(investor.invested_amount)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-num tabular-nums">
                  মূলধন {formatBDT(investor.initial_capital || 0)} + সঞ্চয়{' '}
                  {formatBDT(investor.monthly_savings || 0)}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs">
                <div className="text-xs font-medium text-slate-500">অর্জিত আনুপাতিক মুনাফা</div>
                <div className="text-xl sm:text-2xl font-extrabold font-num tabular-nums text-[#0B5D38] mt-1.5">
                  {formatBDT(investor.total_profit_earned)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  সমাপ্ত ঋণ থেকে নিশ্চিত অংশ
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs">
                <div className="text-xs font-medium text-slate-500">উত্তোলিত লভ্যাংশ</div>
                <div className="text-xl sm:text-2xl font-extrabold font-num tabular-nums text-slate-700 mt-1.5">
                  {formatBDT(investor.profit_withdrawn)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">ইতিপূর্বে গ্রহণকৃত মুনাফা</div>
              </div>

              <div className="bg-white border border-amber-200 rounded-xl p-4 sm:p-5 shadow-xs bg-gradient-to-br from-white to-amber-50/40">
                <div className="text-xs font-medium text-amber-900">নিট প্রাপ্য লভ্যাংশ</div>
                <div className="text-xl sm:text-2xl font-extrabold font-num tabular-nums text-[#F58220] mt-1.5">
                  {formatBDT(netReceivableProfit)}
                </div>
                <div className="text-[11px] text-amber-800/80 mt-1">বকেয়া মুনাফার হিসাব</div>
              </div>
            </section>

            {/* Combined Capital + Profit Equity Highlight Card */}
            <section className="bg-white border-2 border-emerald-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[#0B5D38]" />
                  <h2 className="text-base font-bold text-slate-900">
                    পুঁজি ও মুনাফার সমন্বিত হিসাব ({toBanglaDigits(investor.share_percent)}% শেয়ার)
                  </h2>
                </div>
                <span className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">
                  আসল পুঁজি + শুধু মুনাফা আলাদাভাবে দেখানো হয়েছে
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-1">
                  <div className="text-xs font-medium text-slate-600">
                    বর্তমান মোট (পুঁজি + অর্জিত মুনাফা)
                  </div>
                  <div className="text-2xl font-extrabold font-num tabular-nums text-slate-900">
                    {formatBDT(currentCombinedTotal)}
                  </div>
                  <div className="text-[11px] text-slate-500 font-num tabular-nums">
                    পুঁজি {formatBDT(investor.invested_amount)} + অর্জিত মুনাফা{' '}
                    {formatBDT(investor.total_profit_earned)}
                  </div>
                </div>

                {projectedShareProfit !== null && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1">
                    <div className="text-xs font-medium text-emerald-900">
                      সকল চলমান ঋণ শেষে সম্ভাব্য মোট প্রফিট
                    </div>
                    <div className="text-2xl font-extrabold font-num tabular-nums text-[#0B5D38]">
                      ~{formatBDT(projectedShareProfit)}
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      এটি শুধু লাভ / মুনাফা (আসল পুঁজি ছাড়া)
                    </div>
                  </div>
                )}

                {projectedCombinedTotal !== null && (
                  <div className="rounded-xl border-2 border-[#0B5D38]/30 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 p-4 space-y-1">
                    <div className="text-xs font-bold text-emerald-950">
                      সব ঋণ শেষে সম্ভাব্য সর্বমোট (পুঁজি + প্রফিট)
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold font-num tabular-nums text-[#0B5D38]">
                      ~{formatBDT(projectedCombinedTotal)}
                    </div>
                    <div className="text-[11px] text-emerald-900 font-num tabular-nums">
                      পুঁজি {formatBDT(investor.invested_amount)} + সম্ভাব্য প্রফিট ~
                      {formatBDT(projectedShareProfit || 0)}
                    </div>
                  </div>
                )}
              </div>

              {fundSummary && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">প্রকল্পের মোট পুঁজি তহবিল</div>
                    <strong className="font-num tabular-nums text-slate-900 text-sm">
                      {formatBDT(fundSummary.totalPoolCapital)}
                    </strong>
                  </div>
                  <div>
                    <div className="text-slate-500">মাঠে মোট বিতরণকৃত ঋণ</div>
                    <strong className="font-num tabular-nums text-slate-900 text-sm">
                      {formatBDT(fundSummary.totalDisbursed)}
                    </strong>
                  </div>
                  <div>
                    <div className="text-slate-500">মোট কিস্তি আদায়</div>
                    <strong className="font-num tabular-nums text-[#0B5D38] text-sm">
                      {formatBDT(fundSummary.totalCollected)}
                    </strong>
                  </div>
                  <div>
                    <div className="text-slate-500">পরিচালিত কিস্তি ফাইল</div>
                    <strong className="font-num tabular-nums text-slate-900 text-sm">
                      {toBanglaDigits(investor.operatedLoansCount || 0)}টি
                    </strong>
                    <div className="text-[11px] text-slate-500">
                      সম্পন্ন {toBanglaDigits(investor.operatedCompletedCount || 0)} · চলমান{' '}
                      {toBanglaDigits(investor.operatedActiveCount || 0)}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Quick Explanation Note */}
            <div className="bg-gradient-to-r from-emerald-50/80 via-white to-amber-50/50 border border-emerald-200 rounded-xl p-4 text-xs text-slate-700 leading-relaxed space-y-1">
              <div className="font-bold text-[#0B5D38] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 shrink-0" />
                হিসাব বোঝার নোট: মোট কিস্তি লাখ লাখ টাকা হলেও মুনাফা কম দেখায় কেন?
              </div>
              <p>
                প্রকল্পের মূল পুঁজি ঘূর্ণায়মান—কিস্তির টাকা ফেরত এলেই নতুন ঋণ দেওয়া হয়। প্রতিটি কিস্তির{' '}
                <strong>~৮৩.৩% অংশ আপনার মূল আসল টাকা ফেরত</strong> এবং <strong>~১৬.৭%</strong> হলো সার্ভিস
                চার্জের মুনাফা। চলমান ঋণের মুনাফা মাঠে বকেয়ার ভেতরে থাকে—ঋণ সম্পূর্ণ পরিশোধ হয়ে শেষ হলেই তা স্থায়ী
                বণ্টনযোগ্য মুনাফায় যুক্ত হয়।
              </p>
            </div>

            {/* Personal Profile Edit Form */}
            <form
              onSubmit={handleSaveProfile}
              className="no-print bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    ব্যক্তিগত যোগাযোগের তথ্য ও প্রোফাইল ছবি হালনাগাদ
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    শুধু আপনার মোবাইল নম্বর, ইমেইল ও ছবি পরিবর্তন করা যাবে; পুঁজি বা শেয়ারের হিসাব অ্যাডমিন কর্তৃক সংরক্ষিত।
                  </p>
                </div>
                {canSwitchDashboard && (
                  <button
                    type="button"
                    onClick={onOpenDashboardView}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    সম্পূর্ণ ড্যাশবোর্ড দেখুন
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    মোবাইল নম্বর (১১ ডিজিট)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (profileError) setProfileError('');
                    }}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/30 focus:border-[#0B5D38]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ইমেইল ঠিকানা</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="investor@example.com"
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/30 focus:border-[#0B5D38]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">প্রোফাইল ছবি আপলোড</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileChange(e.target.files?.[0])}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-[#0B5D38] file:font-semibold hover:file:bg-emerald-100"
                  />
                </div>
              </div>

              {profileError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium">
                  {profileError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
                </button>
                {savedMsg && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D38]">
                    <CheckCircle2 className="w-4 h-4" />
                    {savedMsg}
                  </span>
                )}
              </div>
            </form>

            {/* Transactions History */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#0B5D38]" />
                  <h2 className="text-base font-bold text-slate-900">
                    বিনিয়োগ ও লভ্যাংশ বিবরণী ({toBanglaDigits(transactions.length)}টি লেনদেন)
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-num tabular-nums text-slate-600">
                  <span>মূলধন জমা: <strong className="text-slate-900">{formatBDT(txTotals.deposit)}</strong></span>
                  <span>সঞ্চয় জমা: <strong className="text-[#0B5D38]">{formatBDT(txTotals.savings)}</strong></span>
                  {txTotals.profit > 0 && (
                    <span>লভ্যাংশ বণ্টন: <strong className="text-[#0B5D38]">{formatBDT(txTotals.profit)}</strong></span>
                  )}
                  {txTotals.withdrawal > 0 && (
                    <span>উত্তোলন: <strong className="text-red-700">{formatBDT(txTotals.withdrawal)}</strong></span>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3 font-semibold">তারিখ</th>
                      <th className="px-5 py-3 font-semibold">লেনদেনের ধরন</th>
                      <th className="px-5 py-3 font-semibold">বিবরণ</th>
                      <th className="px-5 py-3 font-semibold text-right">পরিমাণ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {transactions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-slate-500">
                          এখনো কোনো লেনদেন নথিভুক্ত হয়নি।
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => {
                        const badgeClass =
                          tx.tx_type === 'savings'
                            ? 'bg-emerald-50 text-[#0B5D38] border-emerald-200'
                            : tx.tx_type === 'deposit'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : tx.tx_type === 'profit'
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : 'bg-red-50 text-red-700 border-red-200';
                        const label =
                          tx.tx_type === 'savings'
                            ? 'মাসিক সঞ্চয় জমা'
                            : tx.tx_type === 'deposit'
                            ? 'মূলধন জমা'
                            : tx.tx_type === 'profit'
                            ? 'লভ্যাংশ বণ্টন'
                            : 'লভ্যাংশ উত্তোলন';
                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/80">
                            <td className="px-5 py-3 whitespace-nowrap">
                              {formatBanglaDate(tx.tx_date)}
                            </td>
                            <td className="px-5 py-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badgeClass}`}
                              >
                                {label}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-slate-600">{tx.note || '—'}</td>
                            <td className="px-5 py-3 text-right font-num tabular-nums font-bold text-slate-900 whitespace-nowrap">
                              {formatBDT(tx.amount)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <span>সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প · বন্দর, নারায়ণগঞ্জ-১৪০০</span>
              <span>স্বয়ংক্রিয় বিনিয়োগকারী হিসাব বিবরণী</span>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}
