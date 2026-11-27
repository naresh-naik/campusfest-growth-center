import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Save,
  Sliders,
  Target,
} from 'lucide-react';
import type {
  CampaignRecord,
  DailyEdit,
  DailyRecord,
  DictionaryResult,
  SettingsDoc,
  TargetSnapshot,
} from '../types/gc';
import { formatINR, formatNumber } from '../utils/format';

interface DataTargetsTabProps {
  minDate: string;
  maxDate: string;
  currentTarget: TargetSnapshot;
  targetOverrideDoc: SettingsDoc | null;
  assumedShowRate: number;
  campaigns: CampaignRecord[];
  dailyRows: DailyRecord[];
  dailyEdits: DailyEdit[];
  dictionary: DictionaryResult;
  onSaveTargetOverride: (override: SettingsDoc) => void;
  onClearTargetOverride: () => void;
  onSaveAssumedShowRate: (rate: number) => void;
  onSaveDailyRow: (edit: DailyEdit) => void;
  onRevertDailyRow: (activityId: string) => void;
}

interface RowDraft {
  activity_date: string;
  marketing_spend_inr: string;
  impressions: string;
  clicks: string;
  registration_starts: string;
}

const PAGE_SIZE = 25;

export const DataTargetsTab: React.FC<DataTargetsTabProps> = ({
  minDate,
  maxDate,
  currentTarget,
  targetOverrideDoc,
  assumedShowRate,
  campaigns,
  dailyRows,
  dailyEdits,
  dictionary,
  onSaveTargetOverride,
  onClearTargetOverride,
  onSaveAssumedShowRate,
  onSaveDailyRow,
  onRevertDailyRow,
}) => {
  // Targets form state
  const [visitorsGoal, setVisitorsGoal] = useState(String(currentTarget.unique_external_visitors_goal));
  const [regGoal, setRegGoal] = useState(String(currentTarget.registration_goal));
  const [identGoal, setIdentGoal] = useState(String(currentTarget.identified_external_people_goal));
  const [budgetGoal, setBudgetGoal] = useState(String(currentTarget.marketing_budget_inr));

  // Assumed show rate (%)
  const [showRatePct, setShowRatePct] = useState(String(Math.round(assumedShowRate * 1000) / 10));

  useEffect(() => {
    setVisitorsGoal(String(currentTarget.unique_external_visitors_goal));
    setRegGoal(String(currentTarget.registration_goal));
    setIdentGoal(String(currentTarget.identified_external_people_goal));
    setBudgetGoal(String(currentTarget.marketing_budget_inr));
  }, [
    currentTarget.unique_external_visitors_goal,
    currentTarget.registration_goal,
    currentTarget.identified_external_people_goal,
    currentTarget.marketing_budget_inr,
  ]);

  useEffect(() => {
    setShowRatePct(String(Math.round(assumedShowRate * 1000) / 10));
  }, [assumedShowRate]);

  // Inline feedback near edited settings & rows
  const [targetsFeedback, setTargetsFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showRateFeedback, setShowRateFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [rowFeedback, setRowFeedback] = useState<Record<string, { ok: boolean; text: string }>>({});

  // Daily table filter & drafts
  const [campaignFilter, setCampaignFilter] = useState<string>('ALL');
  const [editedOnly, setEditedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});

  const editedIds = useMemo(
    () => new Set(dailyEdits.map((e) => e.activity_id)),
    [dailyEdits]
  );

  const campaignNameMap = useMemo(
    () => new Map(campaigns.map((c) => [c.campaign_id, c.campaign_name])),
    [campaigns]
  );

  const filteredDaily = useMemo(() => {
    return dailyRows
      .filter((r) => (campaignFilter === 'ALL' ? true : r.campaign_id === campaignFilter))
      .filter((r) => (editedOnly ? editedIds.has(r.activity_id) : true))
      .slice()
      .sort((a, b) => {
        if (a.activity_date !== b.activity_date) {
          return a.activity_date > b.activity_date ? -1 : 1;
        }
        return a.activity_id > b.activity_id ? -1 : 1;
      });
  }, [dailyRows, campaignFilter, editedOnly, editedIds]);

  const totalPages = Math.max(1, Math.ceil(filteredDaily.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredDaily.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const getDraft = (row: DailyRecord): RowDraft => {
    return (
      drafts[row.activity_id] ?? {
        activity_date: row.activity_date,
        marketing_spend_inr: String(row.marketing_spend_inr),
        impressions: String(row.impressions),
        clicks: String(row.clicks),
        registration_starts: String(row.registration_starts),
      }
    );
  };

  const updateDraft = (row: DailyRecord, field: keyof RowDraft, value: string) => {
    const baseDraft = getDraft(row);
    setDrafts((prev) => ({
      ...prev,
      [row.activity_id]: {
        ...baseDraft,
        [field]: value,
      },
    }));
  };

  const handleSaveRow = (row: DailyRecord) => {
    const d = getDraft(row);
    const spend = Number(d.marketing_spend_inr);
    const imp = Number(d.impressions);
    const clk = Number(d.clicks);
    const starts = Number(d.registration_starts);

    if (!Number.isFinite(spend) || !Number.isFinite(imp) || !Number.isFinite(clk) || !Number.isFinite(starts)) {
      setRowFeedback((prev) => ({
        ...prev,
        [row.activity_id]: { ok: false, text: 'Enter valid numbers (negative spend credits allowed).' },
      }));
      return;
    }

    onSaveDailyRow({
      _id: row.activity_id,
      activity_id: row.activity_id,
      campaign_id: row.campaign_id,
      activity_date: d.activity_date || row.activity_date,
      marketing_spend_inr: spend,
      impressions: Math.max(0, imp),
      clicks: Math.max(0, clk),
      registration_starts: Math.max(0, starts),
      reported_reach: row.reported_reach,
      landing_page_sessions: row.landing_page_sessions,
      platform: row.platform,
    });

    setDrafts((prev) => {
      const next = { ...prev };
      delete next[row.activity_id];
      return next;
    });
    setRowFeedback((prev) => ({
      ...prev,
      [row.activity_id]: { ok: true, text: 'Saved' },
    }));
  };

  const handleRevertRow = (activityId: string) => {
    onRevertDailyRow(activityId);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[activityId];
      return next;
    });
    setRowFeedback((prev) => ({
      ...prev,
      [activityId]: { ok: true, text: 'Reverted' },
    }));
  };

  const handleSubmitTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const vg = Number(visitorsGoal);
    const rg = Number(regGoal);
    const ig = Number(identGoal);
    const bg = Number(budgetGoal);
    if (![vg, rg, ig, bg].every((n) => Number.isFinite(n) && n >= 0)) {
      setTargetsFeedback({ ok: false, text: 'All target goals must be valid non-negative numbers.' });
      return;
    }
    onSaveTargetOverride({
      _id: 'target_override',
      unique_external_visitors_goal: vg,
      registration_goal: rg,
      identified_external_people_goal: ig,
      marketing_budget_inr: bg,
      target_version: 'Edited in Growth Center',
    });
    setTargetsFeedback({ ok: true, text: 'Saved target override.' });
  };

  const handleSubmitShowRate = (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Number(showRatePct);
    if (!Number.isFinite(pct) || pct < 1 || pct > 100) {
      setShowRateFeedback({ ok: false, text: 'Enter a show rate between 1% and 100%.' });
      return;
    }
    const clamped = Math.min(100, Math.max(1, pct));
    onSaveAssumedShowRate(Math.round(clamped * 10) / 1000);
    setShowRateFeedback({ ok: true, text: `Saved (${clamped.toFixed(1)}%).` });
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Clear Entry Points for Targets, Ledger, and Definitions */}
      <nav
        aria-label="Data and Targets sections"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs"
      >
        <span className="font-semibold text-slate-500 dark:text-slate-400 mr-1">Jump to:</span>
        <a
          href="#dt-targets"
          className="px-2.5 py-1 rounded-lg font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
        >
          Targets &amp; Overrides
        </a>
        <a
          href="#dt-ledger"
          className="px-2.5 py-1 rounded-lg font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
        >
          Daily Marketing Ledger ({formatNumber(filteredDaily.length)})
        </a>
        <a
          href="#dt-definitions"
          className="px-2.5 py-1 rounded-lg font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
        >
          Definitions &amp; Dictionary
        </a>
      </nav>

      {/* Targets & Assumed Show Rate */}
      <div id="dt-targets" className="grid grid-cols-1 xl:grid-cols-3 gap-5 scroll-mt-20">
        {/* Targets Form (settings/target_override) */}
        <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#3C78D8] dark:text-blue-400" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Targets Override (<code className="text-[11px]">settings/target_override</code>)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Active source: <strong>{currentTarget.target_version}</strong> ({currentTarget.source}) · Overrides apply across Overview, Campaigns, and Pre-event projections until cleared.
                </p>
              </div>
            </div>
            {targetOverrideDoc && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-[#3C78D8] dark:bg-blue-950/60 dark:text-blue-300">
                Override active
              </span>
            )}
          </div>

          <form onSubmit={handleSubmitTargets} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="dt-visitors-goal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Verified-attendee goal
              </label>
              <input
                id="dt-visitors-goal"
                type="number"
                min="0"
                value={visitorsGoal}
                onChange={(e) => setVisitorsGoal(e.target.value)}
                required
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>

            <div>
              <label htmlFor="dt-reg-goal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Registration goal
              </label>
              <input
                id="dt-reg-goal"
                type="number"
                min="0"
                value={regGoal}
                onChange={(e) => setRegGoal(e.target.value)}
                required
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>

            <div>
              <label htmlFor="dt-ident-goal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Identified goal
              </label>
              <input
                id="dt-ident-goal"
                type="number"
                min="0"
                value={identGoal}
                onChange={(e) => setIdentGoal(e.target.value)}
                required
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>

            <div>
              <label htmlFor="dt-budget-goal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Marketing budget (₹)
              </label>
              <input
                id="dt-budget-goal"
                type="number"
                min="0"
                value={budgetGoal}
                onChange={(e) => setBudgetGoal(e.target.value)}
                required
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save targets
              </button>
              {targetOverrideDoc && (
                <button
                  type="button"
                  onClick={() => {
                    onClearTargetOverride();
                    setTargetsFeedback({ ok: true, text: 'Cleared override; using dataset targets.' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Use dataset targets
                </button>
              )}
              {targetsFeedback && (
                <span
                  role="status"
                  className={`text-xs font-medium ${
                    targetsFeedback.ok
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {targetsFeedback.text}
                </span>
              )}
            </div>
          </form>
        </section>

        {/* Assumed Show Rate Form (settings/general.assumed_show_rate) */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Projection Assumption
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <code className="text-[11px]">settings/general.assumed_show_rate</code>
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitShowRate} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Assumed show rate for projections (%)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="0.5"
                  value={showRatePct}
                  onChange={(e) => setShowRatePct(e.target.value)}
                  required
                  className="w-28 px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  % (stored as {(Number(showRatePct || 0) / 100).toFixed(3)})
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                Used by the pre-event projection banner (e.g. on <strong>1 Mar</strong> or <strong>11 Apr</strong>).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save show rate
              </button>
              {showRateFeedback && (
                <span
                  role="status"
                  className={`text-xs font-medium ${
                    showRateFeedback.ok
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {showRateFeedback.text}
                </span>
              )}
            </div>
          </form>
        </section>
      </div>

      {/* Editable Daily Marketing Table */}
      <section id="dt-ledger" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden scroll-mt-20">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Daily Marketing Ledger ({formatNumber(filteredDaily.length)} rows)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Edit spend, impressions, clicks, or form starts per <code className="text-[11px]">activity_id</code>; saves to <code className="text-[11px]">daily_edits</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={campaignFilter}
              onChange={(e) => {
                setCampaignFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter daily ledger by campaign"
              className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            >
              <option value="ALL">All campaigns</option>
              {campaigns.map((c) => (
                <option key={c.campaign_id} value={c.campaign_id}>
                  {c.campaign_id} · {c.campaign_name}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={editedOnly}
                onChange={(e) => {
                  setEditedOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300 text-[#3C78D8]"
              />
              <span>Edited only ({dailyEdits.length})</span>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <th className="px-3 py-2.5 font-semibold">Activity ID</th>
                <th className="px-3 py-2.5 font-semibold">Campaign</th>
                <th className="px-3 py-2.5 font-semibold">Date</th>
                <th className="px-3 py-2.5 font-semibold text-right">Spend (₹)</th>
                <th className="px-3 py-2.5 font-semibold text-right">Impressions</th>
                <th className="px-3 py-2.5 font-semibold text-right">Clicks</th>
                <th className="px-3 py-2.5 font-semibold text-right">Form starts</th>
                <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    No daily rows match this filter.
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const d = getDraft(row);
                  const hasPendingDraft = Boolean(drafts[row.activity_id]);
                  const isEdited = editedIds.has(row.activity_id);
                  return (
                    <tr
                      key={row.activity_id}
                      className={isEdited ? 'bg-blue-50/40 dark:bg-blue-950/20' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'}
                    >
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{row.activity_id}</span>
                          {isEdited && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-sans font-bold uppercase bg-blue-100 text-[#3C78D8] dark:bg-blue-900/60 dark:text-blue-300">
                              edited
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {row.campaign_id} · {campaignNameMap.get(row.campaign_id) ?? ''}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="date"
                          min={minDate}
                          max={maxDate}
                          value={d.activity_date}
                          aria-label={`Activity date for ${row.activity_id}`}
                          onChange={(e) => updateDraft(row, 'activity_date', e.target.value)}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="1"
                          value={d.marketing_spend_inr}
                          aria-label={`Spend in INR for ${row.activity_id}`}
                          onChange={(e) => updateDraft(row, 'marketing_spend_inr', e.target.value)}
                          title={`${formatINR(Number(d.marketing_spend_inr || 0))} (negative credits allowed)`}
                          className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-right tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          value={d.impressions}
                          aria-label={`Impressions for ${row.activity_id}`}
                          onChange={(e) => updateDraft(row, 'impressions', e.target.value)}
                          className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-right tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          value={d.clicks}
                          aria-label={`Clicks for ${row.activity_id}`}
                          onChange={(e) => updateDraft(row, 'clicks', e.target.value)}
                          className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-right tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          value={d.registration_starts}
                          aria-label={`Form starts for ${row.activity_id}`}
                          onChange={(e) => updateDraft(row, 'registration_starts', e.target.value)}
                          className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-right tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {rowFeedback[row.activity_id] && (
                            <span
                              role="status"
                              className={`text-[11px] font-semibold ${
                                rowFeedback[row.activity_id].ok
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-700 dark:text-red-400'
                              }`}
                            >
                              {rowFeedback[row.activity_id].text}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSaveRow(row)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                              hasPendingDraft
                                ? 'bg-[#3C78D8] hover:bg-blue-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Save className="w-3 h-3" />
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={!isEdited && !hasPendingDraft}
                            onClick={() => handleRevertRow(row.activity_id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Revert
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              Page {safePage} of {totalPages} ({formatNumber(filteredDaily.length)} rows)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Data Dictionary (GC.dictionary()) */}
      <div id="dt-definitions" className="grid grid-cols-1 lg:grid-cols-2 gap-5 scroll-mt-20">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#3C78D8] dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Data Dictionary &amp; Definitions (<code className="text-[11px]">GC.dictionary()</code>)
            </h3>
          </div>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {Object.entries(dictionary.definitions).map(([term, def]) => (
              <div key={term} className="py-2.5 first:pt-1 last:pb-1 space-y-0.5">
                <dt className="font-mono font-bold text-[#3C78D8] dark:text-blue-400">{term}</dt>
                <dd className="text-slate-700 dark:text-slate-300 leading-relaxed">{def}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <AlertOctagon className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Not in this data
              </h3>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              {dictionary.not_in_data.map((item) => (
                <li
                  key={item}
                  className="px-3 py-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Queryable Tables
            </p>
            <div className="space-y-1.5 text-[11px]">
              {Object.entries(dictionary.tables).map(([table, fields]) => (
                <div key={table} className="flex flex-wrap items-baseline gap-1.5">
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{table}:</span>
                  <span className="text-slate-500 dark:text-slate-400 font-mono">
                    {fields.join(', ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
