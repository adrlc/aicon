import React, { useState, useEffect } from 'react';
import {
  Building2,
  User,
  Users,
  Layers,
  Edit3,
  Trash2,
  Lock,
  AlertCircle,
  Check,
  Info,
  Calendar,
  FileText,
  ChevronDown,
  Search,
  X
} from 'lucide-react';
import { CircleParticipation, Employee, OrganizationStructure } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import { MASTER_ORGANIZATION, CircleRoleTarget } from '../../services/circleService';
import { gasGetOrganization, isGasBackendConfigured } from '../../services/gasApi';
import { EmployeeSearchModal } from './EmployeeSearchModal';

interface CircleProfileTabProps {
  participation: CircleParticipation;
  leaderEmployee?: Employee;
  facilitatorEmployee?: Employee;
  deptHeadEmployee?: Employee;
  mockConfig: WorkspaceMockConfig;
  onRefreshData?: () => void;
  onUpdateProfile?: (updated: {
    circleNameSnapshot: string;
    divisi: string;
    subDivisi: string;
    departemen: string;
    leaderEmployee?: Employee;
    facilitatorEmployee?: Employee;
    deptHeadEmployee?: Employee;
  }) => void;
  onShowNotice: (msg: string) => void;
}

export const CircleProfileTab: React.FC<CircleProfileTabProps> = ({
  participation,
  leaderEmployee,
  facilitatorEmployee,
  deptHeadEmployee,
  mockConfig,
  onUpdateProfile,
  onShowNotice
}) => {
  const isLocked = !mockConfig.circleDataEditableUntilFinalSubmission;
  const canDeleteDraft = mockConfig.registrationStatus === 'DRAFT' && !isLocked;

  const [isEditing, setIsEditing] = useState(false);
  const [editCircleName, setEditCircleName] = useState(participation.circleNameSnapshot);
  const [editDivisi, setEditDivisi] = useState(participation.divisi);
  const [editSubDivisi, setEditSubDivisi] = useState(participation.subDivisi);
  const [editDepartemen, setEditDepartemen] = useState(participation.departemen);
  const [editLeader, setEditLeader] = useState<Employee | undefined>(leaderEmployee);
  const [editFacilitator, setEditFacilitator] = useState<Employee | undefined>(facilitatorEmployee);
  const [editDeptHead, setEditDeptHead] = useState<Employee | undefined>(deptHeadEmployee);
  const [govSearchTarget, setGovSearchTarget] = useState<'leader' | 'facilitator' | 'deptHead' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Mobile accordion sections
  const [openOrgMobile, setOpenOrgMobile] = useState(true);
  const [openGovMobile, setOpenGovMobile] = useState(true);

  useEffect(() => {
    setEditCircleName(participation.circleNameSnapshot);
    setEditDivisi(participation.divisi);
    setEditSubDivisi(participation.subDivisi);
    setEditDepartemen(participation.departemen);
    setEditLeader(leaderEmployee);
    setEditFacilitator(facilitatorEmployee);
    setEditDeptHead(deptHeadEmployee);
    setValidationError(null);
  }, [
    participation.circleNameSnapshot,
    participation.divisi,
    participation.subDivisi,
    participation.departemen,
    leaderEmployee,
    facilitatorEmployee,
    deptHeadEmployee
  ]);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [organizationList, setOrganizationList] = useState<OrganizationStructure[]>(MASTER_ORGANIZATION);

  useEffect(() => {
    if (!isGasBackendConfigured()) return;
    let cancelled = false;
    void gasGetOrganization().then(res => {
      if (!cancelled && res.ok && res.data?.organization && res.data.organization.length > 0) {
        setOrganizationList(res.data.organization);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentDivObj = organizationList.find(d => d.divisi === editDivisi);
  const subDivOptions = currentDivObj ? currentDivObj.subDivisiList : [];
  const currentSubDivObj = subDivOptions.find(s => s.subDivisi === editSubDivisi);
  const deptOptions = currentSubDivObj ? currentSubDivObj.departemenList : [];

  const handleDivisiChange = (newDiv: string) => {
    setEditDivisi(newDiv);
    setEditSubDivisi('');
    setEditDepartemen('');
    setValidationError(null);
  };

  const handleSubDivisiChange = (newSub: string) => {
    setEditSubDivisi(newSub);
    setEditDepartemen('');
    setValidationError(null);
  };

  const handleCancelEdit = () => {
    setEditCircleName(participation.circleNameSnapshot);
    setEditDivisi(participation.divisi);
    setEditSubDivisi(participation.subDivisi);
    setEditDepartemen(participation.departemen);
    setEditLeader(leaderEmployee);
    setEditFacilitator(facilitatorEmployee);
    setEditDeptHead(deptHeadEmployee);
    setGovSearchTarget(null);
    setValidationError(null);
    setIsEditing(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedName = editCircleName.trim();
    if (!trimmedName) {
      setValidationError('Nama Circle wajib diisi.');
      return;
    }
    if (!editDivisi) {
      setValidationError('Divisi wajib dipilih.');
      return;
    }
    if (!editSubDivisi) {
      setValidationError('Sub Divisi wajib dipilih.');
      return;
    }
    if (!editDepartemen) {
      setValidationError('Departemen wajib dipilih.');
      return;
    }

    if (onUpdateProfile) {
      onUpdateProfile({
        circleNameSnapshot: trimmedName,
        divisi: editDivisi,
        subDivisi: editSubDivisi,
        departemen: editDepartemen,
        leaderEmployee: editLeader,
        facilitatorEmployee: editFacilitator,
        deptHeadEmployee: editDeptHead
      });
    }
    setIsEditing(false);
    onShowNotice(
      isGasBackendConfigured()
        ? 'Perubahan Profil & Tata Kelola Circle berhasil disimpan ke Google Sheets.'
        : 'Perubahan profil diperbarui dalam sesi lokal.'
    );
  };

  const handleSelectGovEmployee = (emp: Employee) => {
    if (!govSearchTarget) return;
    setValidationError(null);
    if (govSearchTarget === 'leader') {
      setEditLeader(emp);
    } else if (govSearchTarget === 'facilitator') {
      setEditFacilitator(emp);
    } else if (govSearchTarget === 'deptHead') {
      setEditDeptHead(emp);
    }
    setGovSearchTarget(null);
  };

  const assignedMap = React.useMemo(() => {
    const map: Record<string, { roleKey: CircleRoleTarget; roleLabel: string }> = {};
    if (editLeader) map[editLeader.employeeId] = { roleKey: 'leader', roleLabel: 'Circle Leader' };
    if (editFacilitator) map[editFacilitator.employeeId] = { roleKey: 'facilitator', roleLabel: 'Facilitator' };
    if (editDeptHead) map[editDeptHead.employeeId] = { roleKey: 'deptHead', roleLabel: 'Department Head' };
    return map;
  }, [editLeader, editFacilitator, editDeptHead]);

  const handleConfirmDelete = () => {
    setIsDeleteModalOpen(false);
    onShowNotice(
      'Penghapusan draft disimulasikan dalam sesi memori saat ini. Tidak ada rekaman permanen yang dihapus.'
    );
  };

  const isComplete = Boolean(
    participation.circleNameSnapshot &&
      participation.divisi &&
      participation.subDivisi &&
      participation.departemen
  );

  return (
    <div className="space-y-5 text-[#211333]">
      {/* Main Unified Profile & Governance Card */}
      <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-7">
        {/* Card Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#EFEBF5]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-bold text-[#211333] font-heading truncate">
                Circle Profile & Governance
              </h2>
              <p className="mt-0.5 text-xs text-[#746A80]">
                Informasi profil Circle, data kepemimpinan, dan tata kelola organisasi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2E8FC] text-[#541A83] px-3.5 py-1.5 text-xs font-bold">
              <span>{isComplete ? 'Status SUDAH LENGKAP' : `Status: ${mockConfig.registrationStatus}`}</span>
              {isComplete && <Check className="h-3.5 w-3.5" />}
            </span>

            {!isLocked ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => (isEditing ? handleCancelEdit() : setIsEditing(true))}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#7626A8] hover:bg-[#541A83] text-white text-xs font-semibold py-2 px-4 transition-colors"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{isEditing ? 'Batal Edit' : 'Edit Profile'}</span>
                </button>
                {canDeleteDraft && (
                  <button
                    type="button"
                    onClick={() => setIsDeleteModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C6CB] bg-[#FDECEF] hover:bg-[#FBD8DE] text-[#DC4C5A] text-xs font-semibold py-2 px-3.5 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Hapus Draft</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8F5FC] border border-[#E8E0EF] text-xs font-semibold text-[#746A80]">
                <Lock className="h-3.5 w-3.5 text-[#7626A8]" />
                <span>Terkunci (Final)</span>
              </div>
            )}
          </div>
        </div>

        {/* Governance / Final Level Notice */}
        {isLocked ? (
          <div className="mt-4 rounded-xl bg-[#F8F2FD] border border-[#E8E0EF] p-3.5 flex items-start gap-2.5 text-xs text-[#541A83]">
            <Lock className="h-4 w-4 text-[#7626A8] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Kebijakan Final Submission:</strong> Pengumpulan akhir Risalah telah selesai. Perubahan profil dan anggota kini dikunci.
            </p>
          </div>
        ) : (
          <div className="mt-4 rounded-xl bg-[#FEF9E7] border border-[#FDE68A] p-3.5 flex items-start gap-2.5 text-xs text-[#78350F]">
            <Info className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Catatan Level Final:</strong> Data pada Circle Profile akan digunakan sebagai referensi final evaluasi dan sertifikasi. Pastikan seluruh informasi sudah sesuai.
            </p>
          </div>
        )}

        {/* Inline Edit Form (Pre-Submission) */}
        {isEditing && !isLocked && (
          <form onSubmit={handleSaveEdit} className="mt-5 p-5 rounded-xl bg-[#F8F2FD] border border-[#D5BBEF] space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#E8E0EF]">
              <span className="text-xs font-bold text-[#541A83]">Edit Informasi Organisasi Circle</span>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-[#7626A8] hover:text-[#541A83] text-xs font-semibold"
              >
                Batal
              </button>
            </div>

            <div>
              <label htmlFor="edit-name" className="block text-xs font-bold text-[#211333] mb-1.5">
                Nama Circle
              </label>
              <input
                id="edit-name"
                type="text"
                required
                value={editCircleName}
                onChange={(e) => setEditCircleName(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCE6] bg-white py-2.5 px-3.5 text-sm text-[#211333] focus:border-[#7626A8] focus:outline-none focus:ring-2 focus:ring-[#A34BE0]/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="edit-div" className="block text-xs font-bold text-[#211333] mb-1.5">
                  Divisi
                </label>
                <select
                  id="edit-div"
                  value={editDivisi}
                  onChange={(e) => handleDivisiChange(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCE6] bg-white py-2.5 px-3 text-xs sm:text-sm text-[#211333] focus:border-[#7626A8] focus:outline-none"
                >
                  {organizationList.map(o => (
                    <option key={o.divisi} value={o.divisi}>{o.divisi}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-subdiv" className="block text-xs font-bold text-[#211333] mb-1.5">
                  Sub Divisi
                </label>
                <select
                  id="edit-subdiv"
                  value={editSubDivisi}
                  onChange={(e) => handleSubDivisiChange(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCE6] bg-white py-2.5 px-3 text-xs sm:text-sm text-[#211333] focus:border-[#7626A8] focus:outline-none"
                >
                  {subDivOptions.map(s => (
                    <option key={s.subDivisi} value={s.subDivisi}>{s.subDivisi}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-dept" className="block text-xs font-bold text-[#211333] mb-1.5">
                  Departemen
                </label>
                <select
                  id="edit-dept"
                  value={editDepartemen}
                  onChange={(e) => setEditDepartemen(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCE6] bg-white py-2.5 px-3 text-xs sm:text-sm text-[#211333] focus:border-[#7626A8] focus:outline-none"
                >
                  {deptOptions.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Edit Data Tata Kelola & Kepemimpinan */}
            <div className="pt-2 border-t border-[#E8E0EF] space-y-2.5">
              <div className="text-xs font-bold text-[#541A83]">
                Edit Tata Kelola &amp; Kepemimpinan
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Circle Leader */}
                <div className="rounded-xl border border-[#D8CCE6] bg-white p-3 flex flex-col justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-[#7626A8] block">
                      Circle Leader
                    </span>
                    <span className="text-xs font-bold text-[#211333] block truncate mt-0.5 uppercase">
                      {editLeader?.namaLengkap || 'Belum ditetapkan'}
                    </span>
                    <span className="text-[10.5px] font-mono text-[#746A80] block">
                      NIP: {editLeader?.nip || '-'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGovSearchTarget('leader')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F2E8FC] hover:bg-[#E7D3FA] text-[#541A83] px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                  >
                    <Search className="h-3 w-3" />
                    <span>Ganti Leader</span>
                  </button>
                </div>

                {/* Facilitator */}
                <div className="rounded-xl border border-[#D8CCE6] bg-white p-3 flex flex-col justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-[#7626A8] block">
                      Facilitator
                    </span>
                    <span className="text-xs font-bold text-[#211333] block truncate mt-0.5 uppercase">
                      {editFacilitator?.namaLengkap || 'Belum ditetapkan'}
                    </span>
                    <span className="text-[10.5px] font-mono text-[#746A80] block">
                      NIP: {editFacilitator?.nip || '-'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGovSearchTarget('facilitator')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F2E8FC] hover:bg-[#E7D3FA] text-[#541A83] px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                  >
                    <Search className="h-3 w-3" />
                    <span>Ganti Facilitator</span>
                  </button>
                </div>

                {/* Department Head */}
                <div className="rounded-xl border border-[#D8CCE6] bg-white p-3 flex flex-col justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-[#7626A8] block">
                      Department Head
                    </span>
                    <span className="text-xs font-bold text-[#211333] block truncate mt-0.5 uppercase">
                      {editDeptHead?.namaLengkap || 'Belum ditetapkan'}
                    </span>
                    <span className="text-[10.5px] font-mono text-[#746A80] block">
                      NIP: {editDeptHead?.nip || '-'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGovSearchTarget('deptHead')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F2E8FC] hover:bg-[#E7D3FA] text-[#541A83] px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                  >
                    <Search className="h-3 w-3" />
                    <span>Ganti Dept Head</span>
                  </button>
                </div>
              </div>
            </div>

            {validationError && (
              <div className="p-3 rounded-xl bg-[#FDECEF] border border-[#F5C6CB] text-xs text-[#DC4C5A] flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-4 py-2 text-xs font-semibold text-[#541A83] bg-white border border-[#D8CCE6] hover:bg-[#F8F5FC] rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-[#6A1B9A] hover:bg-[#541A83] text-white rounded-xl transition-colors"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        )}

        {/* 2-Column Content Grid (Desktop) / Collapsible Cards (Mobile) */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Column 1: DATA ORGANISASI CIRCLE */}
          <div>
            <button
              type="button"
              onClick={() => setOpenOrgMobile(!openOrgMobile)}
              className="w-full flex items-center justify-between lg:cursor-default mb-3"
            >
              <h3 className="text-xs font-bold text-[#7626A8] uppercase tracking-wider">
                DATA ORGANISASI CIRCLE
              </h3>
              <ChevronDown
                className={`h-4 w-4 text-[#7626A8] lg:hidden transition-transform ${openOrgMobile ? 'rotate-180' : ''}`}
              />
            </button>

            <div className={`${openOrgMobile ? 'block' : 'hidden lg:block'} space-y-2.5`}>
              <div className="p-3.5 rounded-xl bg-[#FCFAFE] border border-[#E8E0EF] flex items-center gap-3.5">
                <div className="h-9 w-9 rounded-lg bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
                  <Users className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[#746A80] block">Nama Circle</span>
                  <span className="font-bold text-[#211333] text-sm block truncate">
                    {isEditing ? editCircleName : participation.circleNameSnapshot}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FCFAFE] border border-[#E8E0EF] flex items-center gap-3.5">
                <div className="h-9 w-9 rounded-lg bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[#746A80] block">Divisi</span>
                  <span className="font-bold text-[#211333] text-sm block truncate">
                    {isEditing ? editDivisi : participation.divisi}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FCFAFE] border border-[#E8E0EF] flex items-center gap-3.5">
                <div className="h-9 w-9 rounded-lg bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
                  <Layers className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[#746A80] block">Sub Divisi</span>
                  <span className="font-bold text-[#211333] text-sm block truncate">
                    {isEditing ? editSubDivisi : participation.subDivisi}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FCFAFE] border border-[#E8E0EF] flex items-center gap-3.5">
                <div className="h-9 w-9 rounded-lg bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[#746A80] block">Departemen</span>
                  <span className="font-bold text-[#211333] text-sm block truncate">
                    {isEditing ? editDepartemen : participation.departemen}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FCFAFE] border border-[#E8E0EF] flex items-center gap-3.5">
                <div className="h-9 w-9 rounded-lg bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
                  <Calendar className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] text-[#746A80] block">Periode / Siklus Circle</span>
                  <span className="font-bold text-[#7626A8] text-sm block truncate">
                    {mockConfig.activeCycle}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: DATA TATA KELOLA & KEPEMIMPINAN */}
          <div>
            <button
              type="button"
              onClick={() => setOpenGovMobile(!openGovMobile)}
              className="w-full flex items-center justify-between lg:cursor-default mb-3"
            >
              <h3 className="text-xs font-bold text-[#7626A8] uppercase tracking-wider">
                DATA TATA KELOLA & KEPEMIMPINAN
              </h3>
              <ChevronDown
                className={`h-4 w-4 text-[#7626A8] lg:hidden transition-transform ${openGovMobile ? 'rotate-180' : ''}`}
              />
            </button>

            <div className={`${openGovMobile ? 'block' : 'hidden lg:block'} space-y-3`}>
              {/* Circle Leader */}
              <div className="p-4 rounded-xl border border-[#E8E0EF] bg-white flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0 mt-0.5">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="inline-block rounded-full bg-[#F2E8FC] text-[#541A83] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide mb-1.5">
                    CIRCLE LEADER (KOORDINATOR CIRCLE)
                  </span>
                  <div className="text-sm font-bold text-[#211333] uppercase truncate">
                    {leaderEmployee?.namaLengkap || 'Belum ditetapkan'}
                  </div>
                  <div className="text-xs text-[#746A80] font-mono mt-0.5">
                    NIP: {leaderEmployee?.nip || '-'}
                  </div>
                  <div className="text-xs text-[#211333] mt-0.5 uppercase">
                    Jabatan: {leaderEmployee?.jabatan || 'Circle Leader'}
                  </div>
                </div>
              </div>

              {/* Facilitator */}
              <div className="p-4 rounded-xl border border-[#E8E0EF] bg-white flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0 mt-0.5">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="inline-block rounded-full bg-[#F2E8FC] text-[#541A83] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide mb-1.5">
                    FACILITATOR (PEMBIMBING)
                  </span>
                  <div className="text-sm font-bold text-[#211333] uppercase truncate">
                    {facilitatorEmployee?.namaLengkap || 'Belum ditetapkan'}
                  </div>
                  <div className="text-xs text-[#746A80] font-mono mt-0.5">
                    NIP: {facilitatorEmployee?.nip || '-'}
                  </div>
                  <div className="text-xs text-[#211333] mt-0.5 uppercase">
                    Jabatan: {facilitatorEmployee?.jabatan || 'Facilitator'}
                  </div>
                </div>
              </div>

              {/* Department Head */}
              <div className="p-4 rounded-xl border border-[#E8E0EF] bg-white flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0 mt-0.5">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="inline-block rounded-full bg-[#F2E8FC] text-[#541A83] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide mb-1.5">
                    DEPARTMENT HEAD (SPONSOR)
                  </span>
                  <div className="text-sm font-bold text-[#211333] uppercase truncate">
                    {deptHeadEmployee?.namaLengkap || mockConfig.departmentHead.namaLengkap}
                  </div>
                  <div className="text-xs text-[#746A80] font-mono mt-0.5">
                    NIP: {deptHeadEmployee?.nip || mockConfig.departmentHead.nip}
                  </div>
                  <div className="text-xs text-[#211333] mt-0.5 uppercase">
                    Jabatan: {deptHeadEmployee?.jabatan || mockConfig.departmentHead.jabatan}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Employee Search Modal for Governance Roles */}
      <EmployeeSearchModal
        isOpen={govSearchTarget !== null}
        onClose={() => setGovSearchTarget(null)}
        onSelect={handleSelectGovEmployee}
        title={
          govSearchTarget === 'leader'
            ? 'Pilih Circle Leader'
            : govSearchTarget === 'facilitator'
            ? 'Pilih Facilitator'
            : 'Pilih Department Head'
        }
        subtitle={`Cari karyawan dari departemen ${editDepartemen || participation.departemen}`}
        departmentFilter={editDepartemen || participation.departemen}
        roleTarget={govSearchTarget || 'leader'}
        assignedEmployees={assignedMap}
      />

      {/* Delete Draft Confirmation Modal */}
      {isDeleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#211333]/55"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E8E0EF] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between pb-3 border-b border-[#EFEBF5]">
              <div className="flex items-center gap-2 text-[#DC4C5A] font-bold text-base">
                <AlertCircle className="h-5 w-5" />
                <span>Konfirmasi Hapus Draft</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="text-[#746A80] hover:text-[#211333]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-xs sm:text-sm text-[#746A80] leading-relaxed">
              Apakah Anda yakin ingin menghapus draft pendaftaran untuk <strong className="text-[#211333]">{participation.circleNameSnapshot}</strong>?
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#541A83] border border-[#D8CCE6] hover:bg-[#F8F5FC] rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC4C5A] hover:bg-[#C13947] rounded-xl"
              >
                Hapus Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CircleProfileTab;
