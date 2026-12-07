// src/components/circle/RisalahUploadTab.tsx
// AICON 2027 — Risalah 8-Step Upload Workspace (PDF / PPT / PPTX to Google Drive + Google Sheets).

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Presentation,
  RefreshCw,
  Upload,
  AlertCircle,
  X
} from 'lucide-react';
import { CircleParticipation, ProjectData } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import {
  gasListEvidence,
  gasUploadEvidence,
  isGasBackendConfigured,
  type GasEvidenceFile
} from '../../services/gasApi';
import { UbeLoadingState } from '../common/UbeLoadingState';

interface RisalahUploadTabProps {
  participation: CircleParticipation;
  project: ProjectData | null;
  mockConfig: WorkspaceMockConfig;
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

const EIGHT_STEPS: StepDefinition[] = [
  {
    step: 1,
    phase: 'PLAN',
    title: 'Menentukan Tema',
    description: 'Unggah dokumen Risalah Step 1 (penentuan tema, KPI, pernyataan masalah, dan latar belakang) dalam format PDF atau PPT.'
  },
  {
    step: 2,
    phase: 'PLAN',
    title: 'Analisis Kondisi yang Ada',
    description: 'Unggah dokumen Risalah Step 2 (alur proses, observasi lapangan 4M+1E, dan data kondisi aktual) dalam format PDF atau PPT.'
  },
  {
    step: 3,
    phase: 'PLAN',
    title: 'Menetapkan Target',
    description: 'Unggah dokumen Risalah Step 3 (penetapan target utama, baseline, dan indikator pendukung) dalam format PDF atau PPT.'
  },
  {
    step: 4,
    phase: 'PLAN',
    title: 'Analisis Sebab Akibat',
    description: 'Unggah dokumen Risalah Step 4 (fishbone / Why-Why analysis dan verifikasi akar penyebab) dalam format PDF atau PPT.'
  },
  {
    step: 5,
    phase: 'PLAN',
    title: 'Rencana Penanggulangan',
    description: 'Unggah dokumen Risalah Step 5 (alternatif solusi dan rencana penanggulangan 5W2H) dalam format PDF atau PPT.'
  },
  {
    step: 6,
    phase: 'DO',
    title: 'Penerapan Program',
    description: 'Unggah dokumen Risalah Step 6 (pelaksanaan perbaikan, uji coba, dan perbandingan before-after) dalam format PDF atau PPT.'
  },
  {
    step: 7,
    phase: 'CHECK',
    title: 'Evaluasi Hasil',
    description: 'Unggah dokumen Risalah Step 7 (pencapaian target, dampak langsung, dan manfaat QCDSMPE) dalam format PDF atau PPT.'
  },
  {
    step: 8,
    phase: 'ACTION',
    title: 'Standarisasi dan Rencana ke Depan',
    description: 'Unggah dokumen Risalah Step 8 (standarisasi SOP/WI, sosialisasi, monitoring, dan rencana berikutnya) dalam format PDF atau PPT.'
  }
];

const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (Google Apps Script Web App limit)

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
    fileName: String(raw.fileName || 'Risalah'),
    mimeType: String(raw.mimeType || ''),
    sizeBytes: Number(raw.sizeBytes || 0),
    viewUrl: String(raw.driveViewUrl || raw.viewUrl || ''),
    uploadedBy: String(raw.uploadedBy || '-'),
    uploadedAt: String(raw.uploadedAt || '')
  };
}

