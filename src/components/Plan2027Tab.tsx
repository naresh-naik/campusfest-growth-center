import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Compass,
  IndianRupee,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Users,
} from 'lucide-react';
import type {
  BetItem,
  BetStatusResult,
  ForecastAssumptions,
  ForecastResult,
  ForecastScenario,
  GCEngine,
  SettingsDoc,
  TaskDraft,
} from '../types/gc';
import { formatINR, formatNumber } from '../utils/format';

interface Plan2027TabProps {
  engine: GCEngine;
  bets: BetItem[];
  savedForecastDoc: SettingsDoc | null;
  onSaveForecastAssumptions: (assumptions: ForecastAssumptions) => void;
  onSaveBetReading: (betId: string, reading: number | null, readingDate: string | null) => void;
  onRequestCreateTask: (draft: TaskDraft) => void;
}

const SCENARIOS: Array<{ id: ForecastScenario; label: string; desc: string }> = [
  { id: 'conservative', label: 'Conservative', desc: 'Higher CPI, lower k' },
  { id: 'base', label: 'Base Plan', desc: 'Target 2,921 visitors' },
  { id: 'stretch', label: 'Stretch', desc: 'Efficient CPI & higher k' },
];

const BET_STATE_STYLE: Record<BetStatusResult['state'], string> = {
  scale: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  change: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  stop: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
  'no reading': 'bg-stone-100 text-slate-600 border-stone-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

function buildInitialAssumptions(
  engine: GCEngine,
  savedDoc: SettingsDoc | null
): ForecastAssumptions {
  const scen: ForecastScenario = savedDoc?.scenario ?? 'base';
  const defaults = engine.scenario(scen);
  return {
    scenario: scen,
    squad_cpi: typeof savedDoc?.squad_cpi === 'number' ? savedDoc.squad_cpi : defaults.squad_cpi,
    paid_cpi: typeof savedDoc?.paid_cpi === 'number' ? savedDoc.paid_cpi : defaults.paid_cpi,
    k_referral: typeof savedDoc?.k_referral === 'number' ? savedDoc.k_referral : defaults.k_referral,
    noshow_cut: typeof savedDoc?.noshow_cut === 'number' ? savedDoc.noshow_cut : defaults.noshow_cut,
    tomorrow_rate:
      typeof savedDoc?.tomorrow_rate === 'number' ? savedDoc.tomorrow_rate : defaults.tomorrow_rate,
    overlap: typeof savedDoc?.overlap === 'number' ? savedDoc.overlap : defaults.overlap,
  };
}

function toDraftStrings(a: ForecastAssumptions) {
  return {
    squad_cpi: String(a.squad_cpi),
    paid_cpi: String(a.paid_cpi),
    k_referral: String(a.k_referral),
    noshow_cut: String(a.noshow_cut),
    tomorrow_rate: String(a.tomorrow_rate),
    overlap: String(a.overlap),
  };
}

type NumericAssumptionKey = keyof ReturnType<typeof toDraftStrings>;

function validateDraftInputs(
  scenario: ForecastScenario,
  drafts: ReturnType<typeof toDraftStrings>
): { valid: true; parsed: ForecastAssumptions } | { valid: false; errors: Partial<Record<NumericAssumptionKey, string>> } {
  const errors: Partial<Record<NumericAssumptionKey, string>> = {};
  const parseNum = (k: NumericAssumptionKey) => {
    const raw = drafts[k].trim();
    if (raw === '') return NaN;
    return Number(raw);
  };

  const squad_cpi = parseNum('squad_cpi');
  const paid_cpi = parseNum('paid_cpi');
  const k_referral = parseNum('k_referral');
  const noshow_cut = parseNum('noshow_cut');
  const tomorrow_rate = parseNum('tomorrow_rate');
  const overlap = parseNum('overlap');

  if (!Number.isFinite(squad_cpi) || squad_cpi <= 0) {
    errors.squad_cpi = 'Squad CPI must be greater than ₹0.';
  } else if (squad_cpi > 1000) {
    errors.squad_cpi = 'Squad CPI must be ₹1,000 or less.';
  }

  if (!Number.isFinite(paid_cpi) || paid_cpi <= 0) {
    errors.paid_cpi = 'Paid CPI must be greater than ₹0.';
  } else if (paid_cpi > 1000) {
    errors.paid_cpi = 'Paid CPI must be ₹1,000 or less.';
  }

  if (!Number.isFinite(k_referral) || k_referral < 0 || k_referral > 1) {
    errors.k_referral = 'Referral k must be between 0 and 1.';
  }
  if (!Number.isFinite(noshow_cut) || noshow_cut < 0 || noshow_cut > 1) {
    errors.noshow_cut = 'No-show cut must be between 0 and 1.';
  }
  if (!Number.isFinite(tomorrow_rate) || tomorrow_rate < 0 || tomorrow_rate > 1) {
    errors.tomorrow_rate = 'Tomorrow rate must be between 0 and 1.';
  }
  if (!Number.isFinite(overlap) || overlap < 0 || overlap > 1) {
    errors.overlap = 'Overlap haircut must be between 0 and 1.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    parsed: {
      scenario,
      squad_cpi,
      paid_cpi,
      k_referral,
      noshow_cut,
      tomorrow_rate,
      overlap,
    },
  };
}

