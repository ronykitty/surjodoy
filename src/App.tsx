import { useMemo, useState } from 'react';
import {
  BookOpen,
  FileSpreadsheet,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { CustomerPortalView } from './components/CustomerPortalView';
import { DashboardView } from './components/DashboardView';
import { EntrepreneursView } from './components/EntrepreneursView';
import { GuideReadmeView } from './components/GuideReadmeView';
import { LedgerAndRulesView } from './components/LedgerAndRulesView';
import { LoanDetailModal } from './components/LoanDetailModal';
import { LoansDirectoryView } from './components/LoansDirectoryView';
import { useMicrocreditStore } from './hooks/useMicrocreditStore';
import type { NavTab, OperatorId } from './types/microcredit';

const ADMIN_PIN_KEY = 'sunrise_admin_pin_v1';
const ADMIN_SESSION_KEY = 'sunrise_admin_auth_v1';

const ADMIN_NAV_ITEMS: {
  id: Exclude<NavTab, 'customer'>;
  label: string;
  subLabel: string;
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: 'dashboard',
    label: 'ড্যাশবোর্ড',
    subLabel: 'আর্থিক সারসংক্ষেপ ও চার্ট',
    icon: LayoutDashboard,
  },
  {
    id: 'loans',
    label: 'ঋণ ও কিস্তি তালিকা',
    subLabel: 'SMP-01 থেকে ১৬২টি হিসাব',
    icon: FileSpreadsheet,
  },
  {
    id: 'entrepreneurs',
    label: 'উদ্যোক্তা ও মুনাফা',
    subLabel: 'মূলধন, সঞ্চয় ও অপারেটর প্রোফাইল',
    icon: Users,
  },
  {
    id: 'ledger',
    label: 'আয়, ব্যয় ও চার্জ',
    subLabel: 'খাতা, সম্পন্ন তালিকা ও জরিমানা',
    icon: ReceiptText,
  },
  {
    id: 'guide',
    label: 'নির্দেশিকা ও সেটিংস',
    subLabel: 'README, পিন, QR ও ব্যাকআপ',
    icon: BookOpen,
  },
];

