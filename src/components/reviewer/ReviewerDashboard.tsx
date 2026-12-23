// src/components/reviewer/ReviewerDashboard.tsx
// Facilitator QCC Workspace Dashboard (AICON 2027 Ube Purple Enterprise).
// Features Overview (KPIs, Circle table, Progress Donut, Menunggu Review) and
// Data Circle (Risalah Step 1-8 PDF/PPT preview from Google Drive & Review/Feedback submission).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  History,
  Home,
  Info,
  KeyRound,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Presentation,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  User,
  Users,
  X
} from 'lucide-react';
import { AiconLogo } from '../AiconLogo';
import { UbeLoadingState } from '../common/UbeLoadingState';
import { UbeSelect } from '../common/UbeSelect';
import { DocumentVersionHistoryModal } from '../common/DocumentVersionHistoryModal';
import { SidebarToggleButton } from '../common/SidebarToggleButton';
import {
  RisalahStepProgress,
  computeStepProgressMetrics,
  type RisalahStepProgressItem,
  type StepProgressMetrics
} from '../common/RisalahStepProgress';
import {
  type CircleCompletionStatus,
  type CircleCompletionStatusResult,
  type DocumentTypeGroup,
  evaluateCircleCompletionStatus,
  evaluateFacilitatorEightStepWorkflow,
  formatDateShortId,
  formatDateTimeId,
  formatFileSize,
  normalizeGasReviews
} from '../../utils/risalahDocumentVersioning';
import { CircleUser } from '../../types/circle';
import { type CanonicalStepFilter } from '../../types/risalahDomain';
import {
  gasChangePassword,
  gasGetReviewerCircles,
  gasSubmitReviewerDecision,
  isGasBackendConfigured,
  type GasEvidenceFile,
  type GasReviewRecord,
  type GasReviewerCircleItem
} from '../../services/gasApi';
import {
  computeCircleStatusFingerprint,
  emitStatusSyncEvent,
  mergeEvidenceFilesIdempotent,
  mergeReviewRecordsIdempotent,
  startResilientBackgroundSync,
  subscribeStatusSync
} from '../../services/realtimeStatusSync';
import { normalizeFacilitatorEmpKey } from '../../services/facilitatorReassignmentService';
import type { RisalahFullVersionRecord } from '../../types/risalahFullVersion';
import { loadFullVersionsReadOnlyForCircle } from '../../services/risalahFullVersionStore';
import type { HcQccSettings } from '../../types/hcSettings';
import {
  loadHcQccSettings,
  readLocalHcSettings,
  subscribeHcQccSettings
} from '../../services/hcSettingsService';
import { evaluateCircleHealth } from '../committee/circleHealthUtils';
import { RisalahFullVersionPanel } from '../circle/RisalahFullVersionPanel';

interface ReviewerDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
}

type ReviewerTab = 'overview' | 'data-circle';

const STEP_TITLES: Record<number, string> = {
  1: 'Menentukan Tema',
  2: 'Analisa Kondisi yang Ada',
  3: 'Menetapkan Target',
  4: 'Analisa Sebab Akibat',
  5: 'Rencana Penanggulangan',
  6: 'Penanggulangan',
  7: 'Evaluasi Hasil',
  8: 'Standarisasi dan Rencana Berikutnya'
};

const FACILITATOR_STEP_META: Record<number, { title: string; description: string }> = {
  1: {
    title: 'Menentukan Tema',
    description:
      'Tinjau dokumen Risalah Step 1 (penentuan tema, KPI, pernyataan masalah, dan latar belakang) dalam format PDF atau PPT.'
  },
  2: {
    title: 'Analisis Kondisi yang Ada',
    description:
      'Tinjau dokumen Risalah Step 2 (alur proses, observasi lapangan 4M+1E, dan data kondisi aktual) dalam format PDF atau PPT.'
  },
  3: {
    title: 'Menetapkan Target',
    description:
      'Tinjau dokumen Risalah Step 3 (penetapan target utama, baseline, dan indikator pendukung) dalam format PDF atau PPT.'
  },
  4: {
    title: 'Analisis Sebab Akibat',
    description:
      'Tinjau dokumen Risalah Step 4 (fishbone / Why-Why analysis dan verifikasi akar penyebab) dalam format PDF atau PPT.'
  },
  5: {
    title: 'Rencana Penanggulangan',
    description:
      'Tinjau dokumen Risalah Step 5 (alternatif solusi dan rencana penanggulangan 5W2H) dalam format PDF atau PPT.'
  },
  6: {
    title: 'Penerapan Program',
    description:
      'Tinjau dokumen Risalah Step 6 (pelaksanaan perbaikan, uji coba, dan perbandingan before-after) dalam format PDF atau PPT.'
  },
  7: {
    title: 'Evaluasi Hasil',
    description:
      'Tinjau dokumen Risalah Step 7 (pencapaian target, dampak langsung, dan manfaat QCDSMPE) dalam format PDF atau PPT.'
  },
  8: {
    title: 'Standardisasi dan Rencana Selanjutnya',
    description:
      'Tinjau dokumen Risalah Step 8 (standarisasi SOP/WI, sosialisasi, monitoring, dan rencana selanjutnya) dalam format PDF atau PPT.'
  }
};

function isPptFile(fileName: string, mimeType: string): boolean {
  const lower = String(fileName || '').toLowerCase();
  return (
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    String(mimeType || '').includes('presentation') ||
    String(mimeType || '').includes('powerpoint')
  );
}

function countUploadedSteps(files: GasEvidenceFile[]): number {
  const set = new Set<number>();
  files.forEach(f => {
    const s = Number(f.step || 1);
    if (s >= 1 && s <= 8) set.add(s);
  });
  return set.size;
}

function computeReviewerCirclesFingerprint(list: GasReviewerCircleItem[]): string {
  return list
    .map(c =>
      [
        c.participation.participationId,
        c.participation.circleId || '',
        c.participation.circleNameSnapshot || '',
        c.participation.updatedAt || '',
        c.members.length,
        computeCircleStatusFingerprint(c.files, c.reviews)
      ].join(':')
    )
    .join('||');
}

function readFacilitatorUrlState(): {
  tab: ReviewerTab;
  circlePid: string | null;
  step: number;
} {
  if (typeof window === 'undefined') {
    return { tab: 'overview', circlePid: null, step: 1 };
  }
  const params = new URLSearchParams(window.location.search);
  const rawCircle = (params.get('circle') || '').trim();
  const rawTab = (params.get('tab') || '').trim();
  const rawStep = Number(params.get('step') || '1');
  const step = Number.isInteger(rawStep) && rawStep >= 1 && rawStep <= 8 ? rawStep : 1;
  const tab: ReviewerTab = rawTab === 'data-circle' || rawCircle ? 'data-circle' : 'overview';
  return {
    tab,
    circlePid: tab === 'data-circle' && rawCircle ? rawCircle : null,
    step
  };
}

function syncFacilitatorUrl(
  tab: ReviewerTab,
  circlePid: string | null,
  step: number
): void {
  if (typeof window === 'undefined' || window.location.pathname !== '/facilitator') return;
  const params = new URLSearchParams();
  if (tab === 'data-circle') {
    params.set('tab', 'data-circle');
    if (circlePid) {
      params.set('circle', circlePid);
      if (step >= 1 && step <= 8) {
        params.set('step', String(step));
      }
    }
  }
  const nextSearch = params.toString();
  const nextUrl = nextSearch ? `/facilitator?${nextSearch}` : '/facilitator';
  const currentUrl = `${window.location.pathname}${window.location.search}`;
  if (currentUrl !== nextUrl) {
    window.history.replaceState(null, '', nextUrl);
  }
}

