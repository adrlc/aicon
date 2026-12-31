// src/types/hcSettings.ts
// Centralized configuration schema for Committee HC (Pusat) Jadwal Pendampingan (Periode 1 & 2),
// global QCC event milestones, and Weekly WhatsApp Digest contacts for PIC Komite Unit Usaha.

export interface StepScheduleRule {
  step: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  title: string;
  startDate: string; // ISO YYYY-MM-DD
  deadlineDate: string; // ISO YYYY-MM-DD
}

export type MainEventMilestoneKey =
  | 'registration'
  | 'risalah_8_step'
  | 'pendampingan'
  | 'penyisihan'
  | 'final';

export interface MainEventMilestone {
  key: MainEventMilestoneKey;
  index: number;
  label: string;
  subtitle: string;
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  note?: string;
}

export interface PendampinganWindow {
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  /** Minimum approved steps required by endDate (Pendampingan 1 = 4, Pendampingan 2 = 8). */
  requiredApprovedStep: 4 | 8;
}

export interface ScheduleDateRange {
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  note?: string;
}

export type AwardingScheduleMode = 'SCHEDULED' | 'TBA';

export interface AwardingSchedule {
  mode: AwardingScheduleMode;
  startDate: string; // ISO YYYY-MM-DD (boleh kosong saat mode === 'TBA')
  endDate: string; // ISO YYYY-MM-DD (boleh sama dengan startDate untuk acara 1 hari, kosong saat TBA)
  timeLabel?: string; // mis. '08.00 – 12.20 WIB'
  location?: string; // mis. 'Puncak Konvensi AICON 2027'
  note?: string;
  /** True bila acara Penganugerahan adalah puncak gabungan Periode 1 & Periode 2. */
  isCombinedPeriods?: boolean;
}

export interface PeriodPendampinganSchedule {
  periode: 'Periode 1' | 'Periode 2';
  registrasi: ScheduleDateRange;
  risalah8Step: ScheduleDateRange;
  pendampingan1: PendampinganWindow;
  pendampingan2: PendampinganWindow;
  /** Jadwal Penyisihan (Masa Penjurian): sejak tanggal mulai, Submit Circle & Approve/Revisi Fasilitator dikunci. */
  penyisihan: ScheduleDateRange;
  /** Jadwal Presentasi Final (Penjurian Final Makalah) — key `final` dipertahankan demi backward-compatibility. */
  final: ScheduleDateRange;
  /** Jadwal Penganugerahan (Awarding) — terpisah dari Presentasi Final dan mendukung mode TBA / Di Lain Waktu. */
  penganugerahan: AwardingSchedule;
}

export type TimelineStageKey =
  | 'registrasi'
  | 'risalah_8_step'
  | 'pendampingan1'
  | 'pendampingan2'
  | 'penyisihan'
  | 'presentasi_final'
  | 'penganugerahan';

export interface JudgingLockStatus {
  locked: boolean;
  stage: 'OPEN' | 'PENYISIHAN' | 'FINAL' | 'PENGANUGERAHAN';
  periode: 'Periode 1' | 'Periode 2';
  penyisihan: ScheduleDateRange;
  final: ScheduleDateRange;
  penganugerahan: AwardingSchedule;
  reason: string;
}

function toLocalIsoDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type TimelinePhaseStatus = 'PAST' | 'ACTIVE' | 'UPCOMING';

/**
 * Evaluates whether a timeline stage is PAST (completed), ACTIVE (currently ongoing), or UPCOMING
 * by comparing today's local YYYY-MM-DD date against the stage's start/end dates.
 */
export function resolveStageTimeStatus(
  startDate?: string | null,
  endDate?: string | null,
  now: Date = new Date()
): TimelinePhaseStatus {
  if (!isIsoYmd(startDate)) return 'UPCOMING';
  const todayIso = toLocalIsoDateYmd(now);
  const effectiveEnd = isIsoYmd(endDate) ? endDate.trim() : startDate.trim();
  if (todayIso > effectiveEnd) return 'PAST';
  if (todayIso >= startDate.trim() && todayIso <= effectiveEnd) return 'ACTIVE';
  return 'UPCOMING';
}

