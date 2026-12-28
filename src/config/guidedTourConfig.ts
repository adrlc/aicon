// src/config/guidedTourConfig.ts
// Independent First-Time Guided Tour configurations per AICON 2027 workspace.
// Strictly reflects actual rendered modules, labels, and access rights in each workspace.

import type {
  GuidedTourStepConfig,
  GuidedTourWorkspaceConfig,
  GuidedTourWorkspaceId
} from '../types/guidedTour';

export const MIN_ACTIVE_GUIDED_TOUR_STEPS = 2;

export const GUIDED_TOUR_CONFIGS: Record<GuidedTourWorkspaceId, GuidedTourWorkspaceConfig> = {
  circle: {
    workspace_id: 'circle',
    tour_version: 'v1.0',
    active: true,
    steps: [
      {
        step_id: 'circle-overview',
        order: 1,
        target: '[data-tour="circle-nav-overview"]',
        title: 'Overview Circle',
        description:
          'Pantau ringkasan progres Risalah 8-Step, status review terbaru dari Facilitator, serta jadwal tahapan AICON 2027 di halaman ini.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'circle-profile',
        order: 2,
        target: '[data-tour="circle-nav-profile"]',
        title: 'Circle Profile',
        description:
          'Kelola profil Circle, struktur organisasi, data kepemimpinan, serta penugasan Facilitator yang menjadi acuan resmi konvensi.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'circle-members',
        order: 3,
        target: '[data-tour="circle-nav-members"]',
        title: 'Members',
        description:
          'Lihat dan kelola daftar anggota Circle beserta penugasan peran Circle Leader dan Member pada tim Anda.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'circle-risalah',
        order: 4,
        target: '[data-tour="circle-nav-risalah"]',
        title: 'Risalah 8-Step',
        description:
          'Unggah dokumen Risalah Step 1 hingga Step 8, unduh template dan unggah Abstrak finalisasi, serta lihat Risalah Full Version.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'circle-feedback',
        order: 5,
        target: '[data-tour="circle-nav-feedback"]',
        title: 'Review & Feedback',
        description:
          'Tinjau seluruh catatan revisi, status approval tiap Step dari Facilitator, serta riwayat review dokumen Circle Anda.',
        placement: 'right',
        active: true
      }
    ]
  },

  facilitator: {
    workspace_id: 'facilitator',
    tour_version: 'v1.0',
    active: true,
    steps: [
      {
        step_id: 'facilitator-overview',
        order: 1,
        target: '[data-tour="facilitator-nav-overview"]',
        title: 'Overview Facilitator',
        description:
          'Halaman utama untuk memantau ringkasan seluruh Circle bimbingan, status ketepatan jadwal, dan agenda pendampingan AICON 2027.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'facilitator-data-circle',
        order: 2,
        target: '[data-tour="facilitator-nav-data-circle"]',
        title: 'Data Circle',
        description:
          'Buka daftar seluruh Circle bimbingan Anda untuk memeriksa progres 8-Step, meninjau dokumen Risalah dan Abstrak, serta memberikan Review & Feedback.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'facilitator-status-summary',
        order: 3,
        target: '[data-tour="facilitator-status-summary"]',
        title: 'Status Progres Circle',
        description:
          'Ringkasan jumlah Circle bimbingan yang berada pada status On Track, Terlambat, hingga Selesai. Klik kartu untuk langsung menyaring daftar Circle.',
        placement: 'bottom',
        active: true
      },
      {
        step_id: 'facilitator-priority-section',
        order: 4,
        target: '[data-tour="facilitator-priority-section"]',
        title: 'Prioritas Tindak Lanjut',
        description:
          'Daftar Circle dan Step yang menunggu review Anda agar proses persetujuan atau masukan revisi dapat dilakukan lebih cepat.',
        placement: 'top',
        active: true
      },
      {
        step_id: 'facilitator-program-timeline',
        order: 5,
        target: '[data-tour="facilitator-program-timeline"]',
        title: 'Jadwal Program AICON 2027',
        description:
          'Pantau lini masa resmi program dan tahapan pendampingan AICON 2027 sebagai acuan ketepatan progres setiap Circle bimbingan.',
        placement: 'top',
        active: true
      }
    ]
  },

  business_unit_committee: {
    workspace_id: 'business_unit_committee',
    tour_version: 'v1.0',
    active: true,
    steps: [
      {
        step_id: 'bu-dashboard',
        order: 1,
        target: '[data-tour="bu-nav-dashboard"]',
        title: 'Dashboard Komite Unit',
        description:
          'Tampilan utama monitoring progres seluruh Circle di unit usaha Anda beserta indikator keterlambatan dan tindak lanjut.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'bu-monitoring-circle',
        order: 2,
        target: '[data-tour="bu-nav-monitoring"]',
        title: 'Monitoring Circle',
        description:
          'Akses daftar lengkap Circle binaan unit, saring berdasarkan departemen atau Facilitator, dan periksa dokumen Risalah 8-Step secara read-only.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'bu-status-summary',
        order: 3,
        target: '[data-tour="bu-status-summary"]',
        title: 'Ringkasan Status Progres',
        description:
          'Pantau distribusi Circle unit yang On Track, Terlambat, dan Selesai. Klik masing-masing kartu untuk langsung memfilter daftar Circle.',
        placement: 'bottom',
        active: true
      },
      {
        step_id: 'bu-priority-followup',
        order: 4,
        target: '[data-tour="bu-priority-followup"]',
        title: 'Prioritas Tindak Lanjut',
        description:
          'Identifikasi Circle yang perlu perhatian segera, salin pesan pengingat WhatsApp untuk tim terkait, atau unduh laporan CSV unit.',
        placement: 'top',
        active: true
      },
      {
        step_id: 'bu-monitoring-facilitator',
        order: 5,
        target: '[data-tour="bu-monitoring-facilitator"]',
        title: 'Monitoring Facilitator',
        description:
          'Lihat progres pendampingan masing-masing Facilitator di unit usaha Anda beserta status Circle yang berada di bawah bimbingannya.',
        placement: 'top',
        active: true
      }
    ]
  },

  central_committee_hc: {
    workspace_id: 'central_committee_hc',
    tour_version: 'v1.0',
    active: true,
    steps: [
      {
        step_id: 'hc-dashboard',
        order: 1,
        target: '[data-tour="hc-nav-dashboard"]',
        title: 'Dashboard Committee HC',
        description:
          'Pusat monitoring program AICON 2027 lintas seluruh unit usaha secara terpadu, termasuk ringkasan status dan grafik eksekutif.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'hc-monitoring-circle',
        order: 2,
        target: '[data-tour="hc-nav-monitoring"]',
        title: 'Monitoring Circle Lintas Unit',
        description:
          'Pantau progres Circle di seluruh unit usaha berdasarkan analisis bulanan, distribusi tahapan Step 0/8 hingga 8/8, serta data seluruh Circle.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'hc-schedule-settings',
        order: 3,
        target: '[data-tour="hc-nav-settings"]',
        title: 'Jadwal & Notif WA',
        description:
          'Kelola jadwal pendampingan Periode 1 dan 2, agenda utama AICON 2027, serta daftar kontak dan notifikasi WhatsApp PIC Unit.',
        placement: 'right',
        active: true
      },
      {
        step_id: 'hc-program-switcher',
        order: 4,
        target: '[data-tour="hc-program-switcher"]',
        title: 'Pemilih Program QCC / QCP',
        description:
          'Menampilkan program aktif di bagian atas workspace. Saat ini fokus monitoring berjalan pada QCC (program QCP sementara dikunci oleh manajemen).',
        placement: 'bottom',
        active: true
      },
      {
        step_id: 'hc-priority-followup',
        order: 5,
        target: '[data-tour="hc-priority-followup"]',
        title: 'Prioritas Tindak Lanjut PIC Unit',
        description:
          'Pantau unit usaha yang memiliki Circle terlambat, kirim pengingat WhatsApp ke PIC Unit, atau ekspor rekap monitoring ke CSV.',
        placement: 'top',
        active: true
      }
    ]
  }
};

