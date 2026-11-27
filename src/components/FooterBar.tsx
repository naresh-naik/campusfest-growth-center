import React from 'react';
import { AlertCircle, CheckCircle2, Database } from 'lucide-react';
import type { DataCheckResult } from '../utils/dataLoader';
import type { StorageMode } from '../utils/storage';

interface FooterBarProps {
  dataCheck: DataCheckResult | null;
  storageAvailable: boolean;
  storageMode: StorageMode;
}

export const FooterBar: React.FC<FooterBarProps> = ({
  dataCheck,
  storageAvailable,
  storageMode,
}) => {
  return (
    <footer className="border-t border-stone-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 mt-8">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          {!dataCheck ? (
            <span className="text-slate-500 dark:text-slate-400">Data check: loading…</span>
          ) : dataCheck.passed ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{dataCheck.message}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300 border border-red-300 dark:border-red-800 font-semibold">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{dataCheck.message}</span>
            </span>
          )}
        </div>

        <div className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <Database className="w-3.5 h-3.5 text-[#3C78D8] dark:text-blue-400" />
          <span>
            Storage:{' '}
            {storageMode === 'supabase' ? (
              <strong className="text-emerald-700 dark:text-emerald-400">
                Supabase Postgres (synced · 5 tables)
              </strong>
            ) : storageAvailable ? (
              'Browser localStorage (5 collections)'
            ) : (
              'In-memory fallback'
            )}
          </span>
        </div>
      </div>
    </footer>
  );
};