export const TIMELINE_STATUS_STYLES: Record<
  TimelinePhaseStatus,
  {
    circleCls: string;
    pillCls: string;
    titleCls: string;
  }
> = {
  PAST: {
    circleCls: 'bg-slate-200 text-slate-500 border border-slate-300/60',
    pillCls: 'bg-slate-50 border border-slate-200 text-slate-500',
    titleCls: 'text-slate-500 font-medium'
  },
  ACTIVE: {
    circleCls: 'bg-[#5B3E82] text-white shadow-sm ring-2 ring-[#5B3E82]/20 font-bold',
    pillCls: 'bg-[#F3EFF8] border border-[#D6C9E8] text-[#4B2E72] font-semibold',
    titleCls: 'text-[#4B2E72] font-bold'
  },
  UPCOMING: {
    circleCls: 'bg-[#FAF9FC] border border-[#DDD4E8] text-[#716285] font-medium',
    pillCls: 'bg-[#FAF8FC] border border-[#E6DFEE] text-[#716285]',
    titleCls: 'text-[#716285] font-medium'
  }
};

export function isIsoYmd(value?: string | null): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

/**
 * Single source of truth for active 5-stage Timeline phase.
 * Safely handles TBA / empty dates on Penganugerahan without producing Invalid Date.
 */
export function getActiveTimelineStage(
  sched: PeriodPendampinganSchedule,
  now: Date = new Date()
): TimelineStageKey {
  const todayIso = toLocalIsoDateYmd(now);
  const awarding = sched.penganugerahan;
  if (
    awarding &&
    awarding.mode === 'SCHEDULED' &&
    isIsoYmd(awarding.startDate) &&
    todayIso >= awarding.startDate
  ) {
    return 'penganugerahan';
  }
  if (sched.final && isIsoYmd(sched.final.startDate) && todayIso >= sched.final.startDate) {
    return 'presentasi_final';
  }
  if (
    sched.penyisihan &&
    isIsoYmd(sched.penyisihan.startDate) &&
    todayIso >= sched.penyisihan.startDate
  ) {
    return 'penyisihan';
  }
  if (
    sched.pendampingan1 &&
    isIsoYmd(sched.pendampingan1.endDate) &&
    todayIso > sched.pendampingan1.endDate
  ) {
    return 'pendampingan2';
  }
  return 'pendampingan1';
}

/**
 * Evaluates whether Submit (Circle) & Approve/Revisi (Facilitator) are locked
 * because the Circle's period has entered Masa Penyisihan (Penjurian), Presentasi Final, or Penganugerahan.
 */
