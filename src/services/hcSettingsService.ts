// src/services/hcSettingsService.ts
// Unified persistence service for Committee HC (Pusat) SLA & Global QCC Schedule Settings.
// Supports Supabase (if configured), Google Apps Script backend (if configured), and localStorage fallback
// with instant cross-component and cross-tab reactive synchronization.

import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  gasGetCommitteeSettings,
  gasSaveCommitteeSettings,
  isGasBackendConfigured
} from './gasApi';
import {
  DEFAULT_HC_QCC_SETTINGS,
  DEFAULT_MAIN_EVENTS,
  DEFAULT_STEP_SCHEDULES,
  type HcQccSettings,
  type MainEventMilestone,
  type StepScheduleRule
} from '../types/hcSettings';

export const HC_SETTINGS_STORAGE_KEY = 'aicon_2027_hc_qcc_settings_v1';
const HC_SETTINGS_EVENT = 'aicon:hc-settings-updated';
const SUPABASE_SETTINGS_TABLE = 'hc_qcc_settings';
const SUPABASE_SETTINGS_ROW_ID = 'global_aicon_2027';

export type SettingsPersistenceTarget = 'supabase' | 'gas' | 'local';

export interface SaveHcSettingsResult {
  ok: boolean;
  settings: HcQccSettings;
  persistedTo: SettingsPersistenceTarget;
  warning?: string;
}

/**
 * Safely normalizes any partial/external settings payload against defaults.
 */
export function normalizeHcQccSettings(raw?: Partial<HcQccSettings> | null): HcQccSettings {
  if (!raw || typeof raw !== 'object') {
    return structuredCloneSafe(DEFAULT_HC_QCC_SETTINGS);
  }

  const rawLate = Number(raw.sla?.lateDaysThreshold);
  const rawWarning = Number(raw.sla?.warningDaysThreshold);

  const lateDaysThreshold =
    Number.isFinite(rawLate) && rawLate >= 2 ? Math.round(rawLate) : DEFAULT_HC_QCC_SETTINGS.sla.lateDaysThreshold;
  let warningDaysThreshold =
    Number.isFinite(rawWarning) && rawWarning >= 1
      ? Math.round(rawWarning)
      : DEFAULT_HC_QCC_SETTINGS.sla.warningDaysThreshold;

  if (warningDaysThreshold >= lateDaysThreshold) {
    warningDaysThreshold = Math.max(1, lateDaysThreshold - 1);
  }

  const stepSchedules: StepScheduleRule[] = DEFAULT_STEP_SCHEDULES.map(def => {
    const match = Array.isArray(raw.stepSchedules)
      ? raw.stepSchedules.find(s => Number(s.step) === def.step)
      : undefined;
    return {
      step: def.step,
      title: match?.title?.trim() || def.title,
      startDate: isValidIsoDate(match?.startDate) ? match!.startDate : def.startDate,
      deadlineDate: isValidIsoDate(match?.deadlineDate) ? match!.deadlineDate : def.deadlineDate
    };
  });

  const mainEvents: MainEventMilestone[] = DEFAULT_MAIN_EVENTS.map(def => {
    const match = Array.isArray(raw.mainEvents)
      ? raw.mainEvents.find(m => m.key === def.key)
      : undefined;
    return {
      key: def.key,
      index: def.index,
      label: match?.label?.trim() || def.label,
      subtitle: match?.subtitle?.trim() || def.subtitle,
      startDate: isValidIsoDate(match?.startDate) ? match!.startDate : def.startDate,
      endDate: isValidIsoDate(match?.endDate) ? match!.endDate : def.endDate,
      note: match?.note ?? def.note
    };
  });

  return {
    conventionYear:
      Number.isFinite(Number(raw.conventionYear)) && Number(raw.conventionYear) >= 2024
        ? Number(raw.conventionYear)
        : DEFAULT_HC_QCC_SETTINGS.conventionYear,
    sla: {
      lateDaysThreshold,
      warningDaysThreshold
    },
    mainEvents,
    stepSchedules,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : DEFAULT_HC_QCC_SETTINGS.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' && raw.updatedBy ? raw.updatedBy : DEFAULT_HC_QCC_SETTINGS.updatedBy
  };
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function structuredCloneSafe<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function readLocalHcSettings(): HcQccSettings {
  try {
    const raw = localStorage.getItem(HC_SETTINGS_STORAGE_KEY);
    if (!raw) return structuredCloneSafe(DEFAULT_HC_QCC_SETTINGS);
    return normalizeHcQccSettings(JSON.parse(raw) as Partial<HcQccSettings>);
  } catch {
    return structuredCloneSafe(DEFAULT_HC_QCC_SETTINGS);
  }
}

function writeLocalHcSettings(settings: HcQccSettings): void {
  try {
    localStorage.setItem(HC_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode issues
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<HcQccSettings>(HC_SETTINGS_EVENT, { detail: settings }));
  }
}

/**
 * Loads HC settings from the active persistent backend (Supabase -> GAS -> localStorage fallback).
 */
export async function loadHcQccSettings(): Promise<{
  settings: HcQccSettings;
  source: SettingsPersistenceTarget;
}> {
  // 1. Try Supabase if configured
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from(SUPABASE_SETTINGS_TABLE)
        .select('payload')
        .eq('id', SUPABASE_SETTINGS_ROW_ID)
        .maybeSingle();

      if (!error && data && data.payload) {
        const normalized = normalizeHcQccSettings(data.payload as Partial<HcQccSettings>);
        writeLocalHcSettings(normalized);
        return { settings: normalized, source: 'supabase' };
      }
    } catch {
      // Fall through to GAS / localStorage
    }
  }

  // 2. Try Google Apps Script backend if configured
  if (isGasBackendConfigured()) {
    try {
      const res = await gasGetCommitteeSettings();
      if (res.ok && res.data?.settings) {
        const normalized = normalizeHcQccSettings(res.data.settings);
        writeLocalHcSettings(normalized);
        return { settings: normalized, source: 'gas' };
      }
    } catch {
      // Fall through to localStorage
    }
  }

  // 3. Fallback to localStorage / default
  return {
    settings: readLocalHcSettings(),
    source: 'local'
  };
}

