import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

declare const __APP_BUILD_ID__: string;

const CLIENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const SYNC_POLL_MS = 12_000;
const VERSION_POLL_MS = 60_000;
const RELOAD_GUARD_KEY = 'surjodoy_reloaded_build_id';

export const DATA_CHANGED_EVENT = 'surjodoy:data-changed';

export interface DataChangedDetail {
  dataVersion: string;
  buildId: string;
}

export function LiveUpdateManager() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const lastDataVersionRef = useRef<string>('');
  const pendingBuildIdRef = useRef<string>('');
  const inFlightSyncRef = useRef(false);
  const inFlightVersionRef = useRef(false);

  const applyUpdate = async () => {
    setUpdating(true);
    try {
      if (pendingBuildIdRef.current) {
        window.sessionStorage.setItem(RELOAD_GUARD_KEY, pendingBuildIdRef.current);
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (r) => {
            try {
              await r.update();
              if (r.waiting) {
                r.waiting.postMessage({ type: 'SKIP_WAITING' });
              }
            } catch {
              // ignore individual SW update failures
            }
            try {
              await r.unregister();
            } catch {
              // ignore unregister failures
            }
          })
        );
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cleanup failures
    }
    window.location.reload();
  };

  useEffect(() => {
    let active = true;

    const flagNewBuild = (nextBuildId?: string) => {
      if (!active) return;
      if (nextBuildId && nextBuildId === CLIENT_BUILD_ID) return;
      try {
        if (nextBuildId && window.sessionStorage.getItem(RELOAD_GUARD_KEY) === nextBuildId) {
          return;
        }
      } catch {
        // ignore storage errors
      }
      if (nextBuildId) {
        pendingBuildIdRef.current = nextBuildId;
      }
      setUpdateAvailable(true);
      setDismissed(false);
    };

    const checkVersionJson = async () => {
      if (!active || inFlightVersionRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      inFlightVersionRef.current = true;
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        if (data?.buildId && data.buildId !== CLIENT_BUILD_ID) {
          flagNewBuild(data.buildId);
        }
      } catch {
        // ignore transient network errors
      } finally {
        inFlightVersionRef.current = false;
      }
    };

    const checkSyncStatus = async () => {
      if (!active || inFlightSyncRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      inFlightSyncRef.current = true;
      try {
        const res = await fetch(`/api/sync/status?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          buildId?: string;
          dataVersion?: string;
        };
        if (!active) return;
        if (data.buildId && data.buildId !== 'dev' && data.buildId !== CLIENT_BUILD_ID) {
          flagNewBuild(data.buildId);
        }
        if (data.dataVersion) {
          const prev = lastDataVersionRef.current;
          lastDataVersionRef.current = data.dataVersion;
          if (prev && prev !== data.dataVersion) {
            window.dispatchEvent(
              new CustomEvent<DataChangedDetail>(DATA_CHANGED_EVENT, {
                detail: {
                  dataVersion: data.dataVersion,
                  buildId: data.buildId || CLIENT_BUILD_ID,
                },
              })
            );
          }
        }
      } catch {
        // ignore transient network errors
      } finally {
        inFlightSyncRef.current = false;
      }
    };

    const checkSwUpdate = async () => {
      if (!('serviceWorker' in navigator)) return;
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting && navigator.serviceWorker.controller) {
            flagNewBuild();
          }
        }
      } catch {
        // ignore SW update check errors
      }
    };

    let hadController = Boolean(
      typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator &&
        navigator.serviceWorker.controller
    );

    const onControllerChange = () => {
      if (hadController) {
        flagNewBuild();
      } else {
        hadController = true;
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg || !active) return;
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                flagNewBuild();
              }
            });
          });
        })
        .catch(() => {});
    }

    // Initial check
    void checkSyncStatus();
    void checkVersionJson();
    void checkSwUpdate();

    const syncInterval = window.setInterval(() => {
      void checkSyncStatus();
    }, SYNC_POLL_MS);

    const versionInterval = window.setInterval(() => {
      void checkVersionJson();
      void checkSwUpdate();
    }, VERSION_POLL_MS);

    const onResume = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void checkSyncStatus();
      void checkVersionJson();
      void checkSwUpdate();
    };

    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('online', onResume);

    return () => {
      active = false;
      window.clearInterval(syncInterval);
      window.clearInterval(versionInterval);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('online', onResume);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, []);

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-1.5rem)] max-w-lg"
    >
      <div className="flex items-center justify-between gap-2.5 rounded-xl bg-[#064B32] text-white px-3.5 py-2.5 shadow-lg border border-emerald-400/30">
        <div className="flex items-center gap-2 min-w-0">
          <RefreshCw className={`w-4 h-4 text-emerald-200 shrink-0 ${updating ? 'animate-spin' : ''}`} />
          <p className="text-xs sm:text-[13px] font-medium leading-snug truncate sm:whitespace-normal">
            নতুন আপডেট চলে এসেছে — সর্বশেষ তথ্য ও ডিজাইন দেখতে আপডেট করুন।
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={updating}
            onClick={() => void applyUpdate()}
            className="rounded-lg bg-white text-[#064B32] hover:bg-emerald-50 px-2.5 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-70"
          >
            {updating ? 'হচ্ছে...' : 'এখনই আপডেট'}
          </button>
          <button
            type="button"
            aria-label="বন্ধ করুন"
            onClick={() => setDismissed(true)}
            className="rounded-lg p-1 text-emerald-100 hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
