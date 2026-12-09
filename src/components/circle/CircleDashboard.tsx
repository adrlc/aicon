import React, { useState, useEffect, useCallback } from 'react';
import { CircleUser, CircleParticipation, Employee, CircleMember, ProjectData } from '../../types/circle';
import { CircleHeader } from './CircleHeader';
import { CircleSidebar, CircleTabKey } from './CircleSidebar';
import { OverviewTab } from './OverviewTab';
import { CircleProfileTab } from './CircleProfileTab';
import { MembersTab } from './MembersTab';
import { RisalahUploadTab } from './RisalahUploadTab';
import { ReviewFeedbackTab } from './ReviewFeedbackTab';
import {
  getWorkspaceCircleData,
  getAllWorkspaceDemoCircles,
  WorkspaceMockConfig,
  WorkspaceCircleRecord
} from '../../data/mockCircleWorkspace';
import {
  gasAddMember,
  gasGetWorkspace,
  gasListEvidence,
  gasRemoveMember,
  gasSearchEmployees,
  gasUpdateProfile,
  isGasBackendConfigured,
  type GasReviewRecord
} from '../../services/gasApi';
import { CloudConnectionModal } from '../common/CloudConnectionModal';
import { UbeLoadingState } from '../common/UbeLoadingState';
import { Info, X, ArrowRight, FolderX, Cloud, Home, Layers, Users, FileText, CheckCircle2 } from 'lucide-react';

interface CircleDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
}

