// src/services/hcSettingsService.ts
// Unified persistence service for Committee HC (Pusat) Jadwal Pendampingan (Periode 1 & 2),
// Global QCC Event Schedules, and PIC Unit Weekly WhatsApp Notification Contacts.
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
  DEFAULT_PENDAMPINGAN_SCHEDULES,
  DEFAULT_STEP_SCHEDULES,
  DEFAULT_UNIT_PIC_CONTACTS,
  DEFAULT_WEEKLY_WA_CONFIG,
  type AwardingSchedule,
  type HcQccSettings,
  type MainEventMilestone,
  type PendampinganWindow,
  type PeriodPendampinganSchedule,
  type ScheduleDateRange,
  type StepScheduleRule,
  type UnitPicWaContact,
  type WeeklyWaConfig
} from '../types/hcSettings';

export const HC_SETTINGS_STORAGE_KEY = 'aicon_2027_hc_qcc_settings_v2';
const LEGACY_STORAGE_KEY = 'aicon_2027_hc_qcc_settings_v1';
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

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function structuredCloneSafe<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function normalizeWindow(
  raw: Partial<PendampinganWindow> | undefined,
  def: PendampinganWindow
): PendampinganWindow {
  const startDate = isValidIsoDate(raw?.startDate) ? raw!.startDate.trim() : def.startDate;
  const endDate = isValidIsoDate(raw?.endDate) ? raw!.endDate.trim() : def.endDate;
  return {
    startDate,
    endDate: endDate >= startDate ? endDate : def.endDate >= startDate ? def.endDate : startDate,
    requiredApprovedStep: def.requiredApprovedStep
  };
}

function normalizeDateRange(
  raw: Partial<ScheduleDateRange> | undefined,
  def: ScheduleDateRange
): ScheduleDateRange {
  const startDate = isValidIsoDate(raw?.startDate) ? raw!.startDate.trim() : def.startDate;
  const endDate = isValidIsoDate(raw?.endDate) ? raw!.endDate.trim() : def.endDate;
  const note =
    typeof raw?.note === 'string' && raw.note.trim() ? raw.note.trim() : def.note;
  return {
    startDate,
    endDate: endDate >= startDate ? endDate : def.endDate >= startDate ? def.endDate : startDate,
    ...(note ? { note } : {})
  };
}

function normalizeAwardingSchedule(
  raw: Partial<AwardingSchedule> | undefined,
  def: AwardingSchedule
): AwardingSchedule {
  const mode = raw?.mode === 'TBA' ? 'TBA' : raw?.mode === 'SCHEDULED' ? 'SCHEDULED' : def.mode;
  const rawStart = isValidIsoDate(raw?.startDate) ? raw!.startDate.trim() : '';
  const rawEnd = isValidIsoDate(raw?.endDate) ? raw!.endDate.trim() : '';

  const startDate = mode === 'TBA' ? rawStart : rawStart || def.startDate;
  const endDate =
    mode === 'TBA'
      ? rawEnd
      : rawEnd && rawEnd >= startDate
        ? rawEnd
        : startDate || def.endDate;

  const timeLabel =
    typeof raw?.timeLabel === 'string' ? raw.timeLabel.trim() : def.timeLabel || '';
  const location =
    typeof raw?.location === 'string' ? raw.location.trim() : def.location || '';
  const note = typeof raw?.note === 'string' ? raw.note.trim() : def.note || '';
  const isCombinedPeriods =
    typeof raw?.isCombinedPeriods === 'boolean'
      ? raw.isCombinedPeriods
      : Boolean(def.isCombinedPeriods);

  return {
    mode,
    startDate,
    endDate,
    timeLabel,
    location,
    note,
    isCombinedPeriods
  };
}

function normalizePeriodSchedule(
  raw:
    | (Partial<PeriodPendampinganSchedule> & {
        finalKonvensi?: Partial<ScheduleDateRange>;
        presentasiFinal?: Partial<ScheduleDateRange>;
      })
    | undefined,
  def: PeriodPendampinganSchedule
): PeriodPendampinganSchedule {
  // Backward-compatible migration: map legacy `finalKonvensi` or `presentasiFinal` -> `final`
  const rawFinal = raw?.final || raw?.presentasiFinal || raw?.finalKonvensi;
  return {
    periode: def.periode,
    registrasi: normalizeDateRange(raw?.registrasi, def.registrasi),
    risalah8Step: normalizeDateRange(raw?.risalah8Step, def.risalah8Step),
    pendampingan1: normalizeWindow(raw?.pendampingan1, def.pendampingan1),
    pendampingan2: normalizeWindow(raw?.pendampingan2, def.pendampingan2),
    penyisihan: normalizeDateRange(raw?.penyisihan, def.penyisihan),
    final: normalizeDateRange(rawFinal, def.final),
    penganugerahan: normalizeAwardingSchedule(raw?.penganugerahan, def.penganugerahan)
  };
}

