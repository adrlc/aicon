// src/components/committee/circleHealthUtils.ts
// Shared dynamic Circle health status & bottleneck evaluation utilities used by both
// Committee HC (Pusat) and Committee Unit Usaha.
//
// Sequential priority evaluation (strictly mutually exclusive — zero double counting):
//   0. SELESAI         : stepsDone >= 8 AND no active revision
//   1. TERLAMBAT       : (today - registrationDate) > lateDaysThreshold AND stepsDone === 0
//   2. PERLU_PERHATIAN : hasActiveRevision OR ((today - registrationDate) >= warningDaysThreshold AND stepsDone === 0)
//   3. ON_TRACK        : otherwise (uploaded risalah without active revision, OR age < warningDaysThreshold)

import { resolvePicUnit } from '../../utils/committeeUnits';
import type { GasEvidenceFile, GasReviewRecord, GasReviewerCircleItem } from '../../services/gasApi';
import { DEFAULT_HC_QCC_SETTINGS, type HcSlaRules } from '../../types/hcSettings';

export type CircleHealthStatus = 'SELESAI' | 'ON_TRACK' | 'PERLU_PERHATIAN' | 'TERLAMBAT';

export type BottleneckCode =
  | 'SELESAI'
  | 'REVISI_AKTIF'
  | 'MANDEK_PESERTA'
  | 'MENDEKATI_TENGGAT'
  | 'MENUNGGU_FASILITATOR'
  | 'PERSIAPAN_AWAL';

export interface CircleHealthEvaluation {
  status: CircleHealthStatus;
  label: string;
  reason: string;
  badgeCls: string;
  stepsDone: number;
  highestStep: number;
  progressPct: number;
  daysSinceRegister: number;
  hasActiveRevision: boolean;
  isSlaWarning: boolean;
  isSlaLate: boolean;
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
 * Evaluates a Circle's health status dynamically based on active Committee HC SLA rules.
 */
export function evaluateCircleHealth(
  circle: GasReviewerCircleItem,
  sla: HcSlaRules = DEFAULT_HC_QCC_SETTINGS.sla,
  referenceDate: Date = new Date()
): CircleHealthEvaluation {
  const stepsDone = countUploadedSteps(circle.files);
  const highestStep = getHighestUploadedStep(circle.files);
  const progressPct = Math.round((stepsDone / 8) * 100);
  const daysSinceRegister = getDaysSinceRegistration(circle.participation.createdAt, referenceDate);

  const latestFac = getLatestReviewByType(circle.reviews, 'FACILITATOR_REVIEW');
  const latestCom = getLatestReviewByType(circle.reviews, 'COMMITTEE_REVIEW');
  const hasActiveRevision =
    latestFac?.decision === 'PERLU_REVISI' || latestCom?.decision === 'PERLU_REVISI';

  // Priority 0: Completed all 8 steps without active revision
  if (stepsDone >= 8 && !hasActiveRevision) {
    return {
      status: 'SELESAI',
      label: 'Selesai',
      reason: '8/8 Step terunggah dan lulus review',
      badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
      stepsDone,
      highestStep,
      progressPct,
      daysSinceRegister,
      hasActiveRevision: false,
      isSlaWarning: false,
      isSlaLate: false
    };
  }

  // Priority 1: TERLAMBAT — (today - createdAt) > lateDaysThreshold AND stepsDone === 0
  if (daysSinceRegister > sla.lateDaysThreshold && stepsDone === 0) {
    return {
      status: 'TERLAMBAT',
      label: 'Terlambat',
      reason: `Belum upload risalah selama ${daysSinceRegister} hari (> ${sla.lateDaysThreshold} hari)`,
      badgeCls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]',
      stepsDone,
      highestStep,
      progressPct,
      daysSinceRegister,
      hasActiveRevision,
      isSlaWarning: false,
      isSlaLate: true
    };
  }

  // Priority 2: PERLU_PERHATIAN — Active revision OR ((today - createdAt) >= warningDaysThreshold AND stepsDone === 0)
  const isSlaWarning = daysSinceRegister >= sla.warningDaysThreshold && stepsDone === 0;
  if (hasActiveRevision || isSlaWarning) {
    const reason = hasActiveRevision
      ? 'Memiliki catatan revisi aktif dari Fasilitator/Komite'
      : `Mendekati tenggat (${daysSinceRegister} hari sejak daftar, belum upload risalah)`;
    return {
      status: 'PERLU_PERHATIAN',
      label: 'Perlu Perhatian',
      reason,
      badgeCls: 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]',
      stepsDone,
      highestStep,
      progressPct,
      daysSinceRegister,
      hasActiveRevision,
      isSlaWarning,
      isSlaLate: false
    };
  }

  // Priority 3: ON_TRACK — Uploaded risalah without active revision, OR age < warningDaysThreshold
  const onTrackReason =
    stepsDone > 0
      ? `Berprogres di Step ${highestStep} (${stepsDone}/8) tanpa revisi aktif`
      : `Terdaftar ${daysSinceRegister} hari lalu (di bawah batas peringatan ${sla.warningDaysThreshold} hari)`;

  return {
    status: 'ON_TRACK',
    label: 'On Track',
    reason: onTrackReason,
    badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
    stepsDone,
    highestStep,
    progressPct,
    daysSinceRegister,
    hasActiveRevision: false,
    isSlaWarning: false,
    isSlaLate: false
  };
}

