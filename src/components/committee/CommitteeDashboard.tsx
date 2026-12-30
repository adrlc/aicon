// src/components/committee/CommitteeDashboard.tsx
// Dashboard Komite QCC (Monitoring-Only Control Tower) — AICON 2027 Ube Purple Enterprise.
// 4 Tabs: Dashboard (Overview + Bottleneck + Prioritas Tindak Lanjut), Monitoring Circle (Grid/List + Read-Only Detail),
// Rekap Progres (Distribusi, Tren & 8-Step Matrix), and Laporan & Evaluasi (Audit Log, Temuan + CSV/PDF Export).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Award,
  BarChart2,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileStack,
  FileText,
  FolderOpen,
  HelpCircle,
  History,
  Home,
  Info,
  KeyRound,
  Lock,
  Layers,
  LayoutGrid,
  Lightbulb,
  List,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Presentation,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  User,
  Users,
  Video,
  X
} from 'lucide-react';
import { AiconLogo } from '../AiconLogo';
import { UbeLoadingState } from '../common/UbeLoadingState';
import { UbeSelect } from '../common/UbeSelect';
import { SidebarToggleButton } from '../common/SidebarToggleButton';
import { DocumentVersionHistoryModal } from '../common/DocumentVersionHistoryModal';
import { StepReviewHistoryModal } from '../common/StepReviewHistoryModal';
import { WorkspaceGuidedTour } from '../common/WorkspaceGuidedTour';
import { WorkspaceFaqPage } from '../common/WorkspaceFaqPage';
import { useIsDesktopViewport } from '../../hooks/useIsDesktopViewport';
import type { GuidedTourWorkspaceId } from '../../types/guidedTour';
import {
  type ConsolidatedStepReview,
  type DocumentTypeGroup,
  buildConsolidatedStepReviews,
  buildStepDocumentGroups,
  evaluateFacilitatorEightStepWorkflow,
  formatDateShortId,
  formatFileSize,
  getReviewStatusMeta,
  normalizeGasReviews
} from '../../utils/risalahDocumentVersioning';
import type { RisalahFullVersionRecord } from '../../types/risalahFullVersion';
import { loadFullVersionsReadOnlyForCircle } from '../../services/risalahFullVersionStore';
import { RisalahFullVersionPanel } from '../circle/RisalahFullVersionPanel';
import {
  STEP_VIDEOS_UPDATED_EVENT,
  StepSupportingVideoReadOnlyCard
} from '../circle/StepVideoAttachmentSection';
import {
  loadStepVideosForFullVersion,
  type FullVersionStepVideoItem
} from '../../services/risalahContinuousPdfLoader';
import { SS_PIC_UNITS, isCommitteeHcRole, resolvePicUnit } from '../../utils/committeeUnits';
import {
  type UnitMonitoringSortBy,
  extractUniqueFacilitatorOptions,
  filterAndSortUnitMonitoringCircles,
  resolveCircleFacilitatorRef
} from '../../utils/unitMonitoringFilter';
import {
  MOCK_COMMITTEE_HC_USER,
  MOCK_COMMITTEE_JOKO_USER,
  MOCK_HC_ALL_CIRCLES,
  MOCK_SSF_SPIN_ON_CIRCLES
} from '../../data/mockCommitteeSsfCircles';
import { CircleUser } from '../../types/circle';
import type { HcQccSettings, MainEventMilestone } from '../../types/hcSettings';
import {
  loadHcQccSettings,
  readLocalHcSettings,
  subscribeHcQccSettings,
  type SettingsPersistenceTarget
} from '../../services/hcSettingsService';
import {
  mergeEvidenceFilesIdempotent,
  mergeReviewRecordsIdempotent,
  startResilientBackgroundSync,
  subscribeStatusSync
} from '../../services/realtimeStatusSync';
import {
  gasChangePassword,
  gasGetReviewerCircles,
  gasGetWaGatewayStatus,
  gasSendWaDirect,
  isGasBackendConfigured,
  type GasEvidenceFile,
  type GasReviewerCircleItem,
  type GasWaGatewayStatus
} from '../../services/gasApi';
import {
  type BottleneckCode,
  type CircleHealthStatus,
  STEP_TITLES,
  type StepBucketKey,
  buildCircleMetaTemplateParams,
  buildFacilitatorWaReminderText,
  buildUnitWeeklyMetaTemplateParams,
  buildUnitWeeklyWaDigestText,
  buildWaMeUrl,
  buildWaReminderText,
  countUploadedSteps,
  evaluateCircleBottleneck,
  evaluateCircleHealth,
  evaluateDelayedBottleneckDistribution,
  exportCirclesToCsv,
  findUnitPicWaContact,
  formatIsoDateId,
  getCirclePicUnit
} from './circleHealthUtils';
import {
  computeStepProgressMetrics,
  type RisalahStepProgressItem
} from '../common/RisalahStepProgress';
import { DelayedBottleneckCard } from '../common/DelayedBottleneckCard';
import { HcSlaReadOnlyBanner } from './HcSlaReadOnlyBanner';
import { HcScheduleSettingsTab } from './HcScheduleSettingsTab';
import { HcMonthlyMonitoringView } from './HcMonthlyMonitoringView';
import { HcStepMonitoringView } from './HcStepMonitoringView';
import { HcAllCirclesView } from './HcAllCirclesView';
import { HcExecutiveCharts } from './HcExecutiveCharts';
import { MonitoringFacilitatorSection } from './MonitoringFacilitatorSection';
import { ProgramScheduleTimeline } from '../common/ProgramScheduleTimeline';

interface CommitteeDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
  isDevelopmentPreview?: boolean;
  previewRoleLabel?: string;
}

type CommitteeTab = 'dashboard' | 'monitoring' | 'settings' | 'faq';
type HcMonitoringSubView = 'monthly' | 'step' | 'all';

function isPptFile(fileName: string, mimeType: string): boolean {
  const lower = String(fileName || '').toLowerCase();
  return (
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    String(mimeType || '').includes('presentation') ||
    String(mimeType || '').includes('powerpoint')
  );
}

function formatPctId(numerator: number, denominator: number): string {
  if (!denominator) return '0%';
  const raw = (numerator / denominator) * 100;
  const formatted = Number.isInteger(raw) ? String(raw) : raw.toFixed(1).replace('.', ',');
  return `${formatted}%`;
}

