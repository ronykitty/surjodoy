import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

declare const __APP_BUILD_ID__: string;

const CLIENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const SYNC_POLL_MS = 10_000;
const VERSION_POLL_MS = 20_000;
const RELOAD_GUARD_KEY = 'surjodoy_reloaded_build_id';
const SEEN_BROADCAST_KEY = 'surjodoy_seen_broadcast_version';

export const DATA_CHANGED_EVENT = 'surjodoy:data-changed';
export const CHECK_UPDATE_NOW_EVENT = 'surjodoy:check-update-now';

export interface DataChangedDetail {
  dataVersion: string;
  buildId: string;
}

export function triggerUpdateCheckNow() {
  window.dispatchEvent(new CustomEvent(CHECK_UPDATE_NOW_EVENT));
}

export function LiveUpdateManager() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateReason, setUpdateReason] = useState<'deploy' | 'broadcast'>('deploy');
  const [updating, setUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const lastDataVersionRef = useRef<string>('');
  const pendingBuildIdRef = useRef<string>('');
  const pendingBroadcastRef = useRef<string>('');
  const initialBroadcastSeenRef = useRef(false);
  const inFlightSyncRef = useRef(false);
  const inFlightVersionRef = useRef(false);

  const applyUpdate = async () => {
    setUpdating(true);
    try {
      if (pendingBuildIdRef.current) {
        window.sessionStorage.setItem(RELOAD_GUARD_KEY, pendingBuildIdRef.current);
      }
      if (pendingBroadcastRef.current) {
        window.localStorage.setItem(SEEN_BROADCAST_KEY, pendingBroadcastRef.current);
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
      setUpdateReason('deploy');
      setUpdateAvailable(true);
      setDismissed(false);
    };

    const flagBroadcast = (version: string) => {
      if (!active || !version) return;
      try {
        const seen = window.localStorage.getItem(SEEN_BROADCAST_KEY) || '';
        if (seen === version) return;
      } catch {
        // ignore storage errors
      }
      pendingBroadcastRef.current = version;
      setUpdateReason('broadcast');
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
          broadcastVersion?: string;
        };
        if (!active) return;

        if (data.buildId && data.buildId !== 'dev' && data.buildId !== CLIENT_BUILD_ID) {
          flagNewBuild(data.buildId);
        }

        if (data.broadcastVersion) {
          let storedSeen = '';
          try {
            storedSeen = window.localStorage.getItem(SEEN_BROADCAST_KEY) || '';
          } catch {
            // ignore storage errors
          }
          if (!initialBroadcastSeenRef.current) {
            initialBroadcastSeenRef.current = true;
            if (!storedSeen) {
              // First visit on this device: record current broadcast baseline silently
              try {
                window.localStorage.setItem(SEEN_BROADCAST_KEY, data.broadcastVersion);
              } catch {
                // ignore storage errors
              }
            } else if (storedSeen !== data.broadcastVersion) {
              flagBroadcast(data.broadcastVersion);
            }
          } else if (storedSeen !== data.broadcastVersion) {
            flagBroadcast(data.broadcastVersion);
          }
        } else {
          initialBroadcastSeenRef.current = true;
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

    const onManualCheck = () => {
      void checkSyncStatus();
      void checkVersionJson();
      void checkSwUpdate();
    };

    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('online', onResume);
    window.addEventListener(CHECK_UPDATE_NOW_EVENT, onManualCheck);

    return () => {
      active = false;
      window.clearInterval(syncInterval);
      window.clearInterval(versionInterval);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('online', onResume);
      window.removeEventListener(CHECK_UPDATE_NOW_EVENT, onManualCheck);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
    };
  }, []);

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="no-print fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-1.25rem)] max-w-xl"
    >
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#991B1B] via-[#B91C1C] to-[#7F1D1D] text-white px-4 py-3 border-2 border-red-300 shadow-[0_8px_32px_rgba(220,38,38,0.5)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="relative flex h-3.5 w-3.5 shrink-0" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-90" />
            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-200 border-2 border-white" />
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold leading-tight tracking-tight">
              নতুন আপডেট চলে এসেছে!
            </div>
            <p className="text-[11px] sm:text-xs text-red-100 leading-snug truncate sm:whitespace-normal mt-0.5">
              {updateReason === 'broadcast'
                ? 'অ্যাডমিন নতুন তথ্য বা ডিজাইন আপডেট করেছেন — এখনই রিফ্রেশ করুন।'
                : 'অ্যাপের নতুন ভার্সন প্রস্তুত — এক ক্লিকেই সবকিছু হালনাগাদ করুন।'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={updating}
            onClick={() => void applyUpdate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#991B1B] hover:bg-amber-50 px-3 py-2 text-xs font-extrabold whitespace-nowrap shadow-md ring-2 ring-yellow-300/80 disabled:opacity-70 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updating ? 'animate-spin' : ''}`} />
            {updating ? 'আপডেট হচ্ছে...' : 'এখনই আপডেট করুন'}
          </button>
          <button
            type="button"
            aria-label="পরে করুন"
            onClick={() => {
              if (pendingBroadcastRef.current) {
                try {
                  window.localStorage.setItem(SEEN_BROADCAST_KEY, pendingBroadcastRef.current);
                } catch {
                  // ignore
                }
              }
              setDismissed(true);
            }}
            className="rounded-lg p-1.5 text-red-100 hover:bg-white/15"
            title="পরে করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
