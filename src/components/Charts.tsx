import { useState } from 'react';
import type { EntrepreneurAnalytics, MonthlyTrendPoint } from '../utils/calculations';
import { formatBDT, formatCountBn, formatPercentBn } from '../utils/formatters';

interface TrendChartProps {
  data: MonthlyTrendPoint[];
}

export function MonthlyCashflowChart({ data }: TrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) return null;

  const width = 760;
  const height = 270;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 42;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(
    ...data.map((d) => Math.max(d.disbursed, d.collected)),
    100000
  );
  const niceMax = Math.ceil(maxVal / 100000) * 100000;

  const stepX = chartW / Math.max(data.length - 1, 1);
  const getX = (i: number) => padLeft + i * stepX;
  const getY = (v: number) => padTop + chartH - (v / niceMax) * chartH;

  const buildPath = (getter: (d: MonthlyTrendPoint) => number) => {
    return data
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(getter(d)).toFixed(1)}`)
      .join(' ');
  };

  const collectedPath = buildPath((d) => d.collected);
  const disbursedPath = buildPath((d) => d.disbursed);
  const collectedArea = `${collectedPath} L ${getX(data.length - 1).toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            মাসিক ঋণ বিতরণ ও কিস্তি আদায়ের ধারা
          </h3>
          <p className="text-xs text-slate-500">
            জানুয়ারি ২০২৫ থেকে নভেম্বর ২০২৬ · প্রকৃত খাতা অনুযায়ী
          </p>
        </div>
        <div className="flex items-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
            কিস্তি আদায়
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
            ঋণ বিতরণ (আসল)
          </span>
        </div>
      </div>

      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs">
          <span className="font-semibold text-slate-800">{activePoint.label}</span>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span className="text-teal-700 font-medium">
              আদায়: {formatBDT(activePoint.collected)}
            </span>
            <span className="text-amber-700 font-medium">
              বিতরণ: {formatBDT(activePoint.disbursed)}
            </span>
            <span className="text-slate-600">
              সঞ্চয়: {formatBDT(activePoint.savings)}
            </span>
          </div>
        </div>
      )}

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[560px] h-auto select-none"
          role="img"
          aria-label="মাসিক ঋণ বিতরণ ও আদায়ের চার্ট"
        >
          <defs>
            <linearGradient id="collectedGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0d9488" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0d9488" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((t) => {
            const val = niceMax * t;
            const y = getY(val);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={t === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-numeric"
                >
                  {val === 0 ? '০' : `${formatCountBn(val / 1000)}k`}
                </text>
              </g>
            );
          })}

          <path d={collectedArea} fill="url(#collectedGrad)" />

          <path
            d={disbursedPath}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <path
            d={collectedPath}
            fill="none"
            stroke="#0d9488"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {data.map((d, i) => {
            const cx = getX(i);
            const showLabel = i % 2 === 0 || i === data.length - 1;
            const isHovered = hoveredIdx === i;
            return (
              <g key={d.key}>
                {isHovered && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + chartH}
                    stroke="#94a3b8"
                    strokeDasharray="2 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={getY(d.disbursed)}
                  r={isHovered ? 4.5 : 2.8}
                  fill="#f59e0b"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <circle
                  cx={cx}
                  cy={getY(d.collected)}
                  r={isHovered ? 5 : 3}
                  fill="#0d9488"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 12}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px]"
                  >
                    {d.label}
                  </text>
                )}
                <rect
                  x={cx - stepX / 2}
                  y={padTop}
                  width={Math.max(stepX, 14)}
                  height={chartH + 24}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

interface LoanMixDonutProps {
  completedCount: number;
  activeCount: number;
  collectedAmount: number;
  totalLoanAmount: number;
}

export function LoanStatusDonut({
  completedCount,
  activeCount,
  collectedAmount,
  totalLoanAmount,
}: LoanMixDonutProps) {
  const total = Math.max(completedCount + activeCount, 1);
  const completedPct = (completedCount / total) * 100;
  const recoveryPct = totalLoanAmount > 0 ? (collectedAmount / totalLoanAmount) * 100 : 0;

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const completedArc = (completedPct / 100) * circumference;

  return (
    <div className="flex flex-col justify-between h-full gap-4">
      <div>
        <h3 className="text-base font-semibold text-slate-900">ঋণ অবস্থা ও আদায়ের অনুপাত</h3>
        <p className="text-xs text-slate-500">সর্বমোট {formatCountBn(total)}টি ঋণের অবস্থান</p>
      </div>

      <div className="flex items-center justify-center py-2">
        <div className="relative flex items-center justify-center">
          <svg width="156" height="156" viewBox="0 0 156 156" className="-rotate-90">
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke="#fef3c7"
              strokeWidth="18"
            />
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke="#059669"
              strokeWidth="18"
              strokeDasharray={`${completedArc} ${circumference}`}
              strokeLinecap="butt"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatPercentBn(recoveryPct, 1)}
            </span>
            <span className="text-[11px] text-slate-500">মোট আদায়</span>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-slate-100 pt-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            সম্পন্ন ঋণ (Successful)
          </span>
          <span className="font-semibold text-slate-900 tabular-nums">
            {formatCountBn(completedCount)}টি ({formatPercentBn(completedPct, 1)})
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-300" />
            চলমান ঋণ (Active)
          </span>
          <span className="font-semibold text-slate-900 tabular-nums">
            {formatCountBn(activeCount)}টি ({formatPercentBn(100 - completedPct, 1)})
          </span>
        </div>
      </div>
    </div>
  );
}

interface EntrepreneurShareChartProps {
  stats: EntrepreneurAnalytics[];
}

export function EntrepreneurShareChart({ stats }: EntrepreneurShareChartProps) {
  const maxCap = Math.max(...stats.map((s) => s.totalCapital), 1);
  const maxOperated = Math.max(...stats.map((s) => s.operatedTotalLoan), 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            উদ্যোক্তাভিত্তিক মূলধন ও কিস্তি পরিচালনা তুলনা
          </h3>
          <p className="text-xs text-slate-500">
            ব্যক্তিগত মোট মূলধন (প্রাথমিক + সঞ্চয়) এবং পরিচালিত মোট ঋণের পরিমাণ
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
            মোট মূলধন
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-800" />
            পরিচালিত ঋণ (মুনাফাসহ)
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {stats.map((ent) => {
          const capPct = (ent.totalCapital / maxCap) * 100;
          const opPct = (ent.operatedTotalLoan / maxOperated) * 100;
          return (
            <div key={ent.id} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <div className="font-semibold text-slate-800">
                  {ent.name}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    · অংশীদারিত্ব {formatPercentBn(ent.capitalSharePct)}
                  </span>
                </div>
                <div className="text-xs text-slate-600 tabular-nums">
                  মূলধন {formatBDT(ent.totalCapital)} · পরিচালিত {formatCountBn(ent.operatedTotalCount)}টি ({formatBDT(ent.operatedTotalLoan)})
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all duration-300"
                    style={{ width: `${capPct}%` }}
                  />
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-800 transition-all duration-300"
                    style={{ width: `${opPct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
