import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CloudUpload,
  ExternalLink,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  Video,
  X
} from 'lucide-react';
import {
  gasDeleteStepVideo,
  gasListStepVideos,
  gasUploadStepVideo,
  isGasBackendConfigured,
  type GasStepVideoFile
} from '../../services/gasApi';
import { subscribeStatusSync } from '../../services/realtimeStatusSync';

export interface StepVideoAttachment {
  step: number;
  sourceType: 'UPLOAD';
  fileId?: string;
  fileName: string;
  description?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  url: string;
  embedUrl?: string;
  storageLabel: string;
  uploadedAt: string;
}

export interface ReadOnlyStepVideoItem {
  step: number;
  fileId?: string;
  fileName: string;
  description?: string;
  watchUrl: string;
  embedUrl?: string;
  isGoogleDrive: boolean;
  uploadedAt?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  accessDenied?: boolean;
  loadError?: string;
}

export const STEP_VIDEOS_UPDATED_EVENT = 'aicon:step-videos-updated';

function emitStepVideosUpdated(participationId: string): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(
      new CustomEvent(STEP_VIDEOS_UPDATED_EVENT, {
        detail: { participationId: participationId || 'local' }
      })
    );
  } catch {
    // Ignore event dispatch errors in restricted environments
  }
}

interface StepVideoAttachmentSectionProps {
  participationId: string;
  stepNumber: number;
  locked?: boolean;
  readOnly?: boolean;
  actorEmployeeId?: string;
  actorCircleId?: string;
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
      if (Number.isFinite(n) && n >= 1 && n <= 8 && v && v.url) {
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
    emitStepVideosUpdated(participationId);
  } catch {
    // Ignore storage errors
  }
}

export function invalidateStepVideoCache(participationId: string, stepNumber?: number): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof stepNumber === 'number' && Number.isInteger(stepNumber) && stepNumber >= 1 && stepNumber <= 8) {
      removeCachedStepVideo(participationId, stepNumber);
      return;
    }
    window.localStorage.removeItem(storageKeyFor(participationId));
    emitStepVideosUpdated(participationId);
  } catch {
    // Ignore storage errors
  }
}

