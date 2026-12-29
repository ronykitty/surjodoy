import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  DB_PATH,
  IS_POSTGRES,
  IS_VERCEL,
  POSTGRES_CONFIG_REASON,
  POSTGRES_CONFIG_VALID,
  POSTGRES_HOST,
  POSTGRES_SOURCE_VAR,
  dbAll,
  dbGet,
  dbInsert,
  dbRun,
  getDbTablesInfo,
  hashPassword,
  initDatabase,
  loadPdfSeed,
  logAudit,
  logMemberActivity,
  runReadOnlySql,
  verifyPassword,
} from './db.ts';
import { DEFAULT_SITE_CONTENT, type SiteContent } from './siteContent.ts';

const BD_PHONE_ERROR_BN =
  'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (013, 014, 015, 016, 017, 018 বা 019 দিয়ে শুরু)।';

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

function normalizeBdPhone(raw: string | null | undefined): string {
  const ascii = String(raw || '').replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] ?? d);
  let digits = ascii.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) digits = digits.slice(2);
  else if (digits.startsWith('88') && digits.length === 13) digits = digits.slice(2);
  return digits;
}

function isPlaceholderBdPhone(raw: string | null | undefined): boolean {
  return /^01700000\d{3}$/.test(normalizeBdPhone(raw));
}

function isValidBdPhone(raw: string | null | undefined): boolean {
  const digits = normalizeBdPhone(raw);
  return /^01[3-9]\d{8}$/.test(digits) && !isPlaceholderBdPhone(digits);
}

function resolveLocalDevSecret(): string {
  const keyFile = path.join(path.dirname(DB_PATH), '.local-vault-secret');
  try {
    if (fs.existsSync(keyFile)) {
      const existing = fs.readFileSync(keyFile, 'utf8').trim();
      if (/^[a-f0-9]{64}$/i.test(existing)) return existing;
    }
    const dir = path.dirname(keyFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  (process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.VERCEL_PROJECT_ID
    ? crypto
        .createHash('sha256')
        .update(
          process.env.POSTGRES_URL ||
            process.env.DATABASE_URL ||
            process.env.VERCEL_PROJECT_ID ||
            ''
        )
        .digest('hex')
    : resolveLocalDevSecret());
const SUPERADMIN_EMAIL = 'burhanuddinrony@gmail.com';

const PIN_VAULT_SECRET =
  process.env.PIN_VAULT_KEY?.trim() ||
  process.env.SESSION_SECRET?.trim() ||
  SESSION_SECRET;
const PIN_VAULT_KEY_BUF = crypto
  .createHash('sha256')
  .update(`surjodoy-pin-vault:${PIN_VAULT_SECRET}`)
  .digest();

function encryptIssuedCredential(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', PIN_VAULT_KEY_BUF, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptIssuedCredential(payload: string | null | undefined): string | null {
  if (!payload || typeof payload !== 'string' || !payload.startsWith('v1:')) return null;
  try {
    const parts = payload.split(':');
    if (parts.length !== 4) return null;
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const enc = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', PIN_VAULT_KEY_BUF, iv);
    decipher.setAuthTag(tag);
    const out = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    return out || null;
  } catch {
    return null;
  }
}

interface SessionPayload {
  userId: number;
  email: string;
  username: string;
  role: string;
  fullName: string;
  exp: number;
  isPreview?: boolean;
  realRole?: string;
}

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const unknownLoginAttempts = new Map<string, { count: number; lockedUntil: number }>();

function generateSixDigitPin(): string {
  return String(crypto.randomInt(100000, 1000000));
}

interface AuthedRequest extends Request {
  auth?: SessionPayload;
}

function wrap(
  fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void> | void
) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function signToken(payload: Omit<SessionPayload, 'exp'>, ttlMs = 1000 * 60 * 60 * 24 * 7): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

const AUTH_CACHE_TTL_MS = 8000;
const authUserCache = new Map<
  number,
  {
    expiresAt: number;
    user: {
      id: number;
      role: string;
      is_active: number;
      email: string | null;
      username: string | null;
      full_name: string;
    };
  }
>();

function invalidateAuthUserCache(userId?: number): void {
  if (typeof userId === 'number') {
    authUserCache.delete(userId);
  } else {
    authUserCache.clear();
  }
}

function isSuperActor(auth?: SessionPayload): boolean {
  return Boolean(auth && (auth.role === 'superadmin' || auth.isPreview));
}

function requireAuth(roles?: string[]) {
  return wrap(async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = token ? verifyToken(token) : null;
    if (!session) {
      res.status(401).json({ error: 'অননুমোদিত প্রবেশ। অনুগ্রহ করে সাইন-ইন করুন।' });
      return;
    }

    const now = Date.now();
    const cached = authUserCache.get(session.userId);
    let dbUser = cached && cached.expiresAt > now ? cached.user : undefined;

    if (!dbUser) {
      dbUser = await dbGet<{
        id: number;
        role: string;
        is_active: number;
        email: string | null;
        username: string | null;
        full_name: string;
      }>('SELECT id, role, is_active, email, username, full_name FROM users WHERE id = ?', [session.userId]);
      if (dbUser) {
        authUserCache.set(session.userId, { user: dbUser, expiresAt: now + AUTH_CACHE_TTL_MS });
      }
    }

    if (!dbUser || Number(dbUser.is_active) !== 1) {
      authUserCache.delete(session.userId);
      res.status(403).json({ error: 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে।' });
      return;
    }

    const isValidPreview = Boolean(session.isPreview && dbUser.role === 'superadmin');
    const effectiveRole = isValidPreview ? 'admin' : dbUser.role;

    req.auth = {
      userId: Number(dbUser.id),
      email: isValidPreview ? 'admin-preview@surjodoy.local' : dbUser.email || '',
      username: isValidPreview ? 'admin_preview' : dbUser.username || '',
      role: effectiveRole,
      fullName: isValidPreview ? 'অ্যাডমিন প্রিভিউ' : dbUser.full_name,
      exp: session.exp,
      isPreview: isValidPreview || undefined,
      realRole: isValidPreview ? 'superadmin' : undefined,
    };

    if (roles && !roles.includes(effectiveRole)) {
      res.status(403).json({ error: 'এই অংশে প্রবেশের অনুমতি আপনার নেই।' });
      return;
    }
    next();
  });
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr || Date.now());
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayYmDhaka(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 7);
}

function todayIsoDhaka(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

function detectDeviceType(userAgent?: string): 'Mobile' | 'Tablet' | 'Desktop' {
  const ua = String(userAgent || '').toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua)) return 'Tablet';
  if (/mobi|android|iphone|ipod|blackberry|opera mini|iemobile/.test(ua)) return 'Mobile';
  return 'Desktop';
}

const memberActivityDedupe = new Map<string, number>();
const MEMBER_ACTIVITY_DEDUPE_MS = 10 * 60 * 1000;

function shouldLogDedupedMemberActivity(memberId: number, action: string): boolean {
  const key = `${memberId}:${action}`;
  const now = Date.now();
  const prev = memberActivityDedupe.get(key) || 0;
  if (now - prev < MEMBER_ACTIVITY_DEDUPE_MS) return false;
  memberActivityDedupe.set(key, now);
  if (memberActivityDedupe.size > 2000) {
    for (const [k, ts] of memberActivityDedupe) {
      if (now - ts > MEMBER_ACTIVITY_DEDUPE_MS) memberActivityDedupe.delete(k);
    }
  }
  return true;
}

async function getMonthLockStatus(ym: string): Promise<{
  ym: string;
  is_locked: number;
  locked_by: string;
  locked_at: string;
  note: string;
} | null> {
  if (!/^\d{4}-\d{2}$/.test(ym)) return null;
  const row = await dbGet<{
    ym: string;
    is_locked: number;
    locked_by: string;
    locked_at: string;
    note: string;
  }>('SELECT ym, is_locked, locked_by, locked_at, note FROM month_locks WHERE ym = ?', [ym]);
  if (row && Number(row.is_locked) === 1) return row;
  return null;
}

function sendMonthLockedError(res: Response, ym: string, note?: string) {
  res.status(423).json({
    error: `${ym} মাসটি বর্তমানে ক্লোজ (লক) করা আছে। মানবিক বা জরুরি কারণে এন্ট্রি করতে চাইলে রিপোর্ট ট্যাব থেকে মাসটি আনলক করুন${note ? ` (${note})` : ''}।`,
    code: 'MONTH_LOCKED',
    ym,
  });
}

async function recomputeLoanAndMemberTotals(loanId: number): Promise<{
  paidAmount: number;
  paidInstallments: number;
  status: string;
}> {
  const loan = await dbGet<{
    id: number;
    member_id: number;
    total_payable: number;
    total_installments: number;
    status: string;
  }>('SELECT id, member_id, total_payable, total_installments, status FROM loans WHERE id = ?', [loanId]);

  if (!loan) return { paidAmount: 0, paidInstallments: 0, status: 'active' };

  const stats = await dbGet<{ cnt: string | number; total: string | number }>(
    'SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as total FROM installments WHERE loan_id = ?',
    [loanId]
  );
  const exactPaid = Number(stats?.total || 0);
  const exactCount = Math.min(Number(loan.total_installments || 12), Number(stats?.cnt || 0));
  const nextStatus = exactPaid >= Number(loan.total_payable) ? 'closed' : loan.status === 'overdue' ? 'overdue' : 'active';

  await dbRun('UPDATE loans SET paid_amount = ?, paid_installments = ?, status = ? WHERE id = ?', [
    exactPaid,
    exactCount,
    nextStatus,
    loanId,
  ]);

  const openLoansRow = await dbGet<{ cnt: string | number }>(
    "SELECT COUNT(*) as cnt FROM loans WHERE member_id = ? AND status != 'closed'",
    [loan.member_id]
  );
  const hasOpen = Number(openLoansRow?.cnt || 0) > 0;
  await dbRun('UPDATE members SET status = ? WHERE id = ?', [hasOpen ? 'active' : 'completed', loan.member_id]);

  return { paidAmount: exactPaid, paidInstallments: exactCount, status: nextStatus };
}

async function generateMemberNo(): Promise<string> {
  const rows = await dbAll<{ member_no: string }>('SELECT member_no FROM members');
  let maxNum = 162;
  for (const r of rows) {
    const m = /^SMP-(\d+)$/i.exec(String(r.member_no || '').trim());
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `SMP-${String(maxNum + 1).padStart(2, '0')}`;
}

async function generateLoanCode(): Promise<string> {
  const rows = await dbAll<{ loan_code: string }>('SELECT loan_code FROM loans');
  let maxNum = 162;
  for (const r of rows) {
    const m = /^SMP-(\d+)$/i.exec(String(r.loan_code || '').trim());
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `SMP-${String(maxNum + 1).padStart(2, '0')}`;
}

async function notifyWhatsAppIfConfigured(memberId: number | null, phone: string, message: string): Promise<void> {
  await dbRun(
    `INSERT INTO notifications (member_id, channel, recipient_phone, message, status)
     VALUES (?, 'whatsapp', ?, ?, ?)`,
    [memberId, phone, message, process.env.WHATSAPP_WEBHOOK_URL ? 'dispatched' : 'ready_link']
  );

  const webhook = process.env.WHATSAPP_WEBHOOK_URL;
  if (webhook) {
    try {
      const parsed = new URL(webhook);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        await fetch(webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, message }),
        });
      }
    } catch {
      // Non-blocking notification webhook failure
    }
  }
}

function normalizeLoanRow(l: Record<string, unknown>) {
  return {
    ...l,
    id: Number(l.id),
    member_id: Number(l.member_id),
    principal_amount: Number(l.principal_amount || 0),
    interest_rate: Number(l.interest_rate || 0),
    total_payable: Number(l.total_payable || 0),
    installment_amount: Number(l.installment_amount || 0),
    total_installments: Number(l.total_installments || 0),
    paid_installments: Number(l.paid_installments || 0),
    paid_amount: Number(l.paid_amount || 0),
    rebate_amount: Number(l.rebate_amount || 0),
  };
}

function normalizeInstallmentRow(i: Record<string, unknown>) {
  return {
    ...i,
    id: Number(i.id),
    loan_id: Number(i.loan_id),
    member_id: Number(i.member_id),
    installment_no: Number(i.installment_no || 0),
    amount: Number(i.amount || 0),
  };
}

function normalizeInvestorRow(inv: Record<string, unknown>) {
  return {
    ...inv,
    id: Number(inv.id),
    user_id: inv.user_id !== null && inv.user_id !== undefined ? Number(inv.user_id) : null,
    initial_capital: Number(inv.initial_capital || 0),
    monthly_savings: Number(inv.monthly_savings || 0),
    invested_amount: Number(inv.invested_amount || 0),
    share_percent: Number(inv.share_percent || 0),
    total_profit_earned: Number(inv.total_profit_earned || 0),
    profit_withdrawn: Number(inv.profit_withdrawn || 0),
  };
}

function normalizeInvestorTxRow(t: Record<string, unknown>) {
  return {
    ...t,
    id: Number(t.id),
    investor_id: Number(t.investor_id),
    amount: Number(t.amount || 0),
  };
}

