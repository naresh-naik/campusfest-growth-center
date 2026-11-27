import React from 'react';
import { Layers } from 'lucide-react';
import type { TabId } from './TabNav';

interface PlaceholderTabProps {
  tab: Exclude<TabId, 'overview' | 'campaigns' | 'data'>;
  counts: {
    tasks: number;
    bets: number;
    campaignEdits: number;
    dailyEdits: number;
  };
}

const DESCRIPTIONS: Record<Exclude<TabId, 'overview' | 'campaigns' | 'data'>, { title: string; detail: string }> = {
  plan2027: {
    title: '2027 Plan & Tripwires',
    detail:
      'Interactive 2027 growth forecast model (GC.forecast) and live S1–S5 experiment tripwire cards (GC.betStatus) seeded from seed.json will live here next.',
  },
  tasks: {
    title: 'Tasks',
    detail:
      'Full task board with status, owner, due date, and linked KPI/bet editing will live here next. Tasks created from Overview "What needs attention" are already persisted in the tasks collection.',
  },
};

export const PlaceholderTab: React.FC<PlaceholderTabProps> = ({ tab, counts }) => {
  const info = DESCRIPTIONS[tab];
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#3C78D8] dark:text-blue-400">
          <Layers className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{info.title}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Shell ready — upcoming prompt</p>
        </div>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{info.detail}</p>

      <div className="flex flex-wrap gap-2 pt-1 text-xs">
        <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          Persisted tasks: <strong>{counts.tasks}</strong>
        </span>
        <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          2027 bets: <strong>{counts.bets}</strong>
        </span>
        <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          Campaign edits: <strong>{counts.campaignEdits}</strong>
        </span>
        <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          Daily edits: <strong>{counts.dailyEdits}</strong>
        </span>
      </div>
    </div>
  );
};
