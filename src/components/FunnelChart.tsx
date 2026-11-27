import React from 'react';
import type { FunnelResult } from '../types/gc';
import { formatNumber, formatPct } from '../utils/format';

interface FunnelChartProps {
  funnel: FunnelResult;
}

export const FunnelChart: React.FC<FunnelChartProps> = ({ funnel }) => {
  const personMax = Math.max(
    funnel.identified_external_people,
    funnel.registrations,
    funnel.status_at_doors.confirmed,
    funnel.verified_unique_visitors,
    1
  );

  const regPctOfIdent =
    funnel.identified_external_people > 0
      ? funnel.registrations / funnel.identified_external_people
      : null;
  const confPctOfReg =
    funnel.registrations > 0
      ? funnel.status_at_doors.confirmed / funnel.registrations
      : null;
  const verPctOfConf =
    funnel.status_at_doors.confirmed > 0 && funnel.verified_unique_visitors > 0
      ? funnel.registered_visitors / funnel.status_at_doors.confirmed
      : null;

  const regVisitorWidth = (funnel.registered_visitors / personMax) * 100;
  const walkinVisitorWidth = (funnel.walk_in_visitors / personMax) * 100;

  return (
    <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Acquisition &amp; Attendance Funnel
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Anonymous top-of-funnel events separated from deduplicated external people
          </p>
        </div>
        {funnel.walk_in_visitors > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#FFE70B] text-slate-900 border border-slate-900/15">
            Walk-ins highlighted: +{formatNumber(funnel.walk_in_visitors)}
          </span>
        )}
      </div>

      <div className="space-y-4">
        {/* Stage 1: Impressions (events, not people) */}
        <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-slate-800/50 border border-dashed border-stone-300 dark:border-slate-700 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Impressions
              </span>
              <span className="px-2 py-0.5 rounded bg-stone-200/90 dark:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                events, not people
              </span>
            </div>
            <span className="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatNumber(funnel.impressions_events)}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-stone-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full rounded-full bg-slate-500/80 dark:bg-slate-400/70"
              style={{
                width: funnel.impressions_events > 0 ? '100%' : '0%',
                backgroundImage:
                  'repeating-linear-gradient(45deg, transparent, transparent 6px, rgba(255,255,255,0.22) 6px, rgba(255,255,255,0.22) 12px)',
              }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Shown on its own scale — impressions are anonymous ad events, never unique people.
          </p>
        </div>

        {/* Monochromatic Cobalt Editorial Scale for People Stages */}
        <FunnelPersonRow
          label="Identified"
          sublabel="External people first seen ≤ snapshot"
          count={funnel.identified_external_people}
          max={personMax}
          barClass="bg-[#3C78D8]/45 dark:bg-blue-400/45"
        />

        <FunnelPersonRow
          label="Registered"
          sublabel="External registrations"
          badge={regPctOfIdent != null ? `${formatPct(regPctOfIdent, 1)} of identified` : undefined}
          count={funnel.registrations}
          max={personMax}
          barClass="bg-[#3C78D8]/65 dark:bg-blue-400/65"
        />

        <FunnelPersonRow
          label="Confirmed"
          sublabel="Confirmed at doors"
          badge={confPctOfReg != null ? `${formatPct(confPctOfReg, 1)} of registered` : undefined}
          count={funnel.status_at_doors.confirmed}
          max={personMax}
          barClass="bg-[#3C78D8]/85 dark:bg-blue-500/85"
        />

        {/* Stage 5: Verified attendees (stacked with walk-ins highlighted) */}
        <div className="space-y-1.5 pt-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                Verified attendees
              </span>
              {verPctOfConf != null && (
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-[#3C78D8] dark:bg-blue-950/70 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800">
                  {formatPct(verPctOfConf, 1)} show rate
                </span>
              )}
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {funnel.verified_unique_visitors > 0
                  ? `${formatNumber(funnel.registered_visitors)} registered + ${formatNumber(funnel.walk_in_visitors)} walk-ins`
                  : 'Event starts 12 Apr 2025'}
              </span>
            </div>
            <span className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatNumber(funnel.verified_unique_visitors)}
            </span>
          </div>

          <div className="h-7 w-full rounded-lg bg-stone-100 dark:bg-slate-800 overflow-hidden flex items-center p-0.5">
            {funnel.verified_unique_visitors > 0 ? (
              <div className="w-full h-full rounded-md overflow-hidden flex">
                <div
                  className="h-full bg-[#3C78D8] transition-all duration-500 flex items-center justify-end pr-2.5"
                  style={{ width: `${Math.max(regVisitorWidth, 0)}%` }}
                  title={`Registered verified attendees: ${formatNumber(funnel.registered_visitors)}`}
                >
                  {regVisitorWidth > 18 && (
                    <span className="text-[11px] font-bold text-white tabular-nums">
                      {formatNumber(funnel.registered_visitors)}
                    </span>
                  )}
                </div>
                {funnel.walk_in_visitors > 0 && (
                  <div
                    className="h-full bg-[#FFE70B] border-l border-slate-900/20 transition-all duration-500 flex items-center justify-center px-1.5"
                    style={{ width: `${Math.max(walkinVisitorWidth, 3.5)}%` }}
                    title={`Walk-in verified attendees: ${formatNumber(funnel.walk_in_visitors)}`}
                  >
                    {walkinVisitorWidth > 7 && (
                      <span className="text-[10px] font-bold text-slate-900 tabular-nums">
                        +{formatNumber(funnel.walk_in_visitors)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <span className="px-3 text-[11px] text-slate-400 dark:text-slate-500">
                0 verified attendees before event opens
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#3C78D8]" />
              Registered attendees ({formatNumber(funnel.registered_visitors)})
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-amber-300">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#FFE70B] border border-amber-500" />
              Walk-ins highlighted ({formatNumber(funnel.walk_in_visitors)})
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};

interface FunnelPersonRowProps {
  label: string;
  sublabel: string;
  badge?: string;
  count: number;
  max: number;
  barClass: string;
}

const FunnelPersonRow: React.FC<FunnelPersonRowProps> = ({
  label,
  sublabel,
  badge,
  count,
  max,
  barClass,
}) => {
  const pct = max > 0 ? Math.min(100, (count / max) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-800 dark:text-slate-200">{label}</span>
          {badge && (
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {badge}
            </span>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400">{sublabel}</span>
        </div>
        <span className="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {formatNumber(count)}
        </span>
      </div>
      <div className="h-5 w-full rounded-md bg-stone-100 dark:bg-slate-800 overflow-hidden p-0.5">
        <div
          className={`h-full rounded-sm ${barClass} transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
