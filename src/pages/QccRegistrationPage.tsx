import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Info,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  User,
  Users,
  Briefcase,
  AlertCircle,
  AlertTriangle,
  Calendar,
  Layers,
  Save,
  RotateCcw,
  Award,
  ChevronRight,
  Edit3,
  Mail,
  Phone,
  ArrowRightLeft,
  FileCheck2,
  Eye,
  EyeOff,
  Copy
} from 'lucide-react';
import { AiconLogo } from '../components/AiconLogo';
import { Employee, OrganizationStructure, QccPeriodConfig } from '../types/circle';
import {
  MASTER_ORGANIZATION,
  ACTIVE_QCC_PERIOD,
  checkCircleNameAvailability,
  CircleRoleTarget
} from '../services/circleService';
import {
  EmployeeSearchModal,
  AssignedRoleInfo
} from '../components/circle/EmployeeSearchModal';
import { useToast } from '../components/common/Toast';
import { UbeLoadingState } from '../components/common/UbeLoadingState';
import {
  gasGetOrganization,
  gasRegisterCircle,
  getEmployeeDirectoryCached,
  isGasBackendConfigured
} from '../services/gasApi';
import { formatIsoDateId } from '../components/committee/circleHealthUtils';
import {
  loadHcQccSettings,
  readLocalHcSettings
} from '../services/hcSettingsService';
import {
  resolveActiveRegistrationPeriod,
  sanitizeCircleDisplayName,
  type HcQccSettings
} from '../types/hcSettings';

interface QccRegistrationPageProps {
  onBackToWebsite: () => void;
  onNavigateToLogin: () => void;
  onRegistrationComplete?: (registeredCircle: {
    circleName: string;
    circleId: string;
    participationId: string;
    leader: Employee;
  }) => void;
}

interface SavedDraft {
  id: string;
  savedAt: string;
  circleName: string;
  circlePassword: string;
  selectedDivisi: string;
  selectedSubDivisi: string;
  selectedDepartemen: string;
  periodConfig: QccPeriodConfig;
  leader: Employee | null;
  facilitator: Employee | null;
  members: Employee[];
  contactEmail: string;
  contactPhone: string;
}

const REGISTRATION_DRAFT_STORAGE_KEY = 'aicon_circle_registration_draft_v1';

interface PersistedRegistrationDraft {
  periodCode: string;
  currentStep: RegistrationStage;
  circleName: string;
  selectedDivisi: string;
  selectedSubDivisi: string;
  selectedDepartemen: string;
  leader: Employee | null;
  facilitator: Employee | null;
  members: Employee[];
  contactEmail: string;
  contactPhone: string;
  savedAt: string;
}

function formatWibTimeHm(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(d);
  } catch {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
}

type RegistrationStage = 1 | 2 | 3;

interface PendingRoleConflict {
  employee: Employee;
  previousRoleKey: CircleRoleTarget;
  previousRoleLabel: string;
  targetRoleKey: CircleRoleTarget;
  targetRoleLabel: string;
}

const ROLE_LABELS: Record<CircleRoleTarget, string> = {
  leader: 'Circle Leader',
  facilitator: 'Facilitator',
  member: 'Anggota Circle'
};