/**
 * Evaluates where a Circle's progress is currently held (Bottleneck), aligned with dynamic SLA rules.
 */
export function evaluateCircleBottleneck(
  circle: GasReviewerCircleItem,
  sla: HcSlaRules = DEFAULT_HC_QCC_SETTINGS.sla,
  referenceDate: Date = new Date()
): CircleBottleneckInfo {
  const health = evaluateCircleHealth(circle, sla, referenceDate);
  const highestStep = health.highestStep;
  const leaderName =
    circle.leaderEmployee?.namaLengkap || circle.participation.leaderEmployeeId || 'Circle Leader';
  const facName =
    circle.facilitatorEmployee?.namaLengkap ||
    circle.participation.facilitatorEmployeeId ||
    'Fasilitator QCC';

  const latestAny = circle.reviews.length > 0 ? circle.reviews[circle.reviews.length - 1] : null;

  if (health.status === 'SELESAI') {
    return {
      code: 'SELESAI',
      label: 'Selesai / Lulus',
      badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
      targetRole: 'Circle Leader',
      targetPerson: leaderName,
      reason: 'Seluruh 8-Step Risalah telah selesai dan lulus review Fasilitator.',
      highestStep,
      urgent: false,
      priorityRank: 6
    };
  }

  if (health.status === 'TERLAMBAT') {
    return {
      code: 'MANDEK_PESERTA',
      label: 'Terhambat di Peserta',
      badgeCls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]',
      targetRole: 'Circle Leader',
      targetPerson: leaderName,
      reason: `Belum ada dokumen Risalah Step 1 sejak ${health.daysSinceRegister} hari lalu (melewati batas ${sla.lateDaysThreshold} hari).`,
      highestStep,
      urgent: true,
      priorityRank: 1
    };
  }

  if (health.status === 'PERLU_PERHATIAN') {
    if (health.hasActiveRevision) {
      const revNote =
        latestAny?.comment ||
        `Terdapat catatan revisi aktif pada Step ${highestStep || 1} yang perlu ditindaklanjuti.`;
      return {
        code: 'REVISI_AKTIF',
        label: 'Revisi Aktif',
        badgeCls: 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]',
        targetRole: 'Circle Leader',
        targetPerson: leaderName,
        reason: revNote,
        highestStep,
        urgent: true,
        priorityRank: 2
      };
    }

    return {
      code: 'MENDEKATI_TENGGAT',
      label: 'Mendekati Tenggat SLA',
      badgeCls: 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]',
      targetRole: 'Circle Leader',
      targetPerson: leaderName,
      reason: `Usia pendaftaran ${health.daysSinceRegister} hari tanpa unggah Risalah (ambang peringatan ${sla.warningDaysThreshold} hari, batas terlambat ${sla.lateDaysThreshold} hari).`,
      highestStep,
      urgent: true,
      priorityRank: 2
    };
  }

  if (health.stepsDone === 0) {
    return {
      code: 'PERSIAPAN_AWAL',
      label: 'Persiapan Awal',
      badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
      targetRole: 'Circle Leader',
      targetPerson: leaderName,
      reason: `Circle baru terdaftar ${health.daysSinceRegister} hari lalu, sedang menyiapkan dokumen Risalah Step 1.`,
      highestStep: 0,
      urgent: false,
      priorityRank: 4
    };
  }

  return {
    code: 'MENUNGGU_FASILITATOR',
    label: 'Menunggu Fasilitator',
    badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
    targetRole: 'Fasilitator',
    targetPerson: facName,
    reason: `Dokumen Step ${highestStep} (${STEP_TITLES[highestStep] || ''}) telah diunggah, menunggu review Fasilitator.`,
    highestStep,
    urgent: true,
    priorityRank: 3
  };
}

/**
 * Returns the bucket key for Step monitoring:
 * '0' = Belum Mulai (0/8), '1'..'8' = Current Step 1..8, 'SELESAI' = 8/8 & Lulus
 */
export type StepBucketKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | 'SELESAI';