export default function App() {
  const {
    db,
    paymentConfig,
    setPaymentConfig,
    addInstallment,
    updateLoanOperator,
    addLoan,
    addLedgerEntry,
    resetToVerifiedPdfData,
    exportBackupJson,
  } = useMicrocreditStore();

  // Default ALWAYS opens on the Public Customer Frontend Website!
  const [viewMode, setViewMode] = useState<'public' | 'admin'>(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1' ? 'admin' : 'public';
    } catch {
      return 'public';
    }
  });

  const [adminPin, setAdminPin] = useState<string>(() => {
    try {
      return localStorage.getItem(ADMIN_PIN_KEY) || '2025';
    } catch {
      return '2025';
    }
  });

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinError, setPinError] = useState(false);

  const [activeAdminTab, setActiveAdminTab] = useState<Exclude<NavTab, 'customer'>>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [loansOperatorFilter, setLoansOperatorFilter] = useState<OperatorId | 'all'>('all');

  const selectedLoan = useMemo(
    () => db.loans.find((l) => l.id === selectedLoanId) ?? null,
    [db.loans, selectedLoanId]
  );

  const handleUpdateAdminPin = (nextPin: string) => {
    setAdminPin(nextPin);
    try {
      localStorage.setItem(ADMIN_PIN_KEY, nextPin);
    } catch {
      // Ignore storage error
    }
  };

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinAttempt.trim() === adminPin) {
      setPinError(false);
      setPinAttempt('');
      setShowLoginModal(false);
      setViewMode('admin');
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
      } catch {
        // Ignore session error
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setPinError(true);
    }
  };

  const handleLogoutAdmin = () => {
    setViewMode('public');
    setMobileMenuOpen(false);
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // Ignore session error
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminNavigate = (tab: NavTab) => {
    if (tab === 'customer') {
      setViewMode('public');
    } else {
      setActiveAdminTab(tab);
    }
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOperatorLoans = (operatorId: OperatorId) => {
    setLoansOperatorFilter(operatorId);
    setActiveAdminTab('loans');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // 1. PUBLIC CUSTOMER FRONTEND WEBSITE (Default landing page for everyone)
  // =========================================================================
  if (viewMode === 'public') {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
            {/* Zone 1: Single-Line Brand Wordmark */}
            <a
              href="#track"
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
                <Sun className="h-4 w-4" />
              </span>
              সূর্যোদয় ক্ষুদ্রঋণ
            </a>

            {/* Zone 2: Clean Text Navigation Links */}
            <nav
              className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
              aria-label="গ্রাহক ওয়েবসাইট নেভিগেশন"
            >
              <a
                href="#track"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                কিস্তি ট্র্যাকিং
              </a>
              <a
                href="#payment"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                অনলাইন QR
              </a>
              <a
                href="#rules"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                চার্জ ও জরিমানা
              </a>
              <a
                href="#about"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                নিয়মাবলি
              </a>
            </nav>

            {/* Zone 3: 1 Primary Action (Admin Login) */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPinError(false);
                  setShowLoginModal(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4" />
                অ্যাডমিন প্যানেল
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          <CustomerPortalView db={db} paymentConfig={paymentConfig} />
        </main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প (SMP) · ঐক্যের পথে বন্ধুর সাথে বদলে যাব বদলে দিতে...
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <a href="#track" className="hover:text-slate-900 hover:underline">
                কিস্তি যাচাই
              </a>
              <a href="#payment" className="hover:text-slate-900 hover:underline">
                বাংলা QR পেমেন্ট
              </a>
              <button
                type="button"
                onClick={() => {
                  setPinError(false);
                  setShowLoginModal(true);
                }}
                className="font-semibold text-teal-700 hover:underline"
              >
                অ্যাডমিন লগইন
              </button>
            </div>
          </div>
        </footer>

        {/* Admin PIN Modal */}
        {showLoginModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            onClick={() => setShowLoginModal(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-teal-700" />
                  <h2 className="text-base font-bold text-slate-900">অ্যাডমিন পোর্টাল প্রবেশ</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLoginModal(false)}
                  aria-label="বন্ধ করুন"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleAdminLogin} className="mt-4 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  ড্যাশবোর্ড, ১৬২টি ঋণ পরিচালনা, উদ্যোক্তা মুনাফা ও আয়-ব্যয় খাতা দেখতে
                  অ্যাডমিন পিন দিন। <span className="text-slate-500">(ডিফল্ট পিন: 2025)</span>
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    অ্যাডমিন পিন কোড
                  </label>
                  <input
                    type="password"
                    autoFocus
                    required
                    value={pinAttempt}
                    onChange={(e) => {
                      setPinAttempt(e.target.value);
                      setPinError(false);
                    }}
                    placeholder="পিন লিখুন (যেমন: 2025)"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                  {pinError && (
                    <p className="mt-1.5 text-xs font-medium text-rose-600">
                      ভুল পিন কোড! সঠিক পিন দিয়ে আবার চেষ্টা করুন।
                    </p>
                  )}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLoginModal(false)}
                    className="min-h-[42px] rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-lg bg-teal-700 px-5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    প্রবেশ করুন
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 2. AUTHENTICATED ADMIN DASHBOARD WORKSPACE
  // =========================================================================
  const activeNavMeta =
    ADMIN_NAV_ITEMS.find((n) => n.id === activeAdminTab) ?? ADMIN_NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Sun className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold text-slate-900 truncate">
              সূর্যোদয় অ্যাডমিন
            </div>
            <div className="text-[11px] font-medium text-slate-500 truncate">
              Sunrise Microcredit (SMP)
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 p-3.5" aria-label="অ্যাডমিন নেভিগেশন">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeAdminTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'loans') setLoansOperatorFilter('all');
                  handleAdminNavigate(item.id);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-teal-50 text-teal-900 border border-teal-200'
                    : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                }`}
              >
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    active ? 'text-teal-700' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div
                    className={`text-sm leading-tight truncate ${
                      active ? 'font-bold text-teal-950' : 'font-semibold text-slate-800'
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                    {item.subLabel}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-2">
          <button
            type="button"
            onClick={() => setViewMode('public')}
            className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Globe className="h-4 w-4 text-teal-700" />
            গ্রাহক ওয়েবসাইট দেখুন
          </button>
          <button
            type="button"
            onClick={handleLogoutAdmin}
            className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            লগআউট (গ্রাহক ভিউ)
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-slate-900/50"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="flex h-full w-72 max-w-[85vw] flex-col bg-white border-r border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
                  <Sun className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">সূর্যোদয় অ্যাডমিন</div>
                  <div className="text-[11px] text-slate-500">SMP ব্যবস্থাপনা</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="মেনু বন্ধ করুন"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeAdminTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'loans') setLoansOperatorFilter('all');
                      handleAdminNavigate(item.id);
                    }}
                    className={`flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-teal-50 text-teal-900 border border-teal-200'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        active ? 'text-teal-700' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{item.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.subLabel}</div>
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-slate-200 p-3 space-y-2">
              <button
                type="button"
                onClick={handleLogoutAdmin}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-800"
              >
                <LogOut className="h-4 w-4" />
                গ্রাহক ওয়েবসাইটে ফিরে যান
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-xs px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="নেভিগেশন মেনু খুলুন"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate sm:text-base">
                {activeNavMeta.label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('public')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4" />
              গ্রাহক ফ্রন্ট পেজ
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:py-6 lg:pb-10">
          {activeAdminTab === 'dashboard' && (
            <DashboardView
              db={db}
              onNavigate={handleAdminNavigate}
              onSelectLoan={(loan) => setSelectedLoanId(loan.id)}
            />
          )}

          {activeAdminTab === 'loans' && (
            <LoansDirectoryView
              key={loansOperatorFilter}
              loans={db.loans}
              isAdmin={true}
              initialOperatorFilter={loansOperatorFilter}
              onSelectLoan={(loan) => setSelectedLoanId(loan.id)}
              onAddLoan={addLoan}
            />
          )}

          {activeAdminTab === 'entrepreneurs' && (
            <EntrepreneursView
              db={db}
              onOpenOperatorLoans={handleOpenOperatorLoans}
            />
          )}

          {activeAdminTab === 'ledger' && (
            <LedgerAndRulesView
              db={db}
              isAdmin={true}
              onAddLedgerEntry={addLedgerEntry}
            />
          )}

          {activeAdminTab === 'guide' && (
            <GuideReadmeView
              isAdmin={true}
              adminPin={adminPin}
              onUpdateAdminPin={handleUpdateAdminPin}
              paymentConfig={paymentConfig}
              onUpdatePaymentConfig={setPaymentConfig}
              onExportBackup={exportBackupJson}
              onResetToSeed={resetToVerifiedPdfData}
            />
          )}

          {/* Clean Bengali Footer */}
          <footer className="mt-10 border-t border-slate-200 pt-5 text-xs text-slate-500 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প (SMP) · অ্যাডমিন ব্যবস্থাপনা প্যানেল
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setViewMode('public')}
                className="hover:text-slate-900 hover:underline"
              >
                গ্রাহক ফ্রন্ট পেজ
              </button>
              <button
                type="button"
                onClick={() => handleAdminNavigate('guide')}
                className="hover:text-slate-900 hover:underline"
              >
                নির্দেশিকা (README)
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Quick Bar */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden border-t border-slate-200 bg-white/95 backdrop-blur-xs"
        aria-label="মোবাইল অ্যাডমিন নেভিগেশন"
      >
        {(
          [
            { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
            { id: 'loans', label: 'ঋণ (১৬২)', icon: FileSpreadsheet },
            { id: 'entrepreneurs', label: 'উদ্যোক্তা', icon: Users },
            { id: 'ledger', label: 'আয়-ব্যয়', icon: ReceiptText },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeAdminTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleAdminNavigate(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition-colors ${
                active ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Loan Passbook Modal */}
      {selectedLoan && (
        <LoanDetailModal
          loan={selectedLoan}
          isAdmin={true}
          onClose={() => setSelectedLoanId(null)}
          onAddInstallment={addInstallment}
          onChangeOperator={updateLoanOperator}
        />
      )}
    </div>
  );
}
