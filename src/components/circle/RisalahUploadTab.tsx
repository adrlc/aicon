// src/components/circle/RisalahUploadTab.tsx
// AICON 2027 — Collapsible Risalah 8-Step Upload Workspace (PDF / PPT / PPTX to Google Drive + Google Sheets).
// Features Red-Yellow-Green (Andon) per-step status, inline approval/review details underneath each step,
// automatic Read-Only Lock upon Department Head approval, and responsive expand/collapse (ChevronDown) across all screens.

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CloudUpload,
  ExternalLink,
  Eye,
  FileText,
  Lock,
  MessageSquare,
  Presentation,
  RefreshCw,
  ShieldCheck,
  Upload,
  X
} from 'lucide-react';
import { CircleParticipation, ProjectData } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import {
  gasListEvidence,
  gasUploadEvidence,
  isGasBackendConfigured,
  type GasEvidenceFile,
  type GasReviewRecord
} from '../../services/gasApi';
import { UbeLoadingState } from '../common/UbeLoadingState';

interface RisalahUploadTabProps {
  participation: CircleParticipation;
  project: ProjectData | null;
  mockConfig: WorkspaceMockConfig;
  reviews?: GasReviewRecord[];
  onCompletedStepsChange?: (count: number) => void;
  onNavigateFeedback: () => void;
  onShowNotice: (msg: string) => void;
}

interface StepDefinition {
  step: number;
  phase: 'PLAN' | 'DO' | 'CHECK' | 'ACTION';
  title: string;
  description: string;
}

