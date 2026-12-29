// src/components/circle/RisalahFullVersionPreviewModal.tsx
// Continuous Page-by-Page Full Version Preview Modal with Left Document Navigation Panel
// for AICON 2027 Risalah 8-Step.
// - Presentation order ONLY: 1. Abstrak -> 2. Step 1 -> ... -> 9. Step 8
//   (strictly decoupled from upload, review, and approval workflow).
// - Left Panel ("Daftar Preview (Urutan Full Version)"): 9 entries with sequence number,
//   real first-page PDF thumbnail (when available), document name, and dynamic page range.
// - Right Panel: Single unified Continuous Preview (<canvas> per page) with sticky document
//   identity + live page indicator, zoom, fullscreen, and smooth bidirectional scroll sync.
// - Zero PDF compilation/merging, zero separate Step iframes, zero workflow mutation.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Info,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Video,
  X
} from 'lucide-react';
import type {
  CompiledFullVersionArtifact,
  FullVersionStepSnapshot,
  RisalahFullVersionRecord
} from '../../types/risalahFullVersion';
import {
  buildFullVersionPresentationOrder,
  computeDynamicPageRanges,
  loadStepPdfBytes,
  loadStepVideosForFullVersion,
  type FullVersionPresentationDocKey,
  type FullVersionPresentationEntry,
  type FullVersionStepVideoItem,
  type FullVersionStepVideoLoadResult,
  type StepPdfErrorCode,
  type StepPdfLoaderContext,
  type StepPdfLoadResult,
  type StepVideoLoaderContext
} from '../../services/risalahContinuousPdfLoader';
import {
  STEP_VIDEOS_UPDATED_EVENT,
  StepVideoPlayerModal
} from './StepVideoAttachmentSection';
import { subscribeStatusSync } from '../../services/realtimeStatusSync';
import type { GasEvidenceFile, GasStepVideoFile } from '../../services/gasApi';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
}

export interface ContinuousPdfPageSpec {
  pageNumber: number; // 1-indexed within this document PDF
  naturalWidth: number;
  naturalHeight: number;
}

interface DocumentRenderState {
  status: 'not_uploaded' | 'loading' | 'ready' | 'error';
  doc: PDFDocumentProxy | null;
  pages: ContinuousPdfPageSpec[];
  errorCode?: StepPdfErrorCode;
  errorMessage?: string;
  canOpenInNewTab?: boolean;
  openUrl?: string;
}

export interface OpenedPdfDocumentHandle {
  doc: PDFDocumentProxy;
  destroy: () => Promise<void> | void;
}

export interface RisalahFullVersionPreviewModalProps {
  isOpen: boolean;
  snapshot: RisalahFullVersionRecord | null;
  artifact?: CompiledFullVersionArtifact | null;
  onClose: () => void;
  onDownloadArtifact?: (artifact: CompiledFullVersionArtifact) => void;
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
  /** Optional dependency injection hooks for automated tests */
  loadStepPdfBytesImpl?: (
    stepSnap: FullVersionStepSnapshot,
    context: StepPdfLoaderContext
  ) => Promise<StepPdfLoadResult>;
  openPdfDocumentImpl?: (bytes: Uint8Array) => Promise<OpenedPdfDocumentHandle>;
  loadStepVideosImpl?: (
    context: StepVideoLoaderContext
  ) => Promise<FullVersionStepVideoLoadResult>;
}

const MAX_CONCURRENT_DOC_LOADS = 2;
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.75;
const ZOOM_STEP = 0.15;

async function defaultOpenPdfDocument(bytes: Uint8Array): Promise<OpenedPdfDocumentHandle> {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useSystemFonts: true
  });
  const doc = await loadingTask.promise;
  return {
    doc,
    destroy: () => loadingTask.destroy()
  };
}

function formatPageRangeLabel(startPage: number, endPage: number): string {
  return startPage === endPage ? `Hal. ${startPage}` : `Hal. ${startPage}–${endPage}`;
}

interface FirstPageThumbnailCanvasProps {
  doc: PDFDocumentProxy;
  docKey: FullVersionPresentationDocKey;
}

/**
 * Renders a crisp miniature thumbnail of page 1 of a loaded PDF document for the left navigation panel.
 */
const FirstPageThumbnailCanvas: React.FC<FirstPageThumbnailCanvasProps> = React.memo(
  ({ doc, docKey }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [rendered, setRendered] = useState(false);

    useEffect(() => {
      let cancelled = false;
      let activeTask: RenderTask | null = null;
      setRendered(false);

      const drawThumb = async () => {
        try {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const page = await doc.getPage(1);
          if (cancelled) return;

          const baseVp = page.getViewport({ scale: 1 });
          const targetCssWidth = 56;
          const cssScale = baseVp.width > 0 ? targetCssWidth / baseVp.width : 0.1;
          const dpr = Math.min(
            typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1,
            2
          );
          const thumbVp = page.getViewport({ scale: cssScale * dpr });

          canvas.width = Math.max(1, Math.floor(thumbVp.width));
          canvas.height = Math.max(1, Math.floor(thumbVp.height));

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (!cancelled) setRendered(true);
            return;
          }

          activeTask = page.render({
            canvas,
            canvasContext: ctx,
            viewport: thumbVp
          });
          await activeTask.promise;
          if (!cancelled) setRendered(true);
        } catch (err) {
          if (cancelled) return;
          const errName = (err as { name?: string })?.name;
          if (errName !== 'RenderingCancelledException') {
            console.error(`[FullVersionThumb] Gagal merender thumbnail ${docKey}:`, err);
          }
        }
      };

      void drawThumb();

      return () => {
        cancelled = true;
        if (activeTask) {
          try {
            activeTask.cancel();
          } catch {
            // ignore
          }
        }
      };
    }, [doc, docKey]);

    return (
      <div
        data-thumbnail-doc={docKey}
        className="relative h-11 w-14 shrink-0 rounded-md border border-[#DDD4E8] bg-white overflow-hidden flex items-center justify-center shadow-2xs"
      >
        <canvas ref={canvasRef} className="max-h-full max-w-full object-contain block" />
        {!rendered && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/85">
            <Loader2 className="h-3 w-3 animate-spin text-[#8B3FC7]" />
          </div>
        )}
      </div>
    );
  }
);

FirstPageThumbnailCanvas.displayName = 'FirstPageThumbnailCanvas';

interface ContinuousPdfPageCanvasProps {
  docKey: FullVersionPresentationDocKey;
  docLabel: string;
  pageSpec: ContinuousPdfPageSpec;
  globalPageNumber: number;
  doc: PDFDocumentProxy;
  zoom: number;
  baseContainerWidth: number;
  scrollRoot: HTMLDivElement | null;
  eager?: boolean;
}

/**
 * Renders a single PDF page onto a high-DPI <canvas> preserving its exact aspect ratio
 * and orientation (portrait or 16:9 landscape), using lazy viewport activation.
 */