export function getJudgingLockStatus(
  periodeRaw: string | undefined | null,
  settings: HcQccSettings,
  now: Date = new Date()
): JudgingLockStatus {
  const norm = String(periodeRaw || 'Periode 1').trim().toLowerCase();
  const isP2 = norm === 'periode 2' || norm === '2' || norm.includes('2');
  const sched = isP2
    ? settings.pendampinganSchedules.periode2
    : settings.pendampinganSchedules.periode1;
  const penyisihan = sched.penyisihan || (isP2
    ? DEFAULT_PENDAMPINGAN_SCHEDULES.periode2.penyisihan
    : DEFAULT_PENDAMPINGAN_SCHEDULES.periode1.penyisihan);
  const finalStage = sched.final || (isP2
    ? DEFAULT_PENDAMPINGAN_SCHEDULES.periode2.final
    : DEFAULT_PENDAMPINGAN_SCHEDULES.periode1.final);
  const penganugerahan = sched.penganugerahan || (isP2
    ? DEFAULT_PENDAMPINGAN_SCHEDULES.periode2.penganugerahan
    : DEFAULT_PENDAMPINGAN_SCHEDULES.periode1.penganugerahan);

  const todayIso = toLocalIsoDateYmd(now);
  if (isIsoYmd(penyisihan.startDate) && todayIso >= penyisihan.startDate) {
    const isAwarding =
      penganugerahan.mode === 'SCHEDULED' &&
      isIsoYmd(penganugerahan.startDate) &&
      todayIso >= penganugerahan.startDate;
    const isFinal = isIsoYmd(finalStage.startDate) && todayIso >= finalStage.startDate;
    return {
      locked: true,
      stage: isAwarding ? 'PENGANUGERAHAN' : isFinal ? 'FINAL' : 'PENYISIHAN',
      periode: sched.periode,
      penyisihan,
      final: finalStage,
      penganugerahan,
      reason: isAwarding
        ? `Masa Penganugerahan (${sched.periode}) telah dimulai (${penganugerahan.startDate}). Submit risalah Circle dan Approve/Revisi Fasilitator tetap dikunci.`
        : isFinal
          ? `Masa Presentasi Final (${sched.periode}) telah dimulai (${finalStage.startDate}). Submit risalah Circle dan Approve/Revisi Fasilitator dikunci karena sudah masuk masa penjurian.`
          : `Masa Penyisihan (${sched.periode}) telah dimulai (${penyisihan.startDate} – ${penyisihan.endDate}). Submit risalah Circle dan Approve/Revisi Fasilitator dikunci karena sudah masuk masa penjurian.`
    };
  }

  return {
    locked: false,
    stage: 'OPEN',
    periode: sched.periode,
    penyisihan,
    final: finalStage,
    penganugerahan,
    reason: ''
  };
}

export interface UnitPicWaContact {
  unit: string;
  picName: string;
  phone: string;
}

export interface WeeklyWaConfig {
  enabled: boolean;
  /** Locked monthly schedule: 1st of every month at 08:00 WIB. */
  schedule?: 'monthly_day_1_0800';
  /** @deprecated Legacy field kept optional for backward compatibility with older payloads. */
  dayOfWeek?: 'MONDAY';
  sendHourWib: number;
  /** Active WA Gateway provider selected in HC Settings. */
  provider?: 'meta_cloud' | 'fonnte' | 'wablas' | 'webhook';
  /** Active WA Gateway endpoint URL. */
  endpointUrl?: string;
  /** WhatsApp number of the HC sender PIC (used for reference and gateway sender info). */
  senderPhone?: string;
}

/**
 * Legacy optional SLA interface retained strictly for backward compatibility
 * with any previously persisted settings JSON in GAS/Supabase/localStorage.
 */
export interface HcSlaRules {
  lateDaysThreshold: number;
  warningDaysThreshold: number;
}

export interface HcQccSettings {
  conventionYear: number;
  pendampinganSchedules: {
    periode1: PeriodPendampinganSchedule;
    periode2: PeriodPendampinganSchedule;
  };
  unitPicContacts: UnitPicWaContact[];
  weeklyWa: WeeklyWaConfig;
  /** @deprecated Replaced by pendampinganSchedules. Kept optional for legacy payloads. */
  sla?: HcSlaRules;
  mainEvents: MainEventMilestone[];
  stepSchedules: StepScheduleRule[];
  updatedAt: string;
  updatedBy: string;
}

