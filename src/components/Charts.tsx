import { useEffect, useRef, useState, type RefObject } from 'react';
import { formatBDT, toBanglaDigits } from '../lib/bijoy';
import { FounderSavingRow, InvestorRecord } from '../types';

interface CashflowPoint {
  month: string;
  collected: number;
  disbursed: number;
  /** true হলে মাসটি এখনো চলছে (আংশিক) — সম্পূর্ণ মাসের সাথে তুলনীয় নয় */
  partial?: boolean;
}

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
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

export function CashflowChart({ data }: { data: CashflowPoint[] }) {
  const [wrapRef, width] = useChartWidth();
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

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">মাসিক ঋণ বিতরণ ও কিস্তি আদায় প্রবাহ</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            সর্বশেষ {toBanglaDigits(safeData.length)} মাসের নগদ আদায় ও বিতরণের তুলনা (টাকায়)
            {hasPartial ? ' · চলতি মাস আংশিক' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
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
            আদায়ের প্রবণতা
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3 p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
        <div className="flex sm:block items-center justify-between">
          <span className="text-slate-500 block text-[11px]">প্রদর্শিত আদায়</span>
          <span className="font-mono tabular-nums font-bold text-[#0B5D38]">{formatBDT(totalCollectedPeriod)}</span>
        </div>
        <div className="flex sm:block items-center justify-between">
          <span className="text-slate-500 block text-[11px]">প্রদর্শিত বিতরণ</span>
          <span className="font-mono tabular-nums font-bold text-[#F58220]">{formatBDT(totalDisbursedPeriod)}</span>
        </div>
        <div className="flex sm:block items-center justify-between">
          <span className="text-slate-500 block text-[11px]">নিট প্রবাহ (আদায় − বিতরণ)</span>
          <span
            className={`font-mono tabular-nums font-bold ${netPeriod >= 0 ? 'text-sky-700' : 'text-red-700'}`}
          >
            {netPeriod >= 0 ? '+' : '-'}
            {formatBDT(Math.abs(netPeriod))}
          </span>
        </div>
      </div>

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
              <text x={ml - 8} y={yOf(t) + 4} textAnchor="end" fontSize="10" className="fill-slate-400 font-mono">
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
                <rect x={cx(i) - barW - 1} y={baseY - hC} width={barW} height={hC} rx={2} fill={active ? '#074227' : '#0B5D38'} opacity={op} />
                <rect x={cx(i) + 1} y={baseY - hD} width={barW} height={hD} rx={2} fill={active ? '#EA6A0A' : '#F58220'} opacity={op} />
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
              onClick={() => setHoverIdx(hoverIdx === i ? null : i)}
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
            <div className="font-mono tabular-nums text-emerald-300">আদায়: {formatBDT(hp.collected)}</div>
            <div className="font-mono tabular-nums text-orange-300">বিতরণ: {formatBDT(hp.disbursed)}</div>
            <div className="font-mono tabular-nums text-sky-300 border-t border-slate-700 mt-1 pt-1">
              নিট: {hp.collected - hp.disbursed >= 0 ? '+' : '-'}
              {formatBDT(Math.abs(hp.collected - hp.disbursed))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Collected vs disbursed trend lines                                  */
/* ------------------------------------------------------------------ */

export function MonthlyRecoveryCurveChart({ data }: { data: CashflowPoint[] }) {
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

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">আদায় বনাম বিতরণ প্রবণতা</h3>
          <p className="text-[11px] text-slate-500">
            সম্পূর্ণ মাসের গড় মাসিক আদায়: {formatBDT(avgCollected)}
            {partialIdx >= 0 ? ' · চলতি মাস বাদে' : ''}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D38]" />
            আদায়
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F58220]" />
            বিতরণ
          </span>
        </div>
      </div>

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
              <text x={ml - 8} y={yOf(t) + 4} textAnchor="end" fontSize="10" className="fill-slate-400 font-mono">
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
              onClick={() => setHoverIdx(hoverIdx === i ? null : i)}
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
            <div className="font-mono text-emerald-300">আদায়: {formatBDT(hp.collected)}</div>
            <div className="font-mono text-orange-300">বিতরণ: {formatBDT(hp.disbursed)}</div>
          </div>
        )}
      </div>
    </div>
  );
}


