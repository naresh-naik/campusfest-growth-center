import React from 'react';
import { AlertCircle, CheckCircle2, Database, RefreshCw } from 'lucide-react';
import type { DataCheckResult } from '../utils/dataLoader';
import type { SyncStatus } from '../utils/storage';

interface FooterBarProps {
  dataCheck: DataCheckResult | null;
  storageAvailable: boolean;
  syncStatus: SyncStatus;
  syncError?: string | null;
  onRetrySync?: () => void;
}

export const FooterBar: React.FC<FooterBarProps> = ({
  dataCheck,
  storageAvailable,
  syncStatus,
  syncError,
  onRetrySync,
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

        <div className="text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
          <Database className="w-3.5 h-3.5 text-[#3C78D8] dark:text-blue-400" />
          <span>
            Storage:{' '}
            {syncStatus === 'synced' ? (
              <strong className="text-emerald-700 dark:text-emerald-400">
                Synced (Supabase Postgres · 5 tables)
              </strong>
            ) : syncStatus === 'sync_error' ? (
              <strong className="text-amber-800 dark:text-amber-300">
                Saved locally — remote sync failed{syncError ? ` (${syncError})` : ''}
              </strong>
            ) : syncStatus === 'saved_locally' && storageAvailable ? (
              <strong className="text-slate-800 dark:text-slate-200">
                Saved locally (browser localStorage)
              </strong>
            ) : (
              'In-memory fallback'
            )}
          </span>
          {syncStatus === 'sync_error' && onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200 border border-amber-300 dark:border-amber-800 font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Retry sync
            </button>
          )}
        </div>
      </div>
    </footer>
  );
};
