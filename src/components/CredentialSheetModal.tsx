import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageCircle,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bijoy';
import { QrCodeImg } from './QrCodeImg';

export interface CredentialSheetRow {
  type: 'member' | 'investor';
  id: number;
  code: string;
  name: string;
  phone: string;
  loginId: string;
  hasPassword: boolean;
  currentPassword: string | null;
  pinIssuedAt: string | null;
  pinIssuedBy: string | null;
  isLocked: boolean;
  managedInTeam?: boolean;
  accountRole?: string | null;
  loanStatus?: 'overdue' | 'active' | 'closed' | 'none';
  activeLoanCount?: number;
  closedLoanCount?: number;
  totalLoanCount?: number;
}

interface CredentialSheetModalProps {
  open: boolean;
  initialTab?: 'members' | 'investors';
  authToken: string | null;
  onClose: () => void;
  onDataChanged?: () => void;
}

type LoanFilterMode = 'all' | 'running' | 'closed' | 'none';

function compareByCode(a: CredentialSheetRow, b: CredentialSheetRow): number {
  const pa = String(a.code || '').trim().match(/^([a-zA-Z_-]*?)(\d+)(.*)$/);
  const pb = String(b.code || '').trim().match(/^([a-zA-Z_-]*?)(\d+)(.*)$/);
  if (pa && pb && pa[1].toLowerCase() === pb[1].toLowerCase()) {
    const diff = Number(pa[2]) - Number(pb[2]);
    if (diff !== 0) return diff;
    return pa[3].localeCompare(pb[3], 'en', { numeric: true });
  }
  const codeCmp = String(a.code || '').localeCompare(String(b.code || ''), 'en', { numeric: true });
  if (codeCmp !== 0) return codeCmp;
  return a.id - b.id;
}