export const DEFAULT_PENDAMPINGAN_SCHEDULES: HcQccSettings['pendampinganSchedules'] = {
  periode1: {
    periode: 'Periode 1',
    registrasi: {
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      note: 'Pendaftaran tim, Leader, Fasilitator, dan verifikasi anggota Circle Periode 1.'
    },
    risalah8Step: {
      startDate: '2026-12-01',
      endDate: '2027-03-31',
      note: 'Penyusunan dan unggah dokumen PDCA Step 1 sampai Step 8 (serta Abstrak untuk Full Version).'
    },
    pendampingan1: {
      startDate: '2026-12-01',
      endDate: '2027-01-31',
      requiredApprovedStep: 4
    },
    pendampingan2: {
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      requiredApprovedStep: 8
    },
    penyisihan: {
      startDate: '2027-04-01',
      endDate: '2027-04-15'
    },
    final: {
      startDate: '2027-04-20',
      endDate: '2027-04-25',
      note: 'Penjurian final makalah & presentasi QCC. Penganugerahan pemenang tidak langsung dilakukan pada sesi ini, melainkan pada acara puncak terpisah.'
    },
    penganugerahan: {
      mode: 'SCHEDULED',
      startDate: '2027-09-10',
      endDate: '2027-09-10',
      timeLabel: '08.00 – 12.20 WIB',
      location: 'Puncak Konvensi AICON 2027',
      note: 'Penganugerahan gabungan Periode 1 & Periode 2 — penyerahan piala/trofi, sertifikat/piagam, dan hadiah uang pembinaan untuk para pemenang.',
      isCombinedPeriods: true
    }
  },
  periode2: {
    periode: 'Periode 2',
    registrasi: {
      startDate: '2027-06-01',
      endDate: '2027-06-30',
      note: 'Pendaftaran tim, Leader, Fasilitator, dan verifikasi anggota Circle Periode 2.'
    },
    risalah8Step: {
      startDate: '2027-07-01',
      endDate: '2027-12-31',
      note: 'Penyusunan dan unggah dokumen PDCA Step 1 sampai Step 8 (serta Abstrak untuk Full Version).'
    },
    pendampingan1: {
      startDate: '2027-07-01',
      endDate: '2027-09-30',
      requiredApprovedStep: 4
    },
    pendampingan2: {
      startDate: '2027-10-01',
      endDate: '2027-12-31',
      requiredApprovedStep: 8
    },
    penyisihan: {
      startDate: '2028-01-05',
      endDate: '2028-01-20'
    },
    final: {
      startDate: '2028-01-25',
      endDate: '2028-01-30',
      note: 'Penjurian final makalah & presentasi QCC. Penganugerahan pemenang dilaksanakan di lain waktu pada acara puncak terpisah.'
    },
    penganugerahan: {
      mode: 'SCHEDULED',
      startDate: '2027-09-10',
      endDate: '2027-09-10',
      timeLabel: '08.00 – 12.20 WIB',
      location: 'Puncak Konvensi AICON 2027',
      note: 'Penganugerahan gabungan Periode 1 & Periode 2 — penyerahan piala/trofi, sertifikat/piagam, dan hadiah uang pembinaan untuk para pemenang.',
      isCombinedPeriods: true
    }
  }
};

export const DEFAULT_UNIT_PIC_CONTACTS: UnitPicWaContact[] = [
  { unit: 'SSF SPIN ON', picName: 'Joko Supriyanto', phone: '085157521311' },
  { unit: 'SSF ELEMENT', picName: 'Rangga S', phone: '' },
  { unit: 'SSF P5', picName: 'Yosse Reymond', phone: '' },
  { unit: 'PJM', picName: 'Dwiki P', phone: '' },
  { unit: 'SSO', picName: 'Agustinus Haryanto', phone: '' },
  { unit: 'SS HEP', picName: 'Agung N. (Proc. Eng)', phone: '' },
  { unit: 'HPK / HPSC', picName: 'Setyo Kusnandi', phone: '' },
  { unit: 'HPME', picName: 'Fuad Hasbullah', phone: '' },
  { unit: 'DB', picName: 'Risnan Prayogi', phone: '' },
  { unit: 'RUP', picName: 'Paulus Rob Sugandi', phone: '' },
  { unit: 'PHI', picName: 'Dita Cahyani', phone: '' },
  { unit: 'PTC', picName: 'Rosmeli', phone: '' },
  { unit: 'MD', picName: 'Yuni', phone: '' },
  { unit: 'HC & GA', picName: 'Ellya Mahardika', phone: '' }
];

