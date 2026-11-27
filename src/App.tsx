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
  hydrateCollectionsFromSupabase,
  loadPersistedCollections,
  parseImportedCollections,
  resetAllCollections,
  saveAllCollections,
  saveCollection,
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
  type StorageMode,
} from './utils/storage';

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
  const [storageMode, setStorageMode] = useState<StorageMode>('localStorage');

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
        setStorageMode(persisted.storageAvailable ? 'localStorage' : 'memory');

        const hydrated = await hydrateCollectionsFromSupabase(data.seed);
        if (cancelled) return;
        if (hydrated.synced) {
          setCollections(hydrated.collections);
          setStorageMode('supabase');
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

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseImportedCollections(text);
      saveAllCollections(imported);
      setCollections(imported);
      setCreatedTaskKeys({});
      void syncReplaceAllToSupabase(imported);
      showToast('ok', `Imported ${imported.tasks.length} tasks and ${imported.bets.length} bets.`);
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'Could not import JSON file.');
    }
  };

  const handleReset = () => {
    if (!startup) return;
    const ok = window.confirm('Reset all edits (tasks, bets, campaign edits, daily edits, settings) back to seed defaults?');
    if (!ok) return;
    const fresh = resetAllCollections(startup.seed);
    setCollections(fresh);
    setCreatedTaskKeys({});
    void syncReplaceAllToSupabase(fresh);
    showToast('ok', 'Reset edits to seed defaults.');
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

  const handleConfirmCreateTask = (finalDraft: TaskDraft) => {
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
    void syncTaskUpsert(newTask);
    if (pendingTaskConfirm?.findingKey) {
      const fKey = pendingTaskConfirm.findingKey;
      setCreatedTaskKeys((prev) => ({ ...prev, [fKey]: id }));
    }
    setPendingTaskConfirm(null);
    showToast('ok', `Created task ${id} (${finalDraft.owner}).`);
  };

  const handleMoveTask = (taskId: string, status: TaskItem['status']) => {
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
    if (updatedTask) void syncTaskUpsert(updatedTask);
  };

  const handleDeleteTask = (taskId: string) => {
    if (!collections) return;
    const nextTasks = collections.tasks.filter((t) => t._id !== taskId);
    saveCollection('tasks', nextTasks);
    setCollections({ ...collections, tasks: nextTasks });
    void syncTaskDelete(taskId);
    showToast('ok', `Deleted task ${taskId}.`);
  };

  const handleSaveForecastAssumptions = (assumptions: ForecastAssumptions) => {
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
    void syncSettingUpsert(doc);
    showToast('ok', 'Saved 2027 plan assumptions (settings/forecast).');
  };

  const handleSaveBetReading = (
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
    if (updatedBet) void syncBetUpdate(updatedBet);
    showToast(
      'ok',
      reading != null
        ? `Saved ${betId} reading (${reading}) on ${readingDate}.`
        : `Cleared reading for ${betId}.`
    );
  };

  const handleSaveCampaignEdit = (edit: CampaignEdit) => {
    if (!collections) return;
    const rest = collections.campaign_edits.filter((e) => e.campaign_id !== edit.campaign_id);
    const next = [...rest, edit];
    saveCollection('campaign_edits', next);
    setCollections({ ...collections, campaign_edits: next });
    void syncCampaignEditUpsert(edit);
    showToast('ok', `Saved campaign edit for ${edit.campaign_id}.`);
  };

  const handleRevertCampaignEdit = (campaignId: string) => {
    if (!collections) return;
    const next = collections.campaign_edits.filter((e) => e.campaign_id !== campaignId);
    saveCollection('campaign_edits', next);
    setCollections({ ...collections, campaign_edits: next });
    void syncCampaignEditDelete(campaignId);
    showToast('ok', `Reverted campaign ${campaignId} to dataset original.`);
  };

  const handleAddDailyEntry = (entry: Omit<DailyEdit, 'activity_id'>) => {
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
    void syncDailyEditUpsert(newEdit);
    showToast(
      'ok',
      `Added ${activityId} (${campaignId}, ${formatINR(entry.marketing_spend_inr ?? 0)}) — analytics recomputed.`
    );
  };

  const handleSaveDailyRow = (edit: DailyEdit) => {
    if (!collections) return;
    const rest = collections.daily_edits.filter((d) => d.activity_id !== edit.activity_id);
    const next = [...rest, edit];
    saveCollection('daily_edits', next);
    setCollections({ ...collections, daily_edits: next });
    void syncDailyEditUpsert(edit);
    showToast('ok', `Saved daily edit ${edit.activity_id}.`);
  };

  const handleRevertDailyRow = (activityId: string) => {
    if (!collections) return;
    const next = collections.daily_edits.filter((d) => d.activity_id !== activityId);
    saveCollection('daily_edits', next);
    setCollections({ ...collections, daily_edits: next });
    void syncDailyEditDelete(activityId);
    showToast('ok', `Reverted daily row ${activityId}.`);
  };

  const handleSaveTargetOverride = (override: SettingsDoc) => {
    if (!collections) return;
    const rest = collections.settings.filter((s) => s._id !== 'target_override');
    const doc: SettingsDoc = { ...override, _id: 'target_override' };
    const next = [...rest, doc];
    saveCollection('settings', next);
    setCollections({ ...collections, settings: next });
    void syncSettingUpsert(doc);
    showToast('ok', 'Saved target overrides (settings/target_override).');
  };

  const handleClearTargetOverride = () => {
    if (!collections) return;
    const next = collections.settings.filter((s) => s._id !== 'target_override');
    saveCollection('settings', next);
    setCollections({ ...collections, settings: next });
    void syncSettingDelete('target_override');
    showToast('ok', 'Cleared target override; using dataset targets.');
  };

  const handleSaveAssumedShowRate = (rate: number) => {
    if (!collections) return;
    const existing = collections.settings.find((s) => s._id === 'general') ?? { _id: 'general' };
    const rest = collections.settings.filter((s) => s._id !== 'general');
    const doc: SettingsDoc = { ...existing, _id: 'general', assumed_show_rate: rate };
    const next = [...rest, doc];
    saveCollection('settings', next);
    setCollections({ ...collections, settings: next });
    void syncSettingUpsert(doc);
    showToast('ok', `Updated assumed show rate to ${(rate * 100).toFixed(1)}%.`);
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
    void syncTaskUpsert(newTask);
    showToast('ok', `Created task ${id} from AI Growth Analyst.`);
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
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border shadow-2xs ${
              toast.kind === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
            }`}
          >
            {toast.text}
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
        storageMode={storageMode}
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
