import { useMemo, useState } from 'react';
import {
  BookOpen,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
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

const NAV_ITEMS: {
  id: NavTab;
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
    id: 'customer',
    label: 'গ্রাহক পোর্টাল ও QR',
    subLabel: 'কিস্তি ট্র্যাকিং ও অনলাইন পেমেন্ট',
    icon: QrCode,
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
    label: 'নির্দেশিকা (README)',
    subLabel: 'নিয়মাবলি, সেটিংস ও ব্যাকআপ',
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

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isAdmin, setIsAdmin] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [loansOperatorFilter, setLoansOperatorFilter] = useState<OperatorId | 'all'>('all');

  const selectedLoan = useMemo(
    () => db.loans.find((l) => l.id === selectedLoanId) ?? null,
    [db.loans, selectedLoanId]
  );

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOperatorLoans = (operatorId: OperatorId) => {
    setLoansOperatorFilter(operatorId);
    setActiveTab('loans');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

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
              সূর্যোদয় ক্ষুদ্রঋণ
            </div>
            <div className="text-[11px] font-medium text-slate-500 truncate">
              Sunrise Microcredit (SMP)
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 p-3.5" aria-label="প্রধান নেভিগেশন">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'loans') setLoansOperatorFilter('all');
                  handleNavigate(item.id);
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

        <div className="border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={() => setIsAdmin((v) => !v)}
            className={`flex w-full min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isAdmin
                ? 'border-teal-200 bg-teal-50/70 text-teal-900'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {isAdmin ? (
                <ShieldCheck className="h-4 w-4 text-teal-700" />
              ) : (
                <Lock className="h-4 w-4 text-slate-500" />
              )}
              {isAdmin ? 'অ্যাডমিন প্যানেল চালু' : 'শুধু দেখার মোড (গ্রাহক)'}
            </span>
            <span className="text-[11px] underline">পরিবর্তন</span>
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
                  <div className="text-sm font-bold text-slate-900">সূর্যোদয় ক্ষুদ্রঋণ</div>
                  <div className="text-[11px] text-slate-500">SMP পোর্টাল</div>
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
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'loans') setLoansOperatorFilter('all');
                      handleNavigate(item.id);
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

            <div className="border-t border-slate-200 p-3">
              <button
                type="button"
                onClick={() => setIsAdmin((v) => !v)}
                className="flex w-full min-h-[44px] items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800"
              >
                <span className="inline-flex items-center gap-2">
                  {isAdmin ? (
                    <ShieldCheck className="h-4 w-4 text-teal-700" />
                  ) : (
                    <Lock className="h-4 w-4 text-slate-500" />
                  )}
                  {isAdmin ? 'অ্যাডমিন মোড চালু' : 'গ্রাহক ভিউ মোড'}
                </span>
                <span className="text-teal-700">বদলান</span>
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
              onClick={() => handleNavigate(activeTab === 'customer' ? 'dashboard' : 'customer')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === 'customer' ? (
                <>
                  <LayoutDashboard className="h-4 w-4" />
                  ড্যাশবোর্ড
                </>
              ) : (
                <>
                  <QrCode className="h-4 w-4" />
                  গ্রাহক পোর্টাল ও QR
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:py-6 lg:pb-10">
          {activeTab === 'dashboard' && (
            <DashboardView
              db={db}
              onNavigate={handleNavigate}
              onSelectLoan={(loan) => setSelectedLoanId(loan.id)}
            />
          )}

          {activeTab === 'customer' && (
            <CustomerPortalView loans={db.loans} paymentConfig={paymentConfig} />
          )}

          {activeTab === 'loans' && (
            <LoansDirectoryView
              key={loansOperatorFilter}
              loans={db.loans}
              isAdmin={isAdmin}
              initialOperatorFilter={loansOperatorFilter}
              onSelectLoan={(loan) => setSelectedLoanId(loan.id)}
              onAddLoan={addLoan}
            />
          )}

          {activeTab === 'entrepreneurs' && (
            <EntrepreneursView
              db={db}
              onOpenOperatorLoans={handleOpenOperatorLoans}
            />
          )}

          {activeTab === 'ledger' && (
            <LedgerAndRulesView
              db={db}
              isAdmin={isAdmin}
              onAddLedgerEntry={addLedgerEntry}
            />
          )}

          {activeTab === 'guide' && (
            <GuideReadmeView
              isAdmin={isAdmin}
              paymentConfig={paymentConfig}
              onUpdatePaymentConfig={setPaymentConfig}
              onExportBackup={exportBackupJson}
              onResetToSeed={resetToVerifiedPdfData}
            />
          )}

          {/* Clean Bengali Footer */}
          <footer className="mt-10 border-t border-slate-200 pt-5 text-xs text-slate-500 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প (SMP) · ঐক্যের পথে বন্ধুর সাথে বদলে যাব বদলে দিতে...
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigate('customer')}
                className="hover:text-slate-900 hover:underline"
              >
                কিস্তি ট্র্যাকিং ও QR
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('guide')}
                className="hover:text-slate-900 hover:underline"
              >
                ব্যবহার নির্দেশিকা (README)
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Quick Bar (<= 56px tall, well under 15% viewport height) */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden border-t border-slate-200 bg-white/95 backdrop-blur-xs"
        aria-label="মোবাইল দ্রুত নেভিগেশন"
      >
        {(
          [
            { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
            { id: 'customer', label: 'ট্র্যাকিং/QR', icon: QrCode },
            { id: 'loans', label: 'ঋণ (১৬২)', icon: FileSpreadsheet },
            { id: 'entrepreneurs', label: 'উদ্যোক্তা', icon: Users },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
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
          isAdmin={isAdmin}
          onClose={() => setSelectedLoanId(null)}
          onAddInstallment={addInstallment}
          onChangeOperator={updateLoanOperator}
        />
      )}
    </div>
  );
}