export function RunningMonthDonutChart({
  paidCount,
  unpaidCount,
  runningMonth,
}: {
  paidCount: number;
  unpaidCount: number;
  runningMonth: string;
}) {
  const [hovered, setHovered] = useState<'paid' | 'unpaid' | null>(null);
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
    <div className="flex flex-col sm:flex-row items-center gap-5">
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
            strokeDasharray={`${paidLen} ${circ}`}
            strokeDashoffset={0}
            className="transition-all duration-150 cursor-pointer"
            onMouseEnter={() => setHovered('paid')}
            onMouseLeave={() => setHovered(null)}
          />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={unpaidColor}
            strokeWidth={hovered === 'unpaid' ? '18' : '15'}
            strokeDasharray={`${unpaidLen} ${circ}`}
            strokeDashoffset={-paidLen}
            className="transition-all duration-150 cursor-pointer"
            onMouseEnter={() => setHovered('unpaid')}
            onMouseLeave={() => setHovered(null)}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span
            className={`text-xl font-bold font-mono tabular-nums ${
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
          <span className="font-mono font-semibold text-slate-700">মোট {toBanglaDigits(paidCount + unpaidCount)}টি চলমান</span>
        </div>
        <div
          onMouseEnter={() => setHovered('paid')}
          onMouseLeave={() => setHovered(null)}
          className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-emerald-50/70 cursor-pointer"
        >
          <span className="flex items-center gap-2 font-medium text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D38]" />
            জমা করেছে
          </span>
          <span className="font-mono tabular-nums font-bold text-[#0B5D38]">
            {toBanglaDigits(paidCount)}টি ({toBanglaDigits(paidPct)}%)
          </span>
        </div>
        <div
          onMouseEnter={() => setHovered('unpaid')}
          onMouseLeave={() => setHovered(null)}
          className={`flex items-center justify-between py-1.5 px-2 rounded-lg ${isOngoing ? 'bg-amber-50/70 hover:bg-amber-100/70' : 'bg-red-50/60 hover:bg-red-100/70'} cursor-pointer`}
        >
          <span className={`flex items-center gap-2 font-bold ${isOngoing ? 'text-amber-700' : 'text-red-700'}`}>
            <span className="relative flex h-2.5 w-2.5">
              <span className={`absolute inline-flex h-full w-full rounded-full ${isOngoing ? '' : 'animate-ping bg-red-400 opacity-75'}`} />
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isOngoing ? 'bg-amber-500' : 'bg-red-600'}`} />
            </span>
            {unpaidLabel}
          </span>
          <span className={`font-mono tabular-nums font-bold ${isOngoing ? 'text-amber-600' : 'text-red-600'}`}>
            {toBanglaDigits(unpaidCount)}টি ({toBanglaDigits(unpaidPct)}%)
          </span>
        </div>
      </div>
    </div>
  );
}

