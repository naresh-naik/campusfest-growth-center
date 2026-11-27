import React from 'react';
import { Check, Plus } from 'lucide-react';
import type { DiagnoseFinding, DiagnoseResult } from '../types/gc';

interface AttentionListProps {
  diagnose: DiagnoseResult;
  createdKeys: Record<string, string>;
  onRequestCreateTask: (finding: DiagnoseFinding, key: string) => void;
}

const SEVERITY_STYLES: Record<DiagnoseFinding['severity'], string> = {
  high: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900',
  medium: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900',
  low: 'bg-stone-100 text-slate-700 border-stone-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const SEVERITY_RAIL: Record<DiagnoseFinding['severity'], string> = {
  high: 'border-l-red-500',
  medium: 'border-l-amber-500',
  low: 'border-l-slate-400',
};

export const AttentionList: React.FC<AttentionListProps> = ({
  diagnose,
  createdKeys,
  onRequestCreateTask,
}) => {
  return (
    <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
          What needs attention
        </h3>
        <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          {diagnose.basis}
        </span>
      </div>

      {diagnose.findings.length === 0 ? (
        <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          No threshold breaches or anomalies flagged at this snapshot date.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {diagnose.findings.map((item, idx) => {
            const key = `${item.severity}::${item.campaign}::${item.finding}`;
            const createdTaskId = createdKeys[key];
            return (
              <li
                key={`${key}-${idx}`}
                className={`p-3.5 rounded-lg border border-stone-200/90 dark:border-slate-800 border-l-[3px] ${
                  SEVERITY_RAIL[item.severity]
                } bg-stone-50/40 dark:bg-slate-800/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors hover:bg-stone-50 dark:hover:bg-slate-800/50`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                        SEVERITY_STYLES[item.severity]
                      }`}
                    >
                      {item.severity}
                    </span>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {item.campaign}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.finding}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Next step: {item.action}
                  </p>
                </div>

                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onRequestCreateTask(item, key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      createdTaskId
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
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
                        <span>Create task</span>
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
