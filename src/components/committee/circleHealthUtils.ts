// src/components/committee/circleHealthUtils.ts
// Shared dynamic Circle progress status evaluation utilities used by both
// Committee HC (Pusat) and Committee Unit Usaha.
//
// Policy (3 Progress Statuses — Strictly Based on Facilitator Approved Steps & Pendampingan Schedule):
//   1. SELESAI   (Hijau) : Step 1–8 sudah Approved oleh Fasilitator (approvedSteps >= 8)
//   2. TERLAMBAT (Merah) : Melewati endDate Pendampingan 1 saat approvedSteps < 4,
//                          ATAU melewati endDate Pendampingan 2 saat approvedSteps < 8
//   3. ON_TRACK  (Ungu)  : Selain itu (termasuk selama masih di dalam rentang startDate..endDate
//                          Jadwal Pendampingan sesuai Periodenya)

import { resolvePicUnit } from '../../utils/committeeUnits';
import {
  evaluateFacilitatorEightStepWorkflow,
  normalizeGasReviews
} from '../../utils/risalahDocumentVersioning';
import {
  computeStepProgressMetrics,
  type RisalahStepProgressItem
} from '../common/RisalahStepProgress';
import type { GasEvidenceFile, GasReviewRecord, GasReviewerCircleItem } from '../../services/gasApi';
import {
  DEFAULT_HC_QCC_SETTINGS,
  type HcQccSettings,
  type PeriodPendampinganSchedule,
  type UnitPicWaContact
} from '../../types/hcSettings';

export type CircleHealthStatus = 'SELESAI' | 'ON_TRACK' | 'TERLAMBAT';

export type BottleneckCode = 'SELESAI' | 'ON_TRACK' | 'TERLAMBAT';

export interface CircleHealthEvaluation {
  status: CircleHealthStatus;
  label: string;
  reason: string;
  badgeCls: string;
  /** Number of Facilitator-Approved steps (0..8). Primary progress metric. */
  approvedSteps: number;
  /** Number of steps with at least one uploaded file (0..8). */
  uploadedSteps: number;
  /** Alias for approvedSteps (0..8) for existing table displays. */
  stepsDone: number;
  highestStep: number;
  progressPct: number;
  daysSinceRegister: number;
  periode: 'Periode 1' | 'Periode 2';
  activePhaseLabel: string;
  overdueDeadline?: string;
}

export interface CircleBottleneckInfo {
  code: BottleneckCode;
  label: string;
  badgeCls: string;
  targetRole: string;
  targetPerson: string;
  reason: string;
  highestStep: number;
  urgent: boolean;
  priorityRank: number;
}

export const STEP_TITLES: Record<number, string> = {
  1: 'Menentukan Tema',
  2: 'Analisa Kondisi yang Ada',
  3: 'Menetapkan Target',
  4: 'Analisa Sebab Akibat',
  5: 'Rencana Penanggulangan',
  6: 'Penanggulangan',
  7: 'Evaluasi Hasil',
  8: 'Standarisasi dan Rencana Berikutnya'
};

export const MONTH_OPTIONS_ID: { value: number; short: string; label: string }[] = [
  { value: 0, short: 'Jan', label: 'Januari' },
  { value: 1, short: 'Feb', label: 'Februari' },
  { value: 2, short: 'Mar', label: 'Maret' },
  { value: 3, short: 'Apr', label: 'April' },
  { value: 4, short: 'Mei', label: 'Mei' },
  { value: 5, short: 'Jun', label: 'Juni' },
  { value: 6, short: 'Jul', label: 'Juli' },
  { value: 7, short: 'Agu', label: 'Agustus' },
  { value: 8, short: 'Sep', label: 'September' },
  { value: 9, short: 'Okt', label: 'Oktober' },
  { value: 10, short: 'Nov', label: 'November' },
  { value: 11, short: 'Des', label: 'Desember' }
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeCirclePeriode(raw?: string | null): 'Periode 1' | 'Periode 2' {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean.includes('2')) return 'Periode 2';
  return 'Periode 1';
}

