import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  KeyRound,
  LogOut,
  Phone,
  Printer,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatBDT, formatBanglaDate, toBanglaDigits } from '../lib/bijoy';
import { compressImageToDataUrl } from '../lib/imageUpload';
import { getNextDueCountdown } from '../lib/installmentReminder';
import { BD_PHONE_ERROR_BN, getCallableBdPhone, isValidBdPhone, normalizeBdPhone } from '../lib/phone';
import {
  AuthUser,
  InstallmentRecord,
  LoanRecord,
  MemberRecord,
  PaymentRequestRecord,
  SiteContent,
} from '../types';
import { CLIENT_DEFAULT_SITE_CONTENT } from '../lib/defaultSiteContent';
import { isPlaceholderPayNumber, sanitizePaymentUrl } from '../lib/paymentLinks';
import { AvatarImg } from './AvatarImg';
import { BanglaQrCard } from './BanglaQrCard';
import { DATA_CHANGED_EVENT } from './LiveUpdateManager';
import { LoanClearanceModal } from './LoanClearanceModal';
import { PaidDueSeal, SurjodoyAutoSeal } from './OfficialSeal';
import { PrintModal, PrintableReceiptData } from './PrintModal';
import { QrCodeImg, downloadMemberQrPng } from './QrCodeImg';

interface MemberPortalProps {
  authToken: string;
  authUser: AuthUser;
  onLogout: () => void;
  onBackHome: () => void;
  onUserUpdated?: (patch: Partial<AuthUser>) => void;
}

interface MemberDashboardData {
  member: MemberRecord | null;
  loans: LoanRecord[];
  installments: InstallmentRecord[];
  paymentRequests: PaymentRequestRecord[];
  summary?: {
    loanCount: number;
    activeCount: number;
    closedCount: number;
    overdueCount: number;
    totalPrincipal: number;
    totalPayable: number;
    totalPaid: number;
    totalDue: number;
  };
}

