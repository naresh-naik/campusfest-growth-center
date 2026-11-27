import * as gcImport from '../engine.js';
import type { FunnelResult, GCBaseModel, GCEngine } from '../types/gc';
import type { SeedPayload } from './storage';

export interface DataCheckResult {
  passed: boolean;
  verified_unique_visitors: number;
  registrations: number;
  spend_inr: number;
  message: string;
}

export interface LoadedStartupData {
  engine: GCEngine;
  base: GCBaseModel;
  seed: SeedPayload;
  dataCheck: DataCheckResult;
}

const DATA_PARTS = [
  '/data-part1-core.json',
  '/data-part2-history-checkins.json',
  '/data-part3-interactions.json',
] as const;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

function resolveEngine(): GCEngine {
  const mod = gcImport as unknown as { default?: GCEngine } & Partial<GCEngine>;
  const resolved =
    window.GC ??
    (globalThis as unknown as { GC?: GCEngine }).GC ??
    mod.default ??
    (typeof mod.load === 'function' ? (mod as GCEngine) : undefined);

  if (!resolved) {
    throw new Error('Calculation engine (GC) failed to initialize.');
  }
  if (!window.GC) {
    window.GC = resolved;
  }
  return resolved;
}

export async function loadStartupData(): Promise<LoadedStartupData> {
  const engine = resolveEngine();

  const [part1, part2, part3, seed] = await Promise.all([
    fetchJson<Record<string, unknown>>(DATA_PARTS[0]),
    fetchJson<Record<string, unknown>>(DATA_PARTS[1]),
    fetchJson<Record<string, unknown>>(DATA_PARTS[2]),
    fetchJson<SeedPayload>('/seed.json'),
  ]);

  // Merge the three non-overlapping data parts into one object
  const merged = Object.assign({}, part1, part2, part3);
  const base = engine.load(merged);

  // Sanity check on the loaded base model
  const baselineModel = engine.apply(base, {});
  const baselineFunnel: FunnelResult = engine.funnel(baselineModel);

  const passed =
    baselineFunnel.verified_unique_visitors === 2050 &&
    baselineFunnel.registrations === 2800 &&
    baselineFunnel.spend_inr === 274000;

  const dataCheck: DataCheckResult = {
    passed,
    verified_unique_visitors: baselineFunnel.verified_unique_visitors,
    registrations: baselineFunnel.registrations,
    spend_inr: baselineFunnel.spend_inr,
    message: passed
      ? 'Data check passed: 2,050 verified visitors · 2,800 registrations · ₹2,74,000 spend'
      : `Data check FAILED: expected 2050 / 2800 / ₹274000, got ${baselineFunnel.verified_unique_visitors} / ${baselineFunnel.registrations} / ₹${baselineFunnel.spend_inr}`,
  };

  return { engine, base, seed, dataCheck };
}