export function getPendampinganScheduleForPeriode(
  periodeRaw: string | null | undefined,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS
): PeriodPendampinganSchedule {
  const p = normalizeCirclePeriode(periodeRaw);
  const schedules = settings.pendampinganSchedules || DEFAULT_HC_QCC_SETTINGS.pendampinganSchedules;
  return p === 'Periode 2' ? schedules.periode2 : schedules.periode1;
}

export function getLatestReviewByType(
  reviews: GasReviewRecord[],
  type: string
): GasReviewRecord | null {
  const list = reviews.filter(r => String(r.recordType) === type);
  return list.length > 0 ? list[list.length - 1] : null;
}

export function countUploadedSteps(files: GasEvidenceFile[]): number {
  const set = new Set<number>();
  files.forEach(f => {
    const s = Number(f.step || 1);
    if (s >= 1 && s <= 8) set.add(s);
  });
  return set.size;
}

export function getHighestUploadedStep(files: GasEvidenceFile[]): number {
  return files.reduce((max, f) => {
    const s = Number(f.step || 0);
    return s >= 1 && s <= 8 ? Math.max(max, s) : max;
  }, 0);
}

/**
 * Calculates elapsed whole days between registration date and reference date (defaults to today).
 */
export function getDaysSinceRegistration(
  createdAt?: string | null,
  referenceDate: Date = new Date()
): number {
  if (!createdAt) return 0;
  const reg = new Date(createdAt);
  if (Number.isNaN(reg.getTime())) return 0;
  const diffMs = referenceDate.getTime() - reg.getTime();
  return Math.max(0, Math.floor(diffMs / MS_PER_DAY));
}

/**
 * Resolves the canonical PIC Unit for a circle item using the official committeeUnits rules.
 */
export function getCirclePicUnit(item: GasReviewerCircleItem): string {
  const memberWithLoc = item.members.find(m => m.employee?.lokasi);
  const rawLokasi =
    item.lokasi || item.leaderEmployee?.lokasi || memberWithLoc?.employee?.lokasi || '';
  const rawSubDiv =
    String(item.participation.subDivisi || '').trim() ||
    item.leaderEmployee?.subDivisi ||
    memberWithLoc?.employee?.subDivisi ||
    '';
  if (item.picUnit && item.picUnit.trim()) {
    return resolvePicUnit(rawLokasi, item.picUnit);
  }
  return resolvePicUnit(rawLokasi, rawSubDiv);
}

/**
 * Evaluates a Circle's progress status (SELESAI | ON_TRACK | TERLAMBAT) strictly based on
 * Facilitator Approved steps and the active Periode's Pendampingan 1 / 2 schedule.
 */
