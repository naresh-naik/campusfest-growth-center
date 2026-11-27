import React from 'react';
import {
  CheckCircle2,
  Compass,
  IndianRupee,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  DiagnoseFinding,
  DiagnoseResult,
  OverviewResult,
  SeriesResult,
} from '../types/gc';
import { formatINR, formatNumber, formatPct, formatShortDate } from '../utils/format';
import { AttentionList } from './AttentionList';
import { FunnelChart } from './FunnelChart';
import { WeeklyComboChart } from './WeeklyComboChart';

interface OverviewTabProps {
  overview: OverviewResult;
  diagnose: DiagnoseResult;
  regSeries: SeriesResult;
  spendSeries: SeriesResult;
  createdTaskKeys: Record<string, string>;
  onRequestCreateTask: (finding: DiagnoseFinding, key: string) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  overview,
  diagnose,
  regSeries,
  spendSeries,
  createdTaskKeys,
  onRequestCreateTask,
}) => {
  const { funnel, target, vs_target, projection } = overview;
  const showPostEventRate = funnel.show_rate_confirmed !== null;
  const isPostEventCost = funnel.cost_per_visitor_inr !== null;
  const dayEntries = Object.entries(funnel.unique_visitors_by_day).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Editorial Snapshot Pulse Strip */}
      <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#FFE70B]/60 text-slate-900 shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#3C78D8]" />
          </span>
          {funnel.verified_unique_visitors > 0 ? (
            <span>
              <strong className="text-slate-900 dark:text-slate-100">
                {formatNumber(funnel.verified_unique_visitors)} verified external visitors
              </strong>{' '}
              across{' '}
              {dayEntries.map(([day, count], i) => (
                <React.Fragment key={day}>
                  {i > 0 && ' · '}
                  <strong>{formatShortDate(day)}</strong> ({formatNumber(count)})
                </React.Fragment>
              ))}
              {funnel.visitors_both_days > 0 && (
                <>
                  {' · '}
                  <strong className="text-[#3C78D8] dark:text-blue-400">
                    {formatNumber(funnel.visitors_both_days)}
                  </strong>{' '}
                  attended both days
                </>
              )}
            </span>
          ) : (
            <span>
              <strong className="text-slate-900 dark:text-slate-100">
                {formatNumber(funnel.registrations)} registrations
              </strong>{' '}
              captured ({formatNumber(funnel.status_at_doors.confirmed)} confirmed at doors ·{' '}
              {formatNumber(funnel.status_at_doors.waitlisted)} waitlisted) ahead of{' '}
              <strong>12 Apr 2025</strong> doors open
            </span>
          )}
        </div>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          {funnel.verified_admission_events > 0
            ? `${formatNumber(funnel.verified_admission_events)} verified scans · ${formatNumber(funnel.excluded_non_external_admissions)} internal/staff excluded`
            : `Doors snapshot: ${funnel.doors_snapshot.slice(0, 10)}`}
        </span>
      </div>

      {/* Projection Banner (pre-event only, when GC.overview().projection exists) */}
      {projection && (
        <div className="rounded-2xl border border-amber-300/90 dark:border-amber-800/70 bg-gradient-to-br from-amber-50 via-yellow-50/60 to-white dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#FFE70B] text-slate-900 flex items-center justify-center shadow-2xs">
                <Compass className="w-4 h-4 text-[#3C78D8]" />
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                  Pre-Event Projection · {projection.days_to_event} days to event
                </span>
              </div>
            </div>
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/90 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 border border-amber-200 dark:border-amber-800">
              {projection.method}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-900/50 p-3">
              <p className="text-[11px] text-slate-600 dark:text-slate-400">14d run-rate (observed)</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {projection.recent_registrations_per_day} regs/day
              </p>
            </div>
            <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-900/50 p-3">
              <p className="text-[11px] text-slate-600 dark:text-slate-400">Projected registrations</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {formatNumber(projection.projected_registrations)}
              </p>
            </div>
            <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-900/50 p-3">
              <p className="text-[11px] text-slate-600 dark:text-slate-400">Projected confirmed</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {formatNumber(projection.projected_confirmed)}
              </p>
            </div>
            <div className="rounded-xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 p-3">
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Projected visitors (excl. walk-ins)
              </p>
              <p className="font-display text-lg font-bold text-[#3C78D8] dark:text-blue-400 tabular-nums mt-0.5">
                {formatNumber(projection.projected_verified_visitors_excl_walkins)}{' '}
                <span className="text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
                  vs {formatNumber(target.unique_external_visitors_goal)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
            <span>
              <strong className="text-emerald-700 dark:text-emerald-400">Observed:</strong>{' '}
              {projection.evidence.observed.join(', ')}
            </span>
            <span>
              <strong className="text-amber-700 dark:text-amber-400">Assumed:</strong>{' '}
              {projection.evidence.assumed.join(', ')}
            </span>
          </div>
        </div>
      )}

      {/* KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. Verified attendees (North Star) */}
        <KpiCard
          title="Verified attendees (North Star)"
          value={formatNumber(funnel.verified_unique_visitors)}
          goalText={`Goal: ${formatNumber(target.unique_external_visitors_goal)} (${formatPct(vs_target.visitors_pct, 0)})`}
          progress={vs_target.visitors_pct}
          highlight
          icon={<UserCheck className="w-4 h-4 text-[#3C78D8] dark:text-blue-400" />}
          footnote={
            funnel.verified_unique_visitors > 0
              ? `${formatNumber(funnel.registered_visitors)} registered + ${formatNumber(funnel.walk_in_visitors)} walk-ins · ${formatNumber(funnel.repeat_admissions)} repeat scans excluded`
              : 'Event opens 12 Apr 2025 10:00 IST'
          }
        />

        {/* 2. Registrations vs goal */}
        <KpiCard
          title="Registrations"
          value={formatNumber(funnel.registrations)}
          goalText={`Goal: ${formatNumber(target.registration_goal)} (${formatPct(vs_target.registrations_pct, 0)})`}
          progress={vs_target.registrations_pct}
          icon={<Users className="w-4 h-4 text-indigo-500" />}
          footnote={
            funnel.reg_per_identified != null
              ? `${formatPct(funnel.reg_per_identified, 0)} reg/identified · ${formatNumber(funnel.identified_external_people)} identified`
              : `${formatNumber(funnel.identified_external_people)} identified external people`
          }
        />

        {/* 3. Confirmed at doors (+ cancelled and waitlisted) */}
        <KpiCard
          title="Confirmed at doors"
          value={formatNumber(funnel.status_at_doors.confirmed)}
          goalText={
            funnel.registrations > 0
              ? `${formatPct(funnel.status_at_doors.confirmed / funnel.registrations, 1)} of registrations`
              : 'No registrations yet'
          }
          icon={<CheckCircle2 className="w-4 h-4 text-violet-500" />}
          footnote={
            <span className="flex flex-wrap gap-x-3 gap-y-0.5">
              <span>
                Cancelled: <strong className="text-slate-700 dark:text-slate-200">{formatNumber(funnel.status_at_doors.cancelled)}</strong>
              </span>
              <span>
                Waitlisted: <strong className="text-amber-600 dark:text-amber-400">{formatNumber(funnel.status_at_doors.waitlisted)}</strong>
              </span>
              <span>
                Interested: <strong className="text-slate-700 dark:text-slate-200">{formatNumber(funnel.status_at_doors.interested)}</strong>
              </span>
            </span>
          }
        />

        {/* 4. Show rate (ONLY after the event) */}
        {showPostEventRate && (
          <KpiCard
            title="Show rate (post-event)"
            value={formatPct(funnel.show_rate_confirmed, 1)}
            goalText="Verified registered ÷ confirmed at doors"
            progress={funnel.show_rate_confirmed}
            icon={<TrendingUp className="w-4 h-4 text-emerald-500" />}
            footnote={
              funnel.confirmed_no_shows != null
                ? `${formatNumber(funnel.confirmed_no_shows)} confirmed no-shows`
                : undefined
            }
          />
        )}

        {/* 5. Spend vs budget */}
        <KpiCard
          title="Spend vs budget"
          value={formatINR(funnel.spend_inr)}
          goalText={`Budget: ${formatINR(target.marketing_budget_inr)} (${formatPct(vs_target.budget_used_pct, 0)})`}
          progress={vs_target.budget_used_pct}
          icon={<IndianRupee className="w-4 h-4 text-amber-500" />}
          footnote={`Target: ${target.target_version} (${target.source})`}
        />

        {/* 6. ₹ per verified attendee (₹ per registration before the event) */}
        <KpiCard
          title={isPostEventCost ? '₹ per verified attendee' : '₹ per registration'}
          value={
            isPostEventCost
              ? formatINR(funnel.cost_per_visitor_inr, 1)
              : formatINR(funnel.cost_per_registration_inr, 1)
          }
          goalText={
            isPostEventCost
              ? `₹ per registration: ${formatINR(funnel.cost_per_registration_inr, 1)}`
              : 'Pre-event unit cost (₹ per visitor unlocks after event)'
          }
          icon={<IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
          footnote={
            isPostEventCost
              ? `${formatINR(funnel.spend_inr)} ÷ ${formatNumber(funnel.verified_unique_visitors)} verified attendees`
              : `${formatINR(funnel.spend_inr)} ÷ ${formatNumber(funnel.registrations)} registrations`
          }
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5">
        <FunnelChart funnel={funnel} />
        <WeeklyComboChart regSeries={regSeries} spendSeries={spendSeries} />
      </div>

      {/* What needs attention */}
      <AttentionList
        diagnose={diagnose}
        createdKeys={createdTaskKeys}
        onRequestCreateTask={onRequestCreateTask}
      />
    </div>
  );
};