/**
 * Saves HC settings persistently (Supabase / GAS when configured + localStorage cache & reactive event).
 */
export async function saveHcQccSettings(
  nextSettings: HcQccSettings,
  actorName: string
): Promise<SaveHcSettingsResult> {
  const normalized = normalizeHcQccSettings({
    ...nextSettings,
    updatedAt: new Date().toISOString(),
    updatedBy: actorName || 'Committee HC'
  });

  // Always cache locally and notify listeners immediately
  writeLocalHcSettings(normalized);

  // 1. Persist to Supabase if configured
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from(SUPABASE_SETTINGS_TABLE).upsert(
        {
          id: SUPABASE_SETTINGS_ROW_ID,
          payload: normalized,
          updated_at: normalized.updatedAt,
          updated_by: normalized.updatedBy
        },
        { onConflict: 'id' }
      );
      if (!error) {
        return { ok: true, settings: normalized, persistedTo: 'supabase' };
      }
    } catch {
      // Fall through to GAS / local fallback
    }
  }

  // 2. Persist to Google Apps Script backend if configured
  if (isGasBackendConfigured()) {
    try {
      const res = await gasSaveCommitteeSettings({
        settings: normalized,
        actorName: normalized.updatedBy
      });
      if (res.ok) {
        return { ok: true, settings: normalized, persistedTo: 'gas' };
      }
      return {
        ok: true,
        settings: normalized,
        persistedTo: 'local',
        warning:
          'Pengaturan aktif tersimpan di browser lokal. Pastikan Google Apps Script sudah di-redeploy versi terbaru agar tersimpan di server.'
      };
    } catch {
      return {
        ok: true,
        settings: normalized,
        persistedTo: 'local',
        warning: 'Pengaturan tersimpan di penyimpanan lokal karena koneksi server sedang tidak tersedia.'
      };
    }
  }

  return {
    ok: true,
    settings: normalized,
    persistedTo: 'local'
  };
}

/**
 * Subscribes to HC settings updates across components and browser tabs.
 */
export function subscribeHcQccSettings(
  callback: (settings: HcQccSettings) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleCustom = (ev: Event) => {
    const customEv = ev as CustomEvent<HcQccSettings>;
    if (customEv.detail) {
      callback(normalizeHcQccSettings(customEv.detail));
    }
  };

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === HC_SETTINGS_STORAGE_KEY && ev.newValue) {
      try {
        callback(normalizeHcQccSettings(JSON.parse(ev.newValue) as Partial<HcQccSettings>));
      } catch {
        // ignore invalid json
      }
    }
  };

  window.addEventListener(HC_SETTINGS_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(HC_SETTINGS_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}
