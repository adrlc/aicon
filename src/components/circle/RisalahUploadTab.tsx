// src/components/circle/RisalahUploadTab.tsx
// AICON 2027 — Risalah 8-Step Upload Workspace (Single Active File + Version History).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  FileStack,
  FileText,
  History,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  Presentation,
  RefreshCw,
  Upload,
  X
} from 'lucide-react';
import { CircleParticipation, ProjectData } from '../../types/circle';
import { getJudgingLockStatus, type HcQccSettings } from '../../types/hcSettings';
import {
  loadHcQccSettings,
  readLocalHcSettings,
  subscribeHcQccSettings
} from '../../services/hcSettingsService';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import {
  gasListEvidence,
  gasUploadEvidence,
  isGasBackendConfigured,
  type GasEvidenceFile,
  type GasReviewRecord
} from '../../services/gasApi';
import { UbeLoadingState } from '../common/UbeLoadingState';
import { DocumentVersionHistoryModal } from '../common/DocumentVersionHistoryModal';
import {
  ABSTRAK_DOCUMENT_TYPE_KEY,
  ABSTRAK_DOCUMENT_TYPE_LABEL,
  ABSTRAK_STEP_NUMBER,
  PRIMARY_DOCUMENT_TYPE_KEY,
  PRIMARY_DOCUMENT_TYPE_LABEL,
  type ConsolidatedStepReview,
  type DocumentTypeGroup,
  type RawDocumentRecord,
  type RisalahDocumentVersion,
  buildAbstrakUploadLabel,
  buildConsolidatedStepReviews,
  buildStepDocumentGroups,
  buildUploadLabel,
  calculateApprovedProgressPct,
  evaluateAbstrakWorkflow,
  formatDateShortId,
  formatDateTimeId,
  formatFileSize,
  formatProgressPct,
  getEffectiveDocumentReviewStatus,
  getReviewStatusMeta,
  isAbstrakDocument,
  isPresentationFile,
  normalizeDocumentType,
  normalizeGasReviews,
  normalizeMockReviews
} from '../../utils/risalahDocumentVersioning';
import {
  emitStatusSyncEvent,
  mergeEvidenceFilesIdempotent
} from '../../services/realtimeStatusSync';
import type { RisalahFullVersionRecord } from '../../types/risalahFullVersion';
import {
  loadFullVersionsForCircle,
  recordFullVersionAfterUpload,
  updateFullVersionCompilationMetadata
} from '../../services/risalahFullVersionStore';
import { saveEvidenceBlob } from '../../services/risalahBlobStore';
import { RisalahFullVersionPanel } from './RisalahFullVersionPanel';
import { StepVideoAttachmentSection } from './StepVideoAttachmentSection';
import {
  ABSTRAK_TEMPLATE_CONFIG,
  ABSTRAK_TEMPLATE_ERROR_MESSAGES
} from '../../config/abstrakTemplate';

interface RisalahUploadTabProps {
  participation: CircleParticipation;
  project: ProjectData | null;
  mockConfig: WorkspaceMockConfig;
  reviews?: GasReviewRecord[];
  externalFiles?: RawDocumentRecord[];
  initialStep?: number;
  onCompletedStepsChange?: (count: number) => void;
  onCompletedStepsDetailChange?: (steps: number[]) => void;
  onFilesChange?: (files: RawDocumentRecord[]) => void;
  onRequestWorkspaceRefresh?: () => void;
  onNavigateFeedback: () => void;
  onShowNotice: (msg: string) => void;
}

interface StepDefinition {
  step: number;
  phase: 'PLAN' | 'DO' | 'CHECK' | 'ACTION';
  title: string;
  description: string;
}