interface KpiCardProps {
  title: string;
  value: string;
  goalText: string;
  progress?: number | null;
  highlight?: boolean;
  icon: React.ReactNode;
  footnote?: React.ReactNode;
}

const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  goalText,
  progress,
  highlight,
  icon,
  footnote,
}) => {
  const pctWidth = progress != null ? Math.min(100, Math.max(0, progress * 100)) : null;
  return (
    <div
      className={`relative rounded-2xl border p-4 sm:p-5 shadow-xs transition-all hover:shadow-sm flex flex-col justify-between gap-2.5 overflow-hidden ${
        highlight
          ? 'bg-gradient-to-br from-blue-50/90 via-white to-amber-50/40 dark:from-blue-950/35 dark:via-slate-900 dark:to-slate-900 border-blue-300/90 dark:border-blue-800/80 ring-1 ring-[#3C78D8]/15'
          : 'bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-800'
      }`}
    >
      {highlight && (
        <div
          className="absolute top-0 right-0 w-24 h-24 bg-[#FFE70B]/15 dark:bg-[#FFE70B]/5 rounded-bl-full pointer-events-none"
          aria-hidden="true"
        />
      )}

      <div className="relative flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold ${
            highlight ? 'text-[#3C78D8] dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {title}
        </span>
        <div className="w-7 h-7 rounded-lg bg-stone-100 dark:bg-slate-800/80 flex items-center justify-center">
          {icon}
        </div>
      </div>

      <div className="relative">
        <div className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
          {value}
        </div>
        <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
          {goalText}
        </div>
      </div>

      {pctWidth !== null && (
        <div className="h-2 w-full rounded-full bg-stone-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              highlight
                ? 'bg-gradient-to-r from-[#3C78D8] to-indigo-500'
                : 'bg-slate-600 dark:bg-slate-400'
            }`}
            style={{ width: `${pctWidth}%` }}
          />
        </div>
      )}

      {footnote && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug pt-0.5">
          {footnote}
        </div>
      )}
    </div>
  );
};