function getInitials(name: string): string {
  const parts = String(name || 'US')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function parseValidTimestampMs(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

function getLatestCircleActivityMs(circle: GasReviewerCircleItem): number | null {
  let maxMs: number | null = null;
  const consider = (iso?: string | null) => {
    const ms = parseValidTimestampMs(iso);
    if (ms !== null && (maxMs === null || ms > maxMs)) {
      maxMs = ms;
    }
  };

  circle.files.forEach(file => consider(file.uploadedAt));
  circle.reviews.forEach(rev => consider(rev.timestamp));
  circle.members.forEach(item => consider(item.member?.addedAt));
  consider(circle.participation.updatedAt);
  consider(circle.participation.createdAt);

  return maxMs;
}

function formatRelativeActivityTime(activityMs: number | null, nowMs: number): string {
  if (activityMs === null) return '-';
  const diffSec = Math.max(0, Math.floor((nowMs - activityMs) / 1000));
  if (diffSec < 60) return 'Baru saja';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Kemarin';
  if (diffDays < 30) return `${diffDays} hari lalu`;

  return formatDateShortId(new Date(activityMs).toISOString());
}

export const ReviewerDashboard: React.FC<ReviewerDashboardProps> = ({
  user,
  onSignOut,
  onGoToPublic
}) => {
  const role = 'FACILITATOR' as const;
  const roleTitle = 'Fasilitator';
  const displayName = user.circleName || user.username;
  const initials = getInitials(displayName);

  const initialUrlState = useMemo(() => readFacilitatorUrlState(), []);

  const [activeTab, setActiveTab] = useState<ReviewerTab>(initialUrlState.tab);
  const [isDataCircleSubmenuOpen, setIsDataCircleSubmenuOpen] = useState<boolean>(
    initialUrlState.tab === 'data-circle'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aicon_facilitator_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('aicon_facilitator_sidebar_collapsed', String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [focusStepTarget, setFocusStepTarget] = useState<number | null>(null);
  const [activeFacStep, setActiveFacStep] = useState<number>(initialUrlState.step);
  const [mobileStepListOpen, setMobileStepListOpen] = useState(false);

  // Facilitator account modals (triggered from bottom-left profile dropdown)
  const [isFacProfileModalOpen, setIsFacProfileModalOpen] = useState(false);
  const [isFacPasswordModalOpen, setIsFacPasswordModalOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest('[data-facilitator-profile-menu="true"]')) {
        setProfileMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [role, profileMenuOpen]);

  const handleFacilitatorPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);

    if (!oldPassword) {
      setPwFeedback({ type: 'error', message: 'Masukkan kata sandi saat ini.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwFeedback({ type: 'error', message: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwFeedback({ type: 'error', message: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }

    setPwSubmitting(true);
    const res = await gasChangePassword({
      userId: user.userId,
      oldPassword,
      newPassword
    });
    setPwSubmitting(false);

    if (res.ok) {
      setPwFeedback({
        type: 'success',
        message: res.data?.message || 'Kata sandi berhasil diperbarui.'
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } else {
      setPwFeedback({
        type: 'error',
        message: res.error || 'Gagal memperbarui kata sandi. Periksa kata sandi saat ini.'
      });
    }
  };

  const [circles, setCircles] = useState<GasReviewerCircleItem[]>([]);
  const [hcSettings, setHcSettings] = useState<HcQccSettings>(() => readLocalHcSettings());
  const [selectedPid, setSelectedPid] = useState<string | null>(initialUrlState.circlePid);
  const [detailPid, setDetailPid] = useState<string | null>(initialUrlState.circlePid);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<CanonicalStepFilter>('ALL');
  const [sortBy, setSortBy] = useState<'progress_desc' | 'progress_asc' | 'name_asc' | 'id_asc'>('progress_desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 8;

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Real-time synchronization guards (monotonic sequence + fingerprint diffing to avoid flicker)
  const syncSeqRef = useRef(0);
  const foregroundLoadInFlightRef = useRef(false);
  const circlesFingerprintRef = useRef('');
  const syncControllerRef = useRef<{ triggerNow: () => void; stop: () => void } | null>(null);
  const detailPidRef = useRef<string | null>(initialUrlState.circlePid);
  detailPidRef.current = detailPid;

  // Per-step review/approval comment state (only used inside filled Risalah step cards)
  const [stepComments, setStepComments] = useState<Record<number, string>>({});
  const [stepCommentErrors, setStepCommentErrors] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittingStep, setSubmittingStep] = useState<number | null>(null);

  // Load & subscribe to HC Pendampingan schedule so Status Progres (Selesai / On Track / Terlambat) stays synced
  useEffect(() => {
    let active = true;
    void loadHcQccSettings().then(result => {
      if (!active) return;
      setHcSettings(result.settings);
    });
    const unsubscribe = subscribeHcQccSettings(updated => {
      setHcSettings(updated);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Inline Drive preview modal & read-only Version History drawer
  const [previewFile, setPreviewFile] = useState<{
    fileId: string;
    fileName: string;
    viewUrl: string;
    step: number;
  } | null>(null);
  const [historyGroup, setHistoryGroup] = useState<DocumentTypeGroup | null>(null);

  const loadCircles = useCallback(
    async (options?: { silent?: boolean }): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      // Never let background polling supersede an active foreground/initial load
      if (silent && foregroundLoadInFlightRef.current) {
        return true;
      }

      const reqSeq = ++syncSeqRef.current;

      if (!silent) {
        foregroundLoadInFlightRef.current = true;
        setLoading(true);
        setErrorMsg(null);
      }

      try {
        const empId = user.leaderEmployeeId || user.username;
        const res = await gasGetReviewerCircles({ employeeId: empId, role });

        // Ignore out-of-order stale responses
        if (reqSeq !== syncSeqRef.current) {
          return true;
        }

        if (!res.ok || !res.data) {
          if (!silent) {
            setErrorMsg(res.error || 'Gagal memuat daftar Circle dari Google Sheets.');
          }
          return false;
        }

        const incomingCircles = res.data.circles;
        const nextFingerprint = computeReviewerCirclesFingerprint(incomingCircles);

        if (!silent || nextFingerprint !== circlesFingerprintRef.current) {
          circlesFingerprintRef.current = nextFingerprint;
          setCircles(incomingCircles);
          if (incomingCircles.length > 0) {
            setSelectedPid(prev =>
              prev && incomingCircles.some(c => c.participation.participationId === prev)
                ? prev
                : incomingCircles[0].participation.participationId
            );
          } else {
            setSelectedPid(null);
          }
          const activeDetail = detailPidRef.current;
          if (
            activeDetail &&
            !incomingCircles.some(c => c.participation.participationId === activeDetail)
          ) {
            setDetailPid(null);
            setNotice('Circle tidak ditemukan atau tidak lagi berada dalam daftar pendampingan Anda.');
          }
        }

        return true;
      } catch {
        if (reqSeq === syncSeqRef.current && !silent) {
          setErrorMsg('Terjadi kendala saat memuat data Circle. Silakan coba lagi.');
        }
        return false;
      } finally {
        if (reqSeq === syncSeqRef.current) {
          if (!silent) {
            foregroundLoadInFlightRef.current = false;
          }
          // Always clear loading overlay when the latest request completes
          setLoading(false);
        }
      }
    },
    [user.leaderEmployeeId, user.username, role]
  );

  // Close Data Circle submodule automatically whenever navigating outside Data Circle
  useEffect(() => {
    if (activeTab !== 'data-circle') {
      setIsDataCircleSubmenuOpen(false);
    }
  }, [activeTab]);

  // Persist active Data Circle & Step context in URL query so page refresh retains state
  useEffect(() => {
    syncFacilitatorUrl(activeTab, detailPid, activeFacStep);
  }, [activeTab, detailPid, activeFacStep]);

  useEffect(() => {
    void loadCircles({ silent: false });
  }, [loadCircles]);

  // Real-time multi-workspace synchronization:
  // 1. Instant cross-tab reactivity when Circle Leader uploads/re-uploads or another session submits review
  // 2. Resilient adaptive background re-sync (visibility, focus, reconnect, 8s visible polling)
  useEffect(() => {
    const controller = startResilientBackgroundSync({
      baseIntervalMs: 10000,
      minGapMs: 3000,
      maxBackoffMs: 60000,
      enabled: isGasBackendConfigured(),
      onSync: () => loadCircles({ silent: true })
    });
    syncControllerRef.current = controller;

    const unsubscribe = subscribeStatusSync(event => {
      if (event.type === 'DOCUMENT_UPLOADED' && event.evidence) {
        const incomingFile = event.evidence as GasEvidenceFile;
        circlesFingerprintRef.current = '';
        setCircles(prev =>
          prev.map(c => {
            if (c.participation.participationId !== event.participationId) return c;
            return {
              ...c,
              files: mergeEvidenceFilesIdempotent(c.files, [incomingFile])
            };
          })
        );
        controller.triggerNow();
        return;
      }

      if (event.type === 'REVIEW_SUBMITTED' && event.records && event.records.length > 0) {
        circlesFingerprintRef.current = '';
        setCircles(prev =>
          prev.map(c => {
            if (c.participation.participationId !== event.participationId) return c;
            return {
              ...c,
              reviews: mergeReviewRecordsIdempotent(c.reviews, event.records!)
            };
          })
        );
        controller.triggerNow();
        return;
      }

      if (event.type === 'FACILITATOR_REASSIGNED') {
        circlesFingerprintRef.current = '';
        if (role === 'FACILITATOR') {
          const myEmpKey = normalizeFacilitatorEmpKey(user.leaderEmployeeId || user.username);
          const prevFacKey = normalizeFacilitatorEmpKey(event.previousFacilitatorId);
          const nextFacKey = normalizeFacilitatorEmpKey(event.newFacilitatorId);

          if (myEmpKey && prevFacKey && myEmpKey === prevFacKey) {
            setCircles(prev =>
              prev.filter(c => c.participation.participationId !== event.participationId)
            );
            setSelectedPid(prev => (prev === event.participationId ? null : prev));
            if (detailPidRef.current === event.participationId) {
              setDetailPid(null);
            }
            setNotice(
              `Pendampingan Circle "${event.circleName || event.participationId}" telah dialihkan ke Facilitator ${event.newFacilitatorName || event.newFacilitatorId || 'baru'}.`
            );
          } else if (myEmpKey && nextFacKey && myEmpKey === nextFacKey) {
            setNotice(
              `Circle "${event.circleName || event.participationId}" kini ditugaskan kepada Anda sebagai Facilitator. Memuat data terbaru...`
            );
          }
        }
        controller.triggerNow();
        return;
      }

      if (event.type === 'WORKSPACE_REFRESH_REQUESTED') {
        controller.triggerNow();
      }
    });

    return () => {
      unsubscribe();
      controller.stop();
      syncControllerRef.current = null;
    };
  }, [loadCircles, role, user.leaderEmployeeId, user.username]);

  // Live relative clock tick for Facilitator Overview "Update Terakhir"
  useEffect(() => {
    if (activeTab !== 'overview') return;
    setNowTick(Date.now());
    const timerId = window.setInterval(() => {
      setNowTick(Date.now());
    }, 30000);
    return () => window.clearInterval(timerId);
  }, [activeTab]);

  // Smooth scroll to target step when navigating from "Menunggu Review" CTA
  useEffect(() => {
    if (activeTab !== 'data-circle' || !detailPid || !focusStepTarget) return;
    if (focusStepTarget >= 1 && focusStepTarget <= 8) {
      setActiveFacStep(focusStepTarget);
    }
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`reviewer-step-card-${focusStepTarget}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setFocusStepTarget(null);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activeTab, detailPid, focusStepTarget]);

  const selectedCircle = useMemo(
    () => circles.find(c => c.participation.participationId === selectedPid) || null,
    [circles, selectedPid]
  );

  // Facilitator Read-Only Risalah Full Version state (strictly isolated per assigned Circle)
  const [facFullVersions, setFacFullVersions] = useState<RisalahFullVersionRecord[]>([]);
  const [facFullVersionsLoading, setFacFullVersionsLoading] = useState(false);
  const [facFullVersionsAccessError, setFacFullVersionsAccessError] = useState<string | null>(null);

  const selectedCircleFilesSignature = useMemo(() => {
    if (!selectedCircle) return '';
    return selectedCircle.files.map(f => `${f.evidenceId || f.fileId || f.fileName}:${f.step}:${f.uploadedAt}`).join('|');
  }, [selectedCircle]);

  useEffect(() => {
    if (role !== 'FACILITATOR' || !detailPid || !selectedCircle) {
      setFacFullVersions([]);
      setFacFullVersionsLoading(false);
      setFacFullVersionsAccessError(null);
      return;
    }

    // Strict client-side authority verification: Circle must belong to this Facilitator's assigned list
    const pid = selectedCircle.participation.participationId;
    const isAssignedToFacilitator = circles.some(c => c.participation.participationId === pid);
    if (!isAssignedToFacilitator) {
      setFacFullVersions([]);
      setFacFullVersionsLoading(false);
      setFacFullVersionsAccessError(
        'Akses ditolak: Circle ini berada di luar kewenangan pendampingan Anda.'
      );
      return;
    }

    let cancelled = false;
    setFacFullVersions([]);
    setFacFullVersionsAccessError(null);
    setFacFullVersionsLoading(true);

    void loadFullVersionsReadOnlyForCircle({
      participationId: pid,
      circleId: selectedCircle.participation.circleId,
      circleName: selectedCircle.participation.circleNameSnapshot,
      allFiles: selectedCircle.files,
      actorRole: 'FACILITATOR',
      actorEmployeeId: user.leaderEmployeeId || user.username
    })
      .then(result => {
        if (cancelled) return;
        if (!result.ok && result.accessDenied) {
          setFacFullVersions([]);
          setFacFullVersionsAccessError(
            result.error || 'Akses ditolak: Circle ini berada di luar kewenangan pendampingan Anda.'
          );
          return;
        }
        setFacFullVersions(result.snapshots);
      })
      .finally(() => {
        if (!cancelled) {
          setFacFullVersionsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    role,
    detailPid,
    selectedCircle?.participation.participationId,
    selectedCircle?.participation.circleId,
    selectedCircle?.participation.circleNameSnapshot,
    selectedCircleFilesSignature,
    circles,
    user.leaderEmployeeId,
    user.username
  ]);

  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    circles.forEach(c => {
      const dept = String(c.participation.departemen || '').trim();
      if (dept) set.add(dept);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [circles]);

  // Single authoritative evaluation map shared identically by Overview, Data Circle directory, and Detail view
  const circleEvaluationsByPid = useMemo(() => {
    const map = new Map<string, CircleCompletionStatusResult>();
    circles.forEach(circle => {
      const normalizedRevs = normalizeGasReviews(circle.reviews);
      map.set(
        circle.participation.participationId,
        evaluateCircleCompletionStatus(circle.files, normalizedRevs)
      );
    });
    return map;
  }, [circles]);

  const getCircleEval = useCallback(
    (circle: GasReviewerCircleItem): CircleCompletionStatusResult => {
      return (
        circleEvaluationsByPid.get(circle.participation.participationId) ||
        evaluateCircleCompletionStatus(circle.files, normalizeGasReviews(circle.reviews))
      );
    },
    [circleEvaluationsByPid]
  );

  const filteredCircles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = circles.filter(item => {
      const p = item.participation;
      if (departmentFilter !== 'ALL' && String(p.departemen || '').trim() !== departmentFilter) {
        return false;
      }
      if (statusFilter !== 'ALL') {
        const evalRes = getCircleEval(item);
        if (statusFilter === 'BELUM_SUBMIT' && evalRes.canonicalStatus !== 'BELUM_SUBMIT') {
          return false;
        }
        if (statusFilter === 'BELUM_APPROVE' && evalRes.canonicalStatus !== 'BELUM_APPROVE') {
          return false;
        }
        if (
          statusFilter === 'BELUM_DIREVIEW' &&
          !(
            evalRes.canonicalStatus === 'BELUM_APPROVE' &&
            evalRes.canonicalSubStatus === 'BELUM_DIREVIEW'
          )
        ) {
          return false;
        }
        if (
          statusFilter === 'REVISI' &&
          !(
            evalRes.canonicalStatus === 'BELUM_APPROVE' &&
            evalRes.canonicalSubStatus === 'REVISI'
          )
        ) {
          return false;
        }
        if (statusFilter === 'APPROVED' && evalRes.canonicalStatus !== 'APPROVED') {
          return false;
        }
      }
      if (!q) return true;
      return (
        String(p.circleNameSnapshot || '').toLowerCase().includes(q) ||
        String(p.circleId || '').toLowerCase().includes(q) ||
        String(p.departemen || '').toLowerCase().includes(q) ||
        String(item.leaderEmployee?.namaLengkap || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'progress_desc') {
        return getCircleEval(b).progressPct - getCircleEval(a).progressPct;
      }
      if (sortBy === 'progress_asc') {
        return getCircleEval(a).progressPct - getCircleEval(b).progressPct;
      }
      if (sortBy === 'name_asc') {
        return String(a.participation.circleNameSnapshot || '').localeCompare(
          String(b.participation.circleNameSnapshot || '')
        );
      }
      return String(a.participation.circleId || '').localeCompare(
        String(b.participation.circleId || '')
      );
    });
  }, [circles, searchQuery, departmentFilter, statusFilter, sortBy, getCircleEval]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, departmentFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCircles.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCircles = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCircles.slice(start, start + PAGE_SIZE);
  }, [filteredCircles, safePage]);

  const getCircleStepItems = useCallback(
    (evalRes: CircleCompletionStatusResult): RisalahStepProgressItem[] =>
      evalRes.workflow.steps.map(stepItem => ({
        step: stepItem.step,
        title: STEP_TITLES[stepItem.step] || `Step ${stepItem.step}`,
        rawStatus: stepItem.facState.status
      })),
    []
  );

  // Facilitator Overview model: consumes the exact same authoritative circleEvaluationsByPid as Data Circle
  const facilitatorOverviewData = useMemo(() => {
    type FacOverviewItem = {
      circle: GasReviewerCircleItem;
      category: CircleCompletionStatus;
      priorityRank: number;
      stepsDone: number;
      currentStepLabel: string;
      progressPct: number;
      approvedPct: number;
      stepItems: RisalahStepProgressItem[];
      stepMetrics: StepProgressMetrics;
      badgeLabel: string;
      badgeCls: string;
      statusTitle: string;
      latestActivityMs: number | null;
      awaitingSteps: number[];
    };
    type FacPriorityActionType = 'TERLAMBAT' | 'PERLU_REVIEW';
    type FacPriorityActionItem = {
      id: string;
      participationId: string;
      circleName: string;
      step: number;
      stepTitle: string;
      actionType: FacPriorityActionType;
      statusLabel: string;
      reason: string;
      priorityRank: number;
      uploadedAtMs: number | null;
    };

    let selesai = 0;
    let onTrack = 0;
    let perluReview = 0;
    let perluRevisi = 0;
    let terlambat = 0;
    let belumSubmitCount = 0;
    let belumApproveCount = 0;
    let belumDireviewCount = 0;
    let revisiCount = 0;
    let approvedCircleCount = 0;
    let perluDireviewSteps = 0;
    let perluDireviewCircles = 0;
    let sedangRevisiSteps = 0;
    let sedangRevisiCircles = 0;
    let totalSubmittedSteps = 0;
    let totalApprovedSteps = 0;
    let totalNotSubmittedSteps = 0;
    let progressSelesaiCount = 0;
    let progressOnTrackCount = 0;
    let progressTerlambatCount = 0;
    let totalPct = 0;
    let totalApprovedPct = 0;

    const priorityActionItems: FacPriorityActionItem[] = [];

    const items: FacOverviewItem[] = circles.map(circle => {
      const evalRes = getCircleEval(circle);
      const stepItems = getCircleStepItems(evalRes);
      const stepMetrics = computeStepProgressMetrics(stepItems);
      const stepsDone = stepMetrics.approvedCount;
      const progressPct = evalRes.progressPct;
      const approvedPct = Math.round((stepMetrics.approvedCount / 8) * 100);
      totalPct += progressPct;
      totalApprovedPct += approvedPct;
      totalSubmittedSteps += stepMetrics.submittedCount;
      totalApprovedSteps += stepMetrics.approvedCount;
      totalNotSubmittedSteps += stepMetrics.notSubmittedCount;

      const health = evaluateCircleHealth(circle, hcSettings);
      if (health.status === 'SELESAI') {
        progressSelesaiCount += 1;
      } else if (health.status === 'TERLAMBAT') {
        progressTerlambatCount += 1;
      } else {
        progressOnTrackCount += 1;
      }

      if (stepMetrics.awaitingReviewCount > 0) {
        perluDireviewCircles += 1;
        perluDireviewSteps += stepMetrics.awaitingReviewCount;
      }
      if (stepMetrics.revisionCount > 0) {
        sedangRevisiCircles += 1;
        sedangRevisiSteps += stepMetrics.revisionCount;
      }

      // Mutually-exclusive per-Circle bottleneck classification:
      // Total === Approved (8/8) + Review (awaiting facilitator) + Revisi (returned to circle) + Belum Submit (waiting circle upload)
      if (stepMetrics.isAllApproved) {
        approvedCircleCount += 1;
      } else if (stepMetrics.awaitingReviewCount > 0) {
        belumApproveCount += 1;
        belumDireviewCount += 1;
      } else if (stepMetrics.revisionCount > 0) {
        belumApproveCount += 1;
        revisiCount += 1;
      } else {
        belumSubmitCount += 1;
      }

      // Preserve underlying workflow counters
      if (evalRes.status === 'SELESAI') {
        selesai += 1;
      } else if (evalRes.status === 'TERLAMBAT') {
        terlambat += 1;
      } else if (evalRes.status === 'PERLU_REVIEW') {
        perluReview += 1;
      } else {
        onTrack += 1;
        if (evalRes.status === 'PERLU_REVISI') {
          perluRevisi += 1;
        }
      }

      const awaitingSteps = evalRes.actionableAwaitingReviewSteps;
      const latestActivityMs = getLatestCircleActivityMs(circle);

      // 1. Belum Submit: Step yang belum memiliki submit dokumen
      if (evalRes.status === 'TERLAMBAT' && evalRes.notUploadedSteps.length > 0) {
        const targetMissingStep = evalRes.notUploadedSteps[0];
        priorityActionItems.push({
          id: `${circle.participation.participationId}-terlambat-step-${targetMissingStep}`,
          participationId: circle.participation.participationId,
          circleName: circle.participation.circleNameSnapshot,
          step: targetMissingStep,
          stepTitle: STEP_TITLES[targetMissingStep] || `Step ${targetMissingStep}`,
          actionType: 'TERLAMBAT',
          statusLabel: 'Terlambat',
          reason: evalRes.isPastDeadline
            ? 'Dokumen belum diunggah dan telah melewati batas waktu pengunggahan.'
            : 'Belum ada dokumen yang diunggah sesuai jadwal.',
          priorityRank: 1,
          uploadedAtMs: null
        });
      }

      // 2. Perlu Review: Step yang menunggu pemeriksaan Facilitator
      awaitingSteps.forEach(stepNum => {
        const active = evalRes.workflow.steps[stepNum - 1]?.activeVersion || null;
        const isRevisionUpload = Boolean(
          active && (active.versionNumber > 1 || active.reviewStatus === 'REVISI_DIUNGGAH')
        );
        priorityActionItems.push({
          id: `${circle.participation.participationId}-review-step-${stepNum}`,
          participationId: circle.participation.participationId,
          circleName: circle.participation.circleNameSnapshot,
          step: stepNum,
          stepTitle: STEP_TITLES[stepNum] || `Step ${stepNum}`,
          actionType: 'PERLU_REVIEW',
          statusLabel: 'Perlu Review',
          reason: isRevisionUpload
            ? `Dokumen revisi (${active?.versionTag || 'terbaru'}) telah diunggah ulang dan menunggu keputusan review Fasilitator.`
            : 'Dokumen terbaru telah diunggah Circle dan menunggu keputusan review Fasilitator.',
          priorityRank: 2,
          uploadedAtMs: active ? parseValidTimestampMs(active.uploadedAt) : null
        });
      });

      const firstIncompleteStep = evalRes.workflow.steps.find(
        stepItem => stepItem.facState.status !== 'LULUS_REVIEW'
      );
      const currentStepLabel = firstIncompleteStep
        ? `Step ${firstIncompleteStep.step} dari 8`
        : 'Selesai (8 dari 8)';

      return {
        circle,
        category: evalRes.status,
        priorityRank: evalRes.priorityRank,
        stepsDone,
        currentStepLabel,
        progressPct,
        approvedPct,
        stepItems,
        stepMetrics,
        badgeLabel: evalRes.label,
        badgeCls: evalRes.badgeClass,
        statusTitle: evalRes.statusTitle,
        latestActivityMs,
        awaitingSteps
      };
    });

    // Dynamic urgency sorting: Belum Submit / Terlambat (1) -> Belum Direview (2) -> Revisi (3) -> On-Track (4) -> Approved (5)
    items.sort((a, b) => {
      if (a.priorityRank !== b.priorityRank) {
        return a.priorityRank - b.priorityRank;
      }
      if (b.progressPct !== a.progressPct) {
        return b.progressPct - a.progressPct;
      }
      if (b.stepsDone !== a.stepsDone) {
        return b.stepsDone - a.stepsDone;
      }
      return String(a.circle.participation.circleNameSnapshot || '').localeCompare(
        String(b.circle.participation.circleNameSnapshot || '')
      );
    });

    priorityActionItems.sort((a, b) => {
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (a.uploadedAtMs !== null && b.uploadedAtMs !== null && a.uploadedAtMs !== b.uploadedAtMs) {
        return a.uploadedAtMs - b.uploadedAtMs;
      }
      if (a.step !== b.step) return a.step - b.step;
      return a.circleName.localeCompare(b.circleName);
    });

    const total = circles.length;
    const avgProgress = total > 0 ? Math.round(totalPct / total) : 0;
    const avgApprovedProgress = total > 0 ? Math.round(totalApprovedPct / total) : 0;

    return {
      stats: {
        total,
        selesai,
        onTrack,
        perluReview,
        perluRevisi,
        terlambat,
        belumSubmit: belumSubmitCount,
        belumApprove: belumApproveCount,
        belumDireview: belumDireviewCount,
        revisi: revisiCount,
        approved: approvedCircleCount,
        perluDireviewSteps,
        perluDireviewCircles,
        sedangRevisiSteps,
        sedangRevisiCircles,
        totalSubmittedSteps,
        totalApprovedSteps,
        totalNotSubmittedSteps,
        progressSelesaiCount,
        progressOnTrackCount,
        progressTerlambatCount,
        avgProgress,
        avgApprovedProgress
      },
      items,
      priorityActionItems
    };
  }, [circles, getCircleEval, getCircleStepItems, hcSettings]);

  const openOverview = () => {
    setActiveTab('overview');
    setDetailPid(null);
    setIsDataCircleSubmenuOpen(false);
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
  };

  const openCircleDetail = (pid: string, focusStep?: number) => {
    if (circles.length > 0 && !circles.some(c => c.participation.participationId === pid)) {
      return;
    }
    const isSwitchingCircle = detailPid !== pid;
    setSelectedPid(pid);
    setDetailPid(pid);
    if (focusStep && focusStep >= 1 && focusStep <= 8) {
      setActiveFacStep(focusStep);
    } else if (isSwitchingCircle) {
      setActiveFacStep(1);
    }
    if (isSwitchingCircle) {
      setStepComments({});
      setStepCommentErrors({});
      setPreviewFile(null);
      setHistoryGroup(null);
      setNotice(null);
    }
    setFocusStepTarget(focusStep ?? null);
    setActiveTab('data-circle');
    setIsDataCircleSubmenuOpen(true);
    setProfileMenuOpen(false);
    setMobileStepListOpen(false);
    if (!focusStep) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openDataCircleDirectory = () => {
    setDetailPid(null);
    setActiveTab('data-circle');
    setIsDataCircleSubmenuOpen(true);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSidebarDataCircleClick = () => {
    setProfileMenuOpen(false);
    if (activeTab !== 'data-circle') {
      setDetailPid(null);
      setActiveTab('data-circle');
      setIsDataCircleSubmenuOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setIsDataCircleSubmenuOpen(prev => !prev);
  };

  const handleDecision = async (
    decision: 'LULUS_REVIEW' | 'PERLU_REVISI',
    stepNum: number
  ) => {
    if (!selectedCircle || submitting) return;

    const normalizedRevs = normalizeGasReviews(selectedCircle.reviews);
    const facWorkflow = evaluateFacilitatorEightStepWorkflow(
      selectedCircle.files,
      normalizedRevs
    );
    const facStepEntry = facWorkflow.steps[stepNum - 1];
    const stepGroups = facStepEntry.docGroups;
    const activeVersion = stepGroups[0]?.activeVersion || null;
    const activeVersionTag = activeVersion?.versionTag;

    let cascadedStepNumbers: number[] = [];

    // Facilitator QCC workflow:
    // - PERLU_REVISI is always enabled on any uploaded Step 1..8 (even if already LULUS_REVIEW)
    //   and automatically returns subsequent approved Steps (stepNum+1..8) to MENUNGGU_REVIEW.
    // - LULUS_REVIEW remains strictly sequential from Step 1 -> Step 8.
    if (!activeVersion) {
      setNotice(`Step ${stepNum} berstatus Belum Submit.`);
      return;
    }
    if (decision === 'LULUS_REVIEW') {
      if (facStepEntry.facState.status === 'LULUS_REVIEW') {
        setNotice(
          `Step ${stepNum} (${activeVersion.versionTag}) sudah berstatus Approved untuk versi ini.`
        );
        return;
      }
      if (!facStepEntry.seqGate.isPriorSequenceApproved) {
        setNotice(
          facStepEntry.seqGate.lockReason ||
            `Approve harus dilakukan secara berurutan. Step ${facStepEntry.seqGate.firstBlockingStep} belum berstatus Approved.`
        );
        return;
      }
    } else if (decision === 'PERLU_REVISI') {
      cascadedStepNumbers = facWorkflow.steps
        .filter(s => s.step > stepNum && s.facState.status === 'LULUS_REVIEW')
        .map(s => s.step);
    }

    const note = String(stepComments[stepNum] || '').trim();
    if (decision === 'PERLU_REVISI' && !note) {
      const msg = `Harap isi catatan revisi pada Step ${stepNum} agar Circle mengetahui bagian yang perlu diperbaiki.`;
      setStepCommentErrors(prev => ({
        ...prev,
        [stepNum]: 'Catatan feedback wajib diisi saat memilih Minta Revisi.'
      }));
      setNotice(msg);
      return;
    }

    setStepCommentErrors(prev => {
      if (!prev[stepNum]) return prev;
      const next = { ...prev };
      delete next[stepNum];
      return next;
    });

    const stepLabel = activeVersionTag
      ? `Step ${stepNum} (${activeVersionTag}) - ${STEP_TITLES[stepNum]}`
      : `Step ${stepNum} - ${STEP_TITLES[stepNum]}`;
    setSubmitting(true);
    setSubmittingStep(stepNum);
    setNotice(null);
    const res = await gasSubmitReviewerDecision({
      participationId: selectedCircle.participation.participationId,
      role,
      decision,
      comment: note || `Step ${stepNum} berstatus Approved oleh Facilitator.`,
      actorId: user.leaderEmployeeId || user.username,
      actorName: displayName,
      stepLabel
    });
    setSubmitting(false);
    setSubmittingStep(null);

    if (!res.ok || !res.data?.record) {
      setNotice(res.error || 'Gagal menyimpan keputusan ke Google Sheets.');
      return;
    }

    const incomingRecords: GasReviewRecord[] = [
      res.data.record,
      ...(Array.isArray(res.data.cascadedRecords) ? res.data.cascadedRecords : [])
    ];
    circlesFingerprintRef.current = '';
    setCircles(prev =>
      prev.map(c => {
        if (c.participation.participationId !== selectedCircle.participation.participationId) {
          return c;
        }
        return {
          ...c,
          reviews: mergeReviewRecordsIdempotent(c.reviews, incomingRecords)
        };
      })
    );
    emitStatusSyncEvent({
      type: 'REVIEW_SUBMITTED',
      participationId: selectedCircle.participation.participationId,
      step: stepNum,
      records: incomingRecords,
      actorRole: role
    });
    setStepComments(prev => ({ ...prev, [stepNum]: '' }));
    if (decision === 'LULUS_REVIEW') {
      setNotice(
        `Step ${stepNum}${activeVersionTag ? ` (${activeVersionTag})` : ''} untuk ${selectedCircle.participation.circleNameSnapshot} telah berstatus Approved.`
      );
    } else {
      setNotice(
        cascadedStepNumbers.length > 0
          ? `Step ${stepNum}${activeVersionTag ? ` (${activeVersionTag})` : ''} untuk ${selectedCircle.participation.circleNameSnapshot} diubah menjadi Belum Approve • Revisi. Status Step ${cascadedStepNumbers.join(', ')} otomatis dikembalikan menjadi Belum Approve • Belum Direview.`
          : `Step ${stepNum}${activeVersionTag ? ` (${activeVersionTag})` : ''} untuk ${selectedCircle.participation.circleNameSnapshot} ditandai Belum Approve • Revisi.`
      );
    }
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="relative flex flex-col h-full bg-[#4B1C75] text-white overflow-hidden select-none">
      {/* Top Brand */}
      <div className="px-5 pt-6 pb-5 flex items-center justify-between shrink-0">
        <div>
          <AiconLogo variant="light" height={22} showYear />
          <div className="text-[11px] font-medium text-white/75 mt-1.5 tracking-wide">
            ADR Innovation Convention
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white/75 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-4 space-y-1.5 relative z-10 [scrollbar-width:thin] [scrollbar-color:rgba(221,201,235,0.35)_transparent]">
        <button
          type="button"
          onClick={openOverview}
          className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'overview'
              ? 'bg-[#F1EAF8] text-[#32114E] font-bold'
              : 'text-white hover:bg-[#3D155F]'
          }`}
        >
          <Home className="h-[18px] w-[18px] shrink-0" />
          <span>Overview</span>
        </button>

        <div>
          <button
            type="button"
            onClick={handleSidebarDataCircleClick}
            aria-expanded={activeTab === 'data-circle' && isDataCircleSubmenuOpen}
            aria-controls={isMobile ? 'mobile-data-circle-submenu' : 'desktop-data-circle-submenu'}
            className={`w-full flex items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
              activeTab === 'data-circle'
                ? 'bg-[#F1EAF8] text-[#32114E] font-bold'
                : 'text-white hover:bg-[#3D155F]'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Layers className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">Data Circle</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {circles.length > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    activeTab === 'data-circle'
                      ? 'bg-[#4B1C75] text-white'
                      : 'bg-white text-[#32114E]'
                  }`}
                >
                  {circles.length}
                </span>
              )}
              {activeTab === 'data-circle' && (
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    isDataCircleSubmenuOpen ? 'rotate-180' : ''
                  }`}
                />
              )}
            </span>
          </button>

          {/* Inline Expandable Accordion Submodule (Nested seamlessly in Facilitator sidebar) */}
          {activeTab === 'data-circle' && isDataCircleSubmenuOpen && (
            <div
              id={isMobile ? 'mobile-data-circle-submenu' : 'desktop-data-circle-submenu'}
              role="region"
              aria-label="Sub Modul Daftar Circle Pendampingan"
              className="mt-1.5 ml-5 pl-2.5 border-l border-white/20"
            >
              {loading && circles.length === 0 ? (
                <div className="flex items-center gap-2 h-9 px-2.5 text-xs text-white/75">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span className="truncate">Memuat daftar Circle...</span>
                </div>
              ) : errorMsg ? (
                <div className="px-2.5 py-2 space-y-1.5">
                  <p className="text-[11.5px] text-[#FDECEF] leading-snug">
                    Gagal memuat daftar Circle.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadCircles({ silent: false })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/12 hover:bg-white/20 px-3 py-2 lg:px-2.5 lg:py-1 min-h-[44px] lg:min-h-0 text-[11px] font-semibold text-white transition-colors"
                  >
                    <RefreshCw className="h-3 w-3 shrink-0" />
                    <span>Muat Ulang</span>
                  </button>
                </div>
              ) : circles.length === 0 ? (
                <p className="px-2.5 py-2 text-xs text-white/70 leading-relaxed">
                  Belum ada Circle yang ditugaskan.
                </p>
              ) : (
                <ul className="space-y-1 py-0.5">
                  {circles.map(circle => {
                    const pid = circle.participation.participationId;
                    const circleLabel =
                      circle.participation.circleNameSnapshot || circle.participation.circleId;
                    const isCircleActive = detailPid === pid;

                    return (
                      <li key={pid}>
                        <button
                          type="button"
                          title={circleLabel}
                          aria-current={isCircleActive ? 'page' : undefined}
                          onClick={() => {
                            openCircleDetail(pid);
                            if (isMobile) setMobileMenuOpen(false);
                          }}
                          className={`group w-full h-11 lg:h-9 flex items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-left transition-colors ${
                            isCircleActive
                              ? 'bg-white/[0.14] text-white font-semibold'
                              : 'bg-transparent text-white/75 hover:bg-white/[0.07] hover:text-white font-medium'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-[3px] h-4 rounded-full shrink-0 transition-colors ${
                              isCircleActive
                                ? 'bg-[#F1EAF8]'
                                : 'bg-transparent group-hover:bg-white/30'
                            }`}
                          />
                          <span className="truncate">{circleLabel}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </nav>

      {/* Restrained Primary Geometric Accent */}
      <svg
        aria-hidden="true"
        viewBox="0 0 240 180"
        className="pointer-events-none absolute inset-x-0 bottom-[62px] w-full h-44 opacity-65"
        fill="none"
      >
        <path
          d="M 18 180 L 118 46 L 240 46"
          stroke="#C5A4DD"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <path
          d="M 66 180 L 154 68 L 240 68"
          stroke="#DDC9EB"
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />
        <polygon points="18,180 118,46 240,46 240,180" fill="#3D155F" fillOpacity="0.45" />
      </svg>

      {/* Facilitator Bottom-Left User Profile Footer + Upward White Dropdown */}
      <div
        data-facilitator-profile-menu="true"
        className="relative z-20 border-t border-white/12 px-3.5 py-3 shrink-0"
      >
          {profileMenuOpen && (
            <div
              role="menu"
              aria-label="Menu profil Facilitator"
              className="absolute bottom-full left-3 right-3 mb-2 z-50 rounded-2xl border border-[#E8E1EF] bg-white shadow-[0_14px_38px_-12px_rgba(33,19,51,0.28)] p-2 text-[#241B2B]"
            >
              <div className="px-3 py-2 border-b border-[#E8E1EF] mb-1">
                <p className="text-xs font-bold text-[#241B2B] uppercase truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-[#756B7D] truncate">
                  {user.email ? user.email : `NIP: ${user.username}`}
                </p>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setMobileMenuOpen(false);
                  setIsFacProfileModalOpen(true);
                }}
                className="w-full min-h-[44px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
              >
                <User className="h-4 w-4 text-[#4B1C75] shrink-0" />
                <span>Profil Akun</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setMobileMenuOpen(false);
                  setPwFeedback(null);
                  setOldPassword('');
                  setNewPassword('');
                  setConfirmNewPassword('');
                  setIsFacPasswordModalOpen(true);
                }}
                className="w-full min-h-[44px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
              >
                <KeyRound className="h-4 w-4 text-[#4B1C75] shrink-0" />
                <span>Ubah Kata Sandi</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setMobileMenuOpen(false);
                  onGoToPublic();
                }}
                className="w-full min-h-[44px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
              >
                <ExternalLink className="h-4 w-4 text-[#4B1C75] shrink-0" />
                <span>Website AICON</span>
              </button>

              <div className="my-1 border-t border-[#E8E1EF]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="w-full min-h-[44px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#DC4C5A] hover:bg-[#FDECEF] transition-colors"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Keluar (Sign Out)</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setProfileMenuOpen(prev => !prev)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            className="w-full flex items-center justify-between gap-2.5 rounded-xl p-1.5 hover:bg-white/10 transition-colors text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-full bg-[#8B3FC7] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white uppercase truncate">{displayName}</p>
                <p className="text-[11px] text-[#DDC9EB] truncate">Facilitator</p>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-white/70 shrink-0 transition-transform duration-200 ${
                profileMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F5FC] text-[#241B2B]">
      {/* Desktop Fixed Left Sidebar */}
      {!isSidebarCollapsed && (
        <aside className="hidden lg:block w-[236px] shrink-0 sticky top-0 h-screen z-30 shadow-lg shadow-[#4B1C75]/15">
          {renderSidebarContent(false)}
        </aside>
      )}

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#241B2B]/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[264px] max-w-[82vw] h-dvh shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-24 lg:pb-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 min-h-[64px] sm:min-h-[70px] bg-white/95 backdrop-blur-xs border-b border-[#E8E1EF] px-4 sm:px-6 lg:px-7 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile & Tablet Sidebar Toggle */}
            <SidebarToggleButton
              isCollapsed={!mobileMenuOpen}
              onClick={() => setMobileMenuOpen(prev => !prev)}
              className="lg:hidden inline-flex h-11 w-11 sm:h-9 sm:w-9"
              labelCollapsed="Buka menu navigasi"
              labelExpanded="Tutup menu navigasi"
            />

            {/* Desktop Sidebar Toggle (Circle Workspace Standard) */}
            <SidebarToggleButton
              isCollapsed={isSidebarCollapsed}
              onClick={handleToggleSidebarCollapse}
              className="hidden lg:inline-flex h-9 w-9"
              labelCollapsed="Buka sidebar"
              labelExpanded="Tutup sidebar"
            />

            <div className="min-w-0 flex flex-col justify-center">
              <h1 className="text-[14px] sm:text-[15px] font-bold text-[#241B2B] leading-[1.25] tracking-[-0.01em] truncate">
                {activeTab === 'overview'
                  ? `Overview ${roleTitle}`
                  : detailPid && selectedCircle
                  ? `Data Circle · ${selectedCircle.participation.circleNameSnapshot}`
                  : 'Data Circle'}
              </h1>
              <p className="mt-0.5 text-[11.5px] sm:text-xs font-normal text-[#756B7D] leading-[1.35] truncate">
                {activeTab === 'overview'
                  ? 'Monitoring dan pendampingan Circle ADR Innovation Convention 2027'
                  : 'Daftar Circle pendampingan dan akses workspace'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadCircles()}
              disabled={loading}
              title="Refresh data dari Google Sheets"
              aria-label="Refresh data"
              className="h-11 w-11 sm:h-9 sm:w-auto sm:px-3 rounded-full border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F1EAF8] text-[#4B1C75] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar"
              aria-label="Keluar"
              className="h-11 w-11 sm:h-9 sm:w-auto sm:px-3 rounded-full border border-[#FECDD3] bg-[#FDECEF] hover:bg-[#FCE1E6] text-[#BE123C] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Global Notice */}
        {notice && (
          <div className="bg-[#F1EAF8] border-b border-[#DDC9EB] px-4 sm:px-6 lg:px-8 py-2.5 text-xs text-[#4B1C75]">
            <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
              <span className="font-semibold leading-snug">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Tutup notifikasi"
                className="inline-flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-lg hover:bg-white/60 text-[#4B1C75] shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Detached Full-Screen Freeze Loading Overlay */}
        {loading && (
          <UbeLoadingState
            variant="overlay"
            title="Memuat Dashboard Pendampingan..."
            subtitle="Mengambil data Circle dan progres Risalah 8-Step dari Google Sheets"
          />
        )}

        {/* Main Workspace Container */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-7 pt-4 sm:pt-5 pb-6 lg:pb-7 space-y-4">
          {errorMsg ? (
            <div className="max-w-lg mx-auto rounded-2xl border border-[#FECDD3] bg-white p-8 text-center space-y-3 shadow-2xs">
              <div className="h-12 w-12 rounded-2xl bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center mx-auto">
                <AlertCircle className="h-6 w-6" />
              </div>
              <div className="text-sm font-bold text-[#241B2B]">{errorMsg}</div>
              <button
                type="button"
                onClick={() => void loadCircles()}
                className="rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-5 py-2.5 text-xs font-bold transition-colors"
              >
                Coba Lagi
              </button>
            </div>
          ) : activeTab === 'overview' ? (
            /* ======================== TAB 1: FACILITATOR OVERVIEW (RELAYOUT) ======================== */
            <div className="space-y-4 sm:space-y-5">
              {/* Status Progres (4 Summary Cards synced with Pendampingan Periode 1 & 2) */}
              <section aria-label="Status Progres">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
                  {/* Card 1: Total Circle Bimbingan */}
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('ALL');
                      openDataCircleDirectory();
                    }}
                    className="text-left rounded-2xl border border-[#E8E1EF] bg-white hover:border-[#DDC9EB] hover:bg-[#F8F5FD]/60 px-4 py-4 shadow-2xs flex items-center gap-3.5 min-h-[84px] transition-colors cursor-pointer"
                  >
                    <div
                      className="h-10 w-10 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Users className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[24px] xl:text-[28px] font-bold text-[#241B2B] leading-none tabular-nums">
                        {facilitatorOverviewData.stats.total}
                      </div>
                      <div className="mt-1.5 text-[12px] font-semibold text-[#241B2B] leading-[1.3]">
                        Total Circle Bimbingan
                      </div>
                    </div>
                  </button>

                  {/* Card 2: On Track (Ungu — Circle dalam jalur jadwal Pendampingan) */}
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('ALL');
                      openDataCircleDirectory();
                    }}
                    className="text-left rounded-2xl border border-[#D8B4FE] bg-[#F3E8FF]/65 hover:border-[#8B3FC7] hover:bg-[#F3E8FF] px-4 py-4 shadow-2xs flex items-center gap-3.5 min-h-[84px] transition-colors cursor-pointer"
                  >
                    <div
                      className="h-10 w-10 rounded-xl bg-[#8B3FC7] text-white flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Clock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[24px] xl:text-[28px] font-bold text-[#6B21A8] leading-none tabular-nums">
                        {facilitatorOverviewData.stats.progressOnTrackCount}
                      </div>
                      <div className="mt-1.5 text-[12px] font-bold text-[#32114E] leading-[1.3]">
                        On Track
                      </div>
                    </div>
                  </button>

                  {/* Card 3: Terlambat (Merah — Melewati tenggat Pendampingan) */}
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('ALL');
                      openDataCircleDirectory();
                    }}
                    className="text-left rounded-2xl border border-[#FECDD3] bg-[#FDECEF]/70 hover:border-[#FDA4AF] hover:bg-[#FDECEF] px-4 py-4 shadow-2xs flex items-center gap-3.5 min-h-[84px] transition-colors cursor-pointer"
                  >
                    <div
                      className="h-10 w-10 rounded-xl bg-[#FEE2E2] text-[#BE123C] flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <AlertCircle className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[24px] xl:text-[28px] font-bold text-[#BE123C] leading-none tabular-nums">
                        {facilitatorOverviewData.stats.progressTerlambatCount}
                      </div>
                      <div className="mt-1.5 text-[12px] font-semibold text-[#241B2B] leading-[1.3]">
                        Terlambat
                      </div>
                    </div>
                  </button>

                  {/* Card 4: Selesai (Hijau — 8/8 Step Approved) */}
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('APPROVED');
                      openDataCircleDirectory();
                    }}
                    className="text-left rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:border-emerald-300 hover:bg-emerald-50 px-4 py-4 shadow-2xs flex items-center gap-3.5 min-h-[84px] transition-colors cursor-pointer"
                  >
                    <div
                      className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Award className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[24px] xl:text-[28px] font-bold text-emerald-700 leading-none tabular-nums">
                        {facilitatorOverviewData.stats.progressSelesaiCount}
                      </div>
                      <div className="mt-1.5 text-[12px] font-semibold text-[#241B2B] leading-[1.3]">
                        Selesai
                      </div>
                    </div>
                  </button>
                </div>
              </section>

              {/* C. Posisi Bottleneck Card (Per-Circle: Approve, Revisi, Review, Belum Submit) */}
              {(() => {
                const { stats } = facilitatorOverviewData;
                const totalCircles = Math.max(0, stats.total);
                const bottleneckItems = [
                  {
                    key: 'REVISI',
                    label: 'Revisi',
                    hint: 'Dikembalikan ke Circle',
                    count: stats.revisi,
                    color: '#D97706'
                  },
                  {
                    key: 'REVIEW',
                    label: 'Review',
                    hint: 'Belum klik review risalah',
                    count: stats.belumDireview,
                    color: '#8B3FC7'
                  },
                  {
                    key: 'BELUM_SUBMIT',
                    label: 'Belum Submit',
                    hint: 'Menunggu unggahan Circle',
                    count: stats.belumSubmit,
                    color: '#94A3B8'
                  }
                ];

                return (
                  <section
                    aria-label="Posisi Bottleneck"
                    className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <BarChart2 className="h-5 w-5 text-[#4B1C75]" />
                        <div>
                          <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                            Posisi Bottleneck
                          </h3>
                          <p className="text-[11px] text-[#756B7D]">
                            Distribusi posisi saat ini dari {totalCircles} Circle bimbingan
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3.5">
                      {bottleneckItems.map(item => {
                        const pct =
                          totalCircles > 0
                            ? Math.round((item.count / totalCircles) * 100)
                            : 0;
                        return (
                          <div key={item.key} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex items-center gap-2 font-semibold text-[#241B2B]">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: item.color }}
                                />
                                <span>{item.label}</span>
                                <span className="rounded-full bg-[#F8F5FC] border border-[#E8E1EF] px-2 py-0.5 text-[10px] font-semibold text-[#756B7D]">
                                  {item.hint}
                                </span>
                              </span>
                              <span className="font-extrabold text-[#241B2B] tabular-nums">
                                {item.count} Circle{' '}
                                <span className="font-semibold text-[#756B7D]">({pct}%)</span>
                              </span>
                            </div>
                            <div className="h-3 rounded-full bg-[#F1EAF8] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-700"
                                style={{
                                  width: `${totalCircles > 0 ? Math.max(item.count > 0 ? 4 : 0, pct) : 0}%`,
                                  backgroundColor: item.color
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* Main Full-Width Vertical Sections: 1. Prioritas Tindak Lanjut -> 2. Daftar Circle Pendampingan -> 3. Progres Keseluruhan Pendampingan */}
              {circles.length === 0 ? (
                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-10 text-center space-y-2.5 shadow-2xs">
                  <div className="h-12 w-12 rounded-2xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center mx-auto">
                    <FolderOpen className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-[#241B2B]">
                    Belum Ada Circle Terdaftar di Bawah {roleTitle} Ini
                  </h3>
                  <p className="text-xs text-[#756B7D] max-w-md mx-auto leading-relaxed">
                    Circle yang memilih NIP{' '}
                    <code className="font-mono font-bold text-[#4B1C75]">{user.username}</code>{' '}
                    sebagai {roleTitle} akan otomatis tampil di dashboard ini.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* SECTION 1: PRIORITAS TINDAK LANJUT (Full-Width) */}
                  <section
                    aria-labelledby="facilitator-priority-action-heading"
                    className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden"
                  >
                    <div className="px-4 sm:px-6 py-4 border-b border-[#E8E1EF] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-5 w-5 text-[#4B1C75] shrink-0" />
                        <h3
                          id="facilitator-priority-action-heading"
                          className="text-[15px] font-extrabold text-[#241B2B]"
                        >
                          Prioritas Tindak Lanjut
                        </h3>
                        {facilitatorOverviewData.priorityActionItems.length > 0 && (
                          <span className="inline-flex items-center rounded-full bg-[#F1EAF8] px-2.5 py-0.5 text-[11px] font-bold text-[#4B1C75] tabular-nums">
                            {facilitatorOverviewData.priorityActionItems.length} Item
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const firstItem = facilitatorOverviewData.priorityActionItems[0];
                          if (firstItem) {
                            openCircleDetail(firstItem.participationId, firstItem.step);
                          } else {
                            openDataCircleDirectory();
                          }
                        }}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-3.5 py-1.5 text-[11px] font-bold text-[#4B1C75] transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Lihat di Review &amp; Feedback</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {facilitatorOverviewData.priorityActionItems.length === 0 ? (
                      <div className="p-4 sm:p-6">
                        <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-4 py-4 flex items-center gap-3.5">
                          <div className="h-9 w-9 rounded-full bg-[#D1FAE5] text-[#059669] flex items-center justify-center shrink-0">
                            <CheckCircle2 className="h-4.5 w-4.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-bold text-[#241B2B]">
                              Tidak ada tindak lanjut prioritas saat ini
                            </div>
                            <p className="text-xs text-[#756B7D] mt-0.5 leading-relaxed">
                              Seluruh unggahan Step terbaru telah direview dan tidak ada Circle yang berstatus terlambat.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="max-h-[360px] sm:max-h-[320px] overflow-y-auto px-4 sm:px-6 py-4 space-y-3 [scrollbar-gutter:stable] [scrollbar-width:thin] [scrollbar-color:#DDC9EB_transparent]">
                        {facilitatorOverviewData.priorityActionItems.map(item => {
                          const isTerlambat = item.actionType === 'TERLAMBAT';
                          const rowAccentCls = isTerlambat
                            ? 'border-[#FECACA] hover:border-[#DC2626] bg-[#FEF2F2]/40 hover:bg-[#FEF2F2]/75'
                            : 'border-[#FDE68A] hover:border-[#D97706] bg-[#FEF3C7]/30 hover:bg-[#FEF3C7]/60';
                          const stepChipCls = isTerlambat
                            ? 'bg-[#FEE2E2] text-[#991B1B]'
                            : 'bg-[#FEF3C7] text-[#92400E]';
                          const statusBadgeCls = isTerlambat
                            ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]'
                            : 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]';

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => openCircleDetail(item.participationId, item.step)}
                              className={`w-full min-h-[44px] text-left rounded-xl border px-3.5 sm:px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors group ${rowAccentCls}`}
                            >
                              <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                                <span
                                  className={`inline-flex items-center justify-center min-w-[60px] rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0 tabular-nums ${stepChipCls}`}
                                >
                                  Step {item.step}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-snug">
                                    <span className="text-[13px] font-extrabold text-[#241B2B] group-hover:text-[#32114E] transition-colors">
                                      {item.circleName}
                                    </span>
                                    <span className="text-[#756B7D]" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="text-xs font-semibold text-[#4B1C75]">
                                      {item.stepTitle}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#6B6174] mt-1 leading-relaxed">
                                    {item.reason}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-0 sm:pl-2">
                                <span
                                  className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold whitespace-nowrap ${statusBadgeCls}`}
                                >
                                  {isTerlambat ? (
                                    <AlertTriangle className="h-3 w-3 text-[#DC2626] shrink-0" />
                                  ) : (
                                    <Clock className="h-3 w-3 text-[#D97706] shrink-0" />
                                  )}
                                  <span>{item.statusLabel}</span>
                                </span>
                                <ChevronRight className="h-4 w-4 text-[#756B7D] group-hover:text-[#32114E] shrink-0 transition-colors" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* SECTION 2: DAFTAR CIRCLE PENDAMPINGAN (Full-Width Landscape Table) */}
                  <section
                    aria-labelledby="facilitator-circle-list-heading"
                    className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden min-w-0"
                  >
                    <div className="px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-[#E8E1EF]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Users className="h-5 w-5 text-[#4B1C75] shrink-0" />
                        <h3
                          id="facilitator-circle-list-heading"
                          className="text-[15px] font-extrabold text-[#241B2B]"
                        >
                          Daftar Circle Pendampingan
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={openDataCircleDirectory}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-xs font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Lihat Semua</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Mobile Stacked Cards View */}
                    <div className="md:hidden divide-y divide-[#E8E1EF]">
                      {facilitatorOverviewData.items.map(
                        (
                          {
                            circle,
                            category,
                            currentStepLabel,
                            progressPct,
                            badgeLabel,
                            badgeCls,
                            statusTitle,
                            latestActivityMs
                          },
                          idx
                        ) => {
                          const pid = circle.participation.participationId;
                          const relativeTime = formatRelativeActivityTime(
                            latestActivityMs,
                            nowTick
                          );

                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => openCircleDetail(pid)}
                              className="w-full text-left p-4 hover:bg-[#F8F5FC] active:bg-[#F1EAF8]/60 transition-colors space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-bold text-[#756B7D] tabular-nums">
                                      #{idx + 1}
                                    </span>
                                    <span className="text-[11px] font-mono font-semibold text-[#4B1C75] truncate">
                                      {circle.participation.circleId}
                                    </span>
                                  </div>
                                  <div className="text-sm font-extrabold text-[#241B2B] mt-0.5 break-words">
                                    {circle.participation.circleNameSnapshot}
                                  </div>
                                  <div className="text-xs text-[#756B7D] mt-0.5">
                                    {circle.participation.departemen || '-'}
                                  </div>
                                </div>
                                <span
                                  title={statusTitle}
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 ${badgeCls}`}
                                >
                                  {category === 'SELESAI' && (
                                    <Check className="h-3 w-3 text-[#059669] shrink-0" />
                                  )}
                                  {category === 'ON_TRACK' && (
                                    <CheckCircle2 className="h-3 w-3 text-[#9333EA] shrink-0" />
                                  )}
                                  {category === 'PERLU_REVIEW' && (
                                    <Clock className="h-3 w-3 text-[#D97706] shrink-0" />
                                  )}
                                  {category === 'PERLU_REVISI' && (
                                    <AlertCircle className="h-3 w-3 text-[#D97706] shrink-0" />
                                  )}
                                  {category === 'TERLAMBAT' && (
                                    <AlertTriangle className="h-3 w-3 text-[#DC2626] shrink-0" />
                                  )}
                                  <span>{badgeLabel}</span>
                                </span>
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-[#756B7D]">
                                    Progres 8-Step · <strong className="text-[#241B2B]">{currentStepLabel}</strong>
                                  </span>
                                  <span className="font-extrabold text-[#241B2B] tabular-nums">
                                    {progressPct}%
                                  </span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-[#E8E1EF] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#8B3FC7] transition-all duration-500"
                                    style={{
                                      width: `${Math.max(
                                        progressPct,
                                        progressPct > 0 ? 6 : 0
                                      )}%`
                                    }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#756B7D] pt-0.5">
                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                  <Clock className="h-3.5 w-3.5 shrink-0" />
                                  <span>Update: {relativeTime}</span>
                                </span>
                                <span className="inline-flex items-center gap-1 font-bold text-[#4B1C75]">
                                  <span>Buka Detail</span>
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </span>
                              </div>
                            </button>
                          );
                        }
                      )}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                            <th className="py-3.5 pl-6 pr-2 w-12">No.</th>
                            <th className="py-3.5 px-3 min-w-[160px]">Nama Circle</th>
                            <th className="py-3.5 px-3 min-w-[120px]">Departemen</th>
                            <th className="py-3.5 px-3 min-w-[190px] w-[24%]">Progres 8-Step</th>
                            <th className="py-3.5 px-3 whitespace-nowrap min-w-[115px]">
                              Tahapan Saat Ini
                            </th>
                            <th className="py-3.5 px-3 text-center min-w-[120px]">Status</th>
                            <th className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap min-w-[135px]">
                              <span
                                className="inline-flex items-center justify-end gap-1.5"
                                title="Menampilkan waktu aktivitas unggah risalah atau review terakhir dari database"
                              >
                                <span>Update Terakhir</span>
                                <Info className="h-3.5 w-3.5 text-[#4B1C75]/75 shrink-0" />
                              </span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8E1EF] text-xs">
                          {facilitatorOverviewData.items.map(
                            (
                              {
                                circle,
                                category,
                                currentStepLabel,
                                progressPct,
                                badgeLabel,
                                badgeCls,
                                statusTitle,
                                latestActivityMs
                              },
                              idx
                            ) => {
                              const pid = circle.participation.participationId;
                              const relativeTime = formatRelativeActivityTime(
                                latestActivityMs,
                                nowTick
                              );
                              const exactTimeTooltip = latestActivityMs
                                ? formatDateTimeId(new Date(latestActivityMs).toISOString())
                                : 'Belum ada aktivitas tercatat';

                              return (
                                <tr
                                  key={pid}
                                  onClick={() => openCircleDetail(pid)}
                                  className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group"
                                >
                                  <td className="py-4 pl-6 pr-2 font-semibold text-[#756B7D] tabular-nums align-middle">
                                    {idx + 1}
                                  </td>
                                  <td className="py-4 px-3 align-middle">
                                    <div className="text-[13px] font-bold text-[#241B2B] group-hover:text-[#32114E] leading-snug transition-colors">
                                      {circle.participation.circleNameSnapshot}
                                    </div>
                                    <div className="text-[11px] font-mono font-medium text-[#756B7D] mt-0.5">
                                      {circle.participation.circleId}
                                    </div>
                                  </td>
                                  <td className="py-4 px-3 text-xs font-medium text-[#5B5263] whitespace-nowrap align-middle">
                                    {circle.participation.departemen || '-'}
                                  </td>
                                  <td className="py-4 px-3 align-middle">
                                    <div className="flex items-center gap-3">
                                      <div className="flex-1 h-2.5 rounded-full bg-[#E8E1EF] overflow-hidden min-w-[110px]">
                                        <div
                                          className="h-full rounded-full bg-[#8B3FC7] transition-all duration-500"
                                          style={{
                                            width: `${Math.max(
                                              progressPct,
                                              progressPct > 0 ? 6 : 0
                                            )}%`
                                          }}
                                        />
                                      </div>
                                      <span className="w-10 text-right text-xs font-bold text-[#241B2B] tabular-nums shrink-0">
                                        {progressPct}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-4 px-3 text-xs font-bold text-[#241B2B] whitespace-nowrap align-middle">
                                    {currentStepLabel}
                                  </td>
                                  <td className="py-4 px-3 text-center align-middle">
                                    <span
                                      title={statusTitle}
                                      className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold whitespace-nowrap ${badgeCls}`}
                                    >
                                      {category === 'SELESAI' && (
                                        <Check className="h-3 w-3 text-[#059669] shrink-0" />
                                      )}
                                      {category === 'ON_TRACK' && (
                                        <CheckCircle2 className="h-3 w-3 text-[#9333EA] shrink-0" />
                                      )}
                                      {category === 'PERLU_REVIEW' && (
                                        <Clock className="h-3 w-3 text-[#D97706] shrink-0" />
                                      )}
                                      {category === 'PERLU_REVISI' && (
                                        <AlertCircle className="h-3 w-3 text-[#D97706] shrink-0" />
                                      )}
                                      {category === 'TERLAMBAT' && (
                                        <AlertTriangle className="h-3 w-3 text-[#DC2626] shrink-0" />
                                      )}
                                      <span>{badgeLabel}</span>
                                    </span>
                                  </td>
                                  <td
                                    className="py-4 pl-3 pr-6 text-right whitespace-nowrap align-middle"
                                    title={exactTimeTooltip}
                                  >
                                    <span className="inline-flex items-center justify-end gap-1.5 text-xs font-medium text-[#756B7D] tabular-nums">
                                      <Clock className="h-3.5 w-3.5 text-[#756B7D] shrink-0" />
                                      <span>{relativeTime}</span>
                                    </span>
                                  </td>
                                </tr>
                              );
                            }
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* SECTION 3: PROGRES KESELURUHAN PENDAMPINGAN */}
                  <section
                    aria-labelledby="facilitator-overall-progress-heading"
                    className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden"
                  >
                    <div className="px-4 sm:px-6 py-4 border-b border-[#E8E1EF] flex items-center gap-2.5">
                      <ClipboardCheck className="h-5 w-5 text-[#4B1C75] shrink-0" />
                      <h3
                        id="facilitator-overall-progress-heading"
                        className="text-[15px] font-extrabold text-[#241B2B]"
                      >
                        Progres Keseluruhan Pendampingan
                      </h3>
                    </div>

                    <div className="p-4 sm:p-6 space-y-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-4xl sm:text-[42px] font-extrabold text-[#241B2B] leading-none tabular-nums">
                          {facilitatorOverviewData.stats.avgProgress}%
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-[#756B7D] tabular-nums">
                          {facilitatorOverviewData.stats.total} Circle
                        </span>
                      </div>

                      <div
                        className="w-full h-3 rounded-full bg-[#E8E1EF] overflow-hidden"
                        role="progressbar"
                        aria-valuenow={facilitatorOverviewData.stats.avgProgress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Rata-rata progres 8-Step ${facilitatorOverviewData.stats.avgProgress}%`}
                      >
                        <div
                          className="h-full rounded-full bg-[#8B3FC7] transition-all duration-700"
                          style={{
                            width: `${Math.max(
                              facilitatorOverviewData.stats.avgProgress,
                              facilitatorOverviewData.stats.avgProgress > 0 ? 4 : 0
                            )}%`
                          }}
                        />
                      </div>

                      <p className="text-xs sm:text-[13px] font-medium text-[#756B7D]">
                        Rata-rata Progres 8-Step seluruh Circle pendampingan.
                      </p>
                    </div>
                  </section>
                </div>
              )}
            </div>
          ) : (
            /* ======================== TAB 2: DATA CIRCLE (DIRECTORY + REVIEW WORKSPACE) ======================== */
            <div className="space-y-5">
              {!detailPid ? (
                <>
                  {/* Filter, Sort & View Mode Controls Bar */}
                  <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(190px,1.35fr)_minmax(145px,1fr)_minmax(130px,0.85fr)_minmax(180px,1.15fr)_auto] gap-2.5 sm:gap-3 items-center">
                    {/* Search Input */}
                    <div className="relative w-full sm:col-span-2 lg:col-span-1">
                      <Search className="h-4 w-4 text-[#756B7D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Cari nama Circle atau ID Circle..."
                        className="w-full h-11 rounded-xl border border-[#E8E1EF] bg-white pl-10 pr-3.5 text-sm sm:text-[13px] text-[#241B2B] placeholder:text-[#756B7D] shadow-2xs focus:border-[#8B3FC7] focus:outline-hidden"
                      />
                    </div>

                    {/* Department Filter */}
                    <UbeSelect
                      value={departmentFilter}
                      onChange={setDepartmentFilter}
                      ariaLabel="Filter Departemen"
                      className="w-full"
                      options={[
                        { value: 'ALL', label: 'Semua Departemen' },
                        ...availableDepartments.map(dept => ({ value: dept, label: dept }))
                      ]}
                    />

                    {/* Status Filter */}
                    <UbeSelect
                      value={statusFilter}
                      onChange={val => setStatusFilter(val as CanonicalStepFilter)}
                      ariaLabel="Filter Status"
                      className="w-full"
                      options={[
                        { value: 'ALL', label: 'Semua Status' },
                        { value: 'BELUM_SUBMIT', label: 'Belum Submit' },
                        { value: 'BELUM_APPROVE', label: 'Belum Approve (Semua)' },
                        { value: 'BELUM_DIREVIEW', label: 'Belum Approve • Belum Direview' },
                        { value: 'REVISI', label: 'Belum Approve • Revisi' },
                        { value: 'APPROVED', label: 'Approved' }
                      ]}
                    />

                    {/* Sort Select */}
                    <UbeSelect
                      value={sortBy}
                      onChange={val =>
                        setSortBy(
                          val as 'progress_desc' | 'progress_asc' | 'name_asc' | 'id_asc'
                        )
                      }
                      ariaLabel="Urutkan Circle"
                      className="w-full"
                      options={[
                        { value: 'progress_desc', label: 'Urutkan: Progres (Tertinggi)' },
                        { value: 'progress_asc', label: 'Urutkan: Progres (Terendah)' },
                        { value: 'name_asc', label: 'Urutkan: Nama Circle (A-Z)' },
                        { value: 'id_asc', label: 'Urutkan: ID Circle' }
                      ]}
                    />

                    {/* Grid / List View Toggle */}
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        title="Tampilan Grid"
                        className={`h-11 w-11 rounded-xl flex items-center justify-center border transition-all shrink-0 ${
                          viewMode === 'grid'
                            ? 'bg-[#8B3FC7] border-[#4B1C75] text-white shadow-xs'
                            : 'bg-white border-[#E8E1EF] text-[#756B7D] hover:bg-[#F8F5FC]'
                        }`}
                      >
                        <LayoutGrid className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        title="Tampilan List"
                        className={`h-11 w-11 rounded-xl flex items-center justify-center border transition-all shrink-0 ${
                          viewMode === 'list'
                            ? 'bg-[#8B3FC7] border-[#4B1C75] text-white shadow-xs'
                            : 'bg-white border-[#E8E1EF] text-[#756B7D] hover:bg-[#F8F5FC]'
                        }`}
                      >
                        <List className="h-4 w-4" />
                      </button>
                    </div>
                  </section>

                  {/* Directory Empty / Cards / List */}
                  {circles.length === 0 ? (
                    <div className="rounded-2xl border border-[#E8E1EF] bg-white p-10 text-center space-y-2.5 shadow-2xs">
                      <div className="h-12 w-12 rounded-2xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center mx-auto">
                        <FolderOpen className="h-6 w-6" />
                      </div>
                      <h2 className="text-base font-bold text-[#241B2B]">
                        Belum Ada Circle Terdaftar di Bawah {roleTitle} Ini
                      </h2>
                      <p className="text-xs text-[#756B7D] max-w-md mx-auto leading-relaxed">
                        Circle yang memilih NIP{' '}
                        <code className="font-mono font-bold text-[#4B1C75]">{user.username}</code>{' '}
                        sebagai {roleTitle} akan otomatis muncul di halaman ini.
                      </p>
                    </div>
                  ) : filteredCircles.length === 0 ? (
                    <div className="rounded-2xl border border-[#E8E1EF] bg-white p-10 text-center space-y-2.5 shadow-2xs">
                      <div className="h-12 w-12 rounded-2xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center mx-auto">
                        <Search className="h-5 w-5" />
                      </div>
                      <h3 className="text-sm font-bold text-[#241B2B]">
                        Tidak Ada Circle yang Cocok dengan Filter
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setDepartmentFilter('ALL');
                          setStatusFilter('ALL');
                        }}
                        className="min-h-[44px] sm:min-h-0 rounded-xl bg-[#F1EAF8] hover:bg-[#DDC9EB] text-[#4B1C75] px-4 py-2 text-xs font-bold transition-colors"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : viewMode === 'grid' ? (
                    /* 4-Column Card Grid */
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                      {paginatedCircles.map(item => {
                        const evalRes = getCircleEval(item);
                        const pid = item.participation.participationId;
                        const stepItems = getCircleStepItems(evalRes);
                        const stepMetrics = computeStepProgressMetrics(stepItems);
                        const leaderName =
                          item.leaderEmployee?.namaLengkap ||
                          item.participation.leaderEmployeeId ||
                          '-';

                        return (
                          <div
                            key={pid}
                            role="button"
                            tabIndex={0}
                            onClick={() => openCircleDetail(pid)}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openCircleDetail(pid);
                              }
                            }}
                            className="group rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs hover:border-[#8B3FC7] hover:shadow-md hover:shadow-[#4B1C75]/10 transition-all cursor-pointer flex flex-col justify-between gap-4"
                          >
                            {/* Top Row: Circle Name + Status Pill */}
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[15px] font-extrabold text-[#32114E] transition-colors truncate">
                                {item.participation.circleNameSnapshot}
                              </h3>
                              <span
                                title={evalRes.statusTitle}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${evalRes.canonicalBadgeClass}`}
                              >
                                {stepMetrics.isAllApproved && (
                                  <Check className="h-3 w-3 text-[#15803D]" />
                                )}
                                {!stepMetrics.isAllApproved &&
                                  evalRes.canonicalStatus === 'BELUM_APPROVE' &&
                                  evalRes.canonicalSubStatus === 'BELUM_DIREVIEW' && (
                                    <Clock className="h-3 w-3 text-[#4B1C75]" />
                                  )}
                                {!stepMetrics.isAllApproved &&
                                  evalRes.canonicalStatus === 'BELUM_APPROVE' &&
                                  evalRes.canonicalSubStatus === 'REVISI' && (
                                    <AlertCircle className="h-3 w-3 text-[#B45309]" />
                                  )}
                                {stepMetrics.isAllBelumSubmit && (
                                  <FileText className="h-3 w-3 text-[#756B7D]" />
                                )}
                                <span>
                                  {stepMetrics.isAllApproved
                                    ? '8/8 Approved (Selesai)'
                                    : evalRes.canonicalLabel}
                                </span>
                              </span>
                            </div>

                            {/* Metadata Rows */}
                            <div className="space-y-3">
                              <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-[#756B7D]">
                                    ID Circle
                                  </div>
                                  <div className="text-xs font-extrabold text-[#241B2B] mt-0.5 truncate">
                                    {item.participation.circleId}
                                  </div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-[#756B7D]">
                                    Departemen
                                  </div>
                                  <div className="text-xs font-extrabold text-[#241B2B] mt-0.5 truncate">
                                    {item.participation.departemen || '-'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-end justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-medium text-[#756B7D]">
                                    Circle Leader
                                  </div>
                                  <div className="text-xs font-extrabold text-[#241B2B] mt-0.5 truncate">
                                    {leaderName}
                                  </div>
                                </div>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-2.5 py-1.5 text-[11px] font-bold text-[#241B2B] shrink-0">
                                  <Users className="h-3.5 w-3.5 text-[#4B1C75]" />
                                  <span>{item.members.length} Anggota</span>
                                </span>
                              </div>
                            </div>

                            {/* Bottom Row: Shared RisalahStepProgress + Dynamic Quick Action */}
                            <div className="space-y-3 pt-1">
                              <RisalahStepProgress
                                steps={stepItems}
                                variant="compact"
                                onSelectStep={stepNum => openCircleDetail(pid, stepNum)}
                              />

                              <div className="flex items-center justify-between gap-2">
                                {stepMetrics.firstAwaitingStep !== null ? (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      openCircleDetail(pid, stepMetrics.firstAwaitingStep!);
                                    }}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-[11.5px] font-bold transition-colors whitespace-nowrap"
                                  >
                                    <span>Review Step {stepMetrics.firstAwaitingStep}</span>
                                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                                  </button>
                                ) : stepMetrics.firstRevisionStep !== null ? (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      openCircleDetail(pid, stepMetrics.firstRevisionStep!);
                                    }}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 px-3 py-2 text-[11.5px] font-bold transition-colors whitespace-nowrap"
                                  >
                                    <span>Menunggu Revisi Step {stepMetrics.firstRevisionStep}</span>
                                  </button>
                                ) : stepMetrics.isAllApproved ? (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      openCircleDetail(pid, 8);
                                    }}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-2 text-[11.5px] font-bold transition-colors whitespace-nowrap"
                                  >
                                    <span>Lihat Risalah Full Version</span>
                                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-full border border-slate-200 bg-slate-50 text-slate-400 px-3 py-2 text-[11.5px] font-semibold cursor-not-allowed whitespace-nowrap"
                                  >
                                    <span>Belum Submit</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </section>
                  ) : (
                    /* List View Mode */
                    <section className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden">
                      {/* Mobile Compact List Cards */}
                      <div className="md:hidden divide-y divide-[#E8E1EF]">
                        {paginatedCircles.map(item => {
                          const evalRes = getCircleEval(item);
                          const pid = item.participation.participationId;
                          const stepItems = getCircleStepItems(evalRes);
                          const stepMetrics = computeStepProgressMetrics(stepItems);
                          const leaderName =
                            item.leaderEmployee?.namaLengkap ||
                            item.participation.leaderEmployeeId ||
                            '-';
                          return (
                            <div
                              key={pid}
                              role="button"
                              tabIndex={0}
                              onClick={() => openCircleDetail(pid)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openCircleDetail(pid);
                                }
                              }}
                              className="w-full text-left p-4 hover:bg-[#F8F5FC] active:bg-[#F1EAF8]/60 transition-colors cursor-pointer space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-extrabold text-[#32114E] break-words">
                                    {item.participation.circleNameSnapshot}
                                  </div>
                                  <div className="text-[11px] font-mono font-bold text-[#4B1C75] mt-0.5">
                                    {item.participation.circleId} · {item.participation.departemen || '-'}
                                  </div>
                                </div>
                                <span
                                  title={evalRes.statusTitle}
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap shrink-0 ${evalRes.canonicalBadgeClass}`}
                                >
                                  {stepMetrics.isAllApproved && (
                                    <Check className="h-3 w-3 text-[#15803D]" />
                                  )}
                                  {!stepMetrics.isAllApproved &&
                                    evalRes.canonicalStatus === 'BELUM_APPROVE' &&
                                    evalRes.canonicalSubStatus === 'BELUM_DIREVIEW' && (
                                      <Clock className="h-3 w-3 text-[#4B1C75]" />
                                    )}
                                  {!stepMetrics.isAllApproved &&
                                    evalRes.canonicalStatus === 'BELUM_APPROVE' &&
                                    evalRes.canonicalSubStatus === 'REVISI' && (
                                      <AlertCircle className="h-3 w-3 text-[#B45309]" />
                                    )}
                                  {stepMetrics.isAllBelumSubmit && (
                                    <FileText className="h-3 w-3 text-[#756B7D]" />
                                  )}
                                  <span>
                                    {stepMetrics.isAllApproved
                                      ? '8/8 Approved (Selesai)'
                                      : evalRes.canonicalLabel}
                                  </span>
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#756B7D]">
                                <span className="truncate">
                                  Leader: <strong className="text-[#241B2B]">{leaderName}</strong>
                                </span>
                                <span className="font-semibold shrink-0">
                                  {item.members.length} Anggota
                                </span>
                              </div>

                              <RisalahStepProgress
                                steps={stepItems}
                                variant="compact"
                                onSelectStep={stepNum => openCircleDetail(pid, stepNum)}
                              />

                              <div className="flex justify-end pt-0.5">
                                {stepMetrics.firstAwaitingStep !== null ? (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      openCircleDetail(pid, stepMetrics.firstAwaitingStep!);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap"
                                  >
                                    <span>Review Step {stepMetrics.firstAwaitingStep}</span>
                                    <ArrowRight className="h-3 w-3 shrink-0" />
                                  </button>
                                ) : stepMetrics.firstRevisionStep !== null ? (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      openCircleDetail(pid, stepMetrics.firstRevisionStep!);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap"
                                  >
                                    <span>Menunggu Revisi Step {stepMetrics.firstRevisionStep}</span>
                                  </button>
                                ) : stepMetrics.isAllApproved ? (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      openCircleDetail(pid, 8);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap"
                                  >
                                    <span>Lihat Risalah Full Version</span>
                                    <ArrowRight className="h-3 w-3 shrink-0" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 text-slate-400 px-3 py-1.5 text-[11px] font-semibold cursor-not-allowed whitespace-nowrap"
                                  >
                                    <span>Belum Submit</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                              <th className="py-3 pl-5 pr-3">Nama Circle</th>
                              <th className="py-3 px-3">ID Circle</th>
                              <th className="py-3 px-3">Departemen</th>
                              <th className="py-3 px-3">Circle Leader</th>
                              <th className="py-3 px-3 min-w-[255px]">Progres 8-Step</th>
                              <th className="py-3 px-3">Status</th>
                              <th className="py-3 pl-3 pr-5 text-right min-w-[185px]">Aksi Cepat</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E1EF] text-xs">
                            {paginatedCircles.map(item => {
                              const evalRes = getCircleEval(item);
                              const pid = item.participation.participationId;
                              const stepItems = getCircleStepItems(evalRes);
                              const stepMetrics = computeStepProgressMetrics(stepItems);
                              return (
                                <tr
                                  key={pid}
                                  onClick={() => openCircleDetail(pid)}
                                  className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group"
                                >
                                  <td className="py-3.5 pl-5 pr-3 font-extrabold text-[#32114E]">
                                    <div>{item.participation.circleNameSnapshot}</div>
                                    <div className="text-[11px] font-medium text-[#756B7D] mt-0.5">
                                      {item.members.length} Anggota
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3 font-mono font-bold text-[#4B1C75]">
                                    {item.participation.circleId}
                                  </td>
                                  <td className="py-3.5 px-3 text-[#756B7D] font-medium">
                                    {item.participation.departemen || '-'}
                                  </td>
                                  <td className="py-3.5 px-3 font-semibold text-[#241B2B]">
                                    {item.leaderEmployee?.namaLengkap ||
                                      item.participation.leaderEmployeeId ||
                                      '-'}
                                  </td>
                                  <td className="py-3 px-3">
                                    <RisalahStepProgress
                                      steps={stepItems}
                                      variant="compact"
                                      onSelectStep={stepNum => openCircleDetail(pid, stepNum)}
                                    />
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <span
                                      title={evalRes.statusTitle}
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${evalRes.canonicalBadgeClass}`}
                                    >
                                      {stepMetrics.isAllApproved && (
                                        <Check className="h-3 w-3 text-[#15803D]" />
                                      )}
                                      {!stepMetrics.isAllApproved &&
                                        evalRes.canonicalStatus === 'BELUM_APPROVE' &&
                                        evalRes.canonicalSubStatus === 'BELUM_DIREVIEW' && (
                                          <Clock className="h-3 w-3 text-[#4B1C75]" />
                                        )}
                                      {!stepMetrics.isAllApproved &&
                                        evalRes.canonicalStatus === 'BELUM_APPROVE' &&
                                        evalRes.canonicalSubStatus === 'REVISI' && (
                                          <AlertCircle className="h-3 w-3 text-[#B45309]" />
                                        )}
                                      {stepMetrics.isAllBelumSubmit && (
                                        <FileText className="h-3 w-3 text-[#756B7D]" />
                                      )}
                                      <span>
                                        {stepMetrics.isAllApproved
                                          ? '8/8 Approved (Selesai)'
                                          : evalRes.canonicalLabel}
                                      </span>
                                    </span>
                                  </td>
                                  <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                                    {stepMetrics.firstAwaitingStep !== null ? (
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          openCircleDetail(pid, stepMetrics.firstAwaitingStep!);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap"
                                      >
                                        <span>Review Step {stepMetrics.firstAwaitingStep}</span>
                                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                                      </button>
                                    ) : stepMetrics.firstRevisionStep !== null ? (
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          openCircleDetail(pid, stepMetrics.firstRevisionStep!);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap"
                                      >
                                        <span>Menunggu Revisi Step {stepMetrics.firstRevisionStep}</span>
                                      </button>
                                    ) : stepMetrics.isAllApproved ? (
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          openCircleDetail(pid, 8);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap"
                                      >
                                        <span>Lihat Risalah Full Version</span>
                                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled
                                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 text-slate-400 px-3 py-1.5 text-[11px] font-semibold cursor-not-allowed whitespace-nowrap"
                                      >
                                        <span>Belum Submit</span>
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Pagination Footer */}
                  {filteredCircles.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="text-xs font-medium text-[#756B7D]">
                        Menampilkan {(safePage - 1) * PAGE_SIZE + 1} –{' '}
                        {Math.min(safePage * PAGE_SIZE, filteredCircles.length)} dari{' '}
                        {filteredCircles.length} Circle
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl border border-[#E8E1EF] bg-white text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-40 flex items-center justify-center transition-colors"
                          aria-label="Halaman sebelumnya"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>

                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                          <button
                            key={page}
                            type="button"
                            onClick={() => setCurrentPage(page)}
                            className={`h-11 min-w-11 sm:h-9 sm:min-w-9 px-2.5 rounded-xl border text-xs font-bold transition-colors ${
                              page === safePage
                                ? 'border-[#4B1C75] bg-white text-[#4B1C75] shadow-2xs'
                                : 'border-[#E8E1EF] bg-white text-[#756B7D] hover:bg-[#F8F5FC]'
                            }`}
                          >
                            {page}
                          </button>
                        ))}

                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                          className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl border border-[#E8E1EF] bg-white text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-40 flex items-center justify-center transition-colors"
                          aria-label="Halaman berikutnya"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* ======================== CIRCLE DETAIL & REVIEW WORKSPACE ======================== */
                <div className="space-y-5">
                  {/* Top Back Bar + Quick Circle Switcher */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => setDetailPid(null)}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center sm:justify-start gap-2 rounded-xl border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] hover:border-[#DDC9EB] px-3.5 py-2 text-xs font-bold text-[#4B1C75] shadow-2xs transition-colors"
                    >
                      <ArrowLeft className="h-4 w-4 shrink-0" />
                      <span>Kembali ke Daftar Data Circle</span>
                    </button>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <span className="text-xs font-semibold text-[#756B7D] hidden sm:inline shrink-0">
                        Ganti Circle:
                      </span>
                      <UbeSelect
                        value={selectedPid || ''}
                        onChange={val => openCircleDetail(val)}
                        ariaLabel="Ganti Circle"
                        alignMenu="right"
                        className="w-full sm:w-auto sm:min-w-[200px]"
                        buttonClassName="!h-11 sm:!h-9 !text-xs !font-bold"
                        options={circles.map(c => ({
                          value: c.participation.participationId,
                          label: `${c.participation.circleId} — ${c.participation.circleNameSnapshot}`
                        }))}
                      />
                    </div>
                  </div>

                  {/* Selected Circle Details, Risalah 8-Step & Review Panel */}
                  {selectedCircle && (
                    <div className="space-y-5 min-w-0">
                      {/* Circle Summary Card */}
                      <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-6 shadow-2xs space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#4B1C75] break-all">
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {selectedCircle.participation.circleId} ·{' '}
                                {selectedCircle.participation.participationId}
                              </span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-extrabold text-[#241B2B] mt-0.5 break-words">
                              {selectedCircle.participation.circleNameSnapshot}
                            </h2>
                            <p className="text-xs text-[#756B7D] mt-0.5 break-words">
                              {selectedCircle.participation.divisi} ·{' '}
                              {selectedCircle.participation.subDivisi} ·{' '}
                              <strong className="text-[#241B2B]">
                                {selectedCircle.participation.departemen}
                              </strong>
                            </p>
                          </div>
                          {(() => {
                            const selectedEval = getCircleEval(selectedCircle);
                            return (
                              <span
                                title={selectedEval.statusTitle}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${selectedEval.canonicalBadgeClass}`}
                              >
                                {selectedEval.canonicalStatus === 'APPROVED' && (
                                  <Check className="h-3.5 w-3.5 text-[#15803D]" />
                                )}
                                {selectedEval.canonicalStatus === 'BELUM_APPROVE' &&
                                  selectedEval.canonicalSubStatus === 'BELUM_DIREVIEW' && (
                                    <Clock className="h-3.5 w-3.5 text-[#4B1C75]" />
                                  )}
                                {selectedEval.canonicalStatus === 'BELUM_APPROVE' &&
                                  selectedEval.canonicalSubStatus === 'REVISI' && (
                                    <AlertCircle className="h-3.5 w-3.5 text-[#B45309]" />
                                  )}
                                {selectedEval.canonicalStatus === 'BELUM_SUBMIT' && (
                                  <FileText className="h-3.5 w-3.5 text-[#756B7D]" />
                                )}
                                <span>{selectedEval.canonicalLabel}</span>
                              </span>
                            );
                          })()}
                        </div>

                        {/* Team Info Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#E8E1EF] text-xs">
                          <div className="rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] p-3">
                            <div className="text-[10px] font-bold uppercase text-[#4B1C75]">
                              Circle Leader
                            </div>
                            <div className="font-bold text-[#241B2B] mt-0.5">
                              {selectedCircle.leaderEmployee?.namaLengkap ||
                                selectedCircle.participation.leaderEmployeeId}
                            </div>
                            <div className="text-[11px] text-[#756B7D] font-mono">
                              NIP: {selectedCircle.leaderEmployee?.nip || '-'}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] p-3">
                            <div className="text-[10px] font-bold uppercase text-[#4B1C75]">
                              Facilitator
                            </div>
                            <div className="font-bold text-[#241B2B] mt-0.5">
                              {selectedCircle.facilitatorEmployee?.namaLengkap ||
                                selectedCircle.participation.facilitatorEmployeeId ||
                                '-'}
                            </div>
                            <div className="text-[11px] text-[#756B7D] font-mono">
                              NIP: {selectedCircle.facilitatorEmployee?.nip || '-'}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] p-3">
                            <div className="text-[10px] font-bold uppercase text-[#4B1C75] flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              <span>Total Personel Tim</span>
                            </div>
                            <div className="font-bold text-[#241B2B] mt-0.5">
                              {selectedCircle.members.length} orang
                            </div>
                            <div className="text-[11px] text-[#756B7D] truncate">
                              {selectedCircle.members
                                .map(m => m.employee.namaPanggilan || m.employee.namaLengkap)
                                .join(', ')}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Risalah Full Version (Shared Latest Circle Workspace Component — Read-Only RBAC for Facilitator) */}
                      {role === 'FACILITATOR' && (
                        <RisalahFullVersionPanel
                          key={selectedCircle.participation.participationId}
                          snapshots={facFullVersions}
                          loading={facFullVersionsLoading}
                          readOnly
                          actorRole="FACILITATOR"
                          actorEmployeeId={user.leaderEmployeeId || user.username}
                          accessDeniedMessage={facFullVersionsAccessError}
                          onShowNotice={msg => setNotice(msg)}
                        />
                      )}

                      {/* Detached Freeze Overlay while submitting Review */}
                      {submitting && (
                        <UbeLoadingState
                          variant="overlay"
                          title="Menyimpan Keputusan Review..."
                          subtitle="Mengirim catatan evaluasi ke Google Sheets"
                        />
                      )}

                      {/* Risalah 8-Step Uploaded PDF/PPT Section */}
                      {(() => {
                          const normalizedRevs = normalizeGasReviews(selectedCircle.reviews);
                          const facWorkflow = evaluateFacilitatorEightStepWorkflow(
                            selectedCircle.files,
                            normalizedRevs
                          );
                          const uploadedStepsCount = countUploadedSteps(selectedCircle.files);
                          const currentStepNum =
                            activeFacStep >= 1 && activeFacStep <= 8 ? activeFacStep : 1;
                          const activeStepEntry = facWorkflow.steps[currentStepNum - 1];
                          const activeStepMeta = FACILITATOR_STEP_META[currentStepNum];
                          const docGroups = activeStepEntry.docGroups;
                          const primaryGroup = docGroups[0] || null;
                          const latest = primaryGroup?.activeVersion || null;
                          const facState = activeStepEntry.facState;
                          const seqGate = activeStepEntry.seqGate;
                          const isFacApproved = facState.status === 'LULUS_REVIEW';
                          const isSequentialApproveLocked =
                            !isFacApproved && Boolean(seqGate && !seqGate.isPriorSequenceApproved);
                          const subsequentApprovedSteps = facWorkflow.steps
                            .filter(
                              s =>
                                s.step > currentStepNum && s.facState.status === 'LULUS_REVIEW'
                            )
                            .map(s => s.step);
                          const isStepSubmitting = submitting && submittingStep === currentStepNum;

                          const activeHeaderStatus = !latest
                            ? {
                                label: 'Belum Submit',
                                badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]',
                                icon: 'none' as const
                              }
                            : facState.status === 'LULUS_REVIEW'
                              ? {
                                  label: 'Approved',
                                  badgeClass: 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]',
                                  icon: 'approved' as const
                                }
                              : facState.status === 'PERLU_REVISI'
                                ? {
                                    label: 'Belum Approve • Revisi',
                                    badgeClass: 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]',
                                    icon: 'revision' as const
                                  }
                                : {
                                    label: 'Belum Approve • Belum Direview',
                                    badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]',
                                    icon: 'pending' as const
                                  };

                          return (
                            <div className="space-y-3.5">
                              {/* Section Title Bar */}
                              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                                <div>
                                  <h3 className="text-base font-extrabold text-[#241B2B]">
                                    Dokumen Risalah 8-Step (PDF / PPT)
                                  </h3>
                                  <p className="text-xs text-[#756B7D]">
                                    <span className="hidden lg:inline">
                                      Pilih Step pada panel navigasi kiri untuk meninjau dokumen dan
                                      memberikan{' '}
                                    </span>
                                    <span className="lg:hidden">
                                      Pilih Step di bawah untuk meninjau dokumen dan memberikan{' '}
                                    </span>
                                    <strong>Review &amp; Feedback Fasilitator</strong>.
                                  </p>
                                </div>
                                <span className="rounded-full bg-[#F1EAF8] px-3 py-1 text-xs font-bold text-[#4B1C75] tabular-nums">
                                  {uploadedStepsCount}/8 Step Terisi
                                </span>
                              </div>

                              {/* Horizontal Two-Panel Layout: Left Step Navigation + Right Selected Step Detail */}
                              <div className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-4 lg:gap-5 items-start">
                                {/* MOBILE & TABLET COMPACT STEP PICKER (<lg) */}
                                <div className="lg:hidden rounded-2xl border border-[#E8E1EF] bg-white p-3.5 shadow-2xs space-y-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="text-[10.5px] font-bold tracking-wider uppercase text-[#4B1C75]">
                                        NAVIGASI RISALAH 8-STEP
                                      </div>
                                      <div className="text-xs font-bold text-[#241B2B] truncate mt-0.5">
                                        Step {currentStepNum}/8 · {activeStepMeta.title}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setMobileStepListOpen(prev => !prev)}
                                      aria-expanded={mobileStepListOpen}
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] px-3 text-xs font-bold text-[#4B1C75] shrink-0 transition-colors"
                                    >
                                      <span>{mobileStepListOpen ? 'Tutup' : 'Daftar Step'}</span>
                                      <ChevronDown
                                        className={`h-4 w-4 transition-transform duration-200 ${
                                          mobileStepListOpen ? 'rotate-180' : ''
                                        }`}
                                      />
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                                    {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                                      const entry = facWorkflow.steps[stepNum - 1];
                                      const stepActiveVer = entry.activeVersion;
                                      const stepStatus = entry.facState.status;
                                      const isSelected = stepNum === currentStepNum;

                                      const pillClass = isSelected
                                        ? 'bg-[#8B3FC7] border-[#4B1C75] text-white shadow-xs ring-2 ring-[#DDC9EB]'
                                        : !stepActiveVer
                                          ? 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]'
                                          : stepStatus === 'LULUS_REVIEW'
                                            ? 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]'
                                            : stepStatus === 'PERLU_REVISI'
                                              ? 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]'
                                              : 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]';

                                      return (
                                        <button
                                          key={stepNum}
                                          type="button"
                                          onClick={() => setActiveFacStep(stepNum)}
                                          aria-current={isSelected ? 'step' : undefined}
                                          aria-label={`Step ${stepNum}: ${FACILITATOR_STEP_META[stepNum].title}`}
                                          className={`min-h-[44px] rounded-xl border text-xs font-extrabold tabular-nums flex flex-col items-center justify-center transition-colors ${pillClass}`}
                                        >
                                          <span>S{stepNum}</span>
                                        </button>
                                      );
                                    })}
                                  </div>

                                  {mobileStepListOpen && (
                                    <nav
                                      className="pt-2 border-t border-[#E8E1EF] space-y-1.5"
                                      aria-label="Daftar lengkap Step 1 sampai 8"
                                    >
                                      {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                                        const entry = facWorkflow.steps[stepNum - 1];
                                        const meta = FACILITATOR_STEP_META[stepNum];
                                        const stepActiveVer = entry.activeVersion;
                                        const stepStatus = entry.facState.status;
                                        const isSelected = stepNum === currentStepNum;
                                        const navStatusLabel = !stepActiveVer
                                          ? 'Belum Submit'
                                          : stepStatus === 'LULUS_REVIEW'
                                            ? 'Approved'
                                            : stepStatus === 'PERLU_REVISI'
                                              ? 'Belum Approve • Revisi'
                                              : 'Belum Approve • Belum Direview';
                                        const navStatusTextClass = !stepActiveVer
                                          ? 'text-[#756B7D]'
                                          : stepStatus === 'LULUS_REVIEW'
                                            ? 'text-[#15803D] font-semibold'
                                            : stepStatus === 'PERLU_REVISI'
                                              ? 'text-[#B45309] font-semibold'
                                              : 'text-[#4B1C75] font-medium';

                                        return (
                                          <button
                                            key={stepNum}
                                            type="button"
                                            onClick={() => {
                                              setActiveFacStep(stepNum);
                                              setMobileStepListOpen(false);
                                            }}
                                            className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 py-2 text-left border transition-colors ${
                                              isSelected
                                                ? 'bg-[#F1EAF8] border-[#DDC9EB] text-[#32114E]'
                                                : 'bg-white border-transparent hover:bg-[#F8F5FC] text-[#241B2B]'
                                            }`}
                                          >
                                            <span
                                              className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums ${
                                                isSelected
                                                  ? 'bg-[#8B3FC7] text-white'
                                                  : 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#4B1C75]'
                                              }`}
                                            >
                                              {stepNum}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                              <div className="text-xs font-bold leading-snug break-words">
                                                {meta.title}
                                              </div>
                                              <div className={`text-[11px] ${navStatusTextClass}`}>
                                                {stepActiveVer
                                                  ? `${stepActiveVer.versionTag} · ${navStatusLabel}`
                                                  : navStatusLabel}
                                              </div>
                                            </div>
                                          </button>
                                        );
                                      })}
                                    </nav>
                                  )}
                                </div>

                                {/* LEFT PANEL — STEP NAVIGATION (1..8) DESKTOP */}
                                <aside className="hidden lg:block rounded-2xl border border-[#E8E1EF] bg-white p-4 shadow-2xs">
                                  <div className="flex items-center justify-between px-1 pb-3 mb-2.5 border-b border-[#E8E1EF]">
                                    <span className="text-[11px] font-bold tracking-wider uppercase text-[#4B1C75]">
                                      RISALAH 8-STEP
                                    </span>
                                    <span className="text-[11px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2.5 py-0.5 rounded-full tabular-nums">
                                      {uploadedStepsCount}/8
                                    </span>
                                  </div>

                                  <nav
                                    className="space-y-1.5"
                                    aria-label="Navigasi Dokumen Risalah 8-Step"
                                  >
                                    {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                                      const entry = facWorkflow.steps[stepNum - 1];
                                      const meta = FACILITATOR_STEP_META[stepNum];
                                      const stepActiveVer = entry.activeVersion;
                                      const stepStatus = entry.facState.status;
                                      const isSelected = stepNum === currentStepNum;

                                      const navStatusLabel = !stepActiveVer
                                        ? 'Belum Submit'
                                        : stepStatus === 'LULUS_REVIEW'
                                          ? 'Approved'
                                          : stepStatus === 'PERLU_REVISI'
                                            ? 'Belum Approve • Revisi'
                                            : 'Belum Approve • Belum Direview';

                                      const navStatusTextClass = !stepActiveVer
                                        ? isSelected
                                          ? 'text-[#32114E]'
                                          : 'text-[#756B7D]'
                                        : stepStatus === 'LULUS_REVIEW'
                                          ? 'text-[#15803D] font-semibold'
                                          : stepStatus === 'PERLU_REVISI'
                                            ? 'text-[#B45309] font-semibold'
                                            : isSelected
                                              ? 'text-[#32114E] font-medium'
                                              : 'text-[#756B7D] font-medium';

                                      const circleIndicatorClass = isSelected
                                        ? 'bg-[#8B3FC7] text-white shadow-2xs'
                                        : !stepActiveVer
                                          ? 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                                          : stepStatus === 'LULUS_REVIEW'
                                            ? 'bg-[#E6F8EE] text-[#15803D]'
                                            : stepStatus === 'PERLU_REVISI'
                                              ? 'bg-[#FEF5E7] text-[#B45309] border border-[#FDE68A]'
                                              : 'bg-[#F1EAF8] text-[#4B1C75]';

                                      return (
                                        <button
                                          key={stepNum}
                                          type="button"
                                          onClick={() => setActiveFacStep(stepNum)}
                                          aria-current={isSelected ? 'step' : undefined}
                                          className={`w-full flex items-start gap-3 rounded-xl px-3 py-2.5 text-left border transition-colors ${
                                            isSelected
                                              ? 'bg-[#F1EAF8] border-[#DDC9EB] text-[#32114E]'
                                              : 'bg-white border-transparent hover:bg-[#F8F5FC] text-[#241B2B]'
                                          }`}
                                        >
                                          <span
                                            className={`mt-0.5 h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums transition-colors ${circleIndicatorClass}`}
                                          >
                                            {stepNum}
                                          </span>

                                          <div className="min-w-0 flex-1">
                                            <div
                                              className={`text-xs font-bold leading-snug break-words ${
                                                isSelected ? 'text-[#32114E]' : 'text-[#241B2B]'
                                              }`}
                                            >
                                              {meta.title}
                                            </div>
                                            <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[11px] leading-tight">
                                              {stepActiveVer ? (
                                                <>
                                                  <span className="font-bold text-[#4B1C75] tabular-nums">
                                                    {stepActiveVer.versionTag}
                                                  </span>
                                                  <span
                                                    className="text-[#756B7D]"
                                                    aria-hidden="true"
                                                  >
                                                    ·
                                                  </span>
                                                  <span className={navStatusTextClass}>
                                                    {navStatusLabel}
                                                  </span>
                                                </>
                                              ) : (
                                                <span className={navStatusTextClass}>
                                                  {navStatusLabel}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </nav>
                                </aside>

                                {/* RIGHT PANEL — SELECTED STEP DETAIL */}
                                <section
                                  id={`reviewer-step-card-${currentStepNum}`}
                                  className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-6 shadow-2xs space-y-5 min-w-0"
                                >
                                  {/* Selected Step Header */}
                                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-[#E8E1EF]">
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[11px] font-bold tracking-wider uppercase text-[#4B1C75]">
                                        STEP {currentStepNum} DARI 8
                                      </div>
                                      <h4 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#241B2B] leading-tight">
                                        {activeStepMeta.title}
                                      </h4>
                                      <p className="mt-1 text-xs sm:text-[13px] text-[#756B7D] leading-relaxed">
                                        {activeStepMeta.description}
                                      </p>
                                    </div>
                                    <span
                                      className={`inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1 text-xs font-bold shrink-0 ${activeHeaderStatus.badgeClass}`}
                                    >
                                      {activeHeaderStatus.icon === 'approved' && (
                                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                      )}
                                      {(activeHeaderStatus.icon === 'revision' ||
                                        activeHeaderStatus.icon === 'pending') && (
                                        <Clock className="h-3.5 w-3.5 shrink-0" />
                                      )}
                                      <span>{activeHeaderStatus.label}</span>
                                    </span>
                                  </div>

                                  {/* Active Document Section */}
                                  <div className="space-y-3">
                                    <div>
                                      <h5 className="text-xs sm:text-sm font-bold text-[#241B2B]">
                                        Dokumen Aktif — Step {currentStepNum}
                                      </h5>
                                      <p className="text-[11px] text-[#756B7D] mt-0.5">
                                        Menampilkan versi terbaru tiap jenis dokumen. Versi lama
                                        tersimpan di Riwayat Versi.
                                      </p>
                                    </div>

                                    {docGroups.length > 0 ? (
                                      <div className="space-y-3">
                                        {docGroups.map(group => {
                                          const active = group.activeVersion;
                                          const isPpt = isPptFile(
                                            active.fileName,
                                            active.mimeType
                                          );
                                          const approvalTimestamp =
                                            isFacApproved &&
                                            group.documentTypeKey === primaryGroup?.documentTypeKey
                                              ? facState.approvalRecord?.timestamp || null
                                              : null;
                                          return (
                                            <div
                                              key={group.documentTypeKey}
                                              className="rounded-xl border border-[#DDC9EB] bg-[#F8F5FD]/60 p-4 space-y-3"
                                            >
                                              <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                  <span className="text-xs font-bold text-[#241B2B]">
                                                    {group.documentTypeLabel || 'Dokumen Risalah'}
                                                  </span>
                                                  <span className="rounded-full bg-[#F1EAF8] border border-[#DDC9EB] px-2.5 py-0.5 text-[10.5px] font-bold text-[#32114E] tabular-nums">
                                                    Versi Terbaru · {active.versionTag}
                                                  </span>
                                                </div>
                                                <span
                                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${activeHeaderStatus.badgeClass}`}
                                                >
                                                  {activeHeaderStatus.label}
                                                </span>
                                              </div>

                                              <div className="flex items-start gap-3 min-w-0">
                                                <div
                                                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                                                    isPpt
                                                      ? 'bg-[#FEF5E7] text-orange-600'
                                                      : 'bg-[#F1EAF8] text-[#4B1C75]'
                                                  }`}
                                                >
                                                  {isPpt ? (
                                                    <Presentation className="h-5 w-5" />
                                                  ) : (
                                                    <FileText className="h-5 w-5" />
                                                  )}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                  <div
                                                    className="text-xs sm:text-sm font-bold text-[#241B2B] break-words [overflow-wrap:anywhere] sm:break-normal sm:truncate"
                                                    title={active.fileName}
                                                  >
                                                    {active.fileName}
                                                  </div>
                                                  <div className="mt-1 text-[11.5px] text-[#756B7D] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                    <span className="font-semibold text-[#4B1C75]">
                                                      {active.fileTypeLabel}
                                                    </span>
                                                    <span aria-hidden="true">·</span>
                                                    <span>{formatFileSize(active.sizeBytes)}</span>
                                                    <span aria-hidden="true">·</span>
                                                    <span>
                                                      Diunggah {formatDateTimeId(active.uploadedAt)}
                                                    </span>
                                                    {approvalTimestamp && (
                                                      <>
                                                        <span aria-hidden="true">·</span>
                                                        <span>
                                                          Approved{' '}
                                                          {formatDateTimeId(approvalTimestamp)}
                                                        </span>
                                                      </>
                                                    )}
                                                  </div>
                                                </div>
                                              </div>

                                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                                {active.fileId && (
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      setPreviewFile({
                                                        fileId: active.fileId,
                                                        fileName: active.fileName,
                                                        viewUrl: active.viewUrl,
                                                        step: currentStepNum
                                                      })
                                                    }
                                                    className="flex-1 sm:flex-none min-w-[120px] sm:min-w-0 min-h-[44px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                                                  >
                                                    <Eye className="h-3.5 w-3.5 shrink-0" />
                                                    <span>Preview</span>
                                                  </button>
                                                )}
                                                {active.viewUrl && (
                                                  <a
                                                    href={active.viewUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex-1 sm:flex-none min-w-[120px] sm:min-w-0 min-h-[44px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                                                  >
                                                    <span>Buka Drive</span>
                                                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                                  </a>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => setHistoryGroup(group)}
                                                  className="flex-1 sm:flex-none min-w-[130px] sm:min-w-0 min-h-[44px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                                                >
                                                  <History className="h-3.5 w-3.5 shrink-0" />
                                                  <span>
                                                    Riwayat Versi
                                                    {group.totalVersions > 1
                                                      ? ` (${group.totalVersions})`
                                                      : ''}
                                                  </span>
                                                </button>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      <div className="rounded-xl border border-dashed border-[#DDC9EB] bg-[#F8F5FD] px-5 py-8 text-center space-y-2">
                                        <div className="mx-auto h-10 w-10 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center">
                                          <FileText className="h-5 w-5" />
                                        </div>
                                        <div className="text-sm font-bold text-[#241B2B]">
                                          Belum Submit
                                        </div>
                                        <p className="text-xs text-[#756B7D] max-w-md mx-auto leading-relaxed">
                                          Circle belum mensubmit dokumen Risalah (PDF / PPT) untuk{' '}
                                          <strong className="font-semibold text-[#241B2B]">
                                            Step {currentStepNum} — {activeStepMeta.title}
                                          </strong>
                                          . Tombol review dinonaktifkan hingga dokumen disubmit.
                                        </p>
                                        <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                                          <button
                                            type="button"
                                            disabled
                                            aria-disabled="true"
                                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white text-[#756B7D] px-4 py-2 text-xs font-bold opacity-60 cursor-not-allowed"
                                          >
                                            <Clock className="h-3.5 w-3.5" />
                                            <span>Minta Revisi</span>
                                          </button>
                                          <button
                                            type="button"
                                            disabled
                                            aria-disabled="true"
                                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white text-[#756B7D] px-4 py-2 text-xs font-bold opacity-60 cursor-not-allowed"
                                          >
                                            <Send className="h-3.5 w-3.5" />
                                            <span>Approve</span>
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Review & Feedback Facilitator Panel (when active document exists) */}
                                  {latest && (
                                    <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD]/50 p-4 sm:p-5 space-y-3.5">
                                      {!isFacApproved && (
                                        <div className="space-y-2.5">
                                          <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <div className="flex items-center gap-2 text-xs sm:text-[13px] font-extrabold text-[#4B1C75]">
                                              <MessageSquare className="h-4 w-4 text-[#4B1C75]" />
                                              <span>
                                                Review &amp; Feedback Fasilitator — Step{' '}
                                                {currentStepNum} ({latest.versionTag})
                                              </span>
                                            </div>
                                            {facState.revisionCount > 0 && (
                                              <span className="text-[11px] font-semibold text-[#B45309] tabular-nums">
                                                Revisi diminta {facState.revisionCount}× pada{' '}
                                                {latest.versionTag}
                                              </span>
                                            )}
                                          </div>

                                          {/* Previous Revision Decision Summary (when currently Perlu Revisi) */}
                                          {facState.status === 'PERLU_REVISI' &&
                                            facState.latestRevisionRecord && (
                                              <div className="rounded-lg border border-[#FDE68A] bg-[#FEF5E7]/70 px-3.5 py-2.5 space-y-1.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                  <span className="text-[11.5px] font-bold text-[#B45309]">
                                                    Keputusan Review Sebelumnya: Belum Approve • Revisi (
                                                    {facState.latestRevisionRecord.reviewerName ||
                                                      displayName}
                                                    )
                                                  </span>
                                                  {facState.latestRevisionRecord.timestamp && (
                                                    <span className="text-[11px] text-[#756B7D] tabular-nums">
                                                      {formatDateTimeId(
                                                        facState.latestRevisionRecord.timestamp
                                                      )}
                                                    </span>
                                                  )}
                                                </div>
                                                {facState.latestRevisionRecord.comment && (
                                                  <p className="text-xs text-[#241B2B] leading-relaxed">
                                                    &ldquo;{facState.latestRevisionRecord.comment}
                                                    &rdquo;
                                                  </p>
                                                )}
                                              </div>
                                            )}
                                        </div>
                                      )}

                                      {/* Cascading Reset Notice */}
                                      {facState.wasResetByCascade && (
                                        <div className="flex items-start gap-2 rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs text-[#756B7D] leading-snug">
                                          <Clock className="h-3.5 w-3.5 text-[#4B1C75] shrink-0 mt-0.5" />
                                          <span>
                                            Status dikembalikan ke{' '}
                                            <strong className="font-semibold text-[#241B2B]">
                                              Belum Approve • Belum Direview
                                            </strong>{' '}
                                            karena revisi pada{' '}
                                            <strong className="font-semibold text-[#241B2B]">
                                              {facState.resetByStep
                                                ? `Step ${facState.resetByStep}`
                                                : 'Step sebelumnya'}
                                            </strong>
                                            . Review ulang setelah Step sebelumnya berstatus Approved.
                                          </span>
                                        </div>
                                      )}

                                      {/* Revision / Evaluation Comment Input */}
                                      <div>
                                        <label
                                          htmlFor={`fac-review-comment-${currentStepNum}`}
                                          className="block text-[11.5px] font-bold text-[#241B2B] mb-1.5"
                                        >
                                          Catatan Evaluasi / Revisi
                                        </label>
                                        <textarea
                                          id={`fac-review-comment-${currentStepNum}`}
                                          rows={3}
                                          value={stepComments[currentStepNum] || ''}
                                          disabled={submitting}
                                          onChange={e => {
                                            const val = e.target.value;
                                            setStepComments(prev => ({
                                              ...prev,
                                              [currentStepNum]: val
                                            }));
                                            if (val.trim() && stepCommentErrors[currentStepNum]) {
                                              setStepCommentErrors(prev => {
                                                const next = { ...prev };
                                                delete next[currentStepNum];
                                                return next;
                                              });
                                            }
                                          }}
                                          placeholder={
                                            isFacApproved
                                              ? `Tuliskan catatan revisi jika ingin mengubah status Step ${currentStepNum} menjadi Belum Approve • Revisi...`
                                              : `Tuliskan catatan evaluasi Step ${currentStepNum} (wajib diisi untuk Minta Revisi)...`
                                          }
                                          className={`w-full min-h-[96px] rounded-lg border px-3 py-2.5 text-sm sm:text-[13px] text-[#241B2B] placeholder:text-[#756B7D] focus:bg-white focus:outline-hidden disabled:opacity-60 ${
                                            stepCommentErrors[currentStepNum]
                                              ? 'border-[#F59E0B] bg-[#FFFBEB] focus:border-[#D97706]'
                                              : 'border-[#E8E1EF] bg-white focus:border-[#8B3FC7]'
                                          }`}
                                        />
                                        {stepCommentErrors[currentStepNum] && (
                                          <p className="mt-1 text-[11px] font-medium text-[#B45309]">
                                            {stepCommentErrors[currentStepNum]}
                                          </p>
                                        )}
                                      </div>

                                      {/* Cascading Impact Hint */}
                                      {subsequentApprovedSteps.length > 0 && (
                                        <div className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11.5px] text-[#92400E] leading-snug">
                                          <AlertCircle className="h-3.5 w-3.5 text-[#D97706] shrink-0 mt-0.5" />
                                          <span>
                                            Memilih{' '}
                                            <strong className="font-semibold">Minta Revisi</strong>{' '}
                                            pada Step {currentStepNum} akan mengembalikan status{' '}
                                            <strong className="font-semibold">
                                              Step {subsequentApprovedSteps.join(', ')}
                                            </strong>{' '}
                                            menjadi Belum Approve • Belum Direview.
                                          </span>
                                        </div>
                                      )}

                                      {/* Sequential Approval Lock Notice */}
                                      {isSequentialApproveLocked && seqGate?.lockReason && (
                                        <div className="flex items-start gap-2 rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-[11.5px] text-[#756B7D] leading-snug">
                                          <Lock className="h-3.5 w-3.5 text-[#4B1C75] shrink-0 mt-0.5" />
                                          <span>
                                            Approve terkunci hingga{' '}
                                            <strong className="font-semibold text-[#241B2B]">
                                              Step {seqGate.firstBlockingStep}
                                            </strong>{' '}
                                            {seqGate.blockingSteps.length > 1
                                              ? `(dan ${seqGate.blockingSteps.length - 1} step sebelumnya) `
                                              : ''}
                                            berstatus Approved. Anda tetap dapat memilih
                                            Minta Revisi.
                                          </span>
                                        </div>
                                      )}

                                      {/* Review Decision Buttons */}
                                      <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center sm:justify-end gap-2.5 pt-1">
                                        <button
                                          type="button"
                                          disabled={submitting}
                                          onClick={() =>
                                            void handleDecision('PERLU_REVISI', currentStepNum)
                                          }
                                          className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#FDE68A] bg-[#FEF5E7] hover:bg-[#FDEBC8] text-[#B45309] px-4 py-2 text-xs font-bold disabled:opacity-50 transition-colors"
                                        >
                                          {isStepSubmitting ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <Clock className="h-3.5 w-3.5" />
                                          )}
                                          <span>Minta Revisi</span>
                                        </button>

                                        {isFacApproved ? (
                                          <button
                                            type="button"
                                            disabled
                                            aria-disabled="true"
                                            title="Step ini sudah berstatus Approved untuk versi dokumen ini"
                                            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C6F0D8] bg-[#E6F8EE] text-[#15803D] px-4 py-2 text-xs font-bold cursor-not-allowed"
                                          >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            <span>Approved</span>
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            disabled={submitting || isSequentialApproveLocked}
                                            aria-disabled={
                                              submitting || isSequentialApproveLocked
                                            }
                                            title={
                                              isSequentialApproveLocked && seqGate?.lockReason
                                                ? seqGate.lockReason
                                                : undefined
                                            }
                                            onClick={() =>
                                              void handleDecision('LULUS_REVIEW', currentStepNum)
                                            }
                                            className={`min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                                              isSequentialApproveLocked
                                                ? 'border border-[#E8E1EF] bg-white text-[#756B7D] cursor-not-allowed'
                                                : 'bg-[#8B3FC7] hover:bg-[#762EAA] text-white disabled:opacity-50 shadow-2xs'
                                            }`}
                                          >
                                            {isStepSubmitting ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : isSequentialApproveLocked ? (
                                              <Lock className="h-3.5 w-3.5" />
                                            ) : (
                                              <Send className="h-3.5 w-3.5" />
                                            )}
                                            <span>Approve</span>
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  {/* Step-to-Step Footer Navigation */}
                                  <div className="flex items-center justify-between gap-2 sm:gap-3 pt-4 border-t border-[#E8E1EF]">
                                    <button
                                      type="button"
                                      disabled={currentStepNum <= 1}
                                      onClick={() =>
                                        setActiveFacStep(prev => Math.max(1, prev - 1))
                                      }
                                      className="min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-white px-3 sm:px-3.5 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                                      <span className="sm:hidden">Sebelumnya</span>
                                      <span className="hidden sm:inline">Step Sebelumnya</span>
                                    </button>
                                    <span className="text-[11px] font-semibold text-[#756B7D] tabular-nums whitespace-nowrap">
                                      Step {currentStepNum} / 8
                                    </span>
                                    <button
                                      type="button"
                                      disabled={currentStepNum >= 8}
                                      onClick={() =>
                                        setActiveFacStep(prev => Math.min(8, prev + 1))
                                      }
                                      className="min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#4B1C75] bg-white px-3 sm:px-3.5 py-2 text-xs font-semibold text-[#32114E] hover:bg-[#F8F5FC] disabled:opacity-45 disabled:border-[#E8E1EF] disabled:text-[#756B7D] disabled:cursor-not-allowed transition-colors"
                                    >
                                      <span className="sm:hidden">Berikutnya</span>
                                      <span className="hidden sm:inline">Step Berikutnya</span>
                                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                                    </button>
                                  </div>
                                </section>
                              </div>
                            </div>
                          );
                        })()}

                      {/* Review History Card (Shown when reviews exist) */}
                      {selectedCircle.reviews.length > 0 && (
                        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-6 shadow-2xs space-y-3">
                          <div className="flex items-center gap-2">
                            <ClipboardCheck className="h-4 w-4 text-[#4B1C75]" />
                            <h3 className="text-sm font-extrabold text-[#241B2B]">
                              Riwayat Review & Approval ({selectedCircle.reviews.length})
                            </h3>
                          </div>
                          <div className="space-y-2">
                            {[...selectedCircle.reviews].reverse().map(rev => {
                              const isPositive =
                                rev.decision === 'APPROVED' || rev.decision === 'LULUS_REVIEW';
                              const isCascadeReset =
                                rev.decision === 'MENUNGGU_REVIEW' ||
                                rev.decision === 'RESET_MENUNGGU_REVIEW';
                              return (
                                <div
                                  key={rev.recordId}
                                  className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3 text-xs flex flex-col gap-1"
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-bold text-[#241B2B]">
                                        {rev.actorName}
                                      </span>
                                      <span className="rounded-full bg-[#F1EAF8] px-2 py-0.5 text-[10px] font-bold text-[#4B1C75]">
                                        {rev.actorRole}
                                      </span>
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                          isPositive
                                            ? 'bg-[#E8F8F0] text-[#15803D]'
                                            : isCascadeReset
                                              ? 'bg-[#F8F5FD] text-[#756B7D]'
                                              : 'bg-[#FEF5E7] text-[#B45309]'
                                        }`}
                                      >
                                        {isCascadeReset ? 'MENUNGGU_REVIEW' : rev.decision}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-[#756B7D]">
                                      {rev.timestamp
                                        ? new Date(rev.timestamp).toLocaleString('id-ID')
                                        : ''}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#4B1C75] font-semibold break-words">
                                    {rev.versionId}
                                  </div>
                                  {rev.comment && (
                                    <p className="text-[#756B7D] leading-relaxed break-words">
                                      {rev.comment}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi utama mobile"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#E8E1EF] px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-2 shadow-lg"
      >
        <button
          type="button"
          onClick={openOverview}
          className={`flex-1 max-w-[180px] min-h-[48px] flex flex-col items-center justify-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
            activeTab === 'overview'
              ? 'text-[#4B1C75] bg-[#F1EAF8]'
              : 'text-[#756B7D] hover:text-[#32114E]'
          }`}
        >
          <Home className="h-4 w-4 shrink-0" />
          <span>Overview</span>
        </button>
        <button
          type="button"
          onClick={openDataCircleDirectory}
          className={`flex-1 max-w-[180px] min-h-[48px] flex flex-col items-center justify-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
            activeTab === 'data-circle'
              ? 'text-[#4B1C75] bg-[#F1EAF8]'
              : 'text-[#756B7D] hover:text-[#32114E]'
          }`}
        >
          <Layers className="h-4 w-4 shrink-0" />
          <span>Data Circle ({circles.length})</span>
        </button>
      </nav>

      {/* Read-Only Version History Drawer */}
      <DocumentVersionHistoryModal
        isOpen={Boolean(historyGroup)}
        group={historyGroup}
        stepTitle={historyGroup ? STEP_TITLES[historyGroup.step] : undefined}
        onClose={() => setHistoryGroup(null)}
        onPreviewVersion={ver => {
          if (ver.fileId) {
            setPreviewFile({
              fileId: ver.fileId,
              fileName: `${ver.versionTag} · ${ver.fileName}`,
              viewUrl: ver.viewUrl,
              step: ver.step
            });
          }
        }}
      />

      {/* Inline Drive Preview Modal */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/75 backdrop-blur-xs p-2 sm:p-4"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-5xl h-[92dvh] sm:h-[85vh] rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col border border-[#E8E1EF]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-[#E8E1EF] bg-[#F8F5FD] shrink-0">
              <div className="text-xs sm:text-sm font-bold text-[#241B2B] truncate min-w-0">
                Step {previewFile.step} · {previewFile.fileName}
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <a
                  href={previewFile.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-[#F1EAF8] px-3 sm:px-2.5 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#DDC9EB]"
                >
                  <span>Tab Baru</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  aria-label="Tutup preview"
                  className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              title={previewFile.fileName}
              src={`https://drive.google.com/file/d/${previewFile.fileId}/preview`}
              className="flex-1 w-full border-0 bg-[#F8F5FC]"
              allow="autoplay"
            />
          </div>
        </div>
      )}

      {/* Facilitator Account Profile Modal */}
      {isFacProfileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/60 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setIsFacProfileModalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E8E1EF] shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#E8E1EF] bg-[#F8F5FD] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 rounded-full bg-[#8B3FC7] text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#241B2B] truncate">Profil Akun</h3>
                  <p className="text-xs text-[#756B7D] truncate">Facilitator Workspace · AICON 2027</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFacProfileModalOpen(false)}
                className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] shrink-0"
                aria-label="Tutup profil akun"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-3.5 text-sm overflow-y-auto">
              <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#756B7D] shrink-0">Nama Lengkap</span>
                  <span className="text-xs font-bold text-[#241B2B] text-right uppercase break-words">
                    {displayName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D] shrink-0">Role</span>
                  <span className="text-xs font-semibold text-[#4B1C75]">Facilitator</span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D] shrink-0">NIP / Username</span>
                  <span className="text-xs font-mono font-semibold text-[#241B2B] break-all text-right">
                    {user.username}
                  </span>
                </div>
                {user.email && (
                  <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                    <span className="text-xs text-[#756B7D] flex items-center gap-1.5 shrink-0">
                      <Mail className="h-3.5 w-3.5 text-[#4B1C75]" />
                      <span>Email</span>
                    </span>
                    <span className="text-xs font-medium text-[#241B2B] break-all text-right">
                      {user.email}
                    </span>
                  </div>
                )}
                {user.picUnit && (
                  <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                    <span className="text-xs text-[#756B7D] shrink-0">Unit</span>
                    <span className="text-xs font-medium text-[#241B2B] text-right break-words">
                      {user.picUnit}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D] shrink-0">Circle Pendampingan</span>
                  <span className="text-xs font-bold text-[#241B2B]">{circles.length} Circle</span>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFacProfileModalOpen(false);
                    setPwFeedback(null);
                    setOldPassword('');
                    setNewPassword('');
                    setConfirmNewPassword('');
                    setIsFacPasswordModalOpen(true);
                  }}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8] px-3.5 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Ubah Kata Sandi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFacProfileModalOpen(false)}
                  className="min-h-[44px] sm:min-h-0 rounded-xl bg-[#4B1C75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#762EAA] transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Facilitator Change Password Modal */}
      {isFacPasswordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/60 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setIsFacPasswordModalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E8E1EF] shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#E8E1EF] bg-[#F8F5FD] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#241B2B] truncate">Ubah Kata Sandi</h3>
                  <p className="text-xs text-[#756B7D] truncate">
                    Akun Facilitator · <span className="font-mono font-semibold">{user.username}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFacPasswordModalOpen(false)}
                className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] shrink-0"
                aria-label="Tutup ubah kata sandi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleFacilitatorPasswordSubmit}
              className="p-5 sm:p-6 space-y-4 overflow-y-auto"
            >
              {pwFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-start gap-2 border ${
                    pwFeedback.type === 'success'
                      ? 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]'
                      : 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]'
                  }`}
                >
                  {pwFeedback.type === 'success' ? (
                    <Check className="h-4 w-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  )}
                  <span>{pwFeedback.message}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#756B7D] mb-1.5">
                  Kata Sandi Saat Ini
                </label>
                <div className="relative">
                  <input
                    type={showOldPw ? 'text' : 'password'}
                    value={oldPassword}
                    onChange={e => setOldPassword(e.target.value)}
                    placeholder="Masukkan kata sandi saat ini"
                    className="w-full min-h-[44px] rounded-xl border border-[#E8E1EF] px-3.5 py-2.5 pr-12 text-sm sm:text-xs text-[#241B2B] focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/15 focus:outline-hidden"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPw(prev => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#756B7D] hover:text-[#32114E]"
                    aria-label={showOldPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showOldPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#756B7D] mb-1.5">
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    minLength={6}
                    className="w-full min-h-[44px] rounded-xl border border-[#E8E1EF] px-3.5 py-2.5 pr-12 text-sm sm:text-xs text-[#241B2B] focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/15 focus:outline-hidden"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw(prev => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#756B7D] hover:text-[#32114E]"
                    aria-label={showNewPw ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
                  >
                    {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#756B7D] mb-1.5">
                  Konfirmasi Kata Sandi Baru
                </label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={e => setConfirmNewPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  minLength={6}
                  className="w-full min-h-[44px] rounded-xl border border-[#E8E1EF] px-3.5 py-2.5 text-sm sm:text-xs text-[#241B2B] focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/15 focus:outline-hidden"
                  required
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFacPasswordModalOpen(false)}
                  className="min-h-[44px] sm:min-h-0 rounded-xl border border-[#E8E1EF] px-4 py-2 text-xs font-semibold text-[#756B7D] hover:bg-[#F8F5FC] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#8B3FC7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#762EAA] disabled:opacity-60 transition-colors"
                >
                  {pwSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{pwSubmitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
