import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  BadgePercent,
  BookOpen,
  Calculator,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Maximize2,
  Menu,
  MessageCircle,
  Minus,
  Paperclip,
  Phone,
  Play,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Type,
  Unlock,
  Upload,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  convertBijoyToUnicode,
  formatBDT,
  formatBanglaDate,
  formatBanglaDateTime,
  formatBanglaTimeOnly,
  normalizeBanglaSearchText,
  toBanglaDigits,
} from '../lib/bijoy';
import { CLIENT_DEFAULT_SITE_CONTENT } from '../lib/defaultSiteContent';
import { compressImageToDataUrl } from '../lib/imageUpload';
import { buildInstallmentReminderWhatsAppUrl, getNextDueCountdown } from '../lib/installmentReminder';
import {
  BD_PHONE_ERROR_BN,
  formatWhatsAppUrl,
  getCallableBdPhone,
  isValidBdPhone,
  normalizeBdPhone,
} from '../lib/phone';
import type { ParsedLedgerRow } from '../lib/pdfImport';
import { SUPABASE_URL, checkSupabaseConnectivity } from '../lib/supabase';
import {
  AuditLogRecord,
  AuthUser,
  FounderSavingRow,
  InstallmentRecord,
  InvestorRecord,
  LoanRecord,
  MemberRecord,
  MonthLockRecord,
  OtherLedgerEntry,
  PaymentRequestRecord,
  ProfitDistributionRecord,
  SiteContent,
  TeamUserRecord,
  VisitorAnalytics,
} from '../types';
import { AvatarImg } from './AvatarImg';
import {
  CashflowChart,
  CashflowPoint,
  CollectorPerformanceChart,
  FounderCapitalBarChart,
  FounderMonthlySavingsChart,
  FundUtilizationChart,
  MonthlyRecoveryCurveChart,
  PaymentMethodAndLedgerChart,
  PortfolioDonutChart,
  RunningMonthDonutChart,
  currentYmDhaka,
  formatBanglaMonthYm,
} from './Charts';
import { CredentialSheetModal } from './CredentialSheetModal';
import { DATA_CHANGED_EVENT } from './LiveUpdateManager';
import { LoanClearanceModal } from './LoanClearanceModal';
import { PaidDueSeal, SurjodoyAutoSeal } from './OfficialSeal';
import { PaymentMethodSetupPanel } from './PaymentMethodSetupPanel';
import { PrintModal, PrintableReceiptData } from './PrintModal';
import { PWAInstallButton } from './PWAInstallPrompt';
import { QrCodeImg, downloadMemberQrPng } from './QrCodeImg';
import { QrScannerModal } from './QrScannerModal';
import { SmartReminderQueue } from './SmartReminderQueue';

function buildWhatsAppReceiptUrl(phone: string | undefined, text: string): string {
  return formatWhatsAppUrl(phone, text);
}

type AdminTab =
  | 'overview'
  | 'members'
  | 'collection'
  | 'payments'
  | 'investors'
  | 'ledger'
  | 'import'
  | 'reports'
  | 'audit'
  | 'visitors'
  | 'readme'
  | 'cms'
  | 'roles'
  | 'sql';

interface AdminConsoleProps {
  authUser: AuthUser | null;
  authToken: string | null;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onUserUpdated?: (patch: Partial<AuthUser>) => void;
  onLogout: () => void;
  onBackHome: () => void;
  onOpenInvestorPortal: () => void;
}

const CUSTOM_OPERATOR_SENTINEL = '__CUSTOM_OPERATOR__';

function OperatorSelect({
  value,
  onChange,
  options,
  required = false,
  allowClear = false,
  className = 'w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg',
}: {
  value: string;
  onChange: (nextVal: string) => void;
  options: string[];
  required?: boolean;
  allowClear?: boolean;
  className?: string;
}) {
  const [customMode, setCustomMode] = useState(false);
  const trimmed = value.trim();
  const mergedOptions = useMemo(() => {
    const set = new Set<string>(options);
    if (trimmed) set.add(trimmed);
    return Array.from(set);
  }, [options, trimmed]);

  if (customMode) {
    return (
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          placeholder="অপারেটরের নাম লিখুন"
          className={`${className} flex-1`}
        />
        <button
          type="button"
          onClick={() => setCustomMode(false)}
          className="px-2 py-1.5 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
          title="ড্রপডাউন তালিকায় ফিরে যান"
        >
          তালিকা
        </button>
      </div>
    );
  }

  return (
    <select
      value={value}
      required={required}
      onChange={(e) => {
        const next = e.target.value;
        if (next === CUSTOM_OPERATOR_SENTINEL) {
          onChange('');
          setCustomMode(true);
        } else {
          onChange(next);
        }
      }}
      className={className}
    >
      <option value="">
        {allowClear ? '— নির্ধারিত নয় (প্রকল্প সরাসরি) —' : '— অপারেটর নির্বাচন করুন —'}
      </option>
      {mergedOptions.map((op) => (
        <option key={op} value={op}>
          {op}
        </option>
      ))}
      <option value={CUSTOM_OPERATOR_SENTINEL}>+ অন্যান্য (নিজে লিখুন)</option>
    </select>
  );
}

let monthlyTargetBarAnimatedOnce = false;

function MonthlyTargetBarFill({ pct }: { pct: number }) {
  const [animateOnce, setAnimateOnce] = useState(() => {
    if (monthlyTargetBarAnimatedOnce) return false;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  });

  useEffect(() => {
    if (!animateOnce) return;
    const timer = setTimeout(() => {
      monthlyTargetBarAnimatedOnce = true;
      setAnimateOnce(false);
    }, 480);
    return () => clearTimeout(timer);
  }, [animateOnce]);

  return (
    <div
      className={`h-full bg-gradient-to-r from-[#0B5D38] via-emerald-600 to-[#F58220] rounded-full ${
        animateOnce ? 'anim-bar-x' : ''
      }`}
      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
    />
  );
}

export function AdminConsole({
  authUser,
  authToken,
  onAuthSuccess,
  onUserUpdated,
  onLogout,
  onBackHome,
  onOpenInvestorPortal,
}: AdminConsoleProps) {
  // Login State
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Workspace State
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dashSubTab, setDashSubTab] = useState<'today' | 'accounts' | 'analytics'>('today');
  const [systemNavOpen, setSystemNavOpen] = useState(false);
  const [showRecoveryCurve, setShowRecoveryCurve] = useState(false);
  const [dashPeriod, setDashPeriod] = useState<'all' | 'month' | '7d' | 'today'>('all');
  const [showCashAudit, setShowCashAudit] = useState(false);
  const [globalActionMsg, setGlobalActionMsg] = useState('');
  const [reportFilter, setReportFilter] = useState<
    'all' | 'active' | 'due' | 'closed' | 'founders' | 'ledger' | 'collectors'
  >('all');
  const [reportSearch, setReportSearch] = useState('');
  const [reportShowSeals, setReportShowSeals] = useState(true);
  const [reportAutoSeal, setReportAutoSeal] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [silentRefreshing, setSilentRefreshing] = useState(false);
  const [liveAutoRefresh, setLiveAutoRefresh] = useState(true);
  const [liveCountdown, setLiveCountdown] = useState(45);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [fontPreset, setFontPreset] = useState<'hind' | 'anek' | 'noto'>(() => {
    try {
      const saved = localStorage.getItem('surjodoy_font_preset_v2');
      return saved === 'hind' || saved === 'anek' ? saved : 'noto';
    } catch {
      return 'noto';
    }
  });
  const [showFontCompare, setShowFontCompare] = useState(false);

  const [overview, setOverview] = useState<{
    summary: Record<string, number>;
    smartMetrics?: {
      thisMonth: string;
      prevMonth: string;
      thisMonthCollected: number;
      prevMonthCollected: number;
      monthOverMonthPct: number | null;
      monthlyTargetAmount: number;
      monthlyTargetPct: number;
      meanExpense: number;
      anomalyThreshold: number;
      anomalyExpenses: Array<{
        id: number;
        serialNo: number;
        entryMonth: string;
        description: string;
        amount: number;
        ratioToAvg: number;
      }>;
    };
    portfolioHealth?: {
      collectionEfficiencyPct: number;
      runningMonthEfficiencyPct: number;
      totalOpenDue: number;
      par30Amount: number;
      par30Pct: number;
      par60Amount: number;
      par60Pct: number;
      par90Amount: number;
      par90Pct: number;
      agingBuckets: Array<{
        key: string;
        label: string;
        loanCount: number;
        dueAmount: number;
        sharePct: number;
        memberIds: number[];
        loanCodes: string[];
      }>;
    };
    reconciliationIssues?: Array<{
      loanId: number;
      loanCode: string;
      memberId: number;
      memberNo: string;
      memberName: string;
      loanPaidAmount: number;
      installmentsSum: number;
      diff: number;
    }>;
    collectorStats?: Array<{ collector: string; installmentCount: number; totalCollected: number }>;
    paymentMethodStats?: Array<{ method: string; count: number; total: number }>;
    otherLedgerMonthlySeries?: Array<{ month: string; income: number; expense: number }>;
    recentInstallments: InstallmentRecord[];
    pendingRequests: PaymentRequestRecord[];
    monthlySeries: Array<{ ym?: string; month: string; collected: number; disbursed: number; partial?: boolean }>;
    monthLocks?: MonthLockRecord[];
  } | null>(null);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [investors, setInvestors] = useState<InvestorRecord[]>([]);
  const [otherLedger, setOtherLedger] = useState<{
    income: OtherLedgerEntry[];
    expense: OtherLedgerEntry[];
    founderMonthlySavings: FounderSavingRow[];
    loanChargeRules: Array<{ range: string; fee: number }>;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [visitorAnalytics, setVisitorAnalytics] = useState<VisitorAnalytics | null>(null);
  const [activityFilter, setActivityFilter] = useState<
    'all' | 'MEMBER_LOGIN' | 'MEMBER_PORTAL_VIEW' | 'MEMBER_TRACK' | 'PAYMENT_REQUEST'
  >('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditActorFilter, setAuditActorFilter] = useState('all');
  const [auditMonthFilter, setAuditMonthFilter] = useState('all');
  const [auditDateFrom, setAuditDateFrom] = useState('');
  const [auditDateTo, setAuditDateTo] = useState('');
  const [auditLoadedLimit, setAuditLoadedLimit] = useState(500);
  const [auditLoadingAll, setAuditLoadingAll] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string>(() => {
    try {
      return localStorage.getItem('surjodoy_last_backup_at') || '';
    } catch {
      return '';
    }
  });
  const [backupReminderDismissedYm, setBackupReminderDismissedYm] = useState<string>(() => {
    try {
      return localStorage.getItem('surjodoy_backup_reminder_dismissed_ym') || '';
    } catch {
      return '';
    }
  });
  const [teamUsers, setTeamUsers] = useState<TeamUserRecord[]>([]);

  // Search, Filters & Pagination
  const [memberSearch, setMemberSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<
    | 'all'
    | 'active'
    | 'repeat'
    | 'overdue'
    | 'completed'
    | 'paid_month'
    | 'unpaid_month'
    | 'pin_missing'
    | 'pin_active'
    | 'pin_locked'
  >('all');
  const [memberOperatorFilter, setMemberOperatorFilter] = useState('all');
  const [memberSort, setMemberSort] = useState<
    'default' | 'due_desc' | 'due_asc' | 'paid_desc' | 'name_asc' | 'next_due_asc'
  >('default');
  const [agingBucketFilter, setAgingBucketFilter] = useState<{
    key: string;
    label: string;
    memberIds: number[];
  } | null>(null);
  const [drilldownModal, setDrilldownModal] = useState<{
    title: string;
    subtitle: string;
    month?: string;
    collector?: string;
    loading: boolean;
    items: InstallmentRecord[];
    totalAmount: number;
    q: string;
    sort: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
  } | null>(null);
  const [runningMonth, setRunningMonth] = useState(() => currentYmDhaka());
  const [memberPage, setMemberPage] = useState(1);
  const [detailMember, setDetailMember] = useState<MemberRecord | null>(null);
  const [profileLoanFilter, setProfileLoanFilter] = useState<'all' | number>('all');
  const [editingMemberProfile, setEditingMemberProfile] = useState(false);
  const [editMemberForm, setEditMemberForm] = useState({
    memberNo: '',
    syncLoanCode: true,
    name: '',
    fatherOrHusband: '',
    phone: '',
    email: '',
    nid: '',
    nidDocUrl: '',
    address: '',
    occupation: '',
    photoUrl: '',
    operatorName: '',
    operatorLoanId: 0,
  });
  const [confirmDeleteMemberTarget, setConfirmDeleteMemberTarget] = useState<MemberRecord | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [memberCredReveal, setMemberCredReveal] = useState<{
    memberId: number;
    memberNo: string;
    name: string;
    phone: string;
    address: string;
    operatorName: string;
    password: string;
    issuedAt?: string | null;
    issuedBy?: string | null;
  } | null>(null);
  const [pinCopied, setPinCopied] = useState(false);
  const [pinBusyId, setPinBusyId] = useState<number | null>(null);
  const [profileActionMsg, setProfileActionMsg] = useState('');
  const [copiedMemberNo, setCopiedMemberNo] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerView, setLedgerView] = useState<'income' | 'expense'>('income');
  const [newOtherEntry, setNewOtherEntry] = useState({
    entryType: 'income' as 'income' | 'expense',
    entryMonth: 'নভেম্বর ২০২৬',
    description: '',
    amount: '',
  });
  const [founderSavingModal, setFounderSavingModal] = useState<{
    id?: number;
    month: string;
    faysal: string;
    noman: string;
    tajul: string;
    ikbal: string;
    mikail: string;
  } | null>(null);
  const [savingFounderRow, setSavingFounderRow] = useState(false);
  const [ledgerActionMsg, setLedgerActionMsg] = useState('');
  const [editingLedgerRow, setEditingLedgerRow] = useState<{
    id: number;
    entryMonth: string;
    description: string;
    amount: string;
  } | null>(null);
  const [confirmDeleteLedgerId, setConfirmDeleteLedgerId] = useState<number | null>(null);

  // Loan & Installment Mistake Correction State
  const [editingLoan, setEditingLoan] = useState<{
    id: number;
    loanCode: string;
    principalAmount: string;
    interestRate: string;
    totalInstallments: string;
    frequency: 'weekly' | 'monthly' | 'daily';
    purpose: string;
    operatorName: string;
    guarantorName: string;
    guarantorPhone: string;
    guarantorNid: string;
    guarantorRelation: string;
    documentUrl: string;
    notes: string;
    nextDueDate: string;
    status: 'active' | 'closed' | 'overdue';
  } | null>(null);
  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<number | null>(null);
  const [editingInstallment, setEditingInstallment] = useState<{
    id: number;
    amount: string;
    paymentMethod: 'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank' | 'bangla_qr';
    paidAt: string;
    notes: string;
  } | null>(null);
  const [confirmDeleteInstallmentId, setConfirmDeleteInstallmentId] = useState<number | null>(null);

  // Early Loan Settlement / Rebate + Document Lightbox
  const [settleTargetLoan, setSettleTargetLoan] = useState<{ member: MemberRecord; loan: LoanRecord } | null>(null);
  const [settleRebate, setSettleRebate] = useState('0');
  const [settleMethod, setSettleMethod] = useState<'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank' | 'bangla_qr'>('cash');
  const [settleTrxId, setSettleTrxId] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [docPreview, setDocPreview] = useState<{ title: string; url: string } | null>(null);

  // Field Collection Sheet & Bulk Collect State
  const [collectionFilter, setCollectionFilter] = useState<'unpaid_month' | 'overdue' | 'all_active'>('unpaid_month');
  const [collectionSearch, setCollectionSearch] = useState('');
  const [collectionOperator, setCollectionOperator] = useState('all');
  const [todayTaskTab, setTodayTaskTab] = useState<'today' | 'overdue' | 'pending'>('today');
  const [collectionRows, setCollectionRows] = useState<
    Record<number, { selected: boolean; amount: string; method: string; note: string }>
  >({});
  const [bulkCollecting, setBulkCollecting] = useState(false);
  const [collectionError, setCollectionError] = useState('');
  const [bulkCollectResult, setBulkCollectResult] = useState<{
    collectedCount: number;
    totalAmount: number;
    receipts: Array<{
      loanId: number;
      memberId: number;
      memberName: string;
      memberNo: string;
      memberPhone: string;
      loanCode: string;
      receiptNo: string;
      amount: number;
      installmentNo: number;
      totalInstallments: number;
      remaining: number;
    }>;
  } | null>(null);

  // Flexible Month Closing Lock State
  const [monthLocks, setMonthLocks] = useState<MonthLockRecord[]>([]);
  const [lockMonthInput, setLockMonthInput] = useState(() => {
    const cur = currentYmDhaka();
    const [y, m] = cur.split('-').map(Number);
    const prev = new Date(Date.UTC(y, (m || 1) - 2, 1));
    return prev.toISOString().slice(0, 7);
  });
  const [lockNoteInput, setLockNoteInput] = useState('');
  const [togglingLockYm, setTogglingLockYm] = useState<string | null>(null);
  const [lockActionMsg, setLockActionMsg] = useState('');

  // Profit Distribution Calculator & History State
  const [profitDistributions, setProfitDistributions] = useState<ProfitDistributionRecord[]>([]);
  const [distPeriodLabel, setDistPeriodLabel] = useState(() => formatBanglaMonthYm(currentYmDhaka()));
  const [distTotalPool, setDistTotalPool] = useState('');
  const [distNote, setDistNote] = useState('');
  const [distRecordToInvestors, setDistRecordToInvestors] = useState(false);
  const [distSubmitting, setDistSubmitting] = useState(false);
  const [distActionMsg, setDistActionMsg] = useState('');

  const operatorOptions = [
    'মোঃ ফয়সাল',
    'মোঃ নোমান মিয়া',
    'মোঃ তাজুল ইসলাম',
    'মোঃ ইকবাল',
    'মোঃ মিকাইল হোসেন',
    'সাইদুল',
    'প্রকল্প সরাসরি',
  ];

  // Modals
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addMemberMinimized, setAddMemberMinimized] = useState(false);
  const [newMember, setNewMember] = useState({
    memberNo: '',
    name: '',
    fatherOrHusband: '',
    phone: '',
    nid: '',
    nidDocUrl: '',
    address: '',
    occupation: '',
    photoUrl: '',
    principalAmount: '30000',
    interestRate: '20',
    totalInstallments: '12',
    frequency: 'monthly',
    purpose: 'ক্ষুদ্র ব্যবসা মূলধন',
    operatorName: '',
    guarantorName: '',
    guarantorPhone: '',
    guarantorNid: '',
    guarantorRelation: '',
    documentUrl: '',
  });

  const [collectTarget, setCollectTarget] = useState<{ member: MemberRecord; loan: LoanRecord } | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState<'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank' | 'bangla_qr'>('cash');
  const [collectTrxId, setCollectTrxId] = useState('');
  const [collectNotes, setCollectNotes] = useState('');

  const [issueLoanMember, setIssueLoanMember] = useState<MemberRecord | null>(null);
  const [newLoanForm, setNewLoanForm] = useState({
    principalAmount: '30000',
    interestRate: '20',
    totalInstallments: '12',
    frequency: 'monthly',
    purpose: 'পুনরায় ব্যবসায়িক মূলধন',
    operatorName: '',
    guarantorName: '',
    guarantorPhone: '',
    guarantorNid: '',
    guarantorRelation: '',
    documentUrl: '',
  });

  // Investor Modals & Profile Detail
  const [addInvestorOpen, setAddInvestorOpen] = useState(false);
  const [newInv, setNewInv] = useState({
    fullName: '',
    username: '',
    password: '',
    phone: '',
    email: '',
    photoUrl: '',
    investedAmount: '',
    sharePercent: '',
  });
  const [detailInvestor, setDetailInvestor] = useState<InvestorRecord | null>(null);
  const [editingInvTx, setEditingInvTx] = useState<{
    id: number;
    txType: 'deposit' | 'savings' | 'profit' | 'withdrawal';
    amount: string;
    note: string;
    txDate: string;
  } | null>(null);
  const [confirmDeleteInvTxId, setConfirmDeleteInvTxId] = useState<number | null>(null);
  const [invActionMsg, setInvActionMsg] = useState('');
  const [editInvestorTarget, setEditInvestorTarget] = useState<InvestorRecord | null>(null);
  const [editInvForm, setEditInvForm] = useState({
    fullName: '',
    fatherName: '',
    nid: '',
    phone: '',
    email: '',
    photoUrl: '',
  });
  const [credentialReveal, setCredentialReveal] = useState<{
    title: string;
    username: string;
    password: string;
    phone?: string;
  } | null>(null);
  const [invTxTarget, setInvTxTarget] = useState<InvestorRecord | null>(null);
  const [invTxForm, setInvTxForm] = useState({
    txType: 'savings' as 'deposit' | 'savings' | 'profit' | 'withdrawal',
    amount: '',
    note: '',
  });
  const [inlineInvTx, setInlineInvTx] = useState({
    txType: 'savings' as 'deposit' | 'savings' | 'profit' | 'withdrawal',
    amount: '2000',
    note: 'মাসিক সঞ্চয় জমা',
  });
  const [modalError, setModalError] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  // Bijoy / PDF Import State
  const [importRawText, setImportRawText] = useState('');
  const [forceBijoy, setForceBijoy] = useState(true);
  const [parsedRows, setParsedRows] = useState<ParsedLedgerRow[]>([]);
  const [importStatusMsg, setImportStatusMsg] = useState('');
  const [importingPdf, setImportingPdf] = useState(false);

  // Roles & Team State (Admin & Superadmin)
  const [newTeamUser, setNewTeamUser] = useState({
    fullName: '',
    email: '',
    username: '',
    phone: '',
    password: '',
    role: 'viewer' as 'admin' | 'staff' | 'viewer' | 'superadmin',
  });

  // Superadmin SQL & IT Console State
  const [sqlQuery, setSqlQuery] = useState(
    'SELECT member_no, name, phone, status, joined_at FROM members ORDER BY id DESC LIMIT 20'
  );
  const [sqlRows, setSqlRows] = useState<Array<Record<string, unknown>>>([]);
  const [sqlError, setSqlError] = useState('');
  const [itInfo, setItInfo] = useState<{
    tables: Array<{ name: string; sql: string; count: number }>;
    supabaseUrl: string;
    supabaseDdl: string;
    nodeVersion: string;
    dbPath: string;
    dbEngine?: 'postgres' | 'sqlite';
    isVercel?: boolean;
    postgresSourceVar?: string | null;
    postgresHost?: string | null;
    postgresConfigValid?: boolean;
    postgresConfigReason?: string | null;
  } | null>(null);
  const [supabaseCheck, setSupabaseCheck] = useState<{ connected: boolean; detail: string } | null>(null);

  // Print Modal
  const [printData, setPrintData] = useState<PrintableReceiptData | null>(null);

  // Site CMS & Online Payment Setup State (Admin & Superadmin)
  const [cmsContent, setCmsContent] = useState<SiteContent>(CLIENT_DEFAULT_SITE_CONTENT);
  const [cmsSaving, setCmsSaving] = useState(false);
  const [cmsSaveMsg, setCmsSaveMsg] = useState('');
  const [paymentSubTab, setPaymentSubTab] = useState<'requests' | 'setup'>('requests');
  const [broadcastingUpdate, setBroadcastingUpdate] = useState(false);
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [dataLoadError, setDataLoadError] = useState('');

  // Team Access & Password Management State
  const [teamActionMsg, setTeamActionMsg] = useState('');
  const [teamCredReveal, setTeamCredReveal] = useState<{
    fullName: string;
    identifier: string;
    password: string;
    phone?: string;
  } | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<number | null>(null);
  const [editingTeamUser, setEditingTeamUser] = useState<{
    id: number;
    fullName: string;
    password: string;
  } | null>(null);
  const [showNewTeamPw, setShowNewTeamPw] = useState(false);
  const [showEditTeamPw, setShowEditTeamPw] = useState(false);
  const [teamRoleFilter, setTeamRoleFilter] = useState<'team' | 'all' | 'member'>('team');
  const [copiedCredKey, setCopiedCredKey] = useState('');
  const [bulkViewOnlyLoading, setBulkViewOnlyLoading] = useState(false);
  const [confirmBulkViewOnly, setConfirmBulkViewOnly] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [profilePwModalOpen, setProfilePwModalOpen] = useState(false);

  // Superadmin Admin-Preview & Hidden Test ID State
  const [savedSuperSession, setSavedSuperSession] = useState<{
    token: string;
    user: AuthUser;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [shadowLoading, setShadowLoading] = useState(false);
  const [shadowCreds, setShadowCreds] = useState<{
    identifier: string;
    email: string;
    password: string;
    note: string;
  } | null>(null);

  // Bulk 6-Digit PIN Generator & Printable Slip State
  const [bulkPinModalOpen, setBulkPinModalOpen] = useState(false);
  const [bulkPinMode, setBulkPinMode] = useState<'missing' | 'all'>('missing');
  const [bulkPinLoading, setBulkPinLoading] = useState(false);
  const [bulkPinProgress, setBulkPinProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkPinError, setBulkPinError] = useState('');
  const [bulkPinResult, setBulkPinResult] = useState<{
    mode: string;
    generatedCount: number;
    skippedExistingCount: number;
    skippedConflictCount: number;
    slips: Array<{
      memberId: number;
      memberNo: string;
      name: string;
      phone: string;
      address: string;
      operatorName: string;
      pin: string;
    }>;
  } | null>(null);
  const isBulkPinPrinting = Boolean(bulkPinModalOpen && bulkPinResult?.slips.length);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [nocTarget, setNocTarget] = useState<{ member: MemberRecord; loan: LoanRecord } | null>(null);
  const [credSheetOpen, setCredSheetOpen] = useState(false);
  const [credSheetTab, setCredSheetTab] = useState<'members' | 'investors'>('members');
  const qrHandledRef = useRef(false);

  const isStaffAccess =
    authUser && ['superadmin', 'admin', 'staff', 'viewer', 'investor'].includes(authUser.role);
  const isInvestorRole = authUser?.role === 'investor';
  const isSuperadmin = authUser?.role === 'superadmin';
  const isAdminAccess = authUser?.role === 'superadmin' || authUser?.role === 'admin';
  const canMutate = authUser && ['superadmin', 'admin', 'staff'].includes(authUser.role);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken || ''}`,
    }),
    [authToken]
  );

  const isLoanOverdueByDate = (loan: LoanRecord): boolean => {
    if (loan.status === 'closed') return false;
    const due = Math.max(0, Number(loan.total_payable || 0) - Number(loan.paid_amount || 0));
    if (due <= 0) return false;
    if (loan.status === 'overdue') return true;
    return getNextDueCountdown(loan.next_due_date, loan.status).level === 'overdue';
  };

  const getDueColorClass = (loan: LoanRecord, due: number): string => {
    if (loan.status === 'closed' || due <= 0) return 'text-[#0B5D38]';
    return isLoanOverdueByDate(loan) ? 'text-red-600' : 'text-orange-700';
  };

  const getMemberUserType = (m: MemberRecord) => {
    const loans = m.loans || [];
    const activeCount = loans.filter((l) => l.status !== 'closed').length;
    const overdueCount = loans.filter(isLoanOverdueByDate).length;
    const closedCount = loans.filter((l) => l.status === 'closed').length;
    const isRepeat = loans.length >= 2;

    if (overdueCount > 0) {
      return {
        label: isRepeat ? `বকেয়া · পুনরায় (${toBanglaDigits(loans.length)}টি)` : 'বকেয়া সতর্কতা',
        toneClass: 'bg-red-50 text-red-700 border-red-200',
        isRepeat,
      };
    }
    if (isRepeat && activeCount > 0) {
      return {
        label: `পুনরায় ঋণগ্রহীতা (${toBanglaDigits(loans.length)}টি)`,
        toneClass: 'bg-sky-50 text-sky-800 border-sky-200',
        isRepeat: true,
      };
    }
    if (isRepeat && closedCount === loans.length) {
      return {
        label: `বিশ্বস্ত রিপিট গ্রাহক (${toBanglaDigits(loans.length)}টি)`,
        toneClass: 'bg-emerald-50 text-[#0B5D38] border-emerald-200',
        isRepeat: true,
      };
    }
    if (loans.length > 0 && closedCount === loans.length) {
      return {
        label: 'পরিশোধিত গ্রাহক',
        toneClass: 'bg-emerald-50 text-[#0B5D38] border-emerald-200',
        isRepeat: false,
      };
    }
    if (loans.length > 0 && loans[0].paid_installments <= 1) {
      return {
        label: 'নতুন গ্রাহক',
        toneClass: 'bg-amber-50 text-amber-800 border-amber-200',
        isRepeat: false,
      };
    }
    return {
      label: 'নিয়মিত গ্রাহক',
      toneClass: 'bg-slate-100 text-slate-700 border-slate-200',
      isRepeat: false,
    };
  };

  const openMemberProfile = (m: MemberRecord) => {
    const primaryLoan = (m.loans || []).find((l) => l.status !== 'closed') || (m.loans || [])[0];
    setDetailMember(m);
    setProfileLoanFilter('all');
    setEditingMemberProfile(false);
    setMemberCredReveal(null);
    setProfileActionMsg('');
    setEditMemberForm({
      memberNo: m.member_no || '',
      syncLoanCode: true,
      name: m.name || '',
      fatherOrHusband: m.father_or_husband || '',
      phone: m.phone || '',
      email: m.email || '',
      nid: m.nid || '',
      nidDocUrl: m.nid_doc_url || '',
      address: m.address || '',
      occupation: m.occupation || '',
      photoUrl: m.photo_url || '',
      operatorName: primaryLoan?.operator_name || '',
      operatorLoanId: primaryLoan?.id || 0,
    });
  };

  const runningMonthStats = useMemo(() => {
    const paidMemberIds = new Set<number>();
    const unpaidMemberIds = new Set<number>();
    let totalRunningLoans = 0;
    let paidLoansCount = 0;
    let unpaidLoansCount = 0;
    let collectedInMonth = 0;

    for (const m of members) {
      const runningLoans = (m.loans || []).filter((l) => l.status !== 'closed');
      if (runningLoans.length === 0) continue;
      totalRunningLoans += runningLoans.length;

      const insts = m.recentInstallments || [];
      let memberPaidAny = false;

      for (const loan of runningLoans) {
        const loanPaidThisMonth = insts.some(
          (ins) =>
            Number(ins.loan_id) === Number(loan.id) &&
            String(ins.paid_at || '').slice(0, 7) === runningMonth
        );
        if (loanPaidThisMonth) {
          paidLoansCount += 1;
          memberPaidAny = true;
        } else {
          unpaidLoansCount += 1;
        }
      }

      for (const ins of insts) {
        if (String(ins.paid_at || '').slice(0, 7) === runningMonth) {
          collectedInMonth += Number(ins.amount || 0);
        }
      }

      if (memberPaidAny) {
        paidMemberIds.add(m.id);
      } else {
        unpaidMemberIds.add(m.id);
      }
    }

    return {
      paidMemberIds,
      unpaidMemberIds,
      totalRunningMembers: paidMemberIds.size + unpaidMemberIds.size,
      totalRunningLoans,
      paidLoansCount,
      unpaidLoansCount,
      collectedInMonth,
    };
  }, [members, runningMonth]);

  const memberTabCounts = useMemo(() => {
    let repeatCount = 0;
    let overdueCount = 0;
    let completedCount = 0;
    let totalClosedLoans = 0;
    for (const m of members) {
      const mLoans = m.loans || [];
      if (mLoans.length >= 2) repeatCount += 1;
      if (mLoans.some(isLoanOverdueByDate)) overdueCount += 1;
      if (m.status === 'completed') completedCount += 1;
      totalClosedLoans += mLoans.filter((l) => l.status === 'closed').length;
    }
    return { repeatCount, overdueCount, completedCount, totalClosedLoans };
  }, [members]);

  // Highlight ONLY dashboard values that actually change during live/manual refresh
  const prevDashMetricsRef = useRef<Record<string, number> | null>(null);
  const prevDashPeriodRef = useRef(dashPeriod);
  const [changedDashMetrics, setChangedDashMetrics] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!overview) return;
    const curCollected =
      dashPeriod === 'today'
        ? overview.summary.todayCollected || 0
        : dashPeriod === '7d'
        ? overview.summary.last7DaysCollected || 0
        : dashPeriod === 'month'
        ? overview.summary.thisMonthCollected || 0
        : overview.summary.totalCollected || 0;
    const next: Record<string, number> = {
      unpaidCount: runningMonthStats.unpaidMemberIds.size,
      paidCount: runningMonthStats.paidMemberIds.size,
      totalRunning: runningMonthStats.totalRunningMembers,
      capital: overview.summary.totalInvestorCapital || 0,
      periodCollected: curCollected,
      currentBalance: overview.summary.currentBalance || 0,
      totalDue: overview.summary.totalDue || 0,
      thisMonthCollected: overview.smartMetrics?.thisMonthCollected || 0,
      monthlyTargetPct: overview.smartMetrics?.monthlyTargetPct || 0,
    };

    const prev = prevDashMetricsRef.current;
    const periodChanged = prevDashPeriodRef.current !== dashPeriod;
    prevDashMetricsRef.current = next;
    prevDashPeriodRef.current = dashPeriod;

    // Never flash on first load or when the user switches the period filter
    if (!prev || periodChanged) return;

    const diff: Record<string, boolean> = {};
    let hasDiff = false;
    for (const k of Object.keys(next)) {
      if (prev[k] !== next[k]) {
        diff[k] = true;
        hasDiff = true;
      }
    }
    if (!hasDiff) return;
    setChangedDashMetrics(diff);
    const timer = setTimeout(() => setChangedDashMetrics({}), 500);
    return () => clearTimeout(timer);
  }, [overview, runningMonthStats, dashPeriod]);

  const availableOperators = useMemo(() => {
    const set = new Set<string>();
    for (const op of operatorOptions) set.add(op);
    for (const m of members) {
      for (const l of m.loans || []) {
        const op = (l.operator_name || l.guarantor_name || '').trim();
        if (op) set.add(op);
      }
    }
    return Array.from(set);
  }, [members]);

  // Clean dropdown list containing only official operators & previously saved operator_name values (no guarantors)
  const dropdownOperators = useMemo(() => {
    const set = new Set<string>();
    for (const op of operatorOptions) set.add(op);
    for (const m of members) {
      for (const l of m.loans || []) {
        const op = (l.operator_name || '').trim();
        if (op) set.add(op);
      }
    }
    return Array.from(set);
  }, [members]);

  const pinStats = useMemo(() => {
    let activeCount = 0;
    let missingCount = 0;
    let lockedCount = 0;
    for (const m of members) {
      if (m.pinLockedUntil) lockedCount += 1;
      if (m.hasPin) activeCount += 1;
      else missingCount += 1;
    }
    return { activeCount, missingCount, lockedCount };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const rawTrim = memberSearch.trim();
    const q = normalizeBanglaSearchText(rawTrim);
    const agingSet = agingBucketFilter ? new Set(agingBucketFilter.memberIds.map(Number)) : null;

    const list = members.filter((m) => {
      if (agingSet && !agingSet.has(Number(m.id))) return false;
      if (memberOperatorFilter !== 'all') {
        const hasOp = (m.loans || []).some(
          (l) => (l.operator_name || l.guarantor_name || 'প্রকল্প সরাসরি').trim() === memberOperatorFilter
        );
        if (!hasOp) return false;
      }

      const matchesSearch =
        !q ||
        normalizeBanglaSearchText(m.name).includes(q) ||
        normalizeBanglaSearchText(m.member_no).includes(q) ||
        m.phone.includes(rawTrim) ||
        normalizeBanglaSearchText(m.father_or_husband || '').includes(q) ||
        normalizeBanglaSearchText(m.nid || '').includes(q) ||
        normalizeBanglaSearchText(m.address || '').includes(q) ||
        (m.loans || []).some(
          (l) =>
            normalizeBanglaSearchText(l.loan_code).includes(q) ||
            normalizeBanglaSearchText(l.operator_name || '').includes(q) ||
            normalizeBanglaSearchText(l.guarantor_name || '').includes(q)
        );
      const matchesFilter =
        memberFilter === 'all'
          ? true
          : memberFilter === 'repeat'
          ? (m.loans || []).length >= 2
          : memberFilter === 'paid_month'
          ? runningMonthStats.paidMemberIds.has(m.id)
          : memberFilter === 'unpaid_month'
          ? runningMonthStats.unpaidMemberIds.has(m.id)
          : memberFilter === 'overdue'
          ? (m.loans || []).some(isLoanOverdueByDate)
          : memberFilter === 'pin_missing'
          ? !m.hasPin
          : memberFilter === 'pin_active'
          ? Boolean(m.hasPin)
          : memberFilter === 'pin_locked'
          ? Boolean(m.pinLockedUntil)
          : m.status === memberFilter;
      return matchesSearch && matchesFilter;
    });

    if (memberSort === 'default') return list;

    return [...list].sort((a, b) => {
      const la = (a.loans || []).find((l) => l.status !== 'closed') || a.loans?.[0];
      const lb = (b.loans || []).find((l) => l.status !== 'closed') || b.loans?.[0];
      const dueA = la ? Math.max(0, Number(la.total_payable || 0) - Number(la.paid_amount || 0)) : 0;
      const dueB = lb ? Math.max(0, Number(lb.total_payable || 0) - Number(lb.paid_amount || 0)) : 0;
      if (memberSort === 'due_desc') return dueB - dueA;
      if (memberSort === 'due_asc') return dueA - dueB;
      if (memberSort === 'paid_desc') return Number(lb?.paid_amount || 0) - Number(la?.paid_amount || 0);
      if (memberSort === 'name_asc') return a.name.localeCompare(b.name, 'bn');
      if (memberSort === 'next_due_asc') {
        const da = la?.status !== 'closed' && la?.next_due_date ? String(la.next_due_date) : '9999-12-31';
        const db = lb?.status !== 'closed' && lb?.next_due_date ? String(lb.next_due_date) : '9999-12-31';
        return da.localeCompare(db);
      }
      return 0;
    });
  }, [members, memberSearch, memberFilter, memberOperatorFilter, memberSort, agingBucketFilter, runningMonthStats]);

  const pageSize = 25;
  const totalMemberPages = Math.max(1, Math.ceil(filteredMembers.length / pageSize));
  const safeMemberPage = Math.min(memberPage, totalMemberPages);
  const pagedMembers = useMemo(
    () => filteredMembers.slice((safeMemberPage - 1) * pageSize, safeMemberPage * pageSize),
    [filteredMembers, safeMemberPage]
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-font-preset', fontPreset);
    try {
      localStorage.setItem('surjodoy_font_preset_v2', fontPreset);
    } catch {
      // ignore
    }
  }, [fontPreset]);

  const authEpochRef = useRef(0);
  const erpCacheKey =
    authUser && isStaffAccess
      ? `surjodoy_erp_cache_v1:${authUser.id}:${authUser.isPreview ? 'preview' : authUser.role}`
      : '';

  const saveErpCachePatch = (key: string, patch: Record<string, unknown>) => {
    if (!key) return;
    try {
      const raw = localStorage.getItem(key);
      const current = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      const next = { ...current, ...patch, savedAt: Date.now() };
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Ignore quota / privacy mode errors
    }
  };

  const refreshAll = async (silent = false) => {
    if (!authToken || !isStaffAccess) return;
    const myEpoch = authEpochRef.current;
    const cacheKeyAtStart = erpCacheKey;
    if (silent) {
      setSilentRefreshing(true);
    } else {
      setLoadingData(true);
      setDataLoadError('');
    }
    try {
      const fetchOpts: RequestInit = { headers: authHeaders, cache: 'no-store' };

      // Fire all requests in parallel and update each section immediately as soon as it arrives
      const tasks: Promise<void>[] = [
        fetch('/api/admin/overview', fetchOpts).then(async (ovRes) => {
          if (myEpoch !== authEpochRef.current) return;
          if (ovRes.ok) {
            const ovData = await ovRes.json();
            if (myEpoch !== authEpochRef.current) return;
            setOverview(ovData);
            if (Array.isArray(ovData.monthLocks)) setMonthLocks(ovData.monthLocks);
            saveErpCachePatch(cacheKeyAtStart, { overview: ovData });
          } else if (!silent) {
            const errBody = await ovRes.json().catch(() => ({}));
            setDataLoadError(
              errBody.error || `ড্যাশবোর্ড ডেটা লোড হয়নি (HTTP ${ovRes.status})। অনুগ্রহ করে পুনরায় লগইন করুন।`
            );
          }
        }),
        fetch('/api/admin/members', fetchOpts).then(async (memRes) => {
          if (myEpoch !== authEpochRef.current) return;
          if (memRes.ok) {
            const memData: MemberRecord[] = await memRes.json();
            if (myEpoch !== authEpochRef.current) return;
            setMembers(memData);
            setDetailMember((prev) => (prev ? memData.find((x) => Number(x.id) === Number(prev.id)) || null : null));
            // Keep cached member list compact (strip large base64 data URIs so storage stays fast)
            const compactMembers = memData.map((m) => ({
              ...m,
              photo_url: m.photo_url?.startsWith('data:') && m.photo_url.length > 2048 ? '' : m.photo_url,
              nid_doc_url: m.nid_doc_url?.startsWith('data:') ? '' : m.nid_doc_url,
            }));
            saveErpCachePatch(cacheKeyAtStart, { members: compactMembers });
          }
        }),
        fetch('/api/admin/investors', fetchOpts).then(async (invRes) => {
          if (myEpoch !== authEpochRef.current) return;
          if (invRes.ok) {
            const invData: InvestorRecord[] = await invRes.json();
            if (myEpoch !== authEpochRef.current) return;
            setInvestors(invData);
            setDetailInvestor((prev) => (prev ? invData.find((x) => Number(x.id) === Number(prev.id)) || prev : null));
          }
        }),
        fetch('/api/admin/other-ledger', fetchOpts).then(async (ledRes) => {
          if (myEpoch !== authEpochRef.current) return;
          if (ledRes.ok) {
            const ledData = await ledRes.json();
            if (myEpoch !== authEpochRef.current) return;
            setOtherLedger(ledData);
            saveErpCachePatch(cacheKeyAtStart, { otherLedger: ledData });
          }
        }),
        fetch('/api/public/site-content', { cache: 'no-store' }).then(async (cmsRes) => {
          if (myEpoch !== authEpochRef.current) return;
          if (cmsRes.ok) setCmsContent(await cmsRes.json());
        }),
        fetch('/api/admin/month-locks', fetchOpts).then(async (locksRes) => {
          if (myEpoch !== authEpochRef.current) return;
          if (locksRes.ok) setMonthLocks(await locksRes.json());
        }),
        fetch('/api/admin/profit-distributions', fetchOpts).then(async (distRes) => {
          if (myEpoch !== authEpochRef.current) return;
          if (distRes.ok) setProfitDistributions(await distRes.json());
        }),
      ];

      if (!isInvestorRole) {
        tasks.push(
          fetch(`/api/admin/audit-logs?limit=${auditLoadedLimit}`, fetchOpts).then(async (audRes) => {
            if (myEpoch !== authEpochRef.current) return;
            if (audRes.ok) {
              const audData: AuditLogRecord[] = await audRes.json();
              if (myEpoch !== authEpochRef.current) return;
              setAuditLogs(Array.isArray(audData) ? audData : []);
            } else {
              setAuditLogs([]);
            }
          }),
          fetch('/api/admin/visitor-analytics', fetchOpts).then(async (vaRes) => {
            if (myEpoch !== authEpochRef.current) return;
            if (vaRes.ok) setVisitorAnalytics(await vaRes.json());
          })
        );
      } else {
        setAuditLogs([]);
        setVisitorAnalytics(null);
      }

      if (isAdminAccess) {
        tasks.push(
          fetch('/api/admin/users', fetchOpts).then(async (uRes) => {
            if (myEpoch !== authEpochRef.current) return;
            if (uRes.ok) setTeamUsers(await uRes.json());
            else setTeamUsers([]);
          })
        );
      } else {
        setTeamUsers([]);
      }

      if (isSuperadmin && !authUser?.isPreview) {
        tasks.push(
          fetch('/api/superadmin/it-info', fetchOpts).then(async (itRes) => {
            if (myEpoch !== authEpochRef.current) return;
            if (itRes.ok) setItInfo(await itRes.json());
          })
        );
      } else {
        setItInfo(null);
      }

      await Promise.allSettled(tasks);
      if (myEpoch !== authEpochRef.current) return;
      setLastUpdatedAt(new Date());
      setLiveCountdown(45);
    } catch {
      if (!silent && myEpoch === authEpochRef.current) {
        setDataLoadError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
      }
    } finally {
      if (myEpoch === authEpochRef.current) {
        setLoadingData(false);
        setSilentRefreshing(false);
      }
    }
  };

  const refreshAllRef = useRef(refreshAll);
  refreshAllRef.current = refreshAll;

  useEffect(() => {
    authEpochRef.current += 1;
    setAuditLogs([]);
    setTeamUsers([]);
    setItInfo(null);
    setAuditActorFilter('all');

    // Hydrate cached data strictly scoped to the current user + role + preview mode for instant opening
    if (erpCacheKey) {
      try {
        const raw = localStorage.getItem(erpCacheKey);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            overview?: typeof overview;
            members?: MemberRecord[];
            otherLedger?: typeof otherLedger;
          };
          if (parsed.overview) {
            setOverview(parsed.overview);
            if (Array.isArray(parsed.overview.monthLocks)) setMonthLocks(parsed.overview.monthLocks);
          }
          if (Array.isArray(parsed.members)) setMembers(parsed.members);
          if (parsed.otherLedger) setOtherLedger(parsed.otherLedger);
        }
      } catch {
        // Ignore corrupted cache
      }
    }

    if (isStaffAccess) {
      refreshAll();
    }
  }, [authToken, authUser?.role, authUser?.isPreview]);

  const handleQrMemberDetected = (rawCode: string) => {
    setQrScannerOpen(false);
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return;
    const found = members.find(
      (m) =>
        m.member_no.toUpperCase() === code ||
        (m.phone && m.phone.replace(/\D/g, '') === code.replace(/\D/g, '') && code.replace(/\D/g, '').length >= 10) ||
        (m.loans || []).some((l) => l.loan_code.toUpperCase() === code)
    );
    if (!found) {
      setGlobalActionMsg(`QR কোড "${code}" এর সাথে কোনো সদস্য পাওয়া যায়নি।`);
      return;
    }
    openMemberProfile(found);
    const activeLoan = (found.loans || []).find((l) => l.status !== 'closed');
    if (canMutate && activeLoan) {
      setModalError('');
      setCollectTarget({ member: found, loan: activeLoan });
      setCollectAmount(String(activeLoan.installment_amount));
      setCollectTrxId('');
      setCollectNotes('');
    }
  };

  useEffect(() => {
    if (qrHandledRef.current || !isStaffAccess || members.length === 0) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const qrParam = params.get('qr');
      if (qrParam) {
        qrHandledRef.current = true;
        params.delete('qr');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
        handleQrMemberDetected(qrParam);
      }
    } catch {
      // ignore URL errors
    }
  }, [isStaffAccess, members]);

  useEffect(() => {
    if (!isStaffAccess || !liveAutoRefresh) {
      setLiveCountdown(45);
      return;
    }
    const onDataChanged = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setLiveCountdown(45);
      refreshAllRef.current(true);
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);

    const tick = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setLiveCountdown((prev) => {
        if (prev <= 1) {
          refreshAllRef.current(true);
          return 45;
        }
        return prev - 1;
      });
    }, 1000);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setLiveCountdown(45);
        refreshAllRef.current(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isStaffAccess, liveAutoRefresh, authToken, authUser?.role]);

  const closeTopOverlay = (fromPopState = false): boolean => {
    if (docPreview) {
      setDocPreview(null);
      return true;
    }
    if (printData) {
      if (fromPopState) setPrintData(null);
      return true;
    }
    if (confirmDeleteMemberTarget) {
      if (!deletingMember) setConfirmDeleteMemberTarget(null);
      return true;
    }
    if (bulkPinModalOpen) {
      if (!bulkPinLoading) setBulkPinModalOpen(false);
      return true;
    }
    if (settleTargetLoan) {
      setSettleTargetLoan(null);
      return true;
    }
    if (collectTarget) {
      setCollectTarget(null);
      return true;
    }
    if (issueLoanMember) {
      setIssueLoanMember(null);
      return true;
    }
    if (editInvestorTarget) {
      setEditInvestorTarget(null);
      return true;
    }
    if (invTxTarget) {
      setInvTxTarget(null);
      return true;
    }
    if (founderSavingModal) {
      setFounderSavingModal(null);
      return true;
    }
    if (addMemberOpen && !addMemberMinimized) {
      setAddMemberMinimized(true);
      return true;
    }
    if (addInvestorOpen) {
      setAddInvestorOpen(false);
      return true;
    }
    if (profilePwModalOpen) {
      setProfilePwModalOpen(false);
      return true;
    }
    if (drilldownModal) {
      setDrilldownModal(null);
      return true;
    }
    if (showFontCompare) {
      setShowFontCompare(false);
      return true;
    }
    if (detailInvestor) {
      setDetailInvestor(null);
      return true;
    }
    if (detailMember) {
      setDetailMember(null);
      return true;
    }
    if (mobileNavOpen) {
      setMobileNavOpen(false);
      return true;
    }
    return false;
  };

  const hasOpenOverlay = Boolean(
    docPreview ||
      printData ||
      confirmDeleteMemberTarget ||
      bulkPinModalOpen ||
      settleTargetLoan ||
      collectTarget ||
      issueLoanMember ||
      editInvestorTarget ||
      invTxTarget ||
      founderSavingModal ||
      (addMemberOpen && !addMemberMinimized) ||
      addInvestorOpen ||
      profilePwModalOpen ||
      drilldownModal ||
      showFontCompare ||
      detailInvestor ||
      detailMember ||
      mobileNavOpen
  );

  const openOverlayCount =
    Number(Boolean(docPreview)) +
    Number(Boolean(printData)) +
    Number(Boolean(confirmDeleteMemberTarget)) +
    Number(Boolean(bulkPinModalOpen)) +
    Number(Boolean(settleTargetLoan)) +
    Number(Boolean(collectTarget)) +
    Number(Boolean(issueLoanMember)) +
    Number(Boolean(editInvestorTarget)) +
    Number(Boolean(invTxTarget)) +
    Number(Boolean(founderSavingModal)) +
    Number(Boolean(addMemberOpen && !addMemberMinimized)) +
    Number(Boolean(addInvestorOpen)) +
    Number(Boolean(profilePwModalOpen)) +
    Number(Boolean(drilldownModal)) +
    Number(Boolean(showFontCompare)) +
    Number(Boolean(detailInvestor)) +
    Number(Boolean(detailMember)) +
    Number(Boolean(mobileNavOpen));

  const closeTopOverlayRef = useRef(closeTopOverlay);
  closeTopOverlayRef.current = closeTopOverlay;
  const openOverlayCountRef = useRef(openOverlayCount);
  openOverlayCountRef.current = openOverlayCount;
  const pushedModalHistoryRef = useRef(false);
  const ignoreNextPopRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (printData) return; // Handled inside PrintModal
      closeTopOverlayRef.current(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [printData]);

  useEffect(() => {
    if (!hasOpenOverlay) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [hasOpenOverlay]);

  useEffect(() => {
    const onPopState = () => {
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }
      if (openOverlayCountRef.current > 0) {
        const hadMultiple = openOverlayCountRef.current > 1;
        pushedModalHistoryRef.current = false;
        closeTopOverlayRef.current(true);
        if (hadMultiple) {
          window.history.pushState({ ...(window.history.state || {}), __smpModalGuard: true }, '');
          pushedModalHistoryRef.current = true;
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (hasOpenOverlay && !pushedModalHistoryRef.current) {
      window.history.pushState({ ...(window.history.state || {}), __smpModalGuard: true }, '');
      pushedModalHistoryRef.current = true;
    } else if (!hasOpenOverlay && pushedModalHistoryRef.current) {
      pushedModalHistoryRef.current = false;
      if (window.history.state?.__smpModalGuard) {
        ignoreNextPopRef.current = true;
        window.history.back();
      }
    }
  }, [hasOpenOverlay]);

  const fetchDrilldown = async (opts: {
    month?: string;
    collector?: string;
    q?: string;
    sort?: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
  }) => {
    const params = new URLSearchParams();
    if (opts.month) params.set('month', opts.month);
    if (opts.collector) params.set('collector', opts.collector);
    if (opts.q?.trim()) params.set('q', opts.q.trim());
    if (opts.sort) params.set('sort', opts.sort);

    const res = await fetch(`/api/admin/installments?${params.toString()}`, {
      headers: authHeaders,
      cache: 'no-store',
    });
    if (!res.ok) {
      return { items: [] as InstallmentRecord[], totalAmount: 0 };
    }
    const data = await res.json();
    return {
      items: (data.items || []) as InstallmentRecord[],
      totalAmount: Number(data.totalAmount || 0),
    };
  };

  const openMonthDrilldown = async (point: CashflowPoint) => {
    const monthParam = point.ym && /^\d{4}-\d{2}$/.test(point.ym) ? point.ym : undefined;
    const title = monthParam ? `${formatBanglaMonthYm(monthParam)} — কিস্তি আদায় রসিদ` : `${point.month} — কিস্তি রসিদ`;
    const subtitle = `মোট আদায়: ${formatBDT(point.collected)} · বিতরণ: ${formatBDT(point.disbursed)}`;
    setDrilldownModal({
      title,
      subtitle,
      month: monthParam,
      loading: true,
      items: [],
      totalAmount: 0,
      q: '',
      sort: 'date_desc',
    });
    const result = await fetchDrilldown({ month: monthParam, sort: 'date_desc' });
    setDrilldownModal((prev) =>
      prev ? { ...prev, loading: false, items: result.items, totalAmount: result.totalAmount } : null
    );
  };

  const openCollectorDrilldown = async (collector: string) => {
    setDrilldownModal({
      title: `${collector} — আদায়কৃত কিস্তি রসিদ`,
      subtitle: 'মাঠ কর্মকর্তার সংগ্রহকৃত রসিদ তালিকা',
      collector,
      loading: true,
      items: [],
      totalAmount: 0,
      q: '',
      sort: 'date_desc',
    });
    const result = await fetchDrilldown({ collector, sort: 'date_desc' });
    setDrilldownModal((prev) =>
      prev ? { ...prev, loading: false, items: result.items, totalAmount: result.totalAmount } : null
    );
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginId, password: loginPassword }),
      });
      const rawText = await res.text();
      let data: { error?: string; token?: string; user?: AuthUser } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        // Non-JSON response
      }
      if (!res.ok || !data.token || !data.user) {
        setAuthError(
          data.error || `সার্ভার ত্রুটি (HTTP ${res.status}): অনুগ্রহ করে ইমেইল ও পাসওয়ার্ড পরীক্ষা করুন।`
        );
      } else {
        onAuthSuccess(data.token, data.user);
        if (data.user.role === 'investor') {
          onOpenInvestorPortal();
        }
      }
    } catch {
      setAuthError('সার্ভার সংযোগে ত্রুটি। অনুগ্রহ করে ইন্টারনেট বা সার্ভার স্ট্যাটাস পরীক্ষা করুন।');
    } finally {
      setAuthLoading(false);
    }
  };

  // Unauthenticated / Non-Staff Login Gate on /admin
  if (!authUser || !isStaffAccess) {
    return (
      <div className="min-h-screen bg-slate-100/90 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-[420px] bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2.5">
            <img
              src="/assets/aistudio/logo-horizontal-color_0a22b5ab.svg"
              alt="সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প"
              className="h-12 mx-auto object-contain"
            />
            <p className="text-xs text-slate-500 font-medium">
              নতুন দিনের স্বপ্ন, আপনার পাশে আমরা · অভ্যন্তরীণ ERP পোর্টাল
            </p>
          </div>

          <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">ইমেইল বা ইউজারনেম</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="আপনার ইমেইল বা ইউজারনেম লিখুন"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/20 focus:border-[#0B5D38]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">পাসওয়ার্ড</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="আপনার পাসওয়ার্ড লিখুন"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/20 focus:border-[#0B5D38]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700"
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {authError}
                </div>
              )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg transition-colors disabled:opacity-60"
            >
              {authLoading ? 'যাচাই হচ্ছে...' : 'ERP ড্যাশবোর্ডে লগইন'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200 text-center">
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs font-medium text-[#0B5D38] hover:underline inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              মূল ওয়েবসাইটে ফিরে যান
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Action Handlers inside Admin Console
  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    if (Number(newMember.principalAmount) > 0 && !newMember.operatorName.trim()) {
      setModalError('অনুগ্রহ করে ড্রপডাউন থেকে কিস্তি অপারেটর নির্বাচন করুন।');
      return;
    }
    const trimmedPhone = newMember.phone.trim();
    if (trimmedPhone && !isValidBdPhone(trimmedPhone)) {
      setModalError(BD_PHONE_ERROR_BN);
      return;
    }
    const normalizedPhone = trimmedPhone ? normalizeBdPhone(trimmedPhone) : '';
    setSubmittingAction(true);
    try {
      const res = await fetch('/api/admin/members', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          memberNo: newMember.memberNo,
          name: newMember.name,
          fatherOrHusband: newMember.fatherOrHusband,
          phone: normalizedPhone,
          nid: newMember.nid,
          nidDocUrl: newMember.nidDocUrl,
          address: newMember.address,
          occupation: newMember.occupation,
          photoUrl: newMember.photoUrl,
          initialLoan:
            Number(newMember.principalAmount) > 0
              ? {
                  principalAmount: Number(newMember.principalAmount),
                  interestRate: Number(newMember.interestRate),
                  totalInstallments: Number(newMember.totalInstallments),
                  frequency: newMember.frequency,
                  purpose: newMember.purpose,
                  operatorName: newMember.operatorName,
                  guarantorName: newMember.guarantorName,
                  guarantorPhone: newMember.guarantorPhone,
                  guarantorNid: newMember.guarantorNid,
                  guarantorRelation: newMember.guarantorRelation,
                  documentUrl: newMember.documentUrl,
                }
              : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const createdName = newMember.name;
        const principalNum = Number(newMember.principalAmount || 0);
        setAddMemberOpen(false);
        setAddMemberMinimized(false);
        setNewMember({
          memberNo: '',
          name: '',
          fatherOrHusband: '',
          phone: '',
          nid: '',
          nidDocUrl: '',
          address: '',
          occupation: '',
          photoUrl: '',
          principalAmount: '30000',
          interestRate: '20',
          totalInstallments: '12',
          frequency: 'monthly',
          purpose: 'ক্ষুদ্র ব্যবসা মূলধন',
          operatorName: '',
          guarantorName: '',
          guarantorPhone: '',
          guarantorNid: '',
          guarantorRelation: '',
          documentUrl: '',
        });
        await refreshAll();
        setGlobalActionMsg(
          `নতুন গ্রাহক ${createdName} (${data.memberNo || ''}) সংরক্ষিত হয়েছে${
            principalNum > 0
              ? ` ও ${formatBDT(principalNum)} ঋণ বিতরণ অনুযায়ী হাতে নগদ ব্যালেন্স সমন্বিত হয়েছে।`
              : '।'
          }`
        );
      } else {
        setModalError(data.error || 'গ্রাহক সংরক্ষণ করা যায়নি।');
      }
    } catch {
      setModalError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleCollectInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    setModalError('');
    setSubmittingAction(true);
    try {
      const res = await fetch('/api/admin/installments', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          loanId: collectTarget.loan.id,
          amount: Number(collectAmount),
          paymentMethod: collectMethod,
          trxId: collectTrxId,
          notes: collectNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const target = collectTarget;
        const amtNum = Number(collectAmount);
        setCollectTarget(null);
        await refreshAll();
        setGlobalActionMsg(
          `${target.member.name} (${target.loan.loan_code}) এর ${formatBDT(amtNum)} কিস্তি আদায় ও নগদ ব্যালেন্স সমন্বিত হয়েছে।`
        );
        setPrintData({
          member: target.member,
          loan: {
            ...target.loan,
            paid_amount: data.paidAmount,
            paid_installments: data.installmentNo,
          },
          installment: {
            receipt_no: data.receiptNo,
            installment_no: data.installmentNo,
            amount: amtNum,
            paid_at: new Date().toISOString(),
            payment_method: collectMethod,
            trx_id: collectTrxId,
            collected_by: authUser.fullName,
          },
        });
      } else {
        setModalError(data.error || 'কিস্তি জমা করা যায়নি।');
      }
    } catch {
      setModalError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleIssueLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueLoanMember) return;
    setModalError('');
    if (!newLoanForm.operatorName.trim()) {
      setModalError('অনুগ্রহ করে ড্রপডাউন থেকে কিস্তি অপারেটর নির্বাচন করুন।');
      return;
    }
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/admin/members/${issueLoanMember.id}/loans`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          principalAmount: Number(newLoanForm.principalAmount),
          interestRate: Number(newLoanForm.interestRate),
          totalInstallments: Number(newLoanForm.totalInstallments),
          frequency: newLoanForm.frequency,
          purpose: newLoanForm.purpose,
          operatorName: newLoanForm.operatorName,
          guarantorName: newLoanForm.guarantorName,
          guarantorPhone: newLoanForm.guarantorPhone,
          guarantorNid: newLoanForm.guarantorNid,
          guarantorRelation: newLoanForm.guarantorRelation,
          documentUrl: newLoanForm.documentUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const mName = issueLoanMember.name;
        const pAmt = Number(newLoanForm.principalAmount || 0);
        setIssueLoanMember(null);
        setNewLoanForm({
          principalAmount: '30000',
          interestRate: '20',
          totalInstallments: '12',
          frequency: 'monthly',
          purpose: 'পুনরায় ব্যবসায়িক মূলধন',
          operatorName: '',
          guarantorName: '',
          guarantorPhone: '',
          guarantorNid: '',
          guarantorRelation: '',
          documentUrl: '',
        });
        await refreshAll();
        setProfileActionMsg(`নতুন ঋণ ${data.loanCode || ''} (${formatBDT(pAmt)}) সফলভাবে ইস্যু হয়েছে।`);
        setGlobalActionMsg(`${mName} এর নামে নতুন ঋণ ${data.loanCode || ''} ইস্যু ও নগদ ব্যালেন্স সমন্বিত হয়েছে।`);
      } else {
        setModalError(data.error || 'ঋণ ইস্যু করা যায়নি।');
      }
    } catch {
      setModalError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSaveMemberProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailMember) return;
    setProfileActionMsg('');
    const trimmedPhone = editMemberForm.phone.trim();
    if (trimmedPhone && !isValidBdPhone(trimmedPhone)) {
      setProfileActionMsg(BD_PHONE_ERROR_BN);
      return;
    }
    const normalizedPhone = trimmedPhone ? normalizeBdPhone(trimmedPhone) : '';
    setSubmittingAction(true);
    try {
      const payload =
        editMemberForm.operatorLoanId > 0
          ? { ...editMemberForm, phone: normalizedPhone }
          : {
              memberNo: editMemberForm.memberNo,
              syncLoanCode: editMemberForm.syncLoanCode,
              name: editMemberForm.name,
              fatherOrHusband: editMemberForm.fatherOrHusband,
              phone: normalizedPhone,
              email: editMemberForm.email,
              nid: editMemberForm.nid,
              nidDocUrl: editMemberForm.nidDocUrl,
              address: editMemberForm.address,
              occupation: editMemberForm.occupation,
              photoUrl: editMemberForm.photoUrl,
            };
      const res = await fetch(`/api/admin/members/${detailMember.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEditingMemberProfile(false);
        await refreshAll();
        setProfileActionMsg('গ্রাহকের প্রোফাইল, অপারেটর ও ছবি সংরক্ষিত হয়েছে।');
      } else {
        setProfileActionMsg(data.error || 'তথ্য সংরক্ষণ করা যায়নি।');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDeleteMember = async (member: MemberRecord) => {
    setDeletingMember(true);
    setGlobalActionMsg('');
    setProfileActionMsg('');
    try {
      const res = await fetch(`/api/admin/members/${member.id}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setConfirmDeleteMemberTarget(null);
        if (detailMember?.id === member.id) {
          setDetailMember(null);
        }
        await refreshAll();
        setGlobalActionMsg(
          data.message ||
            `গ্রাহক ${member.name} (${member.member_no}) সম্পূর্ণ মুছে ফেলা হয়েছে। সিরিয়াল নম্বর ${member.member_no} এখন পুনরায় ব্যবহার করা যাবে।`
        );
      } else {
        const errMsg = data.error || 'গ্রাহক মুছে ফেলা যায়নি।';
        if (detailMember?.id === member.id) {
          setProfileActionMsg(errMsg);
        } else {
          setGlobalActionMsg(errMsg);
        }
        setConfirmDeleteMemberTarget(null);
      }
    } catch {
      const errMsg = 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।';
      if (detailMember?.id === member.id) {
        setProfileActionMsg(errMsg);
      } else {
        setGlobalActionMsg(errMsg);
      }
      setConfirmDeleteMemberTarget(null);
    } finally {
      setDeletingMember(false);
    }
  };

  const handleQuickMemberPhotoUpload = async (memberId: number, file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setEditMemberForm((prev) => ({ ...prev, photoUrl: compressed }));
      const res = await fetch(`/api/admin/members/${memberId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ photoUrl: compressed }),
      });
      if (res.ok) {
        await refreshAll();
        setProfileActionMsg('গ্রাহকের প্রোফাইল ছবি সফলভাবে আপডেট হয়েছে।');
      } else {
        setProfileActionMsg('ছবি আপলোড করা যায়নি।');
      }
    } catch {
      setProfileActionMsg('সঠিক ছবি ফাইল নির্বাচন করুন।');
    }
  };

  const handleResetMemberCreds = async (member: MemberRecord) => {
    setProfileActionMsg('');
    setPinCopied(false);
    setPinBusyId(member.id);
    try {
      const res = await fetch(`/api/admin/members/${member.id}/reset-credentials`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const latestLoan = (member.loans || [])[0];
        const opName = latestLoan?.operator_name || latestLoan?.guarantor_name || 'প্রকল্প সরাসরি';
        const issuedAt = data.pinIssuedAt || new Date().toISOString();
        const issuedBy = data.pinIssuedBy || (authUser?.isPreview ? 'প্রকল্প অফিস' : authUser?.fullName || 'প্রকল্প অফিস');
        setMemberCredReveal({
          memberId: member.id,
          memberNo: data.memberNo || member.member_no,
          name: member.name,
          phone: data.phone || member.phone,
          address: member.address || '',
          operatorName: opName,
          password: data.generatedPassword,
          issuedAt,
          issuedBy,
        });
        const patchMember = (m: MemberRecord): MemberRecord =>
          m.id === member.id
            ? {
                ...m,
                hasPin: true,
                pinIssuedAt: issuedAt,
                pinIssuedBy: issuedBy,
                pinLockedUntil: null,
                failedLoginAttempts: 0,
              }
            : m;
        setMembers((prev) => prev.map(patchMember));
        setDetailMember((prev) => (prev && prev.id === member.id ? patchMember(prev) : prev));
        setProfileActionMsg('নতুন ৬ সংখ্যার পিন তৈরি হয়েছে এবং কোনো লক থাকলে তা খুলে দেওয়া হয়েছে।');
      } else {
        setProfileActionMsg(data.error || 'পিন তৈরি করা যায়নি।');
      }
    } catch {
      setProfileActionMsg('সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setPinBusyId(null);
    }
  };

  const handleUnlockMemberLogin = async (member: MemberRecord) => {
    setProfileActionMsg('');
    setPinBusyId(member.id);
    try {
      const res = await fetch(`/api/admin/members/${member.id}/unlock-login`, {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const patchMember = (m: MemberRecord): MemberRecord =>
          m.id === member.id ? { ...m, pinLockedUntil: null, failedLoginAttempts: 0 } : m;
        setMembers((prev) => prev.map(patchMember));
        setDetailMember((prev) => (prev && prev.id === member.id ? patchMember(prev) : prev));
        setProfileActionMsg(
          data.message || 'লগইন লক খুলে দেওয়া হয়েছে। আগের পিন দিয়েই গ্রাহক লগইন করতে পারবেন।'
        );
      } else {
        setProfileActionMsg(data.error || 'লগইন লক খোলা যায়নি।');
      }
    } catch {
      setProfileActionMsg('সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setPinBusyId(null);
    }
  };

  const handleEnterAdminPreview = async () => {
    if (!authToken || !authUser || !isSuperadmin || authUser.isPreview) return;
    setPreviewLoading(true);
    setGlobalActionMsg('');
    try {
      const res = await fetch('/api/admin/superadmin/preview-admin', {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.user) {
        setGlobalActionMsg(data.error || 'অ্যাডমিন প্রিভিউ মোড চালু করা যায়নি।');
        return;
      }
      authEpochRef.current += 1;
      setAuditLogs([]);
      setTeamUsers([]);
      setItInfo(null);
      setAuditActorFilter('all');
      setSavedSuperSession({ token: authToken, user: authUser });
      if (activeTab === 'sql') setActiveTab('overview');
      onAuthSuccess(data.token, data.user);
      setGlobalActionMsg('অ্যাডমিন প্রিভিউ মোড চালু হয়েছে — এখন একজন সাধারণ অ্যাডমিন ঠিক যা দেখেন, আপনিও তা-ই দেখছেন।');
    } catch {
      setGlobalActionMsg('সার্ভারে সংযোগ করা যায়নি।');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExitAdminPreview = () => {
    if (savedSuperSession) {
      authEpochRef.current += 1;
      setAuditLogs([]);
      setTeamUsers([]);
      setAuditActorFilter('all');
      const { token, user } = savedSuperSession;
      setSavedSuperSession(null);
      onAuthSuccess(token, user);
      setGlobalActionMsg('সুপার অ্যাডমিন মোডে ফিরে এসেছেন।');
    } else {
      onLogout();
    }
  };

  const handleGenerateShadowAdmin = async () => {
    if (!isSuperadmin || authUser?.isPreview) return;
    setShadowLoading(true);
    setTeamActionMsg('');
    try {
      const res = await fetch('/api/admin/superadmin/shadow-admin', {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTeamActionMsg(data.error || 'গোপন টেস্ট আইডি তৈরি করা যায়নি।');
        return;
      }
      setShadowCreds({
        identifier: data.identifier,
        email: data.email,
        password: data.password,
        note: data.note,
      });
      setTeamActionMsg('গোপন অ্যাডমিন টেস্ট আইডির নতুন পাসওয়ার্ড তৈরি হয়েছে (এটি অন্য কোনো অ্যাডমিন দেখতে পারবে না)।');
      await refreshAll();
    } catch {
      setTeamActionMsg('সার্ভারে সংযোগ করা যায়নি।');
    } finally {
      setShadowLoading(false);
    }
  };

  const handleBulkGeneratePins = async () => {
    if (!isAdminAccess) return;
    setBulkPinLoading(true);
    setBulkPinError('');
    setBulkPinResult(null);
    try {
      const targetMembers =
        bulkPinMode === 'all'
          ? members
          : members.filter((m) => !m.hasPin);

      if (targetMembers.length === 0) {
        setBulkPinResult({
          mode: bulkPinMode,
          generatedCount: 0,
          skippedExistingCount: members.length,
          skippedConflictCount: 0,
          slips: [],
        });
        return;
      }

      const CHUNK_SIZE = 15;
      const allSlips: Array<{
        memberId: number;
        memberNo: string;
        name: string;
        phone: string;
        address: string;
        operatorName: string;
        pin: string;
      }> = [];
      let skippedExistingCount = 0;
      let skippedConflictCount = 0;

      setBulkPinProgress({ done: 0, total: targetMembers.length });

      for (let i = 0; i < targetMembers.length; i += CHUNK_SIZE) {
        const chunk = targetMembers.slice(i, i + CHUNK_SIZE);
        const res = await fetch('/api/admin/members/bulk-generate-credentials', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            mode: bulkPinMode,
            memberIds: chunk.map((m) => m.id),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setBulkPinError(
            data.error || `পাসওয়ার্ড তৈরি করা যায়নি (কোড: ${res.status})। ইতিমধ্যে ${toBanglaDigits(allSlips.length)} জন সম্পন্ন হয়েছে।`
          );
          if (allSlips.length > 0) {
            setBulkPinResult({
              mode: bulkPinMode,
              generatedCount: allSlips.length,
              skippedExistingCount,
              skippedConflictCount,
              slips: allSlips,
            });
            await refreshAll();
          }
          return;
        }
        if (Array.isArray(data.slips)) allSlips.push(...data.slips);
        skippedExistingCount += Number(data.skippedExistingCount || 0);
        skippedConflictCount += Number(data.skippedConflictCount || 0);
        setBulkPinProgress({
          done: Math.min(i + chunk.length, targetMembers.length),
          total: targetMembers.length,
        });
      }

      setBulkPinResult({
        mode: bulkPinMode,
        generatedCount: allSlips.length,
        skippedExistingCount,
        skippedConflictCount,
        slips: allSlips,
      });
      if (allSlips.length > 0) {
        setGlobalActionMsg(`${toBanglaDigits(allSlips.length)} জন সদস্যের ৬ সংখ্যার লগইন পিন তৈরি ও পাসওয়ার্ড শীটে সংরক্ষিত হয়েছে।`);
        await refreshAll();
      }
    } catch {
      setBulkPinError('সার্ভারে সংযোগ করা যায়নি।');
    } finally {
      setBulkPinLoading(false);
      setBulkPinProgress(null);
    }
  };

  const handleExportBulkPinsCsv = () => {
    if (!bulkPinResult?.slips.length) return;
    const escapeCell = (val: string | number) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = ['সদস্য নং', 'সদস্যের নাম', 'মোবাইল নম্বর', '৬ সংখ্যার লগইন পিন', 'মাঠ তত্ত্বাবধায়ক', 'ঠিকানা'];
    const rows = bulkPinResult.slips.map((s) =>
      [s.memberNo, s.name, s.phone, s.pin, s.operatorName, s.address].map(escapeCell).join(',')
    );
    const csv = '\uFEFF' + [header.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `surjodoy-member-pins-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSyncLoanPaid = async (loanId: number) => {
    setProfileActionMsg('');
    const res = await fetch(`/api/admin/loans/${loanId}/sync-paid`, {
      method: 'POST',
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await refreshAll();
      setProfileActionMsg(`কিস্তির যোগফল (৳${toBanglaDigits(data.paidAmount || 0)}) অনুযায়ী ঋণের হিসাব সমন্বয় হয়েছে।`);
    } else {
      setProfileActionMsg(data.error || 'সমন্বয় করা যায়নি।');
    }
  };

  const handlePaymentDecision = async (reqId: number, decision: 'approved' | 'rejected') => {
    const res = await fetch(`/api/admin/payment-requests/${reqId}/decide`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      await refreshAll();
      setGlobalActionMsg(decision === 'approved' ? 'অনলাইন পেমেন্ট অনুমোদিত ও ব্যালেন্স সমন্বিত হয়েছে।' : 'পেমেন্ট অনুরোধ বাতিল হয়েছে।');
    }
  };

  const handleCreateInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setSubmittingAction(true);
    try {
      const res = await fetch('/api/admin/investors', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          fullName: newInv.fullName,
          username: newInv.username || undefined,
          password: newInv.password || undefined,
          phone: newInv.phone,
          email: newInv.email,
          photoUrl: newInv.photoUrl || undefined,
          investedAmount: Number(newInv.investedAmount || 0),
          sharePercent: Number(newInv.sharePercent || 0),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const createdFullName = newInv.fullName;
        setAddInvestorOpen(false);
        setCredentialReveal({
          title: `${createdFullName} — নতুন বিনিয়োগকারী লগইন তথ্য`,
          username: data.username,
          password: data.generatedPassword,
        });
        setNewInv({
          fullName: '',
          username: '',
          password: '',
          phone: '',
          email: '',
          photoUrl: '',
          investedAmount: '',
          sharePercent: '',
        });
        await refreshAll();
        setInvActionMsg(`নতুন বিনিয়োগকারী ${createdFullName} যুক্ত ও ব্যালেন্স সমন্বিত হয়েছে।`);
      } else {
        setModalError(data.error || 'বিনিয়োগকারী তৈরি করা যায়নি।');
      }
    } catch {
      setModalError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSubmittingAction(false);
    }
  };

  const openEditInvestor = (inv: InvestorRecord) => {
    setModalError('');
    setEditInvestorTarget(inv);
    setEditInvForm({
      fullName: inv.full_name || '',
      fatherName: inv.father_name || '',
      nid: inv.nid || '',
      phone: inv.phone || '',
      email: inv.email || '',
      photoUrl: inv.photo_url || '',
    });
  };

  const handleSaveInvestorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editInvestorTarget) return;
    setModalError('');
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/admin/investors/${editInvestorTarget.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(editInvForm),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const targetUserId = editInvestorTarget.user_id;
        const savedName = editInvForm.fullName;
        setEditInvestorTarget(null);
        await refreshAll();
        if (targetUserId && Number(targetUserId) === Number(authUser.id)) {
          onUserUpdated?.({ fullName: savedName, photoUrl: editInvForm.photoUrl });
        }
        setInvActionMsg(`${savedName} এর প্রোফাইল তথ্য ও ছবি সফলভাবে হালনাগাদ হয়েছে।`);
      } else {
        setModalError(data.error || 'বিনিয়োগকারীর তথ্য সংরক্ষণ করা যায়নি।');
      }
    } catch {
      setModalError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন।');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleQuickInvestorPhotoUpload = async (invId: number, file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      const res = await fetch(`/api/admin/investors/${invId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ photoUrl: compressed }),
      });
      if (res.ok) {
        await refreshAll();
        setInvActionMsg('বিনিয়োগকারীর প্রোফাইল ছবি সফলভাবে আপডেট হয়েছে।');
      } else {
        setInvActionMsg('ছবি আপলোড করা যায়নি।');
      }
    } catch {
      setInvActionMsg('সঠিক ছবি ফাইল নির্বাচন করুন।');
    }
  };

  const copyCredentialText = (key: string, text: string) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopiedCredKey(key);
      window.setTimeout(() => {
        setCopiedCredKey((prev) => (prev === key ? '' : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleResetInvestorCreds = async (inv: InvestorRecord) => {
    const res = await fetch(`/api/admin/investors/${inv.id}/reset-credentials`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setCredentialReveal({
        title: `${inv.full_name} — নতুন পাসওয়ার্ড`,
        username: data.username,
        password: data.generatedPassword,
        phone: inv.phone || '',
      });
      await refreshAll();
      setInvActionMsg(`${inv.full_name} এর নতুন পাসওয়ার্ড তৈরি হয়েছে — নিচে দেখে কপি বা WhatsApp-এ পাঠান।`);
    } else {
      setInvActionMsg(data.error || 'পাসওয়ার্ড তৈরি করা যায়নি।');
    }
  };

  const submitInvestorTransaction = async (
    investor: InvestorRecord,
    txType: 'deposit' | 'savings' | 'profit' | 'withdrawal',
    amount: number,
    note: string
  ): Promise<boolean> => {
    const res = await fetch(`/api/admin/investors/${investor.id}/transactions`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ txType, amount, note }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await refreshAll();
      const typeLabel =
        txType === 'savings'
          ? 'মাসিক সঞ্চয় জমা'
          : txType === 'deposit'
          ? 'নতুন মূলধন জমা'
          : txType === 'profit'
          ? 'লভ্যাংশ বণ্টন'
          : 'লভ্যাংশ উত্তোলন';
      setInvActionMsg(`${investor.full_name} এর হিসাবে ${typeLabel} (${formatBDT(amount)}) যুক্ত ও নগদ ব্যালেন্স সমন্বিত হয়েছে।`);
      return true;
    } else {
      setModalError(data.error || 'লেনদেন যুক্ত করা যায়নি।');
      setInvActionMsg(data.error || 'লেনদেন যুক্ত করা যায়নি।');
      return false;
    }
  };

  const handleInvestorTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invTxTarget) return;
    setModalError('');
    setSubmittingAction(true);
    try {
      const ok = await submitInvestorTransaction(
        invTxTarget,
        invTxForm.txType,
        Number(invTxForm.amount),
        invTxForm.note
      );
      if (ok) {
        setInvTxTarget(null);
        setInvTxForm({ txType: 'savings', amount: '', note: '' });
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleInlineInvestorTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailInvestor) return;
    setSubmittingAction(true);
    try {
      const ok = await submitInvestorTransaction(
        detailInvestor,
        inlineInvTx.txType,
        Number(inlineInvTx.amount),
        inlineInvTx.note
      );
      if (ok) {
        setInlineInvTx({ txType: 'savings', amount: '2000', note: 'মাসিক সঞ্চয় জমা' });
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSaveInvTxEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvTx) return;
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/admin/investor-transactions/${editingInvTx.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          txType: editingInvTx.txType,
          amount: Number(editingInvTx.amount),
          note: editingInvTx.note,
          txDate: editingInvTx.txDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEditingInvTx(null);
        await refreshAll();
        setInvActionMsg(data.message || 'লেনদেন সংশোধন ও নগদ ব্যালেন্স সমন্বয় হয়েছে।');
      } else {
        setInvActionMsg(data.error || 'সংশোধন করা যায়নি।');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDeleteInvTx = async (txId: number) => {
    const res = await fetch(`/api/admin/investor-transactions/${txId}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    setConfirmDeleteInvTxId(null);
    if (res.ok) {
      await refreshAll();
      setInvActionMsg(data.message || 'লেনদেনটি বাতিল করে ব্যালেন্স সমন্বয় করা হয়েছে।');
    } else {
      setInvActionMsg(data.error || 'বাতিল করা যায়নি।');
    }
  };

  const handleSaveLoanEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLoan) return;
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/admin/loans/${editingLoan.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          loanCode: editingLoan.loanCode,
          principalAmount: Number(editingLoan.principalAmount),
          interestRate: Number(editingLoan.interestRate),
          totalInstallments: Number(editingLoan.totalInstallments),
          frequency: editingLoan.frequency,
          purpose: editingLoan.purpose,
          operatorName: editingLoan.operatorName,
          guarantorName: editingLoan.guarantorName,
          guarantorPhone: editingLoan.guarantorPhone,
          guarantorNid: editingLoan.guarantorNid,
          guarantorRelation: editingLoan.guarantorRelation,
          documentUrl: editingLoan.documentUrl,
          notes: editingLoan.notes,
          nextDueDate: editingLoan.nextDueDate,
          status: editingLoan.status,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEditingLoan(null);
        await refreshAll();
        setProfileActionMsg(data.message || 'ঋণের তথ্য সফলভাবে সংশোধন ও ব্যালেন্স সমন্বিত হয়েছে।');
      } else {
        setProfileActionMsg(data.error || 'ঋণ সংশোধন করা যায়নি।');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSettleLoanEarly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTargetLoan) return;
    setModalError('');
    setSubmittingAction(true);
    try {
      const target = settleTargetLoan;
      const rebateNum = Math.max(0, Number(settleRebate || 0));
      const res = await fetch(`/api/admin/loans/${target.loan.id}/settle`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          rebateAmount: rebateNum,
          paymentMethod: settleMethod,
          trxId: settleTrxId,
          notes: settleNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSettleTargetLoan(null);
        await refreshAll();
        setProfileActionMsg(
          `ঋণ ${target.loan.loan_code} আগেভাগে চূড়ান্ত নিষ্পত্তি হয়েছে (জমা: ${formatBDT(data.netPaidNow || 0)}${
            data.rebateApplied ? `, ছাড়: ${formatBDT(data.rebateApplied)}` : ''
          })।`
        );
        setGlobalActionMsg(`${target.member.name} এর ঋণ ${target.loan.loan_code} সম্পূর্ণ পরিশোধ ও নিষ্পত্তি হয়েছে।`);
        setPrintData({
          member: target.member,
          loan: {
            ...target.loan,
            total_payable: data.totalPayable,
            paid_amount: data.totalPayable,
            paid_installments: target.loan.total_installments,
            rebate_amount: (target.loan.rebate_amount || 0) + (data.rebateApplied || 0),
            status: 'closed',
          },
          installment: {
            receipt_no: data.receiptNo,
            installment_no: target.loan.total_installments,
            amount: Number(data.netPaidNow || 0),
            paid_at: new Date().toISOString(),
            payment_method: settleMethod,
            trx_id: settleTrxId,
            collected_by: authUser.fullName,
          },
        });
      } else {
        setModalError(data.error || 'ঋণ নিষ্পত্তি করা যায়নি।');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleToggleMonthLock = async (ym: string, shouldLock: boolean, customNote?: string) => {
    setLockActionMsg('');
    setTogglingLockYm(ym);
    try {
      const res = await fetch('/api/admin/month-locks/toggle', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ym,
          lock: shouldLock,
          note: customNote !== undefined ? customNote : lockNoteInput,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLockNoteInput('');
        await refreshAll();
        setLockActionMsg(
          `${formatBanglaMonthYm(ym)} মাসটি ${shouldLock ? 'ক্লোজ (লক) করা হয়েছে' : 'পুনরায় খোলা (আনলক) করা হয়েছে'}।`
        );
      } else {
        setLockActionMsg(data.error || 'মাসের লক অবস্থা পরিবর্তন করা যায়নি।');
      }
    } finally {
      setTogglingLockYm(null);
    }
  };

  const handleSingleFieldCollect = async (
    loanId: number,
    member: MemberRecord,
    loan: LoanRecord
  ) => {
    const rowState = collectionRows[loanId];
    const amt = Number(rowState?.amount || loan.installment_amount || 0);
    const method = rowState?.method || 'cash';
    const note = rowState?.note || '';
    if (!amt || amt <= 0) {
      setCollectionError('সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    setCollectionError('');
    setBulkCollecting(true);
    try {
      const res = await fetch('/api/admin/installments', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          loanId,
          amount: amt,
          paymentMethod: method,
          notes: note || 'মাঠ কালেকশন থেকে আদায়',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCollectionRows((prev) => {
          const next = { ...prev };
          delete next[loanId];
          return next;
        });
        await refreshAll();
        setBulkCollectResult({
          collectedCount: 1,
          totalAmount: amt,
          receipts: [
            {
              loanId,
              memberId: member.id,
              memberName: member.name,
              memberNo: member.member_no,
              memberPhone: member.phone,
              loanCode: loan.loan_code,
              receiptNo: data.receiptNo,
              amount: amt,
              installmentNo: data.installmentNo,
              totalInstallments: Number(loan.total_installments || 12),
              remaining: Number(data.remaining || 0),
            },
          ],
        });
        setGlobalActionMsg(`${member.name} (${loan.loan_code}) এর ${formatBDT(amt)} আদায় সম্পন্ন হয়েছে।`);
      } else {
        setCollectionError(data.error || 'কিস্তি জমা করা যায়নি।');
      }
    } finally {
      setBulkCollecting(false);
    }
  };

  const handleBulkFieldCollect = async () => {
    const items = Object.entries(collectionRows)
      .filter(([, st]) => st.selected && Number(st.amount) > 0)
      .map(([loanIdStr, st]) => ({
        loanId: Number(loanIdStr),
        amount: Number(st.amount),
        paymentMethod: st.method || 'cash',
        notes: st.note || '',
      }));
    if (items.length === 0) {
      setCollectionError('কমপক্ষে একটি সারির চেকবক্স নির্বাচন করুন ও টাকার অঙ্ক দিন।');
      return;
    }
    setCollectionError('');
    setBulkCollecting(true);
    try {
      const res = await fetch('/api/admin/installments/bulk', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ items }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCollectionRows({});
        await refreshAll();
        setBulkCollectResult({
          collectedCount: Number(data.collectedCount || items.length),
          totalAmount: Number(data.totalAmount || 0),
          receipts: data.receipts || [],
        });
        setGlobalActionMsg(
          `মাঠ কালেকশন থেকে একসাথে ${toBanglaDigits(data.collectedCount || items.length)}টি কিস্তি (${formatBDT(
            data.totalAmount || 0
          )}) জমা হয়েছে।`
        );
      } else {
        setCollectionError(data.error || 'একসাথে কিস্তি জমা করা যায়নি।');
      }
    } finally {
      setBulkCollecting(false);
    }
  };

  const handleCreateProfitDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setDistActionMsg('');
    const pool = Math.round(Number(distTotalPool || 0));
    if (!distPeriodLabel.trim() || pool <= 0) {
      setDistActionMsg('মেয়াদের নাম এবং সঠিক লভ্যাংশের পরিমাণ দিন।');
      return;
    }
    setDistSubmitting(true);
    try {
      const res = await fetch('/api/admin/profit-distributions', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          periodLabel: distPeriodLabel.trim(),
          totalPool: pool,
          note: distNote.trim(),
          recordToInvestors: distRecordToInvestors,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDistTotalPool('');
        setDistNote('');
        await refreshAll();
        setDistActionMsg(
          `${distPeriodLabel.trim()} মেয়াদের ${formatBDT(pool)} লভ্যাংশ বণ্টন হিসাব সংরক্ষিত হয়েছে${
            distRecordToInvestors ? ' ও বিনিয়োগকারী হিসাবে যোগ হয়েছে' : ''
          }।`
        );
      } else {
        setDistActionMsg(data.error || 'লভ্যাংশ বণ্টন সংরক্ষণ করা যায়নি।');
      }
    } finally {
      setDistSubmitting(false);
    }
  };

  const handleDeleteProfitDistribution = async (id: number) => {
    setDistActionMsg('');
    const res = await fetch(`/api/admin/profit-distributions/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      await refreshAll();
      setDistActionMsg('লভ্যাংশ বণ্টন রেকর্ড মুছে ফেলা হয়েছে।');
    }
  };

  const handleRecalculateInvestorShares = async () => {
    setInvActionMsg('');
    const res = await fetch('/api/admin/investors/recalculate-shares', {
      method: 'POST',
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await refreshAll();
      setInvActionMsg('প্রাথমিক মূলধন ও মাসিক সঞ্চয়ের বর্তমান মোট পুঁজি অনুযায়ী সবার শেয়ার % হালনাগাদ হয়েছে।');
    } else {
      setInvActionMsg(data.error || 'শেয়ার % হালনাগাদ করা যায়নি।');
    }
  };

  const handleDeleteLoan = async (loanId: number) => {
    const res = await fetch(`/api/admin/loans/${loanId}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    setConfirmDeleteLoanId(null);
    if (res.ok) {
      await refreshAll();
      setProfileActionMsg(data.message || 'ঋণটি স্থায়ীভাবে মুছে ফেলা হয়েছে ও ব্যালেন্স সমন্বিত হয়েছে।');
    } else {
      setProfileActionMsg(data.error || 'ঋণটি মুছে ফেলা যায়নি।');
    }
  };

  const handleSaveInstallmentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInstallment) return;
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/admin/installments/${editingInstallment.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          amount: Number(editingInstallment.amount),
          paymentMethod: editingInstallment.paymentMethod,
          paidAt: editingInstallment.paidAt,
          notes: editingInstallment.notes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEditingInstallment(null);
        await refreshAll();
        setProfileActionMsg(data.message || 'কিস্তি সংশোধন করে ঋণ ও নগদ হিসাব সমন্বয় হয়েছে।');
      } else {
        setProfileActionMsg(data.error || 'কিস্তি সংশোধন করা যায়নি।');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDeleteInstallment = async (instId: number) => {
    const res = await fetch(`/api/admin/installments/${instId}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    setConfirmDeleteInstallmentId(null);
    if (res.ok) {
      await refreshAll();
      setProfileActionMsg(data.message || 'ভুল কিস্তি এন্ট্রি বাতিল ও ব্যালেন্স সমন্বয় হয়েছে।');
    } else {
      setProfileActionMsg(data.error || 'কিস্তি বাতিল করা যায়নি।');
    }
  };

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return;
    setImportingPdf(true);
    setImportStatusMsg('');
    try {
      const { extractTextFromPdfFile, parseLedgerTextToRows } = await import('../lib/pdfImport');
      const raw = file.name.toLowerCase().endsWith('.pdf')
        ? await extractTextFromPdfFile(file)
        : await file.text();
      setImportRawText(raw);
      const parsed = parseLedgerTextToRows(raw, forceBijoy);
      setParsedRows(parsed.rows);
      setImportStatusMsg(
        `${toBanglaDigits(parsed.rows.length)}টি হিসাব সারি শনাক্ত হয়েছে${parsed.bijoyDetected ? ' (বিজয় → ইউনিকোড রূপান্তরিত)' : ''}।`
      );
    } catch {
      setImportStatusMsg('ফাইলটি পাঠ করা যায়নি। অনুগ্রহ করে পিডিএফ বা সিএসভি টেক্সট পরীক্ষা করুন।');
    } finally {
      setImportingPdf(false);
    }
  };

  const handleParseTextNow = async () => {
    const { parseLedgerTextToRows } = await import('../lib/pdfImport');
    const parsed = parseLedgerTextToRows(importRawText, forceBijoy);
    setParsedRows(parsed.rows);
    setImportStatusMsg(
      `${toBanglaDigits(parsed.rows.length)}টি সারি রূপান্তরিত ও প্রস্তুত হয়েছে।`
    );
  };

  const handleCommitImport = async () => {
    if (parsedRows.length === 0) return;
    const res = await fetch('/api/admin/import-ledger', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ rows: parsedRows }),
    });
    const data = await res.json();
    if (res.ok) {
      setImportStatusMsg(
        `সফলভাবে ${toBanglaDigits(data.importedMembers)} জন সদস্য ও ${toBanglaDigits(data.importedLoans)}টি ঋণ ডাটাবেজে সংরক্ষিত হয়েছে।`
      );
      setParsedRows([]);
      setImportRawText('');
      refreshAll();
    }
  };

  const handleCreateTeamUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamActionMsg('');
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(newTeamUser),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setNewTeamUser({ fullName: '', email: '', username: '', phone: '', password: '', role: 'viewer' });
      setShowNewTeamPw(false);
      setTeamActionMsg('নতুন ব্যবহারকারী অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে।');
      refreshAll();
    } else {
      setTeamActionMsg(data.error || 'ব্যবহারকারী তৈরি করা যায়নি।');
    }
  };

  const handleUpdateUserRole = async (userId: number, role: string, isActive: number) => {
    setTeamActionMsg('');
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ role, isActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setTeamActionMsg('ব্যবহারকারীর রোল ও স্ট্যাটাস হালনাগাদ হয়েছে।');
      refreshAll();
    } else {
      setTeamActionMsg(data.error || 'হালনাগাদ করা যায়নি।');
    }
  };

  const handleSaveTeamUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeamUser) return;
    setTeamActionMsg('');
    const payload: { fullName: string; password?: string } = {
      fullName: editingTeamUser.fullName.trim(),
    };
    if (editingTeamUser.password.trim()) {
      if (editingTeamUser.password.trim().length < 6) {
        setTeamActionMsg('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
        return;
      }
      payload.password = editingTeamUser.password.trim();
    }
    const res = await fetch(`/api/admin/users/${editingTeamUser.id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (editingTeamUser.id === authUser?.id && onUserUpdated) {
        onUserUpdated({ fullName: payload.fullName });
      }
      setEditingTeamUser(null);
      setTeamActionMsg('ব্যবহারকারীর নাম ও তথ্য সফলভাবে হালনাগাদ হয়েছে।');
      refreshAll();
    } else {
      setTeamActionMsg(data.error || 'ব্যবহারকারীর তথ্য হালনাগাদ করা যায়নি।');
    }
  };

  const handleDeleteTeamUser = async (userId: number) => {
    setTeamActionMsg('');
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    setConfirmDeleteUserId(null);
    if (res.ok) {
      setTeamActionMsg('ব্যবহারকারীকে সিস্টেম থেকে বাদ দেওয়া হয়েছে।');
      refreshAll();
    } else {
      setTeamActionMsg(data.error || 'ব্যবহারকারী বাদ দেওয়া যায়নি।');
    }
  };

  const handleResetTeamPassword = async (userId: number) => {
    setTeamActionMsg('');
    setTeamCredReveal(null);
    const res = await fetch(`/api/admin/users/${userId}/reset-password`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.generatedPassword) {
      setTeamCredReveal({
        fullName: data.fullName || '',
        identifier: data.identifier || '',
        password: data.generatedPassword,
        phone: data.phone || '',
      });
      setTeamActionMsg(`${data.fullName || 'ব্যবহারকারী'} এর জন্য নতুন অটো-পাসওয়ার্ড তৈরি হয়েছে।`);
      refreshAll();
    } else {
      setTeamActionMsg(data.error || 'অটো-পাসওয়ার্ড তৈরি করা যায়নি।');
    }
  };

  const handleSetOthersViewOnly = async () => {
    setTeamActionMsg('');
    setBulkViewOnlyLoading(true);
    try {
      const res = await fetch('/api/admin/users/set-others-view-only', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      setConfirmBulkViewOnly(false);
      if (res.ok) {
        const cnt = Number(data.updatedCount || 0);
        setTeamActionMsg(
          cnt > 0
            ? `সফলভাবে অন্যান্য ${toBanglaDigits(cnt)} জনকে ভিউ-অনলি (viewer) করা হয়েছে।`
            : 'সব অন্যান্য অ্যাডমিন/স্টাফ ইতিমধ্যেই ভিউ-অনলি অবস্থায় আছেন।'
        );
        await refreshAll();
      } else {
        setTeamActionMsg(data.error || 'ভিউ-অনলি আপডেট করা যায়নি।');
      }
    } finally {
      setBulkViewOnlyLoading(false);
    }
  };

  const handleChangeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(pwForm),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setPwForm({ currentPassword: '', newPassword: '' });
      setPwMsg(data.message || 'পাসওয়ার্ড পরিবর্তন সফল হয়েছে।');
    } else {
      setPwMsg(data.error || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
    }
  };

  const handleExportCsvReport = () => {
    const header = ['ঋণ কোড', 'সদস্য নং', 'নাম', 'মোবাইল', 'এলাকা', 'আসল টাকা', 'মোট প্রদেয়', 'আদায়', 'বকেয়া', 'কিস্তি', 'অবস্থা'];
    const rows = members.map((m) => {
      const l = m.loans?.[0];
      const due = l ? Math.max(0, l.total_payable - l.paid_amount) : 0;
      return [
        l?.loan_code || '',
        m.member_no,
        m.name,
        m.phone,
        m.address || '',
        l ? String(l.principal_amount) : '0',
        l ? String(l.total_payable) : '0',
        l ? String(l.paid_amount) : '0',
        String(due),
        l ? `${l.paid_installments}/${l.total_installments}` : '0/0',
        l?.status || m.status,
      ];
    });
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `surjodoy-erp-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunSql = async (e: React.FormEvent) => {
    e.preventDefault();
    setSqlError('');
    const res = await fetch('/api/superadmin/sql', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ query: sqlQuery }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSqlError(data.error || 'SQL Error');
      setSqlRows([]);
    } else {
      setSqlRows(data.rows || []);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const endpoint = isSuperadmin ? '/api/superadmin/backup' : '/api/admin/office-backup';
      const res = await fetch(endpoint, { headers: authHeaders });
      if (!res.ok) {
        setGlobalActionMsg('ব্যাকআপ ডাউনলোড করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `surjodoy-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      const nowIso = new Date().toISOString();
      setLastBackupAt(nowIso);
      try {
        localStorage.setItem('surjodoy_last_backup_at', nowIso);
      } catch {
        // Ignore storage quota errors
      }
      setGlobalActionMsg('অফিস ব্যাকআপ (JSON) সফলভাবে ডাউনলোড হয়েছে।');
    } catch {
      setGlobalActionMsg('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন থাকায় ব্যাকআপ ডাউনলোড হয়নি।');
    }
  };

  const handleAddOtherLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/other-ledger', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        entryType: newOtherEntry.entryType,
        entryMonth: newOtherEntry.entryMonth,
        description: newOtherEntry.description,
        amount: Number(newOtherEntry.amount),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setNewOtherEntry({ ...newOtherEntry, description: '', amount: '' });
      await refreshAll();
      setLedgerActionMsg('নতুন আয়/ব্যয় এন্ট্রি যুক্ত ও নগদ ব্যালেন্স সমন্বয় হয়েছে।');
    } else {
      setLedgerActionMsg(data.error || 'এন্ট্রি যুক্ত করা যায়নি।');
    }
  };

  const handleSaveLedgerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLedgerRow) return;
    const res = await fetch(`/api/admin/other-ledger/${editingLedgerRow.id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        entryMonth: editingLedgerRow.entryMonth,
        description: editingLedgerRow.description,
        amount: Number(editingLedgerRow.amount),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setEditingLedgerRow(null);
      await refreshAll();
      setLedgerActionMsg(data.message || 'হিসাব সংশোধন ও নগদ ব্যালেন্স সমন্বয় হয়েছে।');
    } else {
      setLedgerActionMsg(data.error || 'সংশোধন করা যায়নি।');
    }
  };

  const handleDeleteLedgerEntry = async (id: number) => {
    const res = await fetch(`/api/admin/other-ledger/${id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    const data = await res.json().catch(() => ({}));
    setConfirmDeleteLedgerId(null);
    if (res.ok) {
      await refreshAll();
      setLedgerActionMsg(data.message || 'ভুল এন্ট্রিটি মুছে ফেলা হয়েছে ও ব্যালেন্স সমন্বয় হয়েছে।');
    } else {
      setLedgerActionMsg(data.error || 'মুছে ফেলা যায়নি।');
    }
  };

  const handleSaveFounderSaving = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!founderSavingModal) return;
    setSavingFounderRow(true);
    try {
      const url = founderSavingModal.id
        ? `/api/admin/founder-savings/${founderSavingModal.id}`
        : '/api/admin/founder-savings';
      const method = founderSavingModal.id ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify({
          month: founderSavingModal.month,
          faysal: Number(founderSavingModal.faysal || 0),
          noman: Number(founderSavingModal.noman || 0),
          tajul: Number(founderSavingModal.tajul || 0),
          ikbal: Number(founderSavingModal.ikbal || 0),
          mikail: Number(founderSavingModal.mikail || 0),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setFounderSavingModal(null);
        await refreshAll();
        setLedgerActionMsg(data.message || 'উদ্যোক্তাদের মাসিক সঞ্চয় সংরক্ষিত ও নগদ ব্যালেন্স সমন্বয় হয়েছে।');
      } else {
        setLedgerActionMsg(data.error || 'সঞ্চয় সংরক্ষণ করা যায়নি।');
      }
    } finally {
      setSavingFounderRow(false);
    }
  };

  const handleSaveCms = async (e?: React.FormEvent, alsoBroadcast = false) => {
    if (e) e.preventDefault();
    setCmsSaving(true);
    setCmsSaveMsg('');
    try {
      const res = await fetch('/api/admin/site-content', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(cmsContent),
      });
      const data = await res.json();
      if (!res.ok) {
        setCmsSaveMsg(data.error || 'তথ্য সংরক্ষণ করা যায়নি।');
        return;
      }
      if (data.content) setCmsContent(data.content);
      if (alsoBroadcast) {
        const bRes = await fetch('/api/admin/broadcast-update', {
          method: 'POST',
          headers: authHeaders,
        });
        if (bRes.ok) {
          setCmsSaveMsg('পেমেন্ট তথ্য সফলভাবে সংরক্ষিত হয়েছে এবং সব ডিভাইসে আপডেট নোটিশ পাঠানো হয়েছে।');
        } else {
          setCmsSaveMsg('তথ্য সফলভাবে সংরক্ষিত হয়েছে (নোটিশ পাঠানো যায়নি)।');
        }
      } else {
        setCmsSaveMsg('সকল তথ্য সফলভাবে সংরক্ষিত হয়েছে।');
      }
      refreshAll(true);
    } catch {
      setCmsSaveMsg('সার্ভার সংযোগে ত্রুটি হয়েছে।');
    } finally {
      setCmsSaving(false);
    }
  };

  const handleBroadcastUpdate = async () => {
    setBroadcastingUpdate(true);
    setBroadcastMsg('');
    try {
      const res = await fetch('/api/admin/broadcast-update', {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBroadcastMsg('সব ডিভাইসে লাল আপডেট নোটিশ পাঠানো হয়েছে!');
        window.setTimeout(() => setBroadcastMsg(''), 4500);
      } else {
        setBroadcastMsg(data.error || 'নোটিশ পাঠানো যায়নি।');
        window.setTimeout(() => setBroadcastMsg(''), 4500);
      }
    } catch {
      setBroadcastMsg('সার্ভার সংযোগে ত্রুটি হয়েছে।');
      window.setTimeout(() => setBroadcastMsg(''), 4500);
    } finally {
      setBroadcastingUpdate(false);
    }
  };

  const readImageFileToDataUrl = (file: File, onLoaded: (dataUrl: string) => void) => {
    if (file.size > 2 * 1024 * 1024) {
      setCmsSaveMsg('ছবির সাইজ ২ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const pendingPayments = (overview?.pendingRequests || []).filter((p) => p.status === 'pending');

  const hasOwnInvestorProfile = Boolean(
    authUser &&
      (isInvestorRole ||
        investors.some(
          (x) =>
            (x.user_id && Number(x.user_id) === Number(authUser.id)) ||
            (authUser.username && x.username && x.username.toLowerCase() === authUser.username.toLowerCase())
        ))
  );

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    group: 'daily' | 'accounts' | 'system';
    superOnly?: boolean;
    adminOnly?: boolean;
    hideForInvestor?: boolean;
  }> = [
    { id: 'overview', label: 'ড্যাশবোর্ড', icon: LayoutDashboard, group: 'daily' },
    { id: 'members', label: 'গ্রাহক ও কিস্তি', icon: Users, group: 'daily' },
    { id: 'collection', label: 'মাঠ কালেকশন', icon: ClipboardList, group: 'daily' },
    { id: 'payments', label: `অনলাইন পেমেন্ট (${toBanglaDigits(pendingPayments.length)})`, icon: CreditCard, group: 'daily' },
    { id: 'investors', label: 'উদ্যোক্তা ও পুঁজি', icon: Wallet, group: 'accounts' },
    { id: 'ledger', label: 'আয়-ব্যয় ও সঞ্চয়', icon: Database, group: 'accounts' },
    { id: 'reports', label: 'রিপোর্ট ও প্রিন্ট', icon: FileText, group: 'accounts' },
    { id: 'import', label: 'বিজয় / PDF ইম্পোর্ট', icon: FileSpreadsheet, group: 'system', hideForInvestor: true },
    { id: 'visitors', label: 'ভিজিটর ও লগইন', icon: Eye, group: 'system', hideForInvestor: true },
    { id: 'audit', label: 'কার্যবিবরণী লগ', icon: Activity, group: 'system', hideForInvestor: true },
    { id: 'cms', label: 'সাইট কন্টেন্ট (CMS)', icon: Globe, group: 'system', adminOnly: true },
    { id: 'roles', label: 'টিম ও অ্যাক্সেস', icon: ShieldCheck, group: 'system', adminOnly: true },
    { id: 'sql', label: 'ডাটাবেজ ও সিস্টেম', icon: Terminal, group: 'system', superOnly: true },
    { id: 'readme', label: 'নির্দেশিকা (Read Me)', icon: BookOpen, group: 'system' },
  ];

  const periodCollected =
    dashPeriod === 'today'
      ? overview?.summary.todayCollected || 0
      : dashPeriod === '7d'
      ? overview?.summary.last7DaysCollected || 0
      : dashPeriod === 'month'
      ? overview?.summary.thisMonthCollected || 0
      : overview?.summary.totalCollected || 0;

  const periodDisbursed =
    dashPeriod === 'today'
      ? overview?.summary.todayDisbursed || 0
      : dashPeriod === '7d'
      ? overview?.summary.last7DaysDisbursed || 0
      : dashPeriod === 'month'
      ? overview?.summary.thisMonthDisbursed || 0
      : overview?.summary.totalDisbursed || 0;

  const netOtherLedger =
    (overview?.summary.otherIncomeTotal || 0) - (overview?.summary.otherExpenseTotal || 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-[1px]"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <button type="button" onClick={onBackHome} className="flex items-center gap-2.5 text-left">
            <img
              src="/assets/aistudio/app-icon-favicon_77865b28.svg"
              alt="সূর্যোদয়"
              className="w-8 h-8 rounded-lg object-contain"
            />
            <div>
              <div className="text-sm font-bold text-[#0B5D38] leading-tight">সূর্যোদয় প্রকল্প</div>
              <div className="text-[11px] text-slate-500">বন্দর, নারায়ণগঞ্জ · ERP</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg"
            aria-label="মেনু বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          {(() => {
            const visibleItems = navItems.filter(
              (item) =>
                (!item.superOnly || isSuperadmin) &&
                (!item.adminOnly || isAdminAccess) &&
                (!item.hideForInvestor || !isInvestorRole)
            );
            const dailyItems = visibleItems.filter((i) => i.group === 'daily');
            const accountItems = visibleItems.filter((i) => i.group === 'accounts');
            const systemItems = visibleItems.filter((i) => i.group === 'system');
            const isSystemActive = systemItems.some((i) => i.id === activeTab);
            const showSystemItems = systemNavOpen || isSystemActive;

            const renderNavBtn = (item: (typeof visibleItems)[number]) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0B5D38] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            };

            return (
              <>
                <div className="space-y-1">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    দৈনিক কাজ
                  </div>
                  {dailyItems.map(renderNavBtn)}
                </div>

                <div className="space-y-1 pt-2 border-t border-slate-100">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    হিসাব
                  </div>
                  {accountItems.map(renderNavBtn)}
                </div>

                <div className="space-y-1 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSystemNavOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-50"
                  >
                    <span>সিস্টেম</span>
                    {showSystemItems ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {showSystemItems && (
                    <div className="space-y-1 pt-0.5">
                      {systemItems.map(renderNavBtn)}
                      <div className="mx-2 mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Type className="w-3 h-3" /> বাংলা ফন্ট
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowFontCompare(true)}
                            className="text-[#0B5D38] hover:underline"
                          >
                            তুলনা
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'noto', label: 'নোটো' },
                              { id: 'anek', label: 'অনেক' },
                              { id: 'hind', label: 'হিন্দ' },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setFontPreset(f.id)}
                              className={`py-1 rounded text-[10px] font-semibold transition-colors ${
                                fontPreset === f.id
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <AvatarImg src={authUser.photoUrl} name={authUser.fullName} sizeClass="w-9 h-9" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">{authUser.fullName}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {authUser.role === 'superadmin' || authUser.role === 'admin'
                  ? 'অ্যাডমিন'
                  : authUser.role === 'staff'
                  ? 'স্টাফ'
                  : authUser.role === 'investor'
                  ? 'উদ্যোক্তা (ভিউ-অনলি)'
                  : 'ভিউয়ার'}
              </div>
            </div>
          </div>
          {hasOwnInvestorProfile && (
            <button
              type="button"
              onClick={onOpenInvestorPortal}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
            >
              <Wallet className="w-3.5 h-3.5" />
              আমার বিনিয়োগ প্রোফাইল
            </button>
          )}
          {!authUser?.isPreview && (
            <button
              type="button"
              onClick={() => {
                setPwMsg('');
                setProfilePwModalOpen(true);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
            >
              <KeyRound className="w-3 h-3" />
              পাসওয়ার্ড পরিবর্তন
            </button>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="flex-1 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              গ্রাহক সাইট
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
              aria-label="লগআউট"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-500 flex items-center gap-2 truncate">
              <span>সূর্যোদয়</span>
              <span>/</span>
              <span className="font-semibold text-slate-900 truncate">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('readme')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#0B5D38]" />
              নির্দেশিকা
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              আয়-ব্যয় খাতা
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              রিপোর্ট
            </button>
            <PWAInstallButton compact />
            {hasOwnInvestorProfile && (
              <button
                type="button"
                onClick={onOpenInvestorPortal}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">আমার বিনিয়োগ প্রোফাইল</span>
                <span className="sm:hidden">প্রোফাইল</span>
              </button>
            )}
            {isSuperadmin && !authUser?.isPreview && (
              <button
                type="button"
                disabled={previewLoading}
                onClick={handleEnterAdminPreview}
                title="সাধারণ অ্যাডমিন ঠিক কী দেখেন তা যাচাই করুন"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Eye className="w-3.5 h-3.5" />
                {previewLoading ? 'চালু হচ্ছে...' : 'অ্যাডমিন ভিউ'}
              </button>
            )}
            {canMutate && (
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setAddMemberMinimized(false);
                  setAddMemberOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                নতুন গ্রাহক
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 pb-20 lg:pb-6 max-w-7xl w-full mx-auto space-y-5 sm:space-y-6">
          {authUser?.isPreview && (
            <div className="no-print bg-amber-50 border-2 border-amber-400 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>অ্যাডমিন প্রিভিউ মোড চালু:</strong> এখন একজন সাধারণ অ্যাডমিন ঠিক যা দেখেন (যেমন অডিট লগে আপনার নাম গোপন থাকে ও সুপার অ্যাডমিন মেনু বন্ধ থাকে), আপনিও তা-ই দেখছেন।
                </span>
              </div>
              <button
                type="button"
                onClick={handleExitAdminPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-semibold whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {savedSuperSession ? 'সুপার অ্যাডমিনে ফিরুন' : 'লগআউট করে ফিরুন'}
              </button>
            </div>
          )}
          {(authUser?.role === 'viewer' || isInvestorRole) && (
            <div className="no-print bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs text-sky-950">
              <div className="flex items-center gap-2.5 min-w-0">
                <Eye className="w-4 h-4 text-sky-700 shrink-0" />
                <span>
                  {isInvestorRole ? (
                    <>
                      <strong>উদ্যোক্তা ভিউ-অনলি মোড সক্রিয়:</strong> আপনি প্রকল্পের সব হিসাব, সদস্য, কিস্তি, বিনিয়োগ ও রিপোর্ট দেখতে পারবেন; তবে প্রকল্পের কোনো তথ্য পরিবর্তন বা মুছতে পারবেন না।
                    </>
                  ) : (
                    <>
                      <strong>ভিউ-অনলি মোড সক্রিয়:</strong> আপনি সব হিসাব, সদস্য তালিকা, কিস্তি, বিনিয়োগ ও রিপোর্ট দেখতে পারবেন; তবে কোনো তথ্য যোগ, পরিবর্তন বা মুছতে পারবেন না।
                    </>
                  )}
                </span>
              </div>
              {isInvestorRole && (
                <button
                  type="button"
                  onClick={onOpenInvestorPortal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5D38] hover:bg-[#074227] text-white rounded-lg font-semibold whitespace-nowrap shrink-0"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  আমার প্রোফাইল ও তথ্য আপডেট
                </button>
              )}
            </div>
          )}
          {dataLoadError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800">
              <span>{dataLoadError}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => refreshAll()}
                  className="px-3 py-1.5 bg-white border border-red-200 rounded-lg font-semibold hover:bg-red-100"
                >
                  পুনরায় চেষ্টা করুন
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3 py-1.5 bg-red-700 text-white rounded-lg font-semibold hover:bg-red-800"
                >
                  পুনরায় সাইন-ইন
                </button>
              </div>
            </div>
          )}
          {globalActionMsg && (
            <div className="no-print bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-[#0B5D38]">
              <span>{globalActionMsg}</span>
              <button
                type="button"
                onClick={() => setGlobalActionMsg('')}
                className="p-1 text-emerald-700 hover:text-emerald-950 rounded"
                aria-label="বার্তা বন্ধ করুন"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {isAdminAccess && (() => {
            const currentYm = currentYmDhaka();
            const lastMs = lastBackupAt ? new Date(lastBackupAt).getTime() : 0;
            const daysSince = lastMs > 0 ? Math.floor((Date.now() - lastMs) / (1000 * 60 * 60 * 24)) : null;
            const needsBackup = daysSince === null || daysSince >= 30;
            if (!needsBackup || backupReminderDismissedYm === currentYm) return null;
            return (
              <div className="no-print bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
                <div className="flex items-center gap-2 min-w-0">
                  <Database className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    <strong>মাসিক ব্যাকআপ রিমাইন্ডার:</strong>{' '}
                    {daysSince === null
                      ? 'এই ব্রাউজারে এখনো কোনো ডেটাবেজ ব্যাকআপ নেওয়া হয়নি।'
                      : `সর্বশেষ ব্যাকআপ নেওয়া হয়েছিল ${toBanglaDigits(daysSince)} দিন আগে (${formatBanglaDate(lastBackupAt)})।`}{' '}
                    সুরক্ষার জন্য অফলাইনে একটি কপি সংরক্ষণ করুন।
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    ব্যাকআপ ডাউনলোড
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBackupReminderDismissedYm(currentYm);
                      try {
                        localStorage.setItem('surjodoy_backup_reminder_dismissed_ym', currentYm);
                      } catch {
                        // Ignore storage errors
                      }
                    }}
                    className="p-1.5 text-amber-800 hover:bg-amber-100 rounded-lg"
                    title="এই মাসের জন্য বন্ধ করুন"
                    aria-label="রিমাইন্ডার বন্ধ করুন"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}
          {loadingData && !overview ? (
            <div className="space-y-6 anim-fade-in" aria-label="তথ্য লোড হচ্ছে" aria-busy="true">
              {/* Header skeleton matching dashboard title & controls */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="h-6 w-72 max-w-full bg-slate-200/80 rounded-md" />
                  <div className="h-3.5 w-96 max-w-full bg-slate-200/60 rounded" />
                </div>
                <div className="h-9 w-48 bg-white border border-slate-200 rounded-lg" />
              </div>
              {/* 3-tab switcher skeleton */}
              <div className="h-11 w-full sm:w-80 bg-slate-100 border border-slate-200 rounded-xl" />
              {/* Primary card matching running-month unpaid list */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="h-4 w-56 max-w-full bg-slate-200/80 rounded" />
                    <div className="h-3 w-72 max-w-full bg-slate-200/60 rounded" />
                  </div>
                  <div className="h-4 w-24 bg-slate-200/70 rounded shrink-0" />
                </div>
                <div className="divide-y divide-slate-100">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="h-4 w-44 bg-slate-200/80 rounded" />
                        <div className="h-3 w-64 max-w-full bg-slate-200/60 rounded" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="h-7 w-14 bg-slate-200/70 rounded-lg" />
                        <div className="h-7 w-24 bg-slate-200/60 rounded-lg" />
                        <div className="h-7 w-16 bg-slate-200/60 rounded-lg" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {/* Secondary card matching running-month 3-KPI strip */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="space-y-1.5">
                  <div className="h-4 w-64 max-w-full bg-slate-200/80 rounded" />
                  <div className="h-3 w-80 max-w-full bg-slate-200/60 rounded" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="h-24 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                      <div className="h-3 w-28 bg-slate-200/70 rounded" />
                      <div className="h-7 w-32 bg-slate-200/80 rounded" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {/* TAB 1: EXECUTIVE ERP OVERVIEW */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              {/* Executive Title, Live Auto-Refresh, Font Switcher & Period Bar */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span
                        className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                          liveAutoRefresh ? 'bg-[#0B5D38]' : 'bg-slate-400'
                        }`}
                      />
                    </span>
                    <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                      সূর্যোদয় ক্ষুদ্রঋণ — লাইভ আর্থিক ড্যাশবোর্ড
                    </h1>
                    {lastUpdatedAt && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-num text-slate-500">
                        <Clock className="w-3 h-3 text-[#0B5D38]" />
                        সর্বশেষ হালনাগাদ: {formatBanglaTimeOnly(lastUpdatedAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    প্রকল্পের মোট পুঁজি, কিস্তি আদায়, মাঠ বকেয়া ও আয়-ব্যয়ের সমন্বিত হিসাব (বন্দর, নারায়ণগঞ্জ)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Live Auto-Refresh & Manual Refresh */}
                  <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setLiveAutoRefresh((v) => {
                          const next = !v;
                          if (next) setLiveCountdown(45);
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                        liveAutoRefresh
                          ? 'bg-emerald-50 text-[#0B5D38] border border-emerald-200/80'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                      title={
                        liveAutoRefresh
                          ? 'লাইভ সিঙ্ক চালু আছে (অন্য ডিভাইসে পরিবর্তন হলে সাথে সাথে হালনাগাদ হয়) · ক্লিক করে বিরতি দিন'
                          : 'অটো-রিফ্রেশ বন্ধ আছে · ক্লিক করে চালু করুন'
                      }
                    >
                      {liveAutoRefresh ? (
                        <>
                          <Activity className="w-3 h-3 text-[#0B5D38]" />
                          <span>
                            {silentRefreshing ? 'হালনাগাদ হচ্ছে...' : `লাইভ সিঙ্ক · ${toBanglaDigits(liveCountdown)}সে`}
                          </span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>বিরতি (চালু করুন)</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => refreshAll(true)}
                      disabled={silentRefreshing}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                      title="এখনই রিফ্রেশ করুন"
                    >
                      <RefreshCw className={`w-3 h-3 ${silentRefreshing ? 'animate-spin text-[#0B5D38]' : ''}`} />
                      রিফ্রেশ
                    </button>
                    {['superadmin', 'admin'].includes(authUser.role) && (
                      <button
                        type="button"
                        onClick={() => void handleBroadcastUpdate()}
                        disabled={broadcastingUpdate}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 font-semibold whitespace-nowrap disabled:opacity-60"
                        title="সব লগইন থাকা ফোন ও ল্যাপটপে লাল আপডেট নোটিশ পাঠান"
                      >
                        <Radio className="w-3 h-3" />
                        {broadcastingUpdate ? 'পাঠানো হচ্ছে...' : 'আপডেট নোটিশ'}
                      </button>
                    )}
                  </div>
                  {broadcastMsg && (
                    <span className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1">
                      {broadcastMsg}
                    </span>
                  )}

                  {dashSubTab !== 'today' && (
                    <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                      {(
                        [
                          { id: 'all', label: 'সব সময়' },
                          { id: 'month', label: 'চলতি মাস' },
                          { id: '7d', label: '৭ দিন' },
                          { id: 'today', label: 'আজকে' },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setDashPeriod(p.id)}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            dashPeriod === p.id
                              ? 'bg-[#0B5D38] text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 3-Tab Dashboard Switcher: আজ | হিসাব | বিশ্লেষণ */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-xl w-full sm:w-fit">
                {(
                  [
                    {
                      id: 'today',
                      label: `আজ (${toBanglaDigits(runningMonthStats.unpaidMemberIds.size)} বাকি)`,
                    },
                    { id: 'accounts', label: 'হিসাব' },
                    { id: 'analytics', label: 'বিশ্লেষণ' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDashSubTab(tab.id)}
                    className={`flex-1 sm:flex-none px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                      dashSubTab === tab.id
                        ? 'bg-[#0B5D38] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* TODAY TAB: Running-Month Unpaid Members First (with 1-tap Call buttons) */}
              {dashSubTab === 'today' && (() => {
                const unpaidList: Array<{ member: MemberRecord; loan: LoanRecord; due: number }> = [];
                const seenMembers = new Set<number>();
                for (const m of members) {
                  if (!runningMonthStats.unpaidMemberIds.has(m.id) || seenMembers.has(m.id)) continue;
                  const activeLoan = (m.loans || []).find((l) => l.status !== 'closed');
                  if (!activeLoan) continue;
                  const due = Math.max(0, Number(activeLoan.total_payable || 0) - Number(activeLoan.paid_amount || 0));
                  seenMembers.add(m.id);
                  unpaidList.push({ member: m, loan: activeLoan, due });
                }
                unpaidList.sort((a, b) =>
                  String(a.loan.next_due_date || '9999-12-31').localeCompare(
                    String(b.loan.next_due_date || '9999-12-31')
                  )
                );

                return (
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="px-4 py-3 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          চলতি মাসে জমা দেননি ({formatBanglaMonthYm(runningMonth)}) — {toBanglaDigits(unpaidList.length)} জন
                        </h3>
                        <p className="text-[11px] text-slate-600">
                          এখান থেকেই সরাসরি কল করুন, WhatsApp রিমাইন্ডার পাঠান বা কিস্তি জমা নিন
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMemberFilter('unpaid_month');
                          setMemberPage(1);
                          setActiveTab('members');
                        }}
                        className="text-xs font-semibold text-[#0B5D38] hover:underline whitespace-nowrap"
                      >
                        পূর্ণ তালিকা ({toBanglaDigits(unpaidList.length)}) →
                      </button>
                    </div>
                    {unpaidList.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs font-semibold text-[#0B5D38]">
                        অসাধারণ! এই মাসে চলমান সকল সদস্য কিস্তি জমা দিয়েছেন।
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {unpaidList.slice(0, 12).map(({ member, loan, due }) => {
                          const cleanTel = getCallableBdPhone(member.phone);
                          const isLate = loan.status === 'overdue' || getNextDueCountdown(loan.next_due_date, loan.status).level === 'overdue';
                          return (
                            <div
                              key={member.id}
                              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50 dash-row-interactive"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openMemberProfile(member)}
                                    className="font-bold text-sm text-slate-900 hover:text-[#0B5D38] hover:underline text-left"
                                  >
                                    {member.name}
                                  </button>
                                  <span className="font-mono text-[11px] text-slate-500">{member.member_no}</span>
                                  {isLate && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-50 text-red-700 border border-red-200 rounded">
                                      মেয়াদোত্তীর্ণ
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                  <span>
                                    কিস্তি:{' '}
                                    <strong className="font-num tabular-nums text-slate-900">
                                      {formatBDT(Math.min(due, Number(loan.installment_amount || 0)))}
                                    </strong>
                                  </span>
                                  <span>তারিখ: {formatBanglaDate(loan.next_due_date)}</span>
                                  <span className="font-mono">{cleanTel ? toBanglaDigits(cleanTel) : 'নম্বর নেই'}</span>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {cleanTel ? (
                                  <>
                                    <a
                                      href={`tel:${cleanTel}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
                                    >
                                      <Phone className="w-3.5 h-3.5" />
                                      কল
                                    </a>
                                    <a
                                      href={buildInstallmentReminderWhatsAppUrl({
                                        memberName: member.name,
                                        memberNo: member.member_no,
                                        phone: cleanTel,
                                        loanCode: loan.loan_code,
                                        installmentAmount: Number(loan.installment_amount || 0),
                                        nextDueDate: loan.next_due_date,
                                        remainingAmount: due,
                                        status: loan.status,
                                      })}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      WhatsApp
                                    </a>
                                  </>
                                ) : (
                                  <>
                                    <span
                                      title="মোবাইল নম্বর যুক্ত নেই"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                                    >
                                      <Phone className="w-3.5 h-3.5" />
                                      কল
                                    </span>
                                    <span
                                      title="WhatsApp পাঠাতে প্রোফাইল থেকে ১১ ডিজিটের নম্বর যোগ করুন"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      নম্বর নেই
                                    </span>
                                  </>
                                )}
                                {canMutate && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModalError('');
                                      setCollectTarget({ member, loan });
                                      setCollectAmount(String(Math.min(due, Number(loan.installment_amount || 0))));
                                      setCollectTrxId('');
                                      setCollectNotes('');
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg whitespace-nowrap"
                                  >
                                    জমা নিন
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Today's Action Queue ("আজকের কাজ") */}
              {dashSubTab === 'today' && (() => {
                type DueTask = {
                  member: MemberRecord;
                  loan: LoanRecord;
                  due: number;
                  countdown: ReturnType<typeof getNextDueCountdown>;
                };
                const todayDues: DueTask[] = [];
                const overdueDues: DueTask[] = [];
                for (const m of members) {
                  for (const l of m.loans || []) {
                    if (l.status === 'closed') continue;
                    const due = Math.max(0, Number(l.total_payable || 0) - Number(l.paid_amount || 0));
                    if (due <= 0) continue;
                    const cd = getNextDueCountdown(l.next_due_date, l.status);
                    if (cd.level === 'today') {
                      todayDues.push({ member: m, loan: l, due, countdown: cd });
                    } else if (l.status === 'overdue' || cd.level === 'overdue') {
                      overdueDues.push({ member: m, loan: l, due, countdown: cd });
                    }
                  }
                }
                overdueDues.sort((a, b) =>
                  String(a.loan.next_due_date || '9999-12-31').localeCompare(
                    String(b.loan.next_due_date || '9999-12-31')
                  )
                );

                const activeDueList = todayTaskTab === 'today' ? todayDues : overdueDues;
                const overdueFilterCount = new Set(overdueDues.map((x) => x.member.id)).size;

                return (
                  <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">আজকের কাজ ও অগ্রাধিকার তালিকা</h3>
                        <p className="text-[11px] text-slate-600">
                          আজকের কিস্তি, তারিখ পার হওয়া সদস্য ও অনুমোদন বাকি পেমেন্টে দ্রুত পদক্ষেপ নিন
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTodayTaskTab('today')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                            todayTaskTab === 'today'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                          }`}
                        >
                          আজকের কিস্তি ({toBanglaDigits(todayDues.length)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setTodayTaskTab('overdue')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                            todayTaskTab === 'overdue'
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-red-50'
                          }`}
                        >
                          তারিখ পার হওয়া ({toBanglaDigits(overdueFilterCount)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setTodayTaskTab('pending')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                            todayTaskTab === 'pending'
                              ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                          }`}
                        >
                          অনুমোদন বাকি ({toBanglaDigits(pendingPayments.length)})
                        </button>
                      </div>
                    </div>

                    {todayTaskTab === 'pending' ? (
                      <div className="divide-y divide-slate-100">
                        {pendingPayments.length === 0 ? (
                          <div className="px-4 py-6 text-center text-xs text-slate-600">
                            বর্তমানে অনুমোদনের অপেক্ষায় কোনো অনলাইন পেমেন্ট নেই।
                          </div>
                        ) : (
                          <>
                            {pendingPayments.slice(0, 5).map((pr) => (
                              <div
                                key={pr.id}
                                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-sm text-slate-900">{pr.member_name}</span>
                                    <span className="font-mono text-[11px] font-semibold text-[#0B5D38]">
                                      {pr.member_no} · {pr.loan_code}
                                    </span>
                                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded uppercase">
                                      {pr.method}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-600 mt-0.5">
                                    TrxID: <span className="font-mono font-semibold text-slate-800">{pr.trx_id}</span> · নম্বর:{' '}
                                    <span className="font-num">{toBanglaDigits(pr.sender_phone)}</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <strong className="font-num tabular-nums text-sm text-[#0B5D38]">
                                    {formatBDT(pr.amount)}
                                  </strong>
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('payments')}
                                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
                                  >
                                    যাচাই করুন
                                  </button>
                                </div>
                              </div>
                            ))}
                            <div className="px-4 py-2.5 bg-slate-50 flex justify-end">
                              <button
                                type="button"
                                onClick={() => setActiveTab('payments')}
                                className="text-xs font-semibold text-[#0B5D38] hover:underline"
                              >
                                সব পেমেন্ট দেখুন ({toBanglaDigits(pendingPayments.length)}) →
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {activeDueList.length === 0 ? (
                          <div className="px-4 py-6 text-center text-xs text-slate-600 space-y-2">
                            <div>
                              {todayTaskTab === 'today'
                                ? 'আজকের তারিখে কোনো নির্ধারিত কিস্তি বাকি নেই।'
                                : 'তারিখ পার হওয়া কোনো বকেয়া কিস্তি নেই।'}
                            </div>
                            {todayTaskTab === 'today' && (overdueDues.length > 0 || pendingPayments.length > 0) && (
                              <div className="flex flex-wrap justify-center gap-2 pt-1">
                                {overdueDues.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setTodayTaskTab('overdue')}
                                    className="px-3 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md"
                                  >
                                    তারিখ পার হওয়া দেখুন ({toBanglaDigits(overdueFilterCount)})
                                  </button>
                                )}
                                {pendingPayments.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setTodayTaskTab('pending')}
                                    className="px-3 py-1 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md"
                                  >
                                    অনুমোদন বাকি দেখুন ({toBanglaDigits(pendingPayments.length)})
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            {activeDueList.slice(0, 5).map(({ member, loan, due, countdown }) => {
                              const cleanTel = getCallableBdPhone(member.phone);
                              return (
                                <div
                                  key={loan.id}
                                  className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 hover:bg-slate-50"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openMemberProfile(member)}
                                        className="font-bold text-sm text-slate-900 hover:text-[#0B5D38] hover:underline text-left"
                                      >
                                        {member.name}
                                      </button>
                                      <span className="font-mono text-[11px] font-semibold text-slate-600">
                                        {member.member_no} · {loan.loan_code}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${
                                          todayTaskTab === 'overdue'
                                            ? 'bg-red-50 text-red-700 border border-red-200'
                                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                                        }`}
                                      >
                                        {countdown.label}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                      <span>
                                        কিস্তি:{' '}
                                        <strong className="font-num tabular-nums text-slate-900">
                                          {formatBDT(Math.min(due, Number(loan.installment_amount || 0)))}
                                        </strong>
                                      </span>
                                      <span>
                                        মোট বাকি:{' '}
                                        <strong className={`font-num tabular-nums ${getDueColorClass(loan, due)}`}>
                                          {formatBDT(due)}
                                        </strong>
                                      </span>
                                      <span>তারিখ: {formatBanglaDate(loan.next_due_date)}</span>
                                      {loan.operator_name && <span>অপারেটর: {loan.operator_name}</span>}
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    {cleanTel ? (
                                      <>
                                        <a
                                          href={`tel:${cleanTel}`}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                                        >
                                          <Phone className="w-3.5 h-3.5" />
                                          কল
                                        </a>
                                        <a
                                          href={buildInstallmentReminderWhatsAppUrl({
                                            memberName: member.name,
                                            memberNo: member.member_no,
                                            phone: cleanTel,
                                            loanCode: loan.loan_code,
                                            installmentAmount: Number(loan.installment_amount || 0),
                                            nextDueDate: loan.next_due_date,
                                            remainingAmount: due,
                                            status: loan.status,
                                          })}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                                        >
                                          <MessageCircle className="w-3.5 h-3.5" />
                                          WhatsApp
                                        </a>
                                      </>
                                    ) : (
                                      <>
                                        <span
                                          title="মোবাইল নম্বর যুক্ত নেই"
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                                        >
                                          <Phone className="w-3.5 h-3.5" />
                                          কল
                                        </span>
                                        <span
                                          title="WhatsApp পাঠাতে প্রোফাইল থেকে ১১ ডিজিটের নম্বর যোগ করুন"
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                                        >
                                          <MessageCircle className="w-3.5 h-3.5" />
                                          নম্বর নেই
                                        </span>
                                      </>
                                    )}
                                    {canMutate && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setModalError('');
                                          setCollectTarget({ member, loan });
                                          setCollectAmount(String(Math.min(due, Number(loan.installment_amount || 0))));
                                          setCollectTrxId('');
                                          setCollectNotes('');
                                        }}
                                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
                                      >
                                        জমা নিন
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            <div className="px-4 py-2.5 bg-slate-50 flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setCollectionFilter(todayTaskTab === 'overdue' ? 'overdue' : 'unpaid_month');
                                  setActiveTab('collection');
                                }}
                                className="text-xs font-semibold text-[#0B5D38] hover:underline"
                              >
                                মাঠ কালেকশনে সব দেখুন ({toBanglaDigits(activeDueList.length)}) →
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Row 0: Smart Indicators Strip */}
              {dashSubTab === 'accounts' && overview.smartMetrics && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-gradient-to-br from-emerald-50/85 via-white to-amber-50/50 border-2 border-[#0B5D38]/30 rounded-xl p-4 space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-800">
                        মাসিক আদায়ের লক্ষ্যমাত্রা ({formatBanglaMonthYm(overview.smartMetrics.thisMonth)})
                      </span>
                      <span className={`px-2 py-0.5 rounded-md bg-[#0B5D38] text-white font-num tabular-nums text-xs font-extrabold ${changedDashMetrics.monthlyTargetPct ? 'dash-value-flash' : ''}`}>
                        {toBanglaDigits(overview.smartMetrics.monthlyTargetPct)}%
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">চলমান মাসে মোট উঠবে (লক্ষ্য):</span>
                      <strong className="text-xl sm:text-2xl font-extrabold font-num tabular-nums text-[#0B5D38] tracking-tight">
                        {formatBDT(overview.smartMetrics.monthlyTargetAmount)}
                      </strong>
                    </div>
                    <div className="h-2.5 w-full bg-slate-200/80 rounded-full overflow-hidden">
                      <MonthlyTargetBarFill pct={overview.smartMetrics.monthlyTargetPct} />
                    </div>
                    <div className="flex items-center justify-between text-xs font-num tabular-nums pt-0.5">
                      <span className={`text-emerald-900 font-bold px-0.5 ${changedDashMetrics.thisMonthCollected ? 'dash-value-flash' : ''}`}>
                        উঠেছে: {formatBDT(overview.smartMetrics.thisMonthCollected)}
                      </span>
                      <span className="text-[#C25E00] font-bold">
                        আরো বাকি: {formatBDT(Math.max(0, overview.smartMetrics.monthlyTargetAmount - overview.smartMetrics.thisMonthCollected))}
                      </span>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-center gap-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-600">গত মাসের তুলনায় আদায় (MoM)</span>
                      {overview.smartMetrics.monthOverMonthPct !== null && (
                        <span
                          className={`inline-flex items-center gap-1 font-num tabular-nums font-bold ${
                            overview.smartMetrics.monthOverMonthPct >= 0 ? 'text-[#0B5D38]' : 'text-red-600'
                          }`}
                        >
                          {overview.smartMetrics.monthOverMonthPct >= 0 ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                          )}
                          {overview.smartMetrics.monthOverMonthPct >= 0 ? '+' : ''}
                          {toBanglaDigits(overview.smartMetrics.monthOverMonthPct)}%
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between gap-2 text-xs font-num tabular-nums">
                      <div>
                        <span className="text-[11px] text-slate-600 block">চলতি মাস</span>
                        <strong className="text-sm text-slate-900">
                          {formatBDT(overview.smartMetrics.thisMonthCollected)}
                        </strong>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-slate-600 block">
                          পূর্বের মাস ({formatBanglaMonthYm(overview.smartMetrics.prevMonth)})
                        </span>
                        <span className="font-semibold text-slate-700">
                          {formatBDT(overview.smartMetrics.prevMonthCollected)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setLedgerView('expense');
                      setActiveTab('ledger');
                    }}
                    className={`text-left rounded-xl p-4 border dash-card-interactive flex flex-col justify-center gap-2.5 ${
                      overview.smartMetrics.anomalyExpenses.length > 0
                        ? 'bg-amber-50/60 border-amber-300 hover:bg-amber-50'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 ${
                            overview.smartMetrics.anomalyExpenses.length > 0 ? 'text-amber-600' : 'text-slate-500'
                          }`}
                        />
                        বড় ব্যয় সতর্কতা (গড়ের ২×+)
                      </span>
                      <span className="font-num tabular-nums font-bold text-amber-800">
                        {toBanglaDigits(overview.smartMetrics.anomalyExpenses.length)}টি
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-2">
                      {overview.smartMetrics.anomalyExpenses.length > 0 ? (
                        <span>
                          সর্বোচ্চ ব্যয়:{' '}
                          <strong className="text-red-700 font-num tabular-nums">
                            {formatBDT(overview.smartMetrics.anomalyExpenses[0].amount)}
                          </strong>{' '}
                          ({overview.smartMetrics.anomalyExpenses[0].description}) → খাতায় দেখুন
                        </span>
                      ) : (
                        <span>সকল ব্যয় স্বাভাবিক সীমার মধ্যে রয়েছে (গড়: {formatBDT(overview.smartMetrics.meanExpense)})</span>
                      )}
                    </div>
                  </button>
                </div>
              )}

              {/* Row 1: 3 Featured Financial Balance Cards */}
              {dashSubTab === 'accounts' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-[#0B5D38] text-white rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-emerald-100 font-medium">
                      প্রকল্পের মোট পুঁজি ও তহবিল (মূলধন + সঞ্চয়)
                    </div>
                    <div className={`text-2xl sm:text-3xl font-bold font-num tabular-nums mt-2 inline-block px-1 -mx-1 ${changedDashMetrics.capital ? 'dash-value-flash' : ''}`}>
                      {formatBDT(overview.summary.totalInvestorCapital)}
                    </div>
                  </div>
                  <div className="text-[11px] text-emerald-100/90 mt-3 pt-3 border-t border-emerald-700/70 font-num tabular-nums">
                    মূলধন {formatBDT(overview.summary.initialCapital || 0)} + মাসিক সঞ্চয়{' '}
                    {formatBDT(overview.summary.totalSavings || 0)}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-slate-500 font-medium">
                      {dashPeriod === 'all'
                        ? 'মোট কিস্তি আদায় (Cash & MFS)'
                        : dashPeriod === 'month'
                        ? 'চলতি মাসের কিস্তি আদায়'
                        : dashPeriod === '7d'
                        ? 'সর্বশেষ ৭ দিনের কিস্তি আদায়'
                        : 'আজকের কিস্তি আদায়'}
                    </div>
                    <div className={`text-2xl sm:text-3xl font-bold font-num tabular-nums text-[#0B5D38] mt-2 inline-block px-1 -mx-1 ${changedDashMetrics.periodCollected ? 'dash-value-flash' : ''}`}>
                      {formatBDT(periodCollected)}
                    </div>
                    {dashPeriod === 'all' &&
                      overview.reconciliationIssues &&
                      overview.reconciliationIssues.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const issue = overview.reconciliationIssues?.[0];
                            const target = issue ? members.find((m) => m.id === issue.memberId) : null;
                            if (target) openMemberProfile(target);
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded px-2 py-1 text-left"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                          <span>
                            রসিদ যোগফল {formatBDT(overview.summary.installmentCollectedTotal || 0)} ·{' '}
                            {overview.reconciliationIssues[0].loanCode}-এ{' '}
                            {formatBDT(Math.abs(overview.reconciliationIssues[0].diff))} পার্থক্য (দেখুন)
                          </span>
                        </button>
                      )}
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-bold text-slate-800 font-sans">
                        হাতে নগদ ব্যালেন্স:
                      </span>
                      <strong
                        className={`text-lg sm:text-xl font-extrabold font-num px-1 -mx-1 ${
                          (overview.summary.currentBalance || 0) < 0 ? 'text-red-700' : 'text-[#0B5D38]'
                        } ${changedDashMetrics.currentBalance ? 'dash-value-flash' : ''}`}
                      >
                        {(overview.summary.currentBalance || 0) < 0 ? '-' : ''}
                        {formatBDT(Math.abs(overview.summary.currentBalance || 0))}
                      </strong>
                      <button
                        type="button"
                        onClick={() => setShowCashAudit((v) => !v)}
                        className="font-sans text-[11px] font-semibold text-sky-700 hover:underline whitespace-nowrap"
                      >
                        {showCashAudit ? 'লুকান' : 'হিসাব বিশ্লেষণ'}
                      </button>
                    </span>
                    <span className="text-[11px] text-slate-500 font-num">
                      সর্বমোট: {formatBDT(overview.summary.totalCollected)}
                    </span>
                  </div>
                </div>

                {(() => {
                  const overdueN = Number(overview.summary.overdueLoans || 0);
                  const alert = overdueN > 0;
                  return (
                    <div
                      className={`rounded-xl p-5 flex flex-col justify-between relative border ${
                        alert ? 'bg-red-50/40 border-red-300' : 'bg-white border-amber-200'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${alert ? 'bg-red-600' : 'bg-amber-500'}`} />
                            <span className={`text-xs sm:text-sm font-bold ${alert ? 'text-red-700' : 'text-amber-800'}`}>
                              মাঠে অনাদায়ী স্থিতি (Outstanding)
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap ${
                              alert ? 'text-red-700 bg-red-100' : 'text-amber-800 bg-amber-100'
                            }`}
                          >
                            {alert ? `মেয়াদোত্তীর্ণ ${toBanglaDigits(overdueN)}টি` : 'মেয়াদোত্তীর্ণ নেই'}
                          </span>
                        </div>
                        <div className={`text-2xl sm:text-3xl font-bold font-num tabular-nums mt-2 inline-block px-1 -mx-1 ${alert ? 'text-red-700' : 'text-slate-900'} ${changedDashMetrics.totalDue ? 'dash-value-flash' : ''}`}>
                          {formatBDT(overview.summary.totalDue)}
                        </div>
                      </div>
                      <div
                        className={`text-[11px] text-slate-600 mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-1 font-num tabular-nums ${
                          alert ? 'border-red-200/70' : 'border-amber-200/70'
                        }`}
                      >
                        <span>
                          {dashPeriod === 'all' ? 'মোট বিতরণ' : 'এই সময়ের বিতরণ'}: {formatBDT(periodDisbursed)}
                        </span>
                        <span>মুনাফাসহ: {formatBDT(overview.summary.totalPayable)}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
              )}

              {/* Running Month Active Loan Collection Tracker (Paid vs Unpaid) */}
              {dashSubTab === 'today' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      চলমান কিস্তি — রানিং মাসের আদায় অবস্থান ({formatBanglaMonthYm(runningMonth)})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      মোট {toBanglaDigits(runningMonthStats.totalRunningLoans)}টি চলমান কিস্তি ({toBanglaDigits(runningMonthStats.totalRunningMembers)} জন গ্রাহক) এর মধ্যে রানিং মাসে কারা জমা করেছে ও কারা এখনো জমা করেনি
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-600 font-medium">মাস নির্বাচন:</label>
                    <input
                      type="month"
                      value={runningMonth}
                      onChange={(e) => e.target.value && setRunningMonth(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono min-w-[145px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMemberFilter('active');
                      setMemberPage(1);
                      setActiveTab('members');
                    }}
                    className="text-left p-4 rounded-xl border border-slate-200 bg-slate-50 hover:border-slate-300 dash-card-interactive"
                  >
                    <div className="text-xs text-slate-600 font-medium">মোট চলমান কিস্তি</div>
                    <div className={`text-2xl font-bold font-num tabular-nums text-slate-900 mt-1 inline-block px-1 -mx-1 ${changedDashMetrics.totalRunning ? 'dash-value-flash' : ''}`}>
                      {toBanglaDigits(runningMonthStats.totalRunningMembers)} জন{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({toBanglaDigits(runningMonthStats.totalRunningLoans)}টি ঋণ)
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMemberFilter('paid_month');
                      setMemberPage(1);
                      setActiveTab('members');
                    }}
                    className="text-left p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 dash-card-interactive"
                  >
                    <div className="text-xs text-[#0B5D38] font-bold">রানিং মাসে জমা করেছে</div>
                    <div className={`text-2xl font-bold font-num tabular-nums text-[#0B5D38] mt-1 inline-block px-1 -mx-1 ${changedDashMetrics.paidCount ? 'dash-value-flash' : ''}`}>
                      {toBanglaDigits(runningMonthStats.paidMemberIds.size)} জন{' '}
                      <span className="text-xs font-normal text-emerald-800">
                        ({toBanglaDigits(runningMonthStats.paidLoansCount)}টি কিস্তি · তালিকা দেখুন →)
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMemberFilter('unpaid_month');
                      setMemberPage(1);
                      setActiveTab('members');
                    }}
                    className="text-left p-4 rounded-xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100/70 dash-card-interactive"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-amber-900 font-bold">
                        রানিং মাসে জমা করেনি
                      </span>
                      <span className="text-[10px] font-bold text-amber-900 bg-amber-200/80 px-1.5 py-0.5 rounded">বাকি</span>
                    </div>
                    <div className={`text-2xl font-bold font-num tabular-nums text-amber-900 mt-1 inline-block px-1 -mx-1 ${changedDashMetrics.unpaidCount ? 'dash-value-flash' : ''}`}>
                      {toBanglaDigits(runningMonthStats.unpaidMemberIds.size)} জন{' '}
                      <span className="text-xs font-normal text-amber-800">
                        ({toBanglaDigits(runningMonthStats.unpaidLoansCount)}টি কিস্তি · তালিকা দেখুন →)
                      </span>
                    </div>
                  </button>
                </div>
              </div>
              )}

              {dashSubTab === 'accounts' && showCashAudit && (() => {
                const cap = overview.summary.totalInvestorCapital || 0;
                const col = overview.summary.totalCollected || 0;
                const inc = overview.summary.otherIncomeTotal || 0;
                const disb = overview.summary.totalDisbursed || 0;
                const exp = overview.summary.otherExpenseTotal || 0;
                const profW = overview.summary.totalProfitWithdrawn || 0;
                const cur = overview.summary.currentBalance || 0;
                const openingAdj = cur - (cap + col + inc - disb - exp - profW);
                return (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900">বর্তমান হাতে নগদ ব্যালেন্স সমন্বয় বিশ্লেষণ</h3>
                        <p className="text-[11px] text-slate-500">
                          নতুন ঋণ বিতরণ, কিস্তি আদায়, উদ্যোক্তা সঞ্চয় বা আয়-ব্যয় পরিবর্তনের সাথে সাথে এই নগদ ব্যালেন্স স্বয়ংক্রিয়ভাবে সমন্বিত হয়
                        </p>
                      </div>
                      <div className={`font-num tabular-nums text-base font-bold ${cur < 0 ? 'text-red-700' : 'text-[#0B5D38]'}`}>
                        {cur < 0 ? '-' : ''}
                        {formatBDT(Math.abs(cur))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2 border-t border-slate-100">
                      <div>
                        <div className="text-[11px] text-slate-500">(+) মূলধন ও সঞ্চয়</div>
                        <div className="font-num tabular-nums font-bold text-[#0B5D38] mt-0.5">+{formatBDT(cap)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">(+) কিস্তি আদায়</div>
                        <div className="font-num tabular-nums font-bold text-[#0B5D38] mt-0.5">+{formatBDT(col)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">(+) অন্যান্য আয়</div>
                        <div className="font-num tabular-nums font-bold text-[#0B5D38] mt-0.5">+{formatBDT(inc)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">(-) ঋণ বিতরণ</div>
                        <div className="font-num tabular-nums font-bold text-red-700 mt-0.5">-{formatBDT(disb)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">(-) অন্যান্য ব্যয়</div>
                        <div className="font-num tabular-nums font-bold text-red-700 mt-0.5">-{formatBDT(exp)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">(-) লভ্যাংশ উত্তোলন</div>
                        <div className="font-num tabular-nums font-bold text-red-700 mt-0.5">-{formatBDT(profW)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">প্রারম্ভিক সমন্বয়</div>
                        <div className="font-num tabular-nums font-semibold text-slate-700 mt-0.5">
                          {openingAdj >= 0 ? '+' : '-'}
                          {formatBDT(Math.abs(openingAdj))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Row 2: 3 Cycle & Forecast Summary Cards */}
              {dashSubTab === 'accounts' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">অন্যান্য আয়-ব্যয় ও মুনাফা</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ledger')}
                      className="text-[11px] font-semibold text-[#0B5D38] hover:underline"
                    >
                      খাতা দেখুন
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500">অন্যান্য আয় (ফর্ম ও চার্জ)</div>
                      <div className="font-num tabular-nums font-bold text-[#0B5D38] mt-0.5">
                        +{formatBDT(overview.summary.otherIncomeTotal || 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">অন্যান্য ব্যয় (অফিস ও খরচ)</div>
                      <div className="font-num tabular-nums font-bold text-red-700 mt-0.5">
                        -{formatBDT(overview.summary.otherExpenseTotal || 0)}
                      </div>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">মোট প্রজেক্টেড মুনাফা (২০% হার)</span>
                      <span className="font-num tabular-nums font-semibold text-slate-800">
                        {formatBDT(overview.summary.totalProfit || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">সম্পন্ন ঋণের মোট মুনাফা</span>
                      <span className="font-num tabular-nums font-semibold text-slate-800">
                        {formatBDT(overview.summary.closedLoansProfit || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">বণ্টনযোগ্য হিসাবকৃত মুনাফা</span>
                      <span className="font-num tabular-nums font-semibold text-slate-900">
                        {formatBDT(overview.summary.completedProfitNote || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">আয়-ব্যয় খাতের নিট স্থিতি</span>
                      <span
                        className={`font-num tabular-nums font-bold ${
                          netOtherLedger >= 0 ? 'text-[#0B5D38]' : 'text-red-700'
                        }`}
                      >
                        {netOtherLedger >= 0 ? '+' : '-'}
                        {formatBDT(Math.abs(netOtherLedger))}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">আগামী মাসের আদায় প্রাক্কলন</h3>
                    <span className="text-[11px] font-medium text-slate-500">১৫% ঝুঁকি সমন্বিত</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500">সম্ভাব্য কিস্তি আদায়</div>
                      <div className="font-num tabular-nums font-bold text-[#0B5D38] mt-0.5">
                        {formatBDT(overview.summary.nextMonthExpectedCollection || 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">সম্ভাব্য ঝুঁকি (১৫%)</div>
                      <div className="font-num tabular-nums font-bold text-red-700 mt-0.5">
                        -{formatBDT(overview.summary.nextMonthEstimatedRisk || 0)}
                      </div>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">পূর্বের অবশিষ্ট নগদ (+)</span>
                      <span
                        className={`font-num tabular-nums font-semibold ${
                          (overview.summary.currentBalance || 0) < 0 ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {(overview.summary.currentBalance || 0) < 0 ? '-' : ''}
                        {formatBDT(Math.abs(overview.summary.currentBalance || 0))}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">নতুন ঋণ বিতরণযোগ্য তহবিল</span>
                      <span
                        className={`font-num tabular-nums font-bold ${
                          (overview.summary.nextMonthLoanableAmount || 0) < 0 ? 'text-red-700' : 'text-[#F58220]'
                        }`}
                      >
                        {(overview.summary.nextMonthLoanableAmount || 0) < 0 ? '-' : ''}
                        {formatBDT(Math.abs(overview.summary.nextMonthLoanableAmount || 0))}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">ঋণ ও সদস্য পোর্টফোলিও</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('members')}
                      className="text-[11px] font-semibold text-[#0B5D38] hover:underline"
                    >
                      তালিকা দেখুন
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500">সর্বমোট ঋণ হিসাব</div>
                      <div className="font-num tabular-nums text-lg font-bold text-slate-900 mt-0.5">
                        {toBanglaDigits(overview.summary.totalLoans || 0)}টি
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">অপেক্ষমাণ অনলাইন পেমেন্ট</div>
                      <div className="font-num tabular-nums text-lg font-bold text-[#F58220] mt-0.5">
                        {toBanglaDigits(pendingPayments.length)}টি
                      </div>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-num tabular-nums">
                    <span className="text-[#0B5D38]">চলমান: {toBanglaDigits(overview.summary.activeLoans)}টি</span>
                    <span className="text-sky-700">পরিশোধিত: {toBanglaDigits(overview.summary.closedLoans)}টি</span>
                    <span className={overview.summary.overdueLoans ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                      বিলম্বিত: {toBanglaDigits(overview.summary.overdueLoans || 0)}টি
                    </span>
                  </div>
                </div>
              </div>
              )}

              {/* Row 3: Charts Row (Analytics) */}
              {dashSubTab === 'analytics' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
                  <CashflowChart data={overview.monthlySeries} onSelectMonth={openMonthDrilldown} />
                </div>
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">ঋণ পোর্টফোলিও অবস্থা</h3>
                    <p className="text-xs text-slate-500 mt-0.5 mb-3">চলমান, পরিশোধিত এবং বকেয়া ঋণের অনুপাত (ক্লিক করলে তালিকা খুলবে)</p>
                  </div>
                  <div className="flex-1 flex items-center">
                    <PortfolioDonutChart
                      activeLoans={overview.summary.activeLoans || 0}
                      closedLoans={overview.summary.closedLoans || 0}
                      overdueLoans={overview.summary.overdueLoans || 0}
                      onSelectSlice={(slice) => {
                        setAgingBucketFilter(null);
                        setMemberFilter(slice === 'closed' ? 'completed' : slice);
                        setMemberPage(1);
                        setActiveTab('members');
                      }}
                    />
                  </div>
                </div>
              </div>
              )}

              {/* Row 3A: Smart Running Month Donut (Today) & Optional Recovery Curve Toggle (Analytics) */}
              {dashSubTab === 'today' && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-slate-900">রানিং মাসের কিস্তি আদায় অনুপাত</h3>
                    <p className="text-xs text-slate-500 mt-0.5">চলমান কিস্তির মধ্যে জমা বনাম বকেয়া হার</p>
                  </div>
                  <div className="max-w-2xl">
                    <RunningMonthDonutChart
                      paidCount={runningMonthStats.paidLoansCount}
                      unpaidCount={runningMonthStats.unpaidLoansCount}
                      runningMonth={runningMonth}
                      onSelectStatus={(st) => {
                        setAgingBucketFilter(null);
                        setMemberFilter(st);
                        setMemberPage(1);
                        setActiveTab('members');
                      }}
                    />
                  </div>
                </div>
              )}

              {dashSubTab === 'analytics' && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">বিস্তারিত মাসিক আদায় প্রবণতা কার্ভ</h3>
                      <p className="text-[11px] text-slate-500">ওপরের বার চার্টের একই মাসিক তথ্যের লাইন-কার্ভ রূপ</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRecoveryCurve((v) => !v)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap"
                    >
                      {showRecoveryCurve ? 'লুকান' : 'কার্ভ দেখুন'}
                    </button>
                  </div>
                  {showRecoveryCurve && (
                    <MonthlyRecoveryCurveChart data={overview.monthlySeries} onSelectMonth={openMonthDrilldown} />
                  )}
                </div>
              )}

              {/* Row 3A-2: Collection Efficiency & PAR-30/60/90+ Aging Table */}
              {dashSubTab === 'analytics' && overview.portfolioHealth && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">
                        আদায় দক্ষতা, ঝুঁকি সূচক (PAR-30/60/90+) ও বকেয়া সময়সীমা বিশ্লেষণ
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        যেকোনো সারিতে ক্লিক করলে ওই মেয়াদের বকেয়া গ্রাহকদের তালিকা ফিল্টার হয়ে খুলে যাবে
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs font-num tabular-nums">
                      <div>
                        <span className="text-slate-500">সর্বমোট আদায় দক্ষতা: </span>
                        <strong className="text-[#0B5D38]">{toBanglaDigits(overview.portfolioHealth.collectionEfficiencyPct)}%</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">চলতি মাসের দক্ষতা: </span>
                        <strong className="text-sky-700">{toBanglaDigits(overview.portfolioHealth.runningMonthEfficiencyPct)}%</strong>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">PAR-30+ (৩০+ দিন)</div>
                        <div className="font-num tabular-nums font-bold text-slate-900 mt-0.5">
                          {formatBDT(overview.portfolioHealth.par30Amount)}
                        </div>
                      </div>
                      <span className="font-num tabular-nums text-sm font-bold text-amber-700">
                        {toBanglaDigits(overview.portfolioHealth.par30Pct)}%
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">PAR-60+ (৬০+ দিন)</div>
                        <div className="font-num tabular-nums font-bold text-slate-900 mt-0.5">
                          {formatBDT(overview.portfolioHealth.par60Amount)}
                        </div>
                      </div>
                      <span className="font-num tabular-nums text-sm font-bold text-orange-700">
                        {toBanglaDigits(overview.portfolioHealth.par60Pct)}%
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="text-slate-500">PAR-90+ (৯০+ দিন ঝুঁকি)</div>
                        <div className="font-num tabular-nums font-bold text-red-700 mt-0.5">
                          {formatBDT(overview.portfolioHealth.par90Amount)}
                        </div>
                      </div>
                      <span className="font-num tabular-nums text-sm font-bold text-red-700">
                        {toBanglaDigits(overview.portfolioHealth.par90Pct)}%
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">বকেয়ার সময়সীমা (Aging Bucket)</th>
                          <th className="px-4 py-2.5 text-right font-semibold">ঋণ সংখ্যা</th>
                          <th className="px-4 py-2.5 text-right font-semibold">অনাদায়ী পরিমাণ</th>
                          <th className="px-4 py-2.5 text-right font-semibold">অংশ (%)</th>
                          <th className="px-4 py-2.5 text-right font-semibold">তালিকা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {overview.portfolioHealth.agingBuckets.map((bkt) => {
                          const isHighRisk = bkt.key === 'dpd61_90' || bkt.key === 'dpd90_plus';
                          return (
                            <tr
                              key={bkt.key}
                              onClick={() => {
                                if (bkt.memberIds.length === 0) return;
                                setAgingBucketFilter({
                                  key: bkt.key,
                                  label: bkt.label,
                                  memberIds: bkt.memberIds,
                                });
                                setMemberFilter('all');
                                setMemberPage(1);
                                setActiveTab('members');
                              }}
                              className={
                                bkt.memberIds.length > 0
                                  ? 'hover:bg-slate-50 cursor-pointer dash-row-interactive'
                                  : 'opacity-65'
                              }
                            >
                              <td className={`px-4 py-2.5 font-semibold ${isHighRisk && bkt.loanCount > 0 ? 'text-red-700' : 'text-slate-800'}`}>
                                {bkt.label}
                              </td>
                              <td className="px-4 py-2.5 text-right font-num tabular-nums text-slate-700">
                                {toBanglaDigits(bkt.loanCount)}টি
                              </td>
                              <td className="px-4 py-2.5 text-right font-num tabular-nums font-bold text-slate-900">
                                {formatBDT(bkt.dueAmount)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-num tabular-nums text-slate-600">
                                {toBanglaDigits(bkt.sharePct)}%
                              </td>
                              <td className="px-4 py-2.5 text-right text-[#0B5D38] font-semibold">
                                {bkt.memberIds.length > 0 ? 'দেখুন →' : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Row 3B: Fund Utilization & Recovery Progress Graph */}
              {dashSubTab === 'accounts' && (
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <FundUtilizationChart
                  totalCapital={overview.summary.totalInvestorCapital || 0}
                  totalDisbursed={overview.summary.totalDisbursed || 0}
                  totalPayable={overview.summary.totalPayable || 0}
                  totalCollected={overview.summary.totalCollected || 0}
                  totalDue={overview.summary.totalDue || 0}
                  overdueDueAmount={(overview.portfolioHealth?.agingBuckets || [])
                    .filter((b) => b.key !== 'current')
                    .reduce((sum, b) => sum + Number(b.dueAmount || 0), 0)}
                  currentBalance={overview.summary.currentBalance || 0}
                />
              </div>
              )}

              {/* Row 3C: Payment Method & Other Income/Expense Monthly Analytics */}
              {dashSubTab === 'analytics' && (
              <PaymentMethodAndLedgerChart
                paymentMethodStats={overview.paymentMethodStats || []}
                otherLedgerMonthlySeries={overview.otherLedgerMonthlySeries || []}
              />
              )}

              {/* Row 4: Founders Capital Split (Accounts) & Field Collector Performance (Analytics) */}
              {dashSubTab === 'accounts' && (
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <FounderCapitalBarChart
                    investors={investors}
                    onOpenInvestors={() => setActiveTab('investors')}
                  />
                </div>
              )}
              {dashSubTab === 'analytics' && (
              <div className="grid grid-cols-1 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <CollectorPerformanceChart
                    collectors={overview.collectorStats || []}
                    onSelectCollector={openCollectorDrilldown}
                  />
                  <div className="overflow-x-auto border-t border-slate-100 pt-3">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">আদায়কারী / কর্মকর্তা</th>
                          <th className="px-3 py-2 text-right">কিস্তি সংখ্যা</th>
                          <th className="px-3 py-2 text-right">মোট আদায়</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(overview.collectorStats || []).map((col) => (
                          <tr
                            key={col.collector}
                            onClick={() => openCollectorDrilldown(col.collector)}
                            className="hover:bg-slate-50 cursor-pointer dash-row-interactive"
                          >
                            <td className="px-3 py-2 font-semibold text-slate-800 hover:text-[#0B5D38]">
                              {col.collector}
                            </td>
                            <td className="px-3 py-2 text-right font-num tabular-nums text-slate-600">
                              {toBanglaDigits(col.installmentCount)}টি
                            </td>
                            <td className="px-3 py-2 text-right font-num tabular-nums font-bold text-[#0B5D38]">
                              {formatBDT(col.totalCollected)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              )}

              {/* Recent Installments & Pending Approvals */}
              {dashSubTab === 'today' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">সাম্প্রতিক কিস্তি আদায়</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('members')}
                      className="text-xs text-[#0B5D38] font-semibold hover:underline"
                    >
                      সবগুলো দেখুন
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5">সদস্য</th>
                          <th className="px-4 py-2.5">রসিদ</th>
                          <th className="px-4 py-2.5">তারিখ ও সময়</th>
                          <th className="px-4 py-2.5 text-right">পরিমাণ ও রসিদ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {overview.recentInstallments.map((ins) => {
                          const matchedMember = members.find((m) => m.id === ins.member_id);
                          const matchedLoan = matchedMember?.loans?.find((l) => l.id === ins.loan_id);
                          const remAmt = matchedLoan
                            ? Math.max(0, Number(matchedLoan.total_payable || 0) - Number(matchedLoan.paid_amount || 0))
                            : 0;
                          const waUrl = buildWhatsAppReceiptUrl(
                            ins.member_phone || matchedMember?.phone,
                            `সূর্যোদয় ক্ষুদ্রঋণ: প্রিয় ${ins.member_name} (${ins.member_no}), আপনার ${toBanglaDigits(
                              ins.installment_no
                            )} নং কিস্তি ${formatBDT(ins.amount)} জমা হয়েছে। রসিদ: ${ins.receipt_no}${
                              matchedLoan ? `, অবশিষ্ট বকেয়া: ${formatBDT(remAmt)}` : ''
                            }।`
                          );
                          return (
                            <tr key={ins.id} className="hover:bg-slate-50">
                              <td className="px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => matchedMember && openMemberProfile(matchedMember)}
                                  className="font-semibold text-slate-900 hover:text-[#0B5D38] hover:underline text-left"
                                >
                                  {ins.member_name}
                                </button>
                                <div className="text-[11px] font-num tabular-nums text-slate-500">
                                  <span className="font-mono">{ins.member_no}</span> · {toBanglaDigits(ins.installment_no)} তম কিস্তি
                                </div>
                              </td>
                              <td className="px-4 py-2.5 font-mono text-slate-600">{ins.receipt_no}</td>
                              <td className="px-4 py-2.5 font-num text-slate-600 whitespace-nowrap">
                                {formatBanglaDateTime(ins.paid_at)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-num tabular-nums font-semibold text-[#0B5D38]">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <span>{formatBDT(ins.amount)}</span>
                                  {waUrl ? (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1 rounded text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200"
                                      title="WhatsApp-এ রসিদ পাঠান"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </a>
                                  ) : (
                                    <span
                                      className="p-1 rounded text-slate-300 bg-slate-50 border border-slate-200 cursor-not-allowed"
                                      title="মোবাইল নম্বর যুক্ত নেই"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">অপেক্ষমাণ অনলাইন পেমেন্ট</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('payments')}
                      className="text-xs text-[#F58220] font-semibold hover:underline"
                    >
                      অনুমোদন প্যানেল
                    </button>
                  </div>
                  <div className="p-4 space-y-3">
                    {pendingPayments.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6">কোনো অপেক্ষমাণ পেমেন্ট অনুরোধ নেই।</p>
                    ) : (
                      pendingPayments.map((pr) => (
                        <div key={pr.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                          <div className="flex justify-between">
                            <span className="font-semibold text-slate-900">
                              {pr.member_name} ({pr.member_no})
                            </span>
                            <span className="font-mono tabular-nums font-bold text-[#0B5D38]">{formatBDT(pr.amount)}</span>
                          </div>
                          <div className="text-slate-600 font-mono">
                            {pr.method.toUpperCase()} · {pr.sender_phone} · TrxID: {pr.trx_id}
                          </div>
                          {canMutate && (
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handlePaymentDecision(pr.id, 'approved')}
                                className="flex-1 py-1.5 bg-[#0B5D38] text-white font-semibold rounded-md hover:bg-[#074227]"
                              >
                                অনুমোদন
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePaymentDecision(pr.id, 'rejected')}
                                className="px-3 py-1.5 bg-red-50 text-red-700 font-semibold rounded-md hover:bg-red-100"
                              >
                                বাতিল
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
              )}

            </div>
          )}

          {/* SYSTEM TAB: Visitor & Member Login/Activity History */}
          {activeTab === 'visitors' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">ভিজিটর ও সদস্য লগইন ইতিহাস</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ওয়েবসাইট ভিজিটর, ডিভাইস ব্যবহার ও গ্রাহক পোর্টাল লগইনের বিস্তারিত পরিসংখ্যান
                </p>
              </div>
              {!visitorAnalytics ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  ভিজিটর পরিসংখ্যান লোড হচ্ছে অথবা এখনো কোনো ডেটা নেই।
                </div>
              ) : (() => {
                const maxVisitors = Math.max(
                  1,
                  ...visitorAnalytics.dailySeries.map((d) => Math.max(d.visitors, d.memberLogins))
                );
                const neverLoggedIn = Math.max(
                  0,
                  visitorAnalytics.totalMembers - visitorAnalytics.uniqueMembersLoggedIn
                );
                const filteredActs =
                  activityFilter === 'all'
                    ? visitorAnalytics.recentActivities
                    : visitorAnalytics.recentActivities.filter((a) => a.action === activityFilter);
                const actionLabelMap: Record<string, { label: string; tone: string }> = {
                  MEMBER_LOGIN: {
                    label: 'পোর্টাল লগইন',
                    tone: 'bg-emerald-50 text-[#0B5D38] border-emerald-200',
                  },
                  MEMBER_PORTAL_VIEW: {
                    label: 'হিসাব দেখেছেন',
                    tone: 'bg-sky-50 text-sky-800 border-sky-200',
                  },
                  MEMBER_TRACK: {
                    label: 'কিস্তি যাচাই',
                    tone: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                  },
                  PAYMENT_REQUEST: {
                    label: 'পেমেন্ট অনুরোধ',
                    tone: 'bg-amber-50 text-amber-900 border-amber-200',
                  },
                };
                const totalDeviceCount =
                  visitorAnalytics.deviceBreakdown.mobile +
                  visitorAnalytics.deviceBreakdown.tablet +
                  visitorAnalytics.deviceBreakdown.desktop;

                return (
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <Eye className="w-4 h-4 text-[#0B5D38]" />
                          ভিজিটর ও সদস্য অ্যাক্টিভিটি সারসংক্ষেপ
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          অ্যাডমিন ও স্টাফদের ভিজিট বাদ দিয়ে শুধু সাধারণ ভিজিটর ও গ্রাহকদের লাইভ লগইন/অ্যাক্টিভিটি হিসাব
                        </p>
                      </div>
                      {totalDeviceCount > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                          <span>মোবাইল: <strong className="font-mono">{toBanglaDigits(visitorAnalytics.deviceBreakdown.mobile)}</strong></span>
                          <span className="text-slate-300">|</span>
                          <span>কম্পিউটার: <strong className="font-mono">{toBanglaDigits(visitorAnalytics.deviceBreakdown.desktop)}</strong></span>
                          {visitorAnalytics.deviceBreakdown.tablet > 0 && (
                            <>
                              <span className="text-slate-300">|</span>
                              <span>ট্যাব: <strong className="font-mono">{toBanglaDigits(visitorAnalytics.deviceBreakdown.tablet)}</strong></span>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                        <div className="text-[11px] text-[#0B5D38] font-semibold">আজকের ভিজিটর</div>
                        <div className="text-2xl font-bold font-num tabular-nums text-[#0B5D38] mt-1">
                          {toBanglaDigits(visitorAnalytics.todayVisits)}
                        </div>
                        <div className="text-[10px] text-emerald-800/80 mt-0.5">ইউনিক ব্রাউজার</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-600 font-semibold">গত ৭ দিনের ভিজিটর</div>
                        <div className="text-2xl font-bold font-num tabular-nums text-slate-900 mt-1">
                          {toBanglaDigits(visitorAnalytics.weekVisits)}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          চলতি মাসে: {toBanglaDigits(visitorAnalytics.monthVisits)} জন
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-600 font-semibold">সর্বমোট ভিজিটর</div>
                        <div className="text-2xl font-bold font-num tabular-nums text-slate-900 mt-1">
                          {toBanglaDigits(visitorAnalytics.totalUniqueVisitors)}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          মোট ভিজিট: {toBanglaDigits(visitorAnalytics.totalPageHits)} বার
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200">
                        <div className="text-[11px] text-sky-800 font-semibold">আজকের সদস্য লগইন</div>
                        <div className="text-2xl font-bold font-num tabular-nums text-sky-900 mt-1">
                          {toBanglaDigits(visitorAnalytics.todayMemberLogins)}
                        </div>
                        <div className="text-[10px] text-sky-700 mt-0.5">সদস্য পোর্টাল প্রবেশ</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 col-span-2 sm:col-span-1">
                        <div className="text-[11px] text-amber-900 font-semibold">সক্রিয় সদস্য</div>
                        <div className="text-2xl font-bold font-num tabular-nums text-amber-950 mt-1">
                          {toBanglaDigits(visitorAnalytics.uniqueMembersLoggedIn)}{' '}
                          <span className="text-xs font-normal text-amber-800">
                            / {toBanglaDigits(visitorAnalytics.totalMembers)}
                          </span>
                        </div>
                        <div className="text-[10px] text-amber-800 mt-0.5">
                          এখনো লগইন করেননি: {toBanglaDigits(neverLoggedIn)} জন
                        </div>
                      </div>
                    </div>

                    {/* 7-day Visitors vs Member Logins mini bar chart */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-slate-800">গত ৭ দিনের ভিজিটর ও সদস্য লগইন প্রবণতা</span>
                        <div className="flex items-center gap-3 text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-sm bg-[#0B5D38]" /> ভিজিটর
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> সদস্য লগইন
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
                        {visitorAnalytics.dailySeries.map((day) => {
                          const vPct = Math.round((day.visitors / maxVisitors) * 100);
                          const lPct = Math.round((day.memberLogins / maxVisitors) * 100);
                          const shortDate = formatBanglaDate(day.date).split(',')[0];
                          return (
                            <div
                              key={day.date}
                              className="flex flex-col items-center gap-1 h-full justify-end"
                              title={`${formatBanglaDate(day.date)} · ভিজিটর: ${toBanglaDigits(day.visitors)} জন · লগইন: ${toBanglaDigits(day.memberLogins)} বার`}
                            >
                              <div className="text-[9px] font-mono text-slate-600">
                                {toBanglaDigits(day.visitors)}/{toBanglaDigits(day.memberLogins)}
                              </div>
                              <div className="w-full max-w-[34px] flex items-end justify-center gap-1 h-14">
                                <div
                                  className="w-3 bg-[#0B5D38] rounded-t transition-all"
                                  style={{ height: `${Math.max(day.visitors > 0 ? 12 : 4, vPct)}%` }}
                                />
                                <div
                                  className="w-3 bg-sky-500 rounded-t transition-all"
                                  style={{ height: `${Math.max(day.memberLogins > 0 ? 12 : 4, lPct)}%` }}
                                />
                              </div>
                              <div className="text-[9px] text-slate-500 truncate max-w-full">
                                {shortDate.replace(/\s+\d{4}$/, '')}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Recent Member Actions */}
                      <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">সদস্যদের সাম্প্রতিক কার্যক্রম</span>
                          <div className="flex flex-wrap gap-1">
                            {(
                              [
                                { id: 'all', label: 'সব' },
                                { id: 'MEMBER_LOGIN', label: 'লগইন' },
                                { id: 'MEMBER_PORTAL_VIEW', label: 'ড্যাশবোর্ড' },
                                { id: 'MEMBER_TRACK', label: 'যাচাই' },
                                { id: 'PAYMENT_REQUEST', label: 'পেমেন্ট' },
                              ] as const
                            ).map((chip) => (
                              <button
                                key={chip.id}
                                type="button"
                                onClick={() => setActivityFilter(chip.id)}
                                className={`px-2 py-0.5 text-[10px] font-semibold rounded border transition-colors ${
                                  activityFilter === chip.id
                                    ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {chip.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                          {filteredActs.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-500">
                              এখনো কোনো সদস্য কার্যক্রম রেকর্ড হয়নি। সদস্যরা লগইন করলেই এখানে দেখা যাবে।
                            </div>
                          ) : (
                            filteredActs.map((act) => {
                              const meta = actionLabelMap[act.action] || {
                                label: act.action,
                                tone: 'bg-slate-100 text-slate-700 border-slate-200',
                              };
                              const matchedMem = act.member_id
                                ? members.find((m) => Number(m.id) === Number(act.member_id))
                                : undefined;
                              return (
                                <div key={act.id} className="px-3.5 py-2.5 text-xs flex items-start justify-between gap-2 hover:bg-slate-50/70">
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {matchedMem ? (
                                        <button
                                          type="button"
                                          onClick={() => openMemberProfile(matchedMem)}
                                          className="font-bold text-slate-900 hover:text-[#0B5D38] hover:underline"
                                        >
                                          {act.member_name}
                                        </button>
                                      ) : (
                                        <span className="font-bold text-slate-900">{act.member_name}</span>
                                      )}
                                      {act.member_no && (
                                        <span className="font-mono text-[10px] text-slate-500">({act.member_no})</span>
                                      )}
                                      <span className={`px-1.5 py-0.5 text-[10px] font-semibold border rounded ${meta.tone}`}>
                                        {meta.label}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600">{act.details}</div>
                                  </div>
                                  <div className="text-right shrink-0 text-[10px] text-slate-500">
                                    <div>{formatBanglaDateTime(act.created_at)}</div>
                                    <div className="mt-0.5 font-medium text-slate-600">
                                      {act.device_type === 'Mobile' ? 'মোবাইল' : act.device_type === 'Tablet' ? 'ট্যাব' : 'কম্পিউটার'}
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Most Recently Active Members Summary */}
                      <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">কোন সদস্য কবে এসেছেন</span>
                          <span className="text-[10px] text-slate-500 font-medium">
                            সর্বমোট {toBanglaDigits(visitorAnalytics.memberSummary.length)} জন সক্রিয়
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                          {visitorAnalytics.memberSummary.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-500">
                              এখনো কোনো সদস্য লগইন করেননি।
                            </div>
                          ) : (
                            visitorAnalytics.memberSummary.map((ms, idx) => {
                              const matchedMem = ms.memberId
                                ? members.find((m) => Number(m.id) === Number(ms.memberId))
                                : undefined;
                              return (
                                <div key={`${ms.memberId ?? ms.memberNo}-${idx}`} className="px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 hover:bg-slate-50/70">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {matchedMem ? (
                                        <button
                                          type="button"
                                          onClick={() => openMemberProfile(matchedMem)}
                                          className="font-bold text-slate-900 hover:text-[#0B5D38] hover:underline"
                                        >
                                          {ms.memberName}
                                        </button>
                                      ) : (
                                        <span className="font-bold text-slate-900">{ms.memberName}</span>
                                      )}
                                      {ms.memberNo && (
                                        <span className="font-mono text-[10px] text-slate-500">{ms.memberNo}</span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                      মোট লগইন: <strong className="font-mono text-slate-700">{toBanglaDigits(ms.loginCount)}</strong> বার · মোট ভিজিট: <strong className="font-mono text-slate-700">{toBanglaDigits(ms.totalActions)}</strong>
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span
                                      className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded border ${
                                        ms.daysSinceActive === 0
                                          ? 'bg-emerald-50 text-[#0B5D38] border-emerald-200'
                                          : ms.daysSinceActive <= 7
                                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                                          : 'bg-slate-100 text-slate-600 border-slate-200'
                                      }`}
                                    >
                                      {ms.daysSinceActive === 0
                                        ? 'আজ সক্রিয়'
                                        : `${toBanglaDigits(ms.daysSinceActive)} দিন আগে`}
                                    </span>
                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                      {formatBanglaDateTime(ms.lastActiveAt)}
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2B: FIELD COLLECTION SHEET & BULK COLLECT */}
          {activeTab === 'collection' && (() => {
            const rawTrim = collectionSearch.trim();
            const q = normalizeBanglaSearchText(rawTrim);
            const activeLoanRows: Array<{ member: MemberRecord; loan: LoanRecord; due: number; isPaidThisMonth: boolean }> = [];
            for (const m of members) {
              const insts = m.recentInstallments || [];
              for (const l of m.loans || []) {
                if (l.status === 'closed') continue;
                const due = Math.max(0, Number(l.total_payable || 0) - Number(l.paid_amount || 0));
                if (due <= 0) continue;
                const isPaidThisMonth = insts.some(
                  (ins) => Number(ins.loan_id) === Number(l.id) && String(ins.paid_at || '').slice(0, 7) === runningMonth
                );
                if (collectionFilter === 'unpaid_month' && isPaidThisMonth) continue;
                if (collectionFilter === 'overdue' && !isLoanOverdueByDate(l)) continue;
                if (collectionOperator !== 'all') {
                  const op = (l.operator_name || l.guarantor_name || 'প্রকল্প সরাসরি').trim();
                  if (op !== collectionOperator) continue;
                }
                if (q) {
                  const hit =
                    normalizeBanglaSearchText(m.name).includes(q) ||
                    normalizeBanglaSearchText(m.member_no).includes(q) ||
                    m.phone.includes(rawTrim) ||
                    normalizeBanglaSearchText(l.loan_code).includes(q) ||
                    normalizeBanglaSearchText(m.address || '').includes(q);
                  if (!hit) continue;
                }
                activeLoanRows.push({ member: m, loan: l, due, isPaidThisMonth });
              }
            }

            const selectedItems = activeLoanRows.filter((r) => collectionRows[r.loan.id]?.selected);
            const selectedTotalAmt = selectedItems.reduce(
              (s, r) => s + Math.max(0, Number(collectionRows[r.loan.id]?.amount || r.loan.installment_amount || 0)),
              0
            );
            const expectedSheetTotal = activeLoanRows.reduce(
              (s, r) => s + Math.min(r.due, Number(r.loan.installment_amount || 0)),
              0
            );

            return (
              <div className="space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">মাঠ কালেকশন শিট ও দ্রুত কিস্তি আদায়</h2>
                    <p className="text-xs text-slate-500">
                      রানিং মাসে ({formatBanglaMonthYm(runningMonth)}) কিস্তি আদায় ও মাঠের প্রিন্টেবল কালেকশন তালিকা
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQrScannerOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <QrCode className="w-4 h-4" />
                      QR স্ক্যান
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-4 h-4" />
                      কালেকশন শিট প্রিন্ট
                    </button>
                    {canMutate && (
                      <button
                        type="button"
                        disabled={bulkCollecting || selectedItems.length === 0}
                        onClick={handleBulkFieldCollect}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                        {bulkCollecting
                          ? 'জমা হচ্ছে...'
                          : `নির্বাচিত ${toBanglaDigits(selectedItems.length)}টি জমা করুন (${formatBDT(selectedTotalAmt)})`}
                      </button>
                    )}
                  </div>
                </div>

                {/* Smart Tomorrow / 7-Day / Overdue WhatsApp Reminder Queue */}
                <SmartReminderQueue members={members} onOpenMember={openMemberProfile} />

                {collectionError && (
                  <div className="no-print p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center justify-between gap-2">
                    <span>{collectionError}</span>
                    <button type="button" onClick={() => setCollectionError('')} className="text-red-700">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {bulkCollectResult && (
                  <div className="no-print bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#0B5D38]">
                        সফলভাবে {toBanglaDigits(bulkCollectResult.collectedCount)}টি কিস্তি ({formatBDT(bulkCollectResult.totalAmount)}) জমা হয়েছে! এক ক্লিকে WhatsApp রসিদ পাঠান:
                      </div>
                      <button
                        type="button"
                        onClick={() => setBulkCollectResult(null)}
                        className="p-1 text-emerald-700 hover:text-emerald-950"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {bulkCollectResult.receipts.map((rc) => {
                        const waUrl = buildWhatsAppReceiptUrl(
                          rc.memberPhone,
                          `সূর্যোদয় ক্ষুদ্রঋণ: প্রিয় ${rc.memberName} (${rc.memberNo}), আপনার ${toBanglaDigits(
                            rc.installmentNo
                          )}/${toBanglaDigits(rc.totalInstallments)} নং কিস্তি ${formatBDT(
                            rc.amount
                          )} জমা হয়েছে। রসিদ: ${rc.receiptNo}, অবশিষ্ট বকেয়া: ${formatBDT(rc.remaining)}।`
                        );
                        return waUrl ? (
                          <a
                            key={rc.receiptNo}
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-[11px] font-semibold text-[#0B5D38] hover:bg-emerald-100"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {rc.memberName} ({formatBDT(rc.amount)}) — WhatsApp
                          </a>
                        ) : (
                          <span
                            key={rc.receiptNo}
                            title="মোবাইল নম্বর যুক্ত নেই"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-400 cursor-not-allowed"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {rc.memberName} ({formatBDT(rc.amount)}) — নম্বর নেই
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Filters */}
                <div className="no-print bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'unpaid_month', label: 'রানিং মাসে জমা হয়নি' },
                          { id: 'overdue', label: 'মেয়াদোত্তীর্ণ বকেয়া' },
                          { id: 'all_active', label: 'সব চলমান ঋণ' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCollectionFilter(tab.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                            collectionFilter === tab.id
                              ? 'bg-[#0B5D38] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500">রানিং মাস:</span>
                      <input
                        type="month"
                        value={runningMonth}
                        onChange={(e) => e.target.value && setRunningMonth(e.target.value)}
                        className="px-2 py-1 bg-slate-50 border border-slate-300 rounded-md font-mono min-w-[145px]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5 text-xs">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={collectionSearch}
                        onChange={(e) => setCollectionSearch(e.target.value)}
                        placeholder="গ্রাহকের নাম, SMP আইডি, মোবাইল বা এলাকা খুঁজুন..."
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <select
                      value={collectionOperator}
                      onChange={(e) => setCollectionOperator(e.target.value)}
                      className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium"
                    >
                      <option value="all">সকল মাঠ অপারেটর</option>
                      {availableOperators.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Printable Collection Table */}
                <div
                  id={!printData && !detailInvestor && !isBulkPinPrinting && !nocTarget && !credSheetOpen && activeTab === 'collection' ? 'print-surface' : undefined}
                  className="print-a4 bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="hidden print:flex items-center justify-between p-4 border-b-2 border-[#0B5D38]">
                    <div>
                      <div className="text-base font-bold text-[#0B5D38]">সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — মাঠ কালেকশন শিট</div>
                      <div className="text-xs text-slate-600">
                        মাস: {formatBanglaMonthYm(runningMonth)} · ফিল্টার:{' '}
                        {collectionFilter === 'unpaid_month'
                          ? 'রানিং মাসে বাকি'
                          : collectionFilter === 'overdue'
                          ? 'মেয়াদোত্তীর্ণ বকেয়া'
                          : 'সব চলমান'}
                        {collectionOperator !== 'all' ? ` · অপারেটর: ${collectionOperator}` : ''}
                      </div>
                    </div>
                    <div className="text-right text-xs font-num">
                      <div>তারিখ: {formatBanglaDate(new Date().toISOString())}</div>
                      <div className="font-bold">মোট {toBanglaDigits(activeLoanRows.length)} জন · সম্ভাব্য {formatBDT(expectedSheetTotal)}</div>
                    </div>
                  </div>

                  <div className="no-print px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <div>
                      তালিকাভুক্ত: <strong className="font-num text-slate-900">{toBanglaDigits(activeLoanRows.length)}টি</strong> চলমান ঋণ · সম্ভাব্য কিস্তি:{' '}
                      <strong className="font-num text-[#0B5D38]">{formatBDT(expectedSheetTotal)}</strong>
                    </div>
                    {canMutate && activeLoanRows.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next: typeof collectionRows = {};
                            for (const r of activeLoanRows) {
                              next[r.loan.id] = {
                                selected: true,
                                amount: String(Math.min(r.due, Number(r.loan.installment_amount || 0))),
                                method: collectionRows[r.loan.id]?.method || 'cash',
                                note: collectionRows[r.loan.id]?.note || '',
                              };
                            }
                            setCollectionRows(next);
                          }}
                          className="text-[#0B5D38] font-semibold hover:underline"
                        >
                          সব নির্বাচন করুন
                        </button>
                        {selectedItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCollectionRows({})}
                            className="text-slate-500 hover:text-slate-800"
                          >
                            বাতিল
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Mobile Per-Member Field Collection Cards */}
                  <div className="md:hidden print:hidden divide-y divide-slate-200">
                    {activeLoanRows.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-600">
                        এই ফিল্টারে আদায়যোগ্য কোনো চলমান ঋণ পাওয়া যায়নি।
                      </div>
                    ) : (
                      activeLoanRows.map(({ member, loan, due }) => {
                        const defaultAmt = String(Math.min(due, Number(loan.installment_amount || 0)));
                        const rowState = collectionRows[loan.id] || {
                          selected: false,
                          amount: defaultAmt,
                          method: 'cash',
                          note: '',
                        };
                        const cd = getNextDueCountdown(loan.next_due_date, loan.status);
                        const cleanTel = getCallableBdPhone(member.phone);
                        return (
                          <div
                            key={loan.id}
                            className={`p-3.5 space-y-2.5 ${rowState.selected ? 'bg-emerald-50/50' : 'bg-white'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {canMutate && (
                                  <input
                                    type="checkbox"
                                    checked={rowState.selected}
                                    onChange={(e) =>
                                      setCollectionRows((prev) => ({
                                        ...prev,
                                        [loan.id]: { ...rowState, selected: e.target.checked },
                                      }))
                                    }
                                    className="mt-1 rounded border-slate-300 text-[#0B5D38]"
                                  />
                                )}
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => openMemberProfile(member)}
                                    className="font-bold text-sm text-slate-900 hover:text-[#0B5D38] text-left truncate block max-w-full"
                                  >
                                    {member.name}
                                  </button>
                                  <div className="text-[11px] font-mono text-slate-600">
                                    {member.member_no} · {loan.loan_code}
                                    {loan.operator_name ? ` · ${loan.operator_name}` : ''}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-[10px] text-slate-600">অবশিষ্ট বকেয়া</div>
                                <div className={`font-num tabular-nums text-sm font-bold ${getDueColorClass(loan, due)}`}>
                                  {formatBDT(due)}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                {cleanTel ? (
                                  <a
                                    href={`tel:${cleanTel}`}
                                    className="inline-flex items-center gap-1 font-num font-semibold text-[#0B5D38]"
                                  >
                                    <Phone className="w-3 h-3" />
                                    {toBanglaDigits(cleanTel)}
                                  </a>
                                ) : (
                                  <span className="text-slate-400">নম্বর নেই</span>
                                )}
                                <span className="text-[11px]">{member.address || '—'}</span>
                              </div>
                              <span className="font-num tabular-nums text-[11px] font-semibold text-slate-700">
                                কিস্তি {toBanglaDigits(loan.paid_installments)}/{toBanglaDigits(loan.total_installments)}
                              </span>
                            </div>

                            {cd.level !== 'none' && (
                              <div
                                className={`text-[11px] font-bold ${
                                  cd.level === 'overdue'
                                    ? 'text-red-600'
                                    : cd.level === 'today' || cd.level === 'soon'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                                }`}
                              >
                                {cd.label} · তারিখ: {formatBanglaDate(loan.next_due_date)}
                              </div>
                            )}

                            {canMutate && (
                              <div className="grid grid-cols-2 gap-2 pt-1">
                                <div>
                                  <label className="block text-[10px] text-slate-600 mb-0.5">আদায়ের অঙ্ক (৳)</label>
                                  <input
                                    type="number"
                                    min={1}
                                    value={rowState.amount}
                                    onChange={(e) =>
                                      setCollectionRows((prev) => ({
                                        ...prev,
                                        [loan.id]: { ...rowState, selected: true, amount: e.target.value },
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono font-semibold text-right"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-slate-600 mb-0.5">মাধ্যম</label>
                                  <select
                                    value={rowState.method}
                                    onChange={(e) =>
                                      setCollectionRows((prev) => ({
                                        ...prev,
                                        [loan.id]: { ...rowState, method: e.target.value },
                                      }))
                                    }
                                    className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                                  >
                                    <option value="cash">নগদ</option>
                                    <option value="bkash">বিকাশ</option>
                                    <option value="nagad">নগদ (Nagad)</option>
                                    <option value="rocket">রকেট</option>
                                    <option value="bank">ব্যাংক</option>
                                  </select>
                                </div>
                              </div>
                            )}

                            {canMutate && (
                              <div className="flex items-center gap-2 pt-0.5">
                                {cleanTel ? (
                                  <a
                                    href={buildInstallmentReminderWhatsAppUrl({
                                      memberName: member.name,
                                      memberNo: member.member_no,
                                      phone: cleanTel,
                                      loanCode: loan.loan_code,
                                      installmentAmount: Number(loan.installment_amount || 0),
                                      nextDueDate: loan.next_due_date,
                                      remainingAmount: due,
                                      status: loan.status,
                                    })}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    রিমাইন্ডার
                                  </a>
                                ) : (
                                  <span
                                    title="মোবাইল নম্বর যুক্ত নেই"
                                    className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    নম্বর নেই
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={bulkCollecting}
                                  onClick={() => handleSingleFieldCollect(loan.id, member, loan)}
                                  className="flex-1 py-2 px-3 text-xs font-semibold bg-[#0B5D38] text-white rounded-lg hover:bg-[#074227] disabled:opacity-50"
                                >
                                  জমা নিন
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop & Print Table */}
                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          {canMutate && <th className="no-print px-3 py-2.5 w-8" />}
                          <th className="px-3 py-2.5">সদস্য ও ঋণ কোড</th>
                          <th className="px-3 py-2.5">মোবাইল ও এলাকা</th>
                          <th className="px-3 py-2.5 text-right">কিস্তি অগ্রগতি</th>
                          <th className="px-3 py-2.5 text-right">অবশিষ্ট বকেয়া</th>
                          <th className="px-3 py-2.5 text-right">আদায়ের অঙ্ক (৳)</th>
                          <th className="no-print px-3 py-2.5">মাধ্যম</th>
                          {canMutate && <th className="no-print px-3 py-2.5 text-right">তাৎক্ষণিক জমা</th>}
                          <th className="hidden print:table-cell px-3 py-2.5 text-center">নগদ ও স্বাক্ষর</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeLoanRows.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-slate-600">
                              এই ফিল্টারে আদায়যোগ্য কোনো চলমান ঋণ পাওয়া যায়নি।
                            </td>
                          </tr>
                        ) : (
                          activeLoanRows.map(({ member, loan, due }) => {
                            const defaultAmt = String(Math.min(due, Number(loan.installment_amount || 0)));
                            const rowState = collectionRows[loan.id] || {
                              selected: false,
                              amount: defaultAmt,
                              method: 'cash',
                              note: '',
                            };
                            return (
                              <tr key={loan.id} className={rowState.selected ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}>
                                {canMutate && (
                                  <td className="no-print px-3 py-2">
                                    <input
                                      type="checkbox"
                                      checked={rowState.selected}
                                      onChange={(e) =>
                                        setCollectionRows((prev) => ({
                                          ...prev,
                                          [loan.id]: { ...rowState, selected: e.target.checked },
                                        }))
                                      }
                                      className="rounded border-slate-300 text-[#0B5D38]"
                                    />
                                  </td>
                                )}
                                <td className="px-3 py-2">
                                  <button
                                    type="button"
                                    onClick={() => openMemberProfile(member)}
                                    className="font-semibold text-slate-900 hover:text-[#0B5D38] hover:underline text-left"
                                  >
                                    {member.name}
                                  </button>
                                  <div className="text-[11px] font-mono text-slate-600">
                                    {member.member_no} · {loan.loan_code}
                                    {loan.operator_name ? ` · ${loan.operator_name}` : ''}
                                  </div>
                                </td>
                                <td className="px-3 py-2">
                                  <div className="font-num text-slate-700">{toBanglaDigits(member.phone)}</div>
                                  <div className="text-[11px] text-slate-600 truncate max-w-[160px]">{member.address || '—'}</div>
                                  {(() => {
                                    const cd = getNextDueCountdown(loan.next_due_date, loan.status);
                                    if (cd.level === 'none') return null;
                                    return (
                                      <div
                                        className={`text-[10px] font-bold mt-0.5 ${
                                          cd.level === 'overdue'
                                            ? 'text-red-600'
                                            : cd.level === 'today' || cd.level === 'soon'
                                            ? 'text-amber-700'
                                            : 'text-slate-600'
                                        }`}
                                      >
                                        {cd.label}
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td className="px-3 py-2 text-right font-num tabular-nums text-slate-600">
                                  {toBanglaDigits(loan.paid_installments)}/{toBanglaDigits(loan.total_installments)}
                                </td>
                                <td className={`px-3 py-2 text-right font-num tabular-nums font-bold ${getDueColorClass(loan, due)}`}>
                                  {formatBDT(due)}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <input
                                    type="number"
                                    min={1}
                                    value={rowState.amount}
                                    onChange={(e) =>
                                      setCollectionRows((prev) => ({
                                        ...prev,
                                        [loan.id]: { ...rowState, selected: true, amount: e.target.value },
                                      }))
                                    }
                                    className="no-print w-24 px-2 py-1 text-right bg-slate-50 border border-slate-300 rounded font-mono font-semibold"
                                  />
                                  <span className="hidden print:inline font-num tabular-nums font-semibold">
                                    {formatBDT(Number(rowState.amount || defaultAmt))}
                                  </span>
                                </td>
                                <td className="no-print px-3 py-2">
                                  <select
                                    value={rowState.method}
                                    onChange={(e) =>
                                      setCollectionRows((prev) => ({
                                        ...prev,
                                        [loan.id]: { ...rowState, method: e.target.value },
                                      }))
                                    }
                                    className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px]"
                                  >
                                    <option value="cash">নগদ</option>
                                    <option value="bkash">বিকাশ</option>
                                    <option value="nagad">নগদ (Nagad)</option>
                                    <option value="rocket">রকেট</option>
                                    <option value="bank">ব্যাংক</option>
                                  </select>
                                </td>
                                {canMutate && (
                                  <td className="no-print px-3 py-2 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      {getCallableBdPhone(member.phone) ? (
                                        <a
                                          href={buildInstallmentReminderWhatsAppUrl({
                                            memberName: member.name,
                                            memberNo: member.member_no,
                                            phone: getCallableBdPhone(member.phone),
                                            loanCode: loan.loan_code,
                                            installmentAmount: Number(loan.installment_amount || 0),
                                            nextDueDate: loan.next_due_date,
                                            remainingAmount: due,
                                            status: loan.status,
                                          })}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title="হোয়াটসঅ্যাপে কিস্তির সতর্কবার্তা/রিমাইন্ডার পাঠান"
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded"
                                        >
                                          <MessageCircle className="w-3 h-3" />
                                          রিমাইন্ডার
                                        </a>
                                      ) : (
                                        <span
                                          title="মোবাইল নম্বর যুক্ত নেই"
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded cursor-not-allowed"
                                        >
                                          <MessageCircle className="w-3 h-3" />
                                          নম্বর নেই
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        disabled={bulkCollecting}
                                        onClick={() => handleSingleFieldCollect(loan.id, member, loan)}
                                        className="px-2.5 py-1 bg-[#0B5D38] text-white font-semibold rounded hover:bg-[#074227] disabled:opacity-50"
                                      >
                                        জমা নিন
                                      </button>
                                    </div>
                                  </td>
                                )}
                                <td className="hidden print:table-cell px-3 py-2 border-l border-slate-200 w-32" />
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 2: MEMBERS & KISTI MANAGEMENT */}
          {activeTab === 'members' && (
            <div className="space-y-4">
              {/* Running Month Paid vs Unpaid Quick Split */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900">
                    চলমান কিস্তির রানিং মাস ({runningMonth}) আদায় আলাদা তালিকা:
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isAdminAccess && (
                      <button
                        type="button"
                        onClick={() => {
                          setCredSheetTab('members');
                          setCredSheetOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg transition-colors whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        পাসওয়ার্ড শীট
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setQrScannerOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#0B5D38]" />
                      QR স্ক্যান
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-slate-500 whitespace-nowrap">রানিং মাস:</span>
                      <input
                        type="month"
                        value={runningMonth}
                        onChange={(e) => e.target.value && setRunningMonth(e.target.value)}
                        className="px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded-md font-mono min-w-[140px]"
                      />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMemberFilter(memberFilter === 'paid_month' ? 'all' : 'paid_month');
                      setMemberPage(1);
                    }}
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-colors ${
                      memberFilter === 'paid_month'
                        ? 'border-[#0B5D38] bg-emerald-100/80 ring-2 ring-[#0B5D38]/20'
                        : 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-[#0B5D38]">রানিং মাসে জমা করেছে</div>
                      <div className="text-[11px] text-emerald-800 mt-0.5">
                        চলমান {toBanglaDigits(runningMonthStats.totalRunningMembers)} জনের মধ্যে
                      </div>
                    </div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#0B5D38]">
                      {toBanglaDigits(runningMonthStats.paidMemberIds.size)} জন
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMemberFilter(memberFilter === 'unpaid_month' ? 'all' : 'unpaid_month');
                      setMemberPage(1);
                    }}
                    className={`live-red-glow flex items-center justify-between px-4 py-3 rounded-xl border-2 text-left transition-colors ${
                      memberFilter === 'unpaid_month'
                        ? 'border-red-600 bg-red-100/90 ring-2 ring-red-500/20'
                        : 'border-red-400 bg-red-50/80 hover:bg-red-100/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold text-red-600">
                        <span className="relative flex h-2.5 w-2.5 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
                        </span>
                        রানিং মাসে জমা করেনি
                      </div>
                      <div className="text-[11px] text-red-700 mt-0.5">
                        চলমান কিস্তিতে বকেয়া / আদায় বাকি
                      </div>
                    </div>
                    <div className="text-xl font-bold font-mono tabular-nums text-red-600">
                      {toBanglaDigits(runningMonthStats.unpaidMemberIds.size)} জন
                    </div>
                  </button>
                </div>
              </div>

              {agingBucketFilter && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                  <span>
                    এজিং ফিল্টার সক্রিয়: <strong>{agingBucketFilter.label}</strong> ({toBanglaDigits(filteredMembers.length)} জন গ্রাহক)
                  </span>
                  <button
                    type="button"
                    onClick={() => setAgingBucketFilter(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-amber-300 rounded-md font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <X className="w-3 h-3" />
                    ফিল্টার সরান
                  </button>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => {
                        setMemberSearch(e.target.value);
                        setMemberPage(1);
                      }}
                      placeholder="SMP আইডি (SMP-01), নাম, পিতার নাম, অপারেটর, এলাকা বা মোবাইল..."
                      className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                      <select
                        value={memberOperatorFilter}
                        onChange={(e) => {
                          setMemberOperatorFilter(e.target.value);
                          setMemberPage(1);
                        }}
                        className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                        aria-label="মাঠ অপারেটর ফিল্টার"
                      >
                        <option value="all">সকল অপারেটর</option>
                        {availableOperators.map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5">
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                      <select
                        value={memberSort}
                        onChange={(e) => {
                          setMemberSort(e.target.value as typeof memberSort);
                          setMemberPage(1);
                        }}
                        className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                        aria-label="গ্রাহক সাজানোর ক্রম"
                      >
                        <option value="default">সাজান: ডিফল্ট</option>
                        <option value="due_desc">সর্বোচ্চ বকেয়া</option>
                        <option value="due_asc">সর্বনিম্ন বকেয়া</option>
                        <option value="paid_desc">সর্বোচ্চ আদায়</option>
                        <option value="next_due_asc">আসন্ন কিস্তির তারিখ</option>
                        <option value="name_asc">নাম (ক–হ)</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
                  {(
                    [
                      { id: 'all', label: `সকল (${toBanglaDigits(members.length)})` },
                      { id: 'active', label: `চলমান (${toBanglaDigits(runningMonthStats.totalRunningMembers)})` },
                      { id: 'paid_month', label: `মাসে জমা (${toBanglaDigits(runningMonthStats.paidMemberIds.size)})` },
                      { id: 'unpaid_month', label: `জমা হয়নি (${toBanglaDigits(runningMonthStats.unpaidMemberIds.size)})` },
                      { id: 'repeat', label: `পুনরায় ঋণ (২+) (${toBanglaDigits(memberTabCounts.repeatCount)})` },
                      { id: 'overdue', label: `বকেয়া (${toBanglaDigits(memberTabCounts.overdueCount)})` },
                      { id: 'completed', label: `পরিশোধিত (${toBanglaDigits(memberTabCounts.completedCount)})` },
                      ...(pinStats.lockedCount > 0 || memberFilter === 'pin_locked'
                        ? [{ id: 'pin_locked' as const, label: `লক (${toBanglaDigits(pinStats.lockedCount)})` }]
                        : []),
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setMemberFilter(f.id);
                        setMemberPage(1);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        memberFilter === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {(memberFilter === 'completed' || memberFilter === 'repeat') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50/70 text-xs text-emerald-950">
                    {memberFilter === 'completed' ? (
                      <>
                        <span>
                          মোট সম্পূর্ণ পরিশোধিত (ক্লিয়ার) গ্রাহক:{' '}
                          <strong className="font-num tabular-nums text-[#0B5D38]">
                            {toBanglaDigits(memberTabCounts.completedCount)} জন
                          </strong>{' '}
                          · মোট বন্ধ (PAID) ঋণ হিসাব:{' '}
                          <strong className="font-num tabular-nums text-[#0B5D38]">
                            {toBanglaDigits(memberTabCounts.totalClosedLoans)}টি
                          </strong>
                        </span>
                        {memberTabCounts.repeatCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMemberFilter('repeat');
                              setMemberPage(1);
                            }}
                            className="font-semibold text-amber-800 hover:underline whitespace-nowrap"
                          >
                            পুনরায় ঋণ নেওয়া (২+) {toBanglaDigits(memberTabCounts.repeatCount)} জন দেখুন →
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <span>
                          পুনরায় ঋণ (২ বা ততোধিক ঋণ) নেওয়া গ্রাহক:{' '}
                          <strong className="font-num tabular-nums text-[#0B5D38]">
                            {toBanglaDigits(memberTabCounts.repeatCount)} জন
                          </strong>
                        </span>
                        <span className="text-[11px] text-emerald-800">
                          নামের পাশে « ২+ » ব্যাজ দিয়ে মোট ঋণের সংখ্যা দেখানো হয়েছে
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {/* Mobile Card List View (< 768px) */}
                <div className="md:hidden divide-y divide-slate-200">
                  {pagedMembers.map((m) => {
                    const loansList = m.loans || [];
                    const activeLoan = loansList.find((l) => l.status !== 'closed') || loansList[0];
                    const due = activeLoan ? Math.max(0, activeLoan.total_payable - activeLoan.paid_amount) : 0;
                    const userType = getMemberUserType(m);
                    const pct = activeLoan && activeLoan.total_installments > 0
                      ? Math.min(100, Math.round((activeLoan.paid_installments / activeLoan.total_installments) * 100))
                      : 0;
                    const isUnpaidMonth = activeLoan && activeLoan.status !== 'closed' && !runningMonthStats.paidMemberIds.has(m.id);

                    return (
                      <div key={m.id} className={`p-4 space-y-3 ${isUnpaidMonth ? 'bg-red-50/30' : ''}`}>
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => openMemberProfile(m)}
                              className="shrink-0 rounded-full"
                            >
                              <AvatarImg src={m.photo_url} name={m.name} sizeClass="w-10 h-10" />
                            </button>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openMemberProfile(m)}
                                className="font-bold text-sm text-slate-900 hover:text-[#0B5D38] text-left truncate block max-w-full"
                              >
                                {m.name}
                              </button>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-mono mt-0.5">
                                <span className="font-semibold text-[#0B5D38]">{m.member_no}</span>
                                <span>·</span>
                                {getCallableBdPhone(m.phone) ? (
                                  <a href={`tel:${getCallableBdPhone(m.phone)}`} className="underline decoration-slate-300">
                                    {toBanglaDigits(getCallableBdPhone(m.phone))}
                                  </a>
                                ) : (
                                  <span className="font-sans text-slate-400">নম্বর নেই</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className={`px-1.5 py-0.5 text-[10px] font-semibold border rounded ${userType.toneClass}`}>
                              {userType.label}
                            </span>
                            {loansList.length >= 2 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 rounded whitespace-nowrap">
                                ২+ · {toBanglaDigits(loansList.length)}টি ঋণ
                              </span>
                            )}
                            {m.pinLockedUntil && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded">
                                <Lock className="w-2.5 h-2.5" /> লক
                              </span>
                            )}
                          </div>
                        </div>

                        {activeLoan ? (
                          <>
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                <span className="font-mono font-semibold text-slate-700">
                                  {activeLoan.loan_code} · কিস্তি {toBanglaDigits(activeLoan.paid_installments)}/{toBanglaDigits(activeLoan.total_installments)}
                                </span>
                                {activeLoan.status === 'closed' ? (
                                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-[#0B5D38] border border-emerald-200 rounded">
                                    সম্পন্ন · Successful
                                  </span>
                                ) : runningMonthStats.paidMemberIds.has(m.id) ? (
                                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-[#0B5D38] border border-emerald-200 rounded">
                                    রানিং মাসে জমা
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 border border-red-300 rounded">
                                    রানিং মাসে বাকি
                                  </span>
                                )}
                              </div>
                              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-[#0B5D38] rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                              {activeLoan.status !== 'closed' && (
                                <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-1">
                                  <span>অপারেটর: {activeLoan.operator_name || activeLoan.guarantor_name || 'প্রকল্প সরাসরি'}</span>
                                  <span>
                                    পরবর্তী:{' '}
                                    <span className={`font-semibold ${getDueColorClass(activeLoan, due)}`}>
                                      {formatBanglaDate(activeLoan.next_due_date)}
                                    </span>
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg text-[11px]">
                              <div>
                                <div className="text-slate-600">মোট প্রদেয়</div>
                                <div className="font-mono font-bold text-slate-900">{formatBDT(activeLoan.total_payable)}</div>
                              </div>
                              <div>
                                <div className="text-slate-600">আদায়</div>
                                <div className="font-mono font-bold text-[#0B5D38]">{formatBDT(activeLoan.paid_amount)}</div>
                              </div>
                              <div>
                                <div className="text-slate-600">বকেয়া</div>
                                <div className={`font-mono font-bold ${getDueColorClass(activeLoan, due)}`}>
                                  {formatBDT(due)}
                                </div>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="text-xs text-slate-600">কোনো ঋণ হিসাব নেই</div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {canMutate && activeLoan && activeLoan.status !== 'closed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModalError('');
                                setCollectTarget({ member: m, loan: activeLoan });
                                setCollectAmount(String(activeLoan.installment_amount));
                                setCollectTrxId('');
                                setCollectNotes('');
                              }}
                              className="flex-1 py-2 px-3 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
                            >
                              কিস্তি আদায়
                            </button>
                          )}
                          {(() => {
                            const closedLoanForNoc = (m.loans || []).find((l) => l.status === 'closed');
                            return closedLoanForNoc ? (
                              <button
                                type="button"
                                onClick={() => setNocTarget({ member: m, loan: closedLoanForNoc })}
                                className="inline-flex items-center gap-1 py-2 px-3 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                                title="ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC)"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                NOC সনদ
                              </button>
                            ) : null;
                          })()}
                          <button
                            type="button"
                            onClick={() => openMemberProfile(m)}
                            className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                          >
                            প্রোফাইল
                          </button>
                          {canMutate && (
                            <button
                              type="button"
                              onClick={() => {
                                setModalError('');
                                setIssueLoanMember(m);
                              }}
                              className="py-2 px-3 text-xs font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-lg whitespace-nowrap"
                            >
                              + নতুন ঋণ
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPrintData({
                                member: m,
                                loan: activeLoan,
                                allLoans: m.loans || [],
                                installment: m.recentInstallments?.[0],
                                allInstallments: m.recentInstallments,
                              })
                            }
                            className="p-2 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                            aria-label="প্রিন্ট"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {isAdminAccess && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMemberTarget(m)}
                              className="p-2 text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
                              aria-label="গ্রাহক মুছুন"
                              title="গ্রাহক সম্পূর্ণ মুছুন ও সিরিয়াল নম্বর খালি করুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View (>= 768px) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">সদস্য ও ইউজার টাইপ</th>
                        <th className="px-4 py-3 font-semibold">ঋণ ও কিস্তি অগ্রগতি</th>
                        <th className="px-4 py-3 font-semibold text-right">মোট প্রদেয়</th>
                        <th className="px-4 py-3 font-semibold text-right">আদায়</th>
                        <th className="px-4 py-3 font-semibold text-right">বকেয়া</th>
                        <th className="px-4 py-3 font-semibold text-right">কার্যক্রম</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {pagedMembers.map((m) => {
                        const loansList = m.loans || [];
                        const activeLoan = loansList.find((l) => l.status !== 'closed') || loansList[0];
                        const due = activeLoan ? Math.max(0, activeLoan.total_payable - activeLoan.paid_amount) : 0;
                        const userType = getMemberUserType(m);
                        return (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => openMemberProfile(m)}
                                  className="shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/30"
                                  title="গ্রাহক প্রোফাইল দেখুন"
                                >
                                  <AvatarImg src={m.photo_url} name={m.name} sizeClass="w-9 h-9" />
                                </button>
                                <div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openMemberProfile(m)}
                                      className="font-semibold text-slate-900 hover:text-[#0B5D38] hover:underline text-left"
                                    >
                                      {m.name}
                                    </button>
                                    <span className={`px-1.5 py-0.5 text-[10px] font-semibold border rounded ${userType.toneClass}`}>
                                      {userType.label}
                                    </span>
                                    {loansList.length >= 2 && (
                                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 rounded whitespace-nowrap">
                                        ২+ · {toBanglaDigits(loansList.length)}টি ঋণ
                                      </span>
                                    )}
                                    {m.pinLockedUntil && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded">
                                        <Lock className="w-2.5 h-2.5" /> লক
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                    {m.member_no} · {getCallableBdPhone(m.phone) ? toBanglaDigits(getCallableBdPhone(m.phone)) : 'নম্বর নেই'}{' '}
                                    {m.address ? `· ${m.address}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              {activeLoan ? (
                                <div>
                                    <div className="font-mono text-slate-800 flex flex-wrap items-center gap-1.5">
                                      <span className="font-semibold text-[#0B5D38]">{activeLoan.loan_code}</span>
                                      <span>·</span>
                                      <strong>
                                        {toBanglaDigits(activeLoan.paid_installments)}/
                                        {toBanglaDigits(activeLoan.total_installments)}
                                      </strong>{' '}
                                      <span>কিস্তি</span>
                                      {activeLoan.status === 'closed' ? (
                                        <span className="px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-emerald-50 text-[#0B5D38] border border-emerald-200 rounded">
                                          সম্পন্ন · Successful
                                        </span>
                                      ) : runningMonthStats.paidMemberIds.has(m.id) ? (
                                        <span className="px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-emerald-50 text-[#0B5D38] border border-emerald-200 rounded">
                                          রানিং মাসে জমা
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-red-50 text-red-600 border border-red-200 rounded">
                                          রানিং মাসে বাকি
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      অপারেটর:{' '}
                                      <span className="font-medium text-slate-700">
                                        {activeLoan.operator_name || activeLoan.guarantor_name || 'প্রকল্প সরাসরি'}
                                      </span>{' '}
                                      · আসল {formatBDT(activeLoan.principal_amount)} ·{' '}
                                      {activeLoan.status === 'closed' ? (
                                        'পরিশোধিত'
                                      ) : (
                                        <>
                                          পরবর্তী:{' '}
                                          <span className={`font-sans font-semibold ${getDueColorClass(activeLoan, due)}`}>
                                            {formatBanglaDate(activeLoan.next_due_date)}
                                          </span>
                                        </>
                                      )}
                                      {loansList.length > 1 ? ` · মোট ${toBanglaDigits(loansList.length)}টি ঋণ` : ''}
                                    </div>
                                  {activeLoan.notes && (
                                    <div className="text-[11px] text-amber-700 mt-0.5 line-clamp-1">{activeLoan.notes}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-600">কোনো ঋণ নেই</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                              {activeLoan ? formatBDT(activeLoan.total_payable) : '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0B5D38]">
                              {activeLoan ? formatBDT(activeLoan.paid_amount) : '—'}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                                activeLoan ? getDueColorClass(activeLoan, due) : 'text-slate-600'
                              }`}
                            >
                              {activeLoan ? formatBDT(due) : '—'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openMemberProfile(m)}
                                  className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                                >
                                  প্রোফাইল
                                </button>
                                {(() => {
                                  const closedLoanForNoc = (m.loans || []).find((l) => l.status === 'closed');
                                  return closedLoanForNoc ? (
                                    <button
                                      type="button"
                                      onClick={() => setNocTarget({ member: m, loan: closedLoanForNoc })}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                                      title="ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC) প্রিন্ট/PDF"
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                      NOC সনদ
                                    </button>
                                  ) : null;
                                })()}
                                {canMutate && activeLoan && activeLoan.status !== 'closed' && (
                                  <>
                                    {getCallableBdPhone(m.phone) ? (
                                      <a
                                        href={buildInstallmentReminderWhatsAppUrl({
                                          memberName: m.name,
                                          memberNo: m.member_no,
                                          phone: getCallableBdPhone(m.phone),
                                          loanCode: activeLoan.loan_code,
                                          installmentAmount: Number(activeLoan.installment_amount || 0),
                                          nextDueDate: activeLoan.next_due_date,
                                          remainingAmount: due,
                                          status: activeLoan.status,
                                        })}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="হোয়াটসঅ্যাপে কিস্তি সতর্কবার্তা পাঠান"
                                        className="px-2 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md whitespace-nowrap inline-flex items-center gap-1"
                                      >
                                        <MessageCircle className="w-3 h-3" />
                                        রিমাইন্ডার
                                      </a>
                                    ) : (
                                      <span
                                        title="মোবাইল নম্বর যুক্ত নেই"
                                        className="px-2 py-1.5 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap inline-flex items-center gap-1 cursor-not-allowed"
                                      >
                                        <MessageCircle className="w-3 h-3" />
                                        নম্বর নেই
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setModalError('');
                                        setCollectTarget({ member: m, loan: activeLoan });
                                        setCollectAmount(String(activeLoan.installment_amount));
                                        setCollectTrxId('');
                                        setCollectNotes('');
                                      }}
                                      className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-md whitespace-nowrap"
                                    >
                                      কিস্তি আদায়
                                    </button>
                                  </>
                                )}
                                {canMutate && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModalError('');
                                      setIssueLoanMember(m);
                                    }}
                                    className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-md whitespace-nowrap"
                                    title="এই গ্রাহকের নামে নতুন বা পুনরায় ঋণ ইস্যু করুন"
                                  >
                                    + নতুন ঋণ
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const trackKey = activeLoan?.loan_code || m.member_no;
                                    const url = `${window.location.origin}/?track=${encodeURIComponent(trackKey)}`;
                                    navigator.clipboard.writeText(url);
                                    setCopiedMemberNo(m.member_no);
                                    setTimeout(() => setCopiedMemberNo(''), 2000);
                                  }}
                                  className="px-2 py-1.5 text-[11px] text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                                  title="ট্র্যাকিং লিংক কপি"
                                >
                                  {copiedMemberNo === m.member_no ? (
                                    <Check className="w-3.5 h-3.5 text-[#0B5D38]" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrintData({
                                      member: m,
                                      loan: activeLoan,
                                      allLoans: m.loans || [],
                                      installment: m.recentInstallments?.[0],
                                      allInstallments: m.recentInstallments,
                                    })
                                  }
                                  className="px-2 py-1.5 text-[11px] text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                                  title="প্রিন্ট রসিদ ও পাসবুক"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                                {isAdminAccess && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMemberTarget(m)}
                                    className="px-2 py-1.5 text-[11px] text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md"
                                    title="গ্রাহক সম্পূর্ণ মুছুন ও সিরিয়াল নম্বর খালি করুন"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                {totalMemberPages > 1 && (
                  <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
                    <div>
                      মোট {toBanglaDigits(filteredMembers.length)}টি হিসাবের মধ্যে পাতা{' '}
                      <strong className="font-mono">{toBanglaDigits(safeMemberPage)}</strong> /{' '}
                      <strong className="font-mono">{toBanglaDigits(totalMemberPages)}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeMemberPage <= 1}
                        onClick={() => setMemberPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:opacity-40"
                      >
                        পূর্ববর্তী
                      </button>
                      <button
                        type="button"
                        disabled={safeMemberPage >= totalMemberPages}
                        onClick={() => setMemberPage((p) => Math.min(totalMemberPages, p + 1))}
                        className="px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:opacity-40"
                      >
                        পরবর্তী
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ONLINE PAYMENTS */}
          {activeTab === 'payments' && overview && (
            <div className="space-y-4">
              {/* Sub-Tab Switcher: Requests vs Payment Method Setup */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setPaymentSubTab('requests')}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      paymentSubTab === 'requests'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    পেমেন্ট রিকোয়েস্ট ({toBanglaDigits(pendingPayments.length)})
                  </button>
                  {['superadmin', 'admin'].includes(authUser.role) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCmsSaveMsg('');
                        setPaymentSubTab('setup');
                      }}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        paymentSubTab === 'setup'
                          ? 'bg-[#0B5D38] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      পেমেন্ট মেথড সেটআপ (বিকাশ / নগদ / ব্যাংক / বাংলা QR)
                    </button>
                  )}
                </div>
              </div>

              {paymentSubTab === 'setup' && ['superadmin', 'admin'].includes(authUser.role) ? (
                <PaymentMethodSetupPanel
                  cmsContent={cmsContent}
                  setCmsContent={setCmsContent}
                  saving={cmsSaving}
                  saveMsg={cmsSaveMsg}
                  onSave={() => handleSaveCms(undefined, false)}
                  onSaveAndBroadcast={() => handleSaveCms(undefined, true)}
                  onUploadQrImage={readImageFileToDataUrl}
                />
              ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">অনলাইন পেমেন্ট রিকোয়েস্ট ব্যবস্থাপনা</h2>
              </div>
              <div className="md:hidden divide-y divide-slate-200">
                {overview.pendingRequests.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">কোনো পেমেন্ট অনুরোধ নেই।</div>
                ) : (
                  overview.pendingRequests.map((pr) => (
                    <div key={pr.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900">{pr.member_name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {pr.member_no} · {pr.loan_code}
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-bold text-[#0B5D38]">
                          {formatBDT(pr.amount)}
                        </span>
                      </div>
                      <div className="text-slate-600 font-mono">
                        {pr.method.toUpperCase()} · {pr.sender_phone} · TrxID: <strong>{pr.trx_id}</strong>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-semibold">
                          {pr.status === 'pending' ? (
                            <span className="text-amber-700">অপেক্ষমাণ</span>
                          ) : pr.status === 'approved' ? (
                            <span className="text-[#0B5D38]">অনুমোদিত</span>
                          ) : (
                            <span className="text-red-700">বাতিল</span>
                          )}
                        </span>
                        {pr.status === 'pending' && canMutate ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handlePaymentDecision(pr.id, 'approved')}
                              className="px-3.5 py-2 bg-[#0B5D38] text-white rounded-lg font-semibold"
                            >
                              অনুমোদন
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePaymentDecision(pr.id, 'rejected')}
                              className="px-3.5 py-2 bg-red-50 text-red-700 rounded-lg font-semibold"
                            >
                              বাতিল
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-500">{pr.reviewed_by || '—'}</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">গ্রাহক ও ঋণ</th>
                      <th className="px-4 py-3">মাধ্যম / প্রেরক</th>
                      <th className="px-4 py-3">TrxID</th>
                      <th className="px-4 py-3 text-right">টাকা</th>
                      <th className="px-4 py-3">অবস্থা</th>
                      <th className="px-4 py-3 text-right">সিদ্ধান্ত</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {overview.pendingRequests.map((pr) => (
                      <tr key={pr.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{pr.member_name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {pr.member_no} · {pr.loan_code}
                          </div>
                        </td>
                        <td className="px-4 py-3 uppercase">
                          {pr.method} · <span className="font-mono">{pr.sender_phone}</span>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold">{pr.trx_id}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                          {formatBDT(pr.amount)}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {pr.status === 'pending' ? (
                            <span className="text-amber-700">অপেক্ষমাণ</span>
                          ) : pr.status === 'approved' ? (
                            <span className="text-[#0B5D38]">অনুমোদিত</span>
                          ) : (
                            <span className="text-red-700">বাতিল</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {pr.status === 'pending' && canMutate ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePaymentDecision(pr.id, 'approved')}
                                className="px-3 py-1 bg-[#0B5D38] text-white rounded-md font-semibold"
                              >
                                অনুমোদন
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePaymentDecision(pr.id, 'rejected')}
                                className="px-3 py-1 bg-red-50 text-red-700 rounded-md font-semibold"
                              >
                                বাতিল
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-500">{pr.reviewed_by || '—'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
              )}
            </div>
          )}

          {/* TAB 4: INVESTORS */}
          {activeTab === 'investors' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">বিনিয়োগকারী প্রোফাইল ও মূলধন বণ্টন</h2>
                  <p className="text-xs text-slate-500">
                    প্রতিটি বিনিয়োগকারীর জন্য আলাদা ইউজারনেম ও পাসওয়ার্ড তৈরি করে দিন; পরে তাঁরা ইমেইল, ফোন ও ছবি আপডেট করতে পারবেন।
                  </p>
                </div>
                {['superadmin', 'admin'].includes(authUser.role) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCredSheetTab('investors');
                        setCredSheetOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      পাসওয়ার্ড শীট
                    </button>
                    <button
                      type="button"
                      onClick={handleRecalculateInvestorShares}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0"
                      title="প্রাথমিক মূলধন + মাসিক সঞ্চয়ের বর্তমান মোট পুঁজি অনুযায়ী শেয়ার % পুনরায় হিসাব করুন"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      পুঁজি অনুযায়ী শেয়ার % সিঙ্ক
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalError('');
                        setAddInvestorOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      নতুন বিনিয়োগকারী
                    </button>
                  </div>
                )}
              </div>

              {credentialReveal && (
                <div className="p-4 bg-emerald-50 border-2 border-emerald-300 rounded-xl space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-sm font-bold text-emerald-950">{credentialReveal.title}</div>
                    <button
                      type="button"
                      onClick={() => setCredentialReveal(null)}
                      className="text-emerald-800 hover:text-emerald-950 shrink-0"
                      aria-label="বন্ধ করুন"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-emerald-950">
                    <span>
                      ইউজারনেম: <strong className="font-mono px-2 py-0.5 bg-white border border-emerald-200 rounded">{credentialReveal.username}</strong>
                    </span>
                    <span>
                      পাসওয়ার্ড:{' '}
                      <strong className="font-mono text-sm px-2.5 py-0.5 bg-white border border-emerald-300 rounded text-slate-900 select-all">
                        {credentialReveal.password}
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        copyCredentialText(
                          'inv-cred',
                          `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — লগইন তথ্য\nইউজারনেম: ${credentialReveal.username}\nপাসওয়ার্ড: ${credentialReveal.password}\nওয়েবসাইট: https://surjodoy.vercel.app`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0B5D38] hover:bg-[#074227] text-white rounded-lg"
                    >
                      {copiedCredKey === 'inv-cred' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCredKey === 'inv-cred' ? 'কপি হয়েছে' : 'কপি করুন'}
                    </button>
                    {(() => {
                      const waUrl = buildWhatsAppReceiptUrl(
                        credentialReveal.phone,
                        `আসসালামু আলাইকুম।\nসূর্যোদয় ক্ষুদ্রঋণ প্রকল্পে আপনার লগইন তথ্য:\nইউজারনেম: ${credentialReveal.username}\nপাসওয়ার্ড: ${credentialReveal.password}\nলগইন: https://surjodoy.vercel.app`
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-emerald-300 text-[#0B5D38] hover:bg-emerald-100 rounded-lg"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp-এ পাঠান
                        </a>
                      ) : (
                        <span
                          title="মোবাইল নম্বর যুক্ত নেই"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 border border-slate-200 text-slate-400 rounded-lg cursor-not-allowed"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp (নম্বর নেই)
                        </span>
                      );
                    })()}
                    <span className="text-[11px] text-emerald-800">
                      নিরাপত্তার জন্য পুরোনো পাসওয়ার্ড সংরক্ষিত থাকে না — এই নতুন পাসওয়ার্ডটি এখনই সংরক্ষণ বা পাঠিয়ে দিন।
                    </span>
                  </div>
                </div>
              )}

              {invActionMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-[#0B5D38] flex items-center justify-between">
                  <span>{invActionMsg}</span>
                  <button type="button" onClick={() => setInvActionMsg('')} className="text-emerald-700">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Explanatory Note for Investors: Revolving Capital vs Realized Profit */}
              <div className="bg-gradient-to-r from-emerald-50/80 via-white to-amber-50/50 border border-emerald-200 rounded-xl p-4 text-xs text-slate-700 leading-relaxed space-y-1.5">
                <div className="font-bold text-[#0B5D38] flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  হিসাব বোঝার নোট: মোট কিস্তি লাখ লাখ টাকা হলেও মুনাফা কম দেখায় কেন?
                </div>
                <p>
                  প্রকল্পের মোট পুঁজি প্রায় <strong>৳১৩.৬১ লাখ</strong> হলেও কিস্তির টাকা ফেরত আসতেই বারবার নতুন ঋণ দেওয়ায় মোট <strong>৳৬২+ লাখ</strong> বিতরণ হয়েছে (ঘূর্ণায়মান তহবিল)। সদস্যরা যে কিস্তি দেন তার <strong>~৮৩.৩% আপনার মূল আসল টাকা ফেরত</strong> এবং <strong>~১৬.৭%</strong> হলো ২০% সার্ভিস চার্জের মুনাফা। চলমান ঋণের অর্জিত মুনাফা এখনো মাঠে বকেয়ার সাথে থাকে—ঋণ সম্পূর্ণ পরিশোধ (Closed) হলেই তা স্থায়ী বণ্টনযোগ্য মুনাফায় যুক্ত হয় এবং নিচের ক্যালকুলেটর দিয়ে শেয়ার অনুযায়ী ভাগ করা যায়।
                </p>
              </div>

              {otherLedger?.founderMonthlySavings?.length ? (
                <FounderMonthlySavingsChart rows={otherLedger.founderMonthlySavings} />
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {investors.map((inv) => (
                  <div key={inv.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingInvTx(null);
                              setInvActionMsg('');
                              setDetailInvestor(inv);
                            }}
                            className="rounded-full focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/30"
                            title="উদ্যোক্তার সম্পূর্ণ প্রোফাইল ও হিস্ট্রি দেখুন"
                          >
                            <AvatarImg src={inv.photo_url} name={inv.full_name} sizeClass="w-12 h-12" />
                          </button>
                          {['superadmin', 'admin'].includes(authUser.role) && (
                            <label
                              title="বিনিয়োগকারীর ছবি পরিবর্তন করুন"
                              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#0B5D38] text-white flex items-center justify-center border-2 border-white shadow-xs cursor-pointer hover:bg-[#074227]"
                            >
                              <Camera className="w-3 h-3" />
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleQuickInvestorPhotoUpload(inv.id, e.target.files?.[0])}
                              />
                            </label>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-mono text-slate-500">
                            {inv.investor_code} · @{inv.username}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingInvTx(null);
                              setInvActionMsg('');
                              setDetailInvestor(inv);
                            }}
                            className="text-base font-bold text-slate-900 hover:text-[#0B5D38] hover:underline text-left truncate block max-w-full"
                          >
                            {inv.full_name}
                          </button>
                          <div className="text-xs text-slate-500">
                            {inv.father_name ? `পিতা: ${inv.father_name}` : ''}
                            {inv.nid ? ` · NID: ${toBanglaDigits(inv.nid)}` : ''}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {inv.phone ? toBanglaDigits(inv.phone) : 'ফোন যুক্ত হয়নি'} ·{' '}
                            {inv.email || 'ইমেইল যুক্ত হয়নি'}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#0B5D38] shrink-0">
                        {toBanglaDigits(inv.share_percent)}% শেয়ার
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-200 text-xs">
                      <div>
                        <div className="text-slate-500">প্রাথমিক মূলধন</div>
                        <div className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                          {formatBDT(inv.initial_capital || inv.invested_amount)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">মাসিক সঞ্চয়</div>
                        <div className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                          {formatBDT(inv.monthly_savings || 0)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">মোট পুঁজি</div>
                        <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                          {formatBDT(inv.invested_amount)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">আনুপাতিক মুনাফা</div>
                        <div className="font-mono tabular-nums font-bold text-[#0B5D38] mt-0.5">
                          {formatBDT(inv.total_profit_earned)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px]">
                      <span className="text-slate-600 font-medium">
                        পরিচালিত কিস্তি ফাইল:{' '}
                        <strong className="font-mono text-slate-900">
                          {toBanglaDigits(inv.operatedLoansCount || 0)}টি
                        </strong>
                      </span>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="text-[#0B5D38] font-semibold">
                          সম্পন্ন: {toBanglaDigits(inv.operatedCompletedCount || 0)}টি
                        </span>
                        <span className="text-[#F58220] font-semibold">
                          চলমান: {toBanglaDigits(inv.operatedActiveCount || 0)}টি
                        </span>
                      </div>
                    </div>

                    {(() => {
                      const currentCombinedTotal =
                        Number(inv.invested_amount || 0) + Number(inv.total_profit_earned || 0);
                      const totalShareSum = investors.reduce((s, x) => s + Number(x.share_percent || 0), 0);
                      const ratio =
                        totalShareSum > 0
                          ? Number(inv.share_percent || 0) / totalShareSum
                          : 1 / Math.max(1, investors.length);
                      const fullProjectedPool = overview
                        ? Math.max(
                            0,
                            Math.round(
                              (overview.summary.totalProfit || 0) +
                                (overview.summary.otherIncomeTotal || 0) -
                                (overview.summary.otherExpenseTotal || 0)
                            )
                          )
                        : null;
                      const projectedShare =
                        fullProjectedPool !== null ? Math.round(fullProjectedPool * ratio) : null;
                      const projectedCombinedTotal =
                        projectedShare !== null
                          ? Number(inv.invested_amount || 0) + projectedShare
                          : null;
                      return (
                        <div className="rounded-xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/40 p-3 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-emerald-100">
                            <span className="text-slate-700 font-medium">
                              বর্তমান মোট (পুঁজি + অর্জিত মুনাফা):
                            </span>
                            <strong className="font-num tabular-nums text-slate-900 text-xs">
                              {formatBDT(currentCombinedTotal)}
                            </strong>
                          </div>
                          {projectedShare !== null && projectedCombinedTotal !== null && (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-emerald-900">
                                  সম্ভাব্য মোট প্রফিট ({toBanglaDigits(inv.share_percent)}% · শুধু মুনাফা):
                                </span>
                                <strong className="font-num tabular-nums text-[#0B5D38] text-xs">
                                  ~{formatBDT(projectedShare)}
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-emerald-200/80">
                                <span className="text-emerald-950 font-bold">
                                  সব ঋণ আদায় শেষে সম্ভাব্য সর্বমোট (পুঁজি + প্রফিট):
                                </span>
                                <strong className="font-num tabular-nums text-[#0B5D38] text-sm">
                                  ~{formatBDT(projectedCombinedTotal)}
                                </strong>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingInvTx(null);
                          setInvActionMsg('');
                          setDetailInvestor(inv);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        প্রোফাইল ও হিস্ট্রি
                      </button>
                      {((isInvestorRole && Number(inv.user_id) === Number(authUser.id)) ||
                        (!isAdminAccess && authUser.username && inv.username.toLowerCase() === authUser.username.toLowerCase())) && (
                        <button
                          type="button"
                          onClick={onOpenInvestorPortal}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          নিজের তথ্য আপডেট করুন
                        </button>
                      )}
                      {['superadmin', 'admin'].includes(authUser.role) && (
                        <>
                          <button
                            type="button"
                            disabled={submittingAction}
                            onClick={async () => {
                              setSubmittingAction(true);
                              try {
                                await submitInvestorTransaction(inv, 'savings', 2000, 'মাসিক সঞ্চয় জমা');
                              } finally {
                                setSubmittingAction(false);
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60"
                            title="এক ক্লিকে ২,০০০ টাকা মাসিক সঞ্চয় জমা করুন"
                          >
                            + ৳২,০০০ সঞ্চয়
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModalError('');
                              setInvTxForm({ txType: 'savings', amount: '2000', note: 'মাসিক সঞ্চয় জমা' });
                              setInvTxTarget(inv);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0"
                          >
                            + সঞ্চয় / মূলধন
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditInvestor(inv)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            এডিট ও ছবি
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Entrepreneur Profit Distribution Calculator & History */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-[#0B5D38]" />
                      উদ্যোক্তা লভ্যাংশ বণ্টন ক্যালকুলেটর ও ইতিহাস
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      প্রত্যেকের প্রাথমিক মূলধন (যেমন ৳৩,৫০,০০০) + মাসিক সঞ্চয় = মোট পুঁজির হার অনুযায়ী কে কত % পাবেন তা স্বয়ংক্রিয়ভাবে হিসাব করা হয়।
                    </p>
                  </div>
                  {overview && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const estPool = Math.max(
                            0,
                            Math.round(
                              (overview.summary.completedProfitNote || 0) +
                                (overview.summary.otherIncomeTotal || 0) -
                                (overview.summary.otherExpenseTotal || 0)
                            )
                          );
                          setDistTotalPool(String(estPool));
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0"
                      >
                        বণ্টনযোগ্য অর্জিত মুনাফা ({formatBDT(
                          Math.max(
                            0,
                            Math.round(
                              (overview.summary.completedProfitNote || 0) +
                                (overview.summary.otherIncomeTotal || 0) -
                                (overview.summary.otherExpenseTotal || 0)
                            )
                          )
                        )})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const fullProjected = Math.max(
                            0,
                            Math.round(
                              (overview.summary.totalProfit || 0) +
                                (overview.summary.otherIncomeTotal || 0) -
                                (overview.summary.otherExpenseTotal || 0)
                            )
                          );
                          setDistTotalPool(String(fullProjected));
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg whitespace-nowrap shrink-0"
                        title="মাঠের চলমান সব ঋণের ২০% মুনাফাসহ পূর্ণ সম্ভাব্য প্রফিট বণ্টনের পূর্বরূপ দেখুন"
                      >
                        পূর্ণ প্রজেক্টেড প্রিভিউ ({formatBDT(
                          Math.max(
                            0,
                            Math.round(
                              (overview.summary.totalProfit || 0) +
                                (overview.summary.otherIncomeTotal || 0) -
                                (overview.summary.otherExpenseTotal || 0)
                            )
                          )
                        )})
                      </button>
                    </div>
                  )}
                </div>

                {investors.length > 0 && (() => {
                  const totalInit = investors.reduce((s, x) => s + Number(x.initial_capital || 0), 0);
                  const totalSav = investors.reduce((s, x) => s + Number(x.monthly_savings || 0), 0);
                  const totalCap = investors.reduce((s, x) => s + Number(x.invested_amount || 0), 0);
                  return (
                    <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                      <span>
                        শেয়ার ভিত্তি: প্রাথমিক মূলধন <strong className="font-num">{formatBDT(totalInit)}</strong> + মাসিক সঞ্চয়{' '}
                        <strong className="font-num">{formatBDT(totalSav)}</strong> = মোট পুঁজি{' '}
                        <strong className="font-num text-[#0B5D38]">{formatBDT(totalCap)}</strong>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        (ভবিষ্যতে হিসাব দেখার জন্য উপরের &quot;পূর্ণ প্রজেক্টেড প্রিভিউ&quot; চাপলে কে কত প্রফিট পাবেন তা দেখতে পারবেন)
                      </span>
                    </div>
                  );
                })()}

                {distActionMsg && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-[#0B5D38]">
                    {distActionMsg}
                  </div>
                )}

                {isAdminAccess && (
                  <form onSubmit={handleCreateProfitDistribution} className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
                    <div className="md:col-span-3">
                      <label className="block text-slate-600 mb-1">বণ্টন মেয়াদ / শিরোনাম *</label>
                      <input
                        type="text"
                        required
                        value={distPeriodLabel}
                        onChange={(e) => setDistPeriodLabel(e.target.value)}
                        placeholder="যেমন: ডিসেম্বর ২০২৬"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-slate-600 mb-1">বণ্টনযোগ্য মোট লভ্যাংশ (৳) *</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={distTotalPool}
                        onChange={(e) => setDistTotalPool(e.target.value)}
                        placeholder="যেমন: 100000"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-slate-600 mb-1">মন্তব্য / রেফারেন্স</label>
                      <input
                        type="text"
                        value={distNote}
                        onChange={(e) => setDistNote(e.target.value)}
                        placeholder="বার্ষিক / মাসিক সমন্বয়"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-3 flex flex-col gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={distRecordToInvestors}
                          onChange={(e) => setDistRecordToInvestors(e.target.checked)}
                          className="rounded border-slate-300 text-[#0B5D38]"
                        />
                        <span>বিনিয়োগকারী হিসাবে জমা করুন</span>
                      </label>
                      <button
                        type="submit"
                        disabled={distSubmitting}
                        className="w-full py-2 px-3 bg-[#0B5D38] text-white font-semibold rounded-lg hover:bg-[#074227] disabled:opacity-50"
                      >
                        {distSubmitting ? 'সংরক্ষণ হচ্ছে...' : 'লভ্যাংশ বণ্টন সংরক্ষণ'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Live Split Preview */}
                {Number(distTotalPool || 0) > 0 && investors.length > 0 && (() => {
                  const pool = Math.round(Number(distTotalPool || 0));
                  const totalPct = investors.reduce((s, inv) => s + Number(inv.share_percent || 0), 0);
                  return (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="text-xs font-bold text-slate-800">
                        বণ্টনের পূর্বরূপ ({formatBDT(pool)}):
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                        {investors.map((inv) => {
                          const shareAmt = Math.round(
                            pool * (totalPct > 0 ? Number(inv.share_percent || 0) / totalPct : 1 / investors.length)
                          );
                          return (
                            <div key={inv.id} className="p-2.5 bg-white border border-slate-200 rounded-lg">
                              <div className="font-semibold text-slate-800 truncate">{inv.full_name}</div>
                              <div className="text-[11px] text-slate-500 font-num">{toBanglaDigits(inv.share_percent)}% শেয়ার</div>
                              <div className="font-num tabular-nums font-bold text-[#0B5D38] mt-1">{formatBDT(shareAmt)}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Saved History */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700">পূর্ববর্তী বণ্টন ইতিহাস ({toBanglaDigits(profitDistributions.length)}টি)</h4>
                  {profitDistributions.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3">এখনো কোনো লভ্যাংশ বণ্টন রেকর্ড সংরক্ষণ করা হয়নি।</p>
                  ) : (
                    <div className="space-y-2">
                      {profitDistributions.map((dist) => {
                        let items: Array<{ investorCode: string; fullName: string; sharePercent: number; amount: number }> = [];
                        try {
                          items = JSON.parse(dist.breakdown_json || '[]');
                        } catch {
                          items = [];
                        }
                        return (
                          <div key={dist.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-bold text-slate-900">{dist.period_label}</span>
                                <span className="mx-2 text-slate-500">·</span>
                                <span className="font-num font-bold text-[#0B5D38]">{formatBDT(dist.total_pool)}</span>
                                {dist.note && <span className="ml-2 text-slate-500">({dist.note})</span>}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                <span>{formatBanglaDateTime(dist.created_at)} · {dist.distributed_by}</span>
                                {isAdminAccess && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProfitDistribution(dist.id)}
                                    className="p-1 text-slate-500 hover:text-red-600"
                                    title="রেকর্ড মুছুন"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {items.map((it, idx) => (
                                <div key={idx} className="px-2.5 py-1 bg-white border border-slate-200 rounded text-[11px]">
                                  <span className="font-semibold text-slate-800">{it.fullName}</span>:{' '}
                                  <strong className="font-num text-[#0B5D38]">{formatBDT(it.amount)}</strong>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4.5: OTHER INCOME / EXPENSE & FOUNDER SAVINGS LEDGER (Visible to Admin, Staff, Viewer, Superadmin) */}
          {activeTab === 'ledger' && otherLedger && overview && (
            <div className="space-y-6">
              {ledgerActionMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-[#0B5D38] flex items-center justify-between">
                  <span>{ledgerActionMsg}</span>
                  <button type="button" onClick={() => setLedgerActionMsg('')} className="text-emerald-700">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Loan Charge Rules & Forecast */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">লোন চার্জ নীতিমালা ও বিলম্ব ফি</h3>
                  <div className="divide-y divide-slate-100 text-xs">
                    {otherLedger.loanChargeRules.map((rule, idx) => (
                      <div key={idx} className="py-2 flex items-center justify-between">
                        <span className="text-slate-700">{rule.range}</span>
                        <span className="font-mono tabular-nums font-semibold text-[#0B5D38]">{formatBDT(rule.fee)}</span>
                      </div>
                    ))}
                    <div className="py-2 flex items-center justify-between text-amber-800">
                      <span>বিলম্ব ফি (প্রতি ৳১,০০০ বকেয়া কিস্তিতে)</span>
                      <span className="font-mono tabular-nums font-bold">৳৯০</span>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs">
                    <div className="font-bold text-slate-900">আগামী মাসের লোন প্রাক্কলন</div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">আগামী মাসে সম্ভাব্য আদায়</span>
                      <span className="font-mono tabular-nums font-semibold">{formatBDT(overview.summary.nextMonthExpectedCollection || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">আনুমানিক আদায় ঝুঁকি (১৫%)</span>
                      <span className="font-mono tabular-nums text-red-700">- {formatBDT(overview.summary.nextMonthEstimatedRisk || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">পূর্বের মাসের অবশিষ্ট ব্যালেন্স</span>
                      <span className="font-mono tabular-nums text-slate-800">+ {formatBDT(overview.summary.currentBalance || 0)}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-200 font-bold text-[#0B5D38]">
                      <span>বিতরণযোগ্য লোনের পরিমাণ</span>
                      <span className="font-mono tabular-nums">{formatBDT(overview.summary.nextMonthLoanableAmount || 0)}</span>
                    </div>
                  </div>
                </div>

                {/* Founder Monthly Savings Matrix */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        উদ্যোক্তাদের মাসিক সঞ্চয় হিসাব ({toBanglaDigits(otherLedger.founderMonthlySavings.length)} মাস)
                      </h3>
                      <div className="font-mono tabular-nums text-xs font-bold text-[#0B5D38]">
                        মোট সঞ্চয়: {formatBDT(overview.summary.totalSavings || 211000)}
                      </div>
                    </div>
                    {isAdminAccess && (
                      <button
                        type="button"
                        onClick={() =>
                          setFounderSavingModal({
                            month: '',
                            faysal: '2000',
                            noman: '2000',
                            tajul: '2000',
                            ikbal: '2000',
                            mikail: '2000',
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        নতুন মাসের সঞ্চয় জমা
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-xs text-right">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left">মাস</th>
                          <th className="px-3 py-2">ফয়সাল</th>
                          <th className="px-3 py-2">নোমান</th>
                          <th className="px-3 py-2">তাজুল</th>
                          <th className="px-3 py-2">ইকবাল</th>
                          <th className="px-3 py-2">মিকাইল</th>
                          {isAdminAccess && <th className="px-3 py-2 text-center">সংশোধন</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {otherLedger.founderMonthlySavings.map((row) => (
                          <tr key={row.id || row.month} className="hover:bg-slate-50">
                            <td className="px-3 py-1.5 text-left font-sans text-slate-700">{row.month}</td>
                            <td className="px-3 py-1.5">{formatBDT(row.faysal)}</td>
                            <td className="px-3 py-1.5">{formatBDT(row.noman)}</td>
                            <td className="px-3 py-1.5">{formatBDT(row.tajul)}</td>
                            <td className="px-3 py-1.5">{formatBDT(row.ikbal)}</td>
                            <td className="px-3 py-1.5">{formatBDT(row.mikail)}</td>
                            {isAdminAccess && (
                              <td className="px-3 py-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFounderSavingModal({
                                      id: row.id,
                                      month: row.month,
                                      faysal: String(row.faysal),
                                      noman: String(row.noman),
                                      tajul: String(row.tajul),
                                      ikbal: String(row.ikbal),
                                      mikail: String(row.mikail),
                                    })
                                  }
                                  className="p-1 text-slate-500 hover:text-[#0B5D38]"
                                  title="এই মাসের সঞ্চয় সংশোধন করুন"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Add New Other Income / Expense (Admin & Superadmin) */}
              {['superadmin', 'admin'].includes(authUser.role) && (
                <form onSubmit={handleAddOtherLedger} className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end gap-3 text-xs">
                  <div>
                    <label className="block text-slate-600 mb-1">ধরন</label>
                    <select
                      value={newOtherEntry.entryType}
                      onChange={(e) => setNewOtherEntry({ ...newOtherEntry, entryType: e.target.value as 'income' | 'expense' })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="income">অন্যান্য আয় (+)</option>
                      <option value="expense">অন্যান্য ব্যয় (-)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">মাস</label>
                    <input
                      type="text"
                      value={newOtherEntry.entryMonth}
                      onChange={(e) => setNewOtherEntry({ ...newOtherEntry, entryMonth: e.target.value })}
                      className="w-full lg:w-32 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:flex-1 lg:min-w-[200px]">
                    <label className="block text-slate-600 mb-1">বিবরণ *</label>
                    <input
                      type="text"
                      required
                      value={newOtherEntry.description}
                      onChange={(e) => setNewOtherEntry({ ...newOtherEntry, description: e.target.value })}
                      placeholder="যেমন: লোন ফর্ম/বই বাবদ বা স্টেশনারি"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">টাকা (৳) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={newOtherEntry.amount}
                      onChange={(e) => setNewOtherEntry({ ...newOtherEntry, amount: e.target.value })}
                      className="w-full lg:w-28 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="sm:col-span-2 lg:col-span-1 px-4 py-2.5 lg:py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
                  >
                    এন্ট্রি যোগ করুন
                  </button>
                </form>
              )}

              {/* Other Income vs Expense Searchable Ledger with Mistake Correction */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setLedgerView('income');
                        setEditingLedgerRow(null);
                      }}
                      className={`px-3 py-1.5 rounded-md font-semibold ${
                        ledgerView === 'income' ? 'bg-white text-[#0B5D38] shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      অন্যান্য আয় ({toBanglaDigits(otherLedger.income.length)}টি · {formatBDT(overview.summary.otherIncomeTotal || 0)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLedgerView('expense');
                        setEditingLedgerRow(null);
                      }}
                      className={`px-3 py-1.5 rounded-md font-semibold ${
                        ledgerView === 'expense' ? 'bg-white text-red-700 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      অন্যান্য ব্যয় ({toBanglaDigits(otherLedger.expense.length)}টি · {formatBDT(overview.summary.otherExpenseTotal || 0)})
                    </button>
                  </div>

                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="মাস বা বিবরণ দিয়ে খুঁজুন..."
                    className="w-full sm:w-auto px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg min-w-[200px]"
                  />
                </div>
                {ledgerView === 'expense' &&
                  overview.smartMetrics &&
                  overview.smartMetrics.anomalyExpenses.length > 0 && (
                    <div className="px-4 sm:px-5 py-2.5 bg-amber-50/80 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          স্বাভাবিক গড় ব্যয়ের ({formatBDT(overview.smartMetrics.meanExpense)}) ২ গুণ বা বেশি এমন{' '}
                          <strong>{toBanglaDigits(overview.smartMetrics.anomalyExpenses.length)}টি বড় ব্যয়</strong> শনাক্ত হয়েছে।
                        </span>
                      </span>
                    </div>
                  )}
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5">ক্রমিক</th>
                        <th className="px-4 py-2.5">মাস</th>
                        <th className="px-4 py-2.5">বিবরণ</th>
                        <th className="px-4 py-2.5 text-right">পরিমাণ</th>
                        {isAdminAccess && <th className="px-4 py-2.5 text-right">সংশোধন</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(ledgerView === 'income' ? otherLedger.income : otherLedger.expense)
                        .filter(
                          (item) =>
                            !ledgerSearch.trim() ||
                            item.description.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
                            item.entry_month.toLowerCase().includes(ledgerSearch.toLowerCase())
                        )
                        .map((item) => {
                          const isEditing = editingLedgerRow?.id === item.id;
                          const anomaly =
                            ledgerView === 'expense'
                              ? overview.smartMetrics?.anomalyExpenses.find((a) => a.id === item.id)
                              : undefined;
                          return (
                            <tr key={item.id} className={`hover:bg-slate-50 ${anomaly ? 'bg-amber-50/40' : ''}`}>
                              <td className="px-4 py-2 font-num tabular-nums text-slate-500">#{toBanglaDigits(item.serial_no)}</td>
                              <td className="px-4 py-2 text-slate-600">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    value={editingLedgerRow.entryMonth}
                                    onChange={(e) =>
                                      setEditingLedgerRow({ ...editingLedgerRow, entryMonth: e.target.value })
                                    }
                                    className="w-28 px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                                  />
                                ) : (
                                  item.entry_month
                                )}
                              </td>
                              <td className="px-4 py-2 font-medium text-slate-900">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    value={editingLedgerRow.description}
                                    onChange={(e) =>
                                      setEditingLedgerRow({ ...editingLedgerRow, description: e.target.value })
                                    }
                                    className="w-full min-w-[160px] px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                                  />
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>{item.description}</span>
                                    {anomaly && (
                                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                        গড়ের {toBanglaDigits(anomaly.ratioToAvg)}×
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td
                                className={`px-4 py-2 text-right font-num tabular-nums font-semibold ${
                                  ledgerView === 'income' ? 'text-[#0B5D38]' : 'text-red-700'
                                }`}
                              >
                                {isEditing ? (
                                  <input
                                    type="number"
                                    min={1}
                                    value={editingLedgerRow.amount}
                                    onChange={(e) =>
                                      setEditingLedgerRow({ ...editingLedgerRow, amount: e.target.value })
                                    }
                                    className="w-24 px-2 py-1 bg-white border border-slate-300 rounded text-xs text-right font-num"
                                  />
                                ) : (
                                  formatBDT(item.amount)
                                )}
                              </td>
                              {isAdminAccess && (
                                <td className="px-4 py-2 text-right whitespace-nowrap">
                                  {isEditing ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={handleSaveLedgerEdit}
                                        className="px-2 py-1 bg-[#0B5D38] text-white rounded text-[11px] font-semibold"
                                      >
                                        সংরক্ষণ
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingLedgerRow(null)}
                                        className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[11px]"
                                      >
                                        বাতিল
                                      </button>
                                    </div>
                                  ) : confirmDeleteLedgerId === item.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteLedgerEntry(item.id)}
                                        className="px-2 py-1 bg-red-600 text-white rounded text-[11px] font-semibold"
                                      >
                                        নিশ্চিত?
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLedgerId(null)}
                                        className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[11px]"
                                      >
                                        না
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingLedgerRow({
                                            id: item.id,
                                            entryMonth: item.entry_month,
                                            description: item.description,
                                            amount: String(item.amount),
                                          })
                                        }
                                        className="p-1 text-slate-500 hover:text-[#0B5D38]"
                                        title="সংশোধন করুন"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLedgerId(item.id)}
                                        className="p-1 text-slate-500 hover:text-red-600"
                                        title="ভুল এন্ট্রি মুছুন"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: BIJOY BANGLA & PDF LEDGER IMPORTER */}
          {activeTab === 'import' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">বিজয় বাংলা ও পিডিএফ (PDF / CSV) হিসাব ইম্পোর্ট</h2>
                  <p className="text-xs text-slate-600 mt-1">
                    আপনার বিগত বছরের বিজয় বাংলা (SutonnyMJ) ফন্টে সাজানো পিডিএফ বা এক্সেল/সিএসভি ফাইল আপলোড করুন অথবা টেক্সট পেস্ট করুন। সিস্টেম স্বয়ংক্রিয়ভাবে বিজয় বাংলা থেকে ইউনিকোডে রূপান্তর করে সদস্য আইডি ও কিস্তির হিসাব তৈরি করবে।
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg cursor-pointer">
                    <Upload className="w-4 h-4" />
                    {importingPdf ? 'পিডিএফ পড়া হচ্ছে...' : 'PDF / CSV ফাইল আপলোড করুন'}
                    <input
                      type="file"
                      accept=".pdf,.csv,.txt"
                      className="hidden"
                      onChange={(e) => handlePdfUpload(e.target.files?.[0])}
                    />
                  </label>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={forceBijoy}
                      onChange={(e) => setForceBijoy(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    বিজয় বাংলা (SutonnyMJ) → ইউনিকোড কনভার্টার সক্রিয় রাখুন
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    অথবা সরাসরি পিডিএফ/এক্সেল থেকে কপি করা টেক্সট পেস্ট করুন (প্রতি লাইনে: সদস্য নং | নাম | মোবাইল | আসল টাকা | মোট প্রদেয় | আদায়)
                  </label>
                  <textarea
                    rows={5}
                    value={importRawText}
                    onChange={(e) => setImportRawText(e.target.value)}
                    placeholder="উদাহরণ: SMP-163 | মোছাঃ ফাতেমা খাতুন | 01712345670 | 40000 | 48000 | 24000 | 12 | 6"
                    className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleParseTextNow}
                      className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-200 hover:bg-slate-300 rounded-lg"
                    >
                      রূপান্তর ও প্রিভিউ দেখুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportRawText(convertBijoyToUnicode(importRawText))}
                      className="px-3 py-2 text-xs font-medium text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 rounded-lg"
                    >
                      শুধু টেক্সট ইউনিকোড করুন
                    </button>
                    {importStatusMsg && <span className="text-xs font-medium text-[#0B5D38]">{importStatusMsg}</span>}
                  </div>
                </div>
              </div>

              {parsedRows.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      প্রিভিউ ({toBanglaDigits(parsedRows.length)}টি হিসাব)
                    </h3>
                    <button
                      type="button"
                      onClick={handleCommitImport}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-lg"
                    >
                      ডাটাবেজে চূড়ান্ত ইম্পোর্ট করুন
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5">সদস্য নং</th>
                          <th className="px-4 py-2.5">নাম</th>
                          <th className="px-4 py-2.5">মোবাইল</th>
                          <th className="px-4 py-2.5 text-right">ঋণ আসল</th>
                          <th className="px-4 py-2.5 text-right">মোট প্রদেয়</th>
                          <th className="px-4 py-2.5 text-right">আদায়</th>
                          <th className="px-4 py-2.5 text-right">কিস্তি</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {parsedRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-2 font-mono">{row.memberNo}</td>
                            <td className="px-4 py-2 font-semibold">{row.name}</td>
                            <td className="px-4 py-2 font-mono">{row.phone}</td>
                            <td className="px-4 py-2 text-right font-mono tabular-nums">{formatBDT(row.principalAmount)}</td>
                            <td className="px-4 py-2 text-right font-mono tabular-nums">{formatBDT(row.totalPayable)}</td>
                            <td className="px-4 py-2 text-right font-mono tabular-nums text-[#0B5D38]">{formatBDT(row.paidAmount)}</td>
                            <td className="px-4 py-2 text-right font-mono tabular-nums">
                              {toBanglaDigits(row.paidInstallments)}/{toBanglaDigits(row.totalInstallments)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: REPORTS & A4 PRINT CENTER */}
          {activeTab === 'reports' && overview && (
            <div className="space-y-4">
              <div className="no-print flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">বিস্তারিত আর্থিক রিপোর্ট ও প্রিন্ট সেন্টার</h2>
                  <p className="text-xs text-slate-500">
                    পুরোনো হিসাবের ১৬১টি ঋণ, ৫ উদ্যোক্তার মূলধন, ২২ মাসের সঞ্চয় ও অন্যান্য আয়-ব্যয়ের পূর্ণাঙ্গ বিবরণী
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsvReport}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Excel/CSV ডাউনলোড
                  </button>
                  {isAdminAccess && (
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      title={
                        lastBackupAt
                          ? `সর্বশেষ ব্যাকআপ: ${formatBanglaDateTime(lastBackupAt)}`
                          : 'এখনো কোনো ব্যাকআপ নেওয়া হয়নি'
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                    >
                      <Database className="w-4 h-4" />
                      অফিস ব্যাকআপ (JSON)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    A4 রিপোর্ট প্রিন্ট করুন
                  </button>
                </div>
              </div>

              {/* Report Filter Switcher & Controls */}
              <div className="no-print bg-white border border-slate-200 rounded-xl p-3 space-y-3">
                <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1.5 pb-0.5">
                  {(
                    [
                      { id: 'all', label: `সমন্বিত পূর্ণ রিপোর্ট (${toBanglaDigits(members.length)} জন)` },
                      { id: 'active', label: `চলমান ঋণ (${toBanglaDigits(overview.summary.activeLoans)})` },
                      { id: 'due', label: `বকেয়া / ডিউ ওয়াচলিস্ট` },
                      { id: 'closed', label: `পরিশোধিত / PAID (${toBanglaDigits(overview.summary.closedLoans)})` },
                      { id: 'founders', label: 'উদ্যোক্তা ও ২২ মাসের সঞ্চয়' },
                      { id: 'ledger', label: 'অন্যান্য আয় ও ব্যয়' },
                      { id: 'collectors', label: 'মাঠ আদায় সারসংক্ষেপ' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setReportFilter(tab.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        reportFilter === tab.id
                          ? 'bg-[#0B5D38] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={reportSearch}
                      onChange={(e) => setReportSearch(e.target.value)}
                      placeholder="রিপোর্টে নাম, সদস্য নং, ঋণ কোড বা এলাকা খুঁজুন..."
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={reportShowSeals}
                        onChange={(e) => setReportShowSeals(e.target.checked)}
                        className="rounded border-slate-300 text-[#0B5D38]"
                      />
                      <span>PAID / DUE সিল দেখান</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={reportAutoSeal}
                        onChange={(e) => setReportAutoSeal(e.target.checked)}
                        className="rounded border-slate-300 text-[#0B5D38]"
                      />
                      <span>সূর্যোদয় অটো সিল</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Flexible Rural Month Closing Lock Panel */}
              <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-[#0B5D38]" />
                      নমনীয় মাস ক্লোজিং লক (Month Closing Lock)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      হিসাব সুরক্ষার জন্য কোনো মাস ক্লোজ (লক) করে রাখতে পারেন; আবার গ্রামাঞ্চলে কেউ দেরিতে কিস্তি দিলে মানবিক কারণে অ্যাডমিনরা যেকোনো সময় মাসটি আনলক করতে পারবেন।
                    </p>
                  </div>
                </div>

                {lockActionMsg && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-[#0B5D38]">
                    {lockActionMsg}
                  </div>
                )}

                {isAdminAccess && (
                  <div className="flex flex-wrap items-end gap-2 text-xs">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">মাস নির্বাচন</label>
                      <input
                        type="month"
                        value={lockMonthInput}
                        onChange={(e) => e.target.value && setLockMonthInput(e.target.value)}
                        className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-mono min-w-[145px]"
                      />
                    </div>
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-[11px] text-slate-600 mb-1">কারণ / মন্তব্য (ঐচ্ছিক)</label>
                      <input
                        type="text"
                        value={lockNoteInput}
                        onChange={(e) => setLockNoteInput(e.target.value)}
                        placeholder="যেমন: মাসিক হিসাব সমাপ্ত বা মানবিক কারণে বিলম্বিত কিস্তি এন্ট্রির জন্য খোলা"
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                    {(() => {
                      const existing = monthLocks.find((ml) => ml.ym === lockMonthInput);
                      const isCurrentlyLocked = Boolean(existing && Number(existing.is_locked) === 1);
                      return (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={togglingLockYm === lockMonthInput}
                            onClick={() => handleToggleMonthLock(lockMonthInput, !isCurrentlyLocked)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold text-white whitespace-nowrap ${
                              isCurrentlyLocked
                                ? 'bg-amber-600 hover:bg-amber-700'
                                : 'bg-[#0B5D38] hover:bg-[#074227]'
                            } disabled:opacity-50`}
                          >
                            {isCurrentlyLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            {isCurrentlyLocked ? 'মাসটি আনলক করুন' : 'মাসটি ক্লোজ (লক) করুন'}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {monthLocks.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs">
                    {monthLocks.map((ml) => {
                      const locked = Number(ml.is_locked) === 1;
                      return (
                        <div
                          key={ml.ym}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border ${
                            locked
                              ? 'bg-red-50/70 border-red-200 text-red-900'
                              : 'bg-emerald-50/70 border-emerald-200 text-[#0B5D38]'
                          }`}
                        >
                          {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                          <span className="font-semibold">{formatBanglaMonthYm(ml.ym)}</span>
                          <span className="text-[11px] opacity-80">
                            ({locked ? 'লকড' : 'খোলা'}){ml.note ? ` · ${ml.note}` : ''}
                          </span>
                          {isAdminAccess && (
                            <button
                              type="button"
                              disabled={togglingLockYm === ml.ym}
                              onClick={() =>
                                handleToggleMonthLock(
                                  ml.ym,
                                  !locked,
                                  locked ? 'মানবিক / জরুরি এন্ট্রির জন্য আনলক' : 'মাসিক হিসাব লক'
                                )
                              }
                              className="ml-1 px-2 py-0.5 text-[11px] font-semibold bg-white border border-slate-300 rounded hover:bg-slate-100 text-slate-800"
                            >
                              {locked ? 'আনলক' : 'লক'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div id={!printData && !detailInvestor && !isBulkPinPrinting && !nocTarget && !credSheetOpen ? 'print-surface' : undefined} className="print-a4 bg-white border border-slate-200 rounded-xl p-8 space-y-6">
                <div className="flex items-start justify-between border-b-2 border-[#0B5D38] pb-4">
                  <div>
                    <img
                      src="/assets/aistudio/logo-horizontal-color_0a22b5ab.svg"
                      alt="সূর্যোদয়"
                      className="h-12 object-contain mb-1.5"
                    />
                    <div className="text-xs text-slate-600">নতুন দিনের স্বপ্ন, আপনার পাশে আমরা · বন্দর, নারায়ণগঞ্জ-১৪০০</div>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    <div className="text-sm font-bold text-slate-900">সমন্বিত আর্থিক বিবরণী ও রিকভারি প্রতিবেদন</div>
                    <div className="font-sans">তারিখ: {formatBanglaDate(new Date().toISOString())}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  <div>
                    <div className="text-slate-500">মোট ঋণ ({toBanglaDigits(overview.summary.closedLoans)} পরিশোধিত / {toBanglaDigits(overview.summary.activeLoans)} চলমান)</div>
                    <div className="font-mono text-base font-bold">{toBanglaDigits(overview.summary.totalLoans || members.length)}টি</div>
                  </div>
                  <div>
                    <div className="text-slate-500">মোট বিতরণ (+২০% মুনাফা)</div>
                    <div className="font-mono text-base font-bold">
                      {formatBDT(overview.summary.totalDisbursed)} ({formatBDT(overview.summary.totalPayable)})
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">মোট কিস্তি আদায়</div>
                    <div className="font-mono text-base font-bold text-[#0B5D38]">
                      {formatBDT(overview.summary.totalCollected)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">মোট বকেয়া স্থিতি</div>
                    <div className="font-mono text-base font-bold text-orange-700">
                      {formatBDT(overview.summary.totalDue)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">প্রাথমিক মূলধন + সঞ্চয়</div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {formatBDT(overview.summary.initialCapital || 0)} + {formatBDT(overview.summary.totalSavings || 0)} = {formatBDT(overview.summary.totalInvestorCapital)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">অন্যান্য আয় / ব্যয়</div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {formatBDT(overview.summary.otherIncomeTotal || 0)} / {formatBDT(overview.summary.otherExpenseTotal || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">বর্তমান ব্যালেন্স</div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {formatBDT(overview.summary.currentBalance || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">আগামী মাসে বিতরণযোগ্য লোন</div>
                    <div className="font-mono text-sm font-bold text-[#0B5D38]">
                      {formatBDT(overview.summary.nextMonthLoanableAmount || 0)}
                    </div>
                  </div>
                </div>

                {(reportFilter === 'all' || reportFilter === 'founders') && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-2">উদ্যোক্তা ও বিনিয়োগকারী মূলধন বণ্টন</h3>
                    <table className="w-full text-xs border-collapse border border-slate-200 mb-4">
                      <thead className="bg-slate-100">
                        <tr>
                          <th className="border border-slate-200 px-3 py-2 text-left">নাম</th>
                          <th className="border border-slate-200 px-3 py-2 text-left">পিতা ও NID</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">প্রাথমিক মূলধন</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">মাসিক সঞ্চয়</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">মোট পুঁজি</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">শেয়ার (%)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {investors.map((inv) => (
                          <tr key={inv.id}>
                            <td className="border border-slate-200 px-3 py-1.5 font-semibold">{inv.full_name}</td>
                            <td className="border border-slate-200 px-3 py-1.5 text-slate-600">
                              {inv.father_name || '—'} · {inv.nid ? toBanglaDigits(inv.nid) : '—'}
                            </td>
                            <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums">
                              {formatBDT(inv.initial_capital || inv.invested_amount)}
                            </td>
                            <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums">
                              {formatBDT(inv.monthly_savings || 0)}
                            </td>
                            <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums font-bold">
                              {formatBDT(inv.invested_amount)}
                            </td>
                            <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums">
                              {toBanglaDigits(inv.share_percent)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {reportFilter === 'founders' && otherLedger && (
                      <div className="mt-4">
                        <h3 className="text-sm font-bold text-slate-900 mb-2">উদ্যোক্তাদের মাসিক সঞ্চয় বিবরণী (ফেব্রু ২০২৫ – নভে ২০২৬)</h3>
                        <table className="w-full text-xs border-collapse border border-slate-200">
                          <thead className="bg-slate-100">
                            <tr>
                              <th className="border border-slate-200 px-3 py-2 text-left">মাস</th>
                              <th className="border border-slate-200 px-3 py-2 text-right">ফয়সাল</th>
                              <th className="border border-slate-200 px-3 py-2 text-right">নোমান</th>
                              <th className="border border-slate-200 px-3 py-2 text-right">তাজুল</th>
                              <th className="border border-slate-200 px-3 py-2 text-right">ইকবাল</th>
                              <th className="border border-slate-200 px-3 py-2 text-right">মিকাইল</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono tabular-nums">
                            {otherLedger.founderMonthlySavings.map((row) => (
                              <tr key={row.month}>
                                <td className="border border-slate-200 px-3 py-1.5 font-sans">{row.month}</td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right">{formatBDT(row.faysal)}</td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right">{formatBDT(row.noman)}</td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right">{formatBDT(row.tajul)}</td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right">{formatBDT(row.ikbal)}</td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right">{formatBDT(row.mikail)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {reportFilter === 'ledger' && otherLedger && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h3 className="text-sm font-bold text-[#0B5D38] mb-2">
                        অন্যান্য আয় ({toBanglaDigits(otherLedger.income.length)}টি · {formatBDT(overview.summary.otherIncomeTotal || 0)})
                      </h3>
                      <table className="w-full text-xs border-collapse border border-slate-200">
                        <thead className="bg-slate-100">
                          <tr>
                            <th className="border border-slate-200 px-2.5 py-1.5 text-left">মাস</th>
                            <th className="border border-slate-200 px-2.5 py-1.5 text-left">বিবরণ</th>
                            <th className="border border-slate-200 px-2.5 py-1.5 text-right">টাকা</th>
                          </tr>
                        </thead>
                        <tbody>
                          {otherLedger.income.map((i) => (
                            <tr key={i.id}>
                              <td className="border border-slate-200 px-2.5 py-1 text-slate-600">{i.entry_month}</td>
                              <td className="border border-slate-200 px-2.5 py-1">{i.description}</td>
                              <td className="border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-[#0B5D38]">
                                {formatBDT(i.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-red-700 mb-2">
                        অন্যান্য ব্যয় ({toBanglaDigits(otherLedger.expense.length)}টি · {formatBDT(overview.summary.otherExpenseTotal || 0)})
                      </h3>
                      <table className="w-full text-xs border-collapse border border-slate-200">
                        <thead className="bg-slate-100">
                          <tr>
                            <th className="border border-slate-200 px-2.5 py-1.5 text-left">মাস</th>
                            <th className="border border-slate-200 px-2.5 py-1.5 text-left">বিবরণ</th>
                            <th className="border border-slate-200 px-2.5 py-1.5 text-right">টাকা</th>
                          </tr>
                        </thead>
                        <tbody>
                          {otherLedger.expense.map((e) => (
                            <tr key={e.id}>
                              <td className="border border-slate-200 px-2.5 py-1 text-slate-600">{e.entry_month}</td>
                              <td className="border border-slate-200 px-2.5 py-1">{e.description}</td>
                              <td className="border border-slate-200 px-2.5 py-1 text-right font-mono tabular-nums text-red-700">
                                {formatBDT(e.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {reportFilter === 'collectors' && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-2">মাঠ আদায় ও কর্মী ভিত্তিক আদায় বিবরণী</h3>
                    <table className="w-full text-xs border-collapse border border-slate-200">
                      <thead className="bg-slate-100">
                        <tr>
                          <th className="border border-slate-200 px-3 py-2 text-left">কর্মকর্তা / আদায়কারী</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">কিস্তি রসিদ সংখ্যা</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">মোট আদায়</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(overview.collectorStats || []).map((col) => (
                          <tr key={col.collector}>
                            <td className="border border-slate-200 px-3 py-2 font-semibold">{col.collector}</td>
                            <td className="border border-slate-200 px-3 py-2 text-right font-mono tabular-nums">
                              {toBanglaDigits(col.installmentCount)}টি
                            </td>
                            <td className="border border-slate-200 px-3 py-2 text-right font-mono tabular-nums font-bold text-[#0B5D38]">
                              {formatBDT(col.totalCollected)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {(reportFilter === 'all' || reportFilter === 'active' || reportFilter === 'due' || reportFilter === 'closed') && (() => {
                  const reportLoanRows = members
                    .filter((m) => {
                      const l = m.loans?.[0];
                      const st = l?.status || m.status;
                      const dueAmt = l ? Math.max(0, l.total_payable - l.paid_amount) : 0;
                      const matchesTab =
                        reportFilter === 'active'
                          ? st !== 'closed' && m.status !== 'completed'
                          : reportFilter === 'due'
                          ? dueAmt > 0
                          : reportFilter === 'closed'
                          ? st === 'closed' || m.status === 'completed' || dueAmt === 0
                          : true;
                      if (!matchesTab) return false;
                      const rawQ = reportSearch.trim();
                      const q = normalizeBanglaSearchText(rawQ);
                      if (!q) return true;
                      return (
                        normalizeBanglaSearchText(m.name).includes(q) ||
                        normalizeBanglaSearchText(m.member_no).includes(q) ||
                        m.phone.includes(rawQ) ||
                        normalizeBanglaSearchText(m.address || '').includes(q) ||
                        normalizeBanglaSearchText(l?.loan_code || '').includes(q)
                      );
                    })
                    .sort((a, b) => {
                      if (reportFilter !== 'due') return 0;
                      const dueA = a.loans?.[0] ? Math.max(0, a.loans[0].total_payable - a.loans[0].paid_amount) : 0;
                      const dueB = b.loans?.[0] ? Math.max(0, b.loans[0].total_payable - b.loans[0].paid_amount) : 0;
                      return dueB - dueA;
                    });
                  const repeatInRows = reportLoanRows.filter((m) => (m.loans || []).length >= 2).length;
                  return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {reportFilter === 'active'
                          ? `চলমান ঋণের তালিকা (${toBanglaDigits(reportLoanRows.length)} জন)`
                          : reportFilter === 'due'
                          ? `বকেয়া / ডিউ পাওনাদার ওয়াচলিস্ট (${toBanglaDigits(reportLoanRows.length)} জন · বড় অঙ্ক থেকে ক্রমান্বয়ে)`
                          : reportFilter === 'closed'
                          ? `সম্পূর্ণ পরিশোধিত (PAID) ঋণের তালিকা (${toBanglaDigits(reportLoanRows.length)} জন)`
                          : `গ্রাহক ভিত্তিক ঋণ ও কিস্তি তালিকা (${toBanglaDigits(reportLoanRows.length)} জন)`}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {reportFilter === 'closed' && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-semibold text-[#0B5D38]">
                            মোট বন্ধ ঋণ হিসাব: {toBanglaDigits(memberTabCounts.totalClosedLoans)}টি
                          </span>
                        )}
                        {repeatInRows > 0 && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 font-semibold text-amber-800">
                            পুনরায় ঋণ (২+): {toBanglaDigits(repeatInRows)} জন
                          </span>
                        )}
                      </div>
                    </div>
                    <table className="w-full text-xs border-collapse border border-slate-200">
                      <thead className="bg-slate-100">
                        <tr>
                          <th className="border border-slate-200 px-3 py-2 text-left">ঋণ ও সদস্য</th>
                          <th className="border border-slate-200 px-3 py-2 text-left">নাম ও মোবাইল</th>
                          <th className="border border-slate-200 px-3 py-2 text-left">লোন গ্রহণের তারিখ</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">কিস্তি</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">মোট প্রদেয়</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">আদায়</th>
                          <th className="border border-slate-200 px-3 py-2 text-right">বকেয়া</th>
                          {reportShowSeals && <th className="border border-slate-200 px-3 py-2 text-center">সিল / অবস্থা</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {reportLoanRows.map((m) => {
                            const l = m.loans?.[0];
                            const due = l ? Math.max(0, l.total_payable - l.paid_amount) : 0;
                            const sealStatus: 'paid' | 'due' | 'partial' =
                              l?.status === 'closed' || due <= 0 ? 'paid' : (l?.paid_amount || 0) > 0 ? 'partial' : 'due';
                            return (
                              <tr key={m.id}>
                                <td className="border border-slate-200 px-3 py-1.5 font-mono">
                                  {l?.loan_code || m.member_no} <span className="text-slate-500">({m.member_no})</span>
                                </td>
                                <td className="border border-slate-200 px-3 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openMemberProfile(m)}
                                    className="font-semibold text-slate-900 hover:text-[#0B5D38] hover:underline text-left"
                                  >
                                    {m.name}
                                  </button>{' '}
                                  {(m.loans || []).length >= 2 && (
                                    <span className="inline-block mr-1 px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 rounded whitespace-nowrap">
                                      ২+ ({toBanglaDigits((m.loans || []).length)}টি ঋণ)
                                    </span>
                                  )}
                                  <span className="text-slate-500">
                                    ({getCallableBdPhone(m.phone) ? toBanglaDigits(getCallableBdPhone(m.phone)) : 'নম্বর নেই'})
                                  </span>
                                </td>
                                <td className="border border-slate-200 px-3 py-1.5 font-sans text-slate-700 whitespace-nowrap">
                                  {l?.start_date ? formatBanglaDate(l.start_date) : '—'}
                                </td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums">
                                  {l ? `${toBanglaDigits(l.paid_installments)}/${toBanglaDigits(l.total_installments)}` : '—'}
                                </td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums">
                                  {l ? formatBDT(l.total_payable) : '—'}
                                </td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums text-[#0B5D38]">
                                  {l ? formatBDT(l.paid_amount) : '—'}
                                </td>
                                <td className="border border-slate-200 px-3 py-1.5 text-right font-mono tabular-nums font-semibold">
                                  {l ? formatBDT(due) : '—'}
                                </td>
                                {reportShowSeals && (
                                  <td className="border border-slate-200 px-2 py-1 text-center">
                                    <div className="inline-flex items-center gap-1.5">
                                      <PaidDueSeal status={sealStatus} dueAmount={due} compact />
                                      {l && (l.status === 'closed' || due <= 0) && (
                                        <button
                                          type="button"
                                          onClick={() => setNocTarget({ member: m, loan: l })}
                                          className="no-print inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded whitespace-nowrap"
                                          title="ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC) প্রিন্ট/PDF"
                                        >
                                          <ShieldCheck className="w-3 h-3" />
                                          NOC সনদ
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  );
                })()}

                {/* Official Footer & Surjodoy Auto Seal */}
                <div className="pt-6 mt-4 border-t border-slate-200 flex items-end justify-between gap-4">
                  <div className="space-y-4 text-xs text-slate-600">
                    <div>
                      <div className="font-semibold text-slate-800">সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প · বন্দর, নারায়ণগঞ্জ-১৪০০</div>
                      <div className="text-[11px] text-slate-500">
                        প্রস্তুতকারক: {authUser.fullName} · স্বয়ংক্রিয় ERP প্রতিবেদন
                      </div>
                    </div>
                    <div className="pt-4 w-44 border-t border-slate-300 text-center text-[11px] font-semibold text-slate-700">
                      প্রকল্প পরিচালক / হিসাবরক্ষক
                    </div>
                  </div>
                  {reportAutoSeal && (
                    <SurjodoyAutoSeal size="md" refCode={`RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`} />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: TEAM AUDIT LOGS */}
          {activeTab === 'audit' && (() => {
            const getDhakaDateParts = (raw?: string) => {
              if (!raw) return { ymd: '', ym: '' };
              const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
              const dt = new Date(normalized);
              if (Number.isNaN(dt.getTime())) {
                const fallbackYmd = String(raw).slice(0, 10);
                return { ymd: /^\d{4}-\d{2}-\d{2}$/.test(fallbackYmd) ? fallbackYmd : '', ym: /^\d{4}-\d{2}/.test(fallbackYmd) ? fallbackYmd.slice(0, 7) : '' };
              }
              const fmt = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Dhaka',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(dt);
              return { ymd: fmt, ym: fmt.slice(0, 7) };
            };

            const formatMonthLabelBn = (ym: string) => {
              if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
              const [y, m] = ym.split('-');
              const dt = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
              return new Intl.DateTimeFormat('bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dt);
            };

            const visibleAuditLogs =
              isSuperadmin && !authUser?.isPreview
                ? auditLogs
                : auditLogs.filter((l) => {
                    const r = String(l.actor_role || '').trim().toLowerCase();
                    const e = String(l.actor_email || '').trim().toLowerCase();
                    const n = String(l.actor_name || '').trim().toLowerCase();
                    if (r === 'superadmin') return false;
                    if (
                      e === 'burhanuddinrony@gmail.com' ||
                      e === 'burhanuddinrony' ||
                      e === 'admin-preview@surjodoy.local' ||
                      e === 'admin_preview' ||
                      e === 'admin_check' ||
                      e === 'admin_check@internal.surjodoy.local' ||
                      e.includes('admin-preview') ||
                      e.includes('admin_preview')
                    ) {
                      return false;
                    }
                    if (
                      n === 'বোরহান উদ্দিন রনি' ||
                      n === 'বুরহানুদ্দিন রনি' ||
                      n === 'বোরহানুদ্দিন রনি' ||
                      n === 'অ্যাডমিন প্রিভিউ' ||
                      n === 'এডমিন প্রিভিউ' ||
                      n === 'অ্যাডমিন টেস্ট ভিউ' ||
                      n.includes('প্রিভিউ')
                    ) {
                      return false;
                    }
                    return true;
                  });

            const distinctActions = Array.from(new Set(visibleAuditLogs.map((l) => l.action))).sort();
            const distinctMonths = Array.from(
              new Set(visibleAuditLogs.map((l) => getDhakaDateParts(l.created_at).ym).filter(Boolean))
            ).sort((a, b) => b.localeCompare(a));
            const actorMap = new Map<string, string>();
            visibleAuditLogs.forEach((l) => {
              const key = (l.actor_email || l.actor_name || '').trim().toLowerCase();
              if (key && !actorMap.has(key)) {
                actorMap.set(key, l.actor_name || l.actor_email);
              }
            });
            const distinctActors = Array.from(actorMap.entries()).sort((a, b) => a[1].localeCompare(b[1]));

            const q = normalizeBanglaSearchText(auditSearch);
            const filteredAuditLogs = visibleAuditLogs.filter((log) => {
              const parts = getDhakaDateParts(log.created_at);
              if (auditActionFilter !== 'all' && log.action !== auditActionFilter) return false;
              if (auditMonthFilter !== 'all' && parts.ym !== auditMonthFilter) return false;
              if (auditActorFilter !== 'all') {
                const actorKey = (log.actor_email || log.actor_name || '').trim().toLowerCase();
                if (actorKey !== auditActorFilter) return false;
              }
              if (auditDateFrom && (!parts.ymd || parts.ymd < auditDateFrom)) return false;
              if (auditDateTo && (!parts.ymd || parts.ymd > auditDateTo)) return false;
              if (!q) return true;
              return (
                normalizeBanglaSearchText(log.actor_name).includes(q) ||
                log.actor_email.toLowerCase().includes(q) ||
                log.action.toLowerCase().includes(q) ||
                normalizeBanglaSearchText(log.details).includes(q)
              );
            });

            const actorCounts = new Map<string, { name: string; count: number }>();
            filteredAuditLogs.forEach((log) => {
              const key = (log.actor_email || log.actor_name || '').trim().toLowerCase();
              const existing = actorCounts.get(key);
              if (existing) {
                existing.count += 1;
              } else {
                actorCounts.set(key, { name: log.actor_name || log.actor_email, count: 1 });
              }
            });
            const topActors = Array.from(actorCounts.values()).sort((a, b) => b.count - a.count);

            const hasActiveAuditFilter =
              auditSearch.trim() !== '' ||
              auditActionFilter !== 'all' ||
              auditActorFilter !== 'all' ||
              auditMonthFilter !== 'all' ||
              auditDateFrom !== '' ||
              auditDateTo !== '';

            const loadAllAuditHistory = async () => {
              const myEpoch = authEpochRef.current;
              setAuditLoadingAll(true);
              try {
                const res = await fetch('/api/admin/audit-logs?limit=5000', {
                  headers: authHeaders,
                  cache: 'no-store',
                });
                if (res.ok && myEpoch === authEpochRef.current) {
                  const fullRows: AuditLogRecord[] = await res.json();
                  if (myEpoch === authEpochRef.current) {
                    setAuditLogs(fullRows);
                    setAuditLoadedLimit(5000);
                  }
                }
              } finally {
                if (myEpoch === authEpochRef.current) {
                  setAuditLoadingAll(false);
                }
              }
            };

            const periodSummaryText =
              auditDateFrom || auditDateTo
                ? `${auditDateFrom ? formatBanglaDate(auditDateFrom) : 'শুরু'} থেকে ${
                    auditDateTo ? formatBanglaDate(auditDateTo) : 'আজ পর্যন্ত'
                  }`
                : auditMonthFilter !== 'all'
                ? formatMonthLabelBn(auditMonthFilter)
                : 'সকল সময় (লোডকৃত রেকর্ড)';

            const selectedActorLabel =
              auditActorFilter === 'all' ? 'সকল ব্যবহারকারী' : actorMap.get(auditActorFilter) || auditActorFilter;

            const handleExportAuditCsv = () => {
              const header = ['ক্রম', 'তারিখ ও সময় (বাংলাদেশ)', 'ব্যবহারকারী', 'ইমেইল/ইউজারনেম', 'রোল', 'কার্যক্রম', 'বিস্তারিত বিবরণ'];
              const rows = filteredAuditLogs.map((log, idx) => [
                String(idx + 1),
                formatBanglaDateTime(log.created_at),
                log.actor_name || '',
                log.actor_email || '',
                log.actor_role || '',
                log.action || '',
                log.details || '',
              ]);
              const csv =
                '\uFEFF' +
                [header, ...rows]
                  .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
                  .join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              const tag = auditMonthFilter !== 'all' ? auditMonthFilter : 'all';
              a.download = `surjodoy-audit-log-${tag}-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            };

            return (
              <div className="space-y-4">
                {/* Print / PDF Controls & Filter Bar (hidden during print) */}
                <div className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">স্বচ্ছ কার্যবিবরণী লগ (Audit Trail)</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        মাস, ব্যক্তি বা তারিখ অনুযায়ী যাচাই করুন এবং এক ক্লিকে প্রিন্ট, PDF বা এক্সেল (CSV) সংরক্ষণ করুন।
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {auditLoadedLimit < 5000 && auditLogs.length >= 500 && (
                        <button
                          type="button"
                          disabled={auditLoadingAll}
                          onClick={loadAllAuditHistory}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg whitespace-nowrap disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${auditLoadingAll ? 'animate-spin' : ''}`} />
                          {auditLoadingAll ? 'লোড হচ্ছে...' : 'সম্পূর্ণ হিস্ট্রি লোড'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleExportAuditCsv}
                        disabled={filteredAuditLogs.length === 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg whitespace-nowrap disabled:opacity-50"
                        title="বর্তমানে ফিল্টারকৃত রেকর্ড এক্সেল/CSV ফাইলে ডাউনলোড করুন"
                      >
                        <Download className="w-3.5 h-3.5 text-[#0B5D38]" />
                        Excel / CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg shadow-xs whitespace-nowrap"
                        title="প্রিন্ট করুন অথবা Print ডায়ালগ থেকে Save as PDF নির্বাচন করুন"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        প্রিন্ট / PDF সেভ করুন
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs pt-2 border-t border-slate-100">
                    <div className="relative sm:col-span-2 lg:col-span-2">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="নাম, বিবরণ বা কার্যক্রম খুঁজুন..."
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <select
                      value={auditMonthFilter}
                      onChange={(e) => setAuditMonthFilter(e.target.value)}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-700"
                    >
                      <option value="all">সকল মাস</option>
                      {distinctMonths.map((ym) => (
                        <option key={ym} value={ym}>
                          {formatMonthLabelBn(ym)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={auditActorFilter}
                      onChange={(e) => setAuditActorFilter(e.target.value)}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-700"
                    >
                      <option value="all">সকল ব্যবহারকারী ({toBanglaDigits(distinctActors.length)})</option>
                      {distinctActors.map(([key, name]) => (
                        <option key={key} value={key}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={auditActionFilter}
                      onChange={(e) => setAuditActionFilter(e.target.value)}
                      className="px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-700"
                    >
                      <option value="all">সকল কার্যক্রম ({toBanglaDigits(visibleAuditLogs.length)})</option>
                      {distinctActions.map((act) => (
                        <option key={act} value={act}>
                          {act}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={auditDateFrom}
                        onChange={(e) => setAuditDateFrom(e.target.value)}
                        title="শুরুর তারিখ"
                        className="w-full min-w-0 px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-[11px]"
                      />
                      <span className="text-slate-500">—</span>
                      <input
                        type="date"
                        value={auditDateTo}
                        onChange={(e) => setAuditDateTo(e.target.value)}
                        title="শেষ তারিখ"
                        className="w-full min-w-0 px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-[11px]"
                      />
                    </div>
                  </div>

                  {hasActiveAuditFilter && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
                      <span className="text-slate-600">
                        ফিল্টার অনুযায়ী <strong>{toBanglaDigits(filteredAuditLogs.length)}টি</strong> রেকর্ড দেখানো হচ্ছে (মোট লোডকৃত: {toBanglaDigits(visibleAuditLogs.length)}টি)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAuditSearch('');
                          setAuditActionFilter('all');
                          setAuditActorFilter('all');
                          setAuditMonthFilter('all');
                          setAuditDateFrom('');
                          setAuditDateTo('');
                        }}
                        className="inline-flex items-center gap-1 text-red-700 hover:underline font-semibold"
                      >
                        <X className="w-3 h-3" />
                        সব ফিল্টার রিসেট করুন
                      </button>
                    </div>
                  )}
                </div>

                {/* Printable A4 Audit Log Surface */}
                <div
                  id={!printData && !detailInvestor && !isBulkPinPrinting && !nocTarget && !credSheetOpen ? 'print-surface' : undefined}
                  className="print-a4 bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  {/* Print-Only Official Header */}
                  <div className="hidden print:flex items-start justify-between border-b-2 border-[#0B5D38] pb-3.5 mb-4">
                    <div>
                      <img
                        src="/assets/aistudio/logo-horizontal-color_0a22b5ab.svg"
                        alt="সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প"
                        className="h-11 object-contain mb-1"
                      />
                      <div className="text-[11px] text-slate-600">
                        নতুন দিনের স্বপ্ন, আপনার পাশে আমরা · বন্দর, নারায়ণগঞ্জ-১৪০০
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-slate-700 space-y-0.5">
                      <div className="text-sm font-bold text-slate-900">কার্যবিবরণী লগ প্রতিবেদন (Audit Trail)</div>
                      <div>সময়কাল: {periodSummaryText}</div>
                      <div>ব্যবহারকারী: {selectedActorLabel}</div>
                      <div>প্রিন্টের তারিখ: {formatBanglaDateTime(new Date().toISOString())}</div>
                      <div>প্রস্তুতকারী: {authUser?.fullName || authUser?.username}</div>
                    </div>
                  </div>

                  {/* Summary Strip (visible on both screen & PDF) */}
                  <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
                      <span>
                        মোট রেকর্ড: <strong className="text-[#0B5D38] font-num">{toBanglaDigits(filteredAuditLogs.length)}টি</strong>
                      </span>
                      <span>
                        সক্রিয় ব্যবহারকারী: <strong className="font-num">{toBanglaDigits(topActors.length)} জন</strong>
                      </span>
                      <span>সময়কাল: <strong>{periodSummaryText}</strong></span>
                    </div>
                    {topActors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {topActors.slice(0, 6).map((act) => (
                          <span
                            key={act.name}
                            className="px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-700 font-medium"
                          >
                            {act.name}: <strong className="text-[#0B5D38] font-num">{toBanglaDigits(act.count)}</strong>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left print:text-[10.5px]">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-3.5 py-2.5 w-10 text-center print:py-2">#</th>
                          <th className="px-4 py-2.5 print:py-2">তারিখ ও সময় (বাংলাদেশ)</th>
                          <th className="px-4 py-2.5 print:py-2">ব্যবহারকারী</th>
                          <th className="px-4 py-2.5 print:py-2">রোল</th>
                          <th className="px-4 py-2.5 print:py-2">কার্যক্রম</th>
                          <th className="px-4 py-2.5 print:py-2">বিস্তারিত বিবরণ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredAuditLogs.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                              কোনো কার্যবিবরণী লগ পাওয়া যায়নি।
                            </td>
                          </tr>
                        ) : (
                          filteredAuditLogs.map((log, idx) => (
                            <tr key={log.id} className="hover:bg-slate-50">
                              <td className="px-3.5 py-2.5 text-center font-num text-slate-500 print:py-1.5">
                                {toBanglaDigits(idx + 1)}
                              </td>
                              <td className="px-4 py-2.5 font-num tabular-nums text-[11px] text-slate-600 whitespace-nowrap print:py-1.5 print:text-[10px]">
                                {formatBanglaDateTime(log.created_at)}
                              </td>
                              <td className="px-4 py-2.5 print:py-1.5">
                                <div className="font-semibold text-slate-900">{log.actor_name}</div>
                                <div className="text-[11px] text-slate-500 font-mono print:text-[9.5px]">{log.actor_email}</div>
                              </td>
                              <td className="px-4 py-2.5 uppercase font-mono text-[11px] print:py-1.5 print:text-[9.5px]">
                                {log.actor_role}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-[11px] text-[#0B5D38] whitespace-nowrap print:py-1.5 print:text-[9.5px]">
                                {log.action}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700 print:py-1.5">{log.details}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Print-Only Signature Footer */}
                  <div className="hidden print:grid grid-cols-2 gap-12 pt-10 mt-6 border-t border-slate-200 text-xs text-slate-700">
                    <div className="text-center">
                      <div className="border-t border-slate-400 pt-1.5 inline-block min-w-[180px]">
                        প্রস্তুতকারীর স্বাক্ষর ও তারিখ
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="border-t border-slate-400 pt-1.5 inline-block min-w-[180px]">
                        ব্যবস্থাপক / অনুমোদনকারীর স্বাক্ষর
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 7B: SITE CONTENT CMS (ADMIN & SUPERADMIN) */}
          {activeTab === 'cms' && isAdminAccess && (
            <form onSubmit={handleSaveCms} className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    ওয়েবসাইট কন্টেন্ট ও ছবি ব্যবস্থাপনা (CMS)
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    মূল হোমপেজের শিরোনাম, হিরো স্লাইডারের ছবি, আমাদের সম্পর্কে, কর্মসূচি, কর্মক্ষেত্র এবং যোগাযোগের তথ্য এখান থেকে পরিবর্তন করুন।
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCmsContent(CLIENT_DEFAULT_SITE_CONTENT);
                      setCmsSaveMsg('ডিফল্ট কন্টেন্ট লোড হয়েছে। স্থায়ী করতে "সংরক্ষণ করুন" চাপুন।');
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                  >
                    ডিফল্ট রিসেট
                  </button>
                  <button
                    type="submit"
                    disabled={cmsSaving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {cmsSaving ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
                  </button>
                </div>
              </div>

              {cmsSaveMsg && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between">
                  <span>{cmsSaveMsg}</span>
                  <button type="button" onClick={() => setCmsSaveMsg('')} className="text-emerald-700 hover:text-emerald-900">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 1. Identity & Breadcrumb */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">১. প্রতিষ্ঠান পরিচিতি ও স্লোগান</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">প্রতিষ্ঠানের নাম</label>
                    <input
                      type="text"
                      value={cmsContent.siteTitle}
                      onChange={(e) => setCmsContent({ ...cmsContent, siteTitle: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">মূল স্লোগান (Motto)</label>
                    <input
                      type="text"
                      value={cmsContent.motto}
                      onChange={(e) => setCmsContent({ ...cmsContent, motto: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">টপ ব্রেডক্রাম্ব স্ট্রিপ</label>
                    <input
                      type="text"
                      value={cmsContent.heroBreadcrumb}
                      onChange={(e) => setCmsContent({ ...cmsContent, heroBreadcrumb: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Hero Live Carousel Slides */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">২. হিরো লাইভ স্লাইডার (ছবি ও শিরোনাম)</h3>
                    <p className="text-xs text-slate-500 mt-0.5">প্রচ্ছদে এই স্লাইডগুলো স্বয়ংক্রিয়ভাবে ঘুরতে থাকবে।</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCmsContent({
                        ...cmsContent,
                        heroSlides: [
                          ...cmsContent.heroSlides,
                          {
                            id: `slide-${Date.now()}`,
                            title: 'নতুন কর্মসূচি শিরোনাম',
                            location: 'গ্রামীণ উন্নয়ন প্রকল্প',
                            subtitle: 'প্রত্যন্ত অঞ্চলের মানুষের জন্য সহজ শর্তে আর্থিক সহায়তা।',
                            imageUrl: '/src/assets/images/hero_river_sunrise_1795848878983.jpg',
                          },
                        ],
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    স্লাইড যোগ করুন
                  </button>
                </div>

                <div className="space-y-4">
                  {cmsContent.heroSlides.map((slide, idx) => (
                    <div key={slide.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">স্লাইড #{toBanglaDigits(idx + 1)}</span>
                        {cmsContent.heroSlides.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCmsContent({
                                ...cmsContent,
                                heroSlides: cmsContent.heroSlides.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-xs text-red-600 hover:text-red-800 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            মুছুন
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr] gap-4">
                        <div className="space-y-2">
                          <div className="aspect-video rounded-lg overflow-hidden border border-slate-300 bg-slate-200">
                            <img
                              src={slide.imageUrl}
                              alt={slide.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <label className="w-full py-1.5 px-2.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer">
                            <ImageIcon className="w-3.5 h-3.5" />
                            ছবি আপলোড
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                readImageFileToDataUrl(file, (dataUrl) => {
                                  const next = [...cmsContent.heroSlides];
                                  next[idx] = { ...slide, imageUrl: dataUrl };
                                  setCmsContent({ ...cmsContent, heroSlides: next });
                                });
                              }}
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">শিরোনাম</label>
                            <input
                              type="text"
                              value={slide.title}
                              onChange={(e) => {
                                const next = [...cmsContent.heroSlides];
                                next[idx] = { ...slide, title: e.target.value };
                                setCmsContent({ ...cmsContent, heroSlides: next });
                              }}
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">এলাকা / কিকার ট্যাগ</label>
                            <input
                              type="text"
                              value={slide.location}
                              onChange={(e) => {
                                const next = [...cmsContent.heroSlides];
                                next[idx] = { ...slide, location: e.target.value };
                                setCmsContent({ ...cmsContent, heroSlides: next });
                              }}
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">উপ-শিরোনাম / বিবরণ</label>
                            <textarea
                              rows={2}
                              value={slide.subtitle}
                              onChange={(e) => {
                                const next = [...cmsContent.heroSlides];
                                next[idx] = { ...slide, subtitle: e.target.value };
                                setCmsContent({ ...cmsContent, heroSlides: next });
                              }}
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">ছবির URL / পাথ</label>
                            <input
                              type="text"
                              value={slide.imageUrl}
                              onChange={(e) => {
                                const next = [...cmsContent.heroSlides];
                                next[idx] = { ...slide, imageUrl: e.target.value };
                                setCmsContent({ ...cmsContent, heroSlides: next });
                              }}
                              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. About Us Section */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">৩. আমাদের সম্পর্কে ও লক্ষ্য (About Us)</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">সেকশন ট্যাগ</label>
                    <input
                      type="text"
                      value={cmsContent.about.kicker}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, about: { ...cmsContent.about, kicker: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">প্রতিষ্ঠাকাল</label>
                    <input
                      type="text"
                      value={cmsContent.about.established}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, about: { ...cmsContent.about, established: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ছবির URL / আপলোড</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={cmsContent.about.imageUrl}
                        onChange={(e) =>
                          setCmsContent({ ...cmsContent, about: { ...cmsContent.about, imageUrl: e.target.value } })
                        }
                        className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                      <label className="px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0 inline-flex items-center">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            readImageFileToDataUrl(file, (dataUrl) =>
                              setCmsContent({
                                ...cmsContent,
                                about: { ...cmsContent.about, imageUrl: dataUrl },
                              })
                            );
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">মূল শিরোনাম</label>
                    <input
                      type="text"
                      value={cmsContent.about.title}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, about: { ...cmsContent.about, title: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">বিস্তারিত পরিচিতি</label>
                    <textarea
                      rows={3}
                      value={cmsContent.about.description}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, about: { ...cmsContent.about, description: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">ভবিষ্যৎ লক্ষ্য (Vision)</label>
                    <textarea
                      rows={2}
                      value={cmsContent.about.vision}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, about: { ...cmsContent.about, vision: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="pt-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">মূল ভিত্তি / স্তম্ভসমূহ</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCmsContent({
                          ...cmsContent,
                          about: {
                            ...cmsContent.about,
                            pillars: [
                              ...cmsContent.about.pillars,
                              { title: 'নতুন অঙ্গীকার', description: 'অঙ্গীকারের সংক্ষিপ্ত বিবরণ লিখুন।' },
                            ],
                          },
                        })
                      }
                      className="text-xs font-semibold text-[#0B5D38] hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      স্তম্ভ যোগ করুন
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {cmsContent.about.pillars.map((pillar, idx) => (
                      <div key={idx} className="p-3 border border-slate-200 rounded-lg bg-slate-50 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-500">স্তম্ভ #{toBanglaDigits(idx + 1)}</span>
                          {cmsContent.about.pillars.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setCmsContent({
                                  ...cmsContent,
                                  about: {
                                    ...cmsContent.about,
                                    pillars: cmsContent.about.pillars.filter((_, i) => i !== idx),
                                  },
                                })
                              }
                              className="text-[11px] text-red-600 hover:underline"
                            >
                              মুছুন
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={pillar.title}
                          onChange={(e) => {
                            const next = [...cmsContent.about.pillars];
                            next[idx] = { ...pillar, title: e.target.value };
                            setCmsContent({ ...cmsContent, about: { ...cmsContent.about, pillars: next } });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md"
                        />
                        <textarea
                          rows={2}
                          value={pillar.description}
                          onChange={(e) => {
                            const next = [...cmsContent.about.pillars];
                            next[idx] = { ...pillar, description: e.target.value };
                            setCmsContent({ ...cmsContent, about: { ...cmsContent.about, pillars: next } });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4. What We Do Programs */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">৪. আমরা যা করি (কর্মসূচি সমূহ)</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setCmsContent({
                        ...cmsContent,
                        whatWeDo: {
                          ...cmsContent.whatWeDo,
                          programs: [
                            ...cmsContent.whatWeDo.programs,
                            {
                              code: `0${cmsContent.whatWeDo.programs.length + 1}`,
                              title: 'নতুন কর্মসূচি',
                              highlight: 'বিশেষ সুবিধা',
                              summary: 'কর্মসূচির সংক্ষিপ্ত বিবরণ লিখুন।',
                              imageUrl: '/src/assets/images/hero_village_market_farmer_1795848880157.jpg',
                            },
                          ],
                        },
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    কর্মসূচি যোগ করুন
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">কিকার</label>
                    <input
                      type="text"
                      value={cmsContent.whatWeDo.kicker}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          whatWeDo: { ...cmsContent.whatWeDo, kicker: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">সেকশন শিরোনাম</label>
                    <input
                      type="text"
                      value={cmsContent.whatWeDo.title}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          whatWeDo: { ...cmsContent.whatWeDo, title: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">উপ-শিরোনাম</label>
                    <input
                      type="text"
                      value={cmsContent.whatWeDo.subtitle}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          whatWeDo: { ...cmsContent.whatWeDo, subtitle: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {cmsContent.whatWeDo.programs.map((prog, idx) => (
                    <div key={idx} className="p-4 border border-slate-200 rounded-lg bg-slate-50 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">কর্মসূচি #{prog.code}</span>
                        {cmsContent.whatWeDo.programs.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCmsContent({
                                ...cmsContent,
                                whatWeDo: {
                                  ...cmsContent.whatWeDo,
                                  programs: cmsContent.whatWeDo.programs.filter((_, i) => i !== idx),
                                },
                              })
                            }
                            className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            মুছুন
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">কোড</label>
                          <input
                            type="text"
                            value={prog.code}
                            onChange={(e) => {
                              const next = [...cmsContent.whatWeDo.programs];
                              next[idx] = { ...prog, code: e.target.value };
                              setCmsContent({ ...cmsContent, whatWeDo: { ...cmsContent.whatWeDo, programs: next } });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">কর্মসূচির নাম</label>
                          <input
                            type="text"
                            value={prog.title}
                            onChange={(e) => {
                              const next = [...cmsContent.whatWeDo.programs];
                              next[idx] = { ...prog, title: e.target.value };
                              setCmsContent({ ...cmsContent, whatWeDo: { ...cmsContent.whatWeDo, programs: next } });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">হাইলাইট / মূল সুবিধা</label>
                        <input
                          type="text"
                          value={prog.highlight}
                          onChange={(e) => {
                            const next = [...cmsContent.whatWeDo.programs];
                            next[idx] = { ...prog, highlight: e.target.value };
                            setCmsContent({ ...cmsContent, whatWeDo: { ...cmsContent.whatWeDo, programs: next } });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">বিবরণ</label>
                        <textarea
                          rows={2}
                          value={prog.summary}
                          onChange={(e) => {
                            const next = [...cmsContent.whatWeDo.programs];
                            next[idx] = { ...prog, summary: e.target.value };
                            setCmsContent({ ...cmsContent, whatWeDo: { ...cmsContent.whatWeDo, programs: next } });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">ছবির URL / আপলোড</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={prog.imageUrl}
                            onChange={(e) => {
                              const next = [...cmsContent.whatWeDo.programs];
                              next[idx] = { ...prog, imageUrl: e.target.value };
                              setCmsContent({ ...cmsContent, whatWeDo: { ...cmsContent.whatWeDo, programs: next } });
                            }}
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                          />
                          <label className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer inline-flex items-center">
                            <Upload className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                readImageFileToDataUrl(file, (dataUrl) => {
                                  const next = [...cmsContent.whatWeDo.programs];
                                  next[idx] = { ...prog, imageUrl: dataUrl };
                                  setCmsContent({ ...cmsContent, whatWeDo: { ...cmsContent.whatWeDo, programs: next } });
                                });
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5. Where We Work */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">৫. আমাদের কর্মক্ষেত্র (Where We Work)</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">কিকার</label>
                    <input
                      type="text"
                      value={cmsContent.whereWeWork.kicker}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          whereWeWork: { ...cmsContent.whereWeWork, kicker: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">শিরোনাম</label>
                    <input
                      type="text"
                      value={cmsContent.whereWeWork.title}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          whereWeWork: { ...cmsContent.whereWeWork, title: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">বিবরণ</label>
                    <textarea
                      rows={2}
                      value={cmsContent.whereWeWork.description}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          whereWeWork: { ...cmsContent.whereWeWork, description: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-700 mb-1">কর্মক্ষেত্র ছবির URL / আপলোড</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={cmsContent.whereWeWork.imageUrl}
                        onChange={(e) =>
                          setCmsContent({
                            ...cmsContent,
                            whereWeWork: { ...cmsContent.whereWeWork, imageUrl: e.target.value },
                          })
                        }
                        className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                      <label className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0 inline-flex items-center">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            readImageFileToDataUrl(file, (dataUrl) =>
                              setCmsContent({
                                ...cmsContent,
                                whereWeWork: { ...cmsContent.whereWeWork, imageUrl: dataUrl },
                              })
                            );
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">অঞ্চল / শাখা তালিকা</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCmsContent({
                          ...cmsContent,
                          whereWeWork: {
                            ...cmsContent.whereWeWork,
                            regions: [...cmsContent.whereWeWork.regions, 'নতুন কার্যক্রম এলাকা'],
                          },
                        })
                      }
                      className="text-xs font-semibold text-[#0B5D38] hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      অঞ্চল যোগ করুন
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {cmsContent.whereWeWork.regions.map((reg, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          type="text"
                          value={reg}
                          onChange={(e) => {
                            const next = [...cmsContent.whereWeWork.regions];
                            next[idx] = e.target.value;
                            setCmsContent({
                              ...cmsContent,
                              whereWeWork: { ...cmsContent.whereWeWork, regions: next },
                            });
                          }}
                          className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                        />
                        {cmsContent.whereWeWork.regions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCmsContent({
                                ...cmsContent,
                                whereWeWork: {
                                  ...cmsContent.whereWeWork,
                                  regions: cmsContent.whereWeWork.regions.filter((_, i) => i !== idx),
                                },
                              })
                            }
                            className="px-2.5 text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 6. Contact & Payment Merchant Details */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">৬. যোগাযোগ ও ডিজিটাল পেমেন্ট নম্বর</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">যোগাযোগ শিরোনাম</label>
                    <input
                      type="text"
                      value={cmsContent.contact.title}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, contact: { ...cmsContent.contact, title: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">অফিস সময়সূচি</label>
                    <input
                      type="text"
                      value={cmsContent.contact.hours}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, contact: { ...cmsContent.contact, hours: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">সংক্ষিপ্ত বার্তা</label>
                    <input
                      type="text"
                      value={cmsContent.contact.description}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          contact: { ...cmsContent.contact, description: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">কার্যালয়ের ঠিকানা</label>
                    <input
                      type="text"
                      value={cmsContent.contact.address}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, contact: { ...cmsContent.contact, address: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ফোন নম্বর</label>
                    <input
                      type="text"
                      value={cmsContent.contact.phone}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, contact: { ...cmsContent.contact, phone: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">হোয়াটসঅ্যাপ নম্বর</label>
                    <input
                      type="text"
                      value={cmsContent.contact.whatsapp}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, contact: { ...cmsContent.contact, whatsapp: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">অফিস ইমেইল</label>
                    <input
                      type="email"
                      value={cmsContent.contact.email}
                      onChange={(e) =>
                        setCmsContent({ ...cmsContent, contact: { ...cmsContent.contact, email: e.target.value } })
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">বিকাশ মার্চেন্ট</label>
                      <input
                        type="text"
                        value={cmsContent.contact.bkashMerchant}
                        onChange={(e) =>
                          setCmsContent({
                            ...cmsContent,
                            contact: { ...cmsContent.contact, bkashMerchant: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">নগদ মার্চেন্ট</label>
                      <input
                        type="text"
                        value={cmsContent.contact.nagadMerchant}
                        onChange={(e) =>
                          setCmsContent({
                            ...cmsContent,
                            contact: { ...cmsContent.contact, nagadMerchant: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">রকেট নম্বর</label>
                      <input
                        type="text"
                        value={cmsContent.contact.rocketMerchant || ''}
                        onChange={(e) =>
                          setCmsContent({
                            ...cmsContent,
                            contact: { ...cmsContent.contact, rocketMerchant: e.target.value },
                          })
                        }
                        placeholder="01972-807001-5"
                        className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">ব্যাংক অ্যাকাউন্ট বিবরণ</label>
                    <input
                      type="text"
                      value={cmsContent.contact.bankDetails || ''}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          contact: { ...cmsContent.contact, bankDetails: e.target.value },
                        })
                      }
                      placeholder="সোনালী ব্যাংক, বন্দর শাখা · হিসাব নং: ..."
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">বাংলা QR মার্চেন্ট আইডি</label>
                    <input
                      type="text"
                      value={cmsContent.contact.banglaQrMerchant || ''}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          contact: { ...cmsContent.contact, banglaQrMerchant: e.target.value },
                        })
                      }
                      placeholder="SURJODOY-BD-1400"
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">নিজস্ব বাংলা QR ছবি (ঐচ্ছিক)</label>
                    <div className="flex gap-2">
                      <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                        <ImageIcon className="w-3.5 h-3.5" />
                        {cmsContent.contact.banglaQrImageUrl ? 'QR ছবি পরিবর্তন করুন' : 'QR কোড ছবি আপলোড'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            readImageFileToDataUrl(f, (dataUrl) =>
                              setCmsContent({
                                ...cmsContent,
                                contact: { ...cmsContent.contact, banglaQrImageUrl: dataUrl },
                              })
                            );
                          }}
                        />
                      </label>
                      {cmsContent.contact.banglaQrImageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setCmsContent({
                              ...cmsContent,
                              contact: { ...cmsContent.contact, banglaQrImageUrl: '' },
                            })
                          }
                          className="px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                        >
                          সরান
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      বাংলা QR নোট (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={cmsContent.contact.banglaQrNote || ''}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          contact: { ...cmsContent.contact, banglaQrNote: e.target.value },
                        })
                      }
                      placeholder="যেমন: সিটি ব্যাংক / বিকাশ মার্চেন্ট বাংলা QR"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1">
                      <ExternalLink className="w-3.5 h-3.5 text-[#0B5D38]" />
                      সরাসরি পেমেন্ট লিংক (ঐচ্ছিক, https://)
                    </label>
                    <input
                      type="url"
                      value={cmsContent.contact.directPaymentLink || ''}
                      onChange={(e) =>
                        setCmsContent({
                          ...cmsContent,
                          contact: { ...cmsContent.contact, directPaymentLink: e.target.value },
                        })
                      }
                      placeholder="https://shop.bkash.com/..."
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-950 leading-relaxed">
                    <strong>বিনা খরচে অনলাইন পেমেন্ট চালু রাখতে:</strong> আপনার আসল বিকাশ/নগদ/রকেট নম্বর বসান, ব্যাংক বা MFS থেকে পাওয়া অফিসিয়াল <strong>Bangla QR</strong> ছবি আপলোড করুন, অথবা ফ্রি <strong>bKash Payment Link</strong> থাকলে উপরের লিংকের ঘরে দিন। সদস্য পেমেন্ট করে TrxID জমা দিলে এখানে অ্যাডমিন প্যানেলে এসে সাথে সাথে অনুমোদন করা যাবে (কোনো মাসিক চার্জ নেই)।
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={cmsSaving}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {cmsSaving ? 'সংরক্ষণ হচ্ছে...' : 'সকল পরিবর্তন প্রকাশ করুন'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 7B: IN-APP USER GUIDE (Read Me for Admins, Staff & Viewers) */}
          {activeTab === 'readme' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5 text-[#0B5D38]" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">সূর্যোদয় ERP ব্যবহার নির্দেশিকা (Read Me)</h2>
                    <p className="text-xs text-slate-600 mt-1">
                      দৈনন্দিন কিস্তি আদায়, নতুন গ্রাহক নিবন্ধন, মাসিক হিসাব যাচাই ও রিপোর্ট প্রিন্ট করার সহজ নিয়মাবলি।
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B5D38]">১. ড্যাশবোর্ড ও হাতে নগদ ব্যালেন্স</h3>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>ড্যাশবোর্ডের ওপরের কার্ডে মোট পুঁজি, মোট কিস্তি আদায় ও হাতে নগদ ব্যালেন্স স্বয়ংক্রিয়ভাবে হিসাব হয়।</li>
                    <li>কোনো নতুন ঋণ বিতরণ, কিস্তি আদায়, সঞ্চয় বা আয়-ব্যয় এন্ট্রি করলে সাথে সাথেই নগদ ব্যালেন্স সমন্বয় হয়ে যায়।</li>
                    <li>&quot;হিসাব বিশ্লেষণ&quot; বোতামে ক্লিক করলে নগদ টাকার পূর্ণাঙ্গ যোগ-বিয়োগ বিবরণ দেখতে পাবেন।</li>
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B5D38]">২. চলমান মাসে জমা বনাম বকেয়া যাচাই</h3>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>ড্যাশবোর্ড ও &quot;গ্রাহক ও কিস্তি&quot; পাতায় চলতি মাসে কতজন কিস্তি জমা করেছে এবং কতজন করেনি তা আলাদা দুটি ঘরে দেখা যায়।</li>
                    <li>যেকোনো একটি ঘরে ক্লিক করলেই সরাসরি সেই গ্রাহকদের তালিকা ফিল্টার হয়ে চলে আসে।</li>
                    <li>ওপরের মাস বাছাই বক্স থেকে আগের যেকোনো মাসের আদায় তালিকাও দেখা সম্ভব।</li>
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B5D38]">৩. নতুন গ্রাহক, সদস্য আইডি ও ঋণ সংশোধন</h3>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>ওপরের &quot;+ নতুন গ্রাহক&quot; বোতাম থেকে নতুন সদস্য ও তাঁর প্রথম ঋণ একসাথে তৈরি করা যায়।</li>
                    <li>কোনো গ্রাহকের নামের ওপর ক্লিক করে &quot;প্রোফাইল এডিট&quot; থেকে সদস্য আইডি (যেমন SMP-01), নাম, মোবাইল বা ছবি সংশোধন করা যায়।</li>
                    <li>ভুল ঋণ বা ভুল কিস্তি এন্ট্রি হলে প্রোফাইল থেকেই সংশোধন বা বাতিল করলে হিসাব ও নগদ ব্যালেন্স স্বয়ংক্রিয়ভাবে ঠিক হয়ে যায়।</li>
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B5D38]">৪. কিস্তি আদায়, প্রিন্ট ও গ্রাহক সার্চ</h3>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>গ্রাহক তালিকার পাশে &quot;কিস্তি আদায়&quot; বোতামে ক্লিক করে টাকা জমা করলে সাথে সাথেই ৮০মিমি রসিদ ও A4 স্টেটমেন্ট প্রিন্ট করা যায়।</li>
                    <li>প্রতিটি প্রিন্ট স্টেটমেন্টে লোন গ্রহণের তারিখ, আদায়, বকেয়া ও ডিজিটাল সিল স্বয়ংক্রিয়ভাবে যুক্ত থাকে।</li>
                    <li>মূল ওয়েবসাইটের কিস্তি যাচাই অংশে গ্রাহকরা নিজের নাম, মোবাইল নম্বর বা SMP আইডি লিখেই কিস্তির অবস্থা দেখতে পারেন।</li>
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B5D38]">৫. অনলাইন পেমেন্ট অনুমোদন</h3>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>গ্রাহক বিকাশ/নগদ/ব্যাংকের মাধ্যমে পেমেন্ট রিকোয়েস্ট পাঠালে &quot;অনলাইন পেমেন্ট&quot; ট্যাবে নোটিফিকেশন আসে।</li>
                    <li>টাকা পাওয়ার পর ট্রানজেকশন আইডি মিলিয়ে &quot;অনুমোদন&quot; চাপলেই কিস্তি জমা হয়ে রসিদ তৈরি হয়।</li>
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B5D38]">৬. পাসওয়ার্ড পরিবর্তন ও টিম অ্যাক্সেস</h3>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li>বাম পাশের মেনুর নিচে নিজের নামের পাশে থাকা &quot;পাসওয়ার্ড পরিবর্তন&quot; বোতাম থেকে যেকোনো সময় নিজস্ব পাসওয়ার্ড বদলে নিতে পারবেন।</li>
                    <li>অ্যাডমিনরা &quot;টিম ও অ্যাক্সেস&quot; ট্যাব থেকে নতুন স্টাফ বা ভিউয়ার যোগ করতে এবং প্রয়োজনে কারো জন্য নতুন অটো-পাসওয়ার্ড তৈরি করতে পারবেন।</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: TEAM & ACCESS CONTROL */}
          {activeTab === 'roles' && isAdminAccess && (
            <div className="space-y-6">
              {teamActionMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between">
                  <span>{teamActionMsg}</span>
                  <button type="button" onClick={() => setTeamActionMsg('')} className="text-emerald-700 hover:text-emerald-900">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {teamCredReveal && (
                <div className="p-4 rounded-xl bg-emerald-50 border-2 border-emerald-300 text-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#0B5D38]">
                      {teamCredReveal.fullName} — নতুন লগইন পাসওয়ার্ড তৈরি হয়েছে
                    </span>
                    <button
                      type="button"
                      onClick={() => setTeamCredReveal(null)}
                      className="text-emerald-800 hover:text-emerald-950"
                      aria-label="বন্ধ করুন"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-emerald-950">
                    <span>
                      লগইন আইডি: <strong className="font-mono px-2 py-0.5 bg-white border border-emerald-200 rounded">{teamCredReveal.identifier}</strong>
                    </span>
                    <span>
                      নতুন পাসওয়ার্ড:{' '}
                      <strong className="font-mono text-sm px-2.5 py-0.5 bg-white border border-emerald-300 rounded text-slate-900 select-all">
                        {teamCredReveal.password}
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        copyCredentialText(
                          'team-cred',
                          `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — লগইন তথ্য\nনাম: ${teamCredReveal.fullName}\nআইডি: ${teamCredReveal.identifier}\nপাসওয়ার্ড: ${teamCredReveal.password}\nওয়েবসাইট: https://surjodoy.vercel.app`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5D38] hover:bg-[#074227] text-white rounded-lg font-semibold"
                    >
                      {copiedCredKey === 'team-cred' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCredKey === 'team-cred' ? 'কপি হয়েছে' : 'কপি করুন'}
                    </button>
                    {(() => {
                      const waUrl = buildWhatsAppReceiptUrl(
                        teamCredReveal.phone,
                        `আসসালামু আলাইকুম ${teamCredReveal.fullName}।\nসূর্যোদয় ক্ষুদ্রঋণ প্রকল্পের ERP লগইন তথ্য:\nআইডি: ${teamCredReveal.identifier}\nপাসওয়ার্ড: ${teamCredReveal.password}\nলগইন: https://surjodoy.vercel.app`
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-300 text-[#0B5D38] hover:bg-emerald-100 rounded-lg font-semibold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp-এ পাঠান
                        </a>
                      ) : (
                        <span
                          title="মোবাইল নম্বর যুক্ত নেই"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border border-slate-200 text-slate-400 rounded-lg font-semibold cursor-not-allowed"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp (নম্বর নেই)
                        </span>
                      );
                    })()}
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    নিরাপত্তার জন্য এটি শুধু এখন একবার দেখানো হচ্ছে। ব্যবহারকারী লগইন করার পর প্রোফাইলের &quot;পাসওয়ার্ড পরিবর্তন&quot; থেকে এটি বদলে নিতে পারবেন।
                  </p>
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">পাসওয়ার্ড ও অ্যাক্সেস নিয়ম:</strong> নিরাপত্তার জন্য পুরোনো সেভ করা পাসওয়ার্ড কখনোই খোলাভাবে দেখানো যায় না। কারো পাসওয়ার্ড দিতে বা বদলাতে চাইলে পাশে <strong>&quot;অটো পাস দিন&quot;</strong> ক্লিক করুন — সাথে সাথেই নতুন পাসওয়ার্ড স্ক্রিনে দেখা যাবে, কপি ও WhatsApp-এ পাঠানো যাবে। অন্যান্য উদ্যোক্তাদের শুধু দেখার জন্য <strong>ভিউ-অনলি (viewer)</strong> রোল ব্যবহার করুন।
              </div>

              {isSuperadmin && !authUser?.isPreview && (
                <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <div className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-950">
                        <ShieldCheck className="w-4 h-4 text-amber-700" />
                        অ্যাডমিন ভিউ ও গোপন টেস্ট আইডি (শুধু সুপার অ্যাডমিনের জন্য)
                      </div>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        অন্য কোনো অ্যাডমিন ঠিক যা দেখেন (এবং অডিট লগে আপনার নাম/কাজ লুকানো থাকে কি না) তা দুইভাবে যাচাই করতে পারবেন। কোনো গোপন তথ্য অন্য অ্যাডমিন, স্টাফ বা ভিউয়ার তালিকা বা অডিট লগে দেখতে পারবে না।
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={previewLoading}
                        onClick={handleEnterAdminPreview}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg disabled:opacity-60 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {previewLoading ? 'চালু হচ্ছে...' : 'এখনই অ্যাডমিন হিসেবে দেখুন'}
                      </button>
                      <button
                        type="button"
                        disabled={shadowLoading}
                        onClick={handleGenerateShadowAdmin}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-400 hover:bg-amber-100 rounded-lg disabled:opacity-60 whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {shadowLoading ? 'তৈরি হচ্ছে...' : 'গোপন টেস্ট আইডি তৈরি / রিসেট'}
                      </button>
                    </div>
                  </div>
                  {shadowCreds && (
                    <div className="p-3.5 bg-white border border-amber-300 rounded-lg space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">গোপন অ্যাডমিন টেস্ট লগইন তথ্য (শুধু এখন একবার দেখাচ্ছে)</span>
                        <button
                          type="button"
                          onClick={() => setShadowCreds(null)}
                          className="text-slate-500 hover:text-slate-900"
                          aria-label="বন্ধ করুন"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span>
                          ইউজারনেম: <strong className="font-mono">{shadowCreds.identifier}</strong>
                        </span>
                        <span>
                          পাসওয়ার্ড:{' '}
                          <strong className="font-mono px-2 py-0.5 bg-amber-50 border border-amber-200 rounded text-slate-900">
                            {shadowCreds.password}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            navigator.clipboard.writeText(
                              `ইউজারনেম: ${shadowCreds.identifier} | পাসওয়ার্ড: ${shadowCreds.password}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B5D38] text-white rounded font-semibold"
                        >
                          <Copy className="w-3 h-3" />
                          কপি করুন
                        </button>
                      </div>
                      <div className="text-[11px] text-amber-800">{shadowCreds.note}</div>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleCreateTeamUser} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">নতুন অ্যাডমিন / স্টাফ / ভিউয়ার যুক্ত করুন</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    প্রয়োজন অনুযায়ী অ্যাডমিন, স্টাফ বা ভিউয়ার অ্যাক্সেস তৈরি করুন এবং যেকোনো সময় পরিবর্তন বা বাদ দিন।
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="পূর্ণ নাম"
                    value={newTeamUser.fullName}
                    onChange={(e) => setNewTeamUser({ ...newTeamUser, fullName: e.target.value })}
                    className="px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="email"
                    placeholder="ইমেইল ঠিকানা"
                    value={newTeamUser.email}
                    onChange={(e) => setNewTeamUser({ ...newTeamUser, email: e.target.value })}
                    className="px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="ইউজারনেম"
                    value={newTeamUser.username}
                    onChange={(e) => setNewTeamUser({ ...newTeamUser, username: e.target.value })}
                    className="px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="মোবাইল নম্বর"
                    value={newTeamUser.phone}
                    onChange={(e) => setNewTeamUser({ ...newTeamUser, phone: e.target.value })}
                    className="px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  <div className="relative">
                    <input
                      type={showNewTeamPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                      value={newTeamUser.password}
                      onChange={(e) => setNewTeamUser({ ...newTeamUser, password: e.target.value })}
                      className="w-full px-3 py-2 pr-9 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewTeamPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                      aria-label={showNewTeamPw ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    >
                      {showNewTeamPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <select
                    value={newTeamUser.role}
                    onChange={(e) =>
                      setNewTeamUser({ ...newTeamUser, role: e.target.value as typeof newTeamUser.role })
                    }
                    className="px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="viewer">ভিউয়ার (শুধু দেখার অ্যাক্সেস — ভিউ-অনলি)</option>
                    <option value="staff">স্টাফ (কিস্তি ও গ্রাহক এন্ট্রি)</option>
                    <option value="admin">অ্যাডমিন (সম্পূর্ণ ব্যবস্থাপনা)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
                >
                  ইউজার তৈরি করুন
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">সিস্টেমের ব্যবহারকারী ও রোল নিয়ন্ত্রণ</h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {(
                        [
                          { id: 'team', label: `টিম ও উদ্যোক্তা (${toBanglaDigits(teamUsers.filter((u) => u.role !== 'member').length)})` },
                          { id: 'all', label: `সবাই (${toBanglaDigits(teamUsers.length)})` },
                          { id: 'member', label: `শুধু গ্রাহক (${toBanglaDigits(teamUsers.filter((u) => u.role === 'member').length)})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setTeamRoleFilter(f.id)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                            teamRoleFilter === f.id
                              ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {confirmBulkViewOnly ? (
                      <>
                        <span className="text-[11px] text-amber-900 font-medium">
                          নিজেকে বাদে অন্য অ্যাডমিন/স্টাফ সবাই ভিউ-অনলি হবে — নিশ্চিত?
                        </span>
                        <button
                          type="button"
                          disabled={bulkViewOnlyLoading}
                          onClick={handleSetOthersViewOnly}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg disabled:opacity-60"
                        >
                          {bulkViewOnlyLoading ? 'হচ্ছে...' : 'হ্যাঁ, ভিউ-অনলি করুন'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBulkViewOnly(false)}
                          className="px-2.5 py-1.5 text-xs bg-slate-100 text-slate-700 rounded-lg"
                        >
                          বাতিল
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmBulkViewOnly(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        অন্যদের ভিউ-অনলি করুন
                      </button>
                    )}
                  </div>
                </div>
                {teamRoleFilter === 'member' && (
                  <div className="px-5 py-3 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                    <span>
                      সদস্যদের ৬-সংখ্যার পিন তৈরি, রিসেট, আনলক, স্লিপ প্রিন্ট ও QR কার্ড <strong>সদস্য তালিকা</strong> অংশে আরও সহজে পাওয়া যাবে।
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('members')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg whitespace-nowrap"
                    >
                      সদস্য ও পিন ব্যবস্থাপনায় যান →
                    </button>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">নাম</th>
                        <th className="px-4 py-3">ইমেইল / ইউজারনেম</th>
                        <th className="px-4 py-3">পাসওয়ার্ড অবস্থা</th>
                        <th className="px-4 py-3">রোল পরিবর্তন</th>
                        <th className="px-4 py-3">অবস্থা</th>
                        <th className="px-4 py-3 text-right">ব্যবস্থা</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {teamUsers
                        .filter((u) => {
                          if (teamRoleFilter === 'team') return u.role !== 'member';
                          if (teamRoleFilter === 'member') return u.role === 'member';
                          return true;
                        })
                        .map((u) => {
                        const isSelf = u.id === authUser.id;
                        const isProtected = u.role === 'superadmin';
                        const isEditingRow = editingTeamUser?.id === u.id;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-semibold">
                              {isEditingRow ? (
                                <div className="space-y-1.5">
                                  <input
                                    type="text"
                                    value={editingTeamUser.fullName}
                                    onChange={(e) =>
                                      setEditingTeamUser({ ...editingTeamUser, fullName: e.target.value })
                                    }
                                    placeholder="পূর্ণ নাম"
                                    className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                                  />
                                  <div className="relative">
                                    <input
                                      type={showEditTeamPw ? 'text' : 'password'}
                                      value={editingTeamUser.password}
                                      onChange={(e) =>
                                        setEditingTeamUser({ ...editingTeamUser, password: e.target.value })
                                      }
                                      placeholder="নতুন পাসওয়ার্ড (ঐচ্ছিক)"
                                      className="w-full px-2 py-1 pr-7 text-xs bg-white border border-slate-300 rounded"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowEditTeamPw((v) => !v)}
                                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                                      aria-label={showEditTeamPw ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                                    >
                                      {showEditTeamPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <span className="inline-flex flex-wrap items-center gap-1.5">
                                  <span>{u.full_name}</span>
                                  {isSelf && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-[#0B5D38] border border-emerald-200 rounded">
                                      আপনি
                                    </span>
                                  )}
                                  {isSuperadmin && u.is_hidden === 1 && (
                                    <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-300 rounded">
                                      গোপন · শুধু আপনি দেখেন
                                    </span>
                                  )}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-600">
                              {u.email || u.username || u.phone}
                            </td>
                            <td className="px-4 py-3">
                              {u.has_password ? (
                                <div className="space-y-0.5">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-[#0B5D38] border border-emerald-200">
                                    সেট আছে
                                  </span>
                                  {u.pin_issued_at && (
                                    <div className="text-[10px] text-slate-500 leading-tight">
                                      {new Date(u.pin_issued_at).toLocaleDateString('bn-BD')}
                                      {u.pin_issued_by ? ` · ${u.pin_issued_by}` : ''}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  সেট হয়নি
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={u.role}
                                disabled={isProtected}
                                onChange={(e) => handleUpdateUserRole(u.id, e.target.value, u.is_active)}
                                className="px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded"
                              >
                                {isSuperadmin && isProtected && <option value="superadmin">সুপার অ্যাডমিন</option>}
                                <option value="admin">অ্যাডমিন (admin)</option>
                                <option value="staff">স্টাফ (staff)</option>
                                <option value="viewer">ভিউয়ার (ভিউ-অনলি)</option>
                                <option value="investor">বিনিয়োগকারী (investor)</option>
                                <option value="member">গ্রাহক (member)</option>
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                disabled={isProtected}
                                onClick={() => handleUpdateUserRole(u.id, u.role, u.is_active === 1 ? 0 : 1)}
                                className={`px-2.5 py-1 rounded text-xs font-semibold ${
                                  u.is_active === 1 ? 'bg-emerald-50 text-[#0B5D38]' : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {u.is_active === 1 ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                                {isEditingRow ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={(e) => handleSaveTeamUserEdit(e)}
                                      className="px-2.5 py-1 text-[11px] font-semibold bg-[#0B5D38] text-white rounded hover:bg-[#074227]"
                                    >
                                      সংরক্ষণ
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTeamUser(null);
                                        setShowEditTeamPw(false);
                                      }}
                                      className="px-2 py-1 text-[11px] bg-slate-100 text-slate-700 rounded"
                                    >
                                      বাতিল
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    {!isSelf && !isProtected && (u.role === 'admin' || u.role === 'staff') && (
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateUserRole(u.id, 'viewer', u.is_active)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded"
                                        title="শুধু দেখার অনুমতি দিন"
                                      >
                                        <Eye className="w-3 h-3" />
                                        ভিউ-অনলি
                                      </button>
                                    )}
                                    {!isProtected && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleResetTeamPassword(u.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded"
                                          title="নতুন অটো-পাসওয়ার্ড তৈরি করুন"
                                        >
                                          <KeyRound className="w-3 h-3" />
                                          অটো পাস দিন
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setShowEditTeamPw(false);
                                            setEditingTeamUser({
                                              id: u.id,
                                              fullName: u.full_name,
                                              password: '',
                                            });
                                          }}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                                        >
                                          <Edit3 className="w-3 h-3" />
                                          নাম/পাস এডিট
                                        </button>
                                      </>
                                    )}
                                    {!isSelf && !isProtected ? (
                                      confirmDeleteUserId === u.id ? (
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteTeamUser(u.id)}
                                            className="px-2.5 py-1 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                                          >
                                            নিশ্চিত মুছুন
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteUserId(null)}
                                            className="px-2 py-1 text-[11px] bg-slate-100 text-slate-700 rounded"
                                          >
                                            বাতিল
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteUserId(u.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          বাদ দিন
                                        </button>
                                      )
                                    ) : null}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Change Own Password */}
              <form onSubmit={handleChangeMyPassword} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">নিজের অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">বর্তমান পাসওয়ার্ড</label>
                    <input
                      type="password"
                      required
                      value={pwForm.currentPassword}
                      onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={pwForm.newPassword}
                      onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg h-[38px]"
                  >
                    পাসওয়ার্ড পরিবর্তন করুন
                  </button>
                </div>
                {pwMsg && <div className="text-xs font-medium text-[#0B5D38]">{pwMsg}</div>}
              </form>
            </div>
          )}

          {/* TAB 9: SUPERADMIN SQL & IT CONSOLE */}
          {activeTab === 'sql' && isSuperadmin && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Database className="w-4 h-4 text-[#0B5D38]" />
                    Supabase প্রজেক্ট সংযোগ
                  </div>
                  <div className="text-xs font-mono text-slate-800 break-all">{SUPABASE_URL || 'VITE_SUPABASE_URL সেট করা নেই'}</div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => setSupabaseCheck(await checkSupabaseConnectivity())}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] rounded-lg"
                    >
                      সংযোগ পরীক্ষা করুন
                    </button>
                    {supabaseCheck && (
                      <span className={`text-xs ${supabaseCheck.connected ? 'text-[#0B5D38]' : 'text-red-600'}`}>
                        {supabaseCheck.detail}
                      </span>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <div className="text-xs font-semibold text-slate-500">ডাটাবেজ ও সার্ভার</div>
                  <div className="text-xs font-semibold text-slate-800">
                    {itInfo?.dbEngine === 'postgres'
                      ? `Supabase PostgreSQL (সংযুক্ত${itInfo.postgresHost ? ` · ${itInfo.postgresHost}` : ''})`
                      : `SQLite লোকাল (${itInfo?.dbPath || 'data/surjodoy.db'})`}
                  </div>
                  {itInfo?.dbEngine !== 'postgres' && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 space-y-1">
                      <div>
                        <strong>কারণ ({itInfo?.postgresSourceVar || 'ENV'}):</strong>{' '}
                        {itInfo?.postgresConfigReason ||
                          'POSTGRES_URL / DATABASE_URL এখনো সঠিকভাবে সেট হয়নি।'}
                      </div>
                      <div>
                        Supabase Dashboard → Connect → <strong>Session Pooler</strong> URI কপি করে{' '}
                        <code>[YOUR-DATABASE-PASSWORD]</code> এর জায়গায় আসল পাসওয়ার্ড বসিয়ে দিন।
                      </div>
                    </div>
                  )}
                  <div className="text-xs font-mono text-slate-600">
                    Node: {itInfo?.nodeVersion} · {itInfo?.isVercel ? 'Vercel Serverless' : 'Standard Node'}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-500">পূর্ণাঙ্গ ডাটাবেজ ব্যাকআপ</div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      {lastBackupAt
                        ? `সর্বশেষ ব্যাকআপ: ${formatBanglaDateTime(lastBackupAt)}`
                        : 'এখনো এই ব্রাউজারে ব্যাকআপ নেওয়া হয়নি'}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 mt-1">
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-lg"
                    >
                      <Download className="w-4 h-4" />
                      JSON ব্যাকআপ ডাউনলোড
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCsvReport}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5 text-[#0B5D38]" />
                      সদস্য ও ঋণ CSV
                    </button>
                  </div>
                </div>
              </div>

              {/* SQL Query Explorer */}
              <form onSubmit={handleRunSql} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">সিস্টেম SQL এক্সপ্লোরার</h3>
                    <p className="text-xs text-slate-500">নিরাপদ রিড-অনলি SELECT / PRAGMA কোয়েরি চালান</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'SELECT member_no, name, phone, status FROM members',
                      'SELECT loan_code, principal_amount, paid_amount, paid_installments, total_installments FROM loans',
                      'SELECT investor_code, full_name, invested_amount, share_percent FROM investors',
                    ].map((preset, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSqlQuery(preset)}
                        className="px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 rounded text-slate-700"
                      >
                        প্রিসেট {toBanglaDigits(i + 1)}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={sqlQuery}
                  onChange={(e) => setSqlQuery(e.target.value)}
                  className="w-full p-3 text-xs font-mono bg-slate-900 text-emerald-300 rounded-lg border border-slate-700"
                />

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
                  >
                    কোয়েরি চালান
                  </button>
                  {sqlError && <span className="text-xs text-red-600 font-mono">{sqlError}</span>}
                </div>

                {sqlRows.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-80">
                    <table className="w-full text-xs text-left font-mono">
                      <thead className="bg-slate-100 text-slate-700 sticky top-0">
                        <tr>
                          {Object.keys(sqlRows[0]).map((col) => (
                            <th key={col} className="px-3 py-2 border-b border-slate-200">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sqlRows.map((r, i) => (
                          <tr key={i}>
                            {Object.values(r).map((val, j) => (
                              <td key={j} className="px-3 py-2 whitespace-nowrap">
                                {String(val ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </form>

              {/* Tables & Supabase DDL */}
              {itInfo && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">ডাটাবেজ টেবিলসমূহ</h4>
                    <div className="space-y-2 text-xs">
                      {itInfo.tables.map((t) => (
                        <div key={t.name} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                          <span className="font-mono font-semibold text-slate-800">{t.name}</span>
                          <span className="text-slate-500 tabular-nums">{toBanglaDigits(t.count)} সারি</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-slate-900">Supabase PostgreSQL Migration DDL</h4>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(itInfo.supabaseDdl)}
                        className="text-xs text-[#0B5D38] font-semibold hover:underline"
                      >
                        SQL কপি করুন
                      </button>
                    </div>
                    <pre className="p-3 bg-slate-900 text-slate-200 rounded-lg text-[11px] font-mono overflow-x-auto max-h-60">
                      {itInfo.supabaseDdl}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Add Member Modal (Minimizable with Sticky Header & Footer) */}
      {addMemberOpen && addMemberMinimized && (
        <div className="no-print fixed bottom-16 lg:bottom-5 right-3 sm:right-5 z-50 bg-white border border-[#0B5D38]/30 shadow-2xl rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 max-w-[calc(100vw-1.5rem)]">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#0B5D38] truncate">নতুন গ্রাহক নিবন্ধন (সংক্ষিপ্ত)</div>
            <div className="text-[10px] text-slate-500 truncate max-w-[160px]">
              {newMember.name.trim() || 'তথ্য সংরক্ষিত আছে — আবার খুলুন'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAddMemberMinimized(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg shrink-0"
            title="ফর্মটি আবার বড় করে খুলুন"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>খুলুন</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAddMemberOpen(false);
              setAddMemberMinimized(false);
            }}
            className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-lg shrink-0"
            title="ফর্মটি বন্ধ করুন"
            aria-label="বন্ধ করুন"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {addMemberOpen && !addMemberMinimized && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddMemberMinimized(true);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">নতুন গ্রাহক ও ঋণ নিবন্ধন</h3>
                <p className="text-[11px] text-slate-500 hidden sm:block">
                  সংক্ষিপ্ত (–) করলে তথ্য ঠিক রেখে ড্যাশবোর্ড দেখতে পারবেন
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAddMemberMinimized(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
                  title="মিনিমাইজ / সংক্ষিপ্ত করুন"
                  aria-label="সংক্ষিপ্ত করুন"
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">সংক্ষিপ্ত</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMemberOpen(false);
                    setAddMemberMinimized(false);
                  }}
                  className="p-1.5 text-red-700 hover:bg-red-100 bg-red-50/70 border border-red-200 rounded-lg transition-colors"
                  title="বন্ধ করুন (Close)"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <form onSubmit={handleCreateMember} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3 text-xs">
              <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <AvatarImg src={newMember.photoUrl} name={newMember.name || 'নতুন গ্রাহক'} sizeClass="w-14 h-14" />
                <div className="flex-1 space-y-1.5">
                  <div className="font-semibold text-slate-800">গ্রাহকের ছবি আপলোড (ঐচ্ছিক)</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer font-medium">
                      <Camera className="w-3.5 h-3.5 text-[#0B5D38]" />
                      ছবি নির্বাচন করুন
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const compressed = await compressImageToDataUrl(f);
                          setNewMember({ ...newMember, photoUrl: compressed });
                        }}
                      />
                    </label>
                    {newMember.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setNewMember({ ...newMember, photoUrl: '' })}
                        className="text-red-600 hover:underline"
                      >
                        মুছুন
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">সদস্য নং (খালি রাখলে অটো তৈরি)</label>
                  <input
                    type="text"
                    value={newMember.memberNo}
                    onChange={(e) => setNewMember({ ...newMember, memberNo: e.target.value })}
                    placeholder="যেমন: SMP-163"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">গ্রাহকের পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    value={newMember.name}
                    onChange={(e) => setNewMember({ ...newMember, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">পিতা / স্বামীর নাম</label>
                  <input
                    type="text"
                    value={newMember.fatherOrHusband}
                    onChange={(e) => setNewMember({ ...newMember, fatherOrHusband: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">মোবাইল নম্বর (ঐচ্ছিক · ১১ ডিজিট)</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={14}
                    value={newMember.phone}
                    onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">013–019 দিয়ে শুরু ১১ ডিজিটের সঠিক বাংলাদেশী নম্বর।</p>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">NID নম্বর</label>
                  <input
                    type="text"
                    value={newMember.nid}
                    onChange={(e) => setNewMember({ ...newMember, nid: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">পেশা</label>
                  <input
                    type="text"
                    value={newMember.occupation}
                    onChange={(e) => setNewMember({ ...newMember, occupation: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 mb-1">ঠিকানা</label>
                  <input
                    type="text"
                    value={newMember.address}
                    onChange={(e) => setNewMember({ ...newMember, address: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <span className="text-slate-700 font-medium">গ্রাহকের NID / কাগজপত্রের ছবি (ঐচ্ছিক)</span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer font-medium">
                      <Paperclip className="w-3.5 h-3.5 text-[#0B5D38]" />
                      {newMember.nidDocUrl ? 'NID কপি পরিবর্তন' : 'NID কপি যুক্ত করুন'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const compressed = await compressImageToDataUrl(f);
                          setNewMember({ ...newMember, nidDocUrl: compressed });
                        }}
                      />
                    </label>
                    {newMember.nidDocUrl && (
                      <button
                        type="button"
                        onClick={() => setNewMember({ ...newMember, nidDocUrl: '' })}
                        className="text-red-600 hover:underline"
                      >
                        মুছুন
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="font-semibold text-slate-800">
                  প্রাথমিক ঋণ ও জামিনদারের তথ্য (নিয়ম: প্রতিটি ঋণ ১২ মাসের কিস্তিতে; ০ দিলে শুধু সদস্য তৈরি হবে)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">আসল টাকা</label>
                    <input
                      type="number"
                      value={newMember.principalAmount}
                      onChange={(e) => setNewMember({ ...newMember, principalAmount: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">সার্ভিস চার্জ (%)</label>
                    <input
                      type="number"
                      value={newMember.interestRate}
                      onChange={(e) => setNewMember({ ...newMember, interestRate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">কিস্তি সংখ্যা (১২ মাস)</label>
                    <input
                      type="number"
                      min={1}
                      value={newMember.totalInstallments}
                      onChange={(e) => setNewMember({ ...newMember, totalInstallments: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">কিস্তির ধরন</label>
                    <select
                      value={newMember.frequency}
                      onChange={(e) => setNewMember({ ...newMember, frequency: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="monthly">মাসিক (১২ মাস)</option>
                      <option value="weekly">সাপ্তাহিক</option>
                      <option value="daily">দৈনিক</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">
                      কিস্তি অপারেটর (মাঠ তত্ত্বাবধায়ক){Number(newMember.principalAmount) > 0 ? ' *' : ''}
                    </label>
                    <OperatorSelect
                      value={newMember.operatorName}
                      onChange={(val) => setNewMember({ ...newMember, operatorName: val })}
                      options={dropdownOperators}
                      required={Number(newMember.principalAmount) > 0}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">ঋণের উদ্দেশ্য</label>
                    <input
                      type="text"
                      value={newMember.purpose}
                      onChange={(e) => setNewMember({ ...newMember, purpose: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">জামিনদারের নাম</label>
                    <input
                      type="text"
                      value={newMember.guarantorName}
                      onChange={(e) => setNewMember({ ...newMember, guarantorName: e.target.value })}
                      placeholder="গ্যারান্টার / জামিনদার"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">জামিনদারের মোবাইল</label>
                    <input
                      type="text"
                      value={newMember.guarantorPhone}
                      onChange={(e) => setNewMember({ ...newMember, guarantorPhone: e.target.value })}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">জামিনদারের NID</label>
                    <input
                      type="text"
                      value={newMember.guarantorNid}
                      onChange={(e) => setNewMember({ ...newMember, guarantorNid: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">গ্রাহকের সাথে সম্পর্ক</label>
                    <input
                      type="text"
                      value={newMember.guarantorRelation}
                      onChange={(e) => setNewMember({ ...newMember, guarantorRelation: e.target.value })}
                      placeholder="যেমন: ভাই, স্বামী, প্রতিবেশী"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <span className="text-slate-700 font-medium">ঋণ চুক্তিপত্র / স্ট্যাম্প নথির ছবি</span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer font-medium">
                      <Paperclip className="w-3.5 h-3.5 text-[#0B5D38]" />
                      {newMember.documentUrl ? 'চুক্তিপত্র পরিবর্তন' : 'চুক্তিপত্র যুক্ত করুন'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const compressed = await compressImageToDataUrl(f);
                          setNewMember({ ...newMember, documentUrl: compressed });
                        }}
                      />
                    </label>
                    {newMember.documentUrl && (
                      <button
                        type="button"
                        onClick={() => setNewMember({ ...newMember, documentUrl: '' })}
                        className="text-red-600 hover:underline"
                      >
                        মুছুন
                      </button>
                    )}
                  </div>
                </div>
                {Number(newMember.principalAmount) > 0 && Number(newMember.totalInstallments) > 0 && (() => {
                  const p = Number(newMember.principalAmount);
                  const r = Number(newMember.interestRate || 0);
                  const n = Math.max(1, Number(newMember.totalInstallments));
                  const total = Math.round(p * (1 + r / 100));
                  const per = Math.round(total / n);
                  return (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-[#0B5D38] font-mono tabular-nums space-y-1">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span>মোট প্রদেয়: {formatBDT(total)}</span>
                        <span>
                          প্রতি কিস্তি ({toBanglaDigits(n)}টি): <strong>{formatBDT(per)}</strong>
                        </span>
                      </div>
                      {overview && (() => {
                        const cur = overview.summary.currentBalance || 0;
                        const after = cur - p;
                        return (
                          <div className="pt-1 border-t border-emerald-200/70 flex flex-wrap justify-between gap-2 text-slate-700">
                            <span>হাতে নগদ প্রভাব:</span>
                            <span>
                              {cur < 0 ? '-' : ''}
                              {formatBDT(Math.abs(cur))} →{' '}
                              <strong className={after < 0 ? 'text-red-700' : 'text-[#0B5D38]'}>
                                {after < 0 ? '-' : ''}
                                {formatBDT(Math.abs(after))}
                              </strong>
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}
              </div>

              {modalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {modalError}
                </div>
              )}

              </div>

              <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAddMemberOpen(false);
                    setAddMemberMinimized(false);
                  }}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg shrink-0"
                >
                  বাতিল করুন
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="flex-1 sm:flex-initial sm:min-w-[180px] py-2.5 px-4 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                >
                  {submittingAction ? 'সংরক্ষণ হচ্ছে...' : 'গ্রাহক সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collect Installment Modal */}
      {collectTarget && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCollectTarget(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">কিস্তি আদায় এন্ট্রি</h3>
                <p className="text-xs text-slate-500 truncate">
                  {collectTarget.member.name} ({collectTarget.member.member_no}) · {collectTarget.loan.loan_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCollectInstallment} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block text-slate-700 font-medium mb-1">আদায়কৃত টাকা (৳)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">মাধ্যম</label>
                  <select
                    value={collectMethod}
                    onChange={(e) => setCollectMethod(e.target.value as typeof collectMethod)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="cash">নগদ ক্যাশ (Cash)</option>
                    <option value="bkash">বিকাশ</option>
                    <option value="nagad">নগদ (Nagad)</option>
                    <option value="rocket">রকেট</option>
                    <option value="bank">ব্যাংক</option>
                    <option value="bangla_qr">বাংলা QR</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">TrxID (যদি থাকে)</label>
                  <input
                    type="text"
                    value={collectTrxId}
                    onChange={(e) => setCollectTrxId(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-700 font-medium mb-1">মন্তব্য</label>
                <input
                  type="text"
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  placeholder="নিয়মিত কিস্তি"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              {modalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCollectTarget(null)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="flex-1 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                >
                  {submittingAction ? 'জমা হচ্ছে...' : 'কিস্তি জমা ও রসিদ প্রিন্ট'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Loan Modal */}
      {issueLoanMember && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIssueLoanMember(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">নতুন ঋণ ইস্যু — {issueLoanMember.name}</h3>
                <p className="text-[11px] text-slate-500">নিয়ম অনুযায়ী ১২ মাসের মাসিক কিস্তি নির্ধারিত</p>
              </div>
              <button
                type="button"
                onClick={() => setIssueLoanMember(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleIssueLoan} className="p-4 sm:p-5 space-y-3 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">মূল ঋণ (৳)</label>
                  <input
                    type="number"
                    required
                    value={newLoanForm.principalAmount}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, principalAmount: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">সার্ভিস চার্জ (%)</label>
                  <input
                    type="number"
                    required
                    value={newLoanForm.interestRate}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, interestRate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">মোট কিস্তি সংখ্যা (১২ মাস)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={newLoanForm.totalInstallments}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, totalInstallments: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">কিস্তির ধরন</label>
                  <select
                    value={newLoanForm.frequency}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, frequency: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="monthly">মাসিক (১২ মাস)</option>
                    <option value="weekly">সাপ্তাহিক</option>
                    <option value="daily">দৈনিক</option>
                  </select>
                </div>
              </div>
              {Number(newLoanForm.principalAmount) > 0 && Number(newLoanForm.totalInstallments) > 0 && (() => {
                const p = Number(newLoanForm.principalAmount);
                const r = Number(newLoanForm.interestRate || 0);
                const n = Math.max(1, Number(newLoanForm.totalInstallments));
                const total = Math.round(p * (1 + r / 100));
                const per = Math.round(total / n);
                return (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-[#0B5D38] font-mono tabular-nums space-y-1">
                    <div className="flex justify-between">
                      <span>মোট প্রদেয়: {formatBDT(total)}</span>
                      <span>
                        প্রতি কিস্তি: <strong>{formatBDT(per)}</strong>
                      </span>
                    </div>
                    {overview && (() => {
                      const cur = overview.summary.currentBalance || 0;
                      const after = cur - p;
                      return (
                        <div className="pt-1 border-t border-emerald-200/70 flex justify-between text-slate-700">
                          <span>হাতে নগদ প্রভাব:</span>
                          <span>
                            {cur < 0 ? '-' : ''}
                            {formatBDT(Math.abs(cur))} →{' '}
                            <strong className={after < 0 ? 'text-red-700' : 'text-[#0B5D38]'}>
                              {after < 0 ? '-' : ''}
                              {formatBDT(Math.abs(after))}
                            </strong>
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">কিস্তি অপারেটর *</label>
                  <OperatorSelect
                    value={newLoanForm.operatorName}
                    onChange={(val) => setNewLoanForm({ ...newLoanForm, operatorName: val })}
                    options={dropdownOperators}
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">ঋণের উদ্দেশ্য</label>
                  <input
                    type="text"
                    value={newLoanForm.purpose}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, purpose: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">জামিনদারের নাম</label>
                  <input
                    type="text"
                    value={newLoanForm.guarantorName}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, guarantorName: e.target.value })}
                    placeholder="জামিনদার / গ্যারান্টার"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">জামিনদারের মোবাইল</label>
                  <input
                    type="text"
                    value={newLoanForm.guarantorPhone}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, guarantorPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">জামিনদারের NID</label>
                  <input
                    type="text"
                    value={newLoanForm.guarantorNid}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, guarantorNid: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">সম্পর্ক</label>
                  <input
                    type="text"
                    value={newLoanForm.guarantorRelation}
                    onChange={(e) => setNewLoanForm({ ...newLoanForm, guarantorRelation: e.target.value })}
                    placeholder="ভাই, স্বামী, প্রতিবেশী..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-slate-700 font-medium">ঋণ চুক্তিপত্র / নথির ছবি</span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer font-medium">
                    <Paperclip className="w-3.5 h-3.5 text-[#0B5D38]" />
                    {newLoanForm.documentUrl ? 'নথি পরিবর্তন' : 'নথি যুক্ত করুন'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const compressed = await compressImageToDataUrl(f);
                        setNewLoanForm({ ...newLoanForm, documentUrl: compressed });
                      }}
                    />
                  </label>
                  {newLoanForm.documentUrl && (
                    <button
                      type="button"
                      onClick={() => setNewLoanForm({ ...newLoanForm, documentUrl: '' })}
                      className="text-red-600 hover:underline"
                    >
                      মুছুন
                    </button>
                  )}
                </div>
              </div>
              {modalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIssueLoanMember(null)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="flex-1 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-lg disabled:opacity-60"
                >
                  {submittingAction ? 'অনুমোদন হচ্ছে...' : 'ঋণ অনুমোদন করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Investor Modal */}
      {addInvestorOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddInvestorOpen(false);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-base font-bold text-slate-900">নতুন বিনিয়োগকারী প্রোফাইল</h3>
              <button
                type="button"
                onClick={() => setAddInvestorOpen(false)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInvestor} className="flex flex-col flex-1 min-h-0">
              <div className="p-4 sm:p-5 space-y-3 text-xs overflow-y-auto flex-1">
              <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <AvatarImg src={newInv.photoUrl} name={newInv.fullName || 'বিনিয়োগকারী'} sizeClass="w-12 h-12" />
                <div className="flex-1 space-y-1">
                  <div className="font-semibold text-slate-800">প্রোফাইল ছবি (ঐচ্ছিক)</div>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#0B5D38]" />
                    ছবি আপলোড
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const compressed = await compressImageToDataUrl(f);
                        setNewInv({ ...newInv, photoUrl: compressed });
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">পূর্ণ নাম *</label>
                <input
                  type="text"
                  required
                  value={newInv.fullName}
                  onChange={(e) => setNewInv({ ...newInv, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">মোবাইল</label>
                  <input
                    type="text"
                    value={newInv.phone}
                    onChange={(e) => setNewInv({ ...newInv, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">ইমেইল</label>
                  <input
                    type="email"
                    value={newInv.email}
                    onChange={(e) => setNewInv({ ...newInv, email: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">ইউজারনেম (খালি রাখলে অটো)</label>
                  <input
                    type="text"
                    value={newInv.username}
                    onChange={(e) => setNewInv({ ...newInv, username: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">পাসওয়ার্ড (খালি রাখলে অটো)</label>
                  <input
                    type="text"
                    value={newInv.password}
                    onChange={(e) => setNewInv({ ...newInv, password: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">বিনিয়োগ মূলধন (৳)</label>
                  <input
                    type="number"
                    required
                    value={newInv.investedAmount}
                    onChange={(e) => setNewInv({ ...newInv, investedAmount: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">শেয়ার (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={newInv.sharePercent}
                    onChange={(e) => setNewInv({ ...newInv, sharePercent: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              {modalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {modalError}
                </div>
              )}
              </div>
              <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAddInvestorOpen(false)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg shrink-0"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="flex-1 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                >
                  {submittingAction ? 'তৈরি হচ্ছে...' : 'বিনিয়োগকারী তৈরি করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Investor Profile & Photo Modal */}
      {editInvestorTarget && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditInvestorTarget(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                বিনিয়োগকারী প্রোফাইল এডিট — {editInvestorTarget.investor_code}
              </h3>
              <button
                type="button"
                onClick={() => setEditInvestorTarget(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveInvestorProfile} className="flex flex-col flex-1 min-h-0">
              <div className="p-4 sm:p-5 space-y-3 text-xs overflow-y-auto flex-1">
              <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <AvatarImg src={editInvForm.photoUrl} name={editInvForm.fullName} sizeClass="w-14 h-14" />
                <div className="flex-1 space-y-1.5">
                  <div className="font-semibold text-slate-800">প্রোফাইল ছবি পরিবর্তন</div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#0B5D38]" />
                    নতুন ছবি আপলোড
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const compressed = await compressImageToDataUrl(f);
                        setEditInvForm({ ...editInvForm, photoUrl: compressed });
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">পূর্ণ নাম *</label>
                <input
                  type="text"
                  required
                  value={editInvForm.fullName}
                  onChange={(e) => setEditInvForm({ ...editInvForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">পিতার নাম</label>
                  <input
                    type="text"
                    value={editInvForm.fatherName}
                    onChange={(e) => setEditInvForm({ ...editInvForm, fatherName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">NID নম্বর</label>
                  <input
                    type="text"
                    value={editInvForm.nid}
                    onChange={(e) => setEditInvForm({ ...editInvForm, nid: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">মোবাইল</label>
                  <input
                    type="text"
                    value={editInvForm.phone}
                    onChange={(e) => setEditInvForm({ ...editInvForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">ইমেইল</label>
                  <input
                    type="email"
                    value={editInvForm.email}
                    onChange={(e) => setEditInvForm({ ...editInvForm, email: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              {modalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {modalError}
                </div>
              )}
              </div>
              <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditInvestorTarget(null)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg shrink-0"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="flex-1 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                >
                  {submittingAction ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Investor Transaction Modal */}
      {invTxTarget && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInvTxTarget(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-base font-bold text-slate-900 truncate">লেনদেন এন্ট্রি — {invTxTarget.full_name}</h3>
              <button
                type="button"
                onClick={() => setInvTxTarget(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleInvestorTx} className="flex flex-col flex-1 min-h-0">
              <div className="p-4 sm:p-5 space-y-3 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block text-slate-600 mb-1">ধরন</label>
                <select
                  value={invTxForm.txType}
                  onChange={(e) => setInvTxForm({ ...invTxForm, txType: e.target.value as typeof invTxForm.txType })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="savings">মাসিক সঞ্চয় জমা</option>
                  <option value="deposit">নতুন মূলধন জমা</option>
                  <option value="profit">লভ্যাংশ বণ্টন</option>
                  <option value="withdrawal">লভ্যাংশ উত্তোলন</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">পরিমাণ (৳)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={invTxForm.amount}
                  onChange={(e) => setInvTxForm({ ...invTxForm, amount: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">বিবরণ</label>
                <input
                  type="text"
                  value={invTxForm.note}
                  onChange={(e) => setInvTxForm({ ...invTxForm, note: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              {modalError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {modalError}
                </div>
              )}
              </div>
              <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setInvTxTarget(null)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg shrink-0"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="flex-1 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                >
                  {submittingAction ? 'যুক্ত হচ্ছে...' : 'হিসাবে যুক্ত করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rich Clickable Customer Profile, Loan History & Repeat Loan Modal */}
      {detailMember && (() => {
        const memberLoans = detailMember.loans || [];
        const allInsts = detailMember.recentInstallments || [];
        const userType = getMemberUserType(detailMember);
        const lifetimePrincipal = memberLoans.reduce((s, l) => s + Number(l.principal_amount || 0), 0);
        const lifetimePayable = memberLoans.reduce((s, l) => s + Number(l.total_payable || 0), 0);
        const lifetimePaid = memberLoans.reduce((s, l) => s + Number(l.paid_amount || 0), 0);
        const lifetimeDue = Math.max(0, lifetimePayable - lifetimePaid);
        const primaryLoan = memberLoans.find((l) => l.status !== 'closed') || memberLoans[0];
        const filteredInsts =
          profileLoanFilter === 'all'
            ? allInsts
            : allInsts.filter((ins) => ins.loan_id === profileLoanFilter);
        const callableDetailPhone = getCallableBdPhone(detailMember.phone);
        const detailWaUrl = formatWhatsAppUrl(
          callableDetailPhone,
          `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প: প্রিয় ${detailMember.name} (${detailMember.member_no}), আপনার বর্তমান বকেয়া ${formatBDT(lifetimeDue)}। নিয়মিত কিস্তি পরিশোধের জন্য ধন্যবাদ।`
        );

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailMember(null);
            }}
          >
            <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-3xl overflow-hidden shadow-2xl max-h-[92dvh] flex flex-col">
              {/* Profile Header */}
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-start justify-between gap-3 shrink-0">
                <div className="flex items-start gap-3.5">
                  <div className="relative shrink-0">
                    <AvatarImg src={detailMember.photo_url} name={detailMember.name} sizeClass="w-14 h-14" />
                    {canMutate && (
                      <label
                        title="গ্রাহকের ছবি আপলোড/পরিবর্তন করুন"
                        className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#0B5D38] text-white flex items-center justify-center border-2 border-white shadow-xs cursor-pointer hover:bg-[#074227]"
                      >
                        <Camera className="w-3 h-3" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleQuickMemberPhotoUpload(detailMember.id, e.target.files?.[0])}
                        />
                      </label>
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{detailMember.name}</h3>
                      <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${userType.toneClass}`}>
                        {userType.label}
                      </span>
                      <PaidDueSeal
                        status={lifetimeDue <= 0 ? 'paid' : lifetimePaid > 0 ? 'partial' : 'due'}
                        dueAmount={lifetimeDue}
                        compact
                      />
                    </div>
                    <p className="text-xs text-slate-600 font-mono mt-0.5">
                      {detailMember.member_no} · {callableDetailPhone ? toBanglaDigits(callableDetailPhone) : 'নম্বর নেই'}
                      {detailMember.address ? ` · ${detailMember.address}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 font-sans">
                      {detailMember.father_or_husband ? `পিতা/স্বামী: ${detailMember.father_or_husband} · ` : ''}
                      {detailMember.occupation ? `পেশা: ${detailMember.occupation} · ` : ''}
                      {detailMember.nid ? `NID: ${toBanglaDigits(detailMember.nid)} · ` : ''}
                      যোগদান: {formatBanglaDate(detailMember.joined_at)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {callableDetailPhone ? (
                    <>
                      <a
                        href={`tel:${callableDetailPhone}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#0B5D38]" />
                        কল
                      </a>
                      <a
                        href={detailWaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    </>
                  ) : (
                    <>
                      <span
                        title="মোবাইল নম্বর যুক্ত নেই — নিচে এডিট করে ১১ ডিজিটের নম্বর যোগ করুন"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        নম্বর নেই
                      </span>
                      <span
                        title="মোবাইল নম্বর যুক্ত নেই — নিচে এডিট করে ১১ ডিজিটের নম্বর যোগ করুন"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg cursor-not-allowed"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </span>
                    </>
                  )}
                  {(() => {
                    const headerClosedLoan = memberLoans.find((l) => l.status === 'closed');
                    return headerClosedLoan ? (
                      <button
                        type="button"
                        onClick={() => setNocTarget({ member: detailMember, loan: headerClosedLoan })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg shadow-xs whitespace-nowrap"
                        title="ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC) দেখুন ও প্রিন্ট করুন"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        NOC সনদ
                      </button>
                    ) : null;
                  })()}
                  {detailMember.nid_doc_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setDocPreview({
                          title: `${detailMember.name} (${detailMember.member_no}) — NID কপি`,
                          url: detailMember.nid_doc_url || '',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-[#0B5D38]" />
                      NID কপি
                    </button>
                  )}
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => handleResetMemberCreds(detailMember)}
                      disabled={pinBusyId === detailMember.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-60"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {detailMember.hasPin ? 'পিন রিসেট' : 'পিন তৈরি'}
                    </button>
                  )}
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => setEditingMemberProfile((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {editingMemberProfile ? 'বাতিল' : 'তথ্য ও ছবি এডিট'}
                    </button>
                  )}
                  {isAdminAccess && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMemberTarget(detailMember)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 mr-2"
                      title="গ্রাহক ও তার সকল ঋণ সম্পূর্ণ মুছে সিরিয়াল নম্বর খালি করুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      গ্রাহক মুছুন
                    </button>
                  )}
                  <div className="pl-3 ml-2 border-l border-slate-200 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailMember(null)}
                      className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 bg-white border border-slate-300 rounded-lg shrink-0"
                      aria-label="বন্ধ করুন"
                      title="প্রোফাইল বন্ধ করুন"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-5 overflow-y-auto space-y-5 text-xs">
                {profileActionMsg && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-[#0B5D38] font-semibold rounded-lg">
                    {profileActionMsg}
                  </div>
                )}

                {/* Compact Per-Member Portal PIN Status Card */}
                <div
                  className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                    detailMember.pinLockedUntil
                      ? 'bg-red-50/80 border-red-200'
                      : detailMember.hasPin
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
                      <span className="inline-flex items-center gap-1">
                        {detailMember.pinLockedUntil ? (
                          <Lock className="w-3.5 h-3.5 text-red-600" />
                        ) : (
                          <KeyRound className="w-3.5 h-3.5 text-[#0B5D38]" />
                        )}
                        সদস্য পোর্টাল লগইন পিন
                      </span>
                      {detailMember.pinLockedUntil ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-100 text-red-700 border border-red-300 rounded">
                          সাময়িকভাবে লক করা
                        </span>
                      ) : detailMember.hasPin ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-100 text-[#0B5D38] border border-emerald-300 rounded">
                          সক্রিয়
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 border border-slate-300 rounded">
                          এখনো তৈরি হয়নি
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {detailMember.pinLockedUntil ? (
                        <>
                          ৫ বার ভুল পিন দেওয়ার কারণে লক হয়েছে। আগের পিন ঠিক রেখেই এক ক্লিকে লক খুলতে পারবেন।
                        </>
                      ) : detailMember.hasPin ? (
                        <>
                          {detailMember.pinIssuedAt
                            ? `সর্বশেষ ইস্যু: ${formatBanglaDateTime(detailMember.pinIssuedAt)}`
                            : 'পিন চালু আছে'}
                          {detailMember.pinIssuedBy ? ` · প্রদানকারী: ${detailMember.pinIssuedBy}` : ''}
                          {' · '}নিরাপত্তার কারণে পুরোনো পিন পড়ার সুযোগ নেই; ভুলে গেলে শুধু এই সদস্যের জন্যই নতুন পিন দিন।
                        </>
                      ) : (
                        <>এই সদস্যের এখনো পোর্টাল লগইন পিন তৈরি হয়নি। &quot;নতুন ৬ সংখ্যার পিন&quot; বাটনে ক্লিক করে সাথে সাথে তৈরি করুন।</>
                      )}
                    </div>
                  </div>
                  {canMutate && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {detailMember.pinLockedUntil && (
                        <button
                          type="button"
                          onClick={() => handleUnlockMemberLogin(detailMember)}
                          disabled={pinBusyId === detailMember.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          লক খুলুন
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleResetMemberCreds(detailMember)}
                        disabled={pinBusyId === detailMember.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-50 rounded-lg disabled:opacity-60"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {pinBusyId === detailMember.id
                          ? 'তৈরি হচ্ছে...'
                          : detailMember.hasPin
                          ? 'নতুন পিন দিন'
                          : 'নতুন ৬ সংখ্যার পিন'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Compact Scannable Member QR Card */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <QrCodeImg
                      value={`${window.location.origin}/admin?qr=${encodeURIComponent(detailMember.member_no)}`}
                      size={60}
                      className="border border-slate-200 p-1 shrink-0"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-slate-900">সদস্য QR কার্ড ({detailMember.member_no})</div>
                      <div className="text-[11px] text-slate-600">
                        ফোন দিয়ে স্ক্যান করলেই সরাসরি এই সদস্যের প্রোফাইল ও দ্রুত কিস্তি আদায়ের ফর্ম খুলে যাবে।
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadMemberQrPng({
                        memberNo: detailMember.member_no,
                        name: detailMember.name,
                        phone: detailMember.phone,
                        qrValue: `${window.location.origin}/admin?qr=${encodeURIComponent(detailMember.member_no)}`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#0B5D38] bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    QR কার্ড ডাউনলোড
                  </button>
                </div>

                {memberCredReveal && (
                  <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5 text-xs text-amber-950">
                        <div className="font-bold">নতুন পিন তৈরি হয়েছে — এখনই সদস্যকে পাঠান বা স্লিপ প্রিন্ট করুন</div>
                        <div className="font-mono">
                          ইউজার আইডি: <strong>{memberCredReveal.memberNo}</strong> অথবা মোবাইল:{' '}
                          <strong>{memberCredReveal.phone}</strong> · ৬ সংখ্যার পিন:{' '}
                          <strong className="text-base tracking-wider bg-white px-2 py-0.5 rounded border border-amber-300">
                            {memberCredReveal.password}
                          </strong>
                        </div>
                        <div className="text-[11px] text-amber-800">
                          এই উইন্ডো বন্ধ হলে নিরাপত্তার কারণে পিনটি আর দেখা যাবে না। পরপর ৫ বার ভুল দিলে ১৫ মিনিট লক থাকবে।
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const shareMsg = `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — সদস্য লগইন তথ্য\nনাম: ${memberCredReveal.name}\nইউজার আইডি: ${memberCredReveal.memberNo}\nমোবাইল: ${memberCredReveal.phone}\n৬ সংখ্যার পিন: ${memberCredReveal.password}\n(গোপনীয় — কারো সাথে শেয়ার করবেন না)`;
                          navigator.clipboard.writeText(shareMsg);
                          setPinCopied(true);
                          setTimeout(() => setPinCopied(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-amber-300 rounded-md text-amber-900 font-semibold hover:bg-amber-100"
                      >
                        {pinCopied ? <Check className="w-3.5 h-3.5 text-[#0B5D38]" /> : <Copy className="w-3.5 h-3.5" />}
                        {pinCopied ? 'কপি হয়েছে' : 'কপি করুন'}
                      </button>
                      {(() => {
                        const pinWaUrl = formatWhatsAppUrl(
                          memberCredReveal.phone,
                          `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প\nপ্রিয় ${memberCredReveal.name},\nআপনার সদস্য পোর্টাল লগইন তথ্য:\nআইডি: ${memberCredReveal.memberNo}\nমোবাইল: ${memberCredReveal.phone}\n৬ সংখ্যার পিন: ${memberCredReveal.password}\n(নিরাপত্তার জন্য পিনটি গোপন রাখুন।)`
                        );
                        return pinWaUrl ? (
                          <a
                            href={pinWaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0B5D38] text-white rounded-md font-semibold hover:bg-[#074227]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp এ পাঠান
                          </a>
                        ) : (
                          <span
                            title="মোবাইল নম্বর যুক্ত নেই"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 border border-slate-200 text-slate-400 rounded-md font-semibold cursor-not-allowed"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp (নম্বর নেই)
                          </span>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => {
                          setBulkPinError('');
                          setBulkPinResult({
                            mode: 'single',
                            generatedCount: 1,
                            skippedExistingCount: 0,
                            skippedConflictCount: 0,
                            slips: [
                              {
                                memberId: memberCredReveal.memberId,
                                memberNo: memberCredReveal.memberNo,
                                name: memberCredReveal.name,
                                phone: memberCredReveal.phone,
                                address: memberCredReveal.address,
                                operatorName: memberCredReveal.operatorName,
                                pin: memberCredReveal.password,
                              },
                            ],
                          });
                          setBulkPinModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 text-white rounded-md font-semibold hover:bg-slate-800"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        একক স্লিপ প্রিন্ট
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Member Profile Editor */}
                {editingMemberProfile && (
                  <form
                    onSubmit={handleSaveMemberProfile}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-slate-900">গ্রাহকের প্রোফাইল ও ছবি হালনাগাদ</div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer font-semibold">
                        <Camera className="w-3.5 h-3.5 text-[#0B5D38]" />
                        ছবি আপলোড
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const compressed = await compressImageToDataUrl(f);
                            setEditMemberForm({ ...editMemberForm, photoUrl: compressed });
                          }}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-slate-600 mb-1">সদস্য আইডি (Member ID) *</label>
                        <input
                          type="text"
                          required
                          value={editMemberForm.memberNo}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, memberNo: e.target.value })}
                          placeholder="SMP-01"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono font-semibold text-[#0B5D38]"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">পূর্ণ নাম *</label>
                        <input
                          type="text"
                          required
                          value={editMemberForm.name}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, name: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">পিতা / স্বামী</label>
                        <input
                          type="text"
                          value={editMemberForm.fatherOrHusband}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, fatherOrHusband: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">মোবাইল (ঐচ্ছিক · ১১ ডিজিট)</label>
                        <input
                          type="tel"
                          inputMode="tel"
                          maxLength={14}
                          placeholder="017XXXXXXXX"
                          value={editMemberForm.phone}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, phone: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                        />
                        <p className="text-[10px] text-slate-500 mt-0.5">013–019 সঠিক ১১ ডিজিট</p>
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">ইমেইল</label>
                        <input
                          type="email"
                          value={editMemberForm.email}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, email: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">এলাকা / ঠিকানা</label>
                        <input
                          type="text"
                          value={editMemberForm.address}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, address: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">পেশা</label>
                        <input
                          type="text"
                          value={editMemberForm.occupation}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, occupation: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 mb-1">NID নম্বর</label>
                        <input
                          type="text"
                          value={editMemberForm.nid}
                          onChange={(e) => setEditMemberForm({ ...editMemberForm, nid: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={editMemberForm.syncLoanCode}
                            onChange={(e) =>
                              setEditMemberForm({ ...editMemberForm, syncLoanCode: e.target.checked })
                            }
                            className="rounded border-slate-300 text-[#0B5D38]"
                          />
                          <span>আইডি বদলালে প্রথম ঋণ কোডও আপডেট করুন</span>
                        </label>
                      </div>
                      {editMemberForm.operatorLoanId > 0 && (
                        <div className="sm:col-span-3">
                          <label className="block text-slate-600 mb-1">
                            কিস্তি অপারেটর পরিবর্তন করুন (চলমান/সর্বশেষ ঋণের জন্য)
                          </label>
                          <OperatorSelect
                            value={editMemberForm.operatorName}
                            onChange={(val) => setEditMemberForm({ ...editMemberForm, operatorName: val })}
                            options={dropdownOperators}
                            allowClear
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                      )}
                      <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 p-2 bg-white border border-slate-200 rounded-lg">
                        <span className="text-slate-700 font-medium">গ্রাহকের NID / কাগজপত্রের ছবি</span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded cursor-pointer font-medium">
                            <Paperclip className="w-3.5 h-3.5 text-[#0B5D38]" />
                            {editMemberForm.nidDocUrl ? 'NID কপি পরিবর্তন' : 'NID কপি আপলোড'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                const compressed = await compressImageToDataUrl(f);
                                setEditMemberForm({ ...editMemberForm, nidDocUrl: compressed });
                              }}
                            />
                          </label>
                          {editMemberForm.nidDocUrl && (
                            <button
                              type="button"
                              onClick={() => setEditMemberForm({ ...editMemberForm, nidDocUrl: '' })}
                              className="text-red-600 hover:underline"
                            >
                              মুছুন
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#0B5D38] text-white font-semibold rounded-lg hover:bg-[#074227]"
                    >
                      <Save className="w-3.5 h-3.5" />
                      তথ্য সংরক্ষণ করুন
                    </button>
                  </form>
                )}

                {/* Lifetime Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="text-[11px] text-slate-500">সর্বমোট ঋণ ইতিহাস</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {toBanglaDigits(memberLoans.length)}টি ঋণ
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="text-[11px] text-slate-500">সর্বমোট গৃহীত আসল</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {formatBDT(lifetimePrincipal)}
                    </div>
                  </div>
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                    <div className="text-[11px] text-emerald-800">সর্বমোট পরিশোধিত</div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#0B5D38] mt-1">
                      {formatBDT(lifetimePaid)}
                    </div>
                  </div>
                  <div className="p-3 bg-orange-50/70 border border-orange-200 rounded-xl">
                    <div className="text-[11px] text-orange-800">বর্তমান মোট বকেয়া</div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#F58220] mt-1">
                      {formatBDT(lifetimeDue)}
                    </div>
                  </div>
                </div>

                {/* Quick Profile Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-[#0B5D38]" />
                    ঋণের ইতিহাস ও ট্র্যাকিং ({toBanglaDigits(memberLoans.length)}টি)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canMutate && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalError('');
                          setIssueLoanMember(detailMember);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#F58220] hover:bg-orange-600 rounded-lg"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        পুনরায় নতুন ঋণ দিন
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPrintData({
                          member: detailMember,
                          loan: primaryLoan,
                          allLoans: memberLoans,
                          installment: allInsts[0],
                          allInstallments: allInsts,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      পূর্ণাঙ্গ পাসবুক / বিবরণী প্রিন্ট
                    </button>
                  </div>
                </div>

                {/* All Loans Cards (Chronological / Latest First) */}
                <div className="space-y-3">
                  {memberLoans.length === 0 ? (
                    <div className="p-4 text-center text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                      এই গ্রাহকের নামে এখনো কোনো ঋণ ইস্যু করা হয়নি।
                    </div>
                  ) : (
                    memberLoans.map((loan, idx) => {
                      const loanInsts = allInsts.filter((i) => i.loan_id === loan.id);
                      const instSum = loanInsts.reduce((s, i) => s + Number(i.amount || 0), 0);
                      const mismatch = Number(loan.paid_amount || 0) - instSum;
                      const pct =
                        loan.total_payable > 0
                          ? Math.min(100, Math.round((loan.paid_amount / loan.total_payable) * 100))
                          : 0;
                      const loanDue = Math.max(0, loan.total_payable - loan.paid_amount);

                      return (
                        <div
                          key={loan.id}
                          className={`p-4 rounded-xl border space-y-2.5 ${
                            loan.status === 'closed'
                              ? 'bg-slate-50/70 border-slate-200'
                              : 'bg-white border-emerald-200 shadow-xs'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-700 rounded">
                                #{toBanglaDigits(memberLoans.length - idx)}ম ঋণ
                              </span>
                              <span className="font-mono font-bold text-sm text-[#0B5D38]">{loan.loan_code}</span>
                              <span className="font-sans text-[11px] text-slate-500">
                                শুরু: {formatBanglaDate(loan.start_date)}
                              </span>
                            </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                                    loan.status === 'closed'
                                      ? 'bg-emerald-50 text-[#0B5D38]'
                                      : isLoanOverdueByDate(loan)
                                      ? 'bg-red-50 text-red-700'
                                      : 'bg-sky-50 text-sky-800'
                                  }`}
                                >
                                  {loan.status === 'closed'
                                    ? 'সম্পন্ন · Successful'
                                    : isLoanOverdueByDate(loan)
                                    ? 'বকেয়া / বিলম্বিত'
                                    : 'চলমান ঋণ'}
                                </span>
                                {(loan.operator_name || loan.guarantor_name) && (
                                  <span className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-700 rounded">
                                    অপারেটর: {loan.operator_name || loan.guarantor_name}
                                  </span>
                                )}
                                {canMutate && loan.status !== 'closed' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModalError('');
                                      setCollectTarget({ member: detailMember, loan });
                                      setCollectAmount(String(loan.installment_amount));
                                      setCollectTrxId('');
                                      setCollectNotes('');
                                    }}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-md"
                                  >
                                    + কিস্তি আদায়
                                  </button>
                                )}
                                {loan.status === 'closed' && (
                                  <button
                                    type="button"
                                    onClick={() => setNocTarget({ member: detailMember, loan })}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-md"
                                    title="ঋণ পরিশোধ ও অনাপত্তি সনদপত্র (NOC) প্রিন্ট/PDF"
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    পরিশোধ সনদ (NOC)
                                  </button>
                                )}
                                {isAdminAccess && loan.status !== 'closed' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setModalError('');
                                      setSettleRebate('0');
                                      setSettleMethod('cash');
                                      setSettleTrxId('');
                                      setSettleNotes('');
                                      setSettleTargetLoan({ member: detailMember, loan });
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-md"
                                    title="এককালীন পরিশোধ বা ছাড়সহ আগেভাগে ঋণ নিষ্পত্তি"
                                  >
                                    <BadgePercent className="w-3 h-3" />
                                    নিষ্পত্তি / ছাড়
                                  </button>
                                )}
                                {isAdminAccess && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingLoan(
                                          editingLoan?.id === loan.id
                                            ? null
                                            : {
                                                id: loan.id,
                                                loanCode: loan.loan_code,
                                                principalAmount: String(loan.principal_amount),
                                                interestRate: String(loan.interest_rate),
                                                totalInstallments: String(loan.total_installments),
                                                frequency: loan.frequency,
                                                purpose: loan.purpose || '',
                                                operatorName: loan.operator_name || '',
                                                guarantorName: loan.guarantor_name || '',
                                                guarantorPhone: loan.guarantor_phone || '',
                                                guarantorNid: loan.guarantor_nid || '',
                                                guarantorRelation: loan.guarantor_relation || '',
                                                documentUrl: loan.document_url || '',
                                                notes: loan.notes || '',
                                                nextDueDate: (loan.next_due_date || '').slice(0, 10),
                                                status: loan.status,
                                              }
                                        )
                                      }
                                      className="p-1.5 text-slate-500 hover:text-[#0B5D38] bg-slate-100 rounded-md"
                                      title="ঋণ সংশোধন করুন"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    {confirmDeleteLoanId === loan.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteLoan(loan.id)}
                                          className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded"
                                        >
                                          নিশ্চিত মুছুন?
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteLoanId(null)}
                                          className="px-2 py-1 text-[11px] bg-slate-200 text-slate-700 rounded"
                                        >
                                          না
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLoanId(loan.id)}
                                        className="p-1.5 text-slate-500 hover:text-red-600 bg-slate-100 rounded-md"
                                        title="ভুল ঋণ এন্ট্রি মুছুন"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Inline Loan Mistake-Correction Form */}
                            {editingLoan?.id === loan.id && (
                              <form
                                onSubmit={handleSaveLoanEdit}
                                className="p-3 bg-slate-50 border border-slate-300 rounded-lg space-y-2.5 text-xs"
                              >
                                <div className="font-bold text-slate-800">ঋণ সংশোধন — {loan.loan_code}</div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">ঋণ কোড (ID)</label>
                                    <input
                                      type="text"
                                      required
                                      value={editingLoan.loanCode}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, loanCode: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono font-semibold text-[#0B5D38]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">আসল টাকা (৳)</label>
                                    <input
                                      type="number"
                                      required
                                      value={editingLoan.principalAmount}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, principalAmount: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">সার্ভিস চার্জ (%)</label>
                                    <input
                                      type="number"
                                      required
                                      value={editingLoan.interestRate}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, interestRate: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">মোট কিস্তি</label>
                                    <input
                                      type="number"
                                      required
                                      min={1}
                                      value={editingLoan.totalInstallments}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, totalInstallments: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">কিস্তির ধরন</label>
                                    <select
                                      value={editingLoan.frequency}
                                      onChange={(e) =>
                                        setEditingLoan({
                                          ...editingLoan,
                                          frequency: e.target.value as 'weekly' | 'monthly' | 'daily',
                                        })
                                      }
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                                    >
                                      <option value="monthly">মাসিক</option>
                                      <option value="weekly">সাপ্তাহিক</option>
                                      <option value="daily">দৈনিক</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">অবস্থা</label>
                                    <select
                                      value={editingLoan.status}
                                      onChange={(e) =>
                                        setEditingLoan({
                                          ...editingLoan,
                                          status: e.target.value as 'active' | 'closed' | 'overdue',
                                        })
                                      }
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                                    >
                                      <option value="active">চলমান</option>
                                      <option value="overdue">বকেয়া / বিলম্বিত</option>
                                      <option value="closed">পরিশোধিত</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">পরবর্তী তারিখ</label>
                                    <input
                                      type="date"
                                      value={editingLoan.nextDueDate}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, nextDueDate: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">কিস্তি অপারেটর</label>
                                    <OperatorSelect
                                      value={editingLoan.operatorName}
                                      onChange={(val) => setEditingLoan({ ...editingLoan, operatorName: val })}
                                      options={dropdownOperators}
                                      allowClear
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">মন্তব্য</label>
                                    <input
                                      type="text"
                                      value={editingLoan.notes}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, notes: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">জামিনদারের নাম</label>
                                    <input
                                      type="text"
                                      value={editingLoan.guarantorName}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, guarantorName: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">জামিনদারের মোবাইল</label>
                                    <input
                                      type="text"
                                      value={editingLoan.guarantorPhone}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, guarantorPhone: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">জামিনদারের NID</label>
                                    <input
                                      type="text"
                                      value={editingLoan.guarantorNid}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, guarantorNid: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-600 mb-0.5">জামিনদারের সম্পর্ক</label>
                                    <input
                                      type="text"
                                      value={editingLoan.guarantorRelation}
                                      onChange={(e) => setEditingLoan({ ...editingLoan, guarantorRelation: e.target.value })}
                                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded"
                                    />
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex items-center gap-2">
                                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer text-[11px] font-medium">
                                      <Paperclip className="w-3 h-3 text-[#0B5D38]" />
                                      {editingLoan.documentUrl ? 'চুক্তিপত্র পরিবর্তন' : 'চুক্তিপত্র যুক্ত করুন'}
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={async (e) => {
                                          const f = e.target.files?.[0];
                                          if (!f) return;
                                          const compressed = await compressImageToDataUrl(f);
                                          setEditingLoan({ ...editingLoan, documentUrl: compressed });
                                        }}
                                      />
                                    </label>
                                    {editingLoan.documentUrl && (
                                      <button
                                        type="button"
                                        onClick={() => setEditingLoan({ ...editingLoan, documentUrl: '' })}
                                        className="text-[11px] text-red-600 hover:underline"
                                      >
                                        নথি মুছুন
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="submit"
                                      className="px-3 py-1.5 bg-[#0B5D38] text-white font-semibold rounded"
                                    >
                                      সংশোধন সংরক্ষণ করুন
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingLoan(null)}
                                      className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded"
                                    >
                                      বাতিল
                                    </button>
                                  </div>
                                </div>
                              </form>
                            )}

                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                loan.status === 'closed' ? 'bg-[#0B5D38]' : 'bg-[#F58220]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono tabular-nums">
                            <div>
                              <span className="text-slate-500 block text-[10px]">আসল</span>
                              <span className="font-semibold text-slate-800">{formatBDT(loan.principal_amount)}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block text-[10px]">মোট প্রদেয়</span>
                              <span className="font-semibold text-slate-900">{formatBDT(loan.total_payable)}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block text-[10px]">আদায় ({toBanglaDigits(loan.paid_installments)}/{toBanglaDigits(loan.total_installments)})</span>
                              <span className="font-bold text-[#0B5D38]">{formatBDT(loan.paid_amount)}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block text-[10px]">বকেয়া</span>
                              <span className="font-bold text-orange-700">{formatBDT(loanDue)}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block text-[10px]">পরবর্তী কিস্তি</span>
                              <span
                                className={`font-sans font-semibold ${
                                  loan.status === 'closed' ? 'text-slate-700' : 'text-red-600'
                                }`}
                              >
                                {loan.status === 'closed' ? 'সমাপ্ত' : formatBanglaDate(loan.next_due_date)}
                              </span>
                            </div>
                          </div>

                          {(loan.guarantor_name || loan.guarantor_phone || loan.document_url || Number(loan.rebate_amount || 0) > 0) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5">
                              <div className="flex flex-wrap items-center gap-3 text-slate-700">
                                {loan.guarantor_name && (
                                  <span>
                                    জামিনদার: <strong>{loan.guarantor_name}</strong>
                                    {loan.guarantor_relation ? ` (${loan.guarantor_relation})` : ''}
                                    {loan.guarantor_phone ? ` · ${toBanglaDigits(loan.guarantor_phone)}` : ''}
                                    {loan.guarantor_nid ? ` · NID: ${toBanglaDigits(loan.guarantor_nid)}` : ''}
                                  </span>
                                )}
                                {Number(loan.rebate_amount || 0) > 0 && (
                                  <span className="text-[#0B5D38] font-semibold">
                                    নিষ্পত্তি ছাড়: {formatBDT(Number(loan.rebate_amount || 0))}
                                  </span>
                                )}
                              </div>
                              {loan.document_url && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDocPreview({
                                      title: `${loan.loan_code} — ঋণ চুক্তিপত্র ও নথি`,
                                      url: loan.document_url || '',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[#0B5D38] font-semibold hover:underline"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  নথি / চুক্তিপত্র দেখুন
                                </button>
                              )}
                            </div>
                          )}

                          {loan.notes && (
                            <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                              মন্তব্য: {loan.notes}
                            </div>
                          )}

                          {mismatch !== 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-amber-50 border border-amber-300 rounded-lg text-amber-900">
                              <div className="flex items-center gap-1.5">
                                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                                <span>
                                  হিসাব পার্থক্য: কার্ডের পরিশোধ <strong>{formatBDT(loan.paid_amount)}</strong> বনাম কিস্তি রসিদ যোগফল{' '}
                                  <strong>{formatBDT(instSum)}</strong> (পার্থক্য {formatBDT(Math.abs(mismatch))})।
                                </span>
                              </div>
                              {isAdminAccess && (
                                <button
                                  type="button"
                                  onClick={() => handleSyncLoanPaid(loan.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-amber-700 text-white rounded hover:bg-amber-800"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  রসিদের সাথে সমন্বয় করুন
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Loan-Filtered Installment Breakdown with Edit / Reverse */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900">
                      কিস্তি আদায় রেকর্ড ({toBanglaDigits(filteredInsts.length)}টি)
                    </h4>
                    {memberLoans.length > 1 && (
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setProfileLoanFilter('all')}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded border ${
                            profileLoanFilter === 'all'
                              ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          সকল ঋণ
                        </button>
                        {memberLoans.map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => setProfileLoanFilter(l.id)}
                            className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded border ${
                              profileLoanFilter === l.id
                                ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            {l.loan_code}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="border border-slate-200 rounded-lg overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">কিস্তি</th>
                          <th className="px-3 py-2">তারিখ</th>
                          <th className="px-3 py-2">মাধ্যম / রসিদ</th>
                          <th className="px-3 py-2 text-right">টাকা</th>
                          <th className="px-3 py-2 text-right">কার্যক্রম</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredInsts.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                              কোনো কিস্তি আদায় রেকর্ড পাওয়া যায়নি।
                            </td>
                          </tr>
                        ) : (
                          filteredInsts.map((ins) => {
                            const matchedLoan = memberLoans.find((l) => l.id === ins.loan_id);
                            const isEditingIns = editingInstallment?.id === ins.id;
                            return (
                              <tr key={ins.id} className="hover:bg-slate-50">
                                <td className="px-3 py-1.5 font-mono">
                                  {matchedLoan ? `${matchedLoan.loan_code} · ` : ''}
                                  {toBanglaDigits(ins.installment_no)} নং
                                </td>
                                <td className="px-3 py-1.5">
                                  {isEditingIns ? (
                                    <input
                                      type="date"
                                      value={editingInstallment.paidAt}
                                      onChange={(e) =>
                                        setEditingInstallment({ ...editingInstallment, paidAt: e.target.value })
                                      }
                                      className="px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
                                    />
                                  ) : (
                                    <span className="font-num tabular-nums whitespace-nowrap">
                                      {formatBanglaDateTime(ins.paid_at)}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-1.5 font-mono text-slate-500">
                                  {isEditingIns ? (
                                    <div className="flex flex-col gap-1">
                                      <select
                                        value={editingInstallment.paymentMethod}
                                        onChange={(e) =>
                                          setEditingInstallment({
                                            ...editingInstallment,
                                            paymentMethod: e.target.value as typeof editingInstallment.paymentMethod,
                                          })
                                        }
                                        className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-sans"
                                      >
                                        <option value="cash">নগদ</option>
                                        <option value="bkash">বিকাশ</option>
                                        <option value="nagad">নগদ (Nagad)</option>
                                        <option value="rocket">রকেট</option>
                                        <option value="bank">ব্যাংক</option>
                                        <option value="bangla_qr">বাংলা QR</option>
                                      </select>
                                      <input
                                        type="text"
                                        placeholder="মন্তব্য"
                                        value={editingInstallment.notes}
                                        onChange={(e) =>
                                          setEditingInstallment({ ...editingInstallment, notes: e.target.value })
                                        }
                                        className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-sans"
                                      />
                                    </div>
                                  ) : (
                                    <span>
                                      {ins.receipt_no} · {ins.payment_method.toUpperCase()}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono tabular-nums font-semibold text-[#0B5D38]">
                                  {isEditingIns ? (
                                    <input
                                      type="number"
                                      min={1}
                                      value={editingInstallment.amount}
                                      onChange={(e) =>
                                        setEditingInstallment({ ...editingInstallment, amount: e.target.value })
                                      }
                                      className="w-24 px-2 py-1 bg-white border border-slate-300 rounded text-right font-mono text-[11px]"
                                    />
                                  ) : (
                                    formatBDT(ins.amount)
                                  )}
                                </td>
                                <td className="px-3 py-1.5 text-right whitespace-nowrap">
                                  {isEditingIns ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={handleSaveInstallmentEdit}
                                        className="px-2 py-1 bg-[#0B5D38] text-white rounded text-[11px] font-semibold"
                                      >
                                        সংরক্ষণ
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingInstallment(null)}
                                        className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[11px]"
                                      >
                                        বাতিল
                                      </button>
                                    </div>
                                  ) : confirmDeleteInstallmentId === ins.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteInstallment(ins.id)}
                                        className="px-2 py-1 bg-red-600 text-white rounded text-[11px] font-semibold"
                                      >
                                        রিভার্স?
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteInstallmentId(null)}
                                        className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[11px]"
                                      >
                                        না
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-1">
                                      {(() => {
                                        const instWaUrl = buildWhatsAppReceiptUrl(
                                          detailMember.phone,
                                          `সূর্যোদয় ক্ষুদ্রঋণ: প্রিয় ${detailMember.name} (${detailMember.member_no}), আপনার ${toBanglaDigits(
                                            ins.installment_no
                                          )} নং কিস্তি ${formatBDT(ins.amount)} জমা হয়েছে। রসিদ: ${ins.receipt_no}, মোট বকেয়া: ${formatBDT(
                                            lifetimeDue
                                          )}।`
                                        );
                                        return instWaUrl ? (
                                          <a
                                            href={instWaUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="p-1 text-emerald-700 hover:text-emerald-900"
                                            title="WhatsApp-এ রসিদ পাঠান"
                                          >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                          </a>
                                        ) : (
                                          <span
                                            className="p-1 text-slate-300 cursor-not-allowed"
                                            title="মোবাইল নম্বর যুক্ত নেই"
                                          >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                          </span>
                                        );
                                      })()}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPrintData({
                                            member: detailMember,
                                            loan: matchedLoan || primaryLoan,
                                            allLoans: memberLoans,
                                            installment: ins,
                                            allInstallments: allInsts,
                                          })
                                        }
                                        className="p-1 text-slate-500 hover:text-[#0B5D38]"
                                        title="এই কিস্তির রসিদ প্রিন্ট"
                                      >
                                        <Printer className="w-3.5 h-3.5" />
                                      </button>
                                      {isAdminAccess && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setEditingInstallment({
                                                id: ins.id,
                                                amount: String(ins.amount),
                                                paymentMethod: ins.payment_method,
                                                paidAt: (ins.paid_at || '').slice(0, 10),
                                                notes: ins.notes || '',
                                              })
                                            }
                                            className="p-1 text-slate-500 hover:text-[#0B5D38]"
                                            title="ভুল কিস্তি সংশোধন করুন"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteInstallmentId(ins.id)}
                                            className="p-1 text-slate-500 hover:text-red-600"
                                            title="কিস্তি বাতিল/রিভার্স করুন"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Founder Monthly Savings Add / Edit Modal */}
      {founderSavingModal && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFounderSavingModal(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-base font-bold text-slate-900">
                {founderSavingModal.id ? 'মাসিক সঞ্চয় সংশোধন' : 'নতুন মাসের উদ্যোক্তা সঞ্চয় জমা'}
              </h3>
              <button
                type="button"
                onClick={() => setFounderSavingModal(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFounderSaving} className="p-4 sm:p-5 space-y-3 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block text-slate-600 mb-1">মাসের নাম *</label>
                <input
                  type="text"
                  required
                  value={founderSavingModal.month}
                  onChange={(e) => setFounderSavingModal({ ...founderSavingModal, month: e.target.value })}
                  placeholder="যেমন: ডিসেম্বর ২০২৬ অথবা Dec-26"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">ফয়সাল (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={founderSavingModal.faysal}
                    onChange={(e) => setFounderSavingModal({ ...founderSavingModal, faysal: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">নোমান (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={founderSavingModal.noman}
                    onChange={(e) => setFounderSavingModal({ ...founderSavingModal, noman: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">তাজুল (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={founderSavingModal.tajul}
                    onChange={(e) => setFounderSavingModal({ ...founderSavingModal, tajul: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">ইকবাল (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={founderSavingModal.ikbal}
                    onChange={(e) => setFounderSavingModal({ ...founderSavingModal, ikbal: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-600 mb-1">মিকাইল (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={founderSavingModal.mikail}
                    onChange={(e) => setFounderSavingModal({ ...founderSavingModal, mikail: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFounderSavingModal(null)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingFounderRow}
                  className="flex-1 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                >
                  {savingFounderRow ? 'সংরক্ষণ হচ্ছে...' : 'সঞ্চয় হিসাব সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clickable Investor Profile, Monthly Savings Breakdown & Transaction History Modal */}
      {detailInvestor && (() => {
        const txs = detailInvestor.transactions || [];
        const netProfit = Math.max(0, detailInvestor.total_profit_earned - detailInvestor.profit_withdrawn);
        const founderKeyMap: Record<string, keyof FounderSavingRow> = {
          faysal: 'faysal',
          noman: 'noman',
          tajul: 'tajul',
          ikbal: 'ikbal',
          mikail: 'mikail',
        };
        const normalizedUsername = detailInvestor.username.toLowerCase().replace(/_founder$/, '');
        const founderCol = founderKeyMap[normalizedUsername];
        const monthlyRows = founderCol && otherLedger ? otherLedger.founderMonthlySavings : [];

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailInvestor(null);
            }}
          >
            <div
              id={!printData && !isBulkPinPrinting && !nocTarget && !credSheetOpen && activeTab !== 'reports' && activeTab !== 'audit' && activeTab !== 'collection' ? 'print-surface' : undefined}
              className="print-a4 bg-white rounded-2xl border border-slate-200 w-full max-w-3xl overflow-hidden shadow-2xl max-h-[92dvh] flex flex-col"
            >
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-start justify-between gap-3 shrink-0">
                <div className="flex items-start gap-3.5">
                  <div className="relative shrink-0">
                    <AvatarImg src={detailInvestor.photo_url} name={detailInvestor.full_name} sizeClass="w-16 h-16" />
                    {isAdminAccess && (
                      <label
                        title="বিনিয়োগকারীর ছবি পরিবর্তন করুন"
                        className="no-print absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#0B5D38] text-white flex items-center justify-center border-2 border-white shadow-xs cursor-pointer hover:bg-[#074227]"
                      >
                        <Camera className="w-3 h-3" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleQuickInvestorPhotoUpload(detailInvestor.id, e.target.files?.[0])}
                        />
                      </label>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {detailInvestor.investor_code} · @{detailInvestor.username} ·{' '}
                      <strong className="text-[#0B5D38]">{toBanglaDigits(detailInvestor.share_percent)}% শেয়ার</strong>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mt-0.5">{detailInvestor.full_name}</h3>
                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                      {detailInvestor.father_name && <span>পিতা: {detailInvestor.father_name}</span>}
                      {detailInvestor.nid && <span className="font-mono">NID: {toBanglaDigits(detailInvestor.nid)}</span>}
                      <span>মোবাইল: {detailInvestor.phone ? toBanglaDigits(detailInvestor.phone) : 'যুক্ত হয়নি'}</span>
                      <span>ইমেইল: {detailInvestor.email || 'যুক্ত হয়নি'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <SurjodoyAutoSeal refCode={detailInvestor.investor_code} size="sm" />
                  <div className="no-print flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      বিবরণী প্রিন্ট
                    </button>
                    {!isAdminAccess &&
                      authUser &&
                      (Number(detailInvestor.user_id) === Number(authUser.id) ||
                        (authUser.username &&
                          detailInvestor.username.toLowerCase() === authUser.username.toLowerCase())) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDetailInvestor(null);
                            onOpenInvestorPortal();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          নিজের প্রোফাইল আপডেট
                        </button>
                      )}
                    {isAdminAccess && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditInvestor(detailInvestor)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          এডিট
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailInvestor(null);
                            setCredSheetTab('investors');
                            setCredSheetOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          পাসওয়ার্ড শীট
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailInvestor(null)}
                      className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                      aria-label="বন্ধ করুন"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-5 overflow-y-auto space-y-5 text-xs">
                {invActionMsg && (
                  <div className="no-print p-2.5 bg-emerald-50 border border-emerald-200 text-[#0B5D38] font-semibold rounded-lg">
                    {invActionMsg}
                  </div>
                )}
                {credentialReveal && credentialReveal.username === detailInvestor.username && (
                  <div className="no-print p-3.5 bg-emerald-50 border-2 border-emerald-300 rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-emerald-950">{credentialReveal.title}</span>
                      <button
                        type="button"
                        onClick={() => setCredentialReveal(null)}
                        className="text-emerald-800 hover:text-emerald-950"
                        aria-label="বন্ধ করুন"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-emerald-950">
                      <span>
                        ইউজারনেম: <strong className="font-mono px-1.5 py-0.5 bg-white border border-emerald-200 rounded">{credentialReveal.username}</strong>
                      </span>
                      <span>
                        পাসওয়ার্ড:{' '}
                        <strong className="font-mono text-sm px-2 py-0.5 bg-white border border-emerald-300 rounded text-slate-900 select-all">
                          {credentialReveal.password}
                        </strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          copyCredentialText(
                            'inv-modal-cred',
                            `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — লগইন তথ্য\nইউজারনেম: ${credentialReveal.username}\nপাসওয়ার্ড: ${credentialReveal.password}\nওয়েবসাইট: https://surjodoy.vercel.app`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B5D38] hover:bg-[#074227] text-white rounded-lg font-semibold"
                      >
                        {copiedCredKey === 'inv-modal-cred' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedCredKey === 'inv-modal-cred' ? 'কপি হয়েছে' : 'কপি করুন'}
                      </button>
                      {(() => {
                        const invWaUrl = buildWhatsAppReceiptUrl(
                          credentialReveal.phone || detailInvestor.phone,
                          `আসসালামু আলাইকুম ${detailInvestor.full_name}।\nসূর্যোদয় ক্ষুদ্রঋণ প্রকল্পে আপনার লগইন তথ্য:\nইউজারনেম: ${credentialReveal.username}\nপাসওয়ার্ড: ${credentialReveal.password}\nলগইন: https://surjodoy.vercel.app`
                        );
                        return invWaUrl ? (
                          <a
                            href={invWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-emerald-300 text-[#0B5D38] hover:bg-emerald-100 rounded-lg font-semibold"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp-এ পাঠান
                          </a>
                        ) : (
                          <span
                            title="মোবাইল নম্বর যুক্ত নেই"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-400 rounded-lg font-semibold cursor-not-allowed"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp (নম্বর নেই)
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="text-[11px] text-slate-500">প্রাথমিক মূলধন</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {formatBDT(detailInvestor.initial_capital || 0)}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="text-[11px] text-slate-500">মাসিক সঞ্চয় জমা</div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#0B5D38] mt-1">
                      {formatBDT(detailInvestor.monthly_savings || 0)}
                    </div>
                  </div>
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                    <div className="text-[11px] text-emerald-800">মোট পুঁজি</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {formatBDT(detailInvestor.invested_amount)}
                    </div>
                  </div>
                  <div className="p-3 bg-orange-50/70 border border-orange-200 rounded-xl">
                    <div className="text-[11px] text-orange-800">নিট প্রাপ্য মুনাফা</div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#F58220] mt-1">
                      {formatBDT(netProfit)}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl col-span-2 sm:col-span-1">
                    <div className="text-[11px] text-slate-500">পরিচালিত কিস্তি</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {toBanglaDigits(detailInvestor.operatedLoansCount || 0)}টি
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      সম্পন্ন {toBanglaDigits(detailInvestor.operatedCompletedCount || 0)} · চলমান{' '}
                      {toBanglaDigits(detailInvestor.operatedActiveCount || 0)}
                    </div>
                  </div>
                </div>

                {(() => {
                  const currentCombined =
                    Number(detailInvestor.invested_amount || 0) + Number(detailInvestor.total_profit_earned || 0);
                  const totalShareSum = investors.reduce((s, x) => s + Number(x.share_percent || 0), 0);
                  const ratio =
                    totalShareSum > 0
                      ? Number(detailInvestor.share_percent || 0) / totalShareSum
                      : 1 / Math.max(1, investors.length);
                  const fullProjectedPool = overview
                    ? Math.max(
                        0,
                        Math.round(
                          (overview.summary.totalProfit || 0) +
                            (overview.summary.otherIncomeTotal || 0) -
                            (overview.summary.otherExpenseTotal || 0)
                        )
                      )
                    : null;
                  const projectedProfit =
                    fullProjectedPool !== null ? Math.round(fullProjectedPool * ratio) : null;
                  const projectedCombined =
                    projectedProfit !== null ? Number(detailInvestor.invested_amount || 0) + projectedProfit : null;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/60 border border-emerald-200 rounded-xl">
                      <div>
                        <div className="text-[11px] text-slate-600 font-medium">
                          বর্তমান মোট (পুঁজি + অর্জিত মুনাফা)
                        </div>
                        <div className="text-base font-bold font-num tabular-nums text-slate-900 mt-0.5">
                          {formatBDT(currentCombined)}
                        </div>
                      </div>
                      {projectedProfit !== null && (
                        <div>
                          <div className="text-[11px] text-emerald-800 font-medium">
                            সম্ভাব্য মোট প্রফিট (শুধু মুনাফা · {toBanglaDigits(detailInvestor.share_percent)}%)
                          </div>
                          <div className="text-base font-bold font-num tabular-nums text-[#0B5D38] mt-0.5">
                            ~{formatBDT(projectedProfit)}
                          </div>
                        </div>
                      )}
                      {projectedCombined !== null && (
                        <div className="sm:border-l sm:border-emerald-200 sm:pl-3">
                          <div className="text-[11px] text-emerald-950 font-bold">
                            সব ঋণ শেষে সম্ভাব্য সর্বমোট (পুঁজি + প্রফিট)
                          </div>
                          <div className="text-lg font-extrabold font-num tabular-nums text-[#0B5D38] mt-0.5">
                            ~{formatBDT(projectedCombined)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900">
                      মূলধন, সঞ্চয় ও লভ্যাংশ লেনদেনের ইতিহাস ({toBanglaDigits(txs.length)}টি)
                    </h4>
                    {isAdminAccess && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalError('');
                          setInvTxForm({ txType: 'savings', amount: '2000', note: 'মাসিক সঞ্চয় জমা' });
                          setInvTxTarget(detailInvestor);
                        }}
                        className="no-print inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        পূর্ণ ফর্মে এন্ট্রি
                      </button>
                    )}
                  </div>

                  {isAdminAccess && (
                    <form
                      onSubmit={handleInlineInvestorTx}
                      className="no-print p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                    >
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-emerald-950 mb-1">
                          দ্রুত সঞ্চয় / লেনদেন
                        </label>
                        <select
                          value={inlineInvTx.txType}
                          onChange={(e) =>
                            setInlineInvTx({
                              ...inlineInvTx,
                              txType: e.target.value as typeof inlineInvTx.txType,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs"
                        >
                          <option value="savings">মাসিক সঞ্চয় জমা</option>
                          <option value="deposit">নতুন মূলধন জমা</option>
                          <option value="profit">লভ্যাংশ বণ্টন</option>
                          <option value="withdrawal">লভ্যাংশ উত্তোলন</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-emerald-950 mb-1">পরিমাণ (৳)</label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={inlineInvTx.amount}
                          onChange={(e) => setInlineInvTx({ ...inlineInvTx, amount: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-emerald-950 mb-1">বিবরণ / মাস</label>
                        <input
                          type="text"
                          value={inlineInvTx.note}
                          onChange={(e) => setInlineInvTx({ ...inlineInvTx, note: e.target.value })}
                          placeholder="যেমন: ডিসেম্বর ২০২৬ সঞ্চয়"
                          className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          disabled={submittingAction}
                          className="w-full py-1.5 px-3 bg-[#0B5D38] hover:bg-[#074227] text-white font-semibold rounded-lg text-xs whitespace-nowrap disabled:opacity-60"
                        >
                          {submittingAction ? 'জমা...' : '+ জমা করুন'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="border border-slate-200 rounded-lg overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">তারিখ</th>
                          <th className="px-3 py-2">ধরন</th>
                          <th className="px-3 py-2">বিবরণ</th>
                          <th className="px-3 py-2 text-right">পরিমাণ</th>
                          {isAdminAccess && <th className="no-print px-3 py-2 text-right">সংশোধন</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {txs.length === 0 ? (
                          <tr>
                            <td colSpan={isAdminAccess ? 5 : 4} className="px-3 py-4 text-center text-slate-500">
                              কোনো লেনদেন রেকর্ড পাওয়া যায়নি।
                            </td>
                          </tr>
                        ) : (
                          txs.map((tx) => {
                            const isEd = editingInvTx?.id === tx.id;
                            return (
                              <tr key={tx.id} className="hover:bg-slate-50">
                                <td className="px-3 py-2">
                                  {isEd ? (
                                    <input
                                      type="date"
                                      value={editingInvTx.txDate}
                                      onChange={(e) => setEditingInvTx({ ...editingInvTx, txDate: e.target.value })}
                                      className="px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
                                    />
                                  ) : (
                                    <span className="font-sans">{formatBanglaDate(tx.tx_date)}</span>
                                  )}
                                </td>
                                <td className="px-3 py-2 font-semibold">
                                  {isEd ? (
                                    <select
                                      value={editingInvTx.txType}
                                      onChange={(e) =>
                                        setEditingInvTx({
                                          ...editingInvTx,
                                          txType: e.target.value as typeof editingInvTx.txType,
                                        })
                                      }
                                      className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                    >
                                      <option value="savings">মাসিক সঞ্চয় জমা</option>
                                      <option value="deposit">মূলধন জমা</option>
                                      <option value="profit">লভ্যাংশ বণ্টন</option>
                                      <option value="withdrawal">লভ্যাংশ উত্তোলন</option>
                                    </select>
                                  ) : tx.tx_type === 'savings' ? (
                                    'মাসিক সঞ্চয় জমা'
                                  ) : tx.tx_type === 'deposit' ? (
                                    'মূলধন জমা'
                                  ) : tx.tx_type === 'profit' ? (
                                    'লভ্যাংশ বণ্টন'
                                  ) : (
                                    'লভ্যাংশ উত্তোলন'
                                  )}
                                </td>
                                <td className="px-3 py-2 text-slate-600">
                                  {isEd ? (
                                    <input
                                      type="text"
                                      value={editingInvTx.note}
                                      onChange={(e) => setEditingInvTx({ ...editingInvTx, note: e.target.value })}
                                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                    />
                                  ) : (
                                    tx.note || '—'
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-slate-900">
                                  {isEd ? (
                                    <input
                                      type="number"
                                      min={1}
                                      value={editingInvTx.amount}
                                      onChange={(e) => setEditingInvTx({ ...editingInvTx, amount: e.target.value })}
                                      className="w-24 px-2 py-1 bg-white border border-slate-300 rounded text-right font-mono text-[11px]"
                                    />
                                  ) : (
                                    formatBDT(tx.amount)
                                  )}
                                </td>
                                {isAdminAccess && (
                                  <td className="no-print px-3 py-2 text-right whitespace-nowrap">
                                    {isEd ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={handleSaveInvTxEdit}
                                          className="px-2 py-1 bg-[#0B5D38] text-white rounded text-[11px] font-semibold"
                                        >
                                          সংরক্ষণ
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingInvTx(null)}
                                          className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[11px]"
                                        >
                                          বাতিল
                                        </button>
                                      </div>
                                    ) : confirmDeleteInvTxId === tx.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteInvTx(tx.id)}
                                          className="px-2 py-1 bg-red-600 text-white rounded text-[11px] font-semibold"
                                        >
                                          নিশ্চিত?
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteInvTxId(null)}
                                          className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[11px]"
                                        >
                                          না
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditingInvTx({
                                              id: tx.id,
                                              txType: tx.tx_type,
                                              amount: String(tx.amount),
                                              note: tx.note || '',
                                              txDate: (tx.tx_date || '').slice(0, 10),
                                            })
                                          }
                                          className="p-1 text-slate-500 hover:text-[#0B5D38]"
                                          title="সংশোধন করুন"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteInvTxId(tx.id)}
                                          className="p-1 text-slate-500 hover:text-red-600"
                                          title="ভুল লেনদেন বাতিল করুন"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {monthlyRows.length > 0 && founderCol && (
                  <div className="space-y-2">
                    <h4 className="font-bold text-slate-900">
                      মাসভিত্তিক সঞ্চয় বিবরণী ({toBanglaDigits(monthlyRows.length)} মাস)
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {monthlyRows.map((row) => (
                        <div
                          key={row.id || row.month}
                          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between"
                        >
                          <span className="text-slate-600">{row.month}</span>
                          <span className="font-mono tabular-nums font-bold text-[#0B5D38]">
                            {formatBDT(Number(row[founderCol] || 0))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                  <span>সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প · বন্দর, নারায়ণগঞ্জ-১৪০০</span>
                  <span>যাচাইকৃত উদ্যোক্তা ও বিনিয়োগকারী প্রোফাইল</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {profilePwModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProfilePwModalOpen(false);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-bold text-slate-900">নিজের অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন</h3>
              <button
                type="button"
                onClick={() => setProfilePwModalOpen(false)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangeMyPassword} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-900">{authUser.fullName}</div>
                <div className="text-slate-500 font-mono mt-0.5">{authUser.email || authUser.username}</div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">বর্তমান পাসওয়ার্ড</label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              {pwMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B5D38] font-medium">
                  {pwMsg}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setProfilePwModalOpen(false)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg font-semibold"
                >
                  পাসওয়ার্ড পরিবর্তন করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Chart Drill-Down Receipts Modal (Month or Collector) */}
      {drilldownModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrilldownModal(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">{drilldownModal.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{drilldownModal.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldownModal(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={drilldownModal.q}
                    onChange={async (e) => {
                      const nextQ = e.target.value;
                      setDrilldownModal((prev) => (prev ? { ...prev, q: nextQ, loading: true } : null));
                      const res = await fetchDrilldown({
                        month: drilldownModal.month,
                        collector: drilldownModal.collector,
                        q: nextQ,
                        sort: drilldownModal.sort,
                      });
                      setDrilldownModal((prev) =>
                        prev ? { ...prev, loading: false, items: res.items, totalAmount: res.totalAmount } : null
                      );
                    }}
                    placeholder="সদস্যের নাম, আইডি বা রসিদ খুঁজুন..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={drilldownModal.sort}
                  onChange={async (e) => {
                    const nextSort = e.target.value as typeof drilldownModal.sort;
                    setDrilldownModal((prev) => (prev ? { ...prev, sort: nextSort, loading: true } : null));
                    const res = await fetchDrilldown({
                      month: drilldownModal.month,
                      collector: drilldownModal.collector,
                      q: drilldownModal.q,
                      sort: nextSort,
                    });
                    setDrilldownModal((prev) =>
                      prev ? { ...prev, loading: false, items: res.items, totalAmount: res.totalAmount } : null
                    );
                  }}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-medium"
                >
                  <option value="date_desc">সর্বশেষ তারিখ</option>
                  <option value="date_asc">পুরোনো তারিখ</option>
                  <option value="amount_desc">সর্বোচ্চ টাকা</option>
                  <option value="amount_asc">সর্বনিম্ন টাকা</option>
                </select>
              </div>
              <div className="font-num tabular-nums font-semibold text-slate-700">
                মোট {toBanglaDigits(drilldownModal.items.length)}টি রসিদ ·{' '}
                <strong className="text-[#0B5D38]">{formatBDT(drilldownModal.totalAmount)}</strong>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {drilldownModal.loading ? (
                <div className="p-10 text-center text-xs text-slate-500">রসিদ লোড হচ্ছে...</div>
              ) : drilldownModal.items.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">এই সময়ে কোনো কিস্তি রসিদ পাওয়া যায়নি।</div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5">সদস্য</th>
                      <th className="px-4 py-2.5">রসিদ ও মাধ্যম</th>
                      <th className="px-4 py-2.5">তারিখ ও সময়</th>
                      <th className="px-4 py-2.5">আদায়কারী</th>
                      <th className="px-4 py-2.5 text-right">পরিমাণ</th>
                      <th className="px-4 py-2.5 text-right">প্রিন্ট</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {drilldownModal.items.map((ins) => {
                      const matchedMember = members.find((m) => Number(m.id) === Number(ins.member_id));
                      const matchedLoan = matchedMember?.loans?.find((l) => Number(l.id) === Number(ins.loan_id));
                      return (
                        <tr key={ins.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (matchedMember) {
                                  setDrilldownModal(null);
                                  openMemberProfile(matchedMember);
                                }
                              }}
                              className="font-semibold text-slate-900 hover:text-[#0B5D38] hover:underline text-left"
                            >
                              {ins.member_name}
                            </button>
                            <div className="text-[11px] font-mono text-slate-500">
                              {ins.member_no} · {ins.loan_code}
                            </div>
                          </td>
                          <td className="px-4 py-2 font-mono text-slate-600">
                            <div>{ins.receipt_no}</div>
                            <div className="text-[10px] text-slate-500 uppercase">{ins.payment_method}</div>
                          </td>
                          <td className="px-4 py-2 font-num tabular-nums text-slate-600 whitespace-nowrap">
                            {formatBanglaDateTime(ins.paid_at)}
                          </td>
                          <td className="px-4 py-2 text-slate-700">{ins.collected_by}</td>
                          <td className="px-4 py-2 text-right font-num tabular-nums font-bold text-[#0B5D38]">
                            {formatBDT(ins.amount)}
                          </td>
                          <td className="px-4 py-2 text-right">
                            {matchedMember && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPrintData({
                                    member: matchedMember,
                                    loan: matchedLoan || matchedMember.loans?.[0],
                                    allLoans: matchedMember.loans || [],
                                    installment: ins,
                                    allInstallments: matchedMember.recentInstallments,
                                  })
                                }
                                className="p-1.5 text-slate-600 hover:text-[#0B5D38] bg-slate-100 hover:bg-slate-200 rounded"
                                title="রসিদ প্রিন্ট"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bangla Font Preview & Switcher Modal */}
      {showFontCompare && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowFontCompare(false);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">বাংলা ফন্ট প্রিভিউ ও নির্বাচন</h3>
                <p className="text-xs text-slate-500">আপনার পছন্দের বাংলা ফন্টটি বেছে নিন—সমস্ত সংখ্যায় সমান প্রস্থের ডিজিট থাকবে</p>
              </div>
              <button
                type="button"
                onClick={() => setShowFontCompare(false)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 overflow-y-auto flex-1">
              {(
                [
                  {
                    id: 'noto',
                    name: 'Noto Sans Bengali',
                    bn: 'নোটো স্যান্স বাংলা (প্রস্তাবিত)',
                    family: '"Noto Sans Bengali", sans-serif',
                    note: 'সবচেয়ে নির্ভুল যুক্তবর্ণ (ব্যালেন্স, রেফারেন্স) ও স্পষ্ট প্রিন্টের জন্য আদর্শ',
                  },
                  {
                    id: 'anek',
                    name: 'Anek Bangla',
                    bn: 'অনেক বাংলা',
                    family: '"Anek Bangla", sans-serif',
                    note: 'আধুনিক জ্যামিতিক গড়ন ও স্পষ্ট শিরোনামের জন্য উপযোগী',
                  },
                  {
                    id: 'hind',
                    name: 'Hind Siliguri',
                    bn: 'হিন্দ শিলিগুড়ি',
                    family: '"Hind Siliguri", sans-serif',
                    note: 'গোলাকার ড্যাশবোর্ড স্টাইল (কিছু বোল্ড যুক্তবর্ণে ভিন্নতা থাকতে পারে)',
                  },
                ] as const
              ).map((item) => {
                const selected = fontPreset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setFontPreset(item.id);
                      setShowFontCompare(false);
                    }}
                    style={{ fontFamily: item.family }}
                    className={`text-left p-4 rounded-xl border-2 transition-colors space-y-2 ${
                      selected
                        ? 'border-[#0B5D38] bg-emerald-50/50'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.bn}</span>
                      {selected && <Check className="w-4 h-4 text-[#0B5D38]" />}
                    </div>
                    <div className="text-lg font-bold text-[#0B5D38] tabular-nums">৳২৫,৪৫,৫০০</div>
                    <div className="text-xs text-slate-700 leading-relaxed">
                      হাতে নগদ ব্যালেন্স · কিস্তি আদায় ১২/১২।
                    </div>
                    <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">{item.note}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Early Loan Settlement / Rebate Modal */}
      {settleTargetLoan && (() => {
        const rem = Math.max(0, Number(settleTargetLoan.loan.total_payable || 0) - Number(settleTargetLoan.loan.paid_amount || 0));
        const rebateVal = Math.max(0, Math.min(rem, Math.round(Number(settleRebate || 0))));
        const netPayable = Math.max(0, rem - rebateVal);
        return (
          <div
            className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSettleTargetLoan(null);
            }}
          >
            <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">আগেভাগে ঋণ নিষ্পত্তি ও ছাড়</h3>
                  <p className="text-xs text-slate-500 truncate">
                    {settleTargetLoan.member.name} ({settleTargetLoan.member.member_no}) · {settleTargetLoan.loan.loan_code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettleTargetLoan(null)}
                  className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSettleLoanEarly} className="p-4 sm:p-5 space-y-3.5 text-xs overflow-y-auto flex-1">
                <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg font-num tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500">বর্তমান বকেয়া</div>
                    <div className="font-bold text-slate-900 text-sm">{formatBDT(rem)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">ছাড় (Rebate)</div>
                    <div className="font-bold text-amber-700 text-sm">{formatBDT(rebateVal)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">নিট আদায়</div>
                    <div className="font-bold text-[#0B5D38] text-sm">{formatBDT(netPayable)}</div>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">সার্ভিস চার্জ / সুদ ছাড় (৳)</label>
                  <input
                    type="number"
                    min={0}
                    max={rem}
                    value={settleRebate}
                    onChange={(e) => setSettleRebate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">মাধ্যম</label>
                    <select
                      value={settleMethod}
                      onChange={(e) => setSettleMethod(e.target.value as typeof settleMethod)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="cash">নগদ ক্যাশ</option>
                      <option value="bkash">বিকাশ</option>
                      <option value="nagad">নগদ (Nagad)</option>
                      <option value="rocket">রকেট</option>
                      <option value="bank">ব্যাংক</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">TrxID (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={settleTrxId}
                      onChange={(e) => setSettleTrxId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">মন্তব্য</label>
                  <input
                    type="text"
                    value={settleNotes}
                    onChange={(e) => setSettleNotes(e.target.value)}
                    placeholder="আগেভাগে এককালীন পরিশোধ"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                {modalError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700">{modalError}</div>
                )}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSettleTargetLoan(null)}
                    className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAction}
                    className="flex-1 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-50"
                  >
                    {submittingAction ? 'নিষ্পত্তি হচ্ছে...' : `চূড়ান্ত নিষ্পত্তি (${formatBDT(netPayable)})`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Attached Document / NID Lightbox Modal */}
      {docPreview && (
        <div
          className="fixed inset-0 z-[75] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDocPreview(null);
          }}
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div className="text-sm font-bold text-slate-900 truncate">{docPreview.title}</div>
              <button
                type="button"
                onClick={() => setDocPreview(null)}
                className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 bg-white border border-slate-300 rounded-lg shrink-0"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center flex-1 min-h-0 overflow-auto">
              <img
                src={docPreview.url}
                alt={docPreview.title}
                className="max-w-full max-h-[68vh] object-contain rounded-lg border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {printData && <PrintModal data={printData} onClose={() => setPrintData(null)} allowSealToggle />}
      <QrScannerModal
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onDetected={handleQrMemberDetected}
      />
      <LoanClearanceModal
        member={nocTarget?.member || null}
        loan={nocTarget?.loan || null}
        installments={nocTarget?.member.recentInstallments}
        totalClosedLoansCount={nocTarget?.member.loans?.filter((l) => l.status === 'closed').length}
        onClose={() => setNocTarget(null)}
      />
      {isAdminAccess && (
        <CredentialSheetModal
          open={credSheetOpen}
          initialTab={credSheetTab}
          authToken={authToken}
          onClose={() => setCredSheetOpen(false)}
          onDataChanged={() => {
            void refreshAll();
          }}
        />
      )}

      {/* Sticky Mobile Bottom Quick Navigation Bar (< 1024px) */}
      <nav
        aria-label="মোবাইল দ্রুত নেভিগেশন"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-14 px-1"
      >
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'overview' ? 'text-[#0B5D38]' : 'text-slate-500'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>ড্যাশবোর্ড</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('members')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'members' ? 'text-[#0B5D38]' : 'text-slate-500'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>গ্রাহক</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('collection')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'collection' ? 'text-[#0B5D38]' : 'text-slate-500'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>কালেকশন</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
            activeTab === 'payments' ? 'text-[#0B5D38]' : 'text-slate-500'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>পেমেন্ট</span>
          {pendingPayments.length > 0 && (
            <span className="absolute top-1 right-3 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
              {toBanglaDigits(pendingPayments.length)}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-600"
        >
          <Menu className="w-4 h-4" />
          <span>সব মেনু</span>
        </button>
      </nav>

      {/* Permanent Member Delete Confirmation Modal */}
      {confirmDeleteMemberTarget && (() => {
        const targetLoans = confirmDeleteMemberTarget.loans || [];
        const targetInsts = confirmDeleteMemberTarget.recentInstallments || [];
        return (
          <div
            className="fixed inset-0 z-[70] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deletingMember) setConfirmDeleteMemberTarget(null);
            }}
          >
            <div className="bg-white rounded-2xl border border-red-200 w-full max-w-md max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 bg-red-50 border-b border-red-200 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                  <span>গ্রাহক স্থায়ীভাবে মুছে ফেলুন</span>
                </div>
                <button
                  type="button"
                  disabled={deletingMember}
                  onClick={() => setConfirmDeleteMemberTarget(null)}
                  className="p-1.5 text-red-700 hover:bg-red-100 bg-white border border-red-200 rounded-lg shrink-0 disabled:opacity-50"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 sm:p-5 space-y-3 text-xs text-slate-700 leading-relaxed overflow-y-auto flex-1">
                <p>
                  আপনি কি নিশ্চিতভাবে{' '}
                  <strong className="text-slate-900">{confirmDeleteMemberTarget.name}</strong> (সিরিয়াল:{' '}
                  <strong className="font-mono text-[#0B5D38]">{confirmDeleteMemberTarget.member_no}</strong>) এর
                  সম্পূর্ণ রেকর্ড মুছে ফেলতে চান?
                </p>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-[11px]">
                  <div>
                    • সংশ্লিষ্ট ঋণ: <strong>{toBanglaDigits(targetLoans.length)}টি</strong>
                  </div>
                  <div>
                    • সংশ্লিষ্ট কিস্তি রেকর্ড: <strong>{toBanglaDigits(targetInsts.length)}টি</strong>
                  </div>
                  <div className="text-emerald-800 font-semibold pt-1">
                    ✓ মুছে ফেললে সিরিয়াল নম্বর{' '}
                    <span className="font-mono">{confirmDeleteMemberTarget.member_no}</span> খালি হয়ে যাবে এবং
                    নতুন এন্ট্রিতে পুনরায় ব্যবহার করা যাবে।
                  </div>
                </div>
                <p className="text-[11px] text-red-700 font-medium">
                  সতর্কতা: এই কাজটি পূর্বাবস্থায় ফেরানো যাবে না। অডিট লগে এই মুছে ফেলার রেকর্ড সংরক্ষিত থাকবে।
                </p>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={deletingMember}
                    onClick={() => setConfirmDeleteMemberTarget(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    বাতিল করুন
                  </button>
                  <button
                    type="button"
                    disabled={deletingMember}
                    onClick={() => handleDeleteMember(confirmDeleteMemberTarget)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deletingMember ? 'মুছে ফেলা হচ্ছে...' : 'হ্যাঁ, সম্পূর্ণ মুছুন'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Bulk 6-Digit Member PIN Generator & Printable A4 Slips Modal */}
      {bulkPinModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !bulkPinLoading) setBulkPinModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="no-print px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <KeyRound className="w-4 h-4 text-[#0B5D38] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    সকল সদস্যের ৬ সংখ্যার পাসওয়ার্ড ও স্লিপ প্রিন্ট
                  </div>
                  <div className="text-[11px] text-slate-500">
                    পিন শুধু অ্যাডমিন থেকে তৈরি হবে · ৫ বার ভুল দিলে ১৫ মিনিট লক থাকবে
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={bulkPinLoading}
                onClick={() => setBulkPinModalOpen(false)}
                className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg shrink-0 disabled:opacity-50"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <div className="no-print bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="text-xs font-bold text-slate-900">কোন সদস্যদের জন্য ৬ সংখ্যার পিন তৈরি করবেন?</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                      bulkPinMode === 'missing'
                        ? 'bg-emerald-50 border-[#0B5D38] text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="bulkPinMode"
                      checked={bulkPinMode === 'missing'}
                      onChange={() => setBulkPinMode('missing')}
                      className="mt-0.5 accent-[#0B5D38]"
                    />
                    <span>
                      <strong className="block">শুধু বাকি সদস্য (নিরাপদ)</strong>
                      <span className="text-[11px] text-slate-500">
                        যাদের আগে কোনো পাসওয়ার্ড তৈরি হয়নি, শুধু তাদের জন্য নতুন পিন বানাবে।
                      </span>
                    </span>
                  </label>
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                      bulkPinMode === 'all'
                        ? 'bg-amber-50 border-amber-500 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="bulkPinMode"
                      checked={bulkPinMode === 'all'}
                      onChange={() => setBulkPinMode('all')}
                      className="mt-0.5 accent-amber-600"
                    />
                    <span>
                      <strong className="block">সকল সদস্য (রিসেটসহ)</strong>
                      <span className="text-[11px] text-slate-500">
                        সবার পুরোনো পিন বদলে নতুন ৬ সংখ্যার পিন তৈরি করবে ও লক খুলে দেবে।
                      </span>
                    </span>
                  </label>
                </div>

                {bulkPinError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium">
                    {bulkPinError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={bulkPinLoading}
                    onClick={handleBulkGeneratePins}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {bulkPinLoading
                      ? bulkPinProgress
                        ? `তৈরি হচ্ছে (${toBanglaDigits(bulkPinProgress.done)}/${toBanglaDigits(bulkPinProgress.total)})...`
                        : 'তৈরি হচ্ছে...'
                      : '৬ সংখ্যার পিন তৈরি করুন'}
                  </button>

                  {bulkPinResult && bulkPinResult.slips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportBulkPinsCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5 text-[#0B5D38]" />
                        CSV ডাউনলোড
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        স্লিপ প্রিন্ট করুন (A4)
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {bulkPinResult && (
                <div className="space-y-3">
                  <div className="no-print flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-[#0B5D38] font-semibold rounded-md">
                      তৈরি হয়েছে: {toBanglaDigits(bulkPinResult.generatedCount)} জন
                    </span>
                    <span className="px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-700 font-medium rounded-md">
                      আগেই ছিল (বাদ): {toBanglaDigits(bulkPinResult.skippedExistingCount)} জন
                    </span>
                    {bulkPinResult.skippedConflictCount > 0 && (
                      <span className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 font-medium rounded-md">
                        অ্যাডমিন/স্টাফ নম্বর মেলায় বাদ: {toBanglaDigits(bulkPinResult.skippedConflictCount)} জন
                      </span>
                    )}
                  </div>

                  {bulkPinResult.slips.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
                      নতুন কোনো পিন তৈরি করার মতো বাকি সদস্য পাওয়া যায়নি। সবার পিন নতুন করে বানাতে চাইলে &quot;সকল সদস্য (রিসেটসহ)&quot; নির্বাচন করুন।
                    </div>
                  ) : (
                    <div
                      id={isBulkPinPrinting ? 'print-surface' : undefined}
                      className="print-a4 space-y-3"
                    >
                      <div className="hidden print:flex items-center justify-between border-b-2 border-[#0B5D38] pb-2 mb-3">
                        <div>
                          <div className="text-sm font-bold text-[#0B5D38]">
                            সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — সদস্য লগইন পিন স্লিপ
                          </div>
                          <div className="text-[10px] text-slate-600">
                            বন্দর, নারায়ণগঞ্জ-১৪০০ · কেটে সদস্যদের হাতে দিন (গোপনীয়)
                          </div>
                        </div>
                        <div className="text-right text-[10px] text-slate-600">
                          <div>তারিখ: {formatBanglaDateTime(new Date().toISOString())}</div>
                          <div>মোট স্লিপ: {toBanglaDigits(bulkPinResult.slips.length)}টি</div>
                        </div>
                      </div>

                      <div className="no-print text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        গুরুত্বপূর্ণ: নিরাপত্তার কারণে এই পিনগুলো ডাটাবেজে এনক্রিপ্টেড থাকে, তাই এই উইন্ডো বন্ধ করার আগে স্লিপ প্রিন্ট বা CSV ডাউনলোড করে নিন।
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
                        {bulkPinResult.slips.map((slip) => (
                          <div
                            key={slip.memberId}
                            className="border border-dashed border-slate-400 rounded-lg p-3.5 bg-white break-inside-avoid space-y-2"
                          >
                            <div className="flex items-start justify-between border-b border-slate-200 pb-1.5">
                              <div>
                                <div className="text-xs font-bold text-[#0B5D38]">সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প</div>
                                <div className="text-[10px] text-slate-500">সদস্য লগইন স্লিপ (গোপনীয়)</div>
                              </div>
                              <div className="text-[11px] font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                                {slip.memberNo}
                              </div>
                            </div>
                            <div className="flex items-start justify-between gap-2 text-xs text-slate-800">
                              <div className="space-y-0.5 min-w-0">
                                <div className="font-bold text-slate-900">{slip.name}</div>
                                <div className="font-mono text-[11px]">মোবাইল: {slip.phone || '—'}</div>
                                <div className="text-[11px] text-slate-600">তত্ত্বাবধায়ক: {slip.operatorName}</div>
                              </div>
                              <div className="flex flex-col items-center shrink-0">
                                <QrCodeImg
                                  value={`${window.location.origin}/admin?qr=${encodeURIComponent(slip.memberNo)}`}
                                  size={56}
                                  className="border border-slate-200 p-0.5"
                                />
                                <span className="text-[8px] text-slate-500 mt-0.5">স্ক্যান কিস্তি</span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-300 rounded-md px-3 py-2">
                              <span className="text-[11px] font-semibold text-emerald-900">৬ সংখ্যার পিন:</span>
                              <span className="text-lg font-mono font-bold tracking-[0.2em] text-[#0B5D38]">
                                {slip.pin}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-600 leading-snug">
                              সদস্য পোর্টালে মোবাইল/সদস্য নং ও এই পিন দিয়ে কিস্তির হিসাব দেখুন। পরপর ৫ বার ভুল দিলে ১৫ মিনিট বন্ধ থাকবে।
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="no-print px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end shrink-0">
              <button
                type="button"
                disabled={bulkPinLoading}
                onClick={() => setBulkPinModalOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg disabled:opacity-50"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
