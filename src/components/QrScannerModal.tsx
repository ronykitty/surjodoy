import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, Search, Upload, X } from 'lucide-react';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (memberCode: string) => void;
}

export function extractMemberCodeFromQr(raw: string): string {
  const text = String(raw || '').trim();
  if (!text) return '';
  try {
    if (text.startsWith('http://') || text.startsWith('https://')) {
      const u = new URL(text);
      const q = u.searchParams.get('qr') || u.searchParams.get('track') || '';
      if (q.trim()) return q.trim().toUpperCase();
      const m = u.pathname.match(/\/track\/([^/?#]+)/i);
      if (m?.[1]) return decodeURIComponent(m[1]).trim().toUpperCase();
    }
  } catch {
    // Not a URL; treat as raw member code
  }
  const matchCode = text.match(/SMP-\d+/i);
  if (matchCode) return matchCode[0].toUpperCase();
  return text.toUpperCase();
}

export function QrScannerModal({ open, onClose, onDetected }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scanMsg, setScanMsg] = useState('');

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraError('');
      setScanMsg('');
      setManualCode('');
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('এই ডিভাইসে সরাসরি ক্যামেরা স্ক্যান সাপোর্ট করে না। নিচে থেকে ছবি আপলোড বা আইডি লিখুন।');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
          const scanLoop = () => {
            if (cancelled || !videoRef.current || !canvasRef.current) return;
            const v = videoRef.current;
            if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
              const c = canvasRef.current;
              c.width = v.videoWidth;
              c.height = v.videoHeight;
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const imgData = ctx.getImageData(0, 0, c.width, c.height);
                const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded?.data) {
                  const code = extractMemberCodeFromQr(decoded.data);
                  if (code) {
                    stopCamera();
                    onDetected(code);
                    return;
                  }
                }
              }
            }
            rafRef.current = requestAnimationFrame(scanLoop);
          };
          rafRef.current = requestAnimationFrame(scanLoop);
        }
      } catch {
        if (!cancelled) {
          setCameraError('ক্যামেরা চালু করার অনুমতি পাওয়া যায়নি। নিচে থেকে QR ছবি আপলোড করুন অথবা সদস্য আইডি লিখুন।');
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, onDetected]);

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    setScanMsg('');
    try {
      const bitmapUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = bitmapUrl;
      });
      URL.revokeObjectURL(bitmapUrl);

      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (decoded?.data) {
        const code = extractMemberCodeFromQr(decoded.data);
        if (code) {
          stopCamera();
          onDetected(code);
          return;
        }
      }
      setScanMsg('এই ছবিতে কোনো স্পষ্ট QR কোড পাওয়া যায়নি। আরেকবার পরিষ্কার ছবি তুলুন।');
    } catch {
      setScanMsg('ছবি পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#0B5D38]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">QR স্ক্যান করে দ্রুত কিস্তি আদায়</h3>
              <p className="text-[11px] text-slate-500">সদস্যের স্লিপ বা ফোনের QR কোড ক্যামেরার সামনে ধরুন</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-48 h-48 border-2 border-emerald-400 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
            )}
            {!cameraActive && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-200 gap-2 text-xs">
                <Camera className="w-7 h-7 animate-pulse text-emerald-400" />
                ক্যামেরা চালু হচ্ছে...
              </div>
            )}
            {cameraError && (
              <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-amber-200 bg-slate-900/95">
                {cameraError}
              </div>
            )}
          </div>

          {scanMsg && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {scanMsg}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#0B5D38]" />
              QR ছবি আপলোড / ক্যামেরা
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleImageFile(e.target.files?.[0])}
              />
            </label>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const code = extractMemberCodeFromQr(manualCode);
              if (code) {
                stopCamera();
                onDetected(code);
              }
            }}
            className="flex gap-2 pt-1 border-t border-slate-200"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="অথবা আইডি লিখুন (যেমন SMP-01)"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono uppercase"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B5D38] hover:bg-[#074227] rounded-lg"
            >
              <Search className="w-3.5 h-3.5" />
              খুঁজুন
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
