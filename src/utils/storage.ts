import type {
  BetItem,
  CampaignEdit,
  DailyEdit,
  GCEdits,
  PersistedCollections,
  SettingsDoc,
  TaskItem,
} from '../types/gc';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const STORAGE_KEYS = {
  tasks: 'cfgc_tasks',
  bets: 'cfgc_bets',
  campaign_edits: 'cfgc_campaign_edits',
  daily_edits: 'cfgc_daily_edits',
  settings: 'cfgc_settings',
} as const;

export type CollectionName = keyof typeof STORAGE_KEYS;
export type StorageMode = 'supabase' | 'localStorage' | 'memory';
export type SyncStatus = 'synced' | 'saved_locally' | 'sync_error' | 'memory';

export interface SyncResult {
  ok: boolean;
  error?: string;
}

const PENDING_SYNC_KEY = 'cfgc_pending_sync';

export function hasPendingLocalSync(): boolean {
  return safeGetRaw(PENDING_SYNC_KEY) === '1';
}

export function setPendingLocalSync(pending: boolean): void {
  try {
    if (pending) window.localStorage.setItem(PENDING_SYNC_KEY, '1');
    else window.localStorage.removeItem(PENDING_SYNC_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface SeedPayload {
  note?: string;
  bets: BetItem[];
  tasks: TaskItem[];
}

const DEFAULT_SETTINGS: SettingsDoc[] = [{ _id: 'general', assumed_show_rate: 0.72 }];

function safeGetRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetRaw(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function parseCollection<T>(raw: string | null, fallback: T[]): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function loadPersistedCollections(seed: SeedPayload): {
  collections: PersistedCollections;
  storageAvailable: boolean;
} {
  let storageAvailable = true;

  const rawTasks = safeGetRaw(STORAGE_KEYS.tasks);
  const rawBets = safeGetRaw(STORAGE_KEYS.bets);
  const rawCampaignEdits = safeGetRaw(STORAGE_KEYS.campaign_edits);
  const rawDailyEdits = safeGetRaw(STORAGE_KEYS.daily_edits);
  const rawSettings = safeGetRaw(STORAGE_KEYS.settings);

  const tasks = rawTasks !== null ? parseCollection<TaskItem>(rawTasks, seed.tasks) : structuredClone(seed.tasks);
  const bets = rawBets !== null ? parseCollection<BetItem>(rawBets, seed.bets) : structuredClone(seed.bets);
  const campaign_edits = parseCollection<CampaignEdit>(rawCampaignEdits, []);
  const daily_edits = parseCollection<DailyEdit>(rawDailyEdits, []);
  const settings = rawSettings !== null ? parseCollection<SettingsDoc>(rawSettings, DEFAULT_SETTINGS) : structuredClone(DEFAULT_SETTINGS);

  if (rawTasks === null) storageAvailable = safeSetRaw(STORAGE_KEYS.tasks, JSON.stringify(tasks)) && storageAvailable;
  if (rawBets === null) storageAvailable = safeSetRaw(STORAGE_KEYS.bets, JSON.stringify(bets)) && storageAvailable;
  if (rawCampaignEdits === null) storageAvailable = safeSetRaw(STORAGE_KEYS.campaign_edits, JSON.stringify(campaign_edits)) && storageAvailable;
  if (rawDailyEdits === null) storageAvailable = safeSetRaw(STORAGE_KEYS.daily_edits, JSON.stringify(daily_edits)) && storageAvailable;
  if (rawSettings === null) storageAvailable = safeSetRaw(STORAGE_KEYS.settings, JSON.stringify(settings)) && storageAvailable;

  return {
    collections: { tasks, bets, campaign_edits, daily_edits, settings },
    storageAvailable,
  };
}

export function saveCollection<K extends CollectionName>(
  name: K,
  items: PersistedCollections[K]
): boolean {
  return safeSetRaw(STORAGE_KEYS[name], JSON.stringify(items));
}

export function saveAllCollections(collections: PersistedCollections): boolean {
  const ok1 = saveCollection('tasks', collections.tasks);
  const ok2 = saveCollection('bets', collections.bets);
  const ok3 = saveCollection('campaign_edits', collections.campaign_edits);
  const ok4 = saveCollection('daily_edits', collections.daily_edits);
  const ok5 = saveCollection('settings', collections.settings);
  return ok1 && ok2 && ok3 && ok4 && ok5;
}

export function resetAllCollections(seed: SeedPayload): PersistedCollections {
  const fresh: PersistedCollections = {
    tasks: structuredClone(seed.tasks),
    bets: structuredClone(seed.bets),
    campaign_edits: [],
    daily_edits: [],
    settings: structuredClone(DEFAULT_SETTINGS),
  };
  saveAllCollections(fresh);
  return fresh;
}

export function toGCEdits(collections: PersistedCollections): GCEdits {
  const targetOverride = collections.settings.find((doc) => doc._id === 'target_override') ?? null;
  const general = collections.settings.find((doc) => doc._id === 'general') ?? {
    _id: 'general',
    assumed_show_rate: 0.72,
  };
  return {
    daily_edits: collections.daily_edits,
    campaign_edits: collections.campaign_edits,
    target_override: targetOverride,
    settings: general,
  };
}

export function exportCollectionsJson(collections: PersistedCollections): void {
  const payload = {
    app: 'CampusFest Growth Center',
    exported_at: new Date().toISOString(),
    tasks: collections.tasks,
    bets: collections.bets,
    campaign_edits: collections.campaign_edits,
    daily_edits: collections.daily_edits,
    settings: collections.settings,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `campusfest-growth-center-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseImportedCollections(jsonText: string): PersistedCollections {
  const parsed = JSON.parse(jsonText) as Partial<PersistedCollections>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Imported file is not a valid JSON object.');
  }
  const requiredKeys: CollectionName[] = ['tasks', 'bets', 'campaign_edits', 'daily_edits', 'settings'];
  for (const key of requiredKeys) {
    if (!Array.isArray(parsed[key])) {
      throw new Error(`Missing or invalid "${key}" collection array in imported JSON.`);
    }
  }
  return {
    tasks: parsed.tasks as TaskItem[],
    bets: parsed.bets as BetItem[],
    campaign_edits: parsed.campaign_edits as CampaignEdit[],
    daily_edits: parsed.daily_edits as DailyEdit[],
    settings: parsed.settings as SettingsDoc[],
  };
}

// ---------------------------------------------------------------------------
// Supabase Postgres persistence (with localStorage fallback)
// ---------------------------------------------------------------------------

function toTaskDbRow(t: TaskItem) {
  return {
    _id: t._id,
    title: t.title,
    owner: t.owner || 'Unassigned',
    due: t.due && t.due.trim() ? t.due.trim() : null,
    status: t.status,
    bet_id: t.bet_id || '',
    kpi: t.kpi || '',
    source: t.source || 'plan',
    notes: t.notes || '',
    campaign: t.campaign ?? null,
    ...(t.created_at ? { created_at: t.created_at } : {}),
  };
}

function fromTaskDbRow(r: Record<string, unknown>): TaskItem {
  return {
    _id: String(r._id),
    title: String(r.title),
    owner: String(r.owner ?? 'Unassigned'),
    due: r.due ? String(r.due).slice(0, 10) : '',
    status: (r.status as TaskItem['status']) || 'todo',
    bet_id: String(r.bet_id ?? ''),
    kpi: String(r.kpi ?? ''),
    source: String(r.source ?? 'plan'),
    notes: String(r.notes ?? ''),
    campaign: r.campaign ? String(r.campaign) : undefined,
    created_at: r.created_at ? String(r.created_at) : undefined,
  };
}

function toBetDbRow(b: BetItem) {
  return {
    _id: b._id,
    rank: b.rank,
    name: b.name,
    verdict: b.verdict,
    owner: b.owner,
    budget_inr: b.budget_inr,
    hours: b.hours,
    weeks: b.weeks,
    mechanism: b.mechanism,
    experiment: b.experiment,
    kpi: b.kpi,
    unit: b.unit || '',
    direction: b.direction,
    scale: b.scale,
    stop: b.stop,
    plan_value: b.plan_value,
    read_when: b.read_when,
    then_scale: b.then_scale,
    then_change: b.then_change,
    then_stop: b.then_stop,
    reading: b.reading ?? null,
    reading_date: b.reading_date || null,
  };
}

function fromBetDbRow(r: Record<string, unknown>): BetItem {
  return {
    _id: String(r._id),
    rank: Number(r.rank),
    name: String(r.name),
    verdict: String(r.verdict),
    owner: String(r.owner),
    budget_inr: Number(r.budget_inr),
    hours: Number(r.hours),
    weeks: String(r.weeks),
    mechanism: String(r.mechanism),
    experiment: String(r.experiment),
    kpi: String(r.kpi),
    unit: String(r.unit ?? ''),
    direction: r.direction as BetItem['direction'],
    scale: Number(r.scale),
    stop: Number(r.stop),
    plan_value: Number(r.plan_value),
    read_when: String(r.read_when),
    then_scale: String(r.then_scale),
    then_change: String(r.then_change),
    then_stop: String(r.then_stop),
    reading: r.reading != null ? Number(r.reading) : null,
    reading_date: r.reading_date ? String(r.reading_date).slice(0, 10) : null,
  };
}

function toCampaignEditDbRow(c: CampaignEdit) {
  return {
    campaign_id: c.campaign_id,
    owner_name: c.owner_name ?? null,
    status: c.status ?? null,
    budget_inr: c.budget_inr ?? null,
    notes: c.notes ?? '',
    deleted: Boolean(c.deleted),
  };
}

function fromCampaignEditDbRow(r: Record<string, unknown>): CampaignEdit {
  return {
    _id: String(r.campaign_id),
    campaign_id: String(r.campaign_id),
    owner_name: r.owner_name != null ? String(r.owner_name) : undefined,
    status: r.status != null ? String(r.status) : undefined,
    budget_inr: r.budget_inr != null ? Number(r.budget_inr) : null,
    notes: r.notes != null ? String(r.notes) : '',
    deleted: Boolean(r.deleted),
  };
}

function toDailyEditDbRow(d: DailyEdit) {
  return {
    activity_id: d.activity_id,
    campaign_id: d.campaign_id ?? null,
    activity_date: d.activity_date || null,
    marketing_spend_inr: d.marketing_spend_inr ?? null,
    impressions: d.impressions ?? null,
    clicks: d.clicks ?? null,
    registration_starts: d.registration_starts ?? null,
    reported_reach: d.reported_reach ?? null,
    landing_page_sessions: d.landing_page_sessions ?? null,
    platform: d.platform ?? null,
    deleted: Boolean(d.deleted),
  };
}

function fromDailyEditDbRow(r: Record<string, unknown>): DailyEdit {
  return {
    _id: String(r.activity_id),
    activity_id: String(r.activity_id),
    campaign_id: r.campaign_id != null ? String(r.campaign_id) : undefined,
    activity_date: r.activity_date ? String(r.activity_date).slice(0, 10) : undefined,
    marketing_spend_inr: r.marketing_spend_inr != null ? Number(r.marketing_spend_inr) : undefined,
    impressions: r.impressions != null ? Number(r.impressions) : undefined,
    clicks: r.clicks != null ? Number(r.clicks) : undefined,
    registration_starts: r.registration_starts != null ? Number(r.registration_starts) : undefined,
    reported_reach: r.reported_reach != null ? Number(r.reported_reach) : undefined,
    landing_page_sessions: r.landing_page_sessions != null ? Number(r.landing_page_sessions) : undefined,
    platform: r.platform != null ? String(r.platform) : undefined,
    deleted: Boolean(r.deleted),
  };
}

function toSettingDbRow(s: SettingsDoc) {
  const { _id, ...payload } = s;
  return { _id, payload };
}

function fromSettingDbRow(r: Record<string, unknown>): SettingsDoc {
  const payload = (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<string, unknown>;
  return { _id: String(r._id), ...payload };
}

export async function hydrateCollectionsFromSupabase(
  seed: SeedPayload
): Promise<{ collections: PersistedCollections; synced: boolean }> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      collections: loadPersistedCollections(seed).collections,
      synced: false,
    };
  }

  try {
    const [tasksRes, betsRes, campRes, dailyRes, settingsRes] = await Promise.all([
      supabase
        .from('gc_tasks')
        .select('_id, title, owner, due, status, bet_id, kpi, source, notes, campaign, created_at')
        .order('created_at', { ascending: true }),
      supabase
        .from('gc_bets')
        .select(
          '_id, rank, name, verdict, owner, budget_inr, hours, weeks, mechanism, experiment, kpi, unit, direction, scale, stop, plan_value, read_when, then_scale, then_change, then_stop, reading, reading_date'
        )
        .order('rank', { ascending: true }),
      supabase
        .from('gc_campaign_edits')
        .select('campaign_id, owner_name, status, budget_inr, notes, deleted')
        .eq('deleted', false),
      supabase
        .from('gc_daily_edits')
        .select(
          'activity_id, campaign_id, activity_date, marketing_spend_inr, impressions, clicks, registration_starts, reported_reach, landing_page_sessions, platform, deleted'
        )
        .eq('deleted', false),
      supabase.from('gc_settings').select('_id, payload'),
    ]);

    if (tasksRes.error || betsRes.error || campRes.error || dailyRes.error || settingsRes.error) {
      throw new Error(
        tasksRes.error?.message ||
          betsRes.error?.message ||
          campRes.error?.message ||
          dailyRes.error?.message ||
          settingsRes.error?.message ||
          'Supabase read failed'
      );
    }

    let tasks = (tasksRes.data || []).map((r) => fromTaskDbRow(r as Record<string, unknown>));
    let bets = (betsRes.data || []).map((r) => fromBetDbRow(r as Record<string, unknown>));
    const campaign_edits = (campRes.data || []).map((r) =>
      fromCampaignEditDbRow(r as Record<string, unknown>)
    );
    const daily_edits = (dailyRes.data || []).map((r) =>
      fromDailyEditDbRow(r as Record<string, unknown>)
    );
    let settings = (settingsRes.data || []).map((r) =>
      fromSettingDbRow(r as Record<string, unknown>)
    );

    // Seed empty tables idempotently on first run
    if (bets.length === 0 && seed.bets.length > 0) {
      await supabase.from('gc_bets').upsert(seed.bets.map(toBetDbRow), { onConflict: '_id' });
      bets = structuredClone(seed.bets);
    }
    if (tasks.length === 0 && seed.tasks.length > 0) {
      await supabase.from('gc_tasks').upsert(seed.tasks.map(toTaskDbRow), { onConflict: '_id' });
      tasks = structuredClone(seed.tasks);
    }
    if (!settings.some((s) => s._id === 'general')) {
      await supabase
        .from('gc_settings')
        .upsert(toSettingDbRow(DEFAULT_SETTINGS[0]), { onConflict: '_id' });
      settings = [...settings, structuredClone(DEFAULT_SETTINGS[0])];
    }

    // If there are unsynced local changes from a prior failed write, preserve local collections
    if (hasPendingLocalSync()) {
      return {
        collections: loadPersistedCollections(seed).collections,
        synced: false,
      };
    }

    const hydrated: PersistedCollections = {
      tasks,
      bets,
      campaign_edits,
      daily_edits,
      settings,
    };
    saveAllCollections(hydrated);
    return { collections: hydrated, synced: true };
  } catch {
    return {
      collections: loadPersistedCollections(seed).collections,
      synced: false,
    };
  }
}

export async function syncTaskUpsert(task: TaskItem): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('gc_tasks')
      .upsert(toTaskDbRow(task), { onConflict: '_id' });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncTaskDelete(taskId: string): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('gc_tasks').delete().eq('_id', taskId);
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncBetUpdate(bet: BetItem): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('gc_bets')
      .upsert(toBetDbRow(bet), { onConflict: '_id' });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncCampaignEditUpsert(edit: CampaignEdit): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('gc_campaign_edits')
      .upsert(toCampaignEditDbRow(edit), { onConflict: 'campaign_id' });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncCampaignEditDelete(campaignId: string): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('gc_campaign_edits')
      .delete()
      .eq('campaign_id', campaignId);
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncDailyEditUpsert(edit: DailyEdit): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('gc_daily_edits')
      .upsert(toDailyEditDbRow(edit), { onConflict: 'activity_id' });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncDailyEditDelete(activityId: string): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('gc_daily_edits')
      .delete()
      .eq('activity_id', activityId);
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncSettingUpsert(doc: SettingsDoc): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase
      .from('gc_settings')
      .upsert(toSettingDbRow(doc), { onConflict: '_id' });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncSettingDelete(id: string): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('gc_settings').delete().eq('_id', id);
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncReplaceAllToSupabase(collections: PersistedCollections): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const delResults = await Promise.all([
      supabase.from('gc_tasks').delete().neq('_id', ''),
      supabase.from('gc_bets').delete().neq('_id', ''),
      supabase.from('gc_campaign_edits').delete().neq('campaign_id', ''),
      supabase.from('gc_daily_edits').delete().neq('activity_id', ''),
      supabase.from('gc_settings').delete().neq('_id', ''),
    ]);
    const delErr = delResults.find((r) => r.error)?.error;
    if (delErr) return { ok: false, error: delErr.message };

    const ops: Array<PromiseLike<{ error: { message: string } | null }>> = [];
    if (collections.tasks.length > 0) {
      ops.push(
        supabase.from('gc_tasks').upsert(collections.tasks.map(toTaskDbRow), { onConflict: '_id' })
      );
    }
    if (collections.bets.length > 0) {
      ops.push(
        supabase.from('gc_bets').upsert(collections.bets.map(toBetDbRow), { onConflict: '_id' })
      );
    }
    if (collections.campaign_edits.length > 0) {
      ops.push(
        supabase
          .from('gc_campaign_edits')
          .upsert(collections.campaign_edits.map(toCampaignEditDbRow), { onConflict: 'campaign_id' })
      );
    }
    if (collections.daily_edits.length > 0) {
      ops.push(
        supabase
          .from('gc_daily_edits')
          .upsert(collections.daily_edits.map(toDailyEditDbRow), { onConflict: 'activity_id' })
      );
    }
    if (collections.settings.length > 0) {
      ops.push(
        supabase
          .from('gc_settings')
          .upsert(collections.settings.map(toSettingDbRow), { onConflict: '_id' })
      );
    }
    const upsertResults = await Promise.all(ops);
    const upErr = upsertResults.find((r) => r.error)?.error;
    return upErr ? { ok: false, error: upErr.message } : { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}
