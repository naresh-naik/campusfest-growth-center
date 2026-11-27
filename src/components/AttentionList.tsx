import React, { useMemo } from 'react';
import { ArrowUpRight, Check, Plus } from 'lucide-react';
import type { DiagnoseFinding, DiagnoseResult } from '../types/gc';

interface AttentionListProps {
  diagnose: DiagnoseResult;
  createdKeys: Record<string, string>;
  onRequestCreateTask: (finding: DiagnoseFinding, key: string) => void;
  onOpenCampaign?: (campaignName: string) => void;
}

const SEVERITY_STYLES: Record<DiagnoseFinding['severity'], string> = {
  high: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900',
  medium: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900',
  low: 'bg-stone-100 text-slate-700 border-stone-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const SEVERITY_RAIL: Record<DiagnoseFinding['severity'], string> = {
  high: 'border-l-red-600',
  medium: 'border-l-amber-600',
  low: 'border-l-slate-400',
};

const SEVERITY_RANK: Record<DiagnoseFinding['severity'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

interface GroupedDecision {
  key: string;
  severity: DiagnoseFinding['severity'];
  campaign: string;
  findings: string[];
  actions: string[];
  representative: DiagnoseFinding;
}

export const AttentionList: React.FC<AttentionListProps> = ({
  diagnose,
  createdKeys,
  onRequestCreateTask,
  onOpenCampaign,
}) => {
  const snapshotDate = diagnose.as_of.slice(0, 10);

  // Group findings for the same campaign into one consolidated decision item
  const groupedDecisions: GroupedDecision[] = useMemo(() => {
    const byCampaign = new Map<string, DiagnoseFinding[]>();
    const ungrouped: DiagnoseFinding[] = [];

    for (const f of diagnose.findings) {
      if (f.campaign && f.campaign !== 'All') {
        const list = byCampaign.get(f.campaign) ?? [];
        list.push(f);
        byCampaign.set(f.campaign, list);
      } else {
        ungrouped.push(f);
      }
    }

    const groups: GroupedDecision[] = [];

    for (const [campaign, items] of byCampaign.entries()) {
      const sorted = [...items].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
      const top = sorted[0];
      const combinedFinding = sorted.map((x) => x.finding).join(' · ');
      const uniqueActions = Array.from(new Set(sorted.map((x) => x.action)));
      const combinedAction = uniqueActions.join('; ');
      groups.push({
        key: `${top.severity}::${campaign}::${combinedFinding}`,
        severity: top.severity,
        campaign,
        findings: sorted.map((x) => x.finding),
        actions: uniqueActions,
        representative: {
          severity: top.severity,
          campaign,
          finding: combinedFinding,
          action: combinedAction,
        },
      });
    }

    for (const item of ungrouped) {
      groups.push({
        key: `${item.severity}::${item.campaign}::${item.finding}`,
        severity: item.severity,
        campaign: item.campaign,
        findings: [item.finding],
        actions: [item.action],
        representative: item,
      });
    }

    return groups.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  }, [diagnose.findings]);

  return (
    <section
      aria-labelledby="top-decisions-heading"
      className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="top-decisions-heading" className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            What needs attention ({groupedDecisions.length})
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Top decisions as of {snapshotDate} · {diagnose.basis}
          </p>
        </div>
      </div>

      {groupedDecisions.length === 0 ? (
        <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          No threshold breaches or anomalies flagged at this snapshot date.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {groupedDecisions.map((item, idx) => {
            const createdTaskId = createdKeys[item.key];
            return (
              <li
                key={`${item.key}-${idx}`}
                className={`p-3.5 rounded-lg border border-stone-200/90 dark:border-slate-800 border-l-[3px] ${
                  SEVERITY_RAIL[item.severity]
                } bg-stone-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                        SEVERITY_STYLES[item.severity]
                      }`}
                    >
                      {item.severity}
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.campaign}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      as of {snapshotDate}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.findings.join(' · ')}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <strong>Next action:</strong> {item.actions.join('; ')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.campaign !== 'All' && onOpenCampaign && (
                    <button
                      type="button"
                      onClick={() => onOpenCampaign(item.campaign)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-stone-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      <span>Open campaign</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRequestCreateTask(item.representative, item.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      createdTaskId
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-[#3C78D8] hover:bg-blue-700 text-white'
                    }`}
                  >
                    {createdTaskId ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Task {createdTaskId} saved</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Prepare task</span>
                      </>
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