export const Plan2027Tab: React.FC<Plan2027TabProps> = ({
  engine,
  bets,
  savedForecastDoc,
  onSaveForecastAssumptions,
  onSaveBetReading,
  onRequestCreateTask,
}) => {
  const initialAssumptions = useMemo(
    () => buildInitialAssumptions(engine, savedForecastDoc),
    [engine, savedForecastDoc]
  );

  const [scenario, setScenario] = useState<ForecastScenario>(initialAssumptions.scenario ?? 'base');
  const [draftInputs, setDraftInputs] = useState(() => toDraftStrings(initialAssumptions));
  const [lastValidAssumptions, setLastValidAssumptions] = useState<ForecastAssumptions>(initialAssumptions);

  // Per-bet reading draft inputs
  const [readingDrafts, setReadingDrafts] = useState<
    Record<string, { reading: string; reading_date: string }>
  >({});

  useEffect(() => {
    setScenario(initialAssumptions.scenario ?? 'base');
    setDraftInputs(toDraftStrings(initialAssumptions));
    setLastValidAssumptions(initialAssumptions);
  }, [initialAssumptions]);

  useEffect(() => {
    setReadingDrafts({});
  }, [bets]);

  const validation = useMemo(
    () => validateDraftInputs(scenario, draftInputs),
    [scenario, draftInputs]
  );

  useEffect(() => {
    if (validation.valid) {
      setLastValidAssumptions(validation.parsed);
    }
  }, [validation]);

  const activeAssumptions = validation.valid ? validation.parsed : lastValidAssumptions;
  const forecast: ForecastResult = useMemo(
    () => engine.forecast(activeAssumptions),
    [engine, activeAssumptions]
  );
  const baseForecast: ForecastResult = useMemo(
    () => engine.forecast(engine.scenario('base')),
    [engine]
  );
  const deltaFromBase = forecast.verified_unique_visitors - baseForecast.verified_unique_visitors;
  const hasInvalidInputs = !validation.valid;
  const fieldErrors = validation.valid ? {} : validation.errors;

  const handleSelectScenario = (nextScenario: ForecastScenario) => {
    const preset = engine.scenario(nextScenario);
    const next: ForecastAssumptions = {
      scenario: nextScenario,
      squad_cpi: preset.squad_cpi,
      paid_cpi: preset.paid_cpi,
      k_referral: preset.k_referral,
      noshow_cut: preset.noshow_cut,
      tomorrow_rate: preset.tomorrow_rate,
      overlap: preset.overlap,
    };
    setScenario(nextScenario);
    setDraftInputs(toDraftStrings(next));
    setLastValidAssumptions(next);
  };

  const handleSaveAssumptions = () => {
    const check = validateDraftInputs(scenario, draftInputs);
    if (!check.valid) return;
    onSaveForecastAssumptions(check.parsed);
  };

  const sourceBars = useMemo(() => {
    const items = [
      { key: 'Squads', label: 'S1 Squad Passes', value: forecast.channels.Squads?.visitors_pre ?? 0, color: 'bg-[#3C78D8]' },
      { key: 'Plus-One', label: 'S3 Plus-One Ladder', value: forecast.channels['Plus-One']?.visitors_pre ?? 0, color: 'bg-[#3C78D8]/80' },
      { key: 'Organic', label: 'Organic Search', value: forecast.channels.Organic?.visitors_pre ?? 0, color: 'bg-[#3C78D8]/60' },
      { key: 'Doors-Open', label: 'S2 Doors-Open Recovered', value: forecast.doors_open_recovered, color: 'bg-slate-600 dark:bg-slate-400' },
      { key: 'Paid', label: 'S5 Paid Social Retarget', value: forecast.channels.Paid?.visitors_pre ?? 0, color: 'bg-[#3C78D8]/40' },
      { key: 'Walk-ins', label: 'Unattributed Walk-ins', value: forecast.walkins, color: 'bg-[#FFE70B] border border-amber-500' },
      { key: 'Tomorrow', label: 'S4 Tomorrow Pass', value: forecast.tomorrow_pass, color: 'bg-amber-500' },
    ];
    return items;
  }, [forecast]);

  const maxSourceBar = Math.max(1, ...sourceBars.map((b) => b.value));
  const sortedBets = useMemo(() => [...bets].sort((a, b) => a.rank - b.rank), [bets]);

  const getDraft = (b: BetItem) =>
    readingDrafts[b._id] ?? {
      reading: b.reading != null ? String(b.reading) : '',
      reading_date: b.reading_date ?? new Date().toISOString().slice(0, 10),
    };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* What-if Forecast Simulator */}
      <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#3C78D8]/10 dark:bg-blue-500/20 flex items-center justify-center text-[#3C78D8] dark:text-blue-400">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                2027 Bengaluru Growth Forecast (<code className="text-xs">GC.forecast</code>)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Adjust scenario presets and assumptions; saves to <code className="text-[11px]">settings/forecast</code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scenario selector */}
            <div className="inline-flex rounded-xl bg-stone-100 dark:bg-slate-800 p-1" role="group" aria-label="2027 scenario presets">
              {SCENARIOS.map((sc) => {
                const active = scenario === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleSelectScenario(sc.id)}
                    title={sc.desc}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#3C78D8] text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={hasInvalidInputs}
              onClick={handleSaveAssumptions}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#3C78D8] hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-2xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save as plan assumptions
            </button>
          </div>
        </div>

        {hasInvalidInputs && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-2"
          >
            <div>
              <strong>Invalid draft input:</strong>{' '}
              {Object.values(fieldErrors).join(' ')}{' '}
              <span>
                Showing the last valid projection ({formatNumber(forecast.verified_unique_visitors)} visitors at Squad CPI ₹{activeAssumptions.squad_cpi}); capacity verdict is withheld until inputs are valid.
              </span>
            </div>
          </div>
        )}

        {/* Forecast KPI Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-[#3C78D8]/45 border-t-[3px] border-t-[#3C78D8] bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#3C78D8] dark:text-blue-400">
              <span>
                {hasInvalidInputs ? 'Last valid forecast' : `Forecast (${SCENARIOS.find((s) => s.id === scenario)?.label ?? scenario})`}
              </span>
              <Users className="w-4 h-4" />
            </div>
            <div className="font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
              {formatNumber(forecast.verified_unique_visitors)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
              vs base ({formatNumber(baseForecast.verified_unique_visitors)}):{' '}
              <strong className={deltaFromBase >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'}>
                {deltaFromBase >= 0 ? `+${formatNumber(deltaFromBase)}` : formatNumber(deltaFromBase)}
              </strong>{' '}
              · Budget {formatINR(forecast.budget_total_inr)}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/50 dark:bg-slate-800/30 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span>₹ per attendee</span>
              <IndianRupee className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
              {formatINR(Math.round(forecast.cost_per_visitor_inr))}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Exact: {formatINR(forecast.cost_per_visitor_inr, 1)} per verified visitor
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/50 dark:bg-slate-800/30 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span>Forecast registrations</span>
              <CheckCircle2 className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
              {formatNumber(forecast.registrations)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Confirmed: {formatNumber(forecast.confirmed)}
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              hasInvalidInputs
                ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
                : forecast.over_capacity
                ? 'border-red-300 bg-red-50/70 dark:border-red-800 dark:bg-red-950/30'
                : 'border-stone-200 dark:border-slate-800 bg-stone-50/50 dark:bg-slate-800/30'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span>Day-1 load vs venue cap</span>
              {hasInvalidInputs || forecast.over_capacity ? (
                <AlertTriangle className={`w-4 h-4 ${hasInvalidInputs ? 'text-amber-600' : 'text-red-500'}`} />
              ) : (
                <Activity className="w-4 h-4 text-amber-500" />
              )}
            </div>
            <div className="font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums mt-1">
              {hasInvalidInputs ? '—' : formatNumber(forecast.day1_load)}{' '}
              <span className="text-sm font-sans font-semibold text-slate-500 dark:text-slate-400">
                / {formatNumber(forecast.venue_daily_cap)}
              </span>
            </div>
            <div
              className={`text-[11px] mt-1 font-medium ${
                hasInvalidInputs
                  ? 'text-amber-800 dark:text-amber-300'
                  : forecast.over_capacity
                  ? 'text-red-700 dark:text-red-300'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {hasInvalidInputs
                ? 'Capacity verdict withheld — fix invalid assumptions'
                : forecast.over_capacity
                ? `Over daily cap (ceiling ${formatNumber(forecast.capacity_ceiling_unique)} unique)`
                : `Within daily cap (ceiling ${formatNumber(forecast.capacity_ceiling_unique)} unique)`}
            </div>
          </div>
        </div>

        {/* What-If Inputs + Attendees by Source Chart */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 pt-1">
          {/* What-if controls */}
          <div className="xl:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/60 dark:bg-slate-800/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Sliders className="w-3.5 h-3.5 text-[#3C78D8]" />
                <span>What-if Assumptions</span>
              </div>
              <button
                type="button"
                onClick={() => handleSelectScenario(scenario)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset preset
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <NumberInput
                id="plan-squad-cpi"
                label="Squad CPI (₹)"
                value={draftInputs.squad_cpi}
                min={1}
                max={1000}
                step={1}
                error={fieldErrors.squad_cpi}
                onChange={(v) => setDraftInputs((d) => ({ ...d, squad_cpi: v }))}
              />
              <NumberInput
                id="plan-paid-cpi"
                label="Paid CPI (₹)"
                value={draftInputs.paid_cpi}
                min={1}
                max={1000}
                step={1}
                error={fieldErrors.paid_cpi}
                onChange={(v) => setDraftInputs((d) => ({ ...d, paid_cpi: v }))}
              />
              <NumberInput
                id="plan-k-referral"
                label="Referral k (ratio)"
                value={draftInputs.k_referral}
                min={0}
                max={1}
                step={0.01}
                error={fieldErrors.k_referral}
                onChange={(v) => setDraftInputs((d) => ({ ...d, k_referral: v }))}
              />
              <NumberInput
                id="plan-noshow-cut"
                label="No-show cut (ratio)"
                value={draftInputs.noshow_cut}
                min={0}
                max={1}
                step={0.05}
                error={fieldErrors.noshow_cut}
                onChange={(v) => setDraftInputs((d) => ({ ...d, noshow_cut: v }))}
              />
              <NumberInput
                id="plan-tomorrow-rate"
                label="Tomorrow pass rate"
                value={draftInputs.tomorrow_rate}
                min={0}
                max={1}
                step={0.01}
                error={fieldErrors.tomorrow_rate}
                onChange={(v) => setDraftInputs((d) => ({ ...d, tomorrow_rate: v }))}
              />
              <NumberInput
                id="plan-overlap"
                label="Overlap haircut"
                value={draftInputs.overlap}
                min={0}
                max={1}
                step={0.01}
                error={fieldErrors.overlap}
                onChange={(v) => setDraftInputs((d) => ({ ...d, overlap: v }))}
              />
            </div>
          </div>

          {/* Attendees by source bar chart */}
          <div className="xl:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Forecast Attendees by Source
              </h3>
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Overlap haircut: {forecast.overlap_haircut} → Net {formatNumber(forecast.verified_unique_visitors)}
              </span>
            </div>

            <div className="space-y-2.5">
              {sourceBars.map((bar) => {
                const widthPct = Math.min(100, Math.max(1.5, (bar.value / maxSourceBar) * 100));
                return (
                  <div key={bar.key} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <div className="col-span-4 sm:col-span-4 truncate font-medium text-slate-700 dark:text-slate-300">
                      {bar.label}
                    </div>
                    <div className="col-span-6 sm:col-span-6 h-5 rounded-md bg-stone-100 dark:bg-slate-800 overflow-hidden p-0.5">
                      <div
                        className={`h-full rounded-sm ${bar.color} transition-all duration-300`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="col-span-2 text-right font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatNumber(bar.value)}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-stone-100 dark:border-slate-800">
              {forecast.note}
            </p>
          </div>
        </div>
      </section>

      {/* Strategic Bets & Live Tripwire Cards */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              2027 Strategic Bets &amp; Experiment Tripwires ({sortedBets.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter observed campaign readings to trigger <code className="text-[11px]">GC.betStatus(bet)</code> scale / change / stop decisions.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {sortedBets.map((bet) => {
            const status = engine.betStatus(bet);
            const draft = getDraft(bet);
            const fmtThreshold = (v: number) =>
              bet.unit === '₹'
                ? formatINR(v)
                : bet.unit === '%'
                ? `${v}%`
                : String(v);

            return (
              <article
                key={bet._id}
                className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-[#FFE70B] text-slate-900 font-display text-xs font-bold">
                        #{bet.rank} · {bet._id}
                      </span>
                      <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                        {bet.name}
                      </h4>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-[#3C78D8] dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200/70 dark:border-blue-900">
                        Planned: {bet.verdict}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{bet.mechanism}</p>
                  </div>

                  {/* Live Tripwire Status Chip (Latest Reading Decision) */}
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Latest reading decision
                    </span>
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                        BET_STATE_STYLE[status.state]
                      }`}
                    >
                      {status.state}
                    </span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 text-right max-w-[260px]">
                      {status.text}
                    </span>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs bg-stone-50/80 dark:bg-slate-800/40 rounded-xl p-3 border border-stone-200/70 dark:border-slate-800">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Owner</span>
                    <strong className="text-slate-900 dark:text-slate-100">{bet.owner}</strong>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Budget</span>
                    <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{formatINR(bet.budget_inr)}</strong>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Effort</span>
                    <strong className="text-slate-900 dark:text-slate-100">{bet.hours} hrs</strong>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Window</span>
                    <strong className="text-slate-900 dark:text-slate-100">{bet.weeks}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Experiment · Read when</span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {bet.experiment} ({bet.read_when})
                    </strong>
                  </div>
                </div>

                {/* KPI & Thresholds + Reading Input + Create Task */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                  <div className="space-y-1 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Primary KPI: </span>
                      <strong className="text-slate-900 dark:text-slate-100">{bet.kpi}</strong>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-900">
                        Scale {bet.direction === 'lower' ? '≤' : '≥'} {fmtThreshold(bet.scale)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300 border border-red-200/70 dark:border-red-900">
                        Stop {bet.direction === 'lower' ? '>' : '<'} {fmtThreshold(bet.stop)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        Plan: {fmtThreshold(bet.plan_value)}
                      </span>
                    </div>
                  </div>

                  {/* Reading form + Create Task */}
                  <div className="flex flex-wrap items-end gap-2">
                    <div>
                      <label
                        htmlFor={`bet-reading-${bet._id}`}
                        className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5"
                      >
                        Latest reading {bet.unit ? `(${bet.unit})` : ''}
                      </label>
                      <input
                        id={`bet-reading-${bet._id}`}
                        type="number"
                        step="any"
                        value={draft.reading}
                        onChange={(e) =>
                          setReadingDrafts((prev) => ({
                            ...prev,
                            [bet._id]: { ...draft, reading: e.target.value },
                          }))
                        }
                        placeholder={`Plan ${bet.plan_value}`}
                        className="w-28 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8] tabular-nums"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`bet-date-${bet._id}`}
                        className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5"
                      >
                        Reading date
                      </label>
                      <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-stone-300 dark:border-slate-700">
                        <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                        <input
                          id={`bet-date-${bet._id}`}
                          type="date"
                          value={draft.reading_date}
                          onChange={(e) =>
                            setReadingDrafts((prev) => ({
                              ...prev,
                              [bet._id]: { ...draft, reading_date: e.target.value },
                            }))
                          }
                          className="text-xs bg-transparent focus:outline-none tabular-nums"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const val = draft.reading.trim() === '' ? null : Number(draft.reading);
                        onSaveBetReading(
                          bet._id,
                          val != null && Number.isFinite(val) ? val : null,
                          val != null && Number.isFinite(val) ? draft.reading_date || null : null
                        );
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save reading
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestCreateTask({
                          title: `[${bet._id} ${bet.name}] ${
                            status.state === 'no reading' ? `Check ${bet.kpi}` : status.text
                          }`,
                          owner: bet.owner,
                          due: '',
                          kpi: bet.kpi,
                          bet_id: bet._id,
                          source: 'bet',
                          notes: `Bet ${bet._id} (${bet.verdict}) — ${status.state}: ${status.text}`,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Create task
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface NumberInputProps {
  id: string;
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  error?: string;
  onChange: (val: string) => void;
}

const NumberInput: React.FC<NumberInputProps> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  error,
  onChange,
}) => (
  <div>
    <label htmlFor={id} className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
      {label}
    </label>
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-err` : undefined}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border focus:outline-none focus:ring-2 focus:ring-[#3C78D8] tabular-nums ${
        error
          ? 'border-red-500 dark:border-red-500 text-red-900 dark:text-red-200'
          : 'border-stone-300 dark:border-slate-700'
      }`}
    />
    {error && (
      <p id={`${id}-err`} className="text-[11px] text-red-700 dark:text-red-300 mt-1">
        {error}
      </p>
    )}
  </div>
);
