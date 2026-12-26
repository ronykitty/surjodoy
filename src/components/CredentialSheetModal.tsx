import { useEffect, useMemo, useState } from 'react';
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
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toBanglaDigits } from '../lib/bijoy';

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
}

interface CredentialSheetModalProps {
  open: boolean;
  initialTab?: 'members' | 'investors';
  authToken: string | null;
  onClose: () => void;
  onDataChanged?: () => void;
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
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [resettingKey, setResettingKey] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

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
      setMembers(Array.isArray(data.members) ? data.members : []);
      setInvestors(Array.isArray(data.investors) ? data.investors : []);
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
      setStatusMsg('');
      setError('');
    }
  }, [open, authToken]);

  const activeList = tab === 'members' ? members : investors;

  const stats = useMemo(() => {
    const visible = activeList.filter((r) => Boolean(r.currentPassword)).length;
    const missing = activeList.length - visible;
    return { total: activeList.length, visible, missing };
  }, [activeList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeList.filter((r) => {
      if (filterMode === 'visible' && !r.currentPassword) return false;
      if (filterMode === 'missing' && r.currentPassword) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.loginId.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
  }, [activeList, query, filterMode]);

  if (!open) return null;

  const rowKey = (r: CredentialSheetRow) => `${r.type}:${r.id}`;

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

  const handleDownloadCsv = () => {
    const header = ['ধরন', 'কোড', 'নাম', 'মোবাইল', 'লগইন আইডি', 'বর্তমান পাসওয়ার্ড/পিন', 'ইস্যুর তারিখ', 'ইস্যুকারী'];
    const lines = [
      header.map(sanitizeCsvCell).join(','),
      ...filtered.map((r) =>
        [
          r.type === 'member' ? 'সদস্য' : 'বিনিয়োগকারী',
          r.code,
          r.name,
          r.phone,
          r.loginId,
          r.currentPassword || 'সেট করা হয়নি/নতুন দিন',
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
    a.download = `surjodoy-password-sheet-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    setRevealAll(true);
    window.setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="print-surface"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0B5D38]" />
              অফিস পাসওয়ার্ড ও পিন রেজিস্টার শীট
            </h2>
            <p className="text-xs text-slate-600">
              শুধু <strong>অ্যাডমিন ও সুপার অ্যাডমিন</strong> এর জন্য · গ্রাহক ও বিনিয়োগকারীদের বর্তমান চালু পাসওয়ার্ড/পিন এনক্রিপ্টেড অবস্থায় সংরক্ষিত থাকে
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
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
                  filterMode === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                সবাই ({toBanglaDigits(stats.total)})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('visible')}
                className={`px-2.5 py-1 rounded-lg border font-semibold ${
                  filterMode === 'visible' ? 'bg-[#0B5D38] text-white border-[#0B5D38]' : 'bg-white text-[#0B5D38] border-emerald-200'
                }`}
              >
                দেখা যাচ্ছে ({toBanglaDigits(stats.visible)})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('missing')}
                className={`px-2.5 py-1 rounded-lg border font-semibold ${
                  filterMode === 'missing' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-amber-800 border-amber-200'
                }`}
              >
                নতুন সেট দরকার ({toBanglaDigits(stats.missing)})
              </button>
            </div>
          </div>

          <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <strong>নোট:</strong> এই আপডেটের আগে দেওয়া পুরোনো পাসওয়ার্ডগুলো একবার <strong>&quot;নতুন দিন&quot;</strong> ক্লিক করে তৈরি করলেই স্থায়ীভাবে এই শীটে সংরক্ষিত থাকবে এবং যেকোনো সময় দেখা ও পাঠানো যাবে। সুপার অ্যাডমিন, অ্যাডমিন ও স্টাফদের নিজস্ব পাসওয়ার্ড কখনোই এখানে দেখানো হয় না।
          </div>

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

        {/* Table Body */}
        <div className="flex-1 overflow-y-auto overflow-x-auto">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">পাসওয়ার্ড শীট লোড হচ্ছে...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">কোনো তথ্য পাওয়া যায়নি।</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5">কোড ও নাম</th>
                  <th className="px-4 py-2.5">লগইন আইডি / মোবাইল</th>
                  <th className="px-4 py-2.5">বর্তমান পাসওয়ার্ড / পিন</th>
                  <th className="px-4 py-2.5">সর্বশেষ ইস্যু</th>
                  <th className="no-print px-4 py-2.5 text-right">ব্যবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => {
                  const k = rowKey(r);
                  const isVisible = revealAll || Boolean(revealedKeys[k]);
                  const isResetting = resettingKey === k;
                  return (
                    <tr key={k} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                          <span>{r.name}</span>
                          {r.isLocked && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                              <Lock className="w-2.5 h-2.5" /> লক
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">{r.code}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-700">
                        <div>{r.loginId}</div>
                        {r.phone && <div className="text-[11px] text-slate-500">{r.phone}</div>}
                      </td>
                      <td className="px-4 py-2.5">
                        {r.currentPassword ? (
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
                      <td className="px-4 py-2.5 text-[11px] text-slate-500">
                        {r.pinIssuedAt ? (
                          <>
                            <div>{new Date(r.pinIssuedAt).toLocaleDateString('bn-BD')}</div>
                            {r.pinIssuedBy && <div className="text-[10px]">{r.pinIssuedBy}</div>}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="no-print px-4 py-2.5 text-right">
                        <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                          {r.currentPassword && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopy(r)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg"
                              >
                                {copiedKey === k ? <Check className="w-3 h-3 text-[#0B5D38]" /> : <Copy className="w-3 h-3" />}
                                {copiedKey === k ? 'কপি হয়েছে' : 'কপি'}
                              </button>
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
                        </div>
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
  );
}
