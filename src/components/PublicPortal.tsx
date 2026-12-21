import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  FileText,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Maximize2,
  Menu,
  Minus,
  Phone,
  Printer,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { formatBDT, formatBanglaDate, toBanglaDigits } from '../lib/bijoy';
import { CLIENT_DEFAULT_SITE_CONTENT } from '../lib/defaultSiteContent';
import { compressImageToDataUrl } from '../lib/imageUpload';
import { getNextDueCountdown } from '../lib/installmentReminder';
import {
  AuthUser,
  InstallmentRecord,
  LoanRecord,
  MemberRecord,
  PaymentRequestRecord,
  SiteContent,
} from '../types';
import { AvatarImg } from './AvatarImg';
import { BanglaQrCard } from './BanglaQrCard';
import { PaidDueSeal } from './OfficialSeal';
import { PrintModal, PrintableReceiptData } from './PrintModal';
import { EditorialGraphic, IllustrationVariant, resolveIllustrationVariant } from './PublicIllustrations';
import { PWAInstallButton } from './PWAInstallPrompt';

interface TrackResult {
  member: MemberRecord;
  loans: LoanRecord[];
  installments: InstallmentRecord[];
  pendingRequests: PaymentRequestRecord[];
  matches?: Array<{
    member: MemberRecord;
    loans: LoanRecord[];
    installments: InstallmentRecord[];
    pendingRequests: PaymentRequestRecord[];
  }>;
}

interface PublicPortalProps {
  authUser: AuthUser | null;
  authToken: string | null;
  initialTrackQuery?: string;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onLogout: () => void;
  onNavigateAdmin: () => void;
  onNavigateInvestor: () => void;
  onNavigateMember: () => void;
}

