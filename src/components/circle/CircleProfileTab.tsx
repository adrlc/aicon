import React, { useState, useEffect } from 'react';
import {
  Building2,
  User,
  Compass,
  Award,
  Shield,
  Edit3,
  Trash2,
  Lock,
  AlertCircle,
  CheckCircle2,
  Info,
  Calendar,
  X
} from 'lucide-react';
import { CircleParticipation, Employee } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import { MASTER_ORGANIZATION, circleService } from '../../services/circleService';
import { gasGetOrganization, isGasBackendConfigured } from '../../services/gasApi';
import { OrganizationStructure } from '../../types/circle';

interface CircleProfileTabProps {
  participation: CircleParticipation;
  leaderEmployee?: Employee;
  facilitatorEmployee?: Employee;
  mockConfig: WorkspaceMockConfig;
  onRefreshData?: () => void;
  onUpdateProfile?: (updated: {
    circleNameSnapshot: string;
    divisi: string;
    subDivisi: string;
    departemen: string;
  }) => void;
  onShowNotice: (msg: string) => void;
}

export const CircleProfileTab: React.FC<CircleProfileTabProps> = ({
  participation,
  leaderEmployee,
  facilitatorEmployee,
  mockConfig,
  onRefreshData,
  onUpdateProfile,
  onShowNotice
}) => {
  const isLocked = !mockConfig.circleDataEditableUntilFinalSubmission;
  const canDeleteDraft = mockConfig.registrationStatus === 'DRAFT' && !isLocked;

  // In-memory editable fields for pre-submission prototype demo
  const [isEditing, setIsEditing] = useState(false);
  const [editCircleName, setEditCircleName] = useState(participation.circleNameSnapshot);
  const [editDivisi, setEditDivisi] = useState(participation.divisi);
  const [editSubDivisi, setEditSubDivisi] = useState(participation.subDivisi);
  const [editDepartemen, setEditDepartemen] = useState(participation.departemen);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Synchronize local edit buffers when participation changes
  useEffect(() => {
    setEditCircleName(participation.circleNameSnapshot);
    setEditDivisi(participation.divisi);
    setEditSubDivisi(participation.subDivisi);
    setEditDepartemen(participation.departemen);
    setValidationError(null);
  }, [participation.circleNameSnapshot, participation.divisi, participation.subDivisi, participation.departemen]);

  // Delete Draft Confirmation Modal State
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

  // Derived sub-division & department options from live Personal Profile (or MASTER_ORGANIZATION fallback)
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
        departemen: editDepartemen
      });
    }
    setIsEditing(false);
    onShowNotice('Perubahan diperbarui dalam sesi demo; belum tersimpan permanen.');
  };

  const handleConfirmDelete = () => {
    setIsDeleteModalOpen(false);
    onShowNotice(
      'Simulasi Demo: Penghapusan draft disimulasikan dalam sesi memori saat ini. Tidak ada rekaman permanen yang dihapus.'
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Profile Status & Governance Mode */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F1F5F9] pb-5">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#008FA8]" />
              <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] font-heading">
                Circle Profile & Governance
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Organizational hierarchy, designated leadership, and convention registration credentials.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
              mockConfig.registrationStatus === 'APPROVED' || mockConfig.registrationStatus === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : mockConfig.registrationStatus === 'SUBMITTED'
                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}>
              Status: {mockConfig.registrationStatus}
            </span>

            {/* Editable action when in DRAFT state */}
            {!isLocked ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => (isEditing ? handleCancelEdit() : setIsEditing(true))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white text-xs font-semibold py-2 px-3.5 transition-colors shadow-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{isEditing ? 'Cancel Edit' : 'Edit Profile'}</span>
                </button>
                {canDeleteDraft && (
                  <button
                    type="button"
                    onClick={() => setIsDeleteModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold py-2 px-3 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Delete Draft</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-medium text-[#64748B]">
                <Lock className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Locked (Final Submission Completed)</span>
              </div>
            )}
          </div>
        </div>

        {/* Post-Submission Governance Notice (PRD-QCC-CW-01 Section 5) */}
        {isLocked ? (
          <div className="mt-4 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3.5 flex items-start gap-2.5 text-xs text-[#475569]">
            <Lock className="h-4 w-4 text-[#008FA8] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-semibold text-[#0F172A]">Final Submission Policy:</strong> The final Risalah submission has been completed. Circle profile and roster changes are now locked in this prototype. Any post-final change must be handled through the Committee process defined for the production system.
            </p>
          </div>
        ) : (
          <div className="mt-4 rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
            <Info className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-semibold">Editable Until Final Submission:</strong> You may update Circle profile information while the final Risalah submission has not been completed. Permanent deletion of the registration is available only before the first submission.
            </p>
          </div>
        )}

        {/* Inline Edit Form (Demonstrated in Pre-Submission mode) */}
        {isEditing && !isLocked && (
          <form onSubmit={handleSaveEdit} className="mt-6 p-5 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#BAE6FD]">
              <span className="text-xs font-bold text-[#0C4A6E]">Edit Circle Information (Prototype Only)</span>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-[#0369A1] hover:text-[#0C4A6E] text-xs font-semibold"
              >
                Cancel
              </button>
            </div>

            <div>
              <label htmlFor="edit-name" className="block text-xs font-semibold text-[#0F172A] mb-1">
                Circle Name
              </label>
              <input
                id="edit-name"
                type="text"
                required
                value={editCircleName}
                onChange={(e) => setEditCircleName(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 px-3 text-sm text-[#0F172A] focus:border-[#008FA8] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="edit-div" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Division
                </label>
                <select
                  id="edit-div"
                  value={editDivisi}
                  onChange={(e) => handleDivisiChange(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 px-3 text-xs text-[#0F172A]"
                >
                  {organizationList.map(o => (
                    <option key={o.divisi} value={o.divisi}>{o.divisi}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-subdiv" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Sub Division
                </label>
                <select
                  id="edit-subdiv"
                  value={editSubDivisi}
                  onChange={(e) => handleSubDivisiChange(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 px-3 text-xs text-[#0F172A]"
                >
                  {subDivOptions.map(s => (
                    <option key={s.subDivisi} value={s.subDivisi}>{s.subDivisi}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-dept" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Department
                </label>
                <select
                  id="edit-dept"
                  value={editDepartemen}
                  onChange={(e) => setEditDepartemen(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 px-3 text-xs text-[#0F172A]"
                >
                  {deptOptions.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            {validationError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{validationError}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-3.5 py-1.5 text-xs font-semibold text-[#475569] hover:bg-white rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold bg-[#008FA8] text-white rounded-lg hover:bg-[#007D93] shadow-xs"
              >
                Apply Prototype Changes
              </button>
            </div>
          </form>
        )}

        {/* Profile Details Grid */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Column 1: Circle & Organizational Structure */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-[#64748B] uppercase tracking-wider">
              Organizational Assignment
            </h3>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-[#64748B] block">Circle Name</span>
                <span className="font-bold text-[#0F172A] text-sm block mt-0.5">
                  {isEditing ? editCircleName : participation.circleNameSnapshot}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-[#64748B] block">Division</span>
                <span className="font-semibold text-[#0F172A] block mt-0.5">
                  {isEditing ? editDivisi : participation.divisi}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-[#64748B] block">Sub Division</span>
                <span className="font-semibold text-[#0F172A] block mt-0.5">
                  {isEditing ? editSubDivisi : participation.subDivisi}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-[#64748B] block">Department</span>
                <span className="font-semibold text-[#0F172A] block mt-0.5">
                  {isEditing ? editDepartemen : participation.departemen}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                <div>
                  <span className="text-[#64748B] block">Active QCC Period</span>
                  <span className="font-semibold text-[#008FA8] block mt-0.5">
                    {mockConfig.activeCycle}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#64748B] bg-white px-2 py-0.5 rounded border border-[#E2E8F0]">
                  Cycle 2026
                </span>
              </div>
            </div>
          </div>

          {/* Column 2: Governance & Designated Roles */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-[#64748B] uppercase tracking-wider">
              Governance & Leadership
            </h3>

            <div className="space-y-3">
              {/* Circle Leader */}
              <div className="p-4 rounded-xl border border-[#CBD5E1] bg-white">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#008FA8]">
                    Circle Leader (Designated Contact)
                  </span>
                  <span className="text-[10px] text-[#64748B]">Primary Lead</span>
                </div>
                <div className="text-sm font-bold text-[#0F172A]">
                  {leaderEmployee?.namaLengkap || 'Andri Suseno'}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  NIP: {leaderEmployee?.nip || '104821'} · {leaderEmployee?.jabatan || 'Line Leader'}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Dept: {leaderEmployee?.departemen || participation.departemen}
                </div>
              </div>

              {/* Facilitator */}
              <div className="p-4 rounded-xl border border-[#CBD5E1] bg-white">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    Facilitator QCC (Advisory)
                  </span>
                  <span className="text-[10px] text-[#008FA8] font-semibold">Separate from Roster</span>
                </div>
                <div className="text-sm font-bold text-[#0F172A]">
                  {facilitatorEmployee?.namaLengkap || 'Bambang Wibowo'}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  NIP: {facilitatorEmployee?.nip || '101004'} · {facilitatorEmployee?.jabatan || 'QA Specialist'}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Dept: {facilitatorEmployee?.departemen || 'Quality Management'}
                </div>
              </div>

              {/* Department Head */}
              <div className="p-4 rounded-xl border border-[#CBD5E1] bg-white">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    Department Head QCC (Sponsor)
                  </span>
                  <span className="text-[10px] text-[#64748B]">Executive Approval</span>
                </div>
                <div className="text-sm font-bold text-[#0F172A]">
                  {mockConfig.departmentHead.namaLengkap}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  NIP: {mockConfig.departmentHead.nip} · {mockConfig.departmentHead.jabatan}
                </div>
                <div className="text-[11px] text-[#475569] mt-1">
                  Dept: {mockConfig.departmentHead.departemen}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Draft Confirmation Modal */}
      {isDeleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A192F]/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2 text-red-600 font-bold text-base">
                <AlertCircle className="h-5 w-5" />
                <span>Confirm Draft Deletion</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="text-[#94A3B8] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-xs sm:text-sm text-[#475569] leading-relaxed">
              Are you sure you want to delete this draft registration for <strong>{participation.circleNameSnapshot}</strong>?
            </p>
            <p className="mt-2 text-xs text-[#64748B] bg-[#F8FAFC] p-2.5 rounded-lg border border-[#E2E8F0]">
              <strong className="text-[#0F172A]">Prototype Note:</strong> In this UI demonstration, confirming this action will simulate draft purge in memory without modifying any database records.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs"
              >
                Simulate Draft Deletion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