export function evaluateCircleHealth(
  circle: GasReviewerCircleItem,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS,
  referenceDate: Date = new Date()
): CircleHealthEvaluation {
  const normalizedReviews = normalizeGasReviews(circle.reviews);
  const workflow = evaluateFacilitatorEightStepWorkflow(circle.files, normalizedReviews);
  const approvedSteps = workflow.approvedCount;
  const uploadedSteps = workflow.uploadedCount;
  const highestStep = getHighestUploadedStep(circle.files);
  const progressPct = Math.round((approvedSteps / 8) * 100);
  const daysSinceRegister = getDaysSinceRegistration(circle.participation.createdAt, referenceDate);

  const periode = normalizeCirclePeriode(circle.participation.periode);
  const sched = getPendampinganScheduleForPeriode(periode, settings);
  const todayIso = toLocalIsoDate(referenceDate);

  // 1. SELESAI — Step 1–8 sudah Approved oleh Fasilitator
  if (approvedSteps >= 8) {
    return {
      status: 'SELESAI',
      label: 'Selesai',
      reason: '8/8 Step Approved',
      badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
      approvedSteps,
      uploadedSteps,
      stepsDone: approvedSteps,
      highestStep,
      progressPct: 100,
      daysSinceRegister,
      periode,
      activePhaseLabel: 'Selesai (8/8 Approved)'
    };
  }

  // 2. TERLAMBAT — Melewati endDate Pendampingan 2 dan Step 1–8 belum Approved
  if (sched.pendampingan2.endDate && todayIso > sched.pendampingan2.endDate && approvedSteps < 8) {
    return {
      status: 'TERLAMBAT',
      label: 'Terlambat',
      reason: `${periode} · Melewati tenggat Pendampingan 2 (${formatIsoDateId(sched.pendampingan2.endDate)})`,
      badgeCls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]',
      approvedSteps,
      uploadedSteps,
      stepsDone: approvedSteps,
      highestStep,
      progressPct,
      daysSinceRegister,
      periode,
      activePhaseLabel: 'Pendampingan 2 (Step 5–8)',
      overdueDeadline: sched.pendampingan2.endDate
    };
  }

  // 3. TERLAMBAT — Melewati endDate Pendampingan 1 dan Step 1–4 belum Approved
  if (sched.pendampingan1.endDate && todayIso > sched.pendampingan1.endDate && approvedSteps < 4) {
    return {
      status: 'TERLAMBAT',
      label: 'Terlambat',
      reason: `${periode} · Melewati tenggat Pendampingan 1 (${formatIsoDateId(sched.pendampingan1.endDate)})`,
      badgeCls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]',
      approvedSteps,
      uploadedSteps,
      stepsDone: approvedSteps,
      highestStep,
      progressPct,
      daysSinceRegister,
      periode,
      activePhaseLabel: 'Pendampingan 1 (Step 1–4)',
      overdueDeadline: sched.pendampingan1.endDate
    };
  }

  // 4. ON_TRACK — Masih berada dalam rentang jadwal Pendampingan yang berlaku
  const activePhaseLabel =
    approvedSteps < 4 ? 'Pendampingan 1 (Step 1–4)' : 'Pendampingan 2 (Step 5–8)';
  const activeDeadline =
    approvedSteps < 4 ? sched.pendampingan1.endDate : sched.pendampingan2.endDate;

  return {
    status: 'ON_TRACK',
    label: 'On Track',
    reason: `${periode} · ${activePhaseLabel} s.d. ${formatIsoDateId(activeDeadline)}`,
    badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
    approvedSteps,
    uploadedSteps,
    stepsDone: approvedSteps,
    highestStep,
    progressPct,
    daysSinceRegister,
    periode,
    activePhaseLabel
  };
}

/**
 * Simplified 3-status Bottleneck mapping aligned with policy:
 * SELESAI (Hijau) | ON_TRACK (Ungu) | TERLAMBAT (Merah).
 */
export function evaluateCircleBottleneck(
  circle: GasReviewerCircleItem,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS,
  referenceDate: Date = new Date()
): CircleBottleneckInfo {
  const health = evaluateCircleHealth(circle, settings, referenceDate);
  const unitName = getCirclePicUnit(circle) || 'Unit QCC';

  if (health.status === 'SELESAI') {
    return {
      code: 'SELESAI',
      label: 'Selesai',
      badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
      targetRole: 'PIC Komite Unit',
      targetPerson: unitName,
      reason: '8/8 Step Approved',
      highestStep: health.highestStep,
      urgent: false,
      priorityRank: 3
    };
  }

  if (health.status === 'TERLAMBAT') {
    return {
      code: 'TERLAMBAT',
      label: 'Terlambat',
      badgeCls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]',
      targetRole: 'PIC Komite Unit',
      targetPerson: unitName,
      reason: health.reason,
      highestStep: health.highestStep,
      urgent: true,
      priorityRank: 1
    };
  }

  return {
    code: 'ON_TRACK',
    label: 'On Track',
    badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
    targetRole: 'PIC Komite Unit',
    targetPerson: unitName,
    reason: health.reason,
    highestStep: health.highestStep,
    urgent: false,
    priorityRank: 2
  };
}

/**
 * Returns the bucket key for Step monitoring:
 * '0' = Belum Mulai (0/8), '1'..'8' = Current Step 1..8, 'SELESAI' = 8/8 Approved
 */
