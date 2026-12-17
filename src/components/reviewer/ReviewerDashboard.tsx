// src/components/reviewer/ReviewerDashboard.tsx
// Unified Workspace Dashboard for Facilitator QCC & Department Head QCC (AICON 2027 Ube Purple Enterprise).
// Features Overview (KPIs, Circle table, Progress Donut, Coaching Agenda, Recent Reviews) and
// Data Circle (Risalah Step 1-8 PDF/PPT preview from Google Drive & Review/Approval submission).

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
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
  Globe,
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
  Menu,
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
import {
  type DocumentTypeGroup,
  buildStepDocumentGroups,
  evaluateFacilitatorEightStepWorkflow,
  formatDateShortId,
  formatDateTimeId,
  formatFileSize,
  getReviewStatusMeta,
  normalizeGasReviews
} from '../../utils/risalahDocumentVersioning';
import { CircleUser } from '../../types/circle';
import {
  gasChangePassword,
  gasGetReviewerCircles,
  gasSubmitReviewerDecision,
  type GasEvidenceFile,
  type GasReviewRecord,
  type GasReviewerCircleItem
} from '../../services/gasApi';

interface ReviewerDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
}

type ReviewerTab = 'overview' | 'data-circle';
type CircleHealthStatus = 'SELESAI' | 'ON_TRACK' | 'PERLU_PERHATIAN' | 'TERLAMBAT';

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

function getLatestReviewByType(reviews: GasReviewRecord[], type: string): GasReviewRecord | null {
  const list = reviews.filter(r => String(r.recordType) === type);
  return list.length > 0 ? list[list.length - 1] : null;
}

function countUploadedSteps(files: GasEvidenceFile[]): number {
  const set = new Set<number>();
  files.forEach(f => {
    const s = Number(f.step || 1);
    if (s >= 1 && s <= 8) set.add(s);
  });
  return set.size;
}

function getHighestUploadedStep(files: GasEvidenceFile[]): number {
  let maxStep = 0;
  files.forEach(f => {
    const s = Number(f.step || 0);
    if (s >= 1 && s <= 8 && s > maxStep) maxStep = s;
  });
  return maxStep;
}

function getCircleHealth(circle: GasReviewerCircleItem): {
  status: CircleHealthStatus;
  label: string;
  badgeCls: string;
  stepsDone: number;
  progressPct: number;
} {
  const stepsDone = countUploadedSteps(circle.files);
  const progressPct = Math.round((stepsDone / 8) * 100);
  const latestDh = getLatestReviewByType(circle.reviews, 'DEPT_HEAD_APPROVAL');
  const latestFac = getLatestReviewByType(circle.reviews, 'FACILITATOR_REVIEW');

  if (latestDh?.decision === 'APPROVED' || stepsDone >= 8) {
    return {
      status: 'SELESAI',
      label: 'Selesai',
      badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
      stepsDone,
      progressPct
    };
  }

  if (
    latestDh?.decision === 'PERLU_REVISI' ||
    latestDh?.decision === 'REJECTED' ||
    latestFac?.decision === 'PERLU_REVISI'
  ) {
    return {
      status: 'PERLU_PERHATIAN',
      label: 'Perlu Perhatian',
      badgeCls: 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]',
      stepsDone,
      progressPct
    };
  }

  if (stepsDone === 0) {
    return {
      status: 'TERLAMBAT',
      label: 'Terlambat',
      badgeCls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]',
      stepsDone,
      progressPct
    };
  }

  return {
    status: 'ON_TRACK',
    label: 'On Track',
    badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
    stepsDone,
    progressPct
  };
}

function getDecisionStatusBadge(circle: GasReviewerCircleItem): { label: string; cls: string } {
  const latestDh = getLatestReviewByType(circle.reviews, 'DEPT_HEAD_APPROVAL');
  const latestFac = getLatestReviewByType(circle.reviews, 'FACILITATOR_REVIEW');

  if (latestDh?.decision === 'APPROVED') {
    return { label: 'Disetujui Dept Head', cls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]' };
  }
  if (latestDh?.decision === 'PERLU_REVISI' || latestDh?.decision === 'REJECTED') {
    return { label: 'Revisi (Dept Head)', cls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]' };
  }
  if (latestFac?.decision === 'LULUS_REVIEW') {
    return { label: 'Lulus Review Fasilitator', cls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]' };
  }
  if (latestFac?.decision === 'PERLU_REVISI') {
    return { label: 'Perlu Revisi', cls: 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]' };
  }
  return { label: 'Menunggu Review', cls: 'bg-[#F8F5FC] text-[#756B7D] border-[#E8E1EF]' };
}

