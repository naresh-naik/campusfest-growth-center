import React from 'react';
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
  onOpenCampaign?: (campaignName: string) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  overview,
  diagnose,
  regSeries,
  spendSeries,
  createdTaskKeys,
  onRequestCreateTask,
  onOpenCampaign,
}) => {
  const { funnel, target, vs_target, projection } = overview;
  const showPostEventRate = funnel.show_rate_confirmed !== null;
  const isPostEventCost = funnel.cost_per_visitor_inr !== null;
  const dayEntries = Object.entries(funnel.unique_visitors_by_day).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  const goalGap = target.unique_external_visitors_goal - funnel.verified_unique_visitors;
  const allExternalRegRate =
    funnel.identified_external_people > 0
      ? funnel.registrations / funnel.identified_external_people
      : null;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Decision-First Snapshot Headline */}
      <section
        aria-label="Attendance goal summary"
        className="rounded-xl border border-stone-200 dark:border-slate-800 border-l-4 border-l-[#14532D] bg-white dark:bg-slate-900 px-4 py-3.5 sm:px-5 space-y-1.5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
            {funnel.verified_unique_visitors > 0
              ? goalGap > 0
                ? `${formatNumber(goalGap)} visitors short of goal`
                : goalGap === 0
                ? 'Attendance goal met exactly'
                : `${formatNumber(Math.abs(goalGap))} visitors above goal`
              : projection
              ? `Projected ${formatNumber(projection.projected_verified_visitors_excl_walkins)} visitors vs ${formatNumber(target.unique_external_visitors_goal)} target`
              : `${formatNumber(funnel.registrations)} registrations ahead of 12 Apr 2025`}
          </h2>
          <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
            {funnel.verified_admission_events > 0
              ? `${formatNumber(funnel.verified_admission_events)} verified scans · ${formatNumber(funnel.excluded_non_external_admissions)} staff/internal excluded`
              : `Snapshot: ${funnel.as_of.slice(0, 10)}`}
          </span>
        </div>

        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {funnel.verified_unique_visitors > 0 ? (
            <>
              <strong>{formatNumber(funnel.verified_unique_visitors)} verified visitors</strong> against a target of{' '}
              <strong>{formatNumber(target.unique_external_visitors_goal)}</strong> ({formatPct(vs_target.visitors_pct, 1)}).{' '}
              {dayEntries.map(([day, count], i) => (
                <React.Fragment key={day}>
                  {i > 0 && ' · '}
                  {formatShortDate(day)}: {formatNumber(count)}
                </React.Fragment>
              ))}
              {funnel.visitors_both_days > 0 && ` · ${formatNumber(funnel.visitors_both_days)} attended both days`}
              .
            </>
          ) : projection ? (
            <>
              <strong>Actual attendance:</strong> {formatNumber(funnel.verified_unique_visitors)} (event opens 12 Apr 2025) ·{' '}
              <strong>Observed:</strong> {formatNumber(funnel.registrations)} registrations ({projection.recent_registrations_per_day}/day 14d pace) ·{' '}
              <strong>Assumed:</strong> {formatPct(projection.assumed_show_rate, 0)} show rate (excl. walk-ins).
            </>
          ) : (
            <>
              {formatNumber(funnel.registrations)} registrations recorded ({formatNumber(funnel.status_at_doors.confirmed)} confirmed at doors,{' '}
              {formatNumber(funnel.status_at_doors.waitlisted)} waitlisted).
            </>
          )}
        </p>
      </section>

      {/* Top Decisions Directly Below Headline */}
      <AttentionList
        diagnose={diagnose}
        createdKeys={createdTaskKeys}
        onRequestCreateTask={onRequestCreateTask}
        onOpenCampaign={onOpenCampaign}
      />

      {/* Projection Banner (pre-event only, when GC.overview().projection exists) */}
      {projection && (
        <div className="rounded-xl border border-amber-300/90 dark:border-amber-800/70 border-l-4 border-l-[#FFE70B] bg-amber-50/70 dark:bg-amber-950/25 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
              Pre-event projection · {projection.days_to_event} days remaining
            </span>
            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 max-w-full break-words">
              {projection.method}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-stone-200/80 dark:border-slate-800 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">14d run-rate (observed)</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {projection.recent_registrations_per_day} / day
              </p>
            </div>
            <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-stone-200/80 dark:border-slate-800 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Projected registrations</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {formatNumber(projection.projected_registrations)}
              </p>
            </div>
            <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-stone-200/80 dark:border-slate-800 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Projected confirmed</p>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {formatNumber(projection.projected_confirmed)}
              </p>
            </div>
            <div className="rounded-lg bg-white dark:bg-slate-900/70 border border-blue-200 dark:border-blue-800 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Projected visitors (excl. walk-ins)
              </p>
              <p className="font-display text-lg font-bold text-[#3C78D8] dark:text-blue-400 tabular-nums mt-0.5">
                {formatNumber(projection.projected_verified_visitors_excl_walkins)}{' '}
                <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400">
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        {/* 1. Verified attendees (Primary Goal) */}
        <div className="xl:col-span-2">
          <KpiCard
            title="Verified attendees"
            badge="Primary goal"
            value={formatNumber(funnel.verified_unique_visitors)}
            goalText={`Goal ${formatNumber(target.unique_external_visitors_goal)} · ${formatPct(vs_target.visitors_pct, 0)}`}
            progress={vs_target.visitors_pct}
            highlight
            footnote={
              funnel.verified_unique_visitors > 0
                ? `${formatNumber(funnel.registered_visitors)} registered + ${formatNumber(funnel.walk_in_visitors)} walk-ins · ${formatNumber(funnel.repeat_admissions)} repeat entries excluded`
                : 'Event opens 12 Apr 2025 10:00 IST'
            }
          />
        </div>

        {/* 2. Registrations vs goal */}
        <div className="xl:col-span-2">
          <KpiCard
            title="Registrations"
            value={formatNumber(funnel.registrations)}
            goalText={`Goal ${formatNumber(target.registration_goal)} · ${formatPct(vs_target.registrations_pct, 0)}`}
            progress={vs_target.registrations_pct}
            footnote={
              allExternalRegRate != null
                ? `${formatPct(allExternalRegRate, 1)} of ${formatNumber(funnel.identified_external_people)} all-external identified`
                : `${formatNumber(funnel.identified_external_people)} identified external people`
            }
          />
        </div>

        {/* 3. Confirmed at doors (+ cancelled and waitlisted) */}
        <div className="xl:col-span-2">
          <KpiCard
            title="Confirmed at doors"
            value={formatNumber(funnel.status_at_doors.confirmed)}
            goalText={
              funnel.registrations > 0
                ? `${formatPct(funnel.status_at_doors.confirmed / funnel.registrations, 1)} of registrations`
                : 'No registrations yet'
            }
            footnote={
              <span className="flex flex-wrap gap-x-3 gap-y-0.5">
                <span>
                  Cancelled: <strong className="text-slate-700 dark:text-slate-200">{formatNumber(funnel.status_at_doors.cancelled)}</strong>
                </span>
                <span>
                  Waitlisted: <strong className="text-amber-700 dark:text-amber-400">{formatNumber(funnel.status_at_doors.waitlisted)}</strong>
                </span>
                <span>
                  Interested: <strong className="text-slate-700 dark:text-slate-200">{formatNumber(funnel.status_at_doors.interested)}</strong>
                </span>
              </span>
            }
          />
        </div>

        {/* 4. Show rate (ONLY after the event) */}
        {showPostEventRate && (
          <div className="xl:col-span-2">
            <KpiCard
              title="Show rate"
              badge="Post-event"
              value={formatPct(funnel.show_rate_confirmed, 1)}
              goalText="Verified registered ÷ confirmed at doors"
              progress={funnel.show_rate_confirmed}
              footnote={
                funnel.confirmed_no_shows != null
                  ? `${formatNumber(funnel.confirmed_no_shows)} confirmed no-shows`
                  : undefined
              }
            />
          </div>
        )}

        {/* 5. Spend vs budget */}
        <div className={showPostEventRate ? 'xl:col-span-2' : 'xl:col-span-3'}>
          <KpiCard
            title="Spend vs budget"
            value={formatINR(funnel.spend_inr)}
            goalText={`Budget ${formatINR(target.marketing_budget_inr)} · ${formatPct(vs_target.budget_used_pct, 0)}`}
            progress={vs_target.budget_used_pct}
            footnote={`${target.target_version} (${target.source})`}
          />
        </div>

        {/* 6. ₹ per verified attendee (₹ per registration before the event) */}
        <div className={showPostEventRate ? 'xl:col-span-2' : 'sm:col-span-2 xl:col-span-3'}>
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
                : 'Pre-event cost per reg (attendee CAC tracked post-event)'
            }
            footnote={
              isPostEventCost
                ? `${formatINR(funnel.spend_inr)} ÷ ${formatNumber(funnel.verified_unique_visitors)} verified attendees`
                : `${formatINR(funnel.spend_inr)} ÷ ${formatNumber(funnel.registrations)} registrations`
            }
          />
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5">
        <FunnelChart funnel={funnel} />
        <WeeklyComboChart regSeries={regSeries} spendSeries={spendSeries} />
      </div>
    </div>
  );
};

interface KpiCardProps {
  title: string;
  badge?: string;
  value: string;
  goalText: string;
  progress?: number | null;
  highlight?: boolean;
  footnote?: React.ReactNode;
}

const KpiCard: React.FC<KpiCardProps> = ({
  title,
  badge,
  value,
  goalText,
  progress,
  highlight,
  footnote,
}) => {
  const pctWidth = progress != null ? Math.min(100, Math.max(0, progress * 100)) : null;
  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-2.5 bg-white dark:bg-slate-900 ${
        highlight
          ? 'border-[#3C78D8]/45 border-t-[3px] border-t-[#3C78D8] dark:border-blue-500/50 dark:border-t-blue-400'
          : 'border-stone-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[11px] font-semibold uppercase tracking-wider ${
            highlight ? 'text-[#3C78D8] dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {title}
        </span>
        {badge && (
          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {badge}
          </span>
        )}
      </div>

      <div>
        <div className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
          {value}
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
          {goalText}
        </div>
      </div>

      {pctWidth !== null && (
        <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              highlight ? 'bg-[#3C78D8]' : 'bg-slate-600 dark:bg-slate-400'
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