export function getActiveStepsForConfig(
  config: GuidedTourWorkspaceConfig | null | undefined
): GuidedTourStepConfig[] {
  if (!config || !config.active || !Array.isArray(config.steps)) {
    return [];
  }
  return config.steps
    .filter((step) => Boolean(step && step.active && step.step_id && step.target))
    .sort((a, b) => a.order - b.order);
}

export function validateWorkspaceTourConfig(
  config: GuidedTourWorkspaceConfig | null | undefined
): { valid: boolean; activeSteps: GuidedTourStepConfig[]; reason?: string } {
  if (!config) {
    return { valid: false, activeSteps: [], reason: 'Konfigurasi Guided Tour tidak ditemukan.' };
  }
  if (!config.active) {
    return { valid: false, activeSteps: [], reason: 'Konfigurasi Guided Tour tidak aktif.' };
  }
  const activeSteps = getActiveStepsForConfig(config);
  if (activeSteps.length < MIN_ACTIVE_GUIDED_TOUR_STEPS) {
    return {
      valid: false,
      activeSteps,
      reason: `Konfigurasi Guided Tour (${config.workspace_id}) harus memiliki minimal ${MIN_ACTIVE_GUIDED_TOUR_STEPS} step aktif (ditemukan ${activeSteps.length}).`
    };
  }
  return { valid: true, activeSteps };
}
