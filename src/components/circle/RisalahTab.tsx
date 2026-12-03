import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Award, BarChart3, Calendar, Camera, Check, CheckCircle2, ChevronDown, ChevronRight,
  CircleHelp, Eye, Image as ImageIcon, Info, LayoutPanelLeft, Lightbulb, Maximize2,
  PanelLeftClose, PanelLeftOpen, PencilLine, Plus, Sparkles, Target, Trash2, TrendingDown, TrendingUp, Upload, X
} from 'lucide-react';
import { ProjectData, CircleParticipation } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import { Step3TargetTrendChart, BaselinePeriodItem } from './Step3TargetTrendChart';
import { Slide3TargetPlan } from './Step3SlidePreview';
import { Step4RootCauseWorkspace } from './Step4RootCauseWorkspace';
import { Slide4CauseEffect } from './Step4SlidePreview';
import { Step5ImprovementPlanWorkspace } from './Step5ImprovementPlanWorkspace';
import { Slide5ImprovementPlan } from './Step5SlidePreview';
import { validateStep5Issues } from './step5Utils';
import { Step6ImplementationWorkspace } from './Step6ImplementationWorkspace';
import { Slide6Implementation } from './Step6SlidePreview';
import {
  validateStep6Issues,
  syncStep6Implementations,
  normalizeImplementationStatus,
  Step6ImplementationItem,
  Step6BeforeData,
  Step6AfterData
} from './step6Utils';
import { generateStableId } from '../../lib/stableId';
import { STEP3_MAIN_INDICATOR_ID, migrateLegacyPayloadNonDestructive } from '../../services/risalahDomainAdapter';
import {
  createInitialWorkflowState,
  loadWorkflowStateFromStorage,
  saveWorkflowStateToStorage,
  saveWorkingDraft,
  submitVersionForReview,
  recordFacilitatorReview,
  recordDeptHeadApproval,
  getActiveOrApprovedVersion
} from '../../services/risalahWorkflowEngine';
import { runFinalReview } from '../../services/finalReviewEngine';
import { resolveDependencyImpact } from '../../services/dependencyEngine';
import { RisalahWorkflowState, WorkflowActorRole } from '../../types/risalahDomain';
import { RisalahGovernancePanel } from './RisalahGovernancePanel';
import {
  gasLoadRisalah,
  gasSyncRisalahWorkflow,
  isGasBackendConfigured
} from '../../services/gasApi';
import { DriveEvidenceUploader } from '../common/DriveEvidenceUploader';

interface RisalahTabProps {
  participation: CircleParticipation;
  project: ProjectData | null;
  mockConfig: WorkspaceMockConfig;
  onNavigateFeedback: () => void;
  onShowNotice: (msg: string) => void;
}

type ViewMode = 'form' | 'preview';
type TableColumn = { id: string; label: string; placeholder?: string; options?: string[]; inputType?: 'text' | 'number' | 'date' };
type FieldDefinition = { id: string; label: string; hint?: string; multiline?: boolean; required?: boolean; placeholder?: string; table?: TableColumn[] };
type StructuredRow = Record<string, string>;
type StructuredTables = Record<number, Record<string, StructuredRow[]>>;
type SectionDefinition = { title: string; description?: string; fields: FieldDefinition[] };
type StepDefinition = {
  step: number;
  name: string;
  shortName: string;
  pdca: 'Plan' | 'Do' | 'Check' | 'Action';
  summary: string;
  sections: SectionDefinition[];
};

const steps: StepDefinition[] = [
  {
    step: 1, name: 'Menentukan Tema', shortName: 'Menentukan Tema', pdca: 'Plan',
    summary: 'Menentukan tema perbaikan berdasarkan KPI dan Pareto masalah, termasuk data, periode, sumber, serta breakdown penyebab.',
    sections: [
      { title: 'A. Data KPI dan indikator', description: 'Masukkan KPI yang relevan. Tandai indikator fokus dan isi arah KPI agar pencapaian tidak dihitung dengan satu formula untuk semua indikator.', fields: [
        { id: 'kpis', label: 'Daftar KPI', required: true, table: [{ id: 'focus', label: 'Fokus?', options: ['Ya', 'Tidak'] }, { id: 'name', label: 'Nama KPI', placeholder: 'OEE / OTD / Defect Rate' }, { id: 'target', label: 'Target', placeholder: '98', inputType: 'number' }, { id: 'actual', label: 'Aktual', placeholder: '95.5', inputType: 'number' }, { id: 'unit', label: 'Satuan', placeholder: '% / pcs / menit' }, { id: 'direction', label: 'Arah KPI', options: ['Semakin tinggi semakin baik', 'Semakin rendah semakin baik'] }, { id: 'period', label: 'Periode', placeholder: 'Jan–Mar 2026' }, { id: 'source', label: 'Sumber data', placeholder: 'Laporan / dashboard' }], hint: 'Gunakan “Tambah baris” untuk menambah KPI. Sebaiknya pilih satu KPI fokus utama; KPI pendukung tetap dapat dicatat.' }
      ]},
      { title: 'B. Analisa Pareto dan Breakdown bertingkat', description: 'Tentukan periode analisis, susun kategori Pareto utama, dan lakukan pendalaman masalah melalui breakdown bertingkat dalam satu kesatuan analisis.', fields: [
        { id: 'pareto', label: 'Data Pareto dan breakdown bertingkat', required: true, table: [{ id: 'category', label: 'Kategori masalah', placeholder: 'Porosity / area / mesin' }, { id: 'value', label: 'Nilai', placeholder: '120', inputType: 'number' }, { id: 'unit', label: 'Satuan', placeholder: 'pcs' }], hint: 'Semua level menggunakan basis satuan yang sama dari Pareto Level 1. Perbedaan subtotal induk dan anak akan ditandai untuk diperiksa, bukan diubah otomatis.' }
      ]},
      { title: 'C. Kesimpulan masalah', fields: [
        { id: 'theme', label: 'Kesimpulan Masalah', required: true, multiline: true, placeholder: 'Kesimpulan masalah akan dirumuskan berdasarkan hasil Pareto dan breakdown yang telah diisi.' }
      ]}
    ]
  },
  {
    step: 2, name: 'Analisa Kondisi yang Ada', shortName: 'Analisa Kondisi yang Ada', pdca: 'Plan',
    summary: 'Petakan urutan proses yang terkait dengan tema dan catat kondisi atau temuan pada tiap proses. Tandai proses yang menjadi titik kritis.',
    sections: [
      { title: 'A. Alur proses', description: 'Gambarkan urutan alur proses yang terkait tema, temuan atau kondisi pada setiap proses, dan tandai proses yang menjadi titik kritis.', fields: [
        { id: 'processFlow', label: 'Alur proses terkait tema', required: true, table: [
          { id: 'activity', label: 'Nama proses', placeholder: 'Contoh: Penerimaan Material, Stamping, Welding, Inspeksi' },
          { id: 'condition', label: 'Kondisi / temuan proses', placeholder: 'Kondisi normal atau temuan aktual pada proses' },
          { id: 'critical', label: 'Titik kritis?', options: ['Ya', 'Tidak'] }
        ] }
      ]},
      { title: 'B. Observasi kondisi aktual (4M+1E)', description: 'Catat faktor, objek yang diamati, standar, aktual, tanggal pengamatan, PIC, pengaruh, dan bukti.', fields: [
        { id: 'observations', label: 'Daftar observasi 4M+1E', required: true, table: [{ id: 'factor', label: 'Faktor', options: ['Man', 'Machine', 'Method', 'Material', 'Environment'] }, { id: 'object', label: 'Objek diamati', placeholder: 'Objek / parameter' }, { id: 'standard', label: 'Standar', placeholder: 'Kondisi standar' }, { id: 'actual', label: 'Aktual', placeholder: 'Temuan aktual' }, { id: 'placeDate', label: 'Tanggal pengamatan', inputType: 'date' }, { id: 'pic', label: 'PIC', placeholder: 'Nama / jabatan' }, { id: 'influential', label: 'Berpengaruh?', options: ['Ya', 'Tidak'] }, { id: 'evidence', label: 'Bukti', placeholder: 'Referensi bukti' }] }
      ]}
    ]
  },
  {
    step: 3, name: 'Menetapkan Target', shortName: 'Menetapkan Target', pdca: 'Plan',
    summary: 'Menetapkan satu target utama yang terukur, baseline, satuan, arah KPI, nilai target, alasan, periode, serta sumber atau metode pengukuran.',
    sections: [
      { title: 'A. Target utama', fields: [
        { id: 'targetMetric', label: 'Indikator utama', required: true, placeholder: 'Nama indikator yang dipakai untuk mengukur hasil' },
        { id: 'targetBaseline', label: 'Baseline / kondisi awal', required: true, placeholder: 'Nilai awal dan satuan' },
        { id: 'targetGoal', label: 'Target yang ingin dicapai', required: true, placeholder: 'Nilai target' },
        { id: 'targetUnit', label: 'Satuan indikator', required: true, placeholder: '%, pcs, menit, Rp' },
        { id: 'targetDirection', label: 'Arah KPI', required: true, placeholder: 'Semakin rendah / semakin tinggi semakin baik' },
        { id: 'targetPeriod', label: 'Periode target', required: true, placeholder: 'Contoh: Desember 2026' },
        { id: 'targetSource', label: 'Sumber / metode pengukuran', placeholder: 'Dashboard, laporan, rumus atau metode ukur' },
        { id: 'targetMethod', label: 'Alasan penetapan target', multiline: true, placeholder: 'Jelaskan alasan target dan dasar kuantitatifnya.' }
      ]},
      { title: 'B. Indikator pendukung', fields: [
        { id: 'supportingMetrics', label: 'Indikator pendukung (jika ada)', table: [{ id: 'indicator', label: 'Indikator', placeholder: 'Nama indikator' }, { id: 'baseline', label: 'Baseline', placeholder: 'Nilai awal', inputType: 'number' }, { id: 'target', label: 'Target', placeholder: 'Nilai target', inputType: 'number' }, { id: 'unit', label: 'Satuan', placeholder: '%, pcs, menit' }, { id: 'direction', label: 'Arah KPI', options: ['Semakin tinggi semakin baik', 'Semakin rendah semakin baik'] }, { id: 'period', label: 'Periode', placeholder: 'Periode target' }, { id: 'method', label: 'Metode / sumber', placeholder: 'Metode ukur dan sumber data' }] }
      ]}
    ]
  },
  {
    step: 4, name: 'Analisa Sebab Akibat', shortName: 'Analisa Sebab Akibat', pdca: 'Plan',
    summary: 'Menelusuri setiap kondisi aktual yang berpengaruh dari Step 2 melalui Why-Why, fishbone, bukti verifikasi, dan keterlacakan hingga akar masalah.',
    sections: [
      { title: 'A. Penelusuran Why-Why', fields: [
        { id: 'whyWhy', label: 'Analisa Why-Why per kondisi aktual', required: true, table: [{ id: 'actual', label: 'Kondisi aktual', placeholder: 'Rujukan observasi Step 2' }, { id: 'why1', label: 'Why 1', placeholder: 'Mengapa terjadi?' }, { id: 'why2', label: 'Why 2', placeholder: 'Mengapa penyebab itu terjadi?' }, { id: 'why3', label: 'Why 3+', placeholder: 'Lanjutkan bila diperlukan' }, { id: 'root', label: 'Akar masalah sementara', placeholder: 'Dugaan akar masalah' }, { id: 'evidence', label: 'Bukti', placeholder: 'Bukti pendukung' }] },
        { id: 'fishbone', label: 'Ringkasan fishbone (jika digunakan)', multiline: true, placeholder: 'Uraikan faktor Man, Machine, Method, Material, dan Environment yang relevan.' }
      ]},
      { title: 'B. Verifikasi akar masalah', fields: [
        { id: 'rootCauseVerification', label: 'Hasil verifikasi dan bukti', required: true, multiline: true, placeholder: 'Jelaskan cara verifikasi, bukti yang ditemukan, dan apakah akar masalah terbukti.' },
        { id: 'rootCauses', label: 'Akar masalah terverifikasi', required: true, table: [{ id: 'sourceActual', label: 'Kondisi aktual terkait', placeholder: 'Rujukan kondisi aktual Step 2' }, { id: 'whyChain', label: 'Ringkasan Why-Why', placeholder: 'Alur sebab hingga akar masalah' }, { id: 'rootCause', label: 'Akar masalah', placeholder: 'Penyebab mendasar' }, { id: 'verification', label: 'Verifikasi / bukti', placeholder: 'Cara dan hasil verifikasi' }] }
      ]}
    ]
  },
  {
    step: 5, name: 'Rencana Penanggulangan', shortName: 'Rencana Penanggulangan', pdca: 'Plan',
    summary: 'Mengembangkan minimal dua alternatif solusi untuk setiap akar masalah, membandingkan alternatif, memilih solusi, lalu menyusun rencana tindakan 5W2H/RENANG.',
    sections: [
      { title: 'A. Alternatif solusi', fields: [
        { id: 'solutionAlternatives', label: 'Alternatif solusi per akar masalah', required: true, table: [{ id: 'rootCause', label: 'Akar masalah terkait', placeholder: 'Rujukan akar masalah Step 4' }, { id: 'alternative', label: 'Alternatif solusi', placeholder: 'Solusi yang dipertimbangkan' }, { id: 'criteria', label: 'Kriteria penilaian', placeholder: 'Aspek penilaian' }, { id: 'score', label: 'Skor 1–10', placeholder: '1–10', inputType: 'number' }, { id: 'reason', label: 'Alasan / bukti', placeholder: 'Dasar pemberian skor' }] },
        { id: 'selectedSolutions', label: 'Solusi yang dipilih dan alasannya', required: true, multiline: true, placeholder: 'Tautkan solusi terpilih dengan akar masalah terkait. Jangan memilih solusi hanya berdasarkan skor otomatis.' }
      ]},
      { title: 'B. Rencana tindakan (5W2H / RENANG)', fields: [
        { id: 'actionPlan', label: 'Rencana tindakan (5W2H / RENANG)', required: true, table: [{ id: 'rootCause', label: 'Akar masalah terkait', placeholder: 'Akar masalah yang ditangani' }, { id: 'what', label: 'What / tindakan', placeholder: 'Apa yang dilakukan?' }, { id: 'why', label: 'Why', placeholder: 'Mengapa?' }, { id: 'where', label: 'Where', placeholder: 'Lokasi' }, { id: 'when', label: 'When', placeholder: 'Tanggal / periode' }, { id: 'who', label: 'Who / PIC', placeholder: 'Penanggung jawab' }, { id: 'how', label: 'How', placeholder: 'Cara pelaksanaan' }, { id: 'howMuch', label: 'How much', placeholder: 'Biaya / sumber daya' }] }
      ]}
    ]
  },
  {
    step: 6, name: 'Penanggulangan', shortName: 'Penanggulangan', pdca: 'Do',
    summary: 'Mencatat pelaksanaan setiap tindakan, PIC, jadwal, status, hasil uji atau implementasi, pengukuran sebelum-sesudah, dan bukti.',
    sections: [
      { title: 'A. Pelaksanaan tindakan', fields: [
        { id: 'implementationStatus', label: 'Pelaksanaan setiap tindakan', required: true, table: [{ id: 'action', label: 'Tindakan terkait', placeholder: 'Rujukan tindakan Step 5' }, { id: 'status', label: 'Status', options: ['Planned', 'In Progress', 'Done', 'Blocked'] }, { id: 'pic', label: 'PIC', placeholder: 'Penanggung jawab' }, { id: 'plannedDate', label: 'Jadwal rencana', placeholder: 'Tanggal / periode' }, { id: 'actualDate', label: 'Tanggal aktual', placeholder: 'Tanggal / periode' }, { id: 'result', label: 'Hasil / catatan', placeholder: 'Hasil pelaksanaan' }, { id: 'evidence', label: 'Bukti', placeholder: 'Referensi bukti' }] },
        { id: 'implementationEvidence', label: 'Hasil uji, implementasi, dan bukti', multiline: true, placeholder: 'Jelaskan apa yang dilakukan dan bukti yang tersedia.' }
      ]},
      { title: 'B. Pengukuran sebelum dan sesudah', fields: [
        { id: 'beforeAfter', label: 'Pengukuran sebelum dan sesudah', required: true, table: [{ id: 'indicator', label: 'Indikator', placeholder: 'Nama indikator' }, { id: 'before', label: 'Sebelum', placeholder: 'Nilai awal' }, { id: 'after', label: 'Sesudah', placeholder: 'Nilai sesudah' }, { id: 'unit', label: 'Satuan', placeholder: '%, pcs, menit' }, { id: 'period', label: 'Periode', placeholder: 'Periode pengukuran' }, { id: 'source', label: 'Sumber data', placeholder: 'Sumber data' }, { id: 'condition', label: 'Catatan kondisi', placeholder: 'Kondisi pengukuran' }] }
      ]}
    ]
  },
  {
    step: 7, name: 'Evaluasi Hasil', shortName: 'Evaluasi Hasil', pdca: 'Check',
    summary: 'Mengevaluasi dampak langsung dan pencapaian target secara terpisah, termasuk manfaat QCDSMPE, timeline aktual, nilai tambah, serta bukti pendukung.',
    sections: [
      { title: 'A. Dampak langsung perbaikan', fields: [
        { id: 'directImpact', label: 'Dampak langsung dan bukti', table: [{ id: 'rootCauseAction', label: 'Akar masalah / tindakan', placeholder: 'Rujukan Step 4/5' }, { id: 'before', label: 'Kondisi sebelum', placeholder: 'Nilai / kondisi awal' }, { id: 'after', label: 'Kondisi sesudah', placeholder: 'Nilai / kondisi setelah' }, { id: 'unit', label: 'Satuan', placeholder: 'Satuan ukur' }, { id: 'evidence', label: 'Bukti / sumber', placeholder: 'Sumber data atau bukti' }] },
        { id: 'targetAchievement', label: 'Pencapaian target Step 3', required: true, table: [{ id: 'indicator', label: 'Indikator Step 3', placeholder: 'Indikator target' }, { id: 'baseline', label: 'Baseline', placeholder: 'Nilai awal', inputType: 'number' }, { id: 'target', label: 'Target', placeholder: 'Nilai target', inputType: 'number' }, { id: 'actual', label: 'Aktual Step 6', placeholder: 'Nilai aktual', inputType: 'number' }, { id: 'unit', label: 'Satuan', placeholder: 'Satuan' }, { id: 'formulaSource', label: 'Formula / sumber', placeholder: 'Rumus sesuai arah KPI dan sumber data' }] }
      ]},
      { title: 'B. Manfaat dan timeline', fields: [
        { id: 'qcdsmpe', label: 'Manfaat QCDSMPE yang relevan', table: [{ id: 'aspect', label: 'Aspek', options: ['Quality', 'Cost', 'Delivery', 'Safety', 'Morale', 'Productivity', 'Environment'] }, { id: 'benefit', label: 'Manfaat', placeholder: 'Manfaat yang terjadi' }, { id: 'quantified', label: 'Kuantitatif?', options: ['Ya', 'Tidak'] }, { id: 'value', label: 'Nilai / uraian', placeholder: 'Angka manfaat atau uraian kualitatif' }, { id: 'unit', label: 'Satuan', placeholder: 'Rp, %, jam, dll.' }, { id: 'basisEvidence', label: 'Dasar / bukti', placeholder: 'Dasar hitung atau alasan kualitatif' }] },
        { id: 'addedValue', label: 'Nilai tambah dan timeline aktual', table: [{ id: 'type', label: 'Jenis nilai tambah', options: ['Timeline aktual', 'Skill matrix', 'VOC positif', 'Yokoten', 'Lainnya'] }, { id: 'description', label: 'Deskripsi', placeholder: 'Uraian nilai tambah / realisasi' }, { id: 'date', label: 'Tanggal / periode', placeholder: 'Tanggal atau periode' }, { id: 'evidence', label: 'Bukti / referensi', placeholder: 'Dokumen atau bukti pendukung' }] }
      ]}
    ]
  },
  {
    step: 8, name: 'Standarisasi dan Rencana Berikutnya', shortName: 'Standarisasi dan Rencana Berikutnya', pdca: 'Action',
    summary: 'Menentukan bentuk standardisasi, mendokumentasikan sosialisasi atau pelatihan, menetapkan monitoring dan tindakan terhadap penyimpangan, serta minimal satu rencana berikutnya.',
    sections: [
      { title: 'A. Standardisasi dan sosialisasi', fields: [
        { id: 'standardization', label: 'Standardisasi yang ditetapkan', required: true, table: [{ id: 'standardType', label: 'Bentuk standar', options: ['SOP / WI', 'Standar proses', 'Check sheet', 'Parameter mesin', 'Visual standard', 'Lainnya'] }, { id: 'reference', label: 'Nomor / referensi', placeholder: 'Nomor atau lokasi dokumen' }, { id: 'owner', label: 'Pemilik proses', placeholder: 'PIC / departemen' }, { id: 'scope', label: 'Ruang lingkup', placeholder: 'Area / proses penerapan' }, { id: 'effectiveDate', label: 'Tanggal berlaku', placeholder: 'Tanggal' }] },
        { id: 'socialization', label: 'Sosialisasi atau pelatihan', required: true, table: [{ id: 'material', label: 'Materi / standar', placeholder: 'Materi yang disosialisasikan' }, { id: 'date', label: 'Tanggal', placeholder: 'Tanggal pelaksanaan' }, { id: 'audience', label: 'Peserta / sasaran', placeholder: 'Peserta atau area sasaran' }, { id: 'pic', label: 'PIC', placeholder: 'Penanggung jawab' }, { id: 'evidence', label: 'Bukti', placeholder: 'Referensi daftar hadir / foto / dokumen' }] }
      ]},
      { title: 'B. Monitoring dan tindak lanjut', fields: [
        { id: 'monitoringPlan', label: 'Rencana monitoring', required: true, table: [{ id: 'parameter', label: 'Parameter', placeholder: 'Apa yang dipantau?' }, { id: 'limit', label: 'Batas diterima', placeholder: 'Batas / rentang' }, { id: 'method', label: 'Metode', placeholder: 'Cara monitoring' }, { id: 'frequency', label: 'Frekuensi', placeholder: 'Harian / mingguan' }, { id: 'pic', label: 'PIC', placeholder: 'Penanggung jawab' }, { id: 'period', label: 'Periode', placeholder: 'Masa monitoring' }, { id: 'deviationAction', label: 'Jika menyimpang', placeholder: 'Tindakan koreksi' }] },
        { id: 'nextPlan', label: 'Minimal satu rencana selanjutnya', required: true, table: [{ id: 'planType', label: 'Jenis rencana', options: ['Pareto berikutnya', 'Pengembangan perbaikan', 'Yokoten', 'Tindak lanjut monitoring', 'Lainnya'] }, { id: 'description', label: 'Rencana / peluang', placeholder: 'Apa yang akan dilakukan?' }, { id: 'reason', label: 'Alasan', placeholder: 'Peluang atau dasar tindak lanjut' }, { id: 'pic', label: 'PIC', placeholder: 'Penanggung jawab' }, { id: 'targetDate', label: 'Target waktu', placeholder: 'Tanggal / periode' }, { id: 'area', label: 'Area', placeholder: 'Area penerapan' }, { id: 'reference', label: 'Referensi', placeholder: 'Dokumen / data terkait' }] }
      ]}
    ]
  }
];

import {
  Step1TemplateType,
  RisalahSlide,
  SlideBlock,
  getStep1TemplateSlides,
  Slide1KpiPerformance,
  Slide2ParetoMain,
  Slide1KpiPareto,
  Slide2BreakdownSummary,
  Slide3SelectedBranch,
  Slide4Conclusion,
  CustomBlocksSlide
} from './Step1SlidePreview';

type DraftValues = Record<number, Record<string, string>>;
type SlideBlockKind = 'text' | 'table' | 'image' | 'document' | 'data' | 'video';
type SlidesByStep = Record<number, RisalahSlide[]>;
const createId = () => generateStableId('ris');
const defaultSlide = (step: StepDefinition): RisalahSlide => ({
  id: createId(),
  title: `${step.shortName} — Slide 1`,
  blocks: [
    {
      id: createId(),
      kind: 'text',
      title: 'Ringkasan',
      body: ''
    }
  ]
});
const formatListIndonesian = (items: string[]): string => {
  if (items.length <= 1) return items[0] || '';
  if (items.length === 2) return `${items[0]} dan ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, dan ${items[items.length - 1]}`;
};

export interface PeriodRangeValidationResult {
  valid: boolean;
  error?: string;
  startLabel: string;
  endLabel: string;
}

export const validatePeriodRange = (
  timeScale: 'Bulan' | 'Minggu' | 'Hari' | 'Tahun' | string,
  start: string,
  end: string
): PeriodRangeValidationResult => {
  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  if (timeScale === 'Bulan') {
    let sY = 2026, sM = 1, eY = 2026, eM = 5;
    if (start && start.includes('-')) {
      const parts = start.split('-').map(Number);
      sY = parts[0] || 2026;
      sM = Math.min(12, Math.max(1, parts[1] || 1));
    }
    if (end && end.includes('-')) {
      const parts = end.split('-').map(Number);
      eY = parts[0] || 2026;
      eM = Math.min(12, Math.max(1, parts[1] || 5));
    }
    const sLabel = `${monthNames[sM - 1]} ${sY}`;
    const eLabel = `${monthNames[eM - 1]} ${eY}`;
    const sScore = sY * 12 + sM;
    const eScore = eY * 12 + eM;
    if (sScore > eScore) {
      return {
        valid: false,
        error: `Bulan mulai (${sLabel}) lebih besar daripada bulan selesai (${eLabel})`,
        startLabel: sLabel,
        endLabel: eLabel
      };
    }
    return { valid: true, startLabel: sLabel, endLabel: eLabel };
  }

  if (timeScale === 'Minggu') {
    const parseW = (str: string, defaultY: number, defaultW: number) => {
      if (!str) return { y: defaultY, w: defaultW };
      if (str.includes('-W')) {
        const [y, w] = str.split('-W').map(Number);
        return { y: y || defaultY, w: Math.min(52, Math.max(1, w || defaultW)) };
      }
      if (str.includes('-')) {
        const [y, w] = str.split('-').map(Number);
        return { y: y || defaultY, w: Math.min(52, Math.max(1, w || defaultW)) };
      }
      const num = parseInt(str, 10);
      return { y: defaultY, w: Math.min(52, Math.max(1, num || defaultW)) };
    };

    const sObj = parseW(start, 2026, 1);
    const eObj = parseW(end, 2026, 8);
    const sLabel = `Minggu ${String(sObj.w).padStart(2, '0')} (${sObj.y})`;
    const eLabel = `Minggu ${String(eObj.w).padStart(2, '0')} (${eObj.y})`;
    const sScore = sObj.y * 100 + sObj.w;
    const eScore = eObj.y * 100 + eObj.w;
    if (sScore > eScore) {
      return {
        valid: false,
        error: `Minggu mulai (${sLabel}) lebih besar daripada minggu selesai (${eLabel})`,
        startLabel: sLabel,
        endLabel: eLabel
      };
    }
    return { valid: true, startLabel: sLabel, endLabel: eLabel };
  }

  if (timeScale === 'Hari') {
    const d1 = new Date(start || '2026-05-01');
    const d2 = new Date(end || '2026-05-14');
    const sLabel = !isNaN(d1.getTime()) ? `${String(d1.getDate()).padStart(2, '0')} ${monthNames[d1.getMonth()]} ${d1.getFullYear()}` : start;
    const eLabel = !isNaN(d2.getTime()) ? `${String(d2.getDate()).padStart(2, '0')} ${monthNames[d2.getMonth()]} ${d2.getFullYear()}` : end;
    if (!isNaN(d1.getTime()) && !isNaN(d2.getTime()) && d1.getTime() > d2.getTime()) {
      return {
        valid: false,
        error: `Tanggal mulai (${sLabel}) lebih besar daripada tanggal selesai (${eLabel})`,
        startLabel: sLabel,
        endLabel: eLabel
      };
    }
    return { valid: true, startLabel: sLabel, endLabel: eLabel };
  }

  if (timeScale === 'Tahun') {
    const sY = parseInt(start, 10) || 2022;
    const eY = parseInt(end, 10) || 2026;
    const sLabel = `Tahun ${sY}`;
    const eLabel = `Tahun ${eY}`;
    if (sY > eY) {
      return {
        valid: false,
        error: `Tahun mulai (${sLabel}) lebih besar daripada tahun selesai (${eLabel})`,
        startLabel: sLabel,
        endLabel: eLabel
      };
    }
    return { valid: true, startLabel: sLabel, endLabel: eLabel };
  }

  return { valid: true, startLabel: start, endLabel: end };
};

export const formatPeriodLabel = (timeScale: string, periodKey: string): string => {
  if (!periodKey) return '';
  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  if (timeScale === 'Bulan' && periodKey.includes('-')) {
    const [y, m] = periodKey.split('-').map(Number);
    if (m >= 1 && m <= 12) return `${monthNames[m - 1]} ${y}`;
  }

  if (timeScale === 'Minggu') {
    if (periodKey.includes('-W')) {
      const [y, w] = periodKey.split('-W');
      return `Minggu ${w} (${y})`;
    }
    if (periodKey.startsWith('W')) {
      return `Minggu ${periodKey.slice(1)}`;
    }
  }

  if (timeScale === 'Hari' && periodKey.includes('-')) {
    const parts = periodKey.split('-').map(Number);
    if (parts.length === 3) {
      const [y, m, d] = parts;
      if (m >= 1 && m <= 12) return `${String(d).padStart(2, '0')} ${monthNames[m - 1]} ${y}`;
    }
  }

  if (timeScale === 'Tahun') {
    return periodKey.startsWith('Tahun') ? periodKey : `Tahun ${periodKey}`;
  }

  return periodKey;
};

export const normalizeTargetPeriod = (timeScale: string, rawVal: string): string => {
  if (!rawVal) return '';
  const trimmed = rawVal.trim();
  const monthNamesLower = [
    'januari', 'februari', 'maret', 'april', 'mei', 'juni',
    'juli', 'agustus', 'september', 'oktober', 'november', 'desember'
  ];

  if (timeScale === 'Bulan') {
    if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
    for (let i = 0; i < monthNamesLower.length; i++) {
      if (trimmed.toLowerCase().includes(monthNamesLower[i])) {
        const yearMatch = trimmed.match(/\d{4}/);
        const y = yearMatch ? yearMatch[0] : '2026';
        return `${y}-${String(i + 1).padStart(2, '0')}`;
      }
    }
    return trimmed;
  }

  if (timeScale === 'Minggu') {
    if (/^\d{4}-W\d{2}$/.test(trimmed)) return trimmed;
    const wMatch = trimmed.match(/W?(\d{1,2})/i);
    const yMatch = trimmed.match(/\d{4}/);
    if (wMatch) {
      const w = String(parseInt(wMatch[1], 10)).padStart(2, '0');
      const y = yMatch ? yMatch[0] : '2026';
      return `${y}-W${w}`;
    }
    return trimmed;
  }

  if (timeScale === 'Hari') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return trimmed;
  }

  if (timeScale === 'Tahun') {
    const yMatch = trimmed.match(/\d{4}/);
    if (yMatch) return yMatch[0];
    return trimmed;
  }

  return trimmed;
};