export const DEFAULT_WEEKLY_WA_CONFIG: WeeklyWaConfig = {
  enabled: true,
  schedule: 'monthly_day_1_0800',
  sendHourWib: 8,
  provider: 'fonnte',
  endpointUrl: 'https://api.fonnte.com/send',
  senderPhone: '+62 851-7849-5411'
};

export const DEFAULT_STEP_SCHEDULES: StepScheduleRule[] = [
  { step: 1, title: 'Menentukan Tema', startDate: '2026-07-01', deadlineDate: '2026-07-31' },
  { step: 2, title: 'Analisa Kondisi yang Ada', startDate: '2026-08-01', deadlineDate: '2026-08-31' },
  { step: 3, title: 'Menetapkan Target', startDate: '2026-09-01', deadlineDate: '2026-09-30' },
  { step: 4, title: 'Analisa Sebab Akibat', startDate: '2026-10-01', deadlineDate: '2026-10-31' },
  { step: 5, title: 'Rencana Penanggulangan', startDate: '2026-11-01', deadlineDate: '2026-11-25' },
  { step: 6, title: 'Penanggulangan', startDate: '2026-11-26', deadlineDate: '2026-12-20' },
  { step: 7, title: 'Evaluasi Hasil', startDate: '2026-12-21', deadlineDate: '2027-01-15' },
  {
    step: 8,
    title: 'Standarisasi dan Rencana Berikutnya',
    startDate: '2027-01-16',
    deadlineDate: '2027-02-10'
  }
];

export const DEFAULT_MAIN_EVENTS: MainEventMilestone[] = [
  {
    key: 'registration',
    index: 1,
    label: 'Registrasi Circle',
    subtitle: 'Pendaftaran & Verifikasi',
    startDate: '2026-06-01',
    endDate: '2026-07-31',
    note: 'Pendaftaran tim, Leader, Fasilitator, dan verifikasi anggota Circle.'
  },
  {
    key: 'risalah_8_step',
    index: 2,
    label: 'Risalah 8-Step',
    subtitle: 'Penyusunan Risalah',
    startDate: '2026-07-01',
    endDate: '2027-02-10',
    note: 'Penyusunan dan unggah dokumen PDCA Step 1 sampai Step 8.'
  },
  {
    key: 'pendampingan',
    index: 3,
    label: 'Pendampingan',
    subtitle: 'Review & Bimbingan',
    startDate: '2026-12-01',
    endDate: '2027-03-31',
    note: 'Sesi Pendampingan 1 (Step 1–4 Approved) dan Pendampingan 2 (Step 5–8 Approved).'
  },
  {
    key: 'penyisihan',
    index: 4,
    label: 'Penyisihan',
    subtitle: 'Seleksi Babak Awal',
    startDate: '2027-03-10',
    endDate: '2027-03-25',
    note: 'Penilaian kelayakan risalah dan presentasi seleksi babak awal.'
  },
  {
    key: 'final',
    index: 5,
    label: 'Final',
    subtitle: 'Evaluasi & Pengumuman',
    startDate: '2027-04-15',
    endDate: '2027-04-16',
    note: 'Konvensi puncak presentasi final dan penganugerahan AICON 2027.'
  }
];

export const DEFAULT_HC_QCC_SETTINGS: HcQccSettings = {
  conventionYear: 2027,
  pendampinganSchedules: DEFAULT_PENDAMPINGAN_SCHEDULES,
  unitPicContacts: DEFAULT_UNIT_PIC_CONTACTS,
  weeklyWa: DEFAULT_WEEKLY_WA_CONFIG,
  sla: {
    lateDaysThreshold: 30,
    warningDaysThreshold: 21
  },
  mainEvents: DEFAULT_MAIN_EVENTS,
  stepSchedules: DEFAULT_STEP_SCHEDULES,
  updatedAt: '2026-12-01T08:00:00+07:00',
  updatedBy: 'Committee HC (Default)'
};

export interface RegistrationPeriodWindowInfo {
  periode: 'Periode 1' | 'Periode 2';
  periodCode: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
}

