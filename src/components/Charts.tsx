import { useState } from 'react';
import { formatBDT, toBanglaDigits } from '../lib/bijoy';
import { FounderSavingRow, InvestorRecord } from '../types';

interface CashflowPoint {
  month: string;
  collected: number;
  disbursed: number;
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

export function CashflowChart({ data }: { data: CashflowPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safeData = data.length > 0 ? data : [{ month: 'চলতি মাস', collected: 0, disbursed: 0 }];
  const maxVal = Math.max(10000, ...safeData.flatMap((d) => [d.collected, d.disbursed]));

  const totalCollectedPeriod = safeData.reduce((s, d) => s + Number(d.collected || 0), 0);
  const totalDisbursedPeriod = safeData.reduce((s, d) => s + Number(d.disbursed || 0), 0);
  const netPeriod = totalCollectedPeriod - totalDisbursedPeriod;

  const chartW = 600;
  const chartH = 180;
  const stepX = safeData.length > 1 ? chartW / safeData.length : chartW;
  const curvePoints = safeData.map((pt, i) => {
    const x = i * stepX + stepX / 2;
    const y = chartH - Math.max(8, Math.round((pt.collected / maxVal) * (chartH - 16)));
    return { x, y, pt };
  });
  const smoothLinePath = buildSmoothPath(curvePoints);
  const smoothAreaPath =
    curvePoints.length > 1
      ? `${smoothLinePath} L ${curvePoints[curvePoints.length - 1].x.toFixed(1)} ${chartH} L ${curvePoints[0].x.toFixed(1)} ${chartH} Z`
      : '';
  const lastCurvePt = curvePoints[curvePoints.length - 1];

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-2.5">
          <span className="mt-1 relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#0B5D38]" />
          </span>
          <div>
            <h3 className="text-base font-bold text-slate-900">মাসিক ঋণ বিতরণ ও কিস্তি আদায় প্রবাহ</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              সর্বশেষ {toBanglaDigits(safeData.length)} মাসের নগদ আদায় ও বিতরণের তুলনামূলক চিত্র (টাকায়)
            </p>
          </div>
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
            স্মার্ট ট্রেন্ড কার্ভ
          </span>
        </div>
      </div>

      {/* Period Micro-Summary Strip */}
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
            className={`font-mono tabular-nums font-bold ${
              netPeriod >= 0 ? 'text-sky-700' : 'text-red-700'
            }`}
          >
            {netPeriod >= 0 ? '+' : '-'}
            {formatBDT(Math.abs(netPeriod))}
          </span>
        </div>
      </div>

      <div className="relative h-60 flex items-end gap-1.5 sm:gap-3 pt-8 pb-2 pl-14 sm:pl-16 border-b border-slate-200">
        {[0.25, 0.5, 0.75, 1].map((ratio) => (
          <div
            key={ratio}
            className="absolute left-0 right-0 border-t border-dashed border-slate-200/90 pointer-events-none flex items-center"
            style={{ bottom: `${ratio * 184 + 8}px` }}
          >
            <span className="text-[10px] font-mono tabular-nums text-slate-400 bg-white pr-1.5 -mt-0.5 w-14 sm:w-16 text-right">
              {formatBDT(Math.round(maxVal * ratio))}
            </span>
          </div>
        ))}

        {safeData.length > 1 && (
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            preserveAspectRatio="none"
            className="absolute left-14 sm:left-16 right-0 bottom-2 h-[180px] w-[calc(100%-3.5rem)] sm:w-[calc(100%-4rem)] pointer-events-none z-10 overflow-visible"
          >
            <defs>
              <linearGradient id="surjodoy-collect-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0284C7" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
              </linearGradient>
            </defs>
            {smoothAreaPath && <path d={smoothAreaPath} fill="url(#surjodoy-collect-grad)" />}
            <path
              d={smoothLinePath}
              fill="none"
              stroke="#0284C7"
              strokeWidth="2.4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {lastCurvePt && (
              <g>
                <circle cx={lastCurvePt.x} cy={lastCurvePt.y} r="7" fill="#0284C7" opacity="0.22">
                  <animate attributeName="r" values="4;10;4" dur="2.2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.35;0.05;0.35" dur="2.2s" repeatCount="indefinite" />
                </circle>
                <circle cx={lastCurvePt.x} cy={lastCurvePt.y} r="4" fill="#0284C7" stroke="#ffffff" strokeWidth="1.5" />
              </g>
            )}
          </svg>
        )}