export function PortfolioDonutChart({
  activeLoans,
  closedLoans,
  overdueLoans,
}: {
  activeLoans: number;
  closedLoans: number;
  overdueLoans: number;
}) {
  const [hoveredSlice, setHoveredSlice] = useState<'active' | 'closed' | 'overdue' | null>(null);
  const total = Math.max(1, activeLoans + closedLoans + overdueLoans);
  const r = 46;
  const circ = 2 * Math.PI * r;

  const activeLen = (activeLoans / total) * circ;
  const closedLen = (closedLoans / total) * circ;
  const overdueLen = (overdueLoans / total) * circ;

  const regularPct = Math.round(((activeLoans + closedLoans) / total) * 100);
  const realTotal = activeLoans + closedLoans + overdueLoans;
  // ডিফল্টে মোট ঋণের সংখ্যা দেখাই (রিংয়ের সাথে সঙ্গতিপূর্ণ); স্লাইসের উপর হোভার করলে সেই স্লাইসের শতাংশ।
  const centerValue =
    hoveredSlice === 'active'
      ? `${toBanglaDigits(Math.round((activeLoans / total) * 100))}%`
      : hoveredSlice === 'closed'
      ? `${toBanglaDigits(Math.round((closedLoans / total) * 100))}%`
      : hoveredSlice === 'overdue'
      ? `${toBanglaDigits(Math.round((overdueLoans / total) * 100))}%`
      : `${toBanglaDigits(realTotal)}টি`;
  const centerLabel =
    hoveredSlice === 'active'
      ? 'চলমান ঋণ'
      : hoveredSlice === 'closed'
      ? 'পরিশোধিত'
      : hoveredSlice === 'overdue'
      ? 'মেয়াদোত্তীর্ণ'
      : 'মোট ঋণ';

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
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
            strokeDasharray={`${activeLen} ${circ}`}
            strokeDashoffset={0}
            className="transition-all duration-150 cursor-pointer"
            onMouseEnter={() => setHoveredSlice('active')}
            onMouseLeave={() => setHoveredSlice(null)}
          />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#0284C7"
            strokeWidth={hoveredSlice === 'closed' ? '18' : '15'}
            strokeDasharray={`${closedLen} ${circ}`}
            strokeDashoffset={-activeLen}
            className="transition-all duration-150 cursor-pointer"
            onMouseEnter={() => setHoveredSlice('closed')}
            onMouseLeave={() => setHoveredSlice(null)}
          />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#DC2626"
            strokeWidth={hoveredSlice === 'overdue' ? '18' : '15'}
            strokeDasharray={`${overdueLen} ${circ}`}
            strokeDashoffset={-(activeLen + closedLen)}
            className="transition-all duration-150 cursor-pointer"
            onMouseEnter={() => setHoveredSlice('overdue')}
            onMouseLeave={() => setHoveredSlice(null)}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
            {centerValue}
          </span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5 text-xs">
        <div
          onMouseEnter={() => setHoveredSlice('active')}
          onMouseLeave={() => setHoveredSlice(null)}
          className="flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-slate-50 border-b border-slate-100 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-slate-700 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D38]" />
            চলমান ঋণ
          </span>
          <span className="font-mono tabular-nums font-bold text-slate-900">
            {toBanglaDigits(activeLoans)}টি ({toBanglaDigits(Math.round((activeLoans / total) * 100))}%)
          </span>
        </div>
        <div
          onMouseEnter={() => setHoveredSlice('closed')}
          onMouseLeave={() => setHoveredSlice(null)}
          className="flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-slate-50 border-b border-slate-100 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-slate-700 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
            পরিশোধিত ঋণ
          </span>
          <span className="font-mono tabular-nums font-bold text-sky-700">
            {toBanglaDigits(closedLoans)}টি ({toBanglaDigits(Math.round((closedLoans / total) * 100))}%)
          </span>
        </div>
        <div
          onMouseEnter={() => setHoveredSlice('overdue')}
          onMouseLeave={() => setHoveredSlice(null)}
          className="flex items-center justify-between py-2 px-2.5 rounded-lg hover:bg-red-50/60 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-red-700 font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
            মেয়াদোত্তীর্ণ বকেয়া
          </span>
          <span className="font-mono tabular-nums font-bold text-red-700">
            {toBanglaDigits(overdueLoans)}টি ({toBanglaDigits(Math.round((overdueLoans / total) * 100))}%)
          </span>
        </div>
        <div className="flex items-center justify-between pt-2 px-2.5 text-[11px] text-slate-500">
          <span>নিয়মিত হার (মেয়াদোত্তীর্ণ নয় এমন ঋণ)</span>
          <span className="font-mono tabular-nums font-semibold text-slate-700">{toBanglaDigits(regularPct)}%</span>
        </div>
      </div>
    </div>
  );
}