function saveStepVideoMap(
  participationId: string,
  map: Record<number, StepVideoAttachment>,
  emitEvent = true
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = storageKeyFor(participationId);
    const serialized = JSON.stringify(map);
    const prev = window.localStorage.getItem(key);
    window.localStorage.setItem(key, serialized);
    if (emitEvent && prev !== serialized) {
      emitStepVideosUpdated(participationId);
    }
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

function formatUploadedAtId(raw?: string): string {
  if (!raw) return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function sanitizeSafePlayerUrl(raw?: string): string | undefined {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  if (/^(https?:\/\/|blob:)/i.test(trimmed)) return trimmed;
  return undefined;
}

export function buildDrivePreviewUrl(fileId?: string, viewUrl?: string): string | undefined {
  const cleanId = String(fileId || '').trim();
  if (cleanId && /^[a-zA-Z0-9_-]{10,}$/.test(cleanId)) {
    return `https://drive.google.com/file/d/${cleanId}/preview`;
  }
  const cleanUrl = String(viewUrl || '').trim();
  if (cleanUrl) {
    const m =
      cleanUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
      cleanUrl.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/i) ||
      cleanUrl.match(/drive\.google\.com\/uc\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i);
    if (m?.[1]) return `https://drive.google.com/file/d/${m[1]}/preview`;
  }
  return undefined;
}

function buildDriveWatchUrl(fileId?: string, viewUrl?: string): string | undefined {
  const safeView = sanitizeSafePlayerUrl(viewUrl);
  if (safeView && !safeView.startsWith('blob:')) {
    if (/export=download/i.test(safeView)) {
      const m = safeView.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
      if (m?.[1]) return `https://drive.google.com/file/d/${m[1]}/view`;
    }
    return safeView;
  }
  const cleanId = String(fileId || '').trim();
  if (cleanId && /^[a-zA-Z0-9_-]{10,}$/.test(cleanId)) {
    return `https://drive.google.com/file/d/${cleanId}/view`;
  }
  return safeView;
}

/**
 * Reconciles Circle-scoped local step video cache against authoritative cloud video list.
 * Deduplicates to the latest uploaded video per Step 1..8 and avoids redundant event loops.
 */
export function syncStepVideoCacheFromCloud(
  participationId: string,
  cloudVideos: GasStepVideoFile[]
): Record<number, StepVideoAttachment> {
  const latestByStep: Record<number, { ts: number; order: number; attachment: StepVideoAttachment }> =
    {};

  (cloudVideos || []).forEach((v, idx) => {
    const s = Number(v.step || 0);
    if (!Number.isInteger(s) || s < 1 || s > 8) return;
    const resolvedFileId = String(v.driveFileId || v.fileId || '').trim();
    const resolvedUrl = buildDriveWatchUrl(resolvedFileId, v.driveViewUrl || v.viewUrl) || '';
    if (!resolvedUrl) return;
    const ts = v.uploadedAt ? Date.parse(v.uploadedAt) || 0 : 0;
    const existing = latestByStep[s];
    if (existing && (ts < existing.ts || (ts === existing.ts && idx < existing.order))) {
      return;
    }
    const rawDesc = typeof v.description === 'string' ? v.description.trim() : '';
    latestByStep[s] = {
      ts,
      order: idx,
      attachment: {
        step: s,
        sourceType: 'UPLOAD',
        fileId: resolvedFileId || undefined,
        fileName: v.fileName || `Video Step ${s}`,
        ...(rawDesc ? { description: rawDesc } : {}),
        fileSizeBytes: Number(v.sizeBytes || 0) || undefined,
        mimeType: v.mimeType,
        url: resolvedUrl,
        embedUrl: buildDrivePreviewUrl(resolvedFileId, resolvedUrl),
        storageLabel: 'Tersimpan di Google Drive Circle',
        uploadedAt: formatUploadedAtId(v.uploadedAt)
      }
    };
  });

  const cloudMap: Record<number, StepVideoAttachment> = {};
  for (const [k, entry] of Object.entries(latestByStep)) {
    cloudMap[Number(k)] = entry.attachment;
  }

  if (participationId) {
    saveStepVideoMap(participationId, cloudMap, true);
  }
  return cloudMap;
}

export interface StepVideoPlayerModalProps {
  isOpen: boolean;
  stepNumber: number;
  fileName: string;
  description?: string;
  watchUrl?: string;
  embedUrl?: string;
  fileId?: string;
  localBlobUrl?: string;
  onClose: () => void;
}

/**
 * Shared Circle-compatible in-app video player modal used across all 4 workspaces
 * (Circle, Facilitator, Business Unit Committee, Central Committee HC) for both
 * Individual Step Preview and Risalah Full Version Preview.
 * - Uses native <video controls> for local blob: URLs and Google Drive /preview iframe for Drive files.
 * - Never forces browser file download (never uses export=download).
 */
export const StepVideoPlayerModal: React.FC<StepVideoPlayerModalProps> = ({
  isOpen,
  stepNumber,
  fileName,
  description,
  watchUrl,
  embedUrl,
  fileId,
  localBlobUrl,
  onClose
}) => {
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const safeLocalBlob = sanitizeSafePlayerUrl(localBlobUrl);
  const safeWatchUrl = buildDriveWatchUrl(fileId, watchUrl);
  const isBlobWatch = Boolean(safeWatchUrl && safeWatchUrl.startsWith('blob:'));
  const videoTagSrc = safeLocalBlob || (isBlobWatch ? safeWatchUrl : undefined);
  const iframeEmbedSrc = !videoTagSrc
    ? sanitizeSafePlayerUrl(embedUrl) || buildDrivePreviewUrl(fileId, safeWatchUrl)
    : undefined;
  const externalDriveHref =
    safeWatchUrl && !safeWatchUrl.startsWith('blob:') ? safeWatchUrl : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pemutar Video Pendukung Step ${stepNumber}`}
      data-testid="step-video-player-modal"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#241B2B]/70 backdrop-blur-[1px] p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[#E8E1EF] bg-white shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#E8E1EF] bg-[#F8F5FD] px-4 sm:px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Video className="h-4 w-4 text-[#4B1C75] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[#241B2B] truncate">
                Video Pendukung — Step {stepNumber}
              </div>
              <div className="text-[11px] text-[#756B7D] truncate" title={fileName}>
                {fileName}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {externalDriveHref && (
              <a
                href={externalDriveHref}
                target="_blank"
                rel="noopener noreferrer"
                data-video-external-link={`STEP_${stepNumber}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] px-2.5 py-1.5 text-[11px] font-semibold text-[#4B1C75] transition-colors"
              >
                <span>Buka di Google Drive</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#EFE7F7] hover:text-[#241B2B] cursor-pointer"
              aria-label="Tutup Pemutar Video"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="bg-[#1A1025] aspect-video w-full flex items-center justify-center">
          {videoTagSrc ? (
            <video
              src={videoTagSrc}
              controls
              autoPlay
              data-testid="step-video-html5-player"
              className="h-full w-full object-contain"
            />
          ) : iframeEmbedSrc ? (
            <iframe
              title={`Video Pendukung Step ${stepNumber}`}
              src={iframeEmbedSrc}
              data-testid="step-video-drive-iframe"
              allow="autoplay; encrypted-media; fullscreen"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : (
            <div className="text-center text-white/85 px-6 space-y-3">
              <p className="text-sm font-semibold">
                Pratinjau video langsung tidak tersedia di browser.
              </p>
              {externalDriveHref && (
                <a
                  href={externalDriveHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2 text-xs font-bold text-white"
                >
                  <span>Tonton Video di Google Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </div>

        {description && (
          <div className="border-t border-[#E8E1EF] bg-white px-4 sm:px-5 py-2.5 text-xs text-[#5E4B73]">
            {description}
          </div>
        )}
      </div>
    </div>
  );
};

export interface StepSupportingVideoReadOnlyCardProps {
  stepNumber: number;
  video?: ReadOnlyStepVideoItem | null;
  loading?: boolean;
  accessDenied?: boolean;
  accessDeniedMessage?: string;
  loadError?: string | null;
  onRetry?: () => void;
  compact?: boolean;
}

/**
 * Pure Read-Only Supporting Video Card for non-Circle workspaces
 * (Facilitator Workspace, Business Unit Committee Dev Preview, Central Committee HC Dev Preview).
 * - Renders ONLY preview/playback controls (ZERO file inputs, upload, replace, or delete controls).
 * - Isolated error handling so failed video metadata/playback never disrupts Step PDF or other Steps.
 */
export const StepSupportingVideoReadOnlyCard: React.FC<StepSupportingVideoReadOnlyCardProps> = ({
  stepNumber,
  video,
  loading = false,
  accessDenied = false,
  accessDeniedMessage,
  loadError = null,
  onRetry,
  compact = false
}) => {
  const [playerOpen, setPlayerOpen] = useState(false);

  if (accessDenied || video?.accessDenied) {
    return (
      <div
        data-step-video-access-denied={stepNumber}
        className="rounded-xl border border-[#F3C6C6] bg-[#FDF4F4] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#991B1B]"
      >
        <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-bold text-[#7F1D1D]">Video Pendukung – Step {stepNumber}</p>
          <p className="mt-0.5">
            {accessDeniedMessage ||
              'Akses ke video pendukung Step ini tidak tersedia untuk akun Anda.'}
          </p>
        </div>
      </div>
    );
  }

  const effectiveError = loadError || video?.loadError || null;
  if (effectiveError && !video) {
    return (
      <div
        data-step-video-error={stepNumber}
        className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]"
      >
        <div className="flex items-start gap-2 min-w-0">
          <AlertCircle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-bold">Video Pendukung – Step {stepNumber}: </span>
            <span>{effectiveError}</span>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B] bg-white hover:bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] transition-colors shrink-0"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        )}
      </div>
    );
  }

  if (loading && !video) {
    return (
      <div
        data-step-video-loading={stepNumber}
        className="rounded-xl border border-[#E8E1EF] bg-[#FAF8FC] px-3.5 py-2.5 flex items-center gap-2 text-[11px] text-[#756B7D]"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B3FC7] shrink-0" aria-hidden="true" />
        <span>Memeriksa video pendukung Step {stepNumber}...</span>
      </div>
    );
  }

  if (!video) return null;

  const safeWatchUrl = buildDriveWatchUrl(video.fileId, video.watchUrl);
  const safeEmbedUrl =
    sanitizeSafePlayerUrl(video.embedUrl) || buildDrivePreviewUrl(video.fileId, safeWatchUrl);
  const hasPlayableSource = Boolean(safeWatchUrl || safeEmbedUrl);

  return (
    <div
      data-step-video-card={stepNumber}
      className={`rounded-xl border border-[#DDC9EB] bg-[#F8F5FD]/85 ${
        compact ? 'p-3 space-y-2' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFE5FA] text-[#4B1C75] shrink-0">
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="text-xs font-bold text-[#32114E]">
            Video Pendukung – Step {stepNumber}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#4B1C75] shrink-0">
          <span>Opsional · Read-Only</span>
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#E8E1EF] bg-white p-2.5 sm:p-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            disabled={!hasPlayableSource}
            onClick={() => setPlayerOpen(true)}
            aria-label={`Tonton Video Pendukung Step ${stepNumber}`}
            className={`${
              compact ? 'h-11 w-16' : 'h-12 w-20'
            } rounded-lg bg-gradient-to-br from-[#32114E] to-[#6B2BA6] flex items-center justify-center shrink-0 hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer`}
          >
            <span className="h-7 w-7 rounded-full bg-white/95 text-[#4B1C75] flex items-center justify-center">
              <Play className="h-3.5 w-3.5 fill-current ml-0.5" aria-hidden="true" />
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div
              className="text-xs font-bold text-[#241B2B] truncate"
              title={video.fileName}
            >
              {video.fileName}
            </div>
            {video.description && (
              <p className="text-[11px] text-[#5E4B73] line-clamp-2 mt-0.5">
                {video.description}
              </p>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-[#756B7D] tabular-nums">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F8EE] px-2 py-0.25 text-[10px] font-bold text-[#15803D]">
                <Check className="h-2.5 w-2.5" aria-hidden="true" />
                <span>
                  {video.isGoogleDrive
                    ? 'Tersimpan di Google Drive Circle'
                    : 'Tersimpan Lokal Sesi'}
                </span>
              </span>
              {video.fileSizeBytes ? <span>· {formatFileSize(video.fileSizeBytes)}</span> : null}
              {video.uploadedAt && video.uploadedAt !== '-' ? (
                <span>· {formatUploadedAtId(video.uploadedAt)}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasPlayableSource && (
            <button
              type="button"
              data-step-video-play-btn={stepNumber}
              onClick={() => setPlayerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B1C75] hover:bg-[#3A145D] text-white px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Tonton Video</span>
            </button>
          )}
          {safeWatchUrl && !safeWatchUrl.startsWith('blob:') && (
            <a
              href={safeWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-step-video-drive-link={stepNumber}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-2.5 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors"
            >
              <span>Google Drive</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      <StepVideoPlayerModal
        isOpen={playerOpen}
        stepNumber={stepNumber}
        fileName={video.fileName}
        description={video.description}
        watchUrl={safeWatchUrl}
        embedUrl={safeEmbedUrl}
        fileId={video.fileId}
        onClose={() => setPlayerOpen(false)}
      />
    </div>
  );
};

export const StepVideoAttachmentSection: React.FC<StepVideoAttachmentSectionProps> = ({
  participationId,
  stepNumber,
  locked = false,
  readOnly = false,
  actorEmployeeId,
  actorCircleId,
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

  const refreshCloudVideos = useCallback(async () => {
    if (!isGasBackendConfigured() || !participationId) return;
    const res = await gasListStepVideos(participationId, {
      actorRole: 'CIRCLE',
      actorEmployeeId,
      actorParticipationId: participationId,
      actorCircleId
    });
    if (!res.ok || !res.data?.videos) return;
    const cloudMap = syncStepVideoCacheFromCloud(participationId, res.data.videos);
    setVideoMap(cloudMap);
  }, [participationId, actorEmployeeId, actorCircleId]);

  // Sync videos from Google Drive (Circle single source of truth)
  useEffect(() => {
    const localMap = loadStepVideoMap(participationId);
    setVideoMap(localMap);
    void refreshCloudVideos();
  }, [participationId, refreshCloudVideos]);

  // Reflect live updates (including Facilitator Perlu Revisi auto-deletions across tabs/workspaces)
  useEffect(() => {
    if (typeof window === 'undefined' || !participationId) return;
    const expectedKey = storageKeyFor(participationId);

    const handleCustom = (event: Event) => {
      const detailPid = (event as CustomEvent<{ participationId?: string }>).detail
        ?.participationId;
      if (detailPid && detailPid !== participationId) return;
      setVideoMap(loadStepVideoMap(participationId));
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key !== expectedKey) return;
      setVideoMap(loadStepVideoMap(participationId));
    };

    const unsubSync = subscribeStatusSync(event => {
      if (event.participationId !== participationId) return;
      if (event.type === 'REVIEW_SUBMITTED' || event.type === 'WORKSPACE_REFRESH_REQUESTED') {
        void refreshCloudVideos();
      }
    });

    window.addEventListener(STEP_VIDEOS_UPDATED_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      unsubSync();
      window.removeEventListener(STEP_VIDEOS_UPDATED_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, [participationId, refreshCloudVideos]);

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
    saveStepVideoMap(participationId, nextMap, true);
  };

  const handleVideoFilePick = async (file?: File | null) => {
    if (!file || readOnly || locked) return;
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
          uploadedBy: actorEmployeeId || 'circle',
          actorRole: 'CIRCLE',
          actorEmployeeId,
          actorParticipationId: participationId,
          actorCircleId,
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
            storageLabel: 'Tersimpan di Google Drive Circle',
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
    if (readOnly || locked) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      if (isGasBackendConfigured() && participationId && currentVideo?.fileId) {
        const res = await gasDeleteStepVideo({
          participationId,
          step: stepNumber,
          actorId: actorEmployeeId || 'circle',
          actorName: 'Circle',
          actorRole: 'CIRCLE',
          actorEmployeeId,
          actorParticipationId: participationId,
          actorCircleId
        });
        if (!res.ok && !String(res.error || '').toLowerCase().includes('unknown action')) {
          setErrorMsg(res.error || 'Gagal menghapus video dari Google Drive.');
          return;
        }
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

      {/* Shared Circle-Compatible In-App Video Player Modal */}
      {currentVideo && (
        <StepVideoPlayerModal
          isOpen={playerOpen}
          stepNumber={stepNumber}
          fileName={currentVideo.fileName}
          description={currentVideo.description}
          watchUrl={currentVideo.url}
          embedUrl={currentVideo.embedUrl}
          fileId={currentVideo.fileId}
          localBlobUrl={playableLocalUrl}
          onClose={() => setPlayerOpen(false)}
        />
      )}
    </div>
  );
};

export default StepVideoAttachmentSection;
