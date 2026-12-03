// src/components/circle/RisalahUploadTab.tsx
// Risalah 8-Step PDCA layout (preserving the original 8-step left sidebar + right step card)
// with simple PDF / PPT upload ONLY per step — no manual form inputs.

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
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

interface RisalahUploadTabProps {
  participation: CircleParticipation;
  project: ProjectData | null;
  mockConfig: WorkspaceMockConfig;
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
    description: 'Unggah dokumen Risalah Step 1 (penentuan tema, KPI, Pareto masalah, dan latar belakang) dalam format PDF atau PPT.'
  },
  {
    step: 2,
    phase: 'PLAN',
    title: 'Analisa Kondisi yang Ada',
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
    title: 'Analisa Sebab Akibat',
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
    title: 'Penanggulangan',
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
    title: 'Standarisasi dan Rencana Berikutnya',
    description: 'Unggah dokumen Risalah Step 8 (standarisasi SOP/WI, sosialisasi, monitoring, dan rencana berikutnya) dalam format PDF atau PPT.'
  }
];

const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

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

  const isCloudConnected = isGasBackendConfigured();
  const currentStepDef = EIGHT_STEPS.find(s => s.step === activeStep) || EIGHT_STEPS[0];

  const filesForActiveStep = allFiles.filter(f => f.step === activeStep);
  const completedStepsCount = EIGHT_STEPS.filter(s =>
    allFiles.some(f => f.step === s.step)
  ).length;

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

    // Fallback lokal jika belum terhubung ke GAS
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
      {/* LEFT PANEL: DELAPAN STEP (Same layout as original Risalah 8-Step) */}
      <aside className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-[#F1F5F9]">
          <span className="text-[11px] font-bold tracking-wider uppercase text-[#64748B]">
            DELAPAN STEP
          </span>
          <span className="text-[11px] font-bold text-[#008FA8] bg-[#E0F2FE] px-2 py-0.5 rounded-full">
            {completedStepsCount}/8
          </span>
        </div>

        <nav className="space-y-1.5" aria-label="Delapan Step Risalah">
          {EIGHT_STEPS.map(s => {
            const isActive = s.step === activeStep;
            const stepFilesCount = allFiles.filter(f => f.step === s.step).length;
            const hasFile = stepFilesCount > 0;

            return (
              <button
                key={s.step}
                type="button"
                onClick={() => handleSelectStep(s.step)}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all border ${
                  isActive
                    ? 'bg-[#E6F6FA] border-[#99DFEE] shadow-2xs'
                    : 'bg-white border-transparent hover:bg-[#F8FAFC] hover:border-[#E2E8F0]'
                }`}
              >
                <span
                  className={`h-7 w-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                    isActive
                      ? 'bg-[#008FA8] text-white'
                      : hasFile
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {s.step}
                </span>

                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-bold leading-snug truncate ${
                      isActive ? 'text-[#006D82]' : 'text-[#0F172A]'
                    }`}
                  >
                    {s.title}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5 flex items-center gap-1">
                    {hasFile ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                        <span className="text-emerald-700 font-medium">
                          {stepFilesCount} file PDF/PPT
                        </span>
                      </>
                    ) : (
                      <span>Belum ada file</span>
                    )}
                  </div>
                </div>

                {isActive && <ChevronRight className="h-4 w-4 text-[#008FA8] shrink-0" />}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* RIGHT PANEL: ACTIVE STEP UPLOAD CARD (PDF / PPT ONLY) */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-7 shadow-2xs space-y-6 min-w-0">
        {/* Step Header */}
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#F1F5F9]">
          <div>
            <div className="text-[11px] font-bold tracking-wider uppercase text-[#008FA8]">
              STEP {currentStepDef.step} · {currentStepDef.phase}
            </div>
            <h2 className="mt-1 text-xl sm:text-2xl font-bold text-[#0F172A] font-heading">
              {currentStepDef.title}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#64748B]">
              {currentStepDef.description}
            </p>
          </div>

          <span className="shrink-0 rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-bold text-[#475569]">
            {filesForActiveStep.length} file
          </span>
        </div>

        {/* Upload Zone ONLY (No other form inputs) */}
        <div className="space-y-4">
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
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all ${
              isDragging
                ? 'border-[#008FA8] bg-[#F0F9FF]'
                : selectedFile
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#008FA8] hover:bg-[#F0F9FF]/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              onChange={(e) => validateAndSetFile(e.target.files?.[0])}
              className="hidden"
            />

            {selectedFile ? (
              <div className="flex flex-col items-center gap-2">
                <div className="h-12 w-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  {isPresentationFile(selectedFile.name, selectedFile.type) ? (
                    <Presentation className="h-6 w-6" />
                  ) : (
                    <FileText className="h-6 w-6" />
                  )}
                </div>
                <div className="text-sm font-bold text-[#0F172A] break-all">
                  {selectedFile.name}
                </div>
                <div className="text-xs text-[#64748B]">
                  {formatBytes(selectedFile.size)} · Klik untuk mengganti file
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <div className="h-12 w-12 rounded-2xl bg-[#E0F2FE] text-[#008FA8] flex items-center justify-center">
                  <Upload className="h-6 w-6" />
                </div>
                <div className="text-sm font-bold text-[#0F172A]">
                  Pilih atau seret file PDF / PPT untuk Step {currentStepDef.step}
                </div>
                <div className="text-xs text-[#64748B]">
                  Hanya menerima format <strong>.PDF, .PPT, .PPTX</strong> (Maksimal 10 MB)
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[#64748B]">
              {isCloudConnected
                ? 'Terhubung ke Google Drive & Google Sheets.'
                : 'Mode lokal — hubungkan Google Drive di banner atas untuk penyimpanan cloud.'}
            </span>
            <button
              type="button"
              onClick={() => void handleUpload()}
              disabled={!selectedFile || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Mengunggah...</span>
                </>
              ) : (
                <>
                  <CloudUpload className="h-4 w-4" />
                  <span>Upload PDF / PPT</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Uploaded Files List for Active Step */}
        <div className="pt-4 border-t border-[#F1F5F9] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F172A]">
              File Terunggah — Step {currentStepDef.step} ({filesForActiveStep.length})
            </h3>
            <button
              type="button"
              onClick={() => void loadFiles()}
              disabled={loadingList}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60"
            >
              <RefreshCw className={`h-3 w-3 ${loadingList ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {loadingList ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#64748B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#008FA8]" />
              <span>Memuat file Step {currentStepDef.step}...</span>
            </div>
          ) : filesForActiveStep.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] py-7 px-4 text-center">
              <FolderOpen className="h-6 w-6 text-[#94A3B8] mx-auto mb-1.5" />
              <div className="text-xs font-medium text-[#64748B]">
                Belum ada file PDF / PPT untuk Step {currentStepDef.step}.
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-xl overflow-hidden">
              {filesForActiveStep.map((item, idx) => {
                const isPpt = isPresentationFile(item.fileName, item.mimeType);
                return (
                  <div
                    key={item.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FAFC]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isPpt
                            ? 'bg-orange-50 text-orange-600 border border-orange-200'
                            : 'bg-rose-50 text-rose-600 border border-rose-200'
                        }`}
                      >
                        {isPpt ? <Presentation className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
                            {item.fileName}
                          </span>
                          {idx === 0 && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              Terbaru
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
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
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Preview</span>
                        </button>
                      )}
                      {item.viewUrl && (
                        <a
                          href={item.viewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] px-2.5 py-1.5 text-xs font-semibold text-[#008FA8] hover:bg-[#E0F2FE]"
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

        {/* Bottom Prev / Next Step Navigation */}
        <div className="pt-4 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={activeStep <= 1}
            onClick={() => handleSelectStep(activeStep - 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Step Sebelumnya</span>
          </button>

          <button
            type="button"
            disabled={activeStep >= 8}
            onClick={() => handleSelectStep(activeStep + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white px-4 py-2 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span>Step Berikutnya</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Inline Google Drive Preview Modal */}
      {previewItem && previewItem.fileId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="text-sm font-bold text-slate-900 truncate">
                Step {previewItem.step} · {previewItem.fileName}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewItem.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#008FA8] hover:bg-slate-50"
                >
                  <span>Tab Baru</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                  aria-label="Tutup preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              title={previewItem.fileName}
              src={`https://drive.google.com/file/d/${previewItem.fileId}/preview`}
              className="flex-1 w-full border-0 bg-slate-100"
              allow="autoplay"
            />
          </div>
        </div>
      )}
    </div>
  );
};
