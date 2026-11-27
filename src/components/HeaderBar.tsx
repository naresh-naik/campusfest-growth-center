import React, { useRef } from 'react';
import { Calendar, Download, Moon, RotateCcw, Sun, Upload } from 'lucide-react';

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
  if (asOf < '2025-04-12') return 'Pre-event';
  if (asOf <= '2025-04-13') return 'Event days';
  return 'Post-event';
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
    <header className="relative w-full bg-[#143D29] text-stone-100 border-b-[3px] border-[#FFE70B] overflow-hidden">
      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        {/* Title & Editorial Subtitle */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#FFE70B]" aria-hidden="true" />
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#FFE70B] leading-none">
                CampusFest Growth Center
              </h1>
              <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/10 text-stone-100 border border-white/15">
                {snapshotPhaseLabel(asOf)}
              </span>
            </div>
            <p className="text-xs font-medium text-stone-300 mt-1">
              Bengaluru Festival Operations · 12–13 Apr 2025 (IST) &amp; 2027 Plan
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="lg:hidden inline-flex items-center justify-center p-2 rounded-lg bg-white/10 hover:bg-white/20 text-stone-100 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Date Picker + Quick Dates + Data Actions */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="flex items-center gap-1.5 bg-white text-slate-900 border border-white/20 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#143D29] shrink-0" />
            <label htmlFor="as-of-date" className="text-xs font-medium text-slate-700 whitespace-nowrap">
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
              className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer tabular-nums"
            />
          </div>

          <div className="flex items-center gap-1 bg-black/25 p-1 rounded-lg border border-white/15">
            {QUICK_DATES.map((qd) => {
              const active = asOf === qd.date;
              return (
                <button
                  key={qd.date}
                  type="button"
                  onClick={() => onChangeAsOf(qd.date)}
                  title={`${qd.label} (${qd.sub})`}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FFE70B] text-slate-950'
                      : 'text-stone-100 hover:bg-white/15'
                  }`}
                >
                  <span>{qd.label}</span>
                  <span
                    className={`hidden sm:inline ml-1 text-[10px] font-normal ${
                      active ? 'text-slate-800' : 'text-stone-300'
                    }`}
                  >
                    ({qd.sub})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 ml-auto lg:ml-0">
            <button
              type="button"
              onClick={onExport}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-stone-100 border border-white/15 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#FFE70B]" />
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-stone-100 border border-white/15 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#FFE70B]" />
              <span>Import data</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              title={hasEdits ? 'Reset saved edits back to seed.json' : 'Restore defaults from seed.json'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                hasEdits
                  ? 'bg-[#FFE70B] text-slate-950 hover:bg-yellow-300'
                  : 'bg-white/10 hover:bg-white/20 text-stone-100 border border-white/15'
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
              className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-100 border border-white/15 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
