-- CampusFest Growth Center: Postgres schema, composite/partial/covering indexes, and RLS
-- Follows Supabase Postgres Best Practices (data types, constraints, indexing, RLS, upsert)

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Tasks
create table if not exists public.gc_tasks (
  _id text primary key check (char_length(trim(_id)) > 0),
  title text not null check (char_length(trim(title)) > 0),
  owner text not null default 'Unassigned',
  due date,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  bet_id text not null default '',
  kpi text not null default '',
  source text not null default 'plan',
  notes text not null default '',
  campaign text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists gc_tasks_status_due_idx
  on public.gc_tasks (status, due)
  include (_id, title, owner, bet_id, campaign, kpi, source);

create index if not exists gc_tasks_active_overdue_idx
  on public.gc_tasks (due)
  include (_id, title, owner, status)
  where status <> 'done' and due is not null;

create index if not exists gc_tasks_owner_status_idx
  on public.gc_tasks (owner, status);

-- 2. 2027 Strategic Bets & Tripwires
create table if not exists public.gc_bets (
  _id text primary key check (char_length(trim(_id)) > 0),
  rank smallint not null check (rank > 0),
  name text not null,
  verdict text not null,
  owner text not null,
  budget_inr numeric(12, 2) not null check (budget_inr >= 0),
  hours integer not null check (hours >= 0),
  weeks text not null,
  mechanism text not null,
  experiment text not null,
  kpi text not null,
  unit text not null default '',
  direction text not null check (direction in ('lower', 'higher')),
  scale numeric(12, 4) not null,
  stop numeric(12, 4) not null,
  plan_value numeric(12, 4) not null,
  read_when text not null,
  then_scale text not null,
  then_change text not null,
  then_stop text not null,
  reading numeric(12, 4),
  reading_date date,
  updated_at timestamptz not null default now()
);

create index if not exists gc_bets_rank_idx
  on public.gc_bets (rank)
  include (_id, name, verdict, reading, reading_date);

create index if not exists gc_bets_with_reading_idx
  on public.gc_bets (reading_date desc)
  where reading is not null;

-- 3. Campaign Edits
create table if not exists public.gc_campaign_edits (
  campaign_id text primary key check (char_length(trim(campaign_id)) > 0),
  owner_name text,
  status text check (status is null or status in ('completed (2025)', 'active', 'paused', 'stopped', 'scaling')),
  budget_inr numeric(12, 2),
  notes text not null default '',
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists gc_campaign_edits_active_idx
  on public.gc_campaign_edits (updated_at desc)
  where not deleted;

-- 4. Daily Marketing Ledger Edits
create table if not exists public.gc_daily_edits (
  activity_id text primary key check (char_length(trim(activity_id)) > 0),
  campaign_id text,
  activity_date date,
  marketing_spend_inr numeric(12, 2),
  impressions integer,
  clicks integer,
  registration_starts integer,
  reported_reach integer,
  landing_page_sessions integer,
  platform text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists gc_daily_edits_campaign_date_idx
  on public.gc_daily_edits (campaign_id, activity_date desc)
  include (marketing_spend_inr, impressions, clicks, registration_starts)
  where not deleted;

-- 5. Settings (general, target_override, forecast)
create table if not exists public.gc_settings (
  _id text primary key check (_id in ('general', 'target_override', 'forecast')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now()
);

-- Enable RLS on all exposed public tables
alter table public.gc_tasks enable row level security;
alter table public.gc_bets enable row level security;
alter table public.gc_campaign_edits enable row level security;
alter table public.gc_daily_edits enable row level security;
alter table public.gc_settings enable row level security;

-- Explicit grants for Data API roles
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.gc_tasks, public.gc_bets, public.gc_campaign_edits, public.gc_daily_edits, public.gc_settings to anon, authenticated;

-- Idempotent triggers and RLS policies (no DROP statements)
do $$
declare
  pair text[];
  tbl text;
  key_col text;
  trig_name text;
begin
  foreach pair slice 1 in array array[
    ['gc_tasks', '_id'],
    ['gc_bets', '_id'],
    ['gc_campaign_edits', 'campaign_id'],
    ['gc_daily_edits', 'activity_id'],
    ['gc_settings', '_id']
  ]
  loop
    tbl := pair[1];
    key_col := pair[2];
    trig_name := 'trg_' || tbl || '_updated_at';
    if not exists (
      select 1 from pg_trigger where tgname = trig_name and tgrelid = ('public.' || tbl)::regclass
    ) then
      execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', trig_name, tbl);
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = tbl and policyname = tbl || '_select') then
      execute format('create policy %I on public.%I for select to anon, authenticated using (char_length(trim(%I)) > 0)', tbl || '_select', tbl, key_col);
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = tbl and policyname = tbl || '_insert') then
      execute format('create policy %I on public.%I for insert to anon, authenticated with check (char_length(trim(%I)) > 0)', tbl || '_insert', tbl, key_col);
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = tbl and policyname = tbl || '_update') then
      execute format('create policy %I on public.%I for update to anon, authenticated using (char_length(trim(%I)) > 0) with check (char_length(trim(%I)) > 0)', tbl || '_update', tbl, key_col, key_col);
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = tbl and policyname = tbl || '_delete') then
      execute format('create policy %I on public.%I for delete to anon, authenticated using (char_length(trim(%I)) > 0)', tbl || '_delete', tbl, key_col);
    end if;
  end loop;
end $$;
