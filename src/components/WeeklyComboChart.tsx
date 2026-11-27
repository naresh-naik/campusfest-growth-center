import React, { useMemo, useState } from 'react';
import type { SeriesResult } from '../types/gc';
import { formatINR, formatNumber, formatShortDate } from '../utils/format';

interface WeeklyComboChartProps {
  regSeries: SeriesResult;
  spendSeries: SeriesResult;
}

interface CombinedWeek {
  period: string;
  registrations: number;
  spend: number;
}

export const WeeklyComboChart: React.FC<WeeklyComboChartProps> = ({
  regSeries,
  spendSeries,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const data: CombinedWeek[] = useMemo(() => {
    const map = new Map<string, CombinedWeek>();
    for (const pt of regSeries.points) {
      map.set(pt.period, { period: pt.period, registrations: pt.value, spend: 0 });
    }
    for (const pt of spendSeries.points) {
      const prev = map.get(pt.period) ?? { period: pt.period, registrations: 0, spend: 0 };
      prev.spend = pt.value;
      map.set(pt.period, prev);
    }
    return Array.from(map.values()).sort((a, b) => (a.period < b.period ? -1 : a.period > b.period ? 1 : 0));
  }, [regSeries, spendSeries]);

  const width = 680;
  const height = 280;
  const pad = { top: 24, right: 64, bottom: 44, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxRegs = Math.max(10, ...data.map((d) => d.registrations));
  const niceMaxRegs = Math.ceil(maxRegs / 50) * 50;

  const minSpendRaw = Math.min(0, ...data.map((d) => d.spend));
  const maxSpendRaw = Math.max(5000, ...data.map((d) => d.spend));
  const niceMinSpend = minSpendRaw < 0 ? Math.floor(minSpendRaw / 5000) * 5000 : 0;
  const niceMaxSpend = Math.ceil(maxSpendRaw / 5000) * 5000;
  const spendSpan = niceMaxSpend - niceMinSpend || 1;

  const regY = (v: number) => pad.top + plotH - (v / niceMaxRegs) * plotH;
  const spendY = (v: number) => pad.top + plotH - ((v - niceMinSpend) / spendSpan) * plotH;

  const step = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(30, Math.max(11, step * 0.54));

  const linePath = data
    .map((d, i) => {
      const cx = pad.left + step * i + step / 2;
      const cy = spendY(d.spend);
      return `${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    data.length > 1
      ? `${linePath} L ${(pad.left + step * (data.length - 1) + step / 2).toFixed(1)} ${spendY(0).toFixed(1)} L ${(pad.left + step / 2).toFixed(1)} ${spendY(0).toFixed(1)} Z`
      : '';

  const eventWeekIdx = data.findIndex((d) => d.period === '2025-04-07');
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Weekly Registrations &amp; Spend Cadence
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Monday-start weeks from <code className="text-[11px]">GC.series</code> (bars: registrations · line: net spend)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
            <span className="w-3 h-3 rounded-xs bg-[#3C78D8]" />
            Registrations
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
            <span className="w-3 h-0.5 bg-amber-500 inline-block" />
            Spend (₹)
          </span>
          {eventWeekIdx >= 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-[#FFE70B]/40 dark:bg-amber-900/40 px-2 py-0.5 rounded-full">
              Event week (12–13 Apr)
            </span>
          )}
        </div>
      </div>

      {data.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
          No weekly activity recorded up to the selected date.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none overflow-visible"
            role="img"
            aria-label="Weekly registrations bar chart and weekly spend line chart"
          >
            <defs>
              <linearGradient id="spendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="regBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3C78D8" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.72" />
              </linearGradient>
            </defs>

            {/* Event week highlight column */}
            {eventWeekIdx >= 0 && (
              <rect
                x={pad.left + step * eventWeekIdx + 2}
                y={pad.top}
                width={Math.max(0, step - 4)}
                height={plotH}
                rx={6}
                className="fill-[#FFE70B]/20 dark:fill-amber-400/10"
              />
            )}

            {/* Horizontal grid lines based on 4 ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = pad.top + plotH * (1 - t);
              const regTick = Math.round(niceMaxRegs * t);
              const spendTick = Math.round(niceMinSpend + spendSpan * t);
              return (
                <g key={t}>
                  <line
                    x1={pad.left}
                    x2={width - pad.right}
                    y1={y}
                    y2={y}
                    className="stroke-stone-200 dark:stroke-slate-800"
                    strokeDasharray={t === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] tabular-nums"
                  >
                    {regTick}
                  </text>
                  <text
                    x={width - pad.right + 8}
                    y={y + 3}
                    textAnchor="start"
                    className="fill-amber-600 dark:fill-amber-400 text-[10px] tabular-nums"
                  >
                    {spendTick < 0
                      ? `−₹${Math.abs(spendTick / 1000).toFixed(0)}k`
                      : `₹${(spendTick / 1000).toFixed(0)}k`}
                  </text>
                </g>
              );
            })}

            {/* Zero spend reference line when negative spend exists */}
            {niceMinSpend < 0 && (
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={spendY(0)}
                y2={spendY(0)}
                className="stroke-amber-400/70"
                strokeDasharray="4 2"
              />
            )}

            {/* Soft spend area fill */}
            {areaPath && <path d={areaPath} fill="url(#spendAreaGrad)" />}

            {/* Active hover guide line */}
            {hoveredIdx !== null && (
              <line
                x1={pad.left + step * hoveredIdx + step / 2}
                x2={pad.left + step * hoveredIdx + step / 2}
                y1={pad.top}
                y2={pad.top + plotH}
                className="stroke-[#3C78D8]/40"
                strokeDasharray="3 3"
              />
            )}

            {/* Bars (Registrations) */}
            {data.map((d, i) => {
              const cx = pad.left + step * i + step / 2;
              const x = cx - barW / 2;
              const y = regY(d.registrations);
              const barH = pad.top + plotH - y;
              const active = hoveredIdx === i;
              return (
                <g key={d.period}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(0, barH)}
                    rx={4}
                    fill={active ? '#2563EB' : 'url(#regBarGrad)'}
                    className="transition-opacity"
                    opacity={hoveredIdx === null || active ? 1 : 0.7}
                  />
                  {/* X-axis label */}
                  {(data.length <= 8 || i % 2 === 0 || i === data.length - 1) && (
                    <text
                      x={cx}
                      y={height - 16}
                      textAnchor="middle"
                      className={`text-[10px] ${
                        active
                          ? 'fill-[#3C78D8] dark:fill-blue-400 font-bold'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      {formatShortDate(d.period)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Line (Spend) */}
            {data.length > 1 && (
              <path
                d={linePath}
                fill="none"
                className="stroke-amber-500 dark:stroke-amber-400"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Points & invisible hover columns */}
            {data.map((d, i) => {
              const cx = pad.left + step * i + step / 2;
              const cy = spendY(d.spend);
              const active = hoveredIdx === i;
              return (
                <g key={`pt-${d.period}`}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={active ? 5.5 : 3.5}
                    className="fill-amber-500 dark:fill-amber-400 stroke-white dark:stroke-slate-900 transition-all"
                    strokeWidth={2}
                  />
                  <rect
                    x={pad.left + step * i}
                    y={pad.top}
                    width={step}
                    height={plotH}
                    fill="transparent"
                    className="cursor-crosshair focus:outline-2 focus:outline-[#3C78D8]"
                    tabIndex={0}
                    role="button"
                    aria-label={`Week of ${formatShortDate(d.period)}: ${formatNumber(d.registrations)} registrations, ${formatINR(d.spend)} net spend`}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(i)}
                    onClick={() => setHoveredIdx(i)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        setHoveredIdx((idx) => (idx === null ? 0 : Math.min(data.length - 1, idx + 1)));
                      } else if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        setHoveredIdx((idx) => (idx === null ? 0 : Math.max(0, idx - 1)));
                      }
                    }}
                  />
                </g>
              );
            })}
          </svg>

          {/* Tooltip strip + Accessible Table Toggle */}
          <div className="mt-1.5 min-h-[30px] flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200/70 dark:border-slate-700/70 text-xs text-slate-700 dark:text-slate-300">
            {hovered ? (
              <>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Week of {formatShortDate(hovered.period)}{' '}
                  <span className="font-mono text-[11px] text-slate-500">({hovered.period})</span>
                </span>
                <div className="flex items-center gap-4 tabular-nums">
                  <span>
                    Registrations: <strong className="text-[#3C78D8] dark:text-blue-400">{formatNumber(hovered.registrations)}</strong>
                  </span>
                  <span>
                    Net spend: <strong className="text-amber-700 dark:text-amber-400">{formatINR(hovered.spend)}</strong>
                  </span>
                </div>
              </>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Hover, tap, or focus any week bar to inspect weekly registrations and net spend.
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowTable((s) => !s)}
              aria-expanded={showTable}
              className="text-[11px] font-semibold text-[#3C78D8] dark:text-blue-400 hover:underline cursor-pointer ml-auto"
            >
              {showTable ? 'Hide data table' : 'View data table'}
            </button>
          </div>

          {showTable && (
            <div className="mt-2 overflow-x-auto rounded-lg border border-stone-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-stone-50 dark:bg-slate-800/70 border-b border-stone-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                    <th className="px-3 py-2 font-semibold">Week starting</th>
                    <th className="px-3 py-2 font-semibold text-right">Registrations</th>
                    <th className="px-3 py-2 font-semibold text-right">Net spend (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                  {data.map((d) => (
                    <tr
                      key={d.period}
                      className={d.period === '2025-04-07' ? 'bg-amber-50/70 dark:bg-amber-950/25' : ''}
                    >
                      <td className="px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                        {formatShortDate(d.period)} ({d.period})
                        {d.period === '2025-04-07' && (
                          <span className="ml-2 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                            Event week
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{formatNumber(d.registrations)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{formatINR(d.spend)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