export const CircleDashboard: React.FC<CircleDashboardProps> = ({
  user,
  onSignOut,
  onGoToPublic
}) => {
  // Navigation: Default is 'overview' (PRD-QCC-CW-01 Section 4)
  const [currentTab, setCurrentTab] = useState<CircleTabKey>('overview');

  // Active target identifier for demo loading
  const [activeIdentifier, setActiveIdentifier] = useState<string | null>(
    user.participationId?.trim() || user.circleId?.trim() || null
  );

  // In-memory data states
  const [participation, setParticipation] = useState<CircleParticipation | null>(null);
  const [members, setMembers] = useState<{ member: CircleMember; employee: Employee }[]>([]);
  const [leaderEmployee, setLeaderEmployee] = useState<Employee | undefined>(undefined);
  const [facilitatorEmployee, setFacilitatorEmployee] = useState<Employee | undefined>(undefined);
  const [deptHeadEmployee, setDeptHeadEmployee] = useState<Employee | undefined>(undefined);
  const [project, setProject] = useState<ProjectData | null>(null);
  const [mockConfig, setMockConfig] = useState<WorkspaceMockConfig | null>(null);
  const [rawReviews, setRawReviews] = useState<GasReviewRecord[]>([]);
  const [completedStepsCount, setCompletedStepsCount] = useState<number>(0);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aicon_workspace_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isLoading, setIsLoading] = useState(true);
  const [notFoundId, setNotFoundId] = useState<string | null>(null);
  const [prototypeNotice, setPrototypeNotice] = useState<string | null>(null);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [isCloudMode, setIsCloudMode] = useState<boolean>(() => isGasBackendConfigured());

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('aicon_workspace_sidebar_collapsed', String(next));
      } catch {
        // localStorage may fail in restricted sandboxes
      }
      return next;
    });
  };

  // Load workspace data: live Google Sheets when configured, otherwise local mock data
  const loadCircleData = useCallback(async (targetId: string | null) => {
    setIsLoading(true);
    setNotFoundId(null);

    if (!targetId?.trim()) {
      setParticipation(null);
      setMembers([]);
      setLeaderEmployee(undefined);
      setFacilitatorEmployee(undefined);
      setProject(null);
      setMockConfig(null);
      setNotFoundId(null);
      setIsLoading(false);
      return;
    }

    const cloudEnabled = isGasBackendConfigured();
    setIsCloudMode(cloudEnabled);

    if (cloudEnabled) {
      const res = await gasGetWorkspace(targetId);
      if (res.ok && res.data?.participation) {
        const live = res.data;
        setRawReviews((live.reviews as unknown as GasReviewRecord[]) || []);
        const fallbackMock = getWorkspaceCircleData(targetId);
        const mappedReviews: WorkspaceMockConfig['reviewFeedbacks'] = (live.reviews || []).map(
          (r: Record<string, unknown>, idx: number) => {
            const roleRaw = String(r.actorRole || '').toUpperCase();
            const reviewerRole: 'Facilitator QCC' | 'Department Head QCC' | 'Committee QCC' =
              roleRaw === 'DEPT_HEAD'
                ? 'Department Head QCC'
                : roleRaw === 'COMMITTEE'
                  ? 'Committee QCC'
                  : 'Facilitator QCC';
            const dec = String(r.decision || '').toUpperCase();
            const status: 'REVISION_REQUIRED' | 'APPROVED' | 'NOTE' =
              dec === 'APPROVED' || dec === 'LULUS_REVIEW'
                ? 'APPROVED'
                : dec === 'PERLU_REVISI' || dec === 'REJECTED'
                  ? 'REVISION_REQUIRED'
                  : 'NOTE';
            const stepText = String(r.versionId || 'Risalah 8-Step');
            const stepMatch = stepText.match(/Step\s*(\d)/i);
            return {
              id: String(r.recordId || `rev-${idx}`),
              reviewerRole,
              reviewerName: String(r.actorName || reviewerRole),
              date: r.timestamp
                ? new Date(String(r.timestamp)).toLocaleString('id-ID')
                : '-',
              status,
              relatedStep: stepText,
              stepNumber: stepMatch ? Number(stepMatch[1]) : 1,
              message: String(r.comment || dec)
            };
          }
        );

        const latestRev = mappedReviews.length > 0 ? mappedReviews[mappedReviews.length - 1] : null;
        const resolvedState: WorkspaceMockConfig['state'] =
          latestRev?.status === 'APPROVED'
            ? 'READY_FOR_NEXT_STAGE'
            : latestRev?.status === 'REVISION_REQUIRED'
              ? 'REVISION_REQUIRED'
              : 'PREPARING_RISALAH';
        const resolvedStateLabel =
          latestRev?.status === 'APPROVED'
            ? 'Disetujui / Lulus Review'
            : latestRev?.status === 'REVISION_REQUIRED'
              ? 'Perlu Revisi'
              : 'Aktif (Google Sheets)';

        // Resolve Department Head dari response GAS atau lookup langsung ke sheet Personal Profile via deptHeadEmployeeId
        let resolvedDeptHead: Employee | null = live.deptHeadEmployee || null;
        const dhId = String(live.participation.deptHeadEmployeeId || '').trim();
        if (!resolvedDeptHead && dhId) {
          const cleanNip = dhId.replace(/^EMP-/i, '');
          const searchRes = await gasSearchEmployees({
            query: cleanNip,
            limit: 20
          });
          if (searchRes.ok && searchRes.data?.employees) {
            resolvedDeptHead =
              searchRes.data.employees.find(
                (e) =>
                  String(e.employeeId) === dhId ||
                  String(e.nip) === dhId ||
                  String(e.nip) === cleanNip
              ) || null;
          }
        }

        const defaultConfig: WorkspaceMockConfig = {
          ...(fallbackMock?.config ?? {
            circleDataEditableUntilFinalSubmission: true,
            registrationStatus: 'ACTIVE',
            risalahStatus: 'IN_PROGRESS',
            departmentHead: {
              namaLengkap: resolvedDeptHead?.namaLengkap || 'Belum ditetapkan',
              nip: resolvedDeptHead?.nip || (dhId || '-'),
              jabatan: resolvedDeptHead?.jabatan || 'Department Head',
              departemen: resolvedDeptHead?.departemen || live.participation.departemen
            },
            activeCycle: 'AICON 2027 · QCC Release 1',
            nextAction: {
              title: 'Lanjutkan Upload Risalah 8-Step',
              description: 'Unggah file PDF / PPT Risalah 8-Step Anda ke Google Drive.',
              actionLabel: 'Buka Risalah 8-Step',
              targetTab: 'risalah',
              isImplemented: true
            },
            timelines: [
              { id: 'tl-1', title: 'Registrasi Circle', date: '2027', status: 'COMPLETED' },
              { id: 'tl-2', title: 'Upload Risalah 8-Step (PDF / PPT)', date: '2027', status: 'UPCOMING' }
            ]
          }),
          ...(resolvedDeptHead
            ? {
                departmentHead: {
                  namaLengkap: resolvedDeptHead.namaLengkap,
                  nip: resolvedDeptHead.nip,
                  jabatan: resolvedDeptHead.jabatan || 'Department Head',
                  departemen: resolvedDeptHead.departemen || live.participation.departemen
                }
              }
            : {}),
          state: resolvedState,
          stateLabel: resolvedStateLabel,
          reviewFeedbacks: mappedReviews.length > 0 ? mappedReviews : (fallbackMock?.config.reviewFeedbacks ?? [])
        };

        // Hitung jumlah step Risalah (1-8) yang benar-benar sudah memiliki file terunggah di Google Drive
        let realCompletedSteps = 0;
        const evRes = await gasListEvidence(live.participation.participationId);
        if (evRes.ok && evRes.data?.files) {
          const uniqueSteps = new Set<number>();
          evRes.data.files.forEach((f) => {
            const st = Number((f as unknown as Record<string, unknown>).step || 0);
            if (st >= 1 && st <= 8) uniqueSteps.add(st);
          });
          realCompletedSteps = uniqueSteps.size;
        }

        setParticipation(live.participation);
        setLeaderEmployee(live.leaderEmployee || fallbackMock?.leaderEmployee);
        setFacilitatorEmployee(live.facilitatorEmployee || fallbackMock?.facilitatorEmployee);
        setDeptHeadEmployee(resolvedDeptHead || undefined);
        setMembers(live.members || []);
        setProject(live.project || fallbackMock?.project || null);
        setCompletedStepsCount(realCompletedSteps);
        setMockConfig(defaultConfig);
        setIsLoading(false);
        return;
      }
      // Jika tidak ditemukan di Sheets, tampilkan notice namun jangan silent fallback
      setNotFoundId(targetId);
      setParticipation(null);
      setMembers([]);
      setLeaderEmployee(undefined);
      setFacilitatorEmployee(undefined);
      setProject(null);
      setMockConfig(null);
      setPrototypeNotice(res.error || `Data Circle ${targetId} tidak ditemukan di Google Sheets.`);
      setIsLoading(false);
      return;
    }

    // Look up from authoritative mockCircleWorkspace module. No fallback is permitted.
    const record: WorkspaceCircleRecord | null = getWorkspaceCircleData(targetId);

    if (!record) {
      setNotFoundId(targetId);
      setParticipation(null);
      setMembers([]);
      setLeaderEmployee(undefined);
      setFacilitatorEmployee(undefined);
      setProject(null);
      setMockConfig(null);
      setIsLoading(false);
      return;
    }

    // Populate shared in-memory state
    setParticipation(record.participation);
    setLeaderEmployee(record.leaderEmployee);
    setFacilitatorEmployee(record.facilitatorEmployee);
    setMembers(record.members);
    setProject(record.project);
    setMockConfig(record.config);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadCircleData(activeIdentifier);
  }, [loadCircleData, activeIdentifier]);

  // In-memory roster management
  const handleAddMember = (employee: Employee): { success: boolean; message: string } => {
    if (!participation) return { success: false, message: 'Data Circle belum dimuat.' };

    // Duplicate prevention
    if (members.some(m => m.employee.employeeId === employee.employeeId)) {
      return { success: false, message: 'Karyawan ini sudah terdaftar dalam susunan tim Circle.' };
    }

    // Leader exclusion
    if (employee.employeeId === participation.leaderEmployeeId) {
      return { success: false, message: 'Circle Leader sudah terdaftar dan tidak dapat ditambahkan sebagai anggota reguler.' };
    }

    const newMemberRecord: CircleMember = {
      participationId: participation.participationId,
      employeeId: employee.employeeId,
      memberRole: 'MEMBER',
      addedAt: new Date().toISOString(),
      addedBy: user.userId
    };

    setMembers(prev => [...prev, { member: newMemberRecord, employee }]);

    if (isGasBackendConfigured()) {
      void gasAddMember({
        participationId: participation.participationId,
        employeeId: employee.employeeId,
        addedBy: user.userId
      }).then(res => {
        if (!res.ok) {
          setPrototypeNotice(`Gagal menyimpan anggota ke Google Sheets: ${res.error || 'Unknown error'}`);
        } else {
          setPrototypeNotice(`Anggota ${employee.namaLengkap} berhasil disimpan ke Google Sheets.`);
        }
      });
      return {
        success: true,
        message: `Anggota ${employee.namaLengkap} ditambahkan dan sedang disinkronkan ke Google Sheets.`
      };
    }

    return {
      success: true,
      message: `Anggota ${employee.namaLengkap} ditambahkan ke sesi lokal (belum terhubung ke Google Sheets).`
    };
  };

  const handleRemoveMember = (employeeId: string): { success: boolean; message: string } => {
    setMembers(prev => prev.filter(m => m.employee.employeeId !== employeeId));

    if (participation && isGasBackendConfigured()) {
      void gasRemoveMember({
        participationId: participation.participationId,
        employeeId,
        removedBy: user.userId
      }).then(res => {
        if (!res.ok) {
          setPrototypeNotice(`Gagal menghapus anggota di Google Sheets: ${res.error || 'Unknown error'}`);
        } else {
          setPrototypeNotice('Anggota berhasil dihapus dari Google Sheets.');
        }
      });
      return {
        success: true,
        message: 'Anggota dihapus dan sedang disinkronkan ke Google Sheets.'
      };
    }

    return {
      success: true,
      message: 'Anggota dihapus dari sesi lokal (belum terhubung ke Google Sheets).'
    };
  };

  // Shared profile & governance updater (persists to Google Sheets when configured)
  const handleUpdateProfile = (updated: {
    circleNameSnapshot: string;
    divisi: string;
    subDivisi: string;
    departemen: string;
    leaderEmployee?: Employee;
    facilitatorEmployee?: Employee;
    deptHeadEmployee?: Employee;
  }) => {
    const nextLeaderId = updated.leaderEmployee?.employeeId || participation?.leaderEmployeeId || '';
    const nextFacId =
      updated.facilitatorEmployee?.employeeId || participation?.facilitatorEmployeeId || '';
    const nextDhId =
      updated.deptHeadEmployee?.employeeId || participation?.deptHeadEmployeeId || '';

    setParticipation(prev =>
      prev
        ? {
            ...prev,
            circleNameSnapshot: updated.circleNameSnapshot,
            divisi: updated.divisi,
            subDivisi: updated.subDivisi,
            departemen: updated.departemen,
            leaderEmployeeId: nextLeaderId,
            facilitatorEmployeeId: nextFacId,
            deptHeadEmployeeId: nextDhId
          }
        : prev
    );

    if (updated.leaderEmployee) setLeaderEmployee(updated.leaderEmployee);
    if (updated.facilitatorEmployee) setFacilitatorEmployee(updated.facilitatorEmployee);
    if (updated.deptHeadEmployee) setDeptHeadEmployee(updated.deptHeadEmployee);

    if (participation && isGasBackendConfigured()) {
      void gasUpdateProfile({
        participationId: participation.participationId,
        circleNameSnapshot: updated.circleNameSnapshot,
        divisi: updated.divisi,
        subDivisi: updated.subDivisi,
        departemen: updated.departemen,
        leaderEmployeeId: nextLeaderId,
        facilitatorEmployeeId: nextFacId,
        deptHeadEmployeeId: nextDhId,
        actorId: user.userId,
        actorName: user.circleName
      }).then(res => {
        if (!res.ok) {
          setPrototypeNotice(`Gagal memperbarui profil di Google Sheets: ${res.error || 'Unknown error'}`);
        } else {
          setPrototypeNotice('Profil & Tata Kelola Circle berhasil diperbarui di Google Sheets.');
        }
      });
    }
  };

  const handleShowNotice = (msg: string) => {
    setPrototypeNotice(msg);
  };

  // Handle switching to another demo circle from Not Found or debug assistant
  const handleSelectDemoCircle = (demoParticipationId: string) => {
    setActiveIdentifier(demoParticipationId);
  };

  if (isLoading) {
    return (
      <UbeLoadingState
        variant="fullscreen"
        title="Memuat Circle Workspace..."
        subtitle={
          isCloudMode
            ? 'Menghubungkan data Circle & Risalah dari Google Sheets'
            : 'Memvalidasi data workspace AICON 2027'
        }
      />
    );
  }

  // Not Found State (Honest, explicit, no silent fallback to CP00001)
  if (notFoundId || !participation || !mockConfig) {
    const availableCircles = getAllWorkspaceDemoCircles();
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="rounded-2xl border border-amber-200 bg-white p-6 sm:p-8 max-w-lg w-full text-center shadow-lg">
          <div className="h-14 w-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-700 mb-4 shadow-2xs">
            <FolderX className="h-7 w-7" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] font-heading">
            Data Circle Tidak Ditemukan
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#475569] leading-relaxed">
            {notFoundId ? (
              <>Data Circle dengan identitas <code className="bg-[#F1F5F9] px-2 py-0.5 rounded font-mono text-[#008FA8] font-bold">{notFoundId}</code> tidak terdaftar dalam repositori demonstrasi.</>
            ) : (
              <>Sesi ini tidak memiliki identitas Circle yang valid. Pilih data demonstrasi secara eksplisit di bawah, atau kembali ke halaman masuk.</>
            )}
          </p>
          <div className="mt-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B] text-left">
            <strong className="text-[#0F172A] block mb-1">Ketentuan Integritas Mock Data:</strong>
            Sistem tidak melakukan pengalihan otomatis ke Circle lain (silent fallback) untuk mencegah kesalahan interpretasi data.
          </div>

          {/* Explicit Demonstration Circle Options */}
          <div className="mt-6 text-left">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] block mb-2">
              Pilih Circle Demonstrasi yang Tersedia (data contoh):
            </span>
            <p className="text-[11px] text-[#64748B] mb-3">Memilih opsi di bawah hanya memuat data contoh untuk prototipe; tindakan ini tidak memulihkan akun atau mengubah keanggotaan sebenarnya.</p>
            <div className="space-y-2">
              {availableCircles.map(c => (
                <button
                  key={c.participationId}
                  type="button"
                  onClick={() => handleSelectDemoCircle(c.participationId)}
                  className="w-full p-3 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#008FA8] hover:bg-[#F0F9FF] transition-all flex items-center justify-between text-left group"
                >
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] group-hover:text-[#008FA8]">
                      {c.circleName} ({c.circleId})
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {c.departemen} · <span className="font-medium text-[#008FA8]">{c.stageLabel}</span>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#94A3B8] group-hover:text-[#008FA8] group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#F1F5F9] flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={onGoToPublic}
              className="flex-1 py-2.5 px-4 rounded-xl border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] text-xs font-semibold"
            >
              Kembali ke Beranda
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white text-xs font-semibold"
            >
              Halaman Masuk
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8F5FC] text-[#211333]">
      {/* Collapsible Left Purple Enterprise Sidebar */}
      <CircleSidebar
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        participation={participation}
        memberCount={1 + members.filter(m => m.employee.employeeId !== participation.leaderEmployeeId).length}
        user={user}
        leaderEmployee={leaderEmployee}
        onSignOut={onSignOut}
        onGoToPublic={onGoToPublic}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        hasRevisionRequired={mockConfig.state === 'REVISION_REQUIRED'}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
      />

      {/* Main Workspace Canvas */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-[#F8F5FC] transition-all duration-200">
        {/* Top Header */}
        <CircleHeader
          currentTab={currentTab}
          circleName={participation.circleNameSnapshot}
          stateLabel={mockConfig.stateLabel}
          isCloudMode={isCloudMode}
          onGoToPublic={onGoToPublic}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebarCollapse={handleToggleSidebarCollapse}
        />

        {/* Cloud / Local Storage Status Banner */}
        <div className="px-4 sm:px-6 lg:px-7 pt-3.5">
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 ${
              isCloudMode
                ? 'bg-[#ECFBF3] border-[#C6F0D8] text-[#14532D]'
                : 'bg-[#F4ECFD] border-[#E8E0EF] text-[#541A83]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  isCloudMode ? 'bg-[#16A36A]' : 'bg-[#7626A8]'
                }`}
              />
              <span className="truncate">
                {isCloudMode ? (
                  <>
                    <strong>Google Sheets & Drive Aktif:</strong>{' '}
                    <span className="hidden sm:inline">Data Circle, versi Risalah, dan lampiran tersimpan otomatis ke cloud Anda.</span>
                    <span className="sm:hidden">Data tersimpan otomatis ke cloud Anda.</span>
                  </>
                ) : (
                  <>
                    <strong>Mode Lokal:</strong>{' '}
                    <span className="hidden sm:inline">Belum terhubung ke Google Sheets & Drive. Klik Pengaturan Cloud untuk menghubungkan.</span>
                    <span className="sm:hidden">Belum terhubung ke cloud.</span>
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCloudModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D5BBEF] bg-white px-3 py-1 text-[11px] font-semibold text-[#541A83] hover:bg-[#F8F2FD] transition-colors"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isCloudMode ? 'Pengaturan Cloud' : 'Hubungkan Cloud'}</span>
                <span className="sm:hidden">Cloud</span>
              </button>
              <span className="hidden sm:inline-flex text-[11px] font-mono font-bold text-[#541A83] bg-[#F2E8FC] px-2.5 py-1 rounded-full">
                {participation.circleId}
              </span>
            </div>
          </div>
        </div>

        {/* Global Action Toast Notice (if triggered) */}
        {prototypeNotice && (
          <div className="px-4 sm:px-6 lg:px-7 pt-3">
            <div className="rounded-xl bg-[#F4ECFD] border border-[#D5BBEF] py-2.5 px-4 text-xs text-[#541A83] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-[#7626A8] shrink-0" />
                <span>{prototypeNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setPrototypeNotice(null)}
                className="text-xs font-bold text-[#541A83] hover:text-[#211333] shrink-0 p-1"
                aria-label="Tutup pemberitahuan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Tab Viewport (with bottom padding on mobile for Bottom Navigation) */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 pb-24 lg:pb-8 max-w-[1520px] w-full mx-auto">
          {/* TAB 1: OVERVIEW (Default) */}
          {currentTab === 'overview' && (
            <OverviewTab
              participation={participation}
              leaderEmployee={leaderEmployee}
              facilitatorEmployee={facilitatorEmployee}
              memberCount={1 + members.filter(m => m.employee.employeeId !== participation.leaderEmployeeId).length}
              project={project}
              completedStepsCount={completedStepsCount}
              mockConfig={mockConfig}
              onNavigateTab={setCurrentTab}
              onShowPrototypeNotice={handleShowNotice}
            />
          )}

          {/* TAB 2: CIRCLE PROFILE */}
          {currentTab === 'profile' && (
            <CircleProfileTab
              participation={participation}
              leaderEmployee={leaderEmployee}
              facilitatorEmployee={facilitatorEmployee}
              deptHeadEmployee={deptHeadEmployee}
              mockConfig={mockConfig}
              onUpdateProfile={handleUpdateProfile}
              onShowNotice={handleShowNotice}
            />
          )}

          {/* TAB 3: MEMBERS */}
          {currentTab === 'members' && (
            <MembersTab
              participation={participation}
              members={members}
              leaderEmployee={leaderEmployee}
              facilitatorEmployee={facilitatorEmployee}
              mockConfig={mockConfig}
              onAddMember={handleAddMember}
              onRemoveMember={handleRemoveMember}
              onNavigateProfile={() => setCurrentTab('profile')}
              onShowNotice={handleShowNotice}
            />
          )}

          {/* TAB 4: UPLOAD RISALAH (PDF / PPT) */}
          {currentTab === 'risalah' && (
            <RisalahUploadTab
              participation={participation}
              project={project}
              mockConfig={mockConfig}
              reviews={rawReviews}
              onCompletedStepsChange={setCompletedStepsCount}
              onNavigateFeedback={() => setCurrentTab('feedback')}
              onShowNotice={handleShowNotice}
            />
          )}

          {/* TAB 5: REVIEW & FEEDBACK */}
          {currentTab === 'feedback' && (
            <ReviewFeedbackTab
              participation={participation}
              mockConfig={mockConfig}
              onNavigateRisalah={() => setCurrentTab('risalah')}
              onShowNotice={handleShowNotice}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (<= 1023px) — AICON 2027 App Experience */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white border-t border-[#E8E0EF] px-1 py-1.5"
        aria-label="Navigasi Mobile Workspace"
      >
        <div className="grid grid-cols-5 gap-0.5">
          {[
            { key: 'overview' as const, label: 'Overview', icon: Home },
            { key: 'profile' as const, label: 'Profile', icon: Layers },
            { key: 'members' as const, label: 'Members', icon: Users },
            { key: 'risalah' as const, label: '8-Step', icon: FileText },
            { key: 'feedback' as const, label: 'Review', icon: CheckCircle2 }
          ].map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setCurrentTab(item.key)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10.5px] font-semibold transition-colors ${
                  isActive ? 'text-[#541A83]' : 'text-[#746A80]'
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? 'text-[#7626A8]' : 'text-[#746A80]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <CloudConnectionModal
        isOpen={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        onConnectionChanged={() => {
          setIsCloudMode(isGasBackendConfigured());
          void loadCircleData(activeIdentifier);
        }}
      />
    </div>
  );
};
