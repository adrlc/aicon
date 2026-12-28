// src/components/circle/RisalahFullVersionPanel.tsx
// AICON 2027 — Circle Workspace — Risalah 8-Step — Compact Risalah Full Version Card.
// - Single unified card directly integrated into Risalah 8-Step.
// - Accurate category-specific error messages + collapsible per-step diagnostic breakdown.
// - Idempotent retry guarded against duplicate concurrent runs (never increments version).
// - Preview works for 1/8..8/8 snapshots; Unduh strictly active only when compiled artifact is ready.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  FileStack,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import type {
  CompiledFullVersionArtifact,
  RisalahFullVersionRecord,
  SourceAccessStatus,
  StepSourceValidationResult
} from '../../types/risalahFullVersion';
import { formatDateTimeId } from '../../utils/risalahDocumentVersioning';
import { getFailureSummaryForAccessStatus } from '../../utils/risalahFullVersionEngine';
import {
  compileFullVersionSnapshot,
  loadCachedCompiledArtifact,
  triggerArtifactDownload
} from '../../services/risalahFullVersionCompiler';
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
  /** Read-only RBAC mode (e.g. Facilitator Workspace): zero mutations, no manual recompile button */
  readOnly?: boolean;
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  accessDeniedMessage?: string | null;
  /** Optional: hide the green "Kompilasi Berhasil" status badge (e.g. Facilitator Workspace) */
  hideCompiledSuccessBadge?: boolean;
}

interface CompilationFailureState {
  primaryStatus: SourceAccessStatus;
  summary: string;
  failedSteps: StepSourceValidationResult[];
  fallbackDiagnostics: string[];
}