export type StepBucketKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | 'SELESAI';

export function getCircleStepBucket(
  circle: GasReviewerCircleItem,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS,
  referenceDate: Date = new Date()
): StepBucketKey {
  const health = evaluateCircleHealth(circle, settings, referenceDate);
  if (health.status === 'SELESAI') return 'SELESAI';
  if (health.uploadedSteps === 0 && health.approvedSteps === 0) return '0';
  const clamped = Math.min(8, Math.max(1, health.highestStep || health.approvedSteps));
  return String(clamped) as StepBucketKey;
}

/**
 * Extracts registration or latest activity date for monthly monitoring.
 */
export function getCircleRelevantDate(
  circle: GasReviewerCircleItem,
  mode: 'registration' | 'activity'
): Date | null {
  if (mode === 'registration') {
    const d = new Date(circle.participation.createdAt);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const candidates: number[] = [];
  const pushDate = (iso?: string | null) => {
    if (!iso) return;
    const t = new Date(iso).getTime();
    if (!Number.isNaN(t)) candidates.push(t);
  };
  circle.files.forEach(f => pushDate(f.uploadedAt));
  circle.reviews.forEach(r => pushDate(r.timestamp));
  pushDate(circle.participation.updatedAt);
  pushDate(circle.participation.createdAt);

  if (candidates.length === 0) return null;
  return new Date(Math.max(...candidates));
}

export function getCircleSearchTheme(circle: GasReviewerCircleItem): string {
  return String(circle.theme || circle.projectTitle || '').trim();
}

/**
 * Normalizes an Indonesian phone number to E.164 digits without '+' (e.g. 0812... -> 62812...).
 */
export function normalizeWaPhoneId(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

export function findUnitPicWaContact(
  unitName: string,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS
): UnitPicWaContact | null {
  const key = String(unitName || '').trim().toUpperCase();
  if (!key) return null;
  return (
    (settings.unitPicContacts || []).find(
      c => String(c.unit || '').trim().toUpperCase() === key
    ) || null
  );
}

/**
 * Builds an official `https://wa.me/...` link (with or without pre-filled phone number).
 */
export function buildWaMeUrl(phone: string | null | undefined, message: string): string {
  const cleanPhone = normalizeWaPhoneId(phone);
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Builds the weekly executive WhatsApp digest addressed to a PIC Komite Unit Usaha.
 */
export function buildUnitWeeklyWaDigestText(
  unitName: string,
  picName: string,
  unitCircles: GasReviewerCircleItem[],
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS
): string {
  let selesai = 0;
  let onTrack = 0;
  const terlambatList: { name: string; periode: string; approved: number }[] = [];

  unitCircles.forEach(c => {
    const h = evaluateCircleHealth(c, settings);
    if (h.status === 'SELESAI') {
      selesai += 1;
    } else if (h.status === 'TERLAMBAT') {
      terlambatList.push({
        name: c.participation.circleNameSnapshot,
        periode: h.periode,
        approved: h.approvedSteps
      });
    } else {
      onTrack += 1;
    }
  });

  const dateLabel = formatIsoDateId(new Date().toISOString());
  const lines = [
    `*LAPORAN MINGGUAN QCC — AICON ${settings.conventionYear}*`,
    `Tanggal: ${dateLabel}`,
    `Unit Usaha: *${unitName}*`,
    `Yth. PIC Komite Unit: *${picName || unitName}*`,
    ``,
    `Ringkasan Progres Unit:`,
    `• Total Circle: *${unitCircles.length}*`,
    `• Selesai (8/8 Approved): *${selesai}*`,
    `• On Track: *${onTrack}*`,
    `• Terlambat (Bottleneck): *${terlambatList.length}*`
  ];

  if (terlambatList.length > 0) {
    lines.push(``);
    lines.push(`*Daftar Circle Terlambat:*`);
    terlambatList.slice(0, 20).forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.name} (${item.periode} — ${item.approved}/8 Approved)`);
    });
    if (terlambatList.length > 20) {
      lines.push(`...dan ${terlambatList.length - 20} Circle lainnya.`);
    }
    lines.push(``);
    lines.push(`Mohon koordinasi & tindak lanjut bersama tim Circle/Fasilitator terkait.`);
  } else {
    lines.push(``);
    lines.push(`Seluruh Circle unit *${unitName}* berada dalam jalur jadwal yang baik.`);
  }

  lines.push(``);
  lines.push(`Salam Inovasi,`);
  lines.push(`Committee HC — AICON ${settings.conventionYear}`);

  return lines.join('\n');
}

/**
 * Builds a concise WhatsApp notification template for a single Circle (sent to PIC Komite Unit).
 */
export function buildWaReminderText(
  circle: GasReviewerCircleItem,
  unitLabel: string,
  committeeName: string,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS
): string {
  const h = evaluateCircleHealth(circle, settings);
  const p = circle.participation;

  return [
    `*[Notifikasi Monitoring QCC — AICON ${settings.conventionYear}]*`,
    ``,
    `Unit Usaha: *${unitLabel}*`,
    `• Circle: *${p.circleNameSnapshot}* (${p.circleId})`,
    `• Departemen: ${p.departemen || '-'}`,
    `• Periode: ${h.periode}`,
    `• Progres Approved: *${h.approvedSteps}/8 Step (${h.progressPct}%)*`,
    `• Status Progres: *${h.label}*`,
    ``,
    h.status === 'TERLAMBAT'
      ? `Circle telah melewati tenggat ${h.activePhaseLabel}. Mohon koordinasi dan tindak lanjut bersama tim Circle/Fasilitator terkait.`
      : h.status === 'SELESAI'
      ? 'Seluruh 8-Step Risalah Circle telah selesai (Approved).'
      : `Circle masih dalam jadwal ${h.activePhaseLabel}.`,
    ``,
    `Salam Inovasi,`,
    `Komite QCC (${committeeName})`
  ].join('\n');
}

/**
 * Builds a consolidated WhatsApp message from Business Unit Committee to a Facilitator,
 * covering ALL Circles held by that Facilitator (combining urgent tasks + reminders in 1 message).
 */
export function buildFacilitatorWaReminderText(
  targetCircle: GasReviewerCircleItem,
  unitCircles: GasReviewerCircleItem[],
  unitLabel: string,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS
): string {
  const targetFacId = String(targetCircle.participation.facilitatorEmployeeId || '')
    .trim()
    .toUpperCase();
  const targetFacName = String(
    targetCircle.facilitatorEmployee?.namaLengkap ||
      targetCircle.facilitatorEmployee?.namaPanggilan ||
      targetCircle.participation.facilitatorEmployeeId ||
      'Fasilitator'
  ).trim();
  const targetFacNameLower = targetFacName.toLowerCase();

  const matchedCircles = unitCircles.filter(c => {
    const cId = String(c.participation.facilitatorEmployeeId || '').trim().toUpperCase();
    if (targetFacId && cId) return cId === targetFacId;
    const cName = String(
      c.facilitatorEmployee?.namaLengkap ||
        c.facilitatorEmployee?.namaPanggilan ||
        c.participation.facilitatorEmployeeId ||
        ''
    )
      .trim()
      .toLowerCase();
    return Boolean(targetFacNameLower && cName && cName === targetFacNameLower);
  });

  const scopedForFac = matchedCircles.length > 0 ? matchedCircles : [targetCircle];

  const evaluated = scopedForFac.map(c => {
    const h = evaluateCircleHealth(c, settings);
    const wf = evaluateFacilitatorEightStepWorkflow(c.files, normalizeGasReviews(c.reviews));
    const stepItems: RisalahStepProgressItem[] = wf.steps.map(s => ({
      step: s.step,
      title: STEP_TITLES[s.step],
      rawStatus: s.activeVersion ? s.activeVersion.reviewStatus : 'BELUM_SUBMIT'
    }));
    const metrics = computeStepProgressMetrics(stepItems);
    const firstMissingStep =
      metrics.normalizedSteps.find(st => st.visualKey === 'BELUM_SUBMIT')?.step ?? null;

    let actionDetail = '8/8 Step Approved';
    let hasPendingReview = false;
    if (!metrics.isAllApproved) {
      if (metrics.firstAwaitingStep) {
        actionDetail = `Step ${metrics.firstAwaitingStep} menunggu review`;
        hasPendingReview = true;
      } else if (metrics.firstRevisionStep) {
        actionDetail = `Step ${metrics.firstRevisionStep} dalam revisi`;
      } else if (firstMissingStep) {
        actionDetail = `Belum submit Step ${firstMissingStep}`;
      }
    }

    return {
      circle: c,
      name: c.participation.circleNameSnapshot,
      health: h,
      isDone: metrics.isAllApproved,
      hasPendingReview,
      actionDetail
    };
  });

  const actionable = evaluated
    .filter(item => !item.isDone)
    .sort((a, b) => {
      const aLate = a.health.status === 'TERLAMBAT' ? 0 : 1;
      const bLate = b.health.status === 'TERLAMBAT' ? 0 : 1;
      if (aLate !== bLate) return aLate - bLate;
      return a.health.approvedSteps - b.health.approvedSteps;
    });
  const completed = evaluated.filter(item => item.isDone);

  const lines: string[] = [
    `*[Monitoring QCC – AICON ${settings.conventionYear}]*`,
    `Unit Usaha: *${unitLabel}*`,
    `Yth. Fasilitator: *${targetFacName}*`,
    ``
  ];

  if (actionable.length > 0) {
    const lateCount = actionable.filter(i => i.health.status === 'TERLAMBAT').length;
    const onTrackCount = actionable.length - lateCount;
    const hasMixedStatus = lateCount > 0 && onTrackCount > 0;

    lines.push(
      hasMixedStatus
        ? `Terdapat ${actionable.length} Circle yang memerlukan tindak lanjut (${lateCount} Terlambat, ${onTrackCount} On Track):`
        : `Terdapat ${actionable.length} Circle yang memerlukan tindak lanjut:`
    );
    lines.push(``);

    actionable.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. *${item.name}* – ${item.actionDetail} *(${item.health.label})*.`
      );
    });

    if (completed.length > 0) {
      lines.push(``);
      lines.push(
        `Circle selesai (8/8 Approved): ${completed.map(c => `*${c.name}*`).join(', ')}.`
      );
    }

    const anyReviewPending = actionable.some(i => i.hasPendingReview);
    lines.push(``);
    lines.push(
      anyReviewPending
        ? `Segera review risalah yang menunggu serta hubungi dan ingatkan Circle terkait.`
        : `Segera hubungi dan ingatkan Circle terkait.`
    );
  } else {
    lines.push(
      `Seluruh ${evaluated.length} Circle bimbingan Anda (${evaluated
        .map(c => `*${c.name}*`)
        .join(', ')}) telah selesai 8/8 Step Approved.`
    );
  }

  return lines.join('\n');
}