function normalizeContacts(raw: unknown): UnitPicWaContact[] {
  const map = new Map<string, UnitPicWaContact>();
  // Seed defaults first so known PIC test contacts (e.g. Joko / SSF SPIN ON) are always populated
  // when missing or previously saved with an empty phone number.
  DEFAULT_UNIT_PIC_CONTACTS.forEach(def => {
    map.set(def.unit.toUpperCase(), { ...def });
  });

  if (Array.isArray(raw)) {
    raw.forEach(item => {
      if (!item || typeof item !== 'object') return;
      const obj = item as Partial<UnitPicWaContact>;
      const unit = String(obj.unit || '').trim();
      if (!unit) return;
      const key = unit.toUpperCase();
      const existing = map.get(key);
      const savedName = String(obj.picName || '').trim();
      const savedPhone = String(obj.phone || '').trim();
      map.set(key, {
        unit,
        picName: savedName || existing?.picName || '',
        phone: savedPhone || existing?.phone || ''
      });
    });
  }
  return Array.from(map.values()).sort((a, b) => a.unit.localeCompare(b.unit));
}

function normalizeWeeklyWa(raw: Partial<WeeklyWaConfig> | undefined): WeeklyWaConfig {
  const rawHour = Number(raw?.sendHourWib);
  const rawSender = typeof raw?.senderPhone === 'string' ? raw.senderPhone.trim() : '';
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_WEEKLY_WA_CONFIG.enabled,
    dayOfWeek: 'MONDAY',
    sendHourWib:
      Number.isFinite(rawHour) && rawHour >= 0 && rawHour <= 23
        ? Math.round(rawHour)
        : DEFAULT_WEEKLY_WA_CONFIG.sendHourWib,
    senderPhone: rawSender || DEFAULT_WEEKLY_WA_CONFIG.senderPhone
  };
}

/**
 * Safely normalizes any partial/external settings payload against defaults.
 */
export function normalizeHcQccSettings(raw?: Partial<HcQccSettings> | null): HcQccSettings {
  if (!raw || typeof raw !== 'object') {
    return structuredCloneSafe(DEFAULT_HC_QCC_SETTINGS);
  }

  const pendampinganSchedules = {
    periode1: normalizePeriodSchedule(
      raw.pendampinganSchedules?.periode1,
      DEFAULT_PENDAMPINGAN_SCHEDULES.periode1
    ),
    periode2: normalizePeriodSchedule(
      raw.pendampinganSchedules?.periode2,
      DEFAULT_PENDAMPINGAN_SCHEDULES.periode2
    )
  };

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
    pendampinganSchedules,
    unitPicContacts: normalizeContacts(raw.unitPicContacts),
    weeklyWa: normalizeWeeklyWa(raw.weeklyWa),
    sla: raw.sla
      ? {
          lateDaysThreshold: Number(raw.sla.lateDaysThreshold) || 30,
          warningDaysThreshold: Number(raw.sla.warningDaysThreshold) || 21
        }
      : structuredCloneSafe(DEFAULT_HC_QCC_SETTINGS.sla),
    mainEvents,
    stepSchedules,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt
        ? raw.updatedAt
        : DEFAULT_HC_QCC_SETTINGS.updatedAt,
    updatedBy:
      typeof raw.updatedBy === 'string' && raw.updatedBy
        ? raw.updatedBy
        : DEFAULT_HC_QCC_SETTINGS.updatedBy
  };
}

export function readLocalHcSettings(): HcQccSettings {
  try {
    const raw =
      localStorage.getItem(HC_SETTINGS_STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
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

  writeLocalHcSettings(normalized);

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
          'Pengaturan jadwal tersimpan di browser lokal. Pastikan Google Apps Script sudah di-redeploy versi terbaru agar tersimpan di server.'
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
