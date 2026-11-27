import type {
  BetItem,
  CampaignEdit,
  DailyEdit,
  GCEdits,
  PersistedCollections,
  SettingsDoc,
  TaskItem,
} from '../types/gc';

const STORAGE_KEYS = {
  tasks: 'cfgc_tasks',
  bets: 'cfgc_bets',
  campaign_edits: 'cfgc_campaign_edits',
  daily_edits: 'cfgc_daily_edits',
  settings: 'cfgc_settings',
} as const;

export type CollectionName = keyof typeof STORAGE_KEYS;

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