/**
 * Sanitizes a single Meta WhatsApp Cloud API template body parameter.
 * Meta rejects newlines, tabs, or >4 consecutive spaces (error #132018).
 */
export function sanitizeMetaTemplateParam(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned) return '-';
  return cleaned.length > 900 ? `${cleaned.slice(0, 897)}...` : cleaned;
}

/**
 * Builds the 6 single-line body parameters matching `aicon_laporan_mingguan_qcc` template:
 * {{1}} picName, {{2}} unitName, {{3}} dateLabel, {{4}} summary, {{5}} lateList, {{6}} year
 */
export function buildUnitWeeklyMetaTemplateParams(
  unitName: string,
  picName: string,
  unitCircles: GasReviewerCircleItem[],
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS
): string[] {
  let selesai = 0;
  let onTrack = 0;
  const terlambatList: { name: string; periode: string; approved: number }[] = [];

  unitCircles.forEach(c => {
    const h = evaluateCircleHealth(c, settings);
    if (h.status === 'SELESAI') {
      selesai += 1;
    } else if (h.status === 'TERLAMBAT') {
      terlambatList.push({
        name: c.participation.circleNameSnapshot,
        periode: h.periode,
        approved: h.approvedSteps
      });
    } else {
      onTrack += 1;
    }
  });

  const dateLabel = formatIsoDateId(new Date().toISOString());
  const summarySingleLine = `Total: ${unitCircles.length} | Selesai: ${selesai} | On Track: ${onTrack} | Terlambat: ${terlambatList.length}`;
  const lateSingleLine =
    terlambatList.length > 0
      ? terlambatList
          .slice(0, 10)
          .map((t, i) => `${i + 1}. ${t.name} (${t.periode}, ${t.approved}/8)`)
          .join('; ') + (terlambatList.length > 10 ? `; +${terlambatList.length - 10} lainnya` : '')
      : 'Tidak ada Circle terlambat';

  return [
    picName || unitName,
    unitName,
    dateLabel,
    summarySingleLine,
    lateSingleLine,
    String(settings.conventionYear)
  ].map(sanitizeMetaTemplateParam);
}