function computeSeedBaselines() {
  const seed = loadPdfSeed();
  const seedMeta = seed?.meta;
  const baseCapital = Number(seedMeta?.totalCapital ?? 1361000);
  const baseDisbursed = seed?.loans?.length
    ? seed.loans.reduce((s, l) => s + Number(l.principal || 0), 0)
    : 6215000;
  const baseCollected = seed?.loans?.length
    ? seed.loans.reduce((s, l) => s + Number(l.totalPaid || 0), 0)
    : 4903500;
  const baseOtherIncome = Number(seedMeta?.otherIncomeTotal ?? 40800);
  const baseOtherExpense = Number(seedMeta?.otherExpenseTotal ?? 42000);
  const baseCashBalance = Number(seedMeta?.currentBalance ?? 4500);
  const baseExpectedCollection = Number(seedMeta?.nextMonthExpectedCollection ?? 374000);
  const baseEstimatedRisk = Number(seedMeta?.nextMonthEstimatedRisk ?? 56100);
  const baseCompletedProfitNote = Number(seedMeta?.completedProfitNote ?? 247500);
  const baseClosedProfit = seed?.loans?.length
    ? seed.loans
        .filter((l) => l.status === 'closed')
        .reduce((s, l) => s + (Number(l.totalPayable || 0) - Number(l.principal || 0)), 0)
    : 505000;
  const baseNextDue = seed?.loans?.length
    ? seed.loans
        .filter((l) => l.status !== 'closed')
        .reduce((s, l) => {
          const instCount = l.installments.length;
          const totalInst = Math.max(12, instCount);
          const instAmt = Math.round(Number(l.totalPayable || 0) / totalInst);
          const rem = Math.max(0, Number(l.remaining || 0));
          return s + Math.min(rem, instAmt);
        }, 0)
    : 374000;

  return {
    seedMeta,
    baseCapital,
    baseDisbursed,
    baseCollected,
    baseOtherIncome,
    baseOtherExpense,
    baseCashBalance,
    baseExpectedCollection,
    baseEstimatedRisk,
    baseNextDue,
    baseCompletedProfitNote,
    baseClosedProfit,
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Ensure DB schema & seed exist and prevent cross-user response caching on all /api routes
  app.use(
    '/api',
    wrap(async (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('Vary', 'Authorization');
      if (req.path === '/health') {
        next();
        return;
      }
      await initDatabase();
      next();
    })
  );

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'surjodoy-microfinance',
      dbEngine: IS_POSTGRES ? 'postgres' : 'sqlite',
      hasPostgresEnv: IS_POSTGRES,
      postgresSourceVar: POSTGRES_SOURCE_VAR || null,
      postgresHost: POSTGRES_HOST || null,
      postgresConfigValid: POSTGRES_CONFIG_VALID,
      postgresConfigReason: POSTGRES_CONFIG_REASON || null,
      isVercel: IS_VERCEL,
      timestamp: new Date().toISOString(),
    });
  });

  // Lightweight Cross-Device Sync Status (opaque hashed dataVersion, zero PII/financial leakage)
  const serverBuildId = (() => {
    if (process.env.NODE_ENV !== 'production' && !IS_VERCEL) return 'dev';
    const rawSha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.BUILD_ID || '';
    if (rawSha) return rawSha.slice(0, 12);
    try {
      const versionFile = path.resolve(process.cwd(), 'dist', 'version.json');
      if (fs.existsSync(versionFile)) {
        const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf8')) as { buildId?: string };
        if (parsed?.buildId) return String(parsed.buildId).slice(0, 32);
      }
    } catch {
      // ignore unreadable version.json
    }
    return 'dev';
  })();
  let syncCache: { expiresAt: number; dataVersion: string; broadcastVersion: string } | null = null;
  const SYNC_CACHE_TTL_MS = 2000;

  app.get(
    '/api/sync/status',
    wrap(async (_req, res) => {
      const now = Date.now();
      if (syncCache && syncCache.expiresAt > now) {
        res.json({
          ok: true,
          buildId: serverBuildId,
          dataVersion: syncCache.dataVersion,
          broadcastVersion: syncCache.broadcastVersion,
          serverTime: new Date(now).toISOString(),
        });
        return;
      }

      const row = await dbGet<Record<string, unknown>>(`
        SELECT
          (SELECT COALESCE(MAX(id), 0) FROM audit_logs) AS a_id,
          (SELECT COUNT(*) FROM audit_logs) AS a_cnt,
          (SELECT COALESCE(MAX(id), 0) FROM installments) AS i_id,
          (SELECT COUNT(*) FROM installments) AS i_cnt,
          (SELECT COALESCE(SUM(amount), 0) FROM installments) AS i_sum,
          (SELECT COUNT(*) FROM payment_requests) AS p_cnt,
          (SELECT COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) FROM payment_requests) AS p_pend,
          (SELECT COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) FROM payment_requests) AS p_app,
          (SELECT COUNT(*) FROM loans) AS l_cnt,
          (SELECT COALESCE(SUM(paid_amount), 0) FROM loans) AS l_paid,
          (SELECT COUNT(*) FROM members) AS m_cnt,
          (SELECT COALESCE(MAX(updated_at), '') FROM site_settings) AS s_upd,
          (SELECT COALESCE(MAX(updated_at), '') FROM site_settings WHERE key = 'app_broadcast_version') AS b_ver,
          (SELECT COUNT(*) FROM investor_transactions) AS it_cnt,
          (SELECT COALESCE(MAX(id), 0) FROM investor_transactions) AS it_id,
          (SELECT COUNT(*) FROM other_ledger) AS ol_cnt,
          (SELECT COALESCE(SUM(amount), 0) FROM other_ledger) AS ol_sum
      `);

      const sig = row
        ? [
            row.a_id,
            row.a_cnt,
            row.i_id,
            row.i_cnt,
            row.i_sum,
            row.p_cnt,
            row.p_pend,
            row.p_app,
            row.l_cnt,
            row.l_paid,
            row.m_cnt,
            row.s_upd,
            row.it_cnt,
            row.it_id,
            row.ol_cnt,
            row.ol_sum,
          ].join('|')
        : 'empty';

      const dataVersion = crypto.createHash('sha256').update(sig).digest('hex').slice(0, 16);
      const broadcastVersion = String(row?.b_ver || '');
      syncCache = { expiresAt: now + SYNC_CACHE_TTL_MS, dataVersion, broadcastVersion };

      res.json({
        ok: true,
        buildId: serverBuildId,
        dataVersion,
        broadcastVersion,
        serverTime: new Date(now).toISOString(),
      });
    })
  );

  // Admin: Broadcast an immediate "New Update Available" banner to all connected devices
  app.post(
    '/api/admin/broadcast-update',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const nowIso = new Date().toISOString();
      const actor = req.auth!.email || req.auth!.username || req.auth!.fullName;
      const existing = await dbGet<{ key: string }>(
        "SELECT key FROM site_settings WHERE key = 'app_broadcast_version'"
      );
      if (existing) {
        await dbRun(
          `UPDATE site_settings SET value_json = ?, updated_by = ?, updated_at = ? WHERE key = 'app_broadcast_version'`,
          [JSON.stringify({ version: nowIso }), actor, nowIso]
        );
      } else {
        await dbRun(
          `INSERT INTO site_settings (key, value_json, updated_by, updated_at) VALUES ('app_broadcast_version', ?, ?, ?)`,
          [JSON.stringify({ version: nowIso }), actor, nowIso]
        );
      }
      syncCache = null;

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'BROADCAST_APP_UPDATE',
        entityType: 'site_settings',
        entityId: 'app_broadcast_version',
        details: `${req.auth!.fullName} সব ডিভাইসে নতুন আপডেট নোটিশ পাঠিয়েছেন।`,
      });

      res.json({ ok: true, broadcastVersion: nowIso });
    })
  );

  // Auth Status
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      supabaseUrl: process.env.VITE_SUPABASE_URL || '',
      postgresHost: POSTGRES_HOST || null,
      dbEngine: IS_POSTGRES ? 'postgres' : 'sqlite',
      isVercel: IS_VERCEL,
    });
  });

  // Authenticated Password Change
  app.post(
    '/api/auth/change-password',
    requireAuth(),
    wrap(async (req: AuthedRequest, res) => {
      if (req.auth!.isPreview) {
        res.status(403).json({ error: 'প্রিভিউ মোডে পাসওয়ার্ড পরিবর্তন করা যাবে না।' });
        return;
      }
      if (req.auth!.role === 'member') {
        res.status(403).json({
          error: 'সদস্যের পাসওয়ার্ড শুধুমাত্র অফিস/অ্যাডমিন থেকে অটো-জেনারেট করা হয়। প্রয়োজনে অফিসে যোগাযোগ করুন।',
        });
        return;
      }
      const { currentPassword, newPassword } = req.body as {
        currentPassword?: string;
        newPassword?: string;
      };
      if (!currentPassword || !newPassword || newPassword.length < 6) {
        res.status(400).json({ error: 'বর্তমান পাসওয়ার্ড এবং কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।' });
        return;
      }

      const dbUser = await dbGet<{
        id: number;
        email: string | null;
        username: string | null;
        password_hash: string | null;
      }>('SELECT id, email, username, password_hash FROM users WHERE id = ?', [req.auth!.userId]);
      if (!dbUser) {
        res.status(404).json({ error: 'ব্যবহারকারী পাওয়া যায়নি।' });
        return;
      }

      const safeEnvMatch = (input: string, envVal?: string) => {
        const trimmed = envVal?.trim();
        if (!trimmed) return false;
        const a = Buffer.from(input);
        const b = Buffer.from(trimmed);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
      };

      let validCurrent = dbUser.password_hash
        ? verifyPassword(currentPassword, dbUser.password_hash)
        : false;
      if (!validCurrent && dbUser.email?.toLowerCase() === SUPERADMIN_EMAIL) {
        validCurrent = safeEnvMatch(currentPassword, process.env.ADMIN_PASSCODE);
      } else if (
        !validCurrent &&
        !dbUser.password_hash &&
        (dbUser.email?.toLowerCase() === 'rommankhan94@gmail.com' ||
          dbUser.email?.toLowerCase() === 'noman@surjodoy.org' ||
          dbUser.username?.toLowerCase() === 'noman_founder')
      ) {
        validCurrent =
          safeEnvMatch(currentPassword, process.env.DEFAULT_ADMIN_PASSCODE) ||
          safeEnvMatch(currentPassword, process.env.NOMAN_ADMIN_PASSCODE);
      }

      if (!validCurrent) {
        res.status(401).json({ error: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
        return;
      }

      await dbRun('UPDATE users SET password_hash = ?, issued_cred_enc = NULL WHERE id = ?', [
        hashPassword(newPassword),
        dbUser.id,
      ]);
      invalidateAuthUserCache(dbUser.id);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'CHANGE_PASSWORD',
        entityType: 'user',
        entityId: String(dbUser.id),
        details: `${req.auth!.fullName} নিজের পাসওয়ার্ড পরিবর্তন করেছেন।`,
      });

      res.json({ ok: true, message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' });
    })
  );

  // Login (Email / Username / Phone + Password) with 5-attempt temporary lockout
  app.post(
    '/api/auth/login',
    wrap(async (req, res) => {
      const { identifier, password } = req.body as { identifier?: string; password?: string };
      if (!identifier || !password) {
        res.status(400).json({ error: 'সদস্য আইডি/মোবাইল/ইমেইল এবং পাসওয়ার্ড দিন।' });
        return;
      }

      const cleanId = identifier.trim();
      const throttleKey = `${req.ip || 'ip'}:${cleanId.toLowerCase()}`;
      const nowMs = Date.now();
      const memAttempt = unknownLoginAttempts.get(throttleKey);
      if (memAttempt && memAttempt.lockedUntil > nowMs) {
        const minsLeft = Math.max(1, Math.ceil((memAttempt.lockedUntil - nowMs) / 60000));
        res.status(429).json({
          error: `বারবার ভুল চেষ্টার কারণে লগইন সাময়িকভাবে বন্ধ আছে। ${minsLeft} মিনিট পর আবার চেষ্টা করুন।`,
        });
        return;
      }

      const user = await dbGet<{
        id: number;
        email: string | null;
        username: string | null;
        phone: string | null;
        password_hash: string | null;
        full_name: string;
        role: string;
        photo_url: string;
        permissions_json: string;
        is_active: number;
        failed_login_attempts?: number;
        locked_until?: string | null;
      }>(
        `SELECT id, email, username, phone, password_hash, full_name, role, photo_url, permissions_json, is_active,
                failed_login_attempts, locked_until
         FROM users
         WHERE LOWER(COALESCE(email, '')) = LOWER(?) OR LOWER(COALESCE(username, '')) = LOWER(?) OR phone = ?`,
        [cleanId, cleanId, cleanId]
      );

      if (!user) {
        const nextCount = (memAttempt?.count || 0) + 1;
        if (nextCount >= MAX_LOGIN_ATTEMPTS) {
          unknownLoginAttempts.set(throttleKey, { count: nextCount, lockedUntil: nowMs + LOCKOUT_DURATION_MS });
          res.status(429).json({
            error: 'পরপর ৫ বার ভুল তথ্য দেওয়ার কারণে লগইন ১৫ মিনিটের জন্য বন্ধ করা হয়েছে।',
          });
          return;
        }
        unknownLoginAttempts.set(throttleKey, { count: nextCount, lockedUntil: 0 });
        res.status(401).json({
          error: `সঠিক ইউজার তথ্য বা পাসওয়ার্ড পাওয়া যায়নি। (আরও ${MAX_LOGIN_ATTEMPTS - nextCount} বার ভুল হলে ১৫ মিনিট বন্ধ হবে)`,
        });
        return;
      }

      if (Number(user.is_active) !== 1) {
        res.status(403).json({ error: 'অ্যাকাউন্টটি স্থগিত করা হয়েছে।' });
        return;
      }

      if (user.locked_until) {
        const lockMs = Date.parse(user.locked_until);
        if (Number.isFinite(lockMs) && lockMs > nowMs) {
          const minsLeft = Math.max(1, Math.ceil((lockMs - nowMs) / 60000));
          res.status(429).json({
            error: `পরপর ৫ বার ভুল পাসওয়ার্ড দেওয়ার কারণে অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। ${minsLeft} মিনিট পর আবার চেষ্টা করুন অথবা অফিস থেকে নতুন পাসওয়ার্ড নিন।`,
          });
          return;
        }
      }

      let valid = false;
      const safeEnvMatch = (input: string, envVal?: string) => {
        const trimmed = envVal?.trim();
        if (!trimmed) return false;
        const a = Buffer.from(input);
        const b = Buffer.from(trimmed);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
      };

      if (user.email?.toLowerCase() === SUPERADMIN_EMAIL) {
        if (process.env.ADMIN_PASSCODE?.trim()) {
          valid = safeEnvMatch(password, process.env.ADMIN_PASSCODE);
        }
        if (!valid && user.password_hash) {
          valid = verifyPassword(password, user.password_hash);
        }
      } else {
        if (user.password_hash) {
          valid = verifyPassword(password, user.password_hash);
        } else if (
          user.email?.toLowerCase() === 'noman@surjodoy.org' ||
          user.username?.toLowerCase() === 'noman_founder'
        ) {
          valid =
            safeEnvMatch(password, process.env.NOMAN_ADMIN_PASSCODE) ||
            safeEnvMatch(password, process.env.DEFAULT_ADMIN_PASSCODE);
        } else if (user.email?.toLowerCase() === 'rommankhan94@gmail.com') {
          valid = safeEnvMatch(password, process.env.DEFAULT_ADMIN_PASSCODE);
        }
      }

      if (!valid) {
        const currentFailed =
          user.locked_until && Date.parse(user.locked_until) <= nowMs
            ? 0
            : Number(user.failed_login_attempts || 0);
        const nextFailed = currentFailed + 1;
        if (nextFailed >= MAX_LOGIN_ATTEMPTS) {
          const lockIso = new Date(nowMs + LOCKOUT_DURATION_MS).toISOString();
          await dbRun('UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?', [
            nextFailed,
            lockIso,
            user.id,
          ]);
          res.status(429).json({
            error: 'পরপর ৫ বার ভুল পাসওয়ার্ড দেওয়ার কারণে অ্যাকাউন্টটি ১৫ মিনিটের জন্য বন্ধ করা হয়েছে। জরুরি প্রয়োজনে অফিস থেকে নতুন পাসওয়ার্ড নিন।',
          });
          return;
        }
        await dbRun('UPDATE users SET failed_login_attempts = ? WHERE id = ?', [nextFailed, user.id]);
        const left = MAX_LOGIN_ATTEMPTS - nextFailed;
        res.status(401).json({
          error: `পাসওয়ার্ড সঠিক নয়। আরও ${left} বার ভুল হলে অ্যাকাউন্টটি ১৫ মিনিটের জন্য বন্ধ হবে।`,
        });
        return;
      }

      unknownLoginAttempts.delete(throttleKey);
      if (Number(user.failed_login_attempts || 0) > 0 || user.locked_until) {
        await dbRun('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?', [user.id]);
      }

      const token = signToken({
        userId: Number(user.id),
        email: user.email || '',
        username: user.username || '',
        role: user.role,
        fullName: user.full_name,
      });

      if (user.role === 'member') {
        const linkedMember = await dbGet<{ id: number; member_no: string; name: string }>(
          `SELECT id, member_no, name FROM members
           WHERE UPPER(member_no) = UPPER(?)
              OR (phone != '' AND phone = ?)
              OR (email != '' AND LOWER(email) = LOWER(?))
           LIMIT 1`,
          [user.username || '__none__', user.phone || '__none__', user.email || '__none__']
        );
        void logMemberActivity({
          memberId: linkedMember ? Number(linkedMember.id) : null,
          memberNo: linkedMember?.member_no || user.username || '',
          memberName: linkedMember?.name || user.full_name,
          action: 'MEMBER_LOGIN',
          details: 'সদস্য পোর্টালে লগইন করেছেন',
          deviceType: detectDeviceType(req.headers['user-agent']),
          activityDate: todayIsoDhaka(),
        });
      }

      res.json({
        token,
        user: {
          id: Number(user.id),
          email: user.email || '',
          username: user.username || '',
          phone: user.phone || '',
          role: user.role,
          fullName: user.full_name,
          photoUrl: user.photo_url || '',
          permissions: JSON.parse(user.permissions_json || '{}'),
        },
      });
    })
  );

  // Anonymous Daily Site Visitor Counter (excludes /admin; deduplicated per browser per Dhaka day)
  app.post(
    '/api/public/visit',
    wrap(async (req, res) => {
      const authHeader = req.headers.authorization || '';
      if (authHeader.startsWith('Bearer ')) {
        const tokenPayload = verifyToken(authHeader.slice(7).trim());
        if (tokenPayload && tokenPayload.role !== 'member') {
          res.json({ ok: true, skipped: true });
          return;
        }
      }
      const { visitorKey, page } = (req.body || {}) as { visitorKey?: string; page?: string };
      const cleanKey = typeof visitorKey === 'string' ? visitorKey.trim() : '';
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(cleanKey)) {
        res.status(400).json({ ok: false });
        return;
      }
      const allowedPages = new Set(['/', '/member', '/investor', '/track']);
      const cleanPage = typeof page === 'string' && allowedPages.has(page.trim()) ? page.trim() : '/';
      const visitDate = todayIsoDhaka();
      const deviceType = detectDeviceType(req.headers['user-agent']);
      const nowIso = new Date().toISOString();

      await dbRun(
        `INSERT INTO site_visits (visitor_key, visit_date, page, device_type, hit_count, first_seen_at, last_seen_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(visitor_key, visit_date) DO UPDATE SET
           hit_count = site_visits.hit_count + 1,
           page = excluded.page,
           device_type = excluded.device_type,
           last_seen_at = excluded.last_seen_at`,
        [cleanKey, visitDate, cleanPage, deviceType, nowIso, nowIso]
      );

      res.json({ ok: true });
    })
  );

  // Self-registration disabled: member accounts & 6-digit PINs are created only by Admin
  app.post('/api/auth/register-member', (_req, res) => {
    res.status(403).json({
      error: 'অনলাইন স্ব-নিবন্ধন বন্ধ আছে। সদস্য অ্যাকাউন্ট ও ৬ সংখ্যার পাসওয়ার্ড শুধুমাত্র অফিস/অ্যাডমিন থেকে প্রদান করা হয়।',
    });
  });

  // Self-activation disabled: members cannot set or claim passwords for existing accounts
  app.post('/api/auth/activate-member', (_req, res) => {
    res.status(403).json({
      error: 'সদস্য নিজে পাসওয়ার্ড বানাতে বা পুরোনো হিসাবে যুক্ত হতে পারবেন না। অনুগ্রহ করে অফিস থেকে আপনার ৬ সংখ্যার লগইন পাসওয়ার্ড সংগ্রহ করুন।',
    });
  });

  // Current Authenticated User
  app.get(
    '/api/auth/me',
    requireAuth(),
    wrap(async (req: AuthedRequest, res) => {
      const u = await dbGet<{
        id: number;
        email: string | null;
        username: string | null;
        phone: string | null;
        full_name: string;
        role: string;
        photo_url: string;
        permissions_json: string;
      }>('SELECT id, email, username, phone, full_name, role, photo_url, permissions_json FROM users WHERE id = ?', [
        req.auth!.userId,
      ]);

      if (!u) {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }
      res.json({
        id: Number(u.id),
        email: req.auth!.isPreview ? req.auth!.email : u.email || '',
        username: req.auth!.isPreview ? req.auth!.username : u.username || '',
        phone: req.auth!.isPreview ? '' : u.phone || '',
        fullName: req.auth!.isPreview ? req.auth!.fullName : u.full_name,
        role: req.auth!.isPreview ? 'admin' : u.role,
        photoUrl: req.auth!.isPreview ? '' : u.photo_url || '',
        permissions: req.auth!.isPreview ? {} : JSON.parse(u.permissions_json || '{}'),
        isPreview: req.auth!.isPreview || undefined,
      });
    })
  );

  // Public Service Status (Confidential financial figures are restricted to authenticated dashboards)
  app.get(
    '/api/public/summary',
    wrap(async (_req, res) => {
      res.json({
        status: 'ok',
        serviceActive: true,
        location: 'বন্দর, নারায়ণগঞ্জ-১৪০০',
      });
    })
  );

  // Protected Member & Kisti Lookup (requires login; members can only view their own account; never exposes NID)
  app.get(
    '/api/public/track',
    requireAuth(['member', 'superadmin', 'admin', 'staff', 'viewer']),
    wrap(async (req: AuthedRequest, res) => {
      const q = String(req.query.q || '').trim();

      type MemberTrackRow = {
        id: number;
        member_no: string;
        name: string;
        father_or_husband: string;
        phone: string;
        address: string;
        occupation: string;
        photo_url: string;
        status: string;
        joined_at: string;
      };

      const memberSelect = `
        SELECT DISTINCT m.id, m.member_no, m.name, m.father_or_husband, m.phone, m.address, m.occupation, m.photo_url, m.status, m.joined_at
        FROM members m
      `;

      let matchedMembers: MemberTrackRow[] = [];

      if (req.auth!.role === 'member') {
        // Strict ownership isolation: a logged-in member may ONLY view their own account
        const u = await dbGet<{
          phone: string | null;
          email: string | null;
          username: string | null;
        }>('SELECT phone, email, username FROM users WHERE id = ?', [req.auth!.userId]);

        const ownMember = await dbGet<MemberTrackRow>(
          `SELECT id, member_no, name, father_or_husband, phone, address, occupation, photo_url, status, joined_at
           FROM members
           WHERE UPPER(member_no) = UPPER(?)
              OR (phone != '' AND phone = ?)
              OR (email != '' AND LOWER(email) = LOWER(?))
           LIMIT 1`,
          [u?.username || '__none__', u?.phone || '__none__', u?.email || '__none__']
        );

        if (!ownMember) {
          res.status(404).json({ error: 'আপনার লগইন অ্যাকাউন্টের সাথে কোনো সদস্য রেকর্ড যুক্ত পাওয়া যায়নি।' });
          return;
        }
        if (shouldLogDedupedMemberActivity(Number(ownMember.id), 'MEMBER_TRACK')) {
          void logMemberActivity({
            memberId: Number(ownMember.id),
            memberNo: ownMember.member_no,
            memberName: ownMember.name,
            action: 'MEMBER_TRACK',
            details: 'নিজের কিস্তি যাচাই করেছেন',
            deviceType: detectDeviceType(req.headers['user-agent']),
            activityDate: todayIsoDhaka(),
          });
        }
        matchedMembers = [ownMember];
      } else {
        if (!q) {
          res.status(400).json({ error: 'সদস্য আইডি (যেমন SMP-01), নাম, পিতার নাম বা ঠিকানা লিখুন।' });
          return;
        }

        matchedMembers = await dbAll<MemberTrackRow>(
          `${memberSelect}
           LEFT JOIN loans l ON l.member_id = m.id
           WHERE UPPER(m.member_no) = UPPER(?) OR UPPER(COALESCE(l.loan_code, '')) = UPPER(?) OR m.phone = ?
           ORDER BY m.id ASC
           LIMIT 25`,
          [q, q, q]
        );

        if (matchedMembers.length === 0) {
          const likeQ = `%${q}%`;
          matchedMembers = await dbAll<MemberTrackRow>(
            `${memberSelect}
             LEFT JOIN loans l ON l.member_id = m.id
             WHERE UPPER(m.member_no) LIKE UPPER(?)
                OR UPPER(COALESCE(l.loan_code, '')) LIKE UPPER(?)
                OR UPPER(m.name) LIKE UPPER(?)
                OR UPPER(COALESCE(m.father_or_husband, '')) LIKE UPPER(?)
                OR UPPER(COALESCE(m.address, '')) LIKE UPPER(?)
                OR m.phone LIKE ?
                OR UPPER(COALESCE(l.operator_name, '')) LIKE UPPER(?)
             ORDER BY m.id ASC
             LIMIT 25`,
            [likeQ, likeQ, likeQ, likeQ, likeQ, likeQ, likeQ]
          );
        }

        if (matchedMembers.length === 0) {
          const normalizeBn = (s: string) =>
            String(s || '')
              .normalize('NFC')
              .replace(/\u09AF\u09BC/g, 'য়')
              .replace(/\u09A1\u09BC/g, 'ড়')
              .replace(/\u09A2\u09BC/g, 'ঢ়')
              .replace(/:/g, 'ঃ')
              .replace(/[.\-_]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .toLowerCase();
          const normQ = normalizeBn(q);
          const tokens = normQ.split(' ').filter(Boolean);
          if (tokens.length > 0) {
            const aggExpr = IS_POSTGRES
              ? "STRING_AGG(l.loan_code, ',') as loan_codes, STRING_AGG(l.operator_name, ',') as ops"
              : 'GROUP_CONCAT(l.loan_code) as loan_codes, GROUP_CONCAT(l.operator_name) as ops';
            const allCandidates = await dbAll<MemberTrackRow & { loan_codes: string | null; ops: string | null }>(
              `SELECT m.id, m.member_no, m.name, m.father_or_husband, m.phone, m.address, m.occupation, m.photo_url, m.status, m.joined_at,
                      ${aggExpr}
               FROM members m
               LEFT JOIN loans l ON l.member_id = m.id
               GROUP BY m.id
               ORDER BY m.id ASC`
            ).catch(async () => {
              const rows = await dbAll<MemberTrackRow>(
                'SELECT id, member_no, name, father_or_husband, phone, address, occupation, photo_url, status, joined_at FROM members ORDER BY id ASC'
              );
              return rows.map((r) => ({ ...r, loan_codes: null, ops: null }));
            });

            matchedMembers = allCandidates
              .filter((row) => {
                const hay = normalizeBn(
                  `${row.member_no} ${row.name} ${row.father_or_husband} ${row.address} ${row.phone} ${row.loan_codes || ''} ${row.ops || ''}`
                );
                return tokens.every((t) => hay.includes(t));
              })
              .slice(0, 25);
          }
        }
      }

      if (matchedMembers.length === 0) {
        res.status(404).json({ error: 'এই আইডি, নাম, পিতার নাম বা ঠিকানায় কোনো তথ্য পাওয়া যায়নি।' });
        return;
      }

      const memberIds = matchedMembers.map((m) => Number(m.id));
      const placeholders = memberIds.map(() => '?').join(', ');

      const [allLoans, allInstallments, allPending] = await Promise.all([
        dbAll<Record<string, unknown>>(
          `SELECT id, member_id, loan_code, principal_amount, interest_rate, total_payable, installment_amount,
                  total_installments, paid_installments, paid_amount, frequency, start_date, next_due_date,
                  status, purpose, guarantor_name, operator_name, notes
           FROM loans
           WHERE member_id IN (${placeholders})
           ORDER BY id DESC`,
          memberIds
        ),
        dbAll<Record<string, unknown>>(
          `SELECT i.id, i.loan_id, i.member_id, i.installment_no, i.amount, i.paid_at, i.payment_method,
                  i.trx_id, i.collected_by, i.receipt_no, i.notes, l.loan_code
           FROM installments i
           JOIN loans l ON l.id = i.loan_id
           WHERE i.member_id IN (${placeholders})
           ORDER BY i.id DESC`,
          memberIds
        ),
        dbAll<Record<string, unknown>>(
          `SELECT id, member_id, loan_id, amount, method, sender_phone, trx_id, status, created_at
           FROM payment_requests
           WHERE member_id IN (${placeholders})
           ORDER BY id DESC`,
          memberIds
        ),
      ]);

      const matches = matchedMembers.map((m) => {
        const mid = Number(m.id);
        return {
          member: {
            id: mid,
            member_no: m.member_no,
            name: m.name,
            father_or_husband: m.father_or_husband,
            phone: m.phone,
            address: m.address,
            occupation: m.occupation,
            photo_url: m.photo_url,
            status: m.status,
            joined_at: m.joined_at,
          },
          loans: allLoans.filter((l) => Number(l.member_id) === mid).map(normalizeLoanRow),
          installments: allInstallments
            .filter((ins) => Number(ins.member_id) === mid)
            .slice(0, 60)
            .map(normalizeInstallmentRow),
          pendingRequests: allPending
            .filter((pr) => Number(pr.member_id) === mid)
            .slice(0, 10),
        };
      });

      const primary = matches[0];
      res.json({
        ...primary,
        matches,
      });
    })
  );

  // Public Editable Site Content (CMS)
  app.get(
    '/api/public/site-content',
    wrap(async (_req, res) => {
      const row = await dbGet<{ value_json: string }>("SELECT value_json FROM site_settings WHERE key = 'site_content'");
      if (!row) {
        res.json(DEFAULT_SITE_CONTENT);
        return;
      }
      try {
        const parsed = JSON.parse(row.value_json) as Partial<SiteContent>;
        res.json({
          ...DEFAULT_SITE_CONTENT,
          ...parsed,
          about: { ...DEFAULT_SITE_CONTENT.about, ...(parsed.about || {}) },
          whatWeDo: { ...DEFAULT_SITE_CONTENT.whatWeDo, ...(parsed.whatWeDo || {}) },
          whereWeWork: { ...DEFAULT_SITE_CONTENT.whereWeWork, ...(parsed.whereWeWork || {}) },
          contact: { ...DEFAULT_SITE_CONTENT.contact, ...(parsed.contact || {}) },
        });
      } catch {
        res.json(DEFAULT_SITE_CONTENT);
      }
    })
  );

  // Public Contact Inquiry Submission
  app.post(
    '/api/public/contact',
    wrap(async (req, res) => {
      const { name, phone, subject, message } = req.body as {
        name?: string;
        phone?: string;
        subject?: string;
        message?: string;
      };
      if (!name?.trim() || !phone?.trim() || !message?.trim()) {
        res.status(400).json({ error: 'আপনার নাম, মোবাইল নম্বর এবং বার্তা লিখুন।' });
        return;
      }

      const summary = `[যোগাযোগ বার্তা] নাম: ${name.trim()}, মোবাইল: ${phone.trim()}${
        subject?.trim() ? `, বিষয়: ${subject.trim()}` : ''
      } — ${message.trim()}`;

      await dbRun(
        `INSERT INTO notifications (member_id, channel, recipient_phone, message, status)
         VALUES (NULL, 'contact_form', ?, ?, 'received')`,
        [phone.trim(), summary]
      );

      await logAudit({
        actorEmail: phone.trim(),
        actorName: name.trim(),
        actorRole: 'visitor',
        action: 'PUBLIC_CONTACT_INQUIRY',
        entityType: 'contact',
        entityId: phone.trim(),
        details: summary,
      });

      res.status(201).json({
        message: 'আপনার বার্তা সফলভাবে পাঠানো হয়েছে। আমাদের প্রতিনিধি শীঘ্রই যোগাযোগ করবেন।',
      });
    })
  );

  // Admin: Update Editable Site Content (CMS)
  app.put(
    '/api/admin/site-content',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const incoming = req.body as Partial<SiteContent>;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ error: 'সঠিক সাইট কন্টেন্ট তথ্য প্রদান করুন।' });
        return;
      }

      const validateHttpsLink = (raw: unknown, label: string): { ok: true; value: string } | { ok: false; error: string } => {
        const s = String(raw || '').trim();
        if (!s) return { ok: true, value: '' };
        try {
          const parsedUrl = new URL(s);
          if (parsedUrl.protocol !== 'https:') {
            return { ok: false, error: `${label} অবশ্যই https:// দিয়ে শুরু হতে হবে।` };
          }
          return { ok: true, value: parsedUrl.toString() };
        } catch {
          return { ok: false, error: `সঠিক ${label} (https://...) প্রদান করুন।` };
        }
      };

      const vDirect = validateHttpsLink(incoming.contact?.directPaymentLink, 'সরাসরি পেমেন্ট লিংক');
      if (!vDirect.ok) {
        res.status(400).json({ error: vDirect.error });
        return;
      }
      const vBkash = validateHttpsLink(incoming.contact?.bkashPaymentLink, 'বিকাশ পেমেন্ট লিংক');
      if (!vBkash.ok) {
        res.status(400).json({ error: vBkash.error });
        return;
      }
      const vNagad = validateHttpsLink(incoming.contact?.nagadPaymentLink, 'নগদ পেমেন্ট লিংক');
      if (!vNagad.ok) {
        res.status(400).json({ error: vNagad.error });
        return;
      }
      const vBank = validateHttpsLink(incoming.contact?.bankPaymentLink, 'ব্যাংক পেমেন্ট লিংক');
      if (!vBank.ok) {
        res.status(400).json({ error: vBank.error });
        return;
      }

      const bankName = String(incoming.contact?.bankName || '').trim().slice(0, 120);
      const bankBranch = String(incoming.contact?.bankBranch || '').trim().slice(0, 120);
      const bankAccountName = String(incoming.contact?.bankAccountName || '').trim().slice(0, 120);
      const bankAccountNumber = String(incoming.contact?.bankAccountNumber || '').trim().slice(0, 80);
      const bankRoutingNumber = String(incoming.contact?.bankRoutingNumber || '').trim().slice(0, 40);
      const composedBankDetails = [
        bankName,
        bankBranch,
        bankAccountNumber ? `হিসাব: ${bankAccountNumber}` : '',
        bankAccountName ? `(${bankAccountName})` : '',
        bankRoutingNumber ? `রাউটিং: ${bankRoutingNumber}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const merged: SiteContent = {
        ...DEFAULT_SITE_CONTENT,
        ...incoming,
        about: { ...DEFAULT_SITE_CONTENT.about, ...(incoming.about || {}) },
        whatWeDo: { ...DEFAULT_SITE_CONTENT.whatWeDo, ...(incoming.whatWeDo || {}) },
        whereWeWork: { ...DEFAULT_SITE_CONTENT.whereWeWork, ...(incoming.whereWeWork || {}) },
        contact: {
          ...DEFAULT_SITE_CONTENT.contact,
          ...(incoming.contact || {}),
          bkashType: String(incoming.contact?.bkashType || '').trim().slice(0, 60),
          bkashPaymentLink: vBkash.value,
          nagadType: String(incoming.contact?.nagadType || '').trim().slice(0, 60),
          nagadPaymentLink: vNagad.value,
          rocketType: String(incoming.contact?.rocketType || '').trim().slice(0, 60),
          bankName,
          bankBranch,
          bankAccountName,
          bankAccountNumber,
          bankRoutingNumber,
          bankPaymentLink: vBank.value,
          bankDetails: composedBankDetails || String(incoming.contact?.bankDetails || '').trim().slice(0, 300),
          banglaQrNote: String(incoming.contact?.banglaQrNote || '').trim().slice(0, 180),
          directPaymentLink: vDirect.value,
          paymentInstruction: String(incoming.contact?.paymentInstruction || '').trim().slice(0, 400),
        },
      };

      const existing = await dbGet<{ key: string }>("SELECT key FROM site_settings WHERE key = 'site_content'");
      const jsonStr = JSON.stringify(merged);
      const actor = req.auth!.email || req.auth!.username || req.auth!.fullName;
      if (existing) {
        await dbRun(
          `UPDATE site_settings SET value_json = ?, updated_by = ?, updated_at = ? WHERE key = 'site_content'`,
          [jsonStr, actor, new Date().toISOString()]
        );
      } else {
        await dbRun(
          `INSERT INTO site_settings (key, value_json, updated_by, updated_at) VALUES ('site_content', ?, ?, ?)`,
          [jsonStr, actor, new Date().toISOString()]
        );
      }
      syncCache = null;

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'UPDATE_SITE_CONTENT',
        entityType: 'site_settings',
        entityId: 'site_content',
        details: `${req.auth!.fullName} হোমপেজ বা অনলাইন পেমেন্টের তথ্য হালনাগাদ করেছেন।`,
      });

      res.json({ ok: true, content: merged });
    })
  );

  // Authenticated Online Payment Request Submission
  app.post(
    '/api/public/payment-request',
    requireAuth(['member', 'superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const { memberId, loanId, amount, method, senderPhone, trxId, notes } = req.body as {
        memberId?: number;
        loanId?: number;
        amount?: number;
        method?: string;
        senderPhone?: string;
        trxId?: string;
        notes?: string;
      };

      const numMemberId = Number(memberId);
      const numLoanId = Number(loanId);
      const numAmount = Number(amount);

      if (
        !Number.isFinite(numMemberId) ||
        numMemberId <= 0 ||
        !Number.isFinite(numLoanId) ||
        numLoanId <= 0 ||
        !Number.isFinite(numAmount) ||
        numAmount <= 0 ||
        !method ||
        !senderPhone?.trim() ||
        !trxId?.trim()
      ) {
        res.status(400).json({ error: 'সকল পেমেন্ট তথ্য (পরিমাণ, মাধ্যম, নম্বর ও TrxID) সঠিকভাবে পূরণ করুন।' });
        return;
      }

      if (req.auth!.role === 'member') {
        const u = await dbGet<{
          phone: string | null;
          email: string | null;
          username: string | null;
        }>('SELECT phone, email, username FROM users WHERE id = ?', [req.auth!.userId]);

        const ownMember = await dbGet<{ id: number }>(
          `SELECT id FROM members
           WHERE UPPER(member_no) = UPPER(?)
              OR (phone != '' AND phone = ?)
              OR (email != '' AND LOWER(email) = LOWER(?))
           LIMIT 1`,
          [u?.username || '__none__', u?.phone || '__none__', u?.email || '__none__']
        );

        if (!ownMember || Number(ownMember.id) !== numMemberId) {
          res.status(403).json({ error: 'আপনি শুধুমাত্র আপনার নিজের ঋণের বিপরীতে পেমেন্ট অনুরোধ পাঠাতে পারবেন।' });
          return;
        }
      }

      const loan = await dbGet<{ id: number; member_id: number; loan_code: string }>(
        'SELECT id, member_id, loan_code FROM loans WHERE id = ? AND member_id = ?',
        [numLoanId, numMemberId]
      );
      if (!loan) {
        res.status(404).json({ error: 'সংশ্লিষ্ট ঋণ অ্যাকাউন্ট পাওয়া যায়নি।' });
        return;
      }

      const insertedId = await dbInsert(
        `INSERT INTO payment_requests (member_id, loan_id, amount, method, sender_phone, trx_id, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [numMemberId, numLoanId, numAmount, method, senderPhone.trim(), trxId.trim().toUpperCase(), notes?.trim() || '']
      );

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username || senderPhone.trim(),
        actorName: req.auth!.fullName || 'অনলাইন গ্রাহক',
        actorRole: req.auth!.role,
        action: 'PAYMENT_REQUEST_SUBMITTED',
        entityType: 'payment_request',
        entityId: String(insertedId),
        details: `${loan.loan_code} এর বিপরীতে ৳${numAmount} (${method.toUpperCase()}, TrxID: ${trxId.trim().toUpperCase()}) পেমেন্ট অনুরোধ জমা হয়েছে।`,
      });

      if (req.auth!.role === 'member') {
        void logMemberActivity({
          memberId: numMemberId,
          memberNo: req.auth!.username || '',
          memberName: req.auth!.fullName || 'সদস্য',
          action: 'PAYMENT_REQUEST',
          details: `${loan.loan_code} এর জন্য ৳${numAmount} (${method.toUpperCase()}) পেমেন্ট অনুরোধ জমা দিয়েছেন`,
          deviceType: detectDeviceType(req.headers['user-agent']),
          activityDate: todayIsoDhaka(),
        });
      }

      res.status(201).json({
        id: insertedId,
        message: 'আপনার পেমেন্ট অনুরোধটি সফলভাবে জমা হয়েছে। অ্যাডমিন অনুমোদনের পর কিস্তি আপডেট হবে।',
      });
    })
  );

  // Authenticated Member Dashboard
  app.get(
    '/api/member/dashboard',
    requireAuth(['member', 'superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const u = await dbGet<{
        phone: string | null;
        email: string | null;
        username: string | null;
        full_name: string;
        photo_url: string;
      }>('SELECT phone, email, username, full_name, photo_url FROM users WHERE id = ?', [req.auth!.userId]);

      const member = await dbGet<Record<string, unknown>>(
        `SELECT * FROM members
         WHERE UPPER(member_no) = UPPER(?)
            OR (phone != '' AND phone = ?)
            OR (email != '' AND LOWER(email) = LOWER(?))
         LIMIT 1`,
        [u?.username || '__none__', u?.phone || '__none__', u?.email || '__none__']
      );

      if (!member) {
        res.json({ member: null, loans: [], installments: [], paymentRequests: [] });
        return;
      }

      if (
        req.auth!.role === 'member' &&
        shouldLogDedupedMemberActivity(Number(member.id), 'MEMBER_PORTAL_VIEW')
      ) {
        void logMemberActivity({
          memberId: Number(member.id),
          memberNo: String(member.member_no || ''),
          memberName: String(member.name || req.auth!.fullName || 'সদস্য'),
          action: 'MEMBER_PORTAL_VIEW',
          details: 'নিজের ড্যাশবোর্ড ও হিসাব দেখেছেন',
          deviceType: detectDeviceType(req.headers['user-agent']),
          activityDate: todayIsoDhaka(),
        });
      }

      const [loans, installments, paymentRequests] = await Promise.all([
        dbAll<Record<string, unknown>>(
          'SELECT * FROM loans WHERE member_id = ? ORDER BY id DESC',
          [member.id]
        ),
        dbAll(
          `SELECT i.*, l.loan_code FROM installments i
           JOIN loans l ON l.id = i.loan_id
           WHERE i.member_id = ?
           ORDER BY i.paid_at DESC, i.id DESC`,
          [member.id]
        ),
        dbAll(
          'SELECT * FROM payment_requests WHERE member_id = ? ORDER BY id DESC',
          [member.id]
        ),
      ]);

      const totalPrincipal = loans.reduce((s, l) => s + Number(l.principal_amount || 0), 0);
      const totalPayable = loans.reduce((s, l) => s + Number(l.total_payable || 0), 0);
      const totalPaid = loans.reduce((s, l) => s + Number(l.paid_amount || 0), 0);

      const todayIso = todayIsoDhaka();
      const isOverdueLoan = (l: Record<string, unknown>) => {
        if (String(l.status || '') === 'closed') return false;
        const due = Math.max(0, Number(l.total_payable || 0) - Number(l.paid_amount || 0));
        if (due <= 0) return false;
        const nextDue = String(l.next_due_date || '').trim().slice(0, 10);
        return String(l.status || '') === 'overdue' || (Boolean(nextDue) && nextDue < todayIso);
      };

      res.json({
        member,
        loans,
        installments,
        paymentRequests,
        summary: {
          loanCount: loans.length,
          activeCount: loans.filter((l) => l.status !== 'closed').length,
          closedCount: loans.filter((l) => l.status === 'closed').length,
          overdueCount: loans.filter(isOverdueLoan).length,
          totalPrincipal,
          totalPayable,
          totalPaid,
          totalDue: Math.max(0, totalPayable - totalPaid),
        },
      });
    })
  );

  // Update Own Profile (Member or Investor or Staff)
  app.patch(
    '/api/member/profile',
    requireAuth(),
    wrap(async (req: AuthedRequest, res) => {
      const { email, phone, photoUrl, fullName, address, occupation } = req.body as {
        email?: string;
        phone?: string;
        photoUrl?: string;
        fullName?: string;
        address?: string;
        occupation?: string;
      };

      const current = await dbGet<{
        id: number;
        email: string | null;
        username: string | null;
        phone: string | null;
        photo_url: string;
        full_name: string;
        role: string;
      }>('SELECT id, email, username, phone, photo_url, full_name, role FROM users WHERE id = ?', [req.auth!.userId]);

      if (!current) {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }

      const nextEmail = email !== undefined ? email.trim() : current.email;
      let nextPhone = current.phone;
      if (phone !== undefined) {
        const trimmed = phone.trim();
        if (!trimmed) {
          nextPhone = '';
        } else if (!isValidBdPhone(trimmed)) {
          res.status(400).json({ error: BD_PHONE_ERROR_BN });
          return;
        } else {
          nextPhone = normalizeBdPhone(trimmed);
        }
      }
      const nextPhoto = photoUrl !== undefined ? photoUrl.trim() : current.photo_url;
      const nextName = fullName !== undefined && fullName.trim() ? fullName.trim() : current.full_name;

      await dbRun('UPDATE users SET email = ?, phone = ?, photo_url = ?, full_name = ? WHERE id = ?', [
        nextEmail || null,
        nextPhone || null,
        nextPhoto || '',
        nextName,
        current.id,
      ]);

      // Always keep linked investor contact details in sync (never touches capital/share/profit)
      await dbRun(
        'UPDATE investors SET email = ?, phone = ?, photo_url = ?, full_name = ? WHERE user_id = ?',
        [nextEmail || '', nextPhone || '', nextPhoto || '', nextName, current.id]
      );

      if (current.role === 'member') {
        const memberPhoneVal = phone !== undefined ? nextPhone || '' : null;
        if (current.username) {
          await dbRun(
            `UPDATE members
             SET email = ?,
                 phone = COALESCE(?, phone),
                 photo_url = ?,
                 name = COALESCE(NULLIF(?, ''), name),
                 address = COALESCE(NULLIF(?, ''), address),
                 occupation = COALESCE(NULLIF(?, ''), occupation)
             WHERE UPPER(member_no) = UPPER(?)`,
            [
              nextEmail || '',
              memberPhoneVal,
              nextPhoto || '',
              nextName || '',
              address?.trim() || '',
              occupation?.trim() || '',
              current.username,
            ]
          );
        } else if (current.phone) {
          await dbRun(
            `UPDATE members
             SET email = ?,
                 phone = COALESCE(?, phone),
                 photo_url = ?,
                 name = COALESCE(NULLIF(?, ''), name),
                 address = COALESCE(NULLIF(?, ''), address),
                 occupation = COALESCE(NULLIF(?, ''), occupation)
             WHERE phone != '' AND phone = ?`,
            [
              nextEmail || '',
              memberPhoneVal,
              nextPhoto || '',
              nextName || '',
              address?.trim() || '',
              occupation?.trim() || '',
              current.phone,
            ]
          );
        }
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: nextName,
        actorRole: req.auth!.role,
        action: 'PROFILE_UPDATE',
        entityType: 'user',
        entityId: String(current.id),
        details: `${nextName} নিজের প্রোফাইল (ইমেইল/ফোন/ছবি) হালনাগাদ করেছেন।`,
      });

      res.json({ ok: true, email: nextEmail || '', phone: nextPhone || '', photoUrl: nextPhoto || '', fullName: nextName });
    })
  );

  // Investor Portal Dashboard
  app.get(
    '/api/investor/dashboard',
    requireAuth(['investor', 'superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const investor = await dbGet<Record<string, unknown>>(
        `SELECT * FROM investors WHERE user_id = ? OR LOWER(COALESCE(email, '')) = LOWER(?) LIMIT 1`,
        [req.auth!.userId, req.auth!.email || '__none__']
      );

      if (!investor) {
        res.status(404).json({ error: 'বিনিয়োগকারী প্রোফাইল পাওয়া যায়নি।' });
        return;
      }

      const transactions = await dbAll(
        'SELECT * FROM investor_transactions WHERE investor_id = ? ORDER BY id DESC',
        [investor.id]
      );

      const rawFund = await dbGet<Record<string, string | number>>(
        `SELECT
          (SELECT COALESCE(SUM(invested_amount), 0) FROM investors) as "totalPoolCapital",
          (SELECT COALESCE(SUM(share_percent), 0) FROM investors) as "totalShareSum",
          (SELECT COUNT(*) FROM investors) as "investorCount",
          (SELECT COUNT(*) FROM members) as "totalMembers",
          (SELECT COUNT(*) FROM loans WHERE status != 'closed') as "activeLoansCount",
          (SELECT COUNT(*) FROM loans WHERE status = 'closed') as "closedLoansCount",
          (SELECT COALESCE(SUM(principal_amount), 0) FROM loans) as "totalDisbursed",
          (SELECT COALESCE(SUM(paid_amount), 0) FROM loans) as "totalCollected",
          (SELECT COALESCE(SUM(total_payable - principal_amount), 0) FROM loans) as "totalLoanProfit",
          (SELECT COALESCE(SUM(total_payable - principal_amount), 0) FROM loans WHERE status = 'closed') as "closedLoansProfit",
          (SELECT COALESCE(SUM(total_payable - principal_amount), 0) FROM loans WHERE status != 'closed') as "activeLoansProfit",
          (SELECT COALESCE(SUM(amount), 0) FROM other_ledger WHERE entry_type = 'income') as "otherIncomeTotal",
          (SELECT COALESCE(SUM(amount), 0) FROM other_ledger WHERE entry_type = 'expense') as "otherExpenseTotal"`
      );

      const loansRaw = await dbAll<Record<string, unknown>>(
        'SELECT id, principal_amount, status, operator_name, guarantor_name FROM loans'
      );
      const OPERATOR_TOKENS: Record<string, string[]> = {
        faysal_founder: ['ফয়সাল', 'ফয়সাল', 'faysal'],
        noman_founder: ['নোমান', 'noman'],
        tajul_founder: ['তাজুল', 'tajul'],
        ikbal_founder: ['ইকবাল', 'ikbal'],
        mikail_founder: ['মিকাইল', 'mikail'],
      };
      const uname = String(investor.username || '').toLowerCase();
      const fname = String(investor.full_name || '').toLowerCase();
      const tokens = OPERATOR_TOKENS[uname] || [fname];
      const operated = loansRaw.filter((l) => {
        const op = `${String(l.operator_name || '')} ${String(l.guarantor_name || '')}`.toLowerCase();
        return tokens.some((tok) => op.includes(tok));
      });
      const operatedCompletedCount = operated.filter((l) => String(l.status) === 'closed').length;
      const operatedActiveCount = operated.length - operatedCompletedCount;
      const operatedPrincipalTotal = operated.reduce((s, l) => s + Number(l.principal_amount || 0), 0);

      const normInv = normalizeInvestorRow(investor);
      const totalLoanProfit = Number(rawFund?.totalLoanProfit || 0);
      const closedLoansProfit = Number(rawFund?.closedLoansProfit || 0);
      const activeLoansProfit = Number(rawFund?.activeLoansProfit || 0);
      const otherIncomeTotal = Number(rawFund?.otherIncomeTotal || 0);
      const otherExpenseTotal = Number(rawFund?.otherExpenseTotal || 0);
      const totalShareSum = Number(rawFund?.totalShareSum || 0);
      const investorCount = Math.max(1, Number(rawFund?.investorCount || 1));
      const shareRatio = totalShareSum > 0 ? Number(normInv.share_percent || 0) / totalShareSum : 1 / investorCount;
      const projectedFullPool = Math.max(0, Math.round(totalLoanProfit + otherIncomeTotal - otherExpenseTotal));
      const projectedShareProfit = Math.round(projectedFullPool * shareRatio);

      const fundSummary = {
        totalPoolCapital: Number(rawFund?.totalPoolCapital || 0),
        totalDisbursed: Number(rawFund?.totalDisbursed || 0),
        totalCollected: Number(rawFund?.totalCollected || 0),
        totalLoanProfit,
        closedLoansProfit,
        activeLoansProfit,
        otherIncomeTotal,
        otherExpenseTotal,
        totalShareSum,
        investorCount,
        projectedFullPool,
        projectedShareProfit,
        activeLoansCount: Number(rawFund?.activeLoansCount || 0),
        closedLoansCount: Number(rawFund?.closedLoansCount || 0),
        totalMembers: Number(rawFund?.totalMembers || 0),
      };

      res.json({
        investor: {
          ...normInv,
          operatedLoansCount: operated.length,
          operatedCompletedCount,
          operatedActiveCount,
          operatedPrincipalTotal,
        },
        transactions,
        fundSummary,
      });
    })
  );

  // Admin: Remove staff/admin browser's own past anonymous visits from visitor analytics
  app.post(
    '/api/admin/visitor-analytics/exclude-self',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer']),
    wrap(async (req, res) => {
      const { visitorKey } = (req.body || {}) as { visitorKey?: string };
      const cleanKey = typeof visitorKey === 'string' ? visitorKey.trim() : '';
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(cleanKey)) {
        res.status(400).json({ ok: false });
        return;
      }
      await dbRun('DELETE FROM site_visits WHERE visitor_key = ?', [cleanKey]);
      res.json({ ok: true });
    })
  );

  // Admin: Visitor & Member Login/Activity Analytics
  app.get(
    '/api/admin/visitor-analytics',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer']),
    wrap(async (_req, res) => {
      const todayIso = todayIsoDhaka();
      const monthPrefix = `${todayYmDhaka()}%`;
      const weekDates: string[] = [];
      const baseMs = Date.parse(`${todayIso}T00:00:00Z`);
      for (let i = 6; i >= 0; i--) {
        weekDates.push(new Date(baseMs - i * 86400 * 1000).toISOString().slice(0, 10));
      }
      const weekStartIso = weekDates[0];
      const monthStartIso = new Date(baseMs - 29 * 86400 * 1000).toISOString().slice(0, 10);

      const [
        todayVisitRow,
        weekVisitRow,
        monthVisitRow,
        totalsRow,
        dailyVisitRows,
        dailyLoginRows,
        todayLoginRow,
        uniqueMembersRow,
        totalMembersRow,
        deviceRows,
        recentActivities,
        allLoginActivities,
      ] = await Promise.all([
        dbGet<{ cnt: number | string }>('SELECT COUNT(*) as cnt FROM site_visits WHERE visit_date = ?', [todayIso]),
        dbGet<{ cnt: number | string }>(
          'SELECT COUNT(DISTINCT visitor_key) as cnt FROM site_visits WHERE visit_date >= ?',
          [weekStartIso]
        ),
        dbGet<{ cnt: number | string }>(
          'SELECT COUNT(DISTINCT visitor_key) as cnt FROM site_visits WHERE visit_date LIKE ?',
          [monthPrefix]
        ),
        dbGet<{ uniq: number | string; days: number | string; hits: number | string }>(
          'SELECT COUNT(DISTINCT visitor_key) as uniq, COUNT(*) as days, COALESCE(SUM(hit_count), 0) as hits FROM site_visits'
        ),
        dbAll<{ visit_date: string; visitors: number | string; hits: number | string }>(
          `SELECT visit_date, COUNT(*) as visitors, COALESCE(SUM(hit_count), 0) as hits
           FROM site_visits
           WHERE visit_date >= ?
           GROUP BY visit_date`,
          [weekStartIso]
        ),
        dbAll<{ activity_date: string; logins: number | string }>(
          `SELECT activity_date, COUNT(*) as logins
           FROM member_activity_logs
           WHERE action = 'MEMBER_LOGIN' AND activity_date >= ?
           GROUP BY activity_date`,
          [weekStartIso]
        ),
        dbGet<{ cnt: number | string }>(
          "SELECT COUNT(*) as cnt FROM member_activity_logs WHERE action = 'MEMBER_LOGIN' AND activity_date = ?",
          [todayIso]
        ),
        dbGet<{ cnt: number | string }>(
          "SELECT COUNT(DISTINCT member_id) as cnt FROM member_activity_logs WHERE action = 'MEMBER_LOGIN' AND member_id IS NOT NULL"
        ),
        dbGet<{ cnt: number | string }>('SELECT COUNT(*) as cnt FROM members'),
        dbAll<{ device_type: string; cnt: number | string }>(
          'SELECT device_type, COUNT(*) as cnt FROM site_visits WHERE visit_date >= ? GROUP BY device_type',
          [monthStartIso]
        ),
        dbAll<{
          id: number;
          member_id: number | null;
          member_no: string;
          member_name: string;
          action: string;
          details: string;
          device_type: string;
          activity_date: string;
          created_at: string;
        }>('SELECT * FROM member_activity_logs ORDER BY id DESC LIMIT 40'),
        dbAll<{
          member_id: number | null;
          member_no: string;
          member_name: string;
          action: string;
          device_type: string;
          activity_date: string;
          created_at: string;
        }>('SELECT member_id, member_no, member_name, action, device_type, activity_date, created_at FROM member_activity_logs ORDER BY id DESC LIMIT 500'),
      ]);

      const visitMap = new Map(
        dailyVisitRows.map((r) => [r.visit_date, { visitors: Number(r.visitors || 0), hits: Number(r.hits || 0) }])
      );
      const loginMap = new Map(dailyLoginRows.map((r) => [r.activity_date, Number(r.logins || 0)]));
      const dailySeries = weekDates.map((d) => ({
        date: d,
        visitors: visitMap.get(d)?.visitors || 0,
        memberLogins: loginMap.get(d) || 0,
        hits: visitMap.get(d)?.hits || 0,
      }));

      const deviceBreakdown = { mobile: 0, tablet: 0, desktop: 0 };
      for (const dr of deviceRows) {
        const dt = String(dr.device_type || '').toLowerCase();
        if (dt === 'mobile') deviceBreakdown.mobile += Number(dr.cnt || 0);
        else if (dt === 'tablet') deviceBreakdown.tablet += Number(dr.cnt || 0);
        else deviceBreakdown.desktop += Number(dr.cnt || 0);
      }

      const memberSummaryMap = new Map<
        string,
        {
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
      >();
      const todayUtcMs = Date.parse(`${todayIso}T00:00:00Z`);
      for (const row of allLoginActivities) {
        const key = row.member_id ? `id:${row.member_id}` : `no:${row.member_no || row.member_name}`;
        const existing = memberSummaryMap.get(key);
        const rowDateMs = Date.parse(`${row.activity_date || todayIso}T00:00:00Z`);
        const daysSince = Number.isFinite(rowDateMs)
          ? Math.max(0, Math.round((todayUtcMs - rowDateMs) / 86400000))
          : 0;
        if (!existing) {
          memberSummaryMap.set(key, {
            memberId: row.member_id ? Number(row.member_id) : null,
            memberNo: row.member_no || '',
            memberName: row.member_name || 'সদস্য',
            lastActiveAt: row.created_at,
            lastAction: row.action,
            deviceType: row.device_type || 'Desktop',
            loginCount: row.action === 'MEMBER_LOGIN' ? 1 : 0,
            totalActions: 1,
            daysSinceActive: daysSince,
          });
        } else {
          existing.totalActions += 1;
          if (row.action === 'MEMBER_LOGIN') existing.loginCount += 1;
        }
      }

      res.json({
        todayVisits: Number(todayVisitRow?.cnt || 0),
        weekVisits: Number(weekVisitRow?.cnt || 0),
        monthVisits: Number(monthVisitRow?.cnt || 0),
        totalUniqueVisitors: Number(totalsRow?.uniq || 0),
        totalVisitDays: Number(totalsRow?.days || 0),
        totalPageHits: Number(totalsRow?.hits || 0),
        todayMemberLogins: Number(todayLoginRow?.cnt || 0),
        uniqueMembersLoggedIn: Number(uniqueMembersRow?.cnt || 0),
        totalMembers: Number(totalMembersRow?.cnt || 0),
        dailySeries,
        deviceBreakdown,
        recentActivities: recentActivities.map((a) => ({
          ...a,
          id: Number(a.id),
          member_id: a.member_id ? Number(a.member_id) : null,
        })),
        memberSummary: Array.from(memberSummaryMap.values()).slice(0, 40),
      });
    })
  );

  // Admin Overview & Chart Analytics
  app.get(
    '/api/admin/overview',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer', 'investor']),
    wrap(async (_req, res) => {
      const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
      const sevenDaysAgoIso = addDays(todayIso, -7);
      const thisMonthPrefix = todayIso.slice(0, 7);
      const [curY, curM] = thisMonthPrefix.split('-').map(Number);
      const prevMonthDate = new Date(Date.UTC(curY, (curM || 1) - 2, 1));
      const prevMonthPrefix = prevMonthDate.toISOString().slice(0, 7);

      const [
        rawSummary,
        recentInstallmentsRaw,
        pendingRequestsRaw,
        collectedByMonth,
        disbursedByMonth,
        rawPeriod,
        collectorRows,
        paymentMethodRows,
        otherLedgerRows,
        expenseEntries,
        allLoansForAging,
        rawInstSum,
        mismatchRows,
        monthLocksRaw,
      ] = await Promise.all([
        dbGet<Record<string, string | number>>(
          `SELECT
            (SELECT COUNT(*) FROM members) as "totalMembers",
            (SELECT COUNT(*) FROM members WHERE status = 'active') as "activeMembers",
            (SELECT COUNT(*) FROM members WHERE status = 'overdue') as "overdueMembers",
            (SELECT COUNT(*) FROM loans) as "totalLoans",
            (SELECT COUNT(*) FROM loans WHERE status = 'active') as "activeLoans",
            (SELECT COUNT(*) FROM loans WHERE status = 'overdue') as "overdueLoans",
            (SELECT COUNT(*) FROM loans WHERE status = 'closed') as "closedLoans",
            (SELECT COALESCE(SUM(principal_amount), 0) FROM loans) as "totalDisbursed",
            (SELECT COALESCE(SUM(total_payable - principal_amount), 0) FROM loans) as "totalProfit",
            (SELECT COALESCE(SUM(total_payable), 0) FROM loans) as "totalPayable",
            (SELECT COALESCE(SUM(paid_amount), 0) FROM loans) as "totalCollected",
            (SELECT COALESCE(SUM(total_payable - paid_amount), 0) FROM loans WHERE status != 'closed') as "totalDue",
            (SELECT COALESCE(SUM(initial_capital), 0) FROM investors) as "initialCapital",
            (SELECT COALESCE(SUM(monthly_savings), 0) FROM investors) as "totalSavings",
            (SELECT COALESCE(SUM(invested_amount), 0) FROM investors) as "totalInvestorCapital",
            (SELECT COALESCE(SUM(profit_withdrawn), 0) FROM investors) as "totalProfitWithdrawn",
            (SELECT COALESCE(SUM(amount), 0) FROM other_ledger WHERE entry_type = 'income') as "otherIncomeTotal",
            (SELECT COALESCE(SUM(amount), 0) FROM other_ledger WHERE entry_type = 'expense') as "otherExpenseTotal",
            (SELECT COALESCE(SUM(total_payable - principal_amount), 0) FROM loans WHERE status = 'closed') as "closedLoansProfit",
            (SELECT COALESCE(SUM(
              CASE
                WHEN (total_payable - paid_amount) < ROUND(total_payable * 1.0 / CASE WHEN total_installments > 12 THEN total_installments ELSE 12 END)
                THEN (total_payable - paid_amount)
                ELSE ROUND(total_payable * 1.0 / CASE WHEN total_installments > 12 THEN total_installments ELSE 12 END)
              END
            ), 0) FROM loans WHERE status != 'closed' AND total_payable > paid_amount) as "liveNextDue",
            (SELECT COUNT(*) FROM payment_requests WHERE status = 'pending') as "pendingPayments"`
        ),
        dbAll<Record<string, unknown>>(
          `SELECT i.*, m.name as member_name, m.member_no, m.phone as member_phone, m.photo_url as member_photo, l.loan_code
           FROM installments i
           JOIN members m ON m.id = i.member_id
           JOIN loans l ON l.id = i.loan_id
           ORDER BY i.paid_at DESC, i.id DESC
           LIMIT 12`
        ),
        dbAll<Record<string, unknown>>(
          `SELECT pr.*, m.name as member_name, m.member_no, m.phone as member_phone, l.loan_code
           FROM payment_requests pr
           JOIN members m ON m.id = pr.member_id
           JOIN loans l ON l.id = pr.loan_id
           ORDER BY CASE WHEN pr.status = 'pending' THEN 0 ELSE 1 END, pr.id DESC`
        ),
        dbAll<{ ym: string; total: string | number }>(
          `SELECT substr(paid_at, 1, 7) as ym, COALESCE(SUM(amount), 0) as total
           FROM installments
           WHERE length(paid_at) >= 7
           GROUP BY substr(paid_at, 1, 7)`
        ),
        dbAll<{ ym: string; total: string | number }>(
          `SELECT substr(start_date, 1, 7) as ym, COALESCE(SUM(principal_amount), 0) as total
           FROM loans
           WHERE length(start_date) >= 7
           GROUP BY substr(start_date, 1, 7)`
        ),
        dbGet<Record<string, string | number>>(
          `SELECT
            (SELECT COALESCE(SUM(amount), 0) FROM installments WHERE substr(paid_at, 1, 10) = ?) as "todayCollected",
            (SELECT COALESCE(SUM(amount), 0) FROM installments WHERE substr(paid_at, 1, 10) >= ?) as "last7DaysCollected",
            (SELECT COALESCE(SUM(amount), 0) FROM installments WHERE substr(paid_at, 1, 7) = ?) as "thisMonthCollected",
            (SELECT COALESCE(SUM(amount), 0) FROM installments WHERE substr(paid_at, 1, 7) = ?) as "prevMonthCollected",
            (SELECT COALESCE(SUM(principal_amount), 0) FROM loans WHERE substr(start_date, 1, 10) = ?) as "todayDisbursed",
            (SELECT COALESCE(SUM(principal_amount), 0) FROM loans WHERE substr(start_date, 1, 10) >= ?) as "last7DaysDisbursed",
            (SELECT COALESCE(SUM(principal_amount), 0) FROM loans WHERE substr(start_date, 1, 7) = ?) as "thisMonthDisbursed"`,
          [todayIso, sevenDaysAgoIso, thisMonthPrefix, prevMonthPrefix, todayIso, sevenDaysAgoIso, thisMonthPrefix]
        ),
        dbAll<{
          collected_by: string;
          installment_count: string | number;
          total_collected: string | number;
        }>(
          `SELECT collected_by, COUNT(*) as installment_count, COALESCE(SUM(amount), 0) as total_collected
           FROM installments
           GROUP BY collected_by
           ORDER BY total_collected DESC
           LIMIT 10`
        ),
        dbAll<{
          payment_method: string;
          cnt: string | number;
          total: string | number;
        }>(
          `SELECT payment_method, COUNT(*) as cnt, COALESCE(SUM(amount), 0) as total
           FROM installments
           GROUP BY payment_method
           ORDER BY total DESC`
        ),
        dbAll<{
          entry_month: string;
          entry_type: 'income' | 'expense';
          total: string | number;
          min_serial: string | number;
        }>(
          `SELECT entry_month, entry_type, COALESCE(SUM(amount), 0) as total, COALESCE(MIN(serial_no), 9999) as min_serial
           FROM other_ledger
           GROUP BY entry_month, entry_type
           ORDER BY min_serial ASC`
        ),
        dbAll<{
          id: number;
          serial_no: number;
          entry_month: string;
          description: string;
          amount: string | number;
        }>(
          `SELECT id, serial_no, entry_month, description, amount
           FROM other_ledger
           WHERE entry_type = 'expense'
           ORDER BY amount DESC`
        ),
        dbAll<{
          id: number;
          member_id: number;
          loan_code: string;
          total_payable: string | number;
          paid_amount: string | number;
          next_due_date: string;
          status: string;
        }>(
          `SELECT id, member_id, loan_code, total_payable, paid_amount, next_due_date, status
           FROM loans
           WHERE status != 'closed'`
        ),
        dbGet<{ total: string | number }>('SELECT COALESCE(SUM(amount), 0) as total FROM installments'),
        dbAll<{
          loan_id: number;
          loan_code: string;
          member_id: number;
          member_no: string;
          member_name: string;
          paid_amount: string | number;
          inst_sum: string | number;
        }>(
          `SELECT l.id as loan_id, l.loan_code, l.member_id, m.member_no, m.name as member_name,
                  l.paid_amount, COALESCE(SUM(i.amount), 0) as inst_sum
           FROM loans l
           JOIN members m ON m.id = l.member_id
           LEFT JOIN installments i ON i.loan_id = l.id
           GROUP BY l.id, l.loan_code, l.member_id, m.member_no, m.name, l.paid_amount
           HAVING ABS(l.paid_amount - COALESCE(SUM(i.amount), 0)) > 0`
        ),
        dbAll<Record<string, unknown>>('SELECT * FROM month_locks ORDER BY ym DESC'),
      ]);

      const summary: Record<string, number> = {};
      for (const [k, v] of Object.entries(rawSummary || {})) {
        summary[k] = Number(v || 0);
      }

      const recentInstallments = recentInstallmentsRaw.map(normalizeInstallmentRow);
      const pendingRequests = pendingRequestsRaw.map((pr) => ({
        ...pr,
        id: Number(pr.id),
        member_id: Number(pr.member_id),
        loan_id: Number(pr.loan_id),
        amount: Number(pr.amount || 0),
      }));

      const cMap = new Map(collectedByMonth.map((r) => [r.ym, Number(r.total || 0)]));
      const dMap = new Map(disbursedByMonth.map((r) => [r.ym, Number(r.total || 0)]));
      const allMonths = Array.from(new Set([...cMap.keys(), ...dMap.keys()])).sort().slice(-12);

      const bnMonths: Record<string, string> = {
        '01': 'জানু',
        '02': 'ফেব্রু',
        '03': 'মার্চ',
        '04': 'এপ্রিল',
        '05': 'মে',
        '06': 'জুন',
        '07': 'জুলাই',
        '08': 'আগস্ট',
        '09': 'সেপ্টে',
        '10': 'অক্টো',
        '11': 'নভে',
        '12': 'ডিসে',
      };
      const toBnDigits = (s: string) => s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
      // ঢাকা সময় (UTC+6) অনুযায়ী চলতি মাস — এই মাসটি এখনো আংশিক, তাই চার্টে আলাদাভাবে দেখানো হয়
      const currentYm = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 7);
      const monthlySeries = allMonths.map((ym) => {
        const [y, m] = ym.split('-');
        return {
          ym,
          month: `${bnMonths[m] || m} '${toBnDigits((y || '').slice(-2))}`,
          collected: cMap.get(ym) || 0,
          disbursed: dMap.get(ym) || 0,
          partial: ym === currentYm,
        };
      });

      // Dynamic Cash-in-Hand & Forecast Calculations anchored to official PDF snapshot
      const b = computeSeedBaselines();
      const rawNetCashFlow =
        summary.totalInvestorCapital +
        summary.totalCollected +
        summary.otherIncomeTotal -
        summary.totalDisbursed -
        summary.otherExpenseTotal -
        (summary.totalProfitWithdrawn || 0);

      const baselineCashAdjustment =
        b.baseCashBalance -
        (b.baseCapital + b.baseCollected + b.baseOtherIncome - b.baseDisbursed - b.baseOtherExpense);

      const currentBalance = rawNetCashFlow + baselineCashAdjustment;
      const nextMonthExpectedCollection = Math.max(
        0,
        b.baseExpectedCollection + ((summary.liveNextDue || 0) - b.baseNextDue)
      );
      const riskRatio = b.baseExpectedCollection > 0 ? b.baseEstimatedRisk / b.baseExpectedCollection : 0.15;
      const nextMonthEstimatedRisk = Math.round(nextMonthExpectedCollection * riskRatio);
      const nextMonthLoanableAmount = currentBalance + nextMonthExpectedCollection - nextMonthEstimatedRisk;
      const completedProfitNote = Math.max(
        0,
        b.baseCompletedProfitNote + ((summary.closedLoansProfit || 0) - b.baseClosedProfit)
      );

      const forecast = {
        currentBalance,
        rawNetCashFlow,
        baselineCashAdjustment,
        completedProfitNote,
        nextMonthExpectedCollection,
        nextMonthEstimatedRisk,
        nextMonthLoanableAmount,
        pdfReportedCollected: b.seedMeta?.pdfReportedCollected ?? 4903500,
        pdfReportedDue: b.seedMeta?.pdfReportedDue ?? 2554500,
      };

      const bnShortMonths = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
      const monthMatchers: Array<{ idx: number; patterns: RegExp[] }> = [
        { idx: 0, patterns: [/^জানু/, /^jan/i] },
        { idx: 1, patterns: [/^ফেব্রু/, /^ফেব/, /^feb/i] },
        { idx: 2, patterns: [/^মার্চ/, /^mar/i] },
        { idx: 3, patterns: [/^এপ্রি/, /^apr/i] },
        { idx: 4, patterns: [/^মে($|\s|[-/'’])/, /^may/i] },
        { idx: 5, patterns: [/^জুন/, /^jun/i] },
        { idx: 6, patterns: [/^জুলা/, /^jul/i] },
        { idx: 7, patterns: [/^আগ/, /^aug/i] },
        { idx: 8, patterns: [/^সেপ্টে/, /^সেপ/, /^sep/i] },
        { idx: 9, patterns: [/^অক্টো/, /^oct/i] },
        { idx: 10, patterns: [/^নভে/, /^nov/i] },
        { idx: 11, patterns: [/^ডিসে/, /^ডিস/, /^dec/i] },
      ];
      const bnDigitToEn = (s: string) =>
        s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
      const enDigitToBn = (s: string) =>
        s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)] || d);

      const parseLedgerMonth = (rawLabel: string): { monthIdx: number | null; explicitYear: number | null } => {
        const cleaned = String(rawLabel || '')
          .replace(/[\^‌‍]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!cleaned || cleaned === 'অন্যান্য') return { monthIdx: null, explicitYear: null };
        const en = bnDigitToEn(cleaned);
        // Check ISO YYYY-MM first
        const isoM = en.match(/^(\d{4})-(\d{1,2})$/);
        if (isoM) {
          const y = Number(isoM[1]);
          const mm = Number(isoM[2]) - 1;
          if (mm >= 0 && mm <= 11 && y >= 2020 && y <= 2099) {
            return { monthIdx: mm, explicitYear: y };
          }
        }
        let monthIdx: number | null = null;
        for (const m of monthMatchers) {
          if (m.patterns.some((re) => re.test(cleaned))) {
            monthIdx = m.idx;
            break;
          }
        }
        if (monthIdx === null) return { monthIdx: null, explicitYear: null };
        const yr4 = en.match(/\b(20\d{2})\b/);
        if (yr4) return { monthIdx, explicitYear: Number(yr4[1]) };
        const yr2 = en.match(/[-/'’\s](\d{2})\s*$/);
        if (yr2) return { monthIdx, explicitYear: 2000 + Number(yr2[1]) };
        return { monthIdx, explicitYear: null };
      };

      const sortedLedgerRows = [...otherLedgerRows].sort(
        (a, b2) => Number(a.min_serial || 9999) - Number(b2.min_serial || 9999)
      );
      const currentDhakaYear = Number(thisMonthPrefix.slice(0, 4)) || 2026;
      const baseSeedYear = currentDhakaYear - 1; // Historic ledger starts Jan 2025 -> Dec 2025 -> Jan 2026 -> Dec 2026
      let inferredYear = baseSeedYear;
      let prevMonthIdx = -1;

      const ledgerMonthMap = new Map<
        string,
        { month: string; ym: string; income: number; expense: number; sortKey: number }
      >();

      for (const r of sortedLedgerRows) {
        const rawKey = (r.entry_month || 'অন্যান্য').trim();
        const parsed = parseLedgerMonth(rawKey);
        if (parsed.monthIdx === null) {
          const fallbackKey = 'other';
          const cur = ledgerMonthMap.get(fallbackKey) || {
            month: 'অন্যান্য',
            ym: '9999-99',
            income: 0,
            expense: 0,
            sortKey: 999999,
          };
          if (r.entry_type === 'income') cur.income += Number(r.total || 0);
          else cur.expense += Number(r.total || 0);
          ledgerMonthMap.set(fallbackKey, cur);
          continue;
        }

        let year = parsed.explicitYear;
        if (year === null) {
          if (prevMonthIdx >= 0 && parsed.monthIdx < prevMonthIdx - 6) {
            inferredYear += 1;
          }
          year = inferredYear;
        } else {
          inferredYear = Math.max(inferredYear, year);
        }
        prevMonthIdx = parsed.monthIdx;

        const mmStr = String(parsed.monthIdx + 1).padStart(2, '0');
        const ymKey = `${year}-${mmStr}`;
        const yyBn = enDigitToBn(String(year).slice(-2));
        const displayLabel = `${bnShortMonths[parsed.monthIdx]} '${yyBn}`;

        const cur = ledgerMonthMap.get(ymKey) || {
          month: displayLabel,
          ym: ymKey,
          income: 0,
          expense: 0,
          sortKey: year * 100 + (parsed.monthIdx + 1),
        };
        if (r.entry_type === 'income') cur.income += Number(r.total || 0);
        else cur.expense += Number(r.total || 0);
        ledgerMonthMap.set(ymKey, cur);
      }

      const otherLedgerMonthlySeries = Array.from(ledgerMonthMap.values())
        .filter((x) => x.ym !== '9999-99')
        .sort((a, b2) => a.sortKey - b2.sortKey)
        .slice(-12)
        .map(({ month, income, expense }) => ({ month, income, expense }));

      // Smart Indicator: Expense Anomaly Detection (>= 2x average expense)
      const expAmounts = expenseEntries.map((e) => Number(e.amount || 0)).filter((a) => a > 0);
      const meanExpense =
        expAmounts.length > 0 ? Math.round(expAmounts.reduce((s, a) => s + a, 0) / expAmounts.length) : 0;
      const anomalyThreshold = Math.max(2000, meanExpense * 2);
      const anomalyExpenses = expenseEntries
        .filter((e) => Number(e.amount || 0) >= anomalyThreshold)
        .slice(0, 5)
        .map((e) => ({
          id: Number(e.id),
          serialNo: Number(e.serial_no || 0),
          entryMonth: e.entry_month || '',
          description: e.description,
          amount: Number(e.amount || 0),
          ratioToAvg: meanExpense > 0 ? Math.round((Number(e.amount || 0) / meanExpense) * 10) / 10 : 0,
        }));

      const thisMonthCollected = Number(rawPeriod?.thisMonthCollected || 0);
      const prevMonthCollected = Number(rawPeriod?.prevMonthCollected || 0);
      const monthOverMonthPct =
        prevMonthCollected > 0
          ? Math.round(((thisMonthCollected - prevMonthCollected) / prevMonthCollected) * 100)
          : null;
      const monthlyTargetAmount = Math.max(0, Number(summary.liveNextDue || 0));
      const monthlyTargetPct =
        monthlyTargetAmount > 0 ? Math.round((thisMonthCollected / monthlyTargetAmount) * 100) : 0;

      const parseYmdUtcMs = (ymd: string) => {
        const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(ymd || '').trim());
        if (!m) return null;
        return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      };
      const todayMs = parseYmdUtcMs(todayIso) || Date.now();
      const dayMs = 86400000;

      const bucketsMap: Record<
        'current' | 'dpd1_30' | 'dpd31_60' | 'dpd61_90' | 'dpd90_plus',
        { key: string; label: string; loanCount: number; dueAmount: number; memberIds: Set<number>; loanCodes: string[] }
      > = {
        current: { key: 'current', label: 'নিয়মিত / আসন্ন (০ দিন)', loanCount: 0, dueAmount: 0, memberIds: new Set(), loanCodes: [] },
        dpd1_30: { key: 'dpd1_30', label: '১–৩০ দিন বকেয়া', loanCount: 0, dueAmount: 0, memberIds: new Set(), loanCodes: [] },
        dpd31_60: { key: 'dpd31_60', label: '৩১–৬০ দিন (PAR-30)', loanCount: 0, dueAmount: 0, memberIds: new Set(), loanCodes: [] },
        dpd61_90: { key: 'dpd61_90', label: '৬১–৯০ দিন (PAR-60)', loanCount: 0, dueAmount: 0, memberIds: new Set(), loanCodes: [] },
        dpd90_plus: { key: 'dpd90_plus', label: '৯০+ দিন (PAR-90+)', loanCount: 0, dueAmount: 0, memberIds: new Set(), loanCodes: [] },
      };

      let totalOpenDueForAging = 0;
      let par30Amount = 0;
      let par60Amount = 0;
      let par90Amount = 0;
      let overdueLoansByDate = 0;
      const overdueMemberIdsByDate = new Set<number>();

      for (const l of allLoansForAging) {
        const due = Math.max(0, Number(l.total_payable || 0) - Number(l.paid_amount || 0));
        if (due <= 0) continue;
        totalOpenDueForAging += due;
        const dueMs = parseYmdUtcMs(l.next_due_date);
        const daysOverdue = dueMs ? Math.floor((todayMs - dueMs) / dayMs) : 0;

        if (l.status === 'overdue' || daysOverdue >= 1) {
          overdueLoansByDate += 1;
          overdueMemberIdsByDate.add(Number(l.member_id));
        }

        let bKey: keyof typeof bucketsMap = 'current';
        if (daysOverdue >= 91) {
          bKey = 'dpd90_plus';
          par30Amount += due;
          par60Amount += due;
          par90Amount += due;
        } else if (daysOverdue >= 61) {
          bKey = 'dpd61_90';
          par30Amount += due;
          par60Amount += due;
        } else if (daysOverdue >= 31) {
          bKey = 'dpd31_60';
          par30Amount += due;
        } else if (daysOverdue >= 1) {
          bKey = 'dpd1_30';
        }

        const bucket = bucketsMap[bKey];
        bucket.loanCount += 1;
        bucket.dueAmount += due;
        bucket.memberIds.add(Number(l.member_id));
        if (bucket.loanCodes.length < 30) bucket.loanCodes.push(l.loan_code);
      }

      // Sync headline overdue KPIs with actual next_due_date aging logic
      summary.overdueLoans = overdueLoansByDate;
      summary.overdueMembers = overdueMemberIdsByDate.size;

      const parBase = Math.max(1, totalOpenDueForAging);
      const agingBuckets = (['current', 'dpd1_30', 'dpd31_60', 'dpd61_90', 'dpd90_plus'] as const).map((k) => {
        const bk = bucketsMap[k];
        return {
          key: bk.key,
          label: bk.label,
          loanCount: bk.loanCount,
          dueAmount: bk.dueAmount,
          sharePct: totalOpenDueForAging > 0 ? Math.round((bk.dueAmount / totalOpenDueForAging) * 1000) / 10 : 0,
          memberIds: Array.from(bk.memberIds),
          loanCodes: bk.loanCodes,
        };
      });

      const collectionEfficiencyPct =
        summary.totalPayable > 0 ? Math.round((summary.totalCollected / summary.totalPayable) * 1000) / 10 : 0;
      const runningMonthEfficiencyPct =
        monthlyTargetAmount > 0 ? Math.min(100, Math.round((thisMonthCollected / monthlyTargetAmount) * 1000) / 10) : 0;

      const installmentCollectedTotal = Number(rawInstSum?.total || 0);
      const monthLocks = monthLocksRaw.map((ml) => ({
        ym: String(ml.ym || ''),
        is_locked: Number(ml.is_locked || 0),
        locked_by: String(ml.locked_by || ''),
        locked_at: String(ml.locked_at || ''),
        unlocked_by: String(ml.unlocked_by || ''),
        unlocked_at: String(ml.unlocked_at || ''),
        note: String(ml.note || ''),
      }));

      res.json({
        summary: {
          ...summary,
          ...forecast,
          installmentCollectedTotal,
          todayCollected: Number(rawPeriod?.todayCollected || 0),
          last7DaysCollected: Number(rawPeriod?.last7DaysCollected || 0),
          thisMonthCollected,
          prevMonthCollected,
          todayDisbursed: Number(rawPeriod?.todayDisbursed || 0),
          last7DaysDisbursed: Number(rawPeriod?.last7DaysDisbursed || 0),
          thisMonthDisbursed: Number(rawPeriod?.thisMonthDisbursed || 0),
        },
        smartMetrics: {
          thisMonth: thisMonthPrefix,
          prevMonth: prevMonthPrefix,
          thisMonthCollected,
          prevMonthCollected,
          monthOverMonthPct,
          monthlyTargetAmount,
          monthlyTargetPct,
          meanExpense,
          anomalyThreshold,
          anomalyExpenses,
        },
        portfolioHealth: {
          collectionEfficiencyPct,
          runningMonthEfficiencyPct,
          totalOpenDue: totalOpenDueForAging,
          par30Amount,
          par30Pct: totalOpenDueForAging > 0 ? Math.round((par30Amount / parBase) * 1000) / 10 : 0,
          par60Amount,
          par60Pct: totalOpenDueForAging > 0 ? Math.round((par60Amount / parBase) * 1000) / 10 : 0,
          par90Amount,
          par90Pct: totalOpenDueForAging > 0 ? Math.round((par90Amount / parBase) * 1000) / 10 : 0,
          agingBuckets,
        },
        reconciliationIssues: mismatchRows.map((r) => ({
          loanId: Number(r.loan_id),
          loanCode: r.loan_code,
          memberId: Number(r.member_id),
          memberNo: r.member_no,
          memberName: r.member_name,
          loanPaidAmount: Number(r.paid_amount || 0),
          installmentsSum: Number(r.inst_sum || 0),
          diff: Number(r.paid_amount || 0) - Number(r.inst_sum || 0),
        })),
        collectorStats: collectorRows.map((c) => ({
          collector: c.collected_by,
          installmentCount: Number(c.installment_count || 0),
          totalCollected: Number(c.total_collected || 0),
        })),
        paymentMethodStats: paymentMethodRows.map((pm) => ({
          method: pm.payment_method || 'cash',
          count: Number(pm.cnt || 0),
          total: Number(pm.total || 0),
        })),
        otherLedgerMonthlySeries,
        recentInstallments,
        pendingRequests,
        monthlySeries,
        monthLocks,
      });
    })
  );

  // Admin: Searchable / Month Drill-Down Installment Receipts
  app.get(
    '/api/admin/installments',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer', 'investor']),
    wrap(async (req, res) => {
      const month = String(req.query.month || '').trim();
      const collector = String(req.query.collector || '').trim();
      const q = String(req.query.q || '').trim().toLowerCase();
      const sort = String(req.query.sort || 'date_desc').trim();

      const whereClauses: string[] = [];
      const params: unknown[] = [];

      if (/^\d{4}-\d{2}$/.test(month)) {
        whereClauses.push('substr(i.paid_at, 1, 7) = ?');
        params.push(month);
      }
      if (collector) {
        whereClauses.push('i.collected_by = ?');
        params.push(collector);
      }

      const orderBy =
        sort === 'date_asc'
          ? 'i.paid_at ASC, i.id ASC'
          : sort === 'amount_desc'
          ? 'i.amount DESC, i.id DESC'
          : sort === 'amount_asc'
          ? 'i.amount ASC, i.id DESC'
          : 'i.paid_at DESC, i.id DESC';

      const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
      const raw = await dbAll<Record<string, unknown>>(
        `SELECT i.*, m.name as member_name, m.member_no, m.phone as member_phone, m.photo_url as member_photo, l.loan_code, l.operator_name
         FROM installments i
         JOIN members m ON m.id = i.member_id
         JOIN loans l ON l.id = i.loan_id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT 500`,
        params
      );

      let items = raw.map((r) => ({
        ...normalizeInstallmentRow(r),
        member_name: String(r.member_name || ''),
        member_no: String(r.member_no || ''),
        member_phone: String(r.member_phone || ''),
        member_photo: String(r.member_photo || ''),
        loan_code: String(r.loan_code || ''),
        receipt_no: String(r.receipt_no || ''),
        collected_by: String(r.collected_by || ''),
        payment_method: String(r.payment_method || ''),
        paid_at: String(r.paid_at || ''),
        operator_name: String(r.operator_name || ''),
      }));

      if (q) {
        items = items.filter(
          (item) =>
            item.member_name.toLowerCase().includes(q) ||
            item.member_no.toLowerCase().includes(q) ||
            item.loan_code.toLowerCase().includes(q) ||
            item.receipt_no.toLowerCase().includes(q) ||
            item.collected_by.toLowerCase().includes(q)
        );
      }

      const totalAmount = items.reduce((s, r) => s + Number(r.amount || 0), 0);
      res.json({
        month: month || 'all',
        count: items.length,
        totalAmount,
        items,
      });
    })
  );

  // Admin: Other Income, Other Expense, Founder Savings Matrix & Charge Rules
  app.get(
    '/api/admin/other-ledger',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer', 'investor']),
    wrap(async (_req, res) => {
      const [incomeRaw, expenseRaw, founderSavRaw] = await Promise.all([
        dbAll<Record<string, unknown>>(
          "SELECT * FROM other_ledger WHERE entry_type = 'income' ORDER BY serial_no DESC, id DESC"
        ),
        dbAll<Record<string, unknown>>(
          "SELECT * FROM other_ledger WHERE entry_type = 'expense' ORDER BY serial_no DESC, id DESC"
        ),
        dbAll<Record<string, unknown>>(
          'SELECT id, month_label as month, faysal, noman, tajul, ikbal, mikail FROM founder_monthly_savings ORDER BY sort_order ASC, id ASC'
        ),
      ]);

      res.json({
        income: incomeRaw.map((r) => ({ ...r, id: Number(r.id), serial_no: Number(r.serial_no || 0), amount: Number(r.amount || 0) })),
        expense: expenseRaw.map((r) => ({ ...r, id: Number(r.id), serial_no: Number(r.serial_no || 0), amount: Number(r.amount || 0) })),
        founderMonthlySavings: founderSavRaw.map((r) => ({
          id: Number(r.id),
          month: String(r.month || ''),
          faysal: Number(r.faysal || 0),
          noman: Number(r.noman || 0),
          tajul: Number(r.tajul || 0),
          ikbal: Number(r.ikbal || 0),
          mikail: Number(r.mikail || 0),
        })),
        loanChargeRules: [
          { range: '১ – ১০,০০০ টাকা', fee: 200 },
          { range: '১১,০০০ – ৩০,০০০ টাকা', fee: 300 },
          { range: '৩১,০০০ – ৫০,০০০ টাকা', fee: 400 },
          { range: '৫১,০০০ – ১,০০,০০০ টাকা', fee: 500 },
        ],
      });
    })
  );

  app.post(
    '/api/admin/other-ledger',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const { entryType, entryMonth, description, amount } = req.body as {
        entryType: 'income' | 'expense';
        entryMonth?: string;
        description: string;
        amount: number;
      };

      if ((entryType !== 'income' && entryType !== 'expense') || !description?.trim() || !amount || amount <= 0) {
        res.status(400).json({ error: 'ধরন (আয়/ব্যয়), বিবরণ এবং সঠিক পরিমাণ দিন।' });
        return;
      }

      const maxRow = await dbGet<{ m: string | number }>(
        'SELECT COALESCE(MAX(serial_no), 0) as m FROM other_ledger WHERE entry_type = ?',
        [entryType]
      );
      const maxSerial = Number(maxRow?.m || 0);

      const insertedId = await dbInsert(
        `INSERT INTO other_ledger (entry_type, serial_no, entry_month, description, amount)
         VALUES (?, ?, ?, ?, ?)`,
        [entryType, maxSerial + 1, entryMonth?.trim() || 'নভেম্বর ২০২৬', description.trim(), Number(amount)]
      );

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: entryType === 'income' ? 'ADD_OTHER_INCOME' : 'ADD_OTHER_EXPENSE',
        entityType: 'other_ledger',
        entityId: String(insertedId),
        details: `${entryType === 'income' ? 'অন্যান্য আয়' : 'অন্যান্য ব্যয়'}: ${description.trim()} — ৳${amount} এন্ট্রি করা হয়েছে।`,
      });

      res.status(201).json({ id: insertedId, serialNo: maxSerial + 1 });
    })
  );

  // Mistake Correction: Update or Delete Other Income / Expense entry
  app.patch(
    '/api/admin/other-ledger/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const { entryType, entryMonth, description, amount } = req.body as {
        entryType?: 'income' | 'expense';
        entryMonth?: string;
        description?: string;
        amount?: number;
      };
      const existing = await dbGet<{
        id: number;
        entry_type: 'income' | 'expense';
        entry_month: string;
        description: string;
        amount: number;
      }>('SELECT id, entry_type, entry_month, description, amount FROM other_ledger WHERE id = ?', [id]);
      if (!existing) {
        res.status(404).json({ error: 'হিসাবের এন্ট্রি পাওয়া যায়নি।' });
        return;
      }

      const nextType = entryType === 'income' || entryType === 'expense' ? entryType : existing.entry_type;
      const nextMonth = entryMonth !== undefined ? entryMonth.trim() : existing.entry_month;
      const nextDesc = description !== undefined && description.trim() ? description.trim() : existing.description;
      const nextAmt = amount !== undefined && Number(amount) > 0 ? Number(amount) : existing.amount;

      await dbRun('UPDATE other_ledger SET entry_type = ?, entry_month = ?, description = ?, amount = ? WHERE id = ?', [
        nextType,
        nextMonth,
        nextDesc,
        nextAmt,
        id,
      ]);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'EDIT_OTHER_LEDGER',
        entityType: 'other_ledger',
        entityId: String(id),
        details: `অন্যান্য হিসাব সংশোধন: "${existing.description}" (৳${existing.amount}) → "${nextDesc}" (৳${nextAmt})।`,
        beforeObj: existing,
        afterObj: { entry_type: nextType, entry_month: nextMonth, description: nextDesc, amount: nextAmt },
      });

      res.json({ ok: true });
    })
  );

  app.delete(
    '/api/admin/other-ledger/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const existing = await dbGet<{ id: number; entry_type: string; description: string; amount: number }>(
        'SELECT id, entry_type, description, amount FROM other_ledger WHERE id = ?',
        [id]
      );
      if (!existing) {
        res.status(404).json({ error: 'হিসাবের এন্ট্রি পাওয়া যায়নি।' });
        return;
      }
      await dbRun('DELETE FROM other_ledger WHERE id = ?', [id]);
      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'DELETE_OTHER_LEDGER',
        entityType: 'other_ledger',
        entityId: String(id),
        details: `ভুল এন্ট্রি বাতিল (${existing.entry_type}): "${existing.description}" (৳${existing.amount}) মুছে ফেলা হয়েছে।`,
        beforeObj: existing,
      });
      res.json({ ok: true });
    })
  );

  // Founder Monthly Savings Matrix: Add Month or Edit Existing Month Row & Sync Investor Balances
  app.post(
    '/api/admin/founder-savings',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const { month, faysal, noman, tajul, ikbal, mikail } = req.body as {
        month?: string;
        faysal?: number;
        noman?: number;
        tajul?: number;
        ikbal?: number;
        mikail?: number;
      };
      if (!month?.trim()) {
        res.status(400).json({ error: 'মাসের নাম দিন (যেমন: Dec-26 বা ডিসে-২৬)।' });
        return;
      }
      const cleanMonth = month.trim();
      const vals = {
        faysal: Math.max(0, Number(faysal || 0)),
        noman: Math.max(0, Number(noman || 0)),
        tajul: Math.max(0, Number(tajul || 0)),
        ikbal: Math.max(0, Number(ikbal || 0)),
        mikail: Math.max(0, Number(mikail || 0)),
      };

      const existing = await dbGet<{
        id: number;
        faysal: number;
        noman: number;
        tajul: number;
        ikbal: number;
        mikail: number;
      }>('SELECT id, faysal, noman, tajul, ikbal, mikail FROM founder_monthly_savings WHERE month_label = ?', [
        cleanMonth,
      ]);

      let rowId = existing?.id || 0;
      if (existing) {
        await dbRun(
          `UPDATE founder_monthly_savings
           SET faysal = ?, noman = ?, tajul = ?, ikbal = ?, mikail = ?, updated_at = ?
           WHERE id = ?`,
          [vals.faysal, vals.noman, vals.tajul, vals.ikbal, vals.mikail, new Date().toISOString(), existing.id]
        );
      } else {
        const maxSort = await dbGet<{ m: string | number }>('SELECT COALESCE(MAX(sort_order), 0) as m FROM founder_monthly_savings');
        rowId = await dbInsert(
          `INSERT INTO founder_monthly_savings (month_label, sort_order, faysal, noman, tajul, ikbal, mikail, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [cleanMonth, Number(maxSort?.m || 0) + 1, vals.faysal, vals.noman, vals.tajul, vals.ikbal, vals.mikail, new Date().toISOString()]
        );
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      for (const k of ['faysal', 'noman', 'tajul', 'ikbal', 'mikail'] as const) {
        const prev = Number(existing?.[k] || 0);
        const delta = vals[k] - prev;
        if (delta !== 0) {
          const inv = await dbGet<{ id: number; monthly_savings: number; invested_amount: number }>(
            'SELECT id, monthly_savings, invested_amount FROM investors WHERE LOWER(username) = ? OR LOWER(username) = ?',
            [k, `${k}_founder`]
          );
          if (inv) {
            const nextSav = Math.max(0, Number(inv.monthly_savings || 0) + delta);
            const nextInv = Math.max(0, Number(inv.invested_amount || 0) + delta);
            await dbRun('UPDATE investors SET monthly_savings = ?, invested_amount = ? WHERE id = ?', [
              nextSav,
              nextInv,
              inv.id,
            ]);
            await dbRun(
              `INSERT INTO investor_transactions (investor_id, tx_type, amount, note, tx_date, recorded_by)
               VALUES (?, 'savings', ?, ?, ?, ?)`,
              [inv.id, Math.abs(delta), `${existing ? 'সংশোধিত ' : ''}মাসিক সঞ্চয় (${cleanMonth})`, todayIso, req.auth!.fullName]
            );
          }
        }
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: existing ? 'EDIT_FOUNDER_SAVINGS' : 'ADD_FOUNDER_SAVINGS',
        entityType: 'founder_monthly_savings',
        entityId: cleanMonth,
        details: `${cleanMonth} মাসের উদ্যোক্তা সঞ্চয় জমা হালনাগাদ করা হয়েছে (ফয়সাল ৳${vals.faysal}, নোমান ৳${vals.noman}, তাজুল ৳${vals.tajul}, ইকবাল ৳${vals.ikbal}, মিকাইল ৳${vals.mikail})।`,
      });

      res.status(existing ? 200 : 201).json({ ok: true, id: rowId });
    })
  );

  app.patch(
    '/api/admin/founder-savings/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const { month, faysal, noman, tajul, ikbal, mikail } = req.body as {
        month?: string;
        faysal?: number;
        noman?: number;
        tajul?: number;
        ikbal?: number;
        mikail?: number;
      };
      const existing = await dbGet<{
        id: number;
        month_label: string;
        faysal: number;
        noman: number;
        tajul: number;
        ikbal: number;
        mikail: number;
      }>('SELECT * FROM founder_monthly_savings WHERE id = ?', [id]);
      if (!existing) {
        res.status(404).json({ error: 'সঞ্চয়ের সারি পাওয়া যায়নি।' });
        return;
      }

      const nextMonth = month?.trim() || existing.month_label;
      const vals = {
        faysal: faysal !== undefined ? Math.max(0, Number(faysal)) : Number(existing.faysal || 0),
        noman: noman !== undefined ? Math.max(0, Number(noman)) : Number(existing.noman || 0),
        tajul: tajul !== undefined ? Math.max(0, Number(tajul)) : Number(existing.tajul || 0),
        ikbal: ikbal !== undefined ? Math.max(0, Number(ikbal)) : Number(existing.ikbal || 0),
        mikail: mikail !== undefined ? Math.max(0, Number(mikail)) : Number(existing.mikail || 0),
      };

      await dbRun(
        `UPDATE founder_monthly_savings
         SET month_label = ?, faysal = ?, noman = ?, tajul = ?, ikbal = ?, mikail = ?, updated_at = ?
         WHERE id = ?`,
        [nextMonth, vals.faysal, vals.noman, vals.tajul, vals.ikbal, vals.mikail, new Date().toISOString(), id]
      );

      for (const k of ['faysal', 'noman', 'tajul', 'ikbal', 'mikail'] as const) {
        const delta = vals[k] - Number(existing[k] || 0);
        if (delta !== 0) {
          const inv = await dbGet<{ id: number; monthly_savings: number; invested_amount: number }>(
            'SELECT id, monthly_savings, invested_amount FROM investors WHERE LOWER(username) = ? OR LOWER(username) = ?',
            [k, `${k}_founder`]
          );
          if (inv) {
            await dbRun('UPDATE investors SET monthly_savings = ?, invested_amount = ? WHERE id = ?', [
              Math.max(0, Number(inv.monthly_savings || 0) + delta),
              Math.max(0, Number(inv.invested_amount || 0) + delta),
              inv.id,
            ]);
          }
        }
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'EDIT_FOUNDER_SAVINGS',
        entityType: 'founder_monthly_savings',
        entityId: nextMonth,
        details: `${nextMonth} মাসের উদ্যোক্তা সঞ্চয় সংশোধন করা হয়েছে।`,
        beforeObj: existing,
        afterObj: { month_label: nextMonth, ...vals },
      });

      res.json({ ok: true });
    })
  );

  // Admin: List Members with Loans
  app.get(
    '/api/admin/members',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer', 'investor']),
    wrap(async (_req, res) => {
      const [members, loans, installments, memberUsers] = await Promise.all([
        dbAll<Record<string, unknown>>('SELECT * FROM members ORDER BY id ASC'),
        dbAll<Record<string, unknown>>('SELECT * FROM loans ORDER BY id DESC'),
        dbAll<Record<string, unknown>>(
          'SELECT * FROM installments ORDER BY paid_at DESC, id DESC LIMIT 10000'
        ),
        dbAll<{
          username: string | null;
          phone: string | null;
          password_hash: string | null;
          failed_login_attempts: number | string | null;
          locked_until: string | null;
          pin_issued_at: string | null;
          pin_issued_by: string | null;
        }>(
          "SELECT username, phone, password_hash, failed_login_attempts, locked_until, pin_issued_at, pin_issued_by FROM users WHERE role = 'member'"
        ),
      ]);

      const userByUsername = new Map<string, (typeof memberUsers)[number]>();
      const userByPhone = new Map<string, (typeof memberUsers)[number]>();
      for (const u of memberUsers) {
        if (u.username) userByUsername.set(u.username.toLowerCase(), u);
        if (u.phone && u.phone.trim()) userByPhone.set(u.phone.trim(), u);
      }

      const loansByMember = new Map<number, Array<Record<string, unknown>>>();
      for (const rawLoan of loans) {
        const l = normalizeLoanRow(rawLoan);
        const mid = l.member_id;
        const arr = loansByMember.get(mid) || [];
        arr.push(l);
        loansByMember.set(mid, arr);
      }

      const instByMember = new Map<number, Array<Record<string, unknown>>>();
      for (const rawInst of installments) {
        const ins = normalizeInstallmentRow(rawInst);
        const mid = ins.member_id;
        const arr = instByMember.get(mid) || [];
        arr.push(ins);
        instByMember.set(mid, arr);
      }

      const nowMs = Date.now();
      const result = members.map((m) => {
        const mid = Number(m.id);
        const memberNo = String(m.member_no || '').toLowerCase();
        const phone = String(m.phone || '').trim();
        const matchedUser =
          (memberNo ? userByUsername.get(memberNo) : undefined) ||
          (phone ? userByPhone.get(phone) : undefined);
        const rawLockedUntil = matchedUser?.locked_until || null;
        const isCurrentlyLocked =
          Boolean(rawLockedUntil) && new Date(String(rawLockedUntil)).getTime() > nowMs;
        return {
          ...m,
          id: mid,
          loans: loansByMember.get(mid) || [],
          recentInstallments: instByMember.get(mid) || [],
          hasPin: Boolean(matchedUser?.password_hash),
          pinIssuedAt: matchedUser?.pin_issued_at || null,
          pinIssuedBy: matchedUser?.pin_issued_by || null,
          pinLockedUntil: isCurrentlyLocked ? rawLockedUntil : null,
          failedLoginAttempts: Number(matchedUser?.failed_login_attempts || 0),
        };
      });
      res.json(result);
    })
  );

  // Admin: Create Member (and optional initial loan)
  app.post(
    '/api/admin/members',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const {
        memberNo,
        name,
        fatherOrHusband,
        phone,
        email,
        nid,
        nidDocUrl,
        address,
        occupation,
        photoUrl,
        initialLoan,
      } = req.body as {
        memberNo?: string;
        name?: string;
        fatherOrHusband?: string;
        phone?: string;
        email?: string;
        nid?: string;
        nidDocUrl?: string;
        address?: string;
        occupation?: string;
        photoUrl?: string;
        initialLoan?: {
          principalAmount: number;
          interestRate: number;
          totalInstallments: number;
          frequency: string;
          purpose?: string;
          guarantorName?: string;
          guarantorPhone?: string;
          guarantorNid?: string;
          guarantorRelation?: string;
          documentUrl?: string;
          operatorName?: string;
        };
      };

      if (!name?.trim()) {
        res.status(400).json({ error: 'গ্রাহকের নাম আবশ্যক।' });
        return;
      }

      const rawPhone = phone?.trim() || '';
      if (rawPhone && !isValidBdPhone(rawPhone)) {
        res.status(400).json({ error: BD_PHONE_ERROR_BN });
        return;
      }
      const cleanPhone = rawPhone ? normalizeBdPhone(rawPhone) : '';

      const assignedNo = memberNo?.trim() ? memberNo.trim().toUpperCase() : await generateMemberNo();
      const existing = await dbGet<{ id: number }>('SELECT id FROM members WHERE UPPER(member_no) = UPPER(?)', [assignedNo]);
      if (existing) {
        res.status(409).json({ error: `সদস্য নং ${assignedNo} ইতিমধ্যেই ব্যবহৃত হয়েছে।` });
        return;
      }

      const joinedAt = new Date().toISOString().slice(0, 10);
      const memberId = await dbInsert(
        `INSERT INTO members (member_no, name, father_or_husband, phone, email, nid, nid_doc_url, address, occupation, photo_url, status, joined_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [
          assignedNo,
          name.trim(),
          fatherOrHusband?.trim() || '',
          cleanPhone,
          email?.trim() || '',
          nid?.trim() || '',
          nidDocUrl?.trim() || '',
          address?.trim() || '',
          occupation?.trim() || '',
          photoUrl?.trim() || '',
          joinedAt,
          isSuperActor(req.auth) ? 'system' : req.auth!.email || req.auth!.username,
        ]
      );

      let createdLoanCode = '';
      if (initialLoan && initialLoan.principalAmount > 0) {
        const principal = Number(initialLoan.principalAmount);
        const rate = Number(initialLoan.interestRate ?? 20);
        const totalPayable = Math.round(principal + (principal * rate) / 100);
        const instCount = Number(initialLoan.totalInstallments || 12);
        const freq = initialLoan.frequency || 'monthly';
        const instAmount = Math.ceil(totalPayable / instCount);
        if (memberNo?.trim()) {
          const loanCodeTaken = await dbGet<{ id: number }>(
            'SELECT id FROM loans WHERE UPPER(loan_code) = UPPER(?)',
            [assignedNo]
          );
          createdLoanCode = loanCodeTaken ? await generateLoanCode() : assignedNo;
        } else {
          createdLoanCode = await generateLoanCode();
        }
        const freqDays = freq === 'daily' ? 1 : freq === 'monthly' ? 30 : 7;
        const opName = initialLoan.operatorName?.trim() || '';

        await dbRun(
          `INSERT INTO loans (
             member_id, loan_code, principal_amount, interest_rate, total_payable, installment_amount,
             total_installments, paid_installments, paid_amount, frequency, start_date, next_due_date,
             status, purpose, guarantor_name, guarantor_phone, guarantor_nid, guarantor_relation, document_url, operator_name
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`,
          [
            memberId,
            createdLoanCode,
            principal,
            rate,
            totalPayable,
            instAmount,
            instCount,
            freq,
            joinedAt,
            addDays(joinedAt, freqDays),
            initialLoan.purpose?.trim() || 'ব্যবসায়িক মূলধন',
            initialLoan.guarantorName?.trim() || '',
            initialLoan.guarantorPhone?.trim() || '',
            initialLoan.guarantorNid?.trim() || '',
            initialLoan.guarantorRelation?.trim() || '',
            initialLoan.documentUrl?.trim() || '',
            opName,
          ]
        );
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'CREATE_MEMBER',
        entityType: 'member',
        entityId: assignedNo,
        details: `নতুন গ্রাহক ${name.trim()} (${assignedNo}) যোগ করা হয়েছে${createdLoanCode ? ` ও ঋণ ${createdLoanCode} ইস্যু হয়েছে` : ''}।`,
      });

      res.status(201).json({ id: memberId, memberNo: assignedNo, loanCode: createdLoanCode });
    })
  );

  // Admin: Issue New Loan to Existing Member
  app.post(
    '/api/admin/members/:id/loans',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const memberId = Number(req.params.id);
      const {
        principalAmount,
        interestRate,
        totalInstallments,
        frequency,
        purpose,
        guarantorName,
        guarantorPhone,
        guarantorNid,
        guarantorRelation,
        documentUrl,
        operatorName,
      } = req.body as {
        principalAmount: number;
        interestRate: number;
        totalInstallments: number;
        frequency: string;
        purpose?: string;
        guarantorName?: string;
        guarantorPhone?: string;
        guarantorNid?: string;
        guarantorRelation?: string;
        documentUrl?: string;
        operatorName?: string;
      };

      const member = await dbGet<{ id: number; member_no: string; name: string }>(
        'SELECT id, member_no, name FROM members WHERE id = ?',
        [memberId]
      );
      if (!member) {
        res.status(404).json({ error: 'গ্রাহক পাওয়া যায়নি।' });
        return;
      }
      if (!principalAmount || principalAmount <= 0) {
        res.status(400).json({ error: 'সঠিক ঋণের পরিমাণ দিন।' });
        return;
      }

      const principal = Number(principalAmount);
      const rate = Number(interestRate ?? 20);
      const totalPayable = Math.round(principal + (principal * rate) / 100);
      const instCount = Number(totalInstallments || 12);
      const freq = frequency || 'monthly';
      const instAmount = Math.ceil(totalPayable / instCount);
      const loanCode = await generateLoanCode();
      const startDate = new Date().toISOString().slice(0, 10);
      const freqDays = freq === 'daily' ? 1 : freq === 'monthly' ? 30 : 7;
      const opName = operatorName?.trim() || '';

      await dbRun(
        `INSERT INTO loans (
           member_id, loan_code, principal_amount, interest_rate, total_payable, installment_amount,
           total_installments, paid_installments, paid_amount, frequency, start_date, next_due_date,
           status, purpose, guarantor_name, guarantor_phone, guarantor_nid, guarantor_relation, document_url, operator_name
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`,
        [
          memberId,
          loanCode,
          principal,
          rate,
          totalPayable,
          instAmount,
          instCount,
          freq,
          startDate,
          addDays(startDate, freqDays),
          purpose?.trim() || '',
          guarantorName?.trim() || '',
          guarantorPhone?.trim() || '',
          guarantorNid?.trim() || '',
          guarantorRelation?.trim() || '',
          documentUrl?.trim() || '',
          opName,
        ]
      );

      await dbRun("UPDATE members SET status = 'active' WHERE id = ?", [memberId]);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'CREATE_LOAN',
        entityType: 'loan',
        entityId: loanCode,
        details: `${member.name} (${member.member_no}) এর নামে ৳${principal} টাকার নতুন ঋণ (${loanCode}, ${instCount} কিস্তি) অনুমোদন করা হয়েছে।`,
      });

      res.status(201).json({ loanCode, totalPayable, installmentAmount: instAmount });
    })
  );

  // Admin: Update Member Profile Details, Member No & Photo
  app.patch(
    '/api/admin/members/:id',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const memberId = Number(req.params.id);
      const {
        memberNo,
        syncLoanCode,
        name,
        fatherOrHusband,
        phone,
        email,
        nid,
        nidDocUrl,
        address,
        occupation,
        photoUrl,
        operatorName,
        operatorLoanId,
      } = req.body as {
        memberNo?: string;
        syncLoanCode?: boolean;
        name?: string;
        fatherOrHusband?: string;
        phone?: string;
        email?: string;
        nid?: string;
        nidDocUrl?: string;
        address?: string;
        occupation?: string;
        photoUrl?: string;
        operatorName?: string;
        operatorLoanId?: number;
      };

      const existing = await dbGet<{
        id: number;
        member_no: string;
        name: string;
        father_or_husband: string;
        phone: string;
        email: string;
        nid: string;
        nid_doc_url: string;
        address: string;
        occupation: string;
        photo_url: string;
      }>('SELECT * FROM members WHERE id = ?', [memberId]);
      if (!existing) {
        res.status(404).json({ error: 'গ্রাহক পাওয়া যায়নি।' });
        return;
      }

      const nextMemberNo = memberNo !== undefined && memberNo.trim() ? memberNo.trim().toUpperCase() : existing.member_no;
      if (nextMemberNo !== existing.member_no) {
        const conflict = await dbGet<{ id: number }>(
          'SELECT id FROM members WHERE UPPER(member_no) = UPPER(?) AND id != ?',
          [nextMemberNo, memberId]
        );
        if (conflict) {
          res.status(409).json({ error: `সদস্য আইডি ${nextMemberNo} ইতিমধ্যেই অন্য গ্রাহকের জন্য ব্যবহৃত হচ্ছে।` });
          return;
        }
      }

      const nextName = name !== undefined ? name.trim() : existing.name;
      let nextPhone = existing.phone;
      if (phone !== undefined) {
        const trimmed = phone.trim();
        if (!trimmed) {
          nextPhone = '';
        } else if (!isValidBdPhone(trimmed)) {
          res.status(400).json({ error: BD_PHONE_ERROR_BN });
          return;
        } else {
          nextPhone = normalizeBdPhone(trimmed);
        }
      }
      if (!nextName) {
        res.status(400).json({ error: 'গ্রাহকের নাম আবশ্যক।' });
        return;
      }

      const nextFather = fatherOrHusband !== undefined ? fatherOrHusband.trim() : existing.father_or_husband;
      const nextEmail = email !== undefined ? email.trim() : existing.email;
      const nextNid = nid !== undefined ? nid.trim() : existing.nid;
      const nextNidDoc = nidDocUrl !== undefined ? nidDocUrl.trim() : existing.nid_doc_url || '';
      const nextAddr = address !== undefined ? address.trim() : existing.address;
      const nextOcc = occupation !== undefined ? occupation.trim() : existing.occupation;
      const nextPhoto = photoUrl !== undefined ? photoUrl.trim() : existing.photo_url;

      await dbRun(
        `UPDATE members
         SET member_no = ?, name = ?, father_or_husband = ?, phone = ?, email = ?, nid = ?, nid_doc_url = ?, address = ?, occupation = ?, photo_url = ?
         WHERE id = ?`,
        [nextMemberNo, nextName, nextFather, nextPhone, nextEmail, nextNid, nextNidDoc, nextAddr, nextOcc, nextPhoto, memberId]
      );

      if (nextMemberNo !== existing.member_no) {
        await dbRun(
          `UPDATE users SET username = ? WHERE role = 'member' AND LOWER(COALESCE(username, '')) = LOWER(?)`,
          [nextMemberNo.toLowerCase(), existing.member_no]
        );
        if (syncLoanCode !== false) {
          const matchingLoan = await dbGet<{ id: number }>(
            'SELECT id FROM loans WHERE member_id = ? AND UPPER(loan_code) = UPPER(?) LIMIT 1',
            [memberId, existing.member_no]
          );
          if (matchingLoan) {
            const loanConflict = await dbGet<{ id: number }>(
              'SELECT id FROM loans WHERE UPPER(loan_code) = UPPER(?) AND id != ?',
              [nextMemberNo, matchingLoan.id]
            );
            if (!loanConflict) {
              await dbRun('UPDATE loans SET loan_code = ? WHERE id = ?', [nextMemberNo, matchingLoan.id]);
            }
          }
        }
      }

      let updatedOperatorNote = '';
      if (operatorName !== undefined) {
        const cleanOp = operatorName.trim();
        let targetLoan: { id: number; loan_code: string; operator_name: string } | undefined;
        if (operatorLoanId && Number(operatorLoanId) > 0) {
          targetLoan = await dbGet<{ id: number; loan_code: string; operator_name: string }>(
            'SELECT id, loan_code, operator_name FROM loans WHERE id = ? AND member_id = ?',
            [Number(operatorLoanId), memberId]
          );
        } else {
          targetLoan = await dbGet<{ id: number; loan_code: string; operator_name: string }>(
            `SELECT id, loan_code, operator_name FROM loans
             WHERE member_id = ?
             ORDER BY CASE WHEN status != 'closed' THEN 0 ELSE 1 END, id DESC
             LIMIT 1`,
            [memberId]
          );
        }
        if (targetLoan && String(targetLoan.operator_name || '') !== cleanOp) {
          await dbRun('UPDATE loans SET operator_name = ? WHERE id = ?', [cleanOp, targetLoan.id]);
          updatedOperatorNote = ` (ঋণ ${targetLoan.loan_code} অপারেটর: ${targetLoan.operator_name || 'নির্ধারিত নয়'} → ${cleanOp || 'নির্ধারিত নয়'})`;
        }
      }

      await dbRun(
        `UPDATE users
         SET full_name = ?, photo_url = ?, email = COALESCE(NULLIF(?, ''), email), phone = ?
         WHERE role = 'member' AND (LOWER(COALESCE(username, '')) = LOWER(?) OR phone = ?)`,
        [nextName, nextPhoto, nextEmail, nextPhone, nextMemberNo, existing.phone]
      );

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'UPDATE_MEMBER_PROFILE',
        entityType: 'member',
        entityId: nextMemberNo,
        details: `${nextName} (${existing.member_no}${nextMemberNo !== existing.member_no ? ` → ${nextMemberNo}` : ''}) এর প্রোফাইল তথ্য ও ছবি হালনাগাদ করা হয়েছে${updatedOperatorNote}।`,
      });

      res.json({ ok: true, memberNo: nextMemberNo, photoUrl: nextPhoto, nidDocUrl: nextNidDoc });
    })
  );

  // Admin: Permanently Delete Member & Associated Loans/Installments (frees up serial number)
  app.delete(
    '/api/admin/members/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const memberId = Number(req.params.id);
      if (!Number.isInteger(memberId) || memberId <= 0) {
        res.status(400).json({ error: 'সঠিক গ্রাহক আইডি প্রদান করুন।' });
        return;
      }

      const member = await dbGet<Record<string, unknown>>('SELECT * FROM members WHERE id = ?', [memberId]);
      if (!member) {
        res.status(404).json({ error: 'গ্রাহক পাওয়া যায়নি।' });
        return;
      }

      const memberNo = String(member.member_no || '');
      const memberName = String(member.name || '');

      const memberLoans = await dbAll<{ id: number; loan_code: string; principal_amount: number }>(
        'SELECT id, loan_code, principal_amount FROM loans WHERE member_id = ?',
        [memberId]
      );
      const instStats = await dbGet<{ cnt: string | number }>(
        'SELECT COUNT(*) as cnt FROM installments WHERE member_id = ?',
        [memberId]
      );
      const deletedInstallmentsCount = Number(instStats?.cnt || 0);

      await dbRun('DELETE FROM installments WHERE member_id = ?', [memberId]);
      await dbRun('DELETE FROM payment_requests WHERE member_id = ?', [memberId]);
      await dbRun('DELETE FROM notifications WHERE member_id = ?', [memberId]);
      await dbRun('DELETE FROM loans WHERE member_id = ?', [memberId]);
      // Only remove the portal user matched by member_no username so other records sharing a phone stay safe
      if (memberNo) {
        await dbRun(
          "DELETE FROM users WHERE role = 'member' AND LOWER(COALESCE(username, '')) = LOWER(?)",
          [memberNo]
        );
        invalidateAuthUserCache();
      }
      await dbRun('DELETE FROM members WHERE id = ?', [memberId]);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'DELETE_MEMBER',
        entityType: 'member',
        entityId: memberNo,
        details: `গ্রাহক ${memberName} (${memberNo}) সহ ${memberLoans.length}টি ঋণ ও ${deletedInstallmentsCount}টি কিস্তি স্থায়ীভাবে মুছে ফেলা হয়েছে। সিরিয়াল নম্বর ${memberNo} পুনরায় ব্যবহারের জন্য খালি হয়েছে।`,
        beforeObj: {
          member,
          loans: memberLoans,
          installmentCount: deletedInstallmentsCount,
        },
      });

      res.json({
        ok: true,
        deletedMemberNo: memberNo,
        deletedLoansCount: memberLoans.length,
        deletedInstallmentsCount,
        message: `গ্রাহক ${memberName} (${memberNo}) সম্পূর্ণ মুছে ফেলা হয়েছে। সিরিয়াল নম্বর ${memberNo} এখন পুনরায় ব্যবহার করা যাবে।`,
      });
    })
  );

  // Admin: Generate / Reset Single Member 6-Digit Auto-PIN
  app.post(
    '/api/admin/members/:id/reset-credentials',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const memberId = Number(req.params.id);
      const member = await dbGet<{
        id: number;
        member_no: string;
        name: string;
        phone: string;
        email: string;
        photo_url: string;
      }>('SELECT id, member_no, name, phone, email, photo_url FROM members WHERE id = ?', [memberId]);

      if (!member) {
        res.status(404).json({ error: 'গ্রাহক পাওয়া যায়নি।' });
        return;
      }

      const rawPassword = generateSixDigitPin();
      const hashed = hashPassword(rawPassword);

      const byUsername = await dbGet<{ id: number; role: string; username: string | null }>(
        `SELECT id, role, username FROM users WHERE LOWER(COALESCE(username, '')) = LOWER(?) LIMIT 1`,
        [member.member_no]
      );
      const byPhoneFallback =
        !byUsername && member.phone?.trim()
          ? await dbGet<{ id: number; role: string; username: string | null }>(
              `SELECT id, role, username FROM users
               WHERE role = 'member'
                 AND phone IS NOT NULL AND phone != '' AND phone = ?
                 AND (username IS NULL OR username = '' OR LOWER(username) = LOWER(?))
               LIMIT 1`,
              [member.phone.trim(), member.member_no]
            )
          : undefined;
      const existingUser = byUsername || byPhoneFallback;

      if (existingUser && existingUser.role !== 'member') {
        res.status(409).json({
          error: 'এই আইডিটি একটি অ্যাডমিন/টিম অ্যাকাউন্টের সাথে যুক্ত, তাই সদস্য পাসওয়ার্ড ওভাররাইট করা যায়নি।',
        });
        return;
      }

      const issuedAt = new Date().toISOString();
      const issuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      const encryptedCred = encryptIssuedCredential(rawPassword);

      if (existingUser) {
        await dbRun(
          'UPDATE users SET password_hash = ?, full_name = ?, photo_url = ?, is_active = 1, failed_login_attempts = 0, locked_until = NULL, pin_issued_at = ?, pin_issued_by = ?, issued_cred_enc = ? WHERE id = ?',
          [hashed, member.name, member.photo_url || '', issuedAt, issuedBy, encryptedCred, existingUser.id]
        );
        invalidateAuthUserCache(existingUser.id);
      } else {
        const cleanEmail = member.email?.trim() || null;
        const cleanPhone = member.phone?.trim() || null;
        try {
          await dbRun(
            `INSERT INTO users (email, username, phone, password_hash, full_name, role, photo_url, permissions_json, is_active, failed_login_attempts, locked_until, pin_issued_at, pin_issued_by, issued_cred_enc)
             VALUES (?, ?, ?, ?, ?, 'member', ?, '{}', 1, 0, NULL, ?, ?, ?)`,
            [cleanEmail, member.member_no.toLowerCase(), cleanPhone, hashed, member.name, member.photo_url || '', issuedAt, issuedBy, encryptedCred]
          );
        } catch {
          try {
            await dbRun(
              `INSERT INTO users (email, username, phone, password_hash, full_name, role, photo_url, permissions_json, is_active, failed_login_attempts, locked_until, pin_issued_at, pin_issued_by, issued_cred_enc)
               VALUES (NULL, ?, ?, ?, ?, 'member', ?, '{}', 1, 0, NULL, ?, ?, ?)`,
              [member.member_no.toLowerCase(), cleanPhone, hashed, member.name, member.photo_url || '', issuedAt, issuedBy, encryptedCred]
            );
          } catch {
            // Shared/duplicate phone with another account — create PIN keyed strictly by unique member_no
            await dbRun(
              `INSERT INTO users (email, username, phone, password_hash, full_name, role, photo_url, permissions_json, is_active, failed_login_attempts, locked_until, pin_issued_at, pin_issued_by, issued_cred_enc)
               VALUES (NULL, ?, NULL, ?, ?, 'member', ?, '{}', 1, 0, NULL, ?, ?, ?)`,
              [member.member_no.toLowerCase(), hashed, member.name, member.photo_url || '', issuedAt, issuedBy, encryptedCred]
            );
          }
        }
        invalidateAuthUserCache();
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'RESET_MEMBER_PASSWORD',
        entityType: 'member',
        entityId: member.member_no,
        details: `গ্রাহক ${member.name} (${member.member_no}) এর ৬ সংখ্যার অটো লগইন পাসওয়ার্ড তৈরি/রিসেট করা হয়েছে।`,
      });

      res.json({
        memberNo: member.member_no,
        phone: member.phone,
        generatedPassword: rawPassword,
        pinIssuedAt: issuedAt,
        pinIssuedBy: issuedBy,
      });
    })
  );

  // Admin: Unlock a locked member login without changing their existing PIN
  app.post(
    '/api/admin/members/:id/unlock-login',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const memberId = Number(req.params.id);
      const member = await dbGet<{
        id: number;
        member_no: string;
        name: string;
        phone: string;
      }>('SELECT id, member_no, name, phone FROM members WHERE id = ?', [memberId]);

      if (!member) {
        res.status(404).json({ error: 'গ্রাহক পাওয়া যায়নি।' });
        return;
      }

      const existingUser = await dbGet<{ id: number; role: string }>(
        `SELECT id, role FROM users
         WHERE role = 'member' AND (LOWER(COALESCE(username, '')) = LOWER(?) OR (phone IS NOT NULL AND phone != '' AND phone = ?))
         LIMIT 1`,
        [member.member_no, member.phone]
      );

      if (!existingUser) {
        res.status(404).json({ error: 'এই গ্রাহকের এখনো কোনো লগইন পিন তৈরি করা হয়নি।' });
        return;
      }

      await dbRun(
        'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
        [existingUser.id]
      );
      invalidateAuthUserCache(existingUser.id);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'UNLOCK_MEMBER_LOGIN',
        entityType: 'member',
        entityId: member.member_no,
        details: `গ্রাহক ${member.name} (${member.member_no}) এর লগইন লক খুলে দেওয়া হয়েছে (আগের পিন অপরিবর্তিত)।`,
      });

      res.json({
        ok: true,
        message: 'গ্রাহকের লগইন লক খুলে দেওয়া হয়েছে। আগের পিন দিয়েই তিনি লগইন করতে পারবেন।',
      });
    })
  );

  // Admin: Bulk Generate 6-Digit PINs for Members & Return One-Time Printable Slips
  // Supports optional chunked `memberIds` (<= 50) so large lists never hit serverless timeouts.
  app.post(
    '/api/admin/members/bulk-generate-credentials',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const rawMode = String(req.body?.mode || 'missing');
      const mode: 'all' | 'missing' | 'unvaulted' =
        rawMode === 'all' ? 'all' : rawMode === 'unvaulted' ? 'unvaulted' : 'missing';
      const rawIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds : null;
      const requestedIds = rawIds
        ? Array.from(
            new Set(
              rawIds
                .map((x: unknown) => Number(x))
                .filter((n: number) => Number.isInteger(n) && n > 0)
            )
          ).slice(0, 50)
        : null;

      type MemberRow = {
        id: number;
        member_no: string;
        name: string;
        phone: string;
        email: string;
        address: string;
        photo_url: string;
      };

      const allMembers: MemberRow[] =
        requestedIds && requestedIds.length > 0
          ? await dbAll<MemberRow>(
              `SELECT id, member_no, name, phone, email, address, photo_url
               FROM members
               WHERE id IN (${requestedIds.map(() => '?').join(',')})
               ORDER BY id ASC`,
              requestedIds
            )
          : await dbAll<MemberRow>(
              'SELECT id, member_no, name, phone, email, address, photo_url FROM members ORDER BY id ASC'
            );

      const existingUsers = await dbAll<{
        id: number;
        username: string | null;
        phone: string | null;
        role: string;
        password_hash: string | null;
        issued_cred_enc: string | null;
      }>('SELECT id, username, phone, role, password_hash, issued_cred_enc FROM users');

      const loanOps = await dbAll<{ member_id: number; operator_name: string | null }>(
        'SELECT member_id, operator_name FROM loans ORDER BY id DESC'
      );
      const opMap = new Map<number, string>();
      for (const l of loanOps) {
        const mid = Number(l.member_id);
        if (!opMap.has(mid) && l.operator_name?.trim()) {
          opMap.set(mid, l.operator_name.trim());
        }
      }

      const byUsername = new Map<string, (typeof existingUsers)[number]>();
      const byPhone = new Map<string, (typeof existingUsers)[number]>();
      for (const u of existingUsers) {
        if (u.username) byUsername.set(u.username.toLowerCase(), u);
        if (u.phone && u.phone.trim()) byPhone.set(u.phone.trim(), u);
      }

      const slips: Array<{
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
      let sharedPhoneCount = 0;
      const skippedConflictNames: string[] = [];

      const bulkIssuedAt = new Date().toISOString();
      const bulkIssuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;

      for (const m of allMembers) {
        const uByName = byUsername.get(m.member_no.toLowerCase());
        const rawByPhone = m.phone?.trim() ? byPhone.get(m.phone.trim()) : undefined;
        // Only fall back to phone match when it's a member row with no conflicting username
        const uByPhone =
          !uByName &&
          rawByPhone &&
          rawByPhone.role === 'member' &&
          (!rawByPhone.username || rawByPhone.username.toLowerCase() === m.member_no.toLowerCase())
            ? rawByPhone
            : undefined;
        const matchedUser = uByName || uByPhone;

        if (matchedUser && matchedUser.role !== 'member') {
          skippedConflictCount += 1;
          skippedConflictNames.push(`${m.name} (${m.member_no})`);
          continue;
        }
        if (mode === 'missing' && matchedUser && matchedUser.password_hash) {
          skippedExistingCount += 1;
          continue;
        }
        if (
          mode === 'unvaulted' &&
          matchedUser &&
          matchedUser.password_hash &&
          decryptIssuedCredential(matchedUser.issued_cred_enc)
        ) {
          skippedExistingCount += 1;
          continue;
        }

        const pin = generateSixDigitPin();
        const hashed = hashPassword(pin);
        const encryptedPin = encryptIssuedCredential(pin);

        if (matchedUser) {
          await dbRun(
            'UPDATE users SET password_hash = ?, full_name = ?, photo_url = ?, is_active = 1, failed_login_attempts = 0, locked_until = NULL, pin_issued_at = ?, pin_issued_by = ?, issued_cred_enc = ? WHERE id = ?',
            [hashed, m.name, m.photo_url || '', bulkIssuedAt, bulkIssuedBy, encryptedPin, matchedUser.id]
          );
        } else {
          const insertedPhone = m.phone?.trim() || null;
          const insertedEmail = m.email?.trim() || null;
          const phoneAlreadyUsed = Boolean(insertedPhone && byPhone.has(insertedPhone));
          const tryInsert = async (em: string | null, ph: string | null) => {
            const newId = await dbInsert(
              `INSERT INTO users (email, username, phone, password_hash, full_name, role, photo_url, permissions_json, is_active, failed_login_attempts, locked_until, pin_issued_at, pin_issued_by, issued_cred_enc)
               VALUES (?, ?, ?, ?, ?, 'member', ?, '{}', 1, 0, NULL, ?, ?, ?)`,
              [em, m.member_no.toLowerCase(), ph, hashed, m.name, m.photo_url || '', bulkIssuedAt, bulkIssuedBy, encryptedPin]
            );
            const created = {
              id: newId,
              username: m.member_no.toLowerCase(),
              phone: ph,
              role: 'member',
              password_hash: hashed,
              issued_cred_enc: encryptedPin,
            };
            byUsername.set(m.member_no.toLowerCase(), created);
            if (ph) byPhone.set(ph, created);
          };

          try {
            if (phoneAlreadyUsed) {
              // Skip colliding phone up front so login stays strictly keyed by unique member_no
              await tryInsert(null, null);
              sharedPhoneCount += 1;
            } else {
              await tryInsert(insertedEmail, insertedPhone);
            }
          } catch {
            try {
              await tryInsert(null, phoneAlreadyUsed ? null : insertedPhone);
              if (phoneAlreadyUsed) sharedPhoneCount += 1;
            } catch {
              try {
                await tryInsert(null, null);
                sharedPhoneCount += 1;
              } catch {
                skippedConflictCount += 1;
                skippedConflictNames.push(`${m.name} (${m.member_no})`);
                continue;
              }
            }
          }
        }

        slips.push({
          memberId: Number(m.id),
          memberNo: m.member_no,
          name: m.name,
          phone: m.phone || '',
          address: m.address || '',
          operatorName: opMap.get(Number(m.id)) || 'প্রকল্প সরাসরি',
          pin,
        });
      }

      if (slips.length > 0) {
        invalidateAuthUserCache();
        await logAudit({
          actorEmail: req.auth!.email || req.auth!.username,
          actorName: req.auth!.fullName,
          actorRole: req.auth!.role,
          action: 'BULK_RESET_MEMBER_PASSWORDS',
          entityType: 'member',
          entityId: mode,
          details: `${slips.length} জন সদস্যের ৬ সংখ্যার অটো লগইন পাসওয়ার্ড (মোড: ${mode === 'all' ? 'সকল সদস্য' : 'শুধু বাকি সদস্য'}) তৈরি করা হয়েছে।`,
        });
      }

      res.json({
        mode,
        generatedCount: slips.length,
        skippedExistingCount,
        skippedConflictCount,
        skippedConflictNames,
        sharedPhoneCount,
        slips,
      });
    })
  );

  // Admin: Reconcile/Sync Loan Paid Amount with Actual Installment Records
  app.post(
    '/api/admin/loans/:id/sync-paid',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const loanId = Number(req.params.id);
      const loan = await dbGet<{
        id: number;
        member_id: number;
        loan_code: string;
        total_payable: number;
        total_installments: number;
        paid_amount: number;
      }>('SELECT id, member_id, loan_code, total_payable, total_installments, paid_amount FROM loans WHERE id = ?', [
        loanId,
      ]);
      if (!loan) {
        res.status(404).json({ error: 'ঋণ অ্যাকাউন্ট পাওয়া যায়নি।' });
        return;
      }

      const instStats = await dbGet<{ cnt: string | number; total: string | number }>(
        'SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as total FROM installments WHERE loan_id = ?',
        [loanId]
      );
      const exactPaid = Number(instStats?.total || 0);
      const exactCount = Math.min(Number(loan.total_installments), Number(instStats?.cnt || 0));
      const isClosed = exactPaid >= Number(loan.total_payable);

      await dbRun('UPDATE loans SET paid_amount = ?, paid_installments = ?, status = ? WHERE id = ?', [
        exactPaid,
        exactCount,
        isClosed ? 'closed' : 'active',
        loanId,
      ]);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'SYNC_LOAN_PAID',
        entityType: 'loan',
        entityId: loan.loan_code,
        details: `${loan.loan_code} এর মোট আদায় কিস্তি যোগফলের সাথে সমন্বয় করা হয়েছে (৳${loan.paid_amount} → ৳${exactPaid})।`,
      });

      res.json({ ok: true, paidAmount: exactPaid, paidInstallments: exactCount });
    })
  );

  // Mistake Correction: Edit Loan Details & Recompute Payable / Status
  app.patch(
    '/api/admin/loans/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const loanId = Number(req.params.id);
      const {
        loanCode,
        principalAmount,
        interestRate,
        totalInstallments,
        frequency,
        purpose,
        notes,
        nextDueDate,
        status,
        operatorName,
        guarantorName,
        guarantorPhone,
        guarantorNid,
        guarantorRelation,
        documentUrl,
      } = req.body as {
        loanCode?: string;
        principalAmount?: number;
        interestRate?: number;
        totalInstallments?: number;
        frequency?: 'weekly' | 'monthly' | 'daily';
        purpose?: string;
        notes?: string;
        nextDueDate?: string;
        status?: 'active' | 'closed' | 'overdue';
        operatorName?: string;
        guarantorName?: string;
        guarantorPhone?: string;
        guarantorNid?: string;
        guarantorRelation?: string;
        documentUrl?: string;
      };

      const loan = await dbGet<Record<string, unknown>>('SELECT * FROM loans WHERE id = ?', [loanId]);
      if (!loan) {
        res.status(404).json({ error: 'ঋণ অ্যাকাউন্ট পাওয়া যায়নি।' });
        return;
      }

      const nextLoanCode = loanCode !== undefined && loanCode.trim() ? loanCode.trim().toUpperCase() : String(loan.loan_code);
      if (nextLoanCode !== String(loan.loan_code)) {
        const conflict = await dbGet<{ id: number }>(
          'SELECT id FROM loans WHERE UPPER(loan_code) = UPPER(?) AND id != ?',
          [nextLoanCode, loanId]
        );
        if (conflict) {
          res.status(409).json({ error: `ঋণ কোড ${nextLoanCode} ইতিমধ্যেই অন্য ঋণে ব্যবহৃত হচ্ছে।` });
          return;
        }
      }

      const nextPrincipal =
        principalAmount !== undefined && Number(principalAmount) > 0
          ? Number(principalAmount)
          : Number(loan.principal_amount);
      const nextRate = interestRate !== undefined ? Number(interestRate) : Number(loan.interest_rate || 20);
      const nextTotalInst =
        totalInstallments !== undefined && Number(totalInstallments) > 0
          ? Number(totalInstallments)
          : Number(loan.total_installments || 12);
      const nextFreq = frequency || String(loan.frequency || 'monthly');
      const existingRebate = Number(loan.rebate_amount || 0);
      const nextTotalPayable = Math.max(0, Math.round(nextPrincipal + (nextPrincipal * nextRate) / 100) - existingRebate);
      const nextInstAmount = Math.ceil(nextTotalPayable / nextTotalInst);
      const paidAmt = Number(loan.paid_amount || 0);
      const nextStatus = status || (paidAmt >= nextTotalPayable ? 'closed' : 'active');
      const nextPurpose = purpose !== undefined ? purpose.trim() : String(loan.purpose || '');
      const nextNotes = notes !== undefined ? notes.trim() : String(loan.notes || '');
      const nextDue = nextDueDate !== undefined && nextDueDate.trim() ? nextDueDate.trim() : String(loan.next_due_date);
      const nextOperator = operatorName !== undefined ? operatorName.trim() : String(loan.operator_name || '');
      const nextGuarantorName = guarantorName !== undefined ? guarantorName.trim() : String(loan.guarantor_name || '');
      const nextGuarantorPhone = guarantorPhone !== undefined ? guarantorPhone.trim() : String(loan.guarantor_phone || '');
      const nextGuarantorNid = guarantorNid !== undefined ? guarantorNid.trim() : String(loan.guarantor_nid || '');
      const nextGuarantorRelation =
        guarantorRelation !== undefined ? guarantorRelation.trim() : String(loan.guarantor_relation || '');
      const nextDocumentUrl = documentUrl !== undefined ? documentUrl.trim() : String(loan.document_url || '');

      await dbRun(
        `UPDATE loans
         SET loan_code = ?, principal_amount = ?, interest_rate = ?, total_payable = ?, installment_amount = ?,
             total_installments = ?, frequency = ?, next_due_date = ?, status = ?, purpose = ?, notes = ?,
             operator_name = ?, guarantor_name = ?, guarantor_phone = ?, guarantor_nid = ?, guarantor_relation = ?, document_url = ?
         WHERE id = ?`,
        [
          nextLoanCode,
          nextPrincipal,
          nextRate,
          nextTotalPayable,
          nextInstAmount,
          nextTotalInst,
          nextFreq,
          nextDue,
          nextStatus,
          nextPurpose,
          nextNotes,
          nextOperator,
          nextGuarantorName,
          nextGuarantorPhone,
          nextGuarantorNid,
          nextGuarantorRelation,
          nextDocumentUrl,
          loanId,
        ]
      );

      const openLoansRow = await dbGet<{ cnt: string | number }>(
        "SELECT COUNT(*) as cnt FROM loans WHERE member_id = ? AND status != 'closed'",
        [loan.member_id]
      );
      await dbRun('UPDATE members SET status = ? WHERE id = ?', [
        Number(openLoansRow?.cnt || 0) > 0 ? 'active' : 'completed',
        loan.member_id,
      ]);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'EDIT_LOAN',
        entityType: 'loan',
        entityId: nextLoanCode,
        details: `ঋণ ${loan.loan_code}${nextLoanCode !== String(loan.loan_code) ? ` → ${nextLoanCode}` : ''} সংশোধন করা হয়েছে (আসল: ৳${nextPrincipal}, কিস্তি: ${nextTotalInst}টি)।`,
        beforeObj: loan,
        afterObj: {
          loan_code: nextLoanCode,
          principal_amount: nextPrincipal,
          interest_rate: nextRate,
          total_payable: nextTotalPayable,
          total_installments: nextTotalInst,
          status: nextStatus,
        },
      });

      res.json({ ok: true });
    })
  );

  // Admin: Early Loan Settlement with Rebate / Discount
  app.post(
    '/api/admin/loans/:id/settle',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const loanId = Number(req.params.id);
      const { rebateAmount, paymentMethod, trxId, notes } = req.body as {
        rebateAmount?: number;
        paymentMethod?: string;
        trxId?: string;
        notes?: string;
      };

      const targetYm = todayYmDhaka();
      const lockRow = await getMonthLockStatus(targetYm);
      if (lockRow) {
        sendMonthLockedError(res, targetYm, lockRow.note);
        return;
      }

      const loan = await dbGet<{
        id: number;
        member_id: number;
        loan_code: string;
        total_payable: number;
        total_installments: number;
        paid_installments: number;
        paid_amount: number;
        rebate_amount: number;
        status: string;
      }>('SELECT * FROM loans WHERE id = ?', [loanId]);

      if (!loan) {
        res.status(404).json({ error: 'ঋণ অ্যাকাউন্ট পাওয়া যায়নি।' });
        return;
      }
      if (loan.status === 'closed') {
        res.status(400).json({ error: 'এই ঋণটি ইতিমধ্যেই পরিশোধ ও বন্ধ হয়ে গেছে।' });
        return;
      }

      const member = await dbGet<{ id: number; member_no: string; name: string; phone: string }>(
        'SELECT id, member_no, name, phone FROM members WHERE id = ?',
        [loan.member_id]
      );
      if (!member) {
        res.status(404).json({ error: 'সদস্য পাওয়া যায়নি।' });
        return;
      }

      const remaining = Math.max(0, Number(loan.total_payable) - Number(loan.paid_amount));
      const rebate = Math.max(0, Math.min(remaining, Math.round(Number(rebateAmount || 0))));
      const netPaidNow = Math.max(0, remaining - rebate);
      const finalPayable = Math.max(Number(loan.paid_amount), Number(loan.total_payable) - rebate);
      const newRebateTotal = Number(loan.rebate_amount || 0) + rebate;
      const receiptNo = `STL-${Date.now().toString().slice(-6)}-${loan.total_installments}`;
      const paidAt = new Date().toISOString();

      if (netPaidNow > 0) {
        await dbRun(
          `INSERT INTO installments (loan_id, member_id, installment_no, amount, paid_at, payment_method, trx_id, collected_by, receipt_no, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            loan.id,
            loan.member_id,
            loan.total_installments,
            netPaidNow,
            paidAt,
            paymentMethod || 'cash',
            trxId?.trim() || '',
            isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName,
            receiptNo,
            notes?.trim() || (rebate > 0 ? `আগেভাগে নিষ্পত্তি (ছাড় ৳${rebate})` : 'আগেভাগে চূড়ান্ত নিষ্পত্তি'),
          ]
        );
      }

      await dbRun(
        `UPDATE loans
         SET total_payable = ?, rebate_amount = ?, paid_amount = ?, paid_installments = ?, status = 'closed'
         WHERE id = ?`,
        [finalPayable, newRebateTotal, finalPayable, loan.total_installments, loan.id]
      );

      const openLoansRow = await dbGet<{ cnt: string | number }>(
        "SELECT COUNT(*) as cnt FROM loans WHERE member_id = ? AND status != 'closed'",
        [member.id]
      );
      await dbRun('UPDATE members SET status = ? WHERE id = ?', [
        Number(openLoansRow?.cnt || 0) > 0 ? 'active' : 'completed',
        member.id,
      ]);

      await notifyWhatsAppIfConfigured(
        member.id,
        member.phone,
        `সূর্যোদয় ক্ষুদ্রঋণ: অভিনন্দন ${member.name} (${member.member_no})! আপনার ${loan.loan_code} ঋণটি চূড়ান্ত নিষ্পত্তি হয়েছে (জমা: ৳${netPaidNow}${rebate > 0 ? `, ছাড়: ৳${rebate}` : ''})। রসিদ: ${receiptNo}।`
      );

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'SETTLE_LOAN_EARLY',
        entityType: 'loan',
        entityId: loan.loan_code,
        details: `${member.name} (${member.member_no}) এর ঋণ ${loan.loan_code} আগেভাগে চূড়ান্ত নিষ্পত্তি হয়েছে (আদায়: ৳${netPaidNow}, ছাড়: ৳${rebate})।`,
        beforeObj: { total_payable: loan.total_payable, paid_amount: loan.paid_amount, status: loan.status },
        afterObj: { total_payable: finalPayable, paid_amount: finalPayable, rebate_applied: rebate, status: 'closed' },
      });

      res.status(201).json({
        ok: true,
        receiptNo,
        netPaidNow,
        rebateApplied: rebate,
        totalPayable: finalPayable,
        status: 'closed',
      });
    })
  );

  // Mistake Correction: Delete Mistaken Loan
  app.delete(
    '/api/admin/loans/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const loanId = Number(req.params.id);
      const loan = await dbGet<{ id: number; member_id: number; loan_code: string; principal_amount: number }>(
        'SELECT id, member_id, loan_code, principal_amount FROM loans WHERE id = ?',
        [loanId]
      );
      if (!loan) {
        res.status(404).json({ error: 'ঋণ অ্যাকাউন্ট পাওয়া যায়নি।' });
        return;
      }

      await dbRun('DELETE FROM installments WHERE loan_id = ?', [loanId]);
      await dbRun('DELETE FROM payment_requests WHERE loan_id = ?', [loanId]);
      await dbRun('DELETE FROM loans WHERE id = ?', [loanId]);

      const openLoansRow = await dbGet<{ cnt: string | number }>(
        "SELECT COUNT(*) as cnt FROM loans WHERE member_id = ? AND status != 'closed'",
        [loan.member_id]
      );
      await dbRun('UPDATE members SET status = ? WHERE id = ?', [
        Number(openLoansRow?.cnt || 0) > 0 ? 'active' : 'completed',
        loan.member_id,
      ]);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'DELETE_LOAN',
        entityType: 'loan',
        entityId: loan.loan_code,
        details: `ভুল এন্ট্রি করা ঋণ ${loan.loan_code} (৳${loan.principal_amount}) মুছে ফেলা হয়েছে।`,
        beforeObj: loan,
      });

      res.json({ ok: true });
    })
  );

  // Admin: Collect Installment (Kisti Adai)
  app.post(
    '/api/admin/installments',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const { loanId, amount, paymentMethod, trxId, notes, paidAt: reqPaidAt } = req.body as {
        loanId: number;
        amount: number;
        paymentMethod?: string;
        trxId?: string;
        notes?: string;
        paidAt?: string;
      };

      const targetPaidAt =
        reqPaidAt && /^\d{4}-\d{2}-\d{2}/.test(reqPaidAt.trim()) ? reqPaidAt.trim() : new Date().toISOString();
      const targetYm = targetPaidAt.slice(0, 7);
      const lockRow = await getMonthLockStatus(targetYm);
      if (lockRow) {
        sendMonthLockedError(res, targetYm, lockRow.note);
        return;
      }

      const loan = await dbGet<{
        id: number;
        member_id: number;
        loan_code: string;
        total_payable: number;
        installment_amount: number;
        total_installments: number;
        paid_installments: number;
        paid_amount: number;
        frequency: string;
        next_due_date: string;
        status: string;
      }>('SELECT * FROM loans WHERE id = ?', [loanId]);

      if (!loan) {
        res.status(404).json({ error: 'ঋণ অ্যাকাউন্ট পাওয়া যায়নি।' });
        return;
      }
      if (!amount || amount <= 0) {
        res.status(400).json({ error: 'সঠিক টাকার পরিমাণ দিন।' });
        return;
      }

      const member = await dbGet<{ id: number; member_no: string; name: string; phone: string }>(
        'SELECT id, member_no, name, phone FROM members WHERE id = ?',
        [loan.member_id]
      );
      if (!member) {
        res.status(404).json({ error: 'সদস্য পাওয়া যায়নি।' });
        return;
      }

      const newPaidAmount = Number(loan.paid_amount) + Number(amount);
      const kistiSteps = Math.max(1, Math.round(Number(amount) / Number(loan.installment_amount || 1)));
      const newPaidInst = Math.min(Number(loan.total_installments), Number(loan.paid_installments) + kistiSteps);
      const isClosed = newPaidAmount >= Number(loan.total_payable) || newPaidInst >= Number(loan.total_installments);
      const freqDays = loan.frequency === 'daily' ? 1 : loan.frequency === 'monthly' ? 30 : 7;
      const nextDue = isClosed ? loan.next_due_date : addDays(targetPaidAt.slice(0, 10), freqDays);
      const nextStatus = isClosed ? 'closed' : 'active';
      const receiptNo = `RCP-${Date.now().toString().slice(-6)}-${newPaidInst}`;

      await dbRun(
        `INSERT INTO installments (loan_id, member_id, installment_no, amount, paid_at, payment_method, trx_id, collected_by, receipt_no, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          loan.id,
          loan.member_id,
          newPaidInst,
          Number(amount),
          targetPaidAt,
          paymentMethod || 'cash',
          trxId?.trim() || '',
          isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName,
          receiptNo,
          notes?.trim() || `${newPaidInst} নং কিস্তি আদায়`,
        ]
      );

      await dbRun('UPDATE loans SET paid_installments = ?, paid_amount = ?, next_due_date = ?, status = ? WHERE id = ?', [
        newPaidInst,
        newPaidAmount,
        nextDue,
        nextStatus,
        loan.id,
      ]);

      const openLoansRow = await dbGet<{ cnt: string | number }>(
        "SELECT COUNT(*) as cnt FROM loans WHERE member_id = ? AND status != 'closed'",
        [member.id]
      );
      const hasOpenLoan = Number(openLoansRow?.cnt || 0) > 0;
      await dbRun('UPDATE members SET status = ? WHERE id = ?', [hasOpenLoan ? 'active' : 'completed', member.id]);

      const remaining = Math.max(0, Number(loan.total_payable) - newPaidAmount);
      await notifyWhatsAppIfConfigured(
        member.id,
        member.phone,
        `সূর্যোদয় ক্ষুদ্রঋণ: প্রিয় ${member.name} (${member.member_no}), আপনার ${newPaidInst}/${loan.total_installments} তম কিস্তি ৳${amount} জমা হয়েছে। রসিদ: ${receiptNo}, অবশিষ্ট বকেয়া: ৳${remaining}।`
      );

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'COLLECT_INSTALLMENT',
        entityType: 'loan',
        entityId: loan.loan_code,
        details: `${member.name} (${member.member_no}) এর ${newPaidInst} নং কিস্তি ৳${amount} আদায় হয়েছে (রসিদ: ${receiptNo})।`,
        beforeObj: { paidInstallments: loan.paid_installments, paidAmount: loan.paid_amount },
        afterObj: { paidInstallments: newPaidInst, paidAmount: newPaidAmount, receiptNo },
      });

      res.status(201).json({
        receiptNo,
        installmentNo: newPaidInst,
        paidAmount: newPaidAmount,
        remaining,
        status: nextStatus,
        paidAt: targetPaidAt,
        memberPhone: member.phone,
        memberName: member.name,
        memberNo: member.member_no,
        loanCode: loan.loan_code,
        totalInstallments: Number(loan.total_installments),
      });
    })
  );

  // Admin: Bulk Field Collection (মাঠ কালেকশন শিট থেকে একসাথে একাধিক কিস্তি আদায়)
  app.post(
    '/api/admin/installments/bulk',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const { items } = req.body as {
        items?: Array<{
          loanId: number;
          amount: number;
          paymentMethod?: string;
          trxId?: string;
          notes?: string;
          paidAt?: string;
        }>;
      };

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'কমপক্ষে একটি কিস্তি এন্ট্রি নির্বাচন করুন।' });
        return;
      }
      if (items.length > 100) {
        res.status(400).json({ error: 'একসাথে সর্বোচ্চ ১০০টি কিস্তি জমা নেওয়া যাবে।' });
        return;
      }

      const checkedMonths = new Set<string>();
      for (const item of items) {
        const dt =
          item.paidAt && /^\d{4}-\d{2}-\d{2}/.test(item.paidAt.trim()) ? item.paidAt.trim() : new Date().toISOString();
        const ym = dt.slice(0, 7);
        if (!checkedMonths.has(ym)) {
          checkedMonths.add(ym);
          const lockRow = await getMonthLockStatus(ym);
          if (lockRow) {
            sendMonthLockedError(res, ym, lockRow.note);
            return;
          }
        }
      }

      const collector = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      const receipts: Array<{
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
      }> = [];
      let totalAmount = 0;

      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        const amt = Number(item.amount || 0);
        if (!item.loanId || amt <= 0) continue;

        const loan = await dbGet<{
          id: number;
          member_id: number;
          loan_code: string;
          total_payable: number;
          installment_amount: number;
          total_installments: number;
          paid_installments: number;
          paid_amount: number;
          frequency: string;
          next_due_date: string;
        }>('SELECT * FROM loans WHERE id = ?', [Number(item.loanId)]);
        if (!loan) continue;

        const member = await dbGet<{ id: number; member_no: string; name: string; phone: string }>(
          'SELECT id, member_no, name, phone FROM members WHERE id = ?',
          [loan.member_id]
        );
        if (!member) continue;

        const paidAt =
          item.paidAt && /^\d{4}-\d{2}-\d{2}/.test(item.paidAt.trim()) ? item.paidAt.trim() : new Date().toISOString();
        const newPaidAmount = Number(loan.paid_amount) + amt;
        const kistiSteps = Math.max(1, Math.round(amt / Number(loan.installment_amount || 1)));
        const newPaidInst = Math.min(Number(loan.total_installments), Number(loan.paid_installments) + kistiSteps);
        const isClosed = newPaidAmount >= Number(loan.total_payable) || newPaidInst >= Number(loan.total_installments);
        const freqDays = loan.frequency === 'daily' ? 1 : loan.frequency === 'monthly' ? 30 : 7;
        const nextDue = isClosed ? loan.next_due_date : addDays(paidAt.slice(0, 10), freqDays);
        const nextStatus = isClosed ? 'closed' : 'active';
        const receiptNo = `BLK-${Date.now().toString().slice(-6)}-${idx + 1}-${newPaidInst}`;

        await dbRun(
          `INSERT INTO installments (loan_id, member_id, installment_no, amount, paid_at, payment_method, trx_id, collected_by, receipt_no, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            loan.id,
            loan.member_id,
            newPaidInst,
            amt,
            paidAt,
            item.paymentMethod || 'cash',
            item.trxId?.trim() || '',
            collector,
            receiptNo,
            item.notes?.trim() || `মাঠ কালেকশন শিট (${newPaidInst} নং কিস্তি)`,
          ]
        );

        await dbRun('UPDATE loans SET paid_installments = ?, paid_amount = ?, next_due_date = ?, status = ? WHERE id = ?', [
          newPaidInst,
          newPaidAmount,
          nextDue,
          nextStatus,
          loan.id,
        ]);

        const openLoansRow = await dbGet<{ cnt: string | number }>(
          "SELECT COUNT(*) as cnt FROM loans WHERE member_id = ? AND status != 'closed'",
          [member.id]
        );
        await dbRun('UPDATE members SET status = ? WHERE id = ?', [
          Number(openLoansRow?.cnt || 0) > 0 ? 'active' : 'completed',
          member.id,
        ]);

        const remaining = Math.max(0, Number(loan.total_payable) - newPaidAmount);
        await notifyWhatsAppIfConfigured(
          member.id,
          member.phone,
          `সূর্যোদয় ক্ষুদ্রঋণ: প্রিয় ${member.name} (${member.member_no}), আপনার ${newPaidInst}/${loan.total_installments} তম কিস্তি ৳${amt} জমা হয়েছে। রসিদ: ${receiptNo}, অবশিষ্ট বকেয়া: ৳${remaining}।`
        );

        totalAmount += amt;
        receipts.push({
          loanId: loan.id,
          memberId: member.id,
          memberName: member.name,
          memberNo: member.member_no,
          memberPhone: member.phone,
          loanCode: loan.loan_code,
          receiptNo,
          amount: amt,
          installmentNo: newPaidInst,
          totalInstallments: Number(loan.total_installments),
          remaining,
        });
      }

      if (receipts.length === 0) {
        res.status(400).json({ error: 'বৈধ কোনো কিস্তি পাওয়া যায়নি।' });
        return;
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'BULK_COLLECT_INSTALLMENTS',
        entityType: 'installment',
        entityId: `${receipts.length}_ITEMS`,
        details: `মাঠ কালেকশন শিট থেকে একসাথে ${receipts.length}টি কিস্তি বাবদ মোট ৳${totalAmount} আদায় হয়েছে।`,
      });

      res.status(201).json({
        ok: true,
        collectedCount: receipts.length,
        totalAmount,
        receipts,
      });
    })
  );

  // Mistake Correction: Edit or Reverse/Delete Mistaken Installment Entry
  app.patch(
    '/api/admin/installments/:id',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const { amount, paymentMethod, trxId, paidAt, notes } = req.body as {
        amount?: number;
        paymentMethod?: string;
        trxId?: string;
        paidAt?: string;
        notes?: string;
      };

      const inst = await dbGet<{
        id: number;
        loan_id: number;
        member_id: number;
        amount: number;
        paid_at: string;
        payment_method: string;
        trx_id: string;
        receipt_no: string;
        notes: string;
      }>('SELECT * FROM installments WHERE id = ?', [id]);
      if (!inst) {
        res.status(404).json({ error: 'কিস্তির রসিদ পাওয়া যায়নি।' });
        return;
      }

      const oldYm = String(inst.paid_at || '').slice(0, 7);
      const oldLock = await getMonthLockStatus(oldYm);
      if (oldLock) {
        sendMonthLockedError(res, oldYm, oldLock.note);
        return;
      }

      const nextAmount = amount !== undefined && Number(amount) > 0 ? Number(amount) : Number(inst.amount);
      const nextMethod = paymentMethod || inst.payment_method;
      const nextTrx = trxId !== undefined ? trxId.trim() : inst.trx_id;
      const nextPaidAt = paidAt !== undefined && paidAt.trim() ? paidAt.trim() : inst.paid_at;
      const nextNotes = notes !== undefined ? notes.trim() : inst.notes;

      const newYm = String(nextPaidAt || '').slice(0, 7);
      if (newYm !== oldYm) {
        const newLock = await getMonthLockStatus(newYm);
        if (newLock) {
          sendMonthLockedError(res, newYm, newLock.note);
          return;
        }
      }

      await dbRun(
        `UPDATE installments
         SET amount = ?, payment_method = ?, trx_id = ?, paid_at = ?, notes = ?
         WHERE id = ?`,
        [nextAmount, nextMethod, nextTrx, nextPaidAt, nextNotes, id]
      );

      const totals = await recomputeLoanAndMemberTotals(Number(inst.loan_id));

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'EDIT_INSTALLMENT',
        entityType: 'installment',
        entityId: inst.receipt_no,
        details: `রসিদ ${inst.receipt_no} সংশোধন করা হয়েছে (৳${inst.amount} → ৳${nextAmount})।`,
        beforeObj: inst,
        afterObj: { amount: nextAmount, payment_method: nextMethod, paid_at: nextPaidAt },
      });

      res.json({ ok: true, ...totals });
    })
  );

  app.delete(
    '/api/admin/installments/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const inst = await dbGet<{
        id: number;
        loan_id: number;
        member_id: number;
        amount: number;
        paid_at: string;
        receipt_no: string;
      }>('SELECT id, loan_id, member_id, amount, paid_at, receipt_no FROM installments WHERE id = ?', [id]);
      if (!inst) {
        res.status(404).json({ error: 'কিস্তির রসিদ পাওয়া যায়নি।' });
        return;
      }

      const instYm = String(inst.paid_at || '').slice(0, 7);
      const lockRow = await getMonthLockStatus(instYm);
      if (lockRow) {
        sendMonthLockedError(res, instYm, lockRow.note);
        return;
      }

      await dbRun('DELETE FROM installments WHERE id = ?', [id]);
      const totals = await recomputeLoanAndMemberTotals(Number(inst.loan_id));

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'DELETE_INSTALLMENT',
        entityType: 'installment',
        entityId: inst.receipt_no,
        details: `ভুল এন্ট্রি বাতিল: রসিদ ${inst.receipt_no} (৳${inst.amount}) রিভার্স করে ঋণ ব্যালেন্স সমন্বয় করা হয়েছে।`,
        beforeObj: inst,
      });

      res.json({ ok: true, ...totals });
    })
  );

  // Admin: Approve or Reject Online Payment Request
  app.post(
    '/api/admin/payment-requests/:id/decide',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const reqId = Number(req.params.id);
      const { decision } = req.body as { decision?: 'approved' | 'rejected' };
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'সঠিক সিদ্ধান্ত নির্বাচন করুন।' });
        return;
      }

      const pr = await dbGet<{
        id: number;
        member_id: number;
        loan_id: number;
        amount: number;
        method: string;
        sender_phone: string;
        trx_id: string;
        status: string;
      }>('SELECT * FROM payment_requests WHERE id = ?', [reqId]);

      if (!pr || pr.status !== 'pending') {
        res.status(404).json({ error: 'অপেক্ষমাণ পেমেন্ট অনুরোধ পাওয়া যায়নি।' });
        return;
      }

      if (decision === 'approved') {
        const targetYm = todayYmDhaka();
        const lockRow = await getMonthLockStatus(targetYm);
        if (lockRow) {
          sendMonthLockedError(res, targetYm, lockRow.note);
          return;
        }
      }

      const reviewedAt = new Date().toISOString();
      const visibleReviewer = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      await dbRun('UPDATE payment_requests SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?', [
        decision,
        visibleReviewer,
        reviewedAt,
        pr.id,
      ]);

      if (decision === 'approved') {
        const loan = await dbGet<{
          id: number;
          member_id: number;
          loan_code: string;
          total_payable: number;
          installment_amount: number;
          total_installments: number;
          paid_installments: number;
          paid_amount: number;
          frequency: string;
          next_due_date: string;
        }>('SELECT * FROM loans WHERE id = ?', [pr.loan_id]);

        const member = await dbGet<{ id: number; member_no: string; name: string; phone: string }>(
          'SELECT id, member_no, name, phone FROM members WHERE id = ?',
          [pr.member_id]
        );

        if (loan && member) {
          const newPaidAmount = Number(loan.paid_amount) + Number(pr.amount);
          const kistiSteps = Math.max(1, Math.round(Number(pr.amount) / Number(loan.installment_amount || 1)));
          const newPaidInst = Math.min(Number(loan.total_installments), Number(loan.paid_installments) + kistiSteps);
          const isClosed = newPaidAmount >= Number(loan.total_payable) || newPaidInst >= Number(loan.total_installments);
          const freqDays = loan.frequency === 'daily' ? 1 : loan.frequency === 'monthly' ? 30 : 7;
          const nextDue = isClosed ? loan.next_due_date : addDays(todayIsoDhaka(), freqDays);
          const receiptNo = `ONL-${Date.now().toString().slice(-6)}-${newPaidInst}`;

          await dbRun(
            `INSERT INTO installments (loan_id, member_id, installment_no, amount, paid_at, payment_method, trx_id, collected_by, receipt_no, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              loan.id,
              loan.member_id,
              newPaidInst,
              Number(pr.amount),
              reviewedAt,
              pr.method,
              pr.trx_id,
              `${visibleReviewer} (অনলাইন অনুমোদন)`,
              receiptNo,
              `অনলাইন পেমেন্ট অনুমোদিত (${pr.method.toUpperCase()} - ${pr.trx_id})`,
            ]
          );

          await dbRun('UPDATE loans SET paid_installments = ?, paid_amount = ?, next_due_date = ?, status = ? WHERE id = ?', [
            newPaidInst,
            newPaidAmount,
            nextDue,
            isClosed ? 'closed' : 'active',
            loan.id,
          ]);
          const openLoansRow = await dbGet<{ cnt: string | number }>(
            "SELECT COUNT(*) as cnt FROM loans WHERE member_id = ? AND status != 'closed'",
            [member.id]
          );
          const hasOpenLoan = Number(openLoansRow?.cnt || 0) > 0;
          await dbRun('UPDATE members SET status = ? WHERE id = ?', [hasOpenLoan ? 'active' : 'completed', member.id]);

          await notifyWhatsAppIfConfigured(
            member.id,
            member.phone,
            `সূর্যোদয় ক্ষুদ্রঋণ: আপনার অনলাইন পেমেন্ট ৳${pr.amount} (TrxID: ${pr.trx_id}) অনুমোদিত হয়েছে। রসিদ: ${receiptNo}।`
          );
        }
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: decision === 'approved' ? 'APPROVE_PAYMENT' : 'REJECT_PAYMENT',
        entityType: 'payment_request',
        entityId: String(pr.id),
        details: `TrxID ${pr.trx_id} (৳${pr.amount}) পেমেন্ট অনুরোধ ${decision === 'approved' ? 'অনুমোদন' : 'বাতিল'} করা হয়েছে।`,
      });

      res.json({ ok: true, decision });
    })
  );

  // Admin: Flexible Month Closing Lock (গ্রামাঞ্চলের মানবিক কারণে যেকোনো সময় লক/আনলক করা যায়)
  app.get(
    '/api/admin/month-locks',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer', 'investor']),
    wrap(async (_req, res) => {
      const rows = await dbAll<Record<string, unknown>>('SELECT * FROM month_locks ORDER BY ym DESC');
      res.json(
        rows.map((r) => ({
          ym: String(r.ym || ''),
          is_locked: Number(r.is_locked || 0),
          locked_by: String(r.locked_by || ''),
          locked_at: String(r.locked_at || ''),
          unlocked_by: String(r.unlocked_by || ''),
          unlocked_at: String(r.unlocked_at || ''),
          note: String(r.note || ''),
        }))
      );
    })
  );

  app.post(
    '/api/admin/month-locks/toggle',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const { ym, lock, note } = req.body as {
        ym?: string;
        lock?: boolean;
        note?: string;
      };

      const cleanYm = String(ym || '').trim();
      if (!/^\d{4}-\d{2}$/.test(cleanYm)) {
        res.status(400).json({ error: 'সঠিক মাস ফরম্যাট (যেমন 2026-11) নির্বাচন করুন।' });
        return;
      }

      const actor = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      const nowIso = new Date().toISOString();
      const isLockedInt = lock ? 1 : 0;
      const cleanNote = String(note || '').trim();

      const existing = await dbGet<{ ym: string }>('SELECT ym FROM month_locks WHERE ym = ?', [cleanYm]);
      if (existing) {
        if (lock) {
          await dbRun(
            `UPDATE month_locks SET is_locked = 1, locked_by = ?, locked_at = ?, note = ? WHERE ym = ?`,
            [actor, nowIso, cleanNote, cleanYm]
          );
        } else {
          await dbRun(
            `UPDATE month_locks SET is_locked = 0, unlocked_by = ?, unlocked_at = ?, note = ? WHERE ym = ?`,
            [actor, nowIso, cleanNote, cleanYm]
          );
        }
      } else {
        await dbRun(
          `INSERT INTO month_locks (ym, is_locked, locked_by, locked_at, unlocked_by, unlocked_at, note)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            cleanYm,
            isLockedInt,
            lock ? actor : '',
            lock ? nowIso : '',
            lock ? '' : actor,
            lock ? '' : nowIso,
            cleanNote,
          ]
        );
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: lock ? 'LOCK_MONTH' : 'UNLOCK_MONTH',
        entityType: 'month_lock',
        entityId: cleanYm,
        details: `${cleanYm} মাসটি ${lock ? 'ক্লোজ (লক)' : 'পুনরায় খোলা (আনলক)'} করা হয়েছে${cleanNote ? ` — কারণ: ${cleanNote}` : ''}।`,
      });

      res.json({ ok: true, ym: cleanYm, is_locked: isLockedInt });
    })
  );

  // Admin: Profit Distribution Calculator & History
  app.get(
    '/api/admin/profit-distributions',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer', 'investor']),
    wrap(async (_req, res) => {
      const rows = await dbAll<Record<string, unknown>>('SELECT * FROM profit_distributions ORDER BY id DESC');
      res.json(
        rows.map((r) => ({
          id: Number(r.id),
          period_label: String(r.period_label || ''),
          total_pool: Number(r.total_pool || 0),
          breakdown_json: String(r.breakdown_json || '[]'),
          note: String(r.note || ''),
          distributed_by: String(r.distributed_by || ''),
          created_at: String(r.created_at || ''),
        }))
      );
    })
  );

  app.post(
    '/api/admin/profit-distributions',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const { periodLabel, totalPool, note, recordToInvestors } = req.body as {
        periodLabel?: string;
        totalPool?: number;
        note?: string;
        recordToInvestors?: boolean;
      };

      const poolAmt = Math.round(Number(totalPool || 0));
      if (!periodLabel?.trim() || poolAmt <= 0) {
        res.status(400).json({ error: 'মেয়াদ/মাসের নাম এবং সঠিক লভ্যাংশের পরিমাণ দিন।' });
        return;
      }

      const investors = await dbAll<Record<string, unknown>>(
        "SELECT * FROM investors WHERE status = 'active' ORDER BY id ASC"
      );
      if (investors.length === 0) {
        res.status(400).json({ error: 'সক্রিয় কোনো বিনিয়োগকারী বা উদ্যোক্তা পাওয়া যায়নি।' });
        return;
      }

      const totalSharePct = investors.reduce((s, inv) => s + Number(inv.share_percent || 0), 0);
      const totalCapital = investors.reduce((s, inv) => s + Number(inv.invested_amount || 0), 0);

      const breakdown = investors.map((inv) => {
        const pct =
          totalSharePct > 0
            ? Number(inv.share_percent || 0) / totalSharePct
            : totalCapital > 0
            ? Number(inv.invested_amount || 0) / totalCapital
            : 1 / investors.length;
        const shareAmount = Math.round(poolAmt * pct);
        return {
          investorId: Number(inv.id),
          investorCode: String(inv.investor_code || ''),
          fullName: String(inv.full_name || ''),
          sharePercent: Number(inv.share_percent || 0),
          amount: shareAmount,
        };
      });

      // Reconcile 1-2 taka rounding difference cleanly onto largest shareholder
      const sumDistributed = breakdown.reduce((s, b) => s + b.amount, 0);
      if (breakdown.length > 0 && sumDistributed !== poolAmt) {
        breakdown[0].amount += poolAmt - sumDistributed;
      }

      const distributor = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      const createdAt = new Date().toISOString();
      const insertedId = await dbInsert(
        `INSERT INTO profit_distributions (period_label, total_pool, breakdown_json, note, distributed_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [periodLabel.trim(), poolAmt, JSON.stringify(breakdown), note?.trim() || '', distributor, createdAt]
      );

      if (recordToInvestors) {
        const txDate = createdAt.slice(0, 10);
        for (const item of breakdown) {
          if (item.amount <= 0) continue;
          await dbRun(
            `INSERT INTO investor_transactions (investor_id, tx_type, amount, note, tx_date, recorded_by)
             VALUES (?, 'profit', ?, ?, ?, ?)`,
            [item.investorId, item.amount, `লভ্যাংশ বণ্টন: ${periodLabel.trim()}`, txDate, distributor]
          );
          await dbRun('UPDATE investors SET total_profit_earned = total_profit_earned + ? WHERE id = ?', [
            item.amount,
            item.investorId,
          ]);
        }
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'DISTRIBUTE_PROFIT',
        entityType: 'profit_distribution',
        entityId: String(insertedId),
        details: `${periodLabel.trim()} মেয়াদে মোট ৳${poolAmt} লভ্যাংশ ${breakdown.length} জন উদ্যোক্তার মধ্যে বণ্টন হিসাব সংরক্ষণ করা হয়েছে${recordToInvestors ? ' (বিনিয়োগকারী হিসাবে জমা সহ)' : ''}।`,
      });

      res.status(201).json({
        ok: true,
        id: insertedId,
        breakdown,
      });
    })
  );

  app.delete(
    '/api/admin/profit-distributions/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const id = Number(req.params.id);
      const row = await dbGet<{ id: number; period_label: string; total_pool: number }>(
        'SELECT id, period_label, total_pool FROM profit_distributions WHERE id = ?',
        [id]
      );
      if (!row) {
        res.status(404).json({ error: 'লভ্যাংশ বণ্টনের রেকর্ড পাওয়া যায়নি।' });
        return;
      }
      await dbRun('DELETE FROM profit_distributions WHERE id = ?', [id]);
      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'DELETE_PROFIT_DISTRIBUTION',
        entityType: 'profit_distribution',
        entityId: String(id),
        details: `${row.period_label} (৳${row.total_pool}) এর লভ্যাংশ বণ্টন বিবরণী রেকর্ড মুছে ফেলা হয়েছে।`,
      });
      res.json({ ok: true });
    })
  );

  // Admin: Investors List & Create & Credential Reset
  app.get(
    '/api/admin/investors',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer', 'investor']),
    wrap(async (_req, res) => {
      const [investors, txs, users, loansRaw] = await Promise.all([
        dbAll<Record<string, unknown>>('SELECT * FROM investors ORDER BY invested_amount DESC'),
        dbAll<Record<string, unknown>>('SELECT * FROM investor_transactions ORDER BY id DESC'),
        dbAll<{
          id: number;
          password_hash: string | null;
          pin_issued_at: string | null;
          pin_issued_by: string | null;
        }>('SELECT id, password_hash, pin_issued_at, pin_issued_by FROM users'),
        dbAll<Record<string, unknown>>('SELECT id, principal_amount, status, operator_name, guarantor_name FROM loans'),
      ]);
      const userPassMap = new Map(users.map((u) => [Number(u.id), u]));
      const txsByInvestor = new Map<number, ReturnType<typeof normalizeInvestorTxRow>[]>();
      for (const rawTx of txs) {
        const tx = normalizeInvestorTxRow(rawTx);
        const arr = txsByInvestor.get(tx.investor_id) || [];
        arr.push(tx);
        txsByInvestor.set(tx.investor_id, arr);
      }

      const OPERATOR_TOKENS: Record<string, string[]> = {
        faysal_founder: ['ফয়সাল', 'ফয়সাল', 'faysal'],
        noman_founder: ['নোমান', 'noman'],
        tajul_founder: ['তাজুল', 'tajul'],
        ikbal_founder: ['ইকবাল', 'ikbal'],
        mikail_founder: ['মিকাইল', 'mikail'],
      };

      const enriched = investors.map((rawInv) => {
        const inv = normalizeInvestorRow(rawInv);
        const uid = inv.user_id;
        const matchedUser = uid ? userPassMap.get(uid) : undefined;
        const uname = String(rawInv.username || '').toLowerCase();
        const fname = String(rawInv.full_name || '').toLowerCase();
        const tokens = OPERATOR_TOKENS[uname] || [fname];
        const operated = loansRaw.filter((l) => {
          const op = `${String(l.operator_name || '')} ${String(l.guarantor_name || '')}`.toLowerCase();
          return tokens.some((tok) => op.includes(tok));
        });
        const operatedCompletedCount = operated.filter((l) => String(l.status) === 'closed').length;
        const operatedActiveCount = operated.length - operatedCompletedCount;
        const operatedPrincipalTotal = operated.reduce((s, l) => s + Number(l.principal_amount || 0), 0);

        return {
          ...inv,
          hasPassword: Boolean(matchedUser?.password_hash),
          pinIssuedAt: matchedUser?.pin_issued_at || null,
          pinIssuedBy: matchedUser?.pin_issued_by || null,
          operatedLoansCount: operated.length,
          operatedCompletedCount,
          operatedActiveCount,
          operatedPrincipalTotal,
          transactions: txsByInvestor.get(inv.id) || [],
        };
      });
      res.json(enriched);
    })
  );

  app.post(
    '/api/admin/investors',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const { fullName, username, password, phone, email, investedAmount, sharePercent, photoUrl } = req.body as {
        fullName: string;
        username?: string;
        password?: string;
        phone?: string;
        email?: string;
        investedAmount: number;
        sharePercent: number;
        photoUrl?: string;
      };

      if (!fullName?.trim()) {
        res.status(400).json({ error: 'বিনিয়োগকারীর নাম আবশ্যক।' });
        return;
      }

      const baseSlug =
        username?.trim().toLowerCase().replace(/[^a-z0-9_]/g, '') ||
        `inv_${fullName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
          .slice(0, 8) || Date.now().toString().slice(-5)}`;
      const uniqueUsername = `${baseSlug}_${Math.floor(10 + Math.random() * 89)}`;
      const finalUsername = username?.trim() ? username.trim().toLowerCase() : uniqueUsername;
      const rawPassword = password?.trim() || `SRJ@${Math.floor(100000 + Math.random() * 899999)}`;

      const existingUser = await dbGet<{ id: number }>(
        "SELECT id FROM users WHERE LOWER(COALESCE(username, '')) = LOWER(?)",
        [finalUsername]
      );
      if (existingUser) {
        res.status(409).json({ error: `ইউজারনেম ${finalUsername} ইতিমধ্যেই ব্যবহৃত হয়েছে।` });
        return;
      }

      const hashed = hashPassword(rawPassword);
      const encryptedCred = encryptIssuedCredential(rawPassword);
      const issuedAt = new Date().toISOString();
      const issuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      const userId = await dbInsert(
        `INSERT INTO users (email, username, phone, password_hash, full_name, role, photo_url, permissions_json, is_active, pin_issued_at, pin_issued_by, issued_cred_enc)
         VALUES (?, ?, ?, ?, ?, 'investor', ?, '{"investorPortal":true}', 1, ?, ?, ?)`,
        [
          email?.trim() || null,
          finalUsername,
          phone?.trim() || null,
          hashed,
          fullName.trim(),
          photoUrl?.trim() || '',
          issuedAt,
          issuedBy,
          encryptedCred,
        ]
      );

      const countRow = await dbGet<{ c: string | number }>('SELECT COUNT(*) as c FROM investors');
      const investorCode = `INV-${String(Number(countRow?.c || 0) + 1).padStart(2, '0')}`;
      const joinedAt = new Date().toISOString().slice(0, 10);

      const investorId = await dbInsert(
        `INSERT INTO investors (user_id, investor_code, full_name, username, phone, email, photo_url, invested_amount, share_percent, total_profit_earned, profit_withdrawn, joined_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'active')`,
        [
          userId,
          investorCode,
          fullName.trim(),
          finalUsername,
          phone?.trim() || '',
          email?.trim() || '',
          photoUrl?.trim() || '',
          Number(investedAmount || 0),
          Number(sharePercent || 0),
          joinedAt,
        ]
      );

      if (investedAmount > 0) {
        await dbRun(
          `INSERT INTO investor_transactions (investor_id, tx_type, amount, note, tx_date, recorded_by)
           VALUES (?, 'deposit', ?, 'প্রাথমিক বিনিয়োগ', ?, ?)`,
          [investorId, Number(investedAmount), joinedAt, req.auth!.fullName]
        );
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'CREATE_INVESTOR',
        entityType: 'investor',
        entityId: investorCode,
        details: `নতুন বিনিয়োগকারী ${fullName.trim()} (${investorCode}) যোগ করা হয়েছে এবং ইউজারনেম '${finalUsername}' তৈরি হয়েছে।`,
      });

      res.status(201).json({
        id: investorId,
        investorCode,
        username: finalUsername,
        generatedPassword: rawPassword,
      });
    })
  );

  // Admin: Generate / Reset Investor Username & Password
  app.post(
    '/api/admin/investors/:id/reset-credentials',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const investorId = Number(req.params.id);
      const { customPassword } = req.body as { customPassword?: string };
      const inv = await dbGet<{
        id: number;
        user_id: number | null;
        full_name: string;
        username: string;
        investor_code: string;
      }>('SELECT * FROM investors WHERE id = ?', [investorId]);

      if (!inv) {
        res.status(404).json({ error: 'বিনিয়োগকারী পাওয়া যায়নি।' });
        return;
      }

      let matchedUser = inv.user_id
        ? await dbGet<{ id: number; role: string; is_hidden?: number; email?: string | null }>(
            'SELECT id, role, is_hidden, email FROM users WHERE id = ?',
            [inv.user_id]
          )
        : undefined;
      if (!matchedUser && inv.username) {
        matchedUser = await dbGet<{ id: number; role: string; is_hidden?: number; email?: string | null }>(
          'SELECT id, role, is_hidden, email FROM users WHERE LOWER(COALESCE(username, \'\')) = LOWER(?) LIMIT 1',
          [inv.username]
        );
      }

      if (
        matchedUser &&
        (matchedUser.role !== 'investor' ||
          Number(matchedUser.is_hidden || 0) === 1 ||
          matchedUser.email?.toLowerCase() === SUPERADMIN_EMAIL)
      ) {
        res.status(409).json({
          error:
            'এই অ্যাকাউন্টটি অ্যাডমিন/টিম রোল হিসেবে যুক্ত থাকায় পাসওয়ার্ড শীটে সংরক্ষণ করা হয় না। পাসওয়ার্ড পরিবর্তন করতে "টিম ও অ্যাক্সেস" মেনু ব্যবহার করুন।',
        });
        return;
      }

      const newPassword = customPassword?.trim() || `SRJ@${Math.floor(100000 + Math.random() * 899999)}`;
      const hashed = hashPassword(newPassword);
      const encryptedCred = encryptIssuedCredential(newPassword);
      const issuedAt = new Date().toISOString();
      const issuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;

      if (matchedUser) {
        await dbRun(
          'UPDATE users SET password_hash = ?, is_active = 1, failed_login_attempts = 0, locked_until = NULL, pin_issued_at = ?, pin_issued_by = ?, issued_cred_enc = ? WHERE id = ?',
          [hashed, issuedAt, issuedBy, encryptedCred, matchedUser.id]
        );
        if (!inv.user_id || Number(inv.user_id) !== Number(matchedUser.id)) {
          await dbRun('UPDATE investors SET user_id = ? WHERE id = ?', [matchedUser.id, inv.id]);
        }
        invalidateAuthUserCache(matchedUser.id);
      } else {
        const uid = await dbInsert(
          `INSERT INTO users (username, password_hash, full_name, role, permissions_json, is_active, failed_login_attempts, locked_until, pin_issued_at, pin_issued_by, issued_cred_enc)
           VALUES (?, ?, ?, 'investor', '{"investorPortal":true}', 1, 0, NULL, ?, ?, ?)`,
          [inv.username, hashed, inv.full_name, issuedAt, issuedBy, encryptedCred]
        );
        await dbRun('UPDATE investors SET user_id = ? WHERE id = ?', [uid, inv.id]);
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'RESET_INVESTOR_PASSWORD',
        entityType: 'investor',
        entityId: inv.investor_code,
        details: `বিনিয়োগকারী ${inv.full_name} (${inv.username}) এর লগইন পাসওয়ার্ড রিসেট করা হয়েছে।`,
      });

      res.json({ username: inv.username, generatedPassword: newPassword, pinIssuedAt: issuedAt, pinIssuedBy: issuedBy });
    })
  );

  // Admin: Bulk Generate Passwords for Investors (only investor role, never touches admin/superadmin/hidden)
  app.post(
    '/api/admin/investors/bulk-generate-credentials',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const rawMode = String(req.body?.mode || 'unvaulted');
      const mode: 'all' | 'missing' | 'unvaulted' =
        rawMode === 'all' ? 'all' : rawMode === 'missing' ? 'missing' : 'unvaulted';

      const [investors, users] = await Promise.all([
        dbAll<{
          id: number;
          user_id: number | null;
          investor_code: string;
          full_name: string;
          username: string;
          phone: string;
        }>('SELECT id, user_id, investor_code, full_name, username, phone FROM investors ORDER BY id ASC'),
        dbAll<{
          id: number;
          email: string | null;
          username: string | null;
          role: string;
          is_hidden: number | null;
          password_hash: string | null;
          issued_cred_enc: string | null;
        }>('SELECT id, email, username, role, is_hidden, password_hash, issued_cred_enc FROM users'),
      ]);

      const byId = new Map(users.map((u) => [Number(u.id), u]));
      const byUsername = new Map(
        users.filter((u) => u.username).map((u) => [String(u.username).toLowerCase(), u])
      );

      const issuedAt = new Date().toISOString();
      const issuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      let generatedCount = 0;
      let skippedExistingCount = 0;
      let skippedConflictCount = 0;
      const skippedNames: string[] = [];

      for (const inv of investors) {
        const matchedUser =
          (inv.user_id ? byId.get(Number(inv.user_id)) : undefined) ||
          (inv.username ? byUsername.get(inv.username.toLowerCase()) : undefined);

        if (
          matchedUser &&
          (matchedUser.role !== 'investor' ||
            Number(matchedUser.is_hidden || 0) === 1 ||
            matchedUser.email?.toLowerCase() === SUPERADMIN_EMAIL)
        ) {
          skippedConflictCount += 1;
          if (
            Number(matchedUser.is_hidden || 0) === 0 &&
            matchedUser.email?.toLowerCase() !== SUPERADMIN_EMAIL
          ) {
            skippedNames.push(inv.full_name);
          }
          continue;
        }
        if (mode === 'missing' && matchedUser && matchedUser.password_hash) {
          skippedExistingCount += 1;
          continue;
        }
        if (
          mode === 'unvaulted' &&
          matchedUser &&
          matchedUser.password_hash &&
          decryptIssuedCredential(matchedUser.issued_cred_enc)
        ) {
          skippedExistingCount += 1;
          continue;
        }

        const newPassword = `SRJ@${Math.floor(100000 + Math.random() * 899999)}`;
        const hashed = hashPassword(newPassword);
        const encryptedCred = encryptIssuedCredential(newPassword);

        if (matchedUser) {
          await dbRun(
            'UPDATE users SET password_hash = ?, is_active = 1, failed_login_attempts = 0, locked_until = NULL, pin_issued_at = ?, pin_issued_by = ?, issued_cred_enc = ? WHERE id = ?',
            [hashed, issuedAt, issuedBy, encryptedCred, matchedUser.id]
          );
          if (!inv.user_id || Number(inv.user_id) !== Number(matchedUser.id)) {
            await dbRun('UPDATE investors SET user_id = ? WHERE id = ?', [matchedUser.id, inv.id]);
          }
          invalidateAuthUserCache(matchedUser.id);
        } else {
          try {
            const uid = await dbInsert(
              `INSERT INTO users (username, phone, password_hash, full_name, role, permissions_json, is_active, failed_login_attempts, locked_until, pin_issued_at, pin_issued_by, issued_cred_enc)
               VALUES (?, ?, ?, ?, 'investor', '{"investorPortal":true}', 1, 0, NULL, ?, ?, ?)`,
              [inv.username, inv.phone || null, hashed, inv.full_name, issuedAt, issuedBy, encryptedCred]
            );
            await dbRun('UPDATE investors SET user_id = ? WHERE id = ?', [uid, inv.id]);
          } catch {
            skippedConflictCount += 1;
            skippedNames.push(inv.full_name);
            continue;
          }
        }
        generatedCount += 1;
      }

      if (generatedCount > 0) {
        await logAudit({
          actorEmail: req.auth!.email || req.auth!.username,
          actorName: req.auth!.fullName,
          actorRole: req.auth!.role,
          action: 'BULK_RESET_INVESTOR_PASSWORDS',
          entityType: 'investor',
          entityId: mode,
          details: `${generatedCount} জন বিনিয়োগকারীর লগইন পাসওয়ার্ড একসাথে তৈরি করা হয়েছে।`,
        });
      }

      res.json({
        ok: true,
        generatedCount,
        skippedExistingCount,
        skippedConflictCount,
        skippedNames,
      });
    })
  );

  // Admin & Superadmin ONLY: Encrypted Credential Sheet for Member & Investor Passcodes (NEVER includes superadmin/admin/staff/viewer/hidden)
  app.get(
    '/api/admin/credential-sheet',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');

      const [members, investors, users, teamRoleMeta, loansMeta] = await Promise.all([
        dbAll<{
          id: number;
          member_no: string;
          name: string;
          phone: string;
          address: string;
        }>('SELECT id, member_no, name, phone, address FROM members ORDER BY id ASC'),
        dbAll<{
          id: number;
          user_id: number | null;
          investor_code: string;
          full_name: string;
          username: string;
          phone: string;
        }>('SELECT id, user_id, investor_code, full_name, username, phone FROM investors ORDER BY id ASC'),
        dbAll<{
          id: number;
          email: string | null;
          username: string | null;
          phone: string | null;
          role: string;
          is_hidden: number | null;
          password_hash: string | null;
          issued_cred_enc: string | null;
          pin_issued_at: string | null;
          pin_issued_by: string | null;
          locked_until: string | null;
        }>(
          `SELECT id, email, username, phone, role, is_hidden, password_hash, issued_cred_enc, pin_issued_at, pin_issued_by, locked_until
           FROM users
           WHERE LOWER(COALESCE(role, '')) IN ('member', 'investor')
             AND COALESCE(is_hidden, 0) = 0
             AND LOWER(COALESCE(email, '')) != LOWER(?)`,
          [SUPERADMIN_EMAIL]
        ),
        // Metadata only (never reads password_hash or issued_cred_enc) to identify founders whose role is admin/staff/viewer
        dbAll<{
          id: number;
          username: string | null;
          role: string;
          is_hidden: number | null;
          email: string | null;
        }>(
          `SELECT id, username, role, is_hidden, email
           FROM users
           WHERE LOWER(COALESCE(role, '')) NOT IN ('member', 'investor')`
        ),
        dbAll<{
          member_id: number;
          status: string | null;
        }>('SELECT member_id, status FROM loans'),
      ]);

      const loanStatsByMember = new Map<
        number,
        { active: number; overdue: number; closed: number; total: number }
      >();
      for (const l of loansMeta) {
        const mid = Number(l.member_id);
        const cur = loanStatsByMember.get(mid) || { active: 0, overdue: 0, closed: 0, total: 0 };
        const st = String(l.status || '').toLowerCase();
        cur.total += 1;
        if (st === 'closed') cur.closed += 1;
        else if (st === 'overdue') cur.overdue += 1;
        else cur.active += 1;
        loanStatsByMember.set(mid, cur);
      }

      const naturalCodeCompare = (a: string, b: string) => {
        const pa = String(a || '').trim().match(/^([a-zA-Z_-]*?)(\d+)(.*)$/);
        const pb = String(b || '').trim().match(/^([a-zA-Z_-]*?)(\d+)(.*)$/);
        if (pa && pb && pa[1].toLowerCase() === pb[1].toLowerCase()) {
          const diff = Number(pa[2]) - Number(pb[2]);
          if (diff !== 0) return diff;
          return pa[3].localeCompare(pb[3], 'en', { numeric: true });
        }
        return String(a || '').localeCompare(String(b || ''), 'en', { numeric: true });
      };

      const memberUsersByUsername = new Map<string, (typeof users)[number]>();
      const memberUsersByPhone = new Map<string, (typeof users)[number]>();
      const investorUsersById = new Map<number, (typeof users)[number]>();
      const investorUsersByUsername = new Map<string, (typeof users)[number]>();
      const teamMetaById = new Map<number, (typeof teamRoleMeta)[number]>();
      const teamMetaByUsername = new Map<string, (typeof teamRoleMeta)[number]>();

      for (const u of users) {
        if (u.role === 'member') {
          if (u.username) memberUsersByUsername.set(u.username.toLowerCase(), u);
          if (u.phone) memberUsersByPhone.set(u.phone.trim(), u);
        } else if (u.role === 'investor') {
          investorUsersById.set(Number(u.id), u);
          if (u.username) investorUsersByUsername.set(u.username.toLowerCase(), u);
        }
      }
      for (const tm of teamRoleMeta) {
        teamMetaById.set(Number(tm.id), tm);
        if (tm.username) teamMetaByUsername.set(tm.username.toLowerCase(), tm);
      }

      const nowMs = Date.now();
      const memberRows = members
        .map((m) => {
          const byName = memberUsersByUsername.get(m.member_no.toLowerCase());
          const rawByPhone = m.phone ? memberUsersByPhone.get(m.phone.trim()) : undefined;
          const byPhoneSafe =
            !byName &&
            rawByPhone &&
            (!rawByPhone.username || rawByPhone.username.toLowerCase() === m.member_no.toLowerCase())
              ? rawByPhone
              : undefined;
          const u = byName || byPhoneSafe;
          const currentPassword = u?.issued_cred_enc ? decryptIssuedCredential(u.issued_cred_enc) : null;
          const lockedMs = u?.locked_until ? Date.parse(u.locked_until) : NaN;
          const ls = loanStatsByMember.get(Number(m.id)) || { active: 0, overdue: 0, closed: 0, total: 0 };
          const loanStatus: 'overdue' | 'active' | 'closed' | 'none' =
            ls.overdue > 0
              ? 'overdue'
              : ls.active > 0
              ? 'active'
              : ls.closed > 0
              ? 'closed'
              : 'none';
          return {
            type: 'member' as const,
            id: Number(m.id),
            code: m.member_no,
            name: m.name,
            phone: m.phone || '',
            loginId: m.member_no,
            hasPassword: Boolean(u?.password_hash),
            currentPassword,
            pinIssuedAt: u?.pin_issued_at || null,
            pinIssuedBy: u?.pin_issued_by || null,
            isLocked: Number.isFinite(lockedMs) && lockedMs > nowMs,
            loanStatus,
            activeLoanCount: ls.active + ls.overdue,
            closedLoanCount: ls.closed,
            totalLoanCount: ls.total,
          };
        })
        .sort((a, b) => naturalCodeCompare(a.code, b.code));

      const investorRows = investors
        .map((inv) => {
          const u =
            (inv.user_id ? investorUsersById.get(Number(inv.user_id)) : undefined) ||
            (inv.username ? investorUsersByUsername.get(inv.username.toLowerCase()) : undefined);
          const teamMeta =
            !u
              ? (inv.user_id ? teamMetaById.get(Number(inv.user_id)) : undefined) ||
                (inv.username ? teamMetaByUsername.get(inv.username.toLowerCase()) : undefined)
              : undefined;
          const isManagedInTeam = Boolean(teamMeta);
          const safeRole = teamMeta
            ? teamMeta.role === 'superadmin' ||
              Number(teamMeta.is_hidden || 0) === 1 ||
              teamMeta.email?.toLowerCase() === SUPERADMIN_EMAIL
              ? 'admin'
              : teamMeta.role
            : null;
          const currentPassword = u?.issued_cred_enc ? decryptIssuedCredential(u.issued_cred_enc) : null;
          return {
            type: 'investor' as const,
            id: Number(inv.id),
            code: inv.investor_code,
            name: inv.full_name,
            phone: inv.phone || '',
            loginId: inv.username || inv.phone || '',
            hasPassword: Boolean(u?.password_hash),
            currentPassword,
            pinIssuedAt: u?.pin_issued_at || null,
            pinIssuedBy: u?.pin_issued_by || null,
            isLocked: false,
            managedInTeam: isManagedInTeam,
            accountRole: safeRole,
          };
        })
        .sort((a, b) => naturalCodeCompare(a.code, b.code));

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'VIEW_CREDENTIAL_SHEET',
        entityType: 'security',
        entityId: 'credential_sheet',
        details: 'অফিস পাসওয়ার্ড ও পিন রেজিস্টার শীট দেখা হয়েছে (শুধু গ্রাহক ও বিনিয়োগকারী)।',
      });

      res.json({
        members: memberRows,
        investors: investorRows,
        vaultConfigured: Boolean(process.env.PIN_VAULT_KEY || process.env.SESSION_SECRET || process.env.POSTGRES_URL || process.env.DATABASE_URL),
      });
    })
  );

  // Admin: Update Investor Profile & Photo
  app.patch(
    '/api/admin/investors/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const investorId = Number(req.params.id);
      const { fullName, fatherName, nid, phone, email, photoUrl } = req.body as {
        fullName?: string;
        fatherName?: string;
        nid?: string;
        phone?: string;
        email?: string;
        photoUrl?: string;
      };

      const inv = await dbGet<{
        id: number;
        user_id: number | null;
        investor_code: string;
        full_name: string;
        father_name: string;
        nid: string;
        phone: string;
        email: string;
        photo_url: string;
      }>('SELECT * FROM investors WHERE id = ?', [investorId]);

      if (!inv) {
        res.status(404).json({ error: 'বিনিয়োগকারী পাওয়া যায়নি।' });
        return;
      }

      const nextName = fullName !== undefined && fullName.trim() ? fullName.trim() : inv.full_name;
      const nextFather = fatherName !== undefined ? fatherName.trim() : inv.father_name || '';
      const nextNid = nid !== undefined ? nid.trim() : inv.nid || '';
      const nextPhone = phone !== undefined ? phone.trim() : inv.phone || '';
      const nextEmail = email !== undefined ? email.trim() : inv.email || '';
      const nextPhoto = photoUrl !== undefined ? photoUrl.trim() : inv.photo_url || '';

      await dbRun(
        `UPDATE investors
         SET full_name = ?, father_name = ?, nid = ?, phone = ?, email = ?, photo_url = ?
         WHERE id = ?`,
        [nextName, nextFather, nextNid, nextPhone, nextEmail, nextPhoto, inv.id]
      );

      if (inv.user_id) {
        await dbRun(
          'UPDATE users SET full_name = ?, phone = ?, email = ?, photo_url = ? WHERE id = ?',
          [nextName, nextPhone || null, nextEmail || null, nextPhoto, inv.user_id]
        );
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'UPDATE_INVESTOR_PROFILE',
        entityType: 'investor',
        entityId: inv.investor_code,
        details: `বিনিয়োগকারী ${nextName} (${inv.investor_code}) এর প্রোফাইল ও ছবি হালনাগাদ করা হয়েছে।`,
      });

      res.json({ ok: true, photoUrl: nextPhoto });
    })
  );

  // Admin: Record Investor Deposit / Monthly Savings / Profit / Withdrawal
  app.post(
    '/api/admin/investors/:id/transactions',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const investorId = Number(req.params.id);
      const { txType, amount, note } = req.body as {
        txType: 'deposit' | 'savings' | 'profit' | 'withdrawal';
        amount: number;
        note?: string;
      };
      const inv = await dbGet<{
        id: number;
        investor_code: string;
        full_name: string;
        initial_capital: number;
        monthly_savings: number;
        invested_amount: number;
        total_profit_earned: number;
        profit_withdrawn: number;
      }>('SELECT * FROM investors WHERE id = ?', [investorId]);

      if (!inv || !amount || amount <= 0) {
        res.status(400).json({ error: 'সঠিক বিনিয়োগকারী ও টাকার পরিমাণ দিন।' });
        return;
      }

      const txDate = new Date().toISOString().slice(0, 10);
      const visibleRecBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      await dbRun(
        `INSERT INTO investor_transactions (investor_id, tx_type, amount, note, tx_date, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [inv.id, txType, Number(amount), note?.trim() || '', txDate, visibleRecBy]
      );

      if (txType === 'deposit') {
        await dbRun(
          'UPDATE investors SET initial_capital = initial_capital + ?, invested_amount = invested_amount + ? WHERE id = ?',
          [Number(amount), Number(amount), inv.id]
        );
      } else if (txType === 'savings') {
        await dbRun(
          'UPDATE investors SET monthly_savings = monthly_savings + ?, invested_amount = invested_amount + ? WHERE id = ?',
          [Number(amount), Number(amount), inv.id]
        );
      } else if (txType === 'profit') {
        await dbRun('UPDATE investors SET total_profit_earned = total_profit_earned + ? WHERE id = ?', [
          Number(amount),
          inv.id,
        ]);
      } else if (txType === 'withdrawal') {
        await dbRun('UPDATE investors SET profit_withdrawn = profit_withdrawn + ? WHERE id = ?', [Number(amount), inv.id]);
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'INVESTOR_TRANSACTION',
        entityType: 'investor',
        entityId: inv.investor_code,
        details: `${inv.full_name} এর হিসাবে ${txType === 'savings' ? 'মাসিক সঞ্চয় জমা' : txType} বাবদ ৳${amount} এন্ট্রি করা হয়েছে।`,
      });

      res.status(201).json({ ok: true });
    })
  );

  // Admin: Recalculate investor share percentages proportionally from total invested capital (initial + savings)
  app.post(
    '/api/admin/investors/recalculate-shares',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const activeInvestors = await dbAll<{
        id: number;
        full_name: string;
        invested_amount: number;
      }>("SELECT id, full_name, invested_amount FROM investors WHERE status = 'active' ORDER BY id ASC");

      if (activeInvestors.length === 0) {
        res.status(400).json({ error: 'সক্রিয় কোনো বিনিয়োগকারী পাওয়া যায়নি।' });
        return;
      }

      const totalCap = activeInvestors.reduce((s, inv) => s + Math.max(0, Number(inv.invested_amount || 0)), 0);
      if (totalCap <= 0) {
        res.status(400).json({ error: 'মোট মূলধন শূন্য হওয়ায় শেয়ার শতাংশ হিসাব করা যায়নি।' });
        return;
      }

      const shares = activeInvestors.map((inv) => ({
        id: Number(inv.id),
        fullName: inv.full_name,
        pct: Math.round(((Math.max(0, Number(inv.invested_amount || 0)) / totalCap) * 100) * 100) / 100,
      }));
      const sumPct = Math.round(shares.reduce((s, x) => s + x.pct, 0) * 100) / 100;
      if (shares.length > 0 && sumPct !== 100) {
        shares[0].pct = Math.round((shares[0].pct + (100 - sumPct)) * 100) / 100;
      }

      for (const s of shares) {
        await dbRun('UPDATE investors SET share_percent = ? WHERE id = ?', [s.pct, s.id]);
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'RECALCULATE_INVESTOR_SHARES',
        entityType: 'investors',
        entityId: 'all',
        details: `সকল সক্রিয় উদ্যোক্তার মোট পুঁজি (৳${totalCap}) অনুযায়ী শেয়ার শতাংশ পুনরায় হালনাগাদ করা হয়েছে।`,
      });

      res.json({ ok: true, totalCapital: totalCap, shares });
    })
  );

  // Mistake Correction: Edit or Reverse Investor Transaction
  app.patch(
    '/api/admin/investor-transactions/:txId',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const txId = Number(req.params.txId);
      const { txType, amount, note, txDate } = req.body as {
        txType?: 'deposit' | 'savings' | 'profit' | 'withdrawal';
        amount?: number;
        note?: string;
        txDate?: string;
      };

      const tx = await dbGet<{
        id: number;
        investor_id: number;
        tx_type: 'deposit' | 'savings' | 'profit' | 'withdrawal';
        amount: number;
        note: string;
        tx_date: string;
      }>('SELECT * FROM investor_transactions WHERE id = ?', [txId]);
      if (!tx) {
        res.status(404).json({ error: 'লেনদেনের এন্ট্রি পাওয়া যায়নি।' });
        return;
      }

      const inv = await dbGet<{
        id: number;
        investor_code: string;
        full_name: string;
        initial_capital: number;
        monthly_savings: number;
        invested_amount: number;
        total_profit_earned: number;
        profit_withdrawn: number;
      }>('SELECT * FROM investors WHERE id = ?', [tx.investor_id]);
      if (!inv) {
        res.status(404).json({ error: 'বিনিয়োগকারী পাওয়া যায়নি।' });
        return;
      }

      const nextType = txType || tx.tx_type;
      const nextAmt = amount !== undefined && Number(amount) > 0 ? Number(amount) : Number(tx.amount);
      const nextNote = note !== undefined ? note.trim() : tx.note;
      const nextDate = txDate !== undefined && txDate.trim() ? txDate.trim() : tx.tx_date;

      let initCap = Number(inv.initial_capital || 0);
      let sav = Number(inv.monthly_savings || 0);
      let totalInv = Number(inv.invested_amount || 0);
      let profitEarned = Number(inv.total_profit_earned || 0);
      let profitWithdrawn = Number(inv.profit_withdrawn || 0);

      const oldAmt = Number(tx.amount || 0);
      const isOldSavings = tx.tx_type === 'savings' || (tx.tx_type === 'deposit' && (tx.note || '').includes('সঞ্চয়'));
      if (tx.tx_type === 'deposit') {
        totalInv -= oldAmt;
        if (isOldSavings) sav -= oldAmt;
        else initCap -= oldAmt;
      } else if (tx.tx_type === 'savings') {
        totalInv -= oldAmt;
        sav -= oldAmt;
      } else if (tx.tx_type === 'profit') {
        profitEarned -= oldAmt;
      } else if (tx.tx_type === 'withdrawal') {
        profitWithdrawn -= oldAmt;
      }

      const isNewSavings = nextType === 'savings' || (nextType === 'deposit' && nextNote.includes('সঞ্চয়'));
      if (nextType === 'deposit') {
        totalInv += nextAmt;
        if (isNewSavings) sav += nextAmt;
        else initCap += nextAmt;
      } else if (nextType === 'savings') {
        totalInv += nextAmt;
        sav += nextAmt;
      } else if (nextType === 'profit') {
        profitEarned += nextAmt;
      } else if (nextType === 'withdrawal') {
        profitWithdrawn += nextAmt;
      }

      await dbRun(
        'UPDATE investor_transactions SET tx_type = ?, amount = ?, note = ?, tx_date = ? WHERE id = ?',
        [nextType, nextAmt, nextNote, nextDate, txId]
      );
      await dbRun(
        `UPDATE investors
         SET initial_capital = ?, monthly_savings = ?, invested_amount = ?, total_profit_earned = ?, profit_withdrawn = ?
         WHERE id = ?`,
        [
          Math.max(0, initCap),
          Math.max(0, sav),
          Math.max(0, totalInv),
          Math.max(0, profitEarned),
          Math.max(0, profitWithdrawn),
          inv.id,
        ]
      );

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'EDIT_INVESTOR_TX',
        entityType: 'investor',
        entityId: inv.investor_code,
        details: `${inv.full_name} এর লেনদেন সংশোধন (${tx.tx_type}: ৳${oldAmt} → ${nextType}: ৳${nextAmt})।`,
      });

      res.json({ ok: true });
    })
  );

  app.delete(
    '/api/admin/investor-transactions/:txId',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const txId = Number(req.params.txId);
      const tx = await dbGet<{
        id: number;
        investor_id: number;
        tx_type: 'deposit' | 'savings' | 'profit' | 'withdrawal';
        amount: number;
        note: string;
      }>('SELECT * FROM investor_transactions WHERE id = ?', [txId]);
      if (!tx) {
        res.status(404).json({ error: 'লেনদেনের এন্ট্রি পাওয়া যায়নি।' });
        return;
      }
      const inv = await dbGet<{
        id: number;
        investor_code: string;
        full_name: string;
        initial_capital: number;
        monthly_savings: number;
        invested_amount: number;
        total_profit_earned: number;
        profit_withdrawn: number;
      }>('SELECT * FROM investors WHERE id = ?', [tx.investor_id]);
      if (inv) {
        const oldAmt = Number(tx.amount || 0);
        const isOldSavings = tx.tx_type === 'savings' || (tx.tx_type === 'deposit' && (tx.note || '').includes('সঞ্চয়'));
        let initCap = Number(inv.initial_capital || 0);
        let sav = Number(inv.monthly_savings || 0);
        let totalInv = Number(inv.invested_amount || 0);
        let profitEarned = Number(inv.total_profit_earned || 0);
        let profitWithdrawn = Number(inv.profit_withdrawn || 0);

        if (tx.tx_type === 'deposit') {
          totalInv -= oldAmt;
          if (isOldSavings) sav -= oldAmt;
          else initCap -= oldAmt;
        } else if (tx.tx_type === 'savings') {
          totalInv -= oldAmt;
          sav -= oldAmt;
        } else if (tx.tx_type === 'profit') {
          profitEarned -= oldAmt;
        } else if (tx.tx_type === 'withdrawal') {
          profitWithdrawn -= oldAmt;
        }

        await dbRun(
          `UPDATE investors
           SET initial_capital = ?, monthly_savings = ?, invested_amount = ?, total_profit_earned = ?, profit_withdrawn = ?
           WHERE id = ?`,
          [
            Math.max(0, initCap),
            Math.max(0, sav),
            Math.max(0, totalInv),
            Math.max(0, profitEarned),
            Math.max(0, profitWithdrawn),
            inv.id,
          ]
        );

        await logAudit({
          actorEmail: req.auth!.email || req.auth!.username,
          actorName: req.auth!.fullName,
          actorRole: req.auth!.role,
          action: 'DELETE_INVESTOR_TX',
          entityType: 'investor',
          entityId: inv.investor_code,
          details: `${inv.full_name} এর ভুল লেনদেন (${tx.tx_type}: ৳${oldAmt}) বাতিল করা হয়েছে।`,
          beforeObj: tx,
        });
      }
      await dbRun('DELETE FROM investor_transactions WHERE id = ?', [txId]);
      res.json({ ok: true });
    })
  );

  // Admin: Bulk Import Parsed Bijoy/PDF/CSV Ledger Rows
  app.post(
    '/api/admin/import-ledger',
    requireAuth(['superadmin', 'admin', 'staff']),
    wrap(async (req: AuthedRequest, res) => {
      const { rows } = req.body as {
        rows: Array<{
          memberNo?: string;
          name: string;
          phone?: string;
          address?: string;
          principalAmount?: number;
          totalPayable?: number;
          paidAmount?: number;
          totalInstallments?: number;
          paidInstallments?: number;
          frequency?: string;
        }>;
      };

      if (!Array.isArray(rows) || rows.length === 0) {
        res.status(400).json({ error: 'ইম্পোর্ট করার জন্য কোনো ডেটা পাওয়া যায়নি।' });
        return;
      }

      let importedMembers = 0;
      let importedLoans = 0;
      const today = new Date().toISOString().slice(0, 10);

      for (const row of rows) {
        if (!row.name || !row.name.trim()) continue;
        const memberNo = row.memberNo?.trim() ? row.memberNo.trim().toUpperCase() : await generateMemberNo();
        let memberRow = await dbGet<{ id: number }>('SELECT id FROM members WHERE UPPER(member_no) = UPPER(?)', [
          memberNo,
        ]);

        if (!memberRow) {
          const id = await dbInsert(
            `INSERT INTO members (member_no, name, phone, address, status, joined_at, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              memberNo,
              row.name.trim(),
              isValidBdPhone(row.phone) ? normalizeBdPhone(row.phone) : '',
              row.address?.trim() || '',
              'active',
              today,
              `import:${req.auth!.email || req.auth!.username}`,
            ]
          );
          memberRow = { id };
          importedMembers++;
        }

        const principal = Number(row.principalAmount || 0);
        if (principal > 0) {
          const totalPayable = Number(row.totalPayable || Math.round(principal * 1.2));
          const paidAmount = Number(row.paidAmount || 0);
          const totalInst = Math.max(1, Number(row.totalInstallments || 12));
          const freq = row.frequency || 'monthly';
          const freqDays = freq === 'daily' ? 1 : freq === 'monthly' ? 30 : 7;
          const paidInst = Math.min(totalInst, Number(row.paidInstallments || 0));
          const instAmount = Math.ceil(totalPayable / totalInst);
          const status = paidAmount >= totalPayable ? 'closed' : 'active';
          const loanCode = await generateLoanCode();

          await dbRun(
            `INSERT INTO loans (
               member_id, loan_code, principal_amount, interest_rate, total_payable, installment_amount,
               total_installments, paid_installments, paid_amount, frequency, start_date, next_due_date, status, purpose
             ) VALUES (?, ?, ?, 20, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'পিডিএফ/বিজয় হিসাব থেকে ইম্পোর্ট')`,
            [
              memberRow.id,
              loanCode,
              principal,
              totalPayable,
              instAmount,
              totalInst,
              paidInst,
              paidAmount,
              freq,
              today,
              addDays(today, freqDays),
              status,
            ]
          );
          importedLoans++;
        }
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'BULK_IMPORT_LEDGER',
        entityType: 'ledger',
        entityId: 'PDF-BIJOY-IMPORT',
        details: `${importedMembers} জন সদস্য ও ${importedLoans}টি ঋণ হিসাব বিজয়/পিডিএফ লেজার থেকে ইম্পোর্ট করা হয়েছে।`,
      });

      res.status(201).json({ importedMembers, importedLoans });
    })
  );

  // Audit Logs (Superadmin & hidden test accounts strictly hidden from Admin/Staff/Viewer & Admin Preview)
  app.get(
    '/api/admin/audit-logs',
    requireAuth(['superadmin', 'admin', 'staff', 'viewer']),
    wrap(async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Vary', 'Authorization');
      const requestedLimit = Number(req.query.limit || 500);
      const limit = Math.min(5000, Math.max(1, Number.isFinite(requestedLimit) ? requestedLimit : 500));
      const isSuper = req.auth!.role === 'superadmin' && !req.auth!.isPreview;
      if (isSuper) {
        const logs = await dbAll('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?', [limit]);
        res.json(logs);
        return;
      }

      // Collect all superadmin / preview / hidden account identifiers so none can ever leak
      const hiddenIdentifiers = new Set<string>([
        SUPERADMIN_EMAIL.toLowerCase(),
        'burhanuddinrony',
        'admin-preview@surjodoy.local',
        'admin_preview',
        'admin_check',
        'admin_check@internal.surjodoy.local',
      ]);
      const hiddenNames = new Set<string>([
        'বোরহান উদ্দিন রনি',
        'বুরহানুদ্দিন রনি',
        'বোরহানুদ্দিন রনি',
        'অ্যাডমিন প্রিভিউ',
        'এডমিন প্রিভিউ',
        'অ্যাডমিন টেস্ট ভিউ',
      ]);

      try {
        const hiddenUsers = await dbAll<{
          email: string | null;
          username: string | null;
          full_name: string | null;
        }>(
          `SELECT email, username, full_name FROM users
           WHERE LOWER(TRIM(COALESCE(role, ''))) = 'superadmin'
              OR LOWER(TRIM(COALESCE(email, ''))) = LOWER(?)
              OR COALESCE(is_hidden, 0) = 1`,
          [SUPERADMIN_EMAIL]
        );
        for (const u of hiddenUsers) {
          if (u.email?.trim()) hiddenIdentifiers.add(u.email.trim().toLowerCase());
          if (u.username?.trim()) hiddenIdentifiers.add(u.username.trim().toLowerCase());
          if (u.full_name?.trim()) hiddenNames.add(u.full_name.trim().toLowerCase());
        }
      } catch {
        // Fallback if schema migration hasn't run yet on a cold instance
        try {
          const superUsers = await dbAll<{
            email: string | null;
            username: string | null;
            full_name: string | null;
          }>(
            `SELECT email, username, full_name FROM users
             WHERE LOWER(TRIM(COALESCE(role, ''))) = 'superadmin'
                OR LOWER(TRIM(COALESCE(email, ''))) = LOWER(?)`,
            [SUPERADMIN_EMAIL]
          );
          for (const u of superUsers) {
            if (u.email?.trim()) hiddenIdentifiers.add(u.email.trim().toLowerCase());
            if (u.username?.trim()) hiddenIdentifiers.add(u.username.trim().toLowerCase());
            if (u.full_name?.trim()) hiddenNames.add(u.full_name.trim().toLowerCase());
          }
        } catch {
          // Keep static fallback identifiers above
        }
      }

      const rawLogs = await dbAll<{
        id: number;
        actor_email?: string | null;
        actor_name?: string | null;
        actor_role?: string | null;
        [key: string]: unknown;
      }>(
        `SELECT * FROM audit_logs
         WHERE LOWER(TRIM(COALESCE(actor_role, ''))) != 'superadmin'
           AND LOWER(TRIM(COALESCE(actor_email, ''))) != LOWER(?)
           AND LOWER(TRIM(COALESCE(actor_email, ''))) != 'admin-preview@surjodoy.local'
         ORDER BY id DESC LIMIT ?`,
        [SUPERADMIN_EMAIL, Math.min(5000, limit + 500)]
      );

      const filteredLogs = rawLogs
        .filter((row) => {
          const role = String(row.actor_role || '').trim().toLowerCase();
          const email = String(row.actor_email || '').trim().toLowerCase();
          const name = String(row.actor_name || '').trim().toLowerCase();
          if (role === 'superadmin') return false;
          if (email && (hiddenIdentifiers.has(email) || email.includes('admin-preview') || email.includes('admin_preview'))) {
            return false;
          }
          if (name && (hiddenNames.has(name) || name.includes('প্রিভিউ'))) return false;
          return true;
        })
        .slice(0, limit);

      res.json(filteredLogs);
    })
  );

  // Superadmin-only: 1-Click Admin Preview Token (behaves identically to real Admin on all server routes)
  app.post(
    '/api/admin/superadmin/preview-admin',
    requireAuth(['superadmin']),
    wrap(async (req: AuthedRequest, res) => {
      if (req.auth!.isPreview) {
        res.status(403).json({ error: 'ইতিমধ্যেই প্রিভিউ মোডে আছেন।' });
        return;
      }
      const token = signToken(
        {
          userId: req.auth!.userId,
          email: 'admin-preview@surjodoy.local',
          username: 'admin_preview',
          role: 'admin',
          fullName: 'অ্যাডমিন প্রিভিউ',
          isPreview: true,
          realRole: 'superadmin',
        },
        1000 * 60 * 60 * 2
      );
      res.json({
        token,
        user: {
          id: req.auth!.userId,
          email: 'admin-preview@surjodoy.local',
          username: 'admin_preview',
          phone: '',
          role: 'admin',
          fullName: 'অ্যাডমিন প্রিভিউ',
          photoUrl: '',
          permissions: {},
          isPreview: true,
        },
      });
    })
  );

  // Superadmin-only: Create or Reset Hidden Standalone Admin-Level Test Account (invisible to all other admins)
  app.post(
    '/api/admin/superadmin/shadow-admin',
    requireAuth(['superadmin']),
    wrap(async (req: AuthedRequest, res) => {
      if (req.auth!.isPreview) {
        res.status(403).json({ error: 'প্রিভিউ মোড থেকে এই কাজ করা যাবে না।' });
        return;
      }
      const username = 'admin_check';
      const email = 'admin_check@internal.surjodoy.local';
      const rawPassword = `CHK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const hashed = hashPassword(rawPassword);

      const existing = await dbGet<{ id: number }>(
        'SELECT id FROM users WHERE LOWER(COALESCE(username, \'\')) = LOWER(?) LIMIT 1',
        [username]
      );
      if (existing) {
        await dbRun(
          'UPDATE users SET password_hash = ?, role = ?, is_active = 1, is_hidden = 1, failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
          [hashed, 'admin', existing.id]
        );
        invalidateAuthUserCache(existing.id);
      } else {
        await dbInsert(
          `INSERT INTO users (email, username, phone, password_hash, full_name, role, permissions_json, is_active, is_hidden, failed_login_attempts, locked_until)
           VALUES (?, ?, NULL, ?, 'অ্যাডমিন টেস্ট ভিউ', 'admin', '{}', 1, 1, 0, NULL)`,
          [email, username, hashed]
        );
      }

      res.json({
        identifier: username,
        email,
        password: rawPassword,
        note: 'এই অ্যাকাউন্টটি অন্য কোনো অ্যাডমিন, স্টাফ বা ভিউয়ার তালিকা বা অডিট লগে দেখতে পারবে না।',
      });
    })
  );

  // Manage Team Users & Role Permissions (Admins cannot see superadmin or hidden accounts)
  app.get(
    '/api/admin/users',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const isSuper = req.auth!.role === 'superadmin' && !req.auth!.isPreview;
      const users = isSuper
        ? await dbAll(
            `SELECT id, email, username, phone, full_name, role, photo_url, permissions_json, is_active, is_hidden,
                    CASE WHEN password_hash IS NOT NULL AND password_hash != '' THEN 1 ELSE 0 END AS has_password,
                    pin_issued_at, pin_issued_by, created_at
             FROM users
             ORDER BY id ASC`
          )
        : await dbAll(
            `SELECT id, email, username, phone, full_name, role, photo_url, permissions_json, is_active,
                    CASE WHEN password_hash IS NOT NULL AND password_hash != '' THEN 1 ELSE 0 END AS has_password,
                    pin_issued_at, pin_issued_by, created_at
             FROM users
             WHERE LOWER(COALESCE(role, '')) != 'superadmin'
               AND LOWER(COALESCE(email, '')) != LOWER(?)
               AND COALESCE(is_hidden, 0) = 0
             ORDER BY id ASC`,
            [SUPERADMIN_EMAIL]
          );
      res.json(users);
    })
  );

  // One-click View-Only mode for other team accounts (never touches self, superadmin, hidden, members, or investors)
  app.post(
    '/api/admin/users/set-others-view-only',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const targets = await dbAll<{ id: number; full_name: string; role: string }>(
        `SELECT id, full_name, role
         FROM users
         WHERE id != ?
           AND LOWER(COALESCE(role, '')) IN ('admin', 'staff')
           AND LOWER(COALESCE(email, '')) != LOWER(?)
           AND COALESCE(is_hidden, 0) = 0`,
        [req.auth!.userId, SUPERADMIN_EMAIL]
      );

      if (targets.length === 0) {
        res.json({ ok: true, updatedCount: 0 });
        return;
      }

      await dbRun(
        `UPDATE users
         SET role = 'viewer'
         WHERE id != ?
           AND LOWER(COALESCE(role, '')) IN ('admin', 'staff')
           AND LOWER(COALESCE(email, '')) != LOWER(?)
           AND COALESCE(is_hidden, 0) = 0`,
        [req.auth!.userId, SUPERADMIN_EMAIL]
      );

      for (const t of targets) {
        invalidateAuthUserCache(Number(t.id));
      }

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'BULK_SET_VIEW_ONLY',
        entityType: 'user',
        entityId: 'team',
        details: `অন্যান্য ${targets.length} জন টিম সদস্য/উদ্যোক্তার অ্যাক্সেস ভিউ-অনলি (viewer) করা হয়েছে।`,
      });

      res.json({ ok: true, updatedCount: targets.length });
    })
  );

  app.post(
    '/api/admin/users',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const { fullName, email, username, phone, password, role, permissions } = req.body as {
        fullName: string;
        email?: string;
        username?: string;
        phone?: string;
        password: string;
        role: 'superadmin' | 'admin' | 'staff' | 'viewer' | 'investor';
        permissions?: Record<string, boolean>;
      };

      if (!fullName?.trim() || (!email?.trim() && !username?.trim()) || !password || password.length < 6) {
        res.status(400).json({ error: 'নাম, ইমেইল বা ইউজারনেম এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।' });
        return;
      }

      const requestedRole = role || 'staff';
      if (req.auth!.role !== 'superadmin' && requestedRole === 'superadmin') {
        res.status(403).json({ error: 'এই রোল নির্ধারণের অনুমতি নেই।' });
        return;
      }

      const hashed = hashPassword(password);
      const issuedAt = new Date().toISOString();
      const issuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      try {
        const userId = await dbInsert(
          `INSERT INTO users (email, username, phone, password_hash, full_name, role, permissions_json, is_active, pin_issued_at, pin_issued_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          [
            email?.trim() || null,
            username?.trim()?.toLowerCase() || null,
            phone?.trim() || null,
            hashed,
            fullName.trim(),
            requestedRole,
            JSON.stringify(permissions || {}),
            issuedAt,
            issuedBy,
          ]
        );

        await logAudit({
          actorEmail: req.auth!.email || req.auth!.username,
          actorName: req.auth!.fullName,
          actorRole: req.auth!.role,
          action: 'CREATE_USER',
          entityType: 'user',
          entityId: String(userId),
          details: `নতুন ${requestedRole} অ্যাকাউন্ট (${fullName.trim()} / ${email || username}) তৈরি করা হয়েছে।`,
        });

        res.status(201).json({ id: userId });
      } catch {
        res.status(409).json({ error: 'এই ইমেইল বা ইউজারনেম ইতিমধ্যেই বিদ্যমান।' });
      }
    })
  );

  app.patch(
    '/api/admin/users/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const targetId = Number(req.params.id);
      const { role, isActive, permissions, fullName, password } = req.body as {
        role?: string;
        isActive?: number;
        permissions?: Record<string, boolean>;
        fullName?: string;
        password?: string;
      };

      const target = await dbGet<{
        id: number;
        email: string | null;
        full_name: string;
        role: string;
        is_active: number;
        is_hidden?: number;
        permissions_json: string;
      }>('SELECT id, email, full_name, role, is_active, is_hidden, permissions_json FROM users WHERE id = ?', [targetId]);

      if (!target) {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }
      if (
        (target.role === 'superadmin' ||
          target.email?.toLowerCase() === SUPERADMIN_EMAIL ||
          Number(target.is_hidden || 0) === 1) &&
        req.auth!.role !== 'superadmin'
      ) {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }
      if (role === 'superadmin' && req.auth!.role !== 'superadmin') {
        res.status(403).json({ error: 'এই রোল নির্ধারণের অনুমতি নেই।' });
        return;
      }
      if (target.email?.toLowerCase() === SUPERADMIN_EMAIL && ((role && role !== 'superadmin') || isActive === 0)) {
        res.status(400).json({ error: 'মূল অ্যাকাউন্টের রোল বা সক্রিয় অবস্থা পরিবর্তন করা যাবে না।' });
        return;
      }

      if (password !== undefined && password.trim().length > 0 && password.trim().length < 6) {
        res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
        return;
      }

      const nextName = fullName?.trim() || target.full_name;
      if (password && password.trim().length >= 6) {
        const issuedAt = new Date().toISOString();
        const issuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
        const nextRole = role || target.role;
        const storeVault =
          (nextRole === 'member' || nextRole === 'investor') &&
          Number(target.is_hidden || 0) === 0 &&
          target.email?.toLowerCase() !== SUPERADMIN_EMAIL;
        await dbRun(
          'UPDATE users SET full_name = ?, role = ?, is_active = ?, permissions_json = ?, password_hash = ?, failed_login_attempts = 0, locked_until = NULL, pin_issued_at = ?, pin_issued_by = ?, issued_cred_enc = ? WHERE id = ?',
          [
            nextName,
            nextRole,
            isActive !== undefined ? isActive : target.is_active,
            permissions ? JSON.stringify(permissions) : target.permissions_json || '{}',
            hashPassword(password.trim()),
            issuedAt,
            issuedBy,
            storeVault ? encryptIssuedCredential(password.trim()) : null,
            targetId,
          ]
        );
      } else {
        await dbRun('UPDATE users SET full_name = ?, role = ?, is_active = ?, permissions_json = ? WHERE id = ?', [
          nextName,
          role || target.role,
          isActive !== undefined ? isActive : target.is_active,
          permissions ? JSON.stringify(permissions) : target.permissions_json || '{}',
          targetId,
        ]);
      }
      invalidateAuthUserCache(targetId);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'UPDATE_USER_ACCESS',
        entityType: 'user',
        entityId: String(targetId),
        details: `${nextName} এর এক্সেস রোল (${target.role} → ${role || target.role})${password ? ' ও পাসওয়ার্ড' : ''} হালনাগাদ করা হয়েছে।`,
      });

      res.json({ ok: true });
    })
  );

  app.delete(
    '/api/admin/users/:id',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const targetId = Number(req.params.id);
      if (targetId === req.auth!.userId) {
        res.status(400).json({ error: 'নিজের চলমান অ্যাকাউন্ট মুছে ফেলা যাবে না।' });
        return;
      }

      const target = await dbGet<{
        id: number;
        email: string | null;
        full_name: string;
        role: string;
        is_hidden?: number;
      }>('SELECT id, email, full_name, role, is_hidden FROM users WHERE id = ?', [targetId]);

      if (!target) {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }
      if (Number(target.is_hidden || 0) === 1 && req.auth!.role !== 'superadmin') {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }
      if (target.role === 'superadmin' || target.email?.toLowerCase() === SUPERADMIN_EMAIL) {
        if (req.auth!.role !== 'superadmin') {
          res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        } else {
          res.status(400).json({ error: 'সিস্টেমের মূল অ্যাকাউন্ট মুছে ফেলা যাবে না।' });
        }
        return;
      }

      await dbRun('UPDATE investors SET user_id = NULL WHERE user_id = ?', [targetId]);
      await dbRun('DELETE FROM users WHERE id = ?', [targetId]);
      invalidateAuthUserCache(targetId);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'DELETE_USER',
        entityType: 'user',
        entityId: String(targetId),
        details: `${target.full_name} (${target.email || target.role}) এর অ্যাক্সেস বাদ দেওয়া হয়েছে।`,
      });

      res.json({ ok: true });
    })
  );

  // Generate or Reset One-Time Auto-Password for Non-Superadmin Team Users
  app.post(
    '/api/admin/users/:id/reset-password',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req: AuthedRequest, res) => {
      const targetId = Number(req.params.id);
      const { customPassword } = req.body as { customPassword?: string };

      const target = await dbGet<{
        id: number;
        email: string | null;
        username: string | null;
        phone: string | null;
        full_name: string;
        role: string;
        is_hidden?: number;
      }>('SELECT id, email, username, phone, full_name, role, is_hidden FROM users WHERE id = ?', [targetId]);

      if (!target) {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }
      if (Number(target.is_hidden || 0) === 1 && req.auth!.role !== 'superadmin') {
        res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        return;
      }

      if (target.role === 'superadmin' || target.email?.toLowerCase() === SUPERADMIN_EMAIL) {
        if (req.auth!.role !== 'superadmin') {
          res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
        } else {
          res.status(400).json({ error: 'মূল সিস্টেম অ্যাকাউন্টের অটো-পাস রিসেট প্রযোজ্য নয়।' });
        }
        return;
      }

      const nextPass =
        customPassword && customPassword.trim().length >= 6
          ? customPassword.trim()
          : `SRJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const issuedAt = new Date().toISOString();
      const issuedBy = isSuperActor(req.auth) ? 'প্রকল্প অফিস' : req.auth!.fullName;
      const storeVault =
        (target.role === 'member' || target.role === 'investor') &&
        Number(target.is_hidden || 0) === 0 &&
        target.email?.toLowerCase() !== SUPERADMIN_EMAIL;
      await dbRun(
        'UPDATE users SET password_hash = ?, is_active = 1, failed_login_attempts = 0, locked_until = NULL, pin_issued_at = ?, pin_issued_by = ?, issued_cred_enc = ? WHERE id = ?',
        [hashPassword(nextPass), issuedAt, issuedBy, storeVault ? encryptIssuedCredential(nextPass) : null, target.id]
      );
      invalidateAuthUserCache(target.id);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'RESET_USER_PASSWORD',
        entityType: 'user',
        entityId: String(target.id),
        details: `${target.full_name} (${target.email || target.username || target.role}) এর জন্য নতুন অটো-পাসওয়ার্ড তৈরি করা হয়েছে।`,
      });

      res.json({
        ok: true,
        fullName: target.full_name,
        identifier: target.email || target.username || target.phone || '',
        phone: target.phone || '',
        generatedPassword: nextPass,
        pinIssuedAt: issuedAt,
        pinIssuedBy: issuedBy,
      });
    })
  );

  // IT & Read-Only SQL Console (Restricted to superadmin role)
  app.post(
    '/api/superadmin/sql',
    requireAuth(['superadmin']),
    wrap(async (req: AuthedRequest, res) => {
      const { query } = req.body as { query?: string };
      if (!query || !query.trim()) {
        res.status(400).json({ error: 'এসকিউএল (SQL) কোয়েরি লিখুন।' });
        return;
      }

      const cleaned = query.trim().replace(/;+$/, '');
      if (cleaned.includes(';')) {
        res.status(400).json({ error: 'নিরাপত্তার জন্য একবারে একটি মাত্র সিলেক্ট কোয়েরি চালানো যাবে।' });
        return;
      }
      const upper = cleaned.toUpperCase();
      const allowedStart = IS_POSTGRES
        ? upper.startsWith('SELECT') || upper.startsWith('WITH') || upper.startsWith('EXPLAIN')
        : upper.startsWith('SELECT') || upper.startsWith('WITH') || upper.startsWith('PRAGMA') || upper.startsWith('EXPLAIN');
      const forbiddenKeywords = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|DETACH|VACUUM|REINDEX|TRUNCATE|GRANT|REVOKE)\b/i;

      if (!allowedStart || forbiddenKeywords.test(cleaned)) {
        res.status(403).json({ error: 'এসকিউএল কনসোলে শুধুমাত্র রিড-অনলি (SELECT / WITH / EXPLAIN) কোয়েরি অনুমোদিত।' });
        return;
      }

      try {
        const rows = await runReadOnlySql(cleaned);
        await logAudit({
          actorEmail: req.auth!.email || req.auth!.username,
          actorName: req.auth!.fullName,
          actorRole: req.auth!.role,
          action: 'SQL_CONSOLE_QUERY',
          entityType: 'database',
          entityId: IS_POSTGRES ? 'POSTGRES' : 'SQLITE',
          details: `প্রধান অ্যাডমিন এসকিউএল কনসোলে কোয়েরি চালিয়েছেন (${rows.length}টি সারি)।`,
        });

        res.json({ rows: rows.slice(0, 200), totalRows: rows.length });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'SQL execution error' });
      }
    })
  );

  // Full Database Schema + Supabase Migration DDL + JSON Backup
  app.get(
    '/api/superadmin/it-info',
    requireAuth(['superadmin']),
    wrap(async (_req, res) => {
      const tables = await getDbTablesInfo();

      const supabaseDdl = `-- সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — PostgreSQL / Supabase Migration DDL
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT UNIQUE,
  username TEXT UNIQUE,
  phone TEXT,
  password_hash TEXT,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer',
  photo_url TEXT DEFAULT '',
  permissions_json TEXT DEFAULT '{}',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS members (
  id BIGSERIAL PRIMARY KEY,
  member_no TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  father_or_husband TEXT DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  nid TEXT DEFAULT '',
  nid_doc_url TEXT DEFAULT '',
  address TEXT DEFAULT '',
  occupation TEXT DEFAULT '',
  photo_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  joined_at TEXT NOT NULL,
  created_by TEXT DEFAULT 'system'
);

CREATE TABLE IF NOT EXISTS loans (
  id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  loan_code TEXT UNIQUE NOT NULL,
  principal_amount DOUBLE PRECISION NOT NULL,
  interest_rate DOUBLE PRECISION NOT NULL DEFAULT 20,
  total_payable DOUBLE PRECISION NOT NULL,
  installment_amount DOUBLE PRECISION NOT NULL,
  total_installments INTEGER NOT NULL,
  paid_installments INTEGER NOT NULL DEFAULT 0,
  paid_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  rebate_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  frequency TEXT NOT NULL DEFAULT 'monthly',
  start_date TEXT NOT NULL,
  next_due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  purpose TEXT DEFAULT '',
  guarantor_name TEXT DEFAULT '',
  guarantor_phone TEXT DEFAULT '',
  guarantor_nid TEXT DEFAULT '',
  guarantor_relation TEXT DEFAULT '',
  document_url TEXT DEFAULT '',
  operator_name TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS installments (
  id BIGSERIAL PRIMARY KEY,
  loan_id BIGINT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  member_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  installment_no INTEGER NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  paid_at TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  trx_id TEXT DEFAULT '',
  collected_by TEXT NOT NULL,
  receipt_no TEXT UNIQUE NOT NULL,
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS payment_requests (
  id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  loan_id BIGINT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  amount DOUBLE PRECISION NOT NULL,
  method TEXT NOT NULL,
  sender_phone TEXT NOT NULL,
  trx_id TEXT NOT NULL,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT DEFAULT '',
  reviewed_at TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS investors (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  investor_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  father_name TEXT DEFAULT '',
  nid TEXT DEFAULT '',
  username TEXT UNIQUE NOT NULL,
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  photo_url TEXT DEFAULT '',
  initial_capital DOUBLE PRECISION NOT NULL DEFAULT 0,
  monthly_savings DOUBLE PRECISION NOT NULL DEFAULT 0,
  invested_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  share_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_profit_earned DOUBLE PRECISION NOT NULL DEFAULT 0,
  profit_withdrawn DOUBLE PRECISION NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS investor_transactions (
  id BIGSERIAL PRIMARY KEY,
  investor_id BIGINT NOT NULL REFERENCES investors(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  note TEXT DEFAULT '',
  tx_date TEXT NOT NULL,
  recorded_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS other_ledger (
  id BIGSERIAL PRIMARY KEY,
  entry_type TEXT NOT NULL,
  serial_no INTEGER NOT NULL DEFAULT 0,
  entry_month TEXT DEFAULT '',
  description TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_email TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT DEFAULT '',
  details TEXT NOT NULL,
  before_json TEXT DEFAULT '',
  after_json TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notifications (
  id BIGSERIAL PRIMARY KEY,
  member_id BIGINT,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  recipient_phone TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS founder_monthly_savings (
  id BIGSERIAL PRIMARY KEY,
  month_label TEXT UNIQUE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  faysal DOUBLE PRECISION NOT NULL DEFAULT 0,
  noman DOUBLE PRECISION NOT NULL DEFAULT 0,
  tajul DOUBLE PRECISION NOT NULL DEFAULT 0,
  ikbal DOUBLE PRECISION NOT NULL DEFAULT 0,
  mikail DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT DEFAULT 'system',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS month_locks (
  ym TEXT PRIMARY KEY,
  is_locked INTEGER NOT NULL DEFAULT 1,
  locked_by TEXT DEFAULT '',
  locked_at TEXT DEFAULT '',
  unlocked_by TEXT DEFAULT '',
  unlocked_at TEXT DEFAULT '',
  note TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS profit_distributions (
  id BIGSERIAL PRIMARY KEY,
  period_label TEXT NOT NULL,
  total_pool DOUBLE PRECISION NOT NULL,
  breakdown_json TEXT NOT NULL,
  note TEXT DEFAULT '',
  distributed_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);`;

      res.json({
        tables,
        supabaseUrl: process.env.VITE_SUPABASE_URL || '',
        supabaseDdl,
        nodeVersion: process.version,
        dbPath: DB_PATH,
        dbEngine: IS_POSTGRES ? 'postgres' : 'sqlite',
        isVercel: IS_VERCEL,
        postgresSourceVar: POSTGRES_SOURCE_VAR || null,
        postgresHost: POSTGRES_HOST || null,
        postgresConfigValid: POSTGRES_CONFIG_VALID,
        postgresConfigReason: POSTGRES_CONFIG_REASON || null,
      });
    })
  );

  app.get(
    '/api/superadmin/backup',
    requireAuth(['superadmin']),
    wrap(async (_req, res) => {
      const [
        members,
        loans,
        installments,
        investors,
        investorTransactions,
        otherLedger,
        founderMonthlySavings,
        paymentRequests,
        auditLogs,
        siteSettings,
        monthLocks,
        profitDistributions,
      ] = await Promise.all([
        dbAll('SELECT * FROM members'),
        dbAll('SELECT * FROM loans'),
        dbAll('SELECT * FROM installments'),
        dbAll('SELECT * FROM investors'),
        dbAll('SELECT * FROM investor_transactions'),
        dbAll('SELECT * FROM other_ledger'),
        dbAll('SELECT * FROM founder_monthly_savings ORDER BY sort_order ASC, id ASC'),
        dbAll('SELECT * FROM payment_requests'),
        dbAll('SELECT * FROM audit_logs'),
        dbAll('SELECT * FROM site_settings'),
        dbAll('SELECT * FROM month_locks ORDER BY ym DESC'),
        dbAll('SELECT * FROM profit_distributions ORDER BY id DESC'),
      ]);

      res.json({
        exportedAt: new Date().toISOString(),
        project: 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প',
        members,
        loans,
        installments,
        investors,
        investorTransactions,
        otherLedger,
        founderMonthlySavings,
        paymentRequests,
        auditLogs,
        siteSettings,
        monthLocks,
        profitDistributions,
      });
    })
  );

  // Admin & Superadmin: Office Business Data Backup (never includes users, password hashes, vaults, or audit logs)
  app.get(
    '/api/admin/office-backup',
    requireAuth(['superadmin', 'admin']),
    wrap(async (req, res) => {
      const [
        members,
        loans,
        installments,
        investors,
        investorTransactions,
        otherLedger,
        founderMonthlySavings,
        paymentRequests,
        monthLocks,
        profitDistributions,
      ] = await Promise.all([
        dbAll('SELECT * FROM members'),
        dbAll('SELECT * FROM loans'),
        dbAll('SELECT * FROM installments'),
        dbAll('SELECT * FROM investors'),
        dbAll('SELECT * FROM investor_transactions'),
        dbAll('SELECT * FROM other_ledger'),
        dbAll('SELECT * FROM founder_monthly_savings ORDER BY sort_order ASC, id ASC'),
        dbAll('SELECT * FROM payment_requests'),
        dbAll('SELECT * FROM month_locks ORDER BY ym DESC'),
        dbAll('SELECT * FROM profit_distributions ORDER BY id DESC'),
      ]);

      await logAudit({
        actorEmail: req.auth!.email || req.auth!.username,
        actorName: req.auth!.fullName,
        actorRole: req.auth!.role,
        action: 'OFFICE_BACKUP_DOWNLOAD',
        entityType: 'backup',
        entityId: 'office-ledger',
        details: `${req.auth!.fullName} অফিস ব্যাকআপ (JSON) ডাউনলোড করেছেন (সদস্য: ${members.length}, ঋণ: ${loans.length}, কিস্তি: ${installments.length})।`,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        exportedAt: new Date().toISOString(),
        project: 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প',
        backupType: 'office-ledger',
        members,
        loans,
        installments,
        investors,
        investorTransactions,
        otherLedger,
        founderMonthlySavings,
        paymentRequests,
        monthLocks,
        profitDistributions,
      });
    })
  );

  // Express JSON error handler (ensures API never falls back to HTML error page or leaks raw DB errors)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', req.method, req.originalUrl, err);
    if (!res.headersSent) {
      const rawMsg = err instanceof Error ? err.message : '';
      const isPoolExhausted = /EMAXCONNSESSION|MaxClientsInSessionMode|max clients reached|remaining connection slots/i.test(
        rawMsg
      );
      const isLoginRoute = req.originalUrl.startsWith('/api/auth/');
      res.status(isPoolExhausted ? 503 : 500).json({
        error: isPoolExhausted
          ? 'ডাটাবেজ সংযোগ সাময়িকভাবে ব্যস্ত। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          : isLoginRoute
            ? 'এই মুহূর্তে লগইন সম্পন্ন করা যায়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।'
            : 'সার্ভারে সাময়িক ত্রুটি ঘটেছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
    }
  });

  return app;
}
