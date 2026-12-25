// src/components/circle/RisalahFullVersionPreviewModal.tsx
// Clean Interactive Document Preview Modal for Risalah Full Version snapshots.
// Works seamlessly for partial (1/8..7/8) and complete (8/8) snapshots strictly in Step 1 -> Step 8 order.

import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Presentation,
  X
} from 'lucide-react';
import type {
  CompiledFullVersionArtifact,
  FullVersionStepSnapshot,
  RisalahFullVersionRecord
} from '../../types/risalahFullVersion';
import { formatDateTimeId, formatFileSize, isPresentationFile } from '../../utils/risalahDocumentVersioning';

interface RisalahFullVersionPreviewModalProps {
  isOpen: boolean;
  snapshot: RisalahFullVersionRecord | null;
  artifact: CompiledFullVersionArtifact | null;
  onClose: () => void;
  onDownloadArtifact: (artifact: CompiledFullVersionArtifact) => void;
}

export const RisalahFullVersionPreviewModal: React.FC<RisalahFullVersionPreviewModalProps> = ({
  isOpen,
  snapshot,
  artifact,
  onClose,
  onDownloadArtifact
}) => {
  const canRenderUnifiedPdf = Boolean(artifact && artifact.format === 'PDF' && artifact.blobUrl);

  const availableDocs = useMemo(() => {
    if (!snapshot) return [];
    const list: FullVersionStepSnapshot[] = [];
    if (snapshot.abstractDoc?.available) {
      list.push(snapshot.abstractDoc);
    }
    snapshot.steps.forEach((s) => {
      if (s.available) list.push(s);
    });
    return list;
  }, [snapshot]);

  const firstAvailableStep = availableDocs[0]?.step ?? 1;

  const [viewMode, setViewMode] = useState<'UNIFIED' | 'BY_STEP'>(
    canRenderUnifiedPdf ? 'UNIFIED' : 'BY_STEP'
  );
  const [selectedStepNum, setSelectedStepNum] = useState<number>(firstAvailableStep);

  useEffect(() => {
    if (!isOpen) return;
    setViewMode(canRenderUnifiedPdf ? 'UNIFIED' : 'BY_STEP');
    setSelectedStepNum(firstAvailableStep);
  }, [isOpen, snapshot?.fullVersionId, canRenderUnifiedPdf, firstAvailableStep]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !snapshot) return null;

  const activeStepSnap: FullVersionStepSnapshot | undefined =
    selectedStepNum === 0
      ? snapshot.abstractDoc || undefined
      : snapshot.steps.find((s) => s.step === selectedStepNum);
  const activeStepBlob = artifact?.perStepBlobs?.[selectedStepNum];
  const activeDocLabel =
    selectedStepNum === 0 ? 'Abstrak (Halaman 1)' : `Step ${selectedStepNum}`;

  const renderStepPreviewPane = () => {
    if (!activeStepSnap || !activeStepSnap.available) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#F8F5FD] space-y-2">
          <div className="h-12 w-12 rounded-2xl bg-[#F1EAF8] text-[#756B7D] flex items-center justify-center">
            <FileText className="h-5 w-5" />
          </div>
          <p className="text-sm font-bold text-[#241B2B]">
            {activeDocLabel} Belum Tersedia
          </p>
          <p className="text-xs text-[#756B7D] max-w-md">
            Pada versi {snapshot.versionTag}, dokumen {activeDocLabel} berstatus Belum Diunggah.
          </p>
        </div>
      );
    }

    const isPpt = isPresentationFile(activeStepSnap.fileName, activeStepSnap.mimeType);

    if (activeStepSnap.fileId) {
      return (
        <iframe
          title={`${activeDocLabel} ${activeStepSnap.stepVersionTag}`}
          src={`https://drive.google.com/file/d/${activeStepSnap.fileId}/preview`}
          className="flex-1 w-full border-0 bg-[#F8F5FC]"
          allow="autoplay"
        />
      );
    }

    if (activeStepBlob && activeStepBlob.isPdf && activeStepBlob.blobUrl) {
      return (
        <iframe
          title={`${activeDocLabel} ${activeStepSnap.stepVersionTag}`}
          src={activeStepBlob.blobUrl}
          className="flex-1 w-full border-0 bg-[#F8F5FC]"
        />
      );
    }

    if (!isPpt && activeStepSnap.viewUrl) {
      return (
        <iframe
          title={`${activeDocLabel} ${activeStepSnap.stepVersionTag}`}
          src={activeStepSnap.viewUrl}
          className="flex-1 w-full border-0 bg-[#F8F5FC]"
        />
      );
    }

    const downloadUrl = activeStepBlob?.blobUrl || activeStepSnap.viewUrl;
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#F8F5FD] space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-[#FEF6E6] text-[#B87A0B] flex items-center justify-center border border-[#FDE68A]">
          <Presentation className="h-7 w-7" />
        </div>
        <div className="space-y-1 max-w-md">
          <p className="text-sm font-bold text-[#241B2B]">
            {activeStepSnap.step === 0
              ? `Abstrak (${activeStepSnap.stepVersionTag})`
              : `Step ${activeStepSnap.step} · ${activeStepSnap.stepTitle} (${activeStepSnap.stepVersionTag})`}
          </p>
          <p className="text-xs text-[#756B7D] leading-relaxed">
            Dokumen presentasi ({activeStepSnap.fileTypeLabel} ·{' '}
            {formatFileSize(activeStepSnap.sizeBytes)}) telah disertakan utuh di dalam paket{' '}
            {snapshot.versionTag}. Unduh untuk membuka slide secara langsung.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {downloadUrl && (
            <a
              href={downloadUrl}
              download={activeStepSnap.fileName}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] px-4 py-2 text-xs font-semibold text-[#4B1C75] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{activeStepSnap.step === 0 ? 'Unduh Abstrak' : `Unduh Step ${activeStepSnap.step}`}</span>
            </a>
          )}
          {artifact && (
            <button
              type="button"
              onClick={() => onDownloadArtifact(artifact)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Unduh Paket {snapshot.versionTag}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="full-version-preview-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/65 p-3 sm:p-5 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[88vh] rounded-2xl bg-white border border-[#E8E1EF] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 border-b border-[#E8E1EF] bg-[#F8F5FD]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center justify-center rounded-lg bg-[#4B1C75] px-2.5 py-1 text-xs font-bold text-white tabular-nums shrink-0">
              {snapshot.versionTag}
            </span>
            <div className="min-w-0">
              <h3
                id="full-version-preview-title"
                className="text-sm font-bold text-[#241B2B] font-heading truncate"
              >
                Preview Risalah Full Version
              </h3>
              <p className="text-[11px] text-[#756B7D] truncate tabular-nums">
                {snapshot.abstractDoc?.available ? `Abstrak ${snapshot.abstractDoc.stepVersionTag} (Hal. 1) · ` : ''}
                {snapshot.uploadedStepsCount}/8 Step Tersedia · {formatDateTimeId(snapshot.createdAt)}
                {artifact?.pageCount ? ` · ${artifact.pageCount} halaman` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {canRenderUnifiedPdf && (
              <div className="inline-flex rounded-lg border border-[#DDC9EB] bg-white p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setViewMode('UNIFIED')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                    viewMode === 'UNIFIED'
                      ? 'bg-[#4B1C75] text-white'
                      : 'text-[#4B1C75] hover:bg-[#F8F5FC]'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span>PDF Gabungan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('BY_STEP')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                    viewMode === 'BY_STEP'
                      ? 'bg-[#4B1C75] text-white'
                      : 'text-[#4B1C75] hover:bg-[#F8F5FC]'
                  }`}
                >
                  <FileText className="h-3 w-3" />
                  <span>Navigasi Step</span>
                </button>
              </div>
            )}

            {canRenderUnifiedPdf && artifact?.blobUrl && (
              <a
                href={artifact.blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] px-3 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors"
              >
                <span>Tab Baru</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            {artifact && (
              <button
                type="button"
                onClick={() => onDownloadArtifact(artifact)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#EFE7F7] hover:text-[#32114E] transition-colors"
              aria-label="Tutup preview Risalah Full Version"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {viewMode === 'UNIFIED' && canRenderUnifiedPdf && artifact ? (
          <iframe
            title={`Risalah Full Version ${snapshot.versionTag}`}
            src={artifact.blobUrl}
            className="flex-1 w-full border-0 bg-[#F8F5FC]"
          />
        ) : (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            {/* Reader Rail: Abstrak (Page 1, if uploaded) -> Step 1..8 */}
            <aside className="w-full md:w-68 shrink-0 border-b md:border-b-0 md:border-r border-[#E8E1EF] bg-[#FAF8FC] overflow-y-auto max-h-44 md:max-h-none">
              <div className="p-2 space-y-1">
                {snapshot.abstractDoc?.available && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedStepNum(0)}
                      className={`w-full text-left rounded-xl px-3 py-2.5 transition-colors border ${
                        selectedStepNum === 0
                          ? 'bg-[#F1EAF8] border-[#C9B3DF] text-[#32114E]'
                          : 'bg-white border-transparent hover:border-[#E8E1EF] hover:bg-[#F8F5FD] text-[#241B2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">Abstrak · Hal. 1</span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#15803D] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          <span>{snapshot.abstractDoc.stepVersionTag}</span>
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] opacity-80 truncate">
                        {snapshot.abstractDoc.fileName}
                      </p>
                    </button>
                    <div className="my-1 border-t border-[#E8E1EF]" />
                  </>
                )}

                {snapshot.steps.map((st) => {
                  const isSelected = st.step === selectedStepNum;
                  return (
                    <button
                      key={st.step}
                      type="button"
                      disabled={!st.available}
                      onClick={() => setSelectedStepNum(st.step)}
                      className={`w-full text-left rounded-xl px-3 py-2.5 transition-colors border ${
                        !st.available
                          ? 'bg-[#FAF8FC] border-transparent text-[#A49BAD] cursor-not-allowed'
                          : isSelected
                            ? 'bg-[#F1EAF8] border-[#C9B3DF] text-[#32114E]'
                            : 'bg-white border-transparent hover:border-[#E8E1EF] hover:bg-[#F8F5FD] text-[#241B2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold tabular-nums">Step {st.step}</span>
                        {st.available ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#4B1C75] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            <span>{st.stepVersionTag}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium">Belum Submit</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] opacity-80 truncate">{st.stepTitle}</p>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Viewer Pane */}
            <div className="flex-1 min-w-0 flex flex-col bg-[#F8F5FC]">
              {activeStepSnap && activeStepSnap.available && (
                <div className="px-4 py-2 border-b border-[#E8E1EF] bg-white flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate">
                    <span className="font-bold text-[#241B2B]">
                      {activeStepSnap.step === 0
                        ? 'Abstrak – Halaman 1 (Finalisasi QCC)'
                        : `Step ${activeStepSnap.step} – ${activeStepSnap.stepTitle}`}
                    </span>
                    <span className="ml-2 font-semibold text-[#4B1C75] tabular-nums">
                      ({activeStepSnap.stepVersionTag})
                    </span>
                  </div>
                  {activeStepSnap.viewUrl && (
                    <a
                      href={activeStepSnap.viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={activeStepSnap.fileId ? undefined : activeStepSnap.fileName}
                      className="inline-flex items-center gap-1 text-[#4B1C75] hover:text-[#8B3FC7] font-semibold shrink-0"
                    >
                      <span>{activeStepSnap.fileId ? 'Buka Drive' : 'Unduh'}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
              {renderStepPreviewPane()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RisalahFullVersionPreviewModal;