export const RisalahUploadTab: React.FC<RisalahUploadTabProps> = ({
  participation,
  onCompletedStepsChange,
  onShowNotice
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeStep, setActiveStep] = useState<number>(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [allFiles, setAllFiles] = useState<UploadedStepFile[]>([]);
  const [previewItem, setPreviewItem] = useState<UploadedStepFile | null>(null);

  const currentStepDef = EIGHT_STEPS.find(s => s.step === activeStep) || EIGHT_STEPS[0];
  const filesForActiveStep = allFiles.filter(f => f.step === activeStep);
  const completedStepsCount = EIGHT_STEPS.filter(s =>
    allFiles.some(f => f.step === s.step)
  ).length;
  const progressPercent = Math.round((completedStepsCount / 8) * 100);

  useEffect(() => {
    onCompletedStepsChange?.(completedStepsCount);
  }, [completedStepsCount, onCompletedStepsChange]);

  const loadFiles = async () => {
    setLoadingList(true);
    setErrorMsg(null);

    if (isGasBackendConfigured()) {
      const res = await gasListEvidence(participation.participationId);
      setLoadingList(false);
      if (res.ok && res.data?.files) {
        const normalized = res.data.files
          .map(f => normalizeRemoteFile(f as GasEvidenceFile & Record<string, unknown>))
          .reverse();
        setAllFiles(normalized);
        return;
      }
      setErrorMsg(res.error || 'Gagal memuat daftar file Risalah dari Google Sheets.');
      return;
    }

    try {
      const saved = localStorage.getItem(getLocalStorageKey(participation.participationId));
      setAllFiles(saved ? (JSON.parse(saved) as UploadedStepFile[]) : []);
    } catch {
      setAllFiles([]);
    }
    setLoadingList(false);
  };

  useEffect(() => {
    void loadFiles();
  }, [participation.participationId]);

  const handleSelectStep = (stepNumber: number) => {
    setActiveStep(stepNumber);
    setSelectedFile(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validateAndSetFile = (file: File | undefined | null) => {
    setErrorMsg(null);
    if (!file) return;

    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some(ext => lower.endsWith(ext));
    if (!validExt) {
      setErrorMsg('Hanya file PDF (.pdf) atau PowerPoint (.ppt / .pptx) yang diperbolehkan.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('Ukuran file melebihi batas maksimal 10 MB.');
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setErrorMsg(null);
    setUploading(true);

    if (isGasBackendConfigured()) {
      const res = await gasUploadEvidence({
        participationId: participation.participationId,
        step: activeStep,
        label: `Step ${activeStep} - ${currentStepDef.title}`,
        file: selectedFile,
        uploadedBy: participation.circleNameSnapshot
      });
      setUploading(false);

      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Gagal mengunggah file ke Google Drive.');
        return;
      }

      const newItem = normalizeRemoteFile(res.data as GasEvidenceFile & Record<string, unknown>);
      newItem.step = activeStep;
      newItem.uploadedBy = participation.circleNameSnapshot;
      setAllFiles(prev => [newItem, ...prev]);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onShowNotice(`Step ${activeStep}: "${newItem.fileName}" berhasil diunggah ke Google Drive.`);
      return;
    }

    const localItem: UploadedStepFile = {
      id: `LOCAL-${Date.now()}`,
      step: activeStep,
      fileId: '',
      fileName: selectedFile.name,
      mimeType: selectedFile.type,
      sizeBytes: selectedFile.size,
      viewUrl: URL.createObjectURL(selectedFile),
      uploadedBy: participation.circleNameSnapshot,
      uploadedAt: new Date().toISOString()
    };
    const next = [localItem, ...allFiles];
    setAllFiles(next);
    try {
      localStorage.setItem(getLocalStorageKey(participation.participationId), JSON.stringify(next));
    } catch {
      // ignore
    }
    setUploading(false);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onShowNotice(`Step ${activeStep}: "${localItem.fileName}" tersimpan lokal.`);
  };

  const handleSaveAndContinue = async () => {
    if (selectedFile) {
      await handleUpload();
    }
    if (activeStep < 8) {
      handleSelectStep(activeStep + 1);
    } else {
      onShowNotice('Anda telah mencapai Step 8 (tahap akhir Risalah).');
    }
  };

  const renderUploadAndFilesBody = () => (
    <div className="space-y-4">
      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          validateAndSetFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
          isDragging
            ? 'border-[#7626A8] bg-[#F4ECFD]'
            : selectedFile
              ? 'border-[#16A36A] bg-[#ECFBF3]/60'
              : 'border-[#D8CCE6] bg-[#FAF8FC] hover:border-[#A34BE0] hover:bg-[#F8F2FD]'
        }`}
      >
        {selectedFile ? (
          <div className="flex flex-col items-center gap-2">
            <div className="h-12 w-12 rounded-full bg-[#E6F8EE] text-[#16A36A] flex items-center justify-center">
              {isPresentationFile(selectedFile.name, selectedFile.type) ? (
                <Presentation className="h-6 w-6" />
              ) : (
                <FileText className="h-6 w-6" />
              )}
            </div>
            <div className="text-sm font-bold text-[#211333] break-all">
              {selectedFile.name}
            </div>
            <div className="text-xs text-[#746A80]">
              {formatBytes(selectedFile.size)} · Klik untuk mengganti file
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <div className="h-12 w-12 rounded-full bg-[#EFE5FB] text-[#541A83] flex items-center justify-center">
              <CloudUpload className="h-6 w-6" />
            </div>
            <div className="text-sm font-bold text-[#211333]">
              Pilih atau seret file PDF / PPT untuk Step {currentStepDef.step}
            </div>
            <div className="text-xs text-[#746A80]">
              Hanya menerima format <strong>PDF atau PPT/PPTX</strong>, maksimal <strong>10 MB</strong>.
            </div>
            <span className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[#A34BE0] bg-white px-4 py-2 text-xs font-semibold text-[#541A83] hover:bg-[#F2E8FC] transition-colors">
              <Upload className="h-3.5 w-3.5" />
              <span>Pilih File</span>
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#F5C6CB] bg-[#FDECEF] px-4 py-3 text-xs text-[#DC4C5A] flex items-start gap-2 font-medium">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Upload Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-xs text-[#746A80]">
          Anda juga dapat unggah ulang jika diperlukan.
        </span>
        <button
          type="button"
          onClick={() => void handleUpload()}
          disabled={!selectedFile || uploading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6A1B9A] hover:bg-[#541A83] text-white px-4 py-2 text-xs font-semibold transition-colors disabled:bg-[#DFD0EE] disabled:text-[#746A80] disabled:cursor-not-allowed"
        >
          {uploading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Mengunggah...</span>
            </>
          ) : (
            <>
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Upload PDF / PPT</span>
            </>
          )}
        </button>
      </div>

      {/* Uploaded Files List */}
      <div className="pt-4 border-t border-[#EFEBF5] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-[#211333]">
            File Terunggah — Step {currentStepDef.step} ({filesForActiveStep.length})
          </h3>
          <button
            type="button"
            onClick={() => void loadFiles()}
            disabled={loadingList}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E0EF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#541A83] hover:bg-[#F8F2FD] disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${loadingList ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loadingList ? (
          <UbeLoadingState
            variant="inline"
            title={`Memuat file Step ${currentStepDef.step}...`}
            subtitle="Mengambil daftar dokumen dari Google Drive"
            className="py-8"
          />
        ) : filesForActiveStep.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E8E0EF] bg-[#FAF8FC] py-7 px-4 text-center">
            <FileText className="h-6 w-6 text-[#9B90A8] mx-auto mb-1.5" />
            <div className="text-xs font-bold text-[#211333]">
              Belum ada file diunggah.
            </div>
            <div className="text-[11px] text-[#746A80] mt-0.5">
              Unggah file untuk melanjutkan.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#EFEBF5] border border-[#E8E0EF] rounded-xl overflow-hidden bg-white">
            {filesForActiveStep.map((item, idx) => {
              const isPpt = isPresentationFile(item.fileName, item.mimeType);
              return (
                <div
                  key={item.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FCF9FE]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isPpt
                          ? 'bg-[#FEF6E6] text-[#B87A0B]'
                          : 'bg-[#F2E8FC] text-[#541A83]'
                      }`}
                    >
                      {isPpt ? <Presentation className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-[#211333] truncate">
                          {item.fileName}
                        </span>
                        {idx === 0 && (
                          <span className="rounded-full bg-[#E6F8EE] px-2 py-0.5 text-[10px] font-bold text-[#16A36A]">
                            Terbaru
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#746A80] mt-0.5">
                        {formatBytes(item.sizeBytes)}
                        {item.uploadedAt
                          ? ` · ${new Date(item.uploadedAt).toLocaleString('id-ID')}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.fileId && (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E8E0EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#211333] hover:bg-[#F8F5FC]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#541A83]" />
                        <span>Preview</span>
                      </button>
                    )}
                    {item.viewUrl && (
                      <a
                        href={item.viewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F2E8FC] px-3 py-1.5 text-xs font-semibold text-[#541A83] hover:bg-[#E8D2FA]"
                      >
                        <span>Buka Drive</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="text-[#211333]">
      {/* Shared Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        onChange={(e) => validateAndSetFile(e.target.files?.[0])}
        className="hidden"
      />

      {/* DESKTOP & TABLET (lg+): 2-Column Sidebar + Active Step Card */}
      <div className="hidden lg:grid lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Step List */}
        <aside className="rounded-2xl border border-[#E8E0EF] bg-white p-4">
          <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-[#EFEBF5]">
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#541A83]">
              RISALAH 8-STEP
            </span>
            <span className="text-[11px] font-bold text-[#541A83] bg-[#F2E8FC] px-2.5 py-0.5 rounded-full">
              {completedStepsCount}/8
            </span>
          </div>

          <nav className="space-y-1" aria-label="Risalah 8-Step">
            {EIGHT_STEPS.map(s => {
              const isActive = s.step === activeStep;
              const stepFilesCount = allFiles.filter(f => f.step === s.step).length;
              const hasFile = stepFilesCount > 0;

              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => handleSelectStep(s.step)}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? 'bg-[#F2E8FC] text-[#541A83]'
                      : 'bg-white hover:bg-[#FAF8FC] text-[#211333]'
                  }`}
                >
                  <span
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isActive
                        ? 'bg-[#6A1B9A] text-white'
                        : hasFile
                          ? 'bg-[#E6F8EE] text-[#16A36A]'
                          : 'bg-[#F2EFF7] text-[#746A80]'
                    }`}
                  >
                    {hasFile && !isActive ? <Check className="h-3.5 w-3.5" /> : s.step}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className={`text-xs font-bold leading-snug ${isActive ? 'text-[#211333]' : 'text-[#211333]'}`}>
                      {s.title}
                    </div>
                    <div className="text-[11px] mt-0.5 flex items-center gap-1">
                      {hasFile ? (
                        <>
                          <CheckCircle2 className="h-3 w-3 text-[#16A36A] shrink-0" />
                          <span className="text-[#16A36A] font-semibold">
                            {stepFilesCount} file terunggah
                          </span>
                        </>
                      ) : (
                        <span className="text-[#746A80]">Belum diunggah</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Active Step Panel */}
        <section className="rounded-2xl border border-[#E8E0EF] bg-white p-6 sm:p-7 space-y-5 min-w-0">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EFEBF5]">
            <div>
              <div className="text-xs font-bold tracking-wider uppercase text-[#7626A8]">
                STEP {currentStepDef.step} DARI 8
              </div>
              <h2 className="mt-1 text-2xl font-bold text-[#211333] font-heading">
                {currentStepDef.title}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#746A80] leading-relaxed">
                {currentStepDef.description}
              </p>
            </div>

            <span
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                filesForActiveStep.length > 0
                  ? 'bg-[#E6F8EE] border-[#C6F0D8] text-[#16A36A]'
                  : 'bg-[#FAF8FC] border-[#E8E0EF] text-[#746A80]'
              }`}
            >
              {filesForActiveStep.length > 0 ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Terunggah ({filesForActiveStep.length})</span>
                </>
              ) : (
                <>
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Draft</span>
                </>
              )}
            </span>
          </div>

          {renderUploadAndFilesBody()}

          {/* Bottom Prev / Save & Continue Navigation */}
          <div className="pt-4 border-t border-[#EFEBF5] flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={activeStep <= 1}
              onClick={() => handleSelectStep(activeStep - 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E0EF] bg-[#FAF8FC] px-4 py-2.5 text-xs font-semibold text-[#541A83] hover:bg-[#F2E8FC] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Step Sebelumnya</span>
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleSaveAndContinue()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6A1B9A] hover:bg-[#541A83] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <span>{activeStep < 8 ? 'Simpan dan Lanjutkan' : 'Selesai (Step 8)'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </div>

      {/* MOBILE APP VIEW (< lg): Progres Card + Collapsible 8-Step Accordion (100% Mockup Match) */}
      <div className="lg:hidden space-y-3.5">
        {/* Progress Risalah Card */}
        <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#211333]">Progres Risalah</span>
            <span className="text-[11px] font-bold text-[#541A83] bg-[#F2E8FC] px-2.5 py-0.5 rounded-full">
              {completedStepsCount}/8
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#EFEBF5]">
            <div
              className="h-full rounded-full bg-[#7626A8] transition-all"
              style={{ width: `${Math.max(progressPercent, 4)}%` }}
            />
          </div>
        </div>

        {/* 8-Step Accordion */}
        <div className="space-y-2.5">
          {EIGHT_STEPS.map(s => {
            const isActive = s.step === activeStep;
            const stepFilesCount = allFiles.filter(f => f.step === s.step).length;
            const hasFile = stepFilesCount > 0;

            return (
              <div
                key={s.step}
                className={`rounded-2xl border bg-white overflow-hidden transition-colors ${
                  isActive ? 'border-[#D5BBEF]' : 'border-[#E8E0EF]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectStep(s.step)}
                  className="w-full flex items-center justify-between gap-3 p-4 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        isActive
                          ? 'bg-[#6A1B9A] text-white'
                          : hasFile
                            ? 'bg-[#E6F8EE] text-[#16A36A]'
                            : 'bg-[#F2EFF7] text-[#746A80]'
                      }`}
                    >
                      {hasFile && !isActive ? <Check className="h-3.5 w-3.5" /> : s.step}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-[#211333] truncate">
                      {s.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        hasFile
                          ? 'bg-[#E6F8EE] text-[#16A36A]'
                          : 'bg-[#F5F2F9] text-[#746A80]'
                      }`}
                    >
                      {hasFile ? `${stepFilesCount} file` : 'Draft'}
                    </span>
                    {isActive ? (
                      <ChevronDown className="h-4 w-4 text-[#541A83]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[#9B90A8]" />
                    )}
                  </div>
                </button>

                {isActive && (
                  <div className="px-4 pb-4 pt-1 border-t border-[#EFEBF5] space-y-4">
                    <p className="text-xs text-[#746A80] leading-relaxed">
                      {s.description}
                    </p>
                    {renderUploadAndFilesBody()}
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => void handleSaveAndContinue()}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#6A1B9A] hover:bg-[#541A83] text-white py-3 px-4 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <span>{activeStep < 8 ? 'Simpan dan Lanjutkan' : 'Selesai (Step 8)'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Uploading Overlay (Ube Purple) */}
      {uploading && (
        <UbeLoadingState
          variant="overlay"
          title={`Mengunggah Risalah Step ${currentStepDef.step}...`}
          subtitle="Menyimpan dokumen ke Google Drive & Google Sheets AICON 2027"
        />
      )}

      {/* Inline Google Drive Preview Modal */}
      {previewItem && previewItem.fileId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#211333]/65 p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] rounded-2xl bg-white border border-[#E8E0EF] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8E0EF] bg-[#F8F5FC]">
              <div className="text-sm font-bold text-[#211333] truncate">
                Step {previewItem.step} · {previewItem.fileName}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewItem.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D5BBEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#541A83] hover:bg-[#F2E8FC]"
                >
                  <span>Tab Baru</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg text-[#746A80] hover:bg-[#F2E8FC] hover:text-[#541A83]"
                  aria-label="Tutup preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              title={previewItem.fileName}
              src={`https://drive.google.com/file/d/${previewItem.fileId}/preview`}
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
