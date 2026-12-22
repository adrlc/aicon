// src/components/common/StepReviewHistoryModal.tsx
// Reusable Review History Side Drawer for AICON 2027 Consolidated Review & Feedback.
// Preserves all historical review records chronologically (read-only audit trail) and
// clearly distinguishes historical event statuses from the Step's current aggregate status.

import React, { useEffect } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  MessageSquare,
  User,
  X
} from 'lucide-react';
import {
  type ConsolidatedStepReview,
  formatDateTimeId,
  getReviewStatusMeta
} from '../../utils/risalahDocumentVersioning';

interface StepReviewHistoryModalProps {
  isOpen: boolean;
  stepReview: ConsolidatedStepReview | null;
  onClose: () => void;
}

export const StepReviewHistoryModal: React.FC<StepReviewHistoryModalProps> = ({
  isOpen,
  stepReview,
  onClose
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !stepReview) return null;

  const currentStatusMeta = getReviewStatusMeta(stepReview.aggregateStatus);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-history-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-[#241B2B]/55 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="relative flex h-full w-full max-w-xl flex-col bg-white border-l border-[#E8E1EF] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E8E1EF] bg-[#F8F5FD] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
              <History className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="review-history-drawer-title"
                className="text-base font-bold text-[#241B2B] font-heading"
              >
                Riwayat Review
              </h3>
              <p className="mt-0.5 text-xs text-[#756B7D] truncate">
                Step {stepReview.step} · {stepReview.stepTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors shrink-0"
            aria-label="Tutup Riwayat Review"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Authoritative Current Aggregate Status Bar (distinct from historical events below) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E1EF] bg-white px-5 py-3 sm:px-6 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[#756B7D]">Status Saat Ini:</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${currentStatusMeta.badgeClass}`}
            >
              {stepReview.aggregateStatus === 'DISETUJUI' && <CheckCircle2 className="h-3 w-3" />}
              {stepReview.aggregateStatus === 'PERLU_REVISI' && <AlertCircle className="h-3 w-3" />}
              {stepReview.aggregateStatus === 'MENUNGGU_REVIEW' && <Clock className="h-3 w-3" />}
              <span>{currentStatusMeta.label}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#756B7D] tabular-nums">
            <span>
              <strong className="text-[#241B2B]">{stepReview.allReviews.length}</strong> catatan
            </span>
            {stepReview.activeVersion && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#4B1C75]">
                  Dokumen Aktif {stepReview.activeVersion.versionTag}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Chronological Historical Review Records */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-3">
          {stepReview.allReviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DDC9EB] bg-[#F8F5FD] px-6 py-10 text-center">
              <MessageSquare className="h-7 w-7 text-[#756B7D] mx-auto mb-2.5" />
              <h4 className="text-sm font-bold text-[#241B2B]">Belum Ada Riwayat Review</h4>
              <p className="mt-1 text-xs text-[#756B7D] max-w-xs mx-auto leading-relaxed">
                {stepReview.hasUploadedDocument
                  ? `Dokumen ${stepReview.activeVersion?.versionTag || ''} sudah diunggah dan menunggu evaluasi reviewer.`
                  : `Belum ada dokumen diunggah atau catatan evaluasi pada Step ${stepReview.step}.`}
              </p>
            </div>
          ) : (
            <>
              <div className="text-[11px] font-medium text-[#756B7D]">
                Riwayat historis diurutkan dari terbaru. Status pada setiap catatan mencerminkan
                keputusan pada saat review dilakukan.
              </div>

              {stepReview.allReviews.map((item) => {
                const isRevisionEvent = item.historicalStatus === 'PERLU_REVISI';
                const isApprovedEvent = item.historicalStatus === 'DISETUJUI';
                const isUnresolved = item.resolutionStatus === 'UNRESOLVED';
                const isResolved = item.resolutionStatus === 'RESOLVED';

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border p-4 space-y-2.5 ${
                      isUnresolved
                        ? 'border-[#F5D0A9] bg-[#FFFDF8]'
                        : 'border-[#E8E1EF] bg-white'
                    }`}
                  >
                    {/* Event Meta Row: Historical Status + Associated Version + Resolution Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E8E1EF]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            isRevisionEvent
                              ? 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]'
                              : isApprovedEvent
                                ? 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]'
                                : 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]'
                          }`}
                        >
                          {isRevisionEvent && <AlertCircle className="h-3 w-3 shrink-0" />}
                          {isApprovedEvent && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                          <span>
                            {isRevisionEvent
                              ? 'Riwayat: Belum Approve • Revisi'
                              : isApprovedEvent
                                ? 'Riwayat: Approved'
                                : 'Riwayat: Catatan'}
                          </span>
                        </span>

                        {item.associatedVersionTag && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#F1EAF8] px-2 py-0.5 text-[11px] font-semibold text-[#4B1C75] tabular-nums">
                            <FileText className="h-3 w-3" />
                            <span>{item.associatedVersionTag}</span>
                          </span>
                        )}
                      </div>

                      {isRevisionEvent && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            isUnresolved
                              ? 'bg-[#FDECEF] text-[#BE123C]'
                              : 'bg-[#E6F8EE] text-[#15803D]'
                          }`}
                        >
                          {isUnresolved ? (
                            <>
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>Belum Terselesaikan</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span>Terselesaikan</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    {/* Reviewer & Timestamp */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <User className="h-3.5 w-3.5 text-[#4B1C75] shrink-0" />
                        <span className="font-semibold text-[#241B2B]">{item.reviewerName}</span>
                        <span className="text-[#756B7D]">· {item.reviewerRole}</span>
                      </div>

                      <span className="inline-flex items-center gap-1 text-[11px] text-[#756B7D] tabular-nums shrink-0">
                        <Clock className="h-3 w-3" />
                        <span>{formatDateTimeId(item.timestamp)}</span>
                      </span>
                    </div>

                    {/* Comment Body */}
                    {item.comment && (
                      <p className="rounded-lg bg-[#F8F5FD] border border-[#E8E1EF] px-3 py-2.5 text-xs text-[#241B2B] leading-relaxed">
                        &ldquo;{item.comment}&rdquo;
                      </p>
                    )}

                    {/* Resolution Audit Note (only when explicitly resolved by a later review approval) */}
                    {isResolved && item.resolvedBy && (
                      <div className="text-[11px] text-[#15803D] flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Diselesaikan oleh <strong>{item.resolvedBy}</strong>
                          {item.resolvedOnVersionTag ? ` pada ${item.resolvedOnVersionTag}` : ''}
                          {item.resolvedAt ? ` · ${formatDateTimeId(item.resolvedAt)}` : ''}
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] bg-[#F8F5FD] px-5 py-3.5 sm:px-6">
          <p className="text-[11px] text-[#756B7D]">
            Seluruh riwayat review tersimpan permanen sebagai jejak audit.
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

export default StepReviewHistoryModal;
