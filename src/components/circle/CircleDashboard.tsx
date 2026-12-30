import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  type GasReassignFacilitatorResponse,
  type GasReviewRecord
} from '../../services/gasApi';
import {
  normalizeFacilitatorEmpKey,
  readLocalFacilitatorOverride
} from '../../services/facilitatorReassignmentService';
import { CloudConnectionModal } from '../common/CloudConnectionModal';
import { UbeLoadingState } from '../common/UbeLoadingState';
import { WorkspaceGuidedTour } from '../common/WorkspaceGuidedTour';
import { WorkspaceFaqPage } from '../common/WorkspaceFaqPage';
import { useIsDesktopViewport } from '../../hooks/useIsDesktopViewport';
import {
  type RawDocumentRecord,
  evaluateCircleCompletionStatus,
  normalizeGasReviews,
  normalizeMockReviews
} from '../../utils/risalahDocumentVersioning';
import {
  computeCircleStatusFingerprint,
  loadLocalSyncReviews,
  mergeEvidenceFilesIdempotent,
  mergeReviewRecordsIdempotent,
  startResilientBackgroundSync,
  subscribeStatusSync
} from '../../services/realtimeStatusSync';
import { Info, X, ArrowRight, FolderX, Cloud, Home, Layers, Users, FileText, CheckCircle2, HelpCircle } from 'lucide-react';

interface CircleDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
}

const isLegacyRemovedRoleRecord = (r: Record<string, unknown>): boolean => {
  const roleRaw = String(r.actorRole || '').trim().toUpperCase();
  const typeRaw = String(r.recordType || '').trim().toUpperCase();
  return (
    roleRaw.includes('DEPT_HEAD') ||
    roleRaw.includes('DEPARTMENT HEAD') ||
    roleRaw.includes('SPONSOR') ||
    typeRaw === 'DEPT_HEAD_APPROVAL'
  );
};

