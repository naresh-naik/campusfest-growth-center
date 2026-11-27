export interface StatusCounts {
  confirmed: number;
  cancelled: number;
  waitlisted: number;
  interested: number;
}

export interface FunnelResult {
  as_of: string;
  doors_snapshot: string;
  event_started: boolean;
  impressions_events: number;
  identified_external_people: number;
  registrations: number;
  status_at_doors: StatusCounts;
  verified_unique_visitors: number;
  registered_visitors: number;
  walk_in_visitors: number;
  verified_admission_events: number;
  repeat_admissions: number;
  unique_visitors_by_day: Record<string, number>;
  visitors_both_days: number;
  confirmed_no_shows: number | null;
  show_rate_confirmed: number | null;
  reg_per_identified: number | null;
  excluded_non_external_admissions: number;
  external_people_denied_or_pending_never_admitted: number;
  spend_inr: number;
  cost_per_registration_inr: number | null;
  cost_per_visitor_inr: number | null;
}

export interface TargetSnapshot {
  effective_at: string;
  identified_external_people_goal: number;
  registration_goal: number;
  unique_external_visitors_goal: number;
  marketing_budget_inr: number;
  target_version: string;
  source: string;
}

export interface ProjectionResult {
  method: string;
  days_to_event: number;
  recent_registrations_per_day: number;
  projected_registrations: number;
  projected_confirmed: number;
  assumed_show_rate: number;
  projected_verified_visitors_excl_walkins: number;
  evidence: {
    observed: string[];
    assumed: string[];
  };
}

export interface OverviewResult {
  funnel: FunnelResult;
  target: TargetSnapshot;
  vs_target: {
    visitors_pct: number | null;
    registrations_pct: number | null;
    identified_pct: number | null;
    budget_used_pct: number | null;
  };
  projection: ProjectionResult | null;
}

export interface CampaignMetricRow {
  campaign_id: string;
  campaign: string;
  channel: string;
  owner: string;
  status: string;
  spend_inr: number;
  impressions_events: number;
  clicks_events: number;
  reported_reach_sum_not_unique: number;
  landing_page_sessions: number;
  anonymous_registration_starts: number;
  identified_people: number;
  registrations: number;
  confirmed_at_doors: number;
  cancelled: number;
  waitlisted: number;
  interested_only: number;
  verified_visitors: number;
  ctr: number | null;
  reg_per_identified: number | null;
  confirm_rate: number | null;
  show_rate_confirmed: number | null;
  cost_per_identified_inr: number | null;
  cost_per_registration_inr: number | null;
  cost_per_visitor_inr: number | null;
  opted_out_people: number;
  opt_out_rate: number | null;
  email_opened_people: number;
  questions_people: number;
  budget_inr: number | null;
  notes: string;
}

export interface CampaignMetricsResult {
  as_of: string;
  campaigns: CampaignMetricRow[];
  unattributed_walk_in_visitors: number;
}

export interface CampaignRecord {
  campaign_id: string;
  campaign_name: string;
  channel: string;
  owner_name: string;
  status?: string;
  budget_inr?: number | null;
  notes?: string;
  [key: string]: unknown;
}

export interface DailyRecord {
  activity_id: string;
  campaign_id: string;
  activity_date: string;
  impressions: number;
  clicks: number;
  reported_reach: number;
  landing_page_sessions: number;
  registration_starts: number;
  marketing_spend_inr: number;
  platform: string;
  edited?: boolean;
}

export interface DictionaryResult {
  tables: Record<string, string[]>;
  not_in_data: string[];
  definitions: Record<string, string>;
}

export interface DiagnoseFinding {
  severity: 'high' | 'medium' | 'low';
  campaign: string;
  finding: string;
  action: string;
}

export interface DiagnoseResult {
  as_of: string;
  basis: string;
  findings: DiagnoseFinding[];
}

export interface SeriesPoint {
  period: string;
  value: number;
}

export interface SeriesResult {
  series: string;
  by: 'day' | 'week';
  campaign_id: string;
  as_of: string;
  points: SeriesPoint[];
}

export type ForecastScenario = 'conservative' | 'base' | 'stretch';

export interface ForecastAssumptions {
  scenario?: ForecastScenario;
  squad_cpi: number;
  organic_cpi?: number;
  paid_cpi: number;
  paid_reg_rate?: number;
  paid_show?: number;
  k_referral: number;
  referral_cpi?: number;
  walkins?: number;
  noshow_cut: number;
  waitlist_recover?: number;
  tomorrow_rate: number;
  overlap: number;
}

export interface ForecastChannelBreakdown {
  identified: number;
  registrations: number;
  confirmed: number;
  visitors_pre: number;
}

