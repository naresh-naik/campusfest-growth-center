import React, { useRef } from 'react';
import { Calendar, Download, Moon, RotateCcw, Sparkles, Sun, Upload } from 'lucide-react';

interface HeaderBarProps {
  asOf: string;
  minDate: string;
  maxDate: string;
  onChangeAsOf: (date: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onReset: () => void;
  hasEdits: boolean;
}

const QUICK_DATES = [
  { label: '1 Mar', sub: 'mid-campaign', date: '2025-03-01' },
  { label: '11 Apr', sub: 'eve of event', date: '2025-04-11' },
  { label: '20 Apr', sub: 'after event', date: '2025-04-20' },
] as const;

function snapshotPhaseLabel(asOf: string): string {
  if (asOf < '2025-04-12') return 'Pre-event snapshot';
  if (asOf <= '2025-04-13') return 'Live event window';
  return 'Post-event debrief';
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  asOf,
  minDate,
  maxDate,
  onChangeAsOf,
  darkMode,
  onToggleDarkMode,
  onExport,
  onImport,
  onReset,
  hasEdits,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImport(file);
      e.target.value = '';
    }
  };

  return (
    <header className="relative w-full bg-[#FFE70B] text-slate-900 border-b-2 border-slate-900/15 shadow-sm overflow-hidden">
      {/* Subtle editorial dot-grid texture */}
      <div className="absolute inset-0 header-dot-grid pointer-events-none" aria-hidden="true" />

      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Brand Monogram + Title */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl bg-[#3C78D8] text-[#FFE70B] flex items-center justify-center font-display font-bold text-base tracking-tight shadow-sm ring-2 ring-slate-900/10 shrink-0"
              aria-hidden="true"
            >
              CF
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#3C78D8] leading-none">
                  CampusFest Growth Center
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-900/10 text-slate-900">
                  <Sparkles className="w-2.5 h-2.5 text-[#3C78D8]" />
                  {snapshotPhaseLabel(asOf)}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-800/85 mt-0.5">
                2025 Festival Command &amp; 2027 Strategy Studio · 12–13 Apr 2025 · IST
              </p>
            </div>
          </div>

          {/* Mobile theme toggle */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="lg:hidden inline-flex items-center justify-center p-2 rounded-xl bg-slate-900/10 hover:bg-slate-900/20 text-slate-900 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Date Picker + Quick Dates + Data Actions */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Data as of picker */}
          <div className="flex items-center gap-1.5 bg-white/95 border border-slate-900/15 rounded-xl px-3 py-1.5 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-[#3C78D8] shrink-0" />
            <label htmlFor="as-of-date" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              Data as of
            </label>
            <input
              id="as-of-date"
              type="date"
              min={minDate}
              max={maxDate}
              value={asOf}
              onChange={(e) => {
                if (e.target.value) onChangeAsOf(e.target.value);
              }}
              className="text-xs font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer tabular-nums"
            />
          </div>

          {/* Quick Date Buttons */}
          <div className="flex items-center gap-1 bg-slate-900/10 p-1 rounded-xl">
            {QUICK_DATES.map((qd) => {
              const active = asOf === qd.date;
              return (
                <button
                  key={qd.date}
                  type="button"
                  onClick={() => onChangeAsOf(qd.date)}
                  title={`${qd.label} (${qd.sub})`}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#3C78D8] text-white shadow-xs scale-[1.01]'
                      : 'text-slate-900 hover:bg-white/75'
                  }`}
                >
                  <span>{qd.label}</span>
                  <span
                    className={`hidden sm:inline ml-1 text-[10px] font-medium ${
                      active ? 'text-blue-100' : 'text-slate-700'
                    }`}
                  >
                    ({qd.sub})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Persistence & Theme Actions */}
          <div className="flex items-center gap-1.5 ml-auto lg:ml-0">
            <button
              type="button"
              onClick={onExport}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/90 hover:bg-white text-slate-900 border border-slate-900/15 shadow-2xs transition-all hover:-translate-y-px cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#3C78D8]" />
              <span>Export data (JSON)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/90 hover:bg-white text-slate-900 border border-slate-900/15 shadow-2xs transition-all hover:-translate-y-px cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#3C78D8]" />
              <span>Import data</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              title={hasEdits ? 'Reset saved edits back to seed.json' : 'Restore defaults from seed.json'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                hasEdits
                  ? 'bg-slate-900 text-[#FFE70B] hover:bg-slate-800 shadow-xs'
                  : 'bg-slate-900/10 hover:bg-slate-900/20 text-slate-900'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset my edits</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="hidden lg:inline-flex items-center justify-center p-2 rounded-xl bg-slate-900/10 hover:bg-slate-900/20 text-slate-900 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
