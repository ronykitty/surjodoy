export type UserRole = 'superadmin' | 'admin' | 'staff' | 'viewer' | 'investor' | 'member';

export interface AuthUser {
  id: number;
  email: string;
  username: string;
  phone: string;
  role: UserRole;
  fullName: string;
  photoUrl: string;
  permissions?: Record<string, boolean>;
  isPreview?: boolean;
  is_hidden?: number;
}

export interface LoanRecord {
  id: number;
  member_id: number;
  loan_code: string;
  principal_amount: number;
  interest_rate: number;
  total_payable: number;
  installment_amount: number;
  total_installments: number;
  paid_installments: number;
  paid_amount: number;
  frequency: 'weekly' | 'monthly' | 'daily';
  start_date: string;
  next_due_date: string;
  status: 'active' | 'closed' | 'overdue';
  purpose: string;
  guarantor_name?: string;
  guarantor_phone?: string;
  guarantor_nid?: string;
  guarantor_relation?: string;
  document_url?: string;
  rebate_amount?: number;
  operator_name?: string;
  notes?: string;
}

export interface InstallmentRecord {
  id: number;
  loan_id: number;
  member_id: number;
  installment_no: number;
  amount: number;
  paid_at: string;
  payment_method: 'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank' | 'bangla_qr';
  trx_id: string;
  collected_by: string;
  receipt_no: string;
  notes: string;
  loan_code?: string;
  member_name?: string;
  member_no?: string;
  member_phone?: string;
  member_photo?: string;
}

export interface MemberRecord {
  id: number;
  member_no: string;
  name: string;
  father_or_husband: string;
  phone: string;
  email: string;
  nid: string;
  nid_doc_url?: string;
  address: string;
  occupation: string;
  photo_url: string;
  status: 'active' | 'completed' | 'overdue';
  joined_at: string;
  loans?: LoanRecord[];
  recentInstallments?: InstallmentRecord[];
  hasPin?: boolean;
  pinIssuedAt?: string | null;
  pinIssuedBy?: string | null;
  pinLockedUntil?: string | null;
  failedLoginAttempts?: number;
}

export interface MonthLockRecord {
  ym: string;
  is_locked: number;
  locked_by: string;
  locked_at: string;
  unlocked_by: string;
  unlocked_at: string;
  note: string;
}

export interface ProfitDistributionRecord {
  id: number;
  period_label: string;
  total_pool: number;
  breakdown_json: string;
  note: string;
  distributed_by: string;
  created_at: string;
}

export interface PaymentRequestRecord {
  id: number;
  member_id: number;
  loan_id: number;
  amount: number;
  method: string;
  sender_phone: string;
  trx_id: string;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: string;
  reviewed_at: string;
  created_at: string;
  member_name?: string;
  member_no?: string;
  member_phone?: string;
  loan_code?: string;
}

export interface InvestorTransaction {
  id: number;
  investor_id: number;
  tx_type: 'deposit' | 'savings' | 'profit' | 'withdrawal';
  amount: number;
  note: string;
  tx_date: string;
  recorded_by: string;
}

export interface InvestorRecord {
  id: number;
  user_id: number | null;
  investor_code: string;
  full_name: string;
  father_name?: string;
  nid?: string;
  username: string;
  phone: string;
  email: string;
  photo_url: string;
  initial_capital?: number;
  monthly_savings?: number;
  invested_amount: number;
  share_percent: number;
  total_profit_earned: number;
  profit_withdrawn: number;
  joined_at: string;
  status: string;
  hasPassword?: boolean;
  pinIssuedAt?: string | null;
  pinIssuedBy?: string | null;
  operatedLoansCount?: number;
  operatedCompletedCount?: number;
  operatedActiveCount?: number;
  operatedPrincipalTotal?: number;
  transactions?: InvestorTransaction[];
}

export interface OtherLedgerEntry {
  id: number;
  entry_type: 'income' | 'expense';
  serial_no: number;
  entry_month: string;
  description: string;
  amount: number;
}

export interface FounderSavingRow {
  id?: number;
  month: string;
  faysal: number;
  noman: number;
  tajul: number;
  ikbal: number;
  mikail: number;
}

export interface AuditLogRecord {
  id: number;
  actor_email: string;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  before_json: string;
  after_json: string;
  created_at: string;
}

export interface TeamUserRecord {
  id: number;
  email: string | null;
  username: string | null;
  phone: string | null;
  full_name: string;
  role: UserRole;
  photo_url: string;
  permissions_json: string;
  is_active: number;
  is_hidden?: number;
  has_password?: number;
  pin_issued_at?: string | null;
  pin_issued_by?: string | null;
  created_at: string;
}

export interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  location: string;
  imageUrl: string;
}

export interface ProgramItem {
  code: string;
  title: string;
  summary: string;
  highlight: string;
  imageUrl: string;
}

export interface AboutPillar {
  title: string;
  description: string;
}

export interface SiteContent {
  siteTitle: string;
  motto: string;
  heroBreadcrumb: string;
  heroSlides: HeroSlide[];
  about: {
    kicker: string;
    title: string;
    description: string;
    vision: string;
    established: string;
    imageUrl: string;
    pillars: AboutPillar[];
  };
  whatWeDo: {
    kicker: string;
    title: string;
    subtitle: string;
    programs: ProgramItem[];
  };
  whereWeWork: {
    kicker: string;
    title: string;
    description: string;
    imageUrl: string;
    regions: string[];
  };
  contact: {
    kicker: string;
    title: string;
    description: string;
    address: string;
    phone: string;
    whatsapp: string;
    email: string;
    hours: string;
    bkashMerchant: string;
    bkashType?: string;
    bkashPaymentLink?: string;
    nagadMerchant: string;
    nagadType?: string;
    nagadPaymentLink?: string;
    rocketMerchant?: string;
    rocketType?: string;
    bankDetails?: string;
    bankName?: string;
    bankBranch?: string;
    bankAccountName?: string;
    bankAccountNumber?: string;
    bankRoutingNumber?: string;
    bankPaymentLink?: string;
    banglaQrMerchant?: string;
    banglaQrImageUrl?: string;
    banglaQrNote?: string;
    directPaymentLink?: string;
    paymentInstruction?: string;
  };
}

export interface VisitorActivityItem {
  id: number;
  member_id: number | null;
  member_no: string;
  member_name: string;
  action: 'MEMBER_LOGIN' | 'MEMBER_PORTAL_VIEW' | 'MEMBER_TRACK' | 'PAYMENT_REQUEST' | string;
  details: string;
  device_type: string;
  activity_date: string;
  created_at: string;
}

export interface VisitorMemberSummaryItem {
  memberId: number | null;
  memberNo: string;
  memberName: string;
  lastActiveAt: string;
  lastAction: string;
  deviceType: string;
  loginCount: number;
  totalActions: number;
  daysSinceActive: number;
}

export interface VisitorAnalytics {
  todayVisits: number;
  weekVisits: number;
  monthVisits: number;
  totalUniqueVisitors: number;
  totalVisitDays: number;
  totalPageHits: number;
  todayMemberLogins: number;
  uniqueMembersLoggedIn: number;
  totalMembers: number;
  dailySeries: Array<{
    date: string;
    visitors: number;
    memberLogins: number;
    hits: number;
  }>;
  deviceBreakdown: {
    mobile: number;
    tablet: number;
    desktop: number;
  };
  recentActivities: VisitorActivityItem[];
  memberSummary: VisitorMemberSummaryItem[];
}