export const generatePeriodSequence = (
  timeScale: 'Bulan' | 'Minggu' | 'Hari' | 'Tahun' | string,
  start: string,
  end: string
): { periodKey: string; periodLabel: string }[] => {
  // Validate without silently swapping!
  const check = validatePeriodRange(timeScale, start, end);
  if (!check.valid) {
    return [];
  }

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  if (timeScale === 'Bulan') {
    let sYear = 2026, sMonth = 1, eYear = 2026, eMonth = 5;
    if (start && start.includes('-')) {
      const parts = start.split('-').map(Number);
      sYear = parts[0] || 2026;
      sMonth = Math.min(12, Math.max(1, parts[1] || 1));
    }
    if (end && end.includes('-')) {
      const parts = end.split('-').map(Number);
      eYear = parts[0] || 2026;
      eMonth = Math.min(12, Math.max(1, parts[1] || 5));
    }

    const result: { periodKey: string; periodLabel: string }[] = [];
    let curY = sYear;
    let curM = sMonth;
    let guard = 0;
    while ((curY < eYear || (curY === eYear && curM <= eMonth)) && guard < 48) {
      guard++;
      const key = `${curY}-${String(curM).padStart(2, '0')}`;
      const label = `${monthNames[curM - 1]} ${curY}`;
      result.push({ periodKey: key, periodLabel: label });
      curM++;
      if (curM > 12) {
        curM = 1;
        curY++;
      }
    }
    return result;
  }

  if (timeScale === 'Minggu') {
    const parseW = (str: string, defaultY: number, defaultW: number) => {
      if (!str) return { y: defaultY, w: defaultW };
      if (str.includes('-W')) {
        const [y, w] = str.split('-W').map(Number);
        return { y: y || defaultY, w: Math.min(52, Math.max(1, w || defaultW)) };
      }
      if (str.includes('-')) {
        const [y, w] = str.split('-').map(Number);
        return { y: y || defaultY, w: Math.min(52, Math.max(1, w || defaultW)) };
      }
      const num = parseInt(str, 10);
      return { y: defaultY, w: Math.min(52, Math.max(1, num || defaultW)) };
    };

    const sObj = parseW(start, 2026, 1);
    const eObj = parseW(end, 2026, 8);

    const result: { periodKey: string; periodLabel: string }[] = [];
    let curY = sObj.y;
    let curW = sObj.w;
    let guard = 0;
    while ((curY < eObj.y || (curY === eObj.y && curW <= eObj.w)) && guard < 104) {
      guard++;
      const key = `${curY}-W${String(curW).padStart(2, '0')}`;
      const label = `Minggu ${String(curW).padStart(2, '0')} (${curY})`;
      result.push({ periodKey: key, periodLabel: label });
      curW++;
      if (curW > 52) {
        curW = 1;
        curY++;
      }
    }
    return result;
  }

  if (timeScale === 'Hari') {
    const d1 = new Date(start || '2026-05-01');
    const d2 = new Date(end || '2026-05-14');
    const result: { periodKey: string; periodLabel: string }[] = [];
    const cur = new Date(d1);
    let guard = 0;
    while (cur.getTime() <= d2.getTime() && guard < 60) {
      guard++;
      const y = cur.getFullYear();
      const m = cur.getMonth() + 1;
      const d = cur.getDate();
      const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const label = `${String(d).padStart(2, '0')} ${monthNames[m - 1].slice(0, 3)} ${y}`;
      result.push({ periodKey: key, periodLabel: label });
      cur.setDate(cur.getDate() + 1);
    }
    return result;
  }

  if (timeScale === 'Tahun') {
    const sYear = parseInt(start, 10) || 2022;
    const eYear = parseInt(end, 10) || 2026;
    const result: { periodKey: string; periodLabel: string }[] = [];
    for (let y = sYear; y <= eYear; y++) {
      result.push({
        periodKey: `${y}`,
        periodLabel: `Tahun ${y}`
      });
    }
    return result;
  }

  return [];
};

export interface KpiRowValidationIssue {
  index: number;
  name: string;
  missing: string[];
  invalid: string[];
  message: string;
}

export interface KpiValidationReport {
  isValid: boolean;
  errors: string[];
  rowIssues: KpiRowValidationIssue[];
  focusCount: number;
}

