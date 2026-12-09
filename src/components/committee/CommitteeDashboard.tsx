// src/components/committee/CommitteeDashboard.tsx
// Dashboard Komite QCC — AICON 2027 Ube Purple Enterprise.
// 4 Tabs: Dashboard (Overview matching mockup), Monitoring Circle (Card Grid/List + Detail & Inline Step Review),
// Rekap Progres (Department Summary + 8-Step Matrix), and Laporan & Evaluasi (Audit Log + CSV Export).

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
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Globe,
  Home,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  List,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Presentation,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import { AiconLogo } from '../AiconLogo';
import { UbeLoadingState } from '../common/UbeLoadingState';
import { UbeSelect } from '../common/UbeSelect';
import { SS_PIC_UNITS, resolvePicUnit } from '../../utils/committeeUnits';
import { CircleUser } from '../../types/circle';
import {
  gasGetReviewerCircles,
  gasSubmitReviewerDecision,
  type GasEvidenceFile,
  type GasReviewRecord,
  type GasReviewerCircleItem
} from '../../services/gasApi';

interface CommitteeDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
}

type CommitteeTab = 'dashboard' | 'monitoring' | 'rekap' | 'laporan';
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
  const latestDh = getLatestReviewByType(circle.reviews, 'DEPT_HEAD_APPROVAL');
  const latestFac = getLatestReviewByType(circle.reviews, 'FACILITATOR_REVIEW');
  const latestCom = getLatestReviewByType(circle.reviews, 'COMMITTEE_REVIEW');

  if (latestDh?.decision === 'APPROVED' || stepsDone >= 8) {
    return {
      status: 'SELESAI',
      label: 'Selesai',
      badgeCls: 'bg-[#F2E8FC] text-[#6A1B9A] border-[#DFC7F7]',
      stepsDone,
      progressPct
    };
  }

  if (
    latestDh?.decision === 'PERLU_REVISI' ||
    latestDh?.decision === 'REJECTED' ||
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
    badgeCls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]',
    stepsDone,
    progressPct
  };
}

