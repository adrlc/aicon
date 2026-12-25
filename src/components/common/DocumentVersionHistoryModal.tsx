// src/components/common/DocumentVersionHistoryModal.tsx
// Reusable Version History Side Drawer for AICON 2027 Risalah 8-Step documents.
// Respects existing read-only access rules (no delete or overwrite of historical versions).

import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  History,
  MessageSquare,
  Presentation,
  User,
  X
} from 'lucide-react';
import {
  type DocumentTypeGroup,
  type RisalahDocumentVersion,
  formatDateTimeId,
  formatFileSize,
  getReviewStatusMeta,
  getVersionStatusMeta,
  isPresentationFile
} from '../../utils/risalahDocumentVersioning';

interface DocumentVersionHistoryModalProps {
  isOpen: boolean;
  group: DocumentTypeGroup | null;
  stepTitle?: string;
  onClose: () => void;
  onPreviewVersion?: (version: RisalahDocumentVersion) => void;
}

export const DocumentVersionHistoryModal: React.FC<DocumentVersionHistoryModalProps> = ({
  isOpen,
  group,
  stepTitle,
  onClose,
  onPreviewVersion
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !group) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-history-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-[#241B2B]/55 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="relative flex h-full w-full max-w-xl flex-col bg-white border-l border-[#E8E1EF] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E8E1EF] bg-[#F8F5FD] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
              <History className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h3
                id="version-history-drawer-title"
                className="text-base font-bold text-[#241B2B] font-heading"
              >
                Riwayat Versi
              </h3>
              <p className="mt-0.5 text-xs text-[#756B7D] truncate">
                {group.step === 0 ? 'Finalisasi QCC' : `Step ${group.step}`}
                {stepTitle ? ` · ${stepTitle}` : ''} · {group.documentTypeLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors shrink-0"
            aria-label="Tutup Riwayat Versi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-header Summary */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E8E1EF] bg-white px-5 py-2.5 sm:px-6 text-xs text-[#756B7D]">
          <span>
            Total <strong className="text-[#241B2B] tabular-nums">{group.totalVersions}</strong>{' '}
            versi tersimpan · Diurutkan dari terbaru
          </span>
          <span className="font-semibold text-[#4B1C75] tabular-nums">
            Aktif: {group.activeVersion.versionTag}
          </span>
        </div>

        {/* Version List (Sorted Newest First) */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-3">
          {group.versions.map((ver) => {
            const isActive = ver.versionStatus === 'ACTIVE';
            const isPpt = isPresentationFile(ver.fileName, ver.mimeType);
            const verStatusMeta = getVersionStatusMeta(ver.versionStatus);
            const revStatusMeta = getReviewStatusMeta(ver.reviewStatus);
            const latestReview =
              ver.associatedReviews.length > 0
                ? ver.associatedReviews[ver.associatedReviews.length - 1]
                : null;

            return (
              <article
                key={ver.id}
                className={`rounded-xl border p-4 transition-colors ${
                  isActive
                    ? 'border-[#DDC9EB] bg-[#F8F5FD]'
                    : 'border-[#E8E1EF] bg-white'
                }`}
              >
                {/* Top row: Version Number + Version Status + Review Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E8E1EF]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex h-6 min-w-[32px] items-center justify-center rounded-md px-2 text-xs font-bold tabular-nums ${
                        isActive
                          ? 'bg-[#8B3FC7] text-white'
                          : 'bg-[#F8F5FD] text-[#756B7D]'
                      }`}
                    >
                      {ver.versionTag}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${verStatusMeta.badgeClass}`}
                    >
                      {isActive && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                      <span>{verStatusMeta.label}</span>
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${revStatusMeta.badgeClass}`}
                  >
                    {revStatusMeta.label}
                  </span>
                </div>

                {/* File Name & Metadata */}
                <div className="mt-3 flex items-start gap-3 min-w-0">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isPpt
                        ? 'bg-[#FEF6E6] text-[#B87A0B]'
                        : 'bg-[#F1EAF8] text-[#4B1C75]'
                    }`}
                  >
                    {isPpt ? (
                      <Presentation className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className="text-xs sm:text-sm font-bold text-[#241B2B] break-words leading-snug"
                      title={ver.fileName}
                    >
                      {ver.fileName}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#756B7D] tabular-nums">
                      <span className="font-semibold text-[#4B1C75]">{ver.fileTypeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatFileSize(ver.sizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>{formatDateTimeId(ver.uploadedAt)}</span>
                      </span>
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#756B7D]">
                      <User className="h-3 w-3 text-[#756B7D]" />
                      <span>Diunggah oleh {ver.uploadedBy}</span>
                    </div>
                  </div>
                </div>

                {/* Associated Review Record (Audit Trail for this specific version) */}
                {latestReview && (
                  <div className="mt-3 rounded-lg border border-[#E8E1EF] bg-[#F8F5FD] px-3 py-2 text-[11px] text-[#756B7D]">
                    <div className="flex items-center justify-between gap-2 font-semibold text-[#4B1C75]">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="h-3 w-3 shrink-0" />
                        <span>
                          {latestReview.reviewerName} ({latestReview.reviewerRole})
                        </span>
                      </span>
                      {latestReview.timestamp && (
                        <span className="font-normal text-[#756B7D] tabular-nums">
                          {formatDateTimeId(latestReview.timestamp)}
                        </span>
                      )}
                    </div>
                    {latestReview.comment && (
                      <p className="mt-1 leading-relaxed text-[#756B7D]">
                        &ldquo;{latestReview.comment}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {/* Read-only Actions */}
                <div className="mt-3 pt-2.5 border-t border-[#F8F5FD] flex flex-wrap items-center justify-end gap-2">
                  {onPreviewVersion && (ver.fileId || ver.viewUrl) && (
                    <button
                      type="button"
                      onClick={() => onPreviewVersion(ver)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-3 py-1.5 text-xs font-semibold text-[#241B2B] transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#4B1C75]" />
                      <span>Preview</span>
                    </button>
                  )}
                  {ver.viewUrl && (
                    <a
                      href={ver.viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={ver.fileId ? undefined : ver.fileName}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1EAF8] hover:bg-[#DDC9EB] px-3 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors"
                    >
                      <span>{ver.fileId ? 'Buka Drive' : 'Unduh'}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] bg-[#F8F5FD] px-5 py-3.5 sm:px-6">
          <p className="text-[11px] text-[#756B7D]">
            Seluruh versi sebelumnya tersimpan permanen untuk jejak audit.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] px-4 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors shrink-0"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

export default DocumentVersionHistoryModal;
