// src/components/circle/RisalahFullVersionPanel.tsx
// AICON 2027 — Circle Workspace — Risalah 8-Step — Compact Risalah Full Version Card.
// - Single unified card directly integrated into Risalah 8-Step (preserved layout & design tokens).
// - Preview opens the integrated continuous Step 1 -> Step 8 Full Version view directly from
//   each Step's original source document without compiling or merging PDFs.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Eye,
  FileStack,
  History,
  Loader2,
  ShieldAlert
} from 'lucide-react';
import type { RisalahFullVersionRecord } from '../../types/risalahFullVersion';
import type { GasEvidenceFile, GasStepVideoFile } from '../../services/gasApi';
import { formatDateTimeId } from '../../utils/risalahDocumentVersioning';
import { RisalahFullVersionPreviewModal } from './RisalahFullVersionPreviewModal';

interface RisalahFullVersionPanelProps {
  snapshots: RisalahFullVersionRecord[];
  loading: boolean;
  onUpdateCompilationState?: (params: {
    fullVersionId: string;
    compilationStatus: RisalahFullVersionRecord['compilationStatus'];
    compiledFormat: RisalahFullVersionRecord['compiledFormat'];
    compiledFileName?: string;
    compiledAt?: string;
    compiledPageCount?: number | null;
    compilationError?: string;
    compilationNote?: string;
  }) => Promise<void>;
  onShowNotice: (msg: string) => void;
  /** Read-only RBAC mode (e.g. Facilitator / Committee Workspace) */
  readOnly?: boolean;
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  actorParticipationId?: string;
  actorCircleId?: string;
  actorPicUnit?: string;
  actorCommitteeScope?: 'UNIT' | 'HC';
  circlePicUnit?: string;
  authorizedParticipationIds?: string[];
  evidenceFilesFallback?: Array<GasEvidenceFile | Record<string, unknown>>;
  stepVideosFallback?: GasStepVideoFile[];
  isDevelopmentPreview?: boolean;
  accessDeniedMessage?: string | null;
  /** Optional: kept for prop compatibility */
  hideCompiledSuccessBadge?: boolean;
  /** Optional counter incremented by individual Step Preview modals to open Full Version directly */
  externalPreviewRequestCount?: number;
}