export function MemberPortal({
  authToken,
  authUser,
  onLogout,
  onBackHome,
  onUserUpdated,
}: MemberPortalProps) {
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [siteContent, setSiteContent] = useState<SiteContent>(CLIENT_DEFAULT_SITE_CONTENT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loanFilter, setLoanFilter] = useState<'all' | number>('all');

  // Editable Profile State
  const [profileForm, setProfileForm] = useState({
    email: '',
    phone: '',
    address: '',
    occupation: '',
    photoUrl: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Password Change State
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState('');

  // Online Payment Modal
  const [payLoan, setPayLoan] = useState<LoanRecord | null>(null);
  const [payMethod, setPayMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'bank' | 'bangla_qr'>('bkash');
  const [payAmount, setPayAmount] = useState('');
  const [paySenderPhone, setPaySenderPhone] = useState('');
  const [payTrxId, setPayTrxId] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payReply, setPayReply] = useState<{ ok: boolean; text: string } | null>(null);

  // Print & NOC Clearance Modals
  const [printData, setPrintData] = useState<PrintableReceiptData | null>(null);
  const [nocLoan, setNocLoan] = useState<LoanRecord | null>(null);
  const [copiedPayKey, setCopiedPayKey] = useState('');

  useEffect(() => {
    if (!payLoan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !printData) setPayLoan(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [payLoan, printData]);

  const memberCacheKey = `surjodoy_member_cache_v1:${authUser.id}`;

  const applyDashboardPayload = (json: MemberDashboardData) => {
    setData(json);
    if (json.member) {
      setProfileForm({
        email: json.member.email || '',
        phone: json.member.phone || '',
        address: json.member.address || '',
        occupation: json.member.occupation || '',
        photoUrl: json.member.photo_url || '',
      });
      setPaySenderPhone(json.member.phone || '');
    }
  };

  const loadDashboard = async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError('');
    try {
      const dashPromise = fetch('/api/member/dashboard', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      }).then(async (dashRes) => {
        const json = await dashRes.json();
        if (!dashRes.ok) {
          if (!silent) setError(json.error || 'গ্রাহকের তথ্য লোড করা যায়নি।');
          if (dashRes.status === 401 || dashRes.status === 403) {
            try {
              localStorage.removeItem(memberCacheKey);
            } catch {
              // ignore
            }
          }
        } else {
          applyDashboardPayload(json);
          try {
            const compact = json.member
              ? {
                  ...json,
                  member: {
                    ...json.member,
                    photo_url:
                      json.member.photo_url?.startsWith('data:') && json.member.photo_url.length > 2048
                        ? ''
                        : json.member.photo_url,
                  },
                }
              : json;
            localStorage.setItem(memberCacheKey, JSON.stringify(compact));
          } catch {
            // ignore quota errors
          }
        }
      });

      const cmsPromise = fetch('/api/public/site-content', { cache: 'no-store' }).then(async (cmsRes) => {
        if (cmsRes.ok) {
          const cms = await cmsRes.json();
          if (cms?.siteTitle) setSiteContent(cms);
        }
      });

      await Promise.allSettled([dashPromise, cmsPromise]);
    } catch {
      if (!silent) setError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let hasCached = false;
    try {
      const raw = localStorage.getItem(memberCacheKey);
      if (raw) {
        const cached = JSON.parse(raw) as MemberDashboardData;
        if (cached && cached.member) {
          applyDashboardPayload(cached);
          setLoading(false);
          hasCached = true;
        }
      }
    } catch {
      // ignore corrupted cache
    }
    loadDashboard(hasCached);
  }, [authToken, memberCacheKey]);

  const loadDashboardRef = useRef(loadDashboard);
  loadDashboardRef.current = loadDashboard;
  useEffect(() => {
    const onDataChanged = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadDashboardRef.current(true);
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, []);

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setProfileForm((prev) => ({ ...prev, photoUrl: compressed }));
      // Immediately persist uploaded photo
      const res = await fetch('/api/member/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ photoUrl: compressed }),
      });
      if (res.ok) {
        setProfileMsg('প্রোফাইল ছবি সফলভাবে আপলোড ও সংরক্ষিত হয়েছে।');
        onUserUpdated?.({ photoUrl: compressed });
        loadDashboard();
        setTimeout(() => setProfileMsg(''), 3500);
      }
    } catch {
      setProfileMsg('ছবি আপলোড করা যায়নি। অনুগ্রহ করে অন্য ছবি চেষ্টা করুন।');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPhone = profileForm.phone.trim();
    if (trimmedPhone && !isValidBdPhone(trimmedPhone)) {
      setProfileMsg(BD_PHONE_ERROR_BN);
      return;
    }
    const normalizedPhone = trimmedPhone ? normalizeBdPhone(trimmedPhone) : '';
    setSavingProfile(true);
    setProfileMsg('');
    try {
      const res = await fetch('/api/member/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ ...profileForm, phone: normalizedPhone }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setProfileForm((prev) => ({ ...prev, phone: normalizedPhone }));
        setProfileMsg('আপনার প্রোফাইল তথ্য সংরক্ষণ করা হয়েছে।');
        onUserUpdated?.({ photoUrl: json.photoUrl || profileForm.photoUrl });
        loadDashboard();
        setTimeout(() => setProfileMsg(''), 3500);
      } else {
        setProfileMsg(json.error || 'তথ্য সংরক্ষণ করা যায়নি।');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(pwForm),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setPwForm({ currentPassword: '', newPassword: '' });
      setPwMsg(json.message || 'পাসওয়ার্ড পরিবর্তন সফল হয়েছে।');
    } else {
      setPwMsg(json.error || 'পাসওয়ার্ড পরিবর্তন ব্যর্থ হয়েছে।');
    }
  };

  const handleSubmitOnlinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payLoan || !data?.member) return;
    setPaySubmitting(true);
    setPayReply(null);
    try {
      const res = await fetch('/api/public/payment-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          memberId: data.member.id,
          loanId: payLoan.id,
          amount: Number(payAmount),
          method: payMethod,
          senderPhone: paySenderPhone,
          trxId: payTrxId,
          notes: payNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPayReply({ ok: false, text: json.error || 'পেমেন্ট পাঠানো যায়নি।' });
      } else {
        setPayReply({ ok: true, text: json.message });
        loadDashboard();
      }
    } catch {
      setPayReply({ ok: false, text: 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।' });
    } finally {
      setPaySubmitting(false);
    }
  };

  const member = data?.member;
  const loans = data?.loans || [];
  const installments = data?.installments || [];
  const paymentRequests = data?.paymentRequests || [];

  const totalPrincipal = data?.summary?.totalPrincipal ?? loans.reduce((s, l) => s + Number(l.principal_amount || 0), 0);
  const totalPayable = data?.summary?.totalPayable ?? loans.reduce((s, l) => s + Number(l.total_payable || 0), 0);
  const totalPaid = data?.summary?.totalPaid ?? loans.reduce((s, l) => s + Number(l.paid_amount || 0), 0);
  const totalDue = data?.summary?.totalDue ?? Math.max(0, totalPayable - totalPaid);

  const isRepeat = loans.length >= 2;
  const userTypeLabel =
    loans.some((l) => l.status === 'overdue')
      ? 'বকেয়া সতর্কতা'
      : isRepeat && loans.some((l) => l.status !== 'closed')
      ? `পুনরায় ঋণগ্রহীতা (${toBanglaDigits(loans.length)}টি)`
      : isRepeat
      ? `বিশ্বস্ত রিপিট গ্রাহক (${toBanglaDigits(loans.length)}টি)`
      : loans.length > 0 && loans.every((l) => l.status === 'closed')
      ? 'পরিশোধিত গ্রাহক'
      : 'নিয়মিত গ্রাহক';

  const filteredInstallments =
    loanFilter === 'all' ? installments : installments.filter((ins) => ins.loan_id === loanFilter);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 3-Zone Top Header */}
      <header className="no-print bg-white border-b border-slate-200 px-3 sm:px-6 min-h-16 py-2 sm:py-0 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/app-icon-favicon_77865b28.svg"
            alt="সূর্যোদয়"
            className="w-8 h-8 rounded-lg object-contain shrink-0"
          />
          <span className="font-bold text-sm sm:text-base text-slate-900 truncate">
            গ্রাহক প্রোফাইল — {member?.name || authUser.fullName}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {member && (
            <button
              type="button"
              onClick={() =>
                setPrintData({
                  member,
                  loan: loans[0],
                  allLoans: loans,
                  allInstallments: installments,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">পূর্ণাঙ্গ A4 পাসবুক প্রিন্ট</span>
              <span className="sm:hidden">পাসবুক</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            মূল পাতা
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            লগআউট
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {loading && !data ? (
          <div className="space-y-4 animate-pulse" aria-label="হিসাব লোড হচ্ছে">
            <div className="h-32 bg-white border border-slate-200 rounded-xl p-6" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="h-24 bg-white border border-slate-200 rounded-xl" />
              ))}
            </div>
            <div className="h-44 bg-white border border-slate-200 rounded-xl" />
          </div>
        ) : error ? (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>
        ) : !member ? (
          <div className="p-8 bg-white border border-slate-200 rounded-xl text-center space-y-2">
            <div className="text-base font-bold text-slate-900">গ্রাহকের প্রোফাইল তথ্য খুঁজে পাওয়া যায়নি</div>
            <p className="text-xs text-slate-600">
              অনুগ্রহ করে আপনার সদস্য নং ({authUser.username}) ও মোবাইল নম্বর যাচাই করে অফিসে যোগাযোগ করুন।
            </p>
          </div>
        ) : (
          <>
            {/* Customer A-to-Z Profile Hero Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="relative self-start">
                  <AvatarImg
                    src={profileForm.photoUrl || member.photo_url}
                    name={member.name}
                    sizeClass="w-20 h-20 text-2xl"
                  />
                  <label
                    className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0B5D38] hover:bg-[#074227] text-white flex items-center justify-center shadow-md cursor-pointer border-2 border-white"
                    title="প্রোফাইল ছবি আপলোড বা পরিবর্তন করুন"
                  >
                    <Camera className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-bold text-[#0B5D38]">{member.member_no}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700">{userTypeLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">যোগদান: {formatBanglaDate(member.joined_at)}</span>
                  </div>
                  <h1 className="text-2xl font-bold text-slate-900">{member.name}</h1>
                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                    {member.father_or_husband && <span>পিতা/স্বামী: {member.father_or_husband}</span>}
                    <span className="font-mono">মোবাইল: {toBanglaDigits(member.phone)}</span>
                    {member.nid && <span className="font-mono">NID: {toBanglaDigits(member.nid)}</span>}
                    <span>পেশা: {member.occupation || 'ব্যবসা'}</span>
                    <span>ঠিকানা: {member.address || 'বন্দর, নারায়ণগঞ্জ-১৪০০'}</span>
                  </div>
                  {!(profileForm.photoUrl || member.photo_url) && (
                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1 cursor-pointer hover:bg-amber-100">
                      <Camera className="w-3 h-3" />
                      প্রোফাইল ছবি যুক্ত নেই — আপনার ছবি আপলোড করুন
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 self-start lg:self-center">
                {loans.length > 0 && (
                  <PaidDueSeal status={totalDue <= 0 ? 'paid' : 'due'} dueAmount={totalDue} />
                )}
                <div className="flex flex-col items-center gap-1 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  <QrCodeImg
                    value={`${window.location.origin}/admin?qr=${encodeURIComponent(member.member_no)}`}
                    size={70}
                    alt={`${member.member_no} QR কোড`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      downloadMemberQrPng({
                        memberNo: member.member_no,
                        name: member.name,
                        phone: member.phone,
                        qrValue: `${window.location.origin}/admin?qr=${encodeURIComponent(member.member_no)}`,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0B5D38] hover:underline"
                  >
                    <Download className="w-3 h-3" />
                    QR কার্ড
                  </button>
                </div>
                <SurjodoyAutoSeal refCode={member.member_no} size="sm" />
                {(() => {
                  const officePhone = (siteContent.contact.phone || '').trim();
                  const cleanTel = officePhone.replace(/[^\d+]/g, '');
                  if (!cleanTel) return null;
                  return (
                    <a
                      href={`tel:${cleanTel}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-xl shadow-xs transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      অফিসে কল করুন
                    </a>
                  );
                })()}
              </div>
            </div>

            {!getCallableBdPhone(member.phone) && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    আপনার মোবাইল নম্বর যুক্ত নেই — SMS ও WhatsApp রসিদ পেতে ১১ ডিজিটের সঠিক বাংলাদেশী নম্বর (013–019) যোগ করুন।
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('member-phone-input');
                    if (el) {
                      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      window.setTimeout(() => el.focus(), 250);
                    }
                  }}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg whitespace-nowrap shrink-0"
                >
                  নম্বর যোগ করুন
                </button>
              </div>
            )}

            {profileMsg && (
              <div
                className={`p-3 border rounded-lg text-xs font-semibold ${
                  profileMsg.includes('সঠিক ১১ ডিজিটের') || profileMsg.includes('যায়নি')
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-emerald-50 border-emerald-200 text-[#0B5D38]'
                }`}
              >
                {profileMsg}
              </div>
            )}

            {/* Lifetime KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">সর্বমোট গৃহীত ঋণ</div>
                <div className="text-2xl font-bold font-num tabular-nums text-slate-900 mt-1">
                  {toBanglaDigits(loans.length)}টি
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">মোট গৃহীত আসল</div>
                <div className="text-2xl font-bold font-num tabular-nums text-slate-900 mt-1">
                  {formatBDT(totalPrincipal)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">সর্বমোট পরিশোধিত</div>
                <div className="text-2xl font-bold font-num tabular-nums text-[#0B5D38] mt-1">
                  {formatBDT(totalPaid)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">বর্তমান মোট বকেয়া</div>
                <div className="text-2xl font-bold font-num tabular-nums text-[#F58220] mt-1">
                  {formatBDT(totalDue)}
                </div>
              </div>
            </div>

            {/* Overall Repayment Progress Bar */}
            {totalPayable > 0 && (() => {
              const overallPct = Math.min(100, Math.round((totalPaid / totalPayable) * 100));
              return (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">মোট ঋণ পরিশোধের অগ্রগতি</span>
                    <span className="font-num tabular-nums font-bold text-[#0B5D38]">
                      {toBanglaDigits(overallPct)}% সম্পন্ন
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        totalDue <= 0 ? 'bg-[#0B5D38]' : 'bg-gradient-to-r from-[#0B5D38] to-[#F58220]'
                      }`}
                      style={{ width: `${overallPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-num tabular-nums text-slate-600">
                    <span>
                      শোধ হয়েছে: <strong className="text-[#0B5D38]">{formatBDT(totalPaid)}</strong>
                    </span>
                    <span>
                      মোট প্রদেয়: <strong className="text-slate-900">{formatBDT(totalPayable)}</strong>
                    </span>
                    <span>
                      বাকি: <strong className="text-[#C25E00]">{formatBDT(totalDue)}</strong>
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Upcoming / Overdue Installment Alert Banner */}
            {(() => {
              const urgentLoan = loans.find((l) => {
                const due = Math.max(0, l.total_payable - l.paid_amount);
                if (l.status === 'closed' || due <= 0) return false;
                const cd = getNextDueCountdown(l.next_due_date, l.status);
                return cd.diffDays !== null && cd.diffDays <= 5;
              });
              if (!urgentLoan) return null;
              const cd = getNextDueCountdown(urgentLoan.next_due_date, urgentLoan.status);
              return (
                <div
                  className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                    cd.level === 'overdue'
                      ? 'bg-red-50 border-red-300 text-red-900'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        cd.level === 'overdue' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                    <div className="space-y-0.5">
                      <div className="font-bold">
                        আসন্ন কিস্তির সতর্কবার্তা — ঋণ {urgentLoan.loan_code}
                      </div>
                      <div>
                        {cd.label} · নির্ধারিত তারিখ: <strong>{formatBanglaDate(urgentLoan.next_due_date)}</strong> · কিস্তির পরিমাণ:{' '}
                        <strong className="font-mono">{formatBDT(urgentLoan.installment_amount)}</strong>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPayLoan(urgentLoan);
                      setPayAmount(String(urgentLoan.installment_amount));
                      setPaySenderPhone(member?.phone || '');
                      setPayTrxId('');
                      setPayNotes('');
                      setPayReply(null);
                    }}
                    className="px-3.5 py-2 bg-[#0B5D38] hover:bg-[#074227] text-white font-semibold rounded-lg whitespace-nowrap shrink-0"
                  >
                    অনলাইনে কিস্তি দিন
                  </button>
                </div>
              );
            })()}

            {/* All Loans History & Pay Online */}
            <section className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">
                আপনার সকল ঋণের বিবরণ ({toBanglaDigits(loans.length)}টি)
              </h2>
              {loans.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
                  এখনো কোনো ঋণ হিসাব যুক্ত হয়নি।
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {loans.map((loan, idx) => {
                    const due = Math.max(0, loan.total_payable - loan.paid_amount);
                    const pct =
                      loan.total_payable > 0
                        ? Math.min(100, Math.round((loan.paid_amount / loan.total_payable) * 100))
                        : 0;
                    const isClosed = due <= 0 || loan.status === 'closed';
                    const countdown = getNextDueCountdown(loan.next_due_date, loan.status);
                    return (
                      <div key={loan.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-xs font-mono text-slate-500">
                              #{toBanglaDigits(loans.length - idx)}ম ঋণ ·{' '}
                              <span className="font-bold text-[#0B5D38]">{loan.loan_code}</span> ·{' '}
                              <span className="font-sans">শুরু: {formatBanglaDate(loan.start_date)}</span>
                            </div>
                            <div className="text-base font-bold text-slate-900 mt-0.5">
                              {loan.purpose || 'ক্ষুদ্রঋণ'} ({toBanglaDigits(loan.interest_rate)}% চার্জ)
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              কিস্তি অপারেটর:{' '}
                              <span className="font-semibold text-slate-700">
                                {loan.operator_name || loan.guarantor_name || 'প্রকল্প সরাসরি'}
                              </span>
                            </div>
                          </div>
                          <PaidDueSeal status={isClosed ? 'paid' : 'due'} dueAmount={due} compact angled={false} />
                        </div>

                        <div>
                          <div className="flex justify-between text-xs mb-1.5">
                            <span className="text-slate-600">
                              কিস্তি অগ্রগতি:{' '}
                              <strong className="font-mono tabular-nums text-slate-900">
                                {toBanglaDigits(loan.paid_installments)} / {toBanglaDigits(loan.total_installments)}
                              </strong>
                            </span>
                            <span className="font-mono tabular-nums font-bold text-[#0B5D38]">
                              {toBanglaDigits(pct)}%
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isClosed ? 'bg-[#0B5D38]' : 'bg-[#F58220]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                          <div>
                            <div className="text-slate-500">মোট প্রদেয়</div>
                            <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                              {formatBDT(loan.total_payable)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">জমা হয়েছে</div>
                            <div className="font-mono tabular-nums font-semibold text-[#0B5D38] mt-0.5">
                              {formatBDT(loan.paid_amount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-600">অবশিষ্ট বকেয়া</div>
                            <div
                              className={`font-mono tabular-nums font-bold mt-0.5 ${
                                isClosed || due <= 0
                                  ? 'text-[#0B5D38]'
                                  : loan.status === 'overdue' || countdown.level === 'overdue'
                                  ? 'text-red-600'
                                  : 'text-orange-700'
                              }`}
                            >
                              {formatBDT(due)}
                            </div>
                          </div>
                        </div>

                        {loan.notes && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-1.5">
                            মন্তব্য: {loan.notes}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="text-xs text-slate-600 space-y-0.5">
                            {isClosed ? (
                              <span className="font-semibold text-[#0B5D38]">সম্পন্ন · Successful (পরিশোধিত)</span>
                            ) : (
                              <>
                                <div>
                                  পরবর্তী কিস্তি:{' '}
                                  <span
                                    className={`font-sans font-semibold ${
                                      loan.status === 'overdue' || countdown.level === 'overdue'
                                        ? 'text-red-600'
                                        : 'text-orange-700'
                                    }`}
                                  >
                                    {formatBanglaDate(loan.next_due_date)}
                                  </span>{' '}
                                  (<span className="font-mono tabular-nums">{formatBDT(loan.installment_amount)}</span>)
                                </div>
                                {countdown.level !== 'none' && (
                                  <div
                                    className={`text-[11px] font-bold ${
                                      countdown.level === 'overdue'
                                        ? 'text-red-600'
                                        : countdown.level === 'today' || countdown.level === 'soon'
                                        ? 'text-amber-700'
                                        : 'text-slate-600'
                                    }`}
                                  >
                                    {countdown.label}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPrintData({
                                  member,
                                  loan,
                                  allInstallments: installments.filter((i) => i.loan_id === loan.id),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              স্টেটমেন্ট
                            </button>
                            {isClosed && (
                              <button
                                type="button"
                                onClick={() => setNocLoan(loan)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                পরিশোধ সনদ (NOC)
                              </button>
                            )}
                            {!isClosed && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayLoan(loan);
                                  setPayAmount(String(loan.installment_amount));
                                  setPaySenderPhone(member.phone || '');
                                  setPayTrxId('');
                                  setPayNotes('');
                                  setPayReply(null);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-lg"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                অনলাইনে কিস্তি দিন
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Installment Ledger Table */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">
                  কিস্তি পরিশোধের সম্পূর্ণ লেজার ({toBanglaDigits(filteredInstallments.length)}টি)
                </h2>
                {loans.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLoanFilter('all')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md border ${
                        loanFilter === 'all'
                          ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      সকল ঋণ
                    </button>
                    {loans.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setLoanFilter(l.id)}
                        className={`px-3 py-1 text-xs font-mono font-semibold rounded-md border ${
                          loanFilter === l.id
                            ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {l.loan_code}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {filteredInstallments.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">এখনো কোনো কিস্তি আদায় রেকর্ড নেই।</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">রসিদ নং</th>
                        <th className="px-4 py-3 font-semibold">ঋণ কোড</th>
                        <th className="px-4 py-3 font-semibold">তারিখ</th>
                        <th className="px-4 py-3 font-semibold">কিস্তি</th>
                        <th className="px-4 py-3 font-semibold">মাধ্যম</th>
                        <th className="px-4 py-3 font-semibold text-right">পরিমাণ</th>
                        <th className="px-4 py-3 font-semibold text-right">রসিদ প্রিন্ট</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredInstallments.map((ins) => (
                        <tr key={ins.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono text-slate-800">{ins.receipt_no}</td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-[#0B5D38]">{ins.loan_code}</td>
                          <td className="px-4 py-2.5 font-sans text-slate-600">{formatBanglaDate(ins.paid_at)}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">{toBanglaDigits(ins.installment_no)} তম</td>
                          <td className="px-4 py-2.5 uppercase text-slate-600">
                            {ins.payment_method} {ins.trx_id ? `· ${ins.trx_id}` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#0B5D38]">
                            {formatBDT(ins.amount)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setPrintData({
                                  member,
                                  loan: loans.find((l) => l.id === ins.loan_id) || loans[0],
                                  installment: ins,
                                  allInstallments: installments.filter((x) => x.loan_id === ins.loan_id),
                                })
                              }
                              className="inline-flex items-center gap-1 text-[#0B5D38] font-semibold hover:underline"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              রসিদ প্রিন্ট
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Online Payment Requests */}
            {paymentRequests.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">অনলাইন পেমেন্ট অনুরোধসমূহ</h3>
                <div className="space-y-2">
                  {paymentRequests.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold uppercase">{pr.method}</span> · TrxID:{' '}
                        <span className="font-mono">{pr.trx_id}</span> ·{' '}
                        <span className="font-mono tabular-nums font-bold">{formatBDT(pr.amount)}</span>
                      </div>
                      <span
                        className={`font-semibold ${
                          pr.status === 'approved'
                            ? 'text-[#0B5D38]'
                            : pr.status === 'rejected'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {pr.status === 'approved'
                          ? 'অনুমোদিত'
                          : pr.status === 'rejected'
                          ? 'বাতিল'
                          : 'অ্যাডমিন অনুমোদনের অপেক্ষায়'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Profile Photo / Info Edit + Password Change */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSaveProfile}
                className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
              >
                <h3 className="text-base font-bold text-slate-900">ব্যক্তিগত তথ্য ও প্রোফাইল ছবি হালনাগাদ</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="member-phone-input" className="block text-slate-600 mb-1">
                      মোবাইল নম্বর (১১ ডিজিট · বাংলাদেশ)
                    </label>
                    <input
                      id="member-phone-input"
                      type="tel"
                      inputMode="tel"
                      maxLength={14}
                      placeholder="017XXXXXXXX"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      013, 014, 015, 016, 017, 018 বা 019 দিয়ে শুরু সঠিক ১১ ডিজিটের নম্বর।
                    </p>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">ইমেইল ঠিকানা</label>
                    <input
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      placeholder="name@example.com"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">পেশা</label>
                    <input
                      type="text"
                      value={profileForm.occupation}
                      onChange={(e) => setProfileForm({ ...profileForm, occupation: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">ঠিকানা / এলাকা</label>
                    <input
                      type="text"
                      value={profileForm.address}
                      onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">প্রোফাইল ছবি আপলোড করুন</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                      className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-200 file:text-slate-800"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
                </button>
              </form>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#0B5D38]" />
                  <h3 className="text-base font-bold text-slate-900">লগইন পাসওয়ার্ড নিরাপত্তা</h3>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  গ্রাহক অ্যাকাউন্টের নিরাপত্তার স্বার্থে আপনার <strong>৬ সংখ্যার লগইন পাসওয়ার্ড (PIN)</strong> শুধুমাত্র প্রকল্প অফিস বা অ্যাডমিন থেকে অটো-জেনারেট করে দেওয়া হয়।
                </p>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 leading-relaxed">
                  পাসওয়ার্ড ভুলে গেলে বা পরিবর্তন করতে চাইলে আপনার এলাকার মাঠ কর্মকর্তা বা অফিসে যোগাযোগ করে নতুন ৬ সংখ্যার পাসওয়ার্ড স্লিপ সংগ্রহ করুন। পরপর ৫ বার ভুল পাসওয়ার্ড দিলে অ্যাকাউন্টটি ১৫ মিনিটের জন্য সাময়িকভাবে বন্ধ থাকবে।
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Online Payment Modal */}
      {payLoan && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPayLoan(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">অনলাইন কিস্তি পেমেন্ট</h3>
                <p className="text-xs text-slate-500">ঋণ কোড: {payLoan.loan_code}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayLoan(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOnlinePayment} className="p-5 space-y-4 text-xs overflow-y-auto">
              {payReply?.ok ? (
                <div className="space-y-4">
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 text-sm">
                    {payReply.text}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayLoan(null)}
                    className="w-full py-2.5 bg-[#0B5D38] text-white font-semibold rounded-lg"
                  >
                    ঠিক আছে
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {(
                      [
                        { id: 'bkash', label: 'বিকাশ' },
                        { id: 'nagad', label: 'নগদ' },
                        { id: 'rocket', label: 'রকেট' },
                        { id: 'bank', label: 'ব্যাংক' },
                        { id: 'bangla_qr', label: 'বাংলা QR' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPayMethod(m.id)}
                        className={`py-2 px-1 font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                          payMethod === m.id
                            ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  {payMethod === 'bangla_qr' ? (
                    <BanglaQrCard
                      merchantId={siteContent.contact.banglaQrMerchant || 'SURJODOY-BD-1400'}
                      customQrImageUrl={siteContent.contact.banglaQrImageUrl}
                      note={siteContent.contact.banglaQrNote}
                      amount={Number(payAmount) || undefined}
                      memberNo={member?.member_no}
                      loanCode={payLoan.loan_code}
                    />
                  ) : (() => {
                    const c = siteContent.contact;
                    const isBank = payMethod === 'bank';
                    const receiverVal =
                      payMethod === 'bkash'
                        ? c.bkashMerchant
                        : payMethod === 'nagad'
                        ? c.nagadMerchant
                        : payMethod === 'rocket'
                        ? c.rocketMerchant || `${c.phone}-5`
                        : c.bankAccountNumber ||
                          c.bankDetails ||
                          'সোনালী ব্যাংক · হিসাব: 4401201029384 (সূর্যোদয় প্রকল্প)';
                    const receiverLabel =
                      payMethod === 'bkash'
                        ? `বিকাশ (${c.bkashType || 'নম্বর'})`
                        : payMethod === 'nagad'
                        ? `নগদ (${c.nagadType || 'নম্বর'})`
                        : payMethod === 'rocket'
                        ? `রকেট (${c.rocketType || 'নম্বর'})`
                        : 'ব্যাংক অ্যাকাউন্ট তথ্য';
                    const isPlaceholder = !isBank && isPlaceholderPayNumber(receiverVal);
                    return (
                      <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-orange-950 space-y-2">
                        {isBank ? (
                          <div className="space-y-1.5 text-xs">
                            <div className="font-bold text-orange-900">{receiverLabel}</div>
                            {(c.bankName || c.bankBranch) && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11.5px]">
                                {c.bankName && (
                                  <div>
                                    <span className="text-orange-800">ব্যাংক:</span> <strong>{c.bankName}</strong>
                                  </div>
                                )}
                                {c.bankBranch && (
                                  <div>
                                    <span className="text-orange-800">শাখা:</span> <strong>{c.bankBranch}</strong>
                                  </div>
                                )}
                                {c.bankAccountName && (
                                  <div className="sm:col-span-2">
                                    <span className="text-orange-800">অ্যাকাউন্টের নাম:</span>{' '}
                                    <strong>{c.bankAccountName}</strong>
                                  </div>
                                )}
                                {c.bankRoutingNumber && (
                                  <div>
                                    <span className="text-orange-800">রাউটিং নম্বর:</span>{' '}
                                    <strong className="font-mono">{c.bankRoutingNumber}</strong>
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-orange-200/80">
                              <div className="text-xs">
                                <span className="text-orange-800">হিসাব নং: </span>
                                <strong className="font-mono">
                                  {c.bankAccountNumber || c.bankDetails || receiverVal}
                                </strong>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(c.bankAccountNumber || c.bankDetails || receiverVal);
                                  setCopiedPayKey('number');
                                  setTimeout(() => setCopiedPayKey(''), 2000);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-orange-300 rounded hover:bg-orange-100"
                              >
                                {copiedPayKey === 'number' ? <Check className="w-3 h-3 text-[#0B5D38]" /> : <Copy className="w-3 h-3" />}
                                {copiedPayKey === 'number' ? 'কপি হয়েছে' : 'হিসাব নং কপি'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs">
                              <span className="text-orange-800">{receiverLabel}: </span>
                              <strong className="font-mono">{receiverVal}</strong>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(receiverVal);
                                setCopiedPayKey('number');
                                setTimeout(() => setCopiedPayKey(''), 2000);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-orange-300 rounded hover:bg-orange-100"
                            >
                              {copiedPayKey === 'number' ? <Check className="w-3 h-3 text-[#0B5D38]" /> : <Copy className="w-3 h-3" />}
                              {copiedPayKey === 'number' ? 'কপি হয়েছে' : 'নম্বর কপি'}
                            </button>
                          </div>
                        )}
                        {isPlaceholder && (
                          <div className="text-[11px] text-amber-900 bg-amber-100/80 border border-amber-200 rounded px-2 py-1">
                            অফিসিয়াল নম্বরটি অ্যাডমিন থেকে এখনো আপডেট করা হয়নি — পেমেন্ট করার আগে অফিসে যোগাযোগ করে নিশ্চিত হন।
                          </div>
                        )}
                        {member?.member_no && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-orange-200/80">
                            <div className="text-[11px] text-orange-900">
                              রেফারেন্সে লিখুন: <strong className="font-mono">{member.member_no}</strong>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(member.member_no);
                                setCopiedPayKey('ref');
                                setTimeout(() => setCopiedPayKey(''), 2000);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-orange-300 rounded hover:bg-orange-100"
                            >
                              {copiedPayKey === 'ref' ? <Check className="w-3 h-3 text-[#0B5D38]" /> : <Copy className="w-3 h-3" />}
                              {copiedPayKey === 'ref' ? 'কপি হয়েছে' : 'রেফারেন্স কপি'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {siteContent.contact.paymentInstruction && (
                    <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11.5px] text-slate-700 leading-relaxed">
                      {siteContent.contact.paymentInstruction}
                    </div>
                  )}
                  {(() => {
                    const c = siteContent.contact;
                    const rawMethodUrl =
                      payMethod === 'bkash'
                        ? c.bkashPaymentLink || c.directPaymentLink
                        : payMethod === 'nagad'
                        ? c.nagadPaymentLink || c.directPaymentLink
                        : payMethod === 'bank'
                        ? c.bankPaymentLink || c.directPaymentLink
                        : c.directPaymentLink;
                    const directUrl = sanitizePaymentUrl(rawMethodUrl);
                    if (!directUrl) return null;
                    const linkLabel =
                      payMethod === 'bkash' && c.bkashPaymentLink
                        ? 'সরাসরি বিকাশ পেমেন্ট লিংকে যান'
                        : payMethod === 'nagad' && c.nagadPaymentLink
                        ? 'সরাসরি নগদ পেমেন্ট লিংকে যান'
                        : payMethod === 'bank' && c.bankPaymentLink
                        ? 'ব্যাংক / iBanking পেমেন্ট লিংকে যান'
                        : 'সরাসরি পেমেন্ট লিংকে যান';
                    return (
                      <a
                        href={directUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#0B5D38] font-bold text-xs transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {linkLabel} (পেমেন্ট শেষে নিচে TrxID দিন)
                      </a>
                    );
                  })()}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 mb-1">টাকার পরিমাণ (৳)</label>
                      <input
                        type="number"
                        required
                        min={10}
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 mb-1">প্রেরকের নম্বর</label>
                      <input
                        type="text"
                        required
                        value={paySenderPhone}
                        onChange={(e) => setPaySenderPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">TrxID / রেফারেন্স</label>
                    <input
                      type="text"
                      required
                      value={payTrxId}
                      onChange={(e) => setPayTrxId(e.target.value)}
                      placeholder="যেমন: BKS889120A"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">মন্তব্য (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="কিস্তি সংক্রান্ত তথ্য"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  {payReply && !payReply.ok && <div className="text-red-600">{payReply.text}</div>}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPayLoan(null)}
                      className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
                    >
                      বাতিল
                    </button>
                    <button
                      type="submit"
                      disabled={paySubmitting}
                      className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                    >
                      {paySubmitting ? 'জমা হচ্ছে...' : 'পেমেন্ট নিশ্চিত করুন'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {printData && <PrintModal data={printData} onClose={() => setPrintData(null)} />}
      {nocLoan && member && (
        <LoanClearanceModal
          member={member}
          loan={nocLoan}
          installments={installments}
          totalClosedLoansCount={loans.filter((l) => l.status === 'closed').length}
          onClose={() => setNocLoan(null)}
        />
      )}
    </div>
  );
}