export function getCircleStepBucket(
  circle: GasReviewerCircleItem,
  sla: HcSlaRules = DEFAULT_HC_QCC_SETTINGS.sla,
  referenceDate: Date = new Date()
): StepBucketKey {
  const health = evaluateCircleHealth(circle, sla, referenceDate);
  if (health.status === 'SELESAI') return 'SELESAI';
  if (health.stepsDone === 0) return '0';
  const clamped = Math.min(8, Math.max(1, health.highestStep || health.stepsDone));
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

  // Activity mode: latest among uploaded files, reviews, updatedAt, createdAt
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

export function buildWaReminderText(
  circle: GasReviewerCircleItem,
  unitLabel: string,
  committeeName: string,
  sla: HcSlaRules = DEFAULT_HC_QCC_SETTINGS.sla
): string {
  const h = evaluateCircleHealth(circle, sla);
  const bn = evaluateCircleBottleneck(circle, sla);
  const p = circle.participation;
  const stepInfo =
    bn.highestStep > 0
      ? `Step ${bn.highestStep} – ${STEP_TITLES[bn.highestStep] || ''}`
      : 'Belum unggah Step 1';

  const actionLine =
    bn.code === 'MANDEK_PESERTA'
      ? `Circle telah terdaftar ${h.daysSinceRegister} hari (melewati batas SLA ${sla.lateDaysThreshold} hari). Mohon segera memulai penyusunan dan unggah dokumen Risalah Step 1 melalui portal AICON 2027.`
      : bn.code === 'MENDEKATI_TENGGAT'
      ? `Usia pendaftaran Circle telah mencapai ${h.daysSinceRegister} hari (mendekati batas SLA ${sla.lateDaysThreshold} hari). Mohon segera mengunggah Risalah Step 1 di portal AICON 2027.`
      : bn.code === 'REVISI_AKTIF'
      ? `Mohon bantuannya untuk segera menindaklanjuti catatan revisi pada ${stepInfo} dan mengunggah versi perbaikan di portal AICON 2027.`
      : bn.code === 'MENUNGGU_FASILITATOR'
      ? `Mohon kesediaan Bapak/Ibu Fasilitator untuk melakukan review dokumen ${stepInfo} di portal AICON 2027.`
      : bn.code === 'PERSIAPAN_AWAL'
      ? `Circle sedang dalam tahap persiapan awal (${h.daysSinceRegister} hari sejak registrasi). Mohon bersiap mengunggah Risalah Step 1 sebelum tenggat ${sla.warningDaysThreshold} hari.`
      : 'Terima kasih, seluruh 8-Step Risalah Circle telah selesai dan lulus review. Mohon bersiap untuk tahapan selanjutnya.';

  return [
    `*[Pengingat Monitoring QCC — AICON 2027]*`,
    ``,
    `Yth. ${bn.targetPerson} (${bn.targetRole}),`,
    `Berikut pembaruan monitoring Circle pada Unit *${unitLabel}*:`,
    `• Circle: *${p.circleNameSnapshot}* (${p.circleId})`,
    `• Departemen: ${p.departemen || '-'}`,
    `• Progres 8-Step: *${h.stepsDone}/8 Step (${h.progressPct}%)*`,
    `• Tahap Terkini: ${stepInfo}`,
    `• Status Kesehatan: *${h.label}*`,
    `• Posisi / Bottleneck: *${bn.label}*`,
    ``,
    actionLine,
    ``,
    `Terima kasih atas kerja samanya.`,
    `Salam Inovasi,`,
    `Komite QCC (${committeeName}) — PIC ${unitLabel}`
  ].join('\n');
}

export function exportCirclesToCsv(
  circles: GasReviewerCircleItem[],
  sla: HcSlaRules,
  scopeLabel: string
): void {
  const headers = [
    'No',
    'ID Circle',
    'Nama Circle',
    'Tema Improvement',
    'Unit Usaha (PIC)',
    'Lokasi',
    'Divisi',
    'Sub Divisi',
    'Departemen',
    'Circle Leader',
    'Facilitator',
    'Tanggal Daftar',
    'Usia Daftar (Hari)',
    'Jumlah Anggota',
    'Step Terisi',
    'Step Saat Ini',
    'Progres (%)',
    'Posisi / Bottleneck',
    'Status Kesehatan',
    'Keterangan Status'
  ];

  const lines = [headers.join(',')];
  circles.forEach((c, idx) => {
    const h = evaluateCircleHealth(c, sla);
    const bn = evaluateCircleBottleneck(c, sla);
    const stepLabel =
      h.status === 'SELESAI'
        ? 'Selesai (8/8)'
        : h.stepsDone === 0
        ? 'Belum Mulai (0/8)'
        : `Step ${h.highestStep} - ${STEP_TITLES[h.highestStep] || ''}`;
    const regDate = c.participation.createdAt ? c.participation.createdAt.slice(0, 10) : '-';

    const row = [
      idx + 1,
      c.participation.circleId,
      c.participation.circleNameSnapshot,
      getCircleSearchTheme(c) || '-',
      getCirclePicUnit(c) || '-',
      c.lokasi || c.leaderEmployee?.lokasi || '-',
      c.participation.divisi,
      c.participation.subDivisi,
      c.participation.departemen,
      c.leaderEmployee?.namaLengkap || c.participation.leaderEmployeeId || '-',
      c.facilitatorEmployee?.namaLengkap || c.participation.facilitatorEmployeeId || '-',
      regDate,
      h.daysSinceRegister,
      c.members.length,
      `${h.stepsDone}/8`,
      stepLabel,
      `${h.progressPct}%`,
      bn.label,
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