function getDecisionStatusBadge(circle: GasReviewerCircleItem): { label: string; cls: string } {
  const latestDh = getLatestReviewByType(circle.reviews, 'DEPT_HEAD_APPROVAL');
  const latestFac = getLatestReviewByType(circle.reviews, 'FACILITATOR_REVIEW');
  const latestCom = getLatestReviewByType(circle.reviews, 'COMMITTEE_REVIEW');

  if (latestDh?.decision === 'APPROVED') {
    return { label: 'Disetujui Dept Head', cls: 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]' };
  }
  if (
    latestDh?.decision === 'PERLU_REVISI' ||
    latestFac?.decision === 'PERLU_REVISI' ||
    latestCom?.decision === 'PERLU_REVISI'
  ) {
    return { label: 'Perlu Revisi', cls: 'bg-[#FEF5E7] text-[#B45309] border-[#FDE68A]' };
  }
  if (latestCom?.decision === 'LULUS_REVIEW') {
    return { label: 'Sudah Direview Komite', cls: 'bg-[#F2E8FC] text-[#6A1B9A] border-[#DFC7F7]' };
  }
  if (latestFac?.decision === 'LULUS_REVIEW') {
    return { label: 'Lulus Review Fasilitator', cls: 'bg-[#F2E8FC] text-[#6A1B9A] border-[#DFC7F7]' };
  }
  return { label: 'Menunggu Review', cls: 'bg-[#F8F5FC] text-[#746A80] border-[#E8E0EF]' };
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
  const displayName = user.circleName || user.username || 'Komite QCC';
  const initials = getInitials(displayName);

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

  // Rekap Progres filters
  const [rekapTypeFilter, setRekapTypeFilter] = useState<string>('ALL');
  const [rekapStatusFilter, setRekapStatusFilter] = useState<'ALL' | CircleHealthStatus>('ALL');

  // Laporan sub-tab & filter
  const [laporanSubTab, setLaporanSubTab] = useState<'periodik' | 'evaluasi' | 'temuan'>('periodik');
  const [reportRoleFilter, setReportRoleFilter] = useState<string>('ALL');

  // Per-step comment for inline Committee Verification
  const [stepComments, setStepComments] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Inline Drive preview modal
  const [previewFile, setPreviewFile] = useState<{
    fileId: string;
    fileName: string;
    viewUrl: string;
    step: number;
  } | null>(null);

  const loadCircles = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await gasGetReviewerCircles({
      employeeId: user.leaderEmployeeId || user.username || 'COMMITTEE',
      role: 'COMMITTEE'
    });
    setLoading(false);

    if (!res.ok || !res.data) {
      setErrorMsg(
        res.error ||
          'Gagal memuat data Circle Komite dari Google Sheets. Pastikan Google Apps Script sudah di-redeploy versi terbaru.'
      );
      return;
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
  };

  useEffect(() => {
    void loadCircles();
  }, [user.username]);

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

  // Activity stream (uploads + reviews across all circles)
  const recentActivities = useMemo(() => {
    type ActivityItem = {
      id: string;
      participationId: string;
      circleName: string;
      title: string;
      actor: string;
      timestamp: string;
      kind: 'upload' | 'review_ok' | 'review_rev';
    };

    const list: ActivityItem[] = [];

    scopedCircles.forEach(c => {
      const pid = c.participation.participationId;
      const cname = c.participation.circleNameSnapshot;

      c.files.forEach(f => {
        list.push({
          id: `file-${f.evidenceId || f.fileId || `${pid}-${f.step}-${f.fileName}`}`,
          participationId: pid,
          circleName: cname,
          title: `${cname} – Step ${f.step || 1} diunggah`,
          actor: f.uploadedBy ? `Oleh ${f.uploadedBy}` : 'Oleh Tim Circle',
          timestamp: f.uploadedAt || '',
          kind: 'upload'
        });
      });

      c.reviews.forEach(r => {
        const isRev = r.decision === 'PERLU_REVISI' || r.decision === 'REJECTED';
        list.push({
          id: `rev-${r.recordId}`,
          participationId: pid,
          circleName: cname,
          title: isRev
            ? `${cname} – Revisi ${r.versionId || 'Risalah'}`
            : `${cname} – Catatan review baru`,
          actor: `Oleh ${r.actorName || r.actorRole}`,
          timestamp: r.timestamp || '',
          kind: isRev ? 'review_rev' : 'review_ok'
        });
      });
    });

    list.sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tb - ta;
    });

    return list.slice(0, 4);
  }, [scopedCircles]);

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

  // Rekap per Departemen
  const departmentSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        departemen: string;
        total: number;
        selesai: number;
        onTrack: number;
        perluPerhatian: number;
        terlambat: number;
        totalPct: number;
      }
    >();

    scopedCircles.forEach(c => {
      const dept = String(c.participation.departemen || 'Belum Ditentukan').trim();
      const entry = map.get(dept) || {
        departemen: dept,
        total: 0,
        selesai: 0,
        onTrack: 0,
        perluPerhatian: 0,
        terlambat: 0,
        totalPct: 0
      };
      const h = getCircleHealth(c);
      entry.total += 1;
      entry.totalPct += h.progressPct;
      if (h.status === 'SELESAI') entry.selesai += 1;
      else if (h.status === 'ON_TRACK') entry.onTrack += 1;
      else if (h.status === 'PERLU_PERHATIAN') entry.perluPerhatian += 1;
      else entry.terlambat += 1;
      map.set(dept, entry);
    });

    return Array.from(map.values())
      .map(e => ({ ...e, avgPct: e.total > 0 ? Math.round(e.totalPct / e.total) : 0 }))
      .sort((a, b) => b.avgPct - a.avgPct);
  }, [scopedCircles]);

  // Filtered circles for Tab 3: Rekap Progres
  const rekapCircles = useMemo(() => {
    return scopedCircles.filter(c => {
      if (rekapTypeFilter !== 'ALL') {
        const cls = String(c.participation.classification || '').trim();
        if (cls !== rekapTypeFilter) return false;
      }
      if (rekapStatusFilter !== 'ALL') {
        if (getCircleHealth(c).status !== rekapStatusFilter) return false;
      }
      return true;
    });
  }, [scopedCircles, rekapTypeFilter, rekapStatusFilter]);

  const rekapStats = useMemo(() => {
    const total = rekapCircles.length;
    let selesai = 0;
    let onTrack = 0;
    let perluPerhatian = 0;
    let terlambat = 0;
    let totalPct = 0;

    rekapCircles.forEach(c => {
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
      perluPerhatian,
      terlambat,
      avgProgress: total > 0 ? Math.round(totalPct / total) : 0
    };
  }, [rekapCircles]);

  // Average completion percentage per Step 1..8 across rekapCircles
  const rekapStepAverages = useMemo(() => {
    const total = rekapCircles.length;
    return [1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
      if (total === 0) return { step: stepNum, pct: 0 };
      let doneCount = 0;
      rekapCircles.forEach(c => {
        if (c.files.some(f => Number(f.step || 0) === stepNum)) {
          doneCount += 1;
        }
      });
      return { step: stepNum, pct: Math.round((doneCount / total) * 100) };
    });
  }, [rekapCircles]);

  // 7-month trend line computed from actual upload dates (or smooth baseline to current avg)
  const rekapTrendPoints = useMemo(() => {
    const months = [
      { label: 'Jul 26', year: 2026, month: 6 },
      { label: 'Agu 26', year: 2026, month: 7 },
      { label: 'Sep 26', year: 2026, month: 8 },
      { label: 'Okt 26', year: 2026, month: 9 },
      { label: 'Nov 26', year: 2026, month: 10 },
      { label: 'Des 26', year: 2026, month: 11 },
      { label: 'Jan 27', year: 2027, month: 0 }
    ];

    const total = rekapCircles.length;
    if (total === 0) {
      return months.map(m => ({ label: m.label, pct: 0 }));
    }

    const byDate = months.map(m => {
      const endOfMonth = new Date(m.year, m.month + 1, 0, 23, 59, 59).getTime();
      let sumPct = 0;
      rekapCircles.forEach(c => {
        const stepSet = new Set<number>();
        c.files.forEach(f => {
          const ts = f.uploadedAt ? new Date(f.uploadedAt).getTime() : 0;
          const s = Number(f.step || 0);
          if (s >= 1 && s <= 8 && (ts === 0 || ts <= endOfMonth)) {
            stepSet.add(s);
          }
        });
        sumPct += Math.round((stepSet.size / 8) * 100);
      });
      return { label: m.label, pct: Math.round(sumPct / total) };
    });

    // Ensure final point matches live average progress
    if (byDate.length > 0) {
      byDate[byDate.length - 1] = {
        label: byDate[byDate.length - 1].label,
        pct: rekapStats.avgProgress
      };
    }
    return byDate;
  }, [rekapCircles, rekapStats.avgProgress]);

  // Focus Circle for Ringkasan callout (lowest progress circle)
  const rekapFocusCircle = useMemo(() => {
    if (rekapCircles.length === 0) return null;
    const sorted = [...rekapCircles].sort(
      (a, b) => getCircleHealth(a).progressPct - getCircleHealth(b).progressPct
    );
    const target = sorted[0];
    const h = getCircleHealth(target);
    return {
      name: target.participation.circleNameSnapshot,
      stepText: h.stepsDone > 0 ? `Step ${h.stepsDone}` : 'Step 1 (Belum Mulai)'
    };
  }, [rekapCircles]);

  // All reviews across scoped circles for Laporan & Evaluasi
  const allReports = useMemo(() => {
    const rows: Array<{
      record: GasReviewRecord;
      circleName: string;
      circleId: string;
      departemen: string;
      participationId: string;
    }> = [];

    scopedCircles.forEach(c => {
      c.reviews.forEach(r => {
        if (reportRoleFilter !== 'ALL' && String(r.actorRole) !== reportRoleFilter) return;
        rows.push({
          record: r,
          circleName: c.participation.circleNameSnapshot,
          circleId: c.participation.circleId,
          departemen: c.participation.departemen || '-',
          participationId: c.participation.participationId
        });
      });
    });

    rows.sort((a, b) => {
      const ta = a.record.timestamp ? new Date(a.record.timestamp).getTime() : 0;
      const tb = b.record.timestamp ? new Date(b.record.timestamp).getTime() : 0;
      return tb - ta;
    });

    return rows;
  }, [scopedCircles, reportRoleFilter]);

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

  const handleCommitteeDecision = async (
    decision: 'LULUS_REVIEW' | 'PERLU_REVISI',
    stepNum: number
  ) => {
    if (!selectedCircle) return;
    const note = String(stepComments[stepNum] || '').trim();
    if (decision === 'PERLU_REVISI' && !note) {
      setNotice(
        `Harap isi catatan revisi pada Step ${stepNum} agar Circle mengetahui bagian yang perlu diperbaiki.`
      );
      return;
    }

    const stepLabel = `Step ${stepNum} - ${STEP_TITLES[stepNum]}`;
    setSubmitting(true);
    setNotice(null);
    const res = await gasSubmitReviewerDecision({
      participationId: selectedCircle.participation.participationId,
      role: 'COMMITTEE',
      decision,
      comment: note || `Step ${stepNum} telah direview oleh Komite.`,
      actorId: user.leaderEmployeeId || user.username,
      actorName: displayName,
      stepLabel
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.record) {
      setNotice(res.error || 'Gagal menyimpan catatan review ke Google Sheets.');
      return;
    }

    const newRecord = res.data.record;
    setCircles(prev =>
      prev.map(c =>
        c.participation.participationId === selectedCircle.participation.participationId
          ? { ...c, reviews: [...c.reviews, newRecord] }
          : c
      )
    );
    setStepComments(prev => ({ ...prev, [stepNum]: '' }));
    setNotice(
      `Review "${decision === 'PERLU_REVISI' ? 'Perlu Revisi' : 'Lulus Review'}" untuk ${selectedCircle.participation.circleNameSnapshot} (${stepLabel}) berhasil disimpan.`
    );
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
      'Status'
    ];

    const lines = [headers.join(',')];
    scopedCircles.forEach((c, idx) => {
      const h = getCircleHealth(c);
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
        h.label
      ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`);
      lines.push(row.join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-komite-qcc-aicon-2027.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('File CSV rekap Komite QCC berhasil diunduh.');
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
        subtitle: 'Daftar Circle binaan unit kerja dan akses verifikasi Risalah 8-Step.',
        icon: <Layers className="h-5 w-5" />
      },
      rekap: {
        title: 'Rekap Progres Komite QCC',
        subtitle: 'Rekapitulasi progres pelaksanaan Circle dan capaian 8-Step sesuai penugasan Unit.',
        icon: <BarChart2 className="h-5 w-5" />
      },
      laporan: {
        title: 'Laporan & Evaluasi Komite QCC',
        subtitle: 'Rekapitulasi hasil monitoring, evaluasi capaian, dan rekomendasi tindak lanjut program QCC.',
        icon: <FileText className="h-5 w-5" />
      }
    };

  const renderSidebarContent = (isMobile = false) => (
    <div
      className="relative flex flex-col h-full text-white overflow-hidden select-none"
      style={{
        background: 'linear-gradient(180deg, #4B1A74 0%, #3E1263 58%, #340D55 100%)'
      }}
    >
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

      {/* User Profile Block */}
      <div className="px-4 pb-4">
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
                Komite QCC
              </span>
              <div className="text-[10px] text-white/65 truncate mt-0.5">PIC: {picUnitLabel}</div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-white/70 shrink-0 transition-transform ${
                profileMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {profileMenuOpen && (
            <div className="mt-1.5 rounded-xl bg-[#2E0B4B] border border-white/15 p-1.5 shadow-xl space-y-1">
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
                <Globe className="h-3.5 w-3.5 text-[#D8B4FE]" />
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

      {/* Navigation (4 Items matching mockup) */}
      <nav className="px-3 space-y-1.5 relative z-10">
        {[
          { id: 'dashboard' as const, label: 'Dashboard', icon: Home },
          { id: 'monitoring' as const, label: 'Monitoring Circle', icon: Layers },
          { id: 'rekap' as const, label: 'Rekap Progres', icon: BarChart2 },
          { id: 'laporan' as const, label: 'Laporan & Evaluasi', icon: FileText }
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
                  ? 'bg-[#8B35C9] text-white shadow-md shadow-black/20'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'monitoring' && scopedCircles.length > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white/10 text-white/85'
                  }`}
                >
                  {scopedCircles.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Neon Accent + Konteks Penugasan Card */}
      <div className="mt-auto relative pt-16 pb-5 px-3.5">
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-40 opacity-85"
          fill="none"
        >
          <defs>
            <linearGradient id="committeeNeonGlow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E879F9" stopOpacity="0.9" />
              <stop offset="60%" stopColor="#A855F7" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#6B21A8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M 10 160 L 116 32 L 240 32"
            stroke="url(#committeeNeonGlow)"
            strokeWidth="2.5"
          />
          <polygon points="10,160 116,32 240,32 240,160" fill="#7E22CE" fillOpacity="0.16" />
        </svg>

        <div className="relative z-10 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-white border-b border-white/15 pb-2">
            <Compass className="h-4 w-4 text-[#E9D5FF]" />
            <span>Konteks Penugasan</span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/70">Periode</span>
              <span className="font-bold text-white">2026 – 2027</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/70">Komite</span>
              <span className="font-bold text-white">QCC</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/70 shrink-0">Unit (PIC)</span>
              <span className="font-bold text-white truncate">{picUnitLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F5FC] text-[#211333]">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:block w-[236px] shrink-0 sticky top-0 h-screen z-30 shadow-lg shadow-[#4B1A74]/15">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#211333]/50 backdrop-blur-xs"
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
        <header className="sticky top-0 z-20 h-[68px] bg-white/95 backdrop-blur-xs border-b border-[#E8E0EF] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#E8E0EF] bg-[#F8F5FC] text-[#541A83] hover:bg-[#F2E8FC]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="h-10 w-10 rounded-xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center shrink-0">
              {topbarMeta[activeTab].icon}
            </div>

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#211333] leading-tight truncate">
                {topbarMeta[activeTab].title}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#746A80] truncate">
                {topbarMeta[activeTab].subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {assignedPicUnit === 'ALL' && (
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
              title="Refresh data dari Google Sheets"
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-full border border-[#E8E0EF] bg-[#F8F5FC] hover:bg-[#F2E8FC] text-[#541A83] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={onGoToPublic}
              title="Kembali ke Website AICON 2027"
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-full border border-[#E8E0EF] bg-[#F8F5FC] hover:bg-[#F2E8FC] text-[#541A83] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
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
          <div className="bg-[#F2E8FC] border-b border-[#DFC7F7] px-4 sm:px-6 lg:px-8 py-2.5 text-xs text-[#541A83]">
            <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
              <span className="font-semibold">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="p-1 rounded-lg hover:bg-white/60 text-[#541A83]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Detached Full-Screen Freeze Loading Overlays */}
        {loading && (
          <UbeLoadingState
            variant="overlay"
            title="Memuat Dashboard Komite QCC..."
            subtitle="Mengambil seluruh data Circle dan progres Risalah 8-Step dari Google Sheets"
          />
        )}
        {submitting && (
          <UbeLoadingState
            variant="overlay"
            title="Menyimpan Catatan Review Komite..."
            subtitle="Mengirim feedback review ke Google Sheets"
          />
        )}

        {/* Main Workspace Container */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
          {errorMsg ? (
            <div className="max-w-lg mx-auto rounded-2xl border border-[#FECDD3] bg-white p-8 text-center space-y-3 shadow-2xs">
              <div className="h-12 w-12 rounded-2xl bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center mx-auto">
                <AlertCircle className="h-6 w-6" />
              </div>
              <div className="text-sm font-bold text-[#211333]">{errorMsg}</div>
              <button
                type="button"
                onClick={() => void loadCircles()}
                className="rounded-xl bg-[#7626A8] hover:bg-[#5E1D87] text-white px-5 py-2.5 text-xs font-bold transition-colors"
              >
                Coba Lagi
              </button>
            </div>
          ) : activeTab === 'dashboard' ? (
            /* ======================== TAB 1: DASHBOARD KOMITE QCC ======================== */
            <div className="space-y-5">
              {/* Hero Banner */}
              <section className="relative rounded-2xl overflow-hidden shadow-md shadow-[#4B1A74]/15 min-h-[168px] sm:min-h-[192px] flex items-center bg-[#4C1A74]">
                <img
                  src="/assets/hero-aicon-2027-desktop.jpg"
                  alt="Komite QCC AICON 2027"
                  className="absolute inset-0 w-full h-full object-cover object-right-top"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(108deg, #4C1A74 0%, #4C1A74 44%, rgba(76, 26, 116, 0.90) 56%, rgba(92, 33, 140, 0.32) 70%, rgba(92, 33, 140, 0.0) 84%)'
                  }}
                />
                <div className="relative z-10 px-6 sm:px-8 py-6 sm:py-7 max-w-xl space-y-2">
                  <div className="inline-flex items-center gap-2.5 text-[11px] font-bold tracking-[0.16em] text-white/85 uppercase">
                    <span className="h-[2px] w-6 bg-white/80 rounded-full" />
                    <span>ADR INNOVATION CONVENTION 2027</span>
                  </div>
                  <h2 className="text-2xl sm:text-[32px] font-extrabold text-white tracking-tight leading-tight">
                    Komite QCC
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-md">
                    Monitoring pelaksanaan program QCC di setiap unit kerja untuk memastikan
                    proses, progres, dan hasil sesuai target.
                  </p>
                </div>
              </section>

              {/* 4 KPI Stat Cards */}
              <section className="grid grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center shrink-0">
                    <Users className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#746A80] leading-snug">
                      Total Circle Tanggung Jawab
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#211333] mt-0.5 leading-none">
                      {stats.total}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#746A80] leading-snug">
                      On Track
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#211333] leading-none">
                        {stats.healthyCount}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-[#E8F8F0] text-[#15803D] px-2 py-0.5 text-[11px] font-bold">
                        {formatPctId(stats.healthyCount, stats.total)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#FEF5E7] text-[#D9820B] flex items-center justify-center shrink-0">
                    <Clock className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#746A80] leading-snug">
                      Perlu Perhatian
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#211333] leading-none">
                        {stats.perluPerhatian}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-[#FEF5E7] text-[#B45309] px-2 py-0.5 text-[11px] font-bold">
                        {formatPctId(stats.perluPerhatian, stats.total)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-2xl bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center shrink-0">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#746A80] leading-snug">
                      Terlambat
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-extrabold text-[#211333] leading-none">
                        {stats.terlambat}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-[#FDECEF] text-[#BE123C] px-2 py-0.5 text-[11px] font-bold">
                        {formatPctId(stats.terlambat, stats.total)}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Full-Width Monitoring Circle Table */}
              <section className="rounded-2xl border border-[#E8E0EF] bg-white shadow-2xs overflow-hidden">
                <div className="px-5 py-4 flex items-center justify-between gap-3 border-b border-[#F2EBF8]">
                  <div className="flex items-center gap-2.5">
                    <Layers className="h-5 w-5 text-[#7626A8]" />
                    <h3 className="text-[15px] font-extrabold text-[#211333]">
                      Monitoring Circle – {picUnitLabel}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={openMonitoringDirectory}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#7626A8] hover:text-[#541A83] transition-colors"
                  >
                    <span>Lihat Semua</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {scopedCircles.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <FolderOpen className="h-8 w-8 text-[#A34BE0] mx-auto" />
                    <div className="text-sm font-bold text-[#211333]">
                      Belum Ada Circle Terdaftar untuk {picUnitLabel}
                    </div>
                    <p className="text-xs text-[#746A80]">
                      Circle QCC dengan Lokasi yang sesuai penugasan PIC {picUnitLabel} akan
                      otomatis tampil di tabel ini.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#541A83] border-b border-[#EFE5FB]">
                          <th className="py-3 pl-5 pr-2 w-12">No.</th>
                          <th className="py-3 px-3">Nama Circle</th>
                          <th className="py-3 px-3">Departemen</th>
                          <th className="py-3 px-3 min-w-[200px]">Progres 8-Step</th>
                          <th className="py-3 pl-3 pr-5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2EBF8] text-xs">
                        {scopedCircles.slice(0, 6).map((item, idx) => {
                          const h = getCircleHealth(item);
                          return (
                            <tr
                              key={item.participation.participationId}
                              onClick={() => openCircleDetail(item.participation.participationId)}
                              className="hover:bg-[#FAF7FE] cursor-pointer transition-colors group"
                            >
                              <td className="py-3.5 pl-5 pr-2 font-semibold text-[#746A80]">
                                {idx + 1}
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="font-bold text-[#211333] group-hover:text-[#7626A8]">
                                  {item.participation.circleNameSnapshot}
                                </div>
                                <div className="text-[10px] font-mono text-[#746A80]">
                                  {item.participation.circleId}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-[#4B4256] font-medium">
                                {item.participation.departemen || '-'}
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="flex items-center gap-3">
                                  <div className="flex-1 h-2.5 rounded-full bg-[#EFE5FB] overflow-hidden">
                                    <div
                                      className="h-full rounded-full transition-all duration-500"
                                      style={{
                                        width: `${Math.max(h.progressPct, h.progressPct > 0 ? 6 : 0)}%`,
                                        background:
                                          'linear-gradient(90deg, #7626A8 0%, #A855F7 100%)'
                                      }}
                                    />
                                  </div>
                                  <span className="w-9 text-right font-bold text-[#211333] tabular-nums">
                                    {h.progressPct}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${h.badgeCls}`}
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
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Bottom 2-Column Row: Progress Unit Saya (Donut) + Aktivitas Terbaru */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                {/* Progress Unit Saya */}
                <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-5 w-5 text-[#7626A8]" />
                    <h3 className="text-[15px] font-extrabold text-[#211333]">
                      Progress Unit Saya
                    </h3>
                  </div>

                  <div className="flex items-center justify-around gap-6 flex-wrap sm:flex-nowrap py-2">
                    <div className="relative h-36 w-36 shrink-0">
                      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                        <defs>
                          <linearGradient id="committeeDonut" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#7626A8" />
                            <stop offset="100%" stopColor="#A855F7" />
                          </linearGradient>
                        </defs>
                        <circle
                          cx="60"
                          cy="60"
                          r={donutRadius}
                          fill="none"
                          stroke="#EFE5FB"
                          strokeWidth="14"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r={donutRadius}
                          fill="none"
                          stroke="url(#committeeDonut)"
                          strokeWidth="14"
                          strokeLinecap="round"
                          strokeDasharray={donutCircumference}
                          strokeDashoffset={donutDashOffset}
                          className="transition-all duration-700"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-2xl font-extrabold text-[#211333] leading-none">
                          {stats.avgProgress}%
                        </span>
                        <span className="text-[10px] font-semibold text-[#746A80] mt-1 leading-tight">
                          Rata-rata
                          <br />
                          Progres
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-[180px] max-w-[260px] space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-semibold text-[#4B4256]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#16A36A]" />
                          <span>Selesai</span>
                        </span>
                        <span className="font-bold text-[#211333] tabular-nums">
                          {formatPctId(stats.selesai, stats.total)} ({stats.selesai})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-semibold text-[#4B4256]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#8B35C9]" />
                          <span>On Track</span>
                        </span>
                        <span className="font-bold text-[#211333] tabular-nums">
                          {formatPctId(stats.onTrack, stats.total)} ({stats.onTrack})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-semibold text-[#4B4256]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#E6A323]" />
                          <span>Perlu Perhatian</span>
                        </span>
                        <span className="font-bold text-[#211333] tabular-nums">
                          {formatPctId(stats.perluPerhatian, stats.total)} ({stats.perluPerhatian})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-semibold text-[#4B4256]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#DC4C5A]" />
                          <span>Terlambat</span>
                        </span>
                        <span className="font-bold text-[#211333] tabular-nums">
                          {formatPctId(stats.terlambat, stats.total)} ({stats.terlambat})
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Aktivitas Terbaru */}
                <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-5 w-5 text-[#7626A8]" />
                      <h3 className="text-[15px] font-extrabold text-[#211333]">
                        Aktivitas Terbaru
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('laporan')}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#7626A8] hover:text-[#541A83]"
                    >
                      <span>Lihat Semua</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {recentActivities.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#E8E0EF] bg-[#FAF7FE] p-6 text-center text-xs text-[#746A80]">
                      Belum ada aktivitas unggahan Risalah atau catatan review terbaru.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F2EBF8]">
                      {recentActivities.map(act => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => openCircleDetail(act.participationId)}
                          className="w-full py-3 first:pt-1 last:pb-1 text-left flex items-center gap-3 hover:bg-[#FAF7FE] rounded-xl px-2 -mx-2 transition-colors group"
                        >
                          <div
                            className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                              act.kind === 'upload'
                                ? 'bg-[#E8F8F0] text-[#16A36A]'
                                : act.kind === 'review_ok'
                                ? 'bg-[#F2E8FC] text-[#7626A8]'
                                : 'bg-[#FEF5E7] text-[#D9820B]'
                            }`}
                          >
                            {act.kind === 'upload' && <CheckCircle2 className="h-4 w-4" />}
                            {act.kind === 'review_ok' && <MessageSquare className="h-4 w-4" />}
                            {act.kind === 'review_rev' && <Clock className="h-4 w-4" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-extrabold text-[#211333] truncate group-hover:text-[#7626A8]">
                              {act.title}
                            </div>
                            <div className="text-[11px] text-[#746A80] truncate mt-0.5">
                              {act.actor} · {formatDateTimeId(act.timestamp)}
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 text-[#A79BB5] group-hover:text-[#7626A8] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          ) : activeTab === 'monitoring' ? (
            /* ======================== TAB 2: MONITORING CIRCLE ======================== */
            <div className="space-y-5">
              {!detailPid ? (
                <>
                  {/* Filter, Sort & View Controls */}
                  <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(190px,1.35fr)_minmax(145px,1fr)_minmax(130px,0.85fr)_minmax(180px,1.15fr)_auto] gap-2.5 sm:gap-3 items-center">
                    <div className="relative w-full sm:col-span-2 lg:col-span-1">
                      <Search className="h-4 w-4 text-[#746A80] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Cari nama Circle atau ID Circle..."
                        className="w-full h-11 rounded-xl border border-[#E8E0EF] bg-white pl-10 pr-3.5 text-xs sm:text-[13px] text-[#211333] placeholder:text-[#9A8FA8] shadow-2xs focus:border-[#7626A8] focus:outline-hidden"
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
                            ? 'bg-[#8B35C9] border-[#8B35C9] text-white shadow-xs'
                            : 'bg-white border-[#E8E0EF] text-[#746A80] hover:bg-[#F8F5FC]'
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
                            ? 'bg-[#8B35C9] border-[#8B35C9] text-white shadow-xs'
                            : 'bg-white border-[#E8E0EF] text-[#746A80] hover:bg-[#F8F5FC]'
                        }`}
                      >
                        <List className="h-4 w-4" />
                      </button>
                    </div>
                  </section>

                  {filteredCircles.length === 0 ? (
                    <div className="rounded-2xl border border-[#E8E0EF] bg-white p-10 text-center space-y-2.5 shadow-2xs">
                      <Search className="h-7 w-7 text-[#7626A8] mx-auto" />
                      <div className="text-sm font-bold text-[#211333]">
                        Tidak Ada Circle yang Cocok
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setDepartmentFilter('ALL');
                          setStatusFilter('ALL');
                        }}
                        className="rounded-xl bg-[#F2E8FC] hover:bg-[#E7D3FA] text-[#7626A8] px-4 py-2 text-xs font-bold"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : viewMode === 'grid' ? (
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      {paginatedCircles.map(item => {
                        const h = getCircleHealth(item);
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
                            className="group rounded-2xl border border-[#E8E0EF] bg-white p-4 sm:p-5 shadow-2xs hover:border-[#A34BE0] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[15px] font-extrabold text-[#3B0F63] group-hover:text-[#7626A8] truncate">
                                {item.participation.circleNameSnapshot}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${h.badgeCls}`}
                              >
                                <span>{cardStatusLabel}</span>
                              </span>
                            </div>

                            <div className="space-y-3">
                              <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-[#746A80]">
                                    ID Circle
                                  </div>
                                  <div className="text-xs font-extrabold text-[#211333] mt-0.5 truncate">
                                    {item.participation.circleId}
                                  </div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-[#746A80]">
                                    Departemen
                                  </div>
                                  <div className="text-xs font-extrabold text-[#211333] mt-0.5 truncate">
                                    {item.participation.departemen || '-'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-end justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-medium text-[#746A80]">
                                    Circle Leader
                                  </div>
                                  <div className="text-xs font-extrabold text-[#211333] mt-0.5 truncate">
                                    {leaderName}
                                  </div>
                                </div>
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E0EF] bg-[#FAF7FE] px-2.5 py-1.5 text-[11px] font-bold text-[#211333] shrink-0">
                                  <Users className="h-3.5 w-3.5 text-[#541A83]" />
                                  <span>{item.members.length} Anggota</span>
                                </span>
                              </div>
                            </div>

                            <div className="pt-1">
                              <div className="text-[11px] font-medium text-[#746A80] mb-1.5">
                                Progres 8-Step
                              </div>
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2.5 rounded-full bg-[#EFE5FB] overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.max(h.progressPct, h.progressPct > 0 ? 8 : 0)}%`,
                                      background:
                                        'linear-gradient(90deg, #7626A8 0%, #A855F7 100%)'
                                    }}
                                  />
                                </div>
                                <span className="text-xs font-extrabold text-[#211333] tabular-nums shrink-0">
                                  {h.progressPct}%
                                </span>
                                <span className="h-7 w-7 rounded-full border border-[#211333] text-[#211333] group-hover:bg-[#7626A8] group-hover:border-[#7626A8] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </section>
                  ) : (
                    <section className="rounded-2xl border border-[#E8E0EF] bg-white shadow-2xs overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#541A83] border-b border-[#EFE5FB]">
                              <th className="py-3 pl-5 pr-3">Nama Circle</th>
                              <th className="py-3 px-3">ID Circle</th>
                              <th className="py-3 px-3">Departemen</th>
                              <th className="py-3 px-3">Leader</th>
                              <th className="py-3 px-3">Anggota</th>
                              <th className="py-3 px-3 min-w-[155px]">Progres 8-Step</th>
                              <th className="py-3 pl-3 pr-5 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F2EBF8] text-xs">
                            {paginatedCircles.map(item => {
                              const h = getCircleHealth(item);
                              return (
                                <tr
                                  key={item.participation.participationId}
                                  onClick={() =>
                                    openCircleDetail(item.participation.participationId)
                                  }
                                  className="hover:bg-[#FAF7FE] cursor-pointer transition-colors group"
                                >
                                  <td className="py-3.5 pl-5 pr-3 font-extrabold text-[#3B0F63] group-hover:text-[#7626A8]">
                                    {item.participation.circleNameSnapshot}
                                  </td>
                                  <td className="py-3.5 px-3 font-mono font-bold text-[#541A83]">
                                    {item.participation.circleId}
                                  </td>
                                  <td className="py-3.5 px-3 text-[#4B4256]">
                                    {item.participation.departemen || '-'}
                                  </td>
                                  <td className="py-3.5 px-3 font-semibold text-[#211333]">
                                    {item.leaderEmployee?.namaLengkap || '-'}
                                  </td>
                                  <td className="py-3.5 px-3 text-[#4B4256]">
                                    {item.members.length} Anggota
                                  </td>
                                  <td className="py-3.5 px-3">
                                    <div className="flex items-center gap-2.5">
                                      <div className="flex-1 h-2 rounded-full bg-[#EFE5FB] overflow-hidden">
                                        <div
                                          className="h-full rounded-full"
                                          style={{
                                            width: `${Math.max(h.progressPct, h.progressPct > 0 ? 8 : 0)}%`,
                                            background:
                                              'linear-gradient(90deg, #7626A8 0%, #A855F7 100%)'
                                          }}
                                        />
                                      </div>
                                      <span className="font-bold tabular-nums w-9 text-right">
                                        {h.progressPct}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3.5 pl-3 pr-5 text-right">
                                    <span
                                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${h.badgeCls}`}
                                    >
                                      {h.label}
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

                  {/* Pagination */}
                  {filteredCircles.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="text-xs font-medium text-[#4B4256]">
                        Menampilkan {(safePage - 1) * PAGE_SIZE + 1} –{' '}
                        {Math.min(safePage * PAGE_SIZE, filteredCircles.length)} dari{' '}
                        {filteredCircles.length} Circle
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          className="h-9 w-9 rounded-xl border border-[#E8E0EF] bg-white text-[#541A83] hover:bg-[#F2E8FC] disabled:opacity-40 flex items-center justify-center"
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
                                ? 'border-[#7626A8] bg-white text-[#7626A8]'
                                : 'border-[#E8E0EF] bg-white text-[#746A80] hover:bg-[#F8F5FC]'
                            }`}
                          >
                            {page}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                          className="h-9 w-9 rounded-xl border border-[#E8E0EF] bg-white text-[#541A83] hover:bg-[#F2E8FC] disabled:opacity-40 flex items-center justify-center"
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
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E8E0EF] bg-white hover:bg-[#F2E8FC] px-3.5 py-2 text-xs font-bold text-[#541A83] shadow-2xs"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Kembali ke Monitoring Circle</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#746A80] hidden sm:inline">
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
                      <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#7626A8]">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>
                                {selectedCircle.participation.circleId} ·{' '}
                                {selectedCircle.participation.participationId}
                              </span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-extrabold text-[#211333] mt-0.5">
                              {selectedCircle.participation.circleNameSnapshot}
                            </h2>
                            <p className="text-xs text-[#746A80] mt-0.5">
                              {selectedCircle.participation.divisi} ·{' '}
                              {selectedCircle.participation.subDivisi} ·{' '}
                              <strong className="text-[#211333]">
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

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#F2EBF8] text-xs">
                          <div className="rounded-xl bg-[#FAF7FE] border border-[#E8E0EF] p-3">
                            <div className="text-[10px] font-bold uppercase text-[#7626A8]">
                              Circle Leader
                            </div>
                            <div className="font-bold text-[#211333] mt-0.5">
                              {selectedCircle.leaderEmployee?.namaLengkap ||
                                selectedCircle.participation.leaderEmployeeId}
                            </div>
                            <div className="text-[11px] text-[#746A80] font-mono">
                              NIP: {selectedCircle.leaderEmployee?.nip || '-'}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#FAF7FE] border border-[#E8E0EF] p-3">
                            <div className="text-[10px] font-bold uppercase text-[#7626A8]">
                              Facilitator
                            </div>
                            <div className="font-bold text-[#211333] mt-0.5">
                              {selectedCircle.facilitatorEmployee?.namaLengkap ||
                                selectedCircle.participation.facilitatorEmployeeId ||
                                '-'}
                            </div>
                            <div className="text-[11px] text-[#746A80] font-mono">
                              NIP: {selectedCircle.facilitatorEmployee?.nip || '-'}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#FAF7FE] border border-[#E8E0EF] p-3">
                            <div className="text-[10px] font-bold uppercase text-[#7626A8]">
                              Department Head
                            </div>
                            <div className="font-bold text-[#211333] mt-0.5">
                              {selectedCircle.deptHeadEmployee?.namaLengkap ||
                                selectedCircle.participation.deptHeadEmployeeId ||
                                '-'}
                            </div>
                            <div className="text-[11px] text-[#746A80] font-mono">
                              NIP: {selectedCircle.deptHeadEmployee?.nip || '-'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Risalah 8-Step with Inline Committee Verification when filled */}
                      <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-base font-extrabold text-[#211333]">
                              Dokumen Risalah 8-Step (PDF / PPT)
                            </h3>
                            <p className="text-xs text-[#746A80]">
                              Kolom <strong>Review &amp; Feedback Komite</strong> otomatis tampil
                              pada setiap Step yang sudah terisi dokumen (Komite hanya melakukan
                              review, tanpa approval).
                            </p>
                          </div>
                          <span className="rounded-full bg-[#F2E8FC] px-3 py-1 text-xs font-bold text-[#7626A8]">
                            {countUploadedSteps(selectedCircle.files)}/8 Step Terisi
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                            const stepFiles = selectedCircle.files.filter(
                              f => Number(f.step || 1) === stepNum
                            );
                            const latest =
                              stepFiles.length > 0 ? stepFiles[stepFiles.length - 1] : null;
                            const fileId = latest
                              ? String(latest.driveFileId || latest.fileId || '')
                              : '';
                            const viewUrl = latest
                              ? String(latest.driveViewUrl || latest.viewUrl || '')
                              : '';

                            return (
                              <div
                                key={stepNum}
                                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                                  latest
                                    ? 'border-[#D8B4FE] bg-[#FAF5FF]'
                                    : 'border-[#E8E0EF] bg-[#FAF8FC]'
                                }`}
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span
                                    className={`h-6 w-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                                      latest
                                        ? 'bg-[#7626A8] text-white'
                                        : 'bg-[#E8E0EF] text-[#746A80]'
                                    }`}
                                  >
                                    {stepNum}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-extrabold text-[#211333]">
                                      {STEP_TITLES[stepNum]}
                                    </div>
                                    {latest ? (
                                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#4B4256]">
                                        {isPptFile(latest.fileName, latest.mimeType) ? (
                                          <Presentation className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                                        ) : (
                                          <FileText className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                        )}
                                        <span className="truncate font-medium">
                                          {latest.fileName}
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="mt-1 text-[11px] text-[#9A8FA8]">
                                        Belum ada file diunggah
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {latest && (
                                  <div className="space-y-3 pt-2.5 border-t border-[#EBD8FA]">
                                    <div className="flex items-center justify-end gap-2">
                                      {fileId && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewFile({
                                              fileId,
                                              fileName: latest.fileName,
                                              viewUrl,
                                              step: stepNum
                                            })
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#E8E0EF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#541A83] hover:bg-[#F2E8FC]"
                                        >
                                          <Eye className="h-3 w-3" />
                                          <span>Preview</span>
                                        </button>
                                      )}
                                      {viewUrl && (
                                        <a
                                          href={viewUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 rounded-lg bg-[#F2E8FC] border border-[#DFC7F7] px-2.5 py-1 text-[11px] font-semibold text-[#7626A8] hover:bg-[#E7D3FA]"
                                        >
                                          <span>Buka Drive</span>
                                          <ExternalLink className="h-3 w-3" />
                                        </a>
                                      )}
                                    </div>

                                    <div className="rounded-xl border border-[#E8E0EF] bg-white p-3 space-y-2.5">
                                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#541A83]">
                                        <MessageSquare className="h-3.5 w-3.5 text-[#7626A8]" />
                                        <span>Review &amp; Feedback Komite — Step {stepNum}</span>
                                      </div>
                                      <textarea
                                        rows={2}
                                        value={stepComments[stepNum] || ''}
                                        onChange={e =>
                                          setStepComments(prev => ({
                                            ...prev,
                                            [stepNum]: e.target.value
                                          }))
                                        }
                                        placeholder={`Tuliskan catatan review Komite untuk Step ${stepNum}...`}
                                        className="w-full rounded-lg border border-[#E8E0EF] bg-[#FAF7FE] px-2.5 py-2 text-xs text-[#211333] placeholder:text-[#9A8FA8] focus:border-[#7626A8] focus:bg-white focus:outline-hidden"
                                      />
                                      <div className="flex flex-wrap items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          disabled={submitting}
                                          onClick={() =>
                                            void handleCommitteeDecision('PERLU_REVISI', stepNum)
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FEF5E7] hover:bg-[#FDEBC8] text-[#B45309] px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                                        >
                                          <Clock className="h-3 w-3" />
                                          <span>Perlu Revisi</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={submitting}
                                          onClick={() =>
                                            void handleCommitteeDecision('LULUS_REVIEW', stepNum)
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg bg-[#7626A8] hover:bg-[#5E1D87] text-white px-3.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                                        >
                                          {submitting ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <Send className="h-3 w-3" />
                                          )}
                                          <span>Lulus Review</span>
                                        </button>
                                      </div>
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
          ) : activeTab === 'rekap' ? (
            /* ======================== TAB 3: REKAP PROGRES KOMITE QCC ======================== */
            <div className="space-y-5">
              {/* Top Filter & Export Bar */}
              <section className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <div className="inline-flex items-center gap-2 h-11 rounded-xl bg-[#F2E8FC] border border-[#DFC7F7] px-3.5 text-xs sm:text-[13px] font-bold text-[#541A83]">
                  <Building2 className="h-4 w-4 text-[#7626A8] shrink-0" />
                  <span>Unit: {picUnitLabel}</span>
                </div>

                <div className="inline-flex items-center gap-2 h-11 rounded-xl bg-white border border-[#E8E0EF] px-3.5 text-xs sm:text-[13px] font-semibold text-[#211333] shadow-2xs">
                  <Calendar className="h-4 w-4 text-[#7626A8] shrink-0" />
                  <span>Periode: 2026 – 2027</span>
                </div>

                <UbeSelect
                  value={rekapTypeFilter}
                  onChange={setRekapTypeFilter}
                  ariaLabel="Filter Jenis Circle"
                  className="w-full sm:w-44"
                  options={[
                    { value: 'ALL', label: 'Jenis: Semua' },
                    { value: 'Technical', label: 'Jenis: Technical' },
                    { value: 'Non-Technical', label: 'Jenis: Non-Technical' }
                  ]}
                />

                <UbeSelect
                  value={rekapStatusFilter}
                  onChange={v => setRekapStatusFilter(v as 'ALL' | CircleHealthStatus)}
                  ariaLabel="Filter Status Rekap"
                  className="w-full sm:w-48"
                  options={[
                    { value: 'ALL', label: 'Status: Semua' },
                    { value: 'SELESAI', label: 'Status: Selesai' },
                    { value: 'ON_TRACK', label: 'Status: On Track' },
                    { value: 'PERLU_PERHATIAN', label: 'Status: Perlu Perhatian' },
                    { value: 'TERLAMBAT', label: 'Status: Terlambat' }
                  ]}
                />

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="ml-auto inline-flex items-center gap-2 h-11 rounded-xl border border-[#DFC7F7] bg-[#FAF5FF] hover:bg-[#F2E8FC] text-[#541A83] px-4 text-xs sm:text-[13px] font-bold shadow-2xs transition-colors"
                >
                  <span>Export</span>
                  <Download className="h-4 w-4 text-[#7626A8]" />
                </button>
              </section>

              {/* 5 KPI Stat Cards */}
              <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5">
                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 shadow-2xs flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center shrink-0">
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#746A80]">Total Circle</div>
                    <div className="text-2xl font-extrabold text-[#211333] leading-tight mt-0.5">
                      {rekapStats.total}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 shadow-2xs flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#746A80]">Selesai</div>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-2xl font-extrabold text-[#211333] leading-none">
                        {rekapStats.selesai}
                      </span>
                      <span className="rounded-full bg-[#E8F8F0] text-[#15803D] px-2 py-0.5 text-[10px] font-bold">
                        {formatPctId(rekapStats.selesai, rekapStats.total)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 shadow-2xs flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#746A80]">On Track</div>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-2xl font-extrabold text-[#211333] leading-none">
                        {rekapStats.onTrack}
                      </span>
                      <span className="rounded-full bg-[#E8F8F0] text-[#15803D] px-2 py-0.5 text-[10px] font-bold">
                        {formatPctId(rekapStats.onTrack, rekapStats.total)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 shadow-2xs flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-[#FEF5E7] text-[#D9820B] flex items-center justify-center shrink-0">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#746A80]">Perlu Perhatian</div>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-2xl font-extrabold text-[#211333] leading-none">
                        {rekapStats.perluPerhatian}
                      </span>
                      <span className="rounded-full bg-[#FEF5E7] text-[#B45309] px-2 py-0.5 text-[10px] font-bold">
                        {formatPctId(rekapStats.perluPerhatian, rekapStats.total)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8E0EF] bg-white p-4 shadow-2xs flex items-center gap-3 col-span-2 sm:col-span-1">
                  <div className="h-11 w-11 rounded-2xl bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center shrink-0">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#746A80]">Terlambat</div>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-2xl font-extrabold text-[#211333] leading-none">
                        {rekapStats.terlambat}
                      </span>
                      <span className="rounded-full bg-[#FDECEF] text-[#BE123C] px-2 py-0.5 text-[10px] font-bold">
                        {formatPctId(rekapStats.terlambat, rekapStats.total)}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Middle 2-Column Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Left: Distribusi Status Circle (Multi-segment Donut) */}
                <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2.5">
                    <BarChart2 className="h-5 w-5 text-[#7626A8]" />
                    <h3 className="text-[15px] font-extrabold text-[#211333]">
                      Distribusi Status Circle
                    </h3>
                  </div>

                  {(() => {
                    const segRadius = 52;
                    const segCirc = 2 * Math.PI * segRadius;
                    const segments = [
                      { label: 'On Track', count: rekapStats.onTrack, color: '#22C55E' },
                      { label: 'Perlu Perhatian', count: rekapStats.perluPerhatian, color: '#F59E0B' },
                      { label: 'Terlambat', count: rekapStats.terlambat, color: '#EF4444' },
                      { label: 'Selesai', count: rekapStats.selesai, color: '#8B35C9' }
                    ];
                    let cumulative = 0;

                    return (
                      <div className="flex items-center justify-around gap-6 flex-wrap sm:flex-nowrap py-2">
                        <div className="relative h-40 w-40 shrink-0">
                          <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                            <circle
                              cx="70"
                              cy="70"
                              r={segRadius}
                              fill="none"
                              stroke="#EFE5FB"
                              strokeWidth="22"
                            />
                            {rekapStats.total > 0 &&
                              segments
                                .filter(s => s.count > 0)
                                .map(seg => {
                                  const frac = seg.count / rekapStats.total;
                                  const dash = Math.max(0, frac * segCirc - 2);
                                  const offset = -cumulative * segCirc;
                                  cumulative += frac;
                                  return (
                                    <circle
                                      key={seg.label}
                                      cx="70"
                                      cy="70"
                                      r={segRadius}
                                      fill="none"
                                      stroke={seg.color}
                                      strokeWidth="22"
                                      strokeDasharray={`${dash} ${segCirc}`}
                                      strokeDashoffset={offset}
                                      className="transition-all duration-500"
                                    />
                                  );
                                })}
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="text-3xl font-extrabold text-[#211333] leading-none">
                              {rekapStats.total}
                            </span>
                            <span className="text-xs font-semibold text-[#746A80] mt-1">
                              Circle
                            </span>
                          </div>
                        </div>

                        <div className="flex-1 min-w-[180px] max-w-[260px] space-y-3 text-xs">
                          {segments.map(seg => (
                            <div
                              key={seg.label}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="flex items-center gap-2 font-semibold text-[#4B4256]">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: seg.color }}
                                />
                                <span>{seg.label}</span>
                              </span>
                              <span className="font-bold text-[#211333] tabular-nums">
                                {seg.count}{' '}
                                <span className="text-[#746A80] font-semibold">
                                  ({formatPctId(seg.count, rekapStats.total)})
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </section>

                {/* Right: Tren Progres Rata-Rata Unit (Area Line Chart) */}
                <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-3">
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-5 w-5 text-[#7626A8]" />
                    <h3 className="text-[15px] font-extrabold text-[#211333]">
                      Tren Progres Rata-Rata Unit
                    </h3>
                  </div>

                  {(() => {
                    const width = 460;
                    const height = 185;
                    const padL = 38;
                    const padR = 26;
                    const padT = 26;
                    const padB = 28;
                    const chartW = width - padL - padR;
                    const chartH = height - padT - padB;
                    const pts = rekapTrendPoints.map((pt, idx) => {
                      const x =
                        padL +
                        (rekapTrendPoints.length > 1
                          ? (idx / (rekapTrendPoints.length - 1)) * chartW
                          : chartW / 2);
                      const y = padT + chartH - (pt.pct / 100) * chartH;
                      return { ...pt, x, y };
                    });
                    const linePath = pts
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                      .join(' ');
                    const areaPath =
                      pts.length > 0
                        ? `${linePath} L ${pts[pts.length - 1].x} ${padT + chartH} L ${pts[0].x} ${
                            padT + chartH
                          } Z`
                        : '';

                    return (
                      <div className="w-full overflow-x-auto">
                        <svg
                          viewBox={`0 0 ${width} ${height}`}
                          className="w-full h-auto min-w-[340px]"
                        >
                          <defs>
                            <linearGradient id="rekapTrendFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#A855F7" stopOpacity="0.32" />
                              <stop offset="100%" stopColor="#A855F7" stopOpacity="0.02" />
                            </linearGradient>
                          </defs>

                          {/* Horizontal Gridlines & Y-Axis Labels */}
                          {[0, 20, 40, 60, 80, 100].map(val => {
                            const y = padT + chartH - (val / 100) * chartH;
                            return (
                              <g key={val}>
                                <line
                                  x1={padL}
                                  y1={y}
                                  x2={width - padR}
                                  y2={y}
                                  stroke="#EFE5FB"
                                  strokeWidth="1"
                                />
                                <text
                                  x={padL - 6}
                                  y={y + 3}
                                  textAnchor="end"
                                  fontSize="9.5"
                                  fill="#746A80"
                                >
                                  {val}%
                                </text>
                              </g>
                            );
                          })}

                          {/* Area Fill & Line */}
                          {areaPath && <path d={areaPath} fill="url(#rekapTrendFill)" />}
                          {linePath && (
                            <path
                              d={linePath}
                              fill="none"
                              stroke="#7626A8"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}

                          {/* Points & Labels */}
                          {pts.map((p, idx) => {
                            const isLast = idx === pts.length - 1;
                            return (
                              <g key={p.label}>
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r={isLast ? 4.5 : 3.5}
                                  fill="#7626A8"
                                  stroke="#FFFFFF"
                                  strokeWidth="1.5"
                                />
                                {isLast ? (
                                  <g>
                                    <rect
                                      x={p.x - 19}
                                      y={Math.max(2, p.y - 24)}
                                      width="38"
                                      height="17"
                                      rx="6"
                                      fill="#8B35C9"
                                    />
                                    <text
                                      x={p.x}
                                      y={Math.max(13.5, p.y - 12.5)}
                                      textAnchor="middle"
                                      fontSize="9.5"
                                      fontWeight="700"
                                      fill="#FFFFFF"
                                    >
                                      {p.pct}%
                                    </text>
                                  </g>
                                ) : (
                                  <text
                                    x={p.x}
                                    y={Math.max(12, p.y - 8)}
                                    textAnchor="middle"
                                    fontSize="9.5"
                                    fontWeight="700"
                                    fill="#211333"
                                  >
                                    {p.pct}%
                                  </text>
                                )}
                                <text
                                  x={p.x}
                                  y={height - 8}
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fill="#746A80"
                                >
                                  {p.label}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      </div>
                    );
                  })()}
                </section>
              </div>

              {/* Bottom 2-Column Detail Row: Rekap Progres per Circle + Progres per Tahap 8-Step */}
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(310px,0.75fr)] gap-5 items-start">
                {/* Left: Rekap Progres per Circle */}
                <section className="rounded-2xl border border-[#E8E0EF] bg-white shadow-2xs overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#F2EBF8] flex items-center gap-2.5">
                    <Layers className="h-5 w-5 text-[#7626A8]" />
                    <h3 className="text-[15px] font-extrabold text-[#211333]">
                      Rekap Progres per Circle
                    </h3>
                  </div>

                  {rekapCircles.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#746A80]">
                      Tidak ada Circle yang cocok dengan filter Rekap Progres saat ini.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#541A83] border-b border-[#EFE5FB]">
                            <th className="py-3 pl-5 pr-2 w-12">No.</th>
                            <th className="py-3 px-3">Nama Circle</th>
                            <th className="py-3 px-3">ID Circle</th>
                            <th className="py-3 px-3">Tahap Saat Ini</th>
                            <th className="py-3 px-3 min-w-[140px]">Progres</th>
                            <th className="py-3 pl-3 pr-5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2EBF8] text-xs">
                          {rekapCircles.map((c, idx) => {
                            const h = getCircleHealth(c);
                            const highestStep = c.files.reduce(
                              (max, f) => Math.max(max, Number(f.step || 0)),
                              0
                            );
                            const tahapLabel =
                              highestStep > 0
                                ? `Step ${highestStep} – ${STEP_TITLES[highestStep] || ''}`
                                : 'Belum Mulai';

                            return (
                              <tr
                                key={c.participation.participationId}
                                onClick={() => openCircleDetail(c.participation.participationId)}
                                className="hover:bg-[#FAF7FE] cursor-pointer transition-colors group"
                              >
                                <td className="py-3.5 pl-5 pr-2 font-semibold text-[#746A80]">
                                  {idx + 1}
                                </td>
                                <td className="py-3.5 px-3 font-extrabold text-[#211333] group-hover:text-[#7626A8]">
                                  {c.participation.circleNameSnapshot}
                                </td>
                                <td className="py-3.5 px-3 font-mono font-semibold text-[#4B4256]">
                                  {c.participation.circleId}
                                </td>
                                <td className="py-3.5 px-3 text-[#4B4256] font-medium">
                                  {tahapLabel}
                                </td>
                                <td className="py-3.5 px-3">
                                  <div className="flex items-center gap-2.5">
                                    <div className="flex-1 h-2.5 rounded-full bg-[#EFE5FB] overflow-hidden">
                                      <div
                                        className="h-full rounded-full"
                                        style={{
                                          width: `${Math.max(
                                            h.progressPct,
                                            h.progressPct > 0 ? 6 : 0
                                          )}%`,
                                          background:
                                            'linear-gradient(90deg, #7626A8 0%, #A855F7 100%)'
                                        }}
                                      />
                                    </div>
                                    <span className="w-9 text-right font-bold text-[#211333] tabular-nums">
                                      {h.progressPct}%
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3.5 pl-3 pr-5 text-right">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${h.badgeCls}`}
                                  >
                                    {h.status === 'SELESAI' && <Check className="h-3 w-3" />}
                                    {h.status === 'ON_TRACK' && (
                                      <CheckCircle2 className="h-3 w-3" />
                                    )}
                                    {h.status === 'PERLU_PERHATIAN' && (
                                      <Clock className="h-3 w-3" />
                                    )}
                                    {h.status === 'TERLAMBAT' && (
                                      <AlertTriangle className="h-3 w-3" />
                                    )}
                                    <span>{h.label}</span>
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Right: Progres per Tahap 8-Step (Rata-Rata Unit) */}
                <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <ClipboardCheck className="h-5 w-5 text-[#7626A8] shrink-0" />
                    <h3 className="text-[15px] font-extrabold text-[#211333]">
                      Progres per Tahap 8-Step
                    </h3>
                    <span className="text-xs font-medium text-[#746A80]">(Rata-Rata Unit)</span>
                  </div>

                  <div className="space-y-3">
                    {rekapStepAverages.map(item => (
                      <div key={item.step} className="flex items-center gap-3 text-xs">
                        <span className="w-12 font-semibold text-[#4B4256] shrink-0">
                          Step {item.step}
                        </span>
                        <div className="flex-1 h-3 rounded-full bg-[#EFE5FB] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${item.pct}%`,
                              background: 'linear-gradient(90deg, #7626A8 0%, #A855F7 100%)'
                            }}
                          />
                        </div>
                        <span className="w-10 text-right font-extrabold text-[#211333] tabular-nums shrink-0">
                          {item.pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Bottom Ringkasan Banner */}
              <section className="rounded-2xl border border-[#E8E0EF] bg-white px-5 py-4 shadow-2xs flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#541A83] shrink-0">
                  <Info className="h-5 w-5 text-[#7626A8]" />
                  <span>Ringkasan</span>
                </div>
                <p className="text-xs sm:text-[13px] text-[#4B4256] leading-relaxed">
                  {rekapStats.total === 0 ? (
                    <>
                      Belum ada data Circle pada Unit <strong>{picUnitLabel}</strong> sesuai filter
                      yang dipilih.
                    </>
                  ) : (
                    <>
                      Dari total <strong>{rekapStats.total} Circle</strong> di Unit{' '}
                      <strong>{picUnitLabel}</strong>, terdapat{' '}
                      <strong>
                        {rekapStats.onTrack} Circle ({formatPctId(rekapStats.onTrack, rekapStats.total)})
                      </strong>{' '}
                      On Track,{' '}
                      <strong>
                        {rekapStats.perluPerhatian} Circle (
                        {formatPctId(rekapStats.perluPerhatian, rekapStats.total)})
                      </strong>{' '}
                      Perlu Perhatian, dan{' '}
                      <strong>
                        {rekapStats.terlambat} Circle (
                        {formatPctId(rekapStats.terlambat, rekapStats.total)})
                      </strong>{' '}
                      Terlambat. Rata-rata progres unit saat ini adalah{' '}
                      <strong>{rekapStats.avgProgress}%</strong>
                      {rekapFocusCircle ? (
                        <>
                          {' '}
                          dengan fokus tindak lanjut pada{' '}
                          <strong>{rekapFocusCircle.name}</strong> ({rekapFocusCircle.stepText}).
                        </>
                      ) : (
                        '.'
                      )}
                    </>
                  )}
                </p>
              </section>
            </div>
          ) : (
            /* ======================== TAB 4: LAPORAN & EVALUASI KOMITE QCC ======================== */
            <div className="space-y-5">
              {/* Sub-Navigation Pills */}
              <section className="flex flex-wrap items-center gap-2.5">
                {[
                  { id: 'periodik' as const, label: 'Laporan Periodik', icon: FileText },
                  { id: 'evaluasi' as const, label: 'Evaluasi Program', icon: BarChart2 },
                  { id: 'temuan' as const, label: 'Temuan & Rekomendasi', icon: ClipboardCheck }
                ].map(tab => {
                  const Icon = tab.icon;
                  const active = laporanSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLaporanSubTab(tab.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-[13px] font-bold border transition-all ${
                        active
                          ? 'bg-[#7626A8] border-[#7626A8] text-white shadow-sm'
                          : 'bg-white border-[#E8E0EF] text-[#4B4256] hover:bg-[#FAF5FF] hover:text-[#541A83]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-[13px] font-bold border border-[#E8E0EF] bg-white text-[#4B4256] hover:bg-[#FAF5FF] hover:text-[#541A83] transition-colors"
                >
                  <Download className="h-4 w-4 text-[#7626A8]" />
                  <span>Unduh Laporan</span>
                </button>
              </section>

              {/* Filter Bar */}
              <section className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <div className="inline-flex items-center gap-2 h-11 rounded-xl bg-white border border-[#E8E0EF] px-3.5 text-xs sm:text-[13px] font-semibold text-[#211333] shadow-2xs">
                  <Calendar className="h-4 w-4 text-[#7626A8] shrink-0" />
                  <span>Periode: 2026 – 2027</span>
                </div>

                {assignedPicUnit === 'ALL' ? (
                  <UbeSelect
                    value={unitFilter}
                    onChange={val => {
                      setUnitFilter(val);
                      setDepartmentFilter('ALL');
                    }}
                    ariaLabel="Filter Unit Laporan"
                    className="w-full sm:w-48"
                    options={[
                      { value: 'ALL', label: 'Unit: Semua Unit QCC' },
                      ...availablePicUnits.map(u => ({ value: u, label: `Unit: ${u}` }))
                    ]}
                  />
                ) : (
                  <div className="inline-flex items-center gap-2 h-11 rounded-xl bg-[#F2E8FC] border border-[#DFC7F7] px-3.5 text-xs sm:text-[13px] font-bold text-[#541A83]">
                    <Building2 className="h-4 w-4 text-[#7626A8] shrink-0" />
                    <span>Unit: {picUnitLabel}</span>
                  </div>
                )}

                <UbeSelect
                  value={rekapTypeFilter}
                  onChange={setRekapTypeFilter}
                  ariaLabel="Filter Jenis Laporan"
                  className="w-full sm:w-44"
                  options={[
                    { value: 'ALL', label: 'Jenis: Semua' },
                    { value: 'Technical', label: 'Jenis: Technical' },
                    { value: 'Non-Technical', label: 'Jenis: Non-Technical' }
                  ]}
                />

                <UbeSelect
                  value={rekapStatusFilter}
                  onChange={v => setRekapStatusFilter(v as 'ALL' | CircleHealthStatus)}
                  ariaLabel="Filter Status Laporan"
                  className="w-full sm:w-44"
                  options={[
                    { value: 'ALL', label: 'Status: Semua' },
                    { value: 'SELESAI', label: 'Status: Selesai' },
                    { value: 'ON_TRACK', label: 'Status: On Track' },
                    { value: 'PERLU_PERHATIAN', label: 'Status: Perlu Perhatian' },
                    { value: 'TERLAMBAT', label: 'Status: Terlambat' }
                  ]}
                />

                <button
                  type="button"
                  onClick={() => void loadCircles()}
                  className="ml-auto inline-flex items-center gap-2 h-11 rounded-xl bg-[#7626A8] hover:bg-[#5E1D87] text-white px-5 text-xs sm:text-[13px] font-bold shadow-xs transition-colors"
                >
                  <Search className="h-4 w-4" />
                  <span>Tampilkan</span>
                </button>
              </section>

              {laporanSubTab === 'periodik' ? (
                <>
                  {/* Row 1: Ringkasan Hasil Monitoring + Capaian Program Unit */}
                  <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(310px,0.75fr)] gap-5 items-stretch">
                    {/* Ringkasan Hasil Monitoring */}
                    <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                      <div className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-[#7626A8]" />
                        <h3 className="text-[15px] font-extrabold text-[#211333]">
                          Ringkasan Hasil Monitoring
                        </h3>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <div className="rounded-xl bg-[#FAF5FF] border border-[#EFE5FB] p-3 text-center space-y-1">
                          <Users className="h-5 w-5 text-[#7626A8] mx-auto" />
                          <div className="text-[11px] font-semibold text-[#541A83]">Total Circle</div>
                          <div className="text-2xl font-extrabold text-[#211333]">
                            {rekapStats.total}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] p-3 text-center space-y-1">
                          <CheckCircle2 className="h-5 w-5 text-[#16A36A] mx-auto" />
                          <div className="text-[11px] font-semibold text-[#15803D]">Selesai</div>
                          <div className="text-2xl font-extrabold text-[#211333]">
                            {rekapStats.selesai}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] p-3 text-center space-y-1">
                          <CheckCircle2 className="h-5 w-5 text-[#16A36A] mx-auto" />
                          <div className="text-[11px] font-semibold text-[#15803D]">On Track</div>
                          <div className="text-2xl font-extrabold text-[#211333]">
                            {rekapStats.onTrack}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#FFFBEB] border border-[#FEF3C7] p-3 text-center space-y-1">
                          <Clock className="h-5 w-5 text-[#D9820B] mx-auto" />
                          <div className="text-[11px] font-semibold text-[#B45309]">
                            Perlu Perhatian
                          </div>
                          <div className="text-2xl font-extrabold text-[#211333]">
                            {rekapStats.perluPerhatian}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#FEF2F2] border border-[#FEE2E2] p-3 text-center space-y-1 col-span-2 sm:col-span-1">
                          <AlertTriangle className="h-5 w-5 text-[#DC4C5A] mx-auto" />
                          <div className="text-[11px] font-semibold text-[#BE123C]">Terlambat</div>
                          <div className="text-2xl font-extrabold text-[#211333]">
                            {rekapStats.terlambat}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Capaian Program Unit */}
                    <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs flex flex-col justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <Award className="h-5 w-5 text-[#7626A8]" />
                        <h3 className="text-[15px] font-extrabold text-[#211333]">
                          Capaian Program Unit
                        </h3>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-end justify-between gap-2">
                          <span className="text-xs font-semibold text-[#4B4256]">
                            Realisasi Capaian 8-Step
                          </span>
                          <span className="text-2xl font-extrabold text-[#7626A8] leading-none tabular-nums">
                            {rekapStats.avgProgress}%
                          </span>
                        </div>
                        <div className="h-3 rounded-full bg-[#EFE5FB] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${rekapStats.avgProgress}%`,
                              background: 'linear-gradient(90deg, #7626A8 0%, #A855F7 100%)'
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-[#F8F5FC] border border-[#EFE5FB] px-3.5 py-2.5 text-xs">
                          <span className="font-semibold text-[#4B4256]">Target Program</span>
                          <span className="font-extrabold text-[#211333]">100%</span>
                        </div>
                      </div>
                    </section>
                  </div>

                  {/* Row 2: Capaian per Tahap 8-Step (Vertical Bar Chart) + Distribusi Status Circle */}
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)] gap-5">
                    {/* Vertical Bar Chart */}
                    <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                      <div className="flex items-center gap-2">
                        <Layers className="h-5 w-5 text-[#7626A8]" />
                        <h3 className="text-[15px] font-extrabold text-[#211333]">
                          Capaian per Tahap 8-Step
                        </h3>
                      </div>

                      <div className="pt-2">
                        <div className="flex items-end gap-2 sm:gap-3 h-48">
                          {/* Y-Axis Scale */}
                          <div className="h-full flex flex-col justify-between text-[10px] font-medium text-[#746A80] pr-1 pb-6 shrink-0">
                            <span>100%</span>
                            <span>80%</span>
                            <span>60%</span>
                            <span>40%</span>
                            <span>20%</span>
                            <span>0%</span>
                          </div>

                          {/* 8 Vertical Bars */}
                          <div className="flex-1 h-full grid grid-cols-8 gap-2 sm:gap-3 items-end">
                            {rekapStepAverages.map(item => (
                              <div
                                key={item.step}
                                className="h-full flex flex-col items-center justify-end gap-1.5"
                              >
                                <span className="text-[11px] font-extrabold text-[#211333] tabular-nums">
                                  {item.pct}%
                                </span>
                                <div className="w-full flex-1 flex items-end justify-center">
                                  <div
                                    className="w-full max-w-[44px] rounded-t-lg transition-all duration-500"
                                    style={{
                                      height: `${Math.max(item.pct, item.pct > 0 ? 6 : 2)}%`,
                                      background:
                                        item.pct > 0
                                          ? 'linear-gradient(180deg, #A855F7 0%, #7626A8 100%)'
                                          : '#EFE5FB'
                                    }}
                                  />
                                </div>
                                <span className="text-[10px] sm:text-[11px] font-semibold text-[#4B4256] whitespace-nowrap">
                                  Step {item.step}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Distribusi Status Circle Donut */}
                    <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                      <div className="flex items-center gap-2">
                        <Award className="h-5 w-5 text-[#7626A8]" />
                        <h3 className="text-[15px] font-extrabold text-[#211333]">
                          Distribusi Status Circle
                        </h3>
                      </div>

                      {(() => {
                        const segRadius = 52;
                        const segCirc = 2 * Math.PI * segRadius;
                        const segments = [
                          { label: 'On Track', count: rekapStats.onTrack, color: '#22C55E' },
                          {
                            label: 'Perlu Perhatian',
                            count: rekapStats.perluPerhatian,
                            color: '#F59E0B'
                          },
                          { label: 'Terlambat', count: rekapStats.terlambat, color: '#EF4444' },
                          { label: 'Selesai', count: rekapStats.selesai, color: '#8B35C9' }
                        ];
                        let cumulative = 0;

                        return (
                          <div className="flex items-center justify-around gap-5 flex-wrap sm:flex-nowrap py-2">
                            <div className="relative h-36 w-36 shrink-0">
                              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                                <circle
                                  cx="70"
                                  cy="70"
                                  r={segRadius}
                                  fill="none"
                                  stroke="#EFE5FB"
                                  strokeWidth="22"
                                />
                                {rekapStats.total > 0 &&
                                  segments
                                    .filter(s => s.count > 0)
                                    .map(seg => {
                                      const frac = seg.count / rekapStats.total;
                                      const dash = Math.max(0, frac * segCirc - 2);
                                      const offset = -cumulative * segCirc;
                                      cumulative += frac;
                                      return (
                                        <circle
                                          key={seg.label}
                                          cx="70"
                                          cy="70"
                                          r={segRadius}
                                          fill="none"
                                          stroke={seg.color}
                                          strokeWidth="22"
                                          strokeDasharray={`${dash} ${segCirc}`}
                                          strokeDashoffset={offset}
                                        />
                                      );
                                    })}
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                                <span className="text-2xl font-extrabold text-[#211333] leading-none">
                                  {rekapStats.total}
                                </span>
                                <span className="text-[11px] font-semibold text-[#746A80] mt-1">
                                  Circle
                                </span>
                              </div>
                            </div>

                            <div className="flex-1 min-w-[165px] max-w-[230px] space-y-2.5 text-xs">
                              {segments.map(seg => (
                                <div
                                  key={seg.label}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="flex items-center gap-2 font-semibold text-[#4B4256]">
                                    <span
                                      className="h-2.5 w-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: seg.color }}
                                    />
                                    <span>{seg.label}</span>
                                  </span>
                                  <span className="font-bold text-[#211333] tabular-nums">
                                    {seg.count}{' '}
                                    <span className="text-[#746A80] font-semibold">
                                      ({formatPctId(seg.count, rekapStats.total)})
                                    </span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </section>
                  </div>

                  {/* Row 3: Detail Hasil Evaluasi per Circle + Kesimpulan & Rekomendasi */}
                  <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(310px,0.75fr)] gap-5 items-start">
                    {/* Detail Hasil Evaluasi per Circle */}
                    <section className="rounded-2xl border border-[#E8E0EF] bg-white shadow-2xs overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#F2EBF8] flex items-center gap-2.5">
                        <ClipboardCheck className="h-5 w-5 text-[#7626A8]" />
                        <h3 className="text-[15px] font-extrabold text-[#211333]">
                          Detail Hasil Evaluasi per Circle
                        </h3>
                      </div>

                      {rekapCircles.length === 0 ? (
                        <div className="p-8 text-center text-xs text-[#746A80]">
                          Tidak ada Circle yang cocok dengan filter laporan saat ini.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#541A83] border-b border-[#EFE5FB]">
                                <th className="py-3 pl-5 pr-2 w-10">No.</th>
                                <th className="py-3 px-3">Nama Circle</th>
                                <th className="py-3 px-2.5">ID Circle</th>
                                <th className="py-3 px-2.5">Tahap Saat Ini</th>
                                <th className="py-3 px-2.5 min-w-[125px]">Progres</th>
                                <th className="py-3 px-2.5">Status</th>
                                <th className="py-3 pl-2.5 pr-5">Evaluasi Singkat</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F2EBF8] text-xs">
                              {rekapCircles.map((c, idx) => {
                                const h = getCircleHealth(c);
                                const highestStep = c.files.reduce(
                                  (max, f) => Math.max(max, Number(f.step || 0)),
                                  0
                                );
                                const tahapLabel =
                                  highestStep > 0
                                    ? `Step ${highestStep} – ${STEP_TITLES[highestStep] || ''}`
                                    : 'Belum Mulai';
                                const latestRev =
                                  c.reviews.length > 0 ? c.reviews[c.reviews.length - 1] : null;
                                const evalSummary =
                                  latestRev?.comment ||
                                  (h.status === 'SELESAI'
                                    ? 'Seluruh tahapan 8-Step selesai dengan baik.'
                                    : h.status === 'ON_TRACK'
                                    ? 'Progres sesuai rencana.'
                                    : h.status === 'PERLU_PERHATIAN'
                                    ? 'Perlu percepatan & kelengkapan data.'
                                    : 'Terdapat keterlambatan penyusunan data.');

                                return (
                                  <tr
                                    key={c.participation.participationId}
                                    onClick={() => openCircleDetail(c.participation.participationId)}
                                    className="hover:bg-[#FAF7FE] cursor-pointer transition-colors group"
                                  >
                                    <td className="py-3.5 pl-5 pr-2 font-semibold text-[#746A80]">
                                      {idx + 1}
                                    </td>
                                    <td className="py-3.5 px-3 font-extrabold text-[#211333] group-hover:text-[#7626A8]">
                                      {c.participation.circleNameSnapshot}
                                    </td>
                                    <td className="py-3.5 px-2.5 font-mono font-semibold text-[#4B4256]">
                                      {c.participation.circleId}
                                    </td>
                                    <td className="py-3.5 px-2.5 text-[#4B4256]">{tahapLabel}</td>
                                    <td className="py-3.5 px-2.5">
                                      <div className="flex items-center gap-2">
                                        <div className="flex-1 h-2 rounded-full bg-[#EFE5FB] overflow-hidden">
                                          <div
                                            className="h-full rounded-full"
                                            style={{
                                              width: `${Math.max(
                                                h.progressPct,
                                                h.progressPct > 0 ? 6 : 0
                                              )}%`,
                                              background:
                                                'linear-gradient(90deg, #7626A8 0%, #A855F7 100%)'
                                            }}
                                          />
                                        </div>
                                        <span className="font-bold tabular-nums w-8 text-right">
                                          {h.progressPct}%
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-3.5 px-2.5">
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${h.badgeCls}`}
                                      >
                                        <span>{h.label}</span>
                                      </span>
                                    </td>
                                    <td className="py-3.5 pl-2.5 pr-5 text-[11px] text-[#4B4256] max-w-[210px]">
                                      <p className="line-clamp-2">{evalSummary}</p>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>

                    {/* Kesimpulan & Rekomendasi */}
                    <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                      <div className="flex items-center gap-2">
                        <ClipboardCheck className="h-5 w-5 text-[#7626A8]" />
                        <h3 className="text-[15px] font-extrabold text-[#211333]">
                          Kesimpulan & Rekomendasi
                        </h3>
                      </div>

                      <div className="space-y-2 pb-3 border-b border-[#F2EBF8]">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#541A83]">
                          <CheckCircle2 className="h-4 w-4 text-[#7626A8]" />
                          <span>Kesimpulan</span>
                        </div>
                        <p className="text-xs text-[#4B4256] leading-relaxed">
                          Rata-rata progres unit <strong>{picUnitLabel}</strong> adalah{' '}
                          <strong>{rekapStats.avgProgress}%</strong>. Sebanyak{' '}
                          <strong>
                            {rekapStats.onTrack} Circle (
                            {formatPctId(rekapStats.onTrack, rekapStats.total)})
                          </strong>{' '}
                          On Track,{' '}
                          <strong>
                            {rekapStats.perluPerhatian} Circle (
                            {formatPctId(rekapStats.perluPerhatian, rekapStats.total)})
                          </strong>{' '}
                          Perlu Perhatian, dan{' '}
                          <strong>
                            {rekapStats.terlambat} Circle (
                            {formatPctId(rekapStats.terlambat, rekapStats.total)})
                          </strong>{' '}
                          Terlambat.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#541A83]">
                          <Lightbulb className="h-4 w-4 text-[#7626A8]" />
                          <span>Rekomendasi Tindak Lanjut</span>
                        </div>
                        <ul className="space-y-1.5 text-xs text-[#4B4256] list-disc pl-4 leading-relaxed">
                          {rekapFocusCircle && (
                            <li>
                              Percepatan penyelesaian <strong>{rekapFocusCircle.stepText}</strong>{' '}
                              pada <strong>{rekapFocusCircle.name}</strong>.
                            </li>
                          )}
                          {rekapStats.perluPerhatian > 0 && (
                            <li>
                              Pendampingan intensif bersama Fasilitator untuk Circle berstatus{' '}
                              <strong>Perlu Perhatian</strong>.
                            </li>
                          )}
                          <li>
                            Monitoring mingguan berkala untuk memastikan target 8-Step tercapai
                            tepat waktu.
                          </li>
                        </ul>
                      </div>
                    </section>
                  </div>

                  {/* Bottom Catatan & Unduh Laporan (PDF) Footer */}
                  <section className="rounded-2xl border border-[#E8E0EF] bg-white px-5 py-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-2.5 text-xs text-[#4B4256]">
                      <Info className="h-4 w-4 text-[#7626A8] shrink-0 mt-0.5 sm:mt-0" />
                      <span>
                        <strong className="text-[#211333]">Catatan:</strong> Laporan ini merupakan
                        hasil monitoring Komite QCC Unit <strong>{picUnitLabel}</strong> periode
                        2026 – 2027. Data diambil dari progres Risalah 8-Step terkini.
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DFC7F7] bg-[#FAF5FF] hover:bg-[#F2E8FC] text-[#541A83] px-4 py-2.5 text-xs font-bold shrink-0 transition-colors"
                    >
                      <Download className="h-4 w-4 text-[#7626A8]" />
                      <span>Unduh Laporan (PDF)</span>
                    </button>
                  </section>
                </>
              ) : laporanSubTab === 'evaluasi' ? (
                /* Sub-Tab 2: Evaluasi Program (Full Evaluator Log) */
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <UbeSelect
                      value={reportRoleFilter}
                      onChange={setReportRoleFilter}
                      ariaLabel="Filter Role Evaluator"
                      className="w-full sm:w-56"
                      options={[
                        { value: 'ALL', label: 'Semua Evaluator' },
                        { value: 'FACILITATOR', label: 'Fasilitator QCC' },
                        { value: 'DEPT_HEAD', label: 'Department Head' },
                        { value: 'COMMITTEE', label: 'Komite QCC' }
                      ]}
                    />
                  </div>

                  <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-3">
                    <div className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-[#7626A8]" />
                      <h3 className="text-[15px] font-extrabold text-[#211333]">
                        Log Evaluasi & Approval ({allReports.length})
                      </h3>
                    </div>

                    {allReports.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#E8E0EF] bg-[#FAF7FE] p-8 text-center text-xs text-[#746A80]">
                        Belum ada catatan evaluasi atau approval yang tercatat.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {allReports.map(
                          ({ record, circleName, circleId, departemen, participationId }) => {
                            const isPositive =
                              record.decision === 'APPROVED' ||
                              record.decision === 'LULUS_REVIEW';
                            return (
                              <div
                                key={record.recordId}
                                onClick={() => openCircleDetail(participationId)}
                                className="rounded-xl border border-[#E8E0EF] bg-[#FAF7FE] hover:border-[#C084FC] p-3.5 text-xs space-y-1.5 cursor-pointer transition-colors"
                              >
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-extrabold text-[#3B0F63]">
                                      {circleName} ({circleId})
                                    </span>
                                    <span className="text-[#746A80]">· {departemen}</span>
                                    <span className="rounded-full bg-[#F2E8FC] px-2 py-0.5 text-[10px] font-bold text-[#6A1B9A]">
                                      {record.actorRole}
                                    </span>
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        isPositive
                                          ? 'bg-[#E8F8F0] text-[#15803D]'
                                          : 'bg-[#FEF5E7] text-[#B45309]'
                                      }`}
                                    >
                                      {record.decision}
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-[#746A80]">
                                    {formatDateTimeId(record.timestamp)}
                                  </span>
                                </div>
                                <div className="text-[11px] font-semibold text-[#7626A8]">
                                  {record.versionId} — oleh {record.actorName}
                                </div>
                                {record.comment && (
                                  <p className="text-[#4B4256] leading-relaxed">{record.comment}</p>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                /* Sub-Tab 3: Temuan & Rekomendasi */
                <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-5 w-5 text-[#7626A8]" />
                    <h3 className="text-[15px] font-extrabold text-[#211333]">
                      Temuan Prioritas & Rekomendasi Tindak Lanjut
                    </h3>
                  </div>

                  {rekapCircles.filter(c => {
                    const st = getCircleHealth(c).status;
                    return st === 'TERLAMBAT' || st === 'PERLU_PERHATIAN';
                  }).length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#BBF7D0] bg-[#F0FDF4] p-8 text-center text-xs font-semibold text-[#15803D]">
                      Seluruh Circle pada unit {picUnitLabel} dalam kondisi On Track / Selesai.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {rekapCircles
                        .filter(c => {
                          const st = getCircleHealth(c).status;
                          return st === 'TERLAMBAT' || st === 'PERLU_PERHATIAN';
                        })
                        .map(c => {
                          const h = getCircleHealth(c);
                          return (
                            <div
                              key={c.participation.participationId}
                              onClick={() => openCircleDetail(c.participation.participationId)}
                              className="rounded-xl border border-[#E8E0EF] bg-[#FAF7FE] hover:border-[#A34BE0] p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-extrabold text-[#3B0F63]">
                                    {c.participation.circleNameSnapshot} ({c.participation.circleId})
                                  </span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${h.badgeCls}`}
                                  >
                                    {h.label}
                                  </span>
                                </div>
                                <p className="text-xs text-[#4B4256]">
                                  {h.status === 'TERLAMBAT'
                                    ? 'Belum ada dokumen Risalah 8-Step yang diunggah. Rekomendasi: jadwalkan coaching awal bersama Fasilitator.'
                                    : `Progres saat ini ${h.progressPct}% dengan status revisi aktif. Rekomendasi: dampingi perbaikan dokumen sebelum tenggat.`}
                                </p>
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#7626A8]">
                                <span>Tinjau Circle</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#E8E0EF] px-2 py-2 grid grid-cols-4 gap-1 shadow-lg">
        {[
          { id: 'dashboard' as const, label: 'Dashboard', icon: Home },
          { id: 'monitoring' as const, label: 'Monitoring', icon: Layers },
          { id: 'rekap' as const, label: 'Rekap', icon: BarChart2 },
          { id: 'laporan' as const, label: 'Laporan', icon: FileText }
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
                active ? 'text-[#7626A8] bg-[#F2E8FC]' : 'text-[#746A80]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Inline Drive Preview Modal */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#211333]/75 backdrop-blur-xs p-4"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col border border-[#E8E0EF]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8E0EF] bg-[#FAF7FE]">
              <div className="text-sm font-bold text-[#211333] truncate">
                Step {previewFile.step} · {previewFile.fileName}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewFile.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DFC7F7] bg-[#F2E8FC] px-2.5 py-1.5 text-xs font-semibold text-[#7626A8] hover:bg-[#E7D3FA]"
                >
                  <span>Tab Baru</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-lg text-[#746A80] hover:bg-[#EFE5FB] hover:text-[#211333]"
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
