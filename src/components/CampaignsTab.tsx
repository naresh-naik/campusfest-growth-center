import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Edit3,
  PlusCircle,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import type {
  CampaignEdit,
  CampaignMetricRow,
  CampaignMetricsResult,
  DailyEdit,
  FunnelResult,
} from '../types/gc';
import { formatINR, formatNumber, formatPct } from '../utils/format';

interface CampaignsTabProps {
  asOf: string;
  minDate: string;
  maxDate: string;
  funnel: FunnelResult;
  campaignMetrics: CampaignMetricsResult;
  campaignEdits: CampaignEdit[];
  focusedCampaignName?: string | null;
  onClearFocusedCampaign?: () => void;
  onSaveCampaignEdit: (edit: CampaignEdit) => void;
  onRevertCampaignEdit: (campaignId: string) => void;
  onAddDailyEntry: (entry: Omit<DailyEdit, 'activity_id'>) => void;
}

type SortKey =
  | 'campaign'
  | 'spend_inr'
  | 'verified_visitors'
  | 'cost_per_visitor_inr'
  | 'show_rate_confirmed'
  | 'registrations'
  | 'cost_per_registration_inr'
  | 'confirmed_at_doors'
  | 'identified_people'
  | 'reg_per_identified'
  | 'opt_out_rate';

const STATUS_OPTIONS = [
  'completed (2025)',
  'active',
  'paused',
  'stopped',
  'scaling',
] as const;

const STATUS_BADGE: Record<string, string> = {
  'completed (2025)': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  scaling: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  paused: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  stopped: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
};

