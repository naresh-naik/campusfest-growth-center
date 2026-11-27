import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TaskProposal } from './ai/geminiTools';
import { AiAnalystPanel } from './components/AiAnalystPanel';
import { CampaignsTab } from './components/CampaignsTab';
import { CreateTaskConfirmModal, TEAM_OWNERS } from './components/CreateTaskConfirmModal';
import { DataTargetsTab } from './components/DataTargetsTab';
import { FooterBar } from './components/FooterBar';
import { HeaderBar } from './components/HeaderBar';
import { OverviewTab } from './components/OverviewTab';
import { Plan2027Tab } from './components/Plan2027Tab';
import { TabNav, type TabId } from './components/TabNav';
import { TasksTab } from './components/TasksTab';
import type {
  CampaignEdit,
  DailyEdit,
  DiagnoseFinding,
  ForecastAssumptions,
  PersistedCollections,
  SettingsDoc,
  TaskDraft,
  TaskItem,
} from './types/gc';
import { loadStartupData, type LoadedStartupData } from './utils/dataLoader';
import { formatINR } from './utils/format';
import {
  exportCollectionsJson,
  hasPendingLocalSync,
  hydrateCollectionsFromSupabase,
  loadPersistedCollections,
  parseImportedCollections,
  resetAllCollections,
  saveAllCollections,
  saveCollection,
  setPendingLocalSync,
  syncBetUpdate,
  syncCampaignEditDelete,
  syncCampaignEditUpsert,
  syncDailyEditDelete,
  syncDailyEditUpsert,
  syncReplaceAllToSupabase,
  syncSettingDelete,
  syncSettingUpsert,
  syncTaskDelete,
  syncTaskUpsert,
  toGCEdits,
  type SyncResult,
  type SyncStatus,
} from './utils/storage';
import { isSupabaseConfigured } from './utils/supabaseClient';

const MIN_DATE = '2025-01-15';
const MAX_DATE = '2025-04-20';
const DEFAULT_DATE = '2025-04-20';