function getInitials(name: string): string {
  const parts = String(name || 'KQ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'KQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function formatDateTimeId(iso?: string): string {
  if (!iso) return 'Baru saja';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const CommitteeDashboard: React.FC<CommitteeDashboardProps> = ({
  user,
  onSignOut,
  onGoToPublic,
  isDevelopmentPreview = false,
  previewRoleLabel
}) => {
  const displayName = user.circleName || user.username || 'Komite QCC';
  const initials = getInitials(displayName);

  const [activeTab, setActiveTab] = useState<CommitteeTab>('dashboard');
  const [hcMonitoringSubView, setHcMonitoringSubView] = useState<HcMonitoringSubView>('all');
  const [hcPreselectedStep, setHcPreselectedStep] = useState<StepBucketKey | 'ALL'>('ALL');
  const isDesktopViewport = useIsDesktopViewport();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aicon_committee_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('aicon_committee_sidebar_collapsed', String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  // HC Global Settings (SLA + Global Schedule)
  const [hcSettings, setHcSettings] = useState<HcQccSettings>(() => readLocalHcSettings());
  const [settingsSource, setSettingsSource] = useState<SettingsPersistenceTarget>('local');
  const [waGatewayStatus, setWaGatewayStatus] = useState<GasWaGatewayStatus | null>(null);
  const [sendingWaPid, setSendingWaPid] = useState<string | null>(null);

  const [circles, setCircles] = useState<GasReviewerCircleItem[]>([]);
  const [assignedPicUnit, setAssignedPicUnit] = useState<string>(() =>
    resolvePicUnit(user.lokasi, user.picUnit)
  );
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [selectedPid, setSelectedPid] = useState<string | null>(null);
  const [detailPid, setDetailPid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Role separation: empty resolved PIC Unit === Committee HC (Pusat), non-empty === Committee Unit Usaha
  const isCommitteeHc = useMemo(
    () => isCommitteeHcRole(undefined, assignedPicUnit),
    [assignedPicUnit]
  );

  // Unified v2.1 Monitoring UI enabled for both Live Production & Dev Preview sessions
  const isBuDevPreviewMonitoring = !isCommitteeHc;
  const isHcDevPreviewMonitoring = isCommitteeHc;

  const guidedTourUser = useMemo<CircleUser>(
    () => ({
      ...user,
      picUnit: assignedPicUnit,
      lokasi: assignedPicUnit ? user.lokasi : ''
    }),
    [user, assignedPicUnit]
  );

  // Filters & view state for Unit Usaha Monitoring Circle
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [facilitatorFilter, setFacilitatorFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CircleHealthStatus>('ALL');
  const [sortBy, setSortBy] = useState<UnitMonitoringSortBy>('status_priority');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [priorityStatusSort, setPriorityStatusSort] = useState<
    'TERLAMBAT_FIRST' | 'ON_TRACK_FIRST' | 'SELESAI_FIRST'
  >('TERLAMBAT_FIRST');
  // Independent Status column sorting strictly for BU Dev Preview Dashboard -> Monitoring Circle
  const [dashboardCircleStatusSortDir, setDashboardCircleStatusSortDir] = useState<'asc' | 'desc'>(
    'asc'
  );
  const effectiveMonitoringViewMode: 'grid' | 'list' = isBuDevPreviewMonitoring
    ? 'list'
    : viewMode;
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;

  // Data source mode: isolated 'demo' in Development Preview, otherwise 'live' when backend is connected
  const [dataSourceMode] = useState<'demo' | 'live'>(() =>
    isDevelopmentPreview ? 'demo' : isGasBackendConfigured() ? 'live' : 'demo'
  );
  const [activeProgram, setActiveProgram] = useState<'QCC' | 'QCP'>('QCC');
  const [periodeFilter, setPeriodeFilter] = useState<'ALL' | 'Periode 1' | 'Periode 2'>('ALL');
  const [copiedPid, setCopiedPid] = useState<string | null>(null);
  const refreshInFlightRef = useRef(false);
  const signOutTriggeredRef = useRef(false);

  // Account modals (Profil Akun & Ubah Kata Sandi — reusing existing auth.changePassword)
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const openPasswordModal = () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    setIsProfileModalOpen(false);
    setPwFeedback(null);
    setOldPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowOldPw(false);
    setShowNewPw(false);
    setIsPasswordModalOpen(true);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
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

    if (isDevelopmentPreview) {
      setPwFeedback({
        type: 'error',
        message: 'Perubahan kata sandi dinonaktifkan dalam mode Development Preview.'
      });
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

  // Close sidebar account pop-up when clicking outside or pressing Escape
  useEffect(() => {
    if (!profileMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        !target.closest('[data-committee-profile-menu="true"]')
      ) {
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
  }, [profileMenuOpen]);

  // Unified single-flight logout handler shared between header Keluar and sidebar pop-up Keluar
  const handleSignOut = () => {
    if (signOutTriggeredRef.current) return;
    signOutTriggeredRef.current = true;
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    try {
      onSignOut();
    } finally {
      setTimeout(() => {
        signOutTriggeredRef.current = false;
      }, 600);
    }
  };

  // Inline Drive preview modal, read-only Version History drawer & Step Review History drawer
  const [previewFile, setPreviewFile] = useState<{
    fileId: string;
    fileName: string;
    viewUrl: string;
    step: number;
  } | null>(null);
  const [historyGroup, setHistoryGroup] = useState<DocumentTypeGroup | null>(null);
  const [reviewHistoryStep, setReviewHistoryStep] = useState<ConsolidatedStepReview | null>(null);
  const [selectedTimelineModal, setSelectedTimelineModal] = useState<MainEventMilestone | null>(
    null
  );

  // Load & subscribe to HC SLA + Global Schedule settings (isolated local defaults in Development Preview)
  useEffect(() => {
    if (isDevelopmentPreview) {
      setHcSettings(readLocalHcSettings());
      setSettingsSource('local');
      return;
    }

    let active = true;
    void loadHcQccSettings().then(result => {
      if (!active) return;
      setHcSettings(result.settings);
      setSettingsSource(result.source);
    });

    if (isGasBackendConfigured()) {
      void gasGetWaGatewayStatus().then(res => {
        if (!active) return;
        if (res.ok && res.data) {
          setWaGatewayStatus(res.data);
        }
      });
    }

    const unsubscribe = subscribeHcQccSettings(updated => {
      setHcSettings(updated);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isDevelopmentPreview]);

  // Guard: Committee Unit Usaha cannot access the Settings tab
  useEffect(() => {
    if (!isCommitteeHc && activeTab === 'settings') {
      setActiveTab('dashboard');
    }
  }, [isCommitteeHc, activeTab]);

  const loadCircles = async (modeOverride?: 'demo' | 'live', silent = false): Promise<boolean> => {
    if (!silent && refreshInFlightRef.current) {
      return false;
    }
    const activeMode = isDevelopmentPreview ? 'demo' : (modeOverride ?? dataSourceMode);

    if (activeMode === 'demo') {
      setLoading(false);
      setErrorMsg(null);
      const userResolvedUnit = resolvePicUnit(user.lokasi, user.picUnit);
      const isHcDemo = userResolvedUnit === '';
      const dataset = isHcDemo ? MOCK_HC_ALL_CIRCLES : MOCK_SSF_SPIN_ON_CIRCLES;
      setAssignedPicUnit(isHcDemo ? '' : userResolvedUnit);
      setCircles(dataset);
      setSelectedPid(prev =>
        prev && dataset.some(c => c.participation.participationId === prev)
          ? prev
          : dataset[0]?.participation.participationId || null
      );
      return true;
    }

    if (!silent) {
      refreshInFlightRef.current = true;
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await gasGetReviewerCircles({
        employeeId: user.leaderEmployeeId || user.username || 'COMMITTEE',
        role: 'COMMITTEE'
      });

      if (!res.ok || !res.data) {
        if (!silent) {
          setErrorMsg(
            res.error ||
              'Gagal memuat data Circle Komite dari Google Sheets. Pastikan Google Apps Script sudah di-redeploy versi terbaru.'
          );
        }
        return false;
      }

      const backendAssigned = resolvePicUnit(
        res.data.assignedPicUnit,
        res.data.assignedPicUnit
      );
      const userAssigned = resolvePicUnit(user.lokasi, user.picUnit);
      const resolvedAssigned =
        userAssigned &&
        userAssigned.toUpperCase() !== 'ALL' &&
        (!backendAssigned || backendAssigned.toUpperCase() === 'ALL')
          ? userAssigned
          : backendAssigned || userAssigned;
      setAssignedPicUnit(resolvedAssigned);
      const incomingCircles = Array.isArray(res.data.circles) ? res.data.circles : [];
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
      return true;
    } finally {
      if (!silent) {
        refreshInFlightRef.current = false;
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setAssignedPicUnit(resolvePicUnit(user.lokasi, user.picUnit));
    void loadCircles(dataSourceMode);
  }, [user.username, user.lokasi, user.picUnit, dataSourceMode]);

  // Real-time cross-workspace & cross-device Spreadsheet sync in Live mode (never runs in Development Preview)
  useEffect(() => {
    if (isDevelopmentPreview || dataSourceMode !== 'live' || !isGasBackendConfigured()) return;

    const controller = startResilientBackgroundSync({
      baseIntervalMs: 60000,
      jitterMs: 10000,
      minGapMs: 12000,
      maxBackoffMs: 180000,
      enabled: true,
      onSync: () => loadCircles('live', true)
    });

    const unsubscribe = subscribeStatusSync(event => {
      if (event.type === 'DOCUMENT_UPLOADED' && event.evidence) {
        const incomingFile = event.evidence as GasEvidenceFile;
        setCircles(prev =>
          (Array.isArray(prev) ? prev : []).map(c =>
            c.participation.participationId === event.participationId
              ? { ...c, files: mergeEvidenceFilesIdempotent(c.files, [incomingFile]) }
              : c
          )
        );
        controller.triggerNow();
        return;
      }
      if (event.type === 'REVIEW_SUBMITTED' && event.records && event.records.length > 0) {
        setCircles(prev =>
          (Array.isArray(prev) ? prev : []).map(c =>
            c.participation.participationId === event.participationId
              ? { ...c, reviews: mergeReviewRecordsIdempotent(c.reviews, event.records!) }
              : c
          )
        );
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
    };
  }, [dataSourceMode, user.username, isDevelopmentPreview]);

  const selectedCircle = useMemo(
    () =>
      (Array.isArray(circles) ? circles : []).find(
        c => c.participation.participationId === selectedPid
      ) || null,
    [circles, selectedPid]
  );

  // Read-Only Risalah Full Version (including Abstrak) for BOTH Komite HC and Komite Unit Usaha
  const [committeeFullVersions, setCommitteeFullVersions] = useState<RisalahFullVersionRecord[]>([]);
  const [committeeFullVersionsLoading, setCommitteeFullVersionsLoading] = useState(false);
  const [committeeFullVersionsAccessError, setCommitteeFullVersionsAccessError] = useState<
    string | null
  >(null);
  const [committeeFullVersionPreviewReq, setCommitteeFullVersionPreviewReq] = useState(0);

  const [committeeStepVideos, setCommitteeStepVideos] = useState<
    Partial<Record<number, FullVersionStepVideoItem>>
  >({});
  const [committeeStepVideosLoading, setCommitteeStepVideosLoading] = useState(false);
  const [committeeStepVideosAccessDenied, setCommitteeStepVideosAccessDenied] = useState(false);
  const [committeeStepVideosAccessError, setCommitteeStepVideosAccessError] = useState<string>('');
  const [committeeStepVideosLoadError, setCommitteeStepVideosLoadError] = useState<string | null>(
    null
  );

  // Authoritative RBAC Circle scope for Committee (independent of UI dropdown filters)
  const authorizedCommitteeParticipationIds = useMemo(() => {
    if (isCommitteeHc) {
      return circles.map(c => c.participation.participationId);
    }
    return circles
      .filter(
        c =>
          !assignedPicUnit ||
          getCirclePicUnit(c).toUpperCase() === assignedPicUnit.toUpperCase()
      )
      .map(c => c.participation.participationId);
  }, [circles, isCommitteeHc, assignedPicUnit]);

  const selectedCircleFilesSignature = useMemo(() => {
    if (!selectedCircle) return '';
    const docSig = selectedCircle.files
      .map(f => `${f.evidenceId || f.fileId || f.fileName}:${f.step}:${f.uploadedAt}`)
      .join('|');
    const vidSig = (selectedCircle.stepVideos || [])
      .map(v => `${v.evidenceId || v.fileId || v.fileName}:${v.step}:${v.uploadedAt}`)
      .join('|');
    return `${docSig}##${vidSig}`;
  }, [selectedCircle]);

  useEffect(() => {
    if (!detailPid || !selectedCircle) {
      setCommitteeFullVersions([]);
      setCommitteeFullVersionsLoading(false);
      setCommitteeFullVersionsAccessError(null);
      return;
    }

    if (
      !isCommitteeHc &&
      assignedPicUnit &&
      getCirclePicUnit(selectedCircle).toUpperCase() !== assignedPicUnit.toUpperCase()
    ) {
      setCommitteeFullVersions([]);
      setCommitteeFullVersionsLoading(false);
      setCommitteeFullVersionsAccessError(
        'Akses ditolak: Circle ini berada di luar cakupan Unit Usaha Anda.'
      );
      return;
    }

    let cancelled = false;
    setCommitteeFullVersions([]);
    setCommitteeFullVersionsAccessError(null);
    setCommitteeFullVersionsLoading(true);

    void loadFullVersionsReadOnlyForCircle({
      participationId: selectedCircle.participation.participationId,
      circleId: selectedCircle.participation.circleId,
      circleName: selectedCircle.participation.circleNameSnapshot,
      allFiles: selectedCircle.files,
      actorRole: 'COMMITTEE',
      actorEmployeeId: user.leaderEmployeeId || user.username,
      actorPicUnit: isCommitteeHc ? 'ALL' : assignedPicUnit,
      actorCommitteeScope: isCommitteeHc ? 'HC' : 'UNIT'
    })
      .then(result => {
        if (cancelled) return;
        if (!result.ok && result.accessDenied) {
          setCommitteeFullVersions([]);
          setCommitteeFullVersionsAccessError(
            result.error || 'Akses ditolak untuk melihat Risalah Full Version.'
          );
          return;
        }
        setCommitteeFullVersions(result.snapshots);
      })
      .finally(() => {
        if (!cancelled) {
          setCommitteeFullVersionsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    detailPid,
    selectedCircle?.participation.participationId,
    selectedCircle?.participation.circleId,
    selectedCircle?.participation.circleNameSnapshot,
    selectedCircleFilesSignature,
    isCommitteeHc,
    assignedPicUnit,
    user.leaderEmployeeId,
    user.username
  ]);

  const refreshCommitteeStepVideos = useCallback(async () => {
    if (!detailPid || !selectedCircle) {
      setCommitteeStepVideos({});
      setCommitteeStepVideosLoading(false);
      setCommitteeStepVideosAccessDenied(false);
      setCommitteeStepVideosAccessError('');
      setCommitteeStepVideosLoadError(null);
      return;
    }

    const pid = selectedCircle.participation.participationId;
    setCommitteeStepVideosLoading(true);
    setCommitteeStepVideosLoadError(null);

    try {
      const res = await loadStepVideosForFullVersion({
        participationId: pid,
        circleId: selectedCircle.participation.circleId,
        circlePicUnit: getCirclePicUnit(selectedCircle),
        readOnly: true,
        actorRole: 'COMMITTEE',
        actorEmployeeId: user.leaderEmployeeId || user.username,
        actorPicUnit: isCommitteeHc ? 'ALL' : assignedPicUnit,
        actorCommitteeScope: isCommitteeHc ? 'HC' : 'UNIT',
        authorizedParticipationIds: authorizedCommitteeParticipationIds,
        evidenceFilesFallback: selectedCircle.files,
        stepVideosFallback: selectedCircle.stepVideos,
        isDevelopmentPreview
      });

      setCommitteeStepVideos(res.videosByStep || {});
      setCommitteeStepVideosAccessDenied(Boolean(res.accessDenied));
      setCommitteeStepVideosAccessError(res.accessDeniedMessage || '');
      setCommitteeStepVideosLoadError(res.loadError || null);
    } catch {
      setCommitteeStepVideos({});
      setCommitteeStepVideosAccessDenied(false);
      setCommitteeStepVideosAccessError('');
      setCommitteeStepVideosLoadError('Gagal memuat video pendukung. Silakan coba lagi.');
    } finally {
      setCommitteeStepVideosLoading(false);
    }
  }, [
    detailPid,
    selectedCircle,
    user.leaderEmployeeId,
    user.username,
    isCommitteeHc,
    assignedPicUnit,
    authorizedCommitteeParticipationIds,
    isDevelopmentPreview
  ]);

  useEffect(() => {
    void refreshCommitteeStepVideos();
  }, [refreshCommitteeStepVideos, selectedCircleFilesSignature]);

  useEffect(() => {
    if (!detailPid || !selectedCircle || typeof window === 'undefined') return;
    const pid = selectedCircle.participation.participationId;
    const expectedKey = `aicon_step_videos_v1:${pid || 'local'}`;

    const handleCustom = (event: Event) => {
      const detailEventPid = (event as CustomEvent<{ participationId?: string }>).detail
        ?.participationId;
      if (detailEventPid && detailEventPid !== pid) return;
      void refreshCommitteeStepVideos();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key !== expectedKey) return;
      void refreshCommitteeStepVideos();
    };
    const unsub = subscribeStatusSync(event => {
      if (event.participationId !== pid) return;
      if (
        event.type === 'DOCUMENT_UPLOADED' ||
        event.type === 'REVIEW_SUBMITTED' ||
        event.type === 'WORKSPACE_REFRESH_REQUESTED'
      ) {
        void refreshCommitteeStepVideos();
      }
    });

    window.addEventListener(STEP_VIDEOS_UPDATED_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      unsub();
      window.removeEventListener(STEP_VIDEOS_UPDATED_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, [detailPid, selectedCircle?.participation.participationId, refreshCommitteeStepVideos]);

  // Dynamic list of PIC Units (3 special SS units + all distinct Sub Divisi units from circles)
  const availablePicUnits = useMemo(() => {
    const set = new Set<string>(SS_PIC_UNITS);
    circles.forEach(c => {
      const unit = getCirclePicUnit(c);
      if (unit) set.add(unit);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [circles]);

  // Circles scoped by Program (QCC/QCP) + Periode (before Unit filter, used for HC Unit Bar & Data All Circle)
  const programAndPeriodeCircles = useMemo(() => {
    const byProgram = circles.filter(c => {
      const explicitProg = String(c.participation.program || '').trim().toUpperCase();
      const nameUpper = String(c.participation.circleNameSnapshot || '').trim().toUpperCase();
      const circleProgram: 'QCC' | 'QCP' =
        explicitProg === 'QCP' || (!explicitProg && nameUpper.startsWith('QCP ')) ? 'QCP' : 'QCC';
      return circleProgram === activeProgram;
    });

    if (periodeFilter === 'ALL') return byProgram;
    return byProgram.filter(c => {
      const p = String(c.participation.periode || 'Periode 1').trim();
      return p.toLowerCase() === periodeFilter.toLowerCase();
    });
  }, [circles, activeProgram, periodeFilter]);

  // Scope circles by Program (QCC/QCP) + Periode + assigned PIC Unit (Unit Usaha) or selected Unit Filter (Committee HC)
  const scopedCircles = useMemo(() => {
    if (!isCommitteeHc) {
      return programAndPeriodeCircles.filter(
        c => getCirclePicUnit(c).toUpperCase() === assignedPicUnit.toUpperCase()
      );
    }
    if (unitFilter === 'ALL') return programAndPeriodeCircles;
    return programAndPeriodeCircles.filter(
      c => getCirclePicUnit(c).toUpperCase() === unitFilter.toUpperCase()
    );
  }, [programAndPeriodeCircles, isCommitteeHc, assignedPicUnit, unitFilter]);

  // Derive PIC Unit label cleanly
  const picUnitLabel = useMemo(() => {
    if (!isCommitteeHc) return assignedPicUnit;
    if (unitFilter !== 'ALL') return unitFilter;
    return `Semua Unit ${activeProgram}`;
  }, [isCommitteeHc, assignedPicUnit, unitFilter, activeProgram]);

  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    scopedCircles.forEach(c => {
      const dept = String(c.participation.departemen || '').trim();
      if (dept) set.add(dept);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedCircles]);

  // Dynamic Analytics computed from scoped circles (3-status policy based on Approved & Pendampingan Schedule)
  const stats = useMemo(() => {
    const total = scopedCircles.length;
    let selesai = 0;
    let onTrack = 0;
    let terlambat = 0;
    let totalPct = 0;

    scopedCircles.forEach(c => {
      const h = evaluateCircleHealth(c, hcSettings);
      totalPct += h.progressPct;
      if (h.status === 'SELESAI') selesai += 1;
      else if (h.status === 'ON_TRACK') onTrack += 1;
      else terlambat += 1;
    });

    return {
      total,
      selesai,
      onTrack,
      healthyCount: onTrack + selesai,
      terlambat,
      avgProgress: total > 0 ? Math.round(totalPct / total) : 0
    };
  }, [scopedCircles, hcSettings]);

  // Prioritas Tindak Lanjut khusus Committee HC — dikelompokkan per Unit Usaha (PIC Komite Unit)
  const hcUnitPriorityFollowUps = useMemo(() => {
    if (!isCommitteeHc) return [];
    const map = new Map<
      string,
      {
        unit: string;
        circles: GasReviewerCircleItem[];
        terlambatCount: number;
        onTrackCount: number;
        selesaiCount: number;
      }
    >();

    scopedCircles.forEach(circle => {
      const unit = getCirclePicUnit(circle) || 'Support & Others';
      const key = unit.toUpperCase();
      if (!map.has(key)) {
        map.set(key, {
          unit,
          circles: [],
          terlambatCount: 0,
          onTrackCount: 0,
          selesaiCount: 0
        });
      }
      const entry = map.get(key)!;
      entry.circles.push(circle);
      const h = evaluateCircleHealth(circle, hcSettings);
      if (h.status === 'TERLAMBAT') entry.terlambatCount += 1;
      else if (h.status === 'SELESAI') entry.selesaiCount += 1;
      else entry.onTrackCount += 1;
    });

    return Array.from(map.values())
      .filter(item => item.terlambatCount > 0)
      .map(item => {
        const contact = findUnitPicWaContact(item.unit, hcSettings);
        return {
          ...item,
          totalCount: item.circles.length,
          picName: contact?.picName?.trim() || 'Belum diatur',
          picPhone: contact?.phone?.trim() || ''
        };
      })
      .sort((a, b) => {
        if (priorityStatusSort === 'SELESAI_FIRST') {
          if (b.selesaiCount !== a.selesaiCount) return b.selesaiCount - a.selesaiCount;
          if (b.onTrackCount !== a.onTrackCount) return b.onTrackCount - a.onTrackCount;
          return b.totalCount - a.totalCount;
        }
        if (priorityStatusSort === 'ON_TRACK_FIRST') {
          if (b.onTrackCount !== a.onTrackCount) return b.onTrackCount - a.onTrackCount;
          if (b.terlambatCount !== a.terlambatCount) return b.terlambatCount - a.terlambatCount;
          return b.totalCount - a.totalCount;
        }
        if (b.terlambatCount !== a.terlambatCount) return b.terlambatCount - a.terlambatCount;
        return b.totalCount - a.totalCount;
      });
  }, [isCommitteeHc, scopedCircles, hcSettings, priorityStatusSort]);

  const getPriorityStatusRank = useCallback(
    (status: CircleHealthStatus): number => {
      if (priorityStatusSort === 'ON_TRACK_FIRST') {
        return status === 'ON_TRACK' ? 0 : status === 'TERLAMBAT' ? 1 : 2;
      }
      if (priorityStatusSort === 'SELESAI_FIRST') {
        return status === 'SELESAI' ? 0 : status === 'ON_TRACK' ? 1 : 2;
      }
      return status === 'TERLAMBAT' ? 0 : status === 'ON_TRACK' ? 1 : 2;
    },
    [priorityStatusSort]
  );

  // Prioritas Tindak Lanjut — Circle berstatus Terlambat, serta khusus Unit Usaha menyertakan Circle Belum Submit
  const priorityFollowUps = useMemo(() => {
    return scopedCircles
      .map(circle => {
        const health = evaluateCircleHealth(circle, hcSettings);
        const bottleneck = evaluateCircleBottleneck(circle, hcSettings);
        const normalizedReviews = normalizeGasReviews(circle.reviews);
        const wf = evaluateFacilitatorEightStepWorkflow(circle.files, normalizedReviews);
        const stepItems: RisalahStepProgressItem[] = wf.steps.map(s => ({
          step: s.step,
          title: STEP_TITLES[s.step],
          rawStatus: s.activeVersion ? s.activeVersion.reviewStatus : 'BELUM_SUBMIT'
        }));
        const metrics = computeStepProgressMetrics(stepItems);
        const isBelumSubmit =
          !metrics.isAllApproved &&
          metrics.awaitingReviewCount === 0 &&
          metrics.revisionCount === 0;
        return { circle, health, bottleneck, isBelumSubmit };
      })
      .filter(entry =>
        isCommitteeHc
          ? entry.health.status === 'TERLAMBAT'
          : entry.health.status === 'TERLAMBAT' || entry.isBelumSubmit
      )
      .sort((a, b) => {
        const aRank = getPriorityStatusRank(a.health.status);
        const bRank = getPriorityStatusRank(b.health.status);
        if (aRank !== bRank) return aRank - bRank;
        return a.health.approvedSteps - b.health.approvedSteps;
      })
      .slice(0, 10);
  }, [scopedCircles, hcSettings, isCommitteeHc, getPriorityStatusRank]);

  const getDashboardCircleStatusSortRank = useCallback(
    (status: string, dir: 'asc' | 'desc'): number => {
      // Explicit category order matching system attention priority:
      // Ascending: TERLAMBAT (0) -> ON_TRACK (1) -> SELESAI (2)
      // Descending: SELESAI (0) -> ON_TRACK (1) -> TERLAMBAT (2)
      // Unknown/unmapped fallback: 99 (never drops row)
      const rankMap: Record<string, number> =
        dir === 'asc'
          ? { TERLAMBAT: 0, ON_TRACK: 1, SELESAI: 2 }
          : { SELESAI: 0, ON_TRACK: 1, TERLAMBAT: 2 };
      return Object.prototype.hasOwnProperty.call(rankMap, status) ? rankMap[status] : 99;
    },
    []
  );

  const sortedDashboardUnitCircles = useMemo(() => {
    return [...scopedCircles]
      .sort((a, b) => {
        const ha = evaluateCircleHealth(a, hcSettings);
        const hb = evaluateCircleHealth(b, hcSettings);
        const rankDiff = isBuDevPreviewMonitoring
          ? getDashboardCircleStatusSortRank(ha.status, dashboardCircleStatusSortDir) -
            getDashboardCircleStatusSortRank(hb.status, dashboardCircleStatusSortDir)
          : getPriorityStatusRank(ha.status) - getPriorityStatusRank(hb.status);
        if (rankDiff !== 0) return rankDiff;
        if (ha.progressPct !== hb.progressPct) return ha.progressPct - hb.progressPct;
        return a.participation.circleNameSnapshot.localeCompare(
          b.participation.circleNameSnapshot,
          'id'
        );
      })
      .slice(0, 10);
  }, [
    scopedCircles,
    hcSettings,
    isBuDevPreviewMonitoring,
    dashboardCircleStatusSortDir,
    getDashboardCircleStatusSortRank,
    getPriorityStatusRank
  ]);

  // Consolidated 8-Step Review model for selected circle (read-only StepReviewHistoryModal)
  const selectedConsolidatedReviews = useMemo(() => {
    if (!selectedCircle) return null;
    const normalized = normalizeGasReviews(selectedCircle.reviews);
    return buildConsolidatedStepReviews(selectedCircle.files, normalized);
  }, [selectedCircle]);

  // Unique Facilitator list with Circle counts for Unit Usaha Monitoring Circle filter (Point 6)
  const availableFacilitators = useMemo(() => {
    const base = extractUniqueFacilitatorOptions(scopedCircles);
    const counts = new Map<string, number>();
    scopedCircles.forEach(c => {
      const ref = resolveCircleFacilitatorRef(c);
      if (ref) counts.set(ref.id, (counts.get(ref.id) || 0) + 1);
    });
    return base.map(opt => ({
      ...opt,
      count: counts.get(opt.id) || 0
    }));
  }, [scopedCircles]);

  // Filtered & sorted list for Unit Usaha Monitoring Circle tab (relational Facilitator + Priority Sort)
  const filteredCircles = useMemo(
    () =>
      filterAndSortUnitMonitoringCircles(scopedCircles, {
        searchQuery,
        departmentFilter,
        facilitatorFilter,
        statusFilter,
        sortBy,
        hcSettings
      }),
    [scopedCircles, searchQuery, departmentFilter, facilitatorFilter, statusFilter, sortBy, hcSettings]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, departmentFilter, facilitatorFilter, statusFilter, sortBy, unitFilter, periodeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCircles.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCircles = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCircles.slice(start, start + PAGE_SIZE);
  }, [filteredCircles, safePage]);

  // Point 2: Posisi Bottleneck khusus Circle berstatus Terlambat (hanya tampil jika ada yang terlambat)
  const delayedBottleneckDistribution = useMemo(
    () => evaluateDelayedBottleneckDistribution(scopedCircles, hcSettings),
    [scopedCircles, hcSettings]
  );

  const openCircleDetail = (pid: string) => {
    setSelectedPid(pid);
    setDetailPid(pid);
    setActiveTab('monitoring');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMonitoringDirectory = () => {
    setDetailPid(null);
    setActiveTab('monitoring');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openHcSettings = () => {
    if (!isCommitteeHc) return;
    setDetailPid(null);
    setActiveTab('settings');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendWaToUnitPic = async (circle: GasReviewerCircleItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const circleUnit = getCirclePicUnit(circle) || picUnitLabel;
    const contact = findUnitPicWaContact(circleUnit, hcSettings);
    const text = buildWaReminderText(circle, circleUnit, displayName, hcSettings);
    const pid = circle.participation.participationId;

    if (waGatewayStatus?.configured && contact?.phone) {
      setSendingWaPid(pid);
      try {
        const isMeta = waGatewayStatus.provider === 'meta_cloud';
        const res = await gasSendWaDirect({
          phone: contact.phone,
          message: text,
          unit: circleUnit,
          picName: contact.picName,
          actorName: displayName,
          ...(isMeta
            ? {
                templateParams:
                  waGatewayStatus.metaTemplateName === 'hello_world'
                    ? []
                    : buildCircleMetaTemplateParams(
                        circle,
                        circleUnit,
                        hcSettings,
                        contact.picName
                      )
              }
            : {})
        });
        if (res.ok) {
          setNotice(
            `Notifikasi WA otomatis terkirim ke PIC ${circleUnit} (${contact.picName || contact.phone}).`
          );
        } else {
          setNotice(
            `Gagal kirim via WA Gateway: ${res.error || 'Terjadi kesalahan'}. Gunakan tombol wa.me atau cek tab Jadwal & Notif WA.`
          );
        }
      } finally {
        setSendingWaPid(null);
      }
      return;
    }

    const url = buildWaMeUrl(contact?.phone, text);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Send 1 consolidated WA digest per Unit Usaha directly to its PIC Komite Unit (Committee HC)
  const handleSendUnitPriorityWa = async (
    unitItem: {
      unit: string;
      picName: string;
      picPhone: string;
      circles: GasReviewerCircleItem[];
    },
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const contact = findUnitPicWaContact(unitItem.unit, hcSettings);
    const picLabel = contact?.picName?.trim() || unitItem.picName || unitItem.unit;
    const phone = contact?.phone?.trim() || unitItem.picPhone;
    const text = buildUnitWeeklyWaDigestText(unitItem.unit, picLabel, unitItem.circles, hcSettings);

    if (waGatewayStatus?.configured && phone && isGasBackendConfigured()) {
      const key = `UNIT:${unitItem.unit}`;
      setSendingWaPid(key);
      try {
        const isMeta = waGatewayStatus.provider === 'meta_cloud';
        const res = await gasSendWaDirect({
          phone,
          message: text,
          unit: unitItem.unit,
          picName: picLabel,
          actorName: displayName,
          ...(isMeta
            ? {
                templateParams:
                  waGatewayStatus.metaTemplateName === 'hello_world'
                    ? []
                    : buildUnitWeeklyMetaTemplateParams(
                        unitItem.unit,
                        picLabel,
                        unitItem.circles,
                        hcSettings
                      )
              }
            : {})
        });
        if (res.ok) {
          setNotice(`Notifikasi WA otomatis terkirim ke PIC ${unitItem.unit} (${picLabel}).`);
        } else {
          setNotice(
            `Gagal kirim via WA Gateway ke PIC ${unitItem.unit}: ${res.error || 'Terjadi kesalahan'}.`
          );
        }
      } finally {
        setSendingWaPid(null);
      }
      return;
    }

    if (!phone) {
      setNotice(
        `Nomor WA PIC ${unitItem.unit} (${picLabel}) belum diisi. Membuka WhatsApp Web (wa.me) dengan pesan siap kirim — atau isi nomornya di tab Jadwal & Notif WA.`
      );
    }
    const url = buildWaMeUrl(phone, text);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyWaReminder = async (
    circle: GasReviewerCircleItem,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const circleUnit = getCirclePicUnit(circle) || picUnitLabel;
    const text = isCommitteeHc
      ? buildWaReminderText(circle, circleUnit, displayName, hcSettings)
      : buildFacilitatorWaReminderText(circle, scopedCircles, circleUnit, hcSettings);
    const facName =
      circle.facilitatorEmployee?.namaLengkap ||
      circle.facilitatorEmployee?.namaPanggilan ||
      circle.participation.facilitatorEmployeeId;
    const targetPhone = String(
      circle.participation.facilitatorPhone || circle.participation.contactPhone || ''
    ).trim();

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Abaikan jika clipboard dibatasi browser; tetap lanjut buka WhatsApp langsung
    }

    const url = buildWaMeUrl(targetPhone, text);
    window.open(url, '_blank', 'noopener,noreferrer');

    const pid = circle.participation.participationId;
    setCopiedPid(pid);
    setNotice(
      targetPhone
        ? isCommitteeHc || !facName
          ? `Membuka WhatsApp ke ${targetPhone} untuk ${circle.participation.circleNameSnapshot} (${circle.participation.circleId}).`
          : `Membuka WhatsApp langsung ke Fasilitator ${facName} (${targetPhone}) dengan daftar Circle bimbingannya.`
        : isCommitteeHc || !facName
        ? `Nomor WA ${circle.participation.circleNameSnapshot} belum diisi. Membuka WhatsApp dengan pesan siap kirim (juga disalin ke clipboard).`
        : `Nomor WA Fasilitator ${facName} belum diisi. Membuka WhatsApp dengan pesan siap kirim (juga disalin ke clipboard).`
    );
    window.setTimeout(() => {
      setCopiedPid(curr => (curr === pid ? null : curr));
    }, 2400);
  };

  const handleExportCsv = () => {
    exportCirclesToCsv(scopedCircles, hcSettings, picUnitLabel);
    setNotice(`File CSV monitoring Komite ${activeProgram} (${picUnitLabel}) berhasil diunduh.`);
  };

  const topbarMeta: Record<
    CommitteeTab,
    { title: string; subtitle: string | null; icon: React.ReactNode }
  > = {
    dashboard: {
      title: isCommitteeHc
        ? `Dashboard Committee HC (${activeProgram})`
        : `Dashboard Komite ${activeProgram} Unit`,
      subtitle: isCommitteeHc
        ? `Monitoring progres ${activeProgram} 3 status lintas Unit Usaha dan pengaturan Jadwal Pendampingan & Notif WA.`
        : null,
      icon: <Users className="h-5 w-5" />
    },
    monitoring: {
      title:
        detailPid && selectedCircle
          ? `Monitoring Circle · ${selectedCircle.participation.circleNameSnapshot}`
          : isCommitteeHc
          ? 'Monitoring Circle Lintas Unit'
          : 'Monitoring Circle',
      subtitle: isCommitteeHc
        ? 'Analisa Per Bulan, Distribusi Per Step (0/8–8/8), dan Data All Circle seluruh Unit Usaha.'
        : null,
      icon: <Layers className="h-5 w-5" />
    },
    settings: {
      title: 'Pengaturan Jadwal & Notif WA',
      subtitle:
        'Atur Jadwal Pendampingan Periode 1 & 2, agenda utama, dan kontak WA bulanan PIC Unit.',
      icon: <Settings2 className="h-5 w-5" />
    },
    faq: {
      title: 'Panduan Pengguna',
      subtitle: null,
      icon: <HelpCircle className="h-5 w-5" />
    }
  };

  const sidebarNavItems: { id: CommitteeTab; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    isCommitteeHc
      ? [
          { id: 'dashboard', label: 'Dashboard HC', icon: Home },
          { id: 'monitoring', label: 'Monitoring Circle', icon: Layers },
          { id: 'settings', label: 'Jadwal & Notif WA', icon: Settings2 },
          { id: 'faq', label: 'Panduan Pengguna', icon: HelpCircle }
        ]
      : [
          { id: 'dashboard', label: 'Dashboard', icon: Home },
          { id: 'monitoring', label: 'Monitoring Circle', icon: Layers },
          { id: 'faq', label: 'Panduan Pengguna', icon: HelpCircle }
        ];

  const renderSidebarContent = (isMobile = false) => (
    <div className="relative flex flex-col h-full bg-[#4B1C75] text-white overflow-hidden select-none">
      {/* Subtle decorative bottom polygon backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 240 160"
        className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-40 opacity-60"
        fill="none"
      >
        <path
          d="M 10 160 L 116 32 L 240 32"
          stroke="#C5A4DD"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <polygon points="10,160 116,32 240,32 240,160" fill="#3D155F" fillOpacity="0.45" />
      </svg>

      {/* Top Brand */}
      <div className="relative z-10 shrink-0 px-5 pt-6 pb-4 flex items-center justify-between">
        <div>
          <AiconLogo variant="light" height={22} showYear />
          <div className="text-[11px] font-medium text-white/75 mt-1.5 tracking-wide">
            {isCommitteeHc ? `Committee HC · ${activeProgram}` : `Komite ${activeProgram} · Monitoring Unit`}
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => {
              setProfileMenuOpen(false);
              setMobileMenuOpen(false);
            }}
            className="p-1.5 rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation (flex-1 with internal scroll on short viewports) */}
      <nav
        className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 py-1 space-y-1.5"
        aria-label="Navigasi Komite QCC"
      >
        {sidebarNavItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-tour={
                !isMobile && isDesktopViewport
                  ? isCommitteeHc
                    ? `hc-nav-${item.id}`
                    : `bu-nav-${item.id}`
                  : undefined
              }
              onClick={() => {
                setProfileMenuOpen(false);
                if (item.id === 'monitoring') {
                  openMonitoringDirectory();
                } else if (item.id === 'settings') {
                  openHcSettings();
                } else {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }
              }}
              className={`w-full flex items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                isActive
                  ? 'bg-[#F1EAF8] text-[#32114E] font-bold'
                  : 'text-white hover:bg-[#3D155F]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'monitoring' && scopedCircles.length > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold shrink-0 tabular-nums ${
                    isActive ? 'bg-[#4B1C75] text-white' : 'bg-white text-[#32114E]'
                  }`}
                >
                  {scopedCircles.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Konteks Penugasan Card (preserved intact above bottom User Account Footer) */}
      <div className="relative z-10 shrink-0 px-3.5 pt-2 pb-3">
        <div className="rounded-2xl bg-[#3D155F]/85 border border-white/15 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-white border-b border-white/15 pb-2">
            <Compass className="h-4 w-4 text-[#DDC9EB]" />
            <span>Konteks Penugasan</span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80">Program</span>
              <span className="font-bold text-white">{activeProgram}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80">Periode</span>
              <span className="font-bold text-white">2026 – 2027</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80">Peran</span>
              <span className="font-bold text-white">
                {isCommitteeHc ? 'HC Pusat (R/W Jadwal)' : 'Unit (Read-Only)'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80 shrink-0">Unit (PIC)</span>
              <span className="font-bold text-white truncate">{picUnitLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80 shrink-0">Total Circle</span>
              <span className="font-bold text-white tabular-nums">{scopedCircles.length} Circle</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-Aligned User Account Footer + Circle Workspace-style White Pop-up */}
      <div
        data-committee-profile-menu="true"
        className="relative z-20 shrink-0 border-t border-white/12 px-3.5 py-3"
      >
        {profileMenuOpen && (
          <div
            role="menu"
            aria-label="Menu akun pengguna"
            className="absolute bottom-full left-3 right-3 mb-2 z-50 rounded-2xl border border-[#E8E1EF] bg-white shadow-[0_14px_38px_-12px_rgba(36,27,43,0.28)] p-2 text-[#241B2B]"
          >
            <div className="px-3 py-2 border-b border-[#E8E1EF] mb-1">
              <p className="text-xs font-bold text-[#241B2B] truncate">{displayName}</p>
              <p className="text-[11px] text-[#756B7D] truncate">
                {user.email ? user.email : `NIP / User: ${user.username}`}
              </p>
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
                setIsProfileModalOpen(true);
              }}
              className="w-full min-h-[40px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors cursor-pointer"
            >
              <User className="h-4 w-4 text-[#4B1C75] shrink-0" />
              <span>Profil Akun</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={openPasswordModal}
              className="w-full min-h-[40px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors cursor-pointer"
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
              className="w-full min-h-[40px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors cursor-pointer"
            >
              <ExternalLink className="h-4 w-4 text-[#4B1C75] shrink-0" />
              <span>Website AICON</span>
            </button>

            <div className="my-1 border-t border-[#E8E1EF]" />

            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              className="w-full min-h-[40px] lg:min-h-0 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#DC4C5A] hover:bg-[#FDECEF] transition-colors cursor-pointer"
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
          className={`w-full flex items-center justify-between gap-2.5 rounded-xl p-1.5 transition-colors text-left cursor-pointer ${
            profileMenuOpen ? 'bg-white/12' : 'hover:bg-[#3D155F]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-full bg-[#8B3FC7] border border-white/25 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white uppercase truncate">{displayName}</p>
              <p className="text-[11px] text-[#F1EAF8]/85 truncate">
                {isCommitteeHc ? 'Committee HC (Pusat)' : 'Komite Unit Usaha'}
              </p>
              <p className="text-[10px] text-white/65 truncate">PIC: {picUnitLabel}</p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-white/80 shrink-0 transition-transform duration-200 ${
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
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#241B2B]/50 backdrop-blur-xs"
            onClick={() => {
              setProfileMenuOpen(false);
              setMobileMenuOpen(false);
            }}
          />
          <div className="relative w-[264px] max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Development Preview Isolation Banner (Development/Staging Only) */}
        {isDevelopmentPreview && (
          <div
            role="status"
            className="bg-[#32114E] text-white px-4 sm:px-6 lg:px-8 py-2.5 border-b border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-white/15 border border-white/25 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider">
                Development Preview
              </span>
              <span className="font-semibold text-white">
                {previewRoleLabel ||
                  (isCommitteeHc
                    ? 'Central Committee - Human Capital'
                    : 'Business Unit Committee')}
              </span>
              <span className="text-white/75">
                · Mode simulasi data lokal (terisolasi dari data live)
              </span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 px-2.5 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer"
            >
              Keluar Preview
            </button>
          </div>
        )}
        {/* Topbar */}
        <header
          className={`sticky top-0 z-20 ${
            topbarMeta[activeTab].subtitle ? 'h-[68px]' : 'h-[60px] sm:h-[62px]'
          } bg-white/95 backdrop-blur-xs border-b border-[#E8E1EF] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <SidebarToggleButton
              isCollapsed={!mobileMenuOpen}
              onClick={() => setMobileMenuOpen(prev => !prev)}
              className="lg:hidden inline-flex h-10 w-10"
              labelCollapsed="Buka menu navigasi"
              labelExpanded="Tutup menu navigasi"
            />

            <SidebarToggleButton
              isCollapsed={isSidebarCollapsed}
              onClick={handleToggleSidebarCollapse}
              className="hidden lg:inline-flex h-9 w-9"
              labelCollapsed="Buka sidebar"
              labelExpanded="Tutup sidebar"
            />

            <div className="h-10 w-10 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
              {topbarMeta[activeTab].icon}
            </div>

            <div className={`min-w-0 ${topbarMeta[activeTab].subtitle ? '' : 'flex items-center'}`}>
              <h1
                className={`${
                  topbarMeta[activeTab].subtitle
                    ? 'text-base sm:text-lg leading-tight'
                    : 'text-[15.5px] sm:text-[17px] leading-snug'
                } font-extrabold text-[#241B2B] truncate`}
              >
                {topbarMeta[activeTab].title}
              </h1>
              {topbarMeta[activeTab].subtitle && (
                <p className="text-[11px] sm:text-xs text-[#756B7D] truncate">
                  {topbarMeta[activeTab].subtitle}
                </p>
              )}
            </div>
          </div>
        </header>

        {/* Global Notice */}
        {notice && (
          <div className="bg-[#F1EAF8] border-b border-[#DDC9EB] px-4 sm:px-6 lg:px-8 py-2.5 text-xs text-[#4B1C75]">
            <div className="w-full flex items-center justify-between gap-3">
              <span className="font-semibold">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="p-1 rounded-lg hover:bg-white/60 text-[#4B1C75]"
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
            title={`Memuat Dashboard Komite ${activeProgram}...`}
            subtitle="Mengambil seluruh data Circle dan progres Risalah 8-Step dari Google Sheets"
          />
        )}

        {/* Main Workspace Container */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-7 pt-4 sm:pt-5 pb-24 lg:pb-7 space-y-4">
          {/* Unified Filter, Program Switcher & Action Card (symmetrical on mobile & single-row on desktop) */}
          <section
            aria-label="Kontrol Program, Filter, dan Aksi"
            className="rounded-2xl border border-[#E8E1EF] bg-white p-3 sm:px-4 sm:py-3 shadow-2xs flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5"
          >
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto min-w-0">
              <div
                role="tablist"
                aria-label="Pilih Program QCC atau QCP"
                data-tour={isCommitteeHc ? 'hc-program-switcher' : undefined}
                className="grid h-10 sm:h-9 w-full sm:w-auto grid-cols-2 rounded-full bg-[#EFE7FA] p-1 shrink-0"
              >
                {(['QCC', 'QCP'] as const).map(prog => {
                  const isLocked = prog === 'QCP';
                  const isSelected = !isLocked && activeProgram === prog;
                  return (
                    <button
                      key={prog}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      disabled={isLocked}
                      aria-disabled={isLocked}
                      title={
                        isLocked
                          ? 'Program QCP sementara dikunci oleh manajemen'
                          : undefined
                      }
                      onClick={() => {
                        if (isLocked) return;
                        setActiveProgram(prog);
                        setDetailPid(null);
                        setCurrentPage(1);
                      }}
                      className={`flex h-full items-center justify-center gap-1 rounded-full px-3.5 sm:px-4 text-xs font-bold tracking-tight transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7]/40 whitespace-nowrap ${
                        isLocked
                          ? 'bg-transparent text-[#756B7D]/70 cursor-not-allowed select-none'
                          : isSelected
                            ? 'bg-[#4B1C75] text-white shadow-[0_4px_12px_-4px_rgba(75,28,117,0.45)] cursor-pointer'
                            : 'bg-transparent text-[#4B1C75] hover:text-[#32114E] cursor-pointer'
                      }`}
                    >
                      {isLocked && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
                      <span>{prog}</span>
                    </button>
                  );
                })}
              </div>

              <div
                className={`grid gap-2 w-full sm:w-auto sm:flex sm:items-center ${
                  isCommitteeHc ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <UbeSelect
                  value={periodeFilter}
                  onChange={val => setPeriodeFilter(val as 'ALL' | 'Periode 1' | 'Periode 2')}
                  ariaLabel={`Filter Periode ${activeProgram}`}
                  alignMenu="left"
                  className="w-full sm:w-40 min-w-0"
                  buttonClassName="!h-10 sm:!h-9 !rounded-full !text-xs !font-bold !bg-[#F8F5FC]"
                  options={[
                    { value: 'ALL', label: 'Semua Periode' },
                    { value: 'Periode 1', label: 'Periode 1' },
                    { value: 'Periode 2', label: 'Periode 2' }
                  ]}
                />

                {isCommitteeHc && (
                  <UbeSelect
                    value={unitFilter}
                    onChange={val => {
                      setUnitFilter(val);
                      setDepartmentFilter('ALL');
                    }}
                    ariaLabel="Filter Unit PIC"
                    alignMenu="left"
                    className="w-full sm:w-48 min-w-0"
                    buttonClassName="!h-10 sm:!h-9 !rounded-full !text-xs !font-bold !bg-[#F8F5FC]"
                    options={[
                      { value: 'ALL', label: 'Semua Unit (PIC)' },
                      ...availablePicUnits.map(u => ({ value: u, label: u }))
                    ]}
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0 sm:ml-auto">
              <button
                type="button"
                onClick={() => void loadCircles()}
                disabled={loading}
                title="Refresh data monitoring terbaru"
                aria-label="Refresh data monitoring terbaru"
                className="h-10 sm:h-9 w-full sm:w-auto px-3.5 rounded-full border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F1EAF8] active:bg-[#E8DAF4] text-[#4B1C75] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                title="Keluar"
                aria-label="Keluar"
                className="h-10 sm:h-9 w-full sm:w-auto px-3.5 rounded-full border border-[#FECDD3] bg-[#FDECEF] hover:bg-[#FCE1E6] active:bg-[#FAD2DA] text-[#BE123C] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC4C5A] focus-visible:ring-offset-2"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </section>

          {activeTab === 'faq' ? (
            /* ======================== TAB 4: PANDUAN PENGGUNA (ROLE-BASED FAQ) ======================== */
            <WorkspaceFaqPage
              key={isCommitteeHc ? 'central_committee_hc' : 'business_unit_committee'}
              workspaceId={isCommitteeHc ? 'central_committee_hc' : 'business_unit_committee'}
              user={guidedTourUser}
            />
          ) : errorMsg ? (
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
          ) : activeTab === 'dashboard' ? (
            /* ======================== TAB 1: DASHBOARD KOMITE QCC ======================== */
            <div className="space-y-4">
              {(() => {
                const sharedStatusAndBottleneck = (
                  <div className="space-y-4">
                    {/* 1. Bar Status Progres (4 Summary CTA Cards) */}
                    <section
                      aria-label="Status Progres"
                      data-tour={!isCommitteeHc ? 'bu-status-summary' : undefined}
                      className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('ALL');
                          openMonitoringDirectory();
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
                            {stats.total}
                          </div>
                          <div className="mt-1.5 text-[12px] font-semibold text-[#241B2B] leading-[1.3]">
                            {isCommitteeHc ? 'Total Circle' : 'Total Circle Unit'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('ON_TRACK');
                          openMonitoringDirectory();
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
                            {stats.onTrack}
                          </div>
                          <div className="mt-1.5 text-[12px] font-bold text-[#32114E] leading-[1.3]">
                            On Track
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('TERLAMBAT');
                          openMonitoringDirectory();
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
                            {stats.terlambat}
                          </div>
                          <div className="mt-1.5 text-[12px] font-semibold text-[#241B2B] leading-[1.3]">
                            Terlambat
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('SELESAI');
                          openMonitoringDirectory();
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
                            {stats.selesai}
                          </div>
                          <div className="mt-1.5 text-[12px] font-semibold text-[#241B2B] leading-[1.3]">
                            Selesai
                          </div>
                        </div>
                      </button>
                    </section>

                    {/* 2. Bar Posisi Bottleneck (Khusus Circle Terlambat — hanya tampil jika ada Circle terlambat) */}
                    <DelayedBottleneckCard distribution={delayedBottleneckDistribution} />
                  </div>
                );

                return isCommitteeHc ? (
                  <>
                    {sharedStatusAndBottleneck}
                    <HcExecutiveCharts
                      scopedCircles={scopedCircles}
                      allCircles={programAndPeriodeCircles}
                      settings={hcSettings}
                      unitFilter={unitFilter}
                      isCommitteeHc={isCommitteeHc}
                      copiedPid={copiedPid}
                      onSelectUnitFilter={(u) => {
                        setUnitFilter(u);
                        setDepartmentFilter('ALL');
                      }}
                      onOpenCircleDetail={openCircleDetail}
                      onCopyWaReminder={(c, e) => void handleCopyWaReminder(c, e)}
                      onSelectStepFilter={(bucket) => {
                        setHcPreselectedStep(bucket);
                        setHcMonitoringSubView('all');
                        setDetailPid(null);
                        setActiveTab('monitoring');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    />
                  </>
                ) : (
                  sharedStatusAndBottleneck
                );
              })()}

              {/* Prioritas Tindak Lanjut (Bottleneck Follow-Up Panel) */}
              <section
                data-tour={isCommitteeHc ? 'hc-priority-followup' : 'bu-priority-followup'}
                className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <AlertTriangle className="h-5 w-5 text-[#4B1C75] shrink-0" />
                    <h3 className="text-sm sm:text-[15px] font-extrabold text-[#241B2B] leading-snug">
                      {isCommitteeHc
                        ? 'Prioritas Tindak Lanjut (PIC Unit Usaha)'
                        : 'Prioritas Tindak Lanjut'}
                    </h3>
                    {isCommitteeHc && hcUnitPriorityFollowUps.length > 0 && (
                      <span className="rounded-full bg-[#FDECEF] border border-[#FECDD3] px-2.5 py-0.5 text-[11px] font-bold text-[#BE123C] whitespace-nowrap shrink-0 tabular-nums">
                        {hcUnitPriorityFollowUps.length} Unit
                      </span>
                    )}
                  </div>
                  {!isBuDevPreviewMonitoring && (
                    <UbeSelect
                      value={priorityStatusSort}
                      onChange={val =>
                        setPriorityStatusSort(
                          val as 'TERLAMBAT_FIRST' | 'ON_TRACK_FIRST' | 'SELESAI_FIRST'
                        )
                      }
                      ariaLabel="Urutkan prioritas berdasarkan status progres"
                      className="w-[135px] shrink-0"
                      buttonClassName="rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-3 py-1.5 text-xs font-bold text-[#4B1C75]"
                      options={[
                        { value: 'TERLAMBAT_FIRST', label: 'Terlambat' },
                        { value: 'ON_TRACK_FIRST', label: 'On Track' },
                        { value: 'SELESAI_FIRST', label: 'Selesai' }
                      ]}
                    />
                  )}
                </div>

                {isCommitteeHc ? (
                  hcUnitPriorityFollowUps.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] p-6 text-center text-xs font-semibold text-[#15803D]">
                      Tidak ada Unit Usaha yang memiliki Circle berstatus Terlambat pada {picUnitLabel}.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E8E1EF]">
                      {hcUnitPriorityFollowUps.map(unitItem => {
                        const sendingKey = `UNIT:${unitItem.unit}`;
                        const isSending = sendingWaPid === sendingKey;
                        return (
                          <div
                            key={unitItem.unit}
                            onClick={() => {
                              setUnitFilter(unitItem.unit);
                              setDepartmentFilter('ALL');
                            }}
                            title={`Klik untuk memfilter dashboard ke unit ${unitItem.unit}`}
                            className="py-3 first:pt-1 last:pb-1 flex items-center gap-3 hover:bg-[#F8F5FC] rounded-xl px-2 -mx-2 transition-colors cursor-pointer group"
                          >
                            <div className="h-9 w-9 rounded-full bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center shrink-0">
                              <Building2 className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold text-[#241B2B] group-hover:text-[#32114E] truncate">
                                  {unitItem.unit}
                                </span>
                                <span className="rounded-full border border-[#FECDD3] bg-[#FDECEF] text-[#BE123C] px-2 py-0.5 text-[10px] font-bold whitespace-nowrap tabular-nums">
                                  {unitItem.terlambatCount} Terlambat
                                </span>
                                <span className="rounded-full border border-[#DDC9EB] bg-[#F8F5FD] text-[#4B1C75] px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap tabular-nums">
                                  {unitItem.totalCount} Circle
                                </span>
                              </div>
                              <div className="text-[11px] text-[#756B7D] truncate mt-0.5">
                                PIC: <strong className="font-semibold text-[#241B2B]">{unitItem.picName}</strong>
                                {unitItem.picPhone ? ` (${unitItem.picPhone})` : ' (No. WA belum diisi)'}
                                {' · '}
                                {unitItem.onTrackCount} On Track · {unitItem.selesaiCount} Selesai
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={e => void handleSendUnitPriorityWa(unitItem, e)}
                              title={
                                waGatewayStatus?.configured && unitItem.picPhone
                                  ? `Kirim rekap otomatis via WA Gateway ke PIC ${unitItem.unit} (${unitItem.picName})`
                                  : `Kirim pengingat WhatsApp ke PIC ${unitItem.unit} (${unitItem.picName})`
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] disabled:opacity-60 px-2.5 py-1.5 text-[10.5px] font-bold text-[#4B1C75] shrink-0 transition-colors cursor-pointer"
                            >
                              {isSending ? (
                                <RefreshCw className="h-3 w-3 animate-spin" />
                              ) : (
                                <MessageSquare className="h-3 w-3" />
                              )}
                              <span>
                                {isSending
                                  ? 'Mengirim...'
                                  : waGatewayStatus?.configured && unitItem.picPhone
                                  ? 'Kirim Otomatis WA'
                                  : 'Kirim WA PIC Unit'}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : priorityFollowUps.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] p-6 text-center text-xs font-semibold text-[#15803D]">
                    {isCommitteeHc
                      ? `Tidak ada Circle berstatus Terlambat pada ${picUnitLabel}.`
                      : `Tidak ada Circle berstatus Terlambat atau Belum Submit pada ${picUnitLabel}.`}
                  </div>
                ) : (
                  <div className="divide-y divide-[#E8E1EF]">
                    {priorityFollowUps.map(({ circle, health, isBelumSubmit }) => {
                      const pid = circle.participation.participationId;
                      const circleUnit = getCirclePicUnit(circle) || picUnitLabel;
                      const isLate = health.status === 'TERLAMBAT';

                      return (
                        <div
                          key={pid}
                          onClick={() => openCircleDetail(pid)}
                          className="py-3 first:pt-1 last:pb-1 flex items-center gap-3 hover:bg-[#F8F5FC] rounded-xl px-2 -mx-2 transition-colors cursor-pointer group"
                        >
                          <div
                            className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                              isLate
                                ? 'bg-[#FDECEF] text-[#DC4C5A]'
                                : 'bg-[#F1F5F9] text-[#64748B]'
                            }`}
                          >
                            {isLate ? (
                              <AlertTriangle className="h-4 w-4" />
                            ) : (
                              <Clock className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-extrabold text-[#241B2B] group-hover:text-[#32114E] truncate">
                                {circle.participation.circleNameSnapshot}
                              </span>
                              {isLate ? (
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${health.badgeCls}`}
                                >
                                  {health.label}
                                </span>
                              ) : isBelumSubmit ? (
                                <span className="rounded-full border border-[#CBD5E1] bg-[#F1F5F9] text-[#475569] px-2 py-0.5 text-[10px] font-bold whitespace-nowrap">
                                  Belum Submit
                                </span>
                              ) : (
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${health.badgeCls}`}
                                >
                                  {health.label}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#756B7D] truncate mt-0.5">
                              {circleUnit} · {circle.participation.departemen || '-'} · {health.periode} · {health.approvedSteps}/8 Step Approved
                            </div>
                          </div>
                          {isCommitteeHc ? (
                            <button
                              type="button"
                              disabled={sendingWaPid === circle.participation.participationId}
                              onClick={e => void handleSendWaToUnitPic(circle, e)}
                              title={
                                waGatewayStatus?.configured
                                  ? 'Kirim langsung otomatis via WA Gateway (tanpa buka WhatsApp Web)'
                                  : 'Buka WhatsApp Web (wa.me) untuk mengirim pengingat ke PIC Unit'
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] disabled:opacity-60 px-2.5 py-1 text-[10.5px] font-bold text-[#4B1C75] shrink-0 transition-colors cursor-pointer"
                            >
                              {sendingWaPid === circle.participation.participationId ? (
                                <RefreshCw className="h-3 w-3 animate-spin" />
                              ) : (
                                <MessageSquare className="h-3 w-3" />
                              )}
                              <span>
                                {sendingWaPid === circle.participation.participationId
                                  ? 'Mengirim...'
                                  : waGatewayStatus?.configured
                                  ? 'Kirim Otomatis WA'
                                  : 'Kirim WA PIC Unit'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={e => void handleCopyWaReminder(circle, e)}
                              title="Kirim pesan pengingat langsung ke WhatsApp Fasilitator/Circle"
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10.5px] font-bold shrink-0 transition-colors cursor-pointer ${
                                copiedPid === pid
                                  ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                                  : 'border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75]'
                              }`}
                            >
                              {copiedPid === pid ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>WA Dibuka</span>
                                </>
                              ) : (
                                <>
                                  <MessageSquare className="h-3 w-3" />
                                  <span>Kirim WA</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {!isCommitteeHc && (
                <>
                  {/* Monitoring Facilitator — Khusus Komite Unit Usaha (Point 7) */}
                  <div data-tour="bu-monitoring-facilitator">
                    <MonitoringFacilitatorSection
                      scopedCircles={scopedCircles}
                      hcSettings={hcSettings}
                      unitLabel={picUnitLabel}
                      copiedPid={copiedPid}
                      onCopyWaReminder={(c, e) => void handleCopyWaReminder(c, e)}
                      onOpenCircleDetail={openCircleDetail}
                      isBuDevPreview={isBuDevPreviewMonitoring}
                    />
                  </div>

                  {/* Full-Width Monitoring Circle & Bottleneck Table */}
              <section className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden">
                <div className="px-5 py-4 flex items-center justify-between gap-3 border-b border-[#E8E1EF]">
                  <div className="flex items-center gap-2.5">
                    <Layers className="h-5 w-5 text-[#4B1C75]" />
                    <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                      Monitoring Circle – {picUnitLabel}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={openMonitoringDirectory}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors shrink-0"
                  >
                    <span>Lihat Semua</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {scopedCircles.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <FolderOpen className="h-8 w-8 text-[#4B1C75] mx-auto" />
                    <div className="text-sm font-bold text-[#241B2B]">
                      Belum Ada Circle Terdaftar untuk {picUnitLabel}
                    </div>
                    <p className="text-xs text-[#756B7D]">
                      Circle QCC dengan Lokasi yang sesuai penugasan PIC {picUnitLabel} akan
                      otomatis tampil di tabel ini.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                          <th className="py-3 pl-5 pr-2 w-10">No.</th>
                          <th className="py-3 px-3">Nama Circle</th>
                          <th className="py-3 px-3">Departemen</th>
                          <th className="py-3 px-3 min-w-[160px]">Progres 8-Step</th>
                          {isBuDevPreviewMonitoring ? (
                            <th
                              className="py-3 px-3 whitespace-nowrap"
                              aria-sort={
                                dashboardCircleStatusSortDir === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                              }
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setDashboardCircleStatusSortDir(prev =>
                                    prev === 'asc' ? 'desc' : 'asc'
                                  )
                                }
                                aria-label={`Urutkan kolom Status Monitoring Circle (${
                                  dashboardCircleStatusSortDir === 'asc'
                                    ? 'Ascending: Terlambat ke Selesai'
                                    : 'Descending: Selesai ke Terlambat'
                                })`}
                                title={
                                  dashboardCircleStatusSortDir === 'asc'
                                    ? 'Urutan Status: Ascending (Terlambat → On Track → Selesai). Klik untuk Descending.'
                                    : 'Urutan Status: Descending (Selesai → On Track → Terlambat). Klik untuk Ascending.'
                                }
                                className="inline-flex items-center gap-1 font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors cursor-pointer select-none"
                              >
                                <span>Status</span>
                                {dashboardCircleStatusSortDir === 'asc' ? (
                                  <ArrowUp className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
                                ) : (
                                  <ArrowDown
                                    className="h-3.5 w-3.5 text-[#4B1C75]"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            </th>
                          ) : (
                            <th className="py-3 px-3">Status</th>
                          )}
                          <th className="py-3 px-3">Fasilitator</th>
                          <th className="py-3 pl-3 pr-5 text-right">Tindak Lanjut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E1EF] text-xs">
                        {sortedDashboardUnitCircles.map((item, idx) => {
                          const h = evaluateCircleHealth(item, hcSettings);
                          const isCopied = copiedPid === item.participation.participationId;
                          const facilitatorName =
                            item.facilitatorEmployee?.namaLengkap ||
                            item.facilitatorEmployee?.namaPanggilan ||
                            item.participation.facilitatorEmployeeId ||
                            '-';
                          return (
                            <tr
                              key={item.participation.participationId}
                              onClick={() => openCircleDetail(item.participation.participationId)}
                              tabIndex={isBuDevPreviewMonitoring ? 0 : undefined}
                              title={
                                isBuDevPreviewMonitoring
                                  ? `Klik baris untuk melihat detail ${item.participation.circleNameSnapshot}`
                                  : undefined
                              }
                              onKeyDown={
                                isBuDevPreviewMonitoring
                                  ? e => {
                                      if (e.target !== e.currentTarget) return;
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        openCircleDetail(item.participation.participationId);
                                      }
                                    }
                                  : undefined
                              }
                              className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group focus:outline-none focus-visible:bg-[#F8F5FC]"
                            >
                              <td className="py-3.5 pl-5 pr-2 font-semibold text-[#756B7D]">
                                {idx + 1}
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="font-bold text-[#241B2B] group-hover:text-[#32114E]">
                                  {item.participation.circleNameSnapshot}
                                </div>
                                <div className="text-[10px] font-mono text-[#756B7D]">
                                  {item.participation.circleId} · {item.leaderEmployee?.namaPanggilan || '-'}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-[#756B7D] font-medium">
                                {item.participation.departemen || '-'}
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex-1 h-2.5 rounded-full bg-[#E8E1EF] overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-[#8B3FC7] transition-all duration-500"
                                      style={{
                                        width: `${Math.max(h.progressPct, h.progressPct > 0 ? 6 : 0)}%`
                                      }}
                                    />
                                  </div>
                                  <span className="w-9 text-right font-bold text-[#241B2B] tabular-nums">
                                    {h.progressPct}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${h.badgeCls}`}
                                >
                                  {h.status === 'SELESAI' && <Check className="h-3 w-3" />}
                                  {h.status === 'ON_TRACK' && (
                                    <CheckCircle2 className="h-3 w-3" />
                                  )}
                                  {h.status === 'TERLAMBAT' && (
                                    <AlertTriangle className="h-3 w-3" />
                                  )}
                                  <span>{h.label}</span>
                                </span>
                              </td>
                              <td className="py-3.5 px-3 font-medium text-[#241B2B]">
                                {facilitatorName}
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      void handleCopyWaReminder(item, e);
                                    }}
                                    title={`Kirim pengingat WhatsApp langsung untuk ${item.participation.circleNameSnapshot}`}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                                      isCopied
                                        ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                                        : 'border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75]'
                                    }`}
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="h-3 w-3" />
                                        <span>WA Dibuka</span>
                                      </>
                                    ) : (
                                      <>
                                        <MessageSquare className="h-3 w-3" />
                                        <span>Kirim WA</span>
                                      </>
                                    )}
                                  </button>
                                  {!isBuDevPreviewMonitoring && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        openCircleDetail(item.participation.participationId);
                                      }}
                                      title="Lihat detail Risalah 8-Step (Read-Only)"
                                      className="h-7 w-7 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F1EAF8] hover:border-[#DDC9EB] text-[#4B1C75] inline-flex items-center justify-center transition-colors"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
                </>
              )}

              {/* Timeline Program (Live synced with Committee HC Jadwal Pendampingan, Penyisihan & Final) */}
              <ProgramScheduleTimeline
                settings={hcSettings}
                selectedPeriodeFilter={periodeFilter}
                onChangePeriodeFilter={p => setPeriodeFilter(p)}
                programLabel={activeProgram}
                onManageSchedule={
                  isCommitteeHc
                    ? focusSection => {
                        openHcSettings();
                        if (focusSection === 'awarding') {
                          window.setTimeout(() => {
                            document
                              .getElementById('awarding-schedule-section')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }, 120);
                        }
                      }
                    : undefined
                }
              />
            </div>
          ) : activeTab === 'monitoring' ? (
            /* ======================== TAB 2: MONITORING CIRCLE ======================== */
            <div className="space-y-5">
              {!detailPid ? (
                isCommitteeHc ? (
                  /* Committee HC (Pusat): 3-Perspective Monitoring (Per Bulan, Per Step, Data All Circle) */
                  <div className="space-y-5">
                    <HcSlaReadOnlyBanner
                      settings={hcSettings}
                      isHcRole
                      onOpenSettings={openHcSettings}
                    />

                    {/* 3-Perspective Segmented View Switcher */}
                    <section className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        role="tablist"
                        aria-label="Sudut Pandang Monitoring Committee HC"
                        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-[#E8E1EF]"
                      >
                        {(
                          [
                            { id: 'monthly', label: 'Monitoring Per Bulan' },
                            { id: 'step', label: 'Monitoring Per Step (1–8)' },
                            { id: 'all', label: 'Data All Circle' }
                          ] as const
                        ).map(tab => {
                          const active = hcMonitoringSubView === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setHcMonitoringSubView(tab.id)}
                              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-[#4B1C75] text-white'
                                  : 'text-[#756B7D] hover:text-[#241B2B] hover:bg-[#F8F5FC]'
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="text-xs font-semibold text-[#756B7D] tabular-nums">
                        Cakupan aktif: <strong className="text-[#241B2B]">{picUnitLabel}</strong> (
                        {scopedCircles.length} Circle)
                      </div>
                    </section>

                    {hcMonitoringSubView === 'monthly' && (
                      <HcMonthlyMonitoringView
                        circles={scopedCircles}
                        settings={hcSettings}
                        copiedPid={copiedPid}
                        onOpenCircleDetail={openCircleDetail}
                        onCopyWaReminder={(c, e) => void handleCopyWaReminder(c, e)}
                        onNotice={setNotice}
                      />
                    )}

                    {hcMonitoringSubView === 'step' && (
                      <HcStepMonitoringView
                        circles={scopedCircles}
                        settings={hcSettings}
                        copiedPid={copiedPid}
                        onOpenCircleDetail={openCircleDetail}
                        onCopyWaReminder={(c, e) => void handleCopyWaReminder(c, e)}
                        onJumpToAllCirclesWithStep={bucket => {
                          setHcPreselectedStep(bucket);
                          setHcMonitoringSubView('all');
                        }}
                        onNotice={setNotice}
                      />
                    )}

                    {hcMonitoringSubView === 'all' && (
                      <HcAllCirclesView
                        circles={programAndPeriodeCircles}
                        availablePicUnits={availablePicUnits}
                        selectedUnitFilter={unitFilter}
                        onUnitFilterChange={u => {
                          setUnitFilter(u);
                          setDepartmentFilter('ALL');
                        }}
                        settings={hcSettings}
                        copiedPid={copiedPid}
                        initialStepFilter={hcPreselectedStep}
                        onClearInitialStepFilter={() => setHcPreselectedStep('ALL')}
                        onOpenCircleDetail={openCircleDetail}
                        onCopyWaReminder={(c, e) => void handleCopyWaReminder(c, e)}
                        onNotice={setNotice}
                        isHcDevPreview={isHcDevPreviewMonitoring}
                      />
                    )}
                  </div>
                ) : (
                  <>
                    <HcSlaReadOnlyBanner settings={hcSettings} isHcRole={false} />

                    {/* Filter, Sort & View Controls (Committee Unit Usaha) */}
                    <section
                      className={
                        isBuDevPreviewMonitoring
                          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(190px,1.4fr)_minmax(145px,1fr)_minmax(175px,1.1fr)_minmax(130px,0.85fr)_minmax(185px,1.1fr)] gap-2.5 sm:gap-3 items-center'
                          : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(165px,1.25fr)_minmax(130px,0.95fr)_minmax(160px,1.05fr)_minmax(118px,0.8fr)_minmax(165px,1.05fr)_auto] gap-2.5 sm:gap-3 items-center'
                      }
                    >
                      <div
                        className={
                          isBuDevPreviewMonitoring
                            ? 'relative w-full min-w-0 sm:col-span-2 lg:col-span-2 xl:col-span-1'
                            : 'relative w-full min-w-0 sm:col-span-2 lg:col-span-1'
                        }
                      >
                        <Search className="h-4 w-4 text-[#756B7D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Cari nama Circle atau ID Circle..."
                        className="w-full h-11 rounded-xl border border-[#E8E1EF] bg-white pl-10 pr-3.5 text-xs sm:text-[13px] text-[#241B2B] placeholder:text-[#756B7D] shadow-2xs focus:border-[#8B3FC7] focus:outline-hidden"
                      />
                    </div>

                    <UbeSelect
                      value={departmentFilter}
                      onChange={setDepartmentFilter}
                      ariaLabel="Filter Departemen"
                      className="w-full min-w-0"
                      options={[
                        { value: 'ALL', label: 'Semua Departemen' },
                        ...availableDepartments.map(d => ({ value: d, label: d }))
                      ]}
                    />

                    <UbeSelect
                      value={facilitatorFilter}
                      onChange={setFacilitatorFilter}
                      ariaLabel="Filter Fasilitator"
                      className="w-full min-w-0"
                      options={[
                        { value: 'ALL', label: 'Semua Fasilitator' },
                        ...availableFacilitators.map(f => ({
                          value: f.id,
                          label: `${f.name} (${f.count} Circle)`
                        }))
                      ]}
                    />

                    <UbeSelect
                      value={statusFilter}
                      onChange={v => setStatusFilter(v as 'ALL' | CircleHealthStatus)}
                      ariaLabel="Filter Status"
                      className="w-full min-w-0"
                      options={[
                        { value: 'ALL', label: 'Semua Status' },
                        { value: 'SELESAI', label: 'Selesai' },
                        { value: 'ON_TRACK', label: 'On Track' },
                        { value: 'TERLAMBAT', label: 'Terlambat' }
                      ]}
                    />

                    <UbeSelect
                      value={sortBy}
                      onChange={v => setSortBy(v as UnitMonitoringSortBy)}
                      ariaLabel="Urutkan Circle"
                      className="w-full min-w-0"
                      options={[
                        { value: 'status_priority', label: 'Urutkan: Prioritas Status' },
                        { value: 'progress_desc', label: 'Urutkan: Progres (Tertinggi)' },
                        { value: 'progress_asc', label: 'Urutkan: Progres (Terendah)' },
                        { value: 'name_asc', label: 'Urutkan: Nama Circle (A-Z)' },
                        { value: 'id_asc', label: 'Urutkan: ID Circle' }
                      ]}
                    />

                    {!isBuDevPreviewMonitoring && (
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
                    )}
                  </section>

                  {filteredCircles.length === 0 ? (
                    <div className="rounded-2xl border border-[#E8E1EF] bg-white p-10 text-center space-y-2.5 shadow-2xs">
                      <Search className="h-7 w-7 text-[#4B1C75] mx-auto" />
                      <div className="text-sm font-bold text-[#241B2B]">
                        Tidak Ada Circle yang Cocok
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setDepartmentFilter('ALL');
                          setFacilitatorFilter('ALL');
                          setStatusFilter('ALL');
                        }}
                        className="rounded-xl bg-[#F1EAF8] hover:bg-[#DDC9EB] text-[#4B1C75] px-4 py-2 text-xs font-bold"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : effectiveMonitoringViewMode === 'grid' ? (
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      {paginatedCircles.map(item => {
                        const h = evaluateCircleHealth(item, hcSettings);
                        const bn = evaluateCircleBottleneck(item, hcSettings);
                        const isCopied = copiedPid === item.participation.participationId;
                        const cardStatusLabel = h.label;
                        const leaderName =
                          item.leaderEmployee?.namaLengkap ||
                          item.participation.leaderEmployeeId ||
                          '-';

                        return (
                          <div
                            key={item.participation.participationId}
                            role="button"
                            tabIndex={0}
                            onClick={() => openCircleDetail(item.participation.participationId)}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openCircleDetail(item.participation.participationId);
                              }
                            }}
                            className="group rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs hover:border-[#8B3FC7] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="text-[15px] font-extrabold text-[#32114E] group-hover:text-[#32114E] truncate">
                                  {item.participation.circleNameSnapshot}
                                </h3>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${h.badgeCls}`}
                                >
                                  <span>{cardStatusLabel}</span>
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${bn.badgeCls}`}
                                >
                                  {bn.label}
                                </span>
                                <button
                                  type="button"
                                  onClick={e => void handleCopyWaReminder(item, e)}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                    isCopied
                                      ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                                      : 'border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75]'
                                  }`}
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="h-2.5 w-2.5" />
                                      <span>WA Dibuka</span>
                                    </>
                                  ) : (
                                    <>
                                      <MessageSquare className="h-2.5 w-2.5" />
                                      <span>Kirim WA</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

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

                              <div className="grid grid-cols-2 gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-[#756B7D]">
                                    Circle Leader
                                  </div>
                                  <div className="text-xs font-extrabold text-[#241B2B] mt-0.5 truncate">
                                    {leaderName}
                                  </div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-[#756B7D]">
                                    Fasilitator
                                  </div>
                                  <div className="text-xs font-extrabold text-[#4B1C75] mt-0.5 truncate">
                                    {resolveCircleFacilitatorRef(item)?.name || '-'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-end">
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-2.5 py-1.5 text-[11px] font-bold text-[#241B2B] shrink-0">
                                  <Users className="h-3.5 w-3.5 text-[#4B1C75]" />
                                  <span>{item.members.length} Anggota</span>
                                </span>
                              </div>
                            </div>

                            <div className="pt-1">
                              <div className="text-[11px] font-medium text-[#756B7D] mb-1.5">
                                Progres 8-Step
                              </div>
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2.5 rounded-full bg-[#E8E1EF] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#8B3FC7]"
                                    style={{
                                      width: `${Math.max(h.progressPct, h.progressPct > 0 ? 8 : 0)}%`
                                    }}
                                  />
                                </div>
                                <span className="text-xs font-extrabold text-[#241B2B] tabular-nums shrink-0">
                                  {h.progressPct}%
                                </span>
                                <span className="h-7 w-7 rounded-full border border-[#241B2B] text-[#241B2B] group-hover:bg-[#762EAA] group-hover:border-[#8B3FC7] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </section>
                  ) : (
                    <section className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table
                          data-testid={
                            isBuDevPreviewMonitoring
                              ? 'bu-dev-preview-monitoring-table'
                              : 'bu-monitoring-table'
                          }
                          className="w-full text-left border-collapse"
                        >
                          <thead>
                            <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                              <th
                                className={
                                  isBuDevPreviewMonitoring
                                    ? 'py-3 pl-5 pr-3 w-[21%] min-w-[155px]'
                                    : 'py-3 pl-5 pr-3'
                                }
                              >
                                Nama Circle
                              </th>
                              {!isBuDevPreviewMonitoring && (
                                <th className="py-3 px-3">ID Circle</th>
                              )}
                              <th
                                className={
                                  isBuDevPreviewMonitoring
                                    ? 'py-3 px-3 w-[15%] min-w-[120px]'
                                    : 'py-3 px-3'
                                }
                              >
                                Departemen
                              </th>
                              <th
                                className={
                                  isBuDevPreviewMonitoring
                                    ? 'py-3 px-3 w-[17%] min-w-[135px]'
                                    : 'py-3 px-3'
                                }
                              >
                                Leader
                              </th>
                              <th
                                className={
                                  isBuDevPreviewMonitoring
                                    ? 'py-3 px-3 w-[10%] min-w-[90px] whitespace-nowrap'
                                    : 'py-3 px-3'
                                }
                              >
                                Anggota
                              </th>
                              <th
                                className={
                                  isBuDevPreviewMonitoring
                                    ? 'py-3 px-3 w-[17%] min-w-[150px]'
                                    : 'py-3 px-3 min-w-[140px]'
                                }
                              >
                                Progres 8-Step
                              </th>
                              <th
                                className={
                                  isBuDevPreviewMonitoring
                                    ? 'py-3 px-3 w-[10%] min-w-[95px] whitespace-nowrap'
                                    : 'py-3 px-3'
                                }
                              >
                                Status
                              </th>
                              <th
                                className={
                                  isBuDevPreviewMonitoring
                                    ? 'py-3 pl-3 pr-5 w-[10%] min-w-[96px] text-right whitespace-nowrap'
                                    : 'py-3 pl-3 pr-5 text-right'
                                }
                              >
                                Aksi
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E1EF] text-xs">
                            {paginatedCircles.map(item => {
                              const h = evaluateCircleHealth(item, hcSettings);
                              const isCopied = copiedPid === item.participation.participationId;
                              return (
                                <tr
                                  key={item.participation.participationId}
                                  onClick={() =>
                                    openCircleDetail(item.participation.participationId)
                                  }
                                  className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group"
                                >
                                  <td className="py-3.5 pl-5 pr-3 font-extrabold text-[#32114E] group-hover:text-[#32114E]">
                                    {item.participation.circleNameSnapshot}
                                  </td>
                                  {!isBuDevPreviewMonitoring && (
                                    <td className="py-3.5 px-3 font-mono font-bold text-[#4B1C75]">
                                      {item.participation.circleId}
                                    </td>
                                  )}
                                  <td className="py-3.5 px-3 text-[#756B7D]">
                                    {item.participation.departemen || '-'}
                                  </td>
                                  <td className="py-3.5 px-3 font-semibold text-[#241B2B]">
                                    {item.leaderEmployee?.namaLengkap || '-'}
                                  </td>
                                  <td className="py-3.5 px-3 text-[#756B7D] whitespace-nowrap">
                                    {item.members.length} Anggota
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="flex items-center gap-2.5">
                                      <div className="flex-1 h-2 rounded-full bg-[#E8E1EF] overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-[#8B3FC7]"
                                          style={{
                                            width: `${Math.max(h.progressPct, h.progressPct > 0 ? 8 : 0)}%`
                                          }}
                                        />
                                      </div>
                                      <span className="font-bold tabular-nums w-9 text-right">
                                        {h.progressPct}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <span
                                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${h.badgeCls}`}
                                    >
                                      {h.label}
                                    </span>
                                  </td>
                                  <td className="py-3.5 pl-3 pr-5 text-right">
                                    <button
                                      type="button"
                                      onClick={e => void handleCopyWaReminder(item, e)}
                                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                                        isCopied
                                          ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                                          : 'border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75]'
                                      }`}
                                    >
                                      {isCopied ? (
                                        <>
                                          <Check className="h-3 w-3" />
                                          <span>WA Dibuka</span>
                                        </>
                                      ) : (
                                        <>
                                          <MessageSquare className="h-3 w-3" />
                                          <span>Kirim WA</span>
                                        </>
                                      )}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Pagination */}
                  {filteredCircles.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="text-xs font-medium text-[#756B7D]">
                        Menampilkan {(safePage - 1) * PAGE_SIZE + 1} –{' '}
                        {Math.min(safePage * PAGE_SIZE, filteredCircles.length)} dari{' '}
                        {filteredCircles.length} Circle
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          className="h-9 w-9 rounded-xl border border-[#E8E1EF] bg-white text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-40 flex items-center justify-center"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                          <button
                            key={page}
                            type="button"
                            onClick={() => setCurrentPage(page)}
                            className={`h-9 min-w-9 px-2.5 rounded-xl border text-xs font-bold ${
                              page === safePage
                                ? 'border-[#4B1C75] bg-white text-[#4B1C75]'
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
                          className="h-9 w-9 rounded-xl border border-[#E8E1EF] bg-white text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-40 flex items-center justify-center"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                  </>
                )
              ) : (
                /* Circle Detail & Inline Step 1–8 Verification */
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setDetailPid(null)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-3.5 py-2 text-xs font-bold text-[#4B1C75] shadow-2xs"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Kembali ke Monitoring Circle</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#756B7D] hidden sm:inline">
                        Ganti Circle:
                      </span>
                      <UbeSelect
                        value={selectedPid || ''}
                        onChange={val => {
                          setSelectedPid(val);
                          setDetailPid(val);
                        }}
                        ariaLabel="Ganti Circle"
                        alignMenu="right"
                        className="min-w-[180px]"
                        buttonClassName="!h-9 !text-xs !font-bold"
                        options={circles.map(c => ({
                          value: c.participation.participationId,
                          label: `${c.participation.circleId} — ${c.participation.circleNameSnapshot}`
                        }))}
                      />
                    </div>
                  </div>

                  {selectedCircle && (
                    <div className="space-y-5">
                      {/* Circle Summary */}
                      <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#4B1C75]">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>
                                {selectedCircle.participation.circleId} ·{' '}
                                {selectedCircle.participation.participationId}
                              </span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-extrabold text-[#241B2B] mt-0.5">
                              {selectedCircle.participation.circleNameSnapshot}
                            </h2>
                            <p className="text-xs text-[#756B7D] mt-0.5">
                              {selectedCircle.participation.divisi} ·{' '}
                              {selectedCircle.participation.subDivisi} ·{' '}
                              <strong className="text-[#241B2B]">
                                {selectedCircle.participation.departemen}
                              </strong>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-[#F1EAF8] px-3 py-1 text-xs font-bold text-[#4B1C75]">
                              <Eye className="h-3.5 w-3.5" />
                              <span>Mode Monitoring (Read-Only)</span>
                            </span>
                            <span
                              className={`rounded-full border px-3 py-1 text-xs font-bold ${
                                evaluateCircleBottleneck(selectedCircle, hcSettings).badgeCls
                              }`}
                            >
                              {evaluateCircleBottleneck(selectedCircle, hcSettings).label}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyWaReminder(selectedCircle)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-3.5 py-1.5 text-xs font-bold shadow-xs transition-colors"
                            >
                              {copiedPid === selectedCircle.participation.participationId ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>WhatsApp Dibuka</span>
                                </>
                              ) : (
                                <>
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  <span>Kirim Pengingat WA</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E8E1EF] text-xs">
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
                        </div>
                      </div>

                      {/* Risalah Full Version (Read-Only — termasuk Abstrak, untuk Komite HC & Komite Unit Usaha) */}
                      <RisalahFullVersionPanel
                        key={selectedCircle.participation.participationId}
                        snapshots={committeeFullVersions}
                        loading={committeeFullVersionsLoading}
                        readOnly
                        actorRole="COMMITTEE"
                        actorEmployeeId={user.leaderEmployeeId || user.username}
                        actorPicUnit={isCommitteeHc ? 'ALL' : assignedPicUnit}
                        actorCommitteeScope={isCommitteeHc ? 'HC' : 'UNIT'}
                        circlePicUnit={getCirclePicUnit(selectedCircle)}
                        authorizedParticipationIds={authorizedCommitteeParticipationIds}
                        evidenceFilesFallback={selectedCircle.files}
                        stepVideosFallback={selectedCircle.stepVideos}
                        isDevelopmentPreview={isDevelopmentPreview}
                        accessDeniedMessage={committeeFullVersionsAccessError}
                        onShowNotice={msg => setNotice(msg)}
                        externalPreviewRequestCount={committeeFullVersionPreviewReq}
                      />

                      {/* Risalah 8-Step — Pure Read-Only Monitoring */}
                      <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-base font-extrabold text-[#241B2B]">
                              Dokumen Risalah 8-Step (Monitoring Read-Only)
                            </h3>
                            <p className="text-xs text-[#756B7D]">
                              Komite QCC dapat memeriksa dokumen aktif, video pendukung, riwayat
                              versi, dan catatan review Fasilitator tanpa mengubah status approval.
                            </p>
                          </div>
                          <span className="rounded-full bg-[#F1EAF8] px-3 py-1 text-xs font-bold text-[#4B1C75]">
                            {countUploadedSteps(selectedCircle.files)}/8 Step Terisi
                          </span>
                        </div>

                        {committeeStepVideosAccessDenied && (
                          <div
                            data-committee-video-access-denied="participation"
                            className="rounded-xl border border-[#F3C6C6] bg-[#FDF4F4] px-4 py-2.5 flex items-center gap-2 text-xs text-[#991B1B]"
                          >
                            <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0" />
                            <span>
                              {committeeStepVideosAccessError ||
                                'Akses video pendukung tidak tersedia untuk akun Anda.'}
                            </span>
                          </div>
                        )}

                        {!committeeStepVideosAccessDenied && committeeStepVideosLoadError && (
                          <div
                            data-committee-video-load-error="participation"
                            className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <AlertCircle className="h-4 w-4 text-[#D97706] shrink-0" />
                              <span>{committeeStepVideosLoadError}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void refreshCommitteeStepVideos()}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B] bg-white hover:bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] transition-colors shrink-0"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Coba Lagi</span>
                            </button>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-4">
                          {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                            const normalizedRevs = normalizeGasReviews(selectedCircle.reviews);
                            const docGroups = buildStepDocumentGroups(
                              stepNum,
                              selectedCircle.files,
                              normalizedRevs
                            );
                            const primaryGroup = docGroups[0] || null;
                            const latest = primaryGroup?.activeVersion || null;
                            const consolidatedStep =
                              selectedConsolidatedReviews?.steps[stepNum - 1] || null;
                            const reviewMeta = consolidatedStep
                              ? getReviewStatusMeta(consolidatedStep.aggregateStatus)
                              : latest
                              ? getReviewStatusMeta(latest.reviewStatus)
                              : null;
                            const stepReviewList = consolidatedStep?.allReviews || [];
                            const latestStepReview = stepReviewList[0] || null;

                            return (
                              <div
                                key={stepNum}
                                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                                  latest
                                    ? 'border-[#DDC9EB] bg-[#F8F5FD]'
                                    : 'border-[#E8E1EF] bg-[#F8F5FD]'
                                }`}
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span
                                    className={`h-6 w-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                                      latest
                                        ? 'bg-[#8B3FC7] text-white'
                                        : 'bg-[#E8E1EF] text-[#756B7D]'
                                    }`}
                                  >
                                    {stepNum}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <div className="text-xs font-extrabold text-[#241B2B]">
                                          {STEP_TITLES[stepNum]}
                                        </div>
                                        {!committeeStepVideosAccessDenied &&
                                          committeeStepVideos[stepNum] && (
                                            <span
                                              data-committee-step-video-indicator={stepNum}
                                              title={`Step ${stepNum} memiliki video pendukung`}
                                              aria-label={`Step ${stepNum} memiliki video pendukung`}
                                              className="inline-flex items-center text-[#4B1C75] shrink-0"
                                            >
                                              <Video className="h-3.5 w-3.5" aria-hidden="true" />
                                            </span>
                                          )}
                                      </div>
                                      {latest && reviewMeta && (
                                        <span
                                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${reviewMeta.badgeClass}`}
                                        >
                                          {reviewMeta.label}
                                        </span>
                                      )}
                                    </div>
                                    {docGroups.length > 0 ? (
                                      <div className="mt-2 space-y-2">
                                        {docGroups.map(group => {
                                          const active = group.activeVersion;
                                          return (
                                            <div
                                              key={group.documentTypeKey}
                                              className="rounded-lg border border-[#DDC9EB] bg-white px-2.5 py-2 space-y-1.5"
                                            >
                                              <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                  {isPptFile(active.fileName, active.mimeType) ? (
                                                    <Presentation className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                                                  ) : (
                                                    <FileText className="h-3.5 w-3.5 text-[#4B1C75] shrink-0" />
                                                  )}
                                                  <span
                                                    className="text-[11px] font-bold text-[#241B2B] truncate"
                                                    title={active.fileName}
                                                  >
                                                    {active.fileName}
                                                  </span>
                                                </div>
                                                <span className="shrink-0 rounded-full bg-[#F1EAF8] px-2 py-0.5 text-[10px] font-bold text-[#4B1C75] tabular-nums">
                                                  {active.versionTag}
                                                </span>
                                              </div>
                                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] text-[#756B7D] tabular-nums">
                                                <span>
                                                  {docGroups.length > 1
                                                    ? `${group.documentTypeLabel} · `
                                                    : ''}
                                                  {active.fileTypeLabel} · {formatFileSize(active.sizeBytes)} ·{' '}
                                                  {formatDateShortId(active.uploadedAt)}
                                                </span>
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                  {active.fileId && (
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        setPreviewFile({
                                                          fileId: active.fileId,
                                                          fileName: active.fileName,
                                                          viewUrl: active.viewUrl,
                                                          step: stepNum
                                                        })
                                                      }
                                                      className="inline-flex items-center gap-1 rounded-md border border-[#E8E1EF] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#4B1C75] hover:bg-[#F8F5FC]"
                                                    >
                                                      <Eye className="h-3 w-3" />
                                                      <span>Preview</span>
                                                    </button>
                                                  )}
                                                  <button
                                                    type="button"
                                                    onClick={() => setHistoryGroup(group)}
                                                    className="inline-flex items-center gap-1 rounded-md border border-[#E8E1EF] bg-[#F8F5FD] px-2 py-0.5 text-[10.5px] font-semibold text-[#4B1C75] hover:bg-[#F8F5FC]"
                                                  >
                                                    <History className="h-3 w-3" />
                                                    <span>
                                                      Versi
                                                      {group.totalVersions > 1
                                                        ? ` (${group.totalVersions})`
                                                        : ''}
                                                    </span>
                                                  </button>
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      <div className="mt-1 text-[11px] text-[#756B7D]">
                                        Belum ada file diunggah
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Read-Only Supporting Video (Steps 1-8, independent of PDF existence) */}
                                {!committeeStepVideosAccessDenied &&
                                  committeeStepVideos[stepNum] && (
                                    <StepSupportingVideoReadOnlyCard
                                      compact
                                      stepNumber={stepNum}
                                      video={committeeStepVideos[stepNum] || null}
                                      onRetry={() => void refreshCommitteeStepVideos()}
                                    />
                                  )}

                                {latest && (
                                  <div className="pt-2.5 border-t border-[#DDC9EB] space-y-2">
                                    {latestStepReview ? (
                                      <div className="rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-[11px] space-y-1">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                          <span className="font-bold text-[#32114E]">
                                            {latestStepReview.reviewerName} ·{' '}
                                            <span className="text-[#756B7D] font-semibold">
                                              {latestStepReview.reviewerRole}
                                            </span>
                                          </span>
                                          <span className="text-[10px] text-[#756B7D]">
                                            {formatDateShortId(latestStepReview.timestamp)}
                                          </span>
                                        </div>
                                        {latestStepReview.comment && (
                                          <p className="text-[#756B7D] leading-relaxed line-clamp-2">
                                            {latestStepReview.comment}
                                          </p>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-[#756B7D] italic">
                                        Belum ada catatan review dari Fasilitator pada Step {stepNum}.
                                      </div>
                                    )}

                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[10.5px] text-[#756B7D]">
                                        Total riwayat review: <strong>{stepReviewList.length}</strong>
                                      </span>
                                      {consolidatedStep && (
                                        <button
                                          type="button"
                                          onClick={() => setReviewHistoryStep(consolidatedStep)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] px-2.5 py-1 text-[10.5px] font-bold text-[#4B1C75] transition-colors"
                                        >
                                          <MessageSquare className="h-3 w-3" />
                                          <span>
                                            Riwayat Review
                                            {stepReviewList.length > 0
                                              ? ` (${stepReviewList.length})`
                                              : ''}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeTab === 'settings' && isCommitteeHc ? (
            /* ======================== TAB 3: PENGATURAN JADWAL & NOTIF WA (HC ONLY) ======================== */
            <HcScheduleSettingsTab
              settings={hcSettings}
              circles={circles}
              availablePicUnits={availablePicUnits}
              actorName={displayName}
              persistenceSource={settingsSource}
              onGatewayStatusChange={setWaGatewayStatus}
              onSettingsSaved={(next, msg) => {
                setHcSettings(next);
                setNotice(msg);
              }}
            />
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className={`lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#E8E1EF] px-2 py-2 grid gap-1 shadow-lg ${
          isCommitteeHc ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {sidebarNavItems.map(item => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-tour={
                !isDesktopViewport
                  ? isCommitteeHc
                    ? `hc-nav-${item.id}`
                    : `bu-nav-${item.id}`
                  : undefined
              }
              onClick={() => {
                if (item.id === 'monitoring') openMonitoringDirectory();
                else if (item.id === 'settings') openHcSettings();
                else setActiveTab(item.id);
              }}
              className={`flex flex-col items-center gap-1 py-1.5 rounded-xl text-[10px] font-bold ${
                active ? 'text-[#4B1C75] bg-[#F1EAF8]' : 'text-[#756B7D]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Timeline Stage Detail Modal (Read-Only for Unit Usaha; Link to HC Settings for Committee HC) */}
      {selectedTimelineModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#241B2B]/75 backdrop-blur-xs p-4"
          onClick={() => setSelectedTimelineModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col border border-[#E8E1EF]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E8E1EF] bg-[#F8F5FD]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-[#4B1C75] text-white flex items-center justify-center text-sm font-extrabold shrink-0 tabular-nums">
                  {selectedTimelineModal.index}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-extrabold text-[#241B2B] truncate">
                    {selectedTimelineModal.label}
                  </div>
                  <div className="text-xs font-semibold text-[#756B7D]">
                    {selectedTimelineModal.subtitle}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTimelineModal(null)}
                className="p-1.5 rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#756B7D]">
                  Deskripsi Tahap Program
                </div>
                <p className="text-xs sm:text-sm text-[#241B2B] leading-relaxed">
                  {selectedTimelineModal.note ||
                    'Tahapan resmi dalam rangkaian konvensi AICON 2027.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#4B1C75]">
                    <Calendar className="h-4 w-4" />
                    <span>Jadwal Resmi (Committee HC)</span>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[#E8F8F0] text-[#15803D] px-2.5 py-0.5 text-[10.5px] font-bold">
                    {isCommitteeHc ? 'Dikelola HC' : 'Read-Only'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-[#E8E1EF] bg-white p-2.5">
                    <div className="text-[10.5px] font-semibold text-[#756B7D]">Tanggal Mulai</div>
                    <div className="font-bold text-[#241B2B] mt-0.5 tabular-nums">
                      {formatIsoDateId(selectedTimelineModal.startDate)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E8E1EF] bg-white p-2.5">
                    <div className="text-[10.5px] font-semibold text-[#756B7D]">Tanggal Selesai</div>
                    <div className="font-bold text-[#241B2B] mt-0.5 tabular-nums">
                      {formatIsoDateId(selectedTimelineModal.endDate)}
                    </div>
                  </div>
                </div>

                {isCommitteeHc ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTimelineModal(null);
                      openHcSettings();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-4 py-2 text-xs font-bold transition-colors"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>Ubah di Pengaturan Jadwal &amp; Notif WA</span>
                  </button>
                ) : (
                  <p className="text-[11px] text-[#756B7D]">
                    Jadwal global ini ditetapkan oleh Committee HC (Pusat). Committee Unit Usaha
                    memiliki akses baca saja (Read-Only).
                  </p>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#E8E1EF] bg-[#F8F5FD] flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTimelineModal(null)}
                className="rounded-xl bg-[#4B1C75] hover:bg-[#3D155F] text-white px-5 py-2 text-xs font-bold transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* Read-Only Chronological Step Review History Drawer */}
      <StepReviewHistoryModal
        isOpen={Boolean(reviewHistoryStep)}
        stepReview={reviewHistoryStep}
        onClose={() => setReviewHistoryStep(null)}
      />

      {/* Inline Drive Preview Modal */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/75 backdrop-blur-xs p-4"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col border border-[#E8E1EF]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8E1EF] bg-[#F8F5FD]">
              <div className="text-sm font-bold text-[#241B2B] truncate">
                Step {previewFile.step} · {previewFile.fileName}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {committeeFullVersions.length > 0 && !committeeFullVersionsAccessError && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewFile(null);
                      setCommitteeFullVersionPreviewReq((c) => c + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B1C75] hover:bg-[#3A145C] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    <FileStack className="h-3.5 w-3.5" />
                    <span>Full Version</span>
                  </button>
                )}
                <a
                  href={previewFile.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-[#F1EAF8] px-2.5 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#DDC9EB]"
                >
                  <span>Tab Baru</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]"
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

      {/* Account Profile Modal */}
      {isProfileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/60 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setIsProfileModalOpen(false)}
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
                  <p className="text-xs text-[#756B7D] truncate">
                    {isCommitteeHc
                      ? 'Committee HC (Pusat) · AICON 2027'
                      : 'Komite QCC — Monitoring Unit · AICON 2027'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] shrink-0 cursor-pointer"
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
                  <span className="text-xs font-semibold text-[#4B1C75] text-right">
                    {isCommitteeHc ? 'Committee HC (Pusat)' : 'Komite Unit Usaha'}
                  </span>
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
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D] shrink-0">Unit (PIC)</span>
                  <span className="text-xs font-medium text-[#241B2B] text-right break-words">
                    {picUnitLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D] shrink-0">Cakupan Monitoring</span>
                  <span className="text-xs font-bold text-[#241B2B] tabular-nums">
                    {scopedCircles.length} Circle
                  </span>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={openPasswordModal}
                  className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8] px-3.5 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Ubah Kata Sandi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(false)}
                  className="min-h-[42px] sm:min-h-0 rounded-xl bg-[#4B1C75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#762EAA] transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Change Password Modal (using existing auth.changePassword API) */}
      {isPasswordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/60 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setIsPasswordModalOpen(false)}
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
                    {isCommitteeHc ? 'Committee HC' : 'Komite QCC Unit'} ·{' '}
                    <span className="font-mono font-semibold">{user.username}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] shrink-0 cursor-pointer"
                aria-label="Tutup ubah kata sandi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handlePasswordSubmit}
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
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#756B7D] hover:text-[#32114E] cursor-pointer"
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
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#756B7D] hover:text-[#32114E] cursor-pointer"
                    aria-label={
                      showNewPw ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'
                    }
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
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="min-h-[42px] sm:min-h-0 rounded-xl border border-[#E8E1EF] px-4 py-2 text-xs font-semibold text-[#756B7D] hover:bg-[#F8F5FC] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#8B3FC7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#762EAA] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {pwSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Simpan Kata Sandi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <WorkspaceGuidedTour
        key={isCommitteeHc ? 'central_committee_hc' : 'business_unit_committee'}
        workspaceId={
          (isCommitteeHc
            ? 'central_committee_hc'
            : 'business_unit_committee') as GuidedTourWorkspaceId
        }
        user={guidedTourUser}
        isWorkspaceReady={!loading && !errorMsg && activeTab === 'dashboard'}
        sidebarControl={{
          isCollapsed: isSidebarCollapsed,
          setCollapsedTemporary: setIsSidebarCollapsed
        }}
      />
    </div>
  );
};
