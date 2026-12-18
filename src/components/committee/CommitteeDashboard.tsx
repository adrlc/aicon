// src/components/committee/CommitteeDashboard.tsx
// Dashboard Komite QCC (Monitoring-Only Control Tower) — AICON 2027 Ube Purple Enterprise.
// 4 Tabs: Dashboard (Overview + Bottleneck + Prioritas Tindak Lanjut), Monitoring Circle (Grid/List + Read-Only Detail),
// Rekap Progres (Distribusi, Tren & 8-Step Matrix), and Laporan & Evaluasi (Audit Log, Temuan + CSV/PDF Export).

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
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
  Database,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Globe,
  History,
  Home,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  List,
  LogOut,
  Menu,
  MessageSquare,
  Presentation,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import { AiconLogo } from '../AiconLogo';
import { UbeLoadingState } from '../common/UbeLoadingState';
import { UbeSelect } from '../common/UbeSelect';
import { DocumentVersionHistoryModal } from '../common/DocumentVersionHistoryModal';
import { StepReviewHistoryModal } from '../common/StepReviewHistoryModal';
import {
  type ConsolidatedStepReview,
  type DocumentTypeGroup,
  buildConsolidatedStepReviews,
  buildStepDocumentGroups,
  formatDateShortId,
  formatFileSize,
  getReviewStatusMeta,
  normalizeGasReviews
} from '../../utils/risalahDocumentVersioning';
import { SS_PIC_UNITS, resolvePicUnit } from '../../utils/committeeUnits';
import {
  COMMITTEE_UNIT_SPECS,
  MOCK_ALL_COMMITTEE_CIRCLES,
  MOCK_COMMITTEE_PIC_ACCOUNTS,
  MOCK_COMMITTEE_SUPER_USER,
  getMockCommitteeCirclesByUnit
} from '../../data/mockCommitteeSsfCircles';
import { CircleUser } from '../../types/circle';
import {
  mergeEvidenceFilesIdempotent,
  mergeReviewRecordsIdempotent,
  startResilientBackgroundSync,
  subscribeStatusSync
} from '../../services/realtimeStatusSync';
import {
  gasGetReviewerCircles,
  isGasBackendConfigured,
  type GasEvidenceFile,
  type GasReviewRecord,
  type GasReviewerCircleItem
} from '../../services/gasApi';

interface CommitteeDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
}

type CommitteeTab = 'dashboard' | 'monitoring';
type CircleHealthStatus = 'SELESAI' | 'ON_TRACK' | 'PERLU_PERHATIAN' | 'TERLAMBAT';
type BottleneckCode =
  | 'SELESAI'
  | 'REVISI_AKTIF'
  | 'MANDEK_PESERTA'
  | 'MENUNGGU_FASILITATOR';

interface CircleBottleneckInfo {
  code: BottleneckCode;
  label: string;
  badgeCls: string;
  targetRole: string;
  targetPerson: string;
  reason: string;
  highestStep: number;
  urgent: boolean;
  priorityRank: number;
}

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

interface ProgramTimelineStage {
  index: number;
  num: string;
  title: string;
  subtitle: string;
}

const PROGRAM_TIMELINE_STAGES: ProgramTimelineStage[] = [
  {
    index: 1,
    num: '1',
    title: 'Registrasi Circle',
    subtitle: 'Pendaftaran & Verifikasi'
  },
  {
    index: 2,
    num: '2',
    title: 'Risalah 8-Step',
    subtitle: 'Penyusunan Risalah'
  },
  {
    index: 3,
    num: '3',
    title: 'Pendampingan',
    subtitle: 'Review & Bimbingan'
  },
  {
    index: 4,
    num: '4',
    title: 'Penyisihan',
    subtitle: 'Seleksi Babak Awal'
  },
  {
    index: 5,
    num: '5',
    title: 'Final',
    subtitle: 'Evaluasi & Pengumuman'
  }
];

const PENDAMPINGAN_STORAGE_KEY = 'aicon_committee_pendampingan_date';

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

function getCircleHealth(circle: GasReviewerCircleItem): {
  status: CircleHealthStatus;
  label: string;
  badgeCls: string;
  stepsDone: number;
  progressPct: number;
} {
  const stepsDone = countUploadedSteps(circle.files);
  const progressPct = Math.round((stepsDone / 8) * 100);
  const latestFac = getLatestReviewByType(circle.reviews, 'FACILITATOR_REVIEW');
  const latestCom = getLatestReviewByType(circle.reviews, 'COMMITTEE_REVIEW');

  if (stepsDone >= 8 && latestFac?.decision !== 'PERLU_REVISI') {
    return {
      status: 'SELESAI',
      label: 'Selesai',
      badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
      stepsDone,
      progressPct
    };
  }

  if (
    latestFac?.decision === 'PERLU_REVISI' ||
    latestCom?.decision === 'PERLU_REVISI'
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
    badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
    stepsDone,
    progressPct
  };
}

function getCircleBottleneck(circle: GasReviewerCircleItem): CircleBottleneckInfo {
  const health = getCircleHealth(circle);
  const highestStep = circle.files.reduce((max, f) => Math.max(max, Number(f.step || 0)), 0);
  const leaderName =
    circle.leaderEmployee?.namaLengkap || circle.participation.leaderEmployeeId || 'Circle Leader';
  const facName =
    circle.facilitatorEmployee?.namaLengkap ||
    circle.participation.facilitatorEmployeeId ||
    'Fasilitator QCC';

  const latestAny = circle.reviews.length > 0 ? circle.reviews[circle.reviews.length - 1] : null;

  if (health.status === 'SELESAI') {
    return {
      code: 'SELESAI',
      label: 'Selesai / Lulus',
      badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
      targetRole: 'Circle Leader',
      targetPerson: leaderName,
      reason: 'Seluruh 8-Step Risalah telah selesai dan lulus review Fasilitator.',
      highestStep,
      urgent: false,
      priorityRank: 5
    };
  }

  if (health.status === 'TERLAMBAT' || health.stepsDone === 0) {
    return {
      code: 'MANDEK_PESERTA',
      label: 'Terhambat di Peserta',
      badgeCls: 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]',
      targetRole: 'Circle Leader',
      targetPerson: leaderName,
      reason: 'Belum ada dokumen Risalah Step 1 yang diunggah oleh tim Circle.',
      highestStep,
      urgent: true,
      priorityRank: 1
    };
  }

  if (health.status === 'PERLU_PERHATIAN') {
    const revNote =
      latestAny?.comment ||
      `Terdapat catatan revisi aktif pada Step ${highestStep || 1} yang perlu ditindaklanjuti.`;
    return {
      code: 'REVISI_AKTIF',
      label: 'Revisi Aktif',
      badgeCls: 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]',
      targetRole: 'Circle Leader',
      targetPerson: leaderName,
      reason: revNote,
      highestStep,
      urgent: true,
      priorityRank: 2
    };
  }

  return {
    code: 'MENUNGGU_FASILITATOR',
    label: 'Menunggu Fasilitator',
    badgeCls: 'bg-[#F1EAF8] text-[#4B1C75] border-[#DDC9EB]',
    targetRole: 'Fasilitator',
    targetPerson: facName,
    reason: `Dokumen Step ${highestStep} (${STEP_TITLES[highestStep] || ''}) telah diunggah, menunggu review Fasilitator.`,
    highestStep,
    urgent: true,
    priorityRank: 3
  };
}

