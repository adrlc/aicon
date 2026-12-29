import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  ExternalLink,
  Info,
  Loader2,
  Play,
  Trash2,
  Upload,
  Video,
  X
} from 'lucide-react';
import {
  gasDeleteStepVideo,
  gasListStepVideos,
  gasUploadStepVideo,
  isGasBackendConfigured
} from '../../services/gasApi';

export interface StepVideoAttachment {
  step: number;
  sourceType: 'UPLOAD';
  fileId?: string;
  fileName: string;
  fileSizeBytes?: number;
  mimeType?: string;
  url: string;
  embedUrl?: string;
  storageLabel: string;
  uploadedAt: string;
}

interface StepVideoAttachmentSectionProps {
  participationId: string;
  stepNumber: number;
  locked?: boolean;
  readOnly?: boolean;
  onShowNotice?: (msg: string) => void;
}

const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm'];

function storageKeyFor(participationId: string): string {
  return `aicon_step_videos_v1:${participationId || 'local'}`;
}

export function loadStepVideoMap(
  participationId: string
): Record<number, StepVideoAttachment> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKeyFor(participationId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StepVideoAttachment>;
    const out: Record<number, StepVideoAttachment> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Number(k);
      if (Number.isFinite(n) && v && v.url) {
        out[n] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function removeCachedStepVideo(participationId: string, stepNumber: number): void {
  if (typeof window === 'undefined') return;
  try {
    const map = loadStepVideoMap(participationId);
    if (map[stepNumber]) {
      delete map[stepNumber];
      window.localStorage.setItem(storageKeyFor(participationId), JSON.stringify(map));
    }
  } catch {
    // Ignore storage errors
  }
}

function saveStepVideoMap(
  participationId: string,
  map: Record<number, StepVideoAttachment>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKeyFor(participationId), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function buildDrivePreviewUrl(fileId?: string, viewUrl?: string): string | undefined {
  if (fileId) return `https://drive.google.com/file/d/${fileId}/preview`;
  if (viewUrl) {
    const m =
      viewUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
      viewUrl.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/i);
    if (m?.[1]) return `https://drive.google.com/file/d/${m[1]}/preview`;
  }
  return undefined;
}

export const StepVideoAttachmentSection: React.FC<StepVideoAttachmentSectionProps> = ({
  participationId,
  stepNumber,
  locked = false,
  readOnly = false,
  onShowNotice
}) => {
  const [videoMap, setVideoMap] = useState<Record<number, StepVideoAttachment>>(() =>
    loadStepVideoMap(participationId)
  );
  const currentVideo = videoMap[stepNumber] || null;

  const [isExpanded, setIsExpanded] = useState<boolean>(Boolean(currentVideo));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [deleting, setDeleting] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [localBlobUrls, setLocalBlobUrls] = useState<Record<number, string>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  // Sync videos from Google Drive (if Apps Script backend has been deployed with video endpoints)
  useEffect(() => {
    let cancelled = false;
    const localMap = loadStepVideoMap(participationId);
    setVideoMap(localMap);

    if (!isGasBackendConfigured() || !participationId) return;

    void (async () => {
      const res = await gasListStepVideos(participationId);
      if (cancelled || !res.ok || !res.data?.videos) return;
      const cloudMap: Record<number, StepVideoAttachment> = {};
      for (const v of res.data.videos) {
        const s = Number(v.step || 0);
        if (s < 1 || s > 8) continue;
        cloudMap[s] = {
          step: s,
          sourceType: 'UPLOAD',
          fileId: v.fileId,
          fileName: v.fileName,
          fileSizeBytes: Number(v.sizeBytes || 0) || undefined,
          mimeType: v.mimeType,
          url: v.viewUrl,
          embedUrl: buildDrivePreviewUrl(v.fileId, v.viewUrl),
          storageLabel: 'Tersimpan di Google Drive',
          uploadedAt: v.uploadedAt
            ? new Date(v.uploadedAt).toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric'
              })
            : '-'
        };
      }
      setVideoMap(cloudMap);
      saveStepVideoMap(participationId, cloudMap);
    })();

    return () => {
      cancelled = true;
    };
  }, [participationId]);

  useEffect(() => {
    const vid = videoMap[stepNumber] || null;
    setIsExpanded(Boolean(vid));
    setErrorMsg(null);
  }, [stepNumber, videoMap]);

  const handleToggleCheckbox = () => {
    if (readOnly || locked) return;
    const next = !isExpanded;
    setIsExpanded(next);
    setErrorMsg(null);
    if (next) {
      window.setTimeout(() => {
        drawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const persistAttachment = (attachment: StepVideoAttachment | null) => {
    const nextMap = { ...videoMap };
    if (attachment) {
      nextMap[stepNumber] = attachment;
    } else {
      delete nextMap[stepNumber];
    }
    setVideoMap(nextMap);
    saveStepVideoMap(participationId, nextMap);
  };

  const handleVideoFilePick = async (file?: File | null) => {
    if (!file) return;
    setErrorMsg(null);

    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
    const validMime = file.type.startsWith('video/');
    if (!validExt && !validMime) {
      setErrorMsg('Hanya file video (.mp4, .mov, .webm) yang diperbolehkan.');
      return;
    }

    setUploading(true);
    setUploadProgress(5);
    try {
      const localPreviewUrl = URL.createObjectURL(file);

      if (isGasBackendConfigured() && participationId) {
        const res = await gasUploadStepVideo({
          participationId,
          step: stepNumber,
          file,
          uploadedBy: 'circle',
          onProgress: pct => setUploadProgress(pct)
        });

        if (res.ok && res.data) {
          setLocalBlobUrls(prev => ({ ...prev, [stepNumber]: localPreviewUrl }));
          persistAttachment({
            step: stepNumber,
            sourceType: 'UPLOAD',
            fileId: res.data.fileId,
            fileName: res.data.fileName,
            fileSizeBytes: Number(res.data.sizeBytes || file.size),
            mimeType: res.data.mimeType || file.type || 'video/mp4',
            url: res.data.viewUrl,
            embedUrl: buildDrivePreviewUrl(res.data.fileId, res.data.viewUrl),
            storageLabel: 'Tersimpan di Google Drive',
            uploadedAt: new Date().toLocaleDateString('id-ID', {
              day: '2-digit',
              month: 'short',
              year: 'numeric'
            })
          });
          onShowNotice?.(
            `Video "${res.data.fileName}" berhasil diunggah ke Google Drive Circle (Video/).`
          );
          return;
        }

        // Jika Apps Script belum di-redeploy (Unknown action), beri tahu dengan jelas & simpan pratinjau lokal
        if (String(res.error || '').toLowerCase().includes('unknown action')) {
          setLocalBlobUrls(prev => ({ ...prev, [stepNumber]: localPreviewUrl }));
          persistAttachment({
            step: stepNumber,
            sourceType: 'UPLOAD',
            fileName: file.name,
            fileSizeBytes: file.size,
            mimeType: file.type || 'video/mp4',
            url: localPreviewUrl,
            storageLabel: 'Pratinjau lokal (redeploy Code.gs untuk sync Drive)',
            uploadedAt: new Date().toLocaleDateString('id-ID', {
              day: '2-digit',
              month: 'short',
              year: 'numeric'
            })
          });
          onShowNotice?.(
            `Video "${file.name}" tersimpan di pratinjau lokal. Redeploy Apps Script (Code.gs) agar masuk ke Google Drive.`
          );
          return;
        }

        URL.revokeObjectURL(localPreviewUrl);
        setErrorMsg(res.error || 'Gagal mengunggah video ke Google Drive.');
        return;
      }

      // Mode lokal tanpa backend
      setLocalBlobUrls(prev => ({ ...prev, [stepNumber]: localPreviewUrl }));
      persistAttachment({
        step: stepNumber,
        sourceType: 'UPLOAD',
        fileName: file.name,
        fileSizeBytes: file.size,
        mimeType: file.type || 'video/mp4',
        url: localPreviewUrl,
        storageLabel: 'Tersimpan lokal (mode preview)',
        uploadedAt: new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        })
      });
      onShowNotice?.(
        `Video pendukung "${file.name}" berhasil ditambahkan ke Step ${stepNumber}.`
      );
    } catch {
      setErrorMsg('Gagal mengunggah file video. Silakan coba lagi.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveVideo = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      if (isGasBackendConfigured() && participationId && currentVideo?.fileId) {
        await gasDeleteStepVideo({
          participationId,
          step: stepNumber,
          actorId: 'circle',
          actorName: 'Circle'
        });
      }
      setLocalBlobUrls(prev => {
        const next = { ...prev };
        if (next[stepNumber]) {
          URL.revokeObjectURL(next[stepNumber]);
          delete next[stepNumber];
        }
        return next;
      });
      persistAttachment(null);
      onShowNotice?.(
        currentVideo?.fileId
          ? `Video pendukung Step ${stepNumber} berhasil dihapus dari Google Drive.`
          : `Video pendukung Step ${stepNumber} telah dihapus.`
      );
    } finally {
      setDeleting(false);
    }
  };

  const playableLocalUrl = localBlobUrls[stepNumber] || '';
  const isBlobUrl = currentVideo?.url?.startsWith('blob:');
  const videoTagSrc = playableLocalUrl || (isBlobUrl ? currentVideo?.url : '');
  const iframeEmbedSrc = !videoTagSrc ? currentVideo?.embedUrl : undefined;

  return (
    <div className="pt-2">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
        onChange={e => void handleVideoFilePick(e.target.files?.[0])}
        className="hidden"
      />

      {/* Toggle Checkbox Question Row */}
      <button
        type="button"
        onClick={handleToggleCheckbox}
        disabled={readOnly || locked}
        aria-expanded={isExpanded}
        className={`w-full text-left flex items-center justify-between gap-3 px-4 py-3.5 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-65 ${
          isExpanded
            ? 'rounded-t-2xl border-[1.5px] border-[#8B3FC7] bg-[#F5EEFC]'
            : 'rounded-2xl border border-[#E8E1EF] bg-[#FAF8FC] hover:border-[#C5A4DD] hover:bg-[#F5EEFC]/60'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`h-5 w-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
              isExpanded
                ? 'border-[#8B3FC7] bg-[#8B3FC7] text-white'
                : 'border-[#8B3FC7] bg-white'
            }`}
          >
            {isExpanded && <Check className="h-3.5 w-3.5 stroke-[3]" />}
          </span>
          <div className="min-w-0">
            <div
              className={`text-xs sm:text-[13px] font-bold ${
                isExpanded ? 'text-[#4B1C75]' : 'text-[#241B2B]'
              }`}
            >
              {isExpanded
                ? `Ya, saya ingin menambahkan video pendukung untuk Step ${stepNumber}`
                : `Apakah Anda ingin menambahkan video pendukung untuk Step ${stepNumber}?`}
            </div>
            <div className="text-[11px] text-[#756B7D] mt-0.5 leading-snug">
              {isExpanded
                ? 'Video disimpan di Google Drive Circle (Video/) & otomatis dihapus jika Facilitator meminta revisi.'
                : 'Centang jika ya — form unggah video akan terbuka di bawah.'}
            </div>
          </div>
        </div>
        <span className="rounded-full border border-[#DDC9EB] bg-white px-2.5 py-0.5 text-[10.5px] font-bold text-[#4B1C75] shrink-0 whitespace-nowrap">
          {currentVideo ? 'Ada Video' : isExpanded ? 'Opsional · Aktif' : 'Opsional'}
        </span>
      </button>

      {/* Expandable Drawer Below Checkbox */}
      {isExpanded && (
        <div
          ref={drawerRef}
          className="rounded-b-2xl border-[1.5px] border-t-0 border-[#8B3FC7] bg-white p-4 space-y-3.5"
        >
          {errorMsg && (
            <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 text-xs text-[#DC4C5A] font-medium">
              {errorMsg}
            </div>
          )}

          {/* Upload File Area (matches PDF upload dropzone style) */}
          <div
            onClick={() => {
              if (!uploading && !locked && !readOnly) {
                fileInputRef.current?.click();
              }
            }}
            className={`rounded-2xl border-2 border-dashed border-[#C5A4DD] hover:border-[#8B3FC7] bg-[#F8F5FD]/40 hover:bg-[#F8F5FD] p-6 sm:p-8 text-center transition-colors ${
              uploading || locked || readOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <div className="flex flex-col items-center gap-2.5">
              <div className="h-12 w-12 rounded-full bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center">
                {uploading ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <CloudUpload className="h-6 w-6" />
                )}
              </div>
              <div className="text-sm font-bold text-[#241B2B]">
                {uploading
                  ? `Mengunggah video ke Google Drive... ${uploadProgress}%`
                  : `Unggah video pendukung untuk Step ${stepNumber}`}
              </div>
              <div className="text-xs text-[#756B7D]">
                Format <strong>MP4 / MOV / WEBM</strong> (tanpa batas ukuran).
              </div>
              {uploading ? (
                <div className="w-full max-w-xs h-2 rounded-full bg-[#E8E1EF] overflow-hidden mt-1">
                  <div
                    className="h-full bg-[#8B3FC7] transition-all duration-200"
                    style={{ width: `${Math.max(5, uploadProgress)}%` }}
                  />
                </div>
              ) : (
                <span className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[#4B1C75] bg-white px-4 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Pilih File Video</span>
                </span>
              )}
            </div>
          </div>

          {/* Attached Video Card */}
          {currentVideo && (
            <div className="rounded-xl border border-[#E8E1EF] bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setPlayerOpen(true)}
                  className="h-14 w-24 rounded-lg bg-gradient-to-br from-[#32114E] to-[#6B2BA6] flex items-center justify-center shrink-0 hover:opacity-95 transition-opacity cursor-pointer"
                  aria-label="Putar Video"
                >
                  <span className="h-7 w-7 rounded-full bg-white/95 text-[#4B1C75] flex items-center justify-center">
                    <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                  </span>
                </button>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-bold text-[#241B2B] truncate">
                    {currentVideo.fileName}
                  </div>
                  <div className="text-[11px] text-[#756B7D] mt-0.5 flex items-center gap-1.5 flex-wrap">
                    {currentVideo.fileSizeBytes && (
                      <span>{formatFileSize(currentVideo.fileSizeBytes)} ·</span>
                    )}
                    <span>{currentVideo.uploadedAt}</span>
                  </div>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#E6F8EE] px-2 py-0.5 text-[10px] font-bold text-[#16A36A]">
                    <Check className="h-2.5 w-2.5" />
                    <span>{currentVideo.storageLabel}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPlayerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B1C75] hover:bg-[#3A145D] text-white px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>Putar Video</span>
                </button>
                {!readOnly && !locked && (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleRemoveVideo()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#FECDD3] bg-[#FDECEF] hover:bg-[#FBD5DC] disabled:opacity-60 text-[#DC4C5A] px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                    title="Hapus Video"
                  >
                    {deleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Subtle Info Note */}
          <div className="rounded-lg bg-[#F1EAF8] px-3 py-2 text-[11px] text-[#4B1C75] flex items-start gap-2">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span className="leading-snug">
              Video bersifat opsional dan tidak memengaruhi persentase progres 8-Step. Jika Facilitator meminta <strong>Perlu Revisi</strong> pada Step ini, video akan <strong>otomatis terhapus dari Google Drive</strong> untuk menghemat penyimpanan.
            </span>
          </div>
        </div>
      )}

      {/* In-App Video Player Modal */}
      {playerOpen && currentVideo && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B2B]/65 p-4"
          onClick={() => setPlayerOpen(false)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[#E8E1EF] bg-white shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#E8E1EF] px-5 py-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <Video className="h-4.5 w-4.5 text-[#4B1C75] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#241B2B] truncate">
                    Video Pendukung — Step {stepNumber}
                  </div>
                  <div className="text-[11px] text-[#756B7D] truncate">
                    {currentVideo.fileName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPlayerOpen(false)}
                className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] cursor-pointer"
                aria-label="Tutup Pemutar Video"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-[#1A1025] aspect-video w-full flex items-center justify-center">
              {videoTagSrc ? (
                <video
                  src={videoTagSrc}
                  controls
                  autoPlay
                  className="h-full w-full object-contain"
                />
              ) : iframeEmbedSrc ? (
                <iframe
                  title={`Video Step ${stepNumber}`}
                  src={iframeEmbedSrc}
                  allow="autoplay; encrypted-media; fullscreen"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <div className="text-center text-white/85 px-6 space-y-3">
                  <p className="text-sm font-semibold">
                    Pratinjau video tidak tersedia di browser.
                  </p>
                  <a
                    href={currentVideo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2 text-xs font-bold text-white"
                  >
                    <span>Buka Video di Tab Baru</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StepVideoAttachmentSection;