const ContinuousPdfPageCanvas: React.FC<ContinuousPdfPageCanvasProps> = React.memo(
  ({
    docKey,
    docLabel,
    pageSpec,
    globalPageNumber,
    doc,
    zoom,
    baseContainerWidth,
    scrollRoot,
    eager = false
  }) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const renderTaskRef = useRef<RenderTask | null>(null);

    const [shouldRender, setShouldRender] = useState<boolean>(eager);
    const [pageRendered, setPageRendered] = useState<boolean>(false);
    const [pageError, setPageError] = useState<boolean>(false);

    const targetCssWidth = useMemo(() => {
      const safeBase = Math.max(260, Math.min(baseContainerWidth, 900));
      return Math.round(safeBase * zoom);
    }, [baseContainerWidth, zoom]);

    const aspectRatio =
      pageSpec.naturalHeight > 0 ? pageSpec.naturalWidth / pageSpec.naturalHeight : 16 / 9;
    const targetCssHeight = Math.max(120, Math.round(targetCssWidth / aspectRatio));

    useEffect(() => {
      if (eager) {
        setShouldRender(true);
        return;
      }
      const el = wrapperRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') {
        setShouldRender(true);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setShouldRender(true);
            observer.disconnect();
          }
        },
        {
          root: scrollRoot,
          rootMargin: '950px 0px',
          threshold: 0.01
        }
      );

      observer.observe(el);
      return () => observer.disconnect();
    }, [eager, scrollRoot]);

    useEffect(() => {
      if (!shouldRender) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      let cancelled = false;
      setPageError(false);

      const renderPage = async () => {
        try {
          if (renderTaskRef.current) {
            try {
              renderTaskRef.current.cancel();
            } catch {
              // ignore
            }
            renderTaskRef.current = null;
          }

          const page = await doc.getPage(pageSpec.pageNumber);
          if (cancelled) return;

          const unscaledViewport = page.getViewport({ scale: 1 });
          const cssScale =
            unscaledViewport.width > 0 ? targetCssWidth / unscaledViewport.width : 1;
          const outputScale = Math.min(
            typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1,
            2
          );

          const renderViewport = page.getViewport({ scale: cssScale * outputScale });

          canvas.width = Math.max(1, Math.floor(renderViewport.width));
          canvas.height = Math.max(1, Math.floor(renderViewport.height));
          canvas.style.width = `${targetCssWidth}px`;
          canvas.style.height = `${Math.max(1, Math.floor(renderViewport.height / outputScale))}px`;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (!cancelled) setPageRendered(true);
            return;
          }

          const task = page.render({
            canvas,
            canvasContext: ctx,
            viewport: renderViewport
          });
          renderTaskRef.current = task;
          await task.promise;

          if (!cancelled) {
            setPageRendered(true);
          }
        } catch (err) {
          if (cancelled) return;
          const errName = (err as { name?: string })?.name;
          if (errName === 'RenderingCancelledException') return;
          console.error(
            `[ContinuousPreview] Gagal merender ${docLabel} halaman ${pageSpec.pageNumber}:`,
            err
          );
          setPageError(true);
        }
      };

      void renderPage();

      return () => {
        cancelled = true;
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
          renderTaskRef.current = null;
        }
      };
    }, [shouldRender, doc, pageSpec.pageNumber, targetCssWidth, docLabel]);

    return (
      <div
        ref={wrapperRef}
        data-doc-key={docKey}
        data-global-page={globalPageNumber}
        data-continuous-page={`${docKey.toLowerCase()}-page-${pageSpec.pageNumber}`}
        className="relative mx-auto bg-white shadow-sm ring-1 ring-[#241B2B]/10 overflow-hidden"
        style={{
          width: `${targetCssWidth}px`,
          minHeight: `${targetCssHeight}px`
        }}
      >
        <canvas ref={canvasRef} className="block mx-auto" />

        {!pageRendered && !pageError && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/90 text-[#756B7D]">
            <Loader2 className="h-5 w-5 animate-spin text-[#8B3FC7]" />
          </div>
        )}

        {pageError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#FDF8F8] px-4 text-center text-xs text-[#991B1B]">
            <AlertCircle className="h-4 w-4 text-[#B91C1C]" />
            <span>
              Halaman {pageSpec.pageNumber} ({docLabel}) tidak dapat dirender.
            </span>
          </div>
        )}
      </div>
    );
  }
);

ContinuousPdfPageCanvas.displayName = 'ContinuousPdfPageCanvas';

interface StepSupportingVideoSheetProps {
  docKey: FullVersionPresentationDocKey;
  step: number;
  video: FullVersionStepVideoItem;
  zoom: number;
  baseContainerWidth: number;
  onOpenPlayer: (video: FullVersionStepVideoItem) => void;
  onRetry?: () => void;
}

/**
 * Renders the optional Supporting Video section immediately after all PDF pages of a Step
 * inside the unified Continuous Preview stream.
 * - Never counts as a PDF page and never alters source PDF page numbering.
 * - Never routes video through the PDF renderer/parser.
 * - Supports Circle-compatible in-app playback modal + direct Google Drive watch link.
 * - Never fabricates descriptions when none exist on the stored video record.
 * - Never displays raw URLs or renders active links when access is denied.
 */