export const RisalahFullVersionPanel: React.FC<RisalahFullVersionPanelProps> = ({
  snapshots,
  loading,
  readOnly = false,
  actorRole,
  actorEmployeeId,
  actorParticipationId,
  actorCircleId,
  actorPicUnit,
  actorCommitteeScope,
  circlePicUnit,
  authorizedParticipationIds,
  evidenceFilesFallback,
  stepVideosFallback,
  isDevelopmentPreview = false,
  accessDeniedMessage = null,
  externalPreviewRequestCount = 0
}) => {
  const latestSnapshot = snapshots[0] || null;
  const previousSnapshot = snapshots.length >= 2 ? snapshots[1] : null;

  const [viewingPrevious, setViewingPrevious] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const lastHandledExternalReqRef = useRef<number>(externalPreviewRequestCount);

  const latestId = latestSnapshot?.fullVersionId || null;
  useEffect(() => {
    setViewingPrevious(false);
  }, [latestId]);

  const activeSnapshot = useMemo(() => {
    if (!latestSnapshot) return null;
    if (viewingPrevious && previousSnapshot) return previousSnapshot;
    return latestSnapshot;
  }, [latestSnapshot, previousSnapshot, viewingPrevious]);

  const isViewingLatest = Boolean(
    activeSnapshot && latestSnapshot && activeSnapshot.fullVersionId === latestSnapshot.fullVersionId
  );

  const hasAnySnapshotDoc = Boolean(
    activeSnapshot &&
      (activeSnapshot.uploadedStepsCount > 0 || Boolean(activeSnapshot.abstractDoc?.available))
  );

  // Allow individual Step Preview modals in the same workspace to open Full Version directly
  useEffect(() => {
    if (externalPreviewRequestCount > lastHandledExternalReqRef.current) {
      lastHandledExternalReqRef.current = externalPreviewRequestCount;
      if (!accessDeniedMessage && hasAnySnapshotDoc) {
        setViewingPrevious(false);
        setPreviewOpen(true);
      }
    }
  }, [externalPreviewRequestCount, accessDeniedMessage, hasAnySnapshotDoc]);

  const handlePreview = () => {
    if (!activeSnapshot || !hasAnySnapshotDoc) return;
    setPreviewOpen(true);
  };

  if (accessDeniedMessage) {
    return (
      <section
        aria-label="Risalah Full Version"
        className="rounded-2xl border border-[#F7C6C6] bg-[#FDECEC] px-5 py-4 sm:px-6 flex items-center gap-3.5 text-xs text-[#991B1B]"
      >
        <ShieldAlert className="h-5 w-5 text-[#B91C1C] shrink-0" />
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#7F1D1D] font-heading">
            Akses Risalah Full Version Dibatasi
          </h2>
          <p className="mt-0.5 leading-relaxed">{accessDeniedMessage}</p>
        </div>
      </section>
    );
  }

  if (loading && !activeSnapshot) {
    return (
      <section
        aria-label="Risalah Full Version"
        className="rounded-2xl border border-[#E8E1EF] bg-white px-5 py-4 flex items-center gap-3"
      >
        <Loader2 className="h-4 w-4 animate-spin text-[#8B3FC7] shrink-0" />
        <span className="text-xs sm:text-sm font-medium text-[#756B7D]">
          Memuat Risalah Full Version...
        </span>
      </section>
    );
  }

  if (!activeSnapshot) {
    return (
      <section
        aria-label="Risalah Full Version"
        className="rounded-2xl border border-[#E8E1EF] bg-white px-5 py-4 sm:px-6 flex items-center gap-4"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] text-[#4B1C75]">
          <FileStack className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#241B2B] font-heading">
            Risalah Full Version
          </h2>
          <p className="mt-0.5 text-xs text-[#756B7D] leading-relaxed">
            {readOnly
              ? 'Belum ada Risalah Full Version untuk Circle ini. Versi pertama akan terbentuk secara otomatis setelah Circle Leader mengunggah dokumen pada salah satu Step.'
              : 'Belum ada Risalah Full Version. Versi pertama akan terbentuk setelah peserta mengunggah dokumen pada salah satu Step di bawah ini.'}
          </p>
        </div>
      </section>
    );
  }

  const completenessPct = Math.round((activeSnapshot.uploadedStepsCount / 8) * 100);
  const canPreview = hasAnySnapshotDoc;

  return (
    <section
      aria-label="Risalah Full Version"
      className="rounded-2xl border border-[#E8E1EF] bg-white overflow-hidden shadow-2xs"
    >
      {/* Main Unified Full Version Card Body */}
      <div className="p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          {/* Left: Prominent Version Number + Core Metadata */}
          <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
            <div className="flex flex-col items-center justify-center rounded-2xl bg-[#4B1C75] text-white px-4 py-3 min-w-[82px] shrink-0">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#E9DDF3]">
                Full Ver.
              </span>
              <span className="text-2xl font-extrabold font-heading tracking-tight tabular-nums leading-tight">
                {activeSnapshot.versionTag}
              </span>
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-[#241B2B] font-heading leading-tight">
                  Risalah Full Version
                </h2>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                    isViewingLatest
                      ? 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]'
                      : 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]'
                  }`}
                >
                  {isViewingLatest ? 'Terbaru' : 'Versi Sebelumnya'}
                </span>
              </div>

              <div className="max-w-md space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#4B1C75] tabular-nums">
                    {activeSnapshot.uploadedStepsCount}/8 Step Tersedia
                    {activeSnapshot.abstractDoc?.available && (
                      <span className="ml-1.5 font-semibold text-[#15803D]">
                        · Abstrak {activeSnapshot.abstractDoc.stepVersionTag} (Hal. 1)
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-[#756B7D] tabular-nums">
                    {completenessPct}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#F1EAF8] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#8B3FC7] transition-all duration-300"
                    style={{
                      width: `${Math.max(completenessPct, activeSnapshot.uploadedStepsCount > 0 ? 6 : 0)}%`
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#756B7D]">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-[#8B3FC7] shrink-0" />
                  <span>Pembaruan terakhir: {formatDateTimeId(activeSnapshot.createdAt)}</span>
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-[#DDC9EB]">
                  •
                </span>
                <span className="text-[#756B7D]">
                  {activeSnapshot.triggeringStep === 0 ? (
                    <>
                      Terakhir diperbarui melalui Abstrak (
                      <span className="font-semibold text-[#4B1C75] tabular-nums">
                        {activeSnapshot.triggeringStepVersionTag}
                      </span>
                      )
                    </>
                  ) : (
                    <>
                      Terakhir diperbarui melalui Step {activeSnapshot.triggeringStep} –{' '}
                      {activeSnapshot.triggeringStepTitle} (
                      <span className="font-semibold text-[#4B1C75] tabular-nums">
                        {activeSnapshot.triggeringStepVersionTag}
                      </span>
                      )
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Action (Integrated Preview Full Version) */}
          <div className="flex items-center gap-2.5 shrink-0 pt-1 md:pt-0">
            <button
              type="button"
              disabled={!canPreview}
              onClick={handlePreview}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] disabled:bg-[#E8E1EF] disabled:text-[#756B7D] disabled:cursor-not-allowed px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
            >
              <Eye className="h-4 w-4" />
              <span>Preview Full Version</span>
            </button>
          </div>
        </div>
      </div>

      {/* Compact Single Previous Version Footer */}
      {previousSnapshot && latestSnapshot && (
        <div className="px-4 py-3 sm:px-6 border-t border-[#F1ECF6] bg-[#FAF8FC] flex flex-wrap items-center justify-between gap-2 text-xs">
          {isViewingLatest ? (
            <>
              <div className="flex items-center gap-2 text-[#756B7D] min-w-0">
                <History className="h-3.5 w-3.5 text-[#8B3FC7] shrink-0" />
                <span className="truncate">
                  Riwayat sebelumnya:{' '}
                  <strong className="text-[#241B2B] tabular-nums">
                    {previousSnapshot.versionTag}
                  </strong>{' '}
                  ·{' '}
                  <span className="tabular-nums">
                    {formatDateTimeId(previousSnapshot.createdAt)}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingPrevious(true)}
                className="inline-flex items-center gap-1.5 font-semibold text-[#4B1C75] hover:text-[#8B3FC7] transition-colors shrink-0"
              >
                <span>Lihat Versi Sebelumnya</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-[#4B1C75] min-w-0">
                <History className="h-3.5 w-3.5 text-[#8B3FC7] shrink-0" />
                <span className="truncate">
                  Menampilkan arsip{' '}
                  <strong className="tabular-nums">{previousSnapshot.versionTag}</strong> (snapshot
                  sebelum <strong className="tabular-nums">{latestSnapshot.versionTag}</strong>)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingPrevious(false)}
                className="inline-flex items-center gap-1.5 font-semibold text-[#4B1C75] hover:text-[#8B3FC7] transition-colors shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke {latestSnapshot.versionTag} (Terbaru)</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Interactive Continuous Full Version Preview Modal (Step 1 -> Step 8) */}
      <RisalahFullVersionPreviewModal
        isOpen={previewOpen}
        snapshot={activeSnapshot}
        readOnly={readOnly}
        actorRole={actorRole}
        actorEmployeeId={actorEmployeeId}
        actorParticipationId={actorParticipationId}
        actorCircleId={actorCircleId}
        actorPicUnit={actorPicUnit}
        actorCommitteeScope={actorCommitteeScope}
        circlePicUnit={circlePicUnit}
        authorizedParticipationIds={authorizedParticipationIds}
        evidenceFilesFallback={evidenceFilesFallback}
        stepVideosFallback={stepVideosFallback}
        isDevelopmentPreview={isDevelopmentPreview}
        onClose={() => setPreviewOpen(false)}
      />
    </section>
  );
};

export default RisalahFullVersionPanel;
