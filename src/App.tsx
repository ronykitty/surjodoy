import { Component, type ErrorInfo, type ReactNode, Suspense, lazy, useEffect, useState } from 'react';
import { OfflineIndicator } from './components/PWAInstallPrompt';
import { LiveUpdateManager } from './components/LiveUpdateManager';
import { PublicPortal } from './components/PublicPortal';
import { AuthUser } from './types';

const AdminConsole = lazy(() =>
  import('./components/AdminConsole').then((m) => ({ default: m.AdminConsole }))
);
const InvestorPortal = lazy(() =>
  import('./components/InvestorPortal').then((m) => ({ default: m.InvestorPortal }))
);
const MemberPortal = lazy(() =>
  import('./components/MemberPortal').then((m) => ({ default: m.MemberPortal }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F8F6] px-6 text-center">
      <div className="w-11 h-11 rounded-full border-4 border-emerald-200 border-t-[#064B32] animate-spin mb-4" />
      <p className="text-base font-semibold text-[#064B32]">সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প</p>
      <p className="text-xs text-[#68776F] mt-1">ড্যাশবোর্ড লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...</p>
    </div>
  );
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে।' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled gracefully by fallback UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F8F6] px-4">
          <div className="max-w-md w-full rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-[#064B32]">অ্যাপ চালু করতে সমস্যা হয়েছে</h2>
            <p className="text-sm text-[#68776F] leading-relaxed">
              পুরনো ক্যাশ বা সাময়িক সংযোগ সমস্যার কারণে পেজটি লোড হয়নি। নিচের বাটনে ক্লিক করে পুনরায় চালু করুন।
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-[#064B32] px-4 py-2 text-sm font-semibold text-white hover:bg-[#043B29]"
              >
                পুনরায় লোড করুন
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if ('serviceWorker' in navigator) {
                      const regs = await navigator.serviceWorker.getRegistrations();
                      await Promise.all(regs.map((r) => r.unregister()));
                    }
                    if ('caches' in window) {
                      const keys = await caches.keys();
                      await Promise.all(keys.map((k) => caches.delete(k)));
                    }
                  } catch {
                    // Ignore cleanup errors
                  }
                  window.location.href = '/';
                }}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-[#064B32] hover:bg-emerald-100"
              >
                ক্যাশ পরিষ্কার করুন
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type RouteView = 'public' | 'admin' | 'investor' | 'member';

const AUTH_TOKEN_KEY = 'surjodoy_auth_token';
const AUTH_USER_KEY = 'surjodoy_auth_user';

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

function readStoredUser(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeStoredAuth(token: string | null, user: AuthUser | null) {
  try {
    if (token && user) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
      window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      window.localStorage.removeItem(AUTH_USER_KEY);
    }
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}

function resolveInitialRoute(): { view: RouteView; trackQuery: string } {
  const pathname = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const trackParam = params.get('track') || '';

  if (pathname.startsWith('/admin')) {
    return { view: 'admin', trackQuery: '' };
  }
  if (pathname.startsWith('/investor')) {
    return { view: 'investor', trackQuery: '' };
  }
  if (pathname.startsWith('/member')) {
    return { view: 'member', trackQuery: '' };
  }
  if (pathname.startsWith('/track/')) {
    const seg = decodeURIComponent(pathname.replace('/track/', '')).trim();
    return { view: 'public', trackQuery: seg };
  }
  return { view: 'public', trackQuery: trackParam };
}

export default function App() {
  const initial = resolveInitialRoute();
  const [view, setView] = useState<RouteView>(initial.view);
  const [trackQuery, setTrackQuery] = useState<string>(initial.trackQuery);
  const [authToken, setAuthToken] = useState<string | null>(() => readStoredToken());
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => readStoredUser());

  useEffect(() => {
    const handlePop = () => {
      const next = resolveInitialRoute();
      setView(next.view);
      setTrackQuery(next.trackQuery);
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  // Re-validate persisted session on mount / reload without logging out on transient errors
  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${authToken}` },
      cache: 'no-store',
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          setAuthToken(null);
          setAuthUser(null);
          writeStoredAuth(null, null);
          return;
        }
        if (res.ok) {
          const freshUser = (await res.json()) as AuthUser;
          setAuthUser(freshUser);
          writeStoredAuth(authToken, freshUser);
        }
      })
      .catch(() => {
        // Keep cached session on temporary network/offline reload
      });
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  // Mark staff/admin devices and remove their own past anonymous visits from customer analytics
  useEffect(() => {
    const isStaffRole = Boolean(
      authUser && ['superadmin', 'admin', 'staff', 'viewer', 'investor'].includes(authUser.role)
    );
    const isErpRole = Boolean(
      authUser && ['superadmin', 'admin', 'staff', 'viewer'].includes(authUser.role)
    );
    try {
      if (view === 'admin' || isStaffRole) {
        window.localStorage.setItem('surjodoy_staff_device', '1');
      }
      if (isErpRole && authToken) {
        const visitorKey = window.localStorage.getItem('surjodoy_visitor_id') || '';
        const scrubKey = `surjodoy_self_scrubbed:${authUser!.id}`;
        if (
          /^[a-zA-Z0-9_-]{8,80}$/.test(visitorKey) &&
          window.sessionStorage.getItem(scrubKey) !== '1'
        ) {
          window.sessionStorage.setItem(scrubKey, '1');
          void fetch('/api/admin/visitor-analytics/exclude-self', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ visitorKey }),
          }).catch(() => {});
        }
      }
    } catch {
      // Ignore storage / network errors
    }
  }, [view, authUser, authToken]);

  // Anonymous daily visitor ping (strictly excludes admin/staff/investor browsers)
  useEffect(() => {
    if (view === 'admin') return;
    if (authUser && authUser.role !== 'member') return;
    try {
      if (window.localStorage.getItem('surjodoy_staff_device') === '1' && authUser?.role !== 'member') {
        return;
      }
      const storageKey = 'surjodoy_visitor_id';
      let visitorKey = window.localStorage.getItem(storageKey) || '';
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(visitorKey)) {
        visitorKey =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `v_${crypto.randomUUID().replace(/-/g, '')}`
            : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
        window.localStorage.setItem(storageKey, visitorKey);
      }
      const pagePath = view === 'member' ? '/member' : view === 'investor' ? '/investor' : trackQuery ? '/track' : '/';
      const pingSessionKey = `surjodoy_visit_ping:${pagePath}:${new Date().toISOString().slice(0, 10)}`;
      if (window.sessionStorage.getItem(pingSessionKey) === '1') return;
      window.sessionStorage.setItem(pingSessionKey, '1');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      void fetch('/api/public/visit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ visitorKey, page: pagePath }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Ignore storage / network errors for analytics ping
    }
  }, [view, trackQuery, authUser, authToken]);

  const navigateTo = (nextView: RouteView, path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setView(nextView);
  };

  const handleAuthSuccess = (token: string, user: AuthUser) => {
    setAuthToken(token);
    setAuthUser(user);
    writeStoredAuth(token, user);
  };

  const handleUserUpdated = (patch: Partial<AuthUser>) => {
    setAuthUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      writeStoredAuth(authToken, next);
      return next;
    });
  };

  const handleLogout = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('surjodoy_erp_cache_v1:') || k.startsWith('surjodoy_member_cache_v1:'))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    setAuthToken(null);
    setAuthUser(null);
    writeStoredAuth(null, null);
    navigateTo('public', '/');
  };

  return (
    <AppErrorBoundary>
      <LiveUpdateManager />
      {view === 'admin' ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          <AdminConsole
            authUser={authUser}
            authToken={authToken}
            onAuthSuccess={handleAuthSuccess}
            onUserUpdated={handleUserUpdated}
            onLogout={handleLogout}
            onBackHome={() => navigateTo('public', '/')}
            onOpenInvestorPortal={() => navigateTo('investor', '/investor')}
          />
          <OfflineIndicator />
        </Suspense>
      ) : view === 'investor' && authToken && authUser ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          <InvestorPortal
            authToken={authToken}
            authUser={authUser}
            onLogout={handleLogout}
            onBackHome={() => navigateTo('public', '/')}
            onOpenDashboardView={() => navigateTo('admin', '/admin')}
            onUserUpdated={handleUserUpdated}
          />
          <OfflineIndicator />
        </Suspense>
      ) : view === 'member' && authToken && authUser ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          <MemberPortal
            authToken={authToken}
            authUser={authUser}
            onLogout={handleLogout}
            onBackHome={() => navigateTo('public', '/')}
            onUserUpdated={handleUserUpdated}
          />
          <OfflineIndicator />
        </Suspense>
      ) : (
        <>
          <PublicPortal
            authUser={authUser}
            authToken={authToken}
            initialTrackQuery={trackQuery}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onNavigateAdmin={() => navigateTo('admin', '/admin')}
            onNavigateInvestor={() => navigateTo('investor', '/investor')}
            onNavigateMember={() => navigateTo('member', '/member')}
          />
          <OfflineIndicator />
        </>
      )}
    </AppErrorBoundary>
  );
}
