// src/types/hcSettings.ts
// Centralized configuration schema for Committee HC (Pusat) SLA rules and global QCC schedules.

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

export interface HcSlaRules {
  /** Default: 30 days. Circle is marked Terlambat if (today - createdAt) > lateDaysThreshold AND stepsDone === 0 */
  lateDaysThreshold: number;
  /** Default: 21 days. Circle is marked Perlu Perhatian if (today - createdAt) >= warningDaysThreshold AND stepsDone === 0 (or has active revision) */
  warningDaysThreshold: number;
}

export interface HcQccSettings {
  conventionYear: number;
  sla: HcSlaRules;
  mainEvents: MainEventMilestone[];
  stepSchedules: StepScheduleRule[];
  updatedAt: string;
  updatedBy: string;
}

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
    startDate: '2027-02-15',
    endDate: '2027-03-05',
    note: 'Sesi pendampingan dan review kesiapan dokumen oleh Komite QCC HC.'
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
  sla: {
    lateDaysThreshold: 30,
    warningDaysThreshold: 21
  },
  mainEvents: DEFAULT_MAIN_EVENTS,
  stepSchedules: DEFAULT_STEP_SCHEDULES,
  updatedAt: '2026-07-01T08:00:00+07:00',
  updatedBy: 'Committee HC (Default)'
};