export const validateKpiData = (rows: StructuredRow[]): KpiValidationReport => {
  const errors: string[] = [];
  const rowIssues: KpiRowValidationIssue[] = [];

  if (!rows || rows.length === 0) {
    errors.push('Tambahkan minimal satu baris indikator KPI.');
    return { isValid: false, errors, rowIssues, focusCount: 0 };
  }

  let focusCount = 0;

  rows.forEach((row, index) => {
    const rowNum = index + 1;
    const rawName = (row.name ?? '').trim();
    const identifier = rawName ? `KPI ${rowNum} – ${rawName}` : `KPI ${rowNum}`;

    if (row.focus === 'Ya') {
      focusCount++;
    }

    const missing: string[] = [];
    const invalid: string[] = [];

    // 1. Nama KPI
    if (!rawName) missing.push('Nama indikator KPI');

    // 2. Target
    const rawTarget = (row.target ?? '').trim();
    if (rawTarget === '') {
      missing.push('Target');
    } else {
      const numTarget = Number(rawTarget);
      if (!Number.isFinite(numTarget)) {
        invalid.push('Target harus berupa angka valid');
      }
    }

    // 3. Aktual
    const rawActual = (row.actual ?? '').trim();
    if (rawActual === '') {
      missing.push('Aktual');
    } else {
      const numActual = Number(rawActual);
      if (!Number.isFinite(numActual)) {
        invalid.push('Aktual harus berupa angka valid');
      }
    }

    // 4. Satuan
    if (!(row.unit ?? '').trim()) missing.push('Satuan');

    // 5. Arah KPI
    if (!(row.direction ?? '').trim()) missing.push('Arah KPI');

    // 6. Sumber data
    if (!(row.source ?? '').trim()) missing.push('Sumber data');

    // 7. Periode
    if (!(row.period ?? '').trim()) missing.push('Periode');

    if (missing.length > 0 || invalid.length > 0) {
      const parts: string[] = [];
      if (missing.length > 0) {
        parts.push(`${formatListIndonesian(missing)} belum diisi`);
      }
      if (invalid.length > 0) {
        parts.push(invalid.join(', '));
      }
      const message = `${identifier}: ${parts.join('; ')}.`;
      errors.push(message);
      rowIssues.push({ index, name: identifier, missing, invalid, message });
    }
  });

  // Aturan KPI Fokus
  if (focusCount === 0) {
    errors.push('Belum ada KPI fokus yang dipilih. Tentukan tepat satu KPI sebagai fokus utama perbaikan.');
  } else if (focusCount > 1) {
    errors.push(`Terdapat ${focusCount} KPI fokus yang dipilih. Hanya boleh ada tepat satu KPI fokus utama.`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    rowIssues,
    focusCount
  };
};

export const RisalahTab: React.FC<RisalahTabProps> = ({
  participation,
  project,
  mockConfig,
  onNavigateFeedback,
  onShowNotice
}) => {
  const [activeStep, setActiveStep] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>('form');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const storageKey = `aicon:risalah-draft:v1:${participation.participationId}:${project?.projectId ?? 'new'}`;
  const [draftValues, setDraftValues] = useState<DraftValues>({});
  const [structuredTables, setStructuredTables] = useState<StructuredTables>({});
  const [slidesByStep, setSlidesByStep] = useState<SlidesByStep>({});
  const [activeSlideId, setActiveSlideId] = useState<string>('');
  const [showHelp, setShowHelp] = useState(false);
  const [saveState, setSaveState] = useState<'loading' | 'saved' | 'error'>('loading');
  const [showValidation, setShowValidation] = useState(false);
  const [showKpiValidation, setShowKpiValidation] = useState(false);
  const [selectedParetoParents, setSelectedParetoParents] = useState<Record<number, string>>({});
  const [activeStep1Section, setActiveStep1Section] = useState<'kpi' | 'pareto' | 'theme' | 'review'>('kpi');
  const [activeStep2Tab, setActiveStep2Tab] = useState<'flow' | 'observations' | 'factors'>('flow');
  const [activeStep4Tab, setActiveStep4Tab] = useState<'fishbone' | 'why' | 'akar'>('fishbone');
  const [activeStep5Tab, setActiveStep5Tab] = useState<'coverage' | 'alternatives' | 'plan'>('coverage');
  const [activeStep6Tab, setActiveStep6Tab] = useState<'before' | 'propose' | 'implementation' | 'after' | 'review'>('before');
  const [showStep3Supporting, setShowStep3Supporting] = useState(false);
  const [previewModalImage, setPreviewModalImage] = useState<{ url: string; title: string } | null>(null);
  const [workflowState, setWorkflowState] = useState<RisalahWorkflowState>(() =>
    createInitialWorkflowState(
      participation.participationId,
      project?.projectId ?? 'new',
      { draftValues: {}, structuredTables: {}, selectedParetoParents: {} }
    )
  );

  useEffect(() => {
    if (!previewModalImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewModalImage(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewModalImage]);

  // Local browser persistence only; this is not a shared or server-side database.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      let hydratedDrafts: DraftValues = {};
      let hydratedTables: StructuredTables = {};
      let hydratedPareto: Record<number, string> = {};

      if (raw) {
        const parsed = JSON.parse(raw) as { draftValues?: DraftValues; structuredTables?: StructuredTables; slidesByStep?: SlidesByStep; selectedParetoParents?: Record<number, string> };
        const migrated = migrateLegacyPayloadNonDestructive({
          draftValues: parsed.draftValues && typeof parsed.draftValues === 'object' ? parsed.draftValues : {},
          structuredTables: parsed.structuredTables && typeof parsed.structuredTables === 'object' ? parsed.structuredTables : {},
          selectedParetoParents: parsed.selectedParetoParents && typeof parsed.selectedParetoParents === 'object' ? parsed.selectedParetoParents : {}
        });
        hydratedDrafts = migrated.payload.draftValues;
        hydratedTables = migrated.payload.structuredTables;
        hydratedPareto = migrated.payload.selectedParetoParents ?? {};
        setDraftValues(hydratedDrafts);
        setStructuredTables(hydratedTables);
        if (parsed.slidesByStep && typeof parsed.slidesByStep === 'object') setSlidesByStep(parsed.slidesByStep);
        setSelectedParetoParents(hydratedPareto);
      }

      const storedWorkflow = loadWorkflowStateFromStorage(
        participation.participationId,
        project?.projectId ?? 'new'
      );
      if (storedWorkflow) {
        setWorkflowState(storedWorkflow);
      } else {
        setWorkflowState(
          createInitialWorkflowState(
            participation.participationId,
            project?.projectId ?? 'new',
            {
              draftValues: hydratedDrafts,
              structuredTables: hydratedTables,
              selectedParetoParents: hydratedPareto
            },
            {
              actorId: participation.leaderEmployeeId || 'circle-leader',
              actorName: participation.circleNameSnapshot || 'Circle Leader',
              role: 'CIRCLE_LEADER'
            }
          )
        );
      }
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }

    // Jika backend Google Sheets & Drive terhubung, muat snapshot terbaru dari Google Drive
    if (isGasBackendConfigured()) {
      void gasLoadRisalah(participation.participationId, project?.projectId ?? 'new').then(res => {
        if (res.ok && res.data?.found && res.data.workflowState) {
          const remoteWf = res.data.workflowState;
          setWorkflowState(remoteWf);
          saveWorkflowStateToStorage(remoteWf);
          const remoteActive = getActiveOrApprovedVersion(remoteWf);
          if (remoteActive?.rawPayload) {
            setDraftValues(remoteActive.rawPayload.draftValues || {});
            setStructuredTables(remoteActive.rawPayload.structuredTables || {});
            if (remoteActive.rawPayload.selectedParetoParents) {
              setSelectedParetoParents(remoteActive.rawPayload.selectedParetoParents);
            }
          }
          setCloudSyncState('synced');
          if (res.data.driveFileUrl) setCloudDriveUrl(res.data.driveFileUrl);
          if (res.data.lastUpdated) setLastCloudSyncAt(res.data.lastUpdated);
        }
      });
    }
  }, [storageKey, participation.participationId, participation.leaderEmployeeId, participation.circleNameSnapshot, project?.projectId]);

  const [cloudSyncState, setCloudSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [cloudDriveUrl, setCloudDriveUrl] = useState<string | null>(null);

  const syncWorkflowToCloud = async (stateToSync: RisalahWorkflowState, silent = false) => {
    if (!isGasBackendConfigured()) return;
    setCloudSyncState('syncing');
    const res = await gasSyncRisalahWorkflow(
      participation.participationId,
      project?.projectId ?? 'new',
      stateToSync
    );
    if (res.ok && res.data) {
      setCloudSyncState('synced');
      setLastCloudSyncAt(res.data.syncedAt);
      setCloudDriveUrl(res.data.driveFileUrl);
      if (!silent) {
        onShowNotice('Risalah berhasil disinkronkan ke Google Drive & Google Sheets.');
      }
    } else {
      setCloudSyncState('error');
      if (!silent) {
        onShowNotice(`Sinkronisasi Google Drive gagal: ${res.error || 'Unknown error'}`);
      }
    }
  };

  useEffect(() => {
    if (saveState === 'loading') return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ draftValues, structuredTables, slidesByStep, selectedParetoParents, savedAt: new Date().toISOString() }));
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }

    setWorkflowState(prev => {
      const next = saveWorkingDraft(
        prev,
        { draftValues, structuredTables, selectedParetoParents },
        {
          actorId: participation.leaderEmployeeId || 'circle-leader',
          actorName: participation.circleNameSnapshot || 'Circle Leader',
          role: 'CIRCLE_LEADER'
        }
      );
      if (next !== prev) {
        saveWorkflowStateToStorage(next);
      }
      return next;
    });
  }, [storageKey, draftValues, structuredTables, slidesByStep, selectedParetoParents, saveState, participation.leaderEmployeeId, participation.circleNameSnapshot]);

  const finalReviewReport = useMemo(() => {
    return runFinalReview({ workflowState });
  }, [workflowState]);

  const handleSubmitWorkflowSnapshot = () => {
    const result = submitVersionForReview(workflowState, {
      actorId: participation.leaderEmployeeId || 'circle-leader',
      actorName: participation.circleNameSnapshot || 'Circle Leader',
      role: 'CIRCLE_LEADER'
    });
    if (!result.ok) {
      onShowNotice(result.error || 'Gagal mengajukan snapshot Risalah.');
      return;
    }
    setWorkflowState(result.state);
    saveWorkflowStateToStorage(result.state);
    void syncWorkflowToCloud(result.state, true);
    onShowNotice(`Snapshot Risalah v${result.submittedVersion?.versionNumber} berhasil diajukan dan dikunci untuk review Fasilitator.`);
  };

  const handleFacilitatorWorkflowDecision = (decision: 'LULUS_REVIEW' | 'PERLU_REVISI', comment: string) => {
    const targetVersionId = workflowState.submittedVersionId;
    if (!targetVersionId) {
      onShowNotice('Belum ada snapshot versi yang diajukan untuk direview.');
      return;
    }
    const result = recordFacilitatorReview(workflowState, {
      versionId: targetVersionId,
      decision,
      actor: {
        actorId: participation.facilitatorEmployeeId || 'facilitator',
        actorName: 'Facilitator QCC',
        role: 'FACILITATOR'
      },
      comment
    });
    if (!result.ok) {
      onShowNotice(result.error || 'Keputusan review Fasilitator ditolak.');
      return;
    }
    setWorkflowState(result.state);
    saveWorkflowStateToStorage(result.state);
    onShowNotice(`Review Fasilitator (${decision}) tersimpan untuk versi ${targetVersionId}.`);
  };

  const handleDeptHeadWorkflowDecision = (decision: 'APPROVED' | 'REJECTED', comment: string) => {
    const targetVersionId = workflowState.submittedVersionId;
    if (!targetVersionId) {
      onShowNotice('Belum ada snapshot versi yang diajukan untuk approval.');
      return;
    }
    const result = recordDeptHeadApproval(workflowState, {
      versionId: targetVersionId,
      decision,
      actor: {
        actorId: mockConfig.departmentHead.nip || 'dept-head',
        actorName: mockConfig.departmentHead.namaLengkap || 'Department Head',
        role: 'DEPT_HEAD'
      },
      comment
    });
    if (!result.ok) {
      onShowNotice(result.error || 'Keputusan Department Head ditolak.');
      return;
    }
    setWorkflowState(result.state);
    saveWorkflowStateToStorage(result.state);
    onShowNotice(
      decision === 'APPROVED'
        ? `Versi ${targetVersionId} telah disetujui oleh Department Head.`
        : `Versi ${targetVersionId} dikembalikan untuk revisi oleh Department Head.`
    );
  };

  const handleResolveWorkflowDependency = (
    dependencyId: string,
    actorRole: WorkflowActorRole,
    reviewNote: string,
    reconciliationAction: 'UPDATED_TARGET' | 'VERIFIED_STILL_VALID' | 'RECONCILED_ORPHAN'
  ) => {
    const activeVer = getActiveOrApprovedVersion(workflowState);
    const result = resolveDependencyImpact(
      workflowState.dependencies,
      dependencyId,
      {
        actorId: `actor-${actorRole.toLowerCase()}`,
        actorName: actorRole === 'CIRCLE_LEADER' ? participation.circleNameSnapshot : actorRole,
        role: actorRole
      },
      { reviewNote, reconciliationAction },
      activeVer.domainSnapshot
    );
    const nextState: RisalahWorkflowState = {
      ...workflowState,
      dependencies: result.dependencies
    };
    setWorkflowState(nextState);
    saveWorkflowStateToStorage(nextState);
    if (!result.ok) {
      onShowNotice(result.error || 'Penyelesaian dampak dependensi ditolak.');
    } else {
      onShowNotice('Dampak perubahan antar-step berhasil ditandai selesai beserta bukti peninjauan.');
    }
  };

  const currentStep = steps.find(step => step.step === activeStep) ?? steps[0];
  const documentTitle = project?.title || 'Risalah QCC — Draft Baru';
  const documentTheme = project?.theme || 'Tema belum diisi';
  const activeValues = draftValues[activeStep] ?? {};

  const allFields = useMemo(() => steps.flatMap(step => step.sections.flatMap(section => section.fields.map(field => ({ ...field, step: step.step })))), []);
  const isFilled = (stepNumber: number, field: FieldDefinition) => field.table
    ? (structuredTables[stepNumber]?.[field.id] ?? []).some(row => field.table!.some(column => (row[column.id] ?? '').trim().length > 0))
    : (draftValues[stepNumber]?.[field.id] ?? '').trim().length > 0;
  const filledCount = allFields.filter(field => isFilled(field.step, field)).length;
  const completionPercent = Math.round((filledCount / allFields.length) * 100);
  const currentFields = currentStep.sections.flatMap(section => section.fields);
  const currentFilled = currentFields.filter(field => isFilled(activeStep, field)).length;
  const requiredMissing = currentFields.filter(field => field.required && !isFilled(activeStep, field));
  const currentTable = (fieldId: string) => structuredTables[activeStep]?.[fieldId] ?? [];
  const currentValidation = useMemo(() => {
    const issues: string[] = requiredMissing.map(field => `Lengkapi: ${field.label}.`);
    const nonEmptyRows = (fieldId: string) => currentTable(fieldId).filter(row => Object.values(row).some(value => (value ?? '').trim()));
    if (activeStep === 1) {
      const kpis = structuredTables[1]?.kpis ?? [];
      const kpiReport = validateKpiData(kpis);
      kpiReport.errors.forEach(err => issues.push(err));

      const rows = nonEmptyRows('pareto');
      const pPeriod = (draftValues[1]?.paretoPeriod ?? '').trim() || rows.find(r => (r.period ?? '').trim())?.period || '';
      if (!pPeriod) issues.push('Periode data analisis Pareto (pada bagian awal) wajib diisi.');

      const pUnit = (draftValues[1]?.paretoUnit ?? '').trim() || rows.find(r => (Number(r.level) || 1) === 1 && (r.unit ?? '').trim())?.unit || '';
      if (!pUnit) issues.push('Satuan wajib diisi pada Pareto Level 1.');

      const level1Rows = rows.filter(r => (Number(r.level) || 1) === 1 && (r.category ?? '').trim());
      if (level1Rows.length === 0) issues.push('Minimal ada satu kategori Pareto utama (Level 1) yang valid.');

      rows.forEach(row => {
        if (Object.values(row).some(v => (v ?? '').trim()) && !(row.category ?? '').trim()) issues.push('Setiap baris Pareto yang digunakan harus memiliki nama kategori masalah.');
        if ((row.category ?? '').trim() && !(row.value ?? '').trim()) issues.push(`Isi nilai untuk kategori Pareto “${row.category}”.`);
        if ((row.value ?? '').trim() && (!Number.isFinite(Number(row.value)) || Number(row.value) < 0)) issues.push(`Nilai kategori “${row.category || 'tanpa nama'}” harus berupa angka nol atau lebih.`);
      });

      const maxLvl = Math.max(1, ...rows.map(r => Number(r.level) || 1));
      for (let lvl = 1; lvl <= maxLvl; lvl++) {
        const rowsInLvl = rows.filter(r => (Number(r.level) || 1) === lvl && (r.category ?? '').trim());
        const names = rowsInLvl.map(r => r.category.trim().toLowerCase());
        const dups = names.filter((n, i) => names.indexOf(n) !== i);
        if (dups.length > 0) issues.push(`Kategori tidak boleh duplikat dalam Level ${lvl} (${[...new Set(dups)].join(', ')}).`);

        if (rowsInLvl.length > 1) {
          const sorted = [...rowsInLvl].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
          const topCat = sorted[0]?.category;
          const chosenCat = selectedParetoParents[lvl] && sorted.some(r => r.category === selectedParetoParents[lvl]) ? selectedParetoParents[lvl] : topCat;
          if (chosenCat && chosenCat !== topCat && !(draftValues[1]?.[`paretoReason${lvl}`] ?? '').trim()) {
            issues.push(`Alasan pemilihan kategori selain nilai tertinggi pada Level ${lvl} (“${chosenCat}”) wajib diisi.`);
          }
        }
      }

      for (let lvl = 2; lvl <= maxLvl; lvl++) {
        const parentCat = selectedParetoParents[lvl - 1];
        if (parentCat) {
          const parentRow = rows.find(r => (Number(r.level) || 1) === lvl - 1 && (r.category ?? '').trim().toLowerCase() === parentCat.trim().toLowerCase());
          const childRows = rows.filter(r => Number(r.level) === lvl && (r.parent ?? '').trim().toLowerCase() === parentCat.trim().toLowerCase());
          if (parentRow && childRows.length > 0) {
            const parentVal = Number(parentRow.value) || 0;
            const childSum = childRows.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
            if (Math.abs(parentVal - childSum) > 0.0001 && parentVal > 0) {
              issues.push(`Subtotal breakdown Level ${lvl} (${childSum.toLocaleString('id-ID')} ${pUnit}) berbeda dari nilai kategori induk “${parentCat}” (${parentVal.toLocaleString('id-ID')} ${pUnit}). Periksa kembali data Anda.`);
            }
          }
        }
      }

    }
    if (activeStep === 2) {
      const influential = nonEmptyRows('observations').filter(row => row.influential === 'Ya');
      if (influential.some(row => !(row.actual ?? '').trim())) issues.push('Observasi yang ditandai berpengaruh harus memiliki kondisi aktual.');
    }
    if (activeStep === 3) {
      const metric = (draftValues[3]?.targetMetric ?? '').trim();
      const unit = (draftValues[3]?.targetUnit ?? '').trim();
      const direction = (draftValues[3]?.targetDirection ?? '').trim();
      const targetVal = (draftValues[3]?.targetGoal ?? '').trim();
      const targetBasis = (draftValues[3]?.targetBasis ?? '').trim();
      const targetPeriod = (draftValues[3]?.targetPeriod ?? '').trim();

      if (!metric) issues.push('Nama indikator utama wajib diisi.');
      if (!unit) issues.push('Satuan indikator wajib diisi.');
      if (!direction) issues.push('Arah KPI / perbaikan indikator wajib ditentukan.');

      const activeTimeScale = (draftValues[3]?.timeScale || 'Bulan') as 'Bulan' | 'Minggu' | 'Hari' | 'Tahun';
      const rawRangeS = draftValues[3]?.rangeStart;
      const rawRangeE = draftValues[3]?.rangeEnd;
      const rangeS = activeTimeScale === 'Minggu'
        ? (rawRangeS && rawRangeS.includes('-W') ? rawRangeS : rawRangeS ? `2026-W${String(rawRangeS).padStart(2, '0')}` : '2026-W01')
        : (rawRangeS || (activeTimeScale === 'Bulan' ? '2026-01' : activeTimeScale === 'Hari' ? '2026-05-01' : '2022'));
      const rangeE = activeTimeScale === 'Minggu'
        ? (rawRangeE && rawRangeE.includes('-W') ? rawRangeE : rawRangeE ? `2026-W${String(rawRangeE).padStart(2, '0')}` : '2026-W08')
        : (rawRangeE || (activeTimeScale === 'Bulan' ? '2026-05' : activeTimeScale === 'Hari' ? '2026-05-14' : '2026'));

      const rangeValidation = validatePeriodRange(activeTimeScale, rangeS, rangeE);
      if (!rangeValidation.valid) {
        issues.push(`Rentang waktu baseline tidak valid: ${rangeValidation.error}`);
      }
      const periods = generatePeriodSequence(activeTimeScale, rangeS, rangeE);

      if (rangeValidation.valid && periods.length === 0) {
        issues.push('Rentang waktu baseline belum valid.');
      } else if (periods.length > 0) {
        const storedBaseline = structuredTables[3]?.baselinePeriods ?? [];
        const missingPeriods = periods.filter(p => {
          const stored = storedBaseline.find(r => r.periodKey === p.periodKey);
          return !stored || (stored.value ?? '').trim() === '';
        });
        if (missingPeriods.length > 0) {
          issues.push(`${missingPeriods.length} periode baseline belum diisi nilainya. Nilai kosong tidak boleh dianggap 0.`);
        }
        const invalidNums = storedBaseline.filter(r => (r.value ?? '').trim() !== '' && !Number.isFinite(Number(r.value)));
        if (invalidNums.length > 0) {
          issues.push(`${invalidNums.length} nilai baseline harus berupa angka numerik valid.`);
        }
      }

      if (!targetVal) {
        issues.push('Nilai target sasaran yang ingin dicapai wajib diisi.');
      } else if (!Number.isFinite(Number(targetVal))) {
        issues.push('Nilai target sasaran harus berupa angka numerik valid.');
      }

      if (!targetPeriod) {
        issues.push('Periode target sasaran wajib diisi.');
      }

      if (!targetBasis) {
        issues.push('Landasan penetapan target wajib dipilih.');
      }

      // Direction check warning
      if (targetVal && Number.isFinite(Number(targetVal))) {
        const storedBaseline = structuredTables[3]?.baselinePeriods ?? [];
        const validBaseline = storedBaseline
          .map(r => (r.value ?? '').trim())
          .filter(v => v !== '' && Number.isFinite(Number(v)))
          .map(Number);
        if (validBaseline.length > 0) {
          const avg = validBaseline.reduce((a, b) => a + b, 0) / validBaseline.length;
          const tNum = Number(targetVal);
          if (direction === 'Semakin rendah semakin baik' && tNum >= avg) {
            issues.push(`Peringatan arah target: Nilai target (${tNum}) lebih besar atau sama dengan baseline rata-rata (${avg.toFixed(2)}), padahal arah KPI adalah semakin rendah semakin baik.`);
          } else if (direction === 'Semakin tinggi semakin baik' && tNum <= avg) {
            issues.push(`Peringatan arah target: Nilai target (${tNum}) lebih kecil atau sama dengan baseline rata-rata (${avg.toFixed(2)}), padahal arah KPI adalah semakin tinggi semakin baik.`);
          }
        }
      }
    }
    if (activeStep === 4) {
      const influential = (structuredTables[2]?.observations ?? []).filter(
        row => (row.influential ?? '').trim() === 'Ya' && ((row.actual ?? '').trim() || (row.object ?? '').trim())
      );
      const paths = (structuredTables[4]?.whyAnalysisPaths ?? []) as any[];
      const legacyWhyRows = nonEmptyRows('whyWhy');

      // Check coverage of Step 2 influential observations in Why Analysis using ID-first with text fallback
      const missingActuals = influential.filter(obs => {
        const obsId = (obs.id || '').trim().toLowerCase();
        const actualText = (obs.actual || '').trim().toLowerCase();
        const objectText = (obs.object || '').trim().toLowerCase();
        const combined = `${objectText}: ${actualText}`.trim().toLowerCase();

        const coveredInPaths = paths.some(p => {
          const pId = (p.sourceActualId || '').trim().toLowerCase();
          if (obsId && pId && obsId === pId) return true;
          const pText = (p.sourceActualText || '').trim().toLowerCase();
          if (actualText && pText && (pText === actualText || pText.includes(actualText) || actualText.includes(pText))) return true;
          if (combined && pText && (pText === combined || pText.includes(combined))) return true;
          return false;
        });

        if (coveredInPaths) return false;

        // Fallback: check legacy whyWhy table
        const coveredInLegacy = legacyWhyRows.some(row => {
          const rowActual = (row.actual ?? '').trim().toLowerCase();
          return rowActual && (rowActual === actualText || rowActual.includes(actualText) || actualText.includes(rowActual));
        });

        return !coveredInLegacy;
      });

      if (missingActuals.length > 0) {
        issues.push(`${missingActuals.length} kondisi aktual berpengaruh dari Step 2 belum ditelusuri di Why Analysis (${missingActuals.map(a => a.actual || a.object).join(', ')}).`);
      }

      // Check that every analysis path has a source actual condition
      if (paths.some(p => !(p.sourceActualText ?? '').trim() && !(p.sourceActualId ?? '').trim())) {
        issues.push('Terdapat jalur Why Analysis yang belum ditautkan ke rujukan kondisi aktual Step 2.');
      }

      // Check root causes presence & completeness
      const roots = (structuredTables[4]?.rootCauses ?? []).filter(row => (row.rootCause ?? '').trim());
      if (roots.length === 0 && (paths.length > 0 || influential.length > 0)) {
        issues.push('Belum ada temuan akar masalah yang didaftarkan pada Tab Akar Penyebab untuk diteruskan ke Step 5.');
      }
      if (nonEmptyRows('rootCauses').some(row => !(row.rootCause ?? '').trim())) {
        issues.push('Setiap baris akar masalah wajib memiliki uraian akar masalah.');
      }

      // Check for root causes needing review
      const needsReviewRoots = roots.filter(r => r.needsReview);
      if (needsReviewRoots.length > 0) {
        issues.push(`${needsReviewRoots.length} akar masalah ditandai perlu peninjauan ulang karena jalur Why Analysis rujukan telah berubah/dihapus.`);
      }

      // Check that verified root causes include verification evidence
      const unverifiedWithProof = roots.filter(
        r => r.status === 'Didukung bukti' && !(r.verificationEvidence ?? r.verification ?? '').trim()
      );
      if (unverifiedWithProof.length > 0) {
        issues.push(`${unverifiedWithProof.length} akar masalah berstatus “Didukung bukti” belum mencantumkan bukti verifikasi pengujian lapangan.`);
      }
    }
    if (activeStep === 5) {
      const roots = (structuredTables[4]?.rootCauses ?? []).filter(row => (row.rootCause ?? '').trim());
      const alternatives = structuredTables[5]?.solutionAlternatives ?? [];
      const decisions = structuredTables[5]?.evaluations ?? [];
      const actionPlans = structuredTables[5]?.actionPlan ?? [];
      const step5Issues = validateStep5Issues(roots, alternatives, decisions, actionPlans);
      step5Issues.forEach(err => issues.push(err));
    }
    if (activeStep === 6) {
      const step5Plans = structuredTables[5]?.actionPlan ?? [];
      const implRaw = (structuredTables[6]?.implementationStatus ?? []) as any[];
      const persistedImpl: Step6ImplementationItem[] = implRaw.map((row: any, idx: number) => {
        let trialObj = row.trial;
        if (!trialObj && typeof row.trialJson === 'string') {
          try {
            trialObj = JSON.parse(row.trialJson);
          } catch {
            trialObj = undefined;
          }
        }
        return {
          id: row.id || `impl-persisted-${idx + 1}`,
          actionPlanId: (row.actionPlanId || '').trim(),
          actionName: row.actionName || row.action || `Tindakan #${idx + 1}`,
          rootCauseNames: Array.isArray(row.rootCauseNames) ? row.rootCauseNames : row.rootCause ? [row.rootCause] : [],
          plannedPic: row.plannedPic || row.pic || '',
          plannedDate: row.plannedDate || '',
          actualPic: row.actualPic || row.pic || '',
          actualDate: row.actualDate || '',
          status: normalizeImplementationStatus(row.status),
          actualResult: row.actualResult || row.result || '',
          obstacles: row.obstacles || '',
          followUp: row.followUp || '',
          evidenceUrl: row.evidenceUrl || row.evidence || '',
          trial: trialObj || {
            hasTrial: false,
            trialDate: '',
            trialPic: '',
            trialParameters: '',
            trialResult: '',
            trialFollowUp: '',
            trialEvidenceUrl: ''
          },
          needsReview: Boolean(row.needsReview),
          reviewReason: row.reviewReason || undefined,
          isOrphaned: Boolean(row.isOrphaned),
          legacyReferenceFlag: Boolean(row.legacyReferenceFlag),
          sourceSnapshotHash: row.sourceSnapshotHash || undefined
        };
      });
      // Do NOT fabricate missing Step 6 rows from Step 5 during validation; check persisted rows honestly
      const evaluatedImpl = persistedImpl.length > 0 ? syncStep6Implementations(step5Plans, persistedImpl) : [];
      const firstBa = structuredTables[6]?.beforeAfter?.[0];
      const beforeInfo: Step6BeforeData = {
        indicatorId: draftValues[6]?.beforeIndicatorId || firstBa?.indicatorId || STEP3_MAIN_INDICATOR_ID,
        indicator: draftValues[3]?.targetMetric || '',
        baseline: draftValues[3]?.targetBaseline || '',
        target: draftValues[3]?.targetGoal || '',
        unit: draftValues[3]?.targetUnit || '',
        direction: draftValues[3]?.targetDirection || '',
        period: draftValues[3]?.targetPeriod || '',
        description: draftValues[6]?.beforeDescription || '',
        evidenceUrl: draftValues[6]?.beforeEvidenceUrl || '',
        notes: draftValues[6]?.beforeNotes || ''
      };
      const afterInfo: Step6AfterData = {
        indicatorId: draftValues[6]?.afterIndicatorId || firstBa?.indicatorId || STEP3_MAIN_INDICATOR_ID,
        indicator: draftValues[3]?.targetMetric || '',
        baselineValue: draftValues[3]?.targetBaseline || '',
        targetValue: draftValues[3]?.targetGoal || '',
        unit: draftValues[3]?.targetUnit || '',
        afterValue: draftValues[6]?.afterValue || firstBa?.after || '',
        period: draftValues[6]?.afterPeriod || firstBa?.period || '',
        source: draftValues[6]?.afterSource || firstBa?.source || '',
        evidenceUrl: draftValues[6]?.afterEvidenceUrl || '',
        notes: draftValues[6]?.afterNotes || firstBa?.condition || ''
      };
      const step6Issues = validateStep6Issues(step5Plans, evaluatedImpl, beforeInfo, afterInfo);
      step6Issues.forEach(err => issues.push(err));
    }
    return [...new Set(issues)];
    // Validation depends on current step's fields and structured rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStep, draftValues, structuredTables, requiredMissing]);

  const getParetoPreviewRows = (rows: StructuredRow[]) => {
    const validRows = rows.map((row, index) => ({ row, index, numericValue: Number(row.value) }))
      .filter(item => (item.row.value ?? '').trim() !== '' && Number.isFinite(item.numericValue) && item.numericValue >= 0 && (item.row.category ?? '').trim());
    const sorted = [...validRows].sort((a, b) => b.numericValue - a.numericValue);
    const total = sorted.reduce((sum, item) => sum + item.numericValue, 0);
    let cumulative = 0;
    return { rows: sorted.map(item => {
      const share = total > 0 ? item.numericValue / total * 100 : 0;
      cumulative += share;
      return { ...item, share, cumulative };
    }), total, hasValues: validRows.length > 0 };
  };

  const updateTableCell = (fieldId: string, rowIndex: number, columnId: string, value: string) => {
    setStructuredTables(previous => {
      const rows = [...(previous[activeStep]?.[fieldId] ?? [])];
      rows[rowIndex] = { ...(rows[rowIndex] ?? {}), [columnId]: value };
      return { ...previous, [activeStep]: { ...(previous[activeStep] ?? {}), [fieldId]: rows } };
    });
  };

  const updateSlideBlock = (slideId: string, blockId: string, patch: Partial<SlideBlock>) => {
    updateSlide(slideId, {
      blocks: (activeSlides.find(s => s.id === slideId)?.blocks ?? []).map(b => b.id === blockId ? { ...b, ...patch } : b)
    });
  };

  const addTableRow = (fieldId: string) => {
    setStructuredTables(previous => ({ ...previous, [activeStep]: { ...(previous[activeStep] ?? {}), [fieldId]: [...(previous[activeStep]?.[fieldId] ?? []), { id: createId() }] } }));
  };

  const removeTableRow = (fieldId: string, rowIndex: number) => {
    setStructuredTables(previous => {
      const rows = (previous[activeStep]?.[fieldId] ?? []).filter((_, index) => index !== rowIndex);
      return { ...previous, [activeStep]: { ...(previous[activeStep] ?? {}), [fieldId]: rows } };
    });
  };

  // Step 2 Bagian A: Alur Proses helpers
  const moveProcessFlowRow = (index: number, direction: -1 | 1) => {
    setStructuredTables(previous => {
      const current = previous[2]?.processFlow && previous[2].processFlow.length > 0
        ? [...previous[2].processFlow]
        : [{ id: createId(), sequence: '1', activity: '', condition: '', critical: '' }];

      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return previous;

      const copy = [...current];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;

      const updated = copy.map((row, idx) => ({
        ...row,
        sequence: String(idx + 1)
      }));

      return {
        ...previous,
        2: { ...(previous[2] ?? {}), processFlow: updated }
      };
    });
  };

  const addProcessFlowRow = () => {
    setStructuredTables(previous => {
      const current = previous[2]?.processFlow && previous[2].processFlow.length > 0
        ? [...previous[2].processFlow]
        : [{ id: createId(), sequence: '1', activity: '', condition: '', critical: '' }];

      const newRow: StructuredRow = {
        id: createId(),
        sequence: String(current.length + 1),
        activity: '',
        condition: '',
        critical: ''
      };

      return {
        ...previous,
        2: { ...(previous[2] ?? {}), processFlow: [...current, newRow] }
      };
    });
  };

  const removeProcessFlowRow = (index: number) => {
    const current = structuredTables[2]?.processFlow ?? [];
    if (current.length <= 1) {
      onShowNotice('Minimal satu baris alur proses harus tersedia.');
      return;
    }
    setStructuredTables(previous => {
      const rows = previous[2]?.processFlow ?? [];
      if (rows.length <= 1) return previous;
      const filtered = rows.filter((_, idx) => idx !== index);
      const updated = filtered.map((row, idx) => ({
        ...row,
        sequence: String(idx + 1)
      }));
      return {
        ...previous,
        2: { ...(previous[2] ?? {}), processFlow: updated }
      };
    });
  };

  const updateProcessFlowCell = (index: number, columnId: string, value: string) => {
    setStructuredTables(previous => {
      const current = previous[2]?.processFlow && previous[2].processFlow.length > 0
        ? [...previous[2].processFlow]
        : [{ id: createId(), sequence: '1', activity: '', condition: '', critical: '' }];

      const targetRow: StructuredRow = current[index]
        ? { ...current[index] }
        : { id: createId(), sequence: String(index + 1), activity: '', condition: '', critical: '' };

      targetRow[columnId] = value;
      if (!targetRow.id) targetRow.id = createId();
      targetRow.sequence = String(index + 1);
      current[index] = targetRow;

      return {
        ...previous,
        2: { ...(previous[2] ?? {}), processFlow: current }
      };
    });
  };

  // Step 2 Bagian B: Observasi Kondisi Aktual (4M+1E) helpers
  const addObservationRow = () => {
    setStructuredTables(prev => {
      const current = prev[2]?.observations ?? [];
      const newRow: StructuredRow = {
        id: createId(),
        factor: '',
        object: '',
        standard: '',
        actual: '',
        placeDate: '',
        pic: '',
        influential: '',
        evidence: ''
      };
      return {
        ...prev,
        2: { ...(prev[2] ?? {}), observations: [...current, newRow] }
      };
    });
  };

  const removeObservationRow = (index: number) => {
    setStructuredTables(prev => {
      const current = prev[2]?.observations ?? [];
      if (current.length <= 1) {
        return {
          ...prev,
          2: {
            ...(prev[2] ?? {}),
            observations: [{ id: createId(), factor: '', object: '', standard: '', actual: '', placeDate: '', pic: '', influential: '', evidence: '' }]
          }
        };
      }
      return {
        ...prev,
        2: { ...(prev[2] ?? {}), observations: current.filter((_, idx) => idx !== index) }
      };
    });
    onShowNotice('Kartu observasi berhasil dihapus.');
  };

  const updateObservationCell = (index: number, columnId: string, value: string) => {
    setStructuredTables(prev => {
      const current = prev[2]?.observations && prev[2].observations.length > 0
        ? [...prev[2].observations]
        : [{ id: createId(), factor: '', object: '', standard: '', actual: '', placeDate: '', pic: '', influential: '', evidence: '' }];

      const targetRow: StructuredRow = current[index]
        ? { ...current[index] }
        : { id: createId(), factor: '', object: '', standard: '', actual: '', placeDate: '', pic: '', influential: '', evidence: '' };

      targetRow[columnId] = value;
      if (!targetRow.id) targetRow.id = createId();
      current[index] = targetRow;

      return {
        ...prev,
        2: { ...(prev[2] ?? {}), observations: current }
      };
    });
  };

  const updateObservationMultipleCells = (index: number, updates: Record<string, string>) => {
    setStructuredTables(prev => {
      const current = prev[2]?.observations && prev[2].observations.length > 0
        ? [...prev[2].observations]
        : [{ id: createId(), factor: '', object: '', standard: '', actual: '', placeDate: '', pic: '', influential: '', evidence: '' }];

      const targetRow: StructuredRow = current[index]
        ? { ...current[index] }
        : { id: createId(), factor: '', object: '', standard: '', actual: '', placeDate: '', pic: '', influential: '', evidence: '' };

      Object.assign(targetRow, updates);
      if (!targetRow.id) targetRow.id = createId();
      current[index] = targetRow;

      return {
        ...prev,
        2: { ...(prev[2] ?? {}), observations: current }
      };
    });
  };

  const handleEvidenceImageUpload = (index: number, file: File) => {
    if (!file.type.startsWith('image/')) {
      onShowNotice('File yang dipilih harus berupa file gambar/foto (JPG, PNG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        // Compress/resize to a max dimension of 1200px to avoid localStorage quota issues while maintaining high clarity
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          updateObservationMultipleCells(index, {
            evidence: dataUrl,
            evidenceName: file.name
          });
          onShowNotice('Foto bukti pengamatan berhasil dilampirkan.');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        updateObservationMultipleCells(index, {
          evidence: compressed,
          evidenceName: file.name
        });
        onShowNotice('Foto bukti pengamatan berhasil dilampirkan.');
      };
      img.onerror = () => {
        onShowNotice('Gagal memproses gambar. Silakan gunakan format file gambar lainnya.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      onShowNotice('Gagal membaca file gambar.');
    };
    reader.readAsDataURL(file);
  };

  const step1Rows = structuredTables[1] ?? {};
  const kpiRows = step1Rows.kpis ?? [];
  const paretoRowsRaw = step1Rows.pareto ?? [];
  const paretoRows: StructuredRow[] = useMemo(() => {
    return paretoRowsRaw.map((r, idx) => ({
      ...r,
      id: r.id || `p-${r.level || 1}-${idx}`
    }));
  }, [paretoRowsRaw]);

  const paretoPeriod = (draftValues[1]?.paretoPeriod ?? '').trim() || paretoRows.find(r => (r.period ?? '').trim())?.period || '';
  const paretoUnit = (draftValues[1]?.paretoUnit ?? '').trim() || paretoRows.find(r => (Number(r.level) || 1) === 1 && (r.unit ?? '').trim())?.unit || '';
  const paretoMaxLevel = Math.max(1, ...paretoRows.map(row => Number(row.level) || 1));

  const updateStep1Row = (fieldId: string, rowIndex: number, columnId: string, value: string) => updateTableCell(fieldId, rowIndex, columnId, value);

  const getParetoRowsForLevel = (level: number): StructuredRow[] => {
    if (level === 1) return paretoRows.filter(r => (Number(r.level) || 1) === 1);
    const parentName = getActiveSelectedForLevel(level - 1);
    if (!parentName) return [];
    return paretoRows.filter(r => Number(r.level) === level && (r.parent ?? '').trim().toLowerCase() === parentName.trim().toLowerCase());
  };

  const getParetoChildren = (level: number) => {
    return getParetoRowsForLevel(level).map((row, index) => ({ row, index }));
  };

  const computeLevelPareto = (rows: StructuredRow[]) => {
    const sorted = [...rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const total = sorted.reduce((sum, r) => {
      const val = Number(r.value);
      return sum + (Number.isFinite(val) && val >= 0 ? val : 0);
    }, 0);
    let runCum = 0;
    const items = sorted.map(row => {
      const val = Number(row.value);
      const num = Number.isFinite(val) && val >= 0 ? val : 0;
      const share = total > 0 ? (num / total) * 100 : 0;
      runCum += share;
      return {
        row,
        numericValue: num,
        share,
        cumulative: Math.min(100, runCum)
      };
    });
    return { items, total, hasValues: total > 0 };
  };

  const getActiveSelectedForLevel = (level: number): string => {
    let rows: StructuredRow[] = [];
    if (level === 1) {
      rows = paretoRows.filter(r => (Number(r.level) || 1) === 1);
    } else {
      const parentName = getActiveSelectedForLevel(level - 1);
      if (!parentName) return '';
      rows = paretoRows.filter(r => Number(r.level) === level && (r.parent ?? '').trim().toLowerCase() === parentName.trim().toLowerCase());
    }
    const sorted = [...rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const top = sorted.find(r => (r.category ?? '').trim())?.category || sorted[0]?.category || '';
    const explicit = selectedParetoParents[level];
    if (explicit && sorted.some(r => r.id === explicit || (r.category ?? '').trim().toLowerCase() === explicit.trim().toLowerCase())) {
      const matched = sorted.find(r => r.id === explicit || (r.category ?? '').trim().toLowerCase() === explicit.trim().toLowerCase());
      return matched?.category ?? explicit;
    }
    return top;
  };

  const isTopCategorySelected = (level: number): boolean => {
    const rows = getParetoRowsForLevel(level);
    const sorted = [...rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const top = sorted.find(r => (r.category ?? '').trim())?.category || sorted[0]?.category || '';
    if (!top || sorted.length <= 1) return true;
    const active = getActiveSelectedForLevel(level);
    return !active || active.trim().toLowerCase() === top.trim().toLowerCase();
  };

  const selectedParentForLevel = (level: number) => getActiveSelectedForLevel(level);

  // Dynamic template slides for Step 1
  const step1Templates = useMemo(() => {
    if (activeStep !== 1) return [];
    return getStep1TemplateSlides(
      kpiRows,
      paretoRows,
      paretoMaxLevel,
      selectedParetoParents,
      slidesByStep[1] ?? []
    );
  }, [activeStep, kpiRows, paretoRows, paretoMaxLevel, selectedParetoParents, slidesByStep]);

  const step1CustomSlides = useMemo(() => {
    if (activeStep !== 1) return [];
    return (slidesByStep[1] ?? []).filter(s => !s.templateType && !s.id.startsWith('step1-tmpl-'));
  }, [activeStep, slidesByStep]);

  const activeSlides: RisalahSlide[] = useMemo(() => {
    if (activeStep === 1) {
      return [...step1Templates, ...step1CustomSlides];
    }
    return slidesByStep[activeStep] ?? [];
  }, [activeStep, step1Templates, step1CustomSlides, slidesByStep]);

  const activeSlide: RisalahSlide = activeSlides.find(slide => slide.id === activeSlideId) ?? activeSlides[0] ?? defaultSlide(currentStep);

  useEffect(() => {
    if (activeStep === 1) {
      if (!activeSlides.some(slide => slide.id === activeSlideId) && activeSlides.length > 0) {
        setActiveSlideId(activeSlides[0].id);
      }
    } else {
      if (!slidesByStep[activeStep]?.length) {
        const first = defaultSlide(currentStep);
        setSlidesByStep(previous => previous[activeStep]?.length ? previous : { ...previous, [activeStep]: [first] });
        setActiveSlideId(first.id);
      } else if (!slidesByStep[activeStep].some(slide => slide.id === activeSlideId)) {
        setActiveSlideId(slidesByStep[activeStep][0].id);
      }
    }
  }, [activeStep, activeSlides, activeSlideId, currentStep, slidesByStep]);

  const updateParetoRowById = (rowId: string, columnId: string, value: string) => {
    setStructuredTables(previous => {
      const rows: StructuredRow[] = (previous[1]?.pareto ?? []).map((r, idx) => ({ ...r, id: r.id || `p-${r.level || 1}-${idx}` }));
      const target = rows.find(r => r.id === rowId);
      if (!target) return previous;
      const prevCat = target.category ?? '';
      const updatedRows: StructuredRow[] = rows.map(r => {
        if (r.id === rowId) {
          return { ...r, [columnId]: value };
        }
        if (columnId === 'category' && prevCat && (r.parent ?? '').trim().toLowerCase() === prevCat.trim().toLowerCase()) {
          return { ...r, parent: value };
        }
        return r;
      });
      return { ...previous, 1: { ...(previous[1] ?? {}), pareto: updatedRows } };
    });
    if (columnId === 'category') {
      const target = paretoRows.find(r => r.id === rowId);
      const prevCat = target?.category ?? '';
      if (prevCat && prevCat !== value) {
        setSelectedParetoParents(previous =>
          Object.fromEntries(
            Object.entries(previous).map(([lvl, name]) => [lvl, name.toLowerCase() === prevCat.toLowerCase() ? value : name])
          )
        );
      }
    }
  };

  const handleUpdateParetoUnit = (newUnit: string) => {
    setDraftValues(previous => ({
      ...previous,
      1: { ...(previous[1] ?? {}), paretoUnit: newUnit }
    }));
    setStructuredTables(previous => ({
      ...previous,
      1: {
        ...(previous[1] ?? {}),
        pareto: (previous[1]?.pareto ?? []).map(r => ({ ...r, unit: newUnit }))
      }
    }));
  };

  const handleUpdateParetoPeriod = (newPeriod: string) => {
    setDraftValues(previous => ({
      ...previous,
      1: { ...(previous[1] ?? {}), paretoPeriod: newPeriod }
    }));
    setStructuredTables(previous => ({
      ...previous,
      1: {
        ...(previous[1] ?? {}),
        pareto: (previous[1]?.pareto ?? []).map(r => ({ ...r, period: newPeriod }))
      }
    }));
  };

  const addParetoRowToLevel = (level: number) => {
    const parent = level === 1 ? '' : getActiveSelectedForLevel(level - 1);
    setStructuredTables(previous => {
      const rows: StructuredRow[] = (previous[1]?.pareto ?? []).map((r, idx) => ({ ...r, id: r.id || `p-${r.level || 1}-${idx}` }));
      const newRow: StructuredRow = {
        id: createId(),
        level: String(level),
        parent,
        category: '',
        value: '',
        unit: paretoUnit,
        period: paretoPeriod
      };
      return { ...previous, 1: { ...(previous[1] ?? {}), pareto: [...rows, newRow] } };
    });
  };

  const removeParetoRowById = (rowId: string) => {
    setStructuredTables(previous => {
      const rows: StructuredRow[] = (previous[1]?.pareto ?? []).map((r, idx) => ({ ...r, id: r.id || `p-${r.level || 1}-${idx}` }));
      const target = rows.find(r => r.id === rowId);
      const targetCategory = (target?.category ?? '').trim().toLowerCase();
      const toRemove = new Set<string>([rowId]);
      if (targetCategory) {
        const removeChildren = (parentName: string) => {
          rows.forEach(r => {
            if ((r.parent ?? '').trim().toLowerCase() === parentName) {
              toRemove.add(r.id);
              if ((r.category ?? '').trim()) removeChildren(r.category.trim().toLowerCase());
            }
          });
        };
        removeChildren(targetCategory);
      }
      return { ...previous, 1: { ...(previous[1] ?? {}), pareto: rows.filter(r => !toRemove.has(r.id)) } };
    });
  };

  const removeParetoLevel = (level: number) => {
    if (level <= 1) return;
    setStructuredTables(previous => ({
      ...previous,
      1: {
        ...(previous[1] ?? {}),
        pareto: (previous[1]?.pareto ?? []).filter(row => Number(row.level) < level)
      }
    }));
    setDraftValues(previous => {
      const values = { ...(previous[1] ?? {}) };
      Object.keys(values).filter(key => (key.startsWith('paretoTitle') || key.startsWith('paretoReason')) && Number(key.replace(/\D/g, '')) >= level).forEach(key => delete values[key]);
      return { ...previous, 1: values };
    });
    setSelectedParetoParents(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => Number(key) < level)));
  };

  const addNextBreakdownLevel = () => {
    const nextLevel = paretoMaxLevel + 1;
    const parentName = getActiveSelectedForLevel(nextLevel - 1);
    if (!parentName) {
      onShowNotice(`Pilih kategori pada Level ${nextLevel - 1} terlebih dahulu untuk menjadi induk breakdown.`);
      return;
    }
    addParetoRowToLevel(nextLevel);
  };
  const getLinkedOptions = (field: FieldDefinition, column: TableColumn): string[] => {
    if (activeStep === 4 && field.id === 'whyWhy' && column.id === 'actual') {
      return [...new Set((structuredTables[2]?.observations ?? []).filter(row => row.influential === 'Ya').map(row => (row.actual ?? '').trim()).filter(Boolean))];
    }
    if (activeStep === 5 && ['solutionAlternatives', 'actionPlan'].includes(field.id) && column.id === 'rootCause') {
      return [...new Set((structuredTables[4]?.rootCauses ?? []).map(row => (row.rootCause ?? '').trim()).filter(Boolean))];
    }
    if (activeStep === 6 && field.id === 'implementationStatus' && column.id === 'action') {
      return [...new Set((structuredTables[5]?.actionPlan ?? []).map(row => (row.what ?? '').trim()).filter(Boolean))];
    }
    return column.options ?? [];
  };
  const renderCellInput = (field: FieldDefinition, row: StructuredRow, rowIndex: number, column: TableColumn) => {
    const options = getLinkedOptions(field, column);
    const value = row[column.id] ?? '';
    if (options.length > 0) return <select aria-label={`${column.label}, baris ${rowIndex + 1}`} value={value} onChange={event => updateTableCell(field.id, rowIndex, column.id, event.target.value)} className="w-full min-w-0 rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"><option value="">Pilih {column.label.toLowerCase()}...</option>{options.map(option => <option key={option} value={option}>{option}</option>)}</select>;
    return <input aria-label={`${column.label}, baris ${rowIndex + 1}`} type={column.inputType ?? 'text'} value={value} onChange={event => updateTableCell(field.id, rowIndex, column.id, event.target.value)} placeholder={column.placeholder} className="w-full min-w-0 rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none focus:border-[#008FA8]" />;
  };
  const renderGenericTable = (field: FieldDefinition) => {
    const rows = structuredTables[activeStep]?.[field.id] ?? [];
    return <div className="space-y-3">
      {/* Small screens use labeled row cards so fields remain readable; wide screens retain the spreadsheet-like table. */}
      <div className="space-y-2 md:hidden">
        {rows.map((row, rowIndex) => <div key={rowIndex} className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-3 space-y-3">
          <div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#526477]">Baris {rowIndex + 1}</span><button type="button" onClick={() => removeTableRow(field.id, rowIndex)} className="text-[11px] font-semibold text-rose-600">Hapus</button></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{field.table?.map(column => <label key={column.id} className="block min-w-0"><span className="mb-1 block text-[11px] font-semibold text-[#526477]">{column.label}</span>{renderCellInput(field, row, rowIndex, column)}</label>)}</div>
        </div>)}
        {rows.length === 0 && <div className="rounded-xl border border-dashed border-[#DCE5EC] px-4 py-6 text-center text-xs text-[#94A3B8]">Belum ada data. Tambahkan baris untuk mulai mengisi.</div>}
      </div>
      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#DCE5EC]"><table className="min-w-full border-collapse text-left text-xs"><thead className="bg-[#F8FAFC]"><tr>{field.table?.map(column => <th key={column.id} className="border-b border-r border-[#E8EEF3] px-3 py-2.5 font-semibold text-[#526477] whitespace-nowrap">{column.label}</th>)}<th className="border-b border-[#E8EEF3] px-3 py-2.5 text-[#526477]">Aksi</th></tr></thead><tbody>
        {rows.map((row, rowIndex) => <tr key={rowIndex} className="align-top">{field.table?.map(column => <td key={column.id} className="min-w-[145px] border-b border-r border-[#EEF2F6] p-1.5">{renderCellInput(field, row, rowIndex, column)}</td>)}<td className="border-b border-[#EEF2F6] p-1.5"><button type="button" onClick={() => removeTableRow(field.id, rowIndex)} className="rounded-lg px-2 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50">Hapus</button></td></tr>)}
        {rows.length === 0 && <tr><td colSpan={(field.table?.length ?? 0) + 1} className="px-4 py-5 text-center text-xs text-[#94A3B8]">Belum ada data. Klik “Tambah baris” untuk mulai mengisi.</td></tr>}
      </tbody></table></div>
      <button type="button" onClick={() => addTableRow(field.id)} className="inline-flex items-center gap-2 rounded-full border border-[#B8E2E8] bg-[#F0FAFB] px-3 py-2 text-xs font-semibold text-[#006F80] hover:bg-[#E3F6F8]">+ Tambah baris</button>
    </div>;
  };

  const renderProcessFlowTable = (field: FieldDefinition) => {
    const rawRows = structuredTables[2]?.processFlow;
    const rows = (rawRows && rawRows.length > 0)
      ? rawRows
      : [{ id: 'pf-init-1', sequence: '1', activity: '', condition: '', critical: '' }];

    return (
      <div className="space-y-3">
        {/* Small screens: Card layout */}
        <div className="space-y-3 md:hidden">
          {rows.map((row, index) => {
            const rowId = row.id || `pf-${index + 1}`;
            const isCritical = (row.critical ?? '').trim() === 'Ya';
            return (
              <div
                key={rowId}
                className={`rounded-xl border p-3.5 space-y-3 transition ${
                  isCritical ? 'border-amber-300 bg-amber-50/40' : 'border-[#DCE5EC] bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#E8EEF3] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#008FA8] text-xs font-bold text-white shadow-2xs">
                      {index + 1}
                    </span>
                    <span className="text-xs font-bold text-[#243447]">
                      Proses #{index + 1}
                    </span>
                    {isCritical && (
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Titik Kritis
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveProcessFlowRow(index, -1)}
                      disabled={index === 0}
                      title={index === 0 ? 'Sudah berada di urutan pertama' : 'Pindahkan baris ke atas'}
                      aria-label={`Pindahkan proses ${index + 1} ke atas`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9] hover:text-[#1E293B] disabled:opacity-30 disabled:cursor-not-allowed transition"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveProcessFlowRow(index, 1)}
                      disabled={index === rows.length - 1}
                      title={index === rows.length - 1 ? 'Sudah berada di urutan terakhir' : 'Pindahkan baris ke bawah'}
                      aria-label={`Pindahkan proses ${index + 1} ke bawah`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9] hover:text-[#1E293B] disabled:opacity-30 disabled:cursor-not-allowed transition"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeProcessFlowRow(index)}
                      disabled={rows.length <= 1}
                      title={rows.length <= 1 ? 'Minimal satu baris alur proses harus tersedia' : 'Hapus baris alur proses'}
                      aria-label={`Hapus proses ${index + 1}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-[#526477]">
                      Nama Proses <span className="text-rose-600">*</span>
                    </span>
                    <input
                      value={row.activity ?? ''}
                      onChange={e => updateProcessFlowCell(index, 'activity', e.target.value)}
                      placeholder="Contoh: Penerimaan Material, Stamping, Welding, Inspeksi"
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none focus:border-[#008FA8]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-[#526477]">
                      Kondisi / Temuan Proses
                    </span>
                    <input
                      value={row.condition ?? ''}
                      onChange={e => updateProcessFlowCell(index, 'condition', e.target.value)}
                      placeholder="Kondisi normal atau temuan aktual pada proses"
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none focus:border-[#008FA8]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-[#526477]">
                      Titik Kritis?
                    </span>
                    <select
                      value={row.critical ?? ''}
                      onChange={e => updateProcessFlowCell(index, 'critical', e.target.value)}
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                    >
                      <option value="">Pilih...</option>
                      <option value="Ya">Ya (Titik Kritis)</option>
                      <option value="Tidak">Tidak</option>
                    </select>
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Wide screens: Table layout */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-[#DCE5EC] bg-white shadow-2xs">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead className="bg-[#F8FAFC]">
              <tr>
                <th className="w-16 border-b border-r border-[#E8EEF3] px-3 py-2.5 text-center font-bold text-[#526477] whitespace-nowrap">
                  Urutan
                </th>
                <th className="min-w-[220px] border-b border-r border-[#E8EEF3] px-3 py-2.5 font-bold text-[#526477]">
                  Nama Proses
                </th>
                <th className="min-w-[260px] border-b border-r border-[#E8EEF3] px-3 py-2.5 font-bold text-[#526477]">
                  Kondisi / Temuan Proses
                </th>
                <th className="w-36 min-w-[120px] border-b border-r border-[#E8EEF3] px-3 py-2.5 text-center font-bold text-[#526477]">
                  Titik Kritis?
                </th>
                <th className="w-36 border-b border-[#E8EEF3] px-3 py-2.5 text-center font-bold text-[#526477] whitespace-nowrap">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6]">
              {rows.map((row, index) => {
                const rowId = row.id || `pf-${index + 1}`;
                const isCritical = (row.critical ?? '').trim() === 'Ya';
                return (
                  <tr key={rowId} className={`transition ${isCritical ? 'bg-amber-50/30' : 'hover:bg-[#F8FAFC]'}`}>
                    {/* Urutan Otomatis */}
                    <td className="border-r border-[#EEF2F6] px-3 py-2 text-center align-middle">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#E8F7F9] font-black text-[#006F80] text-xs">
                        {index + 1}
                      </span>
                    </td>

                    {/* Nama Proses */}
                    <td className="border-r border-[#EEF2F6] p-2 align-middle">
                      <input
                        value={row.activity ?? ''}
                        onChange={e => updateProcessFlowCell(index, 'activity', e.target.value)}
                        placeholder="Contoh: Penerimaan Material, Stamping, Welding..."
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </td>

                    {/* Kondisi / Temuan Proses */}
                    <td className="border-r border-[#EEF2F6] p-2 align-middle">
                      <input
                        value={row.condition ?? ''}
                        onChange={e => updateProcessFlowCell(index, 'condition', e.target.value)}
                        placeholder="Kondisi normal atau temuan aktual pada proses"
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </td>

                    {/* Titik Kritis? */}
                    <td className="border-r border-[#EEF2F6] p-2 align-middle text-center">
                      <select
                        value={row.critical ?? ''}
                        onChange={e => updateProcessFlowCell(index, 'critical', e.target.value)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-xs outline-none transition ${
                          isCritical
                            ? 'border-amber-400 bg-amber-50 text-amber-900 font-bold focus:border-amber-500'
                            : 'border-[#DCE5EC] bg-white text-[#243447] focus:border-[#008FA8]'
                        }`}
                      >
                        <option value="">Pilih...</option>
                        <option value="Ya">Ya (Kritis)</option>
                        <option value="Tidak">Tidak</option>
                      </select>
                    </td>

                    {/* Aksi: Naik, Turun, Hapus */}
                    <td className="p-2 align-middle text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveProcessFlowRow(index, -1)}
                          disabled={index === 0}
                          title={index === 0 ? 'Sudah berada di urutan pertama' : 'Pindahkan baris ke atas'}
                          aria-label={`Pindahkan proses ${index + 1} ke atas`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9] hover:text-[#1E293B] disabled:opacity-25 disabled:cursor-not-allowed transition"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveProcessFlowRow(index, 1)}
                          disabled={index === rows.length - 1}
                          title={index === rows.length - 1 ? 'Sudah berada di urutan terakhir' : 'Pindahkan baris ke bawah'}
                          aria-label={`Pindahkan proses ${index + 1} ke bawah`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9] hover:text-[#1E293B] disabled:opacity-25 disabled:cursor-not-allowed transition"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeProcessFlowRow(index)}
                          disabled={rows.length <= 1}
                          title={rows.length <= 1 ? 'Minimal satu baris alur proses harus tersedia' : 'Hapus baris alur proses'}
                          aria-label={`Hapus proses ${index + 1}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-25 disabled:cursor-not-allowed transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Tombol Tambah Proses */}
        <button
          type="button"
          onClick={addProcessFlowRow}
          className="inline-flex items-center gap-2 rounded-full border border-[#B8E2E8] bg-[#F0FAFB] px-4 py-2 text-xs font-semibold text-[#006F80] hover:bg-[#E3F6F8] transition shadow-2xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah Proses</span>
        </button>
      </div>
    );
  };

  const factorBadgeStyles: Record<string, string> = {
    Man: 'bg-blue-50 text-blue-700 border-blue-200',
    Machine: 'bg-amber-50 text-amber-700 border-amber-200',
    Method: 'bg-purple-50 text-purple-700 border-purple-200',
    Material: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Environment: 'bg-teal-50 text-teal-700 border-teal-200'
  };

  const renderObservationCards = (field: FieldDefinition) => {
    const rawRows = structuredTables[2]?.observations;
    const rows = (rawRows && rawRows.length > 0)
      ? rawRows
      : [{ id: 'obs-init-1', factor: '', object: '', standard: '', actual: '', placeDate: '', pic: '', influential: '', evidence: '' }];

    return (
      <div className="space-y-4">
        {/* List of Observation Cards */}
        <div className="space-y-4">
          {rows.map((row, index) => {
            const rowId = row.id || `obs-${index + 1}`;
            const isInfluential = (row.influential ?? '').trim() === 'Ya';
            const factor = (row.factor ?? '').trim();

            return (
              <div
                key={rowId}
                className={`rounded-xl border bg-white p-4 sm:p-5 transition shadow-2xs space-y-4 ${
                  isInfluential
                    ? 'border-[#008FA8] ring-1 ring-[#008FA8]/20 bg-linear-to-b from-white to-[#F0FAFB]/30'
                    : 'border-[#DCE5EC] hover:border-[#CBD5E1]'
                }`}
              >
                {/* Header Kartu */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2F6] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#008FA8] text-xs font-black text-white shadow-2xs">
                      {index + 1}
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-[#1E293B]">
                        Observasi {index + 1}
                      </h4>
                      <p className="text-[10px] text-[#64748B]">
                        Pengamatan kondisi aktual 4M+1E di lapangan
                      </p>
                    </div>

                    {factor && (
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${factorBadgeStyles[factor] || 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                        {factor}
                      </span>
                    )}

                    {isInfluential && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                        <CheckCircle2 className="h-3 w-3 text-amber-600" />
                        Berpengaruh
                      </span>
                    )}
                  </div>

                  {/* Tombol Hapus */}
                  <button
                    type="button"
                    onClick={() => removeObservationRow(index)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                    title="Hapus observasi ini"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus Observasi</span>
                  </button>
                </div>

                {/* Form Fields Grid */}
                <div className="space-y-3.5">
                  {/* Baris 1: Faktor 4M+1E & Objek Diamati */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Faktor 4M+1E <span className="text-rose-600">*</span>
                      </label>
                      <select
                        value={row.factor ?? ''}
                        onChange={e => updateObservationCell(index, 'factor', e.target.value)}
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2.5 text-xs text-[#243447] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      >
                        <option value="">Pilih faktor 4M+1E...</option>
                        <option value="Man">Man (Manusia / Operator)</option>
                        <option value="Machine">Machine (Mesin / Peralatan)</option>
                        <option value="Method">Method (Metode / Prosedur)</option>
                        <option value="Material">Material (Bahan Baku / Komponen)</option>
                        <option value="Environment">Environment (Lingkungan Kerja)</option>
                      </select>
                    </div>

                    <div className="md:col-span-8">
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Objek yang Diamati <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={row.object ?? ''}
                        onChange={e => updateObservationCell(index, 'object', e.target.value)}
                        placeholder="Contoh: Suhu nozzle mesin welding, kecepatan conveyor, kebersihan cetakan"
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </div>
                  </div>

                  {/* Baris 2: Standar & Aktual */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Standar / Parameter Acuan
                      </label>
                      <textarea
                        rows={2}
                        value={row.standard ?? ''}
                        onChange={e => updateObservationCell(index, 'standard', e.target.value)}
                        placeholder="Kondisi standar yang seharusnya berlaku (SOP, spesifikasi teknis, batas parameter)..."
                        className="w-full resize-y rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Aktual / Temuan Lapangan <span className="text-rose-600">*</span>
                      </label>
                      <textarea
                        rows={2}
                        value={row.actual ?? ''}
                        onChange={e => updateObservationCell(index, 'actual', e.target.value)}
                        placeholder="Fakta atau temuan nyata hasil observasi langsung di lapangan..."
                        className="w-full resize-y rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </div>
                  </div>

                  {/* Baris 3: Tanggal Pengamatan dan PIC */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Tanggal Pengamatan
                      </label>
                      <input
                        type="date"
                        value={row.placeDate ?? ''}
                        onChange={e => updateObservationCell(index, 'placeDate', e.target.value)}
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        PIC Pengamatan
                      </label>
                      <input
                        type="text"
                        value={row.pic ?? ''}
                        onChange={e => updateObservationCell(index, 'pic', e.target.value)}
                        placeholder="Nama / jabatan personil pengamat"
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </div>
                  </div>

                  {/* Baris 4: Status Pengaruh terhadap Masalah */}
                  <div className="rounded-lg border border-[#E8EEF3] bg-[#F8FAFC] p-3.5 space-y-2">
                    <label className="block text-xs font-bold text-[#334155]">
                      Status Pengaruh terhadap Masalah
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer transition ${
                          row.influential === 'Ya'
                            ? 'border-amber-400 bg-amber-50 text-amber-900 shadow-2xs ring-1 ring-amber-400'
                            : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`obs-influential-${rowId}`}
                          value="Ya"
                          checked={row.influential === 'Ya'}
                          onChange={() => updateObservationCell(index, 'influential', 'Ya')}
                          className="h-3.5 w-3.5 accent-[#008FA8]"
                        />
                        <span>Berpengaruh</span>
                      </label>

                      <label
                        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer transition ${
                          row.influential === 'Tidak'
                            ? 'border-slate-400 bg-slate-100 text-slate-800 shadow-2xs ring-1 ring-slate-400'
                            : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`obs-influential-${rowId}`}
                          value="Tidak"
                          checked={row.influential === 'Tidak'}
                          onChange={() => updateObservationCell(index, 'influential', 'Tidak')}
                          className="h-3.5 w-3.5 accent-[#008FA8]"
                        />
                        <span>Tidak berpengaruh</span>
                      </label>

                      <label
                        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer transition ${
                          !row.influential
                            ? 'border-slate-300 bg-slate-50 text-slate-600 shadow-2xs'
                            : 'border-[#DCE5EC] bg-white text-[#94A3B8] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`obs-influential-${rowId}`}
                          value=""
                          checked={!row.influential}
                          onChange={() => updateObservationCell(index, 'influential', '')}
                          className="h-3.5 w-3.5 accent-[#008FA8]"
                        />
                        <span>Belum ditentukan</span>
                      </label>
                    </div>

                    {isInfluential && (
                      <p className="text-[11px] font-medium text-amber-800 flex items-center gap-1.5 pt-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                        <span>Kondisi aktual ini ditandai berpengaruh dan akan menjadi pilihan rujukan pada Analisa Sebab Akibat (Why-Why) di Step 4.</span>
                      </p>
                    )}
                  </div>

                  {/* Baris 5: Bukti Pengamatan (Foto / Gambar) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-[#334155]">
                        Bukti Pengamatan / Referensi (Foto / Gambar)
                      </label>
                      {row.evidence && (row.evidence.startsWith('data:image/') || row.evidence.startsWith('http') || row.evidence.startsWith('blob:') || row.evidence.startsWith('/')) && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          Foto terlampir
                        </span>
                      )}
                    </div>

                    {(() => {
                      const evidenceVal = (row.evidence ?? '').trim();
                      const isImage = evidenceVal.startsWith('data:image/') || evidenceVal.startsWith('http://') || evidenceVal.startsWith('https://') || evidenceVal.startsWith('blob:') || evidenceVal.startsWith('/assets/');
                      const isLegacyText = evidenceVal.length > 0 && !isImage;

                      if (isImage) {
                        return (
                          <div className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-3 sm:p-4 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                              {/* Thumbnail preview with zoom on click */}
                              <div
                                onClick={() => setPreviewModalImage({ url: evidenceVal, title: `Bukti Pengamatan Observasi ${index + 1}: ${row.object || 'Kondisi 4M+1E'}` })}
                                className="relative group cursor-pointer h-28 w-44 sm:h-24 sm:w-36 rounded-xl overflow-hidden border border-[#DCE5EC] bg-white shadow-2xs shrink-0"
                                title="Klik untuk memperbesar gambar"
                              >
                                <img
                                  src={evidenceVal}
                                  alt={`Bukti Observasi ${index + 1}`}
                                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[11px] font-semibold gap-1">
                                  <Maximize2 className="h-3.5 w-3.5" />
                                  <span>Lihat</span>
                                </div>
                              </div>

                              {/* Info and Actions */}
                              <div className="flex-1 min-w-0 space-y-2">
                                <div>
                                  <p className="text-xs font-bold text-[#1E293B] truncate" title={row.evidenceName || 'foto-observasi.jpg'}>
                                    {row.evidenceName || 'foto-observasi.jpg'}
                                  </p>
                                  <p className="text-[11px] text-[#64748B] mt-0.5">
                                    Foto bukti temuan lapangan telah dilampirkan.
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {/* Ganti foto button */}
                                  <label
                                    htmlFor={`obs-file-input-${rowId}`}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#243447] hover:bg-[#F1F5F9] hover:border-[#008FA8] cursor-pointer transition shadow-2xs"
                                  >
                                    <Camera className="h-3.5 w-3.5 text-[#008FA8]" />
                                    <span>Ganti Foto</span>
                                  </label>
                                  <input
                                    id={`obs-file-input-${rowId}`}
                                    type="file"
                                    accept="image/png, image/jpeg, image/jpg, image/webp"
                                    className="hidden"
                                    onChange={e => {
                                      const file = e.target.files?.[0];
                                      if (file) handleEvidenceImageUpload(index, file);
                                      e.target.value = '';
                                    }}
                                  />

                                  {/* Lihat penuh button */}
                                  <button
                                    type="button"
                                    onClick={() => setPreviewModalImage({ url: evidenceVal, title: `Bukti Pengamatan Observasi ${index + 1}: ${row.object || 'Kondisi 4M+1E'}` })}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#526477] hover:bg-[#F1F5F9] transition shadow-2xs"
                                  >
                                    <Eye className="h-3.5 w-3.5 text-[#008FA8]" />
                                    <span>Lihat Penuh</span>
                                  </button>

                                  {/* Hapus foto button */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateObservationMultipleCells(index, { evidence: '', evidenceName: '', evidenceCaption: '' });
                                      onShowNotice('Foto bukti pengamatan dihapus.');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition shadow-2xs"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Hapus</span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Caption foto opsional */}
                            <div className="pt-2 border-t border-[#E8EEF3]">
                              <input
                                type="text"
                                value={row.evidenceCaption ?? ''}
                                onChange={e => updateObservationCell(index, 'evidenceCaption', e.target.value)}
                                placeholder="Keterangan singkat foto / nomor check sheet (opsional)..."
                                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                              />
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-2">
                          {isLegacyText && (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 mb-2">
                              <span className="truncate">Teks referensi saat ini: <strong>{evidenceVal}</strong></span>
                              <button
                                type="button"
                                onClick={() => updateObservationCell(index, 'evidence', '')}
                                className="text-amber-700 hover:text-amber-900 underline text-[11px] shrink-0"
                              >
                                Hapus teks
                              </button>
                            </div>
                          )}

                          {/* Upload Drop Zone */}
                          <div
                            onDragOver={e => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onDrop={e => {
                              e.preventDefault();
                              e.stopPropagation();
                              const file = e.dataTransfer.files?.[0];
                              if (file) handleEvidenceImageUpload(index, file);
                            }}
                            className="relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#B8E2E8] bg-[#F8FAFC] hover:bg-[#F0FAFB] hover:border-[#008FA8] p-5 sm:p-6 text-center transition group cursor-pointer shadow-2xs"
                          >
                            <input
                              id={`obs-file-input-${rowId}`}
                              type="file"
                              accept="image/png, image/jpeg, image/jpg, image/webp"
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              onChange={e => {
                                const file = e.target.files?.[0];
                                if (file) handleEvidenceImageUpload(index, file);
                                e.target.value = '';
                              }}
                            />
                            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#E8F7F9] text-[#008FA8] group-hover:scale-110 transition duration-150 mb-2 shadow-2xs">
                              <Upload className="h-5 w-5" />
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-[#1E293B]">
                              Klik atau seret file foto/gambar bukti ke sini
                            </p>
                            <p className="mt-1 text-[11px] text-[#64748B] max-w-md">
                              Lampirkan foto temuan lapangan, kondisi visual aktual 4M+1E, atau foto check sheet (format PNG, JPG, WebP)
                            </p>
                            <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#008FA8] px-4 py-2 text-xs font-semibold text-white shadow-2xs group-hover:bg-[#007F91] transition">
                              <Camera className="h-3.5 w-3.5" />
                              <span>Pilih File Gambar</span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tombol Tambah Observasi */}
        <button
          type="button"
          onClick={addObservationRow}
          className="inline-flex items-center gap-2 rounded-lg border border-[#B8E2E8] bg-[#F0FAFB] px-5 py-2.5 text-xs font-bold text-[#006F80] hover:bg-[#E3F6F8] transition shadow-2xs"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Observasi</span>
        </button>
      </div>
    );
  };

  const renderObservationSummary = () => {
    const rawRows = structuredTables[2]?.observations;
    const rows = (rawRows && rawRows.length > 0)
      ? rawRows
      : [{ id: 'obs-init-1', factor: '', object: '', standard: '', actual: '', placeDate: '', pic: '', influential: '', evidence: '' }];

    interface ObservationSummaryItem {
      row: StructuredRow;
      cardIndex: number;
    }
    const influentialItems: ObservationSummaryItem[] = rows
      .map((r, i) => ({ row: r, cardIndex: i + 1 }))
      .filter(({ row }) => (row.influential ?? '').trim() === 'Ya');

    const needsClarificationItems: ObservationSummaryItem[] = rows
      .map((r, i) => ({ row: r, cardIndex: i + 1 }))
      .filter(
        ({ row }) =>
          (!row.influential || row.influential.trim() === '') &&
          Boolean((row.object ?? '').trim() || (row.actual ?? '').trim() || (row.factor ?? '').trim())
      );

    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
          <div className="border-b border-[#E8EEF3] pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#008FA8] text-white shadow-2xs">
                  <Sparkles className="h-4 w-4" />
                </div>
                <h4 className="text-sm font-bold text-[#1E293B]">
                  Ringkasan Hasil Observasi
                </h4>
              </div>
              <span className="text-[11px] font-semibold text-[#64748B]">
                {influentialItems.length} faktor berpengaruh{needsClarificationItems.length > 0 ? ` · ${needsClarificationItems.length} perlu klarifikasi` : ''}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Ringkasan kondisi aktual berdasarkan status pengaruh yang ditetapkan pada setiap observasi.
            </p>
          </div>

          {/* 1. Kelompok Faktor Berpengaruh */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#006F80]">
                Faktor Berpengaruh
              </span>
              <span className="rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                {influentialItems.length}
              </span>
            </div>

            {influentialItems.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5">
                {influentialItems.map(({ row: item, cardIndex }, idx) => {
                  const itemFactor = (item.factor ?? '').trim();
                  const itemObject = (item.object ?? '').trim() || 'Objek belum diisi';
                  const itemActual = (item.actual ?? '').trim() || 'Kondisi aktual belum diuraikan';

                  return (
                    <div
                      key={`summary-inf-${item.id || idx}`}
                      className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 shadow-2xs transition hover:border-amber-300"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold text-slate-400">
                            #{cardIndex}
                          </span>
                          <h5 className="text-xs font-bold text-[#1E293B]">
                            {itemObject}
                          </h5>
                          {itemFactor && (
                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${factorBadgeStyles[itemFactor] || 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                              {itemFactor}
                            </span>
                          )}
                          {item.pic && (
                            <span className="text-[11px] text-[#64748B]">
                              · PIC: {item.pic}
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-[#475569]">
                          {itemActual}
                        </p>
                        <p className="text-[10px] text-amber-800/90 font-medium">
                          Kondisi aktual yang ditandai berpengaruh terhadap masalah.
                        </p>
                      </div>

                      <div className="shrink-0 self-start">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-1 text-[10px] font-bold text-amber-800">
                          <CheckCircle2 className="h-3 w-3 text-amber-600" />
                          Berpengaruh
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-4 text-center">
                <p className="text-xs text-[#64748B]">
                  Belum ada kondisi aktual yang ditandai berpengaruh terhadap masalah.
                </p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                  Tentukan status <strong>Berpengaruh</strong> pada kartu observasi di tab Observasi untuk menjadikannya kandidat analisis di Step 4.
                </p>
              </div>
            )}
          </div>

          {/* 2. Kelompok Perlu Klarifikasi (Hanya tampil jika ada) */}
          {needsClarificationItems.length > 0 && (
            <div className="space-y-2.5 pt-3 border-t border-[#EEF2F6]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Perlu Klarifikasi
                </span>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                  {needsClarificationItems.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {needsClarificationItems.map(({ row: item, cardIndex }, idx) => {
                  const itemFactor = (item.factor ?? '').trim();
                  const itemObject = (item.object ?? '').trim() || 'Objek belum diisi';
                  const itemActual = (item.actual ?? '').trim();

                  return (
                    <div
                      key={`summary-clarify-${item.id || idx}`}
                      className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold text-slate-400">
                            #{cardIndex}
                          </span>
                          <h5 className="text-xs font-bold text-[#1E293B]">
                            {itemObject}
                          </h5>
                          {itemFactor && (
                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${factorBadgeStyles[itemFactor] || 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                              {itemFactor}
                            </span>
                          )}
                        </div>
                        {itemActual && (
                          <p className="text-xs leading-relaxed text-[#64748B]">
                            {itemActual}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 italic">
                          Status pengaruh belum ditentukan.
                        </p>
                      </div>

                      <div className="shrink-0 self-start">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-300 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                          <CircleHelp className="h-3 w-3 text-slate-400" />
                          Belum ditentukan
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rujukan ke Step 4 */}
          <div className="pt-2 text-[11px] text-[#64748B] flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-[#008FA8] shrink-0" />
            <span>Kondisi aktual berstatus Berpengaruh di atas menjadi kandidat rujukan pada Analisa Sebab Akibat (Why-Why) di Step 4.</span>
          </div>
        </div>
      </div>
    );
  };

  const renderStep2Workspace = () => {
    const step2Def = steps.find(s => s.step === 2) ?? steps[1];
    const flowField = step2Def.sections[0]?.fields[0];
    const obsField = step2Def.sections[1]?.fields[0];

    const flowCount = (structuredTables[2]?.processFlow ?? []).filter(r => Boolean((r.activity ?? '').trim())).length;
    const obsCount = (structuredTables[2]?.observations ?? []).filter(r => Boolean((r.object ?? '').trim() || (r.actual ?? '').trim())).length;
    const influentialCount = (structuredTables[2]?.observations ?? []).filter(r => (r.influential ?? '').trim() === 'Ya').length;

    const tabs = [
      { id: 'flow' as const, label: 'Flow Process', count: flowCount, title: 'Alur Proses Terkait Tema', desc: 'Gambarkan urutan alur proses yang terkait tema, temuan atau kondisi pada setiap proses, dan tandai proses yang menjadi titik kritis.' },
      { id: 'observations' as const, label: 'Observasi', count: obsCount, title: 'Observasi Kondisi Aktual (4M+1E)', desc: 'Catat faktor, objek yang diamati, standar, aktual, tanggal pengamatan, PIC, pengaruh, dan bukti gambar/foto.' },
      { id: 'factors' as const, label: 'Faktor Pengaruh', count: influentialCount, title: 'Faktor Pengaruh & Kandidat Analisis', desc: 'Ringkasan kondisi aktual berdasarkan status pengaruh yang ditetapkan pada setiap observasi untuk analisis Step 4.' }
    ];

    const currentTab = tabs.find(t => t.id === activeStep2Tab) ?? tabs[0];

    return (
      <div className="space-y-5">
        {/* Step 2 Tab Navigation */}
        <div className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-[#243447]">Bagian Analisis Step 2</h4>
              <p className="mt-1 text-xs text-[#64748B]">
                Pilih tab untuk mengisi alur proses, mencatat observasi lapangan, atau melihat faktor pengaruh.
              </p>
            </div>
            <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-[#64748B]">
              Tab {tabs.findIndex(t => t.id === activeStep2Tab) + 1} / {tabs.length}
            </span>
          </div>

          <nav aria-label="Tab Step 2" className="mt-3 flex flex-wrap gap-2">
            {tabs.map(tab => {
              const active = activeStep2Tab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveStep2Tab(tab.id)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80] shadow-2xs'
                      : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      active ? 'bg-[#008FA8] text-white' : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab Content */}
        <section className="space-y-4">
          <div>
            <h4 className="text-sm font-bold text-[#243447]">{currentTab.title}</h4>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{currentTab.desc}</p>
          </div>

          {activeStep2Tab === 'flow' && flowField && renderProcessFlowTable(flowField)}
          {activeStep2Tab === 'observations' && obsField && renderObservationCards(obsField)}
          {activeStep2Tab === 'factors' && renderObservationSummary()}
        </section>
      </div>
    );
  };

  // Step 3 helper methods and workspace
  const step3TimeScale = (draftValues[3]?.timeScale || 'Bulan') as 'Bulan' | 'Minggu' | 'Hari' | 'Tahun';
  const step3RawRangeStart = draftValues[3]?.rangeStart;
  const step3RawRangeEnd = draftValues[3]?.rangeEnd;

  const normalizeWeeklyKey = (val: string | undefined, defaultW: number, defaultY = 2026): string => {
    if (!val) return `${defaultY}-W${String(defaultW).padStart(2, '0')}`;
    const m = val.match(/^(\d{4})-W(\d{1,2})$/i);
    if (m) return `${m[1]}-W${String(m[2]).padStart(2, '0')}`;
    const num = parseInt(val, 10);
    if (!isNaN(num) && num >= 1 && num <= 53) {
      return `${defaultY}-W${String(num).padStart(2, '0')}`;
    }
    return `${defaultY}-W${String(defaultW).padStart(2, '0')}`;
  };

  const step3RangeStart = step3TimeScale === 'Minggu'
    ? normalizeWeeklyKey(step3RawRangeStart, 1)
    : (step3RawRangeStart || (step3TimeScale === 'Bulan' ? '2026-01' : step3TimeScale === 'Hari' ? '2026-05-01' : '2022'));

  const step3RangeEnd = step3TimeScale === 'Minggu'
    ? normalizeWeeklyKey(step3RawRangeEnd, 8)
    : (step3RawRangeEnd || (step3TimeScale === 'Bulan' ? '2026-05' : step3TimeScale === 'Hari' ? '2026-05-14' : '2026'));

  const step3RangeValidation = useMemo(() => {
    return validatePeriodRange(step3TimeScale, step3RangeStart, step3RangeEnd);
  }, [step3TimeScale, step3RangeStart, step3RangeEnd]);

  const step3Periods = useMemo(() => {
    return generatePeriodSequence(step3TimeScale, step3RangeStart, step3RangeEnd);
  }, [step3TimeScale, step3RangeStart, step3RangeEnd]);

  const getStep3ActivePeriodsWithValues = (): BaselinePeriodItem[] => {
    const stored = structuredTables[3]?.baselinePeriods ?? [];
    return step3Periods.map(p => {
      const match = stored.find(r => r.periodKey === p.periodKey);
      return {
        periodKey: p.periodKey,
        periodLabel: p.periodLabel,
        value: match?.value ?? ''
      };
    });
  };

  const updateBaselinePeriodValue = (periodKey: string, periodLabel: string, value: string) => {
    setStructuredTables(prev => {
      const current = prev[3]?.baselinePeriods ?? [];
      const idx = current.findIndex(r => r.periodKey === periodKey);
      let updated: StructuredRow[];
      if (idx >= 0) {
        updated = [...current];
        updated[idx] = { ...updated[idx], periodKey, periodLabel, value };
      } else {
        updated = [...current, { id: createId(), periodKey, periodLabel, value }];
      }

      // Compute and sync baseline average into draftValues[3].targetBaseline
      const valid = updated
        .filter(r => (r.value ?? '').trim() !== '' && Number.isFinite(Number(r.value)))
        .map(r => Number(r.value));
      if (valid.length > 0) {
        const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
        const curUnit = (draftValues[3]?.targetUnit ?? '').trim();
        const formatted = `${avg.toFixed(1)}${curUnit ? ` ${curUnit}` : ''} (Rata-rata ${valid.length} periode)`;
        setDraftValues(dv => ({
          ...dv,
          3: { ...(dv[3] ?? {}), targetBaseline: formatted }
        }));
      }

      return {
        ...prev,
        3: { ...(prev[3] ?? {}), baselinePeriods: updated }
      };
    });
  };

  const handleStep3ScaleChange = (scale: 'Bulan' | 'Minggu' | 'Hari' | 'Tahun') => {
    let defaultStart = '2026-01';
    let defaultEnd = '2026-05';
    let defaultTarget = '2026-08';
    if (scale === 'Minggu') {
      defaultStart = '2026-W01';
      defaultEnd = '2026-W08';
      defaultTarget = '2026-W16';
    } else if (scale === 'Hari') {
      defaultStart = '2026-05-01';
      defaultEnd = '2026-05-14';
      defaultTarget = '2026-05-31';
    } else if (scale === 'Tahun') {
      defaultStart = '2022';
      defaultEnd = '2026';
      defaultTarget = '2027';
    }
    setDraftValues(prev => ({
      ...prev,
      3: {
        ...(prev[3] ?? {}),
        timeScale: scale,
        rangeStart: defaultStart,
        rangeEnd: defaultEnd,
        targetPeriod: normalizeTargetPeriod(scale, prev[3]?.targetPeriod || defaultTarget)
      }
    }));
  };

  const importStep1ContextToStep3 = () => {
    // Look up Pareto root category or theme from Step 1
    const lvl1Rows = paretoRows.filter(r => (Number(r.level) || 1) === 1 && (r.category ?? '').trim());
    const sorted = [...lvl1Rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const topPareto = sorted[0]?.category;
    const themeText = (draftValues[1]?.theme ?? project?.theme ?? '').trim();

    let candidateMetric = '';
    if (topPareto) {
      candidateMetric = `Defect ${topPareto}`;
    } else if (themeText) {
      candidateMetric = themeText;
    } else {
      candidateMetric = 'Indikator Masalah QCC';
    }

    const candidateUnit = paretoUnit || '%';
    const candidateDirection = 'Semakin rendah semakin baik';

    setDraftValues(prev => ({
      ...prev,
      3: {
        ...(prev[3] ?? {}),
        targetMetric: candidateMetric,
        targetUnit: candidateUnit,
        targetDirection: candidateDirection
      }
    }));

    onShowNotice('Konteks dari Step 1 berhasil diselaraskan ke Indikator Target Step 3.');
  };

  const renderStep3Workspace = () => {
    const step3Def = steps.find(s => s.step === 3) ?? steps[2];
    const supportingField = step3Def.sections[1]?.fields[0];

    const metric = draftValues[3]?.targetMetric ?? '';
    const unit = draftValues[3]?.targetUnit ?? '';
    const direction = draftValues[3]?.targetDirection || 'Semakin rendah semakin baik';
    const targetVal = draftValues[3]?.targetGoal ?? '';
    const rawTargetPeriod = draftValues[3]?.targetPeriod ?? (
      step3TimeScale === 'Bulan' ? '2026-08' :
      step3TimeScale === 'Minggu' ? '2026-W16' :
      step3TimeScale === 'Hari' ? '2026-05-31' : '2027'
    );
    const normalizedTargetPeriod = normalizeTargetPeriod(step3TimeScale, rawTargetPeriod);
    const targetPeriodDisplayLabel = formatPeriodLabel(step3TimeScale, normalizedTargetPeriod);
    const targetBasis = draftValues[3]?.targetBasis ?? '';
    const targetMethod = draftValues[3]?.targetMethod ?? '';
    const targetSource = draftValues[3]?.targetSource ?? '';

    const periodsWithValues = getStep3ActivePeriodsWithValues();

    const filledPeriods = periodsWithValues.filter(p => p.value.trim() !== '' && Number.isFinite(Number(p.value)));
    const filledCount = filledPeriods.length;
    const totalPeriods = periodsWithValues.length;
    const isBaselineComplete = totalPeriods > 0 && filledCount === totalPeriods;

    const baselineStats = (() => {
      if (filledPeriods.length === 0) return { avg: null, min: null, max: null, last: null };
      const nums = filledPeriods.map(p => Number(p.value));
      const sum = nums.reduce((a, b) => a + b, 0);
      return {
        avg: sum / nums.length,
        min: Math.min(...nums),
        max: Math.max(...nums),
        last: nums[nums.length - 1]
      };
    })();

    const targetNum = targetVal.trim() !== '' && Number.isFinite(Number(targetVal)) ? Number(targetVal) : null;
    const isDecreasing = direction === 'Semakin rendah semakin baik';

    // Improvement Delta calculation
    const deltaInfo = (() => {
      if (baselineStats.avg === null || targetNum === null || baselineStats.avg === 0) return null;
      if (isDecreasing) {
        const pct = ((baselineStats.avg - targetNum) / baselineStats.avg) * 100;
        return {
          pct,
          isContradictory: targetNum >= baselineStats.avg
        };
      } else {
        const pct = ((targetNum - baselineStats.avg) / baselineStats.avg) * 100;
        return {
          pct,
          isContradictory: targetNum <= baselineStats.avg
        };
      }
    })();

    // Step 1 context lookup
    const lvl1Rows = paretoRows.filter(r => (Number(r.level) || 1) === 1 && (r.category ?? '').trim());
    const sortedPareto = [...lvl1Rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const topParetoName = sortedPareto[0]?.category;
    const topParetoVal = sortedPareto[0]?.value;
    const themeContext = (draftValues[1]?.theme ?? project?.theme ?? '').trim();

    return (
      <div className="space-y-6">
        {/* Step 1 Context Alignment Banner */}
        <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#008FA8] px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
                  Keterkaitan Step 1 → Step 3
                </span>
                <h4 className="text-xs sm:text-sm font-bold text-[#006F80]">
                  Rujukan Analisis Tema & Pareto
                </h4>
              </div>
              <p className="text-xs text-[#31566A] leading-relaxed">
                {themeContext ? (
                  <><strong>Tema QCC:</strong> {themeContext}</>
                ) : (
                  <>Tema belum ditetapkan di Step 1.</>
                )}
                {topParetoName && (
                  <span className="ml-2">
                    · <strong>Kategori Pareto Utama:</strong> {topParetoName} ({topParetoVal} {paretoUnit})
                  </span>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={importStep1ContextToStep3}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-[#008FA8] bg-white px-3.5 py-2 text-xs font-bold text-[#006F80] hover:bg-[#E8F7F9] shadow-2xs transition"
            >
              <Lightbulb className="h-4 w-4 text-amber-500 shrink-0" />
              <span>Gunakan Konteks Step 1 sebagai Indikator Target</span>
            </button>
          </div>
        </div>

        {/* Bagian A: Indikator & Arah Target */}
        <div className="rounded-xl border border-[#DCE5EC] bg-white p-4 sm:p-6 shadow-xs space-y-5">
          <div className="border-b border-[#F1F5F9] pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#E8F7F9] text-xs font-bold text-[#008FA8]">
                A
              </span>
              <h4 className="text-sm font-bold text-[#1E293B]">Indikator Utama & Arah KPI</h4>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Tentukan indikator terukur yang menjadi tolok ukur keberhasilan aktivitas QCC serta arah perbaikannya.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Nama Indikator */}
            <div>
              <label htmlFor="target-metric" className="block text-xs font-bold text-[#334155] mb-1.5">
                Nama Indikator Utama <span className="text-rose-600">*</span>
              </label>
              <input
                id="target-metric"
                type="text"
                value={metric}
                onChange={e => updateField('targetMetric', e.target.value)}
                placeholder="Contoh: Defect Porosity Welding Line 2, Rejection Rate, Downtime Mesin"
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
              />
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                Nama indikator harus spesifik mengukur parameter yang ingin diperbaiki.
              </p>
            </div>

            {/* Satuan Ukur + Quick Chips */}
            <div>
              <label htmlFor="target-unit" className="block text-xs font-bold text-[#334155] mb-1.5">
                Satuan Ukur Indikator <span className="text-rose-600">*</span>
              </label>
              <input
                id="target-unit"
                type="text"
                value={unit}
                onChange={e => updateField('targetUnit', e.target.value)}
                placeholder="%, pcs, menit, ppm, Rp, jam, unit"
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-[#94A3B8]">Pilih cepat:</span>
                {['%', 'pcs', 'menit', 'ppm', 'Rp', 'jam', 'unit', 'kg'].map(chip => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => updateField('targetUnit', chip)}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                      unit === chip
                        ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Arah Indikator / Arah KPI */}
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-2">
              Arah Perbaikan KPI <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Option 1: Semakin rendah semakin baik */}
              <label
                className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition ${
                  isDecreasing
                    ? 'border-[#008FA8] bg-[#E8F7F9] ring-1 ring-[#008FA8]'
                    : 'border-[#DCE5EC] bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <input
                  type="radio"
                  name="step3-direction"
                  value="Semakin rendah semakin baik"
                  checked={isDecreasing}
                  onChange={() => updateField('targetDirection', 'Semakin rendah semakin baik')}
                  className="mt-0.5 h-4 w-4 accent-[#008FA8]"
                />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <TrendingDown className="h-4 w-4 text-teal-700" />
                    <span className="text-xs font-bold text-[#1E293B]">
                      Semakin rendah semakin baik (Penurunan)
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#64748B]">
                    Untuk pengurangan masalah: defect rate, downtime mesin, reject, klaim, scrap, cycle time, waste, cost loss.
                  </p>
                </div>
              </label>

              {/* Option 2: Semakin tinggi semakin baik */}
              <label
                className={`flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition ${
                  !isDecreasing
                    ? 'border-[#008FA8] bg-[#E8F7F9] ring-1 ring-[#008FA8]'
                    : 'border-[#DCE5EC] bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <input
                  type="radio"
                  name="step3-direction"
                  value="Semakin tinggi semakin baik"
                  checked={!isDecreasing}
                  onChange={() => updateField('targetDirection', 'Semakin tinggi semakin baik')}
                  className="mt-0.5 h-4 w-4 accent-[#008FA8]"
                />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <TrendingUp className="h-4 w-4 text-emerald-700" />
                    <span className="text-xs font-bold text-[#1E293B]">
                      Semakin tinggi semakin baik (Peningkatan)
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#64748B]">
                    Untuk peningkatan hasil: OEE, yield produksi, produktivitas, kepuasan pelanggan, availability mesin.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Sumber / Metode Ukur */}
          <div>
            <label htmlFor="target-source" className="block text-xs font-bold text-[#334155] mb-1.5">
              Sumber Data & Metode Pengukuran
            </label>
            <input
              id="target-source"
              type="text"
              value={targetSource}
              onChange={e => updateField('targetSource', e.target.value)}
              placeholder="Contoh: Log sheet inspeksi QC harian Line 2, Dashboard SAP ERP PP Module, Stopwatch WI-04"
              className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
            />
          </div>
        </div>

        {/* Bagian B: Data Before / Kondisi Awal (Baseline) */}
        <div className="rounded-xl border border-[#DCE5EC] bg-white p-4 sm:p-6 shadow-xs space-y-5">
          <div className="border-b border-[#F1F5F9] pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#E8F7F9] text-xs font-bold text-[#008FA8]">
                B
              </span>
              <h4 className="text-sm font-bold text-[#1E293B]">Data Before / Kondisi Awal (Baseline)</h4>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Catat data sebelum perbaikan secara sekuensial dan kronologis sebagai dasar penetapan target.
            </p>
          </div>

          {/* Educational Scope Notice */}
          <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[#008FA8] shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed text-[#475569]">
              <strong>Perhatian:</strong> Step 3 hanya mencatat data kondisi awal sebelum perbaikan (baseline) dan penetapan target perbaikan. <strong>Data aktual sesudah perbaikan dicatat pada Step 7 (Evaluasi Hasil).</strong>
            </p>
          </div>

          {/* Skala Waktu & Rentang Periode Generator */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <label className="block text-xs font-bold text-[#334155]">
                  Pilih Skala Waktu Pengamatan Baseline
                </label>
                <p className="text-[11px] text-[#64748B]">
                  Sistem otomatis membentuk deret waktu yang runtut, berurutan, dan tanpa duplikasi.
                </p>
              </div>

              {/* Segmented Time Scale Buttons */}
              <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-white p-1">
                {(['Bulan', 'Minggu', 'Hari', 'Tahun'] as const).map(scale => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => handleStep3ScaleChange(scale)}
                    className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                      step3TimeScale === scale
                        ? 'bg-[#008FA8] text-white shadow-2xs'
                        : 'text-[#64748B] hover:text-[#1E293B]'
                    }`}
                  >
                    {scale}
                  </button>
                ))}
              </div>
            </div>

            {/* Rentang Periode Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EEF2F6]">
              {step3TimeScale === 'Bulan' && (
                <>
                  <div>
                    <label htmlFor="range-start-month" className="block text-[11px] font-bold text-[#475569] mb-1">
                      Bulan Mulai
                    </label>
                    <input
                      id="range-start-month"
                      type="month"
                      value={step3RangeStart}
                      onChange={e => updateField('rangeStart', e.target.value)}
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="range-end-month" className="block text-[11px] font-bold text-[#475569] mb-1">
                      Bulan Selesai
                    </label>
                    <input
                      id="range-end-month"
                      type="month"
                      value={step3RangeEnd}
                      onChange={e => updateField('rangeEnd', e.target.value)}
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                </>
              )}

              {step3TimeScale === 'Minggu' && (() => {
                const startM = step3RangeStart.match(/^(\d{4})-W(\d{1,2})$/i);
                const startYear = startM ? parseInt(startM[1], 10) : 2026;
                const startWeek = startM ? parseInt(startM[2], 10) : (parseInt(step3RangeStart, 10) || 1);

                const endM = step3RangeEnd.match(/^(\d{4})-W(\d{1,2})$/i);
                const endYear = endM ? parseInt(endM[1], 10) : 2026;
                const endWeek = endM ? parseInt(endM[2], 10) : (parseInt(step3RangeEnd, 10) || 8);

                const setStart = (y: number, w: number) => {
                  const clampedW = Math.max(1, Math.min(52, w));
                  updateField('rangeStart', `${y}-W${String(clampedW).padStart(2, '0')}`);
                };

                const setEnd = (y: number, w: number) => {
                  const clampedW = Math.max(1, Math.min(52, w));
                  updateField('rangeEnd', `${y}-W${String(clampedW).padStart(2, '0')}`);
                };

                return (
                  <>
                    <div>
                      <label className="block text-[11px] font-bold text-[#475569] mb-1">
                        Minggu Mulai
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="block text-[10px] text-[#64748B] mb-0.5">Tahun</span>
                          <input
                            type="number"
                            min="2020"
                            max="2035"
                            value={startYear}
                            onChange={e => setStart(parseInt(e.target.value, 10) || startYear, startWeek)}
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#64748B] mb-0.5">Minggu (1–52)</span>
                          <input
                            type="number"
                            min="1"
                            max="52"
                            value={startWeek}
                            onChange={e => setStart(startYear, parseInt(e.target.value, 10) || 1)}
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                      </div>
                      <div className="mt-1 text-[10px] font-semibold text-[#008FA8]">
                        {formatPeriodLabel('Minggu', `${startYear}-W${String(startWeek).padStart(2, '0')}`)}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#475569] mb-1">
                        Minggu Selesai
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="block text-[10px] text-[#64748B] mb-0.5">Tahun</span>
                          <input
                            type="number"
                            min="2020"
                            max="2035"
                            value={endYear}
                            onChange={e => setEnd(parseInt(e.target.value, 10) || endYear, endWeek)}
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#64748B] mb-0.5">Minggu (1–52)</span>
                          <input
                            type="number"
                            min="1"
                            max="52"
                            value={endWeek}
                            onChange={e => setEnd(endYear, parseInt(e.target.value, 10) || 1)}
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                      </div>
                      <div className="mt-1 text-[10px] font-semibold text-[#008FA8]">
                        {formatPeriodLabel('Minggu', `${endYear}-W${String(endWeek).padStart(2, '0')}`)}
                      </div>
                    </div>
                  </>
                );
              })()}

              {step3TimeScale === 'Hari' && (
                <>
                  <div>
                    <label htmlFor="range-start-day" className="block text-[11px] font-bold text-[#475569] mb-1">
                      Tanggal Mulai
                    </label>
                    <input
                      id="range-start-day"
                      type="date"
                      value={step3RangeStart}
                      onChange={e => updateField('rangeStart', e.target.value)}
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="range-end-day" className="block text-[11px] font-bold text-[#475569] mb-1">
                      Tanggal Selesai
                    </label>
                    <input
                      id="range-end-day"
                      type="date"
                      value={step3RangeEnd}
                      onChange={e => updateField('rangeEnd', e.target.value)}
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                </>
              )}

              {step3TimeScale === 'Tahun' && (
                <>
                  <div>
                    <label htmlFor="range-start-year" className="block text-[11px] font-bold text-[#475569] mb-1">
                      Tahun Mulai
                    </label>
                    <input
                      id="range-start-year"
                      type="number"
                      min="2000"
                      max="2050"
                      value={step3RangeStart}
                      onChange={e => updateField('rangeStart', e.target.value)}
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="range-end-year" className="block text-[11px] font-bold text-[#475569] mb-1">
                      Tahun Selesai
                    </label>
                    <input
                      id="range-end-year"
                      type="number"
                      min="2000"
                      max="2050"
                      value={step3RangeEnd}
                      onChange={e => updateField('rangeEnd', e.target.value)}
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                </>
              )}
            </div>

            {!step3RangeValidation.valid && (
              <div className="mt-3 rounded-xl border border-rose-300 bg-rose-50 p-3.5 flex items-start gap-2.5 text-xs text-rose-900">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold">Rentang Periode Baseline Tidak Valid</div>
                  <p className="text-[11px] text-rose-800 leading-relaxed">
                    {step3RangeValidation.error}. Pilihan periode awal dan akhir tidak ditukar secara otomatis. Silakan sesuaikan kembali periode mulai atau selesai.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Sequential Baseline Periods Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="text-xs font-bold text-[#334155]">
                Daftar Input Nilai Baseline per Periode
              </h5>
              <span className="text-[11px] text-[#64748B]">
                Total: <strong>{totalPeriods} periode</strong> · Terisi:{' '}
                <strong className={isBaselineComplete ? 'text-emerald-700' : 'text-amber-700'}>
                  {filledCount}/{totalPeriods}
                </strong>
              </span>
            </div>

            {totalPeriods === 0 ? (
              <div className="rounded-xl border border-dashed border-rose-300 bg-rose-50/50 p-6 text-center text-xs text-rose-700">
                {!step3RangeValidation.valid ? (
                  <>
                    <strong className="block mb-1 font-bold">Rentang waktu baseline tidak valid</strong>
                    <span>{step3RangeValidation.error}. Harap sesuaikan periode awal dan akhir pada form di atas.</span>
                  </>
                ) : (
                  'Rentang waktu belum valid. Periksa tanggal / periode awal dan akhir di atas.'
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#DCE5EC]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold text-[#475569]">
                      <th className="py-2.5 px-3 w-12 text-center">No</th>
                      <th className="py-2.5 px-3 min-w-[160px]">Periode Pengamatan</th>
                      <th className="py-2.5 px-3 min-w-[160px]">Nilai Baseline</th>
                      <th className="py-2.5 px-3 w-24 text-center">Satuan</th>
                      <th className="py-2.5 px-3 w-32 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6] bg-white">
                    {periodsWithValues.map((p, idx) => {
                      const isFilled = p.value.trim() !== '' && Number.isFinite(Number(p.value));
                      return (
                        <tr key={p.periodKey} className="hover:bg-[#F8FAFC]/80 transition">
                          <td className="py-2 px-3 text-center text-[#94A3B8] font-semibold">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-semibold text-[#1E293B]">
                            {p.periodLabel}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              step="any"
                              value={p.value}
                              onChange={e => updateBaselinePeriodValue(p.periodKey, p.periodLabel, e.target.value)}
                              placeholder="Masukkan nilai numerik"
                              className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs text-[#243447] placeholder:text-[#CBD5E1] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className="inline-flex rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                              {unit || '—'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center">
                            {isFilled ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                <Check className="h-3 w-3" /> Terisi
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                Belum diisi
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Baseline Summary Metrics Strip */}
            {filledCount > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B]">Periode Terisi</span>
                  <span className="mt-0.5 block text-base font-extrabold text-[#1E293B]">
                    {filledCount} <span className="text-xs font-normal text-[#94A3B8]">/ {totalPeriods}</span>
                  </span>
                </div>
                <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-3">
                  <span className="block text-[10px] font-bold uppercase text-[#006F80]">Baseline Rata-rata</span>
                  <span className="mt-0.5 block text-base font-extrabold text-[#006F80]">
                    {baselineStats.avg !== null ? baselineStats.avg.toFixed(1) : '—'}{' '}
                    <span className="text-xs font-semibold text-[#008FA8]">{unit}</span>
                  </span>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B]">Rentang Nilai (Min / Max)</span>
                  <span className="mt-0.5 block text-sm font-bold text-[#334155]">
                    {baselineStats.min !== null ? baselineStats.min.toLocaleString('id-ID') : '—'} / {baselineStats.max !== null ? baselineStats.max.toLocaleString('id-ID') : '—'}
                  </span>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                  <span className="block text-[10px] font-bold uppercase text-[#64748B]">Nilai Periode Terakhir</span>
                  <span className="mt-0.5 block text-base font-extrabold text-[#1E293B]">
                    {baselineStats.last !== null ? baselineStats.last.toLocaleString('id-ID') : '—'}{' '}
                    <span className="text-xs font-normal text-[#64748B]">{unit}</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bagian C: Penentuan Target Sasaran */}
        <div className="rounded-xl border border-[#DCE5EC] bg-white p-4 sm:p-6 shadow-xs space-y-5">
          <div className="border-b border-[#F1F5F9] pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#E8F7F9] text-xs font-bold text-[#008FA8]">
                C
              </span>
              <h4 className="text-sm font-bold text-[#1E293B]">Penentuan Target Sasaran & Landasan</h4>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Tetapkan angka target perbaikan yang SMART (Specific, Measurable, Achievable, Relevant, Time-bound) beserta landasan perhitungannya.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Landasan Penetapan Target */}
            <div>
              <label htmlFor="target-basis" className="block text-xs font-bold text-[#334155] mb-1.5">
                Landasan Penetapan Target <span className="text-rose-600">*</span>
              </label>
              <select
                id="target-basis"
                value={targetBasis}
                onChange={e => updateField('targetBasis', e.target.value)}
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
              >
                <option value="">Pilih landasan penetapan target</option>
                <option value="Berdasarkan Tren / Data Historis">Berdasarkan Tren / Data Historis</option>
                <option value="Benchmark Internal / Best Line / Best Plant">Benchmark Internal / Best Line / Best Plant</option>
                <option value="Kebutuhan Manajemen / Pelanggan (Voice of Customer)">Kebutuhan Manajemen / Pelanggan (Voice of Customer)</option>
                <option value="Kapasitas Desain Mesin / Standar Engineering">Kapasitas Desain Mesin / Standar Engineering</option>
                <option value="Ketetapan Regulasi Mutu / Standar ISO">Ketetapan Regulasi Mutu / Standar ISO</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>

            {/* Periode Target Terstruktur */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-[#334155]">
                  Periode Target Sasaran <span className="text-rose-600">*</span>
                </label>
                <span className="text-[10px] font-semibold text-[#008FA8] bg-[#E8F7F9] px-2 py-0.5 rounded-full">
                  Skala: {step3TimeScale}
                </span>
              </div>

              {step3TimeScale === 'Bulan' && (
                <div>
                  <input
                    id="target-period-month"
                    type="month"
                    value={normalizedTargetPeriod}
                    onChange={e => updateField('targetPeriod', e.target.value)}
                    className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                  />
                </div>
              )}

              {step3TimeScale === 'Minggu' && (() => {
                const m = normalizedTargetPeriod.match(/^(\d{4})-W(\d{1,2})$/i);
                const targetYear = m ? parseInt(m[1], 10) : 2026;
                const targetWeek = m ? parseInt(m[2], 10) : 16;

                const setTargetWeek = (y: number, w: number) => {
                  const clampedW = Math.max(1, Math.min(52, w));
                  updateField('targetPeriod', `${y}-W${String(clampedW).padStart(2, '0')}`);
                };

                return (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[10px] text-[#64748B] mb-0.5">Tahun Target</span>
                      <input
                        type="number"
                        min="2020"
                        max="2035"
                        value={targetYear}
                        onChange={e => setTargetWeek(parseInt(e.target.value, 10) || targetYear, targetWeek)}
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-[#64748B] mb-0.5">Minggu Target (1–52)</span>
                      <input
                        type="number"
                        min="1"
                        max="52"
                        value={targetWeek}
                        onChange={e => setTargetWeek(targetYear, parseInt(e.target.value, 10) || 1)}
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                      />
                    </div>
                  </div>
                );
              })()}

              {step3TimeScale === 'Hari' && (
                <div>
                  <input
                    id="target-period-day"
                    type="date"
                    value={normalizedTargetPeriod}
                    onChange={e => updateField('targetPeriod', e.target.value)}
                    className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                  />
                </div>
              )}

              {step3TimeScale === 'Tahun' && (
                <div>
                  <input
                    id="target-period-year"
                    type="number"
                    min="2020"
                    max="2050"
                    value={normalizedTargetPeriod}
                    onChange={e => updateField('targetPeriod', e.target.value)}
                    placeholder="Contoh: 2027"
                    className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                  />
                </div>
              )}

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#64748B]">Label tampilan target:</span>
                <span className="font-bold text-[#006F80] bg-[#F0FAFB] border border-[#B8E2E8] px-2 py-0.5 rounded-md">
                  {targetPeriodDisplayLabel || 'Belum dipilih'}
                </span>
              </div>
            </div>
          </div>

          {/* Nilai Target yang Ingin Dicapai */}
          <div>
            <label htmlFor="target-goal" className="block text-xs font-bold text-[#334155] mb-1.5">
              Nilai Target Sasaran <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <input
                id="target-goal"
                type="number"
                step="any"
                value={targetVal}
                onChange={e => updateField('targetGoal', e.target.value)}
                placeholder="Contoh: 5.0"
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 pr-16 text-sm font-bold text-[#243447] placeholder:font-normal placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md bg-[#F1F5F9] px-2 py-0.5 text-xs font-bold text-[#64748B]">
                {unit || 'Satuan'}
              </span>
            </div>
          </div>

          {/* Target Delta & Direction Analysis Card */}
          {deltaInfo && (
            <div className={`rounded-lg border p-4 ${
              deltaInfo.isContradictory
                ? 'border-amber-300 bg-amber-50/80 text-amber-900'
                : 'border-emerald-300 bg-emerald-50/80 text-emerald-950'
            }`}>
              <div className="flex items-start gap-2.5">
                {deltaInfo.isContradictory ? (
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-xs leading-relaxed">
                  <div className="font-bold flex items-center gap-2">
                    <span>
                      {deltaInfo.isContradictory ? 'Peringatan Arah & Nilai Target' : 'Analisa Kuantitatif Target'}
                    </span>
                    <span className={`rounded-full px-2 py-0.2 text-[10px] font-bold ${
                      deltaInfo.isContradictory ? 'bg-amber-200 text-amber-900' : 'bg-emerald-200 text-emerald-900'
                    }`}>
                      {isDecreasing ? `↓ Penurunan ${Math.abs(deltaInfo.pct).toFixed(1)}%` : `↑ Peningkatan ${Math.abs(deltaInfo.pct).toFixed(1)}%`}
                    </span>
                  </div>

                  {deltaInfo.isContradictory ? (
                    <p>
                      Arah KPI adalah “<strong>{direction}</strong>”, namun nilai target (<strong>{targetVal} {unit}</strong>) bernilai lebih buruk atau sama dengan baseline rata-rata (<strong>{baselineStats.avg?.toFixed(1)} {unit}</strong>). Pada QCC, target perbaikan idealnya mengarah pada hasil yang lebih baik dari baseline. Periksa kembali angka target Anda.
                    </p>
                  ) : (
                    <p>
                      Target direncanakan {isDecreasing ? 'menurun' : 'meningkat'} sebesar <strong>{Math.abs(deltaInfo.pct).toFixed(1)}%</strong> dari baseline rata-rata (<strong>{baselineStats.avg?.toFixed(1)} {unit}</strong>) menjadi <strong>{targetVal} {unit}</strong> pada periode {targetPeriodDisplayLabel || 'target'}.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Penjelasan Landasan & SMART Criteria */}
          <div>
            <label htmlFor="target-method" className="block text-xs font-bold text-[#334155] mb-1.5">
              Alasan Penetapan Target & Kriteria SMART
            </label>
            <textarea
              id="target-method"
              rows={3}
              value={targetMethod}
              onChange={e => updateField('targetMethod', e.target.value)}
              placeholder="Jelaskan alasan penetapan target secara kuantitatif (Specific, Measurable, Achievable, Relevant, Time-bound). Contoh: Target penurunan defect porosity sebesar 50% ditetapkan berdasarkan kapasitas desain mold serta kesepakatan engineering dan tim produksi."
              className="w-full resize-y rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-3 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
            />
          </div>
        </div>

        {/* Bagian D: Preview Grafik Tren Baseline & Garis Target */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#E8F7F9] text-xs font-bold text-[#008FA8]">
              D
            </span>
            <h4 className="text-sm font-bold text-[#1E293B]">Visualisasi Grafik Tren Baseline & Target</h4>
          </div>

          <Step3TargetTrendChart
            metric={metric}
            unit={unit}
            direction={direction}
            periods={periodsWithValues}
            targetValue={targetVal}
            targetPeriod={normalizedTargetPeriod}
            targetPeriodLabel={targetPeriodDisplayLabel}
            timeScale={step3TimeScale}
          />
        </div>

        {/* Bagian E: Indikator Pendukung (Opsional Accordion) */}
        {supportingField && (
          <div className="rounded-xl border border-[#DCE5EC] bg-white overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => setShowStep3Supporting(prev => !prev)}
              className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-[#F8FAFC] transition"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F1F5F9] text-xs font-bold text-[#64748B]">
                  E
                </span>
                <div>
                  <h5 className="text-xs font-bold text-[#1E293B]">Indikator Pendukung (Opsional)</h5>
                  <p className="text-[11px] text-[#64748B]">
                    Tambahkan indikator tambahan bila circle ingin memonitor aspek sekunder (misal: biaya, waktu, atau safety).
                  </p>
                </div>
              </div>
              <ChevronDown className={`h-4 w-4 text-[#64748B] transition-transform ${showStep3Supporting ? 'rotate-180' : ''}`} />
            </button>

            {showStep3Supporting && (
              <div className="border-t border-[#EEF2F6] p-5 space-y-4">
                {renderGenericTable(supportingField)}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderStep4Workspace = () => {
    return (
      <Step4RootCauseWorkspace
        structuredTables={structuredTables}
        draftValues={draftValues}
        onUpdateStructuredTable={(step, fieldId, rows) => {
          setStructuredTables(prev => ({
            ...prev,
            [step]: { ...(prev[step] ?? {}), [fieldId]: rows }
          }));
        }}
        onUpdateDraftValue={(step, fieldId, value) => {
          setDraftValues(prev => ({
            ...prev,
            [step]: { ...(prev[step] ?? {}), [fieldId]: value }
          }));
        }}
        onShowNotice={onShowNotice}
        project={project}
        activeTab={activeStep4Tab}
        onTabChange={setActiveStep4Tab}
        onNavigateToStep={goToStep}
      />
    );
  };

  const renderStep5Workspace = () => {
    return (
      <Step5ImprovementPlanWorkspace
        structuredTables={structuredTables}
        draftValues={draftValues}
        onUpdateStructuredTable={(step, fieldId, rows) => {
          setStructuredTables(prev => ({
            ...prev,
            [step]: { ...(prev[step] ?? {}), [fieldId]: rows }
          }));
        }}
        onUpdateDraftValue={(step, fieldId, value) => {
          setDraftValues(prev => ({
            ...prev,
            [step]: { ...(prev[step] ?? {}), [fieldId]: value }
          }));
        }}
        onShowNotice={onShowNotice}
        project={project}
        activeTab={activeStep5Tab}
        onTabChange={setActiveStep5Tab}
        onNavigateToStep={goToStep}
      />
    );
  };

  const getStep5SelectedSolutionsForSlide = () => {
    const roots = (structuredTables[4]?.rootCauses ?? []).filter(r => (r.rootCause ?? '').trim());
    const rawEvals = (structuredTables[5]?.evaluations ?? []) as any[];
    const alts = (structuredTables[5]?.solutionAlternatives ?? []) as any[];

    return roots.map((r, i) => {
      const rcId = r.id || `rc-${i + 1}`;
      const decision = rawEvals.find(d => d.rootCauseId === rcId);
      const selectedAlt = alts.find(a => a.id === decision?.selectedSolutionId || (a.rootCause === r.rootCause && a.isSelected === 'true'));
      const rcAlts = alts.filter(a => a.rootCauseId === rcId || a.rootCause === r.rootCause);

      return {
        rootCauseId: rcId,
        rootCauseName: r.rootCause,
        solutionName: selectedAlt?.alternative || selectedAlt?.name || (rcAlts[0]?.alternative ? `${rcAlts[0].alternative} (Alternatif Awal)` : 'Belum ditentukan'),
        averageScore: Number(selectedAlt?.score) || (rcAlts[0]?.score ? Number(rcAlts[0].score) : 8.0),
        selectionReason: decision?.selectionReason || 'Berdasarkan evaluasi kelayakan teknis dan biaya.',
        alternativesCount: rcAlts.length
      };
    });
  };

  const getStep5ActionPlansForSlide = () => {
    const rawPlans = (structuredTables[5]?.actionPlan ?? []) as any[];
    return rawPlans.map((p, i) => ({
      id: p.id || `plan-${i + 1}`,
      rootCause: p.rootCause || '',
      rootCauseIds: Array.isArray(p.rootCauseIds) ? p.rootCauseIds : [],
      solutionName: p.solutionName || '',
      what: p.what || '',
      why: p.why || '',
      where: p.where || '',
      when: p.when || '',
      who: p.who || '',
      how: p.how || '',
      howMuch: p.howMuch || ''
    }));
  };

  const renderStep6Workspace = () => {
    return (
      <Step6ImplementationWorkspace
        structuredTables={structuredTables}
        draftValues={draftValues}
        onUpdateStructuredTable={(step, fieldId, rows) => {
          setStructuredTables(prev => ({
            ...prev,
            [step]: { ...(prev[step] ?? {}), [fieldId]: rows }
          }));
        }}
        onUpdateDraftValue={(step, fieldId, value) => {
          setDraftValues(prev => ({
            ...prev,
            [step]: { ...(prev[step] ?? {}), [fieldId]: value }
          }));
        }}
        onShowNotice={onShowNotice}
        project={project}
        activeTab={activeStep6Tab}
        onTabChange={setActiveStep6Tab}
        onNavigateToStep={goToStep}
        onOpenPreview={() => setViewMode('preview')}
      />
    );
  };

  const getStep6BeforeForSlide = (): Step6BeforeData => {
    return {
      indicator: draftValues[3]?.targetMetric || 'Indikator Utama Target',
      baseline: draftValues[3]?.targetBaseline || '—',
      target: draftValues[3]?.targetGoal || '—',
      unit: draftValues[3]?.targetUnit || '',
      direction: draftValues[3]?.targetDirection || '',
      period: draftValues[3]?.targetPeriod || '',
      description: draftValues[6]?.beforeDescription || '',
      evidenceUrl: draftValues[6]?.beforeEvidenceUrl || '',
      notes: draftValues[6]?.beforeNotes || ''
    };
  };

  const getStep6ImplementationsForSlide = (): Step6ImplementationItem[] => {
    const raw = (structuredTables[6]?.implementationStatus ?? []) as any[];
    const plans = structuredTables[5]?.actionPlan ?? [];
    return syncStep6Implementations(plans, raw);
  };

  const getStep6AfterForSlide = (): Step6AfterData => {
    const baRows = structuredTables[6]?.beforeAfter ?? [];
    const firstBa = baRows[0];
    return {
      indicator: draftValues[3]?.targetMetric || 'Indikator Utama Target',
      baselineValue: draftValues[3]?.targetBaseline || '—',
      targetValue: draftValues[3]?.targetGoal || '—',
      unit: draftValues[3]?.targetUnit || '',
      afterValue: draftValues[6]?.afterValue || firstBa?.after || '',
      period: draftValues[6]?.afterPeriod || firstBa?.period || '',
      source: draftValues[6]?.afterSource || firstBa?.source || '',
      evidenceUrl: draftValues[6]?.afterEvidenceUrl || '',
      notes: draftValues[6]?.afterNotes || firstBa?.condition || ''
    };
  };

  const getKpiAchievement = (row: StructuredRow): string => {
    if ((row.target ?? '').trim() === '' || (row.actual ?? '').trim() === '') return '—';
    const target = Number(row.target); const actual = Number(row.actual);
    if (!Number.isFinite(target) || !Number.isFinite(actual)) return '—';
    const lowerIsBetter = row.direction === 'Semakin rendah semakin baik';
    if (lowerIsBetter) {
      if (actual === 0) return target === 0 ? '100.0%' : '—';
      return `${(target / actual * 100).toFixed(1)}%`;
    }
    if (target === 0) return actual === 0 ? '100.0%' : '—';
    return `${(actual / target * 100).toFixed(1)}%`;
  };
  const renderStep1KpiTable = () => {
    const kpiReport = validateKpiData(kpiRows);
    const isFieldInvalid = (rowIndex: number, fieldKey: string): boolean => {
      const rowIssue = kpiReport.rowIssues.find(i => i.index === rowIndex);
      if (!rowIssue) return false;
      if (fieldKey === 'name') return rowIssue.missing.includes('Nama indikator KPI');
      if (fieldKey === 'target') return rowIssue.missing.includes('Target') || rowIssue.invalid.some(x => x.includes('Target'));
      if (fieldKey === 'actual') return rowIssue.missing.includes('Aktual') || rowIssue.invalid.some(x => x.includes('Aktual'));
      if (fieldKey === 'unit') return rowIssue.missing.includes('Satuan');
      if (fieldKey === 'direction') return rowIssue.missing.includes('Arah KPI');
      if (fieldKey === 'source') return rowIssue.missing.includes('Sumber data');
      if (fieldKey === 'period') return rowIssue.missing.includes('Periode');
      return false;
    };

    return (
      <div className="space-y-4 kpi-layout-container">
        {/* Banner Validasi Kelengkapan KPI */}
        {!kpiReport.isValid && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-900 space-y-2">
            <div className="flex items-center gap-2 font-bold text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>Kelengkapan Data KPI: Terdapat {kpiReport.errors.length} hal yang perlu dilengkapi/diperbaiki</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[11px] text-rose-800">
              {kpiReport.errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}
        {kpiReport.isValid && kpiRows.length > 0 && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Data KPI lengkap (1 KPI fokus terpilih: “{kpiRows.find(r => r.focus === 'Ya')?.name || 'Terpilih'}”)
          </div>
        )}

        {/* Mobile View: Cards */}
        <div className="space-y-2 kpi-cards md:hidden">
          {kpiRows.map((row, index) => (
            <div
              key={index}
              className={`rounded-xl border p-3 space-y-3 ${
                row.focus === 'Ya' ? 'border-[#8ED7E0] bg-[#F0FAFB]' : 'border-[#DCE5EC] bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between">
                <label className={`flex items-center gap-2 text-xs font-semibold ${kpiReport.focusCount !== 1 ? 'text-amber-800' : 'text-[#334155]'}`}>
                  <input
                    aria-label={`Pilih KPI fokus baris ${index + 1}`}
                    type="radio"
                    name="risalah-kpi-focus-mobile"
                    checked={row.focus === 'Ya'}
                    onChange={() => kpiRows.forEach((_, i) => updateStep1Row('kpis', i, 'focus', i === index ? 'Ya' : 'Tidak'))}
                    className="h-4 w-4 accent-[#008FA8]"
                  />
                  <span>KPI fokus {row.focus === 'Ya' && <strong className="text-[#008FA8]">(Utama)</strong>}</span>
                </label>
                <button type="button" onClick={() => removeTableRow('kpis', index)} className="text-xs font-semibold text-rose-600">
                  Hapus
                </button>
              </div>

              <label className="block">
                <span className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#526477]">
                  <span>Nama indikator KPI <span className="text-rose-600">*</span></span>
                  {isFieldInvalid(index, 'name') && <span className="text-rose-600 font-normal">Wajib diisi</span>}
                </span>
                <input
                  value={row.name ?? ''}
                  onChange={e => updateStep1Row('kpis', index, 'name', e.target.value)}
                  placeholder="Nama indikator (contoh: Defect Rate)"
                  className={`w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-xs outline-none transition ${
                    isFieldInvalid(index, 'name') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                  }`}
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#526477]">
                    <span>Target <span className="text-rose-600">*</span></span>
                    {isFieldInvalid(index, 'target') && <span className="text-rose-600 font-normal">Wajib angka</span>}
                  </span>
                  <input
                    type="number"
                    value={row.target ?? ''}
                    onChange={e => updateStep1Row('kpis', index, 'target', e.target.value)}
                    placeholder="0"
                    className={`w-full min-w-0 rounded-lg border bg-white px-2.5 py-2 text-xs outline-none transition ${
                      isFieldInvalid(index, 'target') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                    }`}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#526477]">
                    <span>Aktual <span className="text-rose-600">*</span></span>
                    {isFieldInvalid(index, 'actual') && <span className="text-rose-600 font-normal">Wajib angka</span>}
                  </span>
                  <input
                    type="number"
                    value={row.actual ?? ''}
                    onChange={e => updateStep1Row('kpis', index, 'actual', e.target.value)}
                    placeholder="0"
                    className={`w-full min-w-0 rounded-lg border bg-white px-2.5 py-2 text-xs outline-none transition ${
                      isFieldInvalid(index, 'actual') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                    }`}
                  />
                </label>
              </div>

              <div className="rounded-lg bg-white px-3 py-2 text-xs text-[#526477] border border-[#E8EEF3]">
                Perkiraan pencapaian: <strong className="text-[#006F80]">{getKpiAchievement(row)}</strong>{' '}
                <span className="text-[10px]">(sesuai arah KPI)</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#526477]">
                    <span>Satuan <span className="text-rose-600">*</span></span>
                    {isFieldInvalid(index, 'unit') && <span className="text-rose-600 font-normal">Wajib</span>}
                  </span>
                  <input
                    value={row.unit ?? ''}
                    onChange={e => updateStep1Row('kpis', index, 'unit', e.target.value)}
                    placeholder="%, pcs, jam"
                    className={`w-full min-w-0 rounded-lg border bg-white px-2.5 py-2 text-xs outline-none transition ${
                      isFieldInvalid(index, 'unit') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                    }`}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#526477]">
                    <span>Arah KPI <span className="text-rose-600">*</span></span>
                    {isFieldInvalid(index, 'direction') && <span className="text-rose-600 font-normal">Pilih arah</span>}
                  </span>
                  <select
                    value={row.direction ?? ''}
                    onChange={e => updateStep1Row('kpis', index, 'direction', e.target.value)}
                    className={`w-full min-w-0 rounded-lg border bg-white px-2 py-2 text-xs outline-none transition ${
                      isFieldInvalid(index, 'direction') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                    }`}
                  >
                    <option value="">Pilih arah</option>
                    <option value="Semakin rendah semakin baik">Makin kecil makin baik (↓)</option>
                    <option value="Semakin tinggi semakin baik">Makin besar makin baik (↑)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#526477]">
                    <span>Sumber data <span className="text-rose-600">*</span></span>
                    {isFieldInvalid(index, 'source') && <span className="text-rose-600 font-normal">Wajib</span>}
                  </span>
                  <input
                    value={row.source ?? ''}
                    onChange={e => updateStep1Row('kpis', index, 'source', e.target.value)}
                    placeholder="Laporan QC Harian"
                    className={`w-full min-w-0 rounded-lg border bg-white px-2.5 py-2 text-xs outline-none transition ${
                      isFieldInvalid(index, 'source') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                    }`}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#526477]">
                    <span>Periode <span className="text-rose-600">*</span></span>
                    {isFieldInvalid(index, 'period') && <span className="text-rose-600 font-normal">Wajib</span>}
                  </span>
                  <input
                    value={row.period ?? ''}
                    onChange={e => updateStep1Row('kpis', index, 'period', e.target.value)}
                    placeholder="Jan – Mar 2026"
                    className={`w-full min-w-0 rounded-lg border bg-white px-2.5 py-2 text-xs outline-none transition ${
                      isFieldInvalid(index, 'period') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                    }`}
                  />
                </label>
              </div>
            </div>
          ))}
          {kpiRows.length === 0 && (
            <div className="rounded-xl border border-dashed border-[#DCE5EC] p-6 text-center text-xs text-[#94A3B8]">
              Belum ada indikator KPI. Klik “+ Tambah KPI” untuk mulai mengisi.
            </div>
          )}
        </div>

        {/* Desktop View: Spreadsheet Table */}
        <div className="kpi-table hidden md:block overflow-x-auto rounded-xl border border-[#DCE5EC]">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[#F8FAFC]">
              <tr>
                {['Fokus *', 'Nama indikator KPI *', 'Target *', 'Aktual *', 'Pencapaian*', 'Satuan *', 'Arah KPI *', 'Sumber & periode *', ''].map((label, i) => (
                  <th key={`${label}-${i}`} className="border-b border-r border-[#E8EEF3] px-3 py-2.5 font-semibold text-[#526477] whitespace-nowrap">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {kpiRows.map((row, index) => (
                <tr key={index} className={`align-middle transition ${row.focus === 'Ya' ? 'bg-[#F0FAFB]/60' : 'hover:bg-[#FAFCFE]'}`}>
                  {/* Fokus Radio */}
                  <td className="border-b border-r border-[#EEF2F6] p-2 text-center">
                    <input
                      aria-label={`KPI fokus baris ${index + 1}`}
                      type="radio"
                      name="risalah-kpi-focus"
                      checked={row.focus === 'Ya'}
                      onChange={() => kpiRows.forEach((_, i) => updateStep1Row('kpis', i, 'focus', i === index ? 'Ya' : 'Tidak'))}
                      className="h-4 w-4 accent-[#008FA8] cursor-pointer"
                    />
                  </td>
                  {/* Nama */}
                  <td className="min-w-[190px] border-b border-r border-[#EEF2F6] p-1.5">
                    <input
                      value={row.name ?? ''}
                      onChange={e => updateStep1Row('kpis', index, 'name', e.target.value)}
                      placeholder="Nama indikator (mis: Defect Rate)"
                      className={`w-full rounded-lg border px-2.5 py-2 text-xs outline-none transition ${
                        isFieldInvalid(index, 'name') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                      }`}
                    />
                  </td>
                  {/* Target */}
                  <td className="min-w-[85px] border-b border-r border-[#EEF2F6] p-1.5">
                    <input
                      type="number"
                      value={row.target ?? ''}
                      onChange={e => updateStep1Row('kpis', index, 'target', e.target.value)}
                      placeholder="0"
                      className={`w-20 rounded-lg border px-2 py-2 text-xs outline-none transition ${
                        isFieldInvalid(index, 'target') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                      }`}
                    />
                  </td>
                  {/* Aktual */}
                  <td className="min-w-[85px] border-b border-r border-[#EEF2F6] p-1.5">
                    <input
                      type="number"
                      value={row.actual ?? ''}
                      onChange={e => updateStep1Row('kpis', index, 'actual', e.target.value)}
                      placeholder="0"
                      className={`w-20 rounded-lg border px-2 py-2 text-xs outline-none transition ${
                        isFieldInvalid(index, 'actual') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                      }`}
                    />
                  </td>
                  {/* Pencapaian */}
                  <td className="min-w-[95px] border-b border-r border-[#EEF2F6] p-2 text-center font-bold text-[#006F80]">
                    {getKpiAchievement(row)}
                  </td>
                  {/* Satuan */}
                  <td className="min-w-[90px] border-b border-r border-[#EEF2F6] p-1.5">
                    <input
                      value={row.unit ?? ''}
                      onChange={e => updateStep1Row('kpis', index, 'unit', e.target.value)}
                      placeholder="% / pcs"
                      className={`w-20 rounded-lg border px-2 py-2 text-xs outline-none transition ${
                        isFieldInvalid(index, 'unit') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                      }`}
                    />
                  </td>
                  {/* Arah */}
                  <td className="min-w-[180px] border-b border-r border-[#EEF2F6] p-1.5">
                    <select
                      value={row.direction ?? ''}
                      onChange={e => updateStep1Row('kpis', index, 'direction', e.target.value)}
                      className={`w-full rounded-lg border bg-white px-2 py-2 text-xs outline-none transition ${
                        isFieldInvalid(index, 'direction') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                      }`}
                    >
                      <option value="">Pilih arah KPI</option>
                      <option value="Semakin rendah semakin baik">Makin kecil makin baik (↓)</option>
                      <option value="Semakin tinggi semakin baik">Makin besar makin baik (↑)</option>
                    </select>
                  </td>
                  {/* Sumber & Periode */}
                  <td className="min-w-[190px] border-b border-r border-[#EEF2F6] p-1.5">
                    <input
                      value={row.source ?? ''}
                      onChange={e => updateStep1Row('kpis', index, 'source', e.target.value)}
                      placeholder="Sumber data (QC Report)"
                      className={`mb-1 w-full rounded-lg border px-2 py-1.5 text-xs outline-none transition ${
                        isFieldInvalid(index, 'source') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                      }`}
                    />
                    <input
                      value={row.period ?? ''}
                      onChange={e => updateStep1Row('kpis', index, 'period', e.target.value)}
                      placeholder="Periode (Jan – Mar 2026)"
                      className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none transition ${
                        isFieldInvalid(index, 'period') ? 'border-rose-400 bg-rose-50/20 focus:border-rose-500' : 'border-[#DCE5EC] focus:border-[#008FA8]'
                      }`}
                    />
                  </td>
                  {/* Hapus */}
                  <td className="border-b border-[#EEF2F6] p-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeTableRow('kpis', index)}
                      className="rounded-lg px-2 py-2 text-xs text-rose-600 hover:bg-rose-50"
                      aria-label={`Hapus KPI ${index + 1}`}
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
              {kpiRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-xs text-[#94A3B8]">
                    Belum ada indikator KPI. Klik “+ Tambah KPI” di bawah untuk mulai mengisi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => addTableRow('kpis')}
            className="inline-flex items-center gap-2 rounded-full border border-[#B8E2E8] bg-[#F0FAFB] px-3.5 py-2 text-xs font-semibold text-[#006F80] hover:bg-[#E3F6F8] transition"
          >
            + Tambah KPI
          </button>
          <span className="text-[11px] text-[#64748B]">
            * Seluruh kolom bertanda bintang wajib diisi dan tepat satu KPI harus dipilih sebagai fokus utama.
          </span>
        </div>
      </div>
    );
  };

  const renderParetoHierarchy = () => {
    const levels = Array.from({ length: paretoMaxLevel }, (_, i) => i + 1);

    return (
      <div className="space-y-6">
        {/* Section A: Periode Analisis Data */}
        <div className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-4 sm:p-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <label htmlFor="pareto-period-input" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#006F80]">
                <span>A. Periode Analisis Data</span>
                <span className="text-rose-600">*</span>
              </label>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                Periode data berlaku untuk seluruh tingkatan Pareto (Level 1 dan seluruh level breakdown).
              </p>
            </div>
            <div className="w-full sm:w-80">
              <input
                id="pareto-period-input"
                type="text"
                value={paretoPeriod}
                onChange={e => handleUpdateParetoPeriod(e.target.value)}
                placeholder="Contoh: Jan – Des 2024 atau Q1 2024"
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#94A3B8] outline-none transition focus:border-[#008FA8] focus:ring-2 focus:ring-[#008FA8]/10"
              />
            </div>
          </div>
        </div>

        {/* Levels loop: Level 1 (Pareto Utama) & Level 2+ (Breakdown Bertingkat) */}
        <div className="space-y-6">
          {levels.map(level => {
            const isMain = level === 1;
            const levelRows = getParetoRowsForLevel(level);
            const levelData = computeLevelPareto(levelRows);
            const selectedName = getActiveSelectedForLevel(level);
            const isTop = isTopCategorySelected(level);
            const titleKey = `paretoTitle${level}`;
            const titleValue = draftValues[1]?.[titleKey] ?? '';

            const parentName = !isMain ? getActiveSelectedForLevel(level - 1) : '';
            const parentRow = !isMain
              ? paretoRows.find(r => (Number(r.level) || 1) === level - 1 && (r.category ?? '').trim().toLowerCase() === parentName.trim().toLowerCase())
              : undefined;
            const parentValue = parentRow ? (Number(parentRow.value) || 0) : 0;
            const isMismatched = !isMain && parentName && parentValue > 0 && Math.abs(levelData.total - parentValue) > 0.0001;
            const isMatched = !isMain && parentName && parentValue > 0 && Math.abs(levelData.total - parentValue) <= 0.0001;

            return (
              <div
                key={level}
                className="rounded-xl border border-[#DCE5EC] bg-white p-4 sm:p-5 shadow-xs transition"
              >
                {/* Header per level */}
                <div className="border-b border-[#EEF2F6] pb-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${isMain ? 'bg-[#008FA8] text-white' : 'bg-[#0F172A] text-white'}`}>
                          {isMain ? 'Pareto Utama (Level 1)' : `Breakdown Bertingkat (Level ${level})`}
                        </span>
                        {!isMain && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF5FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E40AF]">
                            <span>Induk:</span>
                            <strong className="max-w-[200px] truncate">{parentName || 'Belum dipilih'}</strong>
                            {parentValue > 0 && <span className="text-[#3B82F6]">({parentValue.toLocaleString('id-ID')} {paretoUnit})</span>}
                          </span>
                        )}
                        <span className="rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-semibold text-[#475569]">
                          Total: <strong className="text-[#006F80]">{levelData.total.toLocaleString('id-ID')} {paretoUnit}</strong>
                        </span>
                      </div>

                      {/* Judul Analisis Level */}
                      <div className="mt-3">
                        <label htmlFor={`pareto-title-${level}`} className="mb-1 block text-[11px] font-semibold text-[#526477]">
                          Judul Analisis {isMain ? 'Pareto Level 1' : `Breakdown Level ${level}`}
                        </label>
                        <input
                          id={`pareto-title-${level}`}
                          value={titleValue}
                          onChange={e => setDraftValues(previous => ({
                            ...previous,
                            1: { ...(previous[1] ?? {}), [titleKey]: e.target.value }
                          }))}
                          placeholder={isMain ? 'Contoh: Pareto Level 1: Jenis Defect' : `Contoh: Breakdown Level ${level}: Area / Part`}
                          className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs font-semibold text-[#243447] outline-none transition focus:border-[#008FA8]"
                        />
                      </div>
                    </div>

                    {/* Action buttons header level */}
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addParetoRowToLevel(level)}
                        disabled={!isMain && !parentName}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#B8E2E8] bg-[#F0FAFB] px-3 py-2 text-xs font-semibold text-[#006F80] hover:bg-[#E3F6F8] disabled:cursor-not-allowed disabled:opacity-40 transition"
                      >
                        <Plus className="h-3.5 w-3.5" /> Tambah Kategori
                      </button>
                      {!isMain && (
                        <button
                          type="button"
                          onClick={() => removeParetoLevel(level)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Hapus Level
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Warning / Confirmation Banner Nilai Induk vs Subtotal Breakdown */}
                  {!isMain && isMismatched && (
                    <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <div className="leading-relaxed">
                        <strong>Perhatian:</strong> Subtotal level breakdown ini (<strong>{levelData.total.toLocaleString('id-ID')} {paretoUnit}</strong>) berbeda dari nilai kategori induk “<strong>{parentName}</strong>” (<strong>{parentValue.toLocaleString('id-ID')} {paretoUnit}</strong>). Periksa kembali konsistensi data rincian Anda.
                      </div>
                    </div>
                  )}
                  {!isMain && isMatched && (
                    <div className="mt-3.5 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Subtotal konsisten dengan nilai kategori induk ({parentValue.toLocaleString('id-ID')} {paretoUnit}).
                    </div>
                  )}
                </div>

                {/* Body Table & Cards */}
                <div className="mt-4 space-y-3">
                  {levelData.items.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#DCE5EC] bg-[#F8FAFC] px-4 py-8 text-center text-xs text-[#94A3B8]">
                      {isMain
                        ? 'Belum ada kategori Pareto utama. Klik "+ Tambah Kategori" untuk mulai mengisi.'
                        : `Belum ada rincian breakdown untuk kategori induk "${parentName || '...' }". Klik "+ Tambah Kategori" untuk menambahkan rincian.`}
                    </div>
                  ) : (
                    <>
                      {/* Desktop Table View */}
                      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#DCE5EC]">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="bg-[#F8FAFC]">
                            <tr>
                              <th className="w-14 border-b border-r border-[#E8EEF3] px-3 py-2.5 text-center font-semibold text-[#526477]">
                                Pilih
                              </th>
                              <th className="min-w-[200px] border-b border-r border-[#E8EEF3] px-3 py-2.5 font-semibold text-[#526477]">
                                Nama Kategori Masalah
                              </th>
                              <th className="w-32 border-b border-r border-[#E8EEF3] px-3 py-2.5 text-center font-semibold text-[#526477]">
                                Nilai
                              </th>
                              <th className="w-28 border-b border-r border-[#E8EEF3] px-3 py-2.5 text-center font-semibold text-[#526477]">
                                Satuan
                              </th>
                              <th className="w-24 border-b border-r border-[#E8EEF3] px-3 py-2.5 text-center font-semibold text-[#526477]">
                                Kum %
                              </th>
                              <th className="w-16 border-b border-[#E8EEF3] px-3 py-2.5 text-center font-semibold text-[#526477]">
                                Aksi
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {levelData.items.map((item, index) => {
                              const isChecked = selectedName === item.row.category && !!item.row.category;
                              return (
                                <tr
                                  key={item.row.id}
                                  className={`align-middle transition ${isChecked ? 'bg-[#F0FAFB]' : 'hover:bg-[#FAFCFE]'}`}
                                >
                                  {/* 1. Pilih (Radio) */}
                                  <td className="border-b border-r border-[#EEF2F6] p-2 text-center">
                                    <input
                                      type="radio"
                                      name={`pareto-select-level-${level}`}
                                      checked={isChecked}
                                      onChange={() => {
                                        if (item.row.category) {
                                          setSelectedParetoParents(prev => ({ ...prev, [level]: item.row.category ?? '' }));
                                        }
                                      }}
                                      aria-label={`Pilih kategori ${item.row.category || index + 1} sebagai fokus breakdown`}
                                      className="h-4 w-4 accent-[#008FA8] cursor-pointer"
                                    />
                                  </td>

                                  {/* 2. Nama kategori */}
                                  <td className="border-b border-r border-[#EEF2F6] p-2">
                                    <input
                                      value={item.row.category ?? ''}
                                      onChange={e => updateParetoRowById(item.row.id, 'category', e.target.value)}
                                      placeholder="Nama kategori masalah"
                                      aria-label={`Nama kategori baris ${index + 1}`}
                                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs text-[#243447] outline-none transition focus:border-[#008FA8]"
                                    />
                                  </td>

                                  {/* 3. Nilai */}
                                  <td className="border-b border-r border-[#EEF2F6] p-2">
                                    <input
                                      type="number"
                                      min="0"
                                      value={item.row.value ?? ''}
                                      onChange={e => updateParetoRowById(item.row.id, 'value', e.target.value)}
                                      placeholder="0"
                                      aria-label={`Nilai baris ${index + 1}`}
                                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-center text-xs font-semibold text-[#243447] outline-none transition focus:border-[#008FA8]"
                                    />
                                  </td>

                                  {/* 4. Satuan (editable di Level 1, read-only badge di Level 2+) */}
                                  <td className="border-b border-r border-[#EEF2F6] p-2 text-center">
                                    {isMain ? (
                                      <input
                                        value={paretoUnit}
                                        onChange={e => handleUpdateParetoUnit(e.target.value)}
                                        placeholder="pcs / %"
                                        aria-label="Satuan Pareto Level 1"
                                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2 py-1.5 text-center text-xs text-[#243447] outline-none transition focus:border-[#008FA8]"
                                      />
                                    ) : (
                                      <span className="inline-flex items-center rounded-lg bg-[#F1F5F9] px-2.5 py-1 text-xs font-semibold text-[#475569]">
                                        {paretoUnit || '—'}
                                      </span>
                                    )}
                                  </td>

                                  {/* 5. Kum % */}
                                  <td className="border-b border-r border-[#EEF2F6] p-2 text-center">
                                    <span className="inline-flex items-center rounded-full bg-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#334155]">
                                      {item.cumulative.toFixed(1)}%
                                    </span>
                                  </td>

                                  {/* 6. Aksi */}
                                  <td className="border-b border-[#EEF2F6] p-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => removeParetoRowById(item.row.id)}
                                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 transition"
                                      title="Hapus baris kategori"
                                      aria-label={`Hapus baris ${index + 1}`}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Card View */}
                      <div className="md:hidden space-y-3">
                        {levelData.items.map((item, index) => {
                          const isChecked = selectedName === item.row.category && !!item.row.category;
                          return (
                            <div
                              key={item.row.id}
                              className={`rounded-xl border p-3 space-y-2.5 transition ${isChecked ? 'border-[#008FA8] bg-[#F0FAFB]' : 'border-[#DCE5EC] bg-[#F8FAFC]'}`}
                            >
                              <div className="flex items-center justify-between">
                                <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`pareto-select-mobile-${level}`}
                                    checked={isChecked}
                                    onChange={() => {
                                      if (item.row.category) {
                                        setSelectedParetoParents(prev => ({ ...prev, [level]: item.row.category ?? '' }));
                                      }
                                    }}
                                    className="h-4 w-4 accent-[#008FA8]"
                                  />
                                  <span>Pilih untuk didalami</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => removeParetoRowById(item.row.id)}
                                  className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 transition"
                                  aria-label={`Hapus baris ${index + 1}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>

                              <div>
                                <span className="mb-1 block text-[11px] font-semibold text-[#526477]">Nama Kategori Masalah</span>
                                <input
                                  value={item.row.category ?? ''}
                                  onChange={e => updateParetoRowById(item.row.id, 'category', e.target.value)}
                                  placeholder="Nama kategori masalah"
                                  className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                                />
                              </div>

                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <span className="mb-1 block text-[11px] font-semibold text-[#526477]">Nilai</span>
                                  <input
                                    type="number"
                                    min="0"
                                    value={item.row.value ?? ''}
                                    onChange={e => updateParetoRowById(item.row.id, 'value', e.target.value)}
                                    placeholder="0"
                                    className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2 py-2 text-center text-xs font-semibold text-[#243447]"
                                  />
                                </div>
                                <div>
                                  <span className="mb-1 block text-[11px] font-semibold text-[#526477]">Satuan</span>
                                  {isMain ? (
                                    <input
                                      value={paretoUnit}
                                      onChange={e => handleUpdateParetoUnit(e.target.value)}
                                      placeholder="pcs / %"
                                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2 py-2 text-center text-xs text-[#243447]"
                                    />
                                  ) : (
                                    <div className="flex h-[34px] items-center justify-center rounded-lg bg-[#F1F5F9] px-2 text-xs font-semibold text-[#475569]">
                                      {paretoUnit || '—'}
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <span className="mb-1 block text-[11px] font-semibold text-[#526477]">Kum %</span>
                                  <div className="flex h-[34px] items-center justify-center rounded-lg bg-[#E2E8F0] px-2 text-xs font-bold text-[#334155]">
                                    {item.cumulative.toFixed(1)}%
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* Reason Statement jika memilih kategori selain nilai tertinggi */}
                  {!isTop && levelData.items.length > 1 && (
                    <div className="mt-3.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                        <div>
                          <h6 className="text-xs font-bold text-amber-900">
                            Reason Statement / Alasan Pemilihan Pareto <span className="text-rose-600">*</span>
                          </h6>
                          <p className="text-[11px] text-amber-800 leading-relaxed">
                            Secara prinsip, breakdown dilakukan pada kategori dengan nilai Pareto tertinggi. Anda memilih kategori “<strong>{selectedName}</strong>”. Jelaskan pertimbangan khusus pemilihannya agar dapat dipertanggungjawabkan pada saat evaluasi.
                          </p>
                        </div>
                      </div>
                      <textarea
                        value={draftValues[1]?.[`paretoReason${level}`] ?? ''}
                        onChange={e => setDraftValues(previous => ({
                          ...previous,
                          1: { ...(previous[1] ?? {}), [`paretoReason${level}`]: e.target.value }
                        }))}
                        placeholder="Contoh: Kategori ini dipilih karena memiliki dampak biaya paling besar dan menjadi prioritas manajemen, meskipun frekuensinya bukan yang tertinggi."
                        rows={2}
                        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#94A3B8] outline-none focus:border-[#008FA8] focus:ring-1 focus:ring-[#008FA8]"
                      />
                    </div>
                  )}

                  {/* Visualisasi Grafik Pareto (Level 1) & Breakdown (Level 2+) */}
                  <div className="mt-5 rounded-xl border border-[#DCE5EC] bg-white p-3.5 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2F6] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className="text-xs font-bold text-[#243447]">
                          {isMain ? 'Visualisasi Grafik Pareto Level 1' : `Visualisasi Grafik Breakdown Level ${level}`}
                        </h5>
                        {!isMain && parentName && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF5FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#1E40AF]">
                            <span>Induk:</span>
                            <strong className="max-w-[200px] truncate">{parentName}</strong>
                            {parentValue > 0 && <span className="text-[#3B82F6]">({parentValue.toLocaleString('id-ID')} {paretoUnit})</span>}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B]">
                        Total {isMain ? 'Pareto' : `Breakdown L${level}`}: <strong className="text-[#006F80]">{levelData.total.toLocaleString('id-ID')} {paretoUnit}</strong>
                      </span>
                    </div>

                    {!levelData.hasValues || levelData.items.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[#94A3B8]">
                        {isMain
                          ? 'Grafik Pareto akan terbentuk otomatis setelah kategori memiliki nilai numerik yang valid.'
                          : `Grafik Breakdown Level ${level} akan terbentuk otomatis setelah rincian kategori memiliki nilai numerik yang valid.`}
                      </p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <svg
                          viewBox="0 0 620 260"
                          role="img"
                          aria-label={`Grafik ${isMain ? 'Pareto Level 1' : `Breakdown Level ${level}`} kategori masalah dan persentase kumulatif`}
                          className="h-auto w-full min-w-[480px]"
                        >
                          <text x="8" y="16" fontSize="10" fill="#526477">Nilai</text>
                          <text x="580" y="16" fontSize="10" fill="#526477">Kumulatif</text>
                          {[0, 25, 50, 75, 100].map(tick => {
                            const y = 190 - tick * 1.45;
                            return (
                              <g key={tick}>
                                <line x1="48" x2="570" y1={y} y2={y} stroke="#E8EEF3" strokeWidth="1" />
                                <text x="40" y={y + 3} fontSize="9" textAnchor="end" fill="#94A3B8">
                                  {(levelData.total * tick / 100).toLocaleString('id-ID', { maximumFractionDigits: 0 })}
                                </text>
                                <text x="576" y={y + 3} fontSize="9" fill="#94A3B8">{tick}%</text>
                              </g>
                            );
                          })}
                          {levelData.items.map(({ row, numericValue }, i) => {
                            const slot = 522 / levelData.items.length;
                            const barW = Math.max(8, slot * 0.68);
                            const h = levelData.total > 0 ? (numericValue / levelData.total) * 145 : 0;
                            const x = 48 + i * slot + (slot - barW) / 2;
                            const y = 190 - h;
                            return (
                              <g key={`${row.id}-${i}`}>
                                <rect x={x} y={y} width={barW} height={h} rx="2" fill={isMain ? '#008FA8' : '#0F766E'} />
                                <text x={x + barW / 2} y={Math.max(27, y - 5)} textAnchor="middle" fontSize="9" fontWeight="600" fill="#334155">
                                  {numericValue.toLocaleString('id-ID')}
                                </text>
                                <text x={x + barW / 2} y="207" textAnchor="middle" fontSize="9" fill="#526477">
                                  {(row.category ?? '').length > 12 ? `${(row.category ?? '').slice(0, 11)}…` : (row.category ?? '')}
                                </text>
                              </g>
                            );
                          })}
                          <polyline
                            points={levelData.items.map(({ cumulative }, i) => `${48 + (i + 0.5) * (522 / levelData.items.length)},${190 - cumulative * 1.45}`).join(' ')}
                            fill="none"
                            stroke="#D97706"
                            strokeWidth="2.5"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                          {levelData.items.map(({ cumulative }, i) => (
                            <circle
                              key={`cum-${i}`}
                              cx={48 + (i + 0.5) * (522 / levelData.items.length)}
                              cy={190 - cumulative * 1.45}
                              r="3.5"
                              fill="#D97706"
                              stroke="white"
                              strokeWidth="1.5"
                            />
                          ))}
                          <line x1="48" x2="570" y1="190" y2="190" stroke="#94A3B8" />
                        </svg>
                        <div className="mt-1 flex flex-wrap gap-4 text-[10px] text-[#64748B]">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`h-2.5 w-2.5 rounded-sm ${isMain ? 'bg-[#008FA8]' : 'bg-[#0F766E]'}`} /> Nilai / frekuensi
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-0.5 w-4 bg-amber-600" /> Persentase kumulatif
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom CTA: Tambah Level Breakdown */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-dashed border-[#B8E2E8] bg-[#F0FAFB] p-4 sm:p-5">
          <div>
            <h5 className="text-xs font-bold text-[#006F80]">Ingin memperdalam analisis masalah?</h5>
            <p className="mt-0.5 text-xs text-[#526477]">
              Kategori fokus pada Level {paretoMaxLevel} yang terpilih adalah “<strong>{getActiveSelectedForLevel(paretoMaxLevel) || 'belum ada kategori'}</strong>”.
            </p>
          </div>
          <button
            type="button"
            onClick={addNextBreakdownLevel}
            disabled={!getActiveSelectedForLevel(paretoMaxLevel)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#007F91] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#006F80] disabled:cursor-not-allowed disabled:opacity-40 transition"
          >
            <Plus className="h-4 w-4" /> Tambah Level Breakdown (Level {paretoMaxLevel + 1})
          </button>
        </div>
      </div>
    );
  };

  /**
   * Helper untuk membersihkan dan mengekstrak label konteks dari judul level (misal: "Part Number", "Line", "Unit").
   */
  const extractContextFromTitle = (title: string): string => {
    if (!title) return '';
    // Hapus prefix seperti "Pareto Level 1: ", "Breakdown Level 2: ", "Level 2: ", dsb.
    const clean = title.replace(/^(pareto|breakdown)?\s*level\s*\d+\s*:?\s*/i, '').trim();
    if (/^(breakdown|analisis|kategori|pareto|data)$/i.test(clean)) return '';
    return clean;
  };

  /**
   * Helper untuk mengidentifikasi apakah teks/konteks merupakan lokasi, sistem, alat, atau shift (preposisi "di").
   */
  const isLocationOrToolContext = (text: string): boolean => {
    const lower = text.toLowerCase();
    const locationKeywords = [
      'line', 'unit', 'area', 'lokasi', 'tempat', 'posisi', 'stasiun', 'station',
      'mesin', 'machine', 'die', 'mold', 'mould', 'plant', 'workshop', 'seksi', 'section',
      'shift', 'regu', 'grup', 'proses', 'tahap', 'departemen', 'dept', 'gedung'
    ];
    return locationKeywords.some(kw => new RegExp(`(^|\\b|\\s|/|_|-)${kw}(\\b|\\s|/|_|-|$)`, 'i').test(lower));
  };

  /**
   * Helper untuk mengonstruksi deskriptor breakdown dari judul dan nama kategori.
   */
  const formatBreakdownDescriptor = (title: string, category: string): { text: string; isLocation: boolean } => {
    const cleanCat = category.trim();
    const cleanContext = extractContextFromTitle(title);
    let displayText = cleanCat;

    if (cleanContext) {
      const lowerCat = cleanCat.toLowerCase();
      const lowerCtx = cleanContext.toLowerCase();
      // Bila kategori belum mengandung kata kunci konteks judul (contoh: judul "Part Number", kategori "ABC-123")
      if (!lowerCat.includes(lowerCtx)) {
        displayText = `${cleanContext} ${cleanCat}`;
      }
    }

    const isLoc = isLocationOrToolContext(cleanContext) || isLocationOrToolContext(cleanCat);
    return {
      text: displayText,
      isLocation: isLoc
    };
  };

  /**
   * Merumuskan kalimat Kesimpulan Masalah otomatis dari Pareto Level 1 dan rantai breakdown terpilih.
   * Bersifat faktual, objektif, kuantitatif tanpa kata-kata subjektif seperti "Tingginya...", "Banyaknya...".
   */
  const generateProblemConclusion = (): string => {
    // 1. Ambil baris terpilih pada Pareto Level 1
    const lvl1Rows = paretoRows.filter(r => (Number(r.level) || 1) === 1 && (r.category ?? '').trim());
    if (lvl1Rows.length === 0) return '';

    const sortedLvl1 = [...lvl1Rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const explicit1 = selectedParetoParents[1];
    const lvl1Row = (explicit1 && sortedLvl1.find(r => r.id === explicit1 || (r.category ?? '').trim().toLowerCase() === explicit1.trim().toLowerCase()))
      || sortedLvl1[0];

    if (!lvl1Row || !(lvl1Row.category ?? '').trim()) return '';

    // 2. Telusuri rantai breakdown induk-anak sesuai cabang terpilih hingga level terdalam
    interface ChainNode {
      level: number;
      id: string;
      category: string;
      value: number;
      title: string;
    }

    const chain: ChainNode[] = [{
      level: 1,
      id: lvl1Row.id,
      category: lvl1Row.category.trim(),
      value: Number(lvl1Row.value) || 0,
      title: (draftValues[1]?.paretoTitle1 ?? '').trim()
    }];

    for (let lvl = 2; lvl <= paretoMaxLevel; lvl++) {
      const parentCategory = chain[chain.length - 1].category;
      const childRows = paretoRows.filter(
        r => Number(r.level) === lvl &&
          (r.category ?? '').trim() &&
          (r.parent ?? '').trim().toLowerCase() === parentCategory.toLowerCase()
      );
      if (childRows.length === 0) break;

      const sortedChildren = [...childRows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
      const explicitChild = selectedParetoParents[lvl];
      const selectedChild = (explicitChild && sortedChildren.find(r => r.id === explicitChild || (r.category ?? '').trim().toLowerCase() === explicitChild.trim().toLowerCase()))
        || sortedChildren[0];

      if (!selectedChild || !(selectedChild.category ?? '').trim()) break;

      chain.push({
        level: lvl,
        id: selectedChild.id,
        category: selectedChild.category.trim(),
        value: Number(selectedChild.value) || 0,
        title: (draftValues[1]?.[`paretoTitle${lvl}`] ?? '').trim()
      });
    }

    if (chain.length === 0) return '';

    // 3. Rumuskan subjek masalah secara objektif (tanpa "Tingginya", "Banyaknya", "Parahnya", dsb.)
    const primaryCat = chain[0].category;
    const lowerPrimary = primaryCat.toLowerCase();
    const issueKeywords = [
      'defect', 'cacat', 'reject', 'rejection', 'biaya', 'cost', 'loss', 'losses',
      'downtime', 'kerusakan', 'masalah', 'kebocoran', 'komplain', 'klaim',
      'keterlambatan', 'keausan', 'pemborosan', 'waste'
    ];
    const alreadyHasIssuePrefix = issueKeywords.some(kw => lowerPrimary.startsWith(kw) || lowerPrimary.includes(` ${kw}`));

    let problemSubject = primaryCat;
    if (!alreadyHasIssuePrefix) {
      const lvl1Title = (chain[0].title || '').toLowerCase();
      if (lvl1Title.includes('biaya') || lvl1Title.includes('cost')) {
        problemSubject = `Biaya ${primaryCat}`;
      } else if (lvl1Title.includes('downtime')) {
        problemSubject = `Downtime ${primaryCat}`;
      } else if (lvl1Title.includes('reject')) {
        problemSubject = `Reject ${primaryCat}`;
      } else {
        // Format standar faktual QCC
        problemSubject = `Defect ${primaryCat}`;
      }
    }

    // 4. Hubungkan rincian breakdown (Level 2+) secara kontekstual
    const breakdownNodes = chain.slice(1);
    const descriptors = breakdownNodes.map(node =>
      formatBreakdownDescriptor(node.title, node.category)
    );

    const objectItems: string[] = [];
    const locationItems: string[] = [];

    descriptors.forEach(desc => {
      if (desc.isLocation) {
        locationItems.push(desc.text);
      } else {
        objectItems.push(desc.text);
      }
    });

    let relationClause = '';
    if (objectItems.length > 0 && locationItems.length > 0) {
      relationClause = `pada ${objectItems.join(', ')} di ${locationItems.join(', ')}`;
    } else if (objectItems.length > 0) {
      relationClause = `pada ${objectItems.join(', ')}`;
    } else if (locationItems.length > 0) {
      relationClause = `di ${locationItems.join(', ')}`;
    }

    // 5. Ambil nilai kuantitatif dari level breakdown terdalam yang dipilih
    const finalNode = chain[chain.length - 1];
    const finalVal = Number(finalNode.value) || 0;
    const formattedVal = finalVal.toLocaleString('id-ID');
    const unitText = (paretoUnit ?? '').trim();
    const valueStr = unitText ? `sebesar ${formattedVal} ${unitText}` : `sebesar ${formattedVal}`;

    // 6. Periode analisis Pareto
    const cleanPeriod = (paretoPeriod ?? '').trim();
    const periodStr = cleanPeriod
      ? (cleanPeriod.toLowerCase().startsWith('periode') ? cleanPeriod : `periode ${cleanPeriod}`)
      : '';

    // 7. Susun menjadi satu kalimat alami bahasa Indonesia
    // Contoh tanpa breakdown: "Defect Baret / Scratch, periode Januari–Maret 2026, sebesar 450 pcs."
    // Contoh bertingkat: "Defect Baret / Scratch pada Panel Hood Inner di Die R15 Kanan Bawah (Shift 2 & 3), periode Januari–Maret 2026, sebesar 240 pcs."
    if (!relationClause && !periodStr) {
      return `${problemSubject} ${valueStr}.`;
    }

    const parts: string[] = [];
    if (relationClause) {
      parts.push(`${problemSubject} ${relationClause}`);
    } else {
      parts.push(problemSubject);
    }

    if (periodStr) {
      parts.push(periodStr);
    }

    parts.push(valueStr);

    return `${parts.join(', ')}.`;
  };

  const renderStep1Workspace = () => {
    const generatedConclusion = generateProblemConclusion();
    const sections = [
      { id: 'kpi' as const, label: 'KPI', title: 'Data Kinerja KPI', desc: 'Masukkan KPI yang relevan dengan area perbaikan. Pilih satu KPI fokus dan isi arah indikator sesuai definisi resminya.' },
      { id: 'pareto' as const, label: 'Pareto & Breakdown', title: 'Pareto & Breakdown Bertingkat', desc: 'Catat periode data, kategori Pareto utama, serta rincian breakdown bertingkat secara terintegrasi dalam satu alur analisis.' },
      { id: 'theme' as const, label: 'Kesimpulan', title: 'Kesimpulan Masalah', desc: 'Rangkuman hasil akhir analisis Pareto dan seluruh rangkaian breakdown bertingkat.' },
      { id: 'review' as const, label: 'Review', title: 'Review Step 1', desc: 'Periksa kelengkapan, konsistensi data, keterkaitan tema, dan kesiapan penyajian.' }
    ];
    const selected = sections.find(section => section.id === activeStep1Section) ?? sections[0];
    return <div className="space-y-5">
      <div className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-3 sm:p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="text-sm font-bold text-[#243447]">Data dan analisis</h4><p className="mt-1 text-xs text-[#64748B]">Pilih bagian yang ingin dikerjakan. Ini adalah subbagian Step 1, bukan step tambahan.</p></div><span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-[#64748B]">Bagian {sections.findIndex(section => section.id === activeStep1Section) + 1} / {sections.length}</span></div>
        <nav aria-label="Bagian Step 1" className="mt-3 flex flex-wrap gap-2">{sections.map(section => <button key={section.id} type="button" onClick={() => setActiveStep1Section(section.id)} aria-pressed={activeStep1Section === section.id} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${activeStep1Section === section.id ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]' : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9]'}`}>{section.label}</button>)}</nav>
      </div>
      <section className="space-y-4"><div><h4 className="text-sm font-bold text-[#243447]">{selected.title}</h4><p className="mt-1 text-xs leading-relaxed text-[#64748B]">{selected.desc}</p></div>
        {activeStep1Section === 'kpi' && renderStep1KpiTable()}
        {activeStep1Section === 'pareto' && renderParetoHierarchy()}
        {activeStep1Section === 'theme' && (
          <div className="space-y-4 rounded-xl border border-[#DCE5EC] bg-white p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#EEF2F6] pb-3">
              <div>
                <label htmlFor="problem-conclusion-input" className="block text-xs font-bold uppercase tracking-wider text-[#006F80]">
                  Kesimpulan Masalah <span className="text-rose-600">*</span>
                </label>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Hasil akhir analisis yang merangkum Pareto dan rangkaian breakdown hingga level terdalam.
                </p>
              </div>

              {/* Action button: Buat / Perbarui Kesimpulan dari Pareto */}
              {generatedConclusion && (
                <button
                  type="button"
                  onClick={() => updateField('theme', generatedConclusion)}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#B8E2E8] bg-[#F0FAFB] px-3.5 py-2 text-xs font-semibold text-[#006F80] hover:bg-[#E3F6F8] transition"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#008FA8]" />
                  {activeValues.theme?.trim() ? 'Perbarui dari Pareto' : 'Buat Kesimpulan dari Pareto'}
                </button>
              )}
            </div>

            {/* Notice jika belum ada data Pareto */}
            {!generatedConclusion && (
              <div className="rounded-lg border border-dashed border-[#DCE5EC] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#64748B]">
                Analisis Pareto belum memiliki kategori atau nilai yang cukup. Lengkapi data pada bagian <strong>Pareto & Breakdown</strong> terlebih dahulu untuk dapat menyusun kesimpulan otomatis.
              </div>
            )}

            {/* Notice jika data Pareto berubah setelah pengguna mengedit manual */}
            {generatedConclusion && activeValues.theme?.trim() && activeValues.theme.trim() !== generatedConclusion.trim() && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div className="flex-1 leading-relaxed">
                  Data Pareto atau breakdown Anda berbeda dengan kesimpulan di bawah. Jika ingin menyesuaikan dengan data terbaru, klik tombol “<strong>Perbarui dari Pareto</strong>” di atas.
                </div>
              </div>
            )}

            {/* Textarea utama yang luas */}
            <div className="space-y-1.5">
              <textarea
                id="problem-conclusion-input"
                value={activeValues.theme ?? ''}
                onChange={event => updateField('theme', event.target.value)}
                placeholder="Kesimpulan masalah akan dirumuskan berdasarkan hasil Pareto dan breakdown yang telah diisi."
                rows={4}
                className="w-full min-w-0 resize-y rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-3 text-sm leading-relaxed text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-2 focus:ring-[#008FA8]/10"
              />
              <p className="text-[11px] text-[#64748B]">
                Anda bebas memperbaiki dan menyempurnakan redaksi kalimat secara manual sesuai kebutuhan laporan.
              </p>
            </div>
          </div>
        )}
        {activeStep1Section === 'review' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#DCE5EC] bg-white p-3">
                <p className="text-[11px] text-[#64748B]">KPI terisi</p>
                <p className="mt-1 text-xl font-bold text-[#243447]">
                  {kpiRows.filter(row => Object.values(row).some(value => (value ?? '').trim())).length}
                </p>
              </div>
              <div className="rounded-xl border border-[#DCE5EC] bg-white p-3">
                <p className="text-[11px] text-[#64748B]">Kategori Pareto utama</p>
                <p className="mt-1 text-xl font-bold text-[#243447]">
                  {getParetoChildren(1).filter(({ row }) => (row.category ?? '').trim()).length}
                </p>
              </div>
              <div className="rounded-xl border border-[#DCE5EC] bg-white p-3">
                <p className="text-[11px] text-[#64748B]">Level breakdown</p>
                <p className="mt-1 text-xl font-bold text-[#243447]">
                  {Math.max(0, paretoMaxLevel - 1)}
                </p>
              </div>
            </div>

            {/* Validasi Kelengkapan Data KPI Card */}
            {(() => {
              const kpiReport = validateKpiData(kpiRows);
              return (
                <div className={`rounded-xl border p-4 ${!kpiReport.isValid ? 'border-amber-300 bg-amber-50/80' : 'border-emerald-300 bg-emerald-50/80'}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b pb-2.5 border-black/5">
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${!kpiReport.isValid ? 'bg-amber-600 text-white' : 'bg-emerald-600 text-white'}`}>
                        {!kpiReport.isValid ? 'Status: Perlu diperbaiki' : 'Status: Lengkap'}
                      </span>
                      <h5 className="text-xs font-bold text-[#243447]">Validasi Kelengkapan Data KPI</h5>
                    </div>
                    {!kpiReport.isValid && (
                      <button
                        type="button"
                        onClick={() => setActiveStep1Section('kpi')}
                        className="inline-flex items-center gap-1 self-start sm:self-auto rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition shadow-2xs"
                      >
                        Perbaiki Data KPI →
                      </button>
                    )}
                  </div>
                  {!kpiReport.isValid ? (
                    <div className="mt-2.5 space-y-1.5">
                      <p className="text-xs font-medium text-amber-900">
                        Lengkapi field wajib pada indikator KPI sebelum Step 1 dinyatakan siap:
                      </p>
                      <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-amber-900">
                        {kpiReport.errors.map((issue, index) => (
                          <li key={`${index}-${issue}`}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs leading-relaxed text-emerald-800">
                      Seluruh indikator KPI telah terisi lengkap dengan angka valid dan satu KPI fokus utama telah ditetapkan.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Pemeriksaan kelengkapan dan konsistensi umum */}
            <div className={`rounded-xl border p-4 ${currentValidation.length ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}>
              <h5 className="text-xs font-bold text-[#243447]">Pemeriksaan kelengkapan dan konsistensi lainnya</h5>
              {currentValidation.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#526477]">
                  {currentValidation.map((issue, index) => (
                    <li key={`${index}-${issue}`}>{issue}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-[#526477]">
                  Tidak ada masalah yang terdeteksi oleh pemeriksaan dasar. Pastikan angka, sumber, bukti, dan rumusan tema sesuai kondisi sebenarnya.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#DCE5EC] bg-white p-4">
              <h5 className="text-xs font-bold text-[#243447]">Kesiapan penyajian</h5>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                Periksa mode Preview untuk memastikan slide terbaca, grafik dan tabel tidak terpotong, serta konten tidak terlalu padat. Penilaian ini belum memeriksa render slide secara otomatis.
              </p>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className="mt-3 rounded-lg border border-[#B8E2E8] bg-[#F0FAFB] px-3 py-2 text-xs font-bold text-[#006F80] hover:bg-[#E8F7F9] transition"
              >
                Buka Slide Preview (16:9)
              </button>
            </div>
          </div>
        )}
      </section>
      <div className="flex items-center justify-between gap-2 border-t border-[#E8EEF3] pt-4"><button type="button" disabled={sections.findIndex(section => section.id === activeStep1Section) === 0} onClick={() => setActiveStep1Section(sections[Math.max(0, sections.findIndex(section => section.id === activeStep1Section) - 1)].id)} className="rounded-lg border border-[#DCE5EC] px-3 py-2 text-xs font-semibold text-[#526477] disabled:opacity-40">Bagian sebelumnya</button><button type="button" disabled={sections.findIndex(section => section.id === activeStep1Section) === sections.length - 1} onClick={() => setActiveStep1Section(sections[Math.min(sections.length - 1, sections.findIndex(section => section.id === activeStep1Section) + 1)].id)} className="rounded-lg bg-[#007F91] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Bagian berikutnya</button></div>
    </div>;
  };

  const updateField = (fieldId: string, value: string) => {
    setDraftValues(previous => ({
      ...previous,
      [activeStep]: { ...(previous[activeStep] ?? {}), [fieldId]: value }
    }));
  };

  const goToStep = (stepNumber: number) => {
    setActiveStep(stepNumber);
    const nextSlides = slidesByStep[stepNumber];
    if (nextSlides?.length) setActiveSlideId(nextSlides[0].id);
    else setActiveSlideId('');
    const editor = document.getElementById('risalah-editor-top');
    editor?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const ensureSlides = (): RisalahSlide[] => {
    if (activeStep === 1) return activeSlides;
    return slidesByStep[activeStep] ?? [defaultSlide(currentStep)];
  };

  const updateSlides = (updater: (slides: RisalahSlide[]) => RisalahSlide[]) => {
    setSlidesByStep(previous => {
      const current = activeStep === 1 ? (previous[1] ?? activeSlides) : (previous[activeStep] ?? [defaultSlide(currentStep)]);
      return { ...previous, [activeStep]: updater(current) };
    });
  };

  const addSlide = () => {
    const slideNumber = (activeStep === 1 ? activeSlides.length : ensureSlides().length) + 1;
    const slide: RisalahSlide = {
      id: createId(),
      title: `${currentStep.shortName} — Slide Tambahan ${slideNumber}`,
      subtitle: 'Slide tambahan dengan editor blok',
      blocks: [{ id: createId(), kind: 'text' as SlideBlockKind, title: 'Konten Baru', body: '' }]
    };
    if (activeStep === 1) {
      setSlidesByStep(previous => ({
        ...previous,
        1: [...(previous[1] ?? activeSlides), slide]
      }));
    } else {
      updateSlides(current => [...current, slide]);
    }
    setActiveSlideId(slide.id);
    onShowNotice('Slide tambahan berhasil dibuat.');
  };

  const updateSlide = (slideId: string, patch: Partial<RisalahSlide>) => {
    setSlidesByStep(previous => {
      const current = previous[activeStep] ?? (activeStep === 1 ? activeSlides : [defaultSlide(currentStep)]);
      const exists = current.some(s => s.id === slideId);
      if (exists) {
        return {
          ...previous,
          [activeStep]: current.map(slide => slide.id === slideId ? { ...slide, ...patch } : slide)
        };
      }
      const matched = activeSlides.find(s => s.id === slideId);
      if (matched) {
        return {
          ...previous,
          [activeStep]: [...current, { ...matched, ...patch }]
        };
      }
      return previous;
    });
  };

  const moveSlide = (slideId: string, direction: -1 | 1) => {
    if (activeStep === 1) {
      const index = activeSlides.findIndex(item => item.id === slideId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= activeSlides.length) return;
      const copy = [...activeSlides];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      setSlidesByStep(prev => ({ ...prev, 1: copy }));
      return;
    }
    updateSlides(current => {
      const index = current.findIndex(slide => slide.id === slideId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const deleteSlide = (slideId: string) => {
    const targetSlide = activeSlides.find(s => s.id === slideId);
    if (targetSlide?.isTemplate || targetSlide?.templateType) {
      onShowNotice('Slide utama dibentuk otomatis dari data form Step 1 dan tidak dapat dihapus.');
      return;
    }
    const current = ensureSlides();
    if (activeStep !== 1 && current.length <= 1) {
      onShowNotice('Setiap Step harus memiliki minimal satu slide.');
      return;
    }
    const next = activeSlides.filter(slide => slide.id !== slideId);
    setSlidesByStep(previous => ({
      ...previous,
      [activeStep]: (previous[activeStep] ?? []).filter(s => s.id !== slideId)
    }));
    if (activeSlideId === slideId) {
      setActiveSlideId(next[0]?.id ?? '');
    }
    onShowNotice('Slide berhasil dihapus.');
  };

  const moveSlideBlock = (slideId: string, blockId: string, direction: -1 | 1) => {
    updateSlides(current => current.map(item => {
      if (item.id !== slideId) return item;
      const bIndex = item.blocks.findIndex(b => b.id === blockId);
      const target = bIndex + direction;
      if (bIndex < 0 || target < 0 || target >= item.blocks.length) return item;
      const copy = [...item.blocks];
      [copy[bIndex], copy[target]] = [copy[target], copy[bIndex]];
      return { ...item, blocks: copy };
    }));
  };

  const getStep1SummaryLines = (): string[] => {
    const lines: string[] = [];
    if (paretoPeriod) lines.push(`Periode Analisis Pareto: ${paretoPeriod}`);
    if (paretoUnit) lines.push(`Basis Satuan Pareto: ${paretoUnit}`);
    for (let lvl = 1; lvl <= paretoMaxLevel; lvl++) {
      const lvlRows = getParetoRowsForLevel(lvl);
      const { items, total } = computeLevelPareto(lvlRows);
      const title = draftValues[1]?.[`paretoTitle${lvl}`] || (lvl === 1 ? 'Pareto Level 1' : `Breakdown Level ${lvl}`);
      const parent = lvl > 1 ? getActiveSelectedForLevel(lvl - 1) : '';
      const selected = getActiveSelectedForLevel(lvl);
      const reason = draftValues[1]?.[`paretoReason${lvl}`];
      if (items.length > 0) {
        lines.push(`--- ${title} (Total: ${total.toLocaleString('id-ID')} ${paretoUnit}) ---`);
        if (parent) lines.push(`Induk: ${parent}`);
        items.forEach((it, idx) => {
          const isFokus = it.row.category === selected ? ' [Fokus]' : '';
          lines.push(`${idx + 1}. ${it.row.category}: ${it.numericValue.toLocaleString('id-ID')} ${paretoUnit} (Kum: ${it.cumulative.toFixed(1)}%)${isFokus}`);
        });
        if (reason) lines.push(`Alasan Pemilihan Fokus: ${reason}`);
      }
    }
    return lines;
  };

  const refreshSlideFromForm = () => {
    const slide = activeSlide ?? ensureSlides()[0];
    if (!slide) return;
    const lines: string[] = [];
    if (activeStep === 1) {
      lines.push(...getStep1SummaryLines());
    } else if (activeStep === 4) {
      const fb = (structuredTables[4]?.fishboneCauses ?? []) as any[];
      const why = (structuredTables[4]?.whyAnalysisPaths ?? []) as any[];
      const roots = (structuredTables[4]?.rootCauses ?? []) as any[];
      if (fb.length > 0) {
        lines.push('--- Dugaan Penyebab (Fishbone 4M+1E) ---');
        fb.forEach((c, idx) => {
          lines.push(`${idx + 1}. [${c.category}] ${c.cause}${c.needsWhyAnalysis ? ' [Lanjut ke Why Analysis]' : ''}`);
        });
      }
      if (why.length > 0) {
        lines.push('--- Penelusuran Why Analysis per Kondisi Aktual ---');
        why.forEach((p, idx) => {
          const chain = p.levels?.map((l: any) => `W${l.level}: ${l.answer}`).join(' → ');
          lines.push(`${idx + 1}. Kondisi: ${p.sourceActualText} | Alur: ${chain} | Akar: ${p.rootCauseCandidate || 'Dalam proses'}`);
        });
      }
      if (roots.length > 0) {
        lines.push('--- Daftar Akar Masalah Terverifikasi ---');
        roots.forEach((r, idx) => {
          lines.push(`${idx + 1}. ${r.rootCause} (Status: ${r.status || 'Belum diverifikasi'}, Bukti: ${r.verificationEvidence || r.verification || '—'})`);
        });
      }
    }
    currentStep.sections.forEach(section => {
      section.fields.forEach(field => {
        if (activeStep === 1 && field.id === 'pareto') return;
        if (field.table) {
          const rows = structuredTables[activeStep]?.[field.id] ?? [];
          const populated = rows.filter(row => field.table!.some(column => (row[column.id] ?? '').trim()));
          if (populated.length) {
            lines.push(`${field.label}:`);
            populated.forEach((row, index) => {
              const values = field.table!.map(column => {
                const value = (row[column.id] ?? '').trim();
                if (!value) return '';
                if (column.id === 'evidence' && (value.startsWith('data:image/') || value.startsWith('blob:'))) {
                  const fname = (row.evidenceName ?? '').trim();
                  return `${column.label}: [Foto: ${fname || 'Lampiran Bukti'}]`;
                }
                return `${column.label}: ${value}`;
              }).filter(Boolean);
              lines.push(`${index + 1}. ${values.join(' | ')}`);
            });
          }
        } else {
          const value = (draftValues[activeStep]?.[field.id] ?? '').trim();
          if (value) lines.push(`${field.label}: ${value}`);
        }
      });
    });
    if (!lines.length) {
      onShowNotice('Belum ada data form yang dapat dimasukkan ke slide. Isi form terlebih dahulu.');
      return;
    }
    const body = lines.join('\n');
    const block: SlideBlock = { id: 'form-data-snapshot', kind: 'data', title: `Ringkasan data Step ${activeStep}`, body };
    updateSlide(slide.id, { blocks: slide.blocks.some(item => item.id === block.id)
      ? slide.blocks.map(item => item.id === block.id ? block : item)
      : [...slide.blocks, block] });
    onShowNotice('Ringkasan data form ditambahkan ke slide. Perbarui kembali setelah data form berubah.');
  };

  const addSlideBlock = (kind: SlideBlockKind) => {
    const slide = activeSlide ?? ensureSlides()[0];
    if (!slide) return;
    const labels: Record<SlideBlockKind, string> = { text: 'Teks', table: 'Tabel / data', image: 'Gambar', document: 'Dokumen', data: 'Data / grafik', video: 'Video' };
    const prompts: Record<SlideBlockKind, string> = { text: 'Tuliskan isi konten di sini.', table: 'Tempel ringkasan tabel atau data di sini.', image: 'Tempel URL gambar yang dapat diakses; upload file belum tersedia.', document: 'Tempel URL dokumen atau nama referensi file; upload file belum tersedia.', data: 'Masukkan ringkasan data, angka, atau sumber grafik. Jangan mengarang data.', video: 'Tempel URL video; pemutar video belum tersedia.' };
    const block = { id: createId(), kind, title: labels[kind], body: prompts[kind] };
    updateSlides(current => current.map(item => item.id === slide.id ? { ...item, blocks: [...item.blocks, block] } : item));
  };

  const renderPreview = () => {
    const slides = activeSlides.length ? activeSlides : [defaultSlide(currentStep)];
    const slide = activeSlide ?? slides[0];
    const isStep1 = activeStep === 1;
    const isTemplateSlide = isStep1 && Boolean(slide.isTemplate || slide.templateType);
    const activeSlideIndex = slides.findIndex(item => item.id === slide.id);
    const slideNumber = (activeSlideIndex >= 0 ? activeSlideIndex : 0) + 1;
    const totalSlideCount = slides.length;

    // For non-step1 slides, keep form-snapshot block capability
    const liveFormLines: string[] = [];
    if (!isStep1) {
      currentStep.sections.forEach(section => section.fields.forEach(field => {
        if (field.table) {
          const rows = structuredTables[activeStep]?.[field.id] ?? [];
          const populated = rows.filter(row => field.table!.some(column => (row[column.id] ?? '').trim()));
          if (populated.length) {
            liveFormLines.push(`${field.label}:`);
            populated.forEach((row, index) => {
              const values = field.table!.map(column => {
                const value = (row[column.id] ?? '').trim();
                return value ? `${column.label}: ${value}` : '';
              }).filter(Boolean);
              liveFormLines.push(`${index + 1}. ${values.join(' | ')}`);
            });
          }
        } else {
          const value = (draftValues[activeStep]?.[field.id] ?? '').trim();
          if (value) liveFormLines.push(`${field.label}: ${value}`);
        }
      }));
    }
    const liveSnapshot = liveFormLines.join('\n');
    const hasSnapshotBlock = slide.blocks.some(block => block.id === 'form-data-snapshot');
    const previewBlocks = slide.blocks.map(block => block.id === 'form-data-snapshot' ? { ...block, body: liveSnapshot || 'Belum ada data form yang diisi.' } : block);
    if (!isStep1 && liveSnapshot && !hasSnapshotBlock) {
      previewBlocks.push({ id: 'live-form-data', kind: 'data', title: `Data form · Step ${activeStep}`, body: liveSnapshot });
    }

    return (
      <div className="rounded-2xl border border-[#DCE5EC] bg-white overflow-hidden shadow-sm">
        {/* Workspace Slide Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#E8EEF3] bg-[#F8FAFC]">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#243447]">
              <Eye className="h-4 w-4 text-[#008FA8]" />
              <span>Workspace Slide Risalah</span>
            </div>
            <p className="mt-0.5 text-[10px] text-[#64748B]">
              Step {activeStep} · {slides.length} slide {isStep1 ? '(16:9 Balanced Layout)' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#008FA8] px-3 py-2 text-xs font-semibold text-white hover:bg-[#007B91] transition shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah slide</span>
          </button>
        </div>

        {/* Slide Navigation Tab Strip */}
        <div className="border-b border-[#E8EEF3] px-4 py-2.5 bg-white overflow-hidden">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {slides.map((item, index) => {
              const isCurrent = slide.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSlideId(item.id)}
                  className={`inline-flex items-center justify-center rounded-lg border px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    isCurrent
                      ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]'
                      : 'border-[#DCE5EC] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
                  }`}
                >
                  Slide {index + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Slide Editing Toolbar */}
        <div className="p-3 sm:p-4 space-y-4">
          <div className="flex flex-col gap-2.5 rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[10px] font-bold uppercase text-[#64748B] mb-0.5">Judul Slide</label>
                <input
                  aria-label="Judul slide"
                  value={slide.title}
                  onChange={event => updateSlide(slide.id, { title: event.target.value })}
                  className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E293B] outline-none focus:border-[#008FA8]"
                  placeholder="Judul slide"
                />
              </div>

              {isStep1 && (
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-[10px] font-bold uppercase text-[#64748B] mb-0.5">Subjudul / Catatan (Opsional)</label>
                  <input
                    aria-label="Subjudul slide"
                    value={slide.subtitle ?? ''}
                    onChange={event => updateSlide(slide.id, { subtitle: event.target.value })}
                    className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                    placeholder="Subjudul slide"
                  />
                </div>
              )}

              <div className="flex items-end gap-1.5 pt-3 sm:pt-0">
                <button
                  type="button"
                  onClick={() => moveSlide(slide.id, -1)}
                  disabled={slides.findIndex(item => item.id === slide.id) === 0}
                  className="rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-40"
                  title="Geser ke kiri"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => moveSlide(slide.id, 1)}
                  disabled={slides.findIndex(item => item.id === slide.id) === slides.length - 1}
                  className="rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-40"
                  title="Geser ke kanan"
                >
                  →
                </button>
                <button
                  type="button"
                  onClick={() => deleteSlide(slide.id)}
                  disabled={isTemplateSlide}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                    isTemplateSlide
                      ? 'border-[#E2E8F0] bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed'
                      : 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                  }`}
                  title={isTemplateSlide ? 'Slide utama dibuat otomatis dari form' : 'Hapus slide'}
                >
                  {isTemplateSlide ? 'Slide Utama' : 'Hapus'}
                </button>
              </div>
            </div>

            {/* Step 1 Slide 1 KPI Controls */}
            {isStep1 && slide.templateType === 'step1-kpi' && (
              <div className="flex flex-col gap-2 border-t border-[#EEF2F6] pt-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase text-[#64748B]">Tampilan KPI:</span>
                    <div className="inline-flex rounded-lg border border-[#DCE5EC] bg-white p-0.5">
                      {(['auto', 'chart', 'cards', 'table'] as const).map(mode => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateSlide(slide.id, { kpiDisplayMode: mode })}
                          className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                            (slide.kpiDisplayMode || 'auto') === mode
                              ? 'bg-[#008FA8] text-white shadow-2xs'
                              : 'text-[#64748B] hover:text-[#1E293B]'
                          }`}
                        >
                          {mode === 'auto' ? 'Otomatis' : mode === 'chart' ? 'Grafik' : mode === 'cards' ? 'Kartu' : 'Tabel'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#64748B] mb-0.5">
                      Judul Sumbu X (KPI)
                    </label>
                    <input
                      type="text"
                      value={slide.kpiXAxisTitle ?? ''}
                      onChange={e => updateSlide(slide.id, { kpiXAxisTitle: e.target.value })}
                      placeholder="Status Indikator (Target vs Aktual)"
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E293B] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#64748B] mb-0.5">
                      Judul Sumbu Y (KPI)
                    </label>
                    <input
                      type="text"
                      value={slide.kpiYAxisTitle ?? ''}
                      onChange={e => updateSlide(slide.id, { kpiYAxisTitle: e.target.value })}
                      placeholder="Nilai Capaian (Satuan)"
                      className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E293B] outline-none focus:border-[#008FA8]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 1 Pareto & Breakdown Controls */}
            {isStep1 && (slide.templateType === 'step1-pareto' || slide.templateType === 'step1-breakdown-summary' || slide.templateType === 'step1-kpi-pareto') && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF2F6] pt-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={slide.showCumulativeCurve !== false}
                    onChange={e => updateSlide(slide.id, { showCumulativeCurve: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#008FA8] focus:ring-[#008FA8]"
                  />
                  <span>Garis Kumulatif Pareto (%)</span>
                </label>
              </div>
            )}
          </div>

          {/* 16:9 Presentation Canvas Container */}
          <div
            className="relative w-full overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-md select-none"
            style={{ aspectRatio: '16 / 9' }}
          >
            <div className="absolute inset-0 flex flex-col p-[3.5%] bg-linear-to-b from-white via-white to-[#F8FAFC]">
              {/* Slide Corporate Top Bar */}
              <div className="flex items-center justify-between border-b border-[#E8EEF3] pb-[1%] text-[clamp(7px,0.72vw,10px)] font-bold uppercase tracking-[0.12em] text-[#008FA8] shrink-0">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#E8F7F9] px-1.5 py-0.5 text-[#006F80]">
                    ADR QCC · RISALAH DIGITAL
                  </span>
                  <span className="text-[#64748B] font-semibold lowercase">
                    step {activeStep} — {currentStep.shortName}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {participation?.circleNameSnapshot && (
                    <span className="text-[#64748B] font-semibold">{participation?.circleNameSnapshot}</span>
                  )}
                  <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-bold text-[#1E293B]">
                    Slide {slideNumber} dari {totalSlideCount}
                  </span>
                </div>
              </div>

              {/* Slide Title & Subtitle */}
              <div className="mt-[1.2%] mb-[1.2%] shrink-0">
                <h3 className="text-[clamp(13px,1.65vw,23px)] font-black leading-tight text-[#12263A]">
                  {slide.title || 'Judul slide'}
                </h3>
                {slide.subtitle && (
                  <p className="text-[clamp(7.5px,0.75vw,11px)] text-[#64748B] font-medium mt-0.5">
                    {slide.subtitle}
                  </p>
                )}
              </div>

              {/* Main Slide Content Area */}
              <div className="flex-1 min-h-0 overflow-hidden">
                {isStep1 && slide.templateType === 'step1-kpi' ? (
                  <Slide1KpiPerformance
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    kpiRows={kpiRows}
                    paretoRows={paretoRows}
                    paretoUnit={paretoUnit}
                    paretoPeriod={paretoPeriod}
                    paretoMaxLevel={paretoMaxLevel}
                    selectedParetoParents={selectedParetoParents}
                    draftConclusion={activeValues.theme || draftValues[1]?.theme || ''}
                    draftValues={draftValues[1] ?? {}}
                    getKpiAchievement={getKpiAchievement}
                    getActiveSelectedForLevel={getActiveSelectedForLevel}
                  />
                ) : isStep1 && slide.templateType === 'step1-pareto' ? (
                  <Slide2ParetoMain
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    kpiRows={kpiRows}
                    paretoRows={paretoRows}
                    paretoUnit={paretoUnit}
                    paretoPeriod={paretoPeriod}
                    paretoMaxLevel={paretoMaxLevel}
                    selectedParetoParents={selectedParetoParents}
                    draftConclusion={activeValues.theme || draftValues[1]?.theme || ''}
                    draftValues={draftValues[1] ?? {}}
                    getKpiAchievement={getKpiAchievement}
                    getActiveSelectedForLevel={getActiveSelectedForLevel}
                  />
                ) : isStep1 && slide.templateType === 'step1-kpi-pareto' ? (
                  <Slide1KpiPareto
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    kpiRows={kpiRows}
                    paretoRows={paretoRows}
                    paretoUnit={paretoUnit}
                    paretoPeriod={paretoPeriod}
                    paretoMaxLevel={paretoMaxLevel}
                    selectedParetoParents={selectedParetoParents}
                    draftConclusion={activeValues.theme || draftValues[1]?.theme || ''}
                    draftValues={draftValues[1] ?? {}}
                    getKpiAchievement={getKpiAchievement}
                    getActiveSelectedForLevel={getActiveSelectedForLevel}
                  />
                ) : isStep1 && slide.templateType === 'step1-breakdown-summary' ? (
                  <Slide2BreakdownSummary
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    kpiRows={kpiRows}
                    paretoRows={paretoRows}
                    paretoUnit={paretoUnit}
                    paretoPeriod={paretoPeriod}
                    paretoMaxLevel={paretoMaxLevel}
                    selectedParetoParents={selectedParetoParents}
                    draftConclusion={activeValues.theme || draftValues[1]?.theme || ''}
                    draftValues={draftValues[1] ?? {}}
                    getKpiAchievement={getKpiAchievement}
                    getActiveSelectedForLevel={getActiveSelectedForLevel}
                  />
                ) : isStep1 && slide.templateType === 'step1-selected-branch' ? (
                  <Slide3SelectedBranch
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    kpiRows={kpiRows}
                    paretoRows={paretoRows}
                    paretoUnit={paretoUnit}
                    paretoPeriod={paretoPeriod}
                    paretoMaxLevel={paretoMaxLevel}
                    selectedParetoParents={selectedParetoParents}
                    draftConclusion={activeValues.theme || draftValues[1]?.theme || ''}
                    draftValues={draftValues[1] ?? {}}
                    getKpiAchievement={getKpiAchievement}
                    getActiveSelectedForLevel={getActiveSelectedForLevel}
                  />
                ) : isStep1 && slide.templateType === 'step1-conclusion' ? (
                  <Slide4Conclusion
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    kpiRows={kpiRows}
                    paretoRows={paretoRows}
                    paretoUnit={paretoUnit}
                    paretoPeriod={paretoPeriod}
                    paretoMaxLevel={paretoMaxLevel}
                    selectedParetoParents={selectedParetoParents}
                    draftConclusion={activeValues.theme || draftValues[1]?.theme || ''}
                    draftValues={draftValues[1] ?? {}}
                    getKpiAchievement={getKpiAchievement}
                    getActiveSelectedForLevel={getActiveSelectedForLevel}
                  />
                ) : isStep1 ? (
                  <CustomBlocksSlide blocks={slide.blocks} />
                ) : activeStep === 3 ? (
                  <Slide3TargetPlan
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    targetMetric={draftValues[3]?.targetMetric || ''}
                    targetUnit={draftValues[3]?.targetUnit || ''}
                    targetDirection={draftValues[3]?.targetDirection || 'Semakin rendah semakin baik'}
                    targetGoal={draftValues[3]?.targetGoal || ''}
                    targetPeriod={draftValues[3]?.targetPeriod || ''}
                    targetBasis={draftValues[3]?.targetBasis || ''}
                    targetMethod={draftValues[3]?.targetMethod || ''}
                    periods={getStep3ActivePeriodsWithValues()}
                  />
                ) : activeStep === 4 ? (
                  <Slide4CauseEffect
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    fishboneCauses={(structuredTables[4]?.fishboneCauses ?? []) as any}
                    whyPaths={(structuredTables[4]?.whyAnalysisPaths ?? []) as any}
                    rootCauses={(structuredTables[4]?.rootCauses ?? []) as any}
                    influentialCount={(structuredTables[2]?.observations ?? []).filter(r => (r.influential ?? '').trim() === 'Ya').length}
                  />
                ) : activeStep === 5 ? (
                  <Slide5ImprovementPlan
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    selectedSolutions={getStep5SelectedSolutionsForSlide()}
                    actionPlans={getStep5ActionPlansForSlide()}
                    totalRootCausesCount={(structuredTables[4]?.rootCauses ?? []).filter(r => (r.rootCause ?? '').trim()).length}
                  />
                ) : activeStep === 6 ? (
                  <Slide6Implementation
                    slide={slide}
                    slideIndex={slideNumber - 1}
                    totalSlides={totalSlideCount}
                    documentTitle={documentTitle}
                    documentTheme={documentTheme}
                    circleName={participation?.circleNameSnapshot}
                    beforeData={getStep6BeforeForSlide()}
                    implementations={getStep6ImplementationsForSlide()}
                    afterData={getStep6AfterForSlide()}
                  />
                ) : (
                  <div className="flex-1 space-y-[2%] overflow-hidden">
                    {previewBlocks.map(block => (
                      <div key={block.id} className="min-h-0">
                        <div className="text-[clamp(7px,0.8vw,11px)] font-bold text-[#008FA8]">
                          {block.title}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-[clamp(8px,1vw,13px)] leading-relaxed text-[#334155]">
                          {block.body || 'Konten belum diisi.'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Slide Corporate Bottom Bar */}
              <div className="mt-auto border-t border-[#E8EEF3] pt-[1%] flex items-center justify-between text-[clamp(6.5px,0.7vw,9.5px)] text-[#94A3B8] shrink-0">
                <span className="truncate max-w-[65%]">{documentTheme}</span>
                <span className="font-semibold text-[#64748B]">Draft Risalah · PT Selamat Sempurna Tbk</span>
              </div>
            </div>
          </div>

          {/* Under-canvas Controls / Block Editor */}
          {isTemplateSlide ? (
            <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-3 text-xs leading-relaxed text-[#31566A]">
              <div className="flex items-center gap-2 font-bold text-[#006F80] mb-0.5">
                <Sparkles className="h-4 w-4 text-[#008FA8]" />
                <span>Slide Utama Otomatis dari Form Step 1</span>
              </div>
              <p className="text-[11px] text-[#526477]">
                Visualisasi KPI, grafik Pareto, breakdown bertingkat, dan kesimpulan masalah disusun otomatis berdasarkan data form. Perubahan angka pada tabel form langsung terbarui di slide ini secara real-time.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-3">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#243447]">Editor Blok Konten Slide</div>
                  <p className="text-[10px] text-[#64748B]">Tambahkan elemen konten untuk melengkapi presentasi.</p>
                </div>
                {!isStep1 && (
                  <button
                    type="button"
                    onClick={refreshSlideFromForm}
                    className="rounded-lg border border-[#9DDCE4] bg-[#E8F7F9] px-2.5 py-1.5 text-[10px] font-bold text-[#006B7A]"
                  >
                    ↻ Perbarui ringkasan dari form
                  </button>
                )}
              </div>

              {/* Add Block Action Buttons */}
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                {(['text', 'table', 'image', 'document', 'data', 'video'] as SlideBlockKind[]).map(kind => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => addSlideBlock(kind)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#526477] hover:border-[#008FA8] hover:text-[#008FA8] transition shadow-2xs"
                  >
                    <Plus className="h-3 w-3" />
                    <span>
                      {
                        ({
                          text: 'Teks',
                          table: 'Tabel',
                          image: 'Gambar',
                          document: 'Dokumen',
                          data: 'Data / Grafik',
                          video: 'Video'
                        } as Record<SlideBlockKind, string>)[kind]
                      }
                    </span>
                  </button>
                ))}
              </div>

              {/* Block List with Move Up, Move Down, Delete */}
              <div className="space-y-3">
                {slide.blocks.map((block, bIdx) => (
                  <div key={block.id} className="rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-2xs">
                    <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-[#008FA8]">
                        {block.kind === 'text'
                          ? 'Teks'
                          : block.kind === 'table'
                          ? 'Tabel / Data'
                          : block.kind === 'image'
                          ? 'Gambar'
                          : block.kind === 'document'
                          ? 'Dokumen'
                          : block.kind === 'data'
                          ? 'Data / Grafik'
                          : 'Video'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveSlideBlock(slide.id, block.id, -1)}
                          disabled={bIdx === 0}
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                          title="Naikkan posisi"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSlideBlock(slide.id, block.id, 1)}
                          disabled={bIdx === slide.blocks.length - 1}
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                          title="Turunkan posisi"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSlide(slide.id, { blocks: slide.blocks.filter(item => item.id !== block.id) })}
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

                    <input
                      aria-label="Nama blok konten"
                      value={block.title}
                      onChange={event => updateSlideBlock(slide.id, block.id, { title: event.target.value })}
                      className="mb-2 w-full rounded-lg border border-[#DCE5EC] px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-[#008FA8]"
                      placeholder="Judul blok konten"
                    />
                    <textarea
                      aria-label="Isi blok konten"
                      value={block.body}
                      onChange={event => updateSlideBlock(slide.id, block.id, { body: event.target.value })}
                      rows={2}
                      className="w-full resize-y rounded-lg border border-[#DCE5EC] px-2.5 py-1.5 text-xs leading-relaxed outline-none focus:border-[#008FA8]"
                      placeholder="Isi atau data blok konten..."
                    />
                    {['image', 'document', 'video'].includes(block.kind) && (
                      <p className="mt-1 text-[10px] text-amber-700">
                        Catatan: Masukkan tautan/URL atau teks referensi file.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5" id="risalah-editor-top">
      <div className="rounded-2xl border border-[#DCE5EC] bg-white p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B] mb-2">
              <span className="font-bold text-[#008FA8]">RISALAH DIGITAL QCC</span><span>•</span><span>8-Step PDCA</span>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold ${saveState === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}><Info className="h-3 w-3" /> {saveState === 'error' ? 'Gagal menyimpan di browser' : saveState === 'loading' ? 'Memuat draft…' : 'Draft tersimpan di browser'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-[#12263A] leading-tight">Penyusunan Risalah QCC</h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#526477]">Lengkapi data pada setiap langkah PDCA. Tema dan judul risalah dirumuskan setelah analisis Step 1 selesai, bukan ditetapkan di awal.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {mockConfig.state === 'REVISION_REQUIRED' && <button type="button" onClick={onNavigateFeedback} className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100">Lihat catatan revisi <ArrowRight className="h-3.5 w-3.5" /></button>}
            <button type="button" onClick={() => setShowHelp(value => !value)} className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5EC] px-3 py-2 text-xs font-semibold text-[#526477] hover:bg-[#F8FAFC]"><CircleHelp className="h-4 w-4" /> Panduan</button>
          </div>
        </div>
        {showHelp && <div className="mt-4 rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-4 text-sm text-[#31566A]"><strong className="block mb-1">Cara menggunakan editor</strong><ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed"><li>Pilih step di panel kiri untuk berpindah bagian.</li><li>Isi data berdasarkan bukti dan sumber yang tersedia; jangan mengarang angka.</li><li>Gunakan mode Preview untuk melihat tampilan slide presentasi 16:9.</li><li>Draft otomatis disimpan pada browser/perangkat ini. Data belum tersinkron ke server atau perangkat lain.</li><li>Jangan gunakan browser incognito atau menghapus data situs jika ingin mempertahankan draft lokal.</li></ul></div>}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs mb-2"><span className="font-semibold text-[#334155]">Progres pengisian risalah</span><span className="font-bold tabular-nums text-[#008FA8]">{filledCount} dari {allFields.length} field · {completionPercent}%</span></div>
          <div className="h-2.5 w-full rounded-full bg-[#E8EEF3] overflow-hidden"><div className="h-full rounded-full bg-[#008FA8] transition-all" style={{ width: `${completionPercent}%` }} /></div>
          <p className="mt-1.5 text-[10px] text-[#94A3B8]">Menggambarkan isian yang sudah dilengkapi pada editor. Ini bukan status approval atau kelengkapan resmi.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#243447]"><LayoutPanelLeft className="h-4 w-4 text-[#008FA8]" /> Editor Risalah <span className="text-xs font-normal text-[#94A3B8]">/ Step {activeStep}</span></div>
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#DCE5EC] bg-white p-1 self-start sm:self-auto">
          <button type="button" onClick={() => setViewMode('form')} aria-pressed={viewMode === 'form'} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${viewMode === 'form' ? 'bg-[#008FA8] text-white shadow-2xs' : 'text-[#64748B] hover:bg-[#F8FAFC]'}`}><PencilLine className="h-3.5 w-3.5" /> Form Editor</button>
          <button type="button" onClick={() => setViewMode('preview')} aria-pressed={viewMode === 'preview'} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${viewMode === 'preview' ? 'bg-[#008FA8] text-white shadow-2xs' : 'text-[#64748B] hover:bg-[#F8FAFC]'}`}><Eye className="h-3.5 w-3.5" /> Slide Preview (16:9)</button>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${sidebarCollapsed ? 'lg:grid-cols-[64px_minmax(0,1fr)]' : 'lg:grid-cols-[245px_minmax(0,1fr)]'} gap-4 items-start`}>
        <aside className={`rounded-2xl border border-[#DCE5EC] bg-white ${sidebarCollapsed ? 'p-2' : 'p-2.5'}`}>
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between'} px-2 py-2 mb-1`}>
            {!sidebarCollapsed && <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">Delapan step</span>}
            <button type="button" onClick={() => setSidebarCollapsed(value => !value)} className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]" aria-label={sidebarCollapsed ? 'Buka panel step' : 'Ciutkan panel step'} title={sidebarCollapsed ? 'Buka panel step' : 'Ciutkan panel step'}>{sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
          </div>
          <nav aria-label="Navigasi step Risalah" className="space-y-1">
            {steps.map(step => {
              const values = draftValues[step.step] ?? {};
              const count = step.sections.flatMap(section => section.fields).filter(field => isFilled(step.step, field)).length;
              const total = step.sections.flatMap(section => section.fields).length;
              const active = activeStep === step.step;
              return <button key={step.step} type="button" onClick={() => goToStep(step.step)} aria-current={active ? 'step' : undefined} title={sidebarCollapsed ? `Step ${step.step}: ${step.name}` : undefined} className={`w-full flex items-center ${sidebarCollapsed ? 'justify-center p-2' : 'gap-3 px-2.5 py-3 text-left'} rounded-xl transition-colors ${active ? 'bg-[#E8F7F9] ring-1 ring-inset ring-[#B7E4E9]' : 'hover:bg-[#F8FAFC]'}`}>
                <span className={`h-8 w-8 shrink-0 rounded-lg flex items-center justify-center text-xs font-bold ${active ? 'bg-[#008FA8] text-white' : count === total ? 'bg-emerald-100 text-emerald-800' : 'bg-[#F1F5F9] text-[#64748B]'}`}>{count === total ? <CheckCircle2 className="h-4 w-4" /> : step.step}</span>
                {!sidebarCollapsed && <span className="min-w-0 flex-1"><span className={`block text-xs font-bold leading-snug ${active ? 'text-[#006F80]' : 'text-[#334155]'}`}>{step.shortName}</span><span className="block mt-1 text-[10px] text-[#94A3B8]">{count} dari {total} field terisi</span></span>}
                {!sidebarCollapsed && active && <ChevronRight className="h-4 w-4 shrink-0 text-[#008FA8]" />}
              </button>;
            })}
          </nav>
        </aside>

        {viewMode === 'form' ? (
          <main className="min-w-0 rounded-2xl border border-[#DCE5EC] bg-white shadow-sm overflow-hidden">
            <div className="border-b border-[#E8EEF3] px-5 py-5 sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <div><div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#008FA8]">STEP {currentStep.step} · {currentStep.pdca}</div><h3 className="mt-1 text-lg sm:text-xl font-black leading-tight text-[#12263A]">{currentStep.name}</h3><p className="mt-2 text-xs leading-relaxed text-[#64748B]">{currentStep.summary}</p></div>
                <span className="shrink-0 rounded-lg bg-[#F1F5F9] px-2 py-1 text-[10px] font-semibold text-[#64748B]">{currentFilled}/{currentFields.length}</span>
              </div>
            </div>
            <div className="p-5 sm:p-6 space-y-6">
              {activeStep === 1 ? renderStep1Workspace() : activeStep === 2 ? renderStep2Workspace() : activeStep === 3 ? renderStep3Workspace() : activeStep === 4 ? renderStep4Workspace() : activeStep === 5 ? renderStep5Workspace() : activeStep === 6 ? renderStep6Workspace() : currentStep.sections.map((section, sectionIndex) => <section key={section.title} className="space-y-4">
                <div><h4 className="text-sm font-bold text-[#243447]">{section.title}</h4>{section.description && <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{section.description}</p>}</div>
                <div className="grid grid-cols-1 gap-4">
                  {section.fields.map(field => <div key={field.id}>
                    <label htmlFor={`risalah-${activeStep}-${field.id}`} className="block text-xs font-semibold text-[#334155] mb-1.5">{field.label}{field.required && <span className="ml-1 text-rose-600" aria-label="wajib diisi">*</span>}</label>
                    {field.id === 'processFlow' && activeStep === 2 ? renderProcessFlowTable(field) : field.id === 'observations' && activeStep === 2 ? renderObservationCards(field) : field.table ? renderGenericTable(field) : field.multiline ? <textarea id={`risalah-${activeStep}-${field.id}`} value={activeValues[field.id] ?? ''} onChange={event => updateField(field.id, event.target.value)} placeholder={field.placeholder} rows={4} className="w-full resize-y rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-3 text-sm text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-3 focus:ring-[#008FA8]/10" /> : <input id={`risalah-${activeStep}-${field.id}`} value={activeValues[field.id] ?? ''} onChange={event => updateField(field.id, event.target.value)} placeholder={field.placeholder} className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-3 text-sm text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-3 focus:ring-[#008FA8]/10" />}
                    {field.hint && <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">{field.hint}</p>}
                  </div>)}
                </div>
                {sectionIndex < currentStep.sections.length - 1 && <div className="border-b border-dashed border-[#E8EEF3]" />}
              </section>)}
              {/* Bottom Consolidated Section for Step 5 */}
              {activeStep === 5 ? (
                <div className="space-y-3 pt-2">
                  {/* Status Bar: Compact Autosave + Validation Action */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-[#526477]">
                      {saveState === 'error' ? (
                        <span className="flex items-center gap-1.5 font-semibold text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                          <span>Draft gagal disimpan lokal</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>Draft tersimpan di browser</span>
                        </span>
                      )}
                      <span className="text-[#CBD5E1] hidden sm:inline">•</span>
                      <span className="text-[11px] text-[#94A3B8] hidden sm:inline">Penyimpanan lokal perangkat</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowValidation(value => !value)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          currentValidation.length > 0
                            ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span>{showValidation ? 'Sembunyikan pemeriksaan' : 'Periksa isian'}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                            currentValidation.length > 0
                              ? 'bg-amber-200 text-amber-900'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {currentValidation.length === 0 ? '✓' : currentValidation.length}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Expandable Validation Issues Box */}
                  {showValidation && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs">
                      {currentValidation.length === 0 ? (
                        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800 font-medium">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>Seluruh kriteria dasar Step 5 telah terpenuhi (semua akar masalah tercakup, minimal 2 alternatif, skor lengkap, solusi terpilih beserta alasan, dan rencana 5W2H terisi).</span>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-amber-800">
                            Ditemukan {currentValidation.length} hal yang perlu dilengkapi:
                          </div>
                          <ul className="list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-[#526477]">
                            {currentValidation.map((issue, index) => (
                              <li key={`${index}-${issue}`}>{issue}</li>
                            ))}
                          </ul>
                          <p className="pt-1 text-[10px] text-[#94A3B8]">
                            Pemeriksaan ini adalah panduan kelengkapan isian lokal; submission resmi ke Facilitator memerlukan verifikasi lanjutan.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Compact Bottom Navigation */}
                  <div className="flex items-center justify-between gap-3 border-t border-[#E8EEF3] pt-3">
                    <button
                      type="button"
                      onClick={() => goToStep(4)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5EC] px-3.5 py-2 text-xs font-semibold text-[#526477] hover:bg-[#F8FAFC] transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Step sebelumnya (Step 4)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => goToStep(6)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#007F91] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006B7A] transition-colors shadow-sm"
                    >
                      <span>Step berikutnya (Step 6)</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                /* Standard Bottom Section for Steps 1-4 and 6-8 */
                <>
                  <div className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${saveState === 'error' ? 'border-rose-200 bg-rose-50' : 'border-[#B8E2E8] bg-[#F0FAFB]'}`}><Info className={`h-4 w-4 shrink-0 mt-0.5 ${saveState === 'error' ? 'text-rose-600' : 'text-[#008FA8]'}`} /><div className={`text-[11px] leading-relaxed ${saveState === 'error' ? 'text-rose-800' : 'text-[#31566A]'}`}><strong className="block mb-0.5">{saveState === 'error' ? 'Draft tidak berhasil disimpan' : 'Penyimpanan draft otomatis'}</strong>{saveState === 'error' ? 'Browser menolak penyimpanan lokal. Salin informasi penting sebelum menutup halaman.' : 'Draft disimpan di browser/perangkat ini. Penyimpanan ini belum menjadi database server dan tidak otomatis tersedia di perangkat lain.'}</div></div>
                  {activeStep !== 1 && <><div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-xs font-bold text-[#243447]">Pemeriksaan isi Step {activeStep}</h4><p className="mt-1 text-[11px] text-[#64748B]">Pemeriksaan membantu menemukan isian yang kurang; ini bukan approval resmi.</p></div><button type="button" onClick={() => setShowValidation(value => !value)} className="rounded-lg border border-[#DCE5EC] px-3 py-2 text-xs font-semibold text-[#526477] hover:bg-[#F8FAFC]">{showValidation ? 'Sembunyikan' : 'Periksa isian'}</button></div>{showValidation && <div className="mt-3 space-y-2">{currentValidation.length === 0 ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Tidak ada masalah yang terdeteksi oleh pemeriksaan dasar pada step ini. Tetap pastikan isi dan bukti sesuai kondisi sebenarnya.</p> : <><p className="text-xs font-semibold text-amber-800">Ditemukan {currentValidation.length} hal yang perlu diperiksa:</p><ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#526477]">{currentValidation.map((issue, index) => <li key={`${index}-${issue}`}>{issue}</li>)}</ul></>}</div>}</div>{requiredMissing.length > 0 && <p className="text-[11px] text-[#94A3B8]">Field bertanda * wajib dilengkapi sebagai panduan pengisian. Submission resmi belum diaktifkan.</p>}</>}
                  <div className="flex items-center justify-between gap-3 border-t border-[#E8EEF3] pt-4">
                    <button type="button" disabled={activeStep === 1} onClick={() => goToStep(activeStep - 1)} className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5EC] px-3.5 py-2.5 text-xs font-semibold text-[#526477] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed"><ArrowLeft className="h-3.5 w-3.5" /> Step sebelumnya</button>
                    <button type="button" disabled={activeStep === 8} onClick={() => goToStep(activeStep + 1)} className="inline-flex items-center gap-2 rounded-xl bg-[#007F91] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#006B7A] disabled:opacity-40 disabled:cursor-not-allowed">Step berikutnya <ArrowRight className="h-3.5 w-3.5" /></button>
                  </div>
                </>
              )}
            </div>
          </main>
        ) : (
          <div className="min-w-0">{renderPreview()}</div>
        )}
      </div>

      {/* Google Drive & Sheets Sync + Direct Evidence Upload Bar */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void syncWorkflowToCloud(workflowState, false)}
            disabled={!isGasBackendConfigured() || cloudSyncState === 'syncing'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              isGasBackendConfigured()
                ? 'bg-[#008FA8] hover:bg-[#007D93] text-white disabled:opacity-60'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <span>
              {cloudSyncState === 'syncing'
                ? 'Menyimpan ke Google Drive...'
                : 'Simpan & Sinkronkan ke Google Drive'}
            </span>
          </button>
          <span className="text-[11px] text-[#64748B]">
            {isGasBackendConfigured()
              ? cloudSyncState === 'synced' && lastCloudSyncAt
                ? `Tersinkronisasi (${new Date(lastCloudSyncAt).toLocaleTimeString('id-ID')})`
                : cloudSyncState === 'error'
                  ? 'Gagal sinkronisasi terakhir — coba klik simpan lagi'
                  : 'Siap sinkronisasi ke Google Sheets & Drive'
              : 'Mode lokal — hubungkan Google Sheets & Drive di banner atas untuk sinkronisasi cloud'}
          </span>
          {cloudDriveUrl && (
            <a
              href={cloudDriveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[#008FA8] hover:underline"
            >
              Buka JSON di Drive
            </a>
          )}
        </div>

        <DriveEvidenceUploader
          participationId={participation.participationId}
          step={activeStep}
          label={`Evidence Step ${activeStep}`}
          uploadedBy={participation.circleNameSnapshot}
          compact
          onUploaded={(uploaded) => {
            onShowNotice(`File "${uploaded.fileName}" berhasil diunggah ke Google Drive! Link: ${uploaded.viewUrl}`);
          }}
        />
      </div>

      <RisalahGovernancePanel
        workflowState={workflowState}
        finalReviewReport={finalReviewReport}
        onSubmitSnapshot={handleSubmitWorkflowSnapshot}
        onFacilitatorDecision={handleFacilitatorWorkflowDecision}
        onDeptHeadDecision={handleDeptHeadWorkflowDecision}
        onResolveDependency={handleResolveWorkflowDependency}
        onNavigateToStep={goToStep}
      />

      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex items-start gap-2.5"><Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-[#008FA8]" /><p className="text-[11px] leading-relaxed text-[#64748B]">Draft lokal otomatis, versioning snapshot immutable, pemeriksaan lintas-step Final Review (Step 1–8), validasi approval Fasilitator → Department Head, dan pelacakan dampak dependensi aktif pada penyimpanan browser lokal. Sinkronisasi server dan autentikasi multi-perangkat memerlukan backend terpisah.</p></div>

      {/* Lightbox Modal for Observation Image Fullscreen Preview */}
      {previewModalImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          onClick={() => setPreviewModalImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl w-full rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3 bg-[#F8FAFC]">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon className="h-4 w-4 text-[#008FA8] shrink-0" />
                <h4 className="text-xs sm:text-sm font-bold text-[#1E293B] truncate">
                  {previewModalImage.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalImage(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#1E293B] transition"
                title="Tutup (Esc)"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950/5 min-h-[250px]">
              <img
                src={previewModalImage.url}
                alt={previewModalImage.title}
                className="max-h-[72vh] w-auto max-w-full rounded-lg object-contain shadow-sm"
              />
            </div>
            <div className="border-t border-[#E2E8F0] px-4 py-2.5 bg-[#F8FAFC] flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewModalImage(null)}
                className="rounded-xl bg-[#008FA8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007F91] transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