export const CampaignsTab: React.FC<CampaignsTabProps> = ({
  asOf,
  minDate,
  maxDate,
  funnel,
  campaignMetrics,
  campaignEdits,
  focusedCampaignName,
  onClearFocusedCampaign,
  onSaveCampaignEdit,
  onRevertCampaignEdit,
  onAddDailyEntry,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('spend_inr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Row editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editOwner, setEditOwner] = useState('');
  const [editStatus, setEditStatus] = useState('completed (2025)');
  const [editBudget, setEditBudget] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Add daily marketing entry form state
  const [dailyCampaignId, setDailyCampaignId] = useState(
    campaignMetrics.campaigns[0]?.campaign_id ?? 'C02'
  );
  const [dailyDate, setDailyDate] = useState(asOf);
  const [dailySpend, setDailySpend] = useState('');
  const [dailyImpressions, setDailyImpressions] = useState('');
  const [dailyClicks, setDailyClicks] = useState('');
  const [dailyStarts, setDailyStarts] = useState('');

  const editedIds = useMemo(
    () => new Set(campaignEdits.map((e) => e.campaign_id)),
    [campaignEdits]
  );

  const blendedCpv = funnel.cost_per_visitor_inr;
  const overallShowRate = funnel.show_rate_confirmed;

  const isCpvAlert = (row: CampaignMetricRow) =>
    row.cost_per_visitor_inr != null &&
    blendedCpv != null &&
    blendedCpv > 0 &&
    row.cost_per_visitor_inr > 1.5 * blendedCpv;

  const isShowRateAlert = (row: CampaignMetricRow) =>
    row.show_rate_confirmed != null &&
    overallShowRate != null &&
    row.show_rate_confirmed < overallShowRate - 0.1;

  const sortedRows = useMemo(() => {
    const copy = [...campaignMetrics.campaigns];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const diff = Number(av) - Number(bv);
      return sortDir === 'asc' ? diff : -diff;
    });
    return copy;
  }, [campaignMetrics.campaigns, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'campaign' ? 'asc' : 'desc');
    }
  };

  const openEditor = (row: CampaignMetricRow) => {
    setEditingId(row.campaign_id);
    setEditOwner(row.owner);
    setEditStatus(row.status || 'completed (2025)');
    setEditBudget(row.budget_inr != null ? String(row.budget_inr) : '');
    setEditNotes(row.notes || '');
  };

  React.useEffect(() => {
    if (!focusedCampaignName) return;
    const match = campaignMetrics.campaigns.find(
      (c) =>
        c.campaign.toLowerCase() === focusedCampaignName.toLowerCase() ||
        c.campaign_id === focusedCampaignName
    );
    if (match) {
      openEditor(match);
    }
    onClearFocusedCampaign?.();
  }, [focusedCampaignName, campaignMetrics.campaigns, onClearFocusedCampaign]);

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const parsedBudget = editBudget.trim() === '' ? null : Number(editBudget);
    onSaveCampaignEdit({
      _id: editingId,
      campaign_id: editingId,
      owner_name: editOwner.trim() || 'Unassigned',
      status: editStatus,
      budget_inr: parsedBudget != null && Number.isFinite(parsedBudget) ? parsedBudget : null,
      notes: editNotes.trim(),
    });
    setEditingId(null);
  };

  const handleAddDailySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const spendVal = Number(dailySpend || 0);
    const impVal = Number(dailyImpressions || 0);
    const clicksVal = Number(dailyClicks || 0);
    const startsVal = Number(dailyStarts || 0);
    if (!Number.isFinite(spendVal)) return;

    onAddDailyEntry({
      campaign_id: dailyCampaignId,
      activity_date: dailyDate || asOf,
      marketing_spend_inr: spendVal,
      impressions: Number.isFinite(impVal) ? impVal : 0,
      clicks: Number.isFinite(clicksVal) ? clicksVal : 0,
      registration_starts: Number.isFinite(startsVal) ? startsVal : 0,
      reported_reach: 0,
      landing_page_sessions: 0,
      platform: 'manual entry',
    });

    setDailySpend('');
    setDailyImpressions('');
    setDailyClicks('');
    setDailyStarts('');
  };

  // Horizontal bar chart data (₹ per verified attendee)
  const cpvRows = useMemo(() => {
    return [...campaignMetrics.campaigns]
      .filter((c) => c.cost_per_visitor_inr != null)
      .sort((a, b) => (b.cost_per_visitor_inr ?? 0) - (a.cost_per_visitor_inr ?? 0));
  }, [campaignMetrics.campaigns]);

  const maxCpv = Math.max(
    1,
    ...cpvRows.map((r) => r.cost_per_visitor_inr ?? 0),
    blendedCpv ? blendedCpv * 1.6 : 0
  );

  const editingRow = editingId
    ? campaignMetrics.campaigns.find((c) => c.campaign_id === editingId) ?? null
    : null;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Sortable Campaign Performance Table */}
      <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Campaign Performance ({campaignMetrics.campaigns.length} campaigns)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any row to edit owner, status, planned budget, or notes · Red flags: ₹/attendee &gt; 1.5× blended (
              {blendedCpv != null ? formatINR(blendedCpv * 1.5, 1) : '—'}) or show rate &gt; 10 pts below overall (
              {overallShowRate != null ? formatPct(overallShowRate - 0.1, 1) : '—'})
            </p>
          </div>
          {campaignMetrics.unattributed_walk_in_visitors > 0 && (
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100/80 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300">
              + {formatNumber(campaignMetrics.unattributed_walk_in_visitors)} unattributed walk-ins
            </span>
          )}
        </div>

        {/* Mobile Compact Cards (name + ₹/attendee + verified visitors + show rate together) */}
        <div className="md:hidden divide-y divide-stone-200 dark:divide-slate-800">
          {sortedRows.map((row) => {
            const cpvRed = isCpvAlert(row);
            const srRed = isShowRateAlert(row);
            const isEdited = editedIds.has(row.campaign_id);
            return (
              <div key={row.campaign_id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-sm text-slate-900 dark:text-slate-100">
                      <span>{row.campaign}</span>
                      <span className="text-[10px] font-mono text-slate-500">({row.campaign_id})</span>
                      {isEdited && (
                        <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-blue-100 text-[#3C78D8] dark:bg-blue-900/60 dark:text-blue-300">
                          edited
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      {row.owner} · {row.channel} · {row.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditor(row)}
                    aria-label={`Edit ${row.campaign}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-stone-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#3C78D8]" />
                    <span>Edit</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-stone-50 dark:bg-slate-800/50 rounded-lg p-2.5 border border-stone-200/80 dark:border-slate-800">
                  <div>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">Visitors</span>
                    <strong className="tabular-nums text-slate-900 dark:text-slate-100">
                      {formatNumber(row.verified_visitors)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">₹/attendee</span>
                    <strong
                      className={`tabular-nums ${
                        cpvRed ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatINR(row.cost_per_visitor_inr, 1)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">Show rate</span>
                    <strong
                      className={`tabular-nums ${
                        srRed ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatPct(row.show_rate_confirmed, 1)}
                    </strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Complete Desktop Metrics Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <SortHeader label="Campaign" sortKey="campaign" activeKey={sortKey} dir={sortDir} onSort={handleSort} align="left" />
                <SortHeader label="Spend" sortKey="spend_inr" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="Verified attendees" sortKey="verified_visitors" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="₹/attendee" sortKey="cost_per_visitor_inr" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="Show rate" sortKey="show_rate_confirmed" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="Registered" sortKey="registrations" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="₹/registration" sortKey="cost_per_registration_inr" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="Confirmed" sortKey="confirmed_at_doors" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="Identified" sortKey="identified_people" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="Reg ÷ identified" sortKey="reg_per_identified" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortHeader label="Opt-out" sortKey="opt_out_rate" activeKey={sortKey} dir={sortDir} onSort={handleSort} />
                <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedRows.map((row) => {
                const cpvRed = isCpvAlert(row);
                const srRed = isShowRateAlert(row);
                const selected = editingId === row.campaign_id;
                const isEdited = editedIds.has(row.campaign_id);
                return (
                  <tr
                    key={row.campaign_id}
                    className={`transition-colors ${
                      selected
                        ? 'bg-blue-50/80 dark:bg-blue-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="px-3.5 py-2.5 min-w-[200px]">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                        <span>{row.campaign}</span>
                        <span className="text-[10px] font-mono text-slate-400">({row.campaign_id})</span>
                        {isEdited && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-blue-100 text-[#3C78D8] dark:bg-blue-900/60 dark:text-blue-300">
                            edited
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>{row.owner}</span>
                        <span>·</span>
                        <span className="font-mono">{row.channel}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-medium ${
                            STATUS_BADGE[row.status] ?? STATUS_BADGE['completed (2025)']
                          }`}
                        >
                          {row.status}
                        </span>
                        {row.budget_inr != null && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            · Plan {formatINR(row.budget_inr)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatINR(row.spend_inr)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatNumber(row.verified_visitors)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${
                        cpvRed
                          ? 'text-red-600 dark:text-red-400 font-bold bg-red-50/70 dark:bg-red-950/30'
                          : 'text-slate-800 dark:text-slate-200 font-medium'
                      }`}
                    >
                      {formatINR(row.cost_per_visitor_inr, 1)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${
                        srRed
                          ? 'text-red-600 dark:text-red-400 font-bold bg-red-50/70 dark:bg-red-950/30'
                          : 'text-slate-800 dark:text-slate-200 font-medium'
                      }`}
                    >
                      {formatPct(row.show_rate_confirmed, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-800 dark:text-slate-200">
                      {formatNumber(row.registrations)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatINR(row.cost_per_registration_inr, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-800 dark:text-slate-200">
                      {formatNumber(row.confirmed_at_doors)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                      {formatNumber(row.identified_people)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                      {formatPct(row.reg_per_identified, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.opt_out_rate != null ? `${formatPct(row.opt_out_rate, 1)} (${row.opted_out_people})` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditor(row)}
                        aria-label={`Edit ${row.campaign}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-stone-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3 text-[#3C78D8]" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Campaign Row Editor Drawer / Card */}
      {editingRow && (
        <section className="bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-[#3C78D8] dark:text-blue-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Edit Campaign: {editingRow.campaign} ({editingRow.campaign_id})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close campaign editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveEditor} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Owner
              </label>
              <input
                type="text"
                value={editOwner}
                onChange={(e) => setEditOwner(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Planned budget (₹)
              </label>
              <input
                type="number"
                value={editBudget}
                onChange={(e) => setEditBudget(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Notes
              </label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Decision rationale or actions..."
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save campaign edit
              </button>
              {editedIds.has(editingRow.campaign_id) && (
                <button
                  type="button"
                  onClick={() => {
                    onRevertCampaignEdit(editingRow.campaign_id);
                    setEditingId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Revert to dataset original
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Horizontal Bar Chart of ₹ per verified attendee by campaign */}
      <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              ₹ per Verified Attendee by Campaign
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Red bars exceed 1.5× blended cost ({blendedCpv != null ? formatINR(blendedCpv * 1.5, 1) : 'post-event only'})
            </p>
          </div>
          {blendedCpv != null && (
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                Blended: <strong>{formatINR(blendedCpv, 1)}</strong>
              </span>
              <span className="text-red-600 dark:text-red-400 font-semibold">
                1.5× threshold: {formatINR(blendedCpv * 1.5, 1)}
              </span>
            </div>
          )}
        </div>

        {cpvRows.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-dashed border-slate-200 dark:border-slate-700">
            ₹ per verified attendee by campaign is computed after the event closes (13 Apr 2025). Switch to <strong>20 Apr</strong> to inspect post-event unit costs.
          </div>
        ) : (
          <div className="relative space-y-2.5 pt-1">
            {cpvRows.map((row) => {
              const cpv = row.cost_per_visitor_inr ?? 0;
              const widthPct = Math.min(100, Math.max(2, (cpv / maxCpv) * 100));
              const alert = isCpvAlert(row);
              return (
                <div key={row.campaign_id} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <div className="col-span-4 sm:col-span-3 truncate font-medium text-slate-800 dark:text-slate-200">
                    {row.campaign}
                  </div>
                  <div className="col-span-6 sm:col-span-7 relative h-6 rounded-md bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {/* Blended & 1.5x threshold shading */}
                    {blendedCpv != null && (
                      <>
                        <div
                          className="absolute top-0 bottom-0 right-0 bg-red-500/8 dark:bg-red-500/12 pointer-events-none"
                          style={{ left: `${Math.min(100, ((blendedCpv * 1.5) / maxCpv) * 100)}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-px bg-slate-500/70 z-10"
                          style={{ left: `${Math.min(100, (blendedCpv / maxCpv) * 100)}%` }}
                          title={`Blended: ${formatINR(blendedCpv, 1)}`}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-px border-l border-dashed border-red-500/80 z-10"
                          style={{ left: `${Math.min(100, ((blendedCpv * 1.5) / maxCpv) * 100)}%` }}
                          title={`1.5x threshold: ${formatINR(blendedCpv * 1.5, 1)}`}
                        />
                      </>
                    )}
                    <div
                      className={`h-full rounded-md transition-all duration-300 ${
                        alert ? 'bg-red-500 dark:bg-red-500' : 'bg-[#3C78D8] dark:bg-blue-500'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div
                    className={`col-span-2 text-right tabular-nums font-bold ${
                      alert ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatINR(cpv, 1)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Daily Marketing Entry Form */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center gap-2">
          <PlusCircle className="w-4 h-4 text-[#3C78D8] dark:text-blue-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Add daily marketing entry
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Appends a new <code className="text-[11px]">activity_id</code> to <code className="text-[11px]">daily_edits</code> and immediately recomputes all tabs.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddDailySubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Campaign
            </label>
            <select
              value={dailyCampaignId}
              onChange={(e) => setDailyCampaignId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            >
              {campaignMetrics.campaigns.map((c) => (
                <option key={c.campaign_id} value={c.campaign_id}>
                  {c.campaign_id} · {c.campaign}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Date
            </label>
            <input
              type="date"
              min={minDate}
              max={maxDate}
              value={dailyDate}
              onChange={(e) => setDailyDate(e.target.value)}
              required
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Spend (₹)
            </label>
            <input
              type="number"
              step="1"
              value={dailySpend}
              onChange={(e) => setDailySpend(e.target.value)}
              placeholder="e.g. 10000"
              required
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Impressions
            </label>
            <input
              type="number"
              min="0"
              value={dailyImpressions}
              onChange={(e) => setDailyImpressions(e.target.value)}
              placeholder="0"
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Clicks
            </label>
            <input
              type="number"
              min="0"
              value={dailyClicks}
              onChange={(e) => setDailyClicks(e.target.value)}
              placeholder="0"
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
            />
          </div>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Form starts
              </label>
              <input
                type="number"
                min="0"
                value={dailyStarts}
                onChange={(e) => setDailyStarts(e.target.value)}
                placeholder="0"
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3C78D8]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#3C78D8] hover:bg-blue-700 text-white whitespace-nowrap cursor-pointer"
            >
              Add entry
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

interface SortHeaderProps {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  dir: 'asc' | 'desc';
  onSort: (key: SortKey) => void;
  align?: 'left' | 'right';
}

const SortHeader: React.FC<SortHeaderProps> = ({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  align = 'right',
}) => {
  const active = activeKey === sortKey;
  return (
    <th className={`px-3 py-2.5 font-semibold whitespace-nowrap ${align === 'left' ? 'text-left' : 'text-right'}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span>{label}</span>
        {active ? (
          dir === 'asc' ? (
            <ArrowUp className="w-3 h-3 text-[#3C78D8]" />
          ) : (
            <ArrowDown className="w-3 h-3 text-[#3C78D8]" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-40" />
        )}
      </button>
    </th>
  );
};