function dedupeAndSortRows(rows: CredentialSheetRow[]): CredentialSheetRow[] {
  const seen = new Set<string>();
  const out: CredentialSheetRow[] = [];
  for (const r of rows) {
    const key = `${r.type}:${r.id}:${String(r.code || '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out.sort(compareByCode);
}

function isRunningLoanStatus(status?: CredentialSheetRow['loanStatus']): boolean {
  return status === 'active' || status === 'overdue';
}

function getLoanStatusLabel(r: CredentialSheetRow): string {
  if (r.type !== 'member') return 'উদ্যোক্তা';
  if (r.loanStatus === 'overdue') return 'চলমান কিস্তি (বকেয়া)';
  if (r.loanStatus === 'active') return 'চলমান কিস্তি';
  if (r.loanStatus === 'closed') return 'পরিশোধিত (সম্পন্ন)';
  return 'ঋণ নেই';
}

function buildWaLink(phone: string, text: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  const bdPhone = digits.startsWith('88') ? digits : digits ? `88${digits}` : '';
  return `https://wa.me/${bdPhone}?text=${encodeURIComponent(text)}`;
}

function sanitizeCsvCell(val: string): string {
  const raw = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function CredentialSheetModal({
  open,
  initialTab = 'members',
  authToken,
  onClose,
  onDataChanged,
}: CredentialSheetModalProps) {
  const [tab, setTab] = useState<'members' | 'investors'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [members, setMembers] = useState<CredentialSheetRow[]>([]);
  const [investors, setInvestors] = useState<CredentialSheetRow[]>([]);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'visible' | 'missing'>('all');
  const [loanFilter, setLoanFilter] = useState<LoanFilterMode>('all');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [resettingKey, setResettingKey] = useState('');
  const [unlockingKey, setUnlockingKey] = useState('');
  const [printMode, setPrintMode] = useState<'table' | 'slips'>('table');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [confirmBulkAll, setConfirmBulkAll] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  // Toggle dedicated portal print mode so Chrome paginates ALL rows & QR cards without clipping/repeating
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('cred-sheet-print-active');
    return () => {
      document.body.classList.remove('cred-sheet-print-active');
    };
  }, [open]);

  const loadSheet = async () => {
    if (!authToken) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/credential-sheet', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'পাসওয়ার্ড শীট লোড করা যায়নি।');
        return;
      }
      setMembers(Array.isArray(data.members) ? dedupeAndSortRows(data.members) : []);
      setInvestors(Array.isArray(data.investors) ? dedupeAndSortRows(data.investors) : []);
    } catch {
      setError('সার্ভারের সাথে সংযোগ পাওয়া যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setStatusMsg('');
      setRevealedKeys({});
      setRevealAll(false);
      void loadSheet();
    } else {
      // Clear decrypted values from memory when modal closes
      setMembers([]);
      setInvestors([]);
      setRevealedKeys({});
      setRevealAll(false);
      setQuery('');
      setFilterMode('all');
      setLoanFilter('all');
      setStatusMsg('');
      setError('');
      setBulkProgress(null);
      setConfirmBulkAll(false);
      setPrintMode('table');
    }
  }, [open, authToken]);

  useEffect(() => {
    if (!open) return;
    const onAfterPrint = () => setPrintMode('table');
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, [open]);

  const activeList = tab === 'members' ? members : investors;

  const loanCounts = useMemo(() => {
    let running = 0;
    let closed = 0;
    let none = 0;
    for (const m of members) {
      if (isRunningLoanStatus(m.loanStatus)) running += 1;
      else if (m.loanStatus === 'closed') closed += 1;
      else none += 1;
    }
    return { all: members.length, running, closed, none };
  }, [members]);

  const stats = useMemo(() => {
    const visible = activeList.filter((r) => Boolean(r.currentPassword)).length;
    const managed = activeList.filter((r) => Boolean(r.managedInTeam)).length;
    const missing = activeList.filter((r) => !r.currentPassword && !r.managedInTeam).length;
    return { total: activeList.length, visible, managed, missing };
  }, [activeList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = activeList.filter((r) => {
      if (tab === 'members' && loanFilter !== 'all') {
        if (loanFilter === 'running' && !isRunningLoanStatus(r.loanStatus)) return false;
        if (loanFilter === 'closed' && r.loanStatus !== 'closed') return false;
        if (loanFilter === 'none' && r.loanStatus !== 'none' && r.loanStatus !== undefined) return false;
      }
      if (filterMode === 'visible' && !r.currentPassword) return false;
      if (filterMode === 'missing' && (r.currentPassword || r.managedInTeam)) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.loginId.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
    return dedupeAndSortRows(list);
  }, [activeList, tab, loanFilter, filterMode, query]);

  const groupedMembers = useMemo(() => {
    if (tab !== 'members') return [];
    if (loanFilter === 'running') {
      return [{ key: 'running', title: 'চলমান কিস্তির গ্রাহক তালিকা', tone: 'emerald' as const, rows: filtered }];
    }
    if (loanFilter === 'closed') {
      return [{ key: 'closed', title: 'পরিশোধিত (সম্পন্ন) গ্রাহক তালিকা', tone: 'slate' as const, rows: filtered }];
    }
    if (loanFilter === 'none') {
      return [{ key: 'none', title: 'ঋণ নেই — সদস্য তালিকা', tone: 'amber' as const, rows: filtered }];
    }
    const runningRows = filtered.filter((r) => isRunningLoanStatus(r.loanStatus));
    const closedRows = filtered.filter((r) => r.loanStatus === 'closed');
    const noneRows = filtered.filter((r) => !isRunningLoanStatus(r.loanStatus) && r.loanStatus !== 'closed');
    const groups: Array<{
      key: string;
      title: string;
      tone: 'emerald' | 'slate' | 'amber';
      rows: CredentialSheetRow[];
    }> = [];
    if (runningRows.length > 0) {
      groups.push({ key: 'running', title: 'চলমান কিস্তির গ্রাহক', tone: 'emerald', rows: runningRows });
    }
    if (closedRows.length > 0) {
      groups.push({ key: 'closed', title: 'পরিশোধিত (সম্পন্ন) গ্রাহক', tone: 'slate', rows: closedRows });
    }
    if (noneRows.length > 0) {
      groups.push({ key: 'none', title: 'ঋণ নেই (নতুন / নিবন্ধিত)', tone: 'amber', rows: noneRows });
    }
    return groups;
  }, [tab, loanFilter, filtered]);

  if (!open || typeof document === 'undefined') return null;

  const rowKey = (r: CredentialSheetRow) => `${r.type}:${r.id}`;

  const printHeading =
    tab === 'investors'
      ? 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — বিনিয়োগকারী / উদ্যোক্তা পাসওয়ার্ড শীট'
      : loanFilter === 'running'
      ? 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — চলমান কিস্তির গ্রাহকদের পিন ও পাসওয়ার্ড শীট'
      : loanFilter === 'closed'
      ? 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — পরিশোধিত (সম্পন্ন) গ্রাহকদের পিন ও পাসওয়ার্ড শীট'
      : loanFilter === 'none'
      ? 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — ঋণবিহীন নিবন্ধিত সদস্য পিন শীট'
      : 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — সকল গ্রাহকের পিন শীট (চলমান ও পরিশোধিত আলাদা)';

  const slipsHeading =
    loanFilter === 'running'
      ? 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — চলমান কিস্তির সদস্য QR ও পিন কার্ড'
      : loanFilter === 'closed'
      ? 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — পরিশোধিত (সম্পন্ন) সদস্য QR ও পিন কার্ড'
      : 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — সদস্য QR ও পিন কার্ড (লেমিনেট শিট)';

  const toggleReveal = (k: string) => {
    setRevealedKeys((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const handleCopy = (r: CredentialSheetRow) => {
    if (!r.currentPassword) return;
    const label = r.type === 'member' ? '৬ সংখ্যার পিন' : 'পাসওয়ার্ড';
    const text = `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — লগইন তথ্য\nনাম: ${r.name}\nলগইন আইডি: ${r.loginId}\n${label}: ${r.currentPassword}\nওয়েবসাইট: https://surjodoy.vercel.app`;
    try {
      navigator.clipboard?.writeText(text);
      const k = rowKey(r);
      setCopiedKey(k);
      window.setTimeout(() => setCopiedKey((prev) => (prev === k ? '' : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleResetSingle = async (r: CredentialSheetRow) => {
    if (!authToken) return;
    const k = rowKey(r);
    setResettingKey(k);
    setError('');
    setStatusMsg('');
    try {
      const url =
        r.type === 'member'
          ? `/api/admin/members/${r.id}/reset-credentials`
          : `/api/admin/investors/${r.id}/reset-credentials`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'নতুন পাসওয়ার্ড তৈরি করা যায়নি।');
        return;
      }
      const newPass = String(data.generatedPassword || data.pin || '');
      const issuedAt = new Date().toISOString();
      const updateList = (list: CredentialSheetRow[]) =>
        list.map((item) =>
          item.id === r.id
            ? {
                ...item,
                hasPassword: true,
                currentPassword: newPass || item.currentPassword,
                pinIssuedAt: data.pinIssuedAt || issuedAt,
                pinIssuedBy: data.pinIssuedBy || item.pinIssuedBy,
                isLocked: false,
              }
            : item
        );
      if (r.type === 'member') setMembers(updateList);
      else setInvestors(updateList);
      setRevealedKeys((prev) => ({ ...prev, [k]: true }));
      setStatusMsg(`${r.name} (${r.code}) এর নতুন পাসওয়ার্ড তৈরি ও শীটে সংরক্ষিত হয়েছে।`);
      onDataChanged?.();
    } catch {
      setError('নতুন পাসওয়ার্ড তৈরি করা যায়নি।');
    } finally {
      setResettingKey('');
    }
  };

  const handleUnlockMember = async (r: CredentialSheetRow) => {
    if (!authToken || r.type !== 'member') return;
    const k = rowKey(r);
    setUnlockingKey(k);
    setError('');
    setStatusMsg('');
    try {
      const res = await fetch(`/api/admin/members/${r.id}/unlock-login`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'অ্যাকাউন্ট আনলক করা যায়নি।');
        return;
      }
      setMembers((prev) => prev.map((item) => (item.id === r.id ? { ...item, isLocked: false } : item)));
      setStatusMsg(`${r.name} (${r.code}) এর লগইন লক খুলে দেওয়া হয়েছে।`);
      onDataChanged?.();
    } catch {
      setError('অ্যাকাউন্ট আনলক করা যায়নি।');
    } finally {
      setUnlockingKey('');
    }
  };

  const handleBulkGenerate = async (mode: 'unvaulted' | 'all') => {
    if (!authToken) return;
    setBulkLoading(true);
    setConfirmBulkAll(false);
    setError('');
    setStatusMsg('');
    try {
      if (tab === 'investors') {
        const res = await fetch('/api/admin/investors/bulk-generate-credentials', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ mode }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || `পাসওয়ার্ড তৈরি করা যায়নি (কোড: ${res.status})।`);
          return;
        }
        const gen = Number(data.generatedCount || 0);
        const skippedConflict = Number(data.skippedConflictCount || 0);
        const skippedNames: string[] = Array.isArray(data.skippedNames) ? data.skippedNames : [];
        const skippedSuffix =
          skippedConflict > 0
            ? ` (${toBanglaDigits(skippedConflict)} জন অ্যাডমিন/টিম অ্যাকাউন্ট হওয়ায় নিরাপদে বাদ রাখা হয়েছে${
                skippedNames.length > 0 ? `: ${skippedNames.join(', ')}` : ''
              } — এদের পাসওয়ার্ড "টিম ও অ্যাক্সেস" থেকে বদলাতে হবে।)`
            : '';
        if (gen > 0) {
          setStatusMsg(
            `সফলভাবে ${toBanglaDigits(gen)} জন বিনিয়োগকারীর পাসওয়ার্ড তৈরি ও শীটে সংরক্ষিত হয়েছে।${skippedSuffix}`
          );
        } else if (skippedConflict > 0) {
          setError(`কোনো নতুন পাসওয়ার্ড তৈরি হয়নি।${skippedSuffix}`);
        } else {
          setStatusMsg('সব বিনিয়োগকারীর পাসওয়ার্ড ইতিমধ্যেই শীটে সংরক্ষিত আছে।');
        }
        await loadSheet();
        onDataChanged?.();
        return;
      }

      // Members: process in safe chunks of 15 so large lists never hit serverless timeouts
      const targetMembers = mode === 'all' ? members : members.filter((m) => !m.currentPassword);
      if (targetMembers.length === 0) {
        setStatusMsg('সব গ্রাহকের ৬ সংখ্যার পিন ইতিমধ্যেই শীটে সংরক্ষিত আছে।');
        return;
      }

      const CHUNK_SIZE = 15;
      let totalGenerated = 0;
      let totalSkipped = 0;
      let totalSharedPhone = 0;
      const skippedNames: string[] = [];
      setBulkProgress({ done: 0, total: targetMembers.length });

      for (let i = 0; i < targetMembers.length; i += CHUNK_SIZE) {
        const chunk = targetMembers.slice(i, i + CHUNK_SIZE);
        const res = await fetch('/api/admin/members/bulk-generate-credentials', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            mode,
            memberIds: chunk.map((m) => m.id),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(
            data.error ||
              `পিন তৈরিতে সমস্যা হয়েছে (কোড: ${res.status})। ইতিমধ্যে ${toBanglaDigits(totalGenerated)} জন সম্পন্ন হয়েছে।`
          );
          await loadSheet();
          onDataChanged?.();
          return;
        }
        totalGenerated += Number(data.generatedCount || 0);
        totalSkipped += Number(data.skippedConflictCount || 0);
        totalSharedPhone += Number(data.sharedPhoneCount || 0);
        if (Array.isArray(data.skippedConflictNames)) {
          skippedNames.push(...data.skippedConflictNames);
        }
        setBulkProgress({
          done: Math.min(i + chunk.length, targetMembers.length),
          total: targetMembers.length,
        });
      }

      const sharedNote =
        totalSharedPhone > 0
          ? ` (${toBanglaDigits(totalSharedPhone)} জনের ফোন নম্বর অন্য অ্যাকাউন্টের সাথে মিলে যাওয়ায় তাদের সদস্য আইডি অনুযায়ী আলাদা পিন তৈরি করা হয়েছে।)`
          : '';
      const skippedNote =
        totalSkipped > 0
          ? ` (${toBanglaDigits(totalSkipped)}টি সংঘাতের কারণে বাদ গেছে${
              skippedNames.length > 0 ? `: ${skippedNames.join(', ')}` : ''
            })`
          : '';
      setStatusMsg(
        `সফলভাবে ${toBanglaDigits(totalGenerated)} জন গ্রাহকের ৬ সংখ্যার পিন তৈরি ও এই শীটে সংরক্ষিত হয়েছে।${sharedNote}${skippedNote}`
      );
      await loadSheet();
      onDataChanged?.();
    } catch {
      setError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setBulkLoading(false);
      setBulkProgress(null);
    }
  };

  const handleDownloadCsv = () => {
    const orderedForCsv =
      tab === 'members'
        ? groupedMembers.flatMap((g) => g.rows)
        : filtered;
    const header = [
      'ক্রম',
      'কিস্তির অবস্থা',
      'কোড',
      'নাম',
      'মোবাইল',
      'লগইন আইডি',
      'বর্তমান পাসওয়ার্ড/পিন',
      'ইস্যুর তারিখ',
      'ইস্যুকারী',
    ];
    const lines = [
      header.map(sanitizeCsvCell).join(','),
      ...orderedForCsv.map((r, idx) =>
        [
          String(idx + 1),
          getLoanStatusLabel(r),
          r.code,
          r.name,
          r.phone,
          r.loginId,
          r.managedInTeam
            ? 'টিম ও অ্যাক্সেস মেনুতে পরিচালিত (নিরাপত্তার জন্য লুকানো)'
            : r.currentPassword || 'সেট করা হয়নি/নতুন দিন',
          r.pinIssuedAt ? new Date(r.pinIssuedAt).toLocaleDateString('bn-BD') : '',
          r.pinIssuedBy || '',
        ]
          .map(sanitizeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = tab === 'members' ? `-${loanFilter}` : '';
    a.download = `surjodoy-password-sheet-${tab}${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    setPrintMode('table');
    setRevealAll(true);
    window.setTimeout(() => {
      window.print();
    }, 200);
  };

  const printableSlips = filtered.filter((r) => Boolean(r.currentPassword));
  const printableSlipGroups = groupedMembers
    .map((g) => ({
      ...g,
      rows: g.rows.filter((r) => Boolean(r.currentPassword)),
    }))
    .filter((g) => g.rows.length > 0);

  const handlePrintSlips = () => {
    if (printableSlips.length === 0) {
      setError('স্লিপ প্রিন্ট করার আগে কমপক্ষে ১ জন গ্রাহকের পিন তৈরি করুন।');
      return;
    }
    setError('');
    setRevealAll(true);
    setPrintMode('slips');
    window.setTimeout(() => {
      window.print();
    }, 550);
  };

  const renderLoanBadge = (r: CredentialSheetRow) => {
    if (r.type !== 'member') return null;
    if (r.loanStatus === 'overdue') {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
          চলমান (বকেয়া)
        </span>
      );
    }
    if (r.loanStatus === 'active') {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-[#0B5D38] border border-emerald-200 whitespace-nowrap">
          চলমান কিস্তি
        </span>
      );
    }
    if (r.loanStatus === 'closed') {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap">
          পরিশোধিত
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        ঋণ নেই
      </span>
    );
  };

  const renderTableSection = (
    rows: CredentialSheetRow[],
    startIndex: number,
    sectionTitle?: string,
    sectionTone: 'emerald' | 'slate' | 'amber' = 'emerald',
    pageBreakBefore = false
  ) => {
    const toneClass =
      sectionTone === 'emerald'
        ? 'bg-emerald-50 border-emerald-300 text-[#0B5D38]'
        : sectionTone === 'amber'
        ? 'bg-amber-50 border-amber-300 text-amber-900'
        : 'bg-slate-100 border-slate-300 text-slate-800';
    return (
      <div className={pageBreakBefore ? 'cred-page-break mt-4 print:mt-0' : ''}>
        {sectionTitle && (
          <div className={`px-4 py-2 border-y font-bold text-xs flex items-center justify-between ${toneClass}`}>
            <span>{sectionTitle}</span>
            <span className="font-mono text-[11px]">মোট: {toBanglaDigits(rows.length)} জন</span>
          </div>
        )}
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0 print:static">
            <tr>
              <th className="px-3 py-2 w-10 text-center">#</th>
              <th className="px-3 py-2">কোড ও নাম</th>
              {tab === 'members' && <th className="px-3 py-2">কিস্তির অবস্থা</th>}
              <th className="px-3 py-2">লগইন আইডি / মোবাইল</th>
              <th className="px-3 py-2">বর্তমান পাসওয়ার্ড / পিন</th>
              <th className="px-3 py-2">সর্বশেষ ইস্যু</th>
              <th className="no-print px-3 py-2 text-right">ব্যবস্থা</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => {
              const k = rowKey(r);
              const isVisible = revealAll || Boolean(revealedKeys[k]);
              const isResetting = resettingKey === k;
              const isUnlocking = unlockingKey === k;
              return (
                <tr key={k} className="hover:bg-slate-50">
                  <td className="px-3 py-2 text-center font-mono text-[11px] text-slate-500">
                    {toBanglaDigits(startIndex + i + 1)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                      <span>{r.name}</span>
                      {r.isLocked && (
                        <span className="no-print inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                          <Lock className="w-2.5 h-2.5" /> লক
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">{r.code}</div>
                  </td>
                  {tab === 'members' && <td className="px-3 py-2">{renderLoanBadge(r)}</td>}
                  <td className="px-3 py-2 font-mono text-slate-700">
                    <div>{r.loginId}</div>
                    {r.phone && <div className="text-[11px] text-slate-500">{r.phone}</div>}
                  </td>
                  <td className="px-3 py-2">
                    {r.managedInTeam ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                        <ShieldCheck className="w-3 h-3" />
                        {r.accountRole === 'admin'
                          ? 'অ্যাডমিন অ্যাকাউন্ট'
                          : r.accountRole === 'staff'
                          ? 'স্টাফ অ্যাকাউন্ট'
                          : r.accountRole === 'viewer'
                          ? 'ভিউয়ার অ্যাকাউন্ট'
                          : 'টিম অ্যাকাউন্ট'}{' '}
                        (সুরক্ষিত)
                      </span>
                    ) : r.currentPassword ? (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-mono text-sm font-bold px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded text-[#0B5D38] select-all tracking-wider">
                          {isVisible ? r.currentPassword : '••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleReveal(k)}
                          className="no-print p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                          aria-label={isVisible ? 'লুকান' : 'দেখুন'}
                        >
                          {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    ) : r.hasPassword ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        পুরোনো (একবার নতুন দিন)
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                        সেট করা হয়নি
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-[11px] text-slate-500">
                    {r.managedInTeam ? (
                      <span className="text-sky-700">টিম মেনুতে পরিচালিত</span>
                    ) : r.pinIssuedAt ? (
                      <>
                        <div>{new Date(r.pinIssuedAt).toLocaleDateString('bn-BD')}</div>
                        {r.pinIssuedBy && <div className="text-[10px]">{r.pinIssuedBy}</div>}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="no-print px-3 py-2 text-right">
                    <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                      {r.managedInTeam ? (
                        <span className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1">
                          &quot;টিম ও অ্যাক্সেস&quot; থেকে বদলান
                        </span>
                      ) : (
                        <>
                          {r.type === 'member' && r.isLocked && (
                            <button
                              type="button"
                              disabled={isUnlocking}
                              onClick={() => handleUnlockMember(r)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-red-50 border border-red-300 text-red-700 hover:bg-red-100 rounded-lg disabled:opacity-60"
                            >
                              <Unlock className="w-3 h-3" />
                              {isUnlocking ? 'খুলছে...' : 'লক খুলুন'}
                            </button>
                          )}
                          {r.currentPassword && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopy(r)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg"
                              >
                                {copiedKey === k ? (
                                  <Check className="w-3 h-3 text-[#0B5D38]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedKey === k ? 'কপি হয়েছে' : 'কপি'}
                              </button>
                              {r.phone ? (
                                <a
                                  href={buildWaLink(
                                    r.phone,
                                    `আসসালামু আলাইকুম ${r.name}।\nসূর্যোদয় ক্ষুদ্রঋণ প্রকল্পে আপনার লগইন তথ্য:\nআইডি: ${r.loginId}\n${r.type === 'member' ? '৬ সংখ্যার পিন' : 'পাসওয়ার্ড'}: ${r.currentPassword}\nলগইন: https://surjodoy.vercel.app`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-50 border border-emerald-300 text-[#0B5D38] hover:bg-emerald-100 rounded-lg"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  WhatsApp
                                </a>
                              ) : (
                                <span
                                  title="মোবাইল নম্বর যুক্ত নেই"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-100 border border-slate-200 text-slate-400 rounded-lg cursor-not-allowed"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  WhatsApp
                                </span>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isResetting}
                            onClick={() => handleResetSingle(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#0B5D38] hover:bg-[#074227] text-white rounded-lg disabled:opacity-60"
                          >
                            <KeyRound className="w-3 h-3" />
                            {isResetting ? 'তৈরি হচ্ছে...' : r.currentPassword ? 'বদলান' : 'নতুন দিন'}
                          </button>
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
    );
  };

  return createPortal(
    <div
      id="cred-sheet-print-portal"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cred-modal-shell bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Screen Header */}
        <div className="no-print px-4 sm:px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0B5D38]" />
              অফিস পাসওয়ার্ড ও পিন রেজিস্টার শীট
            </h2>
            <p className="text-xs text-slate-600">
              শুধু <strong>অ্যাডমিনের</strong> জন্য · <strong>SMP সিরিয়াল ক্রমে</strong> সাজানো · চলমান ও পরিশোধিত আলাদা ফিল্টারসহ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSheet}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              রিফ্রেশ
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100"
            >
              <Download className="w-3.5 h-3.5" />
              CSV ডাউনলোড
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              শীট প্রিন্ট (A4)
            </button>
            {tab === 'members' && (
              <button
                type="button"
                onClick={handlePrintSlips}
                disabled={printableSlips.length === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B5D38] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                স্লিপ প্রিন্ট (QR)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 bg-white border border-slate-300 rounded-lg"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dedicated Print-Only Heading (for A4 table mode) */}
        {printMode === 'table' && (
          <div className="hidden print:flex items-center justify-between border-b-2 border-[#0B5D38] pb-2 mb-3">
            <div>
              <div className="text-sm font-bold text-[#0B5D38]">{printHeading}</div>
              <div className="text-[10px] text-slate-600">
                বন্দর, নারায়ণগঞ্জ-১৪০০ · SMP সিরিয়াল ক্রমানুযায়ী সাজানো · গোপনীয় অফিস কপি
              </div>
            </div>
            <div className="text-right text-[10px] text-slate-600">
              <div>তারিখ: {new Date().toLocaleDateString('bn-BD')}</div>
              <div>মোট: {toBanglaDigits(filtered.length)} জন</div>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="no-print px-4 sm:px-6 py-3 border-b border-slate-200 space-y-2.5 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTab('members')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  tab === 'members'
                    ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                গ্রাহক / সদস্য ({toBanglaDigits(members.length)})
              </button>
              <button
                type="button"
                onClick={() => setTab('investors')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  tab === 'investors'
                    ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                বিনিয়োগকারী / উদ্যোক্তা ({toBanglaDigits(investors.length)})
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRevealAll((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100"
            >
              {revealAll ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {revealAll ? 'সব পাসওয়ার্ড লুকান' : 'সব পাসওয়ার্ড দেখুন'}
            </button>
          </div>

          {tab === 'members' && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
              <span className="font-semibold text-slate-600 mr-1">কিস্তির অবস্থা অনুযায়ী আলাদা করুন:</span>
              <button
                type="button"
                onClick={() => setLoanFilter('all')}
                className={`px-2.5 py-1 rounded-md border font-semibold ${
                  loanFilter === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                সব গ্রাহক ({toBanglaDigits(loanCounts.all)})
              </button>
              <button
                type="button"
                onClick={() => setLoanFilter('running')}
                className={`px-2.5 py-1 rounded-md border font-semibold ${
                  loanFilter === 'running'
                    ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                    : 'bg-white text-[#0B5D38] border-emerald-200 hover:bg-emerald-50'
                }`}
              >
                চলমান কিস্তি ({toBanglaDigits(loanCounts.running)})
              </button>
              <button
                type="button"
                onClick={() => setLoanFilter('closed')}
                className={`px-2.5 py-1 rounded-md border font-semibold ${
                  loanFilter === 'closed'
                    ? 'bg-slate-700 text-white border-slate-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                পরিশোধিত / সম্পন্ন ({toBanglaDigits(loanCounts.closed)})
              </button>
              {loanCounts.none > 0 && (
                <button
                  type="button"
                  onClick={() => setLoanFilter('none')}
                  className={`px-2.5 py-1 rounded-md border font-semibold ${
                    loanFilter === 'none'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
                  }`}
                >
                  ঋণ নেই ({toBanglaDigits(loanCounts.none)})
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="নাম, আইডি বা মোবাইল নম্বর দিয়ে খুঁজুন..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-2.5 py-1 rounded-lg border font-semibold ${
                  filterMode === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                সবাই ({toBanglaDigits(stats.total)})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('visible')}
                className={`px-2.5 py-1 rounded-lg border font-semibold ${
                  filterMode === 'visible'
                    ? 'bg-[#0B5D38] text-white border-[#0B5D38]'
                    : 'bg-white text-[#0B5D38] border-emerald-200'
                }`}
              >
                দেখা যাচ্ছে ({toBanglaDigits(stats.visible)})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('missing')}
                className={`px-2.5 py-1 rounded-lg border font-semibold ${
                  filterMode === 'missing'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-amber-800 border-amber-200'
                }`}
              >
                নতুন সেট দরকার ({toBanglaDigits(stats.missing)})
              </button>
            </div>
          </div>

          {/* One-Click Bulk Generation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/60 border border-emerald-200 rounded-lg px-3 py-2">
            <div className="text-[11px] text-emerald-950 font-medium">
              {bulkLoading && bulkProgress ? (
                <span>
                  তৈরি হচ্ছে:{' '}
                  <strong className="font-mono">
                    {toBanglaDigits(bulkProgress.done)} / {toBanglaDigits(bulkProgress.total)}
                  </strong>{' '}
                  জন... (বন্ধ করবেন না)
                </span>
              ) : (
                <span>
                  <strong>এক ক্লিকে সবার {tab === 'members' ? '৬ সংখ্যার পিন' : 'পাসওয়ার্ড'}:</strong>{' '}
                  {stats.missing > 0
                    ? `${toBanglaDigits(stats.missing)} জনকে নতুন করে এই শীটে যুক্ত করতে পারবেন।`
                    : 'সব বিনিয়োগকারী/গ্রাহকের বর্তমান তথ্য এই শীটে সংরক্ষিত আছে।'}
                  {stats.managed > 0 && (
                    <span className="text-sky-800">
                      {' '}
                      ({toBanglaDigits(stats.managed)} জন টিম/অ্যাডমিন রোলে থাকায় &quot;টিম ও অ্যাক্সেস&quot; থেকে পরিচালিত)
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {stats.missing > 0 && (
                <button
                  type="button"
                  disabled={bulkLoading || loading}
                  onClick={() => handleBulkGenerate('unvaulted')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg disabled:opacity-60 whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {bulkLoading
                    ? 'তৈরি হচ্ছে...'
                    : `বাকি ${toBanglaDigits(stats.missing)} জনকে এক ক্লিকে দিন`}
                </button>
              )}
              {confirmBulkAll ? (
                <>
                  <span className="text-[11px] font-semibold text-amber-900">
                    সবার ({toBanglaDigits(stats.total)} জন) পুরোনো পিন বদলাবে — নিশ্চিত?
                  </span>
                  <button
                    type="button"
                    disabled={bulkLoading || loading}
                    onClick={() => handleBulkGenerate('all')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg disabled:opacity-60"
                  >
                    হ্যাঁ, সবাইকে নতুন দিন
                  </button>
                  <button
                    type="button"
                    disabled={bulkLoading}
                    onClick={() => setConfirmBulkAll(false)}
                    className="px-2 py-1.5 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg"
                  >
                    বাতিল
                  </button>
                </>
              ) : (
                stats.total > 0 && (
                  <button
                    type="button"
                    disabled={bulkLoading || loading}
                    onClick={() => setConfirmBulkAll(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 bg-white hover:bg-amber-50 border border-amber-300 rounded-lg disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    সবাইকে নতুন রিসেট
                  </button>
                )
              )}
            </div>
          </div>

          {bulkLoading && bulkProgress && (
            <div className="w-full h-2 bg-emerald-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0B5D38] transition-all duration-200"
                style={{ width: `${Math.round((bulkProgress.done / Math.max(1, bulkProgress.total)) * 100)}%` }}
              />
            </div>
          )}

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
          {statusMsg && (
            <div className="text-xs text-[#0B5D38] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-medium">
              {statusMsg}
            </div>
          )}
        </div>

        {/* Body: Multi-Page Safe Table or Cuttable A4 QR Slips */}
        <div className="cred-scroll-body flex-1 overflow-y-auto overflow-x-auto">
          {printMode === 'slips' && tab === 'members' ? (
            <div className="p-4 sm:p-5 print:p-0 space-y-4">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-xs text-emerald-950">
                <span>
                  লেমিনেট উপযোগী <strong>{toBanglaDigits(printableSlips.length)}টি</strong> QR পিন কার্ড প্রস্তুত (SMP সিরিয়াল ক্রমে সাজানো)। প্রিন্ট করার সময় <strong>A4 Portrait</strong> ও মার্জিন <strong>Minimum</strong> দিলে প্রতি পাতায় ৮টি কার্ড সুন্দরভাবে বসবে।
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B5D38] text-white rounded-md font-semibold hover:bg-[#074227]"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    আবার প্রিন্ট করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintMode('table')}
                    className="px-2.5 py-1 bg-white border border-slate-300 rounded-md font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    তালিকায় ফিরুন
                  </button>
                </div>
              </div>

              {printableSlipGroups.map((group, gIdx) => (
                <div key={group.key} className={gIdx > 0 ? 'cred-page-break space-y-3' : 'space-y-3'}>
                  <div className="flex items-center justify-between border-b-2 border-[#0B5D38] pb-1.5">
                    <div>
                      <div className="text-sm font-bold text-[#0B5D38]">
                        {loanFilter === 'all'
                          ? `সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প — ${group.title} (QR ও পিন কার্ড)`
                          : slipsHeading}
                      </div>
                      <div className="text-[10px] text-slate-600">
                        বন্দর, নারায়ণগঞ্জ-১৪০০ · SMP সিরিয়াল ক্রমানুযায়ী · দাগ বরাবর কেটে লেমিনেট করে সদস্যের হাতে দিন
                      </div>
                    </div>
                    <div className="text-right text-[10px] text-slate-600 shrink-0">
                      <div>তারিখ: {new Date().toLocaleDateString('bn-BD')}</div>
                      <div>মোট কার্ড: {toBanglaDigits(group.rows.length)}টি</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
                    {group.rows.map((slip) => (
                      <div key={rowKey(slip)} className="cred-slip-card">
                        <div className="flex items-center gap-1 text-[9px] text-slate-500 mb-0.5 pl-1">
                          <Scissors className="w-2.5 h-2.5" />
                          <span>
                            এখান থেকে কেটে লেমিনেট করুন ·{' '}
                            {isRunningLoanStatus(slip.loanStatus) ? 'চলমান কিস্তি' : slip.loanStatus === 'closed' ? 'পরিশোধিত' : 'সদস্য'}
                          </span>
                        </div>
                        <div className="border-2 border-dashed border-slate-400 rounded-xl overflow-hidden bg-white">
                          <div
                            className={`text-white px-3 py-1.5 flex items-center justify-between gap-2 ${
                              isRunningLoanStatus(slip.loanStatus) ? 'bg-[#0B5D38]' : 'bg-slate-700'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold leading-tight truncate">
                                সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প
                              </div>
                              <div className="text-[9px] text-white/85 leading-tight">
                                {isRunningLoanStatus(slip.loanStatus)
                                  ? 'চলমান কিস্তি · সদস্য ডিজিটাল কার্ড'
                                  : slip.loanStatus === 'closed'
                                  ? 'পরিশোধিত (সম্পন্ন) · সদস্য কার্ড'
                                  : 'সদস্য ডিজিটাল কার্ড ও পিন'}
                              </div>
                            </div>
                            <div className="text-[11px] font-mono font-bold bg-white text-slate-900 px-2 py-0.5 rounded shrink-0">
                              {slip.code}
                            </div>
                          </div>
                          <div className="p-2.5 space-y-2">
                            <div className="flex items-start justify-between gap-2 text-xs text-slate-800">
                              <div className="space-y-0.5 min-w-0">
                                <div className="font-bold text-slate-900 truncate">{slip.name}</div>
                                <div className="font-mono text-[10.5px]">আইডি: {slip.loginId}</div>
                                <div className="font-mono text-[10.5px]">
                                  মোবাইল: {slip.phone || 'যুক্ত নেই'}
                                </div>
                                <div className="text-[9.5px] font-mono text-[#0B5D38]">
                                  surjodoy.vercel.app
                                </div>
                              </div>
                              <div className="flex flex-col items-center shrink-0">
                                <QrCodeImg
                                  value={`${window.location.origin}/admin?qr=${encodeURIComponent(slip.code)}`}
                                  size={56}
                                  className="border border-slate-200 p-0.5"
                                />
                                <span className="text-[8px] text-slate-500 mt-0.5">কিস্তি স্ক্যান</span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-300 rounded-md px-2.5 py-1">
                              <span className="text-[10.5px] font-semibold text-emerald-900">
                                ৬ সংখ্যার পিন:
                              </span>
                              <span className="text-base font-mono font-bold tracking-[0.2em] text-[#0B5D38]">
                                {slip.currentPassword}
                              </span>
                            </div>
                            <div className="text-[9px] text-slate-600 leading-snug">
                              নিজের হিসাব দেখতে সদস্য আইডি ও পিন ব্যবহার করুন। কার্ডটি যত্নে রাখুন (পিন গোপনীয়)।
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : loading ? (
            <div className="p-10 text-center text-xs text-slate-500">পাসওয়ার্ড শীট লোড হচ্ছে...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">কোনো তথ্য পাওয়া যায়নি।</div>
          ) : tab === 'members' ? (
            <div>
              {(() => {
                let runningOffset = 0;
                return groupedMembers.map((g, gIdx) => {
                  const start = runningOffset;
                  runningOffset += g.rows.length;
                  return (
                    <div key={g.key}>
                      {renderTableSection(g.rows, start, g.title, g.tone, gIdx > 0)}
                    </div>
                  );
                });
              })()}
            </div>
          ) : (
            renderTableSection(filtered, 0)
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