const mapGasReviewsToMockFeedbacks = (
  records: Record<string, unknown>[]
): WorkspaceMockConfig['reviewFeedbacks'] =>
  records.map((r, idx) => {
    const roleRaw = String(r.actorRole || '').toUpperCase();
    const reviewerRole: 'Facilitator QCC' | 'Committee QCC' =
      roleRaw === 'COMMITTEE' ? 'Committee QCC' : 'Facilitator QCC';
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
      date: r.timestamp ? new Date(String(r.timestamp)).toLocaleString('id-ID') : '-',
      status,
      relatedStep: stepText,
      stepNumber: stepMatch ? Number(stepMatch[1]) : 1,
      message: String(r.comment || dec)
    };
  });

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
  const [project, setProject] = useState<ProjectData | null>(null);
  const [mockConfig, setMockConfig] = useState<WorkspaceMockConfig | null>(null);
  const [evidenceFiles, setEvidenceFiles] = useState<RawDocumentRecord[]>([]);
  const [rawReviews, setRawReviews] = useState<GasReviewRecord[]>([]);
  const [targetRisalahStep, setTargetRisalahStep] = useState<number | undefined>(undefined);

  const isDesktopViewport = useIsDesktopViewport();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aicon_workspace_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notFoundId, setNotFoundId] = useState<string | null>(null);
  const [prototypeNotice, setPrototypeNotice] = useState<string | null>(null);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [isCloudMode, setIsCloudMode] = useState<boolean>(() => isGasBackendConfigured());

  // Monotonic sequence & fingerprint refs to prevent race conditions and unnecessary re-renders
  const syncRequestSeqRef = useRef(0);
  const lastStatusFingerprintRef = useRef<string>('');
  const bgSyncHandleRef = useRef<{ triggerNow: () => void; stop: () => void } | null>(null);
  const facilitatorCacheRef = useRef<Employee | null>(null);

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
  const loadCircleData = useCallback(
    async (targetId: string | null, options?: { silent?: boolean }): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      const reqSeq = ++syncRequestSeqRef.current;

      if (!silent) {
        setIsLoading(true);
        setNotFoundId(null);
      }

      if (!targetId?.trim()) {
        if (!silent) {
          setParticipation(null);
          setMembers([]);
          setLeaderEmployee(undefined);
          setFacilitatorEmployee(undefined);
          setProject(null);
          setMockConfig(null);
          setEvidenceFiles([]);
          setRawReviews([]);
          setNotFoundId(null);
          setIsLoading(false);
        }
        return false;
      }

      const cloudEnabled = isGasBackendConfigured();
      setIsCloudMode(cloudEnabled);

      if (cloudEnabled) {
        const res = await gasGetWorkspace(targetId);
        // Drop stale out-of-order response
        if (reqSeq !== syncRequestSeqRef.current) return true;

        if (res.ok && res.data?.participation) {
          const live = res.data;
          const fallbackMock = getWorkspaceCircleData(targetId);

          const circleAllowedReviews = (live.reviews || []).filter(
            (r: Record<string, unknown>) => !isLegacyRemovedRoleRecord(r)
          );
          const liveReviewsList = circleAllowedReviews as unknown as GasReviewRecord[];

          // Use atomic `files` from gasGetWorkspace when available (new GAS), otherwise fetch gasListEvidence
          let loadedEvidenceFiles: RawDocumentRecord[] = [];
          if (Array.isArray(live.files)) {
            loadedEvidenceFiles = live.files as unknown as RawDocumentRecord[];
          } else {
            const evRes = await gasListEvidence(live.participation.participationId);
            if (reqSeq !== syncRequestSeqRef.current) return true;
            if (evRes.ok && evRes.data?.files) {
              loadedEvidenceFiles = evRes.data.files as unknown as RawDocumentRecord[];
            } else if (silent) {
              // Transient network error on silent background sync -> preserve current state cleanly
              return false;
            }
          }

          const nextFingerprint = computeCircleStatusFingerprint(
            loadedEvidenceFiles,
            liveReviewsList
          );

          // Fast path for silent background sync: only update files/reviews when status-affecting data changed
          if (silent) {
            if (nextFingerprint !== lastStatusFingerprintRef.current) {
              lastStatusFingerprintRef.current = nextFingerprint;
              setEvidenceFiles(loadedEvidenceFiles);
              setRawReviews(liveReviewsList);
              setMockConfig(prev =>
                prev
                  ? {
                      ...prev,
                      reviewFeedbacks: mapGasReviewsToMockFeedbacks(circleAllowedReviews)
                    }
                  : prev
              );
            }
            setParticipation(live.participation);
            setMembers(live.members || []);
            // Keep Facilitator synced across silent refreshes if reassigned
            const liveFacId = String(live.participation.facilitatorEmployeeId || '').trim();
            const cachedFacId = String(facilitatorCacheRef.current?.employeeId || '').trim();
            if (live.facilitatorEmployee) {
              facilitatorCacheRef.current = live.facilitatorEmployee;
              setFacilitatorEmployee(live.facilitatorEmployee);
            } else if (
              liveFacId &&
              normalizeFacilitatorEmpKey(liveFacId) !== normalizeFacilitatorEmpKey(cachedFacId)
            ) {
              const cleanFacNip = liveFacId.replace(/^EMP-/i, '');
              const facSearchRes = await gasSearchEmployees({ query: cleanFacNip, limit: 20 });
              if (reqSeq === syncRequestSeqRef.current && facSearchRes.ok && facSearchRes.data?.employees) {
                const found = facSearchRes.data.employees.find(
                  (e) =>
                    normalizeFacilitatorEmpKey(e.employeeId) === normalizeFacilitatorEmpKey(liveFacId) ||
                    normalizeFacilitatorEmpKey(e.nip) === normalizeFacilitatorEmpKey(liveFacId)
                );
                if (found) {
                  facilitatorCacheRef.current = found;
                  setFacilitatorEmployee(found);
                }
              }
            }
            return true;
          }

          // Resolve Facilitator from GAS response or Personal Profile lookup (cached across refreshes)
          let resolvedFacilitator: Employee | null =
            live.facilitatorEmployee || facilitatorCacheRef.current || null;
          const facId = String(live.participation.facilitatorEmployeeId || '').trim();
          if (!resolvedFacilitator && facId) {
            const cleanFacNip = facId.replace(/^EMP-/i, '');
            const facSearchRes = await gasSearchEmployees({
              query: cleanFacNip,
              limit: 20
            });
            if (reqSeq !== syncRequestSeqRef.current) return true;
            if (facSearchRes.ok && facSearchRes.data?.employees) {
              resolvedFacilitator =
                facSearchRes.data.employees.find(
                  (e) =>
                    String(e.employeeId) === facId ||
                    String(e.nip) === facId ||
                    String(e.nip) === cleanFacNip
                ) || null;
            }
          }
          if (resolvedFacilitator) {
            facilitatorCacheRef.current = resolvedFacilitator;
          }

          const mappedReviews = mapGasReviewsToMockFeedbacks(circleAllowedReviews);
          const defaultConfig: WorkspaceMockConfig = {
            ...(fallbackMock?.config ?? {
              circleDataEditableUntilFinalSubmission: true,
              registrationStatus: 'ACTIVE',
              risalahStatus: 'IN_PROGRESS',
              activeCycle: 'AICON 2027 · QCC Release 1',
              nextAction: {
                title: 'Lanjutkan Upload Risalah 8-Step',
                description: 'Unggah file PDF Risalah 8-Step Anda ke Google Drive.',
                actionLabel: 'Buka Risalah 8-Step',
                targetTab: 'risalah',
                isImplemented: true
              },
              timelines: [
                { id: 'tl-1', title: 'Registrasi Circle', date: '2027', status: 'COMPLETED' },
                { id: 'tl-2', title: 'Upload Risalah 8-Step (PDF)', date: '2027', status: 'UPCOMING' }
              ]
            }),
            state: 'PREPARING_RISALAH',
            stateLabel: 'Aktif (Google Sheets)',
            reviewFeedbacks: mappedReviews
          };

          lastStatusFingerprintRef.current = nextFingerprint;
          setParticipation(live.participation);
          setLeaderEmployee(live.leaderEmployee || fallbackMock?.leaderEmployee);
          setFacilitatorEmployee(resolvedFacilitator || undefined);
          setMembers(live.members || []);
          setProject(live.project || fallbackMock?.project || null);
          setEvidenceFiles(loadedEvidenceFiles);
          setRawReviews(liveReviewsList);
          setMockConfig(defaultConfig);
          setIsLoading(false);
          return true;
        }

        if (silent) {
          return false;
        }

        // Jika tidak ditemukan di Sheets, tampilkan notice namun jangan silent fallback
        setNotFoundId(targetId);
        setParticipation(null);
        setMembers([]);
        setLeaderEmployee(undefined);
        setFacilitatorEmployee(undefined);
        setProject(null);
        setMockConfig(null);
        setEvidenceFiles([]);
        setRawReviews([]);
        setPrototypeNotice(res.error || `Data Circle ${targetId} tidak ditemukan di Google Sheets.`);
        setIsLoading(false);
        return false;
      }

      // Look up from authoritative mockCircleWorkspace module. No fallback is permitted.
      const record: WorkspaceCircleRecord | null = getWorkspaceCircleData(targetId);

      if (!record) {
        if (!silent) {
          setNotFoundId(targetId);
          setParticipation(null);
          setMembers([]);
          setLeaderEmployee(undefined);
          setFacilitatorEmployee(undefined);
          setProject(null);
          setMockConfig(null);
          setIsLoading(false);
        }
        return false;
      }

      // Populate shared in-memory state from localStorage (uploads + synced local reviews)
      let localEvidenceFiles: RawDocumentRecord[] = [];
      try {
        const saved = localStorage.getItem(
          `aicon:risalah-step-uploads:v1:${record.participation.participationId}`
        );
        if (saved) {
          localEvidenceFiles = JSON.parse(saved) as RawDocumentRecord[];
        }
      } catch {
        localEvidenceFiles = [];
      }

      const localSyncedReviews = loadLocalSyncReviews(record.participation.participationId).filter(
        (r) => !isLegacyRemovedRoleRecord(r as unknown as Record<string, unknown>)
      );

      const nextFingerprint = computeCircleStatusFingerprint(
        localEvidenceFiles,
        localSyncedReviews
      );

      if (silent) {
        if (nextFingerprint !== lastStatusFingerprintRef.current) {
          lastStatusFingerprintRef.current = nextFingerprint;
          setEvidenceFiles(localEvidenceFiles);
          setRawReviews(localSyncedReviews);
        }
        return true;
      }

      const sanitizedLocalConfig: WorkspaceMockConfig = {
        ...record.config,
        reviewFeedbacks: (record.config.reviewFeedbacks || []).filter((fb) => {
          const upperRole = String(fb.reviewerRole || '').toUpperCase();
          return (
            !upperRole.includes('DEPT_HEAD') &&
            !upperRole.includes('DEPARTMENT HEAD') &&
            !upperRole.includes('SPONSOR')
          );
        })
      };

      const localFacOverride = readLocalFacilitatorOverride(record.participation.participationId);
      const effectiveParticipation = localFacOverride
        ? {
            ...record.participation,
            facilitatorEmployeeId: localFacOverride.facilitatorEmployeeId,
            updatedAt: localFacOverride.updatedAt
          }
        : record.participation;
      const effectiveFacilitator = localFacOverride
        ? localFacOverride.facilitatorEmployee
        : record.facilitatorEmployee;

      lastStatusFingerprintRef.current = nextFingerprint;
      setParticipation(effectiveParticipation);
      setLeaderEmployee(record.leaderEmployee);
      setFacilitatorEmployee(effectiveFacilitator);
      setMembers(record.members);
      setProject(record.project);
      setEvidenceFiles(localEvidenceFiles);
      setRawReviews(localSyncedReviews);
      setMockConfig(sanitizedLocalConfig);
      setIsLoading(false);
      return true;
    },
    []
  );

  useEffect(() => {
    facilitatorCacheRef.current = null;
    lastStatusFingerprintRef.current = '';
    void loadCircleData(activeIdentifier, { silent: false });
  }, [loadCircleData, activeIdentifier]);

  const handleRefreshWorkspace = useCallback(async () => {
    if (!activeIdentifier || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await loadCircleData(activeIdentifier, { silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }, [activeIdentifier, isRefreshing, loadCircleData]);

  // Real-time synchronization: cross-workspace BroadcastChannel/storage events + resilient background sync
  const activeParticipationId = participation?.participationId || null;

  const evidenceFilesRef = useRef<RawDocumentRecord[]>(evidenceFiles);
  const rawReviewsRef = useRef<GasReviewRecord[]>(rawReviews);
  useEffect(() => {
    evidenceFilesRef.current = evidenceFiles;
  }, [evidenceFiles]);
  useEffect(() => {
    rawReviewsRef.current = rawReviews;
  }, [rawReviews]);

  useEffect(() => {
    if (!activeParticipationId || !activeIdentifier) return;

    const controller = startResilientBackgroundSync({
      baseIntervalMs: 45000,
      jitterMs: 10000,
      maxBackoffMs: 180000,
      minGapMs: 12000,
      enabled: isGasBackendConfigured(),
      onSync: () => loadCircleData(activeIdentifier, { silent: true })
    });
    bgSyncHandleRef.current = controller;

    const unsubscribe = subscribeStatusSync((event) => {
      if (event.participationId !== activeParticipationId) return;

      if (event.type === 'REVIEW_SUBMITTED' && Array.isArray(event.records) && event.records.length > 0) {
        const cleanRecords = event.records.filter(
          (r) => !isLegacyRemovedRoleRecord(r as unknown as Record<string, unknown>)
        );
        if (cleanRecords.length > 0) {
          const mergedReviews = mergeReviewRecordsIdempotent(rawReviewsRef.current, cleanRecords);
          rawReviewsRef.current = mergedReviews;
          lastStatusFingerprintRef.current = computeCircleStatusFingerprint(
            evidenceFilesRef.current,
            mergedReviews
          );
          setRawReviews(mergedReviews);
          setMockConfig((prev) =>
            prev
              ? {
                  ...prev,
                  reviewFeedbacks: mapGasReviewsToMockFeedbacks(
                    mergedReviews as unknown as Record<string, unknown>[]
                  )
                }
              : prev
          );
        }
      } else if (event.type === 'DOCUMENT_UPLOADED' && event.evidence) {
        const mergedFiles = mergeEvidenceFilesIdempotent(evidenceFilesRef.current, [
          event.evidence as RawDocumentRecord
        ]);
        evidenceFilesRef.current = mergedFiles;
        lastStatusFingerprintRef.current = computeCircleStatusFingerprint(
          mergedFiles,
          rawReviewsRef.current
        );
        setEvidenceFiles(mergedFiles);
      } else if (event.type === 'FACILITATOR_REASSIGNED') {
        facilitatorCacheRef.current = null;
        if (event.newFacilitatorId) {
          setParticipation(prev =>
            prev
              ? {
                  ...prev,
                  facilitatorEmployeeId: event.newFacilitatorId!,
                  updatedAt: event.emittedAt
                }
              : prev
          );
        }
      }

      if (isGasBackendConfigured()) {
        controller.triggerNow();
      } else {
        void loadCircleData(activeIdentifier, { silent: true });
      }
    });

    return () => {
      unsubscribe();
      controller.stop();
      if (bgSyncHandleRef.current === controller) {
        bgSyncHandleRef.current = null;
      }
    };
  }, [activeParticipationId, activeIdentifier, loadCircleData]);

  // Authoritative reactive Circle status derived from Single Source of Truth
  const reactiveCircleStatus = useMemo(() => {
    const normalizedReviews =
      rawReviews.length > 0
        ? normalizeGasReviews(rawReviews)
        : normalizeMockReviews(mockConfig?.reviewFeedbacks);
    return evaluateCircleCompletionStatus(evidenceFiles, normalizedReviews);
  }, [evidenceFiles, rawReviews, mockConfig?.reviewFeedbacks]);

  const liveMockConfig = useMemo<WorkspaceMockConfig | null>(() => {
    if (!mockConfig) return null;
    const state: WorkspaceMockConfig['state'] =
      reactiveCircleStatus.status === 'SELESAI'
        ? 'READY_FOR_NEXT_STAGE'
        : reactiveCircleStatus.hasPendingRevision
          ? 'REVISION_REQUIRED'
          : 'PREPARING_RISALAH';
    return {
      ...mockConfig,
      state,
      stateLabel: reactiveCircleStatus.canonicalLabel
    };
  }, [mockConfig, reactiveCircleStatus]);

  const completedSteps = reactiveCircleStatus.workflow.uploadedSteps;
  const completedStepsCount = reactiveCircleStatus.uploadedCount;

  const handleEvidenceFilesChange = useCallback((nextFiles: RawDocumentRecord[]) => {
    setEvidenceFiles(nextFiles);
    lastStatusFingerprintRef.current = computeCircleStatusFingerprint(nextFiles, rawReviews);
  }, [rawReviews]);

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

  // Shared profile updater (persists to Google Sheets when configured)
  const handleUpdateProfile = (updated: {
    circleNameSnapshot: string;
    divisi: string;
    subDivisi: string;
    departemen: string;
  }) => {
    setParticipation(prev => (prev ? { ...prev, ...updated } : prev));
    if (participation && isGasBackendConfigured()) {
      void gasUpdateProfile({
        participationId: participation.participationId,
        ...updated,
        actorId: user.userId,
        actorName: user.circleName
      }).then(res => {
        if (!res.ok) {
          setPrototypeNotice(`Gagal memperbarui profil di Google Sheets: ${res.error || 'Unknown error'}`);
        } else {
          setPrototypeNotice('Profil Circle berhasil diperbarui di Google Sheets.');
        }
      });
    }
  };

  // Progress-preserving Facilitator reassignment handler:
  // Updates ONLY facilitatorEmployeeId & facilitatorEmployee; NEVER resets evidence, reviews, progress, or Full Versions.
  const handleFacilitatorReassigned = useCallback((result: GasReassignFacilitatorResponse) => {
    facilitatorCacheRef.current = result.newFacilitatorEmployee;
    setFacilitatorEmployee(result.newFacilitatorEmployee);
    setParticipation(prev =>
      prev
        ? {
            ...prev,
            facilitatorEmployeeId: result.newFacilitatorId,
            updatedAt: result.changedAt
          }
        : prev
    );
  }, []);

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
  if (notFoundId || !participation || !liveMockConfig) {
    const availableCircles = getAllWorkspaceDemoCircles();
    return (
      <div className="min-h-screen bg-[#F8F5FD] flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="rounded-2xl border border-amber-200 bg-white p-6 sm:p-8 max-w-lg w-full text-center shadow-lg">
          <div className="h-14 w-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-700 mb-4 shadow-2xs">
            <FolderX className="h-7 w-7" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#241B2B] font-heading">
            Data Circle Tidak Ditemukan
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#756B7D] leading-relaxed">
            {notFoundId ? (
              <>Data Circle dengan identitas <code className="bg-[#F8F5FD] px-2 py-0.5 rounded font-mono text-[#4B1C75] font-bold">{notFoundId}</code> tidak terdaftar dalam repositori demonstrasi.</>
            ) : (
              <>Sesi ini tidak memiliki identitas Circle yang valid. Pilih data demonstrasi secara eksplisit di bawah, atau kembali ke halaman masuk.</>
            )}
          </p>
          <div className="mt-3 p-3 rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] text-xs text-[#756B7D] text-left">
            <strong className="text-[#241B2B] block mb-1">Ketentuan Integritas Mock Data:</strong>
            Sistem tidak melakukan pengalihan otomatis ke Circle lain (silent fallback) untuk mencegah kesalahan interpretasi data.
          </div>

          {/* Explicit Demonstration Circle Options */}
          <div className="mt-6 text-left">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#756B7D] block mb-2">
              Pilih Circle Demonstrasi yang Tersedia (data contoh):
            </span>
            <p className="text-[11px] text-[#756B7D] mb-3">Memilih opsi di bawah hanya memuat data contoh untuk prototipe; tindakan ini tidak memulihkan akun atau mengubah keanggotaan sebenarnya.</p>
            <div className="space-y-2">
              {availableCircles.map(c => (
                <button
                  key={c.participationId}
                  type="button"
                  onClick={() => handleSelectDemoCircle(c.participationId)}
                  className="w-full p-3 rounded-xl border border-[#E8E1EF] bg-white hover:border-[#8B3FC7] hover:bg-[#F8F5FC] transition-all flex items-center justify-between text-left group"
                >
                  <div>
                    <div className="text-xs font-bold text-[#241B2B] group-hover:text-[#32114E]">
                      {c.circleName} ({c.circleId})
                    </div>
                    <div className="text-[11px] text-[#756B7D]">
                      {c.departemen} · <span className="font-medium text-[#4B1C75]">{c.stageLabel}</span>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#756B7D] group-hover:text-[#32114E] group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#F8F5FD] flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={onGoToPublic}
              className="flex-1 py-2.5 px-4 rounded-xl border border-[#E8E1EF] text-[#756B7D] hover:bg-[#F8F5FC] text-xs font-semibold"
            >
              Kembali ke Beranda
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white text-xs font-semibold"
            >
              Halaman Masuk
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8F5FC] text-[#241B2B]">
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
        hasRevisionRequired={reactiveCircleStatus.hasPendingRevision}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
        attachDesktopTourTargets={isDesktopViewport}
      />

      {/* Main Workspace Canvas */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-[#F8F5FC] transition-all duration-200">
        {/* Top Header */}
        <CircleHeader
          currentTab={currentTab}
          circleName={participation.circleNameSnapshot}
          stateLabel={liveMockConfig.stateLabel}
          isCloudMode={isCloudMode}
          onGoToPublic={onGoToPublic}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebarCollapse={handleToggleSidebarCollapse}
          onRefresh={() => void handleRefreshWorkspace()}
          isRefreshing={isRefreshing}
          onSignOut={onSignOut}
        />



        {/* Global Action Toast Notice (if triggered) */}
        {prototypeNotice && (
          <div className="px-4 sm:px-6 lg:px-7 pt-3 max-w-full overflow-hidden">
            <div className="rounded-xl bg-[#F1EAF8] border border-[#DDC9EB] py-2.5 px-3.5 sm:px-4 text-xs text-[#4B1C75] flex items-start sm:items-center justify-between gap-2.5 min-w-0">
              <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                <Info className="h-4 w-4 text-[#4B1C75] shrink-0 mt-0.5 sm:mt-0" />
                <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] leading-relaxed">
                  {prototypeNotice}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPrototypeNotice(null)}
                className="text-xs font-bold text-[#4B1C75] hover:text-[#241B2B] shrink-0 p-1"
                aria-label="Tutup pemberitahuan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Tab Viewport (with bottom padding on mobile for Bottom Navigation) */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-7 pt-4 sm:pt-5 pb-24 lg:pb-8">
          {/* TAB 1: OVERVIEW (Default) */}
          {currentTab === 'overview' && (
            <OverviewTab
              participation={participation}
              leaderEmployee={leaderEmployee}
              facilitatorEmployee={facilitatorEmployee}
              memberCount={1 + members.filter(m => m.employee.employeeId !== participation.leaderEmployeeId).length}
              project={project}
              completedStepsCount={completedStepsCount}
              completedSteps={completedSteps}
              evidenceFiles={evidenceFiles}
              reviews={rawReviews}
              mockConfig={liveMockConfig}
              onNavigateTab={setCurrentTab}
              onNavigateToRisalahStep={(stepNum) => {
                setTargetRisalahStep(stepNum);
                setCurrentTab('risalah');
              }}
              onShowPrototypeNotice={handleShowNotice}
            />
          )}

          {/* TAB 2: CIRCLE PROFILE */}
          {currentTab === 'profile' && (
            <CircleProfileTab
              participation={participation}
              user={user}
              leaderEmployee={leaderEmployee}
              facilitatorEmployee={facilitatorEmployee}
              memberEmployeeIds={members.map(m => m.employee.employeeId)}
              mockConfig={liveMockConfig}
              onUpdateProfile={handleUpdateProfile}
              onFacilitatorReassigned={handleFacilitatorReassigned}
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
              mockConfig={liveMockConfig}
              onAddMember={handleAddMember}
              onRemoveMember={handleRemoveMember}
              onNavigateProfile={() => setCurrentTab('profile')}
              onShowNotice={handleShowNotice}
            />
          )}

          {/* TAB 4: UPLOAD RISALAH (PDF) */}
          {currentTab === 'risalah' && (
            <RisalahUploadTab
              participation={participation}
              project={project}
              mockConfig={liveMockConfig}
              reviews={rawReviews}
              externalFiles={evidenceFiles}
              initialStep={targetRisalahStep}
              onFilesChange={handleEvidenceFilesChange}
              onRequestWorkspaceRefresh={() => {
                void loadCircleData(activeIdentifier, { silent: true });
              }}
              onNavigateFeedback={() => setCurrentTab('feedback')}
              onShowNotice={handleShowNotice}
            />
          )}

          {/* TAB 5: REVIEW & FEEDBACK */}
          {currentTab === 'feedback' && (
            <ReviewFeedbackTab
              participation={participation}
              mockConfig={liveMockConfig}
              evidenceFiles={evidenceFiles}
              reviews={rawReviews}
              onNavigateRisalah={(stepNum) => {
                if (stepNum !== undefined && stepNum >= 0 && stepNum <= 8) {
                  setTargetRisalahStep(stepNum);
                }
                setCurrentTab('risalah');
              }}
              onShowNotice={handleShowNotice}
            />
          )}

          {/* TAB 6: PANDUAN PENGGUNA (ROLE-BASED FAQ) */}
          {currentTab === 'faq' && (
            <WorkspaceFaqPage workspaceId="circle" user={user} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (<= 1023px) — AICON 2027 App Experience */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white border-t border-[#E8E1EF] px-1 py-1.5"
        aria-label="Navigasi Mobile Workspace"
      >
        <div className="grid grid-cols-6 gap-0.5">
          {[
            { key: 'overview' as const, label: 'Overview', icon: Home },
            { key: 'profile' as const, label: 'Profile', icon: Layers },
            { key: 'members' as const, label: 'Members', icon: Users },
            { key: 'risalah' as const, label: '8-Step', icon: FileText },
            { key: 'feedback' as const, label: 'Review', icon: CheckCircle2 },
            { key: 'faq' as const, label: 'Panduan', icon: HelpCircle }
          ].map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-tour={!isDesktopViewport ? `circle-nav-${item.key}` : undefined}
                onClick={() => setCurrentTab(item.key)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-semibold transition-colors ${
                  isActive ? 'text-[#4B1C75]' : 'text-[#756B7D]'
                }`}
              >
                <Icon className={`h-4 w-4 sm:h-5 sm:w-5 ${isActive ? 'text-[#4B1C75]' : 'text-[#756B7D]'}`} />
                <span className="truncate max-w-full">{item.label}</span>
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

      <WorkspaceGuidedTour
        workspaceId="circle"
        user={user}
        isWorkspaceReady={!isLoading && Boolean(participation) && !notFoundId}
        sidebarControl={{
          isCollapsed: isSidebarCollapsed,
          setCollapsedTemporary: setIsSidebarCollapsed
        }}
      />
    </div>
  );
};