export interface ActiveRegistrationPeriodResult {
  status: 'OPEN' | 'CLOSED';
  todayIso: string;
  seasonYear: number;
  activePeriod: RegistrationPeriodWindowInfo | null;
  nextOpening: RegistrationPeriodWindowInfo | null;
  periode1Window: RegistrationPeriodWindowInfo;
  periode2Window: RegistrationPeriodWindowInfo;
}

/**
 * Returns today's date in YYYY-MM-DD using WIB (Asia/Jakarta) timezone.
 */
export function toWibIsoDateYmd(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local calendar date
  }
  return toLocalIsoDateYmd(date);
}

/**
 * Single source of truth for determining whether Circle registration is OPEN or CLOSED
 * and which single period (Periode 1 or Periode 2) is currently active based on Committee HC schedule.
 * Inclusive comparison: today >= mulaiRegistrasi && today <= akhirRegistrasi (WIB).
 */
export function resolveActiveRegistrationPeriod(
  settings: HcQccSettings,
  today: Date | string = new Date()
): ActiveRegistrationPeriodResult {
  const todayIso =
    typeof today === 'string' && isIsoYmd(today) ? today.trim() : toWibIsoDateYmd(today instanceof Date ? today : new Date());
  const year = Number(settings.conventionYear) || 2027;
  const p1Reg =
    settings.pendampinganSchedules?.periode1?.registrasi ||
    DEFAULT_PENDAMPINGAN_SCHEDULES.periode1.registrasi;
  const p2Reg =
    settings.pendampinganSchedules?.periode2?.registrasi ||
    DEFAULT_PENDAMPINGAN_SCHEDULES.periode2.registrasi;

  const periode1Window: RegistrationPeriodWindowInfo = {
    periode: 'Periode 1',
    periodCode: `QCC-${year}-P1`,
    periodLabel: `QCC ${year} · Periode 1`,
    startDate: p1Reg.startDate,
    endDate: p1Reg.endDate
  };

  const periode2Window: RegistrationPeriodWindowInfo = {
    periode: 'Periode 2',
    periodCode: `QCC-${year}-P2`,
    periodLabel: `QCC ${year} · Periode 2`,
    startDate: p2Reg.startDate,
    endDate: p2Reg.endDate
  };

  const isInWindow = (w: RegistrationPeriodWindowInfo): boolean =>
    isIsoYmd(w.startDate) &&
    isIsoYmd(w.endDate) &&
    todayIso >= w.startDate &&
    todayIso <= w.endDate;

  // Priority: if P1 and P2 overlap, prioritize the earlier period (Periode 1) so exactly 1 period is active.
  if (isInWindow(periode1Window)) {
    return {
      status: 'OPEN',
      todayIso,
      seasonYear: year,
      activePeriod: periode1Window,
      nextOpening: null,
      periode1Window,
      periode2Window
    };
  }

  if (isInWindow(periode2Window)) {
    return {
      status: 'OPEN',
      todayIso,
      seasonYear: year,
      activePeriod: periode2Window,
      nextOpening: null,
      periode1Window,
      periode2Window
    };
  }

  const upcoming = [periode1Window, periode2Window]
    .filter((w) => isIsoYmd(w.startDate) && w.startDate > todayIso)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  return {
    status: 'CLOSED',
    todayIso,
    seasonYear: year,
    activePeriod: null,
    nextOpening: upcoming[0] || null,
    periode1Window,
    periode2Window
  };
}

/**
 * Preserves original Circle name spaces & capitalization, trimming leading/trailing spaces
 * and collapsing repeated internal whitespace to a single space.
 * NEVER converts spaces to underscores or forces lowercase.
 */
export function sanitizeCircleDisplayName(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

/**
 * Normalized comparison key for case-insensitive duplicate checks, login, and password recovery.
 * Treats spaces and legacy underscores identically so legacy accounts (e.g. "circle_asoy")
 * remain compatible alongside clean display names ("Circle Asoy").
 */
export function normalizeCircleMatchKey(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[_\s]+/g, ' ')
    .toLowerCase();
}