export function PublicPortal({
  authUser,
  authToken,
  initialTrackQuery = '',
  onAuthSuccess,
  onLogout,
  onNavigateAdmin,
  onNavigateInvestor,
  onNavigateMember,
}: PublicPortalProps) {
  const [siteContent, setSiteContent] = useState<SiteContent>(CLIENT_DEFAULT_SITE_CONTENT);

  // Live Hero Carousel State
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  // Member Kisti Lookup
  const [searchQuery, setSearchQuery] = useState(initialTrackQuery);
  const [trackData, setTrackData] = useState<TrackResult | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Payment Gateway Modal
  const [payLoan, setPayLoan] = useState<LoanRecord | null>(null);
  const [payMethod, setPayMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'bank' | 'bangla_qr'>('bkash');
  const [payAmount, setPayAmount] = useState('');
  const [paySenderPhone, setPaySenderPhone] = useState('');
  const [payTrxId, setPayTrxId] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [paySuccessMsg, setPaySuccessMsg] = useState('');
  const [payError, setPayError] = useState('');

  // Member Auth Modal (Customer Login / Activate Existing / Self-Registration ONLY)
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMinimized, setAuthModalMinimized] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'activate' | 'register'>('login');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<'privacy' | 'terms' | null>(null);
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [actLookup, setActLookup] = useState('');
  const [actPhone, setActPhone] = useState('');
  const [actPassword, setActPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regOccupation, setRegOccupation] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [trackLoginId, setTrackLoginId] = useState(initialTrackQuery || '');
  const [trackLoginPw, setTrackLoginPw] = useState('');
  const [trackAuthLoading, setTrackAuthLoading] = useState(false);
  const [trackAuthErr, setTrackAuthErr] = useState('');

  const openAuthModal = (tab: 'login' | 'activate' | 'register') => {
    setAuthTab(tab);
    setAuthError('');
    setAuthModalMinimized(false);
    setAuthModalOpen(true);
    setMobileNavOpen(false);
  };

  // Authenticated Member Dashboard Data
  const [memberDash, setMemberDash] = useState<TrackResult | null>(null);
  const [profilePhotoInput, setProfilePhotoInput] = useState('');
  const [profileEmailInput, setProfileEmailInput] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // Contact Inquiry Form
  const [contactForm, setContactForm] = useState({ name: '', phone: '', subject: '', message: '' });
  const [contactSending, setContactSending] = useState(false);
  const [contactReply, setContactReply] = useState<{ ok: boolean; text: string } | null>(null);

  // Interactive Loan & Installment Estimator
  const [calcAmount, setCalcAmount] = useState<number>(30000);
  const [calcMonths, setCalcMonths] = useState<6 | 12 | 18>(12);
  const [calcFreq, setCalcFreq] = useState<'monthly' | 'weekly'>('monthly');
  const [calcPurpose, setCalcPurpose] = useState<string>('ক্ষুদ্র ব্যবসা ও দোকান মূলধন');

  // Interactive FAQ Accordion
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Print Modal
  const [printData, setPrintData] = useState<PrintableReceiptData | null>(null);

  const slides = siteContent.heroSlides?.length
    ? siteContent.heroSlides
    : CLIENT_DEFAULT_SITE_CONTENT.heroSlides;
  const safeSlideIdx = activeSlideIdx % slides.length;
  const currentSlide = slides[safeSlideIdx];

  useEffect(() => {
    fetch('/api/public/site-content')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.siteTitle) setSiteContent(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (carouselPaused || slides.length <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [carouselPaused, slides.length]);

  useEffect(() => {
    if (initialTrackQuery) {
      setTrackLoginId(initialTrackQuery);
      setSearchQuery(initialTrackQuery);
      if (authToken) {
        handleTrackSearch(initialTrackQuery);
      }
    }
  }, [initialTrackQuery, authToken]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (policyModal) {
        setPolicyModal(null);
        return;
      }
      if (payLoan) {
        setPayLoan(null);
        return;
      }
      if (authModalOpen) {
        setAuthModalOpen(false);
        setAuthModalMinimized(false);
        return;
      }
      if (mobileNavOpen) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authModalOpen, payLoan, policyModal, mobileNavOpen]);

  useEffect(() => {
    if (authToken && authUser?.role === 'member') {
      fetch('/api/member/dashboard', {
        headers: { Authorization: `Bearer ${authToken}` },
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.member) {
            setMemberDash({
              member: data.member,
              loans: data.loans || [],
              installments: data.installments || [],
              pendingRequests: data.paymentRequests || [],
            });
            setProfilePhotoInput(data.member.photo_url || '');
            setProfileEmailInput(data.member.email || '');
          }
        })
        .catch(() => {});
    } else {
      setMemberDash(null);
    }
  }, [authToken, authUser]);

  const handleInlineTrackLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackLoginId.trim() || !trackLoginPw) {
      setTrackAuthErr('সদস্য আইডি/মোবাইল নম্বর এবং পাসওয়ার্ড দিন।');
      return;
    }
    setTrackAuthLoading(true);
    setTrackAuthErr('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: trackLoginId.trim(), password: trackLoginPw }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTrackAuthErr(data.error || 'লগইন ব্যর্থ হয়েছে। পাসওয়ার্ড না থাকলে নিচে "প্রোফাইল সক্রিয় করুন" বাটনে ক্লিক করুন।');
      } else {
        setTrackLoginPw('');
        onAuthSuccess(data.token, data.user);
        if (['superadmin', 'admin', 'staff', 'viewer'].includes(data.user.role)) {
          handleTrackSearch(trackLoginId.trim(), data.token);
        }
      }
    } catch {
      setTrackAuthErr('সার্ভারের সাথে সংযোগ ব্যর্থ।');
    } finally {
      setTrackAuthLoading(false);
    }
  };

  const handleTrackSearch = async (overrideQuery?: string, overrideToken?: string) => {
    const token = overrideToken ?? authToken;
    if (!token) {
      setTrackError('তথ্য সুরক্ষার জন্য হিসাব দেখতে আগে সদস্য আইডি ও পাসওয়ার্ড দিয়ে লগইন করুন।');
      setTrackData(null);
      return;
    }
    const q = (overrideQuery ?? searchQuery).trim();
    if (!q && authUser?.role !== 'member') {
      setTrackError('অনুগ্রহ করে SMP আইডি (যেমন SMP-01), নাম, পিতার নাম বা ঠিকানা লিখুন।');
      return;
    }
    setTrackLoading(true);
    setTrackError('');
    try {
      const res = await fetch(`/api/public/track?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.status === 401) {
        setTrackError('আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।');
        setTrackData(null);
      } else if (!res.ok) {
        setTrackError(data.error || 'তথ্য পাওয়া যায়নি।');
        setTrackData(null);
      } else {
        setTrackData(data);
        setPaySenderPhone(data.member.phone || '');
      }
    } catch {
      setTrackError('সার্ভারের সাথে সংযোগ করতে সমস্যা হয়েছে।');
    } finally {
      setTrackLoading(false);
    }
  };

  const handleCopyTrackLink = (memberNo: string) => {
    const url = `${window.location.origin}/?track=${encodeURIComponent(memberNo)}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    });
  };

  const openPaymentModal = (loan: LoanRecord, defaultPhone: string) => {
    if (!authToken) {
      setLoginId(trackLoginId || searchQuery || '');
      openAuthModal('login');
      return;
    }
    setPayLoan(loan);
    setPayAmount(String(loan.installment_amount));
    setPaySenderPhone(defaultPhone);
    setPayTrxId('');
    setPayNotes('');
    setPayError('');
    setPaySuccessMsg('');
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeData = memberDash || trackData;
    if (!payLoan || !activeData) return;
    if (!authToken) {
      setPayError('অনলাইন পেমেন্ট অনুরোধ পাঠাতে আগে লগইন করুন।');
      return;
    }

    setPaySubmitting(true);
    setPayError('');
    try {
      const res = await fetch('/api/public/payment-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          memberId: activeData.member.id,
          loanId: payLoan.id,
          amount: Number(payAmount),
          method: payMethod,
          senderPhone: paySenderPhone,
          trxId: payTrxId,
          notes: payNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPayError(data.error || 'পেমেন্ট জমা দেওয়া যায়নি।');
      } else {
        setPaySuccessMsg(data.message);
        if (trackData) handleTrackSearch(trackData.member.member_no);
      }
    } catch {
      setPayError('নেটওয়ার্ক ত্রুটি ঘটেছে।');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginId, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'লগইন ব্যর্থ হয়েছে।');
      } else {
        onAuthSuccess(data.token, data.user);
        setAuthModalOpen(false);
        if (['superadmin', 'admin', 'staff', 'viewer'].includes(data.user.role)) {
          onNavigateAdmin();
        } else if (data.user.role === 'investor') {
          onNavigateInvestor();
        } else if (data.user.role === 'member') {
          onNavigateMember();
        }
      }
    } catch {
      setAuthError('সার্ভারের সাথে সংযোগ ব্যর্থ।');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleActivateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/activate-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lookup: actLookup,
          phone: actPhone,
          password: actPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'অ্যাকাউন্ট সক্রিয় করা যায়নি।');
      } else {
        onAuthSuccess(data.token, data.user);
        setAuthModalOpen(false);
        onNavigateMember();
      }
    } catch {
      setAuthError('সার্ভারের সাথে সংযোগ ব্যর্থ।');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/register-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName,
          phone: regPhone,
          email: regEmail,
          address: regAddress,
          occupation: regOccupation,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'নিবন্ধন সম্পন্ন হয়নি।');
      } else {
        onAuthSuccess(data.token, data.user);
        setAuthModalOpen(false);
        onNavigateMember();
      }
    } catch {
      setAuthError('সার্ভারের সাথে সংযোগ ব্যর্থ।');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    const res = await fetch('/api/member/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ email: profileEmailInput, photoUrl: profilePhotoInput }),
    });
    if (res.ok) {
      setProfileSavedMsg('প্রোফাইল সফলভাবে হালনাগাদ হয়েছে।');
      setTimeout(() => setProfileSavedMsg(''), 3000);
    }
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setProfilePhotoInput(compressed);
    } catch {
      // Ignore invalid image files
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSending(true);
    setContactReply(null);
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setContactReply({ ok: false, text: data.error || 'বার্তা পাঠানো যায়নি।' });
      } else {
        setContactReply({ ok: true, text: data.message });
        setContactForm({ name: '', phone: '', subject: '', message: '' });
      }
    } catch {
      setContactReply({ ok: false, text: 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' });
    } finally {
      setContactSending(false);
    }
  };

  const activeLedger = memberDash || trackData;

  return (
    <div className="min-h-screen bg-white text-[#24352D] public-portal-shell flex flex-col">
      {/* 3-Zone Institutional Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#DCE5DF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-[68px] flex items-center justify-between gap-3 sm:gap-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setTrackData(null);
              setMobileNavOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-base sm:text-lg public-heading font-semibold tracking-tight text-[#064B32] whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/app-icon-favicon_77865b28.svg"
              alt="সূর্যোদয়"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-contain"
            />
            <span>সূর্যোদয় ক্ষুদ্রঋণ</span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 xl:gap-7 text-[15px] font-medium text-[#24352D]">
            <a href="#about" className="hover:text-[#064B32] transition-colors whitespace-nowrap shrink-0">
              আমাদের সম্পর্কে
            </a>
            <a href="#what-we-do" className="hover:text-[#064B32] transition-colors whitespace-nowrap shrink-0">
              সেবাসমূহ
            </a>
            <a href="#calculator" className="hover:text-[#064B32] transition-colors whitespace-nowrap shrink-0">
              কিস্তি ক্যালকুলেটর
            </a>
            <a href="#lookup" className="hover:text-[#064B32] transition-colors whitespace-nowrap shrink-0">
              কিস্তি যাচাই
            </a>
            <a href="#contact" className="hover:text-[#064B32] transition-colors whitespace-nowrap shrink-0">
              যোগাযোগ
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <a
              href="#lookup"
              className="hidden sm:inline-flex lg:hidden items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#064B32] bg-[#F5F8F6] hover:bg-[#E7F0EB] border border-[#DCE5DF] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              কিস্তি যাচাই
            </a>
            {authUser ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                {['superadmin', 'admin', 'staff', 'viewer'].includes(authUser.role) && (
                  <button
                    type="button"
                    onClick={onNavigateAdmin}
                    className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    প্যানেলে ফিরুন
                  </button>
                )}
                {authUser.role === 'investor' && (
                  <button
                    type="button"
                    onClick={onNavigateInvestor}
                    className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    বিনিয়োগ পোর্টাল
                  </button>
                )}
                {authUser.role === 'member' && (
                  <button
                    type="button"
                    onClick={onNavigateMember}
                    className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span className="hidden sm:inline">আমার প্রোফাইল (A–Z)</span>
                    <span className="sm:hidden">প্রোফাইল</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3 py-2 text-xs font-medium text-[#24352D] bg-[#F5F8F6] hover:bg-[#E7EFEA] border border-[#DCE5DF] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  লগআউট
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-[14px] font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                গ্রাহক লগইন
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
              aria-expanded={mobileNavOpen}
              className="lg:hidden p-2 text-[#24352D] hover:bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg transition-colors"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Clean Responsive Mobile Menu Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden border-t border-[#DCE5DF] bg-white px-4 py-4 space-y-2">
            <div className="grid grid-cols-1 gap-1 text-[15px] font-medium text-[#24352D]">
              {[
                { href: '#lookup', label: 'তাৎক্ষণিক কিস্তি যাচাই' },
                { href: '#about', label: 'আমাদের সম্পর্কে' },
                { href: '#what-we-do', label: 'সেবাসমূহ' },
                { href: '#calculator', label: 'কিস্তি ক্যালকুলেটর' },
                { href: '#where-we-work', label: 'কার্যক্রম এলাকা' },
                { href: '#faq', label: 'সাধারণ জিজ্ঞাসা' },
                { href: '#contact', label: 'যোগাযোগ ও শাখা' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileNavOpen(false)}
                  className="px-3 py-2.5 rounded-lg hover:bg-[#F5F8F6] hover:text-[#064B32] transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </div>
            {!authUser && (
              <div className="pt-2 border-t border-[#EDF2EE] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#FF861B] hover:bg-[#E87410] rounded-lg transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  সদস্য নিবন্ধন
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('activate')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#064B32] bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg transition-colors"
                >
                  <KeyRound className="w-4 h-4" />
                  পুরোনো সক্রিয়
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Clean Non-Overlapping Breadcrumb & Motto Bar */}
        <div className="bg-[#F5F8F6] border-b border-[#DCE5DF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4 text-xs">
            <span className="text-[#68776F] leading-relaxed">{siteContent.heroBreadcrumb}</span>
            <span className="text-[#064B32] font-semibold shrink-0">{siteContent.motto}</span>
          </div>
        </div>

        {/* Option A: Premium Corporate Split Hero */}
        <section
          aria-label="প্রকল্প পরিচিতি ও মূল সেবা"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          className="bg-[#F5F8F6] border-b border-[#DCE5DF]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Left Column: Crisp Editorial Copy & Clear CTA Hierarchy */}
              <div className="lg:col-span-6 space-y-5 sm:space-y-6">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-[#0D7048]">
                  <span>{siteContent.siteTitle}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentSlide.location}</span>
                </div>

                <h1 className="public-heading text-[30px] sm:text-[40px] lg:text-[48px] xl:text-[52px] font-bold text-[#043B29] leading-[1.2] tracking-tight text-balance">
                  {currentSlide.title}
                </h1>

                <p className="text-[16px] sm:text-[17px] text-[#68776F] leading-[1.7] max-w-xl">
                  {currentSlide.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#lookup"
                    className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 text-[15px] font-semibold text-white bg-[#FF861B] hover:bg-[#E87410] active:bg-[#D16408] focus:outline-none focus:ring-2 focus:ring-[#FF861B]/40 rounded-lg transition-colors whitespace-nowrap"
                  >
                    কিস্তি ও হিসাব যাচাই করুন
                    <ArrowRight className="w-4 h-4" />
                  </a>

                  {!authUser ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openAuthModal('register')}
                        className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-3 text-[15px] font-semibold text-[#064B32] bg-white hover:bg-[#064B32] hover:text-white border border-[#064B32] rounded-lg transition-colors whitespace-nowrap"
                      >
                        <UserPlus className="w-4 h-4" />
                        সদস্য নিবন্ধন
                      </button>
                      <button
                        type="button"
                        onClick={() => openAuthModal('activate')}
                        className="inline-flex items-center gap-1.5 px-1.5 py-2 text-sm font-medium text-[#0D7048] hover:text-[#043B29] underline underline-offset-4 transition-colors whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        পুরোনো গ্রাহক সক্রিয় করুন
                      </button>
                    </>
                  ) : authUser.role === 'member' ? (
                    <button
                      type="button"
                      onClick={onNavigateMember}
                      className="inline-flex items-center gap-2 px-5 py-3 text-[15px] font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <UserCheck className="w-4 h-4" />
                      আমার A–Z প্রোফাইল খুলুন
                    </button>
                  ) : null}
                </div>

                {/* Subtle Slide Switcher */}
                {slides.length > 1 && (
                  <div className="pt-4 border-t border-[#DCE5DF] flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      {slides.map((s, idx) => (
                        <button
                          key={s.id || idx}
                          type="button"
                          aria-label={`স্লাইড ${toBanglaDigits(idx + 1)}`}
                          onClick={() => setActiveSlideIdx(idx)}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            idx === safeSlideIdx ? 'w-8 bg-[#FF861B]' : 'w-3.5 bg-[#C8D5CE] hover:bg-[#0D7048]'
                          }`}
                        />
                      ))}
                      <span className="ml-2 text-xs font-mono tabular-nums text-[#68776F]">
                        {toBanglaDigits(safeSlideIdx + 1)} / {toBanglaDigits(slides.length)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="পূর্ববর্তী তথ্য"
                        onClick={() => setActiveSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                        className="p-2 rounded-lg bg-white hover:bg-[#EDF3EF] text-[#064B32] border border-[#DCE5DF] transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="পরবর্তী তথ্য"
                        onClick={() => setActiveSlideIdx((prev) => (prev + 1) % slides.length)}
                        className="p-2 rounded-lg bg-white hover:bg-[#EDF3EF] text-[#064B32] border border-[#DCE5DF] transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Authentic River/Commerce Photo + Clean Non-Overlapping Info Strip */}
              <div className="lg:col-span-6">
                <div className="bg-white border border-[#DCE5DF] rounded-2xl overflow-hidden shadow-xs">
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#E6EEE9]">
                    {(() => {
                      const slideFallbackMap: IllustrationVariant[] = [
                        'river-commerce',
                        'shop-capital',
                        'women-enterprise',
                        'agri-farm',
                        'digital-passbook',
                      ];
                      const graphicVariant = resolveIllustrationVariant(
                        currentSlide.imageUrl,
                        slideFallbackMap[safeSlideIdx % slideFallbackMap.length]
                      );
                      if (safeSlideIdx === 0 && (!currentSlide.imageUrl || currentSlide.imageUrl === 'illustration://river-commerce')) {
                        return (
                          <img
                            src="/assets/aistudio/image_84d522ea.png"
                            alt={currentSlide.title}
                            className="w-full h-full object-cover object-center"
                          />
                        );
                      }
                      if (graphicVariant) {
                        return <EditorialGraphic variant={graphicVariant} mode="card" />;
                      }
                      return (
                        <img
                          src={currentSlide.imageUrl}
                          alt={currentSlide.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center"
                        />
                      );
                    })()}
                  </div>

                  {/* Clean Structured Financial Info Card Below Photo (Zero Overlap) */}
                  <div className="p-5 sm:p-6 bg-white border-t border-[#DCE5DF] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#064B32]">বন্দর ও শীতলক্ষ্যা পুঁজি প্রবাহ</span>
                      <span className="text-xs font-medium text-[#68776F]">সহজ শর্ত · ২৪–৪৮ ঘণ্টায় অনুমোদন</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#EDF2EE]">
                      <div>
                        <div className="text-xs text-[#68776F]">ঋণের মূলধন পরিসর</div>
                        <div className="font-mono tabular-nums font-bold text-lg text-[#043B29] mt-0.5">
                          ৳১০,০০০ – ৳১,০০,০০০+
                        </div>
                      </div>
                      <div className="sm:text-right">
                        <div className="text-xs text-[#68776F]">স্বচ্ছতা ও পরিশোধ মাধ্যম</div>
                        <div className="text-xs sm:text-sm font-semibold text-[#0D7048] mt-1">
                          কোনো গোপন ফি নেই · বিকাশ/নগদ/QR
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Instant Member Kisti Lookup */}
        <section id="lookup" className="bg-white border-b border-[#DCE5DF] py-14 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="bg-[#F5F8F6] border border-[#DCE5DF] rounded-2xl p-6 sm:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5 space-y-2.5">
                  <div className="text-xs font-semibold text-[#0D7048]">গ্রাহক স্ব-সেবা ও ডিজিটাল পাসবুক</div>
                  <h2 className="public-heading text-2xl sm:text-[32px] font-bold text-[#043B29] leading-snug">
                    তাৎক্ষণিক কিস্তি ও বকেয়া যাচাই
                  </h2>
                  <p className="text-sm sm:text-base text-[#55655E] leading-relaxed">
                    সদস্যের ব্যক্তিগত তথ্যের সুরক্ষার জন্য কিস্তি ও বকেয়ার হিসাব দেখতে <strong>সদস্য আইডি / মোবাইল নম্বর ও লগইন পাসওয়ার্ড</strong> প্রয়োজন। এখানে কখনোই NID নম্বর প্রদর্শিত হয় না।
                  </p>
                </div>

                <div className="lg:col-span-7 space-y-3">
                  {!authToken || !authUser ? (
                    <form
                      onSubmit={handleInlineTrackLogin}
                      className="bg-white border border-[#DCE5DF] rounded-xl p-4 sm:p-5 space-y-3 shadow-xs"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#0B5D38]">
                        <Lock className="w-3.5 h-3.5" />
                        নিরাপদ কিস্তি যাচাই — সদস্য লগইন
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={trackLoginId}
                          onChange={(e) => setTrackLoginId(e.target.value)}
                          placeholder="সদস্য আইডি (SMP-01) বা মোবাইল"
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/30 focus:border-[#0B5D38]"
                          required
                        />
                        <input
                          type="password"
                          value={trackLoginPw}
                          onChange={(e) => setTrackLoginPw(e.target.value)}
                          placeholder="আপনার লগইন পাসওয়ার্ড"
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/30 focus:border-[#0B5D38]"
                          required
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={trackAuthLoading}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          <LogIn className="w-4 h-4" />
                          {trackAuthLoading ? 'যাচাই হচ্ছে...' : 'লগইন করে হিসাব দেখুন'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (trackLoginId.trim()) setActLookup(trackLoginId.trim());
                            openAuthModal('activate');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-[#0B5D38]/25 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          প্রোফাইল সক্রিয় করুন
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600 flex items-start gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#0B5D38] shrink-0 mt-0.5" />
                        <span>পাসওয়ার্ড সেট না থাকলে “প্রোফাইল সক্রিয় করুন” বাটনে ক্লিক করে SMP আইডি ও মোবাইল নম্বর দিয়ে নতুন পাসওয়ার্ড তৈরি করুন।</span>
                      </p>
                      {trackAuthErr && (
                        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
                          {trackAuthErr}
                        </div>
                      )}
                    </form>
                  ) : authUser.role === 'member' ? (
                    <div className="bg-white border border-[#DCE5DF] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#0B5D38] flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          নিরাপদ লগইন সক্রিয় — {authUser.fullName}
                        </div>
                        <div className="text-xs text-slate-600">
                          সুরক্ষার কারণে আপনি শুধুমাত্র আপনার নিজের কিস্তি ও পাসবুক দেখতে পারবেন।
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={onNavigateMember}
                          className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
                        >
                          আমার পাসবুক খুলুন
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleTrackSearch();
                        }}
                        className="flex flex-col sm:flex-row gap-2.5"
                      >
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="সদস্যের নাম, SMP আইডি (SMP-01), পিতার নাম বা ঠিকানা..."
                            className="w-full pl-10 pr-4 py-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/30 focus:border-[#0B5D38]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={trackLoading}
                          className="px-6 py-3 text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                        >
                          {trackLoading ? 'খোঁজা হচ্ছে...' : 'সদস্য খুঁজুন'}
                        </button>
                      </form>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>দ্রুত অনুসন্ধান:</span>
                        {['SMP-01', 'SMP-58', 'মালিভিটা'].map((sample) => (
                          <button
                            key={sample}
                            type="button"
                            onClick={() => {
                              setSearchQuery(sample);
                              handleTrackSearch(sample);
                            }}
                            className="font-sans text-slate-700 hover:text-[#0B5D38] underline underline-offset-2 px-1"
                          >
                            {sample}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {trackError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                      {trackError}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Multiple Matches Selector when multiple borrowers share a name or address */}
            {!memberDash && trackData?.matches && trackData.matches.length > 1 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="text-xs font-semibold text-slate-700">
                  মোট {toBanglaDigits(trackData.matches.length)}টি মিল পাওয়া গেছে — আপনার পিতার নাম বা ঠিকানা দেখে নির্বাচন করুন:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {trackData.matches.map((mItem) => {
                    const isActive = trackData.member.id === mItem.member.id;
                    const primaryLoan = mItem.loans[0];
                    const due = primaryLoan ? Math.max(0, primaryLoan.total_payable - primaryLoan.paid_amount) : 0;
                    const isDone = primaryLoan && (primaryLoan.status === 'closed' || due <= 0);
                    return (
                      <button
                        key={mItem.member.id}
                        type="button"
                        onClick={() => {
                          setTrackData({
                            ...mItem,
                            matches: trackData.matches,
                          });
                          setPaySenderPhone(mItem.member.phone || '');
                        }}
                        className={`text-left p-3.5 rounded-lg border transition-colors ${
                          isActive
                            ? 'border-[#0B5D38] bg-emerald-50/50'
                            : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0B5D38]">{mItem.member.member_no}</span>
                          {isDone ? (
                            <span className="font-semibold text-emerald-700">সম্পন্ন · Successful</span>
                          ) : (
                            <span className="font-semibold text-amber-700">চলমান</span>
                          )}
                        </div>
                        <div className="font-bold text-slate-900 text-sm mt-1 truncate">{mItem.member.name}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                          {mItem.member.father_or_husband ? `${mItem.member.father_or_husband} · ` : ''}
                          {mItem.member.address || 'বন্দর, নারায়ণগঞ্জ'}
                        </div>
                        {primaryLoan && (
                          <div className="text-[11px] text-slate-500 mt-1">
                            অপারেটর: {primaryLoan.operator_name || primaryLoan.guarantor_name || 'প্রকল্প সরাসরি'}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Active Member Tracking / Authenticated Member Dashboard */}
            {activeLedger && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
                  <div className="flex items-center gap-4">
                    <AvatarImg src={activeLedger.member.photo_url} name={activeLedger.member.name} sizeClass="w-16 h-16" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-[#0B5D38]">{activeLedger.member.member_no}</span>
                        <span>·</span>
                        <span>
                          মোবাইল:{' '}
                          {/^01700000\d{3}$/.test(activeLedger.member.phone)
                            ? 'সংযুক্ত নেই'
                            : toBanglaDigits(activeLedger.member.phone)}
                        </span>
                        <span>·</span>
                        <span className="font-sans">যোগদান: {formatBanglaDate(activeLedger.member.joined_at)}</span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 mt-0.5">{activeLedger.member.name}</h2>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {activeLedger.member.occupation || 'ব্যবসা'} — {activeLedger.member.address || 'বন্দর, নারায়ণগঞ্জ-১৪০০'}
                      </div>
                      {!activeLedger.member.photo_url && (
                        <div className="text-[11px] text-amber-700 mt-0.5">
                          প্রোফাইল ছবি যুক্ত নেই {memberDash ? '— নিচ থেকে আপলোড করুন' : '— লগইন করে আপলোড করতে পারবেন'}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!authUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setActLookup(activeLedger.member.member_no);
                          setActPhone(activeLedger.member.phone || '');
                          setActPassword('');
                          openAuthModal('activate');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        A–Z প্রোফাইল সক্রিয় করুন
                      </button>
                    )}
                    {authUser?.role === 'member' && (
                      <button
                        type="button"
                        onClick={onNavigateMember}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        পূর্ণাঙ্গ A–Z পোর্টাল
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyTrackLink(activeLedger.member.member_no)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedLink ? 'লিংক কপি হয়েছে' : 'ট্র্যাকিং লিংক কপি'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPrintData({
                          member: activeLedger.member,
                          loan: activeLedger.loans[0],
                          allLoans: activeLedger.loans,
                          allInstallments: activeLedger.installments,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      রসিদ / A4 পাসবুক
                    </button>
                  </div>
                </div>

                {memberDash && (
                  <form
                    onSubmit={handleProfileSave}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-end gap-3"
                  >
                    <div className="flex-1 min-w-[180px]">
                      <label className="block text-xs text-slate-600 mb-1">ইমেইল ঠিকানা</label>
                      <input
                        type="email"
                        value={profileEmailInput}
                        onChange={(e) => setProfileEmailInput(e.target.value)}
                        placeholder="example@mail.com"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="flex-1 min-w-[180px]">
                      <label className="block text-xs text-slate-600 mb-1">প্রোফাইল ছবি আপলোড</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                        className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-200 file:text-slate-800"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
                    >
                      তথ্য সংরক্ষণ
                    </button>
                    {profileSavedMsg && <span className="text-xs text-[#0B5D38] font-medium">{profileSavedMsg}</span>}
                  </form>
                )}

                {activeLedger.loans.length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600">
                    বর্তমানে কোনো সক্রিয় ঋণ অ্যাকাউন্ট নেই।
                  </div>
                ) : (
                  <div className="space-y-4">
                    {(() => {
                      const urgentLoans = activeLedger.loans.filter((l) => {
                        const due = Math.max(0, l.total_payable - l.paid_amount);
                        if (l.status === 'closed' || due <= 0) return false;
                        const cd = getNextDueCountdown(l.next_due_date, l.status);
                        return cd.diffDays !== null && cd.diffDays <= 5;
                      });
                      if (urgentLoans.length === 0) return null;
                      const primary = urgentLoans[0];
                      const cd = getNextDueCountdown(primary.next_due_date, primary.status);
                      return (
                        <div
                          className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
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
                            <div>
                              <span className="font-bold">কিস্তির সতর্কবার্তা ({primary.loan_code}): </span>
                              <span>
                                {cd.label} · নির্ধারিত তারিখ {formatBanglaDate(primary.next_due_date)} (কিস্তি{' '}
                                <strong className="font-mono">{formatBDT(primary.installment_amount)}</strong>)
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openPaymentModal(primary, activeLedger.member.phone)}
                            className="px-3 py-1.5 bg-[#0B5D38] hover:bg-[#074227] text-white font-semibold rounded-lg whitespace-nowrap shrink-0"
                          >
                            এখনই কিস্তি দিন
                          </button>
                        </div>
                      );
                    })()}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {activeLedger.loans.map((loan) => {
                      const due = Math.max(0, loan.total_payable - loan.paid_amount);
                      const pct = Math.min(100, Math.round((loan.paid_installments / loan.total_installments) * 100));
                      const countdown = getNextDueCountdown(loan.next_due_date, loan.status);
                      return (
                        <div key={loan.id} className="p-5 border border-slate-200 rounded-xl bg-slate-50/70 space-y-4">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <div className="text-xs text-slate-500 font-mono">
                                {loan.loan_code} ·{' '}
                                {loan.frequency === 'weekly'
                                  ? 'সাপ্তাহিক কিস্তি'
                                  : loan.frequency === 'monthly'
                                  ? 'মাসিক কিস্তি'
                                  : 'দৈনিক কিস্তি'}
                              </div>
                              <div className="text-base font-bold text-slate-900 mt-0.5">{loan.purpose || 'ক্ষুদ্রঋণ'}</div>
                              <div className="text-xs text-slate-600 mt-0.5">
                                কিস্তি অপারেটর: <span className="font-semibold text-slate-800">{loan.operator_name || loan.guarantor_name || 'প্রকল্প সরাসরি'}</span>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <PaidDueSeal
                                status={loan.status === 'closed' || due <= 0 ? 'paid' : loan.paid_amount > 0 ? 'partial' : 'due'}
                                dueAmount={due}
                                compact
                              />
                              {(loan.status === 'closed' || due <= 0) && (
                                <span className="text-[11px] font-bold text-emerald-700">সম্পন্ন · Successful</span>
                              )}
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between text-xs mb-1.5">
                              <span className="text-slate-600">
                                পরিশোধিত কিস্তি:{' '}
                                <strong className="font-mono tabular-nums text-slate-900">
                                  {toBanglaDigits(loan.paid_installments)} / {toBanglaDigits(loan.total_installments)}
                                </strong>
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-[#0B5D38]">
                                {toBanglaDigits(pct)}%
                              </span>
                            </div>
                            <div className="h-2.5 w-full bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0B5D38] transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 text-xs">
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
                                className={`font-mono tabular-nums font-semibold mt-0.5 ${
                                  loan.status === 'closed' || due <= 0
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
                            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5">
                              মন্তব্য: {loan.notes}
                            </div>
                          )}

                          {loan.status !== 'closed' && (
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                              <div className="text-xs text-slate-600 space-y-0.5">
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
                              </div>
                              <button
                                type="button"
                                onClick={() => openPaymentModal(loan, activeLedger.member.phone)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                অনলাইনে কিস্তি দিন
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  </div>
                )}

                <div>
                  <h3 className="text-base font-semibold text-slate-900 mb-3">কিস্তি পরিশোধের ইতিহাস</h3>
                  {activeLedger.installments.length === 0 ? (
                    <p className="text-sm text-slate-500">এখনো কোনো কিস্তি জমা হয়নি।</p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">রসিদ নং</th>
                            <th className="px-4 py-2.5 font-semibold">তারিখ</th>
                            <th className="px-4 py-2.5 font-semibold">কিস্তি নং</th>
                            <th className="px-4 py-2.5 font-semibold">মাধ্যম / TrxID</th>
                            <th className="px-4 py-2.5 font-semibold text-right">টাকার পরিমাণ</th>
                            <th className="px-4 py-2.5 font-semibold text-right">রসিদ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {activeLedger.installments.map((ins) => (
                            <tr key={ins.id} className="hover:bg-slate-50">
                              <td className="px-4 py-2.5 font-mono text-slate-800">{ins.receipt_no}</td>
                              <td className="px-4 py-2.5 font-sans text-slate-600">{formatBanglaDate(ins.paid_at)}</td>
                              <td className="px-4 py-2.5 font-mono tabular-nums">{toBanglaDigits(ins.installment_no)} তম</td>
                              <td className="px-4 py-2.5 uppercase text-slate-600">
                                {ins.payment_method} {ins.trx_id ? `· ${ins.trx_id}` : ''}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0B5D38]">
                                {formatBDT(ins.amount)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrintData({
                                      member: activeLedger.member,
                                      loan: activeLedger.loans.find((l) => l.id === ins.loan_id) || activeLedger.loans[0],
                                      allLoans: activeLedger.loans,
                                      installment: ins,
                                      allInstallments: activeLedger.installments,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[#0B5D38] hover:underline font-medium"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  প্রিন্ট
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {activeLedger.pendingRequests.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">অনলাইন পেমেন্ট অনুরোধসমূহ</h3>
                    <div className="space-y-2">
                      {activeLedger.pendingRequests.map((pr) => (
                        <div
                          key={pr.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <div>
                            <span className="font-mono font-semibold uppercase">{pr.method}</span> · TrxID:{' '}
                            <span className="font-mono">{pr.trx_id}</span> ·{' '}
                            <span className="font-mono tabular-nums font-semibold">{formatBDT(pr.amount)}</span>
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
                  </div>
                )}
              </div>
            )}

          </div>
        </section>

        {/* SECTION: About Us / Who We Are (আমরা কারা ও আমাদের লক্ষ্য) */}
        <section id="about" className="py-16 sm:py-20 bg-[#F5F8F6] border-b border-[#DCE5DF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0D7048]">
                    <span>{siteContent.about.kicker}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#68776F] font-normal">স্থাপিত: {siteContent.about.established}</span>
                  </div>
                  <h2 className="public-heading text-2xl sm:text-[34px] font-bold text-[#043B29] leading-[1.3] text-balance">
                    {siteContent.about.title}
                  </h2>
                  <p className="text-base sm:text-[17px] text-[#24352D] leading-[1.75]">{siteContent.about.description}</p>
                </div>

                <div className="p-5 sm:p-6 bg-white border border-[#DCE5DF] rounded-xl space-y-1.5">
                  <div className="text-xs font-semibold text-[#FF861B]">আমাদের রূপকল্প (Vision)</div>
                  <p className="text-sm sm:text-base font-medium text-[#24352D] leading-relaxed">{siteContent.about.vision}</p>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-[#DCE5DF] bg-white">
                  {(() => {
                    const aboutGraphic = resolveIllustrationVariant(siteContent.about.imageUrl, 'about-unity');
                    if (aboutGraphic) {
                      return (
                        <EditorialGraphic
                          variant={aboutGraphic === 'river-commerce' ? 'about-unity' : aboutGraphic}
                          mode="card"
                        />
                      );
                    }
                    return (
                      <img
                        src={siteContent.about.imageUrl}
                        alt={siteContent.about.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    );
                  })()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-[#DCE5DF]">
              {siteContent.about.pillars.map((pillar, idx) => (
                <div key={idx} className="bg-white border border-[#DCE5DF] rounded-xl p-5 sm:p-6 space-y-2">
                  <div className="text-xs font-mono text-[#064B32] font-bold">
                    {toBanglaDigits(String(idx + 1).padStart(2, '0'))}.
                  </div>
                  <h3 className="public-heading text-lg font-bold text-[#043B29]">{pillar.title}</h3>
                  <p className="text-sm sm:text-[15px] text-[#68776F] leading-relaxed">{pillar.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION: What We Do (আমাদের সেবাসমূহ — সুষম ২×২ গ্রিড ও পরিচ্ছন্ন ইলাস্ট্রেশন) */}
        <section id="what-we-do" className="py-16 sm:py-20 bg-white border-b border-[#DCE5DF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2.5">
              <div className="text-xs sm:text-sm font-semibold text-[#0D7048]">{siteContent.whatWeDo.kicker}</div>
              <h2 className="public-heading text-2xl sm:text-[34px] font-bold text-[#043B29] leading-[1.3] text-balance">
                {siteContent.whatWeDo.title}
              </h2>
              <p className="text-base sm:text-[17px] text-[#68776F] leading-relaxed">{siteContent.whatWeDo.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {siteContent.whatWeDo.programs.map((prog, idx) => {
                const progFallbackMap: IllustrationVariant[] = [
                  'shop-capital',
                  'women-enterprise',
                  'agri-farm',
                  'digital-passbook',
                ];
                const progGraphic = resolveIllustrationVariant(
                  prog.imageUrl,
                  progFallbackMap[idx % progFallbackMap.length]
                );
                return (
                  <article
                    key={prog.code + idx}
                    className="bg-[#F5F8F6] border border-[#DCE5DF] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#0D7048]/50 transition-colors"
                  >
                    <div className="h-52 sm:h-56 overflow-hidden bg-white border-b border-[#DCE5DF]">
                      {progGraphic ? (
                        <EditorialGraphic variant={progGraphic} mode="card" />
                      ) : (
                        <img
                          src={prog.imageUrl}
                          alt={prog.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="p-6 space-y-2.5 flex-1 flex flex-col justify-between bg-white">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs text-[#68776F]">
                          <span className="font-mono font-bold text-[#064B32]">{prog.code}.</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#0D7048]">{prog.highlight}</span>
                        </div>
                        <h3 className="public-heading text-lg sm:text-xl font-bold text-[#043B29]">{prog.title}</h3>
                        <p className="text-sm sm:text-[15px] text-[#68776F] leading-relaxed">{prog.summary}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION: Where We Work (আমরা যেখানে কাজ করি) */}
        <section id="where-we-work" className="py-16 sm:py-20 bg-[#F5F8F6] border-b border-[#DCE5DF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-[#DCE5DF] bg-white">
                {(() => {
                  const mapGraphic = resolveIllustrationVariant(siteContent.whereWeWork.imageUrl, 'bandar-map');
                  if (mapGraphic) {
                    return <EditorialGraphic variant={mapGraphic} mode="card" />;
                  }
                  return (
                    <img
                      src={siteContent.whereWeWork.imageUrl}
                      alt={siteContent.whereWeWork.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  );
                })()}
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-3">
                <div className="text-xs sm:text-sm font-semibold text-[#0D7048]">{siteContent.whereWeWork.kicker}</div>
                <h2 className="public-heading text-2xl sm:text-[34px] font-bold text-[#043B29] leading-[1.3] text-balance">
                  {siteContent.whereWeWork.title}
                </h2>
                <p className="text-base sm:text-[17px] text-[#68776F] leading-[1.7]">
                  {siteContent.whereWeWork.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {siteContent.whereWeWork.regions.map((region, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-white border border-[#DCE5DF] rounded-xl text-sm font-medium text-[#24352D] flex items-center gap-2.5"
                  >
                    <MapPin className="w-4 h-4 text-[#FF861B] shrink-0" />
                    <span>{region}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION: Interactive Loan & Installment Estimator + 4-Step Loan Process */}
        <section id="calculator" className="py-16 sm:py-20 bg-white border-b border-[#DCE5DF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-16">
            {(() => {
              // Transparent illustrative calculation (20% annual rate proportional to months)
              const annualRate = 0.2;
              const profitAmount = Math.round(calcAmount * annualRate * (calcMonths / 12));
              const totalPayable = calcAmount + profitAmount;
              const totalInstallments = calcFreq === 'monthly' ? calcMonths : Math.round((calcMonths * 52) / 12);
              const perInstallment = Math.round(totalPayable / Math.max(1, totalInstallments));

              return (
                <div className="bg-[#F5F8F6] border border-[#DCE5DF] rounded-2xl p-6 sm:p-8 lg:p-10">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-7 space-y-6">
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0D7048]">
                          <Calculator className="w-4 h-4" />
                          <span>সহজ কিস্তি ক্যালকুলেটর</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#68776F] font-normal">স্বচ্ছ আনুমানিক হিসাব</span>
                        </div>
                        <h2 className="public-heading text-2xl sm:text-[34px] font-bold text-[#043B29] leading-[1.3] text-balance">
                          আপনার সম্ভাব্য ঋণ ও কিস্তির পরিমাণ নিজেই হিসাব করে নিন
                        </h2>
                        <p className="text-sm sm:text-base text-[#68776F] leading-relaxed">
                          ব্যবসা, দোকান, খামার বা পারিবারিক উদ্যোগের জন্য কত টাকা মূলধন নিলে প্রতি মাসে বা সপ্তাহে কত কিস্তি পড়বে তা আগে থেকেই দেখে নিন।
                        </p>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <div className="flex items-center justify-between text-xs sm:text-sm mb-2">
                            <span className="font-medium text-[#24352D]">ঋণের মূলধন পরিমাণ</span>
                            <span className="font-mono tabular-nums font-bold text-lg text-[#064B32]">
                              {formatBDT(calcAmount)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={10000}
                            max={100000}
                            step={5000}
                            value={calcAmount}
                            onChange={(e) => setCalcAmount(Number(e.target.value))}
                            aria-label="ঋণের পরিমাণ নির্বাচন করুন"
                            className="w-full accent-[#064B32] cursor-pointer"
                          />
                          <div className="flex flex-wrap gap-2 mt-2.5">
                            {[10000, 20000, 30000, 50000, 75000, 100000].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setCalcAmount(preset)}
                                className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border transition-colors whitespace-nowrap ${
                                  calcAmount === preset
                                    ? 'bg-[#064B32] text-white border-[#064B32] font-semibold'
                                    : 'bg-white text-[#24352D] border-[#DCE5DF] hover:bg-[#EDF3EF]'
                                }`}
                              >
                                {formatBDT(preset)}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                          <div>
                            <div className="text-xs font-medium text-[#24352D] mb-1.5">পরিশোধের মেয়াদ</div>
                            <div className="grid grid-cols-3 gap-1.5 p-1 bg-white border border-[#DCE5DF] rounded-lg">
                              {([6, 12, 18] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setCalcMonths(m)}
                                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                                    calcMonths === m
                                      ? 'bg-[#064B32] text-white'
                                      : 'text-[#68776F] hover:text-[#24352D]'
                                  }`}
                                >
                                  {toBanglaDigits(m)} মাস
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <div className="text-xs font-medium text-[#24352D] mb-1.5">কিস্তির ধরন</div>
                            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-[#DCE5DF] rounded-lg">
                              <button
                                type="button"
                                onClick={() => setCalcFreq('monthly')}
                                className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                                  calcFreq === 'monthly'
                                    ? 'bg-[#064B32] text-white'
                                    : 'text-[#68776F] hover:text-[#24352D]'
                                }`}
                              >
                                মাসিক কিস্তি
                              </button>
                              <button
                                type="button"
                                onClick={() => setCalcFreq('weekly')}
                                className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                                  calcFreq === 'weekly'
                                    ? 'bg-[#064B32] text-white'
                                    : 'text-[#68776F] hover:text-[#24352D]'
                                }`}
                              >
                                সাপ্তাহিক কিস্তি
                              </button>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#24352D] mb-1.5">ঋণের উদ্দেশ্য</label>
                          <select
                            value={calcPurpose}
                            onChange={(e) => setCalcPurpose(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                          >
                            <option value="ক্ষুদ্র ব্যবসা ও দোকান মূলধন">ক্ষুদ্র ব্যবসা ও দোকান মূলধন</option>
                            <option value="নারী উদ্যোক্তা ও কুটির শিল্প">নারী উদ্যোক্তা ও কুটির শিল্প (সেলাই / বুটিক)</option>
                            <option value="কৃষি, সবজি চাষ ও খামার">কৃষি, মৌসুমি সবজি চাষ ও পোল্ট্রি-মৎস্য খামার</option>
                            <option value="ক্ষুদ্র পরিবহন ও যন্ত্রপাতি ক্রয়">ক্ষুদ্র পরিবহন (ভ্যান / ইজিবাইক) ও যন্ত্রপাতি</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Right Output Summary */}
                    <div className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-xl p-6 space-y-5">
                      <div>
                        <div className="text-xs font-semibold text-[#68776F]">
                          প্রতি {calcFreq === 'monthly' ? 'মাসে' : 'সপ্তাহে'} আনুমানিক কিস্তি
                        </div>
                        <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[#064B32] mt-1">
                          {formatBDT(perInstallment)}
                        </div>
                        <div className="text-xs text-[#68776F] mt-1">
                          মোট {toBanglaDigits(totalInstallments)}টি কিস্তি · মেয়াদ {toBanglaDigits(calcMonths)} মাস
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-4 border-t border-[#EDF2EE] text-xs sm:text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-[#68776F]">আসল ঋণ (Principal)</span>
                          <span className="font-mono tabular-nums font-semibold text-[#24352D]">{formatBDT(calcAmount)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#68776F]">প্রকল্প সার্ভিস চার্জ (বার্ষিক ২০% হারে)</span>
                          <span className="font-mono tabular-nums font-semibold text-[#24352D]">{formatBDT(profitAmount)}</span>
                        </div>
                        <div className="flex items-center justify-between pt-2.5 border-t border-[#EDF2EE]">
                          <span className="font-semibold text-[#043B29]">সর্বমোট পরিশোধযোগ্য</span>
                          <span className="font-mono tabular-nums font-bold text-[#043B29]">{formatBDT(totalPayable)}</span>
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setContactForm((prev) => ({
                              ...prev,
                              subject: `${formatBDT(calcAmount)} ঋণের আবেদন ও তথ্য (${calcPurpose})`,
                              message: `আমি ${calcPurpose} খাতে ${toBanglaDigits(calcMonths)} মাস মেয়াদী (${
                                calcFreq === 'monthly' ? 'মাসিক' : 'সাপ্তাহিক'
                              } কিস্তি: প্রায় ${formatBDT(perInstallment)}) ${formatBDT(
                                calcAmount
                              )} টাকা ঋণ নেওয়ার শর্তাবলি সম্পর্কে জানতে আগ্রহী।`,
                            }));
                            document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#FF861B] hover:bg-[#E87410] rounded-lg transition-colors"
                        >
                          এই ঋণের জন্য আবেদন / তথ্য চান
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        {!authUser && (
                          <button
                            type="button"
                            onClick={() => openAuthModal('register')}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#064B32] bg-white hover:bg-[#F5F8F6] border border-[#064B32] rounded-lg transition-colors"
                          >
                            <UserPlus className="w-4 h-4" />
                            সরাসরি নতুন সদস্য নিবন্ধন করুন
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#68776F] leading-relaxed">
                        * চূড়ান্ত ঋণের পরিমাণ ও কিস্তি সূচি সরেজমিন যাচাই ও সদস্যের ব্যবসার সক্ষমতার ভিত্তিতে অনুমোদিত হয়। কোনো গোপন ফি বা আবেদন ফি নেই।
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 4-Step Loan Process & Requirements */}
            <div id="process" className="space-y-8">
              <div className="max-w-2xl space-y-2.5">
                <div className="text-xs sm:text-sm font-semibold text-[#0D7048]">সহজ ও স্বচ্ছ প্রক্রিয়া</div>
                <h2 className="public-heading text-2xl sm:text-[34px] font-bold text-[#043B29] leading-[1.3] text-balance">
                  চারটি সহজ ধাপে ঋণ গ্রহণ ও ডিজিটাল পাসবুক সুবিধা
                </h2>
                <p className="text-sm sm:text-base text-[#68776F]">
                  অপ্রয়োজনীয় কাগজপত্র বা জটিলতা ছাড়াই দ্রুত সময়ে মূলধন পেতে আমাদের নির্ধারিত নিয়মাবলি অনুসরণ করুন।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    step: '০১',
                    title: 'প্রাথমিক আবেদন ও পরামর্শ',
                    desc: 'ওয়েবসাইটে সদস্য নিবন্ধন করুন অথবা সরাসরি শাখা অফিসে এসে আপনার ব্যবসা ও প্রয়োজনীয় মূলধন সম্পর্কে জানান।',
                  },
                  {
                    step: '০২',
                    title: 'কাগজপত্র ও সরেজমিন যাচাই',
                    desc: 'মাঠ কর্মকর্তা আপনার দোকান/ব্যবসাস্থল পরিদর্শন করে জাতীয় পরিচয়পত্র ও নমিনির তথ্য যাচাই করবেন।',
                  },
                  {
                    step: '০৩',
                    title: 'দ্রুত অনুমোদন ও মূলধন প্রদান',
                    desc: 'যাচাই শেষ হওয়ার ২৪–৪৮ ঘণ্টার মধ্যে ঋণ অনুমোদিত হয় এবং নিজস্ব SMP আইডিসহ মূলধন হস্তান্তর করা হয়।',
                  },
                  {
                    step: '০৪',
                    title: 'সহজ কিস্তি ও অনলাইন পাসবুক',
                    desc: 'মাঠে নগদ কিংবা ঘরে বসে বিকাশ, নগদ, রকেট বা বাংলা QR-এ কিস্তি জমা দিয়ে তাৎক্ষণিক A4 রসিদ সংগ্রহ করুন।',
                  },
                ].map((item) => (
                  <div key={item.step} className="bg-[#F5F8F6] border border-[#DCE5DF] rounded-xl p-5 sm:p-6 space-y-2.5">
                    <div className="text-xs font-mono font-bold text-[#FF861B]">{item.step}.</div>
                    <h3 className="public-heading text-base sm:text-lg font-bold text-[#043B29]">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-[#68776F] leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#043B29]">
                    <FileText className="w-4 h-4 text-[#064B32]" />
                    <span>ঋণের আবেদনের জন্য প্রয়োজনীয় কাগজপত্র</span>
                  </div>
                  <ul className="space-y-2.5 text-sm text-[#24352D]">
                    {[
                      'আবেদনকারীর জাতীয় পরিচয়পত্রের (NID) ফটোকপি ও সচল মোবাইল নম্বর',
                      'সদ্য তোলা ১ কপি পাসপোর্ট সাইজের রঙিন ছবি',
                      'বর্তমান বসবাসের ঠিকানা ও চলমান ক্ষুদ্র ব্যবসা/আয়ের উৎসের বিবরণ',
                      'একজন স্থানীয় পরিচিত জামিনদার বা নমিনির নাম ও মোবাইল নম্বর',
                    ].map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#064B32] mt-0.5 shrink-0" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#043B29]">
                    <ShieldCheck className="w-4 h-4 text-[#064B32]" />
                    <span>স্বচ্ছতা, নীতিমালা ও গ্রাহক-সুরক্ষা</span>
                  </div>
                  <ul className="space-y-2.5 text-sm text-[#24352D]">
                    {[
                      'কোনো গোপন সার্ভিস চার্জ, ফর্ম ফি বা আগাম কর্তন ছাড়াই পূর্ণ ঋণ প্রদান',
                      'প্রতিটি কিস্তি পরিশোধের পর অনলাইনে যাচাইযোগ্য রসিদ ও A4 পাসবুক',
                      'বিকাশ, নগদ, রকেট, ব্যাংক ও বাংলা QR-এর মাধ্যমে ঘরে বসে কিস্তি পরিশোধ',
                      'সদস্য যেকোনো সময় নাম বা SMP আইডি দিয়ে বকেয়া ও পরবর্তী তারিখ দেখতে পারবেন',
                    ].map((pledge, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#FF861B] mt-0.5 shrink-0" />
                        <span>{pledge}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-[#EDF2EE] flex flex-wrap items-center gap-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setPolicyModal('terms')}
                      className="font-semibold text-[#064B32] hover:underline inline-flex items-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      ঋণের শর্তাবলি ও চার্জ নীতি
                    </button>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('privacy')}
                      className="font-semibold text-[#064B32] hover:underline inline-flex items-center gap-1"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      তথ্য সুরক্ষা ও গোপনীয়তা নীতি
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION: Frequently Asked Questions (সাধারণ প্রশ্নোত্তর) */}
        <section id="faq" className="py-16 sm:py-20 bg-[#F5F8F6] border-b border-[#DCE5DF]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="space-y-2.5">
              <div className="text-xs sm:text-sm font-semibold text-[#0D7048]">গ্রাহকদের সাধারণ জিজ্ঞাসা</div>
              <h2 className="public-heading text-2xl sm:text-[34px] font-bold text-[#043B29] leading-[1.3] text-balance">
                প্রায়শই জিজ্ঞাসিত প্রশ্ন ও উত্তর
              </h2>
            </div>

            <div className="divide-y divide-[#DCE5DF] border border-[#DCE5DF] rounded-2xl overflow-hidden bg-white">
              {[
                {
                  q: 'নতুন সদস্য হয়ে ঋণ নিতে কতদিন সময় লাগে এবং কীভাবে শুরু করব?',
                  a: 'আপনি এই ওয়েবসাইটের "সদস্য নিবন্ধন" বাটনে ক্লিক করে প্রাথমিক অ্যাকাউন্ট খুলতে পারেন অথবা সরাসরি যোগাযোগ ফর্মে আপনার নাম, মোবাইল নম্বর ও ব্যবসার তথ্য পাঠাতে পারেন। মাঠ কর্মকর্তার সরেজমিন যাচাই ও কাগজপত্র নিশ্চিত হওয়ার ২৪ থেকে ৪৮ ঘণ্টার মধ্যেই ঋণ অনুমোদন ও প্রদান করা হয়।',
                },
                {
                  q: 'আমার SMP আইডি মনে না থাকলে কিস্তি ও বকেয়া কীভাবে যাচাই করব?',
                  a: 'উপরের "কিস্তি যাচাই" সার্চ বক্সে শুধু আপনার নাম (যেমন: রনি বা করিম), পিতার/স্বামীর নাম, এলাকার নাম অথবা নিবন্ধিত মোবাইল নম্বর লিখে খুঁজুন। একই নামে একাধিক সদস্য থাকলে পিতার নাম ও ঠিকানা দেখে সহজেই নিজের হিসাব নির্বাচন করতে পারবেন।',
                },
                {
                  q: 'ঘরে বসে বিকাশ, নগদ, রকেট বা বাংলা QR-এ কিস্তি জমা দিলে কীভাবে বুঝব জমা হয়েছে?',
                  a: 'আপনার হিসাব খোলার পর "অনলাইনে কিস্তি দিন" বাটনে ক্লিক করে পেমেন্ট মাধ্যম, টাকার পরিমাণ ও ট্রানজেকশন আইডি (TrxID) সাবমিট করুন। অ্যাডমিন যাচাই করে অনুমোদন দেওয়ার সাথে সাথে আপনার ডিজিটাল পাসবুকে কিস্তি যুক্ত হয়ে যাবে এবং সাথে সাথে রসিদ প্রিন্ট করতে পারবেন।',
                },
                {
                  q: 'আগে থেকেই সূর্যোদয়ে আমার ঋণ চলমান আছে—আমি কি অনলাইন প্রোফাইল পাসওয়ার্ড নিতে পারি?',
                  a: 'হ্যাঁ! "গ্রাহক লগইন" বাটনে ক্লিক করে "পুরোনো সক্রিয়" ট্যাবে যান। সেখানে আপনার SMP সদস্য কোড ও নিবন্ধিত মোবাইল নম্বর দিয়ে যাচাই করলেই তাৎক্ষণিক আপনার নিজস্ব লগইন পাসওয়ার্ড তৈরি হয়ে যাবে এবং সম্পূর্ণ A–Z প্রোফাইল দেখতে পারবেন।',
                },
                {
                  q: 'কোনো মাসে ব্যবসা বা পারিবারিক সমস্যার কারণে নির্ধারিত তারিখে কিস্তি দিতে না পারলে করণীয় কী?',
                  a: 'নির্ধারিত তারিখের আগে আপনার এলাকার নির্ধারিত কিস্তি অপারেটর বা অফিস নম্বরে যোগাযোগ করে বিষয়টি জানিয়ে রাখুন। আমরা মানবিক দৃষ্টিভঙ্গিতে পরামর্শ ও সমন্বয়ের মাধ্যমে সমাধানের চেষ্টা করি; পরবর্তী কিস্তির তারিখ আপনার পাসবুকে স্পষ্টভাবে প্রদর্শিত থাকে।',
                },
              ].map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx} className="bg-white">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F5F8F6] transition-colors"
                    >
                      <span className="text-sm sm:text-base font-semibold text-[#24352D]">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#68776F] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#064B32]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 sm:px-6 pb-5 text-sm sm:text-[15px] text-[#68776F] leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION: Contact Us & Inquiry Form (যোগাযোগ) */}
        <section id="contact" className="py-16 sm:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-2.5">
                <div className="text-xs sm:text-sm font-semibold text-[#0D7048]">{siteContent.contact.kicker}</div>
                <h2 className="public-heading text-2xl sm:text-[34px] font-bold text-[#043B29] leading-[1.3] text-balance">
                  {siteContent.contact.title}
                </h2>
                <p className="text-sm sm:text-base text-[#68776F] leading-relaxed">
                  {siteContent.contact.description}
                </p>
              </div>

              <div className="space-y-4 text-sm text-[#24352D] bg-[#F5F8F6] border border-[#DCE5DF] rounded-2xl p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#064B32] mt-1 shrink-0" />
                  <div>
                    <div className="text-xs text-[#68776F]">প্রধান কার্যালয় ও শাখা অফিস</div>
                    <div className="font-medium text-[#043B29]">{siteContent.contact.address}</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#064B32] mt-1 shrink-0" />
                  <div>
                    <div className="text-xs text-[#68776F]">হটলাইন ও হোয়াটসঅ্যাপ সহায়তা</div>
                    <div className="font-mono font-medium text-[#043B29]">{siteContent.contact.phone}</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#064B32] mt-1 shrink-0" />
                  <div>
                    <div className="text-xs text-[#68776F]">ইমেইল</div>
                    <div className="font-mono font-medium text-[#043B29]">{siteContent.contact.email}</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#064B32] mt-1 shrink-0" />
                  <div>
                    <div className="text-xs text-[#68776F]">অফিস সময়</div>
                    <div className="font-medium text-[#043B29]">{siteContent.contact.hours}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleContactSubmit}
                className="bg-[#F5F8F6] border border-[#DCE5DF] rounded-2xl p-6 sm:p-8 space-y-4"
              >
                <h3 className="public-heading text-xl font-bold text-[#043B29]">সরাসরি বার্তা ও অভিযোগ সহায়তা</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">আপনার নাম *</label>
                    <input
                      type="text"
                      required
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      placeholder="পূর্ণ নাম লিখুন"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">মোবাইল নম্বর *</label>
                    <input
                      type="text"
                      required
                      value={contactForm.phone}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                      placeholder="017XXXXXXXX"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#24352D] mb-1">বিষয়</label>
                  <input
                    type="text"
                    value={contactForm.subject}
                    onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                    placeholder="যেমন: নতুন ঋণ আবেদন / কিস্তি সংক্রান্ত তথ্য / সহায়তা"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#24352D] mb-1">আপনার বার্তা *</label>
                  <textarea
                    rows={4}
                    required
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    placeholder="বিস্তারিত লিখুন..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                  />
                </div>
                {contactReply && (
                  <div
                    className={`p-3 rounded-lg text-xs border ${
                      contactReply.ok
                        ? 'bg-emerald-50 border-emerald-200 text-[#064B32]'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {contactReply.text}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={contactSending}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors"
                >
                  <Send className="w-4 h-4" />
                  {contactSending ? 'পাঠানো হচ্ছে...' : 'বার্তা পাঠান'}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Deep Green Institutional Footer */}
      <footer className="bg-[#043B29] text-white border-t border-[#064B32]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/assets/aistudio/app-icon-favicon_77865b28.svg"
                alt="সূর্যোদয়"
                className="w-8 h-8 rounded-lg bg-white p-1 object-contain"
              />
              <div>
                <div className="public-heading text-lg font-bold text-white">{siteContent.siteTitle}</div>
                <div className="text-xs text-emerald-200">{siteContent.motto}</div>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-emerald-100/80 leading-relaxed max-w-md">
              বন্দর, নারায়ণগঞ্জ-১৪০০ অঞ্চলের ক্ষুদ্র ব্যবসায়ী, নারী উদ্যোক্তা ও শ্রমজীবী পরিবারের জন্য স্বচ্ছ ডিজিটাল পাসবুক ও সহজ শর্তে মূলধন সহায়তা।
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-xs sm:text-sm">
            <div className="font-semibold text-white">গুরুত্বপূর্ণ লিংক</div>
            <div className="flex flex-col gap-2 text-emerald-100/85">
              <a href="#lookup" className="hover:text-[#FF861B] transition-colors">তাৎক্ষণিক কিস্তি যাচাই</a>
              <a href="#about" className="hover:text-[#FF861B] transition-colors">আমাদের সম্পর্কে</a>
              <a href="#what-we-do" className="hover:text-[#FF861B] transition-colors">ঋণ কর্মসূচি ও সেবা</a>
              <a href="#calculator" className="hover:text-[#FF861B] transition-colors">কিস্তি ক্যালকুলেটর</a>
              <a href="#faq" className="hover:text-[#FF861B] transition-colors">সাধারণ জিজ্ঞাসা</a>
            </div>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-xs sm:text-sm">
            <div className="font-semibold text-white">শাখা অফিস ও নীতিমালা</div>
            <div className="space-y-1.5 text-emerald-100/85">
              <div>{siteContent.contact.address}</div>
              <div className="font-mono">{siteContent.contact.phone} · {siteContent.contact.email}</div>
              <div>{siteContent.contact.hours}</div>
            </div>
            <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setPolicyModal('privacy')}
                className="text-emerald-200 hover:text-white underline underline-offset-4"
              >
                গোপনীয়তা নীতি (Privacy Policy)
              </button>
              <button
                type="button"
                onClick={() => setPolicyModal('terms')}
                className="text-emerald-200 hover:text-white underline underline-offset-4"
              >
                শর্তাবলি (Terms)
              </button>
              {!authUser && (
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="text-[#FF861B] font-semibold hover:underline"
                >
                  সদস্য নিবন্ধন
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-emerald-100/75">
            <span>© {toBanglaDigits(2026)} {siteContent.siteTitle} — সর্বস্বত্ব সংরক্ষিত</span>
            <span>স্থাপিত: {siteContent.about.established} · বন্দর, নারায়ণগঞ্জ-১৪০০</span>
          </div>
        </div>
      </footer>

      {/* Online Payment Gateway Modal */}
      {payLoan && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPayLoan(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div className="bg-white rounded-2xl border border-[#DCE5DF] w-full max-w-md max-h-[86dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-[#DCE5DF] bg-[#F5F8F6]">
              <div>
                <h3 className="public-heading text-base font-bold text-[#043B29]">অনলাইন কিস্তি পেমেন্ট গেটওয়ে</h3>
                <p className="text-xs text-[#68776F]">ঋণ কোড: {payLoan.loan_code}</p>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setPayLoan(null)}
                className="p-2 text-red-700 hover:bg-red-50 border border-red-200 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="p-5 space-y-4 text-sm overflow-y-auto flex-1">
              {paySuccessMsg ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
                    {paySuccessMsg}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayLoan(null)}
                    className="w-full py-2.5 bg-[#064B32] hover:bg-[#043B29] text-white font-semibold rounded-lg"
                  >
                    ঠিক আছে
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1.5">পেমেন্ট মাধ্যম নির্বাচন করুন</label>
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
                          className={`py-2 px-1 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                            payMethod === m.id
                              ? 'bg-[#064B32] text-white border-[#064B32]'
                              : 'bg-[#F5F8F6] text-[#24352D] border-[#DCE5DF] hover:bg-[#E7EFEA]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {payMethod === 'bangla_qr' ? (
                    <BanglaQrCard
                      merchantId={siteContent.contact.banglaQrMerchant || 'SURJODOY-BD-1400'}
                      customQrImageUrl={siteContent.contact.banglaQrImageUrl}
                      amount={Number(payAmount) || undefined}
                      memberNo={activeLedger?.member.member_no}
                      loanCode={payLoan.loan_code}
                    />
                  ) : (
                    <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-xs text-orange-950">
                      {payMethod === 'bkash' &&
                        `বিকাশ মার্চেন্ট / সেন্ড মানি নম্বর: ${siteContent.contact.bkashMerchant} (সূর্যোদয়)`}
                      {payMethod === 'nagad' &&
                        `নগদ মার্চেন্ট / সেন্ড মানি নম্বর: ${siteContent.contact.nagadMerchant} (সূর্যোদয়)`}
                      {payMethod === 'rocket' &&
                        `রকেট অ্যাকাউন্ট নম্বর: ${siteContent.contact.rocketMerchant || `${siteContent.contact.phone}-5`}`}
                      {payMethod === 'bank' &&
                        (siteContent.contact.bankDetails ||
                          'সোনালী ব্যাংক · হিসাব নং: 4401201029384 (সূর্যোদয় প্রকল্প)')}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#24352D] mb-1">টাকার পরিমাণ (৳)</label>
                      <input
                        type="number"
                        required
                        min={10}
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#24352D] mb-1">প্রেরকের নম্বর</label>
                      <input
                        type="text"
                        required
                        value={paySenderPhone}
                        onChange={(e) => setPaySenderPhone(e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">ট্রানজেকশন আইডি (TrxID)</label>
                    <input
                      type="text"
                      required
                      value={payTrxId}
                      onChange={(e) => setPayTrxId(e.target.value)}
                      placeholder="যেমন: BKS889120A"
                      className="w-full px-3 py-2 text-sm font-mono uppercase bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">মন্তব্য (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="কিস্তি সংক্রান্ত তথ্য"
                      className="w-full px-3 py-2 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg"
                    />
                  </div>

                  {payError && <div className="text-xs text-red-600">{payError}</div>}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={paySubmitting}
                      className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors disabled:opacity-60"
                    >
                      {paySubmitting ? 'জমা হচ্ছে...' : 'পেমেন্ট নিশ্চিত করুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayLoan(null)}
                      className="px-4 py-2.5 text-xs font-semibold text-[#24352D] bg-[#F5F8F6] hover:bg-[#E7EFEA] border border-[#DCE5DF] rounded-lg"
                    >
                      বন্ধ করুন
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Minimized Floating Customer Auth Bar (PC, PWA App & Phone Friendly) */}
      {authModalOpen && authModalMinimized && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 bg-[#043B29] text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-white/15">
          <span className="text-xs font-semibold whitespace-nowrap">
            {authTab === 'login' ? 'গ্রাহক সাইন-ইন' : authTab === 'activate' ? 'পুরোনো সক্রিয়' : 'সদস্য নিবন্ধন'}
          </span>
          <button
            type="button"
            onClick={() => setAuthModalMinimized(false)}
            aria-label="বড় করুন"
            title="বড় করুন"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#FF861B] hover:bg-[#E87410] text-white rounded-md transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            খুলুন
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthModalOpen(false);
              setAuthModalMinimized(false);
            }}
            aria-label="বন্ধ করুন"
            title="বন্ধ করুন"
            className="p-1.5 text-emerald-100 hover:text-white hover:bg-white/10 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Customer Auth Modal (Easy Minimize & Close on PC, PWA App & Phone) */}
      {authModalOpen && !authModalMinimized && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setAuthModalOpen(false);
              setAuthModalMinimized(false);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div className="bg-white rounded-2xl border border-[#DCE5DF] w-full max-w-md max-h-[82dvh] sm:max-h-[86dvh] flex flex-col overflow-hidden shadow-2xl">
            {/* Sticky Header: Never scrolls away on phone or PWA app */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3 border-b border-[#DCE5DF] bg-[#F5F8F6]">
              <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE5DF] rounded-lg overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError('');
                  }}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                    authTab === 'login' ? 'bg-[#064B32] text-white' : 'text-[#68776F] hover:text-[#24352D]'
                  }`}
                >
                  সাইন-ইন
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('activate');
                    setAuthError('');
                  }}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                    authTab === 'activate' ? 'bg-[#064B32] text-white' : 'text-[#68776F] hover:text-[#24352D]'
                  }`}
                >
                  পুরোনো সক্রিয়
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError('');
                  }}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                    authTab === 'register' ? 'bg-[#FF861B] text-white' : 'text-[#68776F] hover:text-[#24352D]'
                  }`}
                >
                  নতুন নিবন্ধন
                </button>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAuthModalMinimized(true)}
                  aria-label="সংক্ষিপ্ত করুন"
                  title="সংক্ষিপ্ত করুন"
                  className="p-2 text-[#24352D] bg-white hover:bg-[#EDF3EF] border border-[#DCE5DF] rounded-lg transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalOpen(false);
                    setAuthModalMinimized(false);
                  }}
                  aria-label="বন্ধ করুন"
                  title="বন্ধ করুন"
                  className="p-2 text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {authTab === 'login' ? (
                <form onSubmit={handleLogin} className="p-4 sm:p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">
                      মোবাইল নম্বর / সদস্য নং / ইমেইল
                    </label>
                    <input
                      type="text"
                      required
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      placeholder="017XXXXXXXX বা SMP-01"
                      className="w-full px-3 py-2.5 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">পাসওয়ার্ড</label>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="আপনার পাসওয়ার্ড"
                      className="w-full px-3 py-2.5 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  {authError && <div className="text-xs text-red-600">{authError}</div>}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors"
                    >
                      {authLoading ? 'যাচাই হচ্ছে...' : 'আমার প্রোফাইলে প্রবেশ করুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(false)}
                      className="px-3.5 py-2.5 text-xs font-semibold text-[#24352D] bg-[#F5F8F6] hover:bg-[#E7EFEA] border border-[#DCE5DF] rounded-lg"
                    >
                      বন্ধ করুন
                    </button>
                  </div>
                  <div className="pt-2 border-t border-[#EDF2EE] text-center text-xs text-[#68776F]">
                    আগে থেকে ঋণ চলমান থাকলে{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('activate');
                        setAuthError('');
                      }}
                      className="text-[#064B32] font-semibold hover:underline"
                    >
                      সদস্য নং ও মোবাইল দিয়ে পাসওয়ার্ড সেট করুন
                    </button>
                  </div>
                </form>
              ) : authTab === 'activate' ? (
                <form onSubmit={handleActivateMember} className="p-4 sm:p-5 space-y-3.5">
                  <div className="p-3 bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg text-xs text-[#043B29]">
                    আগে থেকেই ঋণ নেওয়া সকল গ্রাহক আপনার <strong>SMP আইডি (যেমন SMP-01)</strong> এবং নিবন্ধিত মোবাইল নম্বর যাচাই করে নিজস্ব লগইন পাসওয়ার্ড তৈরি করতে পারবেন।
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">সদস্য / ঋণ কোড (SMP) *</label>
                    <input
                      type="text"
                      required
                      value={actLookup}
                      onChange={(e) => setActLookup(e.target.value)}
                      placeholder="যেমন: SMP-01 অথবা SMP-58"
                      className="w-full px-3 py-2 text-sm font-mono bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">নিবন্ধিত মোবাইল নম্বর *</label>
                    <input
                      type="text"
                      required
                      value={actPhone}
                      onChange={(e) => setActPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3 py-2 text-sm font-mono bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">নতুন পাসওয়ার্ড সেট করুন *</label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={actPassword}
                      onChange={(e) => setActPassword(e.target.value)}
                      placeholder="কমপক্ষে ৪ অক্ষর"
                      className="w-full px-3 py-2 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  {authError && <div className="text-xs text-red-600">{authError}</div>}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg transition-colors"
                    >
                      {authLoading ? 'সক্রিয় হচ্ছে...' : 'পাসওয়ার্ড সেট ও লগইন করুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(false)}
                      className="px-3.5 py-2.5 text-xs font-semibold text-[#24352D] bg-[#F5F8F6] hover:bg-[#E7EFEA] border border-[#DCE5DF] rounded-lg"
                    >
                      বন্ধ করুন
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="p-4 sm:p-5 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">পূর্ণ নাম *</label>
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="যেমন: মোছাঃ আমেনা বেগম"
                      className="w-full px-3 py-2 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#24352D] mb-1">মোবাইল নম্বর *</label>
                      <input
                        type="text"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#24352D] mb-1">পাসওয়ার্ড *</label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="কমপক্ষে ৪ অক্ষর"
                        className="w-full px-3 py-2 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#24352D] mb-1">পেশা / ব্যবসা</label>
                      <input
                        type="text"
                        value={regOccupation}
                        onChange={(e) => setRegOccupation(e.target.value)}
                        placeholder="মুদি দোকান / দর্জি"
                        className="w-full px-3 py-2 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#24352D] mb-1">ইমেইল (ঐচ্ছিক)</label>
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="mail@example.com"
                        className="w-full px-3 py-2 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#24352D] mb-1">ঠিকানা</label>
                    <input
                      type="text"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="গ্রাম/মহল্লা, থানা, জেলা"
                      className="w-full px-3 py-2 text-sm bg-[#F5F8F6] border border-[#DCE5DF] rounded-lg focus:outline-none focus:border-[#064B32]"
                    />
                  </div>
                  {authError && <div className="text-xs text-red-600">{authError}</div>}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#FF861B] hover:bg-[#E87410] rounded-lg transition-colors"
                    >
                      {authLoading ? 'নিবন্ধন হচ্ছে...' : 'অ্যাকাউন্ট তৈরি করুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(false)}
                      className="px-3.5 py-2.5 text-xs font-semibold text-[#24352D] bg-[#F5F8F6] hover:bg-[#E7EFEA] border border-[#DCE5DF] rounded-lg"
                    >
                      বন্ধ করুন
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Transparency, Terms & Privacy Policy Modal */}
      {policyModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPolicyModal(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div className="bg-white rounded-2xl border border-[#DCE5DF] w-full max-w-lg max-h-[82dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-[#DCE5DF] bg-[#F5F8F6]">
              <h3 className="public-heading text-base font-bold text-[#043B29]">
                {policyModal === 'privacy'
                  ? 'তথ্য সুরক্ষা ও গোপনীয়তা নীতি (Privacy Policy)'
                  : 'ঋণের শর্তাবলি ও কিস্তির নিয়মাবলি (Terms)'}
              </h3>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setPolicyModal(null)}
                className="p-2 text-red-700 hover:bg-red-50 border border-red-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm text-[#24352D] leading-relaxed overflow-y-auto">
              {policyModal === 'privacy' ? (
                <>
                  <p>
                    সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প সদস্যদের জাতীয় পরিচয়পত্র (NID), মোবাইল নম্বর, ঠিকানা ও লেনদেনের তথ্য কেবল ঋণ যাচাই, ডিজিটাল পাসবুক পরিচালনা এবং কিস্তি রসিদ সংরক্ষণের উদ্দেশ্যে ব্যবহার করে।
                  </p>
                  <p>
                    কোনো সদস্যের ব্যক্তিগত তথ্য তৃতীয় পক্ষ বা বাণিজ্যিক প্রতিষ্ঠানের সাথে শেয়ার করা হয় না। আপনি যেকোনো সময় লগইন করে নিজের প্রোফাইল ও পাসবুক তথ্য দেখতে পারেন।
                  </p>
                </>
              ) : (
                <>
                  <p>
                    ১. ঋণের আবেদন অনুমোদনের আগে মাঠ কর্মকর্তা সরেজমিনে দোকান/ব্যবসাস্থল, জাতীয় পরিচয়পত্র ও স্থানীয় নমিনির তথ্য যাচাই করেন।
                  </p>
                  <p>
                    ২. প্রকল্পের সার্ভিস চার্জ বার্ষিক ২০% হারে পূর্বনির্ধারিত ও স্বচ্ছ—কোনো গোপন ফি বা আবেদন ফি নেওয়া হয় না।
                  </p>
                  <p>
                    ৩. অনলাইনে বিকাশ, নগদ, রকেট, ব্যাংক বা বাংলা QR-এর মাধ্যমে পাঠানো প্রতিটি কিস্তির জন্য অ্যাডমিন যাচাই শেষে ডিজিটাল পাসবুক আপডেট ও A4/থার্মাল রসিদ প্রদান করা হয়।
                  </p>
                  <p>
                    ৪. কোনো মাসে বিশেষ অসুবিধা হলে নির্ধারিত তারিখের আগে কিস্তি অপারেটর বা প্রধান কার্যালয়ে যোগাযোগ করে সমন্বয় করা যায়।
                  </p>
                </>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setPolicyModal(null)}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-[#064B32] hover:bg-[#043B29] rounded-lg"
                >
                  বুঝেছি ও বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {printData && <PrintModal data={printData} onClose={() => setPrintData(null)} />}
    </div>
  );
}
