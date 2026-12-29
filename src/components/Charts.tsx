import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Download } from 'lucide-react';
import { formatBDT, toBanglaDigits } from '../lib/bijoy';
import { FounderSavingRow, InvestorRecord } from '../types';

export interface CashflowPoint {
  ym?: string;
  month: string;
  collected: number;
  disbursed: number;
  /** true হলে মাসটি এখনো চলছে (আংশিক) — সম্পূর্ণ মাসের সাথে তুলনীয় নয় */
  partial?: boolean;
}

/* ------------------------------------------------------------------ */
/* Shared helpers & exporters                                          */
/* ------------------------------------------------------------------ */

const SHORT_MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const FULL_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

/**
 * "জানু '২৬" → { name: 'জানু', year: '২৬' }.
 * ডাটাবেসের মাসের নাম (যেমন "নভেম্বর" বা ভাঙা "নভে^র") ছোট রূপে নামিয়ে আনে।
 */
export function splitMonthLabel(label: string): { name: string; year: string } {
  const raw = String(label || '').trim();
  const m = raw.match(/^(.+?)\s*['’]\s*([০-৯0-9]{2})$/);
  const base = (m ? m[1] : raw).replace(/[\^‌‍]/g, '').trim();
  const year = m ? m[2] : '';
  const short = SHORT_MONTHS.find((s) => base.startsWith(s));
  return { name: short && base.length <= 12 ? short : base, year };
}

export function formatBanglaMonthYm(ym: string): string {
  const [y, mm] = String(ym || '').split('-');
  const idx = Number(mm) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${FULL_MONTHS[idx]} ${toBanglaDigits(y)}`;
}

/** ঢাকা সময় অনুযায়ী চলতি মাস (YYYY-MM) */
export function currentYmDhaka(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 7);
}

function niceScale(maxVal: number, tickCount = 4): { max: number; ticks: number[] } {
  const safe = Math.max(1, maxVal);
  const raw = safe / tickCount;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const max = step * Math.ceil(safe / step);
  const ticks: number[] = [];
  for (let v = 0; v <= max + step / 1000; v += step) ticks.push(Math.round(v));
  return { max, ticks };
}

/** অক্ষের সংক্ষিপ্ত লেবেল: ৫০ হাজার, ১ লক্ষ, ২.৫ লক্ষ */
export function formatAxisBDT(v: number): string {
  if (v === 0) return '০';
  if (v >= 10000000) return `${toBanglaDigits(+(v / 10000000).toFixed(1))} কোটি`;
  if (v >= 100000) return `${toBanglaDigits(+(v / 100000).toFixed(1))} লক্ষ`;
  if (v >= 1000) return `${toBanglaDigits(+(v / 1000).toFixed(1))} হাজার`;
  return toBanglaDigits(v);
}

function useChartWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(280, Math.floor(el.clientWidth)));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

const revealedChartKeys = new Set<string>();

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Triggers a one-time CSS animation when the chart first scrolls into view.
 * Never replays on tab switches, auto-refresh, or manual refresh.
 * Never hides data while waiting — labels and values render immediately.
 */
function useRevealOnce(chartKey: string): {
  ref: RefObject<HTMLDivElement | null>;
  animate: boolean;
  sweepReady: boolean;
} {
  const ref = useRef<HTMLDivElement | null>(null);
  const alreadyDone = revealedChartKeys.has(chartKey) || prefersReducedMotion();
  const [animate, setAnimate] = useState(false);
  const [sweepReady, setSweepReady] = useState(alreadyDone);

  useEffect(() => {
    if (alreadyDone) {
      setSweepReady(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      revealedChartKeys.add(chartKey);
      setSweepReady(true);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    let raf1: number | null = null;
    let raf2: number | null = null;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        setAnimate(true);
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            setSweepReady(true);
          });
        });
        timer = setTimeout(() => {
          revealedChartKeys.add(chartKey);
          setAnimate(false);
        }, 520);
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) clearTimeout(timer);
      if (raf1 !== null) cancelAnimationFrame(raf1);
      if (raf2 !== null) cancelAnimationFrame(raf2);
    };
  }, [chartKey, alreadyDone]);

  return { ref, animate, sweepReady };
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function downloadCsvRows(filename: string, rows: Array<Array<string | number>>) {
  const csv =
    '\uFEFF' +
    rows
      .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function inlineSvgStyles(src: Element, dst: Element) {
  const computed = window.getComputedStyle(src);
  const tag = src.tagName.toLowerCase();
  if (tag === 'text' || tag === 'tspan') {
    const fill = computed.fill;
    if (fill && fill !== 'none') dst.setAttribute('fill', fill);
    if (computed.fontFamily) dst.setAttribute('font-family', computed.fontFamily);
    if (computed.fontSize) dst.setAttribute('font-size', computed.fontSize);
    if (computed.fontWeight) dst.setAttribute('font-weight', computed.fontWeight);
    if (computed.textAnchor) dst.setAttribute('text-anchor', computed.textAnchor);
  } else if (tag === 'path' || tag === 'circle' || tag === 'rect' || tag === 'line' || tag === 'g') {
    if (!dst.getAttribute('fill') && computed.fill) dst.setAttribute('fill', computed.fill);
    if (!dst.getAttribute('stroke') && computed.stroke && computed.stroke !== 'none') {
      dst.setAttribute('stroke', computed.stroke);
    }
    if (!dst.getAttribute('opacity') && computed.opacity && computed.opacity !== '1') {
      dst.setAttribute('opacity', computed.opacity);
    }
  }
  const srcChildren = src.children;
  const dstChildren = dst.children;
  const count = Math.min(srcChildren.length, dstChildren.length);
  for (let i = 0; i < count; i++) {
    inlineSvgStyles(srcChildren[i], dstChildren[i]);
  }
}

function exportChartImage(
  chartBody: HTMLElement | null,
  title: string,
  subtitle: string | undefined,
  csvRows: Array<Array<string | number>> | undefined,
  filename: string,
  format: 'png' | 'jpg'
) {
  if (!chartBody) return;
  const svgEl = chartBody.querySelector('svg');
  const scale = 2;
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';

  if (svgEl) {
    const cloned = svgEl.cloneNode(true) as SVGSVGElement;
    inlineSvgStyles(svgEl, cloned);
    const bbox = svgEl.getBoundingClientRect();
    const svgW = Math.max(320, Math.round(bbox.width || Number(svgEl.getAttribute('width')) || 640));
    const svgH = Math.max(180, Math.round(bbox.height || Number(svgEl.getAttribute('height')) || 280));
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloned.setAttribute('width', String(svgW));
    cloned.setAttribute('height', String(svgH));
    if (!cloned.getAttribute('viewBox')) {
      cloned.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
    }
    const xml = new XMLSerializer().serializeToString(cloned);
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const pad = 28;
      const headerH = 54;
      const footerH = 26;
      const canvasW = Math.max(540, svgW + pad * 2);
      const canvasH = svgH + pad * 2 + headerH + footerH;
      const canvas = document.createElement('canvas');
      canvas.width = canvasW * scale;
      canvas.height = canvasH * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasW, canvasH);

        ctx.fillStyle = '#0B5D38';
        ctx.fillRect(0, 0, canvasW, 4);

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 16px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
        ctx.fillText(title, pad, pad + 16);
        if (subtitle) {
          ctx.fillStyle = '#64748b';
          ctx.font = '400 12px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
          ctx.fillText(subtitle, pad, pad + 36);
        }

        const drawX = Math.round((canvasW - svgW) / 2);
        ctx.drawImage(img, drawX, pad + headerH, svgW, svgH);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '400 11px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
        ctx.fillText('সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প · বন্দর, নারায়ণগঞ্জ', pad, pad + headerH + svgH + 18);

        const outUrl = canvas.toDataURL(mime, 0.94);
        const a = document.createElement('a');
        a.href = outUrl;
        a.download = `${filename}.${format}`;
        a.click();
      }
      URL.revokeObjectURL(svgUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
    };
    img.src = svgUrl;
    return;
  }

  // Fallback for HTML-based bar/progress charts: draw a crisp vector summary card on canvas
  const rows = csvRows && csvRows.length > 0 ? csvRows : [[title]];
  const cardW = 820;
  const rowH = 32;
  const headerH = 76;
  const footerH = 36;
  const cardH = headerH + rows.length * rowH + footerH;
  const canvas = document.createElement('canvas');
  canvas.width = cardW * scale;
  canvas.height = cardH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cardW, cardH);

  ctx.fillStyle = '#0B5D38';
  ctx.fillRect(0, 0, cardW, 5);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 17px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillText(title, 28, 36);
  if (subtitle) {
    ctx.fillStyle = '#64748b';
    ctx.font = '400 12px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
    ctx.fillText(subtitle, 28, 56);
  }

  const usableW = cardW - 56;
  rows.forEach((r, idx) => {
    const y = headerH + idx * rowH;
    if (idx === 0) {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(28, y, usableW, rowH - 2);
      ctx.fillStyle = '#334155';
      ctx.font = '700 12px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
    } else {
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(28, y + rowH - 2);
      ctx.lineTo(cardW - 28, y + rowH - 2);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = '500 12px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
    }
    const cols = Math.max(1, r.length);
    const firstColW = cols > 2 ? usableW * 0.36 : usableW / cols;
    const otherColW = cols > 1 ? (usableW - firstColW) / (cols - 1) : usableW;
    r.forEach((cell, cIdx) => {
      const colX = 36 + (cIdx === 0 ? 0 : firstColW + otherColW * (cIdx - 1));
      const maxChars = cIdx === 0 ? 34 : 22;
      ctx.fillText(String(cell ?? '').slice(0, maxChars), colX, y + 20);
    });
  });

  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 11px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillText('সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প · বন্দর, নারায়ণগঞ্জ', 28, cardH - 14);

  const outUrl = canvas.toDataURL(mime, 0.94);
  const a = document.createElement('a');
  a.href = outUrl;
  a.download = `${filename}.${format}`;
  a.click();
}

export function ChartFrame({
  title,
  subtitle,
  filename,
  csvRows,
  rightExtra,
  children,
}: {
  title: string;
  subtitle?: string;
  filename: string;
  csvRows?: Array<Array<string | number>>;
  rightExtra?: ReactNode;
  children: ReactNode;
}) {
  const bodyRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="no-print flex flex-wrap items-center gap-1.5 shrink-0">
          {rightExtra}
          <div className="inline-flex items-center border border-slate-200 bg-slate-50 rounded-lg p-0.5 text-[11px] font-medium text-slate-600">
            <button
              type="button"
              onClick={() => exportChartImage(bodyRef.current, title, subtitle, csvRows, filename, 'png')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white hover:text-slate-900 transition-colors"
              title="PNG ছবি ডাউনলোড"
            >
              <Download className="w-3 h-3" />
              PNG
            </button>
            <button
              type="button"
              onClick={() => exportChartImage(bodyRef.current, title, subtitle, csvRows, filename, 'jpg')}
              className="px-2 py-1 rounded-md hover:bg-white hover:text-slate-900 transition-colors"
              title="JPG ছবি ডাউনলোড"
            >
              JPG
            </button>
            {csvRows && csvRows.length > 0 && (
              <button
                type="button"
                onClick={() => downloadCsvRows(filename, csvRows)}
                className="px-2 py-1 rounded-md hover:bg-white hover:text-[#0B5D38] transition-colors"
                title="Excel/CSV ডেটা ডাউনলোড"
              >
                CSV
              </button>
            )}
          </div>
        </div>
      </div>
      <div ref={bodyRef}>{children}</div>
    </div>
  );
}

/** মাসের লেবেল (নাম + প্রয়োজনে বছর) — বার ও লাইন একই x-অবস্থানে */
function MonthTicks({
  labels,
  cx,
  bandW,
  baseY,
}: {
  labels: string[];
  cx: (i: number) => number;
  bandW: number;
  baseY: number;
}) {
  const skip = bandW < 34 ? 2 : 1;
  let prevYear = '';
  return (
    <g className="fill-slate-600" fontSize="11" textAnchor="middle">
      {labels.map((label, i) => {
        const { name, year } = splitMonthLabel(label);
        const showYear = Boolean(year) && (i === 0 || name === 'জানু' || year !== prevYear);
        if (year) prevYear = year;
        if (i % skip !== 0 && i !== labels.length - 1) return null;
        return (
          <g key={`${label}-${i}`}>
            <text x={cx(i)} y={baseY + 15}>
              {name}
            </text>
            {showYear && (
              <text x={cx(i)} y={baseY + 28} className="fill-slate-400" fontSize="10">
                {toBanglaDigits(year)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Cashflow bar + trend                                                */
/* ------------------------------------------------------------------ */

export function CashflowChart({
  data,
  onSelectMonth,
}: {
  data: CashflowPoint[];
  onSelectMonth?: (point: CashflowPoint) => void;
}) {
  const [wrapRef, width] = useChartWidth();
  const { ref: revealRef, animate: revealAnim } = useRevealOnce('cashflow');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safeData: CashflowPoint[] =
    data.length > 0 ? data : [{ month: 'চলতি মাস', collected: 0, disbursed: 0 }];
  const hasPartial = safeData.some((d) => d.partial);

  const totalCollectedPeriod = safeData.reduce((s, d) => s + Number(d.collected || 0), 0);
  const totalDisbursedPeriod = safeData.reduce((s, d) => s + Number(d.disbursed || 0), 0);
  const netPeriod = totalCollectedPeriod - totalDisbursedPeriod;

  const { max, ticks } = niceScale(Math.max(...safeData.flatMap((d) => [d.collected, d.disbursed])), 4);
  const H = 270;
  const ml = 62;
  const mr = 8;
  const mt = 10;
  const mb = 40;
  const plotW = width - ml - mr;
  const plotH = H - mt - mb;
  const bandW = plotW / safeData.length;
  const barW = Math.min(18, Math.max(5, bandW * 0.3));
  const yOf = (v: number) => mt + plotH - (v / max) * plotH;
  const cx = (i: number) => ml + bandW * i + bandW / 2;
  const baseY = mt + plotH;

  const complete = safeData.map((d, i) => ({ d, i })).filter(({ d }) => !d.partial);
  const trend = complete.map(({ d, i }) => ({ x: cx(i), y: yOf(d.collected) }));
  const trendPath = buildSmoothPath(trend);
  const trendArea =
    trend.length > 1
      ? `${trendPath} L ${trend[trend.length - 1].x.toFixed(1)} ${baseY} L ${trend[0].x.toFixed(1)} ${baseY} Z`
      : '';
  const partialIdx = safeData.findIndex((d) => d.partial);
  const bridge =
    partialIdx > 0 && trend.length > 0
      ? `M ${trend[trend.length - 1].x.toFixed(1)} ${trend[trend.length - 1].y.toFixed(1)} L ${cx(partialIdx).toFixed(1)} ${yOf(safeData[partialIdx].collected).toFixed(1)}`
      : '';

  const hp = hoverIdx !== null ? safeData[hoverIdx] : null;
  const csvRows: Array<Array<string | number>> = [
    ['মাস', 'কিস্তি আদায় (৳)', 'ঋণ বিতরণ (৳)', 'নিট প্রবাহ (৳)', 'অবস্থা'],
    ...safeData.map((d) => [
      d.month,
      d.collected,
      d.disbursed,
      d.collected - d.disbursed,
      d.partial ? 'চলমান (আংশিক)' : 'সম্পূর্ণ',
    ]),
  ];

  return (
    <ChartFrame
      title="মাসিক ঋণ বিতরণ ও কিস্তি আদায় প্রবাহ"
      subtitle={`সর্বশেষ ${toBanglaDigits(safeData.length)} মাসের নগদ আদায় ও বিতরণের তুলনা (টাকায়)${hasPartial ? ' · চলতি মাস আংশিক' : ''}${onSelectMonth ? ' · রসিদ দেখতে মাসে ক্লিক করুন' : ''}`}
      filename="surjodoy-monthly-cashflow"
      csvRows={csvRows}
      rightExtra={
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600 mr-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0B5D38]" />
            কিস্তি আদায়
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F58220]" />
            ঋণ বিতরণ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#0284C7] rounded-full" />
            প্রবণতা
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3 p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
        <div className="flex sm:block items-center justify-between">
          <span className="text-slate-500 block text-[11px]">প্রদর্শিত আদায়</span>
          <span className="font-num tabular-nums font-bold text-[#0B5D38]">{formatBDT(totalCollectedPeriod)}</span>
        </div>
        <div className="flex sm:block items-center justify-between">
          <span className="text-slate-500 block text-[11px]">প্রদর্শিত বিতরণ</span>
          <span className="font-num tabular-nums font-bold text-[#F58220]">{formatBDT(totalDisbursedPeriod)}</span>
        </div>
        <div className="flex sm:block items-center justify-between">
          <span className="text-slate-500 block text-[11px]">নিট প্রবাহ (আদায় − বিতরণ)</span>
          <span
            className={`font-num tabular-nums font-bold ${netPeriod >= 0 ? 'text-sky-700' : 'text-red-700'}`}
          >
            {netPeriod >= 0 ? '+' : '-'}
            {formatBDT(Math.abs(netPeriod))}
          </span>
        </div>
      </div>

      <div ref={revealRef}>
      <div ref={wrapRef} className="relative w-full" onMouseLeave={() => setHoverIdx(null)}>
        <svg width={width} height={H} role="img" aria-label="মাসভিত্তিক কিস্তি আদায় ও ঋণ বিতরণের বার চার্ট">
          <defs>
            <linearGradient id="surjodoy-collect-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0284C7" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((t) => (
            <g key={t}>
              <line x1={ml} x2={width - mr} y1={yOf(t)} y2={yOf(t)} stroke={t === 0 ? '#CBD5E1' : '#E2E8F0'} strokeDasharray={t === 0 ? undefined : '4 4'} />
              <text x={ml - 8} y={yOf(t) + 4} textAnchor="end" fontSize="10" className="fill-slate-400 font-num tabular-nums">
                {formatAxisBDT(t)}
              </text>
            </g>
          ))}

          {safeData.map((d, i) => {
            const active = hoverIdx === i;
            const hC = Math.max(0, baseY - yOf(d.collected));
            const hD = Math.max(0, baseY - yOf(d.disbursed));
            const op = d.partial ? 0.5 : 1;
            return (
              <g key={`${d.month}-${i}`}>
                {active && <rect x={ml + bandW * i} y={mt} width={bandW} height={plotH} fill="#F1F5F9" />}
                <rect
                  x={cx(i) - barW - 1}
                  y={baseY - hC}
                  width={barW}
                  height={hC}
                  rx={2}
                  fill={active ? '#074227' : '#0B5D38'}
                  opacity={op}
                  className={revealAnim ? 'anim-svg-bar-y' : undefined}
                />
                <rect
                  x={cx(i) + 1}
                  y={baseY - hD}
                  width={barW}
                  height={hD}
                  rx={2}
                  fill={active ? '#EA6A0A' : '#F58220'}
                  opacity={op}
                  className={revealAnim ? 'anim-svg-bar-y' : undefined}
                />
                {d.partial && (
                  <text x={cx(i)} y={mt + 10} textAnchor="middle" fontSize="10" className="fill-slate-500">
                    চলমান
                  </text>
                )}
              </g>
            );
          })}

          {trendArea && <path d={trendArea} fill="url(#surjodoy-collect-grad)" />}
          {trendPath && <path d={trendPath} fill="none" stroke="#0284C7" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />}
          {bridge && <path d={bridge} fill="none" stroke="#0284C7" strokeWidth="1.6" strokeDasharray="3 4" opacity="0.6" />}
          {trend.length > 0 && (
            <circle cx={trend[trend.length - 1].x} cy={trend[trend.length - 1].y} r="4" fill="#0284C7" stroke="#fff" strokeWidth="1.5" />
          )}

          <MonthTicks labels={safeData.map((d) => d.month)} cx={cx} bandW={bandW} baseY={baseY} />

          {safeData.map((d, i) => (
            <rect
              key={`hit-${i}`}
              x={ml + bandW * i}
              y={mt}
              width={bandW}
              height={plotH + mb}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => {
                setHoverIdx(i);
                onSelectMonth?.(d);
              }}
            />
          ))}
        </svg>

        {hp && hoverIdx !== null && (
          <div
            className="absolute top-0 z-30 bg-slate-900 text-white text-xs rounded-lg px-3 py-2 shadow-lg whitespace-nowrap pointer-events-none"
            style={{ left: Math.min(Math.max(cx(hoverIdx), 84), width - 84), transform: 'translateX(-50%)' }}
          >
            <div className="font-semibold mb-1 text-slate-200">
              {hp.month}
              {hp.partial ? ' (চলমান)' : ''}
            </div>
            <div className="font-num tabular-nums text-emerald-300">আদায়: {formatBDT(hp.collected)}</div>
            <div className="font-num tabular-nums text-orange-300">বিতরণ: {formatBDT(hp.disbursed)}</div>
            <div className="font-num tabular-nums text-sky-300 border-t border-slate-700 mt-1 pt-1">
              নিট: {hp.collected - hp.disbursed >= 0 ? '+' : '-'}
              {formatBDT(Math.abs(hp.collected - hp.disbursed))}
            </div>
            {onSelectMonth && (
              <div className="text-[10px] text-slate-400 mt-1">ক্লিক করলে রসিদ তালিকা খুলবে</div>
            )}
          </div>
        )}
      </div>
      </div>
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Collected vs disbursed trend lines                                  */
/* ------------------------------------------------------------------ */

export function MonthlyRecoveryCurveChart({
  data,
  onSelectMonth,
}: {
  data: CashflowPoint[];
  onSelectMonth?: (point: CashflowPoint) => void;
}) {
  const [wrapRef, width] = useChartWidth();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safeData: CashflowPoint[] =
    data.length > 0 ? data : [{ month: 'চলতি মাস', collected: 0, disbursed: 0 }];

  const { max, ticks } = niceScale(Math.max(...safeData.flatMap((d) => [d.collected, d.disbursed])), 4);
  const H = 210;
  const ml = 62;
  const mr = 12;
  const mt = 10;
  const mb = 40;
  const plotW = width - ml - mr;
  const plotH = H - mt - mb;
  const bandW = plotW / safeData.length;
  const yOf = (v: number) => mt + plotH - (v / max) * plotH;
  const cx = (i: number) => ml + bandW * i + bandW / 2;
  const baseY = mt + plotH;

  const complete = safeData.map((d, i) => ({ d, i })).filter(({ d }) => !d.partial);
  const cPts = complete.map(({ d, i }) => ({ x: cx(i), y: yOf(d.collected) }));
  const dPts = complete.map(({ d, i }) => ({ x: cx(i), y: yOf(d.disbursed) }));
  const cLine = buildSmoothPath(cPts);
  const dLine = buildSmoothPath(dPts);
  const cArea =
    cPts.length > 1 ? `${cLine} L ${cPts[cPts.length - 1].x.toFixed(1)} ${baseY} L ${cPts[0].x.toFixed(1)} ${baseY} Z` : '';

  const completeOnly = safeData.filter((d) => !d.partial);
  const avgCollected = Math.round(
    completeOnly.reduce((s, d) => s + Number(d.collected || 0), 0) / Math.max(1, completeOnly.length)
  );
  const partialIdx = safeData.findIndex((d) => d.partial);
  const bridge = (key: 'collected' | 'disbursed', pts: Array<{ x: number; y: number }>, color: string) =>
    partialIdx > 0 && pts.length > 0 ? (
      <path
        d={`M ${pts[pts.length - 1].x.toFixed(1)} ${pts[pts.length - 1].y.toFixed(1)} L ${cx(partialIdx).toFixed(1)} ${yOf(safeData[partialIdx][key]).toFixed(1)}`}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeDasharray="3 4"
        opacity="0.6"
      />
    ) : null;

  const hp = hoverIdx !== null ? safeData[hoverIdx] : null;
  const csvRows: Array<Array<string | number>> = [
    ['মাস', 'আদায় (৳)', 'বিতরণ (৳)', 'অবস্থা'],
    ...safeData.map((d) => [d.month, d.collected, d.disbursed, d.partial ? 'চলমান' : 'সম্পূর্ণ']),
  ];

  return (
    <ChartFrame
      title="আদায় বনাম বিতরণ প্রবণতা"
      subtitle={`সম্পূর্ণ মাসের গড় মাসিক আদায়: ${formatBDT(avgCollected)}${partialIdx >= 0 ? ' · চলতি মাস বাদে' : ''}`}
      filename="surjodoy-recovery-trend"
      csvRows={csvRows}
      rightExtra={
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 mr-1">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D38]" />
            আদায়
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F58220]" />
            বিতরণ
          </span>
        </div>
      }
    >
      <div ref={wrapRef} className="relative w-full" onMouseLeave={() => setHoverIdx(null)}>
        <svg width={width} height={H} role="img" aria-label="আদায় ও বিতরণের মাসভিত্তিক প্রবণতা রেখা">
          <defs>
            <linearGradient id="surjodoy-emerald-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0B5D38" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0B5D38" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={ml} x2={width - mr} y1={yOf(t)} y2={yOf(t)} stroke={t === 0 ? '#CBD5E1' : '#E2E8F0'} strokeDasharray={t === 0 ? undefined : '4 4'} />
              <text x={ml - 8} y={yOf(t) + 4} textAnchor="end" fontSize="10" className="fill-slate-400 font-num tabular-nums">
                {formatAxisBDT(t)}
              </text>
            </g>
          ))}
          {cArea && <path d={cArea} fill="url(#surjodoy-emerald-area)" />}
          {dLine && <path d={dLine} fill="none" stroke="#F58220" strokeWidth="2" strokeLinecap="round" />}
          {cLine && <path d={cLine} fill="none" stroke="#0B5D38" strokeWidth="2.6" strokeLinecap="round" />}
          {bridge('disbursed', dPts, '#F58220')}
          {bridge('collected', cPts, '#0B5D38')}

          {safeData.map((d, i) => {
            const active = hoverIdx === i;
            return (
              <g key={`${d.month}-${i}`}>
                {active && <line x1={cx(i)} x2={cx(i)} y1={mt} y2={baseY} stroke="#CBD5E1" />}
                <circle
                  cx={cx(i)}
                  cy={yOf(d.disbursed)}
                  r={active ? 4.5 : 3}
                  fill={d.partial ? '#ffffff' : '#F58220'}
                  stroke="#F58220"
                  strokeWidth="1.6"
                />
                <circle
                  cx={cx(i)}
                  cy={yOf(d.collected)}
                  r={active ? 5.5 : 3.8}
                  fill={d.partial ? '#ffffff' : active ? '#0B5D38' : '#ffffff'}
                  stroke="#0B5D38"
                  strokeWidth="2"
                />
              </g>
            );
          })}

          <MonthTicks labels={safeData.map((d) => d.month)} cx={cx} bandW={bandW} baseY={baseY} />

          {safeData.map((d, i) => (
            <rect
              key={`hit-${i}`}
              x={ml + bandW * i}
              y={mt}
              width={bandW}
              height={plotH + mb}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onClick={() => {
                setHoverIdx(i);
                onSelectMonth?.(d);
              }}
            />
          ))}
        </svg>

        {hp && hoverIdx !== null && (
          <div
            className="absolute top-0 z-30 bg-slate-900 text-white text-[11px] rounded-lg px-3 py-1.5 shadow-lg whitespace-nowrap pointer-events-none"
            style={{ left: Math.min(Math.max(cx(hoverIdx), 80), width - 80), transform: 'translateX(-50%)' }}
          >
            <div className="font-semibold text-slate-200">
              {hp.month}
              {hp.partial ? ' (চলমান)' : ''}
            </div>
            <div className="font-num tabular-nums text-emerald-300">আদায়: {formatBDT(hp.collected)}</div>
            <div className="font-num tabular-nums text-orange-300">বিতরণ: {formatBDT(hp.disbursed)}</div>
          </div>
        )}
      </div>
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Running Month Donut Chart                                           */
/* ------------------------------------------------------------------ */

export function RunningMonthDonutChart({
  paidCount,
  unpaidCount,
  runningMonth,
  onSelectStatus,
}: {
  paidCount: number;
  unpaidCount: number;
  runningMonth: string;
  onSelectStatus?: (status: 'paid_month' | 'unpaid_month') => void;
}) {
  const [hovered, setHovered] = useState<'paid' | 'unpaid' | null>(null);
  const { ref: revealRef, animate: revealAnim, sweepReady } = useRevealOnce('running-month-donut');
  const total = Math.max(1, paidCount + unpaidCount);
  const paidPct = Math.round((paidCount / total) * 100);
  const unpaidPct = Math.max(0, 100 - paidPct);

  const r = 46;
  const circ = 2 * Math.PI * r;
  const paidLen = (paidCount / total) * circ;
  const unpaidLen = (unpaidCount / total) * circ;

  // চলতি মাস এখনো শেষ হয়নি — "জমা করেনি" না বলে "এখনো জমা হয়নি" (অ্যাম্বার) দেখানো হয়;
  // লাল শুধু শেষ হয়ে যাওয়া মাসের জন্য।
  const isOngoing = runningMonth === currentYmDhaka();
  const dayOfMonth = Number(new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(8, 10));
  const unpaidColor = isOngoing ? '#D97706' : '#DC2626';
  const unpaidTrack = isOngoing ? '#FEF3C7' : '#FEE2E2';
  const unpaidLabel = isOngoing ? 'এখনো জমা হয়নি' : 'জমা করেনি';

  const centerPct = hovered === 'unpaid' ? unpaidPct : paidPct;
  const centerLbl = hovered === 'unpaid' ? unpaidLabel : 'আদায় হার';

  return (
    <div ref={revealRef} className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke={unpaidTrack} strokeWidth="15" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#0B5D38"
            strokeWidth={hovered === 'paid' ? '18' : '15'}
            strokeDasharray={`${sweepReady ? paidLen : 0} ${circ}`}
            strokeDashoffset={0}
            style={
              revealAnim
                ? { transition: 'stroke-dasharray 450ms ease-out, stroke-width 150ms ease-out' }
                : undefined
            }
            className="transition-[stroke-width] duration-150 cursor-pointer"
            onMouseEnter={() => setHovered('paid')}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelectStatus?.('paid_month')}
          />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={unpaidColor}
            strokeWidth={hovered === 'unpaid' ? '18' : '15'}
            strokeDasharray={`${sweepReady ? unpaidLen : 0} ${circ}`}
            strokeDashoffset={sweepReady ? -paidLen : 0}
            style={
              revealAnim
                ? {
                    transition:
                      'stroke-dasharray 450ms ease-out, stroke-dashoffset 450ms ease-out, stroke-width 150ms ease-out',
                  }
                : undefined
            }
            className="transition-[stroke-width] duration-150 cursor-pointer"
            onMouseEnter={() => setHovered('unpaid')}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelectStatus?.('unpaid_month')}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span
            className={`text-xl font-bold font-num tabular-nums ${
              hovered === 'unpaid' ? (isOngoing ? 'text-amber-600' : 'text-red-600') : 'text-[#0B5D38]'
            }`}
          >
            {toBanglaDigits(centerPct)}%
          </span>
          <span className="text-[11px] text-slate-500">{centerLbl}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5 text-xs">
        <div className="flex items-center justify-between text-[11px] text-slate-500 pb-1 border-b border-slate-100">
          <span>
            রানিং মাস: {formatBanglaMonthYm(runningMonth)}
            {isOngoing ? ` (${toBanglaDigits(dayOfMonth)} তারিখ পর্যন্ত)` : ''}
          </span>
          <span className="font-num tabular-nums font-semibold text-slate-700">
            মোট {toBanglaDigits(paidCount + unpaidCount)}টি চলমান
          </span>
        </div>
        <button
          type="button"
          onMouseEnter={() => setHovered('paid')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => onSelectStatus?.('paid_month')}
          className="w-full flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-emerald-50/70 cursor-pointer text-left"
        >
          <span className="flex items-center gap-2 font-medium text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D38]" />
            জমা করেছে
          </span>
          <span className="font-num tabular-nums font-bold text-[#0B5D38]">
            {toBanglaDigits(paidCount)}টি ({toBanglaDigits(paidPct)}%)
          </span>
        </button>
        <button
          type="button"
          onMouseEnter={() => setHovered('unpaid')}
          onMouseLeave={() => setHovered(null)}
          onClick={() => onSelectStatus?.('unpaid_month')}
          className={`w-full flex items-center justify-between py-1.5 px-2 rounded-lg ${isOngoing ? 'bg-amber-50/70 hover:bg-amber-100/70' : 'bg-red-50/60 hover:bg-red-100/70'} cursor-pointer text-left`}
        >
          <span className={`flex items-center gap-2 font-bold ${isOngoing ? 'text-amber-700' : 'text-red-700'}`}>
            <span className="relative flex h-2.5 w-2.5">
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isOngoing ? 'bg-amber-500' : 'bg-red-600'}`} />
            </span>
            {unpaidLabel}
          </span>
          <span className={`font-num tabular-nums font-bold ${isOngoing ? 'text-amber-600' : 'text-red-600'}`}>
            {toBanglaDigits(unpaidCount)}টি ({toBanglaDigits(unpaidPct)}%)
          </span>
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Portfolio Donut Chart                                               */
/* ------------------------------------------------------------------ */

export function PortfolioDonutChart({
  activeLoans,
  closedLoans,
  overdueLoans,
  onSelectSlice,
}: {
  activeLoans: number;
  closedLoans: number;
  overdueLoans: number;
  onSelectSlice?: (slice: 'active' | 'closed' | 'overdue') => void;
}) {
  const [hoveredSlice, setHoveredSlice] = useState<'active' | 'closed' | 'overdue' | null>(null);
  const { ref: revealRef, animate: revealAnim, sweepReady } = useRevealOnce('portfolio-donut');
  // Server's activeLoans includes overdue loans (status = 'active'), so separate them to prevent double-counting
  const safeOverdue = Math.max(0, Math.min(activeLoans, overdueLoans));
  const regularActive = Math.max(0, activeLoans - safeOverdue);
  const realTotal = regularActive + closedLoans + safeOverdue;
  const total = Math.max(1, realTotal);
  const r = 46;
  const circ = 2 * Math.PI * r;

  const activeLen = (regularActive / total) * circ;
  const closedLen = (closedLoans / total) * circ;
  const overdueLen = (safeOverdue / total) * circ;

  const regularPct = Math.round(((regularActive + closedLoans) / total) * 100);
  const centerValue =
    hoveredSlice === 'active'
      ? `${toBanglaDigits(Math.round((regularActive / total) * 100))}%`
      : hoveredSlice === 'closed'
      ? `${toBanglaDigits(Math.round((closedLoans / total) * 100))}%`
      : hoveredSlice === 'overdue'
      ? `${toBanglaDigits(Math.round((safeOverdue / total) * 100))}%`
      : `${toBanglaDigits(realTotal)}টি`;
  const centerLabel =
    hoveredSlice === 'active'
      ? 'চলমান (নিয়মিত)'
      : hoveredSlice === 'closed'
      ? 'পরিশোধিত'
      : hoveredSlice === 'overdue'
      ? 'মেয়াদোত্তীর্ণ'
      : 'মোট ঋণ';

  return (
    <div ref={revealRef} className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="#E2E8F0" strokeWidth="15" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#0B5D38"
            strokeWidth={hoveredSlice === 'active' ? '18' : '15'}
            strokeDasharray={`${sweepReady ? activeLen : 0} ${circ}`}
            strokeDashoffset={0}
            style={
              revealAnim
                ? { transition: 'stroke-dasharray 450ms ease-out, stroke-width 150ms ease-out' }
                : undefined
            }
            className="transition-[stroke-width] duration-150 cursor-pointer"
            onMouseEnter={() => setHoveredSlice('active')}
            onMouseLeave={() => setHoveredSlice(null)}
            onClick={() => onSelectSlice?.('active')}
          />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#0284C7"
            strokeWidth={hoveredSlice === 'closed' ? '18' : '15'}
            strokeDasharray={`${sweepReady ? closedLen : 0} ${circ}`}
            strokeDashoffset={sweepReady ? -activeLen : 0}
            style={
              revealAnim
                ? {
                    transition:
                      'stroke-dasharray 450ms ease-out, stroke-dashoffset 450ms ease-out, stroke-width 150ms ease-out',
                  }
                : undefined
            }
            className="transition-[stroke-width] duration-150 cursor-pointer"
            onMouseEnter={() => setHoveredSlice('closed')}
            onMouseLeave={() => setHoveredSlice(null)}
            onClick={() => onSelectSlice?.('closed')}
          />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#DC2626"
            strokeWidth={hoveredSlice === 'overdue' ? '18' : '15'}
            strokeDasharray={`${sweepReady ? overdueLen : 0} ${circ}`}
            strokeDashoffset={sweepReady ? -(activeLen + closedLen) : 0}
            style={
              revealAnim
                ? {
                    transition:
                      'stroke-dasharray 450ms ease-out, stroke-dashoffset 450ms ease-out, stroke-width 150ms ease-out',
                  }
                : undefined
            }
            className="transition-[stroke-width] duration-150 cursor-pointer"
            onMouseEnter={() => setHoveredSlice('overdue')}
            onMouseLeave={() => setHoveredSlice(null)}
            onClick={() => onSelectSlice?.('overdue')}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xl font-bold font-num tabular-nums text-slate-900">
            {centerValue}
          </span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5 text-xs">
        <button
          type="button"
          onMouseEnter={() => setHoveredSlice('active')}
          onMouseLeave={() => setHoveredSlice(null)}
          onClick={() => onSelectSlice?.('active')}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-slate-50 border-b border-slate-100 cursor-pointer text-left"
        >
          <span className="flex items-center gap-2 text-slate-700 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D38]" />
            চলমান (নিয়মিত)
          </span>
          <span className="font-num tabular-nums font-bold text-slate-900">
            {toBanglaDigits(regularActive)}টি ({toBanglaDigits(Math.round((regularActive / total) * 100))}%)
          </span>
        </button>
        <button
          type="button"
          onMouseEnter={() => setHoveredSlice('closed')}
          onMouseLeave={() => setHoveredSlice(null)}
          onClick={() => onSelectSlice?.('closed')}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-slate-50 border-b border-slate-100 cursor-pointer text-left"
        >
          <span className="flex items-center gap-2 text-slate-700 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
            পরিশোধিত ঋণ
          </span>
          <span className="font-num tabular-nums font-bold text-sky-700">
            {toBanglaDigits(closedLoans)}টি ({toBanglaDigits(Math.round((closedLoans / total) * 100))}%)
          </span>
        </button>
        <button
          type="button"
          onMouseEnter={() => setHoveredSlice('overdue')}
          onMouseLeave={() => setHoveredSlice(null)}
          onClick={() => onSelectSlice?.('overdue')}
          className="w-full flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-red-50/60 cursor-pointer text-left"
        >
          <span className="flex items-center gap-2 text-red-700 font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
            মেয়াদোত্তীর্ণ বকেয়া
          </span>
          <span className="font-num tabular-nums font-bold text-red-700">
            {toBanglaDigits(safeOverdue)}টি ({toBanglaDigits(Math.round((safeOverdue / total) * 100))}%)
          </span>
        </button>
        <div className="flex items-center justify-between pt-2 px-2.5 text-[11px] text-slate-500">
          <span>মোট চলমান (বকেয়াসহ): {toBanglaDigits(activeLoans)}টি · নিয়মিত হার</span>
          <span className="font-num tabular-nums font-semibold text-slate-700">{toBanglaDigits(regularPct)}%</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fund Utilization Chart                                              */
/* ------------------------------------------------------------------ */

export function FundUtilizationChart({
  totalCapital,
  totalDisbursed,
  totalPayable,
  totalCollected,
  totalDue,
  overdueDueAmount = 0,
  currentBalance,
}: {
  totalCapital: number;
  totalDisbursed: number;
  totalPayable: number;
  totalCollected: number;
  totalDue: number;
  overdueDueAmount?: number;
  currentBalance: number;
}) {
  const { ref: revealRef, animate: revealAnim } = useRevealOnce('fund-utilization');
  const maxVal = Math.max(100000, totalPayable, totalDisbursed, totalCollected, totalCapital, totalDue);
  const recoveryPct = totalPayable > 0 ? Math.round((totalCollected / totalPayable) * 100) : 0;

  const rows = [
    { label: 'মোট পুঁজি তহবিল (মূলধন + সঞ্চয়)', amount: totalCapital, color: 'bg-slate-800', note: 'তহবিল ভিত্তি' },
    { label: 'মোট ঋণ বিতরণ (আসল)', amount: totalDisbursed, color: 'bg-[#0284C7]', note: 'মাঠে প্রদত্ত' },
    { label: 'মুনাফাসহ মোট প্রদেয় পাওনা', amount: totalPayable, color: 'bg-slate-500', note: '২০% সার্ভিস চার্জসহ' },
    { label: 'মোট কিস্তি আদায়', amount: totalCollected, color: 'bg-[#0B5D38]', note: `${toBanglaDigits(recoveryPct)}% আদায়` },
    {
      label: 'অনাদায়ী স্থিতি (Outstanding)',
      amount: totalDue,
      color: overdueDueAmount > 0 ? 'bg-amber-600' : 'bg-amber-500',
      note:
        overdueDueAmount > 0
          ? `বকেয়াসহ মোট অনাদায়ী · এর মধ্যে ${formatBDT(overdueDueAmount)} মেয়াদোত্তীর্ণ`
          : 'মাঠে প্রাপ্য কিস্তি (সব নিয়মিত)',
    },
    {
      label: 'হাতে নগদ স্থিতি',
      amount: currentBalance,
      color: currentBalance >= 0 ? 'bg-emerald-600' : 'bg-red-600',
      note: currentBalance >= 0 ? 'বর্তমান ব্যালেন্স' : 'ঘাটতি / সমন্বয় প্রয়োজন',
    },
  ];

  const csvRows: Array<Array<string | number>> = [
    ['খাত', 'পরিমাণ (৳)', 'নোট'],
    ...rows.map((r) => [r.label, r.amount, r.note]),
  ];

  return (
    <ChartFrame
      title="তহবিল ব্যবহার ও আদায় অগ্রগতি"
      subtitle={`মোট প্রদেয় পাওনার বিপরীতে বর্তমান আদায় হার: ${toBanglaDigits(recoveryPct)}%`}
      filename="surjodoy-fund-utilization"
      csvRows={csvRows}
      rightExtra={
        <span className="font-num tabular-nums text-xs font-bold text-[#0B5D38] mr-1">
          আদায় {toBanglaDigits(recoveryPct)}%
        </span>
      }
    >
      <div ref={revealRef} className="space-y-3.5 pt-2 border-t border-slate-100">
        {rows.map((row) => {
          const pct = Math.max(2, Math.min(100, Math.round((Math.abs(row.amount) / maxVal) * 100)));
          const isRed = row.amount < 0;
          return (
            <div key={row.label} className={`space-y-1.5 ${isRed ? 'p-2.5 rounded-lg bg-red-50/70 border border-red-200' : ''}`}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className={`font-medium truncate flex items-center gap-1.5 ${isRed ? 'text-red-600 font-bold' : 'text-slate-700'}`}>
                  {isRed && (
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
                    </span>
                  )}
                  <span className="truncate">{row.label}</span>
                  <span className="text-[10px] text-slate-400 font-normal hidden sm:inline">· {row.note}</span>
                </div>
                <div
                  className={`font-num tabular-nums font-bold shrink-0 ${
                    isRed ? 'text-red-600' : 'text-slate-900'
                  }`}
                >
                  {row.amount < 0 ? '-' : ''}
                  {formatBDT(Math.abs(row.amount))}
                </div>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${row.color} ${revealAnim ? 'anim-bar-x' : ''}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Founder Capital Split Bar Chart                                     */
/* ------------------------------------------------------------------ */

export function FounderCapitalBarChart({
  investors,
  onOpenInvestors,
}: {
  investors: InvestorRecord[];
  onOpenInvestors?: () => void;
}) {
  const { ref: revealRef, animate: revealAnim } = useRevealOnce('founder-capital');
  const maxCapital = Math.max(100000, ...investors.map((i) => Number(i.invested_amount || 0)));
  const csvRows: Array<Array<string | number>> = [
    ['উদ্যোক্তা', 'প্রাথমিক মূলধন (৳)', 'মাসিক সঞ্চয় (৳)', 'মোট পুঁজি (৳)', 'শেয়ার (%)'],
    ...investors.map((inv) => [
      inv.full_name,
      Number(inv.initial_capital || 0),
      Number(inv.monthly_savings || 0),
      Number(inv.invested_amount || 0),
      inv.share_percent,
    ]),
  ];

  return (
    <ChartFrame
      title="উদ্যোক্তাদের মূলধন ও সঞ্চয় বণ্টন"
      subtitle="৫ জন উদ্যোক্তার মোট বিনিয়োগ ও সঞ্চয় অংশ"
      filename="surjodoy-founder-capital"
      csvRows={csvRows}
      rightExtra={
        onOpenInvestors ? (
          <button
            type="button"
            onClick={onOpenInvestors}
            className="text-xs font-semibold text-[#0B5D38] hover:underline mr-1"
          >
            বিস্তারিত
          </button>
        ) : null
      }
    >
      <div ref={revealRef} className="space-y-3.5">
        {investors.map((inv) => {
          const init = Number(inv.initial_capital || 0);
          const sav = Number(inv.monthly_savings || 0);
          const total = Number(inv.invested_amount || 0);
          const initPct = Math.round((init / maxCapital) * 100);
          const savPct = Math.round((sav / maxCapital) * 100);
          return (
            <div key={inv.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <button
                  type="button"
                  onClick={() => onOpenInvestors?.()}
                  className="font-semibold text-slate-800 hover:text-[#0B5D38] truncate text-left"
                >
                  {inv.full_name}{' '}
                  <span className="font-num tabular-nums text-[11px] font-normal text-slate-500">
                    ({toBanglaDigits(inv.share_percent)}%)
                  </span>
                </button>
                <div className="font-num tabular-nums font-bold text-slate-900 shrink-0">
                  {formatBDT(total)}
                </div>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                <div
                  className={`h-full bg-[#0B5D38] ${revealAnim ? 'anim-bar-x' : ''}`}
                  style={{ width: `${Math.min(100, initPct)}%` }}
                  title={`প্রাথমিক মূলধন: ${formatBDT(init)}`}
                />
                <div
                  className={`h-full bg-[#F58220] ${revealAnim ? 'anim-bar-x' : ''}`}
                  style={{ width: `${Math.min(100 - initPct, savPct)}%` }}
                  title={`মাসিক সঞ্চয়: ${formatBDT(sav)}`}
                />
              </div>
            </div>
          );
        })}
        <div className="flex items-center gap-4 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0B5D38]" />
            প্রাথমিক মূলধন
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F58220]" />
            মাসিক সঞ্চয়
          </span>
        </div>
      </div>
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Field Collector Performance Horizontal Bar Chart                    */
/* ------------------------------------------------------------------ */

export function CollectorPerformanceChart({
  collectors,
  onSelectCollector,
}: {
  collectors: Array<{ collector: string; installmentCount: number; totalCollected: number }>;
  onSelectCollector?: (collector: string) => void;
}) {
  const { ref: revealRef, animate: revealAnim } = useRevealOnce('collector-performance');
  const maxCollected = Math.max(1000, ...collectors.map((c) => Number(c.totalCollected || 0)));
  const csvRows: Array<Array<string | number>> = [
    ['আদায়কারী / কর্মকর্তা', 'কিস্তি রসিদ সংখ্যা', 'মোট আদায় (৳)'],
    ...collectors.map((c) => [c.collector, c.installmentCount, c.totalCollected]),
  ];

  return (
    <ChartFrame
      title="মাঠ কর্মকর্তাদের কিস্তি আদায় তুলনা"
      subtitle={onSelectCollector ? 'যেকোনো কর্মকর্তার নামে ক্লিক করে তাঁর আদায়কৃত রসিদ দেখুন' : 'কর্মকর্তা অনুযায়ী মোট কিস্তি আদায়'}
      filename="surjodoy-collector-performance"
      csvRows={csvRows}
    >
      {collectors.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400">কোনো আদায়কারীর রেকর্ড পাওয়া যায়নি।</div>
      ) : (
        <div ref={revealRef} className="space-y-2.5">
          {collectors.slice(0, 8).map((col) => {
            const pct = Math.max(4, Math.min(100, Math.round((col.totalCollected / maxCollected) * 100)));
            return (
              <button
                key={col.collector}
                type="button"
                onClick={() => onSelectCollector?.(col.collector)}
                className="w-full text-left group space-y-1 p-1.5 -mx-1.5 rounded-lg hover:bg-slate-50 dash-row-interactive"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 group-hover:text-[#0B5D38] truncate">
                    {col.collector}{' '}
                    <span className="font-num tabular-nums text-[11px] font-normal text-slate-500">
                      ({toBanglaDigits(col.installmentCount)}টি রসিদ)
                    </span>
                  </span>
                  <span className="font-num tabular-nums font-bold text-[#0B5D38] shrink-0">
                    {formatBDT(col.totalCollected)}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full bg-[#0B5D38] group-hover:bg-[#074227] rounded-full transition-colors ${revealAnim ? 'anim-bar-x' : ''}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Payment Method & Other Ledger Monthly Chart                         */
/* ------------------------------------------------------------------ */

const METHOD_META: Record<string, { label: string; color: string }> = {
  cash: { label: 'নগদ ক্যাশ (Cash)', color: 'bg-[#0B5D38]' },
  bkash: { label: 'বিকাশ (bKash)', color: 'bg-pink-600' },
  nagad: { label: 'নগদ (Nagad)', color: 'bg-[#F58220]' },
  rocket: { label: 'রকেট (Rocket)', color: 'bg-purple-600' },
  bank: { label: 'ব্যাংক ট্রান্সফার', color: 'bg-sky-600' },
  bangla_qr: { label: 'বাংলা QR', color: 'bg-emerald-500' },
};

export function PaymentMethodAndLedgerChart({
  paymentMethodStats,
  otherLedgerMonthlySeries,
}: {
  paymentMethodStats: Array<{ method: string; count: number; total: number }>;
  otherLedgerMonthlySeries: Array<{ month: string; income: number; expense: number }>;
}) {
  const [hoverLedgerIdx, setHoverLedgerIdx] = useState<number | null>(null);
  const { ref: pmRevealRef, animate: pmRevealAnim } = useRevealOnce('payment-methods');
  const { ref: ledgerRevealRef, animate: ledgerRevealAnim } = useRevealOnce('other-ledger-monthly');
  const totalMethodAmount = Math.max(
    1,
    paymentMethodStats.reduce((s, m) => s + Number(m.total || 0), 0)
  );
  const safeLedger =
    otherLedgerMonthlySeries.length > 0
      ? otherLedgerMonthlySeries
      : [{ month: 'চলতি মাস', income: 0, expense: 0 }];
  const ledgerScale = niceScale(Math.max(...safeLedger.flatMap((d) => [d.income, d.expense])), 2);
  const maxLedgerVal = ledgerScale.max;

  const pmCsvRows: Array<Array<string | number>> = [
    ['মাধ্যম', 'রসিদ সংখ্যা', 'মোট টাকা (৳)'],
    ...paymentMethodStats.map((pm) => [METHOD_META[pm.method]?.label || pm.method, pm.count, pm.total]),
  ];

  const ledgerCsvRows: Array<Array<string | number>> = [
    ['মাস', 'অন্যান্য আয় (৳)', 'অন্যান্য ব্যয় (৳)'],
    ...safeLedger.map((d) => [d.month, d.income, d.expense]),
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Payment Method Breakdown */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
        <ChartFrame
          title="কিস্তি আদায় মাধ্যম বিশ্লেষণ"
          subtitle="নগদ বনাম মোবাইল ব্যাংকিং ও ব্যাংক মাধ্যমে আদায়"
          filename="surjodoy-payment-methods"
          csvRows={pmCsvRows}
        >
          {paymentMethodStats.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">এখনো কোনো রসিদ রেকর্ড নেই।</div>
          ) : (
            <div ref={pmRevealRef} className="space-y-3 pt-1">
              {paymentMethodStats.map((pm) => {
                const meta = METHOD_META[pm.method] || { label: pm.method.toUpperCase(), color: 'bg-slate-700' };
                const pct = Math.max(1, Math.round((pm.total / totalMethodAmount) * 100));
                return (
                  <div key={pm.method} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-700 truncate">
                        {meta.label}{' '}
                        <span className="text-[11px] font-num tabular-nums text-slate-400">({toBanglaDigits(pm.count)}টি)</span>
                      </span>
                      <span className="font-num tabular-nums font-bold text-slate-900 shrink-0">
                        {formatBDT(pm.total)} <span className="text-[10px] text-slate-500">({toBanglaDigits(pct)}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${meta.color} ${pmRevealAnim ? 'anim-bar-x' : ''}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ChartFrame>
      </div>

      {/* Other Income vs Expense Monthly Dynamic Chart */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <ChartFrame
          title="মাসভিত্তিক অন্যান্য আয় ও ব্যয় বিশ্লেষণ"
          subtitle={`সর্বশেষ ${toBanglaDigits(safeLedger.length)} মাসের আয়-ব্যয় খাতা`}
          filename="surjodoy-other-ledger-monthly"
          csvRows={ledgerCsvRows}
          rightExtra={
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 mr-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0B5D38]" />
                অন্যান্য আয়
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-500" />
                অন্যান্য ব্যয়
              </span>
            </div>
          }
        >
          <div ref={ledgerRevealRef} className="relative h-44 flex items-end gap-1 sm:gap-2 pt-6 pb-1 pl-12 border-b border-slate-200">
            {ledgerScale.ticks.filter((t) => t > 0).map((t) => (
              <div
                key={t}
                className="absolute left-0 right-0 border-t border-dashed border-slate-200 pointer-events-none flex items-center"
                style={{ bottom: `${(t / maxLedgerVal) * 136 + 4}px` }}
              >
                <span className="text-[10px] font-num tabular-nums text-slate-400 bg-white pr-1.5 w-12 text-right">
                  {formatAxisBDT(t)}
                </span>
              </div>
            ))}

            {safeLedger.map((item, idx) => {
              const incH = item.income > 0 ? Math.max(4, Math.round((item.income / maxLedgerVal) * 136)) : 2;
              const expH = item.expense > 0 ? Math.max(4, Math.round((item.expense / maxLedgerVal) * 136)) : 2;
              const isHovered = hoverLedgerIdx === idx;
              return (
                <div
                  key={`${item.month}-${idx}`}
                  onMouseEnter={() => setHoverLedgerIdx(idx)}
                  onMouseLeave={() => setHoverLedgerIdx(null)}
                  onClick={() => setHoverLedgerIdx(isHovered ? null : idx)}
                  className="relative flex-1 flex items-end justify-center gap-0.5 sm:gap-1 h-full cursor-pointer"
                >
                  {isHovered && (
                    <div className="absolute -top-6 z-30 bg-slate-900 text-white text-[11px] rounded-md px-2.5 py-1.5 shadow-lg whitespace-nowrap pointer-events-none">
                      <div className="font-semibold text-slate-200">{item.month}</div>
                      <div className="font-num tabular-nums text-emerald-300">আয়: {formatBDT(item.income)}</div>
                      <div className="font-num tabular-nums text-red-300">ব্যয়: {formatBDT(item.expense)}</div>
                    </div>
                  )}
                  <div
                    className={`w-2 sm:w-3 rounded-t-sm transition-colors ${
                      isHovered ? 'bg-[#074227]' : 'bg-[#0B5D38]'
                    } ${ledgerRevealAnim ? 'anim-bar-y' : ''}`}
                    style={{ height: `${incH}px` }}
                  />
                  <div
                    className={`w-2 sm:w-3 rounded-t-sm transition-colors ${
                      isHovered ? 'bg-red-700' : 'bg-red-500'
                    } ${ledgerRevealAnim ? 'anim-bar-y' : ''}`}
                    style={{ height: `${expH}px` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-start justify-between gap-1 pl-12 pt-2">
            {(() => {
              let prevYear = '';
              return safeLedger.map((item, idx) => {
                const { name, year } = splitMonthLabel(item.month);
                const showYear = Boolean(year) && (idx === 0 || name === 'জানু' || year !== prevYear);
                if (year) prevYear = year;
                return (
                  <div
                    key={`${item.month}-lbl-${idx}`}
                    title={item.month}
                    className={`flex-1 min-w-0 text-center leading-tight ${
                      hoverLedgerIdx === idx ? 'font-bold text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    <div className="text-[10px] whitespace-nowrap">{name}</div>
                    {showYear && (
                      <div className="text-[9px] text-slate-400 font-num">{toBanglaDigits(year)}</div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        </ChartFrame>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Founder Monthly Savings Chart                                       */
/* ------------------------------------------------------------------ */

export function FounderMonthlySavingsChart({ rows }: { rows: FounderSavingRow[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const { ref: revealRef, animate: revealAnim } = useRevealOnce('founder-monthly-savings');
  const recentRows = rows.slice(-14);
  if (recentRows.length === 0) {
    return null;
  }

  const series = recentRows.map((r) => ({
    month: r.month,
    total:
      Number(r.faysal || 0) +
      Number(r.noman || 0) +
      Number(r.tajul || 0) +
      Number(r.ikbal || 0) +
      Number(r.mikail || 0),
  }));
  const savScale = niceScale(Math.max(5000, ...series.map((s) => s.total)), 2);
  const maxVal = savScale.max;
  const totalSavedAllMonths = rows.reduce(
    (sum, r) =>
      sum +
      Number(r.faysal || 0) +
      Number(r.noman || 0) +
      Number(r.tajul || 0) +
      Number(r.ikbal || 0) +
      Number(r.mikail || 0),
    0
  );

  const csvRows: Array<Array<string | number>> = [
    ['মাস', 'ফয়সাল', 'নোমান', 'তাজুল', 'ইকবাল', 'মিকাইল', 'মোট'],
    ...rows.map((r) => [
      r.month,
      r.faysal,
      r.noman,
      r.tajul,
      r.ikbal,
      r.mikail,
      Number(r.faysal || 0) + Number(r.noman || 0) + Number(r.tajul || 0) + Number(r.ikbal || 0) + Number(r.mikail || 0),
    ]),
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <ChartFrame
        title="মাসভিত্তিক উদ্যোক্তা সঞ্চয় সংগ্রহ ধারা"
        subtitle={`প্রতি মাসে ৫ জন উদ্যোক্তার সম্মিলিত মাসিক সঞ্চয় জমা (${toBanglaDigits(rows.length)} মাস)`}
        filename="surjodoy-founder-savings"
        csvRows={csvRows}
        rightExtra={
          <div className="text-right mr-1">
            <div className="text-[10px] text-slate-500">সর্বমোট মাসিক সঞ্চয়</div>
            <div className="text-sm font-bold font-num tabular-nums text-[#0B5D38]">
              {formatBDT(totalSavedAllMonths)}
            </div>
          </div>
        }
      >
        <div ref={revealRef} className="relative h-36 flex items-end gap-1.5 sm:gap-2 pt-5 pb-1 pl-12 border-b border-slate-200">
          {savScale.ticks.filter((t) => t > 0).map((t) => (
            <div
              key={t}
              className="absolute left-0 right-0 border-t border-dashed border-slate-200 pointer-events-none flex items-center"
              style={{ bottom: `${(t / maxVal) * 108 + 4}px` }}
            >
              <span className="text-[10px] font-num tabular-nums text-slate-400 bg-white pr-1.5 w-12 text-right">
                {formatAxisBDT(t)}
              </span>
            </div>
          ))}
          {series.map((pt, idx) => {
            const h = pt.total > 0 ? Math.max(6, Math.round((pt.total / maxVal) * 108)) : 3;
            const isHovered = hoverIdx === idx;
            return (
              <div
                key={`${pt.month}-${idx}`}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => setHoverIdx(isHovered ? null : idx)}
                className="relative flex-1 flex items-end justify-center h-full cursor-pointer"
              >
                {isHovered && (
                  <div className="absolute -top-5 z-30 bg-slate-900 text-white text-[11px] rounded-md px-2 py-1 shadow-lg whitespace-nowrap pointer-events-none">
                    <span className="text-slate-300">{pt.month}:</span>{' '}
                    <strong className="font-num tabular-nums text-emerald-300">{formatBDT(pt.total)}</strong>
                  </div>
                )}
                <div
                  className={`w-full max-w-[26px] rounded-t-sm transition-colors ${
                    isHovered ? 'bg-[#074227]' : 'bg-[#0B5D38]'
                  } ${revealAnim ? 'anim-bar-y' : ''}`}
                  style={{ height: `${h}px` }}
                />
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-1 pl-12 pt-2">
          {series.map((pt, idx) => (
            <div
              key={`${pt.month}-lbl-${idx}`}
              title={pt.month}
              className={`flex-1 min-w-0 text-center text-[10px] whitespace-nowrap ${
                hoverIdx === idx ? 'font-bold text-slate-900' : 'text-slate-500'
              }`}
            >
              {splitMonthLabel(pt.month).name}
            </div>
          ))}
        </div>
      </ChartFrame>
    </div>
  );
}