function buildWaReminderText(
  circle: GasReviewerCircleItem,
  unitLabel: string,
  committeeName: string
): string {
  const h = getCircleHealth(circle);
  const bn = getCircleBottleneck(circle);
  const p = circle.participation;
  const stepInfo =
    bn.highestStep > 0
      ? `Step ${bn.highestStep} – ${STEP_TITLES[bn.highestStep] || ''}`
      : 'Belum unggah Step 1';

  const actionLine =
    bn.code === 'MANDEK_PESERTA'
      ? 'Mohon bantuannya untuk segera memulai penyusunan dan unggah dokumen Risalah Step 1 melalui portal AICON 2027.'
      : bn.code === 'REVISI_AKTIF'
      ? `Mohon bantuannya untuk segera menindaklanjuti catatan revisi pada ${stepInfo} dan mengunggah versi perbaikan di portal AICON 2027.`
      : bn.code === 'MENUNGGU_FASILITATOR'
      ? `Mohon kesediaan Bapak/Ibu Fasilitator untuk melakukan review dokumen ${stepInfo} di portal AICON 2027.`
      : 'Terima kasih, seluruh 8-Step Risalah Circle telah selesai dan lulus review. Mohon bersiap untuk tahapan selanjutnya.';

  return [
    `*[Pengingat Monitoring QCC — AICON 2027]*`,
    ``,
    `Yth. ${bn.targetPerson} (${bn.targetRole}),`,
    `Berikut pembaruan monitoring Circle pada Unit *${unitLabel}*:`,
    `• Circle: *${p.circleNameSnapshot}* (${p.circleId})`,
    `• Departemen: ${p.departemen || '-'}`,
    `• Progres 8-Step: *${h.stepsDone}/8 Step (${h.progressPct}%)*`,
    `• Tahap Terkini: ${stepInfo}`,
    `• Posisi / Bottleneck: *${bn.label}*`,
    ``,
    actionLine,
    ``,
    `Terima kasih atas kerja samanya.`,
    `Salam Inovasi,`,
    `Komite QCC (${committeeName}) — PIC ${unitLabel}`
  ].join('\n');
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
  onGoToPublic
}) => {
  const isMockCommitteeUser =
    user.userId === MOCK_COMMITTEE_SUPER_USER.userId ||
    MOCK_COMMITTEE_PIC_ACCOUNTS.some(acc => acc.userId === user.userId);

  const [activeTab, setActiveTab] = useState<CommitteeTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [circles, setCircles] = useState<GasReviewerCircleItem[]>([]);
  const [assignedPicUnit, setAssignedPicUnit] = useState<string>('ALL');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [selectedPid, setSelectedPid] = useState<string | null>(null);
  const [detailPid, setDetailPid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & view state for Monitoring Circle
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CircleHealthStatus>('ALL');
  const [sortBy, setSortBy] = useState<'progress_desc' | 'progress_asc' | 'name_asc' | 'id_asc'>(
    'progress_desc'
  );
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;

  // Data source toggle: Simulasi (12 Unit × 15 Circle = 180 Circle) vs Data Live Google Sheets
  const [dataSourceMode, setDataSourceMode] = useState<'demo' | 'live'>(() =>
    isMockCommitteeUser || !isGasBackendConfigured() ? 'demo' : 'live'
  );
  // Active simulated PIC Unit when in demo mode ('ALL' or one of the 12 unit names)
  const [demoPicUnit, setDemoPicUnit] = useState<string>(() => {
    const u = String(user.picUnit || '').trim();
    return u ? u : 'SSF SPIN ON';
  });
  const [copiedPid, setCopiedPid] = useState<string | null>(null);

  const activeDemoSpec = useMemo(
    () =>
      COMMITTEE_UNIT_SPECS.find(
        s => s.picUnit.toUpperCase() === String(demoPicUnit || '').trim().toUpperCase()
      ) || null,
    [demoPicUnit]
  );

  const displayName =
    dataSourceMode === 'demo'
      ? activeDemoSpec
        ? activeDemoSpec.picName
        : 'Komite QCC (Semua Unit)'
      : user.circleName || user.username || 'Komite QCC';
  const initials = getInitials(displayName);

  // Inline Drive preview modal, read-only Version History drawer & Step Review History drawer
  const [previewFile, setPreviewFile] = useState<{
    fileId: string;
    fileName: string;
    viewUrl: string;
    step: number;
  } | null>(null);
  const [historyGroup, setHistoryGroup] = useState<DocumentTypeGroup | null>(null);
  const [reviewHistoryStep, setReviewHistoryStep] = useState<ConsolidatedStepReview | null>(null);
  const [selectedTimelineModal, setSelectedTimelineModal] = useState<ProgramTimelineStage | null>(null);
  const [pendampinganDate, setPendampinganDate] = useState<string>(() => {
    try {
      return localStorage.getItem(PENDAMPINGAN_STORAGE_KEY) || '2027-10-10';
    } catch {
      return '2027-10-10';
    }
  });
  const [pendampinganNotice, setPendampinganNotice] = useState<string | null>(null);

  const loadCircles = async (modeOverride?: 'demo' | 'live', silent = false): Promise<boolean> => {
    const activeMode = modeOverride ?? dataSourceMode;

    if (activeMode === 'demo') {
      const demoList = getMockCommitteeCirclesByUnit(demoPicUnit);
      setLoading(false);
      setErrorMsg(null);
      setAssignedPicUnit(demoPicUnit === 'ALL' ? 'ALL' : demoPicUnit);
      setCircles(demoList);
      setSelectedPid(prev =>
        prev && demoList.some(c => c.participation.participationId === prev)
          ? prev
          : demoList[0]?.participation.participationId || null
      );
      return true;
    }

    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    const res = await gasGetReviewerCircles({
      employeeId: user.leaderEmployeeId || user.username || 'COMMITTEE',
      role: 'COMMITTEE'
    });
    if (!silent) {
      setLoading(false);
    }

    if (!res.ok || !res.data) {
      if (!silent) {
        setErrorMsg(
          res.error ||
            'Gagal memuat data Circle Komite dari Google Sheets. Pastikan Google Apps Script sudah di-redeploy versi terbaru.'
        );
      }
      return false;
    }

    const resolvedAssigned = resolvePicUnit(
      res.data.assignedPicUnit || user.lokasi,
      res.data.assignedPicUnit || user.picUnit
    );
    setAssignedPicUnit(resolvedAssigned || 'ALL');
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
    return true;
  };

  useEffect(() => {
    void loadCircles(dataSourceMode);
  }, [user.username, dataSourceMode, demoPicUnit]);

  // Real-time cross-workspace & cross-device Spreadsheet sync in Live mode
  useEffect(() => {
    if (dataSourceMode !== 'live' || !isGasBackendConfigured()) return;

    const controller = startResilientBackgroundSync({
      baseIntervalMs: 12000,
      minGapMs: 3000,
      maxBackoffMs: 60000,
      enabled: true,
      onSync: () => loadCircles('live', true)
    });

    const unsubscribe = subscribeStatusSync(event => {
      if (event.type === 'DOCUMENT_UPLOADED' && event.evidence) {
        const incomingFile = event.evidence as GasEvidenceFile;
        setCircles(prev =>
          prev.map(c =>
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
          prev.map(c =>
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
  }, [dataSourceMode, user.username]);

  const selectedCircle = useMemo(
    () => circles.find(c => c.participation.participationId === selectedPid) || null,
    [circles, selectedPid]
  );

  const getCirclePicUnit = (item: GasReviewerCircleItem): string => {
    const memberWithLoc = item.members.find(m => m.employee?.lokasi);
    const rawLokasi =
      item.lokasi || item.leaderEmployee?.lokasi || memberWithLoc?.employee?.lokasi || '';
    const rawSubDiv =
      String(item.participation.subDivisi || '').trim() ||
      item.leaderEmployee?.subDivisi ||
      memberWithLoc?.employee?.subDivisi ||
      '';
    if (item.picUnit && item.picUnit.trim()) {
      return resolvePicUnit(rawLokasi, item.picUnit);
    }
    return resolvePicUnit(rawLokasi, rawSubDiv);
  };

  // Dynamic list of PIC Units (3 special SS units + all distinct Sub Divisi units from circles)
  const availablePicUnits = useMemo(() => {
    const set = new Set<string>(SS_PIC_UNITS);
    circles.forEach(c => {
      const unit = getCirclePicUnit(c);
      if (unit) set.add(unit);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [circles]);

  // Scope circles by assigned PIC Unit or selected Unit Filter (when Super Committee)
  const scopedCircles = useMemo(() => {
    if (assignedPicUnit !== 'ALL') return circles;
    if (unitFilter === 'ALL') return circles;
    return circles.filter(c => getCirclePicUnit(c).toUpperCase() === unitFilter.toUpperCase());
  }, [circles, assignedPicUnit, unitFilter]);

  // Derive PIC Unit label cleanly
  const picUnitLabel = useMemo(() => {
    if (assignedPicUnit !== 'ALL') return assignedPicUnit;
    if (unitFilter !== 'ALL') return unitFilter;
    return 'Semua Unit QCC';
  }, [assignedPicUnit, unitFilter]);

  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    scopedCircles.forEach(c => {
      const dept = String(c.participation.departemen || '').trim();
      if (dept) set.add(dept);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedCircles]);

  // Analytics computed from scoped circles
  const stats = useMemo(() => {
    const total = scopedCircles.length;
    let selesai = 0;
    let onTrack = 0;
    let perluPerhatian = 0;
    let terlambat = 0;
    let totalPct = 0;

    scopedCircles.forEach(c => {
      const h = getCircleHealth(c);
      totalPct += h.progressPct;
      if (h.status === 'SELESAI') selesai += 1;
      else if (h.status === 'ON_TRACK') onTrack += 1;
      else if (h.status === 'PERLU_PERHATIAN') perluPerhatian += 1;
      else terlambat += 1;
    });

    return {
      total,
      selesai,
      onTrack,
      healthyCount: onTrack + selesai,
      perluPerhatian,
      terlambat,
      avgProgress: total > 0 ? Math.round(totalPct / total) : 0
    };
  }, [scopedCircles]);

  // Prioritas Tindak Lanjut (sorted by bottleneck urgency: Terhambat di Peserta -> Revisi Aktif -> Menunggu Fasilitator -> Siap Step Berikutnya)
  const priorityFollowUps = useMemo(() => {
    return scopedCircles
      .map(circle => ({
        circle,
        health: getCircleHealth(circle),
        bottleneck: getCircleBottleneck(circle)
      }))
      .filter(entry => entry.bottleneck.code !== 'SELESAI')
      .sort((a, b) => {
        if (a.bottleneck.priorityRank !== b.bottleneck.priorityRank) {
          return a.bottleneck.priorityRank - b.bottleneck.priorityRank;
        }
        return a.health.progressPct - b.health.progressPct;
      })
      .slice(0, 5);
  }, [scopedCircles]);

  // Consolidated 8-Step Review model for selected circle (read-only StepReviewHistoryModal)
  const selectedConsolidatedReviews = useMemo(() => {
    if (!selectedCircle) return null;
    const normalized = normalizeGasReviews(selectedCircle.reviews);
    return buildConsolidatedStepReviews(selectedCircle.files, normalized);
  }, [selectedCircle]);

  // Filtered & sorted list for Monitoring Circle tab
  const filteredCircles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scopedCircles.filter(item => {
      const p = item.participation;
      if (departmentFilter !== 'ALL' && String(p.departemen || '').trim() !== departmentFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && getCircleHealth(item).status !== statusFilter) {
        return false;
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
  }, [scopedCircles, searchQuery, departmentFilter, statusFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, departmentFilter, statusFilter, sortBy, unitFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCircles.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCircles = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCircles.slice(start, start + PAGE_SIZE);
  }, [filteredCircles, safePage]);

  // Ranking progres per Circle (diagram batang horizontal)
  const circleProgressRanking = useMemo(() => {
    return scopedCircles
      .map(c => ({ circle: c, health: getCircleHealth(c) }))
      .sort((a, b) => b.health.progressPct - a.health.progressPct);
  }, [scopedCircles]);

  // Distribusi Posisi Bottleneck (siapa yang sedang menahan progres)
  const bottleneckSummary = useMemo(() => {
    const defs: { code: BottleneckCode; label: string; holder: string; color: string }[] = [
      { code: 'MANDEK_PESERTA', label: 'Terhambat di Peserta', holder: 'Circle', color: '#DC4C5A' },
      { code: 'REVISI_AKTIF', label: 'Revisi Aktif', holder: 'Circle', color: '#D9820B' },
      { code: 'MENUNGGU_FASILITATOR', label: 'Menunggu Fasilitator', holder: 'Fasilitator', color: '#8B3FC7' },
      { code: 'SELESAI', label: 'Selesai / Lulus', holder: '-', color: '#16A36A' }
    ];
    const counts = new Map<BottleneckCode, number>();
    scopedCircles.forEach(c => {
      const code = getCircleBottleneck(c).code;
      counts.set(code, (counts.get(code) || 0) + 1);
    });
    const maxCount = Math.max(1, ...defs.map(d => counts.get(d.code) || 0));
    return defs.map(d => ({ ...d, count: counts.get(d.code) || 0, maxCount }));
  }, [scopedCircles]);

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

  const handleCopyWaReminder = async (
    circle: GasReviewerCircleItem,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const text = buildWaReminderText(circle, picUnitLabel, displayName);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      const pid = circle.participation.participationId;
      setCopiedPid(pid);
      setNotice(
        `Template pengingat WhatsApp untuk ${circle.participation.circleNameSnapshot} (${circle.participation.circleId}) berhasil disalin.`
      );
      window.setTimeout(() => {
        setCopiedPid(curr => (curr === pid ? null : curr));
      }, 2400);
    } catch {
      setNotice('Gagal menyalin teks ke clipboard. Silakan periksa izin browser.');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'No',
      'ID Circle',
      'Nama Circle',
      'Unit (PIC)',
      'Lokasi',
      'Divisi',
      'Sub Divisi',
      'Departemen',
      'Circle Leader',
      'Facilitator',
      'Jumlah Anggota',
      'Step Terisi',
      'Progres (%)',
      'Posisi / Bottleneck',
      'Status'
    ];

    const lines = [headers.join(',')];
    scopedCircles.forEach((c, idx) => {
      const h = getCircleHealth(c);
      const bn = getCircleBottleneck(c);
      const row = [
        idx + 1,
        c.participation.circleId,
        c.participation.circleNameSnapshot,
        getCirclePicUnit(c) || '-',
        c.lokasi || c.leaderEmployee?.lokasi || '-',
        c.participation.divisi,
        c.participation.subDivisi,
        c.participation.departemen,
        c.leaderEmployee?.namaLengkap || c.participation.leaderEmployeeId || '-',
        c.facilitatorEmployee?.namaLengkap || c.participation.facilitatorEmployeeId || '-',
        c.members.length,
        `${h.stepsDone}/8`,
        `${h.progressPct}%`,
        bn.label,
        h.label
      ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`);
      lines.push(row.join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monitoring-komite-qcc-${picUnitLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-aicon-2027.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`File CSV monitoring Komite QCC (${picUnitLabel}) berhasil diunduh.`);
  };

  // Donut geometry
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutDashOffset = donutCircumference - (stats.avgProgress / 100) * donutCircumference;

  const topbarMeta: Record<CommitteeTab, { title: string; subtitle: string; icon: React.ReactNode }> =
    {
      dashboard: {
        title: 'Dashboard Komite QCC',
        subtitle: 'Monitoring progres Circle sesuai penugasan PIC Unit AICON 2027.',
        icon: <Users className="h-5 w-5" />
      },
      monitoring: {
        title:
          detailPid && selectedCircle
            ? `Monitoring Circle · ${selectedCircle.participation.circleNameSnapshot}`
            : 'Monitoring Circle',
        subtitle: 'Pantau seluruh Circle binaan unit, deteksi bottleneck, dan periksa Risalah 8-Step (Read-Only).',
        icon: <Layers className="h-5 w-5" />
      },
    };

  const renderSidebarContent = (isMobile = false) => (
    <div className="relative flex flex-col h-full bg-[#4B1C75] text-white overflow-hidden select-none">
      {/* Top Brand */}
      <div className="px-5 pt-6 pb-4 flex items-center justify-between">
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

      {/* Navigation */}
      <nav className="px-3 space-y-1.5 relative z-10">
        {[
          { id: 'dashboard' as const, label: 'Dashboard', icon: Home },
          { id: 'monitoring' as const, label: 'Monitoring Circle', icon: Layers }
        ].map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'monitoring') {
                  openMonitoringDirectory();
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
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold shrink-0 ${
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

      {/* Bottom: User Profile Block + Konteks Penugasan Card */}
      <div className="mt-auto relative pt-6 pb-5 px-3.5 space-y-3">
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

        {/* User Profile Block (above Konteks Penugasan) */}
        <div className="relative z-10">
          {profileMenuOpen && (
            <div className="mb-2 rounded-xl bg-[#32114E] border border-white/15 p-1.5 shadow-xl space-y-1">
              <div className="px-2.5 py-1.5 text-[11px] text-white/65 font-mono border-b border-white/10 truncate">
                User: {user.username}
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

          <button
            type="button"
            onClick={() => setProfileMenuOpen(prev => !prev)}
            className="w-full flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-white/10 transition-colors text-left"
          >
            <div className="h-10 w-10 rounded-full bg-white/15 border border-white/25 flex items-center justify-center text-sm font-bold text-white shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-white truncate">{displayName}</div>
              <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white/95 mt-0.5 whitespace-nowrap">
                Komite QCC
              </span>
              <div className="text-[10px] text-white/80 truncate mt-0.5">Monitoring Only</div>
              <div className="text-[10px] text-white/65 truncate">PIC: {picUnitLabel}</div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-white/70 shrink-0 transition-transform ${
                profileMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        <div className="relative z-10 rounded-2xl bg-[#3D155F]/85 border border-white/15 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-white border-b border-white/15 pb-2">
            <Compass className="h-4 w-4 text-[#DDC9EB]" />
            <span>Konteks Penugasan</span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80">Periode</span>
              <span className="font-bold text-white">2026 – 2027</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80">Peran</span>
              <span className="font-bold text-white">Monitoring Only</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80 shrink-0">Unit (PIC)</span>
              <span className="font-bold text-white truncate">{picUnitLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#F1EAF8]/80 shrink-0">Total Circle</span>
              <span className="font-bold text-white">{scopedCircles.length} Circle</span>
            </div>
          </div>
        </div>
      </div>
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
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true">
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
              {topbarMeta[activeTab].icon}
            </div>

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#241B2B] leading-tight truncate">
                {topbarMeta[activeTab].title}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#756B7D] truncate">
                {topbarMeta[activeTab].subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Switcher PIC Unit saat Mode Simulasi (12 Unit × 15 Circle = 180 Circle) */}
            {dataSourceMode === 'demo' && (
              <UbeSelect
                value={demoPicUnit}
                onChange={val => {
                  setDemoPicUnit(val);
                  setUnitFilter('ALL');
                  setDepartmentFilter('ALL');
                  setDetailPid(null);
                  const found = COMMITTEE_UNIT_SPECS.find(s => s.picUnit === val);
                  setNotice(
                    found
                      ? `Menampilkan 15 Circle dummy Unit ${found.picUnit} (PIC: ${found.picName}).`
                      : `Menampilkan seluruh ${MOCK_ALL_COMMITTEE_CIRCLES.length} Circle dummy (12 Unit Usaha × 15 Circle).`
                  );
                }}
                ariaLabel="Pilih PIC Unit Simulasi"
                alignMenu="right"
                className="hidden sm:block w-52"
                buttonClassName="!h-9 !rounded-full !text-xs !font-bold !bg-[#F8F5FC]"
                options={[
                  { value: 'ALL', label: `Semua Unit (${MOCK_ALL_COMMITTEE_CIRCLES.length} Circle)` },
                  ...COMMITTEE_UNIT_SPECS.map(s => ({
                    value: s.picUnit,
                    label: `${s.picUnit} · ${s.picName.split(' ')[0]}`
                  }))
                ]}
              />
            )}

            {/* Simulasi (12 Unit × 15) vs Data Live Toggle */}
            <button
              type="button"
              onClick={() => {
                if (dataSourceMode === 'demo') {
                  if (!isGasBackendConfigured()) {
                    setNotice(
                      'Backend Google Sheets belum dikonfigurasi, tetap menampilkan data Simulasi Komite (12 Unit × 15 Circle).'
                    );
                    return;
                  }
                  setDetailPid(null);
                  setDataSourceMode('live');
                  setNotice('Beralih ke Data Live Google Sheets.');
                } else {
                  setDetailPid(null);
                  setDataSourceMode('demo');
                  setNotice(
                    activeDemoSpec
                      ? `Menampilkan data simulasi 15 Circle Unit ${activeDemoSpec.picUnit} (PIC: ${activeDemoSpec.picName}).`
                      : `Menampilkan data simulasi ${MOCK_ALL_COMMITTEE_CIRCLES.length} Circle (12 Unit Usaha).`
                  );
                }
              }}
              title={
                dataSourceMode === 'demo'
                  ? 'Sedang menampilkan Data Simulasi (15 Circle/Unit). Klik untuk beralih ke Data Live.'
                  : 'Sedang menampilkan Data Live Google Sheets. Klik untuk preview Data Simulasi 12 Unit × 15 Circle.'
              }
              className={`h-9 px-3 rounded-full border inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
                dataSourceMode === 'demo'
                  ? 'border-[#DDC9EB] bg-[#F1EAF8] text-[#4B1C75] hover:bg-[#E7D8F5]'
                  : 'border-[#E8E1EF] bg-[#F8F5FC] text-[#4B1C75] hover:bg-[#F1EAF8]'
              }`}
            >
              {dataSourceMode === 'demo' ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-[#8B3FC7] shrink-0" />
                  <span className="hidden md:inline">Simulasi ({scopedCircles.length})</span>
                </>
              ) : (
                <>
                  <Database className="h-3.5 w-3.5 text-[#4B1C75] shrink-0" />
                  <span className="hidden md:inline">Data Live</span>
                </>
              )}
            </button>

            {dataSourceMode === 'live' && assignedPicUnit === 'ALL' && (
              <UbeSelect
                value={unitFilter}
                onChange={val => {
                  setUnitFilter(val);
                  setDepartmentFilter('ALL');
                }}
                ariaLabel="Filter Unit PIC"
                alignMenu="right"
                className="hidden md:block w-44"
                buttonClassName="!h-9 !rounded-full !text-xs !font-bold !bg-[#F8F5FC]"
                options={[
                  { value: 'ALL', label: 'Semua Unit (PIC)' },
                  ...availablePicUnits.map(u => ({ value: u, label: u }))
                ]}
              />
            )}
            <button
              type="button"
              onClick={() => void loadCircles()}
              disabled={loading}
              title={
                dataSourceMode === 'demo'
                  ? 'Muat ulang data simulasi SSF'
                  : 'Refresh data dari Google Sheets'
              }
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
            title="Memuat Dashboard Komite QCC..."
            subtitle="Mengambil seluruh data Circle dan progres Risalah 8-Step dari Google Sheets"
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
          ) : activeTab === 'dashboard' ? (
            /* ======================== TAB 1: DASHBOARD KOMITE QCC ======================== */
            <div className="space-y-5">
              {/* Hero Banner */}
              <section className="relative rounded-2xl overflow-hidden shadow-md shadow-[#4B1C75]/15 min-h-[168px] sm:min-h-[192px] flex items-center bg-gradient-to-r from-[#32114E] via-[#4B1C75] to-[#3D155F] p-6 sm:p-8">
                {/* Restrained Primary Geometric Parallelograms */}
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 1120 260"
                  fill="none"
                  preserveAspectRatio="xMaxYMid slice"
                  aria-hidden="true"
                >
                  <path
                    d="M880 268L982 14H1082L980 268Z"
                    fill="#A77BCB"
                    fillOpacity="0.10"
                    stroke="#DDC9EB"
                    strokeOpacity="0.32"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M982 268L1054 88H1134L1062 268Z"
                    fill="#C5A4DD"
                    fillOpacity="0.12"
                    stroke="#F1EAF8"
                    strokeOpacity="0.38"
                    strokeWidth="1.5"
                  />
                </svg>

                <div className="relative z-10 max-w-xl space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-white/85 uppercase">
                      <span className="h-[2px] w-6 bg-white/80 rounded-full" />
                      <span>ADR INNOVATION CONVENTION 2027</span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      <Eye className="h-3 w-3" />
                      <span>Monitoring Read-Only</span>
                    </span>
                  </div>
                  <h2 className="text-2xl sm:text-[30px] font-extrabold text-white tracking-tight leading-tight">
                    Komite QCC — Monitoring Unit
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-md">
                    Pantau progres 8-Step, deteksi posisi bottleneck, dan tindak lanjuti Circle
                    pada unit <strong className="text-white">{picUnitLabel}</strong> secara
                    real-time.
                  </p>
                </div>
              </section>

              {/* 5 KPI Stat Cards: Total, Selesai (Hijau), On Track (Ube), Perlu Perhatian (Jingga), Terlambat (Merah) */}
              <section className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 shadow-2xs flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <span className="text-2xl font-extrabold text-[#241B2B] leading-none tabular-nums">
                      {stats.total}
                    </span>
                    <span className="text-[11px] font-bold text-[#241B2B] leading-tight">
                      Total Circle Unit
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#756B7D] leading-snug">
                    Unit {picUnitLabel}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 shadow-2xs flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                      <Award className="h-4 w-4" />
                    </div>
                    <span className="text-2xl font-extrabold text-[#16A36A] leading-none tabular-nums">
                      {stats.selesai}
                    </span>
                    <span className="text-[11px] font-bold text-[#241B2B] leading-tight">
                      Selesai
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#756B7D] leading-snug">
                    8/8 Step &amp; Lulus
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 shadow-2xs flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-[#F1EAF8] text-[#8B3FC7] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <span className="text-2xl font-extrabold text-[#8B3FC7] leading-none tabular-nums">
                      {stats.onTrack}
                    </span>
                    <span className="text-[11px] font-bold text-[#241B2B] leading-tight">
                      On Track
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#756B7D] leading-snug">
                    Berjalan lancar
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 shadow-2xs flex flex-col justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-[#FEF5E7] text-[#D9820B] flex items-center justify-center shrink-0">
                      <Clock className="h-4 w-4" />
                    </div>
                    <span className="text-2xl font-extrabold text-[#D9820B] leading-none tabular-nums">
                      {stats.perluPerhatian}
                    </span>
                    <span className="text-[11px] font-bold text-[#241B2B] leading-tight">
                      Perlu Perhatian
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#756B7D] leading-snug">
                    Ada revisi aktif
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 shadow-2xs flex flex-col justify-between gap-1.5 col-span-2 sm:col-span-1">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center shrink-0">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <span className="text-2xl font-extrabold text-[#DC4C5A] leading-none tabular-nums">
                      {stats.terlambat}
                    </span>
                    <span className="text-[11px] font-bold text-[#241B2B] leading-tight">
                      Terlambat
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#756B7D] leading-snug">
                    Belum mulai (0/8)
                  </div>
                </div>
              </section>

              {/* Prioritas Tindak Lanjut (Bottleneck Follow-Up Panel) */}
              <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-[#4B1C75]" />
                    <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                      Prioritas Tindak Lanjut
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-2.5 py-1 text-xs font-bold text-[#4B1C75]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>

                {priorityFollowUps.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] p-6 text-center text-xs font-semibold text-[#15803D]">
                    Seluruh Circle pada unit {picUnitLabel} telah selesai dan lulus review.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E8E1EF]">
                    {priorityFollowUps.map(({ circle, bottleneck }) => {
                      const pid = circle.participation.participationId;
                      const isCopied = copiedPid === pid;
                      const iconBg =
                        bottleneck.code === 'MANDEK_PESERTA'
                          ? 'bg-[#FDECEF] text-[#DC4C5A]'
                          : bottleneck.code === 'REVISI_AKTIF'
                          ? 'bg-[#FEF5E7] text-[#D9820B]'
                          : 'bg-[#F1EAF8] text-[#4B1C75]';

                      return (
                        <div
                          key={pid}
                          onClick={() => openCircleDetail(pid)}
                          className="py-3 first:pt-1 last:pb-1 flex items-center gap-3 hover:bg-[#F8F5FC] rounded-xl px-2 -mx-2 transition-colors cursor-pointer group"
                        >
                          <div
                            className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}
                          >
                            {bottleneck.code === 'MANDEK_PESERTA' ? (
                              <AlertTriangle className="h-4 w-4" />
                            ) : bottleneck.code === 'REVISI_AKTIF' ? (
                              <Clock className="h-4 w-4" />
                            ) : (
                              <MessageSquare className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-extrabold text-[#241B2B] group-hover:text-[#32114E] truncate">
                                {circle.participation.circleNameSnapshot}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${bottleneck.badgeCls}`}
                              >
                                {bottleneck.label}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#756B7D] truncate mt-0.5">
                              PIC: {bottleneck.targetPerson} ({bottleneck.targetRole}) ·{' '}
                              {bottleneck.reason}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={e => void handleCopyWaReminder(circle, e)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10.5px] font-bold shrink-0 transition-colors ${
                              isCopied
                                ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                                : 'border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75]'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Tersalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Salin WA</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Charts Row 2: Progres per Circle (Diagram Batang Horizontal) */}
              <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Layers className="h-5 w-5 text-[#4B1C75]" />
                    <div>
                      <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                        Progres per Circle – {picUnitLabel}
                      </h3>
                      <p className="text-[11px] text-[#756B7D]">
                        Urut dari progres tertinggi · warna batang mengikuti status Circle
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[10.5px] font-semibold text-[#756B7D]">
                    {[
                      { label: 'Selesai', color: '#16A36A' },
                      { label: 'On Track', color: '#8B3FC7' },
                      { label: 'Perlu Perhatian', color: '#D9820B' },
                      { label: 'Terlambat', color: '#DC4C5A' }
                    ].map(lg => (
                      <span key={lg.label} className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: lg.color }} />
                        <span>{lg.label}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {circleProgressRanking.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E8E1EF] bg-[#F8F5FD] p-6 text-center text-xs text-[#756B7D]">
                    Belum ada Circle pada unit {picUnitLabel}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2.5">
                    {circleProgressRanking.map(({ circle, health }) => {
                      const barColor =
                        health.status === 'SELESAI'
                          ? '#16A36A'
                          : health.status === 'ON_TRACK'
                          ? '#8B3FC7'
                          : health.status === 'PERLU_PERHATIAN'
                          ? '#D9820B'
                          : '#DC4C5A';
                      return (
                        <button
                          key={circle.participation.participationId}
                          type="button"
                          onClick={() => openCircleDetail(circle.participation.participationId)}
                          className="group flex items-center gap-3 rounded-lg px-1.5 py-1 -mx-1.5 text-left hover:bg-[#F8F5FC] transition-colors"
                        >
                          <span className="w-28 sm:w-32 shrink-0 text-xs font-bold text-[#241B2B] truncate group-hover:text-[#32114E]">
                            {circle.participation.circleNameSnapshot}
                          </span>
                          <div className="flex-1 h-4 rounded-md bg-[#F1EAF8] overflow-hidden">
                            <div
                              className="h-full rounded-md transition-all duration-700"
                              style={{
                                width: `${health.progressPct > 0 ? Math.max(4, health.progressPct) : 0}%`,
                                backgroundColor: barColor
                              }}
                            />
                          </div>
                          <span className="w-16 shrink-0 text-right text-[11px] font-extrabold text-[#241B2B] tabular-nums">
                            {health.progressPct}%{' '}
                            <span className="font-semibold text-[#756B7D]">({health.stepsDone}/8)</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Full-Width Monitoring Circle & Bottleneck Table */}
              <section className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden">
                <div className="px-5 py-4 flex items-center justify-between gap-3 border-b border-[#E8E1EF]">
                  <div className="flex items-center gap-2.5">
                    <Layers className="h-5 w-5 text-[#4B1C75]" />
                    <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                      Monitoring Circle &amp; Posisi Bottleneck – {picUnitLabel}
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
                          <th className="py-3 px-3">Posisi / Bottleneck</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 pl-3 pr-5 text-right">Tindak Lanjut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E1EF] text-xs">
                        {scopedCircles.slice(0, 15).map((item, idx) => {
                          const h = getCircleHealth(item);
                          const bn = getCircleBottleneck(item);
                          const isCopied = copiedPid === item.participation.participationId;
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
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${bn.badgeCls}`}
                                >
                                  <span>{bn.label}</span>
                                </span>
                              </td>
                              <td className="py-3.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${h.badgeCls}`}
                                >
                                  {h.status === 'SELESAI' && <Check className="h-3 w-3" />}
                                  {h.status === 'ON_TRACK' && (
                                    <CheckCircle2 className="h-3 w-3" />
                                  )}
                                  {h.status === 'PERLU_PERHATIAN' && <Clock className="h-3 w-3" />}
                                  {h.status === 'TERLAMBAT' && (
                                    <AlertTriangle className="h-3 w-3" />
                                  )}
                                  <span>{h.label}</span>
                                </span>
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={e => void handleCopyWaReminder(item, e)}
                                    title={`Salin template pengingat WhatsApp untuk ${item.participation.circleNameSnapshot}`}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                                      isCopied
                                        ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                                        : 'border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75]'
                                    }`}
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="h-3 w-3" />
                                        <span>Tersalin</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" />
                                        <span>Salin WA</span>
                                      </>
                                    )}
                                  </button>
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

              {/* Bottom Section: Posisi Bottleneck (Diagram Batang Horizontal) */}
              <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <BarChart2 className="h-5 w-5 text-[#4B1C75]" />
                    <div>
                      <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                        Posisi Bottleneck
                      </h3>
                      <p className="text-[11px] text-[#756B7D]">
                        Di tangan siapa progres Circle sedang tertahan
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {bottleneckSummary.map(item => (
                    <div key={item.code} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 font-semibold text-[#241B2B]">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span>{item.label}</span>
                          {item.holder !== '-' && (
                            <span className="rounded-full bg-[#F8F5FC] border border-[#E8E1EF] px-1.5 py-0.5 text-[9.5px] font-bold text-[#756B7D]">
                              {item.holder}
                            </span>
                          )}
                        </span>
                        <span className="font-extrabold text-[#241B2B] tabular-nums">
                          {item.count}{' '}
                          <span className="font-semibold text-[#756B7D]">
                            ({formatPctId(item.count, stats.total)})
                          </span>
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-[#F1EAF8] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${item.count > 0 ? Math.max(6, (item.count / item.maxCount) * 100) : 0}%`,
                            backgroundColor: item.color
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Timeline Program */}
              <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-5 w-5 text-[#4B1C75] shrink-0" aria-hidden="true" />
                  <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                    Timeline Program
                  </h3>
                </div>

                <div className="pt-2 grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3 items-stretch">
                  {PROGRAM_TIMELINE_STAGES.map((stage, idx) => {
                    const activeTimelineStageIndex =
                      stats.total > 0 && stats.selesai === stats.total ? 4 : 2;
                    const isCompleted = stage.index < activeTimelineStageIndex;
                    const isActive = stage.index === activeTimelineStageIndex;

                    return (
                      <button
                        key={stage.num}
                        type="button"
                        onClick={() => setSelectedTimelineModal(stage)}
                        className={`relative rounded-2xl border p-3.5 shadow-2xs flex flex-col justify-between gap-1.5 text-left transition-all hover:border-[#8B3FC7] hover:shadow-md cursor-pointer group ${
                          idx === PROGRAM_TIMELINE_STAGES.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                        } ${
                          isActive
                            ? 'border-[#8B3FC7] bg-[#F8F5FD]'
                            : isCompleted
                              ? 'border-[#DDC9EB] bg-white'
                              : 'border-[#E8E1EF] bg-white'
                        }`}
                      >
                        {isActive && (
                          <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#8B3FC7] px-2.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap shadow-xs">
                            Tahap Saat Ini
                          </span>
                        )}

                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-8 w-8 rounded-lg shrink-0 flex items-center justify-center text-xs font-extrabold tabular-nums transition-colors ${
                              isActive
                                ? 'bg-[#8B3FC7] text-white'
                                : isCompleted
                                  ? 'bg-[#4B1C75] text-white'
                                  : 'bg-[#F1EAF8] text-[#4B1C75]'
                            }`}
                          >
                            {isCompleted ? <Check className="h-4 w-4 stroke-[2.5]" /> : stage.num}
                          </span>

                          <span className="text-[11px] sm:text-[12px] font-bold text-[#241B2B] group-hover:text-[#32114E] leading-tight min-w-0">
                            {stage.title}
                          </span>
                        </div>

                        <div
                          className={`text-[10.5px] leading-snug ${
                            isActive ? 'text-[#4B1C75] font-medium' : 'text-[#756B7D]'
                          }`}
                        >
                          {stage.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          ) : activeTab === 'monitoring' ? (
            /* ======================== TAB 2: MONITORING CIRCLE ======================== */
            <div className="space-y-5">
              {!detailPid ? (
                <>
                  {/* Filter, Sort & View Controls */}
                  <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(190px,1.35fr)_minmax(145px,1fr)_minmax(130px,0.85fr)_minmax(180px,1.15fr)_auto] gap-2.5 sm:gap-3 items-center">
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

                    <UbeSelect
                      value={departmentFilter}
                      onChange={setDepartmentFilter}
                      ariaLabel="Filter Departemen"
                      className="w-full"
                      options={[
                        { value: 'ALL', label: 'Semua Departemen' },
                        ...availableDepartments.map(d => ({ value: d, label: d }))
                      ]}
                    />

                    <UbeSelect
                      value={statusFilter}
                      onChange={v => setStatusFilter(v as 'ALL' | CircleHealthStatus)}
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

                    <UbeSelect
                      value={sortBy}
                      onChange={v =>
                        setSortBy(
                          v as 'progress_desc' | 'progress_asc' | 'name_asc' | 'id_asc'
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
                          setStatusFilter('ALL');
                        }}
                        className="rounded-xl bg-[#F1EAF8] hover:bg-[#DDC9EB] text-[#4B1C75] px-4 py-2 text-xs font-bold"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : viewMode === 'grid' ? (
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      {paginatedCircles.map(item => {
                        const h = getCircleHealth(item);
                        const bn = getCircleBottleneck(item);
                        const isCopied = copiedPid === item.participation.participationId;
                        const cardStatusLabel =
                          h.status === 'PERLU_PERHATIAN' ? 'Perlu Revisi' : h.label;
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
                                      <span>Tersalin</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-2.5 w-2.5" />
                                      <span>Salin WA</span>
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
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                              <th className="py-3 pl-5 pr-3">Nama Circle</th>
                              <th className="py-3 px-3">ID Circle</th>
                              <th className="py-3 px-3">Departemen</th>
                              <th className="py-3 px-3">Leader</th>
                              <th className="py-3 px-3">Anggota</th>
                              <th className="py-3 px-3 min-w-[140px]">Progres 8-Step</th>
                              <th className="py-3 px-3">Posisi / Bottleneck</th>
                              <th className="py-3 px-3">Status</th>
                              <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E1EF] text-xs">
                            {paginatedCircles.map(item => {
                              const h = getCircleHealth(item);
                              const bn = getCircleBottleneck(item);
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
                                  <td className="py-3.5 px-3 font-mono font-bold text-[#4B1C75]">
                                    {item.participation.circleId}
                                  </td>
                                  <td className="py-3.5 px-3 text-[#756B7D]">
                                    {item.participation.departemen || '-'}
                                  </td>
                                  <td className="py-3.5 px-3 font-semibold text-[#241B2B]">
                                    {item.leaderEmployee?.namaLengkap || '-'}
                                  </td>
                                  <td className="py-3.5 px-3 text-[#756B7D]">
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
                                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${bn.badgeCls}`}
                                    >
                                      {bn.label}
                                    </span>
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
                                          <span>Tersalin</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-3 w-3" />
                                          <span>Salin WA</span>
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
                                getCircleBottleneck(selectedCircle).badgeCls
                              }`}
                            >
                              {getCircleBottleneck(selectedCircle).label}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyWaReminder(selectedCircle)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-3.5 py-1.5 text-xs font-bold shadow-xs transition-colors"
                            >
                              {copiedPid === selectedCircle.participation.participationId ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Pengingat WA Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Salin Pengingat WA</span>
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

                      {/* Risalah 8-Step — Pure Read-Only Monitoring */}
                      <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-base font-extrabold text-[#241B2B]">
                              Dokumen Risalah 8-Step (Monitoring Read-Only)
                            </h3>
                            <p className="text-xs text-[#756B7D]">
                              Komite QCC dapat memeriksa dokumen aktif, riwayat versi, dan catatan
                              review Fasilitator tanpa mengubah status approval.
                            </p>
                          </div>
                          <span className="rounded-full bg-[#F1EAF8] px-3 py-1 text-xs font-bold text-[#4B1C75]">
                            {countUploadedSteps(selectedCircle.files)}/8 Step Terisi
                          </span>
                        </div>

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
                                      <div className="text-xs font-extrabold text-[#241B2B]">
                                        {STEP_TITLES[stepNum]}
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
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#E8E1EF] px-2 py-2 grid grid-cols-2 gap-1 shadow-lg">
        {[
          { id: 'dashboard' as const, label: 'Dashboard', icon: Home },
          { id: 'monitoring' as const, label: 'Monitoring', icon: Layers }
        ].map(item => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                item.id === 'monitoring' ? openMonitoringDirectory() : setActiveTab(item.id)
              }
              className={`flex flex-col items-center gap-1 py-1.5 rounded-xl text-[10px] font-bold ${
                active ? 'text-[#4B1C75] bg-[#F1EAF8]' : 'text-[#756B7D]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Timeline Stage Detail Modal */}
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
                <div className="h-10 w-10 rounded-xl bg-[#4B1C75] text-white flex items-center justify-center text-sm font-extrabold shrink-0">
                  {selectedTimelineModal.num}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-extrabold text-[#241B2B] truncate">
                    {selectedTimelineModal.title}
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
                  {selectedTimelineModal.index === 1 &&
                    'Tahap awal pendaftaran dan verifikasi identitas Circle, Leader, Facilitator, serta anggota tim konvensi AICON 2027.'}
                  {selectedTimelineModal.index === 2 &&
                    'Penyusunan dokumen Risalah 8-Step PDCA secara bertahap (Step 1 s.d. Step 8) oleh Circle dengan pendampingan Fasilitator.'}
                  {selectedTimelineModal.index === 3 &&
                    'Sesi review, bimbingan, dan penjadwalan pendampingan khusus yang diatur oleh Komite QCC HC untuk memastikan kesiapan dokumen Circle.'}
                  {selectedTimelineModal.index === 4 &&
                    'Penilaian kelayakan risalah dan presentasi seleksi babak awal oleh panel juri ahli AICON 2027.'}
                  {selectedTimelineModal.index === 5 &&
                    'Konvensi puncak presentasi final dan pengumuman peraih penghargaan inovasi terbaik AICON 2027.'}
                </p>
              </div>

              {selectedTimelineModal.index === 3 ? (
                <div className="rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#4B1C75]">
                      <Calendar className="h-4 w-4" />
                      <span>Jadwal Pendampingan (Komite QCC HC)</span>
                    </div>
                    <span className="inline-flex items-center rounded-full bg-[#E8F8F0] text-[#15803D] px-2.5 py-0.5 text-[10.5px] font-bold">
                      Resmi Ditetapkan
                    </span>
                  </div>

                  <p className="text-[11.5px] text-[#756B7D] leading-relaxed">
                    Jadwal dan sesi pendampingan khusus ini diatur langsung oleh Komite QCC HC untuk Unit <strong>{picUnitLabel}</strong>.
                  </p>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-[#241B2B]">
                      Pilih Tanggal Pendampingan HC:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={pendampinganDate}
                        onChange={e => setPendampinganDate(e.target.value)}
                        className="h-10 rounded-xl border border-[#E8E1EF] bg-white px-3 text-xs font-bold text-[#241B2B] focus:border-[#8B3FC7] focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            localStorage.setItem(PENDAMPINGAN_STORAGE_KEY, pendampinganDate);
                          } catch {
                            // ignore storage errors
                          }
                          setPendampinganNotice(`Jadwal pendampingan berhasil disimpan pada tanggal ${pendampinganDate}.`);
                          setTimeout(() => setPendampinganNotice(null), 4000);
                        }}
                        className="rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-4 py-2 text-xs font-bold transition-colors shadow-xs"
                      >
                        Simpan Jadwal
                      </button>
                    </div>
                  </div>

                  {pendampinganNotice && (
                    <div className="rounded-lg bg-[#E8F8F0] border border-[#BBF7D0] p-2.5 text-xs font-semibold text-[#15803D]">
                      {pendampinganNotice}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] p-4 space-y-2">
                  <div className="text-xs font-bold text-[#241B2B]">Status Pelaksanaan</div>
                  <div className="text-xs text-[#756B7D] leading-relaxed">
                    {selectedTimelineModal.index < (stats.total > 0 && stats.selesai === stats.total ? 4 : 2)
                      ? 'Tahap ini telah selesai dijalankan oleh seluruh Circle pada unit ini.'
                      : selectedTimelineModal.index === (stats.total > 0 && stats.selesai === stats.total ? 4 : 2)
                      ? 'Tahap aktif saat ini yang sedang berjalan.'
                      : 'Tahap berikutnya dalam rangkaian konvensi AICON 2027.'}
                  </div>
                </div>
              )}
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
    </div>
  );
};