function formatPctId(numerator: number, denominator: number): string {
  if (!denominator) return '0%';
  const raw = (numerator / denominator) * 100;
  const formatted = Number.isInteger(raw) ? String(raw) : raw.toFixed(1).replace('.', ',');
  return `${formatted}%`;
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

function formatReviewTime(iso?: string): string {
  if (!iso) return 'Baru saja';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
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
  const role: 'FACILITATOR' | 'DEPT_HEAD' =
    user.role === 'DEPT_HEAD' ? 'DEPT_HEAD' : 'FACILITATOR';
  const roleShortLabel = role === 'DEPT_HEAD' ? 'Dept Head' : 'Fasilitator';
  const roleTitle = role === 'DEPT_HEAD' ? 'Department Head' : 'Fasilitator';
  const displayName = user.circleName || user.username;
  const initials = getInitials(displayName);

  const [activeTab, setActiveTab] = useState<ReviewerTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [focusStepTarget, setFocusStepTarget] = useState<number | null>(null);
  const [activeFacStep, setActiveFacStep] = useState<number>(1);

  // Facilitator-only account modals (triggered from bottom-left profile dropdown)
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
    if (role !== 'FACILITATOR' || !profileMenuOpen) return;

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
  const [selectedPid, setSelectedPid] = useState<string | null>(null);
  const [detailPid, setDetailPid] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CircleHealthStatus>('ALL');
  const [sortBy, setSortBy] = useState<'progress_desc' | 'progress_asc' | 'name_asc' | 'id_asc'>('progress_desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 8;

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Per-step review/approval comment state (only used inside filled Risalah step cards)
  const [stepComments, setStepComments] = useState<Record<number, string>>({});
  const [stepCommentErrors, setStepCommentErrors] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittingStep, setSubmittingStep] = useState<number | null>(null);

  // Inline Drive preview modal & read-only Version History drawer
  const [previewFile, setPreviewFile] = useState<{
    fileId: string;
    fileName: string;
    viewUrl: string;
    step: number;
  } | null>(null);
  const [historyGroup, setHistoryGroup] = useState<DocumentTypeGroup | null>(null);

  const loadCircles = async () => {
    setLoading(true);
    setErrorMsg(null);
    const empId = user.leaderEmployeeId || user.username;
    const res = await gasGetReviewerCircles({ employeeId: empId, role });
    setLoading(false);

    if (!res.ok || !res.data) {
      setErrorMsg(res.error || 'Gagal memuat daftar Circle dari Google Sheets.');
      return;
    }

    setCircles(res.data.circles);
    if (res.data.circles.length > 0) {
      setSelectedPid(prev =>
        prev && res.data!.circles.some(c => c.participation.participationId === prev)
          ? prev
          : res.data!.circles[0].participation.participationId
      );
    } else {
      setSelectedPid(null);
    }
  };

  useEffect(() => {
    void loadCircles();
  }, [user.username, user.leaderEmployeeId, role]);

  // Live relative clock tick for Facilitator Overview "Update Terakhir"
  useEffect(() => {
    if (role !== 'FACILITATOR' || activeTab !== 'overview') return;
    setNowTick(Date.now());
    const timerId = window.setInterval(() => {
      setNowTick(Date.now());
    }, 30000);
    return () => window.clearInterval(timerId);
  }, [role, activeTab]);

  // Smooth scroll to target step when navigating from "Menunggu Review" CTA
  useEffect(() => {
    if (activeTab !== 'data-circle' || !detailPid || !focusStepTarget) return;
    if (role === 'FACILITATOR' && focusStepTarget >= 1 && focusStepTarget <= 8) {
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
  }, [activeTab, detailPid, focusStepTarget, role]);

  const selectedCircle = useMemo(
    () => circles.find(c => c.participation.participationId === selectedPid) || null,
    [circles, selectedPid]
  );

  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    circles.forEach(c => {
      const dept = String(c.participation.departemen || '').trim();
      if (dept) set.add(dept);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [circles]);

  const filteredCircles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = circles.filter(item => {
      const p = item.participation;
      if (departmentFilter !== 'ALL' && String(p.departemen || '').trim() !== departmentFilter) {
        return false;
      }
      if (statusFilter !== 'ALL') {
        const health = getCircleHealth(item);
        if (health.status !== statusFilter) return false;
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
        return getCircleHealth(b).progressPct - getCircleHealth(a).progressPct;
      }
      if (sortBy === 'progress_asc') {
        return getCircleHealth(a).progressPct - getCircleHealth(b).progressPct;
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
  }, [circles, searchQuery, departmentFilter, statusFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, departmentFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCircles.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCircles = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCircles.slice(start, start + PAGE_SIZE);
  }, [filteredCircles, safePage]);

  // Overview analytics computed from live circles
  const overviewStats = useMemo(() => {
    const total = circles.length;
    let selesai = 0;
    let onTrack = 0;
    let perluPerhatian = 0;
    let terlambat = 0;
    let totalPct = 0;

    circles.forEach(c => {
      const h = getCircleHealth(c);
      totalPct += h.progressPct;
      if (h.status === 'SELESAI') selesai += 1;
      else if (h.status === 'ON_TRACK') onTrack += 1;
      else if (h.status === 'PERLU_PERHATIAN') perluPerhatian += 1;
      else terlambat += 1;
    });

    const avgProgress = total > 0 ? Math.round(totalPct / total) : 0;
    const healthyCount = onTrack + selesai;

    return {
      total,
      selesai,
      onTrack,
      healthyCount,
      perluPerhatian,
      terlambat,
      avgProgress
    };
  }, [circles]);

  // Facilitator-only Overview model: aligns aggregate stats, status priority sorting (Terlambat -> Perlu Review -> On-Track -> Selesai),
  // real-time activity timestamp, and awaiting-review steps directly with actual Risalah 8-Step & Review & Feedback state
  const facilitatorOverviewData = useMemo(() => {
    type FacCircleCategory = 'TERLAMBAT' | 'PERLU_REVIEW' | 'ON_TRACK' | 'SELESAI';
    type FacOverviewItem = {
      circle: GasReviewerCircleItem;
      category: FacCircleCategory;
      priorityRank: number;
      stepsDone: number;
      progressPct: number;
      badgeLabel: string;
      badgeCls: string;
      latestActivityMs: number | null;
      awaitingSteps: number[];
    };
    type FacAwaitingStepItem = {
      participationId: string;
      circleName: string;
      step: number;
      stepTitle: string;
      priorityRank: number;
      uploadedAtMs: number | null;
    };

    if (role !== 'FACILITATOR') {
      return {
        stats: { total: 0, selesai: 0, onTrack: 0, perluReview: 0, terlambat: 0, avgProgress: 0 },
        items: [] as FacOverviewItem[],
        awaitingReviewItems: [] as FacAwaitingStepItem[]
      };
    }

    const PRIORITY_MAP: Record<FacCircleCategory, number> = {
      TERLAMBAT: 1,
      PERLU_REVIEW: 2,
      ON_TRACK: 3,
      SELESAI: 4
    };

    let selesai = 0;
    let onTrack = 0;
    let perluReview = 0;
    let terlambat = 0;
    let totalPct = 0;

    const awaitingReviewItems: FacAwaitingStepItem[] = [];

    const items: FacOverviewItem[] = circles.map(circle => {
      const normalizedRevs = normalizeGasReviews(circle.reviews);
      const workflow = evaluateFacilitatorEightStepWorkflow(circle.files, normalizedRevs);

      // Progress strictly reflects the count of Steps currently approved (Lulus Review)
      const stepsDone = workflow.approvedCount;
      const progressPct = workflow.approvedProgressPct;
      totalPct += progressPct;

      const awaitingSteps = workflow.awaitingReviewSteps;
      const awaitingStepUploadMs: Record<number, number | null> = {};
      awaitingSteps.forEach(stepNum => {
        const active = workflow.steps[stepNum - 1]?.activeVersion || null;
        awaitingStepUploadMs[stepNum] = active ? parseValidTimestampMs(active.uploadedAt) : null;
      });

      const latestDh = getLatestReviewByType(circle.reviews, 'DEPT_HEAD_APPROVAL');
      const isDeptHeadApproved = latestDh?.decision === 'APPROVED';

      let category: FacCircleCategory;
      let badgeLabel: string;
      let badgeCls: string;

      if (workflow.uploadedCount === 0) {
        category = 'TERLAMBAT';
        terlambat += 1;
        badgeLabel = 'Terlambat';
        badgeCls = 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]';
      } else if (awaitingSteps.length > 0) {
        category = 'PERLU_REVIEW';
        perluReview += 1;
        badgeLabel = 'Perlu Review';
        badgeCls = 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]';
      } else if (
        workflow.approvedCount >= 8 ||
        (isDeptHeadApproved && workflow.revisionSteps.length === 0)
      ) {
        category = 'SELESAI';
        selesai += 1;
        badgeLabel = 'Selesai';
        badgeCls = 'bg-[#E6F8EE] text-[#15803D] border-[#C6F0D8]';
      } else {
        category = 'ON_TRACK';
        onTrack += 1;
        badgeLabel = 'On-Track';
        badgeCls = 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]';
      }

      const priorityRank = PRIORITY_MAP[category];
      const latestActivityMs = getLatestCircleActivityMs(circle);

      awaitingSteps.forEach(stepNum => {
        awaitingReviewItems.push({
          participationId: circle.participation.participationId,
          circleName: circle.participation.circleNameSnapshot,
          step: stepNum,
          stepTitle: STEP_TITLES[stepNum] || `Step ${stepNum}`,
          priorityRank,
          uploadedAtMs: awaitingStepUploadMs[stepNum] ?? null
        });
      });

      return {
        circle,
        category,
        priorityRank,
        stepsDone,
        progressPct,
        badgeLabel,
        badgeCls,
        latestActivityMs,
        awaitingSteps
      };
    });

    // Dynamic sorting: Terlambat (1) -> Perlu Review (2) -> On-Track (3) -> Selesai (4)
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

    awaitingReviewItems.sort((a, b) => {
      if (a.step !== b.step) return a.step - b.step;
      return a.circleName.localeCompare(b.circleName);
    });

    const total = circles.length;
    const avgProgress = total > 0 ? Math.round(totalPct / total) : 0;

    return {
      stats: {
        total,
        selesai,
        onTrack,
        perluReview,
        terlambat,
        avgProgress
      },
      items,
      awaitingReviewItems
    };
  }, [circles, role]);

  // Recent reviews across all circles (sorted newest first)
  const recentReviews = useMemo(() => {
    const items: Array<{
      record: GasReviewRecord;
      circleName: string;
      participationId: string;
    }> = [];

    circles.forEach(c => {
      c.reviews.forEach(r => {
        items.push({
          record: r,
          circleName: c.participation.circleNameSnapshot,
          participationId: c.participation.participationId
        });
      });
    });

    items.sort((a, b) => {
      const ta = a.record.timestamp ? new Date(a.record.timestamp).getTime() : 0;
      const tb = b.record.timestamp ? new Date(b.record.timestamp).getTime() : 0;
      return tb - ta;
    });

    return items.slice(0, 3);
  }, [circles]);

  // Dynamic Coaching / Review Agenda derived from real circles
  const agendaItems = useMemo(() => {
    const list: Array<{
      participationId: string;
      badgeTop: string;
      badgeBottom: string;
      title: string;
      circleName: string;
      detail: string;
      priority: number;
    }> = [];

    circles.forEach(c => {
      const health = getCircleHealth(c);
      const highestStep = getHighestUploadedStep(c.files);
      const nextStep = Math.min(8, Math.max(1, highestStep + 1));

      if (health.status === 'PERLU_PERHATIAN') {
        list.push({
          participationId: c.participation.participationId,
          badgeTop: 'REV',
          badgeBottom: `S${Math.max(1, highestStep)}`,
          title: `Follow-up Revisi — Step ${Math.max(1, highestStep)}`,
          circleName: c.participation.circleNameSnapshot,
          detail: c.participation.departemen || 'Perlu arahan ulang',
          priority: 1
        });
      } else if (health.status === 'TERLAMBAT') {
        list.push({
          participationId: c.participation.participationId,
          badgeTop: 'S1',
          badgeBottom: 'NEW',
          title: 'Coaching Awal — Menentukan Tema',
          circleName: c.participation.circleNameSnapshot,
          detail: 'Belum ada risalah diunggah',
          priority: 2
        });
      } else if (health.status === 'ON_TRACK') {
        list.push({
          participationId: c.participation.participationId,
          badgeTop: `S${highestStep}`,
          badgeBottom: 'REV',
          title: `Review Step ${highestStep} — ${STEP_TITLES[highestStep] || 'Risalah'}`,
          circleName: c.participation.circleNameSnapshot,
          detail: `Lanjut ke Step ${nextStep}`,
          priority: 3
        });
      } else {
        list.push({
          participationId: c.participation.participationId,
          badgeTop: 'S8',
          badgeBottom: 'OK',
          title: 'Review Final — Verifikasi Hasil',
          circleName: c.participation.circleNameSnapshot,
          detail: `${health.stepsDone}/8 Step lengkap`,
          priority: 4
        });
      }
    });

    return list.sort((a, b) => a.priority - b.priority).slice(0, 3);
  }, [circles]);

  const openCircleDetail = (pid: string, focusStep?: number) => {
    setSelectedPid(pid);
    setDetailPid(pid);
    setActiveFacStep(focusStep && focusStep >= 1 && focusStep <= 8 ? focusStep : 1);
    setFocusStepTarget(focusStep ?? null);
    setActiveTab('data-circle');
    if (!focusStep) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openDataCircleDirectory = () => {
    setDetailPid(null);
    setActiveTab('data-circle');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDecision = async (
    decision: 'LULUS_REVIEW' | 'PERLU_REVISI' | 'APPROVED',
    stepNum: number
  ) => {
    if (!selectedCircle || submitting) return;

    const normalizedRevs = normalizeGasReviews(selectedCircle.reviews);
    const facWorkflow =
      role === 'FACILITATOR'
        ? evaluateFacilitatorEightStepWorkflow(selectedCircle.files, normalizedRevs)
        : null;
    const facStepEntry = facWorkflow ? facWorkflow.steps[stepNum - 1] : null;
    const stepGroups = facStepEntry
      ? facStepEntry.docGroups
      : buildStepDocumentGroups(stepNum, selectedCircle.files, normalizedRevs);
    const activeVersion = stepGroups[0]?.activeVersion || null;
    const activeVersionTag = activeVersion?.versionTag;

    let cascadedStepNumbers: number[] = [];

    // Facilitator QCC workflow:
    // - PERLU_REVISI is always enabled on any uploaded Step 1..8 (even if already LULUS_REVIEW)
    //   and automatically returns subsequent approved Steps (stepNum+1..8) to MENUNGGU_REVIEW.
    // - LULUS_REVIEW remains strictly sequential from Step 1 -> Step 8.
    if (role === 'FACILITATOR' && facWorkflow && facStepEntry) {
      if (!activeVersion) {
        setNotice(`Dokumen untuk Step ${stepNum} belum diunggah.`);
        return;
      }
      if (decision === 'LULUS_REVIEW') {
        if (facStepEntry.facState.status === 'LULUS_REVIEW') {
          setNotice(
            `Step ${stepNum} (${activeVersion.versionTag}) sudah berstatus Lulus Review untuk versi ini.`
          );
          return;
        }
        if (!facStepEntry.seqGate.isPriorSequenceApproved) {
          setNotice(
            facStepEntry.seqGate.lockReason ||
              `Persetujuan Lulus Review harus dilakukan secara berurutan. Step ${facStepEntry.seqGate.firstBlockingStep} belum dinyatakan Lulus Review.`
          );
          return;
        }
      } else if (decision === 'PERLU_REVISI') {
        cascadedStepNumbers = facWorkflow.steps
          .filter(s => s.step > stepNum && s.facState.status === 'LULUS_REVIEW')
          .map(s => s.step);
      }
    }

    const note = String(stepComments[stepNum] || '').trim();
    if (decision === 'PERLU_REVISI' && !note) {
      const msg = `Harap isi catatan revisi pada Step ${stepNum} agar Circle mengetahui bagian yang perlu diperbaiki.`;
      setStepCommentErrors(prev => ({
        ...prev,
        [stepNum]: 'Catatan feedback wajib diisi saat memilih Perlu Revisi.'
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
      comment:
        note ||
        (decision === 'APPROVED'
          ? `Step ${stepNum} disetujui oleh Department Head.`
          : `Step ${stepNum} lulus review Fasilitator.`),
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
    setCircles(prev =>
      prev.map(c => {
        if (c.participation.participationId !== selectedCircle.participation.participationId) {
          return c;
        }
        const existingIds = new Set(c.reviews.map(r => r.recordId));
        const uniqueNew = incomingRecords.filter(r => !existingIds.has(r.recordId));
        return { ...c, reviews: [...c.reviews, ...uniqueNew] };
      })
    );
    setStepComments(prev => ({ ...prev, [stepNum]: '' }));
    if (role === 'FACILITATOR' && decision === 'LULUS_REVIEW') {
      setNotice(
        `Step ${stepNum}${activeVersionTag ? ` (${activeVersionTag})` : ''} untuk ${selectedCircle.participation.circleNameSnapshot} telah berstatus Lulus Review.`
      );
    } else if (role === 'FACILITATOR' && decision === 'PERLU_REVISI') {
      setNotice(
        cascadedStepNumbers.length > 0
          ? `Step ${stepNum}${activeVersionTag ? ` (${activeVersionTag})` : ''} untuk ${selectedCircle.participation.circleNameSnapshot} diubah menjadi Perlu Revisi. Status Step ${cascadedStepNumbers.join(', ')} otomatis dikembalikan menjadi Menunggu Review.`
          : `Step ${stepNum}${activeVersionTag ? ` (${activeVersionTag})` : ''} untuk ${selectedCircle.participation.circleNameSnapshot} ditandai Perlu Revisi.`
      );
    } else {
      setNotice(
        `Keputusan "${decision}" untuk ${selectedCircle.participation.circleNameSnapshot} (${stepLabel}) berhasil disimpan ke Google Sheets.`
      );
    }
  };

  // Donut chart geometry
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutDashOffset =
    donutCircumference - (overviewStats.avgProgress / 100) * donutCircumference;

  const renderSidebarContent = (isMobile = false) => (
    <div className="relative flex flex-col h-full bg-[#4B1C75] text-white overflow-hidden select-none">
      {/* Top Brand */}
      <div className="px-5 pt-6 pb-5 flex items-center justify-between">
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
            className="p-1.5 rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* User Profile Block (Department Head only — Facilitator profile moved to bottom-left) */}
      {role !== 'FACILITATOR' && (
        <div className="px-4 pb-5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen(prev => !prev)}
              className="w-full flex items-center gap-3 rounded-xl px-2.5 py-2.5 hover:bg-white/10 transition-colors text-left"
            >
              <div className="h-10 w-10 rounded-full bg-white/15 border border-white/25 flex items-center justify-center text-sm font-bold text-white shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-white truncate">{displayName}</div>
                <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white/95 mt-0.5">
                  {roleShortLabel}
                </span>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-white/70 shrink-0 transition-transform ${
                  profileMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {profileMenuOpen && (
              <div className="mt-1.5 rounded-xl bg-[#32114E] border border-white/15 p-1.5 shadow-xl space-y-1">
                <div className="px-2.5 py-1.5 text-[11px] text-white/65 font-mono border-b border-white/10">
                  NIP: {user.username}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onGoToPublic();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-white/90 hover:bg-white/10"
                >
                  <Globe className="h-3.5 w-3.5 text-[#DDC9EB]" />
                  <span>Kembali ke Website</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="px-3 space-y-1.5 relative z-10">
        <button
          type="button"
          onClick={() => {
            setActiveTab('overview');
            setProfileMenuOpen(false);
            setMobileMenuOpen(false);
          }}
          className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'overview'
              ? 'bg-[#F1EAF8] text-[#32114E] font-bold'
              : 'text-white hover:bg-[#3D155F]'
          }`}
        >
          <Home className="h-[18px] w-[18px] shrink-0" />
          <span>Overview</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setProfileMenuOpen(false);
            openDataCircleDirectory();
          }}
          className={`w-full flex items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'data-circle'
              ? 'bg-[#F1EAF8] text-[#32114E] font-bold'
              : 'text-white hover:bg-[#3D155F]'
          }`}
        >
          <span className="flex items-center gap-3">
            <Layers className="h-[18px] w-[18px] shrink-0" />
            <span>Data Circle</span>
          </span>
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
        </button>
      </nav>

      {/* Spacer + Restrained Primary Geometric Accent & Tagline */}
      <div
        className={`mt-auto relative px-5 ${
          role === 'FACILITATOR' ? 'pt-16 pb-4' : 'pt-24 pb-6'
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 240 180"
          className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-44 opacity-65"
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

        {role !== 'FACILITATOR' && (
          <div className="relative z-10 text-[13px] leading-snug font-medium text-white/85">
            Driving improvement,
            <br />
            creating impact.
          </div>
        )}
      </div>

      {/* Facilitator Bottom-Left User Profile Footer + Upward White Dropdown */}
      {role === 'FACILITATOR' && (
        <div
          data-facilitator-profile-menu="true"
          className="relative z-20 border-t border-white/12 px-3.5 py-3"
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
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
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
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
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
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#241B2B] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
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
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#DC4C5A] hover:bg-[#FDECEF] transition-colors"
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
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F5FC] text-[#241B2B]">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:block w-[236px] shrink-0 sticky top-0 h-screen z-30 shadow-lg shadow-[#4B1C75]/15">
        {renderSidebarContent(false)}
      </aside>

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
          <div className="relative w-[264px] max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-[68px] bg-white/95 backdrop-blur-xs border-b border-[#E8E1EF] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] text-[#4B1C75] hover:bg-[#F8F5FC]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="h-10 w-10 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
              {activeTab === 'overview' ? (
                <LayoutGrid className="h-5 w-5" />
              ) : (
                <Layers className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#241B2B] leading-tight truncate">
                {activeTab === 'overview'
                  ? `Overview ${roleTitle}`
                  : detailPid && selectedCircle
                  ? `Data Circle · ${selectedCircle.participation.circleNameSnapshot}`
                  : 'Data Circle'}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#756B7D] truncate">
                {activeTab === 'overview'
                  ? role === 'DEPT_HEAD'
                    ? 'Monitoring dan approval Circle departemen ADR Innovation Convention 2027'
                    : 'Monitoring dan pendampingan Circle ADR Innovation Convention 2027'
                  : role === 'DEPT_HEAD'
                  ? 'Daftar Circle departemen dan akses approval workspace'
                  : 'Daftar Circle pendampingan dan akses workspace'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadCircles()}
              disabled={loading}
              title="Refresh data dari Google Sheets"
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-full border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F8F5FC] text-[#4B1C75] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={onGoToPublic}
              title="Kembali ke Website AICON 2027"
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-full border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F8F5FC] text-[#4B1C75] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              <Globe className="h-4 w-4" />
              <span className="hidden md:inline">Website</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar"
              className="h-9 px-3 rounded-full border border-[#FECDD3] bg-[#FDECEF] hover:bg-[#FCE1E6] text-[#BE123C] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Global Notice */}
        {notice && (
          <div className="bg-[#F1EAF8] border-b border-[#DDC9EB] px-4 sm:px-6 lg:px-8 py-2.5 text-xs text-[#4B1C75]">
            <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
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
            title={
              role === 'DEPT_HEAD'
                ? 'Memuat Dashboard Department Head...'
                : 'Memuat Dashboard Pendampingan...'
            }
            subtitle="Mengambil data Circle dan progres Risalah 8-Step dari Google Sheets"
          />
        )}

        {/* Main Workspace Container */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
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
          ) : activeTab === 'overview' && role === 'FACILITATOR' ? (
            /* ======================== TAB 1: FACILITATOR OVERVIEW (RELAYOUT) ======================== */
            <div className="space-y-5">
              {/* A. Welcome Banner */}
              <section className="relative rounded-2xl overflow-hidden shadow-md shadow-[#4B1C75]/15 min-h-[168px] sm:min-h-[192px] flex items-center bg-[#4B1C75]">
                <img
                  src="/assets/hero-aicon-2027-desktop.jpg"
                  alt="ADR Innovation Convention 2027 Team"
                  className="absolute inset-0 w-full h-full object-cover object-right-top"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(108deg, #3D155F 0%, #4B1C75 44%, rgba(75, 28, 117, 0.90) 56%, rgba(75, 28, 117, 0.32) 70%, rgba(75, 28, 117, 0.0) 84%)'
                  }}
                />
                <div className="relative z-10 px-6 sm:px-8 py-6 sm:py-7 max-w-xl space-y-2">
                  <div className="inline-flex items-center gap-2.5 text-[11px] font-bold tracking-[0.16em] text-white/85 uppercase">
                    <span className="h-[2px] w-6 bg-white/80 rounded-full" />
                    <span>ADR INNOVATION CONVENTION 2027</span>
                  </div>
                  <h2 className="text-2xl sm:text-[32px] font-extrabold text-white tracking-tight leading-tight">
                    Dashboard Fasilitator
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-md">
                    Monitor progres, lakukan review, dan berikan pendampingan untuk memastikan
                    setiap Circle mencapai hasil terbaik.
                  </p>
                </div>
              </section>

              {/* B. Four Summary Cards (No percentages) */}
              <section
                aria-label="Ringkasan Statistik Circle Pendampingan"
                className="grid grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4"
              >
                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
                    <Users className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      Total Circle Pendampingan
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] mt-0.5 leading-none tabular-nums">
                      {facilitatorOverviewData.stats.total}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      On-Track
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] mt-0.5 leading-none tabular-nums">
                      {facilitatorOverviewData.stats.onTrack}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#FEF5E7] text-[#D9820B] flex items-center justify-center shrink-0">
                    <Clock className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      Perlu Review
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] mt-0.5 leading-none tabular-nums">
                      {facilitatorOverviewData.stats.perluReview}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center shrink-0">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      Terlambat
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] mt-0.5 leading-none tabular-nums">
                      {facilitatorOverviewData.stats.terlambat}
                    </div>
                  </div>
                </div>
              </section>

              {/* Main 2-Column Content Grid */}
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
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.85fr)] gap-5 items-start">
                  {/* LEFT COLUMN: Daftar Circle Pendampingan Table */}
                  <section
                    aria-labelledby="facilitator-circle-list-heading"
                    className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden min-w-0"
                  >
                    <div className="px-5 py-4 flex items-center justify-between gap-3 border-b border-[#E8E1EF]">
                      <div className="flex items-center gap-2.5">
                        <Users className="h-5 w-5 text-[#4B1C75]" />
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
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Lihat Semua</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                            <th className="py-3 pl-5 pr-2 w-12">No.</th>
                            <th className="py-3 px-3">Nama Circle</th>
                            <th className="py-3 px-3">Departemen</th>
                            <th className="py-3 px-3 min-w-[155px]">Progres 8-Step</th>
                            <th className="py-3 px-3 text-center">Status</th>
                            <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1"
                                title="Menampilkan waktu aktivitas unggah risalah atau review terakhir dari database"
                              >
                                <span>Update Terakhir</span>
                                <Info className="h-3.5 w-3.5 text-[#4B1C75]/75" />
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
                                progressPct,
                                badgeLabel,
                                badgeCls,
                                latestActivityMs
                              },
                              idx
                            ) => {
                              const relativeTime = formatRelativeActivityTime(
                                latestActivityMs,
                                nowTick
                              );
                              const exactTimeTooltip = latestActivityMs
                                ? formatDateTimeId(new Date(latestActivityMs).toISOString())
                                : 'Belum ada aktivitas tercatat';

                              return (
                                <tr
                                  key={circle.participation.participationId}
                                  onClick={() =>
                                    openCircleDetail(circle.participation.participationId)
                                  }
                                  className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group"
                                >
                                  <td className="py-3.5 pl-5 pr-2 font-semibold text-[#756B7D] tabular-nums">
                                    {idx + 1}
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="font-bold text-[#241B2B] group-hover:text-[#32114E] transition-colors">
                                      {circle.participation.circleNameSnapshot}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#756B7D]">
                                      {circle.participation.circleId}
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3 text-[#756B7D] font-medium whitespace-nowrap">
                                    {circle.participation.departemen || '-'}
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="flex items-center gap-3">
                                      <div className="flex-1 h-2.5 rounded-full bg-[#E8E1EF] overflow-hidden min-w-[82px]">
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
                                      <span className="w-9 text-right font-bold text-[#241B2B] tabular-nums shrink-0">
                                        {progressPct}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3 text-center">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${badgeCls}`}
                                    >
                                      {category === 'SELESAI' && <Check className="h-3 w-3" />}
                                      {category === 'ON_TRACK' && (
                                        <CheckCircle2 className="h-3 w-3" />
                                      )}
                                      {category === 'PERLU_REVIEW' && (
                                        <Clock className="h-3 w-3" />
                                      )}
                                      {category === 'TERLAMBAT' && (
                                        <AlertTriangle className="h-3 w-3" />
                                      )}
                                      <span>{badgeLabel}</span>
                                    </span>
                                  </td>
                                  <td
                                    className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap"
                                    title={exactTimeTooltip}
                                  >
                                    <span className="inline-flex items-center justify-end gap-1.5 text-[11.5px] font-medium text-[#756B7D] tabular-nums">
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

                  {/* RIGHT COLUMN: Menunggu Review + Progres Keseluruhan */}
                  <div className="space-y-5 min-w-0">
                    {/* Menunggu Review Card */}
                    <section
                      aria-labelledby="facilitator-awaiting-review-heading"
                      className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="h-5 w-5 text-[#4B1C75] shrink-0" />
                          <h3
                            id="facilitator-awaiting-review-heading"
                            className="text-[15px] font-extrabold text-[#241B2B] truncate"
                          >
                            Menunggu Review
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const firstItem = facilitatorOverviewData.awaitingReviewItems[0];
                            if (firstItem) {
                              openCircleDetail(firstItem.participationId, firstItem.step);
                            } else {
                              openDataCircleDirectory();
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F8F5FC] px-3 py-1 text-[11px] font-bold text-[#4B1C75] transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>Lihat di Review &amp; Feedback</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>

                      {facilitatorOverviewData.awaitingReviewItems.length === 0 ? (
                        <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-4 flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                            <CheckCircle2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#241B2B]">
                              Semua Step telah direview
                            </div>
                            <p className="text-[11px] text-[#756B7D] mt-0.5">
                              Belum ada unggahan Step baru yang menunggu review Facilitator.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
                              <AlertCircle className="h-4 w-4 shrink-0" />
                              <span>Step yang perlu direview</span>
                            </div>
                            <span className="text-[11px] font-bold text-[#B45309] tabular-nums">
                              {facilitatorOverviewData.awaitingReviewItems.length} Step
                            </span>
                          </div>

                          <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                            {facilitatorOverviewData.awaitingReviewItems.map(item => (
                              <button
                                key={`${item.participationId}-step-${item.step}`}
                                type="button"
                                onClick={() =>
                                  openCircleDetail(item.participationId, item.step)
                                }
                                className="w-full text-left rounded-xl border border-[#E8E1EF] bg-white hover:border-[#8B3FC7] hover:bg-[#F8F5FD] px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors group"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="inline-flex items-center rounded-md bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 text-[11px] font-bold shrink-0 tabular-nums">
                                    Step {item.step}
                                  </span>
                                  <span className="text-xs font-semibold text-[#241B2B] truncate">
                                    <strong className="font-bold group-hover:text-[#32114E] transition-colors">
                                      {item.circleName}
                                    </strong>
                                    <span className="text-[#756B7D]"> — {item.stepTitle}</span>
                                  </span>
                                </div>
                                <ChevronRight className="h-4 w-4 text-[#756B7D] group-hover:text-[#32114E] shrink-0 transition-colors" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Progres Keseluruhan Donut Card */}
                    <section
                      aria-labelledby="facilitator-overall-progress-heading"
                      className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4"
                    >
                      <div className="flex items-center gap-2.5">
                        <Clock className="h-5 w-5 text-[#4B1C75]" />
                        <h3
                          id="facilitator-overall-progress-heading"
                          className="text-[15px] font-extrabold text-[#241B2B]"
                        >
                          Progres Keseluruhan
                        </h3>
                      </div>

                      <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
                        {/* SVG Donut */}
                        <div className="relative h-32 w-32 shrink-0 mx-auto sm:mx-0">
                          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                            <circle
                              cx="60"
                              cy="60"
                              r={donutRadius}
                              fill="none"
                              stroke="#E8E1EF"
                              strokeWidth="14"
                            />
                            <circle
                              cx="60"
                              cy="60"
                              r={donutRadius}
                              fill="none"
                              stroke="#8B3FC7"
                              strokeWidth="14"
                              strokeLinecap="round"
                              strokeDasharray={donutCircumference}
                              strokeDashoffset={
                                donutCircumference -
                                (facilitatorOverviewData.stats.avgProgress / 100) *
                                  donutCircumference
                              }
                              className="transition-all duration-700"
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="text-2xl font-extrabold text-[#241B2B] leading-none tabular-nums">
                              {facilitatorOverviewData.stats.avgProgress}%
                            </span>
                            <span className="text-[10px] font-semibold text-[#756B7D] mt-1 leading-tight">
                              Rata-rata
                              <br />
                              Progres
                            </span>
                          </div>
                        </div>

                        {/* Legend */}
                        <div className="flex-1 min-w-[148px] space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#8B3FC7]" />
                              <span>Selesai</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(
                                facilitatorOverviewData.stats.selesai,
                                facilitatorOverviewData.stats.total
                              )}{' '}
                              ({facilitatorOverviewData.stats.selesai})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#16A36A]" />
                              <span>On-Track</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(
                                facilitatorOverviewData.stats.onTrack,
                                facilitatorOverviewData.stats.total
                              )}{' '}
                              ({facilitatorOverviewData.stats.onTrack})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#E6A323]" />
                              <span>Perlu Review</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(
                                facilitatorOverviewData.stats.perluReview,
                                facilitatorOverviewData.stats.total
                              )}{' '}
                              ({facilitatorOverviewData.stats.perluReview})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#DC4C5A]" />
                              <span>Terlambat</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(
                                facilitatorOverviewData.stats.terlambat,
                                facilitatorOverviewData.stats.total
                              )}{' '}
                              ({facilitatorOverviewData.stats.terlambat})
                            </span>
                          </div>
                        </div>
                      </div>
                    </section>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'overview' ? (
            /* ======================== TAB 1: OVERVIEW (DEPT HEAD — UNCHANGED) ======================== */
            <div className="space-y-5">
              {/* Hero Banner */}
              <section className="relative rounded-2xl overflow-hidden shadow-md shadow-[#4B1C75]/15 min-h-[168px] sm:min-h-[192px] flex items-center bg-[#4B1C75]">
                <img
                  src="/assets/hero-aicon-2027-desktop.jpg"
                  alt="ADR Innovation Convention 2027 Team"
                  className="absolute inset-0 w-full h-full object-cover object-right-top"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(108deg, #3D155F 0%, #4B1C75 44%, rgba(75, 28, 117, 0.90) 56%, rgba(75, 28, 117, 0.32) 70%, rgba(75, 28, 117, 0.0) 84%)'
                  }}
                />
                <div className="relative z-10 px-6 sm:px-8 py-6 sm:py-7 max-w-xl space-y-2">
                  <div className="inline-flex items-center gap-2.5 text-[11px] font-bold tracking-[0.16em] text-white/85 uppercase">
                    <span className="h-[2px] w-6 bg-white/80 rounded-full" />
                    <span>ADR INNOVATION CONVENTION 2027</span>
                  </div>
                  <h2 className="text-2xl sm:text-[32px] font-extrabold text-white tracking-tight leading-tight">
                    Dashboard {roleTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-md">
                    {role === 'DEPT_HEAD'
                      ? 'Monitor progres, tinjau risalah 8-Step, dan berikan approval untuk memastikan setiap Circle di departemen Anda mencapai hasil terbaik.'
                      : 'Monitor progres, lakukan review, dan berikan pendampingan untuk memastikan setiap Circle mencapai hasil terbaik.'}
                  </p>
                </div>
              </section>

              {/* 4 KPI Stat Cards */}
              <section className="grid grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
                {/* KPI 1: Total Circle */}
                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
                    <Users className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      {role === 'DEPT_HEAD'
                        ? 'Total Circle Departemen'
                        : 'Total Circle Pendampingan'}
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] mt-0.5 leading-none">
                      {overviewStats.total}
                    </div>
                  </div>
                </div>

                {/* KPI 2: Circle On Track */}
                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      Circle On Track
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] leading-none">
                        {overviewStats.healthyCount}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-[#E8F8F0] text-[#15803D] px-2 py-0.5 text-[11px] font-bold">
                        {formatPctId(overviewStats.healthyCount, overviewStats.total)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* KPI 3: Perlu Perhatian */}
                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#FEF5E7] text-[#D9820B] flex items-center justify-center shrink-0">
                    <Clock className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      Perlu Perhatian
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] leading-none">
                        {overviewStats.perluPerhatian}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-[#FEF5E7] text-[#B45309] px-2 py-0.5 text-[11px] font-bold">
                        {formatPctId(overviewStats.perluPerhatian, overviewStats.total)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* KPI 4: Terlambat */}
                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center shrink-0">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#756B7D] leading-snug">
                      Terlambat
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#241B2B] leading-none">
                        {overviewStats.terlambat}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-[#FDECEF] text-[#BE123C] px-2 py-0.5 text-[11px] font-bold">
                        {formatPctId(overviewStats.terlambat, overviewStats.total)}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Empty State if no circles assigned */}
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
                /* Main 2-Column Content Grid */
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(310px,0.75fr)] gap-5 items-start">
                  {/* LEFT COLUMN: Daftar Circle Pendampingan + Review Terbaru */}
                  <div className="space-y-5 min-w-0">
                    {/* Daftar Circle Pendampingan Table */}
                    <section className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden">
                      <div className="px-5 py-4 flex items-center justify-between gap-3 border-b border-[#E8E1EF]">
                        <div className="flex items-center gap-2.5">
                          <Users className="h-5 w-5 text-[#4B1C75]" />
                          <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                            {role === 'DEPT_HEAD'
                              ? 'Daftar Circle Departemen'
                              : 'Daftar Circle Pendampingan'}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={openDataCircleDirectory}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors"
                        >
                          <span>Lihat Semua</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                              <th className="py-3 pl-5 pr-2 w-12">No.</th>
                              <th className="py-3 px-3">Nama Circle</th>
                              <th className="py-3 px-3">Departemen</th>
                              <th className="py-3 px-3 min-w-[165px]">Progres 8-Step</th>
                              <th className="py-3 pl-3 pr-5 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E1EF] text-xs">
                            {circles.map((item, idx) => {
                              const health = getCircleHealth(item);
                              return (
                                <tr
                                  key={item.participation.participationId}
                                  onClick={() => openCircleDetail(item.participation.participationId)}
                                  className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group"
                                >
                                  <td className="py-3.5 pl-5 pr-2 font-semibold text-[#756B7D]">
                                    {idx + 1}
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="font-bold text-[#241B2B] group-hover:text-[#32114E] transition-colors">
                                      {item.participation.circleNameSnapshot}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#756B7D]">
                                      {item.participation.circleId}
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3 text-[#756B7D] font-medium">
                                    {item.participation.departemen || '-'}
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="flex items-center gap-3">
                                      <div className="flex-1 h-2.5 rounded-full bg-[#E8E1EF] overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-[#8B3FC7] transition-all duration-500"
                                          style={{
                                            width: `${Math.max(health.progressPct, health.progressPct > 0 ? 6 : 0)}%`
                                          }}
                                        />
                                      </div>
                                      <span className="w-9 text-right font-bold text-[#241B2B] tabular-nums">
                                        {health.progressPct}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3.5 pl-3 pr-5 text-right">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${health.badgeCls}`}
                                    >
                                      {health.status === 'SELESAI' && <Check className="h-3 w-3" />}
                                      {health.status === 'ON_TRACK' && (
                                        <CheckCircle2 className="h-3 w-3" />
                                      )}
                                      {health.status === 'PERLU_PERHATIAN' && (
                                        <Clock className="h-3 w-3" />
                                      )}
                                      {health.status === 'TERLAMBAT' && (
                                        <AlertTriangle className="h-3 w-3" />
                                      )}
                                      <span>{health.label}</span>
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    {/* Review Terbaru Card */}
                    <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <ClipboardCheck className="h-5 w-5 text-[#4B1C75]" />
                          <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                            Review Terbaru
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={openDataCircleDirectory}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#4B1C75] hover:text-[#32114E]"
                        >
                          <span>Lihat Semua</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {recentReviews.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#E8E1EF] bg-[#F8F5FD] p-5 text-center text-xs text-[#756B7D]">
                          Belum ada riwayat review. Klik salah satu Circle di atas untuk mulai
                          melakukan review Risalah 8-Step.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {recentReviews.map(({ record, circleName, participationId }) => {
                            const isPositive =
                              record.decision === 'APPROVED' || record.decision === 'LULUS_REVIEW';
                            return (
                              <button
                                key={record.recordId}
                                type="button"
                                onClick={() => openCircleDetail(participationId)}
                                className="text-left rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] hover:border-[#8B3FC7] hover:bg-[#F8F5FC] p-3.5 transition-all flex items-start gap-2.5 group"
                              >
                                <div
                                  className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                    isPositive
                                      ? 'bg-[#E8F8F0] text-[#16A36A]'
                                      : 'bg-[#FEF5E7] text-[#D9820B]'
                                  }`}
                                >
                                  {isPositive ? (
                                    <CheckCircle2 className="h-4 w-4" />
                                  ) : (
                                    <Clock className="h-4 w-4" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-extrabold text-[#241B2B] truncate group-hover:text-[#32114E]">
                                    {circleName}
                                  </div>
                                  <div className="text-[11px] font-medium text-[#4B1C75] truncate mt-0.5">
                                    {record.versionId || 'Risalah 8-Step'}
                                  </div>
                                  <div className="text-[10px] text-[#756B7D] mt-1">
                                    {formatReviewTime(record.timestamp)}
                                  </div>
                                </div>
                                <ChevronRight className="h-4 w-4 text-[#756B7D] group-hover:text-[#32114E] shrink-0 self-center" />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>

                  {/* RIGHT COLUMN: Progres Keseluruhan Donut + Agenda Pendampingan */}
                  <div className="space-y-5 min-w-0">
                    {/* Progres Keseluruhan */}
                    <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
                      <div className="flex items-center gap-2.5">
                        <Clock className="h-5 w-5 text-[#4B1C75]" />
                        <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                          Progres Keseluruhan
                        </h3>
                      </div>

                      <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
                        {/* SVG Donut */}
                        <div className="relative h-32 w-32 shrink-0 mx-auto sm:mx-0">
                          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                            <circle
                              cx="60"
                              cy="60"
                              r={donutRadius}
                              fill="none"
                              stroke="#E8E1EF"
                              strokeWidth="14"
                            />
                            <circle
                              cx="60"
                              cy="60"
                              r={donutRadius}
                              fill="none"
                              stroke="#8B3FC7"
                              strokeWidth="14"
                              strokeLinecap="round"
                              strokeDasharray={donutCircumference}
                              strokeDashoffset={donutDashOffset}
                              className="transition-all duration-700"
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="text-2xl font-extrabold text-[#241B2B] leading-none">
                              {overviewStats.avgProgress}%
                            </span>
                            <span className="text-[10px] font-semibold text-[#756B7D] mt-1 leading-tight">
                              Rata-rata
                              <br />
                              Progres
                            </span>
                          </div>
                        </div>

                        {/* Legend */}
                        <div className="flex-1 min-w-[148px] space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#8B3FC7]" />
                              <span>Selesai</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(overviewStats.selesai, overviewStats.total)} ({overviewStats.selesai})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#16A36A]" />
                              <span>On Track</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(overviewStats.onTrack, overviewStats.total)} ({overviewStats.onTrack})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#E6A323]" />
                              <span>Perlu Perhatian</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(overviewStats.perluPerhatian, overviewStats.total)} (
                              {overviewStats.perluPerhatian})
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-semibold text-[#756B7D]">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#DC4C5A]" />
                              <span>Terlambat</span>
                            </span>
                            <span className="font-bold text-[#241B2B] tabular-nums">
                              {formatPctId(overviewStats.terlambat, overviewStats.total)} (
                              {overviewStats.terlambat})
                            </span>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Agenda Pendampingan */}
                    <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Calendar className="h-5 w-5 text-[#4B1C75]" />
                          <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                            {role === 'DEPT_HEAD' ? 'Agenda Approval' : 'Agenda Pendampingan'}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={openDataCircleDirectory}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#4B1C75] hover:text-[#32114E]"
                        >
                          <span>Lihat Semua</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {agendaItems.map(item => (
                          <button
                            key={item.participationId}
                            type="button"
                            onClick={() => openCircleDetail(item.participationId)}
                            className="w-full text-left rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] hover:border-[#8B3FC7] hover:bg-[#F8F5FC] p-3 flex items-center gap-3 transition-all group"
                          >
                            <div className="h-12 w-12 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex flex-col items-center justify-center shrink-0">
                              <span className="text-xs font-extrabold leading-none">
                                {item.badgeTop}
                              </span>
                              <span className="text-[10px] font-semibold text-[#4B1C75] mt-0.5">
                                {item.badgeBottom}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-extrabold text-[#241B2B] truncate group-hover:text-[#32114E]">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[#756B7D] truncate mt-0.5">
                                {item.circleName} · {item.detail}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ======================== TAB 2: DATA CIRCLE (DIRECTORY + REVIEW WORKSPACE) ======================== */
            <div className="space-y-5">
              {!detailPid ? (
                <>
                  {/* Hero Banner — Data Circle Pendampingan */}
                  <section className="relative rounded-2xl overflow-hidden shadow-md shadow-[#1B092C]/15 min-h-[168px] sm:min-h-[188px] flex items-center bg-[#4B1C75]">
                    <img
                      src="/assets/hero-aicon-2027-desktop.jpg"
                      alt="Data Circle Pendampingan AICON 2027"
                      className="absolute inset-0 w-full h-full object-cover object-right-top"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(108deg, #3D155F 0%, #4B1C75 44%, rgba(75, 28, 117, 0.90) 56%, rgba(75, 28, 117, 0.32) 70%, rgba(75, 28, 117, 0.0) 84%)'
                      }}
                    />
                    <div className="relative z-10 px-6 sm:px-8 py-6 sm:py-7 max-w-xl space-y-2">
                      <div className="inline-flex items-center gap-2.5 text-[11px] font-bold tracking-[0.16em] text-white/85 uppercase">
                        <span className="h-[2px] w-6 bg-white/80 rounded-full" />
                        <span>ADR INNOVATION CONVENTION 2027</span>
                      </div>
                      <h2 className="text-2xl sm:text-[32px] font-extrabold text-white tracking-tight leading-tight">
                        {role === 'DEPT_HEAD'
                          ? 'Data Circle Departemen'
                          : 'Data Circle Pendampingan'}
                      </h2>
                      <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-md">
                        {role === 'DEPT_HEAD'
                          ? 'Pilih Circle di departemen Anda untuk melihat detail, memonitor progres 8-Step, meninjau risalah, dan memberikan approval.'
                          : 'Pilih Circle untuk melihat detail, memonitor progres 8-Step, melakukan review, dan memberikan feedback.'}
                      </p>
                    </div>
                  </section>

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
                        className="w-full h-11 rounded-xl border border-[#E8E1EF] bg-white pl-10 pr-3.5 text-xs sm:text-[13px] text-[#241B2B] placeholder:text-[#756B7D] shadow-2xs focus:border-[#8B3FC7] focus:outline-hidden"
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
                      onChange={val => setStatusFilter(val as 'ALL' | CircleHealthStatus)}
                      ariaLabel="Filter Status"
                      className="w-full"
                      options={[
                        { value: 'ALL', label: 'Semua Status' },
                        { value: 'ON_TRACK', label: 'On Track' },
                        { value: 'PERLU_PERHATIAN', label: 'Perlu Revisi' },
                        { value: 'SELESAI', label: 'Selesai' },
                        { value: 'TERLAMBAT', label: 'Terlambat' }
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
                        className="rounded-xl bg-[#F1EAF8] hover:bg-[#DDC9EB] text-[#4B1C75] px-4 py-2 text-xs font-bold transition-colors"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : viewMode === 'grid' ? (
                    /* 4-Column Card Grid Matching Mockup */
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      {paginatedCircles.map(item => {
                        const health = getCircleHealth(item);
                        const cardStatusLabel =
                          health.status === 'PERLU_PERHATIAN' ? 'Perlu Revisi' : health.label;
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
                            className="group rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs hover:border-[#8B3FC7] hover:shadow-md hover:shadow-[#4B1C75]/10 transition-all cursor-pointer flex flex-col justify-between gap-4"
                          >
                            {/* Top Row: Circle Name + Status Pill */}
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[15px] font-extrabold text-[#32114E] group-hover:text-[#32114E] transition-colors truncate">
                                {item.participation.circleNameSnapshot}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${health.badgeCls}`}
                              >
                                {health.status === 'SELESAI' && <Check className="h-3 w-3" />}
                                {health.status === 'ON_TRACK' && (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                {health.status === 'PERLU_PERHATIAN' && (
                                  <Clock className="h-3 w-3" />
                                )}
                                {health.status === 'TERLAMBAT' && (
                                  <AlertTriangle className="h-3 w-3" />
                                )}
                                <span>{cardStatusLabel}</span>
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

                            {/* Bottom Row: Progres 8-Step Bar + % + Arrow Button */}
                            <div className="pt-1">
                              <div className="text-[11px] font-medium text-[#756B7D] mb-1.5">
                                Progres 8-Step
                              </div>
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2.5 rounded-full bg-[#E8E1EF] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#8B3FC7] transition-all duration-500"
                                    style={{
                                      width: `${Math.max(
                                        health.progressPct,
                                        health.progressPct > 0 ? 8 : 0
                                      )}%`
                                    }}
                                  />
                                </div>
                                <span className="text-xs font-extrabold text-[#241B2B] tabular-nums shrink-0">
                                  {health.progressPct}%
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
                    /* List View Mode */
                    <section className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                              <th className="py-3 pl-5 pr-3">Nama Circle</th>
                              <th className="py-3 px-3">ID Circle</th>
                              <th className="py-3 px-3">Departemen</th>
                              <th className="py-3 px-3">Circle Leader</th>
                              <th className="py-3 px-3">Anggota</th>
                              <th className="py-3 px-3 min-w-[155px]">Progres 8-Step</th>
                              <th className="py-3 px-3">Status</th>
                              <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E1EF] text-xs">
                            {paginatedCircles.map(item => {
                              const health = getCircleHealth(item);
                              const cardStatusLabel =
                                health.status === 'PERLU_PERHATIAN'
                                  ? 'Perlu Revisi'
                                  : health.label;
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
                                  <td className="py-3.5 px-3 text-[#756B7D] font-semibold">
                                    {item.members.length} Anggota
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="flex items-center gap-2.5">
                                      <div className="flex-1 h-2 rounded-full bg-[#E8E1EF] overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-[#8B3FC7]"
                                          style={{
                                            width: `${Math.max(
                                              health.progressPct,
                                              health.progressPct > 0 ? 8 : 0
                                            )}%`
                                          }}
                                        />
                                      </div>
                                      <span className="font-bold text-[#241B2B] tabular-nums w-9 text-right">
                                        {health.progressPct}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${health.badgeCls}`}
                                    >
                                      <span>{cardStatusLabel}</span>
                                    </span>
                                  </td>
                                  <td className="py-3.5 pl-3 pr-5 text-right">
                                    <span className="inline-flex h-7 w-7 rounded-full border border-[#241B2B] text-[#241B2B] group-hover:bg-[#762EAA] group-hover:border-[#8B3FC7] group-hover:text-white items-center justify-center transition-colors">
                                      <ArrowUpRight className="h-3.5 w-3.5" />
                                    </span>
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

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          className="h-9 w-9 rounded-xl border border-[#E8E1EF] bg-white text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-40 flex items-center justify-center transition-colors"
                          aria-label="Halaman sebelumnya"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>

                        {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                          <button
                            key={page}
                            type="button"
                            onClick={() => setCurrentPage(page)}
                            className={`h-9 min-w-9 px-2.5 rounded-xl border text-xs font-bold transition-colors ${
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
                          className="h-9 w-9 rounded-xl border border-[#E8E1EF] bg-white text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-40 flex items-center justify-center transition-colors"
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
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setDetailPid(null)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] hover:border-[#DDC9EB] px-3.5 py-2 text-xs font-bold text-[#4B1C75] shadow-2xs transition-colors"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Kembali ke Daftar Data Circle</span>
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

                  {/* Selected Circle Details, Risalah 8-Step & Review Panel */}
                  {selectedCircle && (
                    <div className="space-y-5 min-w-0">
                      {/* Circle Summary Card */}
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
                          <span
                            className={`rounded-full border px-3 py-1 text-xs font-bold ${
                              getDecisionStatusBadge(selectedCircle).cls
                            }`}
                          >
                            {getDecisionStatusBadge(selectedCircle).label}
                          </span>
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

                      {/* Detached Freeze Overlay while submitting Review/Approval */}
                      {submitting && (
                        <UbeLoadingState
                          variant="overlay"
                          title={
                            role === 'DEPT_HEAD'
                              ? 'Menyimpan Keputusan Approval...'
                              : 'Menyimpan Keputusan Review...'
                          }
                          subtitle="Mengirim catatan evaluasi ke Google Sheets"
                        />
                      )}

                      {/* Risalah 8-Step Uploaded PDF/PPT Section */}
                      {role === 'FACILITATOR' ? (
                        (() => {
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
                                label: 'Belum Diunggah',
                                badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]',
                                icon: 'none' as const
                              }
                            : facState.status === 'LULUS_REVIEW'
                              ? {
                                  label: 'Lulus Review',
                                  badgeClass: 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]',
                                  icon: 'approved' as const
                                }
                              : facState.status === 'PERLU_REVISI'
                                ? {
                                    label: 'Perlu Revisi',
                                    badgeClass: 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]',
                                    icon: 'revision' as const
                                  }
                                : {
                                    label: 'Menunggu Review',
                                    badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]',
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
                                    Pilih Step pada panel navigasi kiri untuk meninjau dokumen dan
                                    memberikan <strong>Review &amp; Feedback Fasilitator</strong>.
                                  </p>
                                </div>
                                <span className="rounded-full bg-[#F1EAF8] px-3 py-1 text-xs font-bold text-[#4B1C75] tabular-nums">
                                  {uploadedStepsCount}/8 Step Terisi
                                </span>
                              </div>

                              {/* Horizontal Two-Panel Layout: Left Step Navigation + Right Selected Step Detail */}
                              <div className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-5 items-start">
                                {/* LEFT PANEL — STEP NAVIGATION (1..8) */}
                                <aside className="rounded-2xl border border-[#E8E1EF] bg-white p-4 shadow-2xs">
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
                                        ? 'Belum Diunggah'
                                        : stepStatus === 'LULUS_REVIEW'
                                          ? 'Lulus Review'
                                          : stepStatus === 'PERLU_REVISI'
                                            ? 'Perlu Revisi'
                                            : 'Menunggu Review';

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
                                            {!isSelected &&
                                            stepActiveVer &&
                                            stepStatus === 'LULUS_REVIEW' ? (
                                              <Check className="h-3.5 w-3.5" />
                                            ) : (
                                              stepNum
                                            )}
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
                                  className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-6 shadow-2xs space-y-5 min-w-0"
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
                                                    className="text-xs sm:text-sm font-bold text-[#241B2B] break-all sm:break-normal sm:truncate"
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
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                                                  >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    <span>Preview</span>
                                                  </button>
                                                )}
                                                {active.viewUrl && (
                                                  <a
                                                    href={active.viewUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                                                  >
                                                    <span>Buka Drive</span>
                                                    <ExternalLink className="h-3.5 w-3.5" />
                                                  </a>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => setHistoryGroup(group)}
                                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                                                >
                                                  <History className="h-3.5 w-3.5" />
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
                                          Belum Ada Dokumen Diunggah
                                        </div>
                                        <p className="text-xs text-[#756B7D] max-w-md mx-auto leading-relaxed">
                                          Peserta belum mengunggah dokumen Risalah (PDF / PPT) untuk{' '}
                                          <strong className="font-semibold text-[#241B2B]">
                                            Step {currentStepNum} — {activeStepMeta.title}
                                          </strong>
                                          . Panel Review &amp; Feedback akan muncul secara otomatis
                                          setelah dokumen tersedia.
                                        </p>
                                      </div>
                                    )}
                                  </div>

                                  {/* Review & Feedback Facilitator Panel (when active document exists) */}
                                  {latest && (
                                    <div
                                      className={`rounded-xl border bg-[#F8F5FD]/50 p-4 sm:p-5 space-y-3.5 ${
                                        isFacApproved
                                          ? 'border-[#C6F0D8]'
                                          : 'border-[#E8E1EF]'
                                      }`}
                                    >
                                      {/* Approved Summary Banner */}
                                      {isFacApproved ? (
                                        <div className="space-y-2 pb-3 border-b border-[#E6F4EC]">
                                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                                            <div className="flex items-start gap-2.5 min-w-0">
                                              <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0 mt-0.5" />
                                              <div className="min-w-0">
                                                <div className="text-xs font-bold text-[#14532D]">
                                                  Lulus Review Fasilitator ({latest.versionTag})
                                                </div>
                                                <p className="mt-0.5 text-xs text-[#756B7D] leading-relaxed">
                                                  Disetujui oleh{' '}
                                                  <strong className="font-semibold text-[#241B2B]">
                                                    {facState.approvalRecord?.reviewerName ||
                                                      displayName}
                                                  </strong>
                                                  . Anda tetap dapat memberikan{' '}
                                                  <strong className="font-semibold text-[#B45309]">
                                                    Perlu Revisi
                                                  </strong>{' '}
                                                  bila ditemukan perbaikan.
                                                </p>
                                              </div>
                                            </div>
                                            {facState.approvalRecord?.timestamp && (
                                              <span className="shrink-0 text-[11px] text-[#756B7D] tabular-nums pl-6 sm:pl-0">
                                                {formatDateTimeId(
                                                  facState.approvalRecord.timestamp
                                                )}
                                              </span>
                                            )}
                                          </div>
                                          {facState.approvalRecord?.comment && (
                                            <p className="rounded-lg border border-[#E6F4EC] bg-white px-3 py-2 text-xs text-[#241B2B] leading-relaxed">
                                              &ldquo;{facState.approvalRecord.comment}&rdquo;
                                            </p>
                                          )}
                                        </div>
                                      ) : (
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
                                                    Keputusan Review Sebelumnya: Perlu Revisi (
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
                                              Menunggu Review
                                            </strong>{' '}
                                            karena revisi pada{' '}
                                            <strong className="font-semibold text-[#241B2B]">
                                              {facState.resetByStep
                                                ? `Step ${facState.resetByStep}`
                                                : 'Step sebelumnya'}
                                            </strong>
                                            . Review ulang setelah Step sebelumnya lulus review.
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
                                              ? `Tuliskan catatan revisi jika ingin mengubah status Step ${currentStepNum} menjadi Perlu Revisi...`
                                              : `Tuliskan catatan evaluasi Step ${currentStepNum} (wajib diisi untuk Perlu Revisi)...`
                                          }
                                          className={`w-full rounded-lg border px-3 py-2.5 text-xs sm:text-[13px] text-[#241B2B] placeholder:text-[#756B7D] focus:bg-white focus:outline-hidden disabled:opacity-60 ${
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
                                            <strong className="font-semibold">Perlu Revisi</strong>{' '}
                                            pada Step {currentStepNum} akan mengembalikan status{' '}
                                            <strong className="font-semibold">
                                              Step {subsequentApprovedSteps.join(', ')}
                                            </strong>{' '}
                                            menjadi Menunggu Review.
                                          </span>
                                        </div>
                                      )}

                                      {/* Sequential Approval Lock Notice */}
                                      {isSequentialApproveLocked && seqGate?.lockReason && (
                                        <div className="flex items-start gap-2 rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-[11.5px] text-[#756B7D] leading-snug">
                                          <Lock className="h-3.5 w-3.5 text-[#4B1C75] shrink-0 mt-0.5" />
                                          <span>
                                            Lulus Review terkunci hingga{' '}
                                            <strong className="font-semibold text-[#241B2B]">
                                              Step {seqGate.firstBlockingStep}
                                            </strong>{' '}
                                            {seqGate.blockingSteps.length > 1
                                              ? `(dan ${seqGate.blockingSteps.length - 1} step sebelumnya) `
                                              : ''}
                                            dinyatakan Lulus Review. Anda tetap dapat memberikan
                                            catatan Perlu Revisi.
                                          </span>
                                        </div>
                                      )}

                                      {/* Review Decision Buttons */}
                                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                                        <button
                                          type="button"
                                          disabled={submitting}
                                          onClick={() =>
                                            void handleDecision('PERLU_REVISI', currentStepNum)
                                          }
                                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#FDE68A] bg-[#FEF5E7] hover:bg-[#FDEBC8] text-[#B45309] px-4 py-2 text-xs font-bold disabled:opacity-50 transition-colors"
                                        >
                                          {isStepSubmitting ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <Clock className="h-3.5 w-3.5" />
                                          )}
                                          <span>Perlu Revisi</span>
                                        </button>

                                        {isFacApproved ? (
                                          <button
                                            type="button"
                                            disabled
                                            aria-disabled="true"
                                            title="Step ini sudah berstatus Lulus Review untuk versi dokumen ini"
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6F0D8] bg-[#E6F8EE] text-[#15803D] px-4 py-2 text-xs font-bold cursor-not-allowed"
                                          >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            <span>Lulus Review</span>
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
                                            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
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
                                            <span>Lulus Review</span>
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  {/* Step-to-Step Footer Navigation */}
                                  <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E8E1EF]">
                                    <button
                                      type="button"
                                      disabled={currentStepNum <= 1}
                                      onClick={() =>
                                        setActiveFacStep(prev => Math.max(1, prev - 1))
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-white px-3.5 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <ArrowLeft className="h-3.5 w-3.5" />
                                      <span>Step Sebelumnya</span>
                                    </button>
                                    <span className="text-[11px] font-semibold text-[#756B7D] tabular-nums">
                                      Step {currentStepNum} / 8
                                    </span>
                                    <button
                                      type="button"
                                      disabled={currentStepNum >= 8}
                                      onClick={() =>
                                        setActiveFacStep(prev => Math.min(8, prev + 1))
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#4B1C75] bg-white px-3.5 py-2 text-xs font-semibold text-[#32114E] hover:bg-[#F8F5FC] disabled:opacity-45 disabled:border-[#E8E1EF] disabled:text-[#756B7D] disabled:cursor-not-allowed transition-colors"
                                    >
                                      <span>Step Berikutnya</span>
                                      <ArrowRight className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </section>
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        /* DEPT HEAD WORKSPACE — PRESERVED 2-COLUMN GRID */
                        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h3 className="text-base font-extrabold text-[#241B2B]">
                                Dokumen Risalah 8-Step (PDF / PPT)
                              </h3>
                              <p className="text-xs text-[#756B7D]">
                                Klik <strong>Preview</strong> untuk melihat dokumen di Google
                                Drive. Kolom <strong>Approval Department Head</strong> otomatis
                                muncul pada setiap Step yang sudah terisi.
                              </p>
                            </div>
                            <span className="rounded-full bg-[#F1EAF8] px-3 py-1 text-xs font-bold text-[#4B1C75]">
                              {countUploadedSteps(selectedCircle.files)}/8 Step Terisi
                            </span>
                          </div>

                          {(() => {
                            const normalizedRevs = normalizeGasReviews(selectedCircle.reviews);

                            return (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                                  const docGroups = buildStepDocumentGroups(
                                    stepNum,
                                    selectedCircle.files,
                                    normalizedRevs
                                  );
                                  const primaryGroup = docGroups[0] || null;
                                  const latest = primaryGroup?.activeVersion || null;
                                  const reviewMeta = latest
                                    ? getReviewStatusMeta(latest.reviewStatus)
                                    : null;
                                  const isStepSubmitting =
                                    submitting && submittingStep === stepNum;

                                  return (
                                    <div
                                      key={stepNum}
                                      id={`reviewer-step-card-${stepNum}`}
                                      className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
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
                                            <div className="text-xs font-extrabold text-[#241B2B]">
                                              {STEP_TITLES[stepNum]}
                                            </div>
                                            {latest && reviewMeta && (
                                              <span
                                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${reviewMeta.badgeClass}`}
                                              >
                                                <span>{reviewMeta.label}</span>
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
                                                        {isPptFile(
                                                          active.fileName,
                                                          active.mimeType
                                                        ) ? (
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
                                                        {active.fileTypeLabel} ·{' '}
                                                        {formatFileSize(active.sizeBytes)} ·{' '}
                                                        {formatDateShortId(active.uploadedAt)}
                                                      </span>
                                                      <div className="flex items-center gap-1.5">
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
                                                            Riwayat
                                                            {group.totalVersions > 1
                                                              ? ` (${group.totalVersions})`
                                                              : ''}
                                                          </span>
                                                        </button>
                                                        {active.viewUrl && (
                                                          <a
                                                            href={active.viewUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 rounded-md bg-[#F1EAF8] px-2 py-0.5 text-[10.5px] font-semibold text-[#4B1C75] hover:bg-[#DDC9EB]"
                                                          >
                                                            <span>Drive</span>
                                                            <ExternalLink className="h-2.5 w-2.5" />
                                                          </a>
                                                        )}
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

                                      {latest && (
                                        <div className="space-y-3 pt-2 border-t border-[#DDC9EB]">
                                          <div className="rounded-xl border border-[#E8E1EF] bg-white p-3 space-y-2.5">
                                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#4B1C75]">
                                                <MessageSquare className="h-3.5 w-3.5 text-[#4B1C75]" />
                                                <span>Approval Dept Head — Step {stepNum}</span>
                                              </div>
                                            </div>

                                            <div>
                                              <textarea
                                                rows={2}
                                                value={stepComments[stepNum] || ''}
                                                disabled={submitting}
                                                onChange={e => {
                                                  const val = e.target.value;
                                                  setStepComments(prev => ({
                                                    ...prev,
                                                    [stepNum]: val
                                                  }));
                                                  if (val.trim() && stepCommentErrors[stepNum]) {
                                                    setStepCommentErrors(prev => {
                                                      const next = { ...prev };
                                                      delete next[stepNum];
                                                      return next;
                                                    });
                                                  }
                                                }}
                                                placeholder={`Tuliskan catatan evaluasi atau arahan untuk Step ${stepNum}...`}
                                                className={`w-full rounded-lg border px-2.5 py-2 text-xs text-[#241B2B] placeholder:text-[#756B7D] focus:bg-white focus:outline-hidden disabled:opacity-60 ${
                                                  stepCommentErrors[stepNum]
                                                    ? 'border-[#F59E0B] bg-[#FFFBEB] focus:border-[#D97706]'
                                                    : 'border-[#E8E1EF] bg-[#F8F5FD] focus:border-[#8B3FC7]'
                                                }`}
                                              />
                                              {stepCommentErrors[stepNum] && (
                                                <p className="mt-1 text-[11px] font-medium text-[#B45309]">
                                                  {stepCommentErrors[stepNum]}
                                                </p>
                                              )}
                                            </div>

                                            <div className="flex flex-wrap items-center justify-end gap-2">
                                              <button
                                                type="button"
                                                disabled={submitting}
                                                onClick={() =>
                                                  void handleDecision('PERLU_REVISI', stepNum)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FEF5E7] hover:bg-[#FDEBC8] text-[#B45309] px-3 py-1.5 text-[11px] font-bold disabled:opacity-50 transition-colors"
                                              >
                                                {isStepSubmitting ? (
                                                  <Loader2 className="h-3 w-3 animate-spin" />
                                                ) : (
                                                  <Clock className="h-3 w-3" />
                                                )}
                                                <span>Perlu Revisi</span>
                                              </button>

                                              <button
                                                type="button"
                                                disabled={submitting}
                                                onClick={() =>
                                                  void handleDecision('APPROVED', stepNum)
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-3.5 py-1.5 text-[11px] font-bold disabled:opacity-50 shadow-2xs transition-colors"
                                              >
                                                {isStepSubmitting ? (
                                                  <Loader2 className="h-3 w-3 animate-spin" />
                                                ) : (
                                                  <Send className="h-3 w-3" />
                                                )}
                                                <span>Approve Step</span>
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {/* Review History Card (Shown when reviews exist) */}
                      {selectedCircle.reviews.length > 0 && (
                        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-6 shadow-2xs space-y-3">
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
                                  <div className="text-[11px] text-[#4B1C75] font-semibold">
                                    {rev.versionId}
                                  </div>
                                  {rev.comment && (
                                    <p className="text-[#756B7D] leading-relaxed">{rev.comment}</p>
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
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#E8E1EF] px-4 py-2 flex items-center justify-around shadow-lg">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`flex flex-col items-center gap-1 px-5 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
            activeTab === 'overview'
              ? 'text-[#4B1C75] bg-[#F1EAF8]'
              : 'text-[#756B7D] hover:text-[#32114E]'
          }`}
        >
          <Home className="h-4 w-4" />
          <span>Overview</span>
        </button>
        <button
          type="button"
          onClick={openDataCircleDirectory}
          className={`flex flex-col items-center gap-1 px-5 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
            activeTab === 'data-circle'
              ? 'text-[#4B1C75] bg-[#F1EAF8]'
              : 'text-[#756B7D] hover:text-[#32114E]'
          }`}
        >
          <Layers className="h-4 w-4" />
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

      {/* Facilitator Account Profile Modal */}
      {role === 'FACILITATOR' && isFacProfileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/60 backdrop-blur-xs p-4"
          onClick={() => setIsFacProfileModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-[#E8E1EF] shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-[#E8E1EF] bg-[#F8F5FD] flex items-center justify-between gap-3">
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
                className="p-1.5 rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]"
                aria-label="Tutup profil akun"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-3.5 text-sm">
              <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#756B7D]">Nama Lengkap</span>
                  <span className="text-xs font-bold text-[#241B2B] text-right uppercase">
                    {displayName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D]">Role</span>
                  <span className="text-xs font-semibold text-[#4B1C75]">Facilitator</span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D]">NIP / Username</span>
                  <span className="text-xs font-mono font-semibold text-[#241B2B]">
                    {user.username}
                  </span>
                </div>
                {user.email && (
                  <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                    <span className="text-xs text-[#756B7D] flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-[#4B1C75]" />
                      <span>Email</span>
                    </span>
                    <span className="text-xs font-medium text-[#241B2B] truncate max-w-[210px]">
                      {user.email}
                    </span>
                  </div>
                )}
                {user.picUnit && (
                  <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                    <span className="text-xs text-[#756B7D]">Unit</span>
                    <span className="text-xs font-medium text-[#241B2B] text-right">
                      {user.picUnit}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 border-t border-[#E8E1EF] pt-2.5">
                  <span className="text-xs text-[#756B7D]">Circle Pendampingan</span>
                  <span className="text-xs font-bold text-[#241B2B]">{circles.length} Circle</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8] px-3.5 py-2 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Ubah Kata Sandi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFacProfileModalOpen(false)}
                  className="rounded-xl bg-[#4B1C75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#762EAA] transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Facilitator Change Password Modal */}
      {role === 'FACILITATOR' && isFacPasswordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#241B2B]/60 backdrop-blur-xs p-4"
          onClick={() => setIsFacPasswordModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-[#E8E1EF] shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-[#E8E1EF] bg-[#F8F5FD] flex items-center justify-between gap-3">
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
                className="p-1.5 rounded-lg text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]"
                aria-label="Tutup ubah kata sandi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFacilitatorPasswordSubmit} className="p-6 space-y-4">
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
                    className="w-full rounded-xl border border-[#E8E1EF] px-3.5 py-2.5 pr-10 text-xs text-[#241B2B] focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/15 focus:outline-hidden"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPw(prev => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#756B7D] hover:text-[#32114E]"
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
                    className="w-full rounded-xl border border-[#E8E1EF] px-3.5 py-2.5 pr-10 text-xs text-[#241B2B] focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/15 focus:outline-hidden"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw(prev => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#756B7D] hover:text-[#32114E]"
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
                  className="w-full rounded-xl border border-[#E8E1EF] px-3.5 py-2.5 text-xs text-[#241B2B] focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/15 focus:outline-hidden"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFacPasswordModalOpen(false)}
                  className="rounded-xl border border-[#E8E1EF] px-4 py-2 text-xs font-semibold text-[#756B7D] hover:bg-[#F8F5FC] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B3FC7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#762EAA] disabled:opacity-60 transition-colors"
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