interface StoredStepFile extends RawDocumentRecord {
  id: string;
  step: number;
  label: string;
  documentType: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  viewUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

interface PendingReplacement {
  group: DocumentTypeGroup;
  file: File;
}

const EIGHT_STEPS: StepDefinition[] = [
  {
    step: 1,
    phase: 'PLAN',
    title: 'Menentukan Tema',
    description:
      'Unggah dokumen Risalah Step 1 (penentuan tema, KPI, pernyataan masalah, dan latar belakang) dalam format PDF.'
  },
  {
    step: 2,
    phase: 'PLAN',
    title: 'Analisis Kondisi yang Ada',
    description:
      'Unggah dokumen Risalah Step 2 (alur proses, observasi lapangan 4M+1E, dan data kondisi aktual) dalam format PDF.'
  },
  {
    step: 3,
    phase: 'PLAN',
    title: 'Menetapkan Target',
    description:
      'Unggah dokumen Risalah Step 3 (penetapan target utama, baseline, dan indikator pendukung) dalam format PDF.'
  },
  {
    step: 4,
    phase: 'PLAN',
    title: 'Analisis Sebab Akibat',
    description:
      'Unggah dokumen Risalah Step 4 (fishbone / Why-Why analysis dan verifikasi akar penyebab) dalam format PDF.'
  },
  {
    step: 5,
    phase: 'PLAN',
    title: 'Rencana Penanggulangan',
    description:
      'Unggah dokumen Risalah Step 5 (alternatif solusi dan rencana penanggulangan 5W2H) dalam format PDF.'
  },
  {
    step: 6,
    phase: 'DO',
    title: 'Penerapan Program',
    description:
      'Unggah dokumen Risalah Step 6 (pelaksanaan perbaikan, uji coba, dan perbandingan before-after) dalam format PDF.'
  },
  {
    step: 7,
    phase: 'CHECK',
    title: 'Evaluasi Hasil',
    description:
      'Unggah dokumen Risalah Step 7 (pencapaian target, dampak langsung, dan manfaat QCDSMPE) dalam format PDF.'
  },
  {
    step: 8,
    phase: 'ACTION',
    title: 'Standarisasi dan Rencana ke Depan',
    description:
      'Unggah dokumen Risalah Step 8 (standarisasi SOP/WI, sosialisasi, monitoring, dan rencana berikutnya) dalam format PDF.'
  }
];

const ALLOWED_EXTENSIONS = ['.pdf'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (Google Apps Script Web App limit)

function getLocalStorageKey(participationId: string): string {
  return `aicon:risalah-step-uploads:v1:${participationId}`;
}

function normalizeRemoteFile(raw: GasEvidenceFile & Record<string, unknown>): StoredStepFile {
  const isAbstrak = isAbstrakDocument(raw as RawDocumentRecord);
  const parsedStep = isAbstrak ? ABSTRAK_STEP_NUMBER : Number(raw.step || 1);
  const step = isAbstrak
    ? ABSTRAK_STEP_NUMBER
    : parsedStep >= 1 && parsedStep <= 8
      ? parsedStep
      : 1;
  const label = isAbstrak
    ? String(raw.label || buildAbstrakUploadLabel())
    : String(raw.label || `Step ${step} - ${EIGHT_STEPS[step - 1]?.title || 'Risalah'}`);
  const docType = isAbstrak
    ? { key: ABSTRAK_DOCUMENT_TYPE_KEY, label: ABSTRAK_DOCUMENT_TYPE_LABEL }
    : normalizeDocumentType(step, label, String(raw.documentType || ''));

  return {
    id: String(raw.evidenceId || raw.driveFileId || raw.fileId || `EVD-${Date.now()}`),
    step,
    label,
    documentType: docType.label,
    fileId: String(raw.driveFileId || raw.fileId || ''),
    fileName: String(raw.fileName || (isAbstrak ? 'Abstrak' : 'Risalah')),
    mimeType: String(raw.mimeType || ''),
    sizeBytes: Number(raw.sizeBytes || 0),
    viewUrl: String(raw.driveViewUrl || raw.viewUrl || ''),
    uploadedBy: String(raw.uploadedBy || 'Tim Circle'),
    uploadedAt: String(raw.uploadedAt || '')
  };
}

export const RisalahUploadTab: React.FC<RisalahUploadTabProps> = ({
  participation,
  mockConfig,
  reviews,
  externalFiles,
  initialStep,
  onCompletedStepsChange,
  onCompletedStepsDetailChange,
  onFilesChange,
  onRequestWorkspaceRefresh,
  onNavigateFeedback,
  onShowNotice
}) => {
  const initialFileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeStep, setActiveStep] = useState<number>(() =>
    initialStep !== undefined && initialStep >= 0 && initialStep <= 8 ? initialStep : 1
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Replacement state (preserves active version until upload succeeds)
  const [replaceTargetGroup, setReplaceTargetGroup] = useState<DocumentTypeGroup | null>(null);
  const [pendingReplacement, setPendingReplacement] = useState<PendingReplacement | null>(null);

  const [uploading, setUploading] = useState(false);
  const [hcSettings, setHcSettings] = useState<HcQccSettings>(() => readLocalHcSettings());

  useEffect(() => {
    let active = true;
    void loadHcQccSettings().then((res) => {
      if (active) setHcSettings(res.settings);
    });
    const unsubscribe = subscribeHcQccSettings((updated) => {
      setHcSettings(updated);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const judgingLock = useMemo(
    () => getJudgingLockStatus(participation.periode, hcSettings),
    [participation.periode, hcSettings]
  );
  const [loadingList, setLoadingList] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [allFiles, setAllFiles] = useState<StoredStepFile[]>(() =>
    Array.isArray(externalFiles)
      ? externalFiles.map((f) =>
          normalizeRemoteFile(f as unknown as GasEvidenceFile & Record<string, unknown>)
        )
      : []
  );
  const hasLoadedFilesRef = useRef(Array.isArray(externalFiles) && externalFiles.length > 0);

  // Immutable Risalah Full Version snapshots (isolated per participationId)
  const [fullVersions, setFullVersions] = useState<RisalahFullVersionRecord[]>([]);
  const fullVersionsRef = useRef<RisalahFullVersionRecord[]>([]);
  const [loadingFullVersions, setLoadingFullVersions] = useState(false);

  useEffect(() => {
    fullVersionsRef.current = fullVersions;
  }, [fullVersions]);

  // Version History Drawer & Drive Preview Modal
  const [historyGroupKey, setHistoryGroupKey] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<RisalahDocumentVersion | null>(null);
  const [fullVersionPreviewReq, setFullVersionPreviewReq] = useState(0);

  useEffect(() => {
    if (initialStep !== undefined && initialStep >= 0 && initialStep <= 8) {
      setActiveStep(initialStep);
    }
  }, [initialStep]);

  // Synchronize live external files from CircleDashboard (real-time background & cross-tab sync)
  useEffect(() => {
    if (!Array.isArray(externalFiles)) return;
    const normalized = externalFiles.map((f) =>
      normalizeRemoteFile(f as unknown as GasEvidenceFile & Record<string, unknown>)
    );
    hasLoadedFilesRef.current = true;
    setAllFiles((prev) => {
      const prevSig = prev.map((f) => `${f.id}:${f.step}:${f.uploadedAt}`).join('|');
      const nextSig = normalized.map((f) => `${f.id}:${f.step}:${f.uploadedAt}`).join('|');
      return prevSig === nextSig ? prev : normalized;
    });
  }, [externalFiles]);

  const normalizedReviews = useMemo(() => {
    return reviews && reviews.length > 0
      ? normalizeGasReviews(reviews)
      : normalizeMockReviews(mockConfig.reviewFeedbacks);
  }, [reviews, mockConfig.reviewFeedbacks]);

  const isViewingAbstrak = activeStep === ABSTRAK_STEP_NUMBER;
  const currentStepDef = EIGHT_STEPS.find((s) => s.step === activeStep) || EIGHT_STEPS[0];

  // Authoritative consolidated 8-Step status (includes Facilitator cascading status resets)
  const consolidatedReview = useMemo(
    () => buildConsolidatedStepReviews(allFiles, normalizedReviews),
    [allFiles, normalizedReviews]
  );

  // Authoritative Abstrak finalization workflow state (strictly separate from 8-Step progress)
  const abstrakState = useMemo(
    () => evaluateAbstrakWorkflow(allFiles, normalizedReviews),
    [allFiles, normalizedReviews]
  );

  const consolidatedStepByNum = useMemo(() => {
    const map = new Map<number, ConsolidatedStepReview>();
    consolidatedReview.steps.forEach((s) => map.set(s.step, s));
    return map;
  }, [consolidatedReview.steps]);

  const stepGroupsByStep = useMemo(() => {
    const map = new Map<number, DocumentTypeGroup[]>();
    EIGHT_STEPS.forEach((s) => {
      map.set(s.step, buildStepDocumentGroups(s.step, allFiles, normalizedReviews));
    });
    return map;
  }, [allFiles, normalizedReviews]);

  const activeStepGroups = isViewingAbstrak
    ? abstrakState.docGroup
      ? [abstrakState.docGroup]
      : []
    : stepGroupsByStep.get(activeStep) || [];
  const primaryGroup = isViewingAbstrak
    ? abstrakState.docGroup
    : activeStepGroups.find((g) => g.documentTypeKey === PRIMARY_DOCUMENT_TYPE_KEY) || null;
  const activeConsolidatedStep = isViewingAbstrak
    ? undefined
    : consolidatedStepByNum.get(activeStep);

  const activeHistoryGroup = useMemo(() => {
    if (!historyGroupKey) return null;
    if (historyGroupKey === ABSTRAK_DOCUMENT_TYPE_KEY) return abstrakState.docGroup;
    return activeStepGroups.find((g) => g.documentTypeKey === historyGroupKey) || null;
  }, [activeStepGroups, historyGroupKey, abstrakState.docGroup]);

  const completedStepNumbers = useMemo(
    () =>
      EIGHT_STEPS.filter((s) => (stepGroupsByStep.get(s.step)?.length || 0) > 0).map((s) => s.step),
    [stepGroupsByStep]
  );
  const completedStepsCount = completedStepNumbers.length;
  // Strictly 0..8 (max 100%) — Abstrak NEVER counted in 8-Step progress
  const approvedStepsCount = consolidatedReview.summary.approvedCount;
  const approvedProgressPct = calculateApprovedProgressPct(approvedStepsCount);

  useEffect(() => {
    onCompletedStepsChange?.(completedStepsCount);
    onCompletedStepsDetailChange?.(completedStepNumbers);
  }, [
    completedStepsCount,
    completedStepNumbers.join(','),
    onCompletedStepsChange,
    onCompletedStepsDetailChange
  ]);

  const loadFiles = async (alsoRefreshWorkspace = false) => {
    setLoadingList(true);
    setErrorMsg(null);

    if (alsoRefreshWorkspace) {
      onRequestWorkspaceRefresh?.();
    }

    if (isGasBackendConfigured()) {
      const res = await gasListEvidence(participation.participationId);
      setLoadingList(false);
      if (res.ok && res.data?.files) {
        const normalized = res.data.files.map((f) =>
          normalizeRemoteFile(f as GasEvidenceFile & Record<string, unknown>)
        );
        hasLoadedFilesRef.current = true;
        setAllFiles(normalized);
        onFilesChange?.(normalized);
        return;
      }
      setErrorMsg(res.error || 'Gagal memuat daftar dokumen Risalah dari Google Sheets.');
      return;
    }

    try {
      const saved = localStorage.getItem(getLocalStorageKey(participation.participationId));
      const parsed = saved ? (JSON.parse(saved) as StoredStepFile[]) : [];
      const normalized = parsed.map((f) => {
        if (isAbstrakDocument(f)) {
          return {
            ...f,
            step: ABSTRAK_STEP_NUMBER,
            label: f.label || buildAbstrakUploadLabel(),
            documentType: ABSTRAK_DOCUMENT_TYPE_LABEL
          };
        }
        const step = Number(f.step || 1);
        const docType = normalizeDocumentType(step, f.label, f.documentType);
        return {
          ...f,
          step: step >= 1 && step <= 8 ? step : 1,
          label: f.label || buildUploadLabel(step, EIGHT_STEPS[step - 1]?.title || 'Risalah', docType.label),
          documentType: docType.label
        };
      });
      hasLoadedFilesRef.current = true;
      setAllFiles(normalized);
      onFilesChange?.(normalized);
    } catch {
      hasLoadedFilesRef.current = true;
      setAllFiles([]);
    }
    setLoadingList(false);
  };

  useEffect(() => {
    if (Array.isArray(externalFiles)) {
      hasLoadedFilesRef.current = true;
      return;
    }
    hasLoadedFilesRef.current = false;
    void loadFiles(false);
  }, [participation.participationId]);

  // Synchronize & reconcile Circle-isolated Full Version snapshots whenever Circle or uploaded files settle
  const filesSignature = useMemo(
    () => allFiles.map((f) => `${f.id}:${f.step}:${f.uploadedAt}`).join('|'),
    [allFiles]
  );

  useEffect(() => {
    let cancelled = false;
    if (!hasLoadedFilesRef.current && allFiles.length === 0) return;

    setLoadingFullVersions(true);
    void loadFullVersionsForCircle({
      participationId: participation.participationId,
      circleId: participation.circleId,
      circleName: participation.circleNameSnapshot,
      allFiles
    })
      .then((records) => {
        if (!cancelled) {
          setFullVersions(records);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingFullVersions(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    participation.participationId,
    participation.circleId,
    participation.circleNameSnapshot,
    filesSignature
  ]);

  const handleUpdateFullVersionCompilation = useCallback(
    async (params: {
      fullVersionId: string;
      compilationStatus: RisalahFullVersionRecord['compilationStatus'];
      compiledFormat: RisalahFullVersionRecord['compiledFormat'];
      compiledFileName?: string;
      compiledAt?: string;
      compiledPageCount?: number | null;
      compilationError?: string;
      compilationNote?: string;
    }) => {
      const updated = await updateFullVersionCompilationMetadata({
        participationId: participation.participationId,
        existingSnapshots: fullVersionsRef.current,
        ...params
      });
      fullVersionsRef.current = updated;
      setFullVersions(updated);
    },
    [participation.participationId]
  );

  const handleDownloadAbstrakTemplate = async () => {
    if (downloadingTemplate) return;
    setErrorMsg(null);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg(ABSTRAK_TEMPLATE_ERROR_MESSAGES.NETWORK_ERROR);
      return;
    }

    setDownloadingTemplate(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);

    try {
      let res = await fetch('/api/drive/template-abstrak', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });

      let contentType = (res.headers.get('content-type') || '').toLowerCase();

      // If Express API is not mounted (e.g. pure static hosting returns SPA HTML),
      // fetch the bundled static .docx directly from /templates/.
      if (!res.ok || contentType.includes('text/html')) {
        const staticRes = await fetch(ABSTRAK_TEMPLATE_CONFIG.localAssetPath, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal
        });
        const staticCt = (staticRes.headers.get('content-type') || '').toLowerCase();
        if (staticRes.ok && !staticCt.includes('text/html')) {
          res = staticRes;
          contentType = staticCt;
        }
      }

      if (!res.ok || contentType.includes('text/html')) {
        let errorMessage: string = ABSTRAK_TEMPLATE_ERROR_MESSAGES.DOWNLOAD_FAILED;
        if (contentType.includes('application/json')) {
          try {
            const payload = (await res.json()) as { message?: string };
            if (payload?.message) errorMessage = payload.message;
          } catch {
            // Keep default classified message
          }
        } else if (res.status === 404) {
          errorMessage = ABSTRAK_TEMPLATE_ERROR_MESSAGES.NOT_FOUND;
        } else if (res.status === 401 || res.status === 403) {
          errorMessage = ABSTRAK_TEMPLATE_ERROR_MESSAGES.PERMISSION_DENIED;
        } else if (res.status === 429) {
          errorMessage = ABSTRAK_TEMPLATE_ERROR_MESSAGES.QUOTA_EXCEEDED;
        } else if (res.status === 503) {
          errorMessage = ABSTRAK_TEMPLATE_ERROR_MESSAGES.NETWORK_ERROR;
        }
        setErrorMsg(errorMessage);
        return;
      }

      const rawBlob = await res.blob();
      if (!rawBlob || rawBlob.size === 0) {
        setErrorMsg(ABSTRAK_TEMPLATE_ERROR_MESSAGES.DOWNLOAD_FAILED);
        return;
      }

      const docxBlob = new Blob([rawBlob], { type: ABSTRAK_TEMPLATE_CONFIG.mimeType });
      const blobUrl = URL.createObjectURL(docxBlob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = ABSTRAK_TEMPLATE_CONFIG.fileName;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);

      onShowNotice(`Mengunduh ${ABSTRAK_TEMPLATE_CONFIG.fileName}...`);
    } catch {
      setErrorMsg(ABSTRAK_TEMPLATE_ERROR_MESSAGES.NETWORK_ERROR);
    } finally {
      window.clearTimeout(timeoutId);
      setDownloadingTemplate(false);
    }
  };

  const handleSelectStep = (stepNumber: number) => {
    setActiveStep(stepNumber);
    setSelectedFile(null);
    setPendingReplacement(null);
    setReplaceTargetGroup(null);
    setHistoryGroupKey(null);
    setErrorMsg(null);
    if (initialFileInputRef.current) initialFileInputRef.current.value = '';
    if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
  };

  const validateFile = (file: File | undefined | null): string | null => {
    if (!file) return 'File tidak ditemukan.';
    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      return 'Hanya file PDF (.pdf) yang diperbolehkan.';
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return 'Ukuran file melebihi batas maksimal 10 MB.';
    }
    return null;
  };

  const handleInitialFilePick = (file: File | undefined | null) => {
    setErrorMsg(null);
    if (!file) return;
    const validationError = validateFile(file);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }
    setSelectedFile(file);
  };

  const triggerReplaceForGroup = (group: DocumentTypeGroup) => {
    if (judgingLock.locked) {
      setErrorMsg(judgingLock.reason);
      return;
    }
    setErrorMsg(null);
    setReplaceTargetGroup(group);
    if (replaceFileInputRef.current) {
      replaceFileInputRef.current.value = '';
      replaceFileInputRef.current.click();
    }
  };

  const handleReplaceFileSelected = (file: File | undefined | null) => {
    setErrorMsg(null);
    if (!file || !replaceTargetGroup) return;

    const validationError = validateFile(file);
    if (validationError) {
      // Failed validation leaves active version completely untouched
      setErrorMsg(validationError);
      setReplaceTargetGroup(null);
      if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
      return;
    }

    setPendingReplacement({ group: replaceTargetGroup, file });
  };

  /**
   * Executes an atomic upload. The active version in state is ONLY updated
   * after the upload completes successfully; failed uploads preserve the prior version.
   */
  const executeDocumentUpload = async (params: {
    file: File;
    documentTypeLabel: string;
    isReplacement: boolean;
    nextVersionNumber: number;
  }): Promise<boolean> => {
    // Prevent duplicate uploads / duplicate Full Versions from rapid double-clicks
    if (uploading) return false;

    const { file, documentTypeLabel, isReplacement, nextVersionNumber } = params;
    setErrorMsg(null);
    setUploading(true);

    const targetStep = isViewingAbstrak ? ABSTRAK_STEP_NUMBER : activeStep;
    const uploadLabel = isViewingAbstrak
      ? buildAbstrakUploadLabel()
      : buildUploadLabel(activeStep, currentStepDef.title, documentTypeLabel);

    try {
      if (isGasBackendConfigured()) {
        const res = await gasUploadEvidence({
          participationId: participation.participationId,
          step: targetStep,
          label: uploadLabel,
          file,
          uploadedBy: participation.circleNameSnapshot
        });

        setUploading(false);

        if (!res.ok || !res.data) {
          setErrorMsg(
            res.error ||
              'Gagal mengunggah dokumen ke Google Drive. Versi aktif sebelumnya tetap dipertahankan.'
          );
          return false;
        }

        const newItem = normalizeRemoteFile({
          ...(res.data as GasEvidenceFile & Record<string, unknown>),
          step: targetStep,
          label: uploadLabel,
          documentType: documentTypeLabel,
          uploadedBy: participation.circleNameSnapshot
        });

        // Cache real file bytes in Circle-isolated IndexedDB for fast Full Version compilation & preview
        try {
          await saveEvidenceBlob({
            participationId: participation.participationId,
            evidenceId: newItem.id,
            file,
            fileName: newItem.fileName,
            mimeType: newItem.mimeType || file.type
          });
        } catch {
          // Non-fatal: Cloud mode can always retrieve bytes from Google Drive
        }

        hasLoadedFilesRef.current = true;
        const mergedRemote = mergeEvidenceFilesIdempotent(allFiles, [newItem]);
        setAllFiles(mergedRemote);
        onFilesChange?.(mergedRemote);

        // Atomically record immutable Full Version snapshot ONLY after upload succeeds
        const fvResult = await recordFullVersionAfterUpload({
          participationId: participation.participationId,
          circleId: participation.circleId,
          circleName: participation.circleNameSnapshot,
          existingSnapshots: fullVersions,
          allFilesIncludingNew: mergedRemote,
          triggeringEvidenceId: newItem.id,
          createdBy: participation.circleNameSnapshot
        });
        setFullVersions(fvResult.allSnapshotsDesc);

        emitStatusSyncEvent({
          type: 'DOCUMENT_UPLOADED',
          participationId: participation.participationId,
          step: targetStep,
          evidence: {
            evidenceId: newItem.id,
            fileId: newItem.fileId,
            driveFileId: newItem.fileId,
            fileName: newItem.fileName,
            mimeType: newItem.mimeType,
            sizeBytes: newItem.sizeBytes,
            viewUrl: newItem.viewUrl,
            driveViewUrl: newItem.viewUrl,
            uploadedAt: newItem.uploadedAt,
            uploadedBy: newItem.uploadedBy,
            step: newItem.step,
            label: newItem.label
          },
          actorRole: 'CIRCLE'
        });
        onShowNotice(
          isViewingAbstrak
            ? isReplacement
              ? `Abstrak berhasil diperbarui ke V${nextVersionNumber} ("${newItem.fileName}"). Risalah Full Version diperbarui ke ${fvResult.snapshot.versionTag}.`
              : `Abstrak "${newItem.fileName}" berhasil diunggah (V1). Risalah Full Version ${fvResult.snapshot.versionTag} terbentuk dengan Abstrak di Halaman 1.`
            : isReplacement
              ? `Dokumen berhasil diganti ke V${nextVersionNumber} ("${newItem.fileName}"). Risalah Full Version diperbarui ke ${fvResult.snapshot.versionTag}.`
              : `Step ${activeStep}: "${newItem.fileName}" berhasil diunggah (V1). Risalah Full Version ${fvResult.snapshot.versionTag} terbentuk.`
        );
        return true;
      }

      // Local mode persistence (appends immutable version record without overwriting previous versions)
      const nowIso = new Date().toISOString();
      const localEvidenceId = `LOCAL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const localItem: StoredStepFile = {
        id: localEvidenceId,
        step: targetStep,
        label: uploadLabel,
        documentType: documentTypeLabel,
        fileId: '',
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        viewUrl: URL.createObjectURL(file),
        uploadedBy: participation.circleNameSnapshot,
        uploadedAt: nowIso
      };

      // Persist actual uploaded binary bytes in Circle-isolated IndexedDB so compilation & preview survive refresh
      try {
        await saveEvidenceBlob({
          participationId: participation.participationId,
          evidenceId: localEvidenceId,
          file,
          fileName: file.name,
          mimeType: file.type
        });
      } catch {
        // Fallback safely if IndexedDB is restricted
      }

      const next = mergeEvidenceFilesIdempotent(allFiles, [localItem]);
      try {
        localStorage.setItem(getLocalStorageKey(participation.participationId), JSON.stringify(next));
      } catch {
        // Ignore storage quota warning in sandboxed browsers
      }
      hasLoadedFilesRef.current = true;
      setAllFiles(next);
      onFilesChange?.(next);

      // Atomically create immutable Full Version snapshot ONLY after successful local persistence
      const fvResult = await recordFullVersionAfterUpload({
        participationId: participation.participationId,
        circleId: participation.circleId,
        circleName: participation.circleNameSnapshot,
        existingSnapshots: fullVersions,
        allFilesIncludingNew: next,
        triggeringEvidenceId: localItem.id,
        createdBy: participation.circleNameSnapshot
      });
      setFullVersions(fvResult.allSnapshotsDesc);

      emitStatusSyncEvent({
        type: 'DOCUMENT_UPLOADED',
        participationId: participation.participationId,
        step: targetStep,
        evidence: localItem,
        actorRole: 'CIRCLE'
      });
      setUploading(false);

      onShowNotice(
        isViewingAbstrak
          ? isReplacement
            ? `Abstrak berhasil diperbarui ke V${nextVersionNumber} ("${localItem.fileName}"). Risalah Full Version diperbarui ke ${fvResult.snapshot.versionTag}.`
            : `Abstrak "${localItem.fileName}" berhasil disimpan (V1). Risalah Full Version ${fvResult.snapshot.versionTag} terbentuk dengan Abstrak di Halaman 1.`
          : isReplacement
            ? `Dokumen berhasil diganti ke V${nextVersionNumber} ("${localItem.fileName}"). Risalah Full Version diperbarui ke ${fvResult.snapshot.versionTag}.`
            : `Step ${activeStep}: "${localItem.fileName}" berhasil disimpan (V1). Risalah Full Version ${fvResult.snapshot.versionTag} terbentuk.`
      );
      return true;
    } catch (err) {
      setUploading(false);
      setErrorMsg(
        `Terjadi kesalahan saat mengunggah: ${err instanceof Error ? err.message : 'Upload gagal'}. Versi aktif sebelumnya tetap aman.`
      );
      return false;
    }
  };

  const handleUploadInitialDocument = async () => {
    if (judgingLock.locked) {
      setErrorMsg(judgingLock.reason);
      return;
    }
    if (!selectedFile) return;
    const ok = await executeDocumentUpload({
      file: selectedFile,
      documentTypeLabel: isViewingAbstrak
        ? ABSTRAK_DOCUMENT_TYPE_LABEL
        : PRIMARY_DOCUMENT_TYPE_LABEL,
      isReplacement: false,
      nextVersionNumber: 1
    });
    if (ok) {
      setSelectedFile(null);
      if (initialFileInputRef.current) initialFileInputRef.current.value = '';
    }
  };

  const handleConfirmReplacement = async () => {
    if (judgingLock.locked) {
      setPendingReplacement(null);
      setErrorMsg(judgingLock.reason);
      return;
    }
    if (!pendingReplacement) return;
    const { group, file } = pendingReplacement;
    const nextVersionNumber = group.activeVersion.versionNumber + 1;

    setPendingReplacement(null);
    setReplaceTargetGroup(null);
    if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';

    await executeDocumentUpload({
      file,
      documentTypeLabel: group.documentTypeLabel,
      isReplacement: true,
      nextVersionNumber
    });
  };

  const handleSaveAndContinue = async () => {
    if (selectedFile && !primaryGroup) {
      const ok = await executeDocumentUpload({
        file: selectedFile,
        documentTypeLabel: isViewingAbstrak
          ? ABSTRAK_DOCUMENT_TYPE_LABEL
          : PRIMARY_DOCUMENT_TYPE_LABEL,
        isReplacement: false,
        nextVersionNumber: 1
      });
      if (!ok) return;
      setSelectedFile(null);
      if (initialFileInputRef.current) initialFileInputRef.current.value = '';
    }
    if (isViewingAbstrak) {
      onShowNotice(
        abstrakState.isApprovedForFinalization
          ? 'Abstrak telah disetujui. QCC telah selesai.'
          : 'Dokumen Abstrak tersimpan untuk tahap finalisasi QCC.'
      );
      return;
    }
    if (activeStep < 8) {
      handleSelectStep(activeStep + 1);
    } else {
      handleSelectStep(ABSTRAK_STEP_NUMBER);
    }
  };

  const activeEffectiveReviewStatus = getEffectiveDocumentReviewStatus(
    primaryGroup?.activeVersion || null,
    activeConsolidatedStep
  );
  const activeStepHeaderStatus = getReviewStatusMeta(activeEffectiveReviewStatus);

  const renderActiveDocumentCard = (group: DocumentTypeGroup) => {
    const active = group.activeVersion;
    const isAbstrakCard = group.documentTypeKey === ABSTRAK_DOCUMENT_TYPE_KEY;
    const isPpt = isPresentationFile(active.fileName, active.mimeType);
    const effectiveCardReviewStatus = isAbstrakCard
      ? abstrakState.status === 'LULUS_APPROVE'
        ? 'DISETUJUI'
        : abstrakState.status === 'PERLU_REVISI'
          ? 'PERLU_REVISI'
          : 'MENUNGGU_REVIEW'
      : getEffectiveDocumentReviewStatus(active, activeConsolidatedStep);
    const reviewMeta = getReviewStatusMeta(effectiveCardReviewStatus);
    const latestReview = isAbstrakCard
      ? abstrakState.latestRevisionRecord
      : active.associatedReviews.length > 0
        ? active.associatedReviews[active.associatedReviews.length - 1]
        : null;

    return (
      <article
        key={group.documentTypeKey}
        className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 space-y-4 transition-colors hover:border-[#8B3FC7]"
      >
        {/* Card Header: Document Type + Latest Version Tag vs Separate Review Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8E1EF]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-[#241B2B]">{group.documentTypeLabel}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F1EAF8] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B1C75]">
              <span>Versi Terbaru</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-bold">{active.versionTag}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {isAbstrakCard ? (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${abstrakState.badgeClass}`}
              >
                {abstrakState.label}
              </span>
            ) : (
              <>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${reviewMeta.badgeClass}`}
                >
                  {reviewMeta.parentLabel}
                </span>
                {reviewMeta.subLabel && reviewMeta.subBadgeClass && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${reviewMeta.subBadgeClass}`}
                  >
                    {reviewMeta.subLabel}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Main Active File Row */}
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              isPpt ? 'bg-[#FEF6E6] text-[#B87A0B]' : 'bg-[#F1EAF8] text-[#4B1C75]'
            }`}
          >
            {isPpt ? <Presentation className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
          </div>

          <div className="min-w-0 flex-1">
            <h3
              className="text-sm sm:text-[15px] font-bold text-[#241B2B] leading-snug break-words"
              title={active.fileName}
            >
              {active.fileName}
            </h3>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#756B7D] tabular-nums">
              <span className="font-semibold text-[#4B1C75]">{active.fileTypeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{formatFileSize(active.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>Diunggah {formatDateTimeId(active.uploadedAt)}</span>
            </div>
          </div>
        </div>

        {/* Contextual Review Note (only when active version has Perlu Revisi feedback) */}
        {effectiveCardReviewStatus === 'PERLU_REVISI' && latestReview && (
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <MessageSquare className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#B45309]" />
              <div className="min-w-0">
                <span className="font-semibold">{latestReview.reviewerName}:</span>{' '}
                <span className="leading-relaxed">&ldquo;{latestReview.comment}&rdquo;</span>
              </div>
            </div>
            {!isAbstrakCard && (
              <button
                type="button"
                onClick={onNavigateFeedback}
                className="text-[11px] font-bold text-[#B45309] hover:text-[#78350F] underline underline-offset-2 shrink-0 self-start sm:self-center"
              >
                Lihat Review
              </button>
            )}
          </div>
        )}

        {/* Approval Metadata for Approved Abstrak */}
        {isAbstrakCard &&
          abstrakState.status === 'LULUS_APPROVE' &&
          abstrakState.latestApprovalRecord && (
            <div className="rounded-xl border border-[#C6F0D8] bg-[#ECFBF3] px-3.5 py-2.5 text-xs text-[#15803D] flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold">
                  Disetujui oleh {abstrakState.latestApprovalRecord.reviewerName}
                </span>{' '}
                <span className="tabular-nums">
                  · {formatDateTimeId(abstrakState.latestApprovalRecord.timestamp)}
                </span>
                {abstrakState.latestApprovalRecord.comment && (
                  <p className="mt-0.5 text-[#166534]">
                    &ldquo;{abstrakState.latestApprovalRecord.comment}&rdquo;
                  </p>
                )}
              </div>
            </div>
          )}

        {/* Compact Action Row */}
        <div className="pt-2 border-t border-[#F8F5FD] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(active.fileId || active.viewUrl) && (
              <button
                type="button"
                onClick={() => setPreviewItem(active)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-3 py-1.5 text-xs font-semibold text-[#241B2B] transition-colors"
              >
                <Eye className="h-3.5 w-3.5 text-[#4B1C75]" />
                <span>Preview</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setHistoryGroupKey(group.documentTypeKey)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-[#F8F5FD] hover:border-[#8B3FC7] hover:bg-[#F8F5FC] px-3 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors"
            >
              <History className="h-3.5 w-3.5" />
              <span>
                Riwayat Versi
                {group.totalVersions > 1 ? ` (${group.totalVersions})` : ''}
              </span>
            </button>
          </div>

          <button
            type="button"
            disabled={uploading || judgingLock.locked}
            title={judgingLock.locked ? judgingLock.reason : undefined}
            onClick={() => triggerReplaceForGroup(group)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {judgingLock.locked ? <Lock className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
            <span>{judgingLock.locked ? 'Terkunci (Penjurian)' : 'Ganti Dokumen'}</span>
          </button>
        </div>
      </article>
    );
  };

  const renderStepDocumentBody = () => (
    <div className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#F5C6CB] bg-[#FDECEF] px-4 py-3 text-xs text-[#DC4C5A] flex items-start justify-between gap-2 font-medium"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-[#DC4C5A] hover:text-[#9F1239] p-0.5 shrink-0"
            aria-label="Tutup pesan error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loadingList ? (
        <UbeLoadingState
          variant="inline"
          title={
            isViewingAbstrak
              ? 'Memuat dokumen Abstrak...'
              : `Memuat dokumen Step ${currentStepDef.step}...`
          }
          subtitle="Mengambil versi aktif dokumen dari Google Drive"
          className="py-10"
        />
      ) : activeStepGroups.length === 0 ? (
        /* EMPTY STATE: Initial Upload Dropzone */
        <div className="space-y-4">
          {judgingLock.locked ? (
            <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF5F7] p-5 flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#FFE4E6] text-[#BE123C] flex items-center justify-center shrink-0">
                <Lock className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-extrabold text-[#9F1239]">
                  Submit Risalah Dikunci — Masa{' '}
                  {judgingLock.stage === 'PENGANUGERAHAN'
                    ? 'Konvensi & Penghargaan / Awarding'
                    : judgingLock.stage === 'FINAL'
                      ? 'Presentasi Final'
                      : 'Penyisihan'}{' '}
                  (Penjurian)
                </div>
                <p className="text-xs text-[#9F1239]/85 leading-relaxed">
                  {judgingLock.reason}
                </p>
              </div>
            </div>
          ) : (
            <>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleInitialFilePick(e.dataTransfer.files?.[0]);
            }}
            onClick={() => initialFileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
              isDragging
                ? 'border-[#4B1C75] bg-[#F1EAF8]'
                : selectedFile
                  ? 'border-[#16A36A] bg-[#ECFBF3]/60'
                  : 'border-[#DDC9EB] bg-[#F8F5FD] hover:border-[#8B3FC7] hover:bg-[#F8F5FC]'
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
                <div className="text-sm font-bold text-[#241B2B] break-all">
                  {selectedFile.name}
                </div>
                <div className="text-xs text-[#756B7D] tabular-nums">
                  {formatFileSize(selectedFile.size)} · Klik untuk mengganti file
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <div className="h-12 w-12 rounded-full bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center">
                  <CloudUpload className="h-6 w-6" />
                </div>
                <div className="text-sm font-bold text-[#241B2B]">
                  {isViewingAbstrak
                    ? 'Unggah dokumen PDF Abstrak QCC'
                    : `Unggah dokumen PDF untuk Step ${currentStepDef.step}`}
                </div>
                <div className="text-xs text-[#756B7D]">
                  Format <strong>PDF</strong>, maksimal <strong>10 MB</strong>.
                </div>
                <span className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[#4B1C75] bg-white px-4 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Pilih File</span>
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs text-[#756B7D]">
              Dokumen pertama akan disimpan sebagai versi aktif <strong>V1</strong>.
            </span>
            <button
              type="button"
              onClick={() => void handleUploadInitialDocument()}
              disabled={!selectedFile || uploading || judgingLock.locked}
              className="inline-flex items-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-4 py-2 text-xs font-semibold transition-colors disabled:bg-[#E8E1EF] disabled:text-[#756B7D] disabled:cursor-not-allowed"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Mengunggah...</span>
                </>
              ) : (
                <>
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>{isViewingAbstrak ? 'Upload Abstrak' : 'Upload PDF'}</span>
                </>
              )}
            </button>
          </div>
            </>
          )}
        </div>
      ) : (
        /* POPULATED STATE: Single Active File Card per Document Type */
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#241B2B]">
                {isViewingAbstrak
                  ? 'Dokumen Aktif — Abstrak'
                  : `Dokumen Aktif — Step ${currentStepDef.step}`}
              </h3>
              <p className="text-[11px] text-[#756B7D] mt-0.5">
                Menampilkan versi terbaru tiap jenis dokumen. Versi lama tersimpan di Riwayat Versi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadFiles(true)}
              disabled={loadingList}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`h-3 w-3 ${loadingList ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="space-y-3">
            {activeStepGroups.map((group) => renderActiveDocumentCard(group))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="text-[#241B2B] space-y-6">
      {/* Hidden File Inputs */}
      <input
        ref={initialFileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={(e) => handleInitialFilePick(e.target.files?.[0])}
        className="hidden"
      />
      <input
        ref={replaceFileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={(e) => handleReplaceFileSelected(e.target.files?.[0])}
        className="hidden"
      />

      {/* COMPACT INTEGRATED RISALAH FULL VERSION CARD */}
      <RisalahFullVersionPanel
        snapshots={fullVersions}
        loading={loadingFullVersions || loadingList}
        onUpdateCompilationState={handleUpdateFullVersionCompilation}
        onShowNotice={onShowNotice}
        actorRole="CIRCLE"
        actorEmployeeId={participation.leaderEmployeeId}
        actorParticipationId={participation.participationId}
        actorCircleId={participation.circleId}
        externalPreviewRequestCount={fullVersionPreviewReq}
      />

      {/* DESKTOP & TABLET (lg+): 2-Column Sidebar + Active Step Card */}
      <div className="hidden lg:grid lg:grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Step List (Preserved) */}
        <aside className="rounded-2xl border border-[#E8E1EF] bg-white p-4">
          <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-[#E8E1EF]">
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#4B1C75]">
              RISALAH 8-STEP
            </span>
            <span
              title={`${approvedStepsCount} dari 8 Step Lulus Review (${formatProgressPct(approvedProgressPct)})`}
              className="text-[11px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2.5 py-0.5 rounded-full tabular-nums"
            >
              {approvedStepsCount}/8 · {formatProgressPct(approvedProgressPct)}
            </span>
          </div>

          <nav className="space-y-1" aria-label="Risalah 8-Step">
            {EIGHT_STEPS.map((s) => {
              const isActive = s.step === activeStep;
              const groups = stepGroupsByStep.get(s.step) || [];
              const hasDoc = groups.length > 0;
              const primary = groups[0]?.activeVersion || null;
              const stepEffectiveStatus = getEffectiveDocumentReviewStatus(
                primary,
                consolidatedStepByNum.get(s.step)
              );
              const statusLabel = primary
                ? getReviewStatusMeta(stepEffectiveStatus).label
                : 'Belum Submit';

              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => handleSelectStep(s.step)}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? 'bg-[#F1EAF8] text-[#4B1C75]'
                      : 'bg-white hover:bg-[#F8F5FC] text-[#241B2B]'
                  }`}
                >
                  <span
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums transition-colors ${
                      isActive
                        ? 'bg-[#8B3FC7] text-white shadow-2xs'
                        : stepEffectiveStatus === 'PERLU_REVISI'
                          ? 'bg-[#FEF5E7] text-[#B45309] border border-[#FDE68A]'
                          : !hasDoc
                            ? 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                            : stepEffectiveStatus === 'DISETUJUI'
                              ? 'bg-[#E6F8EE] text-[#15803D]'
                              : 'bg-[#F1EAF8] text-[#4B1C75]'
                    }`}
                  >
                    {s.step}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold leading-snug text-[#241B2B] truncate">
                      {s.title}
                    </div>
                    <div className="text-[11px] mt-0.5 flex items-center gap-1.5 text-[#756B7D] truncate">
                      {primary ? (
                        <>
                          <span className="font-semibold text-[#4B1C75] tabular-nums">
                            {primary.versionTag}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`truncate ${
                              stepEffectiveStatus === 'DISETUJUI'
                                ? 'text-[#059669] font-semibold'
                                : stepEffectiveStatus === 'PERLU_REVISI'
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#756B7D]'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </>
                      ) : (
                        <span>Belum Submit</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* FINALISASI QCC — ABSTRAK (Strictly separated from Steps 1..8, NOT Step 9) */}
          <div className="mt-3 pt-3 border-t border-[#E8E1EF]">
            <div className="flex items-center justify-between px-1 pb-2">
              <span className="text-[10.5px] font-bold tracking-wider uppercase text-[#4B1C75]">
                FINALISASI QCC
              </span>
              <span className="text-[10px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-full">
                Wajib
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleSelectStep(ABSTRAK_STEP_NUMBER)}
              className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left border transition-colors ${
                isViewingAbstrak
                  ? 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]'
                  : 'bg-[#FAF8FC] border-[#EFE8F6] hover:bg-[#F8F5FC] text-[#241B2B]'
              }`}
            >
              <span
                className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isViewingAbstrak
                    ? 'bg-[#8B3FC7] text-white shadow-2xs'
                    : abstrakState.status === 'LULUS_APPROVE'
                      ? 'bg-[#E6F8EE] text-[#15803D]'
                      : abstrakState.status === 'PERLU_REVISI'
                        ? 'bg-[#FEF5E7] text-[#B45309] border border-[#FDE68A]'
                        : abstrakState.activeVersion
                          ? 'bg-[#F1EAF8] text-[#4B1C75]'
                          : 'bg-white border border-[#DDC9EB] text-[#756B7D]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold leading-snug text-[#241B2B] truncate">
                  Abstrak
                </div>
                <div className="text-[11px] mt-0.5 flex items-center gap-1.5 text-[#756B7D] truncate">
                  {abstrakState.activeVersion ? (
                    <>
                      <span className="font-semibold text-[#4B1C75] tabular-nums">
                        {abstrakState.activeVersion.versionTag}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`truncate ${
                          abstrakState.status === 'LULUS_APPROVE'
                            ? 'text-[#059669] font-semibold'
                            : abstrakState.status === 'PERLU_REVISI'
                              ? 'text-[#B45309] font-semibold'
                              : 'text-[#4B1C75]'
                        }`}
                      >
                        {abstrakState.label}
                      </span>
                    </>
                  ) : (
                    <span>Belum Diunggah</span>
                  )}
                </div>
              </div>
            </button>
          </div>
        </aside>

        {/* Right Active Step / Abstrak Panel */}
        <section className="rounded-2xl border border-[#E8E1EF] bg-white p-6 sm:p-7 space-y-5 min-w-0">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E8E1EF]">
            <div>
              {isViewingAbstrak ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-wider uppercase text-[#4B1C75]">
                      TAHAP FINALISASI QCC
                    </span>
                    <span className="inline-flex items-center rounded-full bg-[#F1EAF8] px-2 py-0.5 text-[10px] font-bold text-[#4B1C75]">
                      Wajib
                    </span>
                  </div>
                  <h2 className="mt-1 text-2xl font-bold text-[#241B2B] font-heading">
                    Abstrak
                  </h2>
                  <p className="mt-1 text-xs text-[#756B7D] leading-[1.45]">
                    Dokumen wajib untuk finalisasi QCC dalam format PDF, dan otomatis
                    ditempatkan sebagai Halaman 1 pada Risalah Full Version.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleDownloadAbstrakTemplate()}
                    disabled={downloadingTemplate}
                    className="mt-3.5 inline-flex items-center gap-2 rounded-full border border-[#4B1C75] bg-white px-4 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] active:bg-[#F1EAF8] disabled:opacity-60 disabled:cursor-wait transition-colors"
                  >
                    {downloadingTemplate ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        <span>Mengunduh Template...</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>Unduh Template Abstrak</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <div className="text-xs font-bold tracking-wider uppercase text-[#4B1C75]">
                    STEP {currentStepDef.step} DARI 8
                  </div>
                  <h2 className="mt-1 text-2xl font-bold text-[#241B2B] font-heading">
                    {currentStepDef.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#756B7D] leading-[1.45]">
                    {currentStepDef.description}
                  </p>
                </>
              )}
            </div>

            <div className="shrink-0 flex items-center gap-1.5 flex-wrap justify-end">
              {isViewingAbstrak ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${abstrakState.badgeClass}`}
                >
                  {abstrakState.status === 'LULUS_APPROVE' && (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>{abstrakState.label}</span>
                </span>
              ) : (
                <>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${activeStepHeaderStatus.badgeClass}`}
                  >
                    {activeEffectiveReviewStatus === 'DISETUJUI' && (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>{activeStepHeaderStatus.parentLabel}</span>
                  </span>
                  {activeStepHeaderStatus.subLabel && activeStepHeaderStatus.subBadgeClass && (
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold border ${activeStepHeaderStatus.subBadgeClass}`}
                    >
                      {activeStepHeaderStatus.subLabel}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Concise Contextual Awareness Notice (Section 11.1 — shown cleanly when 8/8 Approved or Abstrak selected) */}
          {abstrakState.awarenessNotice && (isViewingAbstrak || approvedStepsCount === 8) && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
                abstrakState.status === 'LULUS_APPROVE'
                  ? 'border-[#C6F0D8] bg-[#ECFBF3] text-[#15803D]'
                  : abstrakState.status === 'PERLU_REVISI'
                    ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                    : 'border-[#DDC9EB] bg-[#F8F5FD] text-[#4B1C75]'
              }`}
            >
              <span>{abstrakState.awarenessNotice}</span>
              {!isViewingAbstrak && !abstrakState.isApprovedForFinalization && (
                <button
                  type="button"
                  onClick={() => handleSelectStep(ABSTRAK_STEP_NUMBER)}
                  className="shrink-0 font-bold underline underline-offset-2 hover:opacity-80"
                >
                  Buka Abstrak
                </button>
              )}
            </div>
          )}

          {renderStepDocumentBody()}

          {!isViewingAbstrak && (
            <StepVideoAttachmentSection
              participationId={participation.participationId}
              stepNumber={activeStep}
              locked={judgingLock.locked}
              actorEmployeeId={participation.leaderEmployeeId}
              actorCircleId={participation.circleId}
              onShowNotice={onShowNotice}
            />
          )}

          {/* Bottom Prev / Save & Continue Navigation */}
          <div className="pt-4 border-t border-[#E8E1EF] flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={!isViewingAbstrak && activeStep <= 1}
              onClick={() => handleSelectStep(isViewingAbstrak ? 8 : activeStep - 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-4 py-2.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{isViewingAbstrak ? 'Kembali ke Step 8' : 'Step Sebelumnya'}</span>
            </button>

            {!isViewingAbstrak && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleSaveAndContinue()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <span>{activeStep < 8 ? 'Simpan dan Lanjutkan' : 'Lanjut ke Abstrak'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      </div>

      {/* MOBILE APP VIEW (< lg): Progres Card + Collapsible 8-Step Accordion */}
      <div className="lg:hidden space-y-3.5">
        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#241B2B]">Progres Risalah</span>
            <span className="text-[11px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2.5 py-0.5 rounded-full tabular-nums">
              {approvedStepsCount}/8 · {formatProgressPct(approvedProgressPct)}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#F1EAF8]">
            <div
              className="h-full rounded-full bg-[#8B3FC7] transition-all"
              style={{ width: `${Math.max(approvedProgressPct, approvedStepsCount > 0 ? 4 : 0)}%` }}
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {EIGHT_STEPS.map((s) => {
            const isActive = s.step === activeStep;
            const groups = stepGroupsByStep.get(s.step) || [];
            const primary = groups[0]?.activeVersion || null;
            const hasDoc = Boolean(primary);
            const mobileEffectiveStatus = getEffectiveDocumentReviewStatus(
              primary,
              consolidatedStepByNum.get(s.step)
            );
            const badgeMeta = getReviewStatusMeta(mobileEffectiveStatus);

            return (
              <div
                key={s.step}
                className={`rounded-2xl border bg-white overflow-hidden transition-colors ${
                  isActive ? 'border-[#DDC9EB]' : 'border-[#E8E1EF]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectStep(s.step)}
                  className="w-full flex items-center justify-between gap-3 p-4 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums transition-colors ${
                        isActive
                          ? 'bg-[#8B3FC7] text-white shadow-2xs'
                          : mobileEffectiveStatus === 'PERLU_REVISI'
                            ? 'bg-[#FEF5E7] text-[#B45309] border border-[#FDE68A]'
                            : !hasDoc
                              ? 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                              : mobileEffectiveStatus === 'DISETUJUI'
                                ? 'bg-[#E6F8EE] text-[#15803D]'
                                : 'bg-[#F1EAF8] text-[#4B1C75]'
                      }`}
                    >
                      {s.step}
                    </span>
                    <div className="min-w-0">
                      <span className="block text-xs sm:text-sm font-bold text-[#241B2B] truncate">
                        {s.title}
                      </span>
                      {primary && (
                        <span className="block text-[11px] text-[#756B7D] tabular-nums">
                          {primary.versionTag} · {formatDateShortId(primary.uploadedAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeMeta.badgeClass}`}
                    >
                      {badgeMeta.label}
                    </span>
                    {isActive ? (
                      <ChevronDown className="h-4 w-4 text-[#4B1C75]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[#756B7D]" />
                    )}
                  </div>
                </button>

                {isActive && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#E8E1EF] space-y-4">
                    <p className="text-xs text-[#756B7D] leading-[1.45]">{s.description}</p>
                    {renderStepDocumentBody()}
                    <StepVideoAttachmentSection
                      participationId={participation.participationId}
                      stepNumber={s.step}
                      locked={judgingLock.locked}
                      actorEmployeeId={participation.leaderEmployeeId}
                      actorCircleId={participation.circleId}
                      onShowNotice={onShowNotice}
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => void handleSaveAndContinue()}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white py-3 px-4 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <span>{activeStep < 8 ? 'Simpan dan Lanjutkan' : 'Lanjut ke Abstrak'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Mobile Finalisasi QCC — Abstrak Accordion Card (Right after Step 8) */}
          <div className="pt-2">
            <div className="flex items-center justify-between px-1 pb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase text-[#4B1C75]">
                FINALISASI QCC
              </span>
              <span className="text-[10px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-full">
                Wajib
              </span>
            </div>

            <div
              className={`rounded-2xl border bg-white overflow-hidden transition-colors ${
                isViewingAbstrak ? 'border-[#DDC9EB]' : 'border-[#E8E1EF]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectStep(ABSTRAK_STEP_NUMBER)}
                className="w-full flex items-center justify-between gap-3 p-4 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isViewingAbstrak
                        ? 'bg-[#8B3FC7] text-white shadow-2xs'
                        : abstrakState.status === 'LULUS_APPROVE'
                          ? 'bg-[#E6F8EE] text-[#15803D]'
                          : abstrakState.status === 'PERLU_REVISI'
                            ? 'bg-[#FEF5E7] text-[#B45309] border border-[#FDE68A]'
                            : abstrakState.activeVersion
                              ? 'bg-[#F1EAF8] text-[#4B1C75]'
                              : 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs sm:text-sm font-bold text-[#241B2B] truncate">
                      Abstrak
                    </span>
                    <span className="block text-[11px] text-[#756B7D] tabular-nums">
                      {abstrakState.activeVersion
                        ? `${abstrakState.activeVersion.versionTag} · ${formatDateShortId(abstrakState.activeVersion.uploadedAt)}`
                        : 'Dokumen wajib untuk finalisasi QCC'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${abstrakState.badgeClass}`}
                  >
                    {abstrakState.label}
                  </span>
                  {isViewingAbstrak ? (
                    <ChevronDown className="h-4 w-4 text-[#4B1C75]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[#756B7D]" />
                  )}
                </div>
              </button>

              {isViewingAbstrak && (
                <div className="px-4 pb-4 pt-2 border-t border-[#E8E1EF] space-y-4">
                  <div className="pb-3.5 border-b border-[#E8E1EF] space-y-3">
                    <p className="text-xs text-[#756B7D] leading-[1.45]">
                      Dokumen wajib untuk finalisasi QCC dalam format PDF, dan otomatis
                      ditempatkan sebagai Halaman 1 pada Risalah Full Version.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleDownloadAbstrakTemplate()}
                      disabled={downloadingTemplate}
                      className="inline-flex items-center gap-2 rounded-full border border-[#4B1C75] bg-white px-4 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] active:bg-[#F1EAF8] disabled:opacity-60 disabled:cursor-wait transition-colors"
                    >
                      {downloadingTemplate ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                          <span>Mengunduh Template...</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5 shrink-0" />
                          <span>Unduh Template Abstrak</span>
                        </>
                      )}
                    </button>
                  </div>
                  {abstrakState.awarenessNotice && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                        abstrakState.status === 'LULUS_APPROVE'
                          ? 'border-[#C6F0D8] bg-[#ECFBF3] text-[#15803D]'
                          : abstrakState.status === 'PERLU_REVISI'
                            ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                            : 'border-[#DDC9EB] bg-[#F8F5FD] text-[#4B1C75]'
                      }`}
                    >
                      {abstrakState.awarenessNotice}
                    </div>
                  )}
                  {renderStepDocumentBody()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Replace Document Confirmation Dialog */}
      {pendingReplacement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="replace-document-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B2B]/60 p-4"
          onClick={() => {
            setPendingReplacement(null);
            setReplaceTargetGroup(null);
            if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E8E1EF] bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
                  <Upload className="h-4 w-4" />
                </div>
                <h3
                  id="replace-document-dialog-title"
                  className="text-base font-bold text-[#241B2B] font-heading"
                >
                  Replace Document?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingReplacement(null);
                  setReplaceTargetGroup(null);
                  if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
                }}
                className="rounded-lg p-1 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E]"
                aria-label="Tutup dialog konfirmasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#756B7D] leading-relaxed">
              You are about to upload a new version of this document. The current version will be
              saved in Version History.
            </p>

            {/* Concise Before -> After Version Summary */}
            <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-[#756B7D]">
                <span>Versi Saat Ini ({pendingReplacement.group.activeVersion.versionTag})</span>
                <span className="font-medium text-[#241B2B] truncate max-w-[210px]">
                  {pendingReplacement.group.activeVersion.fileName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#4B1C75]">
                <span className="font-semibold">
                  Versi Baru (V{pendingReplacement.group.activeVersion.versionNumber + 1})
                </span>
                <span className="font-bold truncate max-w-[210px]">
                  {pendingReplacement.file.name}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingReplacement(null);
                  setReplaceTargetGroup(null);
                  if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
                }}
                className="rounded-xl border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-4 py-2 text-xs font-semibold text-[#4B1C75] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReplacement()}
                className="rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                Replace Document
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Side Drawer */}
      <DocumentVersionHistoryModal
        isOpen={Boolean(activeHistoryGroup)}
        group={activeHistoryGroup}
        stepTitle={
          activeHistoryGroup?.documentTypeKey === ABSTRAK_DOCUMENT_TYPE_KEY
            ? 'Abstrak – Finalisasi QCC'
            : currentStepDef.title
        }
        onClose={() => setHistoryGroupKey(null)}
        onPreviewVersion={(ver) => setPreviewItem(ver)}
      />

      {/* Uploading Overlay (Ube Purple) */}
      {uploading && (
        <UbeLoadingState
          variant="overlay"
          title={
            isViewingAbstrak
              ? 'Mengunggah Dokumen Abstrak...'
              : `Mengunggah Risalah Step ${currentStepDef.step}...`
          }
          subtitle="Menyimpan versi dokumen baru ke Google Drive & Google Sheets AICON 2027"
        />
      )}

      {/* Inline Document Preview Modal */}
      {previewItem && (previewItem.fileId || previewItem.viewUrl) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/65 p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] rounded-2xl bg-white border border-[#E8E1EF] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8E1EF] bg-[#F8F5FC]">
              <div className="text-sm font-bold text-[#241B2B] truncate">
                {previewItem.step === ABSTRAK_STEP_NUMBER
                  ? `Abstrak · ${previewItem.versionTag} · ${previewItem.fileName}`
                  : `Step ${previewItem.step} · ${previewItem.versionTag} · ${previewItem.fileName}`}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {fullVersions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewItem(null);
                      setFullVersionPreviewReq((c) => c + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B1C75] hover:bg-[#3A145C] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    <FileStack className="h-3.5 w-3.5" />
                    <span>Full Version</span>
                  </button>
                )}
                {previewItem.viewUrl && (
                  <a
                    href={previewItem.viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC]"
                  >
                    <span>Tab Baru</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E]"
                  aria-label="Tutup preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {previewItem.fileId ? (
              <iframe
                title={previewItem.fileName}
                src={`https://drive.google.com/file/d/${previewItem.fileId}/preview`}
                className="flex-1 w-full border-0 bg-[#F8F5FC]"
                allow="autoplay"
              />
            ) : previewItem.mimeType.includes('pdf') ||
              previewItem.fileName.toLowerCase().endsWith('.pdf') ? (
              <iframe
                title={previewItem.fileName}
                src={previewItem.viewUrl}
                className="flex-1 w-full border-0 bg-[#F8F5FC]"
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#F8F5FD] space-y-3">
                <Presentation className="h-10 w-10 text-[#4B1C75]" />
                <p className="text-sm font-bold text-[#241B2B]">{previewItem.fileName}</p>
                <p className="text-xs text-[#756B7D] max-w-md">
                  Pratinjau langsung dokumen tidak tersedia di browser. Klik{' '}
                  <strong>Tab Baru</strong> untuk membuka atau mengunduh file.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default RisalahUploadTab;
