import React from 'react';
import { BarChart3, CheckSquare, Compass, Database, Megaphone } from 'lucide-react';

export type TabId = 'overview' | 'campaigns' | 'plan2027' | 'tasks' | 'data';

interface TabNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  openTaskCount: number;
}

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'plan2027', label: '2027 Plan & Tripwires', icon: Compass },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'data', label: 'Data & Targets', icon: Database },
];

export const TabNav: React.FC<TabNavProps> = ({ activeTab, onSelectTab, openTaskCount }) => {
  return (
    <nav
      aria-label="Primary navigation"
      className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-stone-200 dark:border-slate-800 sticky top-0 z-20"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? 'bg-[#3C78D8] text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800/70 font-medium'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FFE70B]' : ''}`} />
              <span>{tab.label}</span>
              {tab.id === 'tasks' && openTaskCount > 0 && (
                <span
                  className={`inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] font-bold rounded-full tabular-nums ${
                    active
                      ? 'bg-[#FFE70B] text-slate-900'
                      : 'bg-blue-100 text-[#3C78D8] dark:bg-blue-950 dark:text-blue-300'
                  }`}
                >
                  {openTaskCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
