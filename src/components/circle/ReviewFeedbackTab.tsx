import React, { useRef, useState } from 'react';
import {
  MessageSquare,
  CheckCircle2,
  Clock,
  ArrowRight,
  Info,
  User,
  CloudUpload,
  Upload,
  Edit3,
  AlertCircle
} from 'lucide-react';
import { CircleParticipation } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import { gasUploadEvidence, isGasBackendConfigured } from '../../services/gasApi';
import { UbeLoadingState } from '../common/UbeLoadingState';

interface ReviewFeedbackTabProps {
  participation: CircleParticipation;
  mockConfig: WorkspaceMockConfig;
  onNavigateRisalah: (stepNumber?: number) => void;
  onShowNotice: (msg: string) => void;
}

type ReviewerFilter = 'ALL' | 'Facilitator QCC' | 'Department Head QCC' | 'Committee QCC';

const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (Google Apps Script limit)

export const ReviewFeedbackTab: React.FC<ReviewFeedbackTabProps> = ({
  participation,
  mockConfig,
  onNavigateRisalah,
  onShowNotice
}) => {
  const revisionInputRef = useRef<HTMLInputElement | null>(null);

  const [roleFilter, setRoleFilter] = useState<ReviewerFilter>('ALL');
  const [showFullHistory, setShowFullHistory] = useState(true);
  const [uploadingRevision, setUploadingRevision] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const feedbacks = mockConfig.reviewFeedbacks;
  const filteredFeedbacks = roleFilter === 'ALL'
    ? feedbacks
    : feedbacks.filter(f => f.reviewerRole === roleFilter);

  const visibleFeedbacks = showFullHistory
    ? filteredFeedbacks
    : filteredFeedbacks.slice(0, 1);

  const handleRevisionFileSelected = async (file: File | undefined | null) => {
    setUploadError(null);
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some(ext => lower.endsWith(ext))) {
      setUploadError('Hanya file PDF (.pdf) atau PowerPoint (.ppt / .pptx) yang diperbolehkan.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUploadError('Ukuran file melebihi batas maksimal 10 MB.');
      return;
    }

    const targetStep =
      filteredFeedbacks.find(f => f.status === 'REVISION_REQUIRED')?.stepNumber || 1;

    if (isGasBackendConfigured()) {
      setUploadingRevision(true);
      const res = await gasUploadEvidence({
        participationId: participation.participationId,
        step: targetStep,
        label: `Revisi Risalah - Step ${targetStep}`,
        file,
        uploadedBy: participation.circleNameSnapshot
      });
      setUploadingRevision(false);
      if (revisionInputRef.current) revisionInputRef.current.value = '';

      if (!res.ok) {
        setUploadError(res.error || 'Gagal mengunggah file revisi ke Google Drive.');
        return;
      }
      onShowNotice(`Revisi "${file.name}" berhasil diunggah ke Google Drive (Step ${targetStep}).`);
      return;
    }

    if (revisionInputRef.current) revisionInputRef.current.value = '';
    onShowNotice(`Revisi "${file.name}" siap diunggah. Hubungkan Google Drive untuk penyimpanan cloud.`);
  };

  return (
    <div className="space-y-5 text-[#211333]">
      {/* Main Unified Review & Feedback Card */}
      <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-7 space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EFEBF5]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-bold text-[#211333] font-heading truncate">
                Review & Feedback
              </h2>
              <p className="mt-0.5 text-xs text-[#746A80]">
                Lihat catatan evaluasi dan umpan balik dari Facilitator, Department Head, dan Committee QCC.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowFullHistory(prev => !prev)}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D8CCE6] bg-white hover:bg-[#F8F2FD] px-4 py-2 text-xs font-semibold text-[#541A83] transition-colors shrink-0 self-start sm:self-center"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{showFullHistory ? 'Tampilkan Terbaru' : 'Lihat Riwayat Lengkap'}</span>
          </button>
        </div>

        {/* Filter by Reviewer: Pills on Desktop, Dropdown on Mobile */}
        <div>
          {/* Desktop Pill Filter */}
          <div className="hidden sm:flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#746A80] mr-1">
              Filter oleh reviewer:
            </span>
            {(
              [
                { key: 'ALL', label: `Semua Reviewer (${feedbacks.length})` },
                { key: 'Facilitator QCC', label: 'Facilitator QCC' },
                { key: 'Department Head QCC', label: 'Department Head QCC' },
                { key: 'Committee QCC', label: 'Committee QCC' }
              ] as { key: ReviewerFilter; label: string }[]
            ).map(tab => {
              const isActive = roleFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRoleFilter(tab.key)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors border ${
                    isActive
                      ? 'bg-[#6A1B9A] border-[#6A1B9A] text-white'
                      : 'bg-white border-[#E8E0EF] text-[#211333] hover:border-[#C8B1E4] hover:bg-[#F8F5FC]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Mobile Dropdown Filter */}
          <div className="sm:hidden">
            <label htmlFor="mobile-reviewer-filter" className="block text-xs font-semibold text-[#746A80] mb-1.5">
              Filter Reviewer
            </label>
            <select
              id="mobile-reviewer-filter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as ReviewerFilter)}
              className="w-full rounded-xl border border-[#E8E0EF] bg-[#FAF8FC] py-2.5 px-3.5 text-xs font-semibold text-[#211333] focus:border-[#7626A8] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Semua Reviewer ({feedbacks.length})</option>
              <option value="Facilitator QCC">Facilitator QCC</option>
              <option value="Department Head QCC">Department Head QCC</option>
              <option value="Committee QCC">Committee QCC</option>
            </select>
          </div>
        </div>

        {/* Review Scope & Privacy Callout (RBAC compliant — NO internal judging scores shown) */}
        <div className="rounded-xl bg-[#F8F2FD] border border-[#E8E0EF] p-3.5 text-xs text-[#541A83] flex items-start gap-2.5">
          <Info className="h-4 w-4 text-[#7626A8] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Cakupan Review:</strong> Tinjau catatan evaluasi, umpan balik, serta status perbaikan pada Risalah. Lakukan perbaikan sesuai masukan dan unggah kembali bila diminta. Skor penjurian dan diskusi internal komite tidak ditampilkan kepada peserta.
          </p>
        </div>

        {/* Feedback Cards List / Empty State */}
        {visibleFeedbacks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D8CCE6] bg-[#FAF8FC] p-10 text-center">
            <Clock className="h-8 w-8 text-[#9B90A8] mx-auto mb-2" />
            <h3 className="text-sm font-bold text-[#211333] font-heading">
              Belum Ada Catatan Review
            </h3>
            <p className="mt-1 text-xs text-[#746A80] max-w-sm mx-auto leading-relaxed">
              {roleFilter === 'ALL'
                ? 'Circle Anda belum memiliki catatan review atau permintaan revisi pada tahap ini.'
                : `Belum ada catatan umpan balik dari ${roleFilter}.`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleFeedbacks.map((item) => {
              const isRevision = item.status === 'REVISION_REQUIRED';
              const isApproved = item.status === 'APPROVED';

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#E8E0EF] bg-white p-4 sm:p-5 space-y-3.5"
                >
                  {/* Top Row: Convention / Step + Date + Status Badge */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#EFEBF5]">
                    <div className="text-xs sm:text-sm font-bold text-[#211333]">
                      <span>{item.relatedStep}</span>
                      <span className="font-normal text-[#746A80]"> – AICON 2027 Annual Convention</span>
                    </div>

                    <div className="flex items-center gap-2.5 text-xs shrink-0">
                      <span className="text-[#746A80]">Tanggal Review: {item.date}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isRevision
                            ? 'bg-[#F2E8FC] text-[#541A83]'
                            : isApproved
                              ? 'bg-[#E6F8EE] text-[#16A36A]'
                              : 'bg-[#F5F2F9] text-[#746A80]'
                        }`}
                      >
                        {isRevision ? 'Revisi' : isApproved ? 'Disetujui' : 'Catatan'}
                      </span>
                    </div>
                  </div>

                  {/* Reviewer Line */}
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <User className="h-3.5 w-3.5 text-[#7626A8]" />
                    <span className="text-[#746A80]">Reviewer:</span>
                    <strong className="text-[#211333]">{item.reviewerName}</strong>
                    <span className="rounded-full bg-[#F2E8FC] text-[#541A83] px-2.5 py-0.5 text-[10.5px] font-semibold">
                      {item.reviewerRole}
                    </span>
                  </div>

                  {/* Quoted Feedback Message */}
                  <div className="rounded-xl bg-[#FAF8FC] border border-[#E8E0EF] p-3.5 sm:p-4 text-xs sm:text-sm font-medium text-[#211333] leading-relaxed">
                    &ldquo;{item.message}&rdquo;
                  </div>

                  {/* Footer: Action Link + Status Perbaikan */}
                  <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigateRisalah(item.stepNumber)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#541A83] hover:text-[#7626A8] underline underline-offset-4 self-start"
                    >
                      <span>Perbaiki di Risalah 8-Step</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#746A80]">Status Perbaikan:</span>
                      {isRevision ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEF] text-[#DC4C5A] px-3 py-1 text-[11px] font-bold">
                          <Edit3 className="h-3 w-3" />
                          <span>Perlu Revisi</span>
                        </span>
                      ) : isApproved ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F8EE] text-[#16A36A] px-3 py-1 text-[11px] font-bold">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Disetujui</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F2F9] text-[#746A80] px-3 py-1 text-[11px] font-semibold">
                          <span>Tercatat</span>
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Unggah Revisi Risalah Dropzone (100% Mockup Match + Functional GAS Upload) */}
        <div className="rounded-2xl border border-dashed border-[#D8CCE6] bg-[#FAF8FC] p-6 sm:p-7 text-center">
          <input
            ref={revisionInputRef}
            type="file"
            accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            onChange={(e) => void handleRevisionFileSelected(e.target.files?.[0])}
            className="hidden"
          />

          <div className="mx-auto h-11 w-11 rounded-full bg-[#EFE5FB] text-[#541A83] flex items-center justify-center mb-2.5">
            <CloudUpload className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-[#211333] font-heading">
            Unggah Revisi Risalah
          </h3>
          <p className="mt-1 text-xs text-[#746A80] max-w-md mx-auto leading-relaxed">
            Unggah hasil perbaikan Risalah 8-Step sesuai masukan reviewer.
            <br />
            Format: <strong>PDF atau PPT/PPTX</strong> (Maksimal <strong>10 MB</strong>).
          </p>

          {uploadError && (
            <div className="mt-3 max-w-md mx-auto rounded-xl border border-[#F5C6CB] bg-[#FDECEF] px-3.5 py-2 text-xs text-[#DC4C5A] flex items-center justify-center gap-1.5 font-medium">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          <div className="mt-4">
            <button
              type="button"
              disabled={uploadingRevision}
              onClick={() => revisionInputRef.current?.click()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#6A1B9A] sm:bg-white sm:border sm:border-[#A34BE0] hover:bg-[#541A83] sm:hover:bg-[#F2E8FC] text-white sm:text-[#541A83] px-6 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Pilih File Revisi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Uploading Revision Overlay (Ube Purple) */}
      {uploadingRevision && (
        <UbeLoadingState
          variant="overlay"
          title="Mengunggah Revisi Risalah..."
          subtitle="Menyimpan dokumen revisi ke Google Drive & Google Sheets AICON 2027"
        />
      )}
    </div>
  );
};

export default ReviewFeedbackTab;