export const QccRegistrationPage: React.FC<QccRegistrationPageProps> = ({
  onBackToWebsite,
  onNavigateToLogin,
  onRegistrationComplete
}) => {
  const { showToast } = useToast();

  // Current active stage (1: Informasi Circle, 2: Susunan Personel, 3: Periksa Data Pendaftaran)
  const [currentStage, setCurrentStage] = useState<RegistrationStage>(1);

  // --- Stage 1: Informasi Circle & Organisasi ---
  const [circleName, setCircleName] = useState('');
  const [circlePassword, setCirclePassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [circlePasswordConfirm, setCirclePasswordConfirm] = useState('');
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [selectedDivisi, setSelectedDivisi] = useState('');
  const [selectedSubDivisi, setSelectedSubDivisi] = useState('');
  const [selectedDepartemen, setSelectedDepartemen] = useState('');

  // Active QCC Period (Automatically resolved from Committee HC Schedule)
  const [hcSettings, setHcSettings] = useState<HcQccSettings>(() => readLocalHcSettings());
  const [isLoadingSchedule, setIsLoadingSchedule] = useState<boolean>(true);
  // Prototype simulation flag to test draft retention & closed period behavior
  const [simulateClosedPeriod, setSimulateClosedPeriod] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingSchedule(true);
    void loadHcQccSettings()
      .then(({ settings }) => {
        if (!cancelled) {
          setHcSettings(settings);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSchedule(false);
        }
      });

    const handleSettingsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<HcQccSettings>).detail;
      if (detail && !cancelled) {
        setHcSettings(detail);
      }
    };
    window.addEventListener('aicon:hc-settings-updated', handleSettingsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('aicon:hc-settings-updated', handleSettingsUpdated);
    };
  }, []);

  // --- Stage 2: Susunan Personel ---
  // Circle Leader (Sub Seksi guideline, counted in headcount [1])
  const [leader, setLeader] = useState<Employee | null>(null);

  // Facilitator (Advisory, Seksi guideline, excluded from headcount [0])
  const [facilitator, setFacilitator] = useState<Employee | null>(null);

  // Anggota Circle (2 - 11 additional members, Operator to Sub Seksi)
  const [members, setMembers] = useState<Employee[]>([]);

  // Contact Info
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // --- UI States & Modals ---
  const [searchTarget, setSearchTarget] = useState<CircleRoleTarget | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attemptedStage1Submit, setAttemptedStage1Submit] = useState(false);
  const [attemptedStage2Submit, setAttemptedStage2Submit] = useState(false);
  const [draftSavedAtIso, setDraftSavedAtIso] = useState<string | null>(null);
  const [restoredDraftAtIso, setRestoredDraftAtIso] = useState<string | null>(null);
  const hasRestoredDraftRef = useRef(false);
  const [isRegisteredSuccess, setIsRegisteredSuccess] = useState(false);
  const [registeredSummary, setRegisteredSummary] = useState<{
    circleId: string;
    participationId: string;
    circleName: string;
    circleUsername: string;
    circlePassword: string;
    facilitatorName: string;
    facilitatorUsername: string;
    facilitatorPassword: string;
    facilitatorDept?: string;
    facilitatorPosition?: string;
    timestamp: string;
  } | null>(null);
  const [showRegisteredCirclePassword, setShowRegisteredCirclePassword] = useState(false);
  const [showRegisteredFacPassword, setShowRegisteredFacPassword] = useState(false);
  const [copiedRegField, setCopiedRegField] = useState<string | null>(null);

  const handleCopyRegText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRegField(key);
      showToast(`${label} berhasil disalin.`, 'success');
      window.setTimeout(() => {
        setCopiedRegField(prev => (prev === key ? null : prev));
      }, 2000);
    } catch {
      showToast(`Gagal menyalin ${label}.`, 'error');
    }
  };

  // Warning Confirmation for Cascading Org Reset
  const [pendingOrgChange, setPendingOrgChange] = useState<{
    type: 'division' | 'subdivision' | 'department';
    newValue: string;
  } | null>(null);

  // Role Assignment Conflict Confirmation Modal
  const [pendingRoleConflict, setPendingRoleConflict] = useState<PendingRoleConflict | null>(null);

  // Single active registration period automatically resolved from Committee HC schedule
  const registrationSchedule = useMemo(
    () => resolveActiveRegistrationPeriod(hcSettings),
    [hcSettings]
  );

  const isRegistrationOpen =
    !isLoadingSchedule &&
    !simulateClosedPeriod &&
    registrationSchedule.status === 'OPEN' &&
    Boolean(registrationSchedule.activePeriod);

  // Auto-restore persisted localStorage draft once active period finishes loading
  useEffect(() => {
    if (isLoadingSchedule || hasRestoredDraftRef.current) return;
    hasRestoredDraftRef.current = true;

    try {
      const raw = localStorage.getItem(REGISTRATION_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedRegistrationDraft>;
      const activeCode = registrationSchedule.activePeriod?.periodCode || '';

      // If active period changed, auto-clear stale draft from previous period
      if (activeCode && parsed.periodCode && parsed.periodCode !== activeCode) {
        localStorage.removeItem(REGISTRATION_DRAFT_STORAGE_KEY);
        return;
      }

      // Only restore when registration is OPEN and periodCode matches
      if (
        !isRegistrationOpen ||
        !activeCode ||
        parsed.periodCode !== activeCode
      ) {
        return;
      }

      if (typeof parsed.circleName === 'string') setCircleName(parsed.circleName);
      if (typeof parsed.selectedDivisi === 'string') setSelectedDivisi(parsed.selectedDivisi);
      if (typeof parsed.selectedSubDivisi === 'string') setSelectedSubDivisi(parsed.selectedSubDivisi);
      if (typeof parsed.selectedDepartemen === 'string') setSelectedDepartemen(parsed.selectedDepartemen);
      if (parsed.leader) setLeader(parsed.leader);
      if (parsed.facilitator) setFacilitator(parsed.facilitator);
      if (Array.isArray(parsed.members)) setMembers(parsed.members);
      if (typeof parsed.contactEmail === 'string') setContactEmail(parsed.contactEmail);
      if (typeof parsed.contactPhone === 'string') setContactPhone(parsed.contactPhone);
      if (parsed.currentStep === 1 || parsed.currentStep === 2 || parsed.currentStep === 3) {
        setCurrentStage(parsed.currentStep);
      }

      const savedIso = typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString();
      setDraftSavedAtIso(savedIso);
      setRestoredDraftAtIso(savedIso);
    } catch {
      try {
        localStorage.removeItem(REGISTRATION_DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  }, [isLoadingSchedule, isRegistrationOpen, registrationSchedule.activePeriod]);

  const effectivePeriod = useMemo<QccPeriodConfig>(() => {
    const activeWin = registrationSchedule.activePeriod;
    const isOpen = !simulateClosedPeriod && registrationSchedule.status === 'OPEN' && Boolean(activeWin);
    return {
      ...ACTIVE_QCC_PERIOD,
      seasonYear: registrationSchedule.seasonYear,
      periodId: isOpen && activeWin ? activeWin.periodCode : `QCC-${registrationSchedule.seasonYear}-CLOSED`,
      periodName:
        isOpen && activeWin
          ? activeWin.periodLabel
          : `Registrasi QCC ${registrationSchedule.seasonYear} Ditutup`,
      status: isOpen ? 'OPEN' : 'CLOSED'
    };
  }, [registrationSchedule, simulateClosedPeriod]);

  // Load real Divisi -> Sub Divisi -> Departemen hierarchy from Personal Profile when Google Sheets is connected
  const [organizationList, setOrganizationList] = useState<OrganizationStructure[]>(MASTER_ORGANIZATION);
  const [isLoadingOrg, setIsLoadingOrg] = useState<boolean>(false);

  useEffect(() => {
    if (!isGasBackendConfigured()) return;
    let cancelled = false;
    setIsLoadingOrg(true);
    void gasGetOrganization().then(res => {
      if (cancelled) return;
      setIsLoadingOrg(false);
      if (res.ok && res.data?.organization && res.data.organization.length > 0) {
        setOrganizationList(res.data.organization);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Background prefetch of Personal Profile directory when entering Stage 2 (fetch-once cached)
  useEffect(() => {
    if (currentStage === 2 && isGasBackendConfigured()) {
      void getEmployeeDirectoryCached();
    }
  }, [currentStage]);

  // Cascading options derived from live Personal Profile (or MASTER_ORGANIZATION fallback)
  const currentDivObj = organizationList.find(d => d.divisi === selectedDivisi);
  const subDivOptions = currentDivObj ? currentDivObj.subDivisiList : [];
  const currentSubDivObj = subDivOptions.find(s => s.subDivisi === selectedSubDivisi);
  const deptOptions = currentSubDivObj ? currentSubDivObj.departemenList : [];

  // Live Membership Headcounts: Leader (1) + Members (2 to 11) = 3 to 12 total members
  const additionalMembersCount = members.length;
  const totalCircleHeadcount = (leader ? 1 : 0) + members.length;

  // Real-time Circle Name Uniqueness validation against season records (active, archived, and cancelled)
  const circleNameCheck = useMemo(() => {
    if (!circleName.trim()) {
      return { isAvailable: false, reason: 'Nama Circle wajib diisi.' };
    }
    return checkCircleNameAvailability(circleName, effectivePeriod.seasonYear);
  }, [circleName, effectivePeriod.seasonYear]);

  // Check if any employees are currently selected
  const hasSelectedEmployees = Boolean(leader || facilitator || members.length > 0);

  // Assigned employees dictionary for lookup and conflict detection
  const assignedEmployees = useMemo<Record<string, AssignedRoleInfo>>(() => {
    const map: Record<string, AssignedRoleInfo> = {};
    if (leader) {
      map[leader.employeeId] = { roleKey: 'leader', roleLabel: 'Circle Leader' };
    }
    if (facilitator) {
      map[facilitator.employeeId] = { roleKey: 'facilitator', roleLabel: 'Facilitator' };
    }
    members.forEach(m => {
      map[m.employeeId] = { roleKey: 'member', roleLabel: 'Anggota Circle' };
    });
    return map;
  }, [leader, facilitator, members]);

  // Handlers for cascading selects with reset warnings
  const handleDivisiSelect = (newDiv: string) => {
    if (newDiv === selectedDivisi) return;
    if (hasSelectedEmployees && newDiv !== '') {
      setPendingOrgChange({ type: 'division', newValue: newDiv });
    } else {
      applyDivisiChange(newDiv);
    }
  };

  const applyDivisiChange = (newDiv: string) => {
    setSelectedDivisi(newDiv);
    setSelectedSubDivisi('');
    setSelectedDepartemen('');
    resetAllSelectedEmployees();
    setPendingOrgChange(null);
  };

  const handleSubDivisiSelect = (newSub: string) => {
    if (newSub === selectedSubDivisi) return;
    if (hasSelectedEmployees && newSub !== '') {
      setPendingOrgChange({ type: 'subdivision', newValue: newSub });
    } else {
      applySubDivisiChange(newSub);
    }
  };

  const applySubDivisiChange = (newSub: string) => {
    setSelectedSubDivisi(newSub);
    setSelectedDepartemen('');
    resetAllSelectedEmployees();
    setPendingOrgChange(null);
  };

  const handleDepartemenSelect = (newDept: string) => {
    if (newDept === selectedDepartemen) return;
    if (hasSelectedEmployees && newDept !== '') {
      setPendingOrgChange({ type: 'department', newValue: newDept });
    } else {
      applyDepartemenChange(newDept);
    }
  };

  const applyDepartemenChange = (newDept: string) => {
    setSelectedDepartemen(newDept);
    resetAllSelectedEmployees();
    setPendingOrgChange(null);
  };

  const resetAllSelectedEmployees = () => {
    setLeader(null);
    setFacilitator(null);
    setMembers([]);
  };

  // Helper to apply role assignment
  const applyEmployeeAssignment = (
    emp: Employee,
    targetRole: CircleRoleTarget,
    previousRole?: CircleRoleTarget
  ) => {
    // 1. Remove from previous role if reassigned
    if (previousRole) {
      if (previousRole === 'leader') setLeader(null);
      if (previousRole === 'facilitator') setFacilitator(null);
      if (previousRole === 'member') {
        setMembers(prev => prev.filter(m => m.employeeId !== emp.employeeId));
      }
    }

    // 2. Assign to target role
    if (targetRole === 'leader') {
      setLeader(emp);
    } else if (targetRole === 'facilitator') {
      setFacilitator(emp);
    } else if (targetRole === 'member') {
      setMembers(prev => {
        if (prev.some(m => m.employeeId === emp.employeeId)) return prev;
        if (prev.length >= 11) return prev;
        return [...prev, emp];
      });
    }
  };

  // Employee Selection Handler (Modal Selection)
  const handleSelectEmployee = (emp: Employee) => {
    if (!searchTarget) return;

    // Verify alignment with selected department
    if (
      selectedDepartemen &&
      emp.departemen.trim().toLowerCase() !== selectedDepartemen.trim().toLowerCase()
    ) {
      const err = `Karyawan ${emp.namaLengkap} berasal dari departemen "${emp.departemen}". Seluruh personel harus selaras dengan Departemen "${selectedDepartemen}".`;
      showToast(err, 'error');
      return;
    }

    const currentAssignment = assignedEmployees[emp.employeeId];

    // Case 1: Employee is already in the current role
    if (currentAssignment && currentAssignment.roleKey === searchTarget) {
      showToast(`Karyawan ${emp.namaLengkap} sudah terpilih sebagai ${currentAssignment.roleLabel}.`, 'info');
      setSearchTarget(null);
      return;
    }

    // Case 2: Employee is currently assigned to a DIFFERENT role -> Trigger Conflict Confirmation Modal!
    if (currentAssignment && currentAssignment.roleKey !== searchTarget) {
      setPendingRoleConflict({
        employee: emp,
        previousRoleKey: currentAssignment.roleKey,
        previousRoleLabel: currentAssignment.roleLabel,
        targetRoleKey: searchTarget,
        targetRoleLabel: ROLE_LABELS[searchTarget]
      });
      setSearchTarget(null);
      return;
    }

    // Case 3: Employee is not assigned anywhere -> Assign directly
    if (searchTarget === 'member' && members.length >= 11) {
      const err = 'Batas maksimum anggota tambahan adalah 11 orang (Total Circle maksimal 12).';
      showToast(err, 'warning');
      return;
    }

    applyEmployeeAssignment(emp, searchTarget);
    showToast('Pilihan personel berhasil diperbarui.', 'success');
    setSearchTarget(null);
  };

  // Conflict Modal Confirmation Handlers
  const handleConfirmRoleConflict = () => {
    if (!pendingRoleConflict) return;

    applyEmployeeAssignment(
      pendingRoleConflict.employee,
      pendingRoleConflict.targetRoleKey,
      pendingRoleConflict.previousRoleKey
    );

    showToast('Pilihan personel berhasil diperbarui.', 'success');
    setPendingRoleConflict(null);
  };

  const handleCancelRoleConflict = () => {
    // Cancellation preserves existing assignment without changes; no toast
    setPendingRoleConflict(null);
  };

  // Remove individual member
  const handleRemoveMember = (employeeId: string) => {
    const target = members.find(m => m.employeeId === employeeId);
    setMembers(prev => prev.filter(m => m.employeeId !== employeeId));
    if (target) {
      showToast(`${target.namaLengkap} dihapus dari daftar anggota.`, 'info');
    }
  };

  // Multi-select batch member addition (from EmployeeSearchModal checkboxes)
  const handleSelectMultipleMembers = (selectedList: Employee[]) => {
    if (!selectedList || selectedList.length === 0) {
      setSearchTarget(null);
      return;
    }

    const existingIds = new Set<string>(members.map(m => m.employeeId));
    const existingNips = new Set<string>(
      members.map(m => String(m.nip || '').trim()).filter(Boolean)
    );
    if (leader) {
      existingIds.add(leader.employeeId);
      if (leader.nip) existingNips.add(String(leader.nip).trim());
    }
    if (facilitator) {
      existingIds.add(facilitator.employeeId);
      if (facilitator.nip) existingNips.add(String(facilitator.nip).trim());
    }

    const maxAdditionalAllowed = Math.max(0, 12 - (leader ? 1 : 0));
    const remainingSlots = Math.max(0, maxAdditionalAllowed - members.length);

    const toAdd: Employee[] = [];
    for (const emp of selectedList) {
      if (toAdd.length >= remainingSlots) break;
      const nipClean = String(emp.nip || '').trim();
      if (existingIds.has(emp.employeeId) || (nipClean && existingNips.has(nipClean))) {
        continue;
      }
      if (
        selectedDepartemen &&
        emp.departemen.trim().toLowerCase() !== selectedDepartemen.trim().toLowerCase()
      ) {
        continue;
      }
      existingIds.add(emp.employeeId);
      if (nipClean) existingNips.add(nipClean);
      toAdd.push(emp);
    }

    if (toAdd.length > 0) {
      setMembers(prev => [...prev, ...toAdd]);
      showToast(`${toAdd.length} anggota berhasil ditambahkan.`, 'success', 4000);
    } else if (remainingSlots === 0) {
      showToast('Total anggota Circle sudah mencapai batas maksimal 12 orang.', 'warning', 4000);
    }
    setSearchTarget(null);
  };

  // Clear persisted registration draft & reset form
  const clearPersistedDraftOnly = () => {
    try {
      localStorage.removeItem(REGISTRATION_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setDraftSavedAtIso(null);
    setRestoredDraftAtIso(null);
  };

  const handleClearDraft = () => {
    clearPersistedDraftOnly();
    setCircleName('');
    setCirclePassword('');
    setCirclePasswordConfirm('');
    setSelectedDivisi('');
    setSelectedSubDivisi('');
    setSelectedDepartemen('');
    setLeader(null);
    setFacilitator(null);
    setMembers([]);
    setContactEmail('');
    setContactPhone('');
    setAttemptedStage1Submit(false);
    setAttemptedStage2Submit(false);
    setCurrentStage(1);
    showToast('Draft registrasi berhasil dihapus dan formulir direset.', 'info', 4000);
  };

  // Draft Preservation & Saving Handler (localStorage, NEVER stores password)
  const handleSaveDraft = () => {
    const activeCode =
      registrationSchedule.activePeriod?.periodCode || effectivePeriod.periodId;
    const savedIso = new Date().toISOString();
    const draftPayload: PersistedRegistrationDraft = {
      periodCode: activeCode,
      currentStep: currentStage,
      circleName,
      selectedDivisi,
      selectedSubDivisi,
      selectedDepartemen,
      leader,
      facilitator,
      members,
      contactEmail,
      contactPhone,
      savedAt: savedIso
    };

    try {
      localStorage.setItem(REGISTRATION_DRAFT_STORAGE_KEY, JSON.stringify(draftPayload));
      setDraftSavedAtIso(savedIso);
      showToast(
        'Draft registrasi berhasil disimpan. Data akan tetap aman saat halaman di-refresh.',
        'success',
        4000
      );
    } catch {
      showToast('Gagal menyimpan draft registrasi ke penyimpanan browser.', 'error', 4000);
    }
  };

  // --- Stage 1 Validation ---
  const validateStage1 = (): boolean => {
    setAttemptedStage1Submit(true);

    const errors: string[] = [];

    if (!circleName.trim()) {
      errors.push('Nama Circle wajib diisi.');
    } else if (!circleNameCheck.isAvailable) {
      errors.push(circleNameCheck.reason || 'Nama Circle tidak tersedia.');
    }

    if (!circlePassword.trim()) {
      errors.push('Password Akun Circle wajib diisi.');
    } else if (!circlePasswordConfirm.trim()) {
      errors.push('Konfirmasi Password wajib diisi.');
    } else if (circlePassword !== circlePasswordConfirm) {
      errors.push('Konfirmasi Password tidak cocok dengan Password Akun Circle.');
    }

    if (!selectedDivisi) {
      errors.push('Divisi wajib dipilih.');
    }

    if (!selectedSubDivisi) {
      errors.push('Sub Divisi wajib dipilih.');
    }

    if (!selectedDepartemen) {
      errors.push('Departemen wajib dipilih.');
    }

    if (!isRegistrationOpen) {
      showToast('Registrasi saat ini sedang ditutup sesuai jadwal program.', 'warning', 4000);
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return false;
    }

    if (errors.length > 0) {
      const toastMsg =
        errors.length === 1
          ? errors[0]
          : 'Periksa kembali Tahap 1: terdapat beberapa kolom wajib yang belum diisi dengan benar.';
      showToast(toastMsg, 'error');
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return false;
    }

    return true;
  };

  // --- Stage 2 Validation ---
  const validateStage2 = (): boolean => {
    setAttemptedStage2Submit(true);

    const errors: string[] = [];

    if (!leader) {
      errors.push('Circle Leader wajib dipilih dari daftar master karyawan.');
    }

    if (!facilitator) {
      errors.push('Facilitator wajib dipilih dari daftar master karyawan.');
    }

    // Alignment check: all personnel must belong to selected Department
    const allEmployees = [leader, facilitator, ...members].filter(Boolean) as Employee[];
    const misaligned = allEmployees.find(
      e => e.departemen.trim().toLowerCase() !== selectedDepartemen.trim().toLowerCase()
    );
    if (misaligned) {
      errors.push(`Karyawan ${misaligned.namaLengkap} tidak selaras dengan Departemen "${selectedDepartemen}". Semua personel harus berasal dari departemen yang sama.`);
    }

    // Membership count validation: Total Circle 2 - 12 (1 Leader + 1..11 Anggota)
    if (members.length < 1) {
      errors.push('Minimal pilih 1 anggota tambahan agar total personel Circle minimal 2 orang.');
    } else if (members.length > 11) {
      errors.push(`Jumlah anggota Circle melebihi batas (${members.length} anggota). Maksimal 11 anggota tambahan.`);
    }

    // Total Circle Headcount: 2 - 12 (Leader + Members)
    if (totalCircleHeadcount < 2 || totalCircleHeadcount > 12) {
      errors.push(`Total anggota Circle harus berada dalam rentang 2 s/d 12 orang (Saat ini: ${totalCircleHeadcount} orang).`);
    }

    // Contact info validation (Facilitator WhatsApp / Phone only; Email removed)
    const phoneRegex = /^[0-9+\-\s()]{8,20}$/;
    if (!contactPhone.trim() || !phoneRegex.test(contactPhone.trim())) {
      errors.push('Nomor WhatsApp/Telepon Facilitator wajib diisi minimal 8 digit angka.');
    }

    if (errors.length > 0) {
      const toastMsg =
        errors.length === 1
          ? errors[0]
          : 'Periksa kembali Tahap 2: terdapat beberapa data personel atau kontak yang belum lengkap.';
      showToast(toastMsg, 'error');
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return false;
    }

    return true;
  };

  // --- Step Navigation Handlers ---
  const handleProceedToStage2 = () => {
    if (validateStage1()) {
      setCurrentStage(2);
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }
  };

  const handleProceedToStage3 = () => {
    if (validateStage2()) {
      setCurrentStage(3);
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }
  };

  const handleGoToStage = (stage: RegistrationStage) => {
    if (stage === 1) {
      setCurrentStage(1);
      window.scrollTo({ top: 120, behavior: 'smooth' });
    } else if (stage === 2) {
      if (validateStage1()) {
        setCurrentStage(2);
        window.scrollTo({ top: 120, behavior: 'smooth' });
      }
    } else if (stage === 3) {
      if (validateStage1() && validateStage2()) {
        setCurrentStage(3);
        window.scrollTo({ top: 120, behavior: 'smooth' });
      }
    }
  };

  // --- Submission Handler ---
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmitting) return;

    if (!isRegistrationOpen || !registrationSchedule.activePeriod) {
      showToast('Registrasi saat ini sedang ditutup sesuai jadwal program.', 'warning', 4000);
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }

    if (!validateStage1() || !validateStage2()) {
      window.scrollTo({ top: 150, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);

    const cleanCircleName = sanitizeCircleDisplayName(circleName);
    const activePeriodeLabel = registrationSchedule.activePeriod.periode;

    // Jika terhubung ke Google Sheets Backend, simpan pendaftaran nyata ke Spreadsheet
    if (isGasBackendConfigured() && leader && facilitator) {
      const regPassword = circlePassword.trim() || 'aicon2027';

      const res = await gasRegisterCircle({
        circleName: cleanCircleName,
        periode: activePeriodeLabel,
        username: cleanCircleName,
        password: regPassword,
        divisi: selectedDivisi,
        subDivisi: selectedSubDivisi,
        departemen: selectedDepartemen,
        leaderEmployeeId: leader.employeeId,
        facilitatorEmployeeId: facilitator.employeeId,
        email: '',
        contactPhone: contactPhone.trim(),
        facilitatorPhone: contactPhone.trim(),
        memberEmployeeIds: members.map(m => m.employeeId)
      });

      setIsSubmitting(false);

      if (!res.ok || !res.data) {
        showToast(res.error || 'Gagal menyimpan pendaftaran ke Google Sheets.', 'error');
        return;
      }

      const facFallbackNip = String(facilitator.nip || facilitator.employeeId || '')
        .replace(/^EMP-/i, '')
        .trim();

      setShowRegisteredCirclePassword(false);
      setShowRegisteredFacPassword(false);
      setRegisteredSummary({
        circleId: res.data.circleId,
        participationId: res.data.participationId,
        circleName: cleanCircleName,
        circleUsername: res.data.username || cleanCircleName,
        circlePassword: regPassword,
        facilitatorName: facilitator.namaLengkap || '-',
        facilitatorUsername: res.data.facilitatorUsername || facFallbackNip || '-',
        facilitatorPassword: 'aicon2026',
        facilitatorDept: facilitator.departemen || '',
        facilitatorPosition: facilitator.jabatan || '',
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      });
      clearPersistedDraftOnly();
      setIsRegisteredSuccess(true);
      showToast(
        `Pendaftaran berhasil disimpan ke Google Sheets! Circle ID: ${res.data.circleId}`,
        'success'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (onRegistrationComplete) {
        onRegistrationComplete({
          circleName: cleanCircleName,
          circleId: res.data.circleId,
          participationId: res.data.participationId,
          leader
        });
      }
      return;
    }

    setTimeout(() => {
      const generatedCircleId = `C${Math.floor(100 + Math.random() * 900)}`;
      const generatedParticipationId = `CP${Math.floor(10000 + Math.random() * 90000)}`;
      const simPassword = circlePassword.trim() || 'aicon2027';
      const simFacNip = String(facilitator?.nip || facilitator?.employeeId || '')
        .replace(/^EMP-/i, '')
        .trim();

      setShowRegisteredCirclePassword(false);
      setShowRegisteredFacPassword(false);
      setRegisteredSummary({
        circleId: generatedCircleId,
        participationId: generatedParticipationId,
        circleName: cleanCircleName,
        circleUsername: cleanCircleName,
        circlePassword: simPassword,
        facilitatorName: facilitator?.namaLengkap || '-',
        facilitatorUsername: simFacNip || '-',
        facilitatorPassword: 'aicon2026',
        facilitatorDept: facilitator?.departemen || '',
        facilitatorPosition: facilitator?.jabatan || '',
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      });

      clearPersistedDraftOnly();
      setIsSubmitting(false);
      setIsRegisteredSuccess(true);
      showToast('Simulasi pendaftaran berhasil (mode lokal).', 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (onRegistrationComplete && leader) {
        onRegistrationComplete({
          circleName: cleanCircleName,
          circleId: generatedCircleId,
          participationId: generatedParticipationId,
          leader
        });
      }
    }, 600);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5FC] text-[#241B2B]">
      {/* Top Navigation Bar — AICON 2027 */}
      <header className="w-full border-b border-[#E8E1EF] bg-white sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DDC9EB] rounded-lg"
          >
            <AiconLogo variant="purple" height={22} showYear />
            <span className="hidden md:block h-5 w-px bg-[#E8E1EF]" aria-hidden="true" />
            <span className="hidden md:inline text-sm font-medium text-[#241B2B]">
              ADR Innovation Convention
            </span>
          </button>

          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={onNavigateToLogin}
              className="hidden sm:inline-flex text-sm font-semibold text-[#241B2B] hover:text-[#32114E] transition-colors py-1.5 px-2.5 rounded-lg"
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#4B1C75] hover:text-[#32114E] transition-colors py-1.5 px-3 sm:py-2 sm:px-4 rounded-full sm:border sm:border-[#DDC9EB] sm:bg-white sm:hover:bg-[#F8F5FC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Kembali ke Beranda</span>
              <span className="sm:hidden">Kembali</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Registration Content */}
      <main className="flex-1 py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          {/* Header Title Section */}
          <div className="mb-5 sm:mb-6 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#4B1C75] uppercase mb-1.5">
              <Users className="h-3.5 w-3.5" />
              <span>PROGRAM QCC – QUALITY CONTROL CIRCLE (QCC)</span>
            </div>

            <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[#241B2B] font-heading">
              Pendaftaran Circle QCC
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#756B7D] leading-relaxed max-w-2xl mx-auto sm:mx-0">
              Formulir pendaftaran resmi Quality Control Circle AICON 2027. Lengkapi informasi Circle, susunan personel, dan periksa ringkasan sebelum mengirim.
            </p>
          </div>

          {/* SUCCESS VIEW (100% AICON 2027 Registration Complete Mockup Match) */}
          {isRegisteredSuccess && registeredSummary ? (
            <div className="mb-8 space-y-4">
              <div className="rounded-[20px] border-[1.5px] border-[#16A36A]/65 bg-white p-5 sm:p-8">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
                  <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-[#22C55E] text-white flex items-center justify-center shrink-0">
                    <Check className="h-6 w-6 stroke-[2.5]" />
                  </div>
                  <div className="flex-1 w-full">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#E6F8EE] px-3 py-1 text-[11.5px] font-semibold text-[#16A36A] mb-2.5">
                      <span className="h-2 w-2 rounded-full bg-[#16A36A]" />
                      <span>
                        Status: {isGasBackendConfigured() ? 'Terdaftar Resmi (Google Sheets)' : 'Terdaftar Sementara (Simulasi)'}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-[24px] font-bold text-[#241B2B] font-heading leading-snug">
                      {isGasBackendConfigured()
                        ? `Pendaftaran Circle “${registeredSummary.circleName}” Berhasil`
                        : `Simulasi Pendaftaran Circle “${registeredSummary.circleName}” Berhasil`}
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm text-[#756B7D] leading-relaxed">
                      {isGasBackendConfigured()
                        ? 'Data pendaftaran Circle Anda telah tersimpan ke Google Sheets. Anda dapat langsung masuk ke Circle Workspace menggunakan akun yang didaftarkan.'
                        : 'Simulasi pendaftaran berhasil. Data belum tersimpan ke sistem produksi. Di lingkungan prototipe ini, data pendaftaran tersimpan sementara di memori sesi browser.'}
                    </p>

                    {/* Summary Details Box (2-column with subtle center divider on desktop, clean list on mobile) */}
                    <div className="mt-5 rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] p-4 sm:p-5 text-left">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-0 sm:divide-x sm:divide-[#E8E1EF]">
                        <div className="space-y-3.5 sm:pr-6">
                          <div className="flex items-center justify-between sm:block">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#756B7D]">
                              <Award className="h-3.5 w-3.5 text-[#4B1C75] sm:hidden" />
                              <span>Circle ID</span>
                            </span>
                            <p className="font-mono font-bold text-sm text-[#241B2B] sm:mt-0.5">{registeredSummary.circleId}</p>
                          </div>
                          <div className="flex items-center justify-between sm:block">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#756B7D]">
                              <Building2 className="h-3.5 w-3.5 text-[#4B1C75] sm:hidden" />
                              <span>Departemen</span>
                            </span>
                            <p className="font-bold text-sm text-[#241B2B] sm:mt-0.5 uppercase">{selectedDepartemen}</p>
                          </div>
                        </div>

                        <div className="space-y-3.5 sm:pl-6 pt-3.5 sm:pt-0 border-t sm:border-t-0 border-[#E8E1EF]">
                          <div className="flex items-center justify-between sm:block">
                            <span className="text-xs text-[#756B7D]">Participation ID</span>
                            <p className="font-mono font-bold text-sm text-[#241B2B] sm:mt-0.5">{registeredSummary.participationId}</p>
                          </div>
                          <div className="flex items-start justify-between sm:block gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#756B7D] shrink-0">
                              <Users className="h-3.5 w-3.5 text-[#4B1C75] sm:hidden" />
                              <span>Total Anggota Circle</span>
                            </span>
                            <p className="font-bold text-sm text-[#241B2B] sm:mt-0.5 text-right sm:text-left">
                              {totalCircleHeadcount} orang (1 Leader + {members.length} Anggota)
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Akun Login Circle & Informasi Facilitator */}
                    <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-left">
                      {/* Card Akun Login Circle */}
                      <div className="rounded-xl border border-[#E8E1EF] bg-white p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#F1EAF8] text-[#4B1C75]">
                              <User className="h-4 w-4" />
                            </span>
                            <div>
                              <h3 className="text-xs font-bold text-[#241B2B]">
                                Akun Login Circle
                              </h3>
                              <p className="text-[11px] text-[#756B7D]">
                                Login di menu Role: <strong>Circle</strong>
                              </p>
                            </div>
                          </div>
                          <span className="rounded-full bg-[#F1EAF8] px-2.5 py-0.5 text-[10.5px] font-bold text-[#4B1C75]">
                            Circle
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          <div className="rounded-lg bg-[#F8F5FD] border border-[#E8E1EF] px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10.5px] font-medium text-[#756B7D]">Username</div>
                              <div className="font-mono text-xs sm:text-[13px] font-bold text-[#241B2B] truncate">
                                {registeredSummary.circleUsername}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyRegText(
                                  'circle-user',
                                  registeredSummary.circleUsername,
                                  'Username Circle'
                                )
                              }
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DDC9EB] bg-white text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors cursor-pointer"
                              title="Salin Username Circle"
                              aria-label="Salin Username Circle"
                            >
                              {copiedRegField === 'circle-user' ? (
                                <Check className="h-3.5 w-3.5 text-[#16A36A]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          <div className="rounded-lg bg-[#F8F5FD] border border-[#E8E1EF] px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10.5px] font-medium text-[#756B7D]">Password</div>
                              <div className="font-mono text-xs sm:text-[13px] font-bold text-[#241B2B] truncate">
                                {showRegisteredCirclePassword
                                  ? registeredSummary.circlePassword
                                  : '••••••••'}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setShowRegisteredCirclePassword(prev => !prev)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDC9EB] bg-white text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors cursor-pointer"
                                title={
                                  showRegisteredCirclePassword
                                    ? 'Sembunyikan Password Circle'
                                    : 'Tampilkan Password Circle'
                                }
                                aria-label={
                                  showRegisteredCirclePassword
                                    ? 'Sembunyikan Password Circle'
                                    : 'Tampilkan Password Circle'
                                }
                              >
                                {showRegisteredCirclePassword ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyRegText(
                                    'circle-pass',
                                    registeredSummary.circlePassword,
                                    'Password Circle'
                                  )
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDC9EB] bg-white text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors cursor-pointer"
                                title="Salin Password Circle"
                                aria-label="Salin Password Circle"
                              >
                                {copiedRegField === 'circle-pass' ? (
                                  <Check className="h-3.5 w-3.5 text-[#16A36A]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card Informasi & Akun Facilitator */}
                      <div className="rounded-xl border border-[#DDC9EB] bg-[#FAF6FE] p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#4B1C75] text-white shrink-0">
                              <Compass className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-xs font-bold text-[#241B2B] truncate">
                                Akun Facilitator Terdaftar
                              </h3>
                              <p className="text-[11px] text-[#4B1C75] font-semibold truncate">
                                {registeredSummary.facilitatorName}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-full bg-[#4B1C75] px-2.5 py-0.5 text-[10.5px] font-bold text-white shrink-0">
                            Facilitator
                          </span>
                        </div>

                        <p className="text-[11.5px] text-[#4B1C75] leading-relaxed">
                          Karyawan ini telah didaftarkan sebagai <strong>Facilitator</strong> Circle Anda. Mohon informasikan akses berikut agar Facilitator mengetahui dan dapat memantau Risalah Circle.
                        </p>

                        <div className="space-y-2.5">
                          <div className="rounded-lg bg-white border border-[#E8E1EF] px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10.5px] font-medium text-[#756B7D]">
                                Username / NIP Facilitator
                              </div>
                              <div className="font-mono text-xs sm:text-[13px] font-bold text-[#241B2B] truncate">
                                {registeredSummary.facilitatorUsername}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyRegText(
                                  'fac-user',
                                  registeredSummary.facilitatorUsername,
                                  'Username Facilitator'
                                )
                              }
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DDC9EB] bg-white text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors cursor-pointer"
                              title="Salin Username Facilitator"
                              aria-label="Salin Username Facilitator"
                            >
                              {copiedRegField === 'fac-user' ? (
                                <Check className="h-3.5 w-3.5 text-[#16A36A]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          <div className="rounded-lg bg-white border border-[#E8E1EF] px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10.5px] font-medium text-[#756B7D]">
                                Password Default
                              </div>
                              <div className="font-mono text-xs sm:text-[13px] font-bold text-[#241B2B] truncate">
                                {showRegisteredFacPassword
                                  ? registeredSummary.facilitatorPassword
                                  : '••••••••'}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setShowRegisteredFacPassword(prev => !prev)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDC9EB] bg-white text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors cursor-pointer"
                                title={
                                  showRegisteredFacPassword
                                    ? 'Sembunyikan Password Facilitator'
                                    : 'Tampilkan Password Facilitator'
                                }
                                aria-label={
                                  showRegisteredFacPassword
                                    ? 'Sembunyikan Password Facilitator'
                                    : 'Tampilkan Password Facilitator'
                                }
                              >
                                {showRegisteredFacPassword ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyRegText(
                                    'fac-pass',
                                    registeredSummary.facilitatorPassword,
                                    'Password Default Facilitator'
                                  )
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDC9EB] bg-white text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors cursor-pointer"
                                title="Salin Password Default Facilitator"
                                aria-label="Salin Password Default Facilitator"
                              >
                                {copiedRegField === 'fac-pass' ? (
                                  <Check className="h-3.5 w-3.5 text-[#16A36A]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="text-[10.5px] text-[#756B7D]">
                            *Jika sudah pernah ganti password, gunakan password terbaru.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const msg = [
                                `*[Info Pendaftaran QCC – AICON 2027]*`,
                                ``,
                                `Yth. Bapak/Ibu *${registeredSummary.facilitatorName}*,`,
                                `Anda telah didaftarkan sebagai *Facilitator* untuk Circle:`,
                                `• Nama Circle: *${registeredSummary.circleName}* (${registeredSummary.circleId})`,
                                `• Departemen: ${selectedDepartemen}`,
                                ``,
                                `Silakan masuk melalui menu *Login → Role: Facilitator* menggunakan akun:`,
                                `• Username / NIP: \`${registeredSummary.facilitatorUsername}\``,
                                `• Password Default: \`${registeredSummary.facilitatorPassword}\` _(gunakan password terbaru jika sudah pernah diubah)_`,
                                ``,
                                `Terima kasih atas bimbingannya.`
                              ].join('\n');
                              void handleCopyRegText('fac-wa', msg, 'Pesan info Facilitator');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B1C75] hover:bg-[#3A145D] text-white px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            {copiedRegField === 'fac-wa' ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>Salin Info ke Facilitator</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Info Callout (Ube Purple) */}
                    <div className="mt-4 rounded-xl bg-[#F1EAF8] border border-[#E8E1EF] p-3 text-xs text-[#4B1C75] flex items-start gap-2 text-left">
                      <Info className="h-4 w-4 text-[#4B1C75] shrink-0 mt-0.5" />
                      <span className="leading-relaxed">
                        <strong>{isGasBackendConfigured() ? 'Catatan:' : 'Catatan Prototipe:'}</strong>{' '}
                        {isGasBackendConfigured()
                          ? 'Simpan Circle ID, Participation ID, serta informasi akun di atas sebagai referensi administrasi konvensi AICON 2027.'
                          : 'Tidak ada klaim koneksi database permanen atau persetujuan komite. Pendaftaran bersifat sementara untuk demonstrasi alur workflow prototipe.'}
                      </span>
                    </div>

                    {/* Desktop Action Buttons (Inside Card) */}
                    <div className="hidden sm:flex mt-6 items-center gap-3">
                      <button
                        type="button"
                        onClick={onNavigateToLogin}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-6 py-3 text-sm font-semibold transition-colors min-h-[44px]"
                      >
                        <span>Masuk ke Circle Workspace</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsRegisteredSuccess(false);
                          setShowRegisteredCirclePassword(false);
                          setShowRegisteredFacPassword(false);
                          setCurrentStage(1);
                          setCircleName('');
                          setCirclePassword('');
                          setCirclePasswordConfirm('');
                          setShowPassword(false);
                          setShowPasswordConfirm(false);
                          resetAllSelectedEmployees();
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] text-[#4B1C75] px-5 py-3 text-sm font-semibold transition-colors min-h-[44px]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Daftarkan Circle Lain</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Action Buttons (Full-width stacked below card — exact mobile mockup match) */}
              <div className="flex flex-col gap-2.5 sm:hidden">
                <button
                  type="button"
                  onClick={onNavigateToLogin}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-6 py-3 text-sm font-semibold transition-colors min-h-[46px]"
                >
                  <span>Masuk ke Circle Workspace</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsRegisteredSuccess(false);
                    setCurrentStage(1);
                    setCircleName('');
                    resetAllSelectedEmployees();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] text-[#4B1C75] px-5 py-3 text-sm font-semibold transition-colors min-h-[46px]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Daftarkan Circle Lain</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* STAGE PROGRESS INDICATOR (STEPPER) — Desktop & Mobile Mockup Match */}
              <div className="mb-5 sm:mb-6">
                {/* Desktop / Tablet Stepper Card */}
                <div className="hidden sm:block rounded-2xl border border-[#E8E1EF] bg-white p-2.5">
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    {/* Step 1 */}
                    <button
                      type="button"
                      onClick={() => handleGoToStage(1)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                        currentStage === 1
                          ? 'bg-[#F1EAF8] border border-[#DDC9EB] text-[#4B1C75]'
                          : currentStage > 1
                          ? 'text-[#241B2B] hover:bg-[#F8F5FC] cursor-pointer'
                          : 'text-[#756B7D] cursor-not-allowed'
                      }`}
                    >
                      <div
                        className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          currentStage === 1
                            ? 'bg-[#8B3FC7] text-white'
                            : currentStage > 1
                            ? 'bg-[#DFF7EA] text-[#16A36A]'
                            : 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                        }`}
                      >
                        {currentStage > 1 ? <Check className="h-4 w-4" /> : '1'}
                      </div>
                      <div className="truncate">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#756B7D]">Tahap 1</p>
                        <p className={`text-xs font-bold truncate ${currentStage === 1 ? 'text-[#4B1C75]' : 'text-[#241B2B]'}`}>
                          Informasi Circle
                        </p>
                      </div>
                    </button>

                    {/* Step 2 */}
                    <button
                      type="button"
                      onClick={() => handleGoToStage(2)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                        currentStage === 2
                          ? 'bg-[#F1EAF8] border border-[#DDC9EB] text-[#4B1C75]'
                          : currentStage > 2
                          ? 'text-[#241B2B] hover:bg-[#F8F5FC] cursor-pointer'
                          : 'text-[#756B7D] cursor-not-allowed'
                      }`}
                    >
                      <div
                        className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          currentStage === 2
                            ? 'bg-[#8B3FC7] text-white'
                            : currentStage > 2
                            ? 'bg-[#DFF7EA] text-[#16A36A]'
                            : 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                        }`}
                      >
                        {currentStage > 2 ? <Check className="h-4 w-4" /> : '2'}
                      </div>
                      <div className="truncate">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#756B7D]">Tahap 2</p>
                        <p className={`text-xs font-bold truncate ${currentStage === 2 ? 'text-[#4B1C75]' : currentStage > 2 ? 'text-[#241B2B]' : 'text-[#756B7D]'}`}>
                          Susunan Personel
                        </p>
                      </div>
                    </button>

                    {/* Step 3 */}
                    <button
                      type="button"
                      onClick={() => handleGoToStage(3)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                        currentStage === 3
                          ? 'bg-[#F1EAF8] border border-[#DDC9EB] text-[#4B1C75]'
                          : 'text-[#756B7D] cursor-not-allowed'
                      }`}
                    >
                      <div
                        className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          currentStage === 3
                            ? 'bg-[#8B3FC7] text-white'
                            : 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                        }`}
                      >
                        3
                      </div>
                      <div className="truncate">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#756B7D]">Tahap 3</p>
                        <p className={`text-xs font-bold truncate ${currentStage === 3 ? 'text-[#4B1C75]' : 'text-[#756B7D]'}`}>
                          Periksa Data
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Mobile Connected Horizontal Stepper */}
                <div className="sm:hidden px-2 pt-1 pb-2">
                  <div className="relative flex items-start justify-between">
                    <div className="absolute top-3.5 left-[16%] right-[16%] h-[2px] bg-[#E8E1EF]" aria-hidden="true" />
                    {[
                      { step: 1 as const, label: 'Informasi\nCircle' },
                      { step: 2 as const, label: 'Susunan\nPersonel' },
                      { step: 3 as const, label: 'Periksa\nData' }
                    ].map((item) => {
                      const isActive = currentStage === item.step;
                      const isDone = currentStage > item.step;
                      return (
                        <button
                          key={item.step}
                          type="button"
                          onClick={() => handleGoToStage(item.step)}
                          className="relative z-10 flex flex-col items-center w-1/3 text-center"
                        >
                          <div
                            className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                              isActive
                                ? 'bg-[#8B3FC7] text-white'
                                : isDone
                                ? 'bg-[#16A36A] text-white'
                                : 'bg-[#F8F5FD] border border-[#E8E1EF] text-[#756B7D]'
                            }`}
                          >
                            {isDone ? <Check className="h-3.5 w-3.5" /> : item.step}
                          </div>
                          <span
                            className={`mt-1.5 text-[11px] leading-tight whitespace-pre-line ${
                              isActive ? 'font-bold text-[#4B1C75]' : isDone ? 'font-semibold text-[#241B2B]' : 'font-medium text-[#756B7D]'
                            }`}
                          >
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Draft feedback is communicated through the global toast system. */}

              {/* Cascading Org Reset Confirmation Modal */}
              {pendingOrgChange && (
                <div
                  role="dialog"
                  aria-modal="true"
                  className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B092C]/60 backdrop-blur-xs"
                >
                  <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#E8E1EF]">
                    <div className="flex items-start gap-3 text-amber-600 mb-3">
                      <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-base font-bold text-[#241B2B] font-heading">
                          Peringatan Perubahan Organisasi
                        </h3>
                        <p className="text-xs text-[#756B7D] mt-1 leading-relaxed">
                          Mengubah organisasi akan <strong>mereset</strong> personel yang telah dipilih (Circle Leader, Facilitator, dan anggota) karena seluruh personel wajib selaras dengan Departemen.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPendingOrgChange(null)}
                        className="rounded-xl border border-[#E8E1EF] bg-white px-4 py-2 text-xs font-semibold text-[#756B7D] hover:bg-[#F8F5FC]"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (pendingOrgChange.type === 'division') {
                            applyDivisiChange(pendingOrgChange.newValue);
                          } else if (pendingOrgChange.type === 'subdivision') {
                            applySubDivisiChange(pendingOrgChange.newValue);
                          } else if (pendingOrgChange.type === 'department') {
                            applyDepartemenChange(pendingOrgChange.newValue);
                          }
                        }}
                        className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 text-xs font-bold transition-colors"
                      >
                        Ya, Reset Personel & Lanjutkan
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Role Assignment Conflict Confirmation Modal */}
              {pendingRoleConflict && (
                <div
                  role="dialog"
                  aria-modal="true"
                  className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B092C]/60 backdrop-blur-xs"
                >
                  <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#E8E1EF] animate-in fade-in duration-150">
                    <div className="flex items-start gap-3 text-amber-600 mb-3">
                      <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0 mt-0.5">
                        <ArrowRightLeft className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#241B2B] font-heading">
                          Konfirmasi Pemindahan Peran Karyawan
                        </h3>
                        <p className="text-xs text-[#756B7D] mt-1.5 leading-relaxed">
                          Karyawan <strong>{pendingRoleConflict.employee.namaLengkap}</strong> (NIP: {pendingRoleConflict.employee.nip}) saat ini sudah dipilih sebagai <strong>{pendingRoleConflict.previousRoleLabel}</strong>.
                        </p>
                        <p className="text-xs text-[#241B2B] mt-2.5 font-medium bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                          Apakah Anda ingin memindahkan karyawan ini menjadi <strong>{pendingRoleConflict.targetRoleLabel}</strong>?
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={handleCancelRoleConflict}
                        className="rounded-xl border border-[#E8E1EF] bg-white px-4 py-2 text-xs font-semibold text-[#756B7D] hover:bg-[#F8F5FC] transition-colors"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmRoleConflict}
                        className="rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-4 py-2 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Pindahkan & Terapkan</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit}>
                {/* Restored Draft Info Bar (Purple Ube) */}
                {restoredDraftAtIso && (
                  <div className="mb-4 rounded-xl border border-[#D6C9E8] bg-[#F3EFF8] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-start sm:items-center gap-2 text-[#4A1D7E]">
                      <Info className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0" />
                      <span>
                        <strong>Draft registrasi dipulihkan</strong> (tersimpan pukul{' '}
                        <span className="tabular-nums font-semibold">
                          {formatWibTimeHm(restoredDraftAtIso)} WIB
                        </span>
                        ). Isi ulang password sebelum mengirim.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearDraft}
                      className="self-start sm:self-auto shrink-0 inline-flex items-center gap-1 rounded-full border border-[#D6C9E8] bg-white hover:bg-[#FAF8FC] px-3 py-1 text-[11px] font-semibold text-[#4A1D7E] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Hapus Draft</span>
                    </button>
                  </div>
                )}

                {!restoredDraftAtIso && draftSavedAtIso && (
                  <div className="mb-3 flex justify-end">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D6C9E8] bg-[#FAF8FC] px-3 py-1 text-[11px] font-medium text-[#5B3E82] tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#4A1D7E]" />
                      <span>Draft tersimpan • {formatWibTimeHm(draftSavedAtIso)} WIB</span>
                    </span>
                  </div>
                )}

                {/* ========================================================
                    STAGE 1: INFORMASI CIRCLE & ORGANISASI (AICON 2027)
                    ======================================================== */}
                {currentStage === 1 && (
                  <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-7">
                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-[#E8E1EF]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="h-5 w-5 text-[#4B1C75] shrink-0" />
                        <h2 className="text-base sm:text-lg font-bold text-[#241B2B] font-heading truncate">
                          Tahap 1 — Informasi Circle & Organisasi
                        </h2>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-[#4B1C75] bg-[#F1EAF8] px-3 py-1 rounded-full">
                        Wajib Diisi
                      </span>
                    </div>

                    <div className="space-y-5">
                      {/* 1. Active QCC Period — Auto-Locked from Committee HC Schedule */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-xs sm:text-[13px] font-bold text-[#241B2B] flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-[#4A1D7E]" />
                            <span>Periode QCC Aktif</span>
                          </label>
                          {isLoadingSchedule ? (
                            <span className="inline-flex h-5 w-24 rounded-full bg-slate-100 animate-pulse" />
                          ) : isRegistrationOpen ? (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F3EFF8] text-[#4A1D7E] border border-[#D6C9E8]">
                              Status: OPEN
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                              Status: CLOSED
                            </span>
                          )}
                        </div>

                        {isLoadingSchedule ? (
                          <div className="rounded-xl border border-[#DDD4E8] bg-[#FAF8FC] py-3.5 px-4 space-y-2 animate-pulse">
                            <div className="h-4 w-48 rounded bg-[#E6DFEE]" />
                            <div className="h-3 w-64 rounded bg-slate-200/80" />
                          </div>
                        ) : isRegistrationOpen && registrationSchedule.activePeriod ? (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6C9E8] bg-[#F3EFF8] py-3 px-4 text-sm text-[#241B2B]">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-[#4A1D7E]">
                                  {registrationSchedule.activePeriod.periodLabel}
                                </span>
                                <span className="text-xs text-[#5B3E82] font-mono">
                                  ({registrationSchedule.activePeriod.periodCode})
                                </span>
                              </div>
                              <span className="text-[11px] font-semibold text-[#5B3E82]">
                                Otomatis Sesuai Jadwal
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11.5px] text-[#6B6478]">
                              Periode ditentukan otomatis oleh sistem sesuai jadwal registrasi aktif:{' '}
                              <strong className="text-[#4A1D7E]">
                                {formatIsoDateId(registrationSchedule.activePeriod.startDate)} –{' '}
                                {formatIsoDateId(registrationSchedule.activePeriod.endDate)}
                              </strong>
                              .
                            </p>
                          </>
                        ) : (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                            <div className="flex items-start gap-2.5">
                              <AlertCircle className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                              <div className="space-y-1 text-xs">
                                <p className="font-bold text-slate-800">
                                  Sesi Registrasi Sedang Ditutup
                                </p>
                                {registrationSchedule.nextOpening ? (
                                  <p className="text-[#4A1D7E] font-semibold">
                                    Registrasi {registrationSchedule.nextOpening.periode} dibuka pada{' '}
                                    {formatIsoDateId(registrationSchedule.nextOpening.startDate)} –{' '}
                                    {formatIsoDateId(registrationSchedule.nextOpening.endDate)}.
                                  </p>
                                ) : (
                                  <p className="text-slate-600">
                                    Seluruh jadwal registrasi untuk musim {registrationSchedule.seasonYear} telah berakhir. Hubungi Committee HC untuk informasi lebih lanjut.
                                  </p>
                                )}
                                <div className="pt-1 text-[11px] text-slate-500 space-y-0.5">
                                  <div>
                                    • Periode 1:{' '}
                                    <span className="font-medium text-slate-700">
                                      {formatIsoDateId(registrationSchedule.periode1Window.startDate)} –{' '}
                                      {formatIsoDateId(registrationSchedule.periode1Window.endDate)}
                                    </span>
                                  </div>
                                  <div>
                                    • Periode 2:{' '}
                                    <span className="font-medium text-slate-700">
                                      {formatIsoDateId(registrationSchedule.periode2Window.startDate)} –{' '}
                                      {formatIsoDateId(registrationSchedule.periode2Window.endDate)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 2. Circle Name with Real-Time Season Uniqueness Check */}
                      <div>
                        <label htmlFor="circle-name-input" className="block text-xs sm:text-[13px] font-bold text-[#241B2B] mb-1.5">
                          Nama Circle <span className="text-[#DC4C5A]">*</span>
                        </label>
                        <input
                          id="circle-name-input"
                          type="text"
                          required
                          disabled={!isRegistrationOpen}
                          value={circleName}
                          onChange={(e) => setCircleName(e.target.value)}
                          placeholder="Contoh: QCC Laser Flow, QCC The Next Generation"
                          className={`w-full rounded-xl border py-2.5 sm:py-3 px-4 text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                            attemptedStage1Submit && !circleName.trim()
                              ? 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                              : circleName.trim()
                              ? circleNameCheck.isAvailable
                                ? 'border-[#16A36A] bg-white focus:border-[#16A36A] focus:ring-[#16A36A]/20'
                                : 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                              : 'border-[#E8E1EF] bg-white focus:border-[#8B3FC7] focus:ring-[#8B3FC7]/20'
                          }`}
                        />

                        {attemptedStage1Submit && !circleName.trim() && (
                          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#DC4C5A] font-medium">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Nama Circle wajib diisi.</span>
                          </div>
                        )}

                        {circleName.trim() && (
                          <div className="mt-1.5 flex items-start gap-1.5 text-xs">
                            {circleNameCheck.isAvailable ? (
                              <span className="text-[#16A36A] flex items-center gap-1 font-medium">
                                <Check className="h-3.5 w-3.5" />
                                <span>Nama Circle "{circleName.trim()}" tersedia untuk musim {effectivePeriod.seasonYear}.</span>
                              </span>
                            ) : (
                              <span className="text-[#DC4C5A] flex items-start gap-1 font-medium">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                <span>{circleNameCheck.reason}</span>
                              </span>
                            )}
                          </div>
                        )}

                        <p className="mt-1.5 text-[11.5px] text-[#756B7D]">
                          Nama Circle harus unik, relevan, dan mencerminkan tema improvement yang disepakati.
                        </p>
                      </div>

                      {/* 2b. Password Akun Circle + Konfirmasi Password */}
                      <div>
                        <div className="space-y-4">
                          <div>
                            <label htmlFor="circle-password-input" className="block text-xs sm:text-[13px] font-bold text-[#241B2B] mb-1.5">
                              Password Akun Circle <span className="text-[#DC4C5A]">*</span>
                            </label>
                            <div className="relative">
                              <input
                                id="circle-password-input"
                                type={showPassword ? 'text' : 'password'}
                                required
                                disabled={!isRegistrationOpen}
                                value={circlePassword}
                                onChange={(e) => setCirclePassword(e.target.value)}
                                placeholder="Masukkan password login circle"
                                className={`w-full rounded-xl border py-2.5 sm:py-3 pl-4 pr-11 text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                  attemptedStage1Submit && !circlePassword.trim()
                                    ? 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                                    : 'border-[#E8E1EF] bg-white focus:border-[#8B3FC7] focus:ring-[#8B3FC7]/20'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword(prev => !prev)}
                                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#756B7D] hover:text-[#4B1C75] focus:outline-none cursor-pointer"
                                title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                              >
                                {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                              </button>
                            </div>
                            {attemptedStage1Submit && !circlePassword.trim() && (
                              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#DC4C5A] font-medium">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>Password Circle wajib diisi.</span>
                              </div>
                            )}
                          </div>

                          <div>
                            <label htmlFor="circle-password-confirm-input" className="block text-xs sm:text-[13px] font-bold text-[#241B2B] mb-1.5">
                              Konfirmasi Password <span className="text-[#DC4C5A]">*</span>
                            </label>
                            <div className="relative">
                              <input
                                id="circle-password-confirm-input"
                                type={showPasswordConfirm ? 'text' : 'password'}
                                required
                                disabled={!isRegistrationOpen}
                                value={circlePasswordConfirm}
                                onChange={(e) => setCirclePasswordConfirm(e.target.value)}
                                placeholder="Ulangi password login circle"
                                className={`w-full rounded-xl border py-2.5 sm:py-3 pl-4 pr-11 text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                  (circlePasswordConfirm && circlePassword !== circlePasswordConfirm) ||
                                  (attemptedStage1Submit && (!circlePasswordConfirm.trim() || circlePassword !== circlePasswordConfirm))
                                    ? 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                                    : circlePasswordConfirm && circlePassword === circlePasswordConfirm
                                    ? 'border-[#16A36A] bg-[#E6F8EE]/30 focus:border-[#16A36A] focus:ring-[#16A36A]/20'
                                    : 'border-[#E8E1EF] bg-white focus:border-[#8B3FC7] focus:ring-[#8B3FC7]/20'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPasswordConfirm(prev => !prev)}
                                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#756B7D] hover:text-[#4B1C75] focus:outline-none cursor-pointer"
                                title={showPasswordConfirm ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                              >
                                {showPasswordConfirm ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                              </button>
                            </div>
                            {circlePasswordConfirm && circlePassword === circlePasswordConfirm ? (
                              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#16A36A] font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>Password cocok.</span>
                              </div>
                            ) : circlePasswordConfirm && circlePassword !== circlePasswordConfirm ? (
                              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#DC4C5A] font-medium">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>Konfirmasi password tidak sama.</span>
                              </div>
                            ) : attemptedStage1Submit && !circlePasswordConfirm.trim() ? (
                              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#DC4C5A] font-medium">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>Konfirmasi password wajib diisi.</span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                        <p className="mt-1.5 text-[11.5px] text-[#756B7D]">
                          Password ini akan digunakan oleh anggota circle untuk masuk ke Dashboard Circle Workspace.
                        </p>
                      </div>

                      {/* 3. Strict Organization Hierarchy: Division -> Sub Division -> Department */}
                      <div className="pt-1">
                        <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[#241B2B] mb-2.5">
                          <Layers className="h-3.5 w-3.5 text-[#4B1C75]" />
                          <span>Struktur Organisasi (Divisi → Sub Divisi → Departemen)</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          {/* Division */}
                          <div>
                            <label htmlFor="reg-division" className="block text-xs font-semibold text-[#241B2B] mb-1.5">
                              1. Divisi <span className="text-[#DC4C5A]">*</span>
                            </label>
                            <select
                              id="reg-division"
                              required
                              disabled={!isRegistrationOpen}
                              value={selectedDivisi}
                              onChange={(e) => handleDivisiSelect(e.target.value)}
                              className={`w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs sm:text-sm text-[#241B2B] transition-colors focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${
                                attemptedStage1Submit && !selectedDivisi
                                  ? 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                                  : 'border-[#E8E1EF] focus:border-[#8B3FC7] focus:ring-[#8B3FC7]/20'
                              }`}
                            >
                              <option value="">
                                {isLoadingOrg ? 'Memuat Divisi dari Personal Profile...' : 'Pilih Divisi'}
                              </option>
                              {organizationList.map((item) => (
                                <option key={item.divisi} value={item.divisi}>
                                  {item.divisi}
                                </option>
                              ))}
                            </select>
                            {attemptedStage1Submit && !selectedDivisi && (
                              <p className="mt-1 text-xs text-[#DC4C5A] font-medium flex items-center gap-1">
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span>Divisi wajib dipilih.</span>
                              </p>
                            )}
                          </div>

                          {/* Sub Division */}
                          <div>
                            <label htmlFor="reg-subdivision" className="block text-xs font-semibold text-[#241B2B] mb-1.5">
                              2. Sub Divisi <span className="text-[#DC4C5A]">*</span>
                            </label>
                            <select
                              id="reg-subdivision"
                              required
                              disabled={!isRegistrationOpen || !selectedDivisi}
                              value={selectedSubDivisi}
                              onChange={(e) => handleSubDivisiSelect(e.target.value)}
                              className={`w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs sm:text-sm text-[#241B2B] transition-colors focus:outline-none focus:ring-2 disabled:bg-[#F8F5FD] disabled:text-[#756B7D] disabled:cursor-not-allowed ${
                                attemptedStage1Submit && !selectedSubDivisi
                                  ? 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                                  : 'border-[#E8E1EF] focus:border-[#8B3FC7] focus:ring-[#8B3FC7]/20'
                              }`}
                            >
                              <option value="">
                                {selectedDivisi ? 'Pilih Sub Divisi' : 'Pilih Divisi dahulu'}
                              </option>
                              {subDivOptions.map((sub) => (
                                <option key={sub.subDivisi} value={sub.subDivisi}>
                                  {sub.subDivisi}
                                </option>
                              ))}
                            </select>
                            {attemptedStage1Submit && selectedDivisi && !selectedSubDivisi && (
                              <p className="mt-1 text-xs text-[#DC4C5A] font-medium flex items-center gap-1">
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span>Sub Divisi wajib dipilih.</span>
                              </p>
                            )}
                          </div>

                          {/* Department */}
                          <div>
                            <label htmlFor="reg-department" className="block text-xs font-semibold text-[#241B2B] mb-1.5">
                              3. Departemen <span className="text-[#DC4C5A]">*</span>
                            </label>
                            <select
                              id="reg-department"
                              required
                              disabled={!isRegistrationOpen || !selectedSubDivisi}
                              value={selectedDepartemen}
                              onChange={(e) => handleDepartemenSelect(e.target.value)}
                              className={`w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs sm:text-sm text-[#241B2B] transition-colors focus:outline-none focus:ring-2 disabled:bg-[#F8F5FD] disabled:text-[#756B7D] disabled:cursor-not-allowed ${
                                attemptedStage1Submit && !selectedDepartemen
                                  ? 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                                  : 'border-[#E8E1EF] focus:border-[#8B3FC7] focus:ring-[#8B3FC7]/20'
                              }`}
                            >
                              <option value="">
                                {selectedSubDivisi ? 'Pilih Departemen' : 'Pilih Sub Divisi dahulu'}
                              </option>
                              {deptOptions.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                            {attemptedStage1Submit && selectedSubDivisi && !selectedDepartemen && (
                              <p className="mt-1 text-xs text-[#DC4C5A] font-medium flex items-center gap-1">
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span>Departemen wajib dipilih.</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <p className="mt-2 text-[11.5px] text-[#756B7D]">
                          Pilih organisasi tertinggi di mana Circle Anda berada sesuai struktur perusahaan.
                        </p>
                      </div>
                    </div>

                    {/* Stage 1 Actions (Integrated cleanly at bottom of card — 100% Mockup Match) */}
                    <div className="mt-7 pt-5 border-t border-[#E8E1EF] flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={!isRegistrationOpen}
                        onClick={handleSaveDraft}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] text-[#4B1C75] py-2.5 px-4 text-xs sm:text-sm font-semibold transition-colors min-h-[42px] disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Save className="h-4 w-4" />
                        <span>Simpan Draft</span>
                      </button>

                      <button
                        type="button"
                        disabled={!isRegistrationOpen}
                        onClick={handleProceedToStage2}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4A1D7E] hover:bg-[#3B1859] text-white py-2.5 px-5 sm:px-6 text-xs sm:text-sm font-semibold transition-colors min-h-[42px] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                      >
                        <span className="hidden sm:inline">Lanjut ke Susunan Personel</span>
                        <span className="sm:hidden">Lanjut</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ========================================================
                    STAGE 2: SUSUNAN PERSONEL & KONTAK (AICON 2027)
                    ======================================================== */}
                {currentStage === 2 && (
                  <div className="space-y-4 sm:space-y-5">
                    {/* Active Organization Context Bar */}
                    <div className="rounded-xl border border-[#E8E1EF] bg-white px-4 py-3 text-xs flex items-center justify-between flex-wrap gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Building2 className="h-4 w-4 text-[#4B1C75] shrink-0" />
                        <span className="text-[#241B2B] truncate">
                          <span className="text-[#756B7D]">Departemen Terpilih:</span>{' '}
                          <strong>{selectedDepartemen}</strong>{' '}
                          <span className="text-[#756B7D]">({selectedSubDivisi} &gt; {selectedDivisi})</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCurrentStage(1)}
                        className="shrink-0 rounded-lg bg-[#F1EAF8] hover:bg-[#DDC9EB] text-[#4B1C75] px-3 py-1.5 text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Ubah Organisasi</span>
                      </button>
                    </div>

                    {/* 1. Circle Leader */}
                    <div className={`rounded-2xl border bg-white p-5 sm:p-6 transition-colors ${attemptedStage2Submit && !leader ? 'border-[#DC4C5A] bg-[#FDECEF]/15' : 'border-[#E8E1EF]'}`}>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-[#4B1C75]" />
                          <h2 className="text-sm sm:text-base font-bold text-[#241B2B] font-heading">
                            Circle Leader <span className="text-[#DC4C5A]">*</span>
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSearchTarget('leader')}
                          className="text-[11px] font-semibold text-[#4B1C75] bg-[#F1EAF8] hover:bg-[#DDC9EB] px-3 py-1 rounded-full transition-colors"
                        >
                          Pilih dari Daftar Karyawan
                        </button>
                      </div>

                      <p className="text-xs text-[#756B7D] mb-3.5">
                        Circle Leader mengkoordinasikan seluruh pelaksanaan perbaikan (PDCA) di dalam Circle.
                      </p>

                      {leader ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-[#4B1C75] bg-[#F1EAF8]">
                          <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-full bg-[#F1EAF8] border border-[#DDC9EB] flex items-center justify-center text-xs font-bold text-[#4B1C75] shrink-0 mt-0.5">
                              {leader.namaPanggilan.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-[#241B2B]">{leader.namaLengkap}</span>
                                <span className="text-[11px] font-mono text-[#241B2B] bg-white border border-[#E8E1EF] px-2 py-0.5 rounded-md">
                                  NIP: {leader.nip}
                                </span>
                                {leader.levelJabatan && (
                                  <span className="text-[10.5px] font-semibold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-md">
                                    Level: {leader.levelJabatan}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-xs text-[#756B7D]">
                                <span>Dept: {leader.departemen}</span>
                                <span className="text-[#DDC9EB]">·</span>
                                <span className="text-[#4B1C75] font-medium">{leader.jabatan || 'Circle Leader'}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSearchTarget('leader')}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Ganti Leader</span>
                          </button>
                        </div>
                      ) : (
                        <div className={`text-center p-5 rounded-xl border border-dashed ${attemptedStage2Submit ? 'border-[#DC4C5A] bg-[#FDECEF]/30' : 'border-[#DDC9EB] bg-[#F8F5FD]'}`}>
                          <User className="h-6 w-6 text-[#756B7D] mx-auto mb-1.5" />
                          <p className="text-xs font-bold text-[#241B2B]">Belum ada Circle Leader yang dipilih</p>
                          <p className="text-[11.5px] text-[#756B7D] mt-0.5 mb-3">
                            Pilih karyawan dalam departemen "{selectedDepartemen}" yang sesuai untuk menjadi Circle Leader.
                          </p>
                          <button
                            type="button"
                            onClick={() => setSearchTarget('leader')}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-5 py-2 text-xs font-semibold transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Pilih Circle Leader</span>
                          </button>
                        </div>
                      )}
                      {attemptedStage2Submit && !leader && (
                        <p className="mt-2 text-xs text-[#DC4C5A] font-medium flex items-center gap-1">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Circle Leader wajib dipilih.</span>
                        </p>
                      )}
                    </div>

                    {/* 2. Anggota Circle (Min 2, Max 11 additional members) */}
                    <div className={`rounded-2xl border bg-white p-5 sm:p-6 transition-colors ${attemptedStage2Submit && (members.length < 2 || members.length > 11) ? 'border-[#DC4C5A] bg-[#FDECEF]/15' : 'border-[#E8E1EF]'}`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2">
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-[#4B1C75]" />
                          <h2 className="text-sm sm:text-base font-bold text-[#241B2B] font-heading">
                            Anggota Circle <span className="text-[#DC4C5A]">*</span>
                          </h2>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap text-[11px]">
                          <span
                            className={`px-2.5 py-1 rounded-full font-semibold ${
                              additionalMembersCount >= 2 && additionalMembersCount <= 11
                                ? 'bg-[#E6F8EE] text-[#16A36A]'
                                : 'bg-[#FEF6E6] text-[#B87A0B]'
                            }`}
                          >
                            Anggota: <strong>{additionalMembersCount}</strong> (Min 2, Maks 11)
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-[#F8F5FC] border border-[#E8E1EF] text-[#756B7D] font-medium">
                            Total Circle: <strong className="text-[#241B2B]">{totalCircleHeadcount}</strong>, Maks 12
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
                        <p className="text-xs text-[#756B7D]">
                          Tambahkan rekan kerja dalam satu departemen sebagai anggota Circle (minimal 2 anggota).
                        </p>
                        <button
                          type="button"
                          disabled={members.length >= 11}
                          onClick={() => setSearchTarget('member')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-4 py-1.5 text-xs font-semibold transition-colors disabled:bg-[#E8E1EF] disabled:cursor-not-allowed"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Tambah Anggota</span>
                        </button>
                      </div>

                      {members.length === 0 ? (
                        <div className={`text-center p-5 rounded-xl border border-dashed ${attemptedStage2Submit ? 'border-[#DC4C5A] bg-[#FDECEF]/30' : 'border-[#DDC9EB] bg-[#F8F5FD]'}`}>
                          <Users className="h-6 w-6 text-[#756B7D] mx-auto mb-1.5" />
                          <p className="text-xs font-bold text-[#241B2B]">Belum ada anggota yang ditambahkan</p>
                          <p className="text-[11.5px] text-[#756B7D] mt-0.5 mb-2.5">
                            Tambahkan minimal 2 anggota untuk memenuhi syarat pendaftaran.
                          </p>
                          <button
                            type="button"
                            onClick={() => setSearchTarget('member')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4B1C75] hover:text-[#32114E] hover:underline"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Pilih Anggota dari Master Karyawan</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {members.map((m, idx) => (
                            <div
                              key={m.employeeId}
                              className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD]"
                            >
                              <div className="flex items-start gap-3">
                                <span className="text-xs font-mono font-semibold text-[#756B7D] w-5 text-center mt-0.5">
                                  {idx + 1}.
                                </span>
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs sm:text-sm font-bold text-[#241B2B]">{m.namaLengkap}</span>
                                    <span className="text-[11px] font-mono text-[#241B2B] bg-white border border-[#E8E1EF] px-2 py-0.5 rounded-md">
                                      NIP: {m.nip}
                                    </span>
                                    {m.levelJabatan && (
                                      <span className="text-[10.5px] font-semibold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-md">
                                        Level: {m.levelJabatan}
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[#756B7D]">
                                    <span>Dept: {m.departemen}</span>
                                    <span className="text-[#DDC9EB]">·</span>
                                    <span className="text-[#4B1C75] font-medium">{m.jabatan || 'Anggota'}</span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveMember(m.employeeId)}
                                className="rounded-lg p-1.5 text-[#756B7D] hover:text-[#DC4C5A] hover:bg-[#FDECEF] transition-colors"
                                title="Hapus anggota"
                                aria-label={`Hapus ${m.namaLengkap}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      {attemptedStage2Submit && (members.length < 2 || members.length > 11) && (
                        <p className="mt-2 text-xs text-[#DC4C5A] font-medium flex items-center gap-1">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Dibutuhkan minimal 2 dan maksimal 11 anggota tambahan.</span>
                        </p>
                      )}
                    </div>

                    {/* 3. Facilitator */}
                    <div className={`rounded-2xl border bg-white p-5 sm:p-6 transition-colors ${attemptedStage2Submit && !facilitator ? 'border-[#DC4C5A] bg-[#FDECEF]/15' : 'border-[#E8E1EF]'}`}>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <Compass className="h-4 w-4 text-[#4B1C75]" />
                          <h2 className="text-sm sm:text-base font-bold text-[#241B2B] font-heading">
                            Facilitator <span className="text-[#DC4C5A]">*</span>
                          </h2>
                        </div>
                        <span className="text-[10.5px] font-medium text-[#756B7D] bg-[#F8F5FC] border border-[#E8E1EF] px-2.5 py-0.5 rounded-full">
                          Advisory · Luar Anggota
                        </span>
                      </div>
                      <p className="text-xs text-[#756B7D] mb-3.5 leading-relaxed">
                        Memberikan bimbingan metodologi dan dukungan teknis selama proses improvement.
                      </p>

                      {facilitator ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8]">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-[#241B2B]">{facilitator.namaLengkap}</span>
                              <span className="text-[11px] font-mono text-[#241B2B] bg-white border border-[#E8E1EF] px-2 py-0.5 rounded-md">
                                NIP: {facilitator.nip}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-xs text-[#756B7D]">
                              <span>Dept: {facilitator.departemen}</span>
                              <span className="text-[#DDC9EB]">·</span>
                              <span className="text-[#4B1C75] font-medium">{facilitator.jabatan || 'Facilitator'}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSearchTarget('facilitator')}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Ganti Facilitator</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSearchTarget('facilitator')}
                          className={`w-full text-center py-2.5 px-4 rounded-xl border text-xs font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition-colors ${attemptedStage2Submit ? 'border-[#DC4C5A] bg-[#FDECEF]/30' : 'border-[#DDC9EB] bg-white'}`}
                        >
                          + Pilih Facilitator
                        </button>
                      )}
                      {attemptedStage2Submit && !facilitator && (
                        <p className="mt-2 text-xs text-[#DC4C5A] font-medium flex items-center gap-1">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Facilitator wajib dipilih.</span>
                        </p>
                      )}
                    </div>

                    {/* 5. Kontak Facilitator (Email dihapus, diganti Nomor WhatsApp/Telepon Facilitator) */}
                    <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-6">
                      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#E8E1EF]">
                        <Phone className="h-4 w-4 text-[#4B1C75]" />
                        <h2 className="text-sm sm:text-base font-bold text-[#241B2B] font-heading">
                          Informasi Kontak Facilitator
                        </h2>
                      </div>

                      <div>
                        <label htmlFor="reg-contact-phone" className="block text-xs font-bold text-[#241B2B] mb-1.5">
                          Nomor WhatsApp / Telepon Facilitator <span className="text-[#DC4C5A]">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#756B7D]" />
                          <input
                            id="reg-contact-phone"
                            type="tel"
                            required
                            value={contactPhone}
                            onChange={(e) => setContactPhone(e.target.value)}
                            placeholder="contoh: 0812-3456-7890"
                            className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-3.5 text-xs sm:text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:outline-none focus:ring-2 ${
                              attemptedStage2Submit && (!contactPhone.trim() || !/^[0-9+\-\s()]{8,20}$/.test(contactPhone.trim()))
                                ? 'border-[#DC4C5A] bg-[#FDECEF]/40 focus:border-[#DC4C5A] focus:ring-[#DC4C5A]/20'
                                : 'border-[#E8E1EF] focus:border-[#8B3FC7] focus:ring-[#8B3FC7]/20'
                            }`}
                          />
                        </div>
                        {attemptedStage2Submit && (!contactPhone.trim() || !/^[0-9+\-\s()]{8,20}$/.test(contactPhone.trim())) ? (
                          <p className="mt-1 text-xs text-[#DC4C5A] font-medium flex items-center gap-1">
                            <AlertCircle className="h-3 w-3 shrink-0" />
                            <span>Nomor WhatsApp/Telepon Facilitator wajib diisi minimal 8 digit angka.</span>
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-[#756B7D]">
                            Nomor WhatsApp aktif Facilitator untuk notifikasi &amp; pengingat koordinasi (minimal 8 digit).
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Stage 2 Actions */}
                    <div className="pt-1 flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStage(1);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] text-[#4B1C75] py-2.5 px-4 text-xs sm:text-sm font-semibold transition-colors min-h-[42px]"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Kembali ke Informasi Circle</span>
                      </button>

                      <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={handleSaveDraft}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] text-[#4B1C75] py-2.5 px-4 text-xs sm:text-sm font-semibold transition-colors min-h-[42px]"
                        >
                          <Save className="h-4 w-4" />
                          <span>Simpan Draft</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleProceedToStage3}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white py-2.5 px-5 sm:px-6 text-xs sm:text-sm font-semibold transition-colors min-h-[42px]"
                        >
                          <span className="hidden sm:inline">Lanjut ke Periksa Data</span>
                          <span className="sm:hidden">Lanjut</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ========================================================
                    STAGE 3: PERIKSA DATA PENDAFTARAN & SUBMIT (AICON 2027)
                    ======================================================== */}
                {currentStage === 3 && (
                  <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-7">
                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-3 mb-2 pb-4 border-b border-[#E8E1EF]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileCheck2 className="h-5 w-5 text-[#4B1C75] shrink-0" />
                        <h2 className="text-base sm:text-lg font-bold text-[#241B2B] font-heading truncate">
                          <span className="hidden sm:inline">Tahap 3 — Periksa Data Pendaftaran</span>
                          <span className="sm:hidden">Ringkasan Pendaftaran</span>
                        </h2>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-[#4B1C75] bg-[#F1EAF8] border border-[#DDC9EB] px-3 py-1 rounded-full">
                        Pratinjau Final
                      </span>
                    </div>

                    <p className="text-xs text-[#756B7D] mb-5">
                      Periksa kelengkapan seluruh data sebelum mengirim pendaftaran. Anda dapat mengubah bagian terkait jika terdapat kesalahan.
                    </p>

                    <div className="space-y-3 text-xs">
                      {/* 1. Nama Circle & Periode */}
                      <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E8E1EF] flex items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1 flex-col sm:flex-row">
                          <div className="flex items-center gap-2 sm:w-48 shrink-0 text-[#241B2B] font-bold">
                            <Users className="h-4 w-4 text-[#4B1C75] shrink-0" />
                            <span>Nama Circle & Periode</span>
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-[#241B2B] truncate">
                              {circleName.trim() || <span className="text-[#756B7D] italic">Belum diisi</span>}
                            </p>
                            <p className="text-[11.5px] text-[#756B7D] mt-0.5">
                              {effectivePeriod.periodName} ({effectivePeriod.periodId})
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCurrentStage(1)}
                          className="text-xs font-semibold text-[#4B1C75] hover:text-[#32114E] inline-flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-lg hover:bg-[#F8F5FC] transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Ubah</span>
                        </button>
                      </div>

                      {/* 2. Hierarki Organisasi */}
                      <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E8E1EF] flex items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1 flex-col sm:flex-row">
                          <div className="flex items-center gap-2 sm:w-48 shrink-0 text-[#241B2B] font-bold">
                            <Layers className="h-4 w-4 text-[#4B1C75] shrink-0" />
                            <span>Hierarki Organisasi</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap font-semibold text-[#241B2B]">
                            <span className="bg-[#F8F5FD] border border-[#E8E1EF] px-2.5 py-1 rounded-lg text-[11.5px]">
                              Div: {selectedDivisi || '-'}
                            </span>
                            <span className="text-[#756B7D]">&gt;</span>
                            <span className="bg-[#F8F5FD] border border-[#E8E1EF] px-2.5 py-1 rounded-lg text-[11.5px]">
                              Sub Div: {selectedSubDivisi || '-'}
                            </span>
                            <span className="text-[#756B7D]">&gt;</span>
                            <span className="bg-[#F1EAF8] border border-[#DDC9EB] text-[#4B1C75] px-2.5 py-1 rounded-lg text-[11.5px]">
                              Dept: {selectedDepartemen || '-'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCurrentStage(1)}
                          className="text-xs font-semibold text-[#4B1C75] hover:text-[#32114E] inline-flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-lg hover:bg-[#F8F5FC] transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Ubah</span>
                        </button>
                      </div>

                      {/* 3. Circle Leader & Facilitator (2-Column Grid) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Circle Leader */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#E8E1EF]">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#756B7D]">
                              <User className="h-3.5 w-3.5 text-[#4B1C75]" />
                              <span>Circle Leader</span>
                            </span>
                            {leader ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E6F8EE] text-[#16A36A] px-2 py-0.5 text-[10px] font-semibold">
                                <Check className="h-2.5 w-2.5" />
                                <span>Lengkap</span>
                              </span>
                            ) : (
                              <button type="button" onClick={() => setCurrentStage(2)} className="text-[11px] font-semibold text-[#4B1C75] hover:underline">
                                Pilih
                              </button>
                            )}
                          </div>
                          {leader ? (
                            <div>
                              <p className="font-bold text-[#241B2B] uppercase">{leader.namaLengkap}</p>
                              <p className="font-mono text-[11px] text-[#756B7D] mt-0.5">NIP: {leader.nip}</p>
                              <p className="text-[11px] font-semibold text-[#4B1C75] mt-1 uppercase leading-snug">
                                {leader.jabatan || 'Circle Leader'}
                              </p>
                            </div>
                          ) : (
                            <p className="text-[#DC4C5A] italic mt-1">Belum dipilih</p>
                          )}
                        </div>

                        {/* Facilitator */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#E8E1EF]">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#756B7D]">
                              <Compass className="h-3.5 w-3.5 text-[#4B1C75]" />
                              <span>Facilitator</span>
                            </span>
                            {facilitator ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E6F8EE] text-[#16A36A] px-2 py-0.5 text-[10px] font-semibold">
                                <Check className="h-2.5 w-2.5" />
                                <span>Lengkap</span>
                              </span>
                            ) : (
                              <button type="button" onClick={() => setCurrentStage(2)} className="text-[11px] font-semibold text-[#4B1C75] hover:underline">
                                Pilih
                              </button>
                            )}
                          </div>
                          {facilitator ? (
                            <div>
                              <p className="font-bold text-[#241B2B] uppercase">{facilitator.namaLengkap}</p>
                              <p className="font-mono text-[11px] text-[#756B7D] mt-0.5">NIP: {facilitator.nip}</p>
                              <p className="text-[11px] font-semibold text-[#4B1C75] mt-1 uppercase leading-snug">
                                {facilitator.jabatan || 'Facilitator'}
                              </p>
                            </div>
                          ) : (
                            <p className="text-[#DC4C5A] italic mt-1">Belum dipilih</p>
                          )}
                        </div>
                      </div>

                      {/* 4. Anggota Circle */}
                      <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E8E1EF] flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1 flex-col sm:flex-row">
                          <div className="flex items-center gap-2 sm:w-48 shrink-0 text-[#241B2B] font-bold sm:pt-0.5">
                            <Users className="h-4 w-4 text-[#4B1C75] shrink-0" />
                            <span>Anggota Circle</span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[#756B7D] mb-2">
                              Anggota Circle ({members.length} orang) – Total Anggota Circle:{' '}
                              <strong className="text-[#241B2B]">{totalCircleHeadcount}</strong> (1 Leader + {members.length} Anggota)
                            </p>
                            {members.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {members.map((m, i) => (
                                  <span
                                    key={m.employeeId}
                                    className="inline-flex items-center gap-1.5 bg-[#F8F5FD] border border-[#E8E1EF] px-2.5 py-1 rounded-full text-[11px]"
                                  >
                                    <strong className="text-[#241B2B] uppercase">{i + 1}. {m.namaLengkap}</strong>
                                    <span className="font-mono text-[10px] text-[#756B7D]">({m.nip})</span>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <p className="text-[#DC4C5A] italic">Belum ada anggota yang dipilih</p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCurrentStage(2)}
                          className="text-xs font-semibold text-[#4B1C75] hover:text-[#32114E] inline-flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-lg hover:bg-[#F8F5FC] transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Ubah</span>
                        </button>
                      </div>

                      {/* 5. Kontak Circle */}
                      <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-[#E8E1EF] flex items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1 flex-col sm:flex-row">
                          <div className="flex items-center gap-2 sm:w-48 shrink-0 text-[#241B2B] font-bold">
                            <Mail className="h-4 w-4 text-[#4B1C75] shrink-0" />
                            <span>Kontak Circle</span>
                          </div>
                          <p className="text-[#756B7D] break-all sm:break-normal">
                            WhatsApp / Telp Facilitator: <strong className="text-[#241B2B]">{contactPhone || '-'}</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCurrentStage(2)}
                          className="text-xs font-semibold text-[#4B1C75] hover:text-[#32114E] inline-flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-lg hover:bg-[#F8F5FC] transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Ubah</span>
                        </button>
                      </div>
                    </div>

                    {/* Info Banner */}
                    <div className="mt-4 rounded-xl bg-[#F1EAF8] border border-[#E8E1EF] p-3 text-xs text-[#4B1C75] flex items-start gap-2">
                      <Info className="h-4 w-4 text-[#4B1C75] shrink-0 mt-0.5" />
                      <span>
                        <strong>{isGasBackendConfigured() ? 'Keterangan Sistem:' : 'Keterangan Prototipe:'}</strong>{' '}
                        {isGasBackendConfigured()
                          ? 'Data pendaftaran akan dikirim dan disimpan langsung ke Google Sheets AICON 2027.'
                          : 'Pendaftaran ini berjalan pada mode demonstrasi menggunakan data contoh karyawan dan organisasi.'}
                      </span>
                    </div>

                    {/* Final Submission Actions (Integrated inside card — 100% Mockup Match) */}
                    <div className="mt-6 pt-5 border-t border-[#E8E1EF] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={isSubmitting || effectivePeriod.status !== 'OPEN'}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] text-white py-3 px-6 text-sm font-semibold transition-colors disabled:bg-[#E8E1EF] disabled:cursor-not-allowed min-h-[44px]"
                        >
                          {isSubmitting ? (
                            <>
                              <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                              <span>Memproses Pendaftaran...</span>
                            </>
                          ) : (
                            <>
                              <span>Kirim Pendaftaran Circle</span>
                              <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleSaveDraft}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] text-[#4B1C75] py-3 px-4 text-sm font-semibold transition-colors min-h-[44px]"
                        >
                          <Save className="h-4 w-4" />
                          <span>Simpan Draft</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStage(2);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-[#4B1C75] hover:text-[#32114E] py-2"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Kembali ke Susunan Personel</span>
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </>
          )}

          {/* Prototype Simulator Footnote (Unobtrusive) */}
          <div className="mt-12 pt-4 border-t border-[#E8E1EF] flex items-center justify-between text-[11px] text-[#756B7D] flex-wrap gap-2">
            <span>AICON Quality Management System · Prototipe Frontend</span>
            <div className="flex items-center gap-2">
              <span>Simulasi Periode Ditutup:</span>
              <button
                type="button"
                onClick={() => setSimulateClosedPeriod(prev => !prev)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  simulateClosedPeriod
                    ? 'bg-rose-100 text-rose-800 border border-rose-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                title="Beralih ke status periode ditutup untuk memverifikasi penolakan kirim dan penyimpanan draft"
              >
                {simulateClosedPeriod ? 'Aktif (CLOSED)' : 'Nonaktif (OPEN)'}
              </button>
            </div>
          </div>
        </div>
      </main>

      {isSubmitting && (
        <UbeLoadingState
          variant="overlay"
          title="Mengirim Pendaftaran Circle..."
          subtitle="Menyimpan data Circle dan susunan personel ke sistem AICON 2027"
        />
      )}

      {/* Employee Search Modal Dialog with Department Filter & Role Guidance */}
      <EmployeeSearchModal
        isOpen={searchTarget !== null}
        title={
          searchTarget === 'leader'
            ? 'Pilih Circle Leader'
            : searchTarget === 'facilitator'
            ? 'Pilih Facilitator'
            : 'Tambah Anggota Circle'
        }
        subtitle={
          searchTarget === 'leader'
            ? 'Pilih karyawan yang memimpin Circle (disarankan level Sub Seksi).'
            : searchTarget === 'facilitator'
            ? 'Pilih pembimbing metodologi (disarankan minimal level Seksi).'
            : 'Centang satu atau beberapa karyawan aktif untuk ditambahkan sekaligus ke dalam tim Circle.'
        }
        departmentFilter={selectedDepartemen}
        roleTarget={searchTarget || undefined}
        assignedEmployees={assignedEmployees}
        selectionMode={searchTarget === 'member' ? 'multiple' : 'single'}
        currentTotalCircle={totalCircleHeadcount}
        maxTotalCircle={12}
        onSelect={handleSelectEmployee}
        onSelectMultiple={handleSelectMultipleMembers}
        onClose={() => setSearchTarget(null)}
      />
    </div>
  );
};