        {safeData.map((point, idx) => {
          const collectedH = point.collected > 0 ? Math.max(8, Math.round((point.collected / maxVal) * 180)) : 3;
          const disbursedH = point.disbursed > 0 ? Math.max(8, Math.round((point.disbursed / maxVal) * 180)) : 3;
          const net = point.collected - point.disbursed;
          const isHovered = hoverIdx === idx;

          return (
            <div
              key={`${point.month}-${idx}`}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx(isHovered ? null : idx)}
              className="relative flex-1 flex flex-col items-center justify-end h-full group cursor-pointer z-20"
            >
              {isHovered && (
                <div className="absolute -top-4 z-30 bg-slate-900 text-white text-xs rounded-lg px-3 py-2 shadow-lg whitespace-nowrap pointer-events-none">
                  <div className="font-semibold mb-1 text-slate-200">{point.month}</div>
                  <div className="font-mono tabular-nums text-emerald-300">আদায়: {formatBDT(point.collected)}</div>
                  <div className="font-mono tabular-nums text-orange-300">বিতরণ: {formatBDT(point.disbursed)}</div>
                  <div className="font-mono tabular-nums text-sky-300 border-t border-slate-700 mt-1 pt-1">
                    নিট: {net >= 0 ? '+' : '-'}
                    {formatBDT(Math.abs(net))}
                  </div>
                </div>
              )}

              <div className="flex items-end gap-0.5 sm:gap-1 z-10">
                <div
                  className={`w-2 sm:w-4 rounded-t-md transition-all duration-150 ${
                    isHovered ? 'bg-[#074227]' : 'bg-[#0B5D38]'
                  }`}
                  style={{ height: `${collectedH}px` }}
                />
                <div
                  className={`w-2 sm:w-4 rounded-t-md transition-all duration-150 ${
                    isHovered ? 'bg-orange-600' : 'bg-[#F58220]'
                  }`}
                  style={{ height: `${disbursedH}px` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-1 pl-14 sm:pl-16 pt-2.5">
        {safeData.map((point, idx) => (
          <div
            key={`${point.month}-lbl-${idx}`}
            className={`flex-1 text-center text-[10px] sm:text-[11px] truncate ${
              hoverIdx === idx ? 'font-bold text-slate-900' : 'text-slate-600'
            }`}
          >
            {point.month}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MonthlyRecoveryCurveChart({ data }: { data: CashflowPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const safeData = data.length > 0 ? data : [{ month: 'চলতি মাস', collected: 0, disbursed: 0 }];
  const maxVal = Math.max(10000, ...safeData.flatMap((d) => [d.collected, d.disbursed]));

  const chartW = 560;
  const chartH = 150;
  const stepX = safeData.length > 1 ? chartW / (safeData.length - 1) : chartW / 2;

  const collectedPts = safeData.map((pt, i) => ({
    x: safeData.length > 1 ? i * stepX : chartW / 2,
    y: chartH - Math.max(10, Math.round((pt.collected / maxVal) * (chartH - 20))),
    val: pt.collected,
    month: pt.month,
  }));
  const disbursedPts = safeData.map((pt, i) => ({
    x: safeData.length > 1 ? i * stepX : chartW / 2,
    y: chartH - Math.max(10, Math.round((pt.disbursed / maxVal) * (chartH - 20))),
    val: pt.disbursed,
    month: pt.month,
  }));

  const collectedLine = buildSmoothPath(collectedPts);
  const disbursedLine = buildSmoothPath(disbursedPts);
  const collectedArea =
    collectedPts.length > 1
      ? `${collectedLine} L ${collectedPts[collectedPts.length - 1].x.toFixed(1)} ${chartH} L ${collectedPts[0].x.toFixed(1)} ${chartH} Z`
      : '';
  const latestCollected = collectedPts[collectedPts.length - 1];
  const avgCollected = Math.round(
    safeData.reduce((s, d) => s + Number(d.collected || 0), 0) / Math.max(1, safeData.length)
  );

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span className="mt-1 relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-600" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">আদায় বনাম বিতরণ স্মার্ট ট্রেন্ড</h3>
            <p className="text-[11px] text-slate-500">গড় মাসিক আদায়: {formatBDT(avgCollected)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D38]" />
            আদায় কার্ভ
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F58220]" />
            বিতরণ কার্ভ
          </span>
        </div>
      </div>

      <div className="relative pt-2">
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-40 overflow-visible">
          <defs>
            <linearGradient id="surjodoy-emerald-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0B5D38" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#0B5D38" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((r) => (
            <line
              key={r}
              x1="0"
              y1={chartH - r * (chartH - 16)}
              x2={chartW}
              y2={chartH - r * (chartH - 16)}
              stroke="#E2E8F0"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
          ))}
          {collectedArea && <path d={collectedArea} fill="url(#surjodoy-emerald-area)" />}
          {disbursedLine && (
            <path
              d={disbursedLine}
              fill="none"
              stroke="#F58220"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
          )}
          {collectedLine && (
            <path d={collectedLine} fill="none" stroke="#0B5D38" strokeWidth="2.8" strokeLinecap="round" />
          )}
          {collectedPts.map((pt, i) => {
            const isActive = hoverIdx === i;
            return (
              <g
                key={pt.month + i}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => setHoverIdx(isActive ? null : i)}
                className="cursor-pointer"
              >
                <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? '5.5' : '3.5'}
                  fill={isActive ? '#0B5D38' : '#ffffff'}
                  stroke="#0B5D38"
                  strokeWidth="2.2"
                />
                <circle
                  cx={disbursedPts[i].x}
                  cy={disbursedPts[i].y}
                  r={isActive ? '4.5' : '2.8'}
                  fill="#F58220"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
          {latestCollected && (
            <circle cx={latestCollected.x} cy={latestCollected.y} r="9" fill="#0B5D38" opacity="0.2" className="pointer-events-none">
              <animate attributeName="r" values="4;11;4" dur="2.2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.35;0.05;0.35" dur="2.2s" repeatCount="indefinite" />
            </circle>
          )}
        </svg>

        {hoverIdx !== null && safeData[hoverIdx] && (
          <div className="mt-1 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{safeData[hoverIdx].month}</span>
            <span className="font-mono text-emerald-300">আদায়: {formatBDT(safeData[hoverIdx].collected)}</span>
            <span className="font-mono text-orange-300">বিতরণ: {formatBDT(safeData[hoverIdx].disbursed)}</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500">
        {safeData.map((d, idx) => (
          <span
            key={d.month + idx}
            className={`truncate text-center flex-1 ${hoverIdx === idx ? 'font-bold text-slate-900' : ''}`}
          >
            {d.month}
          </span>
        ))}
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

  const centerPct = hovered === 'unpaid' ? unpaidPct : paidPct;
  const centerLbl = hovered === 'unpaid' ? 'জমা করেনি' : 'আদায় হার';

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="#FEE2E2" strokeWidth="15" />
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
            stroke="#DC2626"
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
              hovered === 'unpaid' ? 'text-red-600' : 'text-[#0B5D38]'
            }`}
          >
            {toBanglaDigits(centerPct)}%
          </span>
          <span className="text-[11px] text-slate-500">{centerLbl}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5 text-xs">
        <div className="flex items-center justify-between text-[11px] text-slate-500 pb-1 border-b border-slate-100">
          <span>রানিং মাস: {runningMonth}</span>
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
          className="flex items-center justify-between py-1.5 px-2 rounded-lg bg-red-50/60 hover:bg-red-100/70 cursor-pointer"
        >
          <span className="flex items-center gap-2 font-bold text-red-700">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
            </span>
            জমা করেনি
          </span>
          <span className="font-mono tabular-nums font-bold text-red-600">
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
  const centerValue =
    hoveredSlice === 'active'
      ? Math.round((activeLoans / total) * 100)
      : hoveredSlice === 'closed'
      ? Math.round((closedLoans / total) * 100)
      : hoveredSlice === 'overdue'
      ? Math.round((overdueLoans / total) * 100)
      : regularPct;
  const centerLabel =
    hoveredSlice === 'active'
      ? 'চলমান ঋণ'
      : hoveredSlice === 'closed'
      ? 'পরিশোধিত'
      : hoveredSlice === 'overdue'
      ? 'বকেয়া / বিলম্ব'
      : 'নিয়মিত হার';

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
            {toBanglaDigits(centerValue)}%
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
            পরিশোধিত ঋণ (PAID)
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
            বকেয়া / বিলম্বিত
          </span>
          <span className="font-mono tabular-nums font-bold text-red-700">
            {toBanglaDigits(overdueLoans)}টি ({toBanglaDigits(Math.round((overdueLoans / total) * 100))}%)
          </span>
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
  const maxVal = Math.max(100000, totalPayable, totalDisbursed, totalCollected, totalCapital);
  const recoveryPct = totalPayable > 0 ? Math.round((totalCollected / totalPayable) * 100) : 0;

  const rows = [
    { label: 'মোট পুঁজি তহবিল (মূলধন + সঞ্চয়)', amount: totalCapital, color: 'bg-slate-800', note: 'তহবিল ভিত্তি' },
    { label: 'মোট ঋণ বিতরণ (আসল)', amount: totalDisbursed, color: 'bg-[#0284C7]', note: 'মাঠে প্রদত্ত' },
    { label: 'মুনাফাসহ মোট প্রদেয় পাওনা', amount: totalPayable, color: 'bg-slate-500', note: '২০% সার্ভিস চার্জসহ' },
    { label: 'মোট কিস্তি আদায়', amount: totalCollected, color: 'bg-[#0B5D38]', note: `${toBanglaDigits(recoveryPct)}% আদায়` },
    {
      label: 'মাঠে অবশিষ্ট বকেয়া (DUE)',
      amount: totalDue,
      color: 'bg-red-600',
      note: 'প্রাপ্য কিস্তি',
      highlightRed: true,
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
        const isRed = Boolean((row as { highlightRed?: boolean }).highlightRed) || row.amount < 0;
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
  const maxLedgerVal = Math.max(1000, ...safeLedger.flatMap((d) => [d.income, d.expense]));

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
          {[0.5, 1].map((ratio) => (
            <div
              key={ratio}
              className="absolute left-0 right-0 border-t border-dashed border-slate-200 pointer-events-none flex items-center"
              style={{ bottom: `${ratio * 136 + 4}px` }}
            >
              <span className="text-[10px] font-mono tabular-nums text-slate-400 bg-white pr-1.5 w-12 text-right">
                {formatBDT(Math.round(maxLedgerVal * ratio))}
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
              className={`flex-1 text-center text-[10px] truncate ${
                hoverLedgerIdx === idx ? 'font-bold text-slate-900' : 'text-slate-500'
              }`}
            >
              {item.month}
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
  const maxVal = Math.max(5000, ...series.map((s) => s.total));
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
        {[0.5, 1].map((ratio) => (
          <div
            key={ratio}
            className="absolute left-0 right-0 border-t border-dashed border-slate-200 pointer-events-none flex items-center"
            style={{ bottom: `${ratio * 108 + 4}px` }}
          >
            <span className="text-[10px] font-mono tabular-nums text-slate-400 bg-white pr-1.5 w-12 text-right">
              {formatBDT(Math.round(maxVal * ratio))}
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
            className={`flex-1 text-center text-[10px] truncate ${
              hoverIdx === idx ? 'font-bold text-slate-900' : 'text-slate-500'
            }`}
          >
            {pt.month}
          </div>
        ))}
      </div>
    </div>
  );
}