const StepSupportingVideoSheet: React.FC<StepSupportingVideoSheetProps> = React.memo(
  ({ docKey, step, video, zoom, baseContainerWidth, onOpenPlayer, onRetry }) => {
    const targetCssWidth = useMemo(() => {
      const safeBase = Math.max(260, Math.min(baseContainerWidth, 900));
      return Math.round(safeBase * zoom);
    }, [baseContainerWidth, zoom]);

    if (video.accessDenied) {
      return (
        <div
          data-doc-key={docKey}
          data-video-section={docKey}
          data-video-access-denied={docKey}
          className="mx-auto bg-white shadow-sm ring-1 ring-[#241B2B]/10 px-5 py-5 sm:px-7 sm:py-6"
          style={{ width: `${targetCssWidth}px` }}
        >
          <div className="rounded-xl border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3.5 flex items-start gap-3 text-xs text-[#991B1B]">
            <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-bold text-[#7F1D1D]">Video Pendukung – Step {step}</p>
              <p className="mt-0.5">
                Akses ke video pendukung Step ini tidak tersedia untuk akun Anda.
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (video.loadError && !video.watchUrl && !video.embedUrl) {
      return (
        <div
          data-doc-key={docKey}
          data-video-section={docKey}
          data-video-error={docKey}
          className="mx-auto bg-white shadow-sm ring-1 ring-[#241B2B]/10 px-5 py-5 sm:px-7 sm:py-6"
          style={{ width: `${targetCssWidth}px` }}
        >
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#92400E]">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-bold">Video Pendukung – Step {step}</p>
                <p className="mt-0.5">{video.loadError}</p>
              </div>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B] bg-white hover:bg-[#FEF3C7] px-3 py-1.5 text-xs font-semibold text-[#92400E] transition-colors shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        data-doc-key={docKey}
        data-video-section={docKey}
        className="mx-auto bg-white shadow-sm ring-1 ring-[#241B2B]/10 px-5 py-6 sm:px-8 sm:py-7"
        style={{ width: `${targetCssWidth}px` }}
      >
        <div className="rounded-xl border border-[#E4D5F3] bg-[#F8F5FD] p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-[#EFE5FA] text-[#4B1C75] flex items-center justify-center shrink-0">
              <span
                aria-hidden="true"
                className="h-6 w-7 rounded-md border-[1.75px] border-[#4B1C75] flex items-center justify-center"
              >
                <Play className="h-3 w-3 fill-[#4B1C75] text-[#4B1C75] ml-0.5" />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <h5 className="text-sm sm:text-base font-bold text-[#32114E] font-heading">
                Video Pendukung – Step {step}
              </h5>
              {video.fileName && (
                <p
                  data-video-filename={docKey}
                  className="mt-0.5 text-xs font-medium text-[#5E4B73] truncate"
                  title={video.fileName}
                >
                  {video.fileName}
                </p>
              )}
              {video.description && (
                <p
                  data-video-description={docKey}
                  className="mt-1 text-xs sm:text-[13px] text-[#5E4B73] leading-relaxed"
                >
                  {video.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
            <button
              type="button"
              data-video-play-btn={docKey}
              onClick={() => onOpenPlayer(video)}
              className="inline-flex items-center gap-2 rounded-full bg-[#4B1C75] hover:bg-[#3A145D] px-6 py-2 text-xs sm:text-[13px] font-semibold text-white transition-colors shadow-2xs cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
              <span>Tonton Video</span>
            </button>
            {video.watchUrl && !video.watchUrl.startsWith('blob:') && (
              <a
                href={video.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-video-watch-link={docKey}
                className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#4B1C75] bg-white hover:bg-[#F1EAF8] px-5 py-2 text-xs sm:text-[13px] font-semibold text-[#4B1C75] transition-colors shadow-2xs"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {video.isGoogleDrive ? 'Tonton Video di Google Drive' : 'Buka di Tab Baru'}
                </span>
              </a>
            )}
          </div>

          <div className="rounded-lg bg-[#EFE7F7]/85 px-3.5 py-2 text-[11px] sm:text-xs text-[#4B1C75] flex items-center justify-center gap-2 text-center">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {video.isGoogleDrive
                ? 'Video tersimpan di Google Drive Circle. Video bersifat opsional dan tidak memengaruhi persentase progres 8-Step.'
                : 'Video pendukung tersimpan lokal pada sesi ini. Video bersifat opsional dan tidak memengaruhi persentase progres 8-Step.'}
            </span>
          </div>
        </div>

        <div aria-hidden="true" className="mt-5 flex items-center gap-4">
          <div className="h-px flex-1 bg-[#E5DCEB]" />
          <span className="text-[11px] font-medium text-[#756B7D]">
            Video Pendukung · Step {step}
          </span>
          <div className="h-px flex-1 bg-[#E5DCEB]" />
        </div>
      </div>
    );
  }
);

StepSupportingVideoSheet.displayName = 'StepSupportingVideoSheet';

export const RisalahFullVersionPreviewModal: React.FC<RisalahFullVersionPreviewModalProps> = ({
  isOpen,
  snapshot,
  onClose,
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
  loadStepPdfBytesImpl = loadStepPdfBytes,
  openPdfDocumentImpl = defaultOpenPdfDocument,
  loadStepVideosImpl = loadStepVideosForFullVersion
}) => {
  // Pure presentation order: 1. Abstrak -> 2. Step 1 -> ... -> 9. Step 8
  const presentationEntries = useMemo<FullVersionPresentationEntry[]>(
    () => (snapshot ? buildFullVersionPresentationOrder(snapshot) : []),
    [snapshot]
  );

  const firstAvailableDocKey = useMemo<FullVersionPresentationDocKey>(() => {
    const first = presentationEntries.find((e) => e.snapshot.available);
    return first ? first.docKey : 'ABSTRAK';
  }, [presentationEntries]);

  const [docStates, setDocStates] = useState<
    Partial<Record<FullVersionPresentationDocKey, DocumentRenderState>>
  >({});
  const [stepVideosByStep, setStepVideosByStep] = useState<
    Partial<Record<number, FullVersionStepVideoItem>>
  >({});
  const [videoAccessDenied, setVideoAccessDenied] = useState<boolean>(false);
  const [videoAccessDeniedMessage, setVideoAccessDeniedMessage] = useState<string>('');
  const [videoLoadError, setVideoLoadError] = useState<string>('');
  const [activeVideoPlayer, setActiveVideoPlayer] = useState<FullVersionStepVideoItem | null>(null);
  const [activeDocKey, setActiveDocKey] = useState<FullVersionPresentationDocKey>('ABSTRAK');
  const [activeGlobalPage, setActiveGlobalPage] = useState<number>(1);
  const [activeInVideoSection, setActiveInVideoSection] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(820);

  const modalShellRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const docSectionRefs = useRef<Partial<Record<FullVersionPresentationDocKey, HTMLDivElement | null>>>(
    {}
  );
  const navItemRefs = useRef<
    Partial<Record<FullVersionPresentationDocKey, HTMLButtonElement | null>>
  >({});
  const openDocsRef = useRef<Map<FullVersionPresentationDocKey, OpenedPdfDocumentHandle>>(new Map());
  const sessionTokenRef = useRef<number>(0);
  const programmaticScrollLockRef = useRef<{
    until: number;
    docKey: FullVersionPresentationDocKey;
  } | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const lastUserScrollSyncRef = useRef<boolean>(false);

  const destroyAllOpenDocs = useCallback(() => {
    openDocsRef.current.forEach((handle) => {
      try {
        void handle.destroy();
      } catch {
        // ignore
      }
    });
    openDocsRef.current.clear();
  }, []);

  // Compute dynamic cumulative page ranges from actual loaded PDF page counts
  const pageLayout = useMemo(() => {
    const pageCountByDocKey: Partial<Record<FullVersionPresentationDocKey, number>> = {};
    presentationEntries.forEach((entry) => {
      const state = docStates[entry.docKey];
      if (state?.status === 'ready' && state.pages.length > 0) {
        pageCountByDocKey[entry.docKey] = state.pages.length;
      }
    });
    return computeDynamicPageRanges(presentationEntries, pageCountByDocKey);
  }, [presentationEntries, docStates]);

  const loadingDocsCount = useMemo(
    () =>
      presentationEntries.filter((e) => docStates[e.docKey]?.status === 'loading').length,
    [presentationEntries, docStates]
  );

  // Sync native browser fullscreen exit (e.g. pressing Escape in native fullscreen)
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const handleFsChange = () => {
      const nativeActive = Boolean(
        document.fullscreenElement &&
          modalShellRef.current &&
          document.fullscreenElement === modalShellRef.current
      );
      if (!nativeActive) {
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [isOpen]);

  const handleToggleFullscreen = useCallback(async () => {
    const shell = modalShellRef.current;
    if (!shell) {
      setIsFullscreen((prev) => !prev);
      return;
    }

    if (isFullscreen) {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Fall back cleanly to CSS state toggle
        }
      }
      setIsFullscreen(false);
      return;
    }

    setIsFullscreen(true);
    if (typeof shell.requestFullscreen === 'function') {
      try {
        await shell.requestFullscreen();
      } catch {
        // Inside sandboxed iframes native Fullscreen API may reject; CSS fullscreen stays active
      }
    }
  }, [isFullscreen]);

  // Ensure native fullscreen exits cleanly when closing modal
  const handleCloseModal = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      try {
        void document.exitFullscreen();
      } catch {
        // ignore
      }
    }
    setIsFullscreen(false);
    onClose();
  }, [onClose]);

  // Measure right preview viewport width responsively (reacting to fullscreen & resize)
  useEffect(() => {
    if (!isOpen) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const paddingPx = window.innerWidth < 640 ? 24 : 48;
      const available = Math.max(260, el.clientWidth - paddingPx);
      setContainerWidth(Math.min(available, 900));
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateWidth());
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [isOpen, isFullscreen, mobileNavOpen]);

  // Escape key closes modal (when not intercepted by native fullscreen or nested video player)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeVideoPlayer) {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleCloseModal, activeVideoPlayer]);

  const loadSingleDocument = useCallback(
    async (
      entry: FullVersionPresentationEntry,
      participationId: string,
      token: number,
      bypassMemoryCache = false
    ) => {
      if (!entry.snapshot.available) {
        if (sessionTokenRef.current !== token) return;
        setDocStates((prev) => ({
          ...prev,
          [entry.docKey]: {
            status: 'not_uploaded',
            doc: null,
            pages: []
          }
        }));
        return;
      }

      if (sessionTokenRef.current !== token) return;
      setDocStates((prev) => ({
        ...prev,
        [entry.docKey]: {
          status: 'loading',
          doc: null,
          pages: []
        }
      }));

      const loaded = await loadStepPdfBytesImpl(entry.snapshot, {
        participationId,
        readOnly,
        actorRole,
        actorEmployeeId,
        bypassMemoryCache
      });

      if (sessionTokenRef.current !== token) return;

      if (!loaded.ok) {
        setDocStates((prev) => ({
          ...prev,
          [entry.docKey]: {
            status: 'error',
            doc: null,
            pages: [],
            errorCode: loaded.code,
            errorMessage: loaded.userMessage,
            canOpenInNewTab: loaded.canOpenInNewTab,
            openUrl: loaded.openUrl
          }
        }));
        return;
      }

      try {
        const opened = await openPdfDocumentImpl(loaded.bytes);
        if (sessionTokenRef.current !== token) {
          try {
            void opened.destroy();
          } catch {
            // ignore
          }
          return;
        }

        const pdfDoc = opened.doc;
        const pages: ContinuousPdfPageSpec[] = [];
        for (let p = 1; p <= pdfDoc.numPages; p += 1) {
          const page = await pdfDoc.getPage(p);
          const vp = page.getViewport({ scale: 1 });
          pages.push({
            pageNumber: p,
            naturalWidth: vp.width || 800,
            naturalHeight: vp.height || 450
          });
        }

        if (sessionTokenRef.current !== token) {
          try {
            void opened.destroy();
          } catch {
            // ignore
          }
          return;
        }

        const priorHandle = openDocsRef.current.get(entry.docKey);
        if (priorHandle && priorHandle.doc !== pdfDoc) {
          try {
            void priorHandle.destroy();
          } catch {
            // ignore
          }
        }
        openDocsRef.current.set(entry.docKey, opened);

        setDocStates((prev) => ({
          ...prev,
          [entry.docKey]: {
            status: 'ready',
            doc: pdfDoc,
            pages
          }
        }));
      } catch (err) {
        if (sessionTokenRef.current !== token) return;
        console.error(
          `[ContinuousPreview] Gagal membuka dokumen PDF ${entry.label} (${entry.snapshot.stepVersionTag}):`,
          err
        );
        const fallbackUrl =
          entry.snapshot.viewUrl && !entry.snapshot.viewUrl.startsWith('blob:')
            ? entry.snapshot.viewUrl
            : entry.snapshot.fileId
              ? `https://drive.google.com/file/d/${entry.snapshot.fileId}/view`
              : undefined;
        setDocStates((prev) => ({
          ...prev,
          [entry.docKey]: {
            status: 'error',
            doc: null,
            pages: [],
            errorCode: 'LOAD_FAILED',
            errorMessage: `Struktur PDF pada ${entry.label} tidak dapat diproses oleh browser.`,
            canOpenInNewTab: Boolean(fallbackUrl),
            openUrl: fallbackUrl
          }
        }));
      }
    },
    [actorEmployeeId, actorRole, loadStepPdfBytesImpl, openPdfDocumentImpl, readOnly]
  );

  const refreshStepVideos = useCallback(
    async (participationId: string, token: number, circleId?: string) => {
      try {
        const res = await loadStepVideosImpl({
          participationId,
          circleId,
          circlePicUnit,
          readOnly,
          actorRole,
          actorEmployeeId,
          actorParticipationId,
          actorCircleId,
          actorPicUnit,
          actorCommitteeScope,
          authorizedParticipationIds,
          evidenceFilesFallback,
          stepVideosFallback,
          isDevelopmentPreview
        });
        if (sessionTokenRef.current !== token) return;
        setStepVideosByStep(res.videosByStep || {});
        setVideoAccessDenied(Boolean(res.accessDenied));
        setVideoAccessDeniedMessage(res.accessDeniedMessage || '');
        setVideoLoadError(res.loadError || '');
      } catch {
        if (sessionTokenRef.current !== token) return;
        setStepVideosByStep({});
        setVideoAccessDenied(false);
        setVideoAccessDeniedMessage('');
        setVideoLoadError('Koneksi ke penyimpanan video pendukung terganggu. Silakan coba lagi.');
      }
    },
    [
      actorCircleId,
      actorCommitteeScope,
      actorEmployeeId,
      actorParticipationId,
      actorPicUnit,
      actorRole,
      authorizedParticipationIds,
      circlePicUnit,
      evidenceFilesFallback,
      isDevelopmentPreview,
      loadStepVideosImpl,
      readOnly,
      stepVideosFallback
    ]
  );

  // Load documents strictly in presentation order (Abstrak -> Step 1 -> ... -> Step 8) with bounded concurrency
  useEffect(() => {
    if (!isOpen || !snapshot) {
      sessionTokenRef.current += 1;
      destroyAllOpenDocs();
      setDocStates({});
      setStepVideosByStep({});
      setVideoAccessDenied(false);
      setVideoAccessDeniedMessage('');
      setVideoLoadError('');
      setActiveVideoPlayer(null);
      setActiveInVideoSection(false);
      setIsFullscreen(false);
      setMobileNavOpen(false);
      return;
    }

    const token = sessionTokenRef.current + 1;
    sessionTokenRef.current = token;
    destroyAllOpenDocs();
    programmaticScrollLockRef.current = null;
    setZoom(1);
    setActiveDocKey(firstAvailableDocKey);
    setActiveGlobalPage(1);
    setActiveInVideoSection(false);
    setMobileNavOpen(false);
    setStepVideosByStep({});
    setVideoAccessDenied(false);
    setVideoAccessDeniedMessage('');
    setVideoLoadError('');
    setActiveVideoPlayer(null);

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    const initialStates: Partial<Record<FullVersionPresentationDocKey, DocumentRenderState>> = {};
    presentationEntries.forEach((entry) => {
      initialStates[entry.docKey] = {
        status: entry.snapshot.available ? 'loading' : 'not_uploaded',
        doc: null,
        pages: []
      };
    });
    setDocStates(initialStates);

    void refreshStepVideos(snapshot.participationId, token, snapshot.circleId);

    const queue = presentationEntries.filter((e) => e.snapshot.available);
    let cursor = 0;

    const runWorker = async () => {
      while (cursor < queue.length && sessionTokenRef.current === token) {
        const currentEntry = queue[cursor];
        cursor += 1;
        await loadSingleDocument(currentEntry, snapshot.participationId, token, false);
      }
    };

    const workerCount = Math.min(MAX_CONCURRENT_DOC_LOADS, Math.max(1, queue.length));
    for (let i = 0; i < workerCount; i += 1) {
      void runWorker();
    }

    return () => {
      if (sessionTokenRef.current === token) {
        sessionTokenRef.current += 1;
      }
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      destroyAllOpenDocs();
    };
  }, [
    isOpen,
    snapshot,
    presentationEntries,
    firstAvailableDocKey,
    loadSingleDocument,
    refreshStepVideos,
    destroyAllOpenDocs
  ]);

  // Reflect live video uploads, updates, manual deletions, and Facilitator Perlu Revisi auto-deletions
  useEffect(() => {
    if (!isOpen || !snapshot || typeof window === 'undefined') return;
    const participationId = snapshot.participationId;
    const circleId = snapshot.circleId;
    const expectedStorageKey = `aicon_step_videos_v1:${participationId || 'local'}`;

    const handleCustomUpdate = (event: Event) => {
      const detailPid = (event as CustomEvent<{ participationId?: string }>).detail
        ?.participationId;
      if (detailPid && participationId && detailPid !== participationId) return;
      void refreshStepVideos(participationId, sessionTokenRef.current, circleId);
    };

    const handleStorageUpdate = (event: StorageEvent) => {
      if (event.key && event.key !== expectedStorageKey) return;
      void refreshStepVideos(participationId, sessionTokenRef.current, circleId);
    };

    const unsubStatusSync = subscribeStatusSync((event) => {
      if (event.participationId !== participationId) return;
      if (
        event.type === 'REVIEW_SUBMITTED' ||
        event.type === 'DOCUMENT_UPLOADED' ||
        event.type === 'WORKSPACE_REFRESH_REQUESTED'
      ) {
        void refreshStepVideos(participationId, sessionTokenRef.current, circleId);
      }
    });

    window.addEventListener(STEP_VIDEOS_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener('storage', handleStorageUpdate);
    return () => {
      unsubStatusSync();
      window.removeEventListener(STEP_VIDEOS_UPDATED_EVENT, handleCustomUpdate);
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, [isOpen, snapshot, refreshStepVideos]);

  // Keep left panel active item scrolled gently into view ONLY during manual scroll sync
  useEffect(() => {
    if (!lastUserScrollSyncRef.current) return;
    lastUserScrollSyncRef.current = false;
    const navBtn = navItemRefs.current[activeDocKey];
    if (navBtn && typeof navBtn.scrollIntoView === 'function') {
      navBtn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeDocKey]);

  // Bidirectional Scroll Sync (Right -> Left): deterministic measurement using real page/document DOM boundaries
  const syncActiveDocumentFromScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const lock = programmaticScrollLockRef.current;
    if (lock && Date.now() < lock.until) {
      return;
    }
    programmaticScrollLockRef.current = null;

    const containerRect = container.getBoundingClientRect();
    const readingLine = containerRect.top + 96;

    // 1. Track rendered PDF pages and Step Video Pendukung sections in true DOM scroll order
    const streamNodes = container.querySelectorAll<HTMLElement>(
      '[data-global-page][data-doc-key], [data-video-section][data-doc-key]'
    );
    let matchedDocKey: FullVersionPresentationDocKey | null = null;
    let matchedGlobalPage: number | null = null;
    let matchedIsVideoSection = false;

    if (streamNodes.length > 0) {
      if (container.scrollTop <= 12) {
        const firstNode = streamNodes[0];
        matchedDocKey = firstNode.getAttribute('data-doc-key') as FullVersionPresentationDocKey;
        if (firstNode.hasAttribute('data-video-section')) {
          matchedIsVideoSection = true;
        } else {
          matchedGlobalPage = Number(firstNode.getAttribute('data-global-page') || 1);
          matchedIsVideoSection = false;
        }
      } else {
        for (let i = 0; i < streamNodes.length; i += 1) {
          const el = streamNodes[i];
          const rect = el.getBoundingClientRect();
          if (rect.top <= readingLine) {
            matchedDocKey = el.getAttribute('data-doc-key') as FullVersionPresentationDocKey;
            if (el.hasAttribute('data-video-section')) {
              matchedIsVideoSection = true;
            } else {
              matchedGlobalPage = Number(el.getAttribute('data-global-page') || 1);
              matchedIsVideoSection = false;
            }
          } else {
            break;
          }
        }
        if (!matchedDocKey) {
          const firstNode = streamNodes[0];
          matchedDocKey = firstNode.getAttribute('data-doc-key') as FullVersionPresentationDocKey;
          if (firstNode.hasAttribute('data-video-section')) {
            matchedIsVideoSection = true;
          } else {
            matchedGlobalPage = Number(firstNode.getAttribute('data-global-page') || 1);
            matchedIsVideoSection = false;
          }
        }
      }
    } else {
      // Fallback to document section anchors while pages are still loading
      for (const entry of presentationEntries) {
        const secEl = docSectionRefs.current[entry.docKey];
        if (!secEl) continue;
        const rect = secEl.getBoundingClientRect();
        if (rect.top <= readingLine) {
          matchedDocKey = entry.docKey;
        }
      }
    }

    if (matchedDocKey) {
      setActiveDocKey((prev) => {
        if (prev !== matchedDocKey) {
          lastUserScrollSyncRef.current = true;
          return matchedDocKey!;
        }
        return prev;
      });
    }
    if (matchedGlobalPage !== null && !Number.isNaN(matchedGlobalPage)) {
      setActiveGlobalPage((prev) => (prev !== matchedGlobalPage ? matchedGlobalPage! : prev));
    }
    setActiveInVideoSection((prev) => (prev !== matchedIsVideoSection ? matchedIsVideoSection : prev));
  }, [presentationEntries]);

  const handlePreviewScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      syncActiveDocumentFromScroll();
    });
  }, [syncActiveDocumentFromScroll]);

  const releaseProgrammaticLock = useCallback(() => {
    programmaticScrollLockRef.current = null;
  }, []);

  // Bidirectional Navigation (Left -> Right): click ALWAYS scrolls to the start of the Step's PDF document
  // (never to its Video Pendukung section), cleanly bypassing any prior Step's video section
  const handleSelectNavDocument = useCallback(
    (entry: FullVersionPresentationEntry) => {
      const container = scrollContainerRef.current;
      const range = pageLayout.rangesByDocKey[entry.docKey];

      setActiveDocKey(entry.docKey);
      setActiveInVideoSection(false);
      if (range) {
        setActiveGlobalPage(range.startPage);
      }
      setMobileNavOpen(false);

      if (!container) return;

      // Target the true first rendered page of this document if ready; otherwise its section anchor
      const firstPageEl = range
        ? container.querySelector<HTMLElement>(
            `[data-doc-key="${entry.docKey}"][data-global-page="${range.startPage}"]`
          )
        : null;
      const targetEl = firstPageEl || docSectionRefs.current[entry.docKey];
      if (!targetEl) return;

      programmaticScrollLockRef.current = {
        until: Date.now() + 750,
        docKey: entry.docKey
      };

      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const desiredTop = Math.max(0, container.scrollTop + (targetRect.top - containerRect.top) - 16);

      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: desiredTop, behavior: 'smooth' });
      } else {
        container.scrollTop = desiredTop;
      }
    },
    [pageLayout.rangesByDocKey]
  );

  const handleRetryDocument = useCallback(
    (entry: FullVersionPresentationEntry) => {
      if (!snapshot) return;
      void loadSingleDocument(entry, snapshot.participationId, sessionTokenRef.current, true);
    },
    [snapshot, loadSingleDocument]
  );

  if (!isOpen || !snapshot) return null;

  const activeEntry =
    presentationEntries.find((e) => e.docKey === activeDocKey) || presentationEntries[0];
  const activeRange = activeEntry ? pageLayout.rangesByDocKey[activeEntry.docKey] : null;
  const activeDocState = activeEntry ? docStates[activeEntry.docKey] : undefined;

  const renderLeftNavList = () => (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-3.5 py-3 border-b border-[#E8E1EF] bg-white shrink-0 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-[#241B2B] font-heading truncate">
            Daftar Preview (Urutan Full Version)
          </h4>
          <p className="text-[10px] text-[#756B7D] mt-0.5 tabular-nums">
            {pageLayout.availableDocCount}/{pageLayout.totalDocSlots} dokumen tersedia
          </p>
        </div>
        <span className="inline-flex items-center rounded-md bg-[#F1EAF8] px-2 py-0.5 text-[10px] font-bold text-[#4B1C75] tabular-nums shrink-0">
          {pageLayout.totalPages > 0 ? `${pageLayout.totalPages} hal` : '—'}
        </span>
      </div>

      <nav
        aria-label="Daftar Preview Urutan Full Version"
        data-testid="full-version-nav-list"
        className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2"
      >
        {presentationEntries.map((entry) => {
          const state = docStates[entry.docKey];
          const range = pageLayout.rangesByDocKey[entry.docKey];
          const isActive = activeDocKey === entry.docKey;
          const isAvailable = entry.snapshot.available;
          const stepVideo =
            entry.step >= 1 && entry.step <= 8 ? stepVideosByStep[entry.step] : undefined;
          const hasStepVideo = Boolean(
            stepVideo && !stepVideo.accessDenied && !videoAccessDenied
          );

          return (
            <button
              key={entry.docKey}
              ref={(el) => {
                navItemRefs.current[entry.docKey] = el;
              }}
              type="button"
              data-nav-doc-key={entry.docKey}
              data-nav-active={isActive ? 'true' : 'false'}
              aria-current={isActive ? 'true' : undefined}
              onClick={() => handleSelectNavDocument(entry)}
              className={`w-full text-left rounded-xl border p-2.5 transition-all flex items-center gap-2.5 ${
                isActive
                  ? 'bg-[#F1EAF8] border-[#8B3FC7] ring-1 ring-[#8B3FC7]/25 shadow-2xs'
                  : isAvailable
                    ? 'bg-white border-[#E8E1EF] hover:border-[#C9B3DF] hover:bg-[#FAF7FD]'
                    : 'bg-[#FAF8FC] border-[#ECE6F2] hover:border-[#D9CEE6]'
              }`}
            >
              {/* Sequence Order Number (1..9) */}
              <span
                className={`h-6 w-6 rounded-lg flex items-center justify-center text-[11px] font-bold tabular-nums shrink-0 ${
                  isActive
                    ? 'bg-[#4B1C75] text-white'
                    : isAvailable
                      ? 'bg-[#F1EAF8] text-[#4B1C75]'
                      : 'bg-[#ECE6F2] text-[#756B7D]'
                }`}
              >
                {entry.displayOrder}
              </span>

              {/* Real First-Page Thumbnail (ONLY when document is loaded & ready; never fabricated) */}
              {state?.status === 'ready' && state.doc ? (
                <FirstPageThumbnailCanvas doc={state.doc} docKey={entry.docKey} />
              ) : state?.status === 'loading' ? (
                <div className="h-11 w-14 shrink-0 rounded-md border border-[#E8E1EF] bg-white flex items-center justify-center">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B3FC7]" />
                </div>
              ) : state?.status === 'error' ? (
                <div className="h-11 w-14 shrink-0 rounded-md border border-[#F3C6C6] bg-[#FDF4F4] flex items-center justify-center text-[#B91C1C]">
                  <AlertCircle className="h-4 w-4" />
                </div>
              ) : (
                <div className="h-11 w-14 shrink-0 rounded-md border border-dashed border-[#D8CFE3] bg-[#F5F1FA] flex items-center justify-center text-[#9A8FA6]">
                  <FileText className="h-4 w-4" />
                </div>
              )}

              {/* Document Label, Optional Video Indicator, Version Badge, Subtitle & Dynamic Page Range */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`text-xs font-bold truncate ${
                      isActive
                        ? 'text-[#32114E]'
                        : isAvailable
                          ? 'text-[#241B2B]'
                          : 'text-[#756B7D]'
                    }`}
                  >
                    {entry.label}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {hasStepVideo && (
                      <span
                        data-nav-video-indicator={entry.docKey}
                        title={`Step ${entry.step} memiliki video pendukung`}
                        aria-label={`Step ${entry.step} memiliki video pendukung`}
                        className="inline-flex items-center text-[#4B1C75]"
                      >
                        <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                    {isAvailable && entry.snapshot.stepVersionTag !== '-' && (
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.25 text-[10px] font-bold tabular-nums shrink-0 ${
                          isActive
                            ? 'bg-[#4B1C75] text-white'
                            : 'bg-[#F1EAF8] text-[#4B1C75]'
                        }`}
                      >
                        {entry.snapshot.stepVersionTag}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-[#756B7D] truncate mt-0.5">{entry.subtitle}</p>

                <div className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold tabular-nums">
                  {state?.status === 'ready' && range ? (
                    <span
                      data-nav-page-range={entry.docKey}
                      className={isActive ? 'text-[#4B1C75]' : 'text-[#5E4B73]'}
                    >
                      {formatPageRangeLabel(range.startPage, range.endPage)} ({range.pageCount}{' '}
                      hal)
                    </span>
                  ) : state?.status === 'loading' ? (
                    <span className="text-[#8B3FC7]">Memuat...</span>
                  ) : state?.status === 'error' ? (
                    <span className="text-[#B91C1C]">Gagal dimuat</span>
                  ) : (
                    <span className="text-[#9A8FA6] font-medium">Belum tersedia</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="full-version-preview-title"
      className={`fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/70 backdrop-blur-[1px] ${
        isFullscreen ? 'p-0' : 'p-2 sm:p-4'
      }`}
      onClick={handleCloseModal}
    >
      <div
        ref={modalShellRef}
        data-fullscreen={isFullscreen ? 'true' : 'false'}
        className={`bg-white border border-[#E8E1EF] shadow-2xl overflow-hidden flex flex-col transition-all ${
          isFullscreen
            ? 'w-screen h-screen max-w-none rounded-none border-0'
            : 'w-full max-w-7xl h-[92vh] sm:h-[90vh] rounded-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* A. Header Preview */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 sm:px-5 border-b border-[#E8E1EF] bg-[#F8F5FD] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Tampilkan daftar Preview"
              className="md:hidden inline-flex items-center justify-center rounded-lg border border-[#DDC9EB] bg-white p-1.5 text-[#4B1C75] hover:bg-[#F1EAF8] shrink-0"
            >
              <List className="h-4 w-4" />
            </button>

            <span className="inline-flex items-center justify-center rounded-lg bg-[#4B1C75] px-2.5 py-1 text-xs font-bold text-white tabular-nums shrink-0">
              {snapshot.versionTag}
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3
                  id="full-version-preview-title"
                  className="text-xs sm:text-sm font-bold text-[#241B2B] font-heading truncate"
                >
                  Preview Risalah Full Version
                </h3>
                {snapshot.circleName && (
                  <span className="hidden lg:inline-flex items-center rounded-md border border-[#E8E1EF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#5E4B73] truncate max-w-[220px]">
                    {snapshot.circleName}
                  </span>
                )}
              </div>
              <p
                data-testid="full-version-header-summary"
                className="text-[11px] text-[#756B7D] truncate tabular-nums"
              >
                {pageLayout.availableDocCount}/{pageLayout.totalDocSlots} dokumen tersedia
                {pageLayout.totalPages > 0 ? ` · ${pageLayout.totalPages} halaman` : ''}
                {loadingDocsCount > 0 ? ' · Memuat halaman...' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Zoom Controls */}
            <div className="hidden sm:inline-flex items-center rounded-lg border border-[#DDC9EB] bg-white p-0.5 text-xs text-[#4B1C75]">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))
                }
                disabled={zoom <= MIN_ZOOM}
                aria-label="Perkecil halaman"
                className="p-1.5 rounded-md hover:bg-[#F8F5FD] disabled:opacity-40 transition-colors"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 font-semibold tabular-nums min-w-[48px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))
                }
                disabled={zoom >= MAX_ZOOM}
                aria-label="Perbesar halaman"
                className="p-1.5 rounded-md hover:bg-[#F8F5FD] disabled:opacity-40 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Reset zoom 100%"
                  className="p-1.5 rounded-md hover:bg-[#F8F5FD] transition-colors border-l border-[#E8E1EF]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Fullscreen Toggle Button */}
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              aria-label={isFullscreen ? 'Keluar layar penuh' : 'Tampilan layar penuh'}
              title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
              className="rounded-lg border border-[#DDC9EB] bg-white p-1.5 text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            {/* Close Modal Button */}
            <button
              type="button"
              onClick={handleCloseModal}
              className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#EFE7F7] hover:text-[#32114E] transition-colors"
              aria-label="Tutup preview Risalah Full Version"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Body: Left Navigation Panel + Right Continuous Preview */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {/* B. Panel Kiri — Desktop Fixed Sidebar */}
          <aside className="hidden md:flex md:w-72 lg:w-80 shrink-0 border-r border-[#E8E1EF] bg-[#FAF8FC] flex-col min-h-0">
            {renderLeftNavList()}
          </aside>

          {/* Mobile Drawer Overlay for Left Panel */}
          {mobileNavOpen && (
            <div className="md:hidden absolute inset-0 z-30 flex">
              <div className="w-72 max-w-[85%] h-full bg-[#FAF8FC] border-r border-[#E8E1EF] shadow-xl flex flex-col min-h-0">
                {renderLeftNavList()}
              </div>
              <button
                type="button"
                aria-label="Tutup daftar Preview"
                onClick={() => setMobileNavOpen(false)}
                className="flex-1 bg-[#241B2B]/35"
              />
            </div>
          )}

          {/* C. Panel Kanan — Continuous Document Preview */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#ECE7F2]">
            {/* Sticky Current Document Identity & Page Position Bar */}
            <div
              data-testid="full-version-active-doc-bar"
              className="px-4 py-2 border-b border-[#DFD6E9] bg-white/95 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center rounded-md bg-[#4B1C75] px-2 py-0.5 text-[11px] font-bold text-white shrink-0">
                  {activeEntry?.label || 'Abstrak'}
                </span>
                <span className="font-semibold text-[#241B2B] truncate">
                  {activeEntry?.subtitle}
                </span>
                {activeEntry?.snapshot.available && activeEntry.snapshot.stepVersionTag !== '-' && (
                  <span className="inline-flex items-center rounded border border-[#DDC9EB] bg-[#F8F5FD] px-1.5 py-0.25 text-[10px] font-bold text-[#4B1C75] tabular-nums shrink-0">
                    {activeEntry.snapshot.stepVersionTag}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#5E4B73] tabular-nums shrink-0">
                {activeInVideoSection ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-[#4B1C75]">
                      <Video className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Video Pendukung</span>
                    </span>
                    {activeRange && (
                      <>
                        <span aria-hidden="true" className="text-[#CFC2DE]">
                          ·
                        </span>
                        <span>{formatPageRangeLabel(activeRange.startPage, activeRange.endPage)}</span>
                      </>
                    )}
                  </>
                ) : pageLayout.totalPages > 0 && activeRange ? (
                  <>
                    <span>
                      Halaman {Math.min(Math.max(activeGlobalPage, 1), pageLayout.totalPages)} dari{' '}
                      {pageLayout.totalPages}
                    </span>
                    <span aria-hidden="true" className="text-[#CFC2DE]">
                      ·
                    </span>
                    <span className="text-[#4B1C75]">
                      {formatPageRangeLabel(activeRange.startPage, activeRange.endPage)}
                    </span>
                  </>
                ) : activeDocState?.status === 'not_uploaded' ? (
                  <span className="text-[#756B7D] font-medium">Dokumen belum tersedia</span>
                ) : activeDocState?.status === 'error' ? (
                  <span className="text-[#B91C1C]">Dokumen gagal dimuat</span>
                ) : (
                  <span className="text-[#8B3FC7]">Memuat dokumen...</span>
                )}
              </div>
            </div>

            {/* Single Unified Continuous Vertical Canvas Stream */}
            <div
              ref={scrollContainerRef}
              onScroll={handlePreviewScroll}
              onWheel={releaseProgrammaticLock}
              onTouchStart={releaseProgrammaticLock}
              onPointerDown={releaseProgrammaticLock}
              data-testid="full-version-continuous-stream"
              className="flex-1 min-h-0 overflow-y-auto overflow-x-auto px-3 py-4 sm:px-6 sm:py-5"
            >
              <div className="mx-auto flex flex-col items-center space-y-3 sm:space-y-4">
                {videoAccessDenied && (
                  <div
                    data-video-access-denied="participation"
                    className="w-full max-w-[900px] rounded-xl border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-2.5 flex items-center gap-2.5 text-xs text-[#991B1B]"
                  >
                    <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                    <span>
                      {videoAccessDeniedMessage ||
                        'Akses video pendukung tidak tersedia untuk akun Anda.'}
                    </span>
                  </div>
                )}

                {!videoAccessDenied && videoLoadError && (
                  <div
                    data-video-load-error="participation"
                    className="w-full max-w-[900px] rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="h-4 w-4 text-[#D97706] shrink-0" aria-hidden="true" />
                      <span>{videoLoadError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void refreshStepVideos(
                          snapshot.participationId,
                          sessionTokenRef.current,
                          snapshot.circleId
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B] bg-white hover:bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] transition-colors shrink-0"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>Muat Ulang Video</span>
                    </button>
                  </div>
                )}

                {presentationEntries.map((entry, idx) => {
                  const state: DocumentRenderState = docStates[entry.docKey] || {
                    status: entry.snapshot.available ? 'loading' : 'not_uploaded',
                    doc: null,
                    pages: []
                  };
                  const range = pageLayout.rangesByDocKey[entry.docKey];
                  const isFirstAvailable = entry.docKey === firstAvailableDocKey;
                  const showMinimalSeparator = idx > 0 && state.status === 'ready' && range;
                  const stepVideo =
                    entry.step >= 1 && entry.step <= 8 ? stepVideosByStep[entry.step] : undefined;
                  const shouldRenderStepVideo = Boolean(
                    stepVideo && !videoAccessDenied && state.status !== 'loading'
                  );

                  return (
                    <div
                      key={`${snapshot.fullVersionId}-${entry.docKey}`}
                      ref={(el) => {
                        docSectionRefs.current[entry.docKey] = el;
                      }}
                      data-doc-anchor={entry.docKey}
                      data-continuous-step={entry.step}
                      className="w-full flex flex-col items-center space-y-3 sm:space-y-4"
                    >
                      {showMinimalSeparator && (
                        <div
                          aria-hidden="true"
                          className="w-full max-w-[900px] flex items-center gap-3 pt-1"
                        >
                          <div className="h-px flex-1 bg-[#D6CBE2]" />
                          <span className="text-[10px] font-semibold tracking-wide uppercase text-[#756B7D] tabular-nums">
                            {entry.label} · {entry.subtitle} ({entry.snapshot.stepVersionTag}) ·{' '}
                            {formatPageRangeLabel(range.startPage, range.endPage)}
                          </span>
                          <div className="h-px flex-1 bg-[#D6CBE2]" />
                        </div>
                      )}

                      {state.status === 'not_uploaded' && (
                        <div
                          data-doc-status="not_uploaded"
                          className="w-full max-w-[900px] flex items-center gap-3 py-1"
                        >
                          <div className="h-px flex-1 bg-[#D6CBE2]" />
                          <span className="text-[11px] font-medium text-[#756B7D] text-center">
                            {entry.label} · {entry.subtitle} — Dokumen belum tersedia
                          </span>
                          <div className="h-px flex-1 bg-[#D6CBE2]" />
                        </div>
                      )}

                      {state.status === 'loading' && (
                        <div
                          data-doc-status="loading"
                          className="w-full max-w-[900px] flex items-center justify-center gap-2 py-6 text-xs font-medium text-[#756B7D]"
                        >
                          <Loader2 className="h-4 w-4 animate-spin text-[#8B3FC7] shrink-0" />
                          <span>
                            Memuat halaman {entry.label} · {entry.subtitle} (
                            {entry.snapshot.stepVersionTag})...
                          </span>
                        </div>
                      )}

                      {state.status === 'error' && (
                        <div
                          data-doc-status="error"
                          className="w-full max-w-[900px] rounded-xl border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#991B1B]"
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#7F1D1D]">
                                {entry.label} · {entry.subtitle}
                                {state.errorCode !== 'ACCESS_DENIED' &&
                                entry.snapshot.stepVersionTag !== '-'
                                  ? ` (${entry.snapshot.stepVersionTag})`
                                  : ''}
                              </p>
                              <p className="mt-0.5 text-[#991B1B]">
                                {state.errorMessage || 'Dokumen gagal dimuat.'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {state.errorCode !== 'ACCESS_DENIED' && (
                              <button
                                type="button"
                                onClick={() => handleRetryDocument(entry)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>Coba Lagi</span>
                              </button>
                            )}
                            {state.canOpenInNewTab && state.openUrl && (
                              <a
                                href={state.openUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F8F5FD] px-2.5 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors"
                              >
                                <span>Tab Baru</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      )}

                      {state.status === 'ready' &&
                        state.doc &&
                        range &&
                        state.pages.map((pageSpec) => {
                          const globalPageNumber = range.startPage + pageSpec.pageNumber - 1;
                          return (
                            <ContinuousPdfPageCanvas
                              key={`${snapshot.fullVersionId}-${entry.docKey}-p${pageSpec.pageNumber}`}
                              docKey={entry.docKey}
                              docLabel={entry.label}
                              pageSpec={pageSpec}
                              globalPageNumber={globalPageNumber}
                              doc={state.doc!}
                              zoom={zoom}
                              baseContainerWidth={containerWidth}
                              scrollRoot={scrollContainerRef.current}
                              eager={isFirstAvailable && pageSpec.pageNumber <= 2}
                            />
                          );
                        })}

                      {shouldRenderStepVideo && stepVideo && (
                        <StepSupportingVideoSheet
                          key={`${snapshot.fullVersionId}-${entry.docKey}-video`}
                          docKey={entry.docKey}
                          step={entry.step}
                          video={stepVideo}
                          zoom={zoom}
                          baseContainerWidth={containerWidth}
                          onOpenPlayer={(vid) => setActiveVideoPlayer(vid)}
                          onRetry={() =>
                            void refreshStepVideos(
                              snapshot.participationId,
                              sessionTokenRef.current,
                              snapshot.circleId
                            )
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Circle-Compatible In-App Video Player Overlay for Full Version Supporting Videos */}
      {activeVideoPlayer && (
        <StepVideoPlayerModal
          isOpen={Boolean(activeVideoPlayer)}
          stepNumber={activeVideoPlayer.step}
          fileName={activeVideoPlayer.fileName}
          description={activeVideoPlayer.description}
          watchUrl={activeVideoPlayer.watchUrl}
          embedUrl={activeVideoPlayer.embedUrl}
          fileId={activeVideoPlayer.fileId}
          onClose={() => setActiveVideoPlayer(null)}
        />
      )}
    </div>
  );
};

export default RisalahFullVersionPreviewModal;