/**
 * Builds the 6 single-line parameters matching `aicon_laporan_mingguan_qcc` for a single Circle alert.
 */
export function buildCircleMetaTemplateParams(
  circle: GasReviewerCircleItem,
  unitLabel: string,
  settings: HcQccSettings = DEFAULT_HC_QCC_SETTINGS,
  picName?: string
): string[] {
  const h = evaluateCircleHealth(circle, settings);
  const dateLabel = formatIsoDateId(new Date().toISOString());
  const summary = `1 Circle Prioritas (${h.label})`;
  const detail = `${circle.participation.circleNameSnapshot} (${h.periode}, ${h.approvedSteps}/8 Approved)`;

  return [
    picName || unitLabel,
    unitLabel,
    dateLabel,
    summary,
    detail,
    String(settings.conventionYear)
  ].map(sanitizeMetaTemplateParam);
}

export function exportCirclesToCsv(
  circles: GasReviewerCircleItem[],
  settings: HcQccSettings,
  scopeLabel: string
): void {
  const headers = [
    'No',
    'ID Circle',
    'Nama Circle',
    'Periode',
    'Tema Improvement',
    'Unit Usaha (PIC)',
    'Lokasi',
    'Divisi',
    'Sub Divisi',
    'Departemen',
    'Circle Leader',
    'Facilitator',
    'Tanggal Daftar',
    'Jumlah Anggota',
    'Step Approved',
    'Step Disubmit',
    'Progres Approved (%)',
    'Tahap Jadwal',
    'Status Progres',
    'Keterangan Status'
  ];

  const lines = [headers.join(',')];
  circles.forEach((c, idx) => {
    const h = evaluateCircleHealth(c, settings);
    const regDate = c.participation.createdAt ? c.participation.createdAt.slice(0, 10) : '-';

    const row = [
      idx + 1,
      c.participation.circleId,
      c.participation.circleNameSnapshot,
      h.periode,
      getCircleSearchTheme(c) || '-',
      getCirclePicUnit(c) || '-',
      c.lokasi || c.leaderEmployee?.lokasi || '-',
      c.participation.divisi,
      c.participation.subDivisi,
      c.participation.departemen,
      c.leaderEmployee?.namaLengkap || c.participation.leaderEmployeeId || '-',
      c.facilitatorEmployee?.namaLengkap || c.participation.facilitatorEmployeeId || '-',
      regDate,
      c.members.length,
      `${h.approvedSteps}/8`,
      `${h.uploadedSteps}/8`,
      `${h.progressPct}%`,
      h.activePhaseLabel,
      h.label,
      h.reason
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`);
    lines.push(row.join(','));
  });

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slug = scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'all';
  a.download = `monitoring-qcc-${slug}-aicon-2027.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function formatIsoDateId(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}