interface UploadedStepFile {
  id: string;
  step: number;
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  viewUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

type StepAndonState = 'EMPTY' | 'WAITING' | 'REVISION' | 'APPROVED';

const EIGHT_STEPS: StepDefinition[] = [
  {
    step: 1,
    phase: 'PLAN',
    title: 'Menentukan Tema',
    description:
      'Unggah dokumen Risalah Step 1 (penentuan tema, KPI, pernyataan masalah, dan latar belakang) dalam format PDF atau PPT.'
  },
  {
    step: 2,
    phase: 'PLAN',
    title: 'Analisis Kondisi yang Ada',
    description:
      'Unggah dokumen Risalah Step 2 (alur proses, observasi lapangan 4M+1E, dan data kondisi aktual) dalam format PDF atau PPT.'
  },
  {
    step: 3,
    phase: 'PLAN',
    title: 'Menetapkan Target',
    description:
      'Unggah dokumen Risalah Step 3 (penetapan target utama, baseline, dan indikator pendukung) dalam format PDF atau PPT.'
  },
  {
    step: 4,
    phase: 'PLAN',
    title: 'Analisis Sebab Akibat',
    description:
      'Unggah dokumen Risalah Step 4 (fishbone / Why-Why analysis dan verifikasi akar penyebab) dalam format PDF atau PPT.'
  },
  {
    step: 5,
    phase: 'PLAN',
    title: 'Rencana Penanggulangan',
    description:
      'Unggah dokumen Risalah Step 5 (alternatif solusi dan rencana penanggulangan 5W2H) dalam format PDF atau PPT.'
  },
  {
    step: 6,
    phase: 'DO',
    title: 'Penerapan Program',
    description:
      'Unggah dokumen Risalah Step 6 (pelaksanaan perbaikan, uji coba, dan perbandingan before-after) dalam format PDF atau PPT.'
  },
  {
    step: 7,
    phase: 'CHECK',
    title: 'Evaluasi Hasil',
    description:
      'Unggah dokumen Risalah Step 7 (pencapaian target, dampak langsung, dan manfaat QCDSMPE) dalam format PDF atau PPT.'
  },
  {
    step: 8,
    phase: 'ACTION',
    title: 'Standarisasi dan Rencana ke Depan',
    description:
      'Unggah dokumen Risalah Step 8 (standarisasi SOP/WI, sosialisasi, monitoring, dan rencana berikutnya) dalam format PDF atau PPT.'
  }
];

const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (Google Apps Script limit)

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTimeId(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatRoleLabel(role?: string): string {
  const r = String(role || '').toUpperCase();
  if (r === 'DEPT_HEAD') return 'Department Head';
  if (r === 'COMMITTEE') return 'Komite QCC';
  if (r === 'FACILITATOR') return 'Fasilitator';
  return role || 'Reviewer';
}

function isPresentationFile(fileName: string, mimeType: string): boolean {
  const lower = fileName.toLowerCase();
  return (
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    mimeType.includes('presentation') ||
    mimeType.includes('powerpoint')
  );
}

function getLocalStorageKey(participationId: string): string {
  return `aicon:risalah-step-uploads:v1:${participationId}`;
}

function normalizeRemoteFile(raw: GasEvidenceFile & Record<string, unknown>): UploadedStepFile {
  const parsedStep = Number(raw.step || 1);
  return {
    id: String(raw.evidenceId || raw.fileId || Date.now()),
    step: parsedStep >= 1 && parsedStep <= 8 ? parsedStep : 1,
    fileId: String(raw.driveFileId || raw.fileId || ''),
    fileName: String(raw.fileName || 'Dokumen Risalah'),
    mimeType: String(raw.mimeType || ''),
    sizeBytes: Number(raw.sizeBytes || 0),
    viewUrl: String(raw.driveViewUrl || raw.viewUrl || ''),
    uploadedBy: String(raw.uploadedBy || 'Circle'),
    uploadedAt: String(raw.uploadedAt || '')
  };
}

function getStepReviews(reviews: GasReviewRecord[], stepNum: number): GasReviewRecord[] {
  return reviews.filter(r => {
    const v = String(r.versionId || '').trim().toLowerCase();
    return (
      v.startsWith(`step ${stepNum} `) ||
      v.startsWith(`step ${stepNum}-`) ||
      v === `step ${stepNum}` ||
      v === 'risalah 8-step'
    );
  });
}

function evaluateStepStatus(
  stepFiles: UploadedStepFile[],
  stepReviews: GasReviewRecord[]
): {
  state: StepAndonState;
  label: string;
  dhApproval: GasReviewRecord | null;
  latestRevision: GasReviewRecord | null;
  latestReviewOk: GasReviewRecord | null;
  allStepReviews: GasReviewRecord[];
} {
  const dhReviews = stepReviews.filter(
    r => String(r.recordType) === 'DEPT_HEAD_APPROVAL' || String(r.actorRole).toUpperCase() === 'DEPT_HEAD'
  );
  const latestDh = dhReviews.length > 0 ? dhReviews[dhReviews.length - 1] : null;

  const latestAny = stepReviews.length > 0 ? stepReviews[stepReviews.length - 1] : null;
  const reviewOkList = stepReviews.filter(r => String(r.decision).toUpperCase() === 'LULUS_REVIEW');
  const latestReviewOk = reviewOkList.length > 0 ? reviewOkList[reviewOkList.length - 1] : null;

  const revList = stepReviews.filter(r => {
    const d = String(r.decision).toUpperCase();
    return d === 'PERLU_REVISI' || d === 'REJECTED';
  });
  const latestRevision = revList.length > 0 ? revList[revList.length - 1] : null;

  // 1. Hijau: Disetujui Department Head (Terkunci)
  if (latestDh && String(latestDh.decision).toUpperCase() === 'APPROVED') {
    return {
      state: 'APPROVED',
      label: 'Disetujui · Terkunci',
      dhApproval: latestDh,
      latestRevision,
      latestReviewOk,
      allStepReviews: stepReviews
    };
  }

  // 2. Merah: Perlu Revisi (jika keputusan terakhir adalah PERLU_REVISI / REJECTED)
  if (
    latestAny &&
    (String(latestAny.decision).toUpperCase() === 'PERLU_REVISI' ||
      String(latestAny.decision).toUpperCase() === 'REJECTED')
  ) {
    return {
      state: 'REVISION',
      label: 'Perlu Revisi',
      dhApproval: null,
      latestRevision: latestAny,
      latestReviewOk,
      allStepReviews: stepReviews
    };
  }

  // 3. Kuning: Sudah ada file terunggah -> Menunggu Approval / Review
  if (stepFiles.length > 0) {
    return {
      state: 'WAITING',
      label: latestReviewOk ? 'Menunggu Approval' : 'Menunggu Review',
      dhApproval: null,
      latestRevision: null,
      latestReviewOk,
      allStepReviews: stepReviews
    };
  }

  // 4. Netral: Belum ada file diunggah
  return {
    state: 'EMPTY',
    label: 'Belum Diunggah',
    dhApproval: null,
    latestRevision: null,
    latestReviewOk: null,
    allStepReviews: stepReviews
  };
}

export const RisalahUploadTab: React.FC<RisalahUploadTabProps> = ({
  participation,
  mockConfig,
  reviews = [],
  onCompletedStepsChange,
  onNavigateFeedback,
  onShowNotice
}) => {
  const isCloud = isGasBackendConfigured();
  const isLockedGlobal = !mockConfig.circleDataEditableUntilFinalSubmission;

  // Expandable steps (Set of open step numbers — default Step 1 expanded)
  const [expandedSteps, setExpandedSteps] = useState<number[]>([1]);
  const [files, setFiles] = useState<UploadedStepFile[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [uploadingStep, setUploadingStep] = useState<number | null>(null);
  const [dragStep, setDragStep] = useState<number | null>(null);
  const [errorStep, setErrorStep] = useState<{ step: number; msg: string } | null>(null);
  const [previewFile, setPreviewFile] = useState<UploadedStepFile | null>(null);

  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const toggleStep = (stepNum: number) => {
    setExpandedSteps(prev =>
      prev.includes(stepNum) ? prev.filter(s => s !== stepNum) : [...prev, stepNum]
    );
  };

  const allExpanded = expandedSteps.length === EIGHT_STEPS.length;
  const toggleAllSteps = () => {
    setExpandedSteps(allExpanded ? [] : EIGHT_STEPS.map(s => s.step));
  };

  const loadFiles = async () => {
    if (isCloud) {
      setLoadingList(true);
      const res = await gasListEvidence(participation.participationId);
      setLoadingList(false);
      if (res.ok && res.data?.files) {
        setFiles(
          res.data.files.map(f =>
            normalizeRemoteFile(f as GasEvidenceFile & Record<string, unknown>)
          )
        );
      }
      return;
    }

    try {
      const raw = localStorage.getItem(getLocalStorageKey(participation.participationId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setFiles(parsed);
      }
    } catch {
      // Ignore storage read errors
    }
  };

  useEffect(() => {
    void loadFiles();
  }, [participation.participationId, isCloud]);

  const completedStepsCount = EIGHT_STEPS.filter(s =>
    files.some(f => f.step === s.step)
  ).length;

  useEffect(() => {
    onCompletedStepsChange?.(completedStepsCount);
  }, [completedStepsCount, onCompletedStepsChange]);

  const handleFileSelected = async (stepNum: number, file: File | undefined | null) => {
    setErrorStep(null);
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some(ext => lower.endsWith(ext))) {
      setErrorStep({
        step: stepNum,
        msg: 'Hanya file PDF (.pdf) atau PowerPoint (.ppt / .pptx) yang diperbolehkan.'
      });
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorStep({
        step: stepNum,
        msg: 'Ukuran file melebihi batas maksimal 10 MB (batas Google Apps Script).'
      });
      return;
    }

    const stepDef = EIGHT_STEPS.find(s => s.step === stepNum);

    if (isCloud) {
      setUploadingStep(stepNum);
      const res = await gasUploadEvidence({
        participationId: participation.participationId,
        step: stepNum,
        label: `Step ${stepNum} - ${stepDef?.title || ''}`,
        file,
        uploadedBy: participation.circleNameSnapshot
      });
      setUploadingStep(null);

      if (fileInputRefs.current[stepNum]) {
        fileInputRefs.current[stepNum]!.value = '';
      }

      if (!res.ok || !res.data) {
        setErrorStep({
          step: stepNum,
          msg: res.error || 'Gagal mengunggah file ke Google Drive.'
        });
        return;
      }

      const uploaded = normalizeRemoteFile(
        res.data as GasEvidenceFile & Record<string, unknown>
      );
      setFiles(prev => [...prev, uploaded]);
      onShowNotice(`Step ${stepNum}: "${uploaded.fileName}" berhasil diunggah ke Google Drive.`);
      return;
    }

    // Local prototype fallback
    const localItem: UploadedStepFile = {
      id: `LOCAL-${Date.now()}`,
      step: stepNum,
      fileId: '',
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      viewUrl: '',
      uploadedBy: participation.circleNameSnapshot,
      uploadedAt: new Date().toISOString()
    };
    const next = [...files, localItem];
    setFiles(next);
    try {
      localStorage.setItem(getLocalStorageKey(participation.participationId), JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
    if (fileInputRefs.current[stepNum]) {
      fileInputRefs.current[stepNum]!.value = '';
    }
    onShowNotice(`Step ${stepNum}: "${file.name}" dicatat di sesi lokal (mode prototype).`);
  };

  // Summary counts for Andon legend
  const andonCounts = EIGHT_STEPS.reduce(
    (acc, s) => {
      const sFiles = files.filter(f => f.step === s.step);
      const sReviews = getStepReviews(reviews, s.step);
      const st = evaluateStepStatus(sFiles, sReviews).state;
      if (st === 'APPROVED') acc.approved += 1;
      else if (st === 'REVISION') acc.revision += 1;
      else if (st === 'WAITING') acc.waiting += 1;
      return acc;
    },
    { approved: 0, waiting: 0, revision: 0 }
  );

  return (
    <div className="space-y-4 sm:space-y-5 text-[#211333]">
      {/* Detached Freeze Overlay when Uploading */}
      {uploadingStep !== null && (
        <UbeLoadingState
          variant="overlay"
          title={`Mengunggah Dokumen Step ${uploadingStep}...`}
          subtitle="Menyimpan file PDF/PPT ke Google Drive dan mencatat ke Google Sheets"
        />
      )}

      {/* Top Progress & Controls Card */}
      <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#211333] font-heading">
                Risalah 8-Step PDCA
              </h2>
              <p className="text-xs text-[#746A80]">
                Klik panah di kanan tiap Step untuk membuka atau menutup detail unggahan &amp; status approval.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={toggleAllSteps}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E0EF] bg-[#FAF7FE] hover:bg-[#F2E8FC] px-3 py-2 text-xs font-bold text-[#541A83] transition-colors"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${allExpanded ? 'rotate-180' : ''}`}
              />
              <span>{allExpanded ? 'Tutup Semua' : 'Buka Semua'}</span>
            </button>

            <button
              type="button"
              onClick={() => void loadFiles()}
              disabled={loadingList}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E0EF] bg-white hover:bg-[#F8F5FC] px-3 py-2 text-xs font-bold text-[#541A83] transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* 8-Segment Color-Coded Progress Bar */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#211333]">
              Progres Unggahan: <span className="text-[#7626A8]">{completedStepsCount}/8 Step</span>
            </span>

            {/* Red-Yellow-Green Status Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[#15803D]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16A36A]" />
                <span>Disetujui ({andonCounts.approved})</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#B45309]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D9820B]" />
                <span>Menunggu ({andonCounts.waiting})</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#BE123C]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC4C5A]" />
                <span>Perlu Revisi ({andonCounts.revision})</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-8 gap-1.5">
            {EIGHT_STEPS.map(s => {
              const sFiles = files.filter(f => f.step === s.step);
              const sReviews = getStepReviews(reviews, s.step);
              const st = evaluateStepStatus(sFiles, sReviews).state;
              const segColor =
                st === 'APPROVED'
                  ? 'bg-[#16A36A]'
                  : st === 'REVISION'
                  ? 'bg-[#DC4C5A]'
                  : st === 'WAITING'
                  ? 'bg-[#D9820B]'
                  : 'bg-[#EFE5FB]';
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => {
                    if (!expandedSteps.includes(s.step)) {
                      setExpandedSteps(prev => [...prev, s.step]);
                    }
                  }}
                  title={`Step ${s.step}: ${s.title}`}
                  className={`h-2.5 rounded-full transition-colors ${segColor}`}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Collapsible 8-Step Accordion List (Responsive for Desktop, Tablet, & Mobile) */}
      <div className="space-y-3">
        {EIGHT_STEPS.map(stepDef => {
          const isOpen = expandedSteps.includes(stepDef.step);
          const stepFiles = files.filter(f => f.step === stepDef.step);
          const stepReviews = getStepReviews(reviews, stepDef.step);
          const evalInfo = evaluateStepStatus(stepFiles, stepReviews);
          const isStepLocked = isLockedGlobal || evalInfo.state === 'APPROVED';

          // Color tokens per Andon state
          const cardBorderCls =
            evalInfo.state === 'APPROVED'
              ? 'border-[#BBF7D0]'
              : evalInfo.state === 'REVISION'
              ? 'border-[#FECDD3]'
              : evalInfo.state === 'WAITING'
              ? 'border-[#FDE68A]'
              : isOpen
              ? 'border-[#C9B3E0]'
              : 'border-[#E8E0EF]';

          const stepCircleCls =
            evalInfo.state === 'APPROVED'
              ? 'bg-[#16A36A] text-white'
              : evalInfo.state === 'REVISION'
              ? 'bg-[#DC4C5A] text-white'
              : evalInfo.state === 'WAITING'
              ? 'bg-[#D9820B] text-white'
              : isOpen
              ? 'bg-[#7626A8] text-white'
              : 'bg-[#F2E8FC] text-[#541A83]';

          const statusPillCls =
            evalInfo.state === 'APPROVED'
              ? 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]'
              : evalInfo.state === 'REVISION'
              ? 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]'
              : evalInfo.state === 'WAITING'
              ? 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]'
              : 'bg-[#F8F5FC] text-[#746A80] border-[#E8E0EF]';

          return (
            <section
              key={stepDef.step}
              className={`rounded-2xl border bg-white shadow-2xs overflow-hidden transition-colors ${cardBorderCls}`}
            >
              {/* Collapsible Header Button */}
              <button
                type="button"
                onClick={() => toggleStep(stepDef.step)}
                aria-expanded={isOpen}
                className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7FE]/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-8 w-8 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 transition-colors ${stepCircleCls}`}
                  >
                    {evalInfo.state === 'APPROVED' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      stepDef.step
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-extrabold text-[#211333] truncate">
                        Step {stepDef.step} — {stepDef.title}
                      </span>
                      <span className="hidden sm:inline-flex rounded-md bg-[#F2E8FC] text-[#541A83] px-1.5 py-0.5 text-[10px] font-bold">
                        {stepDef.phase}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#746A80] mt-0.5">
                      {stepFiles.length > 0
                        ? `${stepFiles.length} file terunggah`
                        : 'Belum ada dokumen diunggah'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] sm:text-[11px] font-bold whitespace-nowrap ${statusPillCls}`}
                  >
                    {evalInfo.state === 'APPROVED' && <Lock className="h-3 w-3" />}
                    {evalInfo.state === 'REVISION' && <AlertCircle className="h-3 w-3" />}
                    {evalInfo.state === 'WAITING' && <Clock className="h-3 w-3" />}
                    <span>{evalInfo.label}</span>
                  </span>

                  <span
                    className={`h-8 w-8 rounded-xl border border-[#E8E0EF] bg-[#FAF7FE] flex items-center justify-center text-[#541A83] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 bg-[#F2E8FC]' : ''
                    }`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </div>
              </button>

              {/* Expandable Step Body */}
              {isOpen && (
                <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[#F2EBF8] space-y-4">
                  <p className="text-xs text-[#746A80] leading-relaxed">{stepDef.description}</p>

                  {/* Upload Dropzone OR Locked Banner */}
                  {isStepLocked ? (
                    <div className="rounded-xl border border-[#BBF7D0] bg-[#E8F8F0] px-4 py-3 flex items-center gap-2.5 text-xs text-[#15803D]">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span className="font-semibold">
                        Dokumen Step {stepDef.step} telah disetujui Department Head dan dikunci
                        (Read-Only). Anda tetap dapat melihat preview file di bawah.
                      </span>
                    </div>
                  ) : (
                    <div>
                      <input
                        ref={el => {
                          fileInputRefs.current[stepDef.step] = el;
                        }}
                        type="file"
                        accept=".pdf,.ppt,.pptx"
                        onChange={e => void handleFileSelected(stepDef.step, e.target.files?.[0])}
                        className="hidden"
                      />

                      <div
                        onDragOver={e => {
                          e.preventDefault();
                          setDragStep(stepDef.step);
                        }}
                        onDragLeave={() => setDragStep(null)}
                        onDrop={e => {
                          e.preventDefault();
                          setDragStep(null);
                          void handleFileSelected(stepDef.step, e.dataTransfer.files?.[0]);
                        }}
                        onClick={() => fileInputRefs.current[stepDef.step]?.click()}
                        className={`rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center cursor-pointer transition-all ${
                          dragStep === stepDef.step
                            ? 'border-[#7626A8] bg-[#F2E8FC]'
                            : evalInfo.state === 'REVISION'
                            ? 'border-[#FCA5A5] bg-[#FEF2F2]/60 hover:bg-[#FDECEF]'
                            : 'border-[#D5BBEF] bg-[#FAF7FE] hover:bg-[#F2E8FC]/60'
                        }`}
                      >
                        <div
                          className={`h-11 w-11 rounded-2xl flex items-center justify-center mx-auto mb-2.5 ${
                            evalInfo.state === 'REVISION'
                              ? 'bg-[#FDECEF] text-[#DC4C5A]'
                              : 'bg-[#F2E8FC] text-[#7626A8]'
                          }`}
                        >
                          <CloudUpload className="h-5 w-5" />
                        </div>

                        <div className="text-xs sm:text-sm font-extrabold text-[#211333]">
                          {evalInfo.state === 'REVISION'
                            ? `Unggah Revisi PDF / PPT untuk Step ${stepDef.step}`
                            : stepFiles.length > 0
                            ? `Unggah Ulang / Tambah Versi PDF / PPT untuk Step ${stepDef.step}`
                            : `Pilih atau seret file PDF / PPT untuk Step ${stepDef.step}`}
                        </div>
                        <p className="text-[11px] text-[#746A80] mt-1">
                          Format PDF (.pdf) atau PowerPoint (.ppt / .pptx), maksimal 10 MB.
                        </p>

                        <span
                          className={`mt-3 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                            evalInfo.state === 'REVISION'
                              ? 'bg-[#DC4C5A] text-white'
                              : 'bg-white border border-[#C9B3E0] text-[#541A83]'
                          }`}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {evalInfo.state === 'REVISION' ? 'Pilih File Revisi' : 'Pilih File'}
                          </span>
                        </span>
                      </div>

                      {errorStep && errorStep.step === stepDef.step && (
                        <div className="mt-2.5 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs text-[#BE123C] flex items-center gap-2 font-medium">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <span>{errorStep.msg}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Uploaded Files List for this Step */}
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-[#541A83]">
                      File Terunggah — Step {stepDef.step} ({stepFiles.length})
                    </div>

                    {stepFiles.length === 0 ? (
                      <div className="rounded-xl border border-[#E8E0EF] bg-[#FAF8FC] p-4 text-center text-xs text-[#746A80]">
                        Belum ada file diunggah pada Step {stepDef.step}.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {[...stepFiles].reverse().map(f => (
                          <div
                            key={f.id}
                            className="rounded-xl border border-[#E8E0EF] bg-[#FAF7FE] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {isPresentationFile(f.fileName, f.mimeType) ? (
                                <Presentation className="h-4 w-4 text-orange-600 shrink-0" />
                              ) : (
                                <FileText className="h-4 w-4 text-rose-600 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#211333] truncate">
                                  {f.fileName}
                                </div>
                                <div className="text-[11px] text-[#746A80]">
                                  {formatBytes(f.sizeBytes)} · {formatDateTimeId(f.uploadedAt)}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 justify-end">
                              {f.fileId && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(f)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8E0EF] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#541A83] hover:bg-[#F2E8FC]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>Preview</span>
                                </button>
                              )}
                              {f.viewUrl && (
                                <a
                                  href={f.viewUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#F2E8FC] border border-[#DFC7F7] px-2.5 py-1.5 text-[11px] font-bold text-[#7626A8] hover:bg-[#E7D3FA]"
                                >
                                  <span>Buka Drive</span>
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Approval & Review Info Card Underneath Uploaded Files (Red / Yellow / Green) */}
                  {evalInfo.state === 'APPROVED' && evalInfo.dhApproval && (
                    <div className="rounded-xl border border-[#BBF7D0] bg-[#E8F8F0] p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="inline-flex items-center gap-2 font-extrabold text-[#15803D]">
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                          <span>
                            Disetujui oleh: {evalInfo.dhApproval.actorName} (Department Head)
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#166534]">
                          {formatDateTimeId(evalInfo.dhApproval.timestamp)}
                        </span>
                      </div>
                      {evalInfo.dhApproval.comment && (
                        <p className="text-[#14532D] leading-relaxed">
                          &ldquo;{evalInfo.dhApproval.comment}&rdquo;
                        </p>
                      )}
                      {evalInfo.latestReviewOk && (
                        <div className="pt-1.5 border-t border-[#BBF7D0] text-[11px] text-[#166534] flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Telah direview oleh{' '}
                            <strong>{evalInfo.latestReviewOk.actorName}</strong> (
                            {formatRoleLabel(evalInfo.latestReviewOk.actorRole)})
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {evalInfo.state === 'REVISION' && evalInfo.latestRevision && (
                    <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="inline-flex items-center gap-2 font-extrabold text-[#BE123C]">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <span>
                            Diminta Revisi oleh: {evalInfo.latestRevision.actorName} (
                            {formatRoleLabel(evalInfo.latestRevision.actorRole)})
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#9F1239]">
                          {formatDateTimeId(evalInfo.latestRevision.timestamp)}
                        </span>
                      </div>
                      {evalInfo.latestRevision.comment && (
                        <p className="text-[#881337] leading-relaxed font-medium">
                          &ldquo;{evalInfo.latestRevision.comment}&rdquo;
                        </p>
                      )}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={onNavigateFeedback}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#BE123C] hover:underline"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Lihat Riwayat Review Lengkap →</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {evalInfo.state === 'WAITING' && (
                    <div className="rounded-xl border border-[#FDE68A] bg-[#FEF5E7] p-4 space-y-1.5 text-xs">
                      <div className="inline-flex items-center gap-2 font-extrabold text-[#B45309]">
                        <Clock className="h-4 w-4 shrink-0" />
                        <span>
                          {evalInfo.latestReviewOk
                            ? 'Menunggu Approval Department Head'
                            : 'Menunggu Review Fasilitator & Approval Department Head'}
                        </span>
                      </div>
                      {evalInfo.latestReviewOk ? (
                        <p className="text-[#92400E] leading-relaxed">
                          Sudah direview oleh{' '}
                          <strong>{evalInfo.latestReviewOk.actorName}</strong> (
                          {formatRoleLabel(evalInfo.latestReviewOk.actorRole)}) pada{' '}
                          {formatDateTimeId(evalInfo.latestReviewOk.timestamp)}.
                          {evalInfo.latestReviewOk.comment
                            ? ` Catatan: "${evalInfo.latestReviewOk.comment}"`
                            : ''}
                        </p>
                      ) : (
                        <p className="text-[#92400E] leading-relaxed">
                          Dokumen sudah tersimpan. Anda masih dapat mengunggah ulang versi perbaikan
                          sebelum disetujui Department Head.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Inline Drive Preview Modal */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#211333]/75 backdrop-blur-xs p-4"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col border border-[#E8E0EF]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8E0EF] bg-[#FAF7FE]">
              <div className="text-sm font-bold text-[#211333] truncate">
                Step {previewFile.step} · {previewFile.fileName}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewFile.viewUrl && (
                  <a
                    href={previewFile.viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DFC7F7] bg-[#F2E8FC] px-2.5 py-1.5 text-xs font-semibold text-[#7626A8] hover:bg-[#E7D3FA]"
                  >
                    <span>Tab Baru</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-lg text-[#746A80] hover:bg-[#EFE5FB] hover:text-[#211333]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              title={previewFile.fileName}
              src={`https://drive.google.com/file/d/${previewFile.fileId}/preview`}
              className="flex-1 w-full border-0 bg-[#F8F5FC]"
              allow="autoplay"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default RisalahUploadTab;