export interface ForecastResult {
  assumptions: ForecastAssumptions;
  budget_inr: Record<string, number>;
  budget_total_inr: number;
  venue_daily_cap: number;
  channels: Record<string, ForecastChannelBreakdown>;
  registrations: number;
  confirmed: number;
  doors_open_recovered: number;
  overlap_haircut: number;
  walkins: number;
  tomorrow_pass: number;
  verified_unique_visitors: number;
  cost_per_visitor_inr: number;
  day1_load: number;
  capacity_ceiling_unique: number;
  over_capacity: boolean;
  note: string;
}

export interface BetStatusResult {
  state: 'scale' | 'change' | 'stop' | 'no reading';
  text: string;
}

export interface TaskItem {
  _id: string;
  title: string;
  owner: string;
  due: string;
  status: 'todo' | 'in_progress' | 'done';
  bet_id: string;
  kpi: string;
  source: string;
  notes: string;
  campaign?: string;
  created_at?: string;
}

export interface TaskDraft {
  title: string;
  owner: string;
  due: string;
  kpi: string;
  bet_id: string;
  campaign?: string;
  source: string;
  notes: string;
}

export interface BetItem {
  _id: string;
  rank: number;
  name: string;
  verdict: string;
  owner: string;
  budget_inr: number;
  hours: number;
  weeks: string;
  mechanism: string;
  experiment: string;
  kpi: string;
  unit: string;
  direction: 'lower' | 'higher';
  scale: number;
  stop: number;
  plan_value: number;
  read_when: string;
  then_scale: string;
  then_change: string;
  then_stop: string;
  reading: number | null;
  reading_date: string | null;
}

export interface CampaignEdit {
  _id?: string;
  campaign_id: string;
  owner_name?: string;
  status?: string;
  budget_inr?: number | null;
  notes?: string;
  deleted?: boolean;
}

export interface DailyEdit {
  _id?: string;
  activity_id: string;
  campaign_id?: string;
  activity_date?: string;
  marketing_spend_inr?: number;
  impressions?: number;
  clicks?: number;
  registration_starts?: number;
  reported_reach?: number;
  landing_page_sessions?: number;
  platform?: string;
  deleted?: boolean;
}

export interface SettingsDoc {
  _id: 'general' | 'target_override' | 'forecast' | string;
  assumed_show_rate?: number;
  identified_external_people_goal?: number;
  registration_goal?: number;
  unique_external_visitors_goal?: number;
  marketing_budget_inr?: number;
  target_version?: string;
  scenario?: ForecastScenario;
  squad_cpi?: number;
  k_referral?: number;
  noshow_cut?: number;
  paid_cpi?: number;
  tomorrow_rate?: number;
  overlap?: number;
  [key: string]: unknown;
}

export interface PersistedCollections {
  tasks: TaskItem[];
  bets: BetItem[];
  campaign_edits: CampaignEdit[];
  daily_edits: DailyEdit[];
  settings: SettingsDoc[];
}

export interface GCEdits {
  daily_edits: DailyEdit[];
  campaign_edits: CampaignEdit[];
  target_override: SettingsDoc | null;
  settings: SettingsDoc;
}

export interface GCBaseModel {
  meta: {
    source: string;
    event_name: string;
    history_start: string;
    history_end: string;
    event_starts_at: string;
    event_ends_at: string;
    timezone: string;
    currency: string;
    [key: string]: unknown;
  };
  campaigns: CampaignRecord[];
  daily: DailyRecord[];
  [key: string]: unknown;
}

export interface GCModel extends GCBaseModel {
  targetOverride: SettingsDoc | null;
  settings: { assumed_show_rate: number; [key: string]: unknown };
}

export interface GCEngine {
  load: (raw: Record<string, unknown>) => GCBaseModel;
  apply: (base: GCBaseModel, edits?: Partial<GCEdits>) => GCModel;
  funnel: (m: GCModel, asOf?: string) => FunnelResult;
  campaignMetrics: (m: GCModel, asOf?: string) => CampaignMetricsResult;
  targetsAt: (m: GCModel, asOf?: string) => TargetSnapshot;
  overview: (m: GCModel, asOf?: string) => OverviewResult;
  statusBreakdown: (m: GCModel, asOf?: string, campaignId?: string) => unknown;
  series: (m: GCModel, opts: { series: string; by?: 'day' | 'week'; campaign_id?: string | null; as_of?: string }) => SeriesResult;
  engagementEffects: (m: GCModel) => unknown;
  diagnose: (m: GCModel, asOf?: string) => DiagnoseResult;
  aggregate: (m: GCModel, spec: Record<string, unknown>) => unknown;
  forecast: (overrides?: Partial<ForecastAssumptions>, budgetOverrides?: Record<string, number>, venueCap?: number) => ForecastResult;
  scenario: (name?: ForecastScenario) => ForecastAssumptions;
  betStatus: (b: BetItem) => BetStatusResult;
  dictionary: () => DictionaryResult;
  BUDGET: Record<string, number>;
  SCEN: Record<string, number[]>;
}

declare global {
  interface Window {
    GC?: GCEngine;
  }
}
