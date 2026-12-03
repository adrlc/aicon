import React, { useState, useMemo, useEffect } from 'react';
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
  FileCheck2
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
import {
  gasGetOrganization,
  gasRegisterCircle,
  isGasBackendConfigured
} from '../services/gasApi';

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
  selectedDivisi: string;
  selectedSubDivisi: string;
  selectedDepartemen: string;
  periodConfig: QccPeriodConfig;
  leader: Employee | null;
  facilitator: Employee | null;
  deptHead: Employee | null;
  members: Employee[];
  contactEmail: string;
  contactPhone: string;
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
  deptHead: 'Department Head',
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
  const [selectedDivisi, setSelectedDivisi] = useState('');
  const [selectedSubDivisi, setSelectedSubDivisi] = useState('');
  const [selectedDepartemen, setSelectedDepartemen] = useState('');

  // Active QCC Period (Configured by System - Read-Only)
  const [activePeriod] = useState<QccPeriodConfig>(ACTIVE_QCC_PERIOD);
  // Prototype simulation flag to test draft retention & closed period behavior
  const [simulateClosedPeriod, setSimulateClosedPeriod] = useState(false);

  // --- Stage 2: Susunan Personel ---
  // Circle Leader (Sub Seksi guideline, counted in headcount [1])
  const [leader, setLeader] = useState<Employee | null>(null);

  // Facilitator (Advisory, Seksi guideline, excluded from headcount [0])
  const [facilitator, setFacilitator] = useState<Employee | null>(null);

  // Department Head (Manual selection, department authorization, excluded from headcount [0])
  const [deptHead, setDeptHead] = useState<Employee | null>(null);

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
  const [, setSavedDraft] = useState<SavedDraft | null>(null);
  const [isRegisteredSuccess, setIsRegisteredSuccess] = useState(false);
  const [registeredSummary, setRegisteredSummary] = useState<{
    circleId: string;
    participationId: string;
    circleName: string;
    timestamp: string;
  } | null>(null);

  // Warning Confirmation for Cascading Org Reset
  const [pendingOrgChange, setPendingOrgChange] = useState<{
    type: 'division' | 'subdivision' | 'department';
    newValue: string;
  } | null>(null);

  // Role Assignment Conflict Confirmation Modal
  const [pendingRoleConflict, setPendingRoleConflict] = useState<PendingRoleConflict | null>(null);

  // Effective period considers the prototype simulation
  const effectivePeriod = useMemo<QccPeriodConfig>(() => {
    return {
      ...activePeriod,
      status: simulateClosedPeriod ? 'CLOSED' : activePeriod.status
    };
  }, [activePeriod, simulateClosedPeriod]);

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
  const hasSelectedEmployees = Boolean(leader || facilitator || deptHead || members.length > 0);

  // Assigned employees dictionary for lookup and conflict detection
  const assignedEmployees = useMemo<Record<string, AssignedRoleInfo>>(() => {
    const map: Record<string, AssignedRoleInfo> = {};
    if (leader) {
      map[leader.employeeId] = { roleKey: 'leader', roleLabel: 'Circle Leader' };
    }
    if (facilitator) {
      map[facilitator.employeeId] = { roleKey: 'facilitator', roleLabel: 'Facilitator' };
    }
    if (deptHead) {
      map[deptHead.employeeId] = { roleKey: 'deptHead', roleLabel: 'Department Head' };
    }
    members.forEach(m => {
      map[m.employeeId] = { roleKey: 'member', roleLabel: 'Anggota Circle' };
    });
    return map;
  }, [leader, facilitator, deptHead, members]);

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
    setDeptHead(null);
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
      if (previousRole === 'deptHead') setDeptHead(null);
      if (previousRole === 'member') {
        setMembers(prev => prev.filter(m => m.employeeId !== emp.employeeId));
      }
    }

    // 2. Assign to target role
    if (targetRole === 'leader') {
      setLeader(emp);
    } else if (targetRole === 'facilitator') {
      setFacilitator(emp);
    } else if (targetRole === 'deptHead') {
      setDeptHead(emp);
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

  // Draft Preservation & Saving Handler
  const handleSaveDraft = () => {
    const draftData: SavedDraft = {
      id: `DRAFT-${Date.now()}`,
      savedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      circleName,
      selectedDivisi,
      selectedSubDivisi,
      selectedDepartemen,
      periodConfig: effectivePeriod,
      leader,
      facilitator,
      deptHead,
      members,
      contactEmail,
      contactPhone
    };

    setSavedDraft(draftData);
    showToast(`Draft tersimpan sementara pukul ${draftData.savedAt}. Data belum tersimpan permanen.`, 'info');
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

    if (!selectedDivisi) {
      errors.push('Divisi wajib dipilih.');
    }

    if (!selectedSubDivisi) {
      errors.push('Sub Divisi wajib dipilih.');
    }

    if (!selectedDepartemen) {
      errors.push('Departemen wajib dipilih.');
    }

    if (effectivePeriod.status !== 'OPEN') {
      errors.push(`Periode pendaftaran "${effectivePeriod.periodName}" saat ini ditutup (CLOSED). Pendaftaran tidak dapat dilanjutkan.`);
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

    if (!deptHead) {
      errors.push('Department Head wajib dipilih manual dari daftar master karyawan.');
    }

    // Alignment check: all personnel must belong to selected Department
    const allEmployees = [leader, facilitator, deptHead, ...members].filter(Boolean) as Employee[];
    const misaligned = allEmployees.find(
      e => e.departemen.trim().toLowerCase() !== selectedDepartemen.trim().toLowerCase()
    );
    if (misaligned) {
      errors.push(`Karyawan ${misaligned.namaLengkap} tidak selaras dengan Departemen "${selectedDepartemen}". Semua personel harus berasal dari departemen yang sama.`);
    }

    // Membership count validation: Min 2, Max 11 additional members
    if (members.length < 2) {
      errors.push(`Jumlah anggota Circle kurang (${members.length} anggota). Minimal disyaratkan 2 anggota tambahan.`);
    } else if (members.length > 11) {
      errors.push(`Jumlah anggota Circle melebihi batas (${members.length} anggota). Maksimal 11 anggota tambahan.`);
    }

    // Total Circle Headcount: 3 - 12 (Leader + Members)
    if (totalCircleHeadcount < 3 || totalCircleHeadcount > 12) {
      errors.push(`Total anggota Circle harus berada dalam rentang 3 s/d 12 orang (Saat ini: ${totalCircleHeadcount} orang).`);
    }

    // Contact info format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!contactEmail.trim() || !emailRegex.test(contactEmail.trim())) {
      errors.push('Email resmi Circle wajib diisi dengan alamat email yang valid.');
    }

    const phoneRegex = /^[0-9+\-\s()]{8,20}$/;
    if (!contactPhone.trim() || !phoneRegex.test(contactPhone.trim())) {
      errors.push('Nomor kontak/WhatsApp Circle wajib diisi minimal 8 digit angka.');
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

    if (!validateStage1() || !validateStage2()) {
      window.scrollTo({ top: 150, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);

    // Jika terhubung ke Google Sheets Backend, simpan pendaftaran nyata ke Spreadsheet
    if (isGasBackendConfigured() && leader && facilitator) {
      const slug = circleName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const autoUsername = slug || `qcc_${Date.now().toString().slice(-4)}`;
      const defaultPassword = 'aicon2026';

      const res = await gasRegisterCircle({
        circleName: circleName.trim(),
        username: autoUsername,
        password: defaultPassword,
        divisi: selectedDivisi,
        subDivisi: selectedSubDivisi,
        departemen: selectedDepartemen,
        leaderEmployeeId: leader.employeeId,
        facilitatorEmployeeId: facilitator.employeeId,
        deptHeadEmployeeId: deptHead?.employeeId || '',
        email: contactEmail.trim(),
        memberEmployeeIds: members.map(m => m.employeeId)
      });

      setIsSubmitting(false);

      if (!res.ok || !res.data) {
        showToast(res.error || 'Gagal menyimpan pendaftaran ke Google Sheets.', 'error');
        return;
      }

      setRegisteredSummary({
        circleId: res.data.circleId,
        participationId: res.data.participationId,
        circleName: circleName.trim(),
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      });
      setIsRegisteredSuccess(true);
      showToast(
        `Pendaftaran berhasil disimpan ke Google Sheets! Akun login: ${res.data.username} / ${defaultPassword}`,
        'success'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (onRegistrationComplete) {
        onRegistrationComplete({
          circleName: circleName.trim(),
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

      setRegisteredSummary({
        circleId: generatedCircleId,
        participationId: generatedParticipationId,
        circleName: circleName.trim(),
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      });

      setIsSubmitting(false);
      setIsRegisteredSuccess(true);
      showToast('Simulasi pendaftaran berhasil (mode lokal).', 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (onRegistrationComplete && leader) {
        onRegistrationComplete({
          circleName: circleName.trim(),
          circleId: generatedCircleId,
          participationId: generatedParticipationId,
          leader
        });
      }
    }, 600);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Navigation Bar */}
      <header className="w-full border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-2 text-left group focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#008FA8] rounded-md p-1"
            >
              <AiconLogo height={24} />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#64748B]">
              <span>/</span>
              <span className="font-semibold text-[#0F172A]">Pendaftaran Circle QCC</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateToLogin}
              className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors py-2 px-3 rounded-lg hover:bg-[#F1F5F9] focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#008FA8]"
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008FA8] hover:text-[#007D93] transition-colors py-2 px-3 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] hover:bg-[#E0F2FE] focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#008FA8]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Beranda</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Registration Content */}
      <main className="flex-1 py-8 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          {/* Header Title Section */}
          <div className="mb-6">
            <div className="text-xs font-bold tracking-wider text-[#008FA8] uppercase flex items-center gap-1.5 mb-1.5">
              <Award className="h-4 w-4" />
              <span>Program 01 · Quality Control Circle (QCC)</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] font-heading">
              Pendaftaran Circle QCC
            </h1>
            <p className="mt-1 text-sm text-[#475569] leading-relaxed">
              Formulir pendaftaran resmi Quality Control Circle AICON 2026. Lengkapi informasi Circle, susunan personel, dan periksa ringkasan sebelum mengirim.
            </p>
          </div>

          {/* SUCCESS VIEW (If registration submitted) */}
          {isRegisteredSuccess && registeredSummary ? (
            <div className="mb-8 rounded-2xl border-2 border-emerald-500 bg-white p-6 sm:p-8 shadow-xl animate-in fade-in duration-200">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <div className="flex-1">
                  <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800 mb-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>Status: Terdaftar Sementara (Simulasi)</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] font-heading">
                    Simulasi Pendaftaran Circle "{registeredSummary.circleName}" Berhasil
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Simulasi pendaftaran berhasil. Data belum tersimpan ke sistem produksi. Di lingkungan prototipe ini, data pendaftaran tersimpan sementara di memori sesi browser.
                  </p>

                  {/* Summary Details */}
                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <div>
                      <span className="text-[#64748B]">Circle ID:</span>
                      <p className="font-mono font-bold text-sm text-[#0F172A]">{registeredSummary.circleId}</p>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Participation ID:</span>
                      <p className="font-mono font-bold text-sm text-[#0F172A]">{registeredSummary.participationId}</p>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Departemen:</span>
                      <p className="font-semibold text-[#0F172A]">{selectedDepartemen}</p>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Total Anggota Circle:</span>
                      <p className="font-semibold text-[#0F172A]">
                        {totalCircleHeadcount} orang (1 Leader + {members.length} Anggota)
                      </p>
                    </div>
                  </div>

                  {/* Prototype Disclaimer */}
                  <div className="mt-4 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-3 text-xs text-[#0369A1] flex items-start gap-2">
                    <Info className="h-4 w-4 text-[#008FA8] shrink-0 mt-0.5" />
                    <span>
                      <strong>Catatan Prototipe:</strong> Tidak ada klaim koneksi database permanen atau persetujuan komite. Pendaftaran berstatus terdaftar langsung untuk demonstrasi workflow prototipe.
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={onNavigateToLogin}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white px-5 py-2.5 text-xs sm:text-sm font-bold shadow-xs transition-colors"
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
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569] px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Daftarkan Circle Lain</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* STAGE PROGRESS INDICATOR (STEPPER) */}
              <div className="mb-6 rounded-2xl border border-[#E2E8F0] bg-white p-3 sm:p-4 shadow-xs">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {/* Step 1 */}
                  <button
                    type="button"
                    onClick={() => handleGoToStage(1)}
                    className={`flex items-center gap-2.5 p-2 rounded-xl text-left transition-all ${
                      currentStage === 1
                        ? 'bg-[#F0F9FF] border border-[#BAE6FD] text-[#008FA8] font-bold'
                        : currentStage > 1
                        ? 'text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer'
                        : 'text-[#94A3B8] cursor-not-allowed'
                    }`}
                  >
                    <div
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        currentStage === 1
                          ? 'bg-[#008FA8] text-white'
                          : currentStage > 1
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-[#F1F5F9] text-[#94A3B8]'
                      }`}
                    >
                      {currentStage > 1 ? <Check className="h-4 w-4" /> : '1'}
                    </div>
                    <div className="hidden sm:block truncate">
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">Tahap 1</p>
                      <p className="font-semibold truncate">Informasi Circle</p>
                    </div>
                  </button>

                  {/* Step 2 */}
                  <button
                    type="button"
                    onClick={() => handleGoToStage(2)}
                    className={`flex items-center gap-2.5 p-2 rounded-xl text-left transition-all ${
                      currentStage === 2
                        ? 'bg-[#F0F9FF] border border-[#BAE6FD] text-[#008FA8] font-bold'
                        : currentStage > 2
                        ? 'text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer'
                        : 'text-[#94A3B8] cursor-not-allowed'
                    }`}
                  >
                    <div
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        currentStage === 2
                          ? 'bg-[#008FA8] text-white'
                          : currentStage > 2
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-[#F1F5F9] text-[#94A3B8]'
                      }`}
                    >
                      {currentStage > 2 ? <Check className="h-4 w-4" /> : '2'}
                    </div>
                    <div className="hidden sm:block truncate">
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">Tahap 2</p>
                      <p className="font-semibold truncate">Susunan Personel</p>
                    </div>
                  </button>

                  {/* Step 3 */}
                  <button
                    type="button"
                    onClick={() => handleGoToStage(3)}
                    className={`flex items-center gap-2.5 p-2 rounded-xl text-left transition-all ${
                      currentStage === 3
                        ? 'bg-[#F0F9FF] border border-[#BAE6FD] text-[#008FA8] font-bold'
                        : 'text-[#94A3B8] cursor-not-allowed'
                    }`}
                  >
                    <div
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        currentStage === 3
                          ? 'bg-[#008FA8] text-white'
                          : 'bg-[#F1F5F9] text-[#94A3B8]'
                      }`}
                    >
                      3
                    </div>
                    <div className="hidden sm:block truncate">
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B]">Tahap 3</p>
                      <p className="font-semibold truncate">Periksa Data</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Draft feedback is communicated through the global toast system. */}

              {/* Cascading Org Reset Confirmation Modal */}
              {pendingOrgChange && (
                <div
                  role="dialog"
                  aria-modal="true"
                  className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A192F]/60 backdrop-blur-xs"
                >
                  <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#CBD5E1]">
                    <div className="flex items-start gap-3 text-amber-600 mb-3">
                      <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-base font-bold text-[#0F172A] font-heading">
                          Peringatan Perubahan Organisasi
                        </h3>
                        <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                          Mengubah organisasi akan <strong>mereset</strong> personel yang telah dipilih (Circle Leader, Facilitator, Department Head, dan anggota) karena seluruh personel wajib selaras dengan Departemen.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPendingOrgChange(null)}
                        className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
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
                  className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A192F]/60 backdrop-blur-xs"
                >
                  <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#CBD5E1] animate-in fade-in duration-150">
                    <div className="flex items-start gap-3 text-amber-600 mb-3">
                      <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0 mt-0.5">
                        <ArrowRightLeft className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#0F172A] font-heading">
                          Konfirmasi Pemindahan Peran Karyawan
                        </h3>
                        <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                          Karyawan <strong>{pendingRoleConflict.employee.namaLengkap}</strong> (NIP: {pendingRoleConflict.employee.nip}) saat ini sudah dipilih sebagai <strong>{pendingRoleConflict.previousRoleLabel}</strong>.
                        </p>
                        <p className="text-xs text-[#0F172A] mt-2.5 font-medium bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                          Apakah Anda ingin memindahkan karyawan ini menjadi <strong>{pendingRoleConflict.targetRoleLabel}</strong>?
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={handleCancelRoleConflict}
                        className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] transition-colors"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmRoleConflict}
                        className="rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white px-4 py-2 text-xs font-bold transition-colors shadow-xs inline-flex items-center gap-1.5"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Pindahkan & Terapkan</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit}>
                {/* ========================================================
                    STAGE 1: INFORMASI CIRCLE & ORGANISASI
                    ======================================================== */}
                {currentStage === 1 && (
                  <div className="space-y-6 animate-in fade-in duration-150">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs">
                      <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#F1F5F9]">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-5 w-5 text-[#008FA8]" />
                          <h2 className="text-base font-bold text-[#0F172A] font-heading">
                            Tahap 1 — Informasi Circle & Organisasi
                          </h2>
                        </div>
                        <span className="text-[11px] font-semibold text-[#008FA8] bg-[#F0F9FF] border border-[#BAE6FD] px-2 py-0.5 rounded-md">
                          Wajib Diisi
                        </span>
                      </div>

                      <div className="space-y-4">
                        {/* 1. Active QCC Period — Read Only Field */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-[#008FA8]" />
                              <span>Periode QCC Aktif</span>
                            </label>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                effectivePeriod.status === 'OPEN'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              Status: {effectivePeriod.status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2.5 px-3 text-sm text-[#0F172A]">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#0F172A]">{effectivePeriod.periodName}</span>
                              <span className="text-xs text-[#64748B] font-mono">({effectivePeriod.periodId})</span>
                            </div>
                            <span className="text-[11px] text-[#64748B]">Terkonfigurasi Sistem (Read-Only)</span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#64748B]">
                            Periode ditentukan oleh Komite QCC dan tidak dapat diubah oleh pendaftar.
                          </p>
                        </div>

                        {/* 2. Circle Name with Real-Time Season Uniqueness Check */}
                        <div>
                          <label htmlFor="circle-name-input" className="block text-xs font-semibold text-[#0F172A] mb-1">
                            Nama Circle <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="circle-name-input"
                            type="text"
                            required
                            value={circleName}
                            onChange={(e) => setCircleName(e.target.value)}
                            placeholder="Contoh: QCC Laser Flow, QCC The Next Generation"
                            className={`w-full rounded-lg border py-2 px-3 text-sm text-[#0F172A] placeholder-[#94A3B8] transition-colors focus:outline-hidden focus:ring-2 ${
                              attemptedStage1Submit && !circleName.trim()
                                ? 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
                                : circleName.trim()
                                ? circleNameCheck.isAvailable
                                  ? 'border-emerald-300 focus:border-emerald-500 focus:ring-emerald-500/20'
                                  : 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
                                : 'border-[#CBD5E1] focus:border-[#008FA8] focus:ring-[#008FA8]/20'
                            }`}
                          />

                          {/* Inline Error for empty field */}
                          {attemptedStage1Submit && !circleName.trim() && (
                            <div className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-700 font-medium">
                              <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                              <span>Nama Circle wajib diisi.</span>
                            </div>
                          )}

                          {/* Real-Time Uniqueness Feedback */}
                          {circleName.trim() && (
                            <div className="mt-1.5 flex items-start gap-1.5 text-xs">
                              {circleNameCheck.isAvailable ? (
                                <span className="text-emerald-700 flex items-center gap-1 font-medium">
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>Nama Circle "{circleName.trim()}" tersedia untuk musim {effectivePeriod.seasonYear}.</span>
                                </span>
                              ) : (
                                <span className="text-rose-700 flex items-start gap-1 font-medium">
                                  <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                                  <span>{circleNameCheck.reason}</span>
                                </span>
                              )}
                            </div>
                          )}

                          <p className="mt-1 text-[11px] text-[#64748B]">
                            Nama Circle harus unik dalam satu musim kompetisi {effectivePeriod.seasonYear} (tidak peka huruf besar/kecil).
                          </p>
                        </div>

                        {/* 3. Strict Organization Hierarchy: Division -> Sub Division -> Department */}
                        <div className="pt-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] mb-2">
                            <Layers className="h-3.5 w-3.5 text-[#008FA8]" />
                            <span>Struktur Organisasi (Divisi → Sub Divisi → Departemen)</span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {/* Division */}
                            <div>
                              <label htmlFor="reg-division" className="block text-xs font-semibold text-[#475569] mb-1">
                                1. Divisi <span className="text-red-500">*</span>
                              </label>
                              <select
                                id="reg-division"
                                required
                                value={selectedDivisi}
                                onChange={(e) => handleDivisiSelect(e.target.value)}
                                className={`w-full rounded-lg border bg-white py-2 px-3 text-xs sm:text-sm text-[#0F172A] transition-colors focus:outline-hidden focus:ring-2 ${
                                  attemptedStage1Submit && !selectedDivisi
                                    ? 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
                                    : 'border-[#CBD5E1] focus:border-[#008FA8] focus:ring-[#008FA8]/20'
                                }`}
                              >
                                <option value="">
                                  {isLoadingOrg ? 'Memuat Divisi dari Personal Profile...' : 'Pilih Divisi...'}
                                </option>
                                {organizationList.map((item) => (
                                  <option key={item.divisi} value={item.divisi}>
                                    {item.divisi}
                                  </option>
                                ))}
                              </select>
                              {attemptedStage1Submit && !selectedDivisi && (
                                <p className="mt-1 text-xs text-rose-600 font-medium flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  <span>Divisi wajib dipilih.</span>
                                </p>
                              )}
                            </div>

                            {/* Sub Division */}
                            <div>
                              <label htmlFor="reg-subdivision" className="block text-xs font-semibold text-[#475569] mb-1">
                                2. Sub Divisi <span className="text-red-500">*</span>
                              </label>
                              <select
                                id="reg-subdivision"
                                required
                                disabled={!selectedDivisi}
                                value={selectedSubDivisi}
                                onChange={(e) => handleSubDivisiSelect(e.target.value)}
                                className={`w-full rounded-lg border bg-white py-2 px-3 text-xs sm:text-sm text-[#0F172A] transition-colors focus:outline-hidden focus:ring-2 disabled:bg-[#F8FAFC] disabled:text-[#94A3B8] disabled:cursor-not-allowed ${
                                  attemptedStage1Submit && !selectedSubDivisi
                                    ? 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
                                    : 'border-[#CBD5E1] focus:border-[#008FA8] focus:ring-[#008FA8]/20'
                                }`}
                              >
                                <option value="">
                                  {selectedDivisi ? 'Pilih Sub Divisi...' : 'Pilih Divisi dahulu'}
                                </option>
                                {subDivOptions.map((sub) => (
                                  <option key={sub.subDivisi} value={sub.subDivisi}>
                                    {sub.subDivisi}
                                  </option>
                                ))}
                              </select>
                              {attemptedStage1Submit && selectedDivisi && !selectedSubDivisi && (
                                <p className="mt-1 text-xs text-rose-600 font-medium flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  <span>Sub Divisi wajib dipilih.</span>
                                </p>
                              )}
                            </div>

                            {/* Department */}
                            <div>
                              <label htmlFor="reg-department" className="block text-xs font-semibold text-[#475569] mb-1">
                                3. Departemen <span className="text-red-500">*</span>
                              </label>
                              <select
                                id="reg-department"
                                required
                                disabled={!selectedSubDivisi}
                                value={selectedDepartemen}
                                onChange={(e) => handleDepartemenSelect(e.target.value)}
                                className={`w-full rounded-lg border bg-white py-2 px-3 text-xs sm:text-sm text-[#0F172A] transition-colors focus:outline-hidden focus:ring-2 disabled:bg-[#F8FAFC] disabled:text-[#94A3B8] disabled:cursor-not-allowed ${
                                  attemptedStage1Submit && !selectedDepartemen
                                    ? 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
                                    : 'border-[#CBD5E1] focus:border-[#008FA8] focus:ring-[#008FA8]/20'
                                }`}
                              >
                                <option value="">
                                  {selectedSubDivisi ? 'Pilih Departemen...' : 'Pilih Sub Divisi dahulu'}
                                </option>
                                {deptOptions.map((dept) => (
                                  <option key={dept} value={dept}>
                                    {dept}
                                  </option>
                                ))}
                              </select>
                              {attemptedStage1Submit && selectedSubDivisi && !selectedDepartemen && (
                                <p className="mt-1 text-xs text-rose-600 font-medium flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  <span>Departemen wajib dipilih.</span>
                                </p>
                              )}
                            </div>
                          </div>

                          <p className="mt-2 text-[11px] text-[#64748B]">
                            Pilihan organisasi bertingkat memastikan personel yang didaftarkan berada pada payung departemen yang sama.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Stage 1 Actions */}
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={handleSaveDraft}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569] py-2 px-3.5 text-xs font-semibold transition-colors"
                      >
                        <Save className="h-4 w-4" />
                        <span>Simpan Draft</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleProceedToStage2}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white py-2.5 px-5 text-xs sm:text-sm font-bold transition-colors shadow-xs"
                      >
                        <span>Lanjut ke Susunan Personel</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ========================================================
                    STAGE 2: SUSUNAN PERSONEL & KONTAK
                    ======================================================== */}
                {currentStage === 2 && (
                  <div className="space-y-6 animate-in fade-in duration-150">
                    {/* Active Organization Context Bar */}
                    <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-xs flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-[#008FA8]" />
                        <span className="text-[#0C4A6E]">
                          Departemen Terpilih: <strong>{selectedDepartemen}</strong> ({selectedSubDivisi} · {selectedDivisi})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCurrentStage(1)}
                        className="text-[11px] font-semibold text-[#008FA8] hover:underline inline-flex items-center gap-1"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Ubah Organisasi</span>
                      </button>
                    </div>

                    {/* 1. Circle Leader */}
                    <div className={`rounded-2xl border bg-white p-5 sm:p-6 shadow-xs transition-colors ${attemptedStage2Submit && !leader ? 'border-rose-300 bg-rose-50/10' : 'border-[#E2E8F0]'}`}>
                      <div className="flex items-center justify-between mb-3 pb-3 border-b border-[#F1F5F9]">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-[#008FA8]" />
                          <h2 className="text-base font-bold text-[#0F172A] font-heading">
                            Circle Leader <span className="text-red-500">*</span>
                          </h2>
                        </div>
                        <span className="text-[11px] font-semibold text-[#008FA8] bg-[#F0F9FF] border border-[#BAE6FD] px-2 py-0.5 rounded-md">
                          Dihitung Dalam Anggota [1]
                        </span>
                      </div>

                      <p className="text-xs text-[#475569] mb-3">
                        Circle Leader mengkoordinasikan aktivitas pemecahan masalah (PDCA). Disarankan karyawan setingkat Sub Seksi.
                      </p>

                      {leader ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-[#008FA8] bg-[#F0F9FF]">
                          <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-full bg-white border border-[#BAE6FD] flex items-center justify-center text-xs font-bold text-[#008FA8] shrink-0 mt-0.5 shadow-xs">
                              {leader.namaPanggilan.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-[#0F172A]">{leader.namaLengkap}</span>
                                <span className="text-[11px] font-mono text-[#0F172A] bg-white border border-[#CBD5E1] px-1.5 py-0.5 rounded">
                                  NIP: {leader.nip}
                                </span>
                                {leader.levelJabatan && (
                                  <span className="text-[10px] font-semibold text-[#0369A1] bg-[#E0F2FE] px-1.5 py-0.5 rounded">
                                    Level: {leader.levelJabatan}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-xs text-[#475569]">
                                <span>Dept: {leader.departemen}</span>
                                <span className="text-[#CBD5E1]">·</span>
                                <span className="text-[#008FA8] font-medium">{leader.jabatan || 'Circle Leader'}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSearchTarget('leader')}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] transition-colors shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#64748B]" />
                            <span>Ganti Leader</span>
                          </button>
                        </div>
                      ) : (
                        <div className={`text-center p-5 rounded-xl border border-dashed ${attemptedStage2Submit ? 'border-rose-300 bg-rose-50/30' : 'border-[#CBD5E1] bg-[#F8FAFC]'}`}>
                          <User className="h-7 w-7 text-[#94A3B8] mx-auto mb-1.5" />
                          <p className="text-xs font-semibold text-[#0F172A]">Belum ada Circle Leader yang dipilih</p>
                          <p className="text-[11px] text-[#64748B] mt-0.5 mb-2.5">
                            Pilih karyawan master dari Departemen "{selectedDepartemen}".
                          </p>
                          <button
                            type="button"
                            onClick={() => setSearchTarget('leader')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white px-4 py-2 text-xs font-semibold transition-colors shadow-xs"
                          >
                            <Search className="h-3.5 w-3.5" />
                            <span>Pilih Circle Leader</span>
                          </button>
                        </div>
                      )}
                      {attemptedStage2Submit && !leader && (
                        <p className="mt-2 text-xs text-rose-600 font-medium flex items-center gap-1">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Circle Leader wajib dipilih.</span>
                        </p>
                      )}
                    </div>

                    {/* 2. Anggota Circle (Min 2, Max 11 additional members) */}
                    <div className={`rounded-2xl border bg-white p-5 sm:p-6 shadow-xs transition-colors ${attemptedStage2Submit && (members.length < 2 || members.length > 11) ? 'border-rose-300 bg-rose-50/10' : 'border-[#E2E8F0]'}`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 pb-3 border-b border-[#F1F5F9]">
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-[#008FA8]" />
                          <h2 className="text-base font-bold text-[#0F172A] font-heading">
                            Anggota Circle <span className="text-red-500">*</span>
                          </h2>
                        </div>

                        {/* Headcount Status */}
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span
                            className={`px-2.5 py-0.5 rounded-md font-semibold border ${
                              additionalMembersCount >= 2 && additionalMembersCount <= 11
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            Anggota: <strong>{additionalMembersCount}</strong> (Min 2, Maks 11)
                          </span>
                          <span className="text-[#64748B]">
                            Total Circle: <strong>{totalCircleHeadcount}</strong> (Maks 12)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                        <p className="text-xs text-[#475569]">
                          Tambahkan rekan kerja dalam satu departemen sebagai anggota Circle (minimal 2 anggota).
                        </p>
                        <button
                          type="button"
                          disabled={members.length >= 11}
                          onClick={() => setSearchTarget('member')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white px-3.5 py-1.5 text-xs font-semibold transition-colors shadow-xs disabled:bg-[#CBD5E1] disabled:cursor-not-allowed"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Tambah Anggota</span>
                        </button>
                      </div>

                      {members.length === 0 ? (
                        <div className={`text-center p-5 rounded-xl border border-dashed ${attemptedStage2Submit ? 'border-rose-300 bg-rose-50/30' : 'border-[#CBD5E1] bg-[#F8FAFC]'}`}>
                          <Users className="h-7 w-7 text-[#94A3B8] mx-auto mb-1.5" />
                          <p className="text-xs font-semibold text-[#0F172A]">Belum ada anggota yang ditambahkan</p>
                          <p className="text-[11px] text-[#64748B] mt-0.5 mb-2.5">
                            Dibutuhkan minimal 2 anggota tambahan untuk memenuhi syarat pendaftaran.
                          </p>
                          <button
                            type="button"
                            onClick={() => setSearchTarget('member')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#008FA8] hover:underline"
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
                              className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
                            >
                              <div className="flex items-start gap-3">
                                <span className="text-xs font-mono text-[#64748B] w-4 text-center mt-0.5">
                                  {idx + 1}.
                                </span>
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-[#0F172A]">{m.namaLengkap}</span>
                                    <span className="text-[11px] font-mono text-[#0F172A] bg-white border border-[#CBD5E1] px-1.5 py-0.5 rounded">
                                      NIP: {m.nip}
                                    </span>
                                    {m.levelJabatan && (
                                      <span className="text-[10px] font-semibold text-[#0369A1] bg-[#E0F2FE] px-1.5 py-0.5 rounded">
                                        Level: {m.levelJabatan}
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#64748B]">
                                    <span>Dept: {m.departemen}</span>
                                    <span className="text-[#CBD5E1]">·</span>
                                    <span className="text-[#008FA8] font-medium">{m.jabatan || 'Anggota'}</span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveMember(m.employeeId)}
                                className="rounded-lg p-1.5 text-[#94A3B8] hover:text-red-600 hover:bg-red-50 transition-colors"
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
                        <p className="mt-2 text-xs text-rose-600 font-medium flex items-center gap-1">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Dibutuhkan minimal 2 dan maksimal 11 anggota tambahan.</span>
                        </p>
                      )}
                    </div>

                    {/* 3. Facilitator & 4. Department Head */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Facilitator */}
                      <div className={`rounded-2xl border bg-white p-5 shadow-xs transition-colors ${attemptedStage2Submit && !facilitator ? 'border-rose-300 bg-rose-50/10' : 'border-[#E2E8F0]'}`}>
                        <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#F1F5F9]">
                          <div className="flex items-center gap-2">
                            <Compass className="h-4 w-4 text-[#008FA8]" />
                            <h2 className="text-sm font-bold text-[#0F172A]">
                              Facilitator <span className="text-red-500">*</span>
                            </h2>
                          </div>
                          <span className="text-[10px] text-[#64748B] bg-[#F1F5F9] px-2 py-0.5 rounded">
                            Advisory · Di Luar Anggota [0]
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] mb-3">
                          Memberikan bimbingan metodologi perbaikan. Disarankan minimal level Seksi (bersifat penasihat/advisory).
                        </p>

                        {facilitator ? (
                          <div className="p-3 rounded-xl border border-slate-300 bg-slate-50 flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[#0F172A]">{facilitator.namaLengkap}</p>
                              <p className="text-[11px] font-mono text-[#64748B]">NIP: {facilitator.nip}</p>
                              <p className="text-[11px] text-[#008FA8] font-medium">{facilitator.jabatan || 'Facilitator'}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSearchTarget('facilitator')}
                              className="text-xs font-semibold text-[#008FA8] hover:underline shrink-0"
                            >
                              Ganti
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSearchTarget('facilitator')}
                            className={`w-full text-center p-4 rounded-xl border border-dashed text-xs font-semibold text-[#008FA8] hover:bg-[#F0F9FF] transition-colors ${attemptedStage2Submit ? 'border-rose-300 bg-rose-50/30' : 'border-[#CBD5E1] bg-[#F8FAFC]'}`}
                          >
                            + Pilih Facilitator
                          </button>
                        )}
                        {attemptedStage2Submit && !facilitator && (
                          <p className="mt-2 text-xs text-rose-600 font-medium flex items-center gap-1">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Facilitator wajib dipilih.</span>
                          </p>
                        )}
                      </div>

                      {/* Department Head */}
                      <div className={`rounded-2xl border bg-white p-5 shadow-xs transition-colors ${attemptedStage2Submit && !deptHead ? 'border-rose-300 bg-rose-50/10' : 'border-[#E2E8F0]'}`}>
                        <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#F1F5F9]">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-[#008FA8]" />
                            <h2 className="text-sm font-bold text-[#0F172A]">
                              Department Head <span className="text-red-500">*</span>
                            </h2>
                          </div>
                          <span className="text-[10px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                            Dipilih Manual · Di Luar Anggota [0]
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] mb-3">
                          Kepala departemen yang berwenang memberikan otorisasi persetujuan Circle.
                        </p>

                        {deptHead ? (
                          <div className="p-3 rounded-xl border border-purple-200 bg-purple-50/40 flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[#0F172A]">{deptHead.namaLengkap}</p>
                              <p className="text-[11px] font-mono text-[#64748B]">NIP: {deptHead.nip}</p>
                              <p className="text-[11px] text-purple-700 font-medium">{deptHead.jabatan || 'Dept Head'}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSearchTarget('deptHead')}
                              className="text-xs font-semibold text-purple-700 hover:underline shrink-0"
                            >
                              Ganti
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSearchTarget('deptHead')}
                            className={`w-full text-center p-4 rounded-xl border border-dashed text-xs font-semibold text-purple-700 hover:bg-purple-50/50 transition-colors ${attemptedStage2Submit ? 'border-rose-300 bg-rose-50/30' : 'border-[#CBD5E1] bg-[#F8FAFC]'}`}
                          >
                            + Pilih Department Head
                          </button>
                        )}
                        {attemptedStage2Submit && !deptHead && (
                          <p className="mt-2 text-xs text-rose-600 font-medium flex items-center gap-1">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Department Head wajib dipilih.</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* 5. Kontak Resmi Circle */}
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs">
                      <div className="flex items-center gap-2 mb-3 pb-3 border-b border-[#F1F5F9]">
                        <Mail className="h-4 w-4 text-[#008FA8]" />
                        <h2 className="text-base font-bold text-[#0F172A] font-heading">
                          Informasi Kontak Circle
                        </h2>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="reg-contact-email" className="block text-xs font-semibold text-[#0F172A] mb-1">
                            Email Resmi Circle <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                            <input
                              id="reg-contact-email"
                              type="email"
                              required
                              value={contactEmail}
                              onChange={(e) => setContactEmail(e.target.value)}
                              placeholder="circle.lead@adr-group.com"
                              className={`w-full rounded-lg border bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] transition-colors focus:outline-hidden focus:ring-2 ${
                                attemptedStage2Submit && (!contactEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim()))
                                  ? 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
                                  : 'border-[#CBD5E1] focus:border-[#008FA8] focus:ring-[#008FA8]/20'
                              }`}
                            />
                          </div>
                          {attemptedStage2Submit && (!contactEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) ? (
                            <p className="mt-1 text-xs text-rose-600 font-medium flex items-center gap-1">
                              <AlertCircle className="h-3 w-3 shrink-0" />
                              <span>Email resmi Circle wajib diisi dengan alamat email yang valid.</span>
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-[#64748B]">Untuk notifikasi jadwal konvensi & evaluasi.</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="reg-contact-phone" className="block text-xs font-semibold text-[#0F172A] mb-1">
                            Nomor WhatsApp / Telepon <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
                            <input
                              id="reg-contact-phone"
                              type="tel"
                              required
                              value={contactPhone}
                              onChange={(e) => setContactPhone(e.target.value)}
                              placeholder="0812-3456-7890"
                              className={`w-full rounded-lg border bg-white py-2 pl-9 pr-3 text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] transition-colors focus:outline-hidden focus:ring-2 ${
                                attemptedStage2Submit && (!contactPhone.trim() || !/^[0-9+\-\s()]{8,20}$/.test(contactPhone.trim()))
                                  ? 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
                                  : 'border-[#CBD5E1] focus:border-[#008FA8] focus:ring-[#008FA8]/20'
                              }`}
                            />
                          </div>
                          {attemptedStage2Submit && (!contactPhone.trim() || !/^[0-9+\-\s()]{8,20}$/.test(contactPhone.trim())) ? (
                            <p className="mt-1 text-xs text-rose-600 font-medium flex items-center gap-1">
                              <AlertCircle className="h-3 w-3 shrink-0" />
                              <span>Nomor WhatsApp/Telepon Circle wajib diisi minimal 8 digit angka.</span>
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-[#64748B]">Nomor kontak PIC Circle (minimal 8 digit).</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Stage 2 Actions */}
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStage(1);
                          window.scrollTo({ top: 120, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569] py-2 px-3.5 text-xs font-semibold transition-colors"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Kembali ke Informasi Circle</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveDraft}
                          className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569] py-2 px-3 text-xs font-semibold transition-colors"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>Simpan Draft</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleProceedToStage3}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white py-2.5 px-5 text-xs sm:text-sm font-bold transition-colors shadow-xs"
                        >
                          <span>Lanjut ke Periksa Data</span>
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ========================================================
                    STAGE 3: PERIKSA DATA PENDAFTARAN & SUBMIT
                    ======================================================== */}
                {currentStage === 3 && (
                  <div className="space-y-6 animate-in fade-in duration-150">
                    <div className="rounded-2xl border-2 border-[#008FA8]/30 bg-[#F0F9FF]/30 p-5 sm:p-6 shadow-xs">
                      <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#BAE6FD]">
                        <div className="flex items-center gap-2">
                          <FileCheck2 className="h-5 w-5 text-[#008FA8]" />
                          <h2 className="text-base font-bold text-[#0C4A6E] font-heading">
                            Tahap 3 — Periksa Data Pendaftaran
                          </h2>
                        </div>
                        <span className="text-[11px] font-bold text-[#008FA8] bg-white border border-[#BAE6FD] px-2.5 py-0.5 rounded-full">
                          Pratinjau Final
                        </span>
                      </div>

                      <p className="text-xs text-[#475569] mb-4">
                        Periksa kelengkapan seluruh data sebelum mengirim pendaftaran. Anda dapat mengubah bagian terkait jika terdapat kesalahan.
                      </p>

                      <div className="space-y-3 text-xs">
                        {/* 1. Circle & Period */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#CBD5E1] flex items-center justify-between gap-3">
                          <div>
                            <span className="text-[#64748B]">Nama Circle & Periode:</span>
                            <p className="font-bold text-sm text-[#0F172A] mt-0.5">
                              {circleName.trim() || <span className="text-[#94A3B8] italic">Belum diisi</span>}
                            </p>
                            <p className="text-[11px] text-[#64748B] mt-0.5">
                              Periode: {effectivePeriod.periodName} ({effectivePeriod.status})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCurrentStage(1)}
                            className="text-xs font-semibold text-[#008FA8] hover:underline inline-flex items-center gap-1 shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                        </div>

                        {/* 2. Organization */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#CBD5E1] flex items-center justify-between gap-3">
                          <div>
                            <span className="text-[#64748B]">Hierarki Organisasi:</span>
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap font-semibold text-[#0F172A]">
                              <span className="bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded">
                                Div: {selectedDivisi || '-'}
                              </span>
                              <span>→</span>
                              <span className="bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded">
                                Sub Div: {selectedSubDivisi || '-'}
                              </span>
                              <span>→</span>
                              <span className="bg-[#F0F9FF] border border-[#BAE6FD] text-[#008FA8] px-2 py-0.5 rounded">
                                Dept: {selectedDepartemen || '-'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCurrentStage(1)}
                            className="text-xs font-semibold text-[#008FA8] hover:underline inline-flex items-center gap-1 shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                        </div>

                        {/* 3. Leadership & Authorities */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {/* Leader */}
                          <div className="p-3 rounded-xl bg-white border border-[#CBD5E1]">
                            <div className="flex items-center justify-between">
                              <span className="text-[#64748B]">Circle Leader:</span>
                              <button
                                type="button"
                                onClick={() => setCurrentStage(2)}
                                className="text-[11px] text-[#008FA8] hover:underline"
                              >
                                Ubah
                              </button>
                            </div>
                            {leader ? (
                              <div className="mt-1">
                                <p className="font-bold text-[#0F172A]">{leader.namaLengkap}</p>
                                <p className="font-mono text-[11px] text-[#64748B]">NIP: {leader.nip}</p>
                                <p className="text-[11px] text-[#008FA8]">{leader.jabatan || 'Leader'}</p>
                              </div>
                            ) : (
                              <p className="text-red-500 italic mt-1">Belum dipilih</p>
                            )}
                          </div>

                          {/* Facilitator */}
                          <div className="p-3 rounded-xl bg-white border border-[#CBD5E1]">
                            <div className="flex items-center justify-between">
                              <span className="text-[#64748B]">Facilitator:</span>
                              <button
                                type="button"
                                onClick={() => setCurrentStage(2)}
                                className="text-[11px] text-[#008FA8] hover:underline"
                              >
                                Ubah
                              </button>
                            </div>
                            {facilitator ? (
                              <div className="mt-1">
                                <p className="font-bold text-[#0F172A]">{facilitator.namaLengkap}</p>
                                <p className="font-mono text-[11px] text-[#64748B]">NIP: {facilitator.nip}</p>
                                <p className="text-[11px] text-[#008FA8]">{facilitator.jabatan || 'Facilitator'}</p>
                              </div>
                            ) : (
                              <p className="text-red-500 italic mt-1">Belum dipilih</p>
                            )}
                          </div>

                          {/* Dept Head */}
                          <div className="p-3 rounded-xl bg-white border border-[#CBD5E1]">
                            <div className="flex items-center justify-between">
                              <span className="text-[#64748B]">Department Head:</span>
                              <button
                                type="button"
                                onClick={() => setCurrentStage(2)}
                                className="text-[11px] text-[#008FA8] hover:underline"
                              >
                                Ubah
                              </button>
                            </div>
                            {deptHead ? (
                              <div className="mt-1">
                                <p className="font-bold text-[#0F172A]">{deptHead.namaLengkap}</p>
                                <p className="font-mono text-[11px] text-[#64748B]">NIP: {deptHead.nip}</p>
                                <p className="text-[11px] text-purple-700">{deptHead.jabatan || 'Dept Head'}</p>
                              </div>
                            ) : (
                              <p className="text-red-500 italic mt-1">Belum dipilih</p>
                            )}
                          </div>
                        </div>

                        {/* 4. Members & Total Headcount */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#CBD5E1]">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-[#64748B]">
                              Anggota Circle ({members.length} orang) · Total Anggota Circle: <strong>{totalCircleHeadcount}</strong> (1 Leader + {members.length} Anggota)
                            </span>
                            <button
                              type="button"
                              onClick={() => setCurrentStage(2)}
                              className="text-xs font-semibold text-[#008FA8] hover:underline inline-flex items-center gap-1 shrink-0"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Ubah</span>
                            </button>
                          </div>

                          {members.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {members.map((m, i) => (
                                <span
                                  key={m.employeeId}
                                  className="inline-flex items-center gap-1 bg-[#F8FAFC] border border-[#CBD5E1] px-2 py-0.5 rounded text-[11px]"
                                >
                                  <strong>{i + 1}. {m.namaLengkap}</strong>
                                  <span className="font-mono text-[10px] text-[#64748B]">({m.nip})</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-red-500 italic">Belum ada anggota yang dipilih</p>
                          )}
                        </div>

                        {/* 5. Contact Info */}
                        <div className="p-3.5 rounded-xl bg-white border border-[#CBD5E1] flex items-center justify-between gap-3">
                          <div>
                            <span className="text-[#64748B]">Kontak Circle:</span>
                            <p className="font-medium text-[#0F172A] mt-0.5">
                              Email: <strong>{contactEmail || '-'}</strong> · Telp/WA: <strong>{contactPhone || '-'}</strong>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCurrentStage(2)}
                            className="text-xs font-semibold text-[#008FA8] hover:underline inline-flex items-center gap-1 shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                        </div>
                      </div>

                      {/* Prototype Disclaimer */}
                      <div className="mt-4 rounded-xl bg-white border border-[#BAE6FD] p-3 text-xs text-[#0369A1] flex items-start gap-2">
                        <Info className="h-4 w-4 text-[#008FA8] shrink-0 mt-0.5" />
                        <span>
                          <strong>Keterangan Prototipe:</strong> Pendaftaran ini berjalan pada mode demonstrasi menggunakan data contoh karyawan dan organisasi.
                        </span>
                      </div>
                    </div>

                    {/* Final Submission Buttons */}
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3 w-full sm:w-auto">
                        <button
                          type="submit"
                          disabled={isSubmitting || effectivePeriod.status !== 'OPEN'}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white py-2.5 px-6 text-sm font-bold transition-colors shadow-xs disabled:bg-[#CBD5E1] disabled:cursor-not-allowed"
                        >
                          {isSubmitting ? (
                            <>
                              <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin"></span>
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
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569] py-2.5 px-4 text-sm font-semibold transition-colors"
                        >
                          <Save className="h-4 w-4" />
                          <span>Simpan Draft</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStage(2);
                          window.scrollTo({ top: 120, behavior: 'smooth' });
                        }}
                        className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Kembali ke Susunan Personel</span>
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </>
          )}

          {/* Prototype Simulator Footnote (Unobtrusive) */}
          <div className="mt-12 pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#94A3B8] flex-wrap gap-2">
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

      {/* Employee Search Modal Dialog with Department Filter & Role Guidance */}
      <EmployeeSearchModal
        isOpen={searchTarget !== null}
        title={
          searchTarget === 'leader'
            ? 'Pilih Circle Leader'
            : searchTarget === 'facilitator'
            ? 'Pilih Facilitator'
            : searchTarget === 'deptHead'
            ? 'Pilih Department Head'
            : 'Tambah Anggota Circle'
        }
        subtitle={
          searchTarget === 'leader'
            ? 'Pilih karyawan yang memimpin Circle (disarankan level Sub Seksi).'
            : searchTarget === 'facilitator'
            ? 'Pilih pembimbing metodologi (disarankan minimal level Seksi).'
            : searchTarget === 'deptHead'
            ? 'Pilih kepala departemen yang berwenang memberikan persetujuan circle.'
            : 'Pilih rekan kerja aktif untuk ditambahkan ke dalam tim Circle.'
        }
        departmentFilter={selectedDepartemen}
        roleTarget={searchTarget || undefined}
        assignedEmployees={assignedEmployees}
        onSelect={handleSelectEmployee}
        onClose={() => setSearchTarget(null)}
      />
    </div>
  );
};