function getInitialDarkMode(): boolean {
  try {
    const saved = window.localStorage.getItem('cfgc_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return false;
  }
}

function nextTaskId(tasks: TaskItem[]): string {
  let maxNum = 0;
  for (const t of tasks) {
    const m = /^T-(\d+)$/.exec(t._id);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  return `T-${String(maxNum + 1).padStart(3, '0')}`;
}

function nextDailyActivityId(dailyEdits: DailyEdit[], campaignId: string): string {
  let maxNum = 0;
  for (const d of dailyEdits) {
    const m = /-NEW-(\d+)$/.exec(d.activity_id);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  return `AD-${campaignId}-NEW-${String(maxNum + 1).padStart(3, '0')}`;
}

export function App() {
  const [startup, setStartup] = useState<LoadedStartupData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [collections, setCollections] = useState<PersistedCollections | null>(null);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved_locally');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingRetry, setPendingRetry] = useState<{ label: string; run: () => Promise<void> } | null>(null);
  const [focusedCampaignName, setFocusedCampaignName] = useState<string | null>(null);

  const [asOf, setAsOf] = useState<string>(DEFAULT_DATE);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [darkMode, setDarkMode] = useState<boolean>(getInitialDarkMode);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [createdTaskKeys, setCreatedTaskKeys] = useState<Record<string, string>>({});
  const [pendingTaskConfirm, setPendingTaskConfirm] = useState<{
    draft: TaskDraft;
    findingKey?: string;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('cfgc_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    let cancelled = false;
    loadStartupData()
      .then(async (data) => {
        if (cancelled) return;
        const persisted = loadPersistedCollections(data.seed);
        setStartup(data);
        setCollections(persisted.collections);
        setStorageAvailable(persisted.storageAvailable);
        setSyncStatus(persisted.storageAvailable ? 'saved_locally' : 'memory');

        const hydrated = await hydrateCollectionsFromSupabase(data.seed);
        if (cancelled) return;
        if (hydrated.synced) {
          setCollections(hydrated.collections);
          setSyncStatus('synced');
        } else if (hasPendingLocalSync() && isSupabaseConfigured) {
          setSyncStatus('sync_error');
          setSyncError('Unsynced local changes from a prior session');
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load CampusFest dataset.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const model = useMemo(() => {
    if (!startup || !collections) return null;
    return startup.engine.apply(startup.base, toGCEdits(collections));
  }, [startup, collections]);

  const overview = useMemo(() => {
    if (!startup || !model) return null;
    return startup.engine.overview(model, asOf);
  }, [startup, model, asOf]);

  const campaignMetrics = useMemo(() => {
    if (!startup || !model) return null;
    return startup.engine.campaignMetrics(model, asOf);
  }, [startup, model, asOf]);

  const diagnose = useMemo(() => {
    if (!startup || !model) return null;
    return startup.engine.diagnose(model, asOf);
  }, [startup, model, asOf]);

  const regSeries = useMemo(() => {
    if (!startup || !model) return null;
    return startup.engine.series(model, { series: 'registrations', by: 'week', as_of: asOf });
  }, [startup, model, asOf]);

  const spendSeries = useMemo(() => {
    if (!startup || !model) return null;
    return startup.engine.series(model, { series: 'spend', by: 'week', as_of: asOf });
  }, [startup, model, asOf]);

  const dictionary = useMemo(() => {
    if (!startup) return null;
    return startup.engine.dictionary();
  }, [startup]);

  const handleChangeAsOf = (date: string) => {
    if (date < MIN_DATE) setAsOf(MIN_DATE);
    else if (date > MAX_DATE) setAsOf(MAX_DATE);
    else setAsOf(date);
  };

  const handleExport = () => {
    if (!collections) return;
    exportCollectionsJson(collections);
    showToast('ok', 'Exported all 5 collections as JSON.');
  };

  const runRemoteSync = useCallback(
    async (
      syncFn: () => Promise<SyncResult>,
      syncedMsg: string,
      localMsg: string,
      retryLabel: string
    ) => {
      if (!isSupabaseConfigured) {
        setSyncStatus(storageAvailable ? 'saved_locally' : 'memory');
        setSyncError(null);
        setPendingRetry(null);
        showToast('ok', localMsg);
        return;
      }
      const res = await syncFn();
      if (res.ok) {
        setPendingLocalSync(false);
        setSyncStatus('synced');
        setSyncError(null);
        setPendingRetry(null);
        showToast('ok', syncedMsg);
      } else {
        setPendingLocalSync(true);
        setSyncStatus('sync_error');
        setSyncError(res.error ?? 'Remote sync failed');
        setPendingRetry({
          label: retryLabel,
          run: async () => {
            await runRemoteSync(syncFn, syncedMsg, localMsg, retryLabel);
          },
        });
        showToast('err', `Saved locally only — remote sync failed (${res.error ?? 'server error'}). Use Retry to sync.`);
      }
    },
    [showToast, storageAvailable]
  );

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseImportedCollections(text);
      saveAllCollections(imported);
      setCollections(imported);
      setCreatedTaskKeys({});
      await runRemoteSync(
        () => syncReplaceAllToSupabase(imported),
        `Imported & synced ${imported.tasks.length} tasks and ${imported.bets.length} bets.`,
        `Imported ${imported.tasks.length} tasks and ${imported.bets.length} bets locally.`,
        'Retry import sync'
      );
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'Could not import JSON file.');
    }
  };

  const handleReset = async () => {
    if (!startup) return;
    const ok = window.confirm('Reset all edits (tasks, bets, campaign edits, daily edits, settings) back to seed defaults?');
    if (!ok) return;
    const fresh = resetAllCollections(startup.seed);
    setCollections(fresh);
    setCreatedTaskKeys({});
    await runRemoteSync(
      () => syncReplaceAllToSupabase(fresh),
      'Reset & synced edits to seed defaults.',
      'Reset edits to seed defaults locally.',
      'Retry reset sync'
    );
  };

  const handleRequestTaskFromFinding = (finding: DiagnoseFinding, key: string) => {
    const matchedCampaign = model?.campaigns.find((c) => c.campaign_name === finding.campaign);
    setPendingTaskConfirm({
      findingKey: key,
      draft: {
        title: `[${finding.campaign}] ${finding.action}`,
        owner: matchedCampaign?.owner_name ?? TEAM_OWNERS[0],
        due: new Date().toISOString().slice(0, 10),
        kpi: finding.finding,
        bet_id: '',
        campaign: finding.campaign === 'All' ? undefined : finding.campaign,
        source: 'diagnosis',
        notes: `Flagged on ${asOf} (${finding.severity} severity): ${finding.finding}`,
      },
    });
  };

  const handleRequestCreateTask = (draft: TaskDraft) => {
    setPendingTaskConfirm({ draft });
  };

  const handleConfirmCreateTask = async (finalDraft: TaskDraft) => {
    if (!collections) return;
    const id = nextTaskId(collections.tasks);
    const newTask: TaskItem = {
      _id: id,
      title: finalDraft.title,
      owner: finalDraft.owner,
      due: finalDraft.due,
      status: 'todo',
      bet_id: finalDraft.bet_id,
      kpi: finalDraft.kpi,
      source: finalDraft.source,
      notes: finalDraft.notes,
      campaign: finalDraft.campaign,
      created_at: new Date().toISOString(),
    };
    const nextTasks = [...collections.tasks, newTask];
    saveCollection('tasks', nextTasks);
    setCollections({ ...collections, tasks: nextTasks });
    if (pendingTaskConfirm?.findingKey) {
      const fKey = pendingTaskConfirm.findingKey;
      setCreatedTaskKeys((prev) => ({ ...prev, [fKey]: id }));
    }
    setPendingTaskConfirm(null);
    await runRemoteSync(
      () => syncTaskUpsert(newTask),
      `Task ${id} saved and synced (${finalDraft.owner}).`,
      `Task ${id} saved locally (${finalDraft.owner}).`,
      `Retry saving task ${id}`
    );
  };

  const handleMoveTask = async (taskId: string, status: TaskItem['status']) => {
    if (!collections) return;
    let updatedTask: TaskItem | null = null;
    const nextTasks = collections.tasks.map((t) => {
      if (t._id === taskId) {
        updatedTask = { ...t, status };
        return updatedTask;
      }
      return t;
    });
    saveCollection('tasks', nextTasks);
    setCollections({ ...collections, tasks: nextTasks });
    if (updatedTask) {
      const targetTask = updatedTask;
      await runRemoteSync(
        () => syncTaskUpsert(targetTask),
        `Updated & synced ${taskId}.`,
        `Updated ${taskId} locally.`,
        `Retry syncing ${taskId}`
      );
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!collections) return;
    const nextTasks = collections.tasks.filter((t) => t._id !== taskId);
    saveCollection('tasks', nextTasks);
    setCollections({ ...collections, tasks: nextTasks });
    await runRemoteSync(
      () => syncTaskDelete(taskId),
      `Deleted & synced task ${taskId}.`,
      `Deleted task ${taskId} locally.`,
      `Retry deleting ${taskId}`
    );
  };

  const handleSaveForecastAssumptions = async (assumptions: ForecastAssumptions) => {
    if (!collections) return;
    const rest = collections.settings.filter((s) => s._id !== 'forecast');
    const doc: SettingsDoc = {
      _id: 'forecast',
      scenario: assumptions.scenario,
      squad_cpi: assumptions.squad_cpi,
      paid_cpi: assumptions.paid_cpi,
      k_referral: assumptions.k_referral,
      noshow_cut: assumptions.noshow_cut,
      tomorrow_rate: assumptions.tomorrow_rate,
      overlap: assumptions.overlap,
    };
    const next = [...rest, doc];
    saveCollection('settings', next);
    setCollections({ ...collections, settings: next });
    await runRemoteSync(
      () => syncSettingUpsert(doc),
      'Saved & synced 2027 plan assumptions.',
      'Saved 2027 plan assumptions locally.',
      'Retry syncing 2027 plan'
    );
  };

  const handleSaveBetReading = async (
    betId: string,
    reading: number | null,
    readingDate: string | null
  ) => {
    if (!collections) return;
    let updatedBet: (typeof collections.bets)[number] | null = null;
    const nextBets = collections.bets.map((b) => {
      if (b._id === betId) {
        updatedBet = { ...b, reading, reading_date: readingDate };
        return updatedBet;
      }
      return b;
    });
    saveCollection('bets', nextBets);
    setCollections({ ...collections, bets: nextBets });
    if (updatedBet) {
      const betToSync = updatedBet;
      await runRemoteSync(
        () => syncBetUpdate(betToSync),
        reading != null ? `Saved & synced ${betId} reading (${reading}).` : `Cleared & synced ${betId} reading.`,
        reading != null ? `Saved ${betId} reading locally (${reading}).` : `Cleared ${betId} reading locally.`,
        `Retry syncing ${betId}`
      );
    }
  };

  const handleSaveCampaignEdit = async (edit: CampaignEdit) => {
    if (!collections) return;
    const rest = collections.campaign_edits.filter((e) => e.campaign_id !== edit.campaign_id);
    const next = [...rest, edit];
    saveCollection('campaign_edits', next);
    setCollections({ ...collections, campaign_edits: next });
    await runRemoteSync(
      () => syncCampaignEditUpsert(edit),
      `Saved & synced campaign edit for ${edit.campaign_id}.`,
      `Saved campaign edit for ${edit.campaign_id} locally.`,
      `Retry syncing ${edit.campaign_id}`
    );
  };

  const handleRevertCampaignEdit = async (campaignId: string) => {
    if (!collections) return;
    const next = collections.campaign_edits.filter((e) => e.campaign_id !== campaignId);
    saveCollection('campaign_edits', next);
    setCollections({ ...collections, campaign_edits: next });
    await runRemoteSync(
      () => syncCampaignEditDelete(campaignId),
      `Reverted & synced campaign ${campaignId}.`,
      `Reverted campaign ${campaignId} locally.`,
      `Retry reverting ${campaignId}`
    );
  };

  const handleAddDailyEntry = async (entry: Omit<DailyEdit, 'activity_id'>) => {
    if (!collections) return;
    const campaignId = entry.campaign_id ?? 'C02';
    const activityId = nextDailyActivityId(collections.daily_edits, campaignId);
    const newEdit: DailyEdit = {
      ...entry,
      _id: activityId,
      activity_id: activityId,
    };
    const next = [...collections.daily_edits, newEdit];
    saveCollection('daily_edits', next);
    setCollections({ ...collections, daily_edits: next });
    await runRemoteSync(
      () => syncDailyEditUpsert(newEdit),
      `Added & synced ${activityId} (${campaignId}, ${formatINR(entry.marketing_spend_inr ?? 0)}).`,
      `Added ${activityId} locally (${campaignId}, ${formatINR(entry.marketing_spend_inr ?? 0)}).`,
      `Retry syncing ${activityId}`
    );
  };

  const handleSaveDailyRow = async (edit: DailyEdit) => {
    if (!collections) return;
    const rest = collections.daily_edits.filter((d) => d.activity_id !== edit.activity_id);
    const next = [...rest, edit];
    saveCollection('daily_edits', next);
    setCollections({ ...collections, daily_edits: next });
    await runRemoteSync(
      () => syncDailyEditUpsert(edit),
      `Saved & synced daily edit ${edit.activity_id}.`,
      `Saved daily edit ${edit.activity_id} locally.`,
      `Retry syncing ${edit.activity_id}`
    );
  };

  const handleRevertDailyRow = async (activityId: string) => {
    if (!collections) return;
    const next = collections.daily_edits.filter((d) => d.activity_id !== activityId);
    saveCollection('daily_edits', next);
    setCollections({ ...collections, daily_edits: next });
    await runRemoteSync(
      () => syncDailyEditDelete(activityId),
      `Reverted & synced daily row ${activityId}.`,
      `Reverted daily row ${activityId} locally.`,
      `Retry reverting ${activityId}`
    );
  };

  const handleSaveTargetOverride = async (override: SettingsDoc) => {
    if (!collections) return;
    const rest = collections.settings.filter((s) => s._id !== 'target_override');
    const doc: SettingsDoc = { ...override, _id: 'target_override' };
    const next = [...rest, doc];
    saveCollection('settings', next);
    setCollections({ ...collections, settings: next });
    await runRemoteSync(
      () => syncSettingUpsert(doc),
      'Saved & synced target overrides.',
      'Saved target overrides locally.',
      'Retry syncing targets'
    );
  };

  const handleClearTargetOverride = async () => {
    if (!collections) return;
    const next = collections.settings.filter((s) => s._id !== 'target_override');
    saveCollection('settings', next);
    setCollections({ ...collections, settings: next });
    await runRemoteSync(
      () => syncSettingDelete('target_override'),
      'Cleared & synced target override.',
      'Cleared target override locally.',
      'Retry clearing targets'
    );
  };

  const handleSaveAssumedShowRate = async (rate: number) => {
    if (!collections) return;
    const existing = collections.settings.find((s) => s._id === 'general') ?? { _id: 'general' };
    const rest = collections.settings.filter((s) => s._id !== 'general');
    const doc: SettingsDoc = { ...existing, _id: 'general', assumed_show_rate: rate };
    const next = [...rest, doc];
    saveCollection('settings', next);
    setCollections({ ...collections, settings: next });
    await runRemoteSync(
      () => syncSettingUpsert(doc),
      `Updated & synced assumed show rate (${(rate * 100).toFixed(1)}%).`,
      `Updated assumed show rate locally (${(rate * 100).toFixed(1)}%).`,
      'Retry syncing show rate'
    );
  };

  const handleConfirmProposalFromAnalyst = (proposal: TaskProposal): string | null => {
    if (!collections) return null;
    const id = nextTaskId(collections.tasks);
    const newTask: TaskItem = {
      _id: id,
      title: proposal.title,
      owner: proposal.owner,
      due: proposal.due,
      status: 'todo',
      bet_id: proposal.bet_id ?? '',
      kpi: proposal.kpi,
      source: 'ai_analyst',
      notes: proposal.reason,
      campaign: proposal.campaign_id,
      created_at: new Date().toISOString(),
    };
    const nextTasks = [...collections.tasks, newTask];
    saveCollection('tasks', nextTasks);
    setCollections({ ...collections, tasks: nextTasks });
    void runRemoteSync(
      () => syncTaskUpsert(newTask),
      `Task ${id} saved and synced from Metrics Q&A.`,
      `Task ${id} saved locally from Metrics Q&A.`,
      `Retry saving task ${id}`
    );
    return id;
  };

  const openTaskCount = useMemo(() => {
    if (!collections) return 0;
    return collections.tasks.filter((t) => t.status !== 'done').length;
  }, [collections]);

  const hasEdits = useMemo(() => {
    if (!collections) return false;
    return (
      collections.campaign_edits.length > 0 ||
      collections.daily_edits.length > 0 ||
      collections.settings.some((s) => s._id === 'target_override' || s._id === 'forecast')
    );
  }, [collections]);

  const targetOverrideDoc = useMemo(() => {
    if (!collections) return null;
    return collections.settings.find((s) => s._id === 'target_override') ?? null;
  }, [collections]);

  const savedForecastDoc = useMemo(() => {
    if (!collections) return null;
    return collections.settings.find((s) => s._id === 'forecast') ?? null;
  }, [collections]);

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-[#FAF9F5] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 transition-colors">
      <HeaderBar
        asOf={asOf}
        minDate={MIN_DATE}
        maxDate={MAX_DATE}
        onChangeAsOf={handleChangeAsOf}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onExport={handleExport}
        onImport={handleImport}
        onReset={handleReset}
        hasEdits={hasEdits}
      />

      <TabNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        openTaskCount={openTaskCount}
      />

      {toast && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div
            role="status"
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border shadow-2xs flex flex-wrap items-center justify-between gap-2 ${
              toast.kind === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
            }`}
          >
            <span>{toast.text}</span>
            {toast.kind === 'err' && pendingRetry && (
              <button
                type="button"
                onClick={() => void pendingRetry.run()}
                className="px-2.5 py-1 rounded bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer"
              >
                {pendingRetry.label}
              </button>
            )}
          </div>
        </div>
      )}

      {syncStatus === 'sync_error' && !toast && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div
            role="alert"
            className="px-3.5 py-2 rounded-lg text-xs font-medium border bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              <strong>Saved locally only:</strong> remote sync failed ({syncError ?? 'server unavailable'}). Changes are preserved in this browser.
            </span>
            {pendingRetry && (
              <button
                type="button"
                onClick={() => void pendingRetry.run()}
                className="px-2.5 py-1 rounded bg-amber-800 hover:bg-amber-900 text-white font-semibold cursor-pointer"
              >
                {pendingRetry.label}
              </button>
            )}
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
        {loadError ? (
          <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-5 text-sm text-red-800 dark:text-red-200">
            <strong>Startup error:</strong> {loadError}
          </div>
        ) : !startup ||
          !collections ||
          !model ||
          !overview ||
          !campaignMetrics ||
          !diagnose ||
          !regSeries ||
          !spendSeries ||
          !dictionary ? (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            </div>
            <div className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px] gap-5 items-start">
            <div className="min-w-0">
              {activeTab === 'overview' && (
                <OverviewTab
                  overview={overview}
                  diagnose={diagnose}
                  regSeries={regSeries}
                  spendSeries={spendSeries}
                  createdTaskKeys={createdTaskKeys}
                  onRequestCreateTask={handleRequestTaskFromFinding}
                  onOpenCampaign={(campaignName) => {
                    setFocusedCampaignName(campaignName);
                    setActiveTab('campaigns');
                  }}
                />
              )}

              {activeTab === 'campaigns' && (
                <CampaignsTab
                  asOf={asOf}
                  minDate={MIN_DATE}
                  maxDate={MAX_DATE}
                  funnel={overview.funnel}
                  campaignMetrics={campaignMetrics}
                  campaignEdits={collections.campaign_edits}
                  focusedCampaignName={focusedCampaignName}
                  onClearFocusedCampaign={() => setFocusedCampaignName(null)}
                  onSaveCampaignEdit={handleSaveCampaignEdit}
                  onRevertCampaignEdit={handleRevertCampaignEdit}
                  onAddDailyEntry={handleAddDailyEntry}
                />
              )}

              {activeTab === 'plan2027' && (
                <Plan2027Tab
                  engine={startup.engine}
                  bets={collections.bets}
                  savedForecastDoc={savedForecastDoc}
                  onSaveForecastAssumptions={handleSaveForecastAssumptions}
                  onSaveBetReading={handleSaveBetReading}
                  onRequestCreateTask={handleRequestCreateTask}
                />
              )}

              {activeTab === 'tasks' && (
                <TasksTab
                  tasks={collections.tasks}
                  bets={collections.bets}
                  campaigns={model.campaigns}
                  onRequestCreateTask={handleRequestCreateTask}
                  onMoveTask={handleMoveTask}
                  onDeleteTask={handleDeleteTask}
                />
              )}

              {activeTab === 'data' && (
                <DataTargetsTab
                  minDate={MIN_DATE}
                  maxDate={MAX_DATE}
                  currentTarget={overview.target}
                  targetOverrideDoc={targetOverrideDoc}
                  assumedShowRate={model.settings.assumed_show_rate}
                  campaigns={model.campaigns}
                  dailyRows={model.daily}
                  dailyEdits={collections.daily_edits}
                  dictionary={dictionary}
                  onSaveTargetOverride={handleSaveTargetOverride}
                  onClearTargetOverride={handleClearTargetOverride}
                  onSaveAssumedShowRate={handleSaveAssumedShowRate}
                  onSaveDailyRow={handleSaveDailyRow}
                  onRevertDailyRow={handleRevertDailyRow}
                />
              )}
            </div>

            <AiAnalystPanel
              asOf={asOf}
              overview={overview}
              engine={startup.engine}
              model={model}
              collections={collections}
              onConfirmProposal={handleConfirmProposalFromAnalyst}
            />
          </div>
        )}
      </main>

      <FooterBar
        dataCheck={startup?.dataCheck ?? null}
        storageAvailable={storageAvailable}
        syncStatus={syncStatus}
        syncError={syncError}
        onRetrySync={pendingRetry ? () => void pendingRetry.run() : undefined}
      />

      <CreateTaskConfirmModal
        draft={pendingTaskConfirm?.draft ?? null}
        bets={collections?.bets ?? []}
        campaigns={model?.campaigns ?? []}
        onConfirm={handleConfirmCreateTask}
        onCancel={() => setPendingTaskConfirm(null)}
      />
    </div>
  );
}

export default App;