export function FundUtilizationChart({
  totalCapital,
  totalDisbursed,
  totalPayable,
  totalCollected,
  totalDue,
  currentBalance,
}: {
  totalCapital: number;
  totalDisbursed: number;
  totalPayable: number;
  totalCollected: number;
  totalDue: number;
  currentBalance: number;
}) {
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
      color: 'bg-amber-500',
      note: 'মাঠে প্রাপ্য কিস্তি — মেয়াদোত্তীর্ণ নয়',
    },
    {
      label: 'হাতে নগদ স্থিতি',
      amount: currentBalance,
      color: currentBalance >= 0 ? 'bg-emerald-600' : 'bg-red-600',
      note: currentBalance >= 0 ? 'বর্তমান ব্যালেন্স' : 'ঘাটতি / সমন্বয় প্রয়োজন',
    },
  ];

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-bold text-slate-900">তহবিল ব্যবহার ও আদায় অগ্রগতি</h3>
          <p className="text-xs text-slate-500">মোট প্রদেয় পাওনার বিপরীতে বর্তমান আদায় হার: {toBanglaDigits(recoveryPct)}%</p>
        </div>
        <span className="font-mono text-xs font-bold text-[#0B5D38]">
          আদায় {toBanglaDigits(recoveryPct)}%
        </span>
      </div>
      {rows.map((row) => {
        const pct = Math.max(2, Math.min(100, Math.round((Math.abs(row.amount) / maxVal) * 100)));
        const isRed = row.amount < 0;
        return (
          <div key={row.label} className={`space-y-1.5 ${isRed ? 'p-2.5 rounded-lg bg-red-50/70 border border-red-200' : ''}`}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className={`font-medium truncate flex items-center gap-1.5 ${isRed ? 'text-red-600 font-bold' : 'text-slate-700'}`}>
                {isRed && (
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
                  </span>
                )}
                <span className="truncate">{row.label}</span>
                <span className="text-[10px] text-slate-400 font-normal hidden sm:inline">· {row.note}</span>
              </div>
              <div
                className={`font-mono tabular-nums font-bold shrink-0 ${
                  isRed ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {row.amount < 0 ? '-' : ''}
                {formatBDT(Math.abs(row.amount))}
              </div>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-300 ${row.color}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function FounderCapitalBarChart({ investors }: { investors: InvestorRecord[] }) {
  const maxCapital = Math.max(100000, ...investors.map((i) => Number(i.invested_amount || 0)));

  return (
    <div className="space-y-3.5">
      {investors.map((inv) => {
        const init = Number(inv.initial_capital || 0);
        const sav = Number(inv.monthly_savings || 0);
        const total = Number(inv.invested_amount || 0);
        const initPct = Math.round((init / maxCapital) * 100);
        const savPct = Math.round((sav / maxCapital) * 100);
        return (
          <div key={inv.id} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs gap-2">
              <div className="font-semibold text-slate-800 truncate">
                {inv.full_name}{' '}
                <span className="font-mono text-[11px] font-normal text-slate-500">
                  ({toBanglaDigits(inv.share_percent)}%)
                </span>
              </div>
              <div className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                {formatBDT(total)}
              </div>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
              <div
                className="h-full bg-[#0B5D38]"
                style={{ width: `${Math.min(100, initPct)}%` }}
                title={`প্রাথমিক মূলধন: ${formatBDT(init)}`}
              />
              <div
                className="h-full bg-[#F58220]"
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
  );
}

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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Payment Method Breakdown */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">কিস্তি আদায় মাধ্যম বিশ্লেষণ</h3>
          <p className="text-xs text-slate-500 mt-0.5">নগদ বনাম মোবাইল ব্যাংকিং ও ব্যাংক মাধ্যমে আদায়</p>
        </div>

        {paymentMethodStats.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">এখনো কোনো রসিদ রেকর্ড নেই।</div>
        ) : (
          <div className="space-y-3">
            {paymentMethodStats.map((pm) => {
              const meta = METHOD_META[pm.method] || { label: pm.method.toUpperCase(), color: 'bg-slate-700' };
              const pct = Math.max(1, Math.round((pm.total / totalMethodAmount) * 100));
              return (
                <div key={pm.method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-700 truncate">
                      {meta.label}{' '}
                      <span className="text-[11px] font-mono text-slate-400">({toBanglaDigits(pm.count)}টি)</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                      {formatBDT(pm.total)} <span className="text-[10px] text-slate-500">({toBanglaDigits(pct)}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${meta.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Other Income vs Expense Monthly Dynamic Chart */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">মাসভিত্তিক অন্যান্য আয় ও ব্যয় বিশ্লেষণ</h3>
            <p className="text-xs text-slate-500 mt-0.5">সর্বশেষ {toBanglaDigits(safeLedger.length)} মাসের আয়-ব্যয় খাতা</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0B5D38]" />
              অন্যান্য আয়
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-red-500" />
              অন্যান্য ব্যয়
            </span>
          </div>
        </div>

        <div className="relative h-44 flex items-end gap-1 sm:gap-2 pt-6 pb-1 pl-12 border-b border-slate-200">
          {ledgerScale.ticks.filter((t) => t > 0).map((t) => (
            <div
              key={t}
              className="absolute left-0 right-0 border-t border-dashed border-slate-200 pointer-events-none flex items-center"
              style={{ bottom: `${(t / maxLedgerVal) * 136 + 4}px` }}
            >
              <span className="text-[10px] font-mono tabular-nums text-slate-400 bg-white pr-1.5 w-12 text-right">
                {formatAxisBDT(t)}
              </span>
            </div>
          ))}

          {safeLedger.map((item, idx) => {
            const incH = item.income > 0 ? Math.max(6, Math.round((item.income / maxLedgerVal) * 136)) : 2;
            const expH = item.expense > 0 ? Math.max(6, Math.round((item.expense / maxLedgerVal) * 136)) : 2;
            const net = item.income - item.expense;
            const isHovered = hoverLedgerIdx === idx;
            return (
              <div
                key={`${item.month}-${idx}`}
                onMouseEnter={() => setHoverLedgerIdx(idx)}
                onMouseLeave={() => setHoverLedgerIdx(null)}
                onClick={() => setHoverLedgerIdx(isHovered ? null : idx)}
                className="relative flex-1 flex items-end justify-center gap-0.5 h-full cursor-pointer"
              >
                {isHovered && (
                  <div className="absolute -top-6 z-30 bg-slate-900 text-white text-[11px] rounded-lg px-2.5 py-1.5 shadow-lg whitespace-nowrap pointer-events-none">
                    <div className="font-semibold text-slate-200 mb-0.5">{item.month}</div>
                    <div className="font-mono text-emerald-300">আয়: {formatBDT(item.income)}</div>
                    <div className="font-mono text-red-300">ব্যয়: {formatBDT(item.expense)}</div>
                    <div className="font-mono text-sky-300 border-t border-slate-700 mt-0.5 pt-0.5">
                      নিট: {net >= 0 ? '+' : '-'}
                      {formatBDT(Math.abs(net))}
                    </div>
                  </div>
                )}
                <div
                  className={`w-2 sm:w-3 rounded-t-sm transition-colors ${
                    isHovered ? 'bg-[#074227]' : 'bg-[#0B5D38]'
                  }`}
                  style={{ height: `${incH}px` }}
                />
                <div
                  className={`w-2 sm:w-3 rounded-t-sm transition-colors ${
                    isHovered ? 'bg-red-700' : 'bg-red-500'
                  }`}
                  style={{ height: `${expH}px` }}
                />
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-1 pl-12 pt-2">
          {safeLedger.map((item, idx) => (
            <div
              key={`${item.month}-lbl-${idx}`}
              title={item.month}
              className={`flex-1 min-w-0 text-center text-[10px] whitespace-nowrap ${
                hoverLedgerIdx === idx ? 'font-bold text-slate-900' : 'text-slate-500'
              }`}
            >
              {splitMonthLabel(item.month).name}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FounderMonthlySavingsChart({ rows }: { rows: FounderSavingRow[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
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

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">মাসভিত্তিক উদ্যোক্তা সঞ্চয় সংগ্রহ ধারা</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            প্রতি মাসে ৫ জন উদ্যোক্তার সম্মিলিত মাসিক সঞ্চয় জমা ({toBanglaDigits(rows.length)} মাস)
          </p>
        </div>
        <div className="text-right">
          <div className="text-[11px] text-slate-500">সর্বমোট মাসিক সঞ্চয়</div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0B5D38]">
            {formatBDT(totalSavedAllMonths)}
          </div>
        </div>
      </div>

      <div className="relative h-36 flex items-end gap-1.5 sm:gap-2 pt-5 pb-1 pl-12 border-b border-slate-200">
        {savScale.ticks.filter((t) => t > 0).map((t) => (
          <div
            key={t}
            className="absolute left-0 right-0 border-t border-dashed border-slate-200 pointer-events-none flex items-center"
            style={{ bottom: `${(t / maxVal) * 108 + 4}px` }}
          >
            <span className="text-[10px] font-mono tabular-nums text-slate-400 bg-white pr-1.5 w-12 text-right">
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
                  <strong className="font-mono text-emerald-300">{formatBDT(pt.total)}</strong>
                </div>
              )}
              <div
                className={`w-full max-w-[26px] rounded-t-sm transition-colors ${
                  isHovered ? 'bg-[#074227]' : 'bg-[#0B5D38]'
                }`}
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
    </div>
  );
}