export const RisalahFullVersionPanel: React.FC<RisalahFullVersionPanelProps> = ({
  snapshots,
  loading,
  onUpdateCompilationState,
  onShowNotice,
  readOnly = false,
  actorRole,
  actorEmployeeId,
  accessDeniedMessage = null,
  hideCompiledSuccessBadge = false
}) => {
  const latestSnapshot = snapshots[0] || null;
  const previousSnapshot = snapshots.length >= 2 ? snapshots[1] : null;

  const [viewingPrevious, setViewingPrevious] = useState(false);
  const [compilingVersionId, setCompilingVersionId] = useState<string | null>(null);
  const [artifactsByVersionId, setArtifactsByVersionId] = useState<
    Record<string, CompiledFullVersionArtifact>
  >({});
  const [failureByVersionId, setFailureByVersionId] = useState<
    Record<string, CompilationFailureState>
  >({});
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const attemptedAutoCompileRef = useRef<Set<string>>(new Set());

  const latestId = latestSnapshot?.fullVersionId || null;
  useEffect(() => {
    setViewingPrevious(false);
    setShowDiagnostics(false);
  }, [latestId]);

  const activeSnapshot = useMemo(() => {
    if (!latestSnapshot) return null;
    if (viewingPrevious && previousSnapshot) return previousSnapshot;
    return latestSnapshot;
  }, [latestSnapshot, previousSnapshot, viewingPrevious]);

  const isViewingLatest = Boolean(
    activeSnapshot && latestSnapshot && activeSnapshot.fullVersionId === latestSnapshot.fullVersionId
  );

  const runCompilation = useCallback(
    async (
      target: RisalahFullVersionRecord,
      options?: { forceRecompile?: boolean }
    ): Promise<CompiledFullVersionArtifact | null> => {
      const forceRecompile = Boolean(options?.forceRecompile);
      if (readOnly && forceRecompile) {
        return null;
      }

      if (!forceRecompile && !readOnly) {
        const cached = await loadCachedCompiledArtifact(target);
        if (cached) {
          setArtifactsByVersionId((prev) => ({
            ...prev,
            [target.fullVersionId]: cached
          }));
          setFailureByVersionId((prev) => {
            if (!prev[target.fullVersionId]) return prev;
            const copy = { ...prev };
            delete copy[target.fullVersionId];
            return copy;
          });
          if (onUpdateCompilationState && target.compilationStatus !== 'BERHASIL_DIKOMPILASI') {
            await onUpdateCompilationState({
              fullVersionId: target.fullVersionId,
              compilationStatus: 'BERHASIL_DIKOMPILASI',
              compiledFormat: cached.format,
              compiledFileName: cached.fileName,
              compiledAt: cached.compiledAt,
              compiledPageCount: cached.pageCount,
              compilationError: '',
              compilationNote: cached.warnings.join(' ')
            });
          }
          return cached;
        }
      }

      // In read-only mode, strictly respect an already-failed persisted compilation status
      // instead of regenerating or mutating the Circle's snapshot status.
      if (readOnly && target.compilationStatus === 'GAGAL_DIKOMPILASI') {
        return null;
      }

      setCompilingVersionId(target.fullVersionId);
      setFailureByVersionId((prev) => {
        if (!prev[target.fullVersionId]) return prev;
        const copy = { ...prev };
        delete copy[target.fullVersionId];
        return copy;
      });

      const result = await compileFullVersionSnapshot(target, {
        readOnly,
        actorRole,
        actorEmployeeId
      });
      setCompilingVersionId((curr) => (curr === target.fullVersionId ? null : curr));

      if (!result.ok || !result.artifact) {
        const primaryStatus: SourceAccessStatus = result.primaryFailureStatus || 'DOWNLOAD_FAILED';
        const summary =
          result.error || getFailureSummaryForAccessStatus(primaryStatus);
        const failedSteps = (result.validationResults || []).filter(
          (v) => v.status !== 'ACCESSIBLE'
        );
        const fallbackDiagnostics =
          result.diagnosticDetails && result.diagnosticDetails.length > 0
            ? result.diagnosticDetails
            : [summary];

        setFailureByVersionId((prev) => ({
          ...prev,
          [target.fullVersionId]: {
            primaryStatus,
            summary,
            failedSteps,
            fallbackDiagnostics
          }
        }));

        if (!readOnly && onUpdateCompilationState) {
          await onUpdateCompilationState({
            fullVersionId: target.fullVersionId,
            compilationStatus: 'GAGAL_DIKOMPILASI',
            compiledFormat: 'NONE',
            compilationError: fallbackDiagnostics.join(' | ')
          });
        }
        return null;
      }

      const artifact = result.artifact;
      setArtifactsByVersionId((prev) => ({
        ...prev,
        [target.fullVersionId]: artifact
      }));

      if (!readOnly && onUpdateCompilationState) {
        await onUpdateCompilationState({
          fullVersionId: target.fullVersionId,
          compilationStatus: 'BERHASIL_DIKOMPILASI',
          compiledFormat: artifact.format,
          compiledFileName: artifact.fileName,
          compiledAt: artifact.compiledAt,
          compiledPageCount: artifact.pageCount,
          compilationError: '',
          compilationNote: artifact.warnings.join(' ')
        });
      }

      return artifact;
    },
    [onUpdateCompilationState, readOnly, actorRole, actorEmployeeId]
  );

  // Automatically hydrate or compile active snapshot in background (idempotent & deduplicated)
  useEffect(() => {
    const hasAnyDoc = Boolean(
      activeSnapshot && (activeSnapshot.uploadedStepsCount > 0 || activeSnapshot.abstractDoc?.available)
    );
    if (!activeSnapshot || !hasAnyDoc) return;
    if (artifactsByVersionId[activeSnapshot.fullVersionId]) return;
    if (attemptedAutoCompileRef.current.has(activeSnapshot.fullVersionId)) return;
    if (readOnly && activeSnapshot.compilationStatus === 'GAGAL_DIKOMPILASI') return;

    attemptedAutoCompileRef.current.add(activeSnapshot.fullVersionId);
    void runCompilation(activeSnapshot, { forceRecompile: false });
  }, [activeSnapshot, artifactsByVersionId, runCompilation, readOnly]);

  const activeArtifact = activeSnapshot
    ? artifactsByVersionId[activeSnapshot.fullVersionId] || null
    : null;

  const activeFailure = useMemo<CompilationFailureState | null>(() => {
    if (!activeSnapshot) return null;
    const runtimeFailure = failureByVersionId[activeSnapshot.fullVersionId];
    if (runtimeFailure) return runtimeFailure;

    // Reflect persisted Circle compilation failure truthfully in read-only mode
    if (readOnly && !activeArtifact && activeSnapshot.compilationStatus === 'GAGAL_DIKOMPILASI') {
      const rawLines = String(activeSnapshot.compilationError || '')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        primaryStatus: 'DOWNLOAD_FAILED',
        summary:
          'Kompilasi Risalah Full Version pada snapshot ini belum berhasil diselesaikan oleh sistem.',
        failedSteps: [],
        fallbackDiagnostics:
          rawLines.length > 0
            ? rawLines
            : ['Dokumen hasil kompilasi belum tersedia untuk snapshot ini.']
      };
    }

    return null;
  }, [activeSnapshot, failureByVersionId, readOnly, activeArtifact]);

  const isCompiling = Boolean(
    activeSnapshot && compilingVersionId === activeSnapshot.fullVersionId
  );

  const handlePreview = async () => {
    const hasAnyDoc = Boolean(
      activeSnapshot && (activeSnapshot.uploadedStepsCount > 0 || activeSnapshot.abstractDoc?.available)
    );
    if (!activeSnapshot || !hasAnyDoc || isCompiling) return;
    if (activeArtifact) {
      setPreviewOpen(true);
      return;
    }
    if (readOnly && (activeFailure || activeSnapshot.compilationStatus === 'GAGAL_DIKOMPILASI')) {
      // Allow read-only inspection of available uploaded steps in the immutable snapshot without recompiling
      setPreviewOpen(true);
      return;
    }
    const compiled = await runCompilation(activeSnapshot, { forceRecompile: false });
    if (compiled || readOnly) {
      setPreviewOpen(true);
    }
  };

  const handleDownload = () => {
    if (!activeSnapshot || !activeArtifact || isCompiling) return;
    triggerArtifactDownload(activeArtifact.blob, activeArtifact.fileName);
    onShowNotice(`Risalah Full Version ${activeSnapshot.versionTag} berhasil diunduh.`);
  };

  const handleRetryCompile = async () => {
    if (readOnly || !activeSnapshot || isCompiling) return;
    setShowDiagnostics(false);
    await runCompilation(activeSnapshot, { forceRecompile: true });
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
  const hasAnySnapshotDoc =
    activeSnapshot.uploadedStepsCount > 0 || Boolean(activeSnapshot.abstractDoc?.available);
  const canPreview = hasAnySnapshotDoc && !isCompiling;
  const canDownload = Boolean(activeArtifact) && !isCompiling && !activeFailure;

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
                {!hideCompiledSuccessBadge &&
                  readOnly &&
                  !isCompiling &&
                  activeArtifact &&
                  !activeFailure && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#C6F0D8] bg-[#E6F8EE] px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>Kompilasi Berhasil</span>
                    </span>
                  )}
                {readOnly && !isCompiling && activeFailure && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#F7C6C6] bg-[#FDECEC] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>Kompilasi Gagal</span>
                  </span>
                )}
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

          {/* Right: Action Hierarchy (Preview | Unduh) */}
          <div className="flex items-center gap-2.5 shrink-0 pt-1 md:pt-0">
            <button
              type="button"
              disabled={!canPreview}
              onClick={() => void handlePreview()}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FD] disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#4B1C75] transition-colors"
            >
              {isCompiling ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#8B3FC7]" />
              ) : (
                <Eye className="h-4 w-4 text-[#8B3FC7]" />
              )}
              <span>Preview</span>
            </button>

            <button
              type="button"
              disabled={!canDownload}
              onClick={handleDownload}
              title={
                !canDownload
                  ? isCompiling
                    ? 'Menyiapkan dokumen hasil kompilasi...'
                    : 'Unduh tersedia setelah kompilasi dokumen berhasil.'
                  : `Unduh Risalah Full Version ${activeSnapshot.versionTag}`
              }
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] disabled:bg-[#E8E1EF] disabled:text-[#756B7D] disabled:cursor-not-allowed px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
            >
              {isCompiling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Unduh</span>
            </button>
          </div>
        </div>

        {/* Contextual Compilation Error Banner (Specific Root-Cause Copy + Structured Diagnostics) */}
        {activeFailure && !isCompiling && (
          <div className="mt-4 rounded-xl border border-[#F7C6C6] bg-[#FDECEC] px-4 py-3 text-xs text-[#991B1B] space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" />
                <p className="leading-relaxed font-medium">{activeFailure.summary}</p>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  disabled={isCompiling}
                  onClick={() => void handleRetryCompile()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white transition-colors shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Coba Kompilasi Ulang</span>
                </button>
              )}
            </div>

            {(activeFailure.failedSteps.length > 0 ||
              activeFailure.fallbackDiagnostics.length > 0) && (
              <div className="pt-1.5 border-t border-[#F7C6C6]/70">
                <button
                  type="button"
                  onClick={() => setShowDiagnostics((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#991B1B] hover:underline"
                >
                  <span>
                    Detail diagnostik (
                    {activeFailure.failedSteps.length || activeFailure.fallbackDiagnostics.length}{' '}
                    dokumen)
                  </span>
                  {showDiagnostics ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showDiagnostics && (
                  <ul className="mt-2 space-y-1.5 text-[11px] text-[#7F1D1D]">
                    {activeFailure.failedSteps.length > 0
                      ? activeFailure.failedSteps.map((st) => (
                          <li
                            key={`${st.step}-${st.stepVersionTag}`}
                            className="flex flex-wrap items-baseline gap-1.5 leading-snug"
                          >
                            <span className="font-bold tabular-nums">
                              {st.step === 0 ? `Abstrak (${st.stepVersionTag})` : `Step ${st.step} (${st.stepVersionTag})`}
                            </span>
                            <span className="inline-flex items-center rounded border border-[#F7C6C6] bg-white px-1.5 py-0.25 text-[10px] font-semibold text-[#991B1B]">
                              {st.statusLabel}
                            </span>
                            <span>— {st.reason}</span>
                          </li>
                        ))
                      : activeFailure.fallbackDiagnostics.map((line, idx) => (
                          <li key={idx} className="leading-snug">
                            • {line}
                          </li>
                        ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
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
                onClick={() => {
                  setViewingPrevious(true);
                  setShowDiagnostics(false);
                }}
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
                onClick={() => {
                  setViewingPrevious(false);
                  setShowDiagnostics(false);
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-[#4B1C75] hover:text-[#8B3FC7] transition-colors shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke {latestSnapshot.versionTag} (Terbaru)</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Interactive Compiled Full Version Preview Modal */}
      <RisalahFullVersionPreviewModal
        isOpen={previewOpen}
        snapshot={activeSnapshot}
        artifact={activeArtifact}
        onClose={() => setPreviewOpen(false)}
        onDownloadArtifact={(art) => {
          triggerArtifactDownload(art.blob, art.fileName);
          onShowNotice(`Risalah Full Version ${art.versionTag} berhasil diunduh.`);
        }}
      />
    </section>
  );
};

export default RisalahFullVersionPanel;
